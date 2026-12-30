-- Unanswered Meta form leads are reported to Meta as "Unreachable", not "Contacted" (owner's decision, 23 Dec 2026).
-- Before: "Contacted" was sent whenever a lead moved past New, including the automatic move to Follow-up after
-- "Did not pick", "Busy" or "Switched off", so Meta could not tell an unanswered lead from a real conversation
-- (76 of the 81 form leads that never picked up in the 30 days to 21 Dec had been sent "Contacted").
-- Now, for leads from a Meta lead form (fb: lead ID):
--   Contacted    when a call with the lead is answered (made or received), or the lead is moved to Contacted,
--                Interested, Payment pending or Converted, or moved to Follow-up after it has answered a call
--                or sent us a WhatsApp message.
--   Unreachable  after 3 calls made by the team (not AI calls), on at least 2 different days, none answered,
--                while the lead is still New, Contacted or Follow-up and has never answered or written to us.
--                Withdrawn if the lead answers before it goes out (events are sent every 5 minutes).
-- Each event still goes once per Meta lead, with only Meta's lead ID. WhatsApp ad chats are unchanged: Meta accepts
-- only its standard event names for them.
-- Applied via the Supabase tools. Safe to run again. Runs after meta-capi.sql and qualified-lead.sql.

-- has the lead answered a call or written to us on WhatsApp?
-- (Three questions instead of one with "or": each finds its answer through an index. Before, all 37,000 messages were read after every
--  unanswered call: 0.01 to 1.9 seconds, whenever the server had moved them out of its small memory. 29 Dec 2026)
create index if not exists wa_messages_in_phone on public.wa_messages (phone_key) where direction = 'in';
create or replace function public.meta_capi_reached(p_lead uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.calls c
                  where c.lead_id = p_lead and c.connected and coalesce(c.direction, '') in ('outgoing', 'incoming'))
      or exists (select 1 from public.wa_messages m where m.lead_id = p_lead and m.direction = 'in')
      or exists (select 1 from public.leads l join public.wa_messages m on m.phone_key = l.phone_key and m.direction = 'in'
                  where l.id = p_lead and l.phone_key <> '')
$$;
revoke execute on function public.meta_capi_reached(uuid) from anon, authenticated, public;

-- queue "Contacted" and withdraw an "Unreachable" that has not gone out yet
create or replace function public.meta_capi_contacted(p_lead uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.meta_capi_queue(p_lead, 'Contacted');
  update public.meta_capi_events set status = 'skipped'
   where lead_id = p_lead and event = 'Unreachable' and status = 'queued';
end $$;
revoke execute on function public.meta_capi_contacted(uuid) from anon, authenticated, public;

-- stage changes (same as qualified-lead.sql, except Follow-up alone no longer means Contacted)
create or replace function public.meta_capi_on_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- an old student who paid for another training loses the tag "Old converted" and stays Converted: that is a new conversion
  if new.stage is not distinct from old.stage
     and not (new.stage = 'won' and 'Old converted' = any(old.tags) and not ('Old converted' = any(new.tags))) then return new; end if;
  -- marked as "Old converted": nothing that happened now, so nothing to report
  if new.stage = 'won' and 'Old converted' = any(new.tags) then return new; end if;
  if new.stage in ('contacted', 'interested', 'negotiation', 'won')
     or (new.stage = 'followup' and public.meta_capi_reached(new.id)) then
    perform public.meta_capi_contacted(new.id);
  end if;
  if new.stage in ('interested', 'negotiation', 'won') then perform public.meta_capi_qualify(new.id); end if;
  if new.stage = 'won' then perform public.meta_capi_queue(new.id, 'RegistrationPaid'); end if;
  if new.stage = 'lost' then perform public.meta_capi_queue(new.id, 'Lost'); end if;
  if new.stage = 'won' then perform public.meta_capi_queue_wa(new.id, 'Purchase'); end if;
  return new;
exception when others then raise warning 'meta_capi_on_stage: %', sqlerrm; return new;
end $$;

-- calls: an answered call means Contacted; the 3rd unanswered call (on 2+ days) means Unreachable
create or replace function public.calls_z_meta_reach() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text; n int; d int;
begin
  if new.lead_id is null then return new; end if;
  if new.connected and coalesce(new.direction, '') in ('outgoing', 'incoming') then
    perform public.meta_capi_contacted(new.lead_id);
    return new;
  end if;
  if new.connected or coalesce(new.direction, '') <> 'outgoing'
     or coalesce(new.source, '') = 'ai' or new.ai_call_id is not null then return new; end if;
  select coalesce(stage, 'new') into st from public.leads where id = new.lead_id;
  if st not in ('new', 'contacted', 'followup') then return new; end if;
  if public.meta_capi_reached(new.lead_id) then return new; end if;
  select count(*), count(distinct (c.started_at at time zone 'Asia/Kolkata')::date) into n, d
    from public.calls c
   where c.lead_id = new.lead_id and not c.connected and c.direction = 'outgoing'
     and coalesce(c.source, '') <> 'ai' and c.ai_call_id is null;
  if n >= 3 and d >= 2 then perform public.meta_capi_queue(new.lead_id, 'Unreachable'); end if;
  return new;
exception when others then raise warning 'calls_z_meta_reach: %', sqlerrm; return new;
end $$;
drop trigger if exists calls_z_meta_reach on public.calls;
create trigger calls_z_meta_reach after insert or update of connected, outcome on public.calls
  for each row execute function public.calls_z_meta_reach();

-- one-off (23 Dec 2026): form leads that already qualify, where the latest unanswered call was in the last 6 days
-- (Meta accepts events up to 7 days old). The event is dated at that call.
insert into public.meta_capi_events(lead_id, meta_lead_id, event, event_time)
select x.lead_id, x.mid, 'Unreachable', x.last_call
  from (
    select l.id lead_id,
           (select substring(r.ref from 4) from public.lead_refs r
             where r.lead_id = l.id and r.ref ~ '^fb:[0-9]+$' order by r.created_at desc nulls last limit 1) mid,
           count(*) n, count(distinct (c.started_at at time zone 'Asia/Kolkata')::date) d, max(c.started_at) last_call
      from public.leads l
      join public.calls c on c.lead_id = l.id and not c.connected and c.direction = 'outgoing'
                         and coalesce(c.source, '') <> 'ai' and c.ai_call_id is null
     where coalesce(l.stage, 'new') in ('new', 'contacted', 'followup')
       and exists (select 1 from public.lead_refs r where r.lead_id = l.id and r.ref ~ '^fb:[0-9]+$')
       and not public.meta_capi_reached(l.id)
     group by l.id) x
 where x.mid is not null and x.n >= 3 and x.d >= 2 and x.last_call > now() - interval '6 days'
on conflict (meta_lead_id, event) do nothing;

notify pgrst, 'reload schema';
