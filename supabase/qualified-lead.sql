-- QualifiedLead to Meta only when a call confirms the dates and the fee (owner's decision, 12 Dec 2026).
-- Before: sent whenever a lead moved to Interested, Payment pending or Converted, including the automatic
-- move when someone taps "Interested" on WhatsApp. Now it is sent (once) when all of these hold:
--   - stage Interested or Payment pending,
--   - a connected call with the lead (not an AI call),
--   - "Can attend the dates?" = Yes or Next batch, and "Is the fee suitable?" = Yes
--     (from the lead form, or set by the telecaller on the call: supabase/screening-answers.sql).
-- A Converted lead has paid, which confirms both, so Converted still sends it.
-- The same rule applies to Meta form leads (fb: lead ID) and WhatsApp ad chats (wa: click ID).
-- Checked when the stage changes, when the dates/fee answers change, and when a call is logged.
-- Applied in the Supabase SQL editor / via the Supabase tools. Safe to run again.

create or replace function public.meta_capi_qualify(p_lead uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select id, stage, screen_dates, screen_fee into l from public.leads where id = p_lead;
  if not found then return; end if;
  if l.stage = 'won'
     or (l.stage in ('interested', 'negotiation')
         and l.screen_dates in ('yes', 'next') and l.screen_fee = 'yes'
         and exists (select 1 from public.calls c
                      where c.lead_id = l.id and c.connected and c.ai_call_id is null and coalesce(c.source, '') <> 'ai')) then
    perform public.meta_capi_queue(l.id, 'QualifiedLead');
    perform public.meta_capi_queue_wa(l.id, 'QualifiedLead');
  end if;
exception when others then raise warning 'meta_capi_qualify: %', sqlerrm;
end $$;
revoke execute on function public.meta_capi_qualify(uuid) from anon, authenticated, public;   -- only the triggers below use it

create or replace function public.meta_capi_on_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage is not distinct from old.stage then return new; end if;
  if new.stage in ('contacted', 'followup', 'interested', 'negotiation', 'won') then perform public.meta_capi_queue(new.id, 'Contacted'); end if;
  if new.stage in ('interested', 'negotiation', 'won') then perform public.meta_capi_qualify(new.id); end if;
  if new.stage = 'won' then perform public.meta_capi_queue(new.id, 'RegistrationPaid'); end if;
  if new.stage = 'lost' then perform public.meta_capi_queue(new.id, 'Lost'); end if;
  if new.stage = 'won' then perform public.meta_capi_queue_wa(new.id, 'Purchase'); end if;
  return new;
exception when others then raise warning 'meta_capi_on_stage: %', sqlerrm; return new;
end $$;

-- the telecaller confirms the dates or the fee on (or after) the call
create or replace function public.meta_capi_on_screening() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.screen_dates is distinct from old.screen_dates or new.screen_fee is distinct from old.screen_fee)
     and new.stage in ('interested', 'negotiation') then
    perform public.meta_capi_qualify(new.id);
  end if;
  return new;
exception when others then raise warning 'meta_capi_on_screening: %', sqlerrm; return new;
end $$;
drop trigger if exists meta_capi_on_screening on public.leads;
create trigger meta_capi_on_screening after update of screen_dates, screen_fee on public.leads
  for each row execute function public.meta_capi_on_screening();

-- a call is logged for a lead that is already Interested (e.g. after tapping "Interested" on WhatsApp);
-- named to run after calls_after, which moves the stage
create or replace function public.calls_z_meta_qualify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.connected and new.lead_id is not null then perform public.meta_capi_qualify(new.lead_id); end if;
  return new;
exception when others then raise warning 'calls_z_meta_qualify: %', sqlerrm; return new;
end $$;
drop trigger if exists calls_z_meta_qualify on public.calls;
create trigger calls_z_meta_qualify after insert or update of connected, outcome on public.calls
  for each row execute function public.calls_z_meta_qualify();

-- Sets the two answers from the call outcome screen (website and phone app).
-- Allowed for the lead's telecaller, a manager, or whoever made a call to the lead.
create or replace function public.set_lead_screening(p_lead uuid, p_dates text, p_fee text) returns void
language plpgsql security definer set search_path = public as $$
declare d text := nullif(btrim(coalesce(p_dates, '')), ''); f text := nullif(btrim(coalesce(p_fee, '')), '');
begin
  if not exists (select 1 from public.leads l where l.id = p_lead
                   and (l.assigned_to = auth.uid() or public.is_mgr()
                        or exists (select 1 from public.calls c where c.lead_id = l.id and c.agent_id = auth.uid()))) then
    raise exception 'lead not found';
  end if;
  update public.leads set screen_dates = d, screen_fee = f
   where id = p_lead and (screen_dates is distinct from d or screen_fee is distinct from f);
end $$;
revoke all on function public.set_lead_screening(uuid, text, text) from public, anon;
grant execute on function public.set_lead_screening(uuid, text, text) to authenticated;
