-- 25 Dec 2026, asked for by the ads team. Safe to run again.
--  1. "Do not contact" means no follow-up is ever scheduled: whatever sets a follow-up on such a lead (a call outcome, a
--     repeat enquiry, a job), it is cleared, so the lead never shows up in anyone's calling lists. Until now a customer who
--     replied STOP on WhatsApp was marked Do not contact but kept their follow-ups, and 4 such customers were called.
--     A lost "Do not contact" lead that enquires again stays lost (the enquiry is still in its history); to call them
--     again, a manager unticks "Do not contact" on the lead first.
--  2. Weekly ads counts (Reports): the website enquiry form, with YouTube and Google Search as separate rows.

create or replace function public.leads_zz_dnd() returns trigger
language plpgsql as $$
begin
  if not coalesce(new.dnd, false) then return new; end if;
  new.next_follow_up_at := null;
  -- a repeat enquiry (ingest_lead) reopens lost leads as New: not for someone who asked us to stop
  if tg_op = 'UPDATE' and coalesce(old.dnd, false) and old.stage = 'lost' and new.stage = 'new' then
    new.stage := old.stage; new.lost_reason := old.lost_reason; new.lost_at := old.lost_at; new.priority := old.priority;
  end if;
  return new;
end $$;
drop trigger if exists leads_zz_dnd on public.leads;
-- named to run after the other "before" triggers on leads (they run in name order)
create trigger leads_zz_dnd before insert or update on public.leads for each row execute function public.leads_zz_dnd();

-- the ones already marked Do not contact that still have a follow-up
update public.leads set next_follow_up_at = null where dnd and next_follow_up_at is not null;

-- Weekly ads counts per Meta form and WhatsApp program, plus kind "web": the website enquiry form (supabase/google-ads-page.sql)
create or replace function public.ads_week_counts(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_mgr() then raise exception 'managers only'; end if;
  with c as (
    select l.id, case when l.stage = 'won' and 'Old converted' = any(l.tags) then 'old_converted' else l.stage end stage, l.campaign_id, l.screen_dates, l.screen_fee, l.source,
           l.created_at >= p_from and l.created_at < p_to is_new,
           case when l.source = 'FACEBOOK' or exists (select 1 from public.lead_refs r where r.lead_id = l.id and r.ref like 'fb:%') then 'form'
                when l.source in ('INTERAKT', 'WHATSAPP') or exists (select 1 from public.wa_ctwa w where w.lead_id = l.id) then 'wa'
                when l.source in ('YOUTUBE', 'GOOGLE ADS') or l.extra ? 'page' then 'web'
                else 'other' end kind,
           nullif(btrim(l.extra->>'form'), '') form,
           lower(btrim(coalesce(l.extra->>'utm_source', ''))) utm, l.extra ?| array['gclid', 'gbraid', 'wbraid'] click,
           exists (select 1 from public.calls k where k.lead_id = l.id and k.connected and k.ai_call_id is null
                      and coalesce(k.source, '') <> 'ai') spoke
      from public.leads l
     where not coalesce(l.contact_only, false)
       and ((l.created_at >= p_from and l.created_at < p_to) or (l.last_enquiry_at >= p_from and l.last_enquiry_at < p_to))),
  f as (
    select c.kind,
           case c.kind when 'form' then coalesce(c.form, 'Form name not recorded')
                       when 'wa' then coalesce((select p.name from public.campaigns p where p.id = c.campaign_id), 'No program')
                       when 'web' then case when c.source = 'YOUTUBE' or c.utm like 'youtube%' then 'YouTube'
                                            when c.click or c.utm like 'google%' then 'Google Search'
                                            else 'No ad details' end
                       else 'Other sources' end name,
           c.is_new, c.spoke or c.stage = 'won' contacted,
           c.stage <> 'old_converted' and (c.stage = 'won' or (c.stage in ('interested', 'negotiation') and c.screen_dates in ('yes', 'next') and c.screen_fee = 'yes' and c.spoke)
             or exists (select 1 from public.meta_capi_events e where e.lead_id = c.id and e.event = 'QualifiedLead')) qualified,   -- an old student is not a new customer
           c.stage = 'won' paid, c.stage = 'lost' lost
      from c)
  select jsonb_build_object('at', now(), 'rows', coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'name', name, 'n', n, 'repeat', rep,
           'contacted', ct, 'qualified', q, 'paid', pd, 'lost', ls) order by kind, n desc, name), '[]'::jsonb))
    into res
    from (select kind, name, count(*) n, count(*) filter (where not is_new) rep, count(*) filter (where contacted) ct,
                 count(*) filter (where qualified) q, count(*) filter (where paid) pd, count(*) filter (where lost) ls
            from f group by 1, 2) z;
  return res;
end $$;
grant execute on function public.ads_week_counts(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
