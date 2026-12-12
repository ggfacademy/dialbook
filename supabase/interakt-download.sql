-- Training calendar → "Download for Interakt" (Dec 2026).
-- The people for one batch as a CSV to upload to Interakt, so the batch can be sent as an Interakt campaign with
-- "Fallback channels → RCS" switched on (Interakt only offers RCS fallback for campaigns made in its dashboard,
-- not for messages sent through its API). Managers and admins only. Already applied.
--   p_who = 'held'      people WhatsApp held back from this batch's announcement (the main RCS use)
--           'announced' everyone this batch's announcement was queued for
--           'program'   the program's open leads (p_camp)
-- Never: Converted, Lost or "do not contact" leads.

create or replace function public.batch_interakt_list(p_uid text, p_who text default 'held', p_camp uuid default null)
returns table(name text, country_code text, phone_number text, program text, stage text, telecaller text, language text, city text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  return query
  with ids as (
    select h.lead_id
      from public.batch_announcements a join public.wa_templates t on t.id = a.template_id,
           lateral public.batch_announce_held(a.sequence_id, t.name, a.created_at - interval '1 minute') h
     where a.batch_uid = p_uid and p_who = 'held'
    union
    select e.lead_id from public.batch_announcements a join public.nurture_enrollments e on e.sequence_id = a.sequence_id
     where a.batch_uid = p_uid and p_who = 'announced'
    union
    select l.id from public.leads l
     where p_who = 'program' and p_camp is not null and l.campaign_id = p_camp and not coalesce(l.contact_only, false)
  ), x as (
    select l.*, regexp_replace(coalesce(l.phone, ''), '\D', '', 'g') d
      from ids join public.leads l on l.id = ids.lead_id
     where l.stage not in ('won', 'lost') and not coalesce(l.dnd, false)
  )
  select coalesce(nullif(btrim(x.name), ''), 'Customer'),
         -- India: 10 digits, 0 + 10, or 91 + 10. Anything else gets no country code and the whole number, to check by hand
         case when length(x.d) = 10 or (length(x.d) = 11 and x.d like '0%') or (length(x.d) = 12 and x.d like '91%') then '+91'
              else '' end,
         case when length(x.d) = 10 or (length(x.d) = 11 and x.d like '0%') or (length(x.d) = 12 and x.d like '91%') then right(x.d, 10)
              else '+' || x.d end,
         coalesce((select c.name from public.campaigns c where c.id = x.campaign_id), ''),
         x.stage,
         coalesce((select p.name from public.profiles p where p.id = x.assigned_to), ''),
         coalesce(x.language, ''),
         coalesce(x.city, '')
    from x
   where length(x.d) >= 10
   order by 1;
end $$;
grant execute on function public.batch_interakt_list(text, text, uuid) to authenticated;
