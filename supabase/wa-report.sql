-- Dialbook Pro – WhatsApp report for a sequence or announcement (Settings → Nurture sequences → Report).
-- Run once in Supabase → SQL Editor, after nurture.sql. Safe to run again.
--
-- For each step of a sequence (an announcement is a one-step sequence): how many leads it was sent to, and how many
-- of those messages were delivered, read, failed, and how many people wrote back within 3 days.
-- A step's message is the first outgoing message with that step's template to the lead, sent after they joined.
-- Delivered counts read messages too (a read message was delivered). Managers and admins only.

create or replace function public.wa_sequence_report(p_seq uuid)
returns table (step int, template text, enrolled int, sent int, delivered int, read int, failed int, replied int,
               fail_reasons jsonb)
language plpgsql stable security definer set search_path = public as $$
declare q public.nurture_sequences;
begin
  if not public.is_mgr() then raise exception 'managers only'; end if;
  select * into q from public.nurture_sequences where id = p_seq;
  if not found then return; end if;
  return query
  with st as (
    select (s.ord - 1)::int as i, t.name as tname
      from jsonb_array_elements(q.steps) with ordinality as s(v, ord)
      left join public.wa_templates t on t.id = nullif(s.v->>'template_id', '')::uuid
  ), e as (
    select en.lead_id, en.enrolled_at from public.nurture_enrollments en where en.sequence_id = p_seq
  ), m as (
    select distinct on (st.i, e.lead_id) st.i, e.lead_id, w.status, w.error, w.created_at
      from st join e on true
      join public.wa_messages w on w.lead_id = e.lead_id and w.direction = 'out' and w.template_name = st.tname
                               and w.created_at >= e.enrolled_at - interval '5 minutes'
     order by st.i, e.lead_id, w.created_at
  ), r as (
    select m.*, exists (select 1 from public.wa_messages x where x.lead_id = m.lead_id and x.direction = 'in'
                          and x.created_at > m.created_at and x.created_at < m.created_at + interval '3 days') as rep
      from m
  ), fr as (
    select r.i, jsonb_agg(jsonb_build_object('reason', reason, 'n', n) order by n desc) as reasons
      from (select r.i, left(coalesce(nullif(r.error, ''), 'No reason given'), 140) as reason, count(*)::int as n
              from r where r.status = 'failed' group by 1, 2 order by 3 desc) r
     group by r.i
  )
  select st.i + 1, coalesce(st.tname, '(template removed)'),
         (select count(*)::int from e),
         count(r.lead_id)::int,
         count(*) filter (where r.status in ('delivered', 'read'))::int,
         count(*) filter (where r.status = 'read')::int,
         count(*) filter (where r.status = 'failed')::int,
         count(*) filter (where r.rep and r.status <> 'failed')::int,
         coalesce((select fr.reasons from fr where fr.i = st.i), '[]'::jsonb)
    from st left join r on r.i = st.i
   group by st.i, st.tname
   order by st.i;
end $$;
revoke execute on function public.wa_sequence_report(uuid) from anon, public;
grant execute on function public.wa_sequence_report(uuid) to authenticated;

notify pgrst, 'reload schema';
