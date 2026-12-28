-- Dialbook Pro – announce a new training batch to the old contact list and/or the leads of a period (Training calendar → "Announce to old contacts").
-- Run once in Supabase → SQL Editor. Safe to run again. Needs sales-tools.sql (contact list batches) and nurture.sql.
--
-- Each announcement is a one-message automatic-message sequence for one batch and one WhatsApp template
-- ("Announcement – <batch> · <template>"), sent to the contact-list numbers that match (language, city, program, tag)
-- in daily batches from the template's WhatsApp number, within the automatic-message sending hours.
--   • A number gets each announcement once; the next batch's announcement can reach it again.
--   • Numbers marked "do not contact", Converted or Lost, or already in a running sequence are skipped.
--   • Replies bring the contact into the Pipeline as usual (YES / Reserve my seat / CALL / STOP are acted on).
-- Template values: {{1}} is the contact's first name; the next values are written in the announcement form
-- (city, dates, venue … filled in from the batch).

create table if not exists public.batch_announcements (
  id uuid primary key default gen_random_uuid(),
  batch_uid text not null,
  template_id uuid not null,
  sequence_id uuid references public.nurture_sequences(id) on delete cascade,
  params text not null default '',
  header_url text not null default '',
  filters jsonb not null default '{}',
  added int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_uid, template_id)
);
alter table public.batch_announcements enable row level security;
drop policy if exists ba_sel on public.batch_announcements;
create policy ba_sel on public.batch_announcements for select to authenticated using (public.is_mgr());
grant select on public.batch_announcements to authenticated;

-- Who gets it: the contact list (old data) and/or the leads that came in (were added or enquired again) between two dates.
-- Leads: open ones, and Lost ones too when p_lost (except Wrong number, Asked not to be contacted, Personal number,
-- Joined another institute and course already completed); Converted leads never. Everyone: not "do not contact", not
-- already in a running sequence (unless p_busy: they get this as well), and not already sent this announcement.
-- A language filter keeps leads with no language saved (only the contact list is filtered strictly).
-- Lost leads need the "whatsapp" Edge Function version that sends sequences marked include_lost to Lost leads.
alter table public.nurture_sequences add column if not exists include_lost boolean not null default false;
drop function if exists public.batch_announce_preview(text, uuid, uuid, text, text, text);
drop function if exists public.batch_announce_send(text, uuid, text, text, uuid, text, text, text, int, int);
drop function if exists public.batch_announce_pick(uuid, boolean, timestamptz, timestamptz, uuid, text, text, text);
drop function if exists public.batch_announce_preview(text, uuid, boolean, timestamptz, timestamptz, uuid, text, text, text);
drop function if exists public.batch_announce_send(text, uuid, text, text, boolean, timestamptz, timestamptz, uuid, text, text, text, int, int);
drop function if exists public.batch_announce_pick(uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean);
drop function if exists public.batch_announce_preview(text, uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean);
drop function if exists public.batch_announce_send(text, uuid, text, text, boolean, timestamptz, timestamptz, uuid, text, text, text, int, int, boolean);
drop function if exists public.batch_announce_pick(uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean, boolean);
drop function if exists public.batch_announce_preview(text, uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean, boolean);
drop function if exists public.batch_announce_send(text, uuid, text, text, boolean, timestamptz, timestamptz, uuid, text, text, text, int, int, boolean, boolean);
-- p_again (a reminder): people who already got this announcement get it again (with the latest wording and picture)
-- (batch-files.sql replaces this function: run that file again after this one)
create or replace function public.batch_announce_pick(p_seq uuid, p_contacts boolean, p_from timestamptz, p_to timestamptz,
  p_campaign uuid, p_language text, p_city text, p_tag text, p_lost boolean default false, p_again boolean default false,
  p_busy boolean default false)
returns table(id uuid, created_at timestamptz, is_contact boolean, is_lost boolean)
language sql stable security definer set search_path = public as $$
  select l.id, l.created_at, l.contact_only, l.stage = 'lost' from public.leads l
   where not l.dnd and coalesce(l.phone_key, '') <> ''
     and (l.stage not in ('won', 'lost')
          or (p_lost and l.stage = 'lost' and not l.contact_only
              and coalesce(l.lost_reason, '') !~* '(wrong number|not to be contacted|personal number|joined another|completed)'))
     and ((p_contacts and l.contact_only)
          or (p_from is not null and not l.contact_only
              and ((l.created_at >= p_from and l.created_at < coalesce(p_to, now()))
                   or (l.last_enquiry_at >= p_from and l.last_enquiry_at < coalesce(p_to, now())))))
     and (p_campaign is null or l.campaign_id = p_campaign)
     and (coalesce(p_language, '') = '' or lower(l.language) = lower(p_language) or (not l.contact_only and coalesce(l.language, '') = ''))
     and (coalesce(trim(p_city), '') = '' or l.city ilike '%' || trim(p_city) || '%')
     and (coalesce(trim(p_tag), '') = '' or exists (select 1 from unnest(l.tags) t where lower(t) = lower(trim(p_tag))))
     and not exists (select 1 from public.nurture_enrollments e
                      where e.lead_id = l.id
                        and ((e.status = 'active' and (not coalesce(p_busy, false) or e.sequence_id is not distinct from p_seq))
                             or (e.sequence_id = p_seq and not coalesce(p_again, false))))
$$;
revoke execute on function public.batch_announce_pick(uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean, boolean, boolean) from anon, authenticated, public;

-- How many would get it: { contacts, leads, lost, busy } (lost = how many of the leads are Lost; busy = leads left out
-- because they are already in a running sequence, shown so the sender can include them)
create or replace function public.batch_announce_preview(p_uid text, p_template uuid, p_contacts boolean default true,
  p_from timestamptz default null, p_to timestamptz default null, p_campaign uuid default null,
  p_language text default '', p_city text default '', p_tag text default '', p_lost boolean default false, p_again boolean default false,
  p_busy boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare seq uuid; r jsonb; nb int := 0;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  select sequence_id into seq from public.batch_announcements where batch_uid = p_uid and template_id = p_template;
  select jsonb_build_object('contacts', count(*) filter (where is_contact), 'leads', count(*) filter (where not is_contact),
                            'lost', count(*) filter (where is_lost)) into r
    from public.batch_announce_pick(seq, p_contacts, p_from, p_to, p_campaign, p_language, p_city, p_tag, p_lost, p_again, p_busy);
  if not coalesce(p_busy, false) then
    select count(*) - ((r->>'contacts')::int + (r->>'leads')::int) into nb
      from public.batch_announce_pick(seq, p_contacts, p_from, p_to, p_campaign, p_language, p_city, p_tag, p_lost, p_again, true);
  end if;
  return r || jsonb_build_object('busy', greatest(nb, 0));
end $$;

-- Create (or update) the announcement and queue everyone: p_per_day messages today, the next p_per_day tomorrow from
-- the start of sending hours, … (leads from the chosen period first, newest first; then the contact list).
create or replace function public.batch_announce_send(p_uid text, p_template uuid, p_params text, p_header text default '',
  p_contacts boolean default true, p_from timestamptz default null, p_to timestamptz default null,
  p_campaign uuid default null, p_language text default '', p_city text default '', p_tag text default '',
  p_per_day int default 250, p_limit int default 0, p_lost boolean default false, p_again boolean default false,
  p_busy boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.training_batches; t public.wa_templates; a public.batch_announcements; seq uuid; step jsonb;
  per int := greatest(10, least(coalesce(p_per_day, 250), 5000)); n int; nl int; h int; tz text := 'Asia/Kolkata'; day0 timestamptz;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  if not coalesce(p_contacts, false) and p_from is null then raise exception 'Choose the contact list, leads from a period, or both.'; end if;
  select * into b from public.training_batches where uid = p_uid;
  if not found then raise exception 'That batch is no longer in the training calendar.'; end if;
  select * into t from public.wa_templates where id = p_template;
  if not found then raise exception 'Pick a WhatsApp template.'; end if;
  if t.account_id is null then raise exception 'That template has no WhatsApp number.'; end if;
  if t.header_type <> '' and coalesce(nullif(btrim(p_header), ''), t.header_url, '') !~ '^https://' then
    raise exception 'This template needs a public https link to its %.', t.header_type;
  end if;
  step := jsonb_build_object('day', 0, 'template_id', t.id, 'params', left(coalesce(p_params, ''), 1000))
          || case when coalesce(btrim(p_header), '') <> '' then jsonb_build_object('header_url', btrim(p_header)) else '{}'::jsonb end;
  select * into a from public.batch_announcements where batch_uid = p_uid and template_id = p_template;
  seq := a.sequence_id;
  if seq is null or not exists (select 1 from public.nurture_sequences where id = seq) then
    insert into public.nurture_sequences(name, active, auto_enroll, campaign_id, account_id, stop_on_reply, end_followup, include_lost, steps)
    values (left('Announcement – ' || b.title || ' ' || to_char(b.starts, 'FMDD Mon YYYY') || ' · ' || t.name, 200),
            true, false, null, t.account_id, false, false, coalesce(p_lost, false), jsonb_build_array(step))
    returning id into seq;
  else
    update public.nurture_sequences set steps = jsonb_build_array(step), active = true, account_id = t.account_id,
           include_lost = include_lost or coalesce(p_lost, false) where id = seq;   -- waiting numbers get the latest wording
  end if;
  select coalesce(nullif(data->'nurture'->>'startHour', '')::int, 9) into h from public.settings where id = 1;
  day0 := date_trunc('day', now() at time zone tz) at time zone tz;     -- today 00:00 India time
  with pick as (
    select id, is_contact, row_number() over (order by is_contact, created_at desc, id) - 1 rn
      from public.batch_announce_pick(seq, p_contacts, p_from, p_to, p_campaign, p_language, p_city, p_tag, p_lost, p_again, p_busy)
     order by is_contact, created_at desc, id
     limit case when coalesce(p_limit, 0) > 0 then p_limit else null end
  ), sched as (
    select id, is_contact, case when rn / per = 0 then now() else day0 + (rn / per) * interval '1 day' + make_interval(hours => h) end t from pick
  ), ins as (
    insert into public.nurture_enrollments(sequence_id, lead_id, enrolled_at, next_at)
    select seq, sched.id, sched.t, sched.t from sched
    on conflict (sequence_id, lead_id) do update
      set status = 'active', step = 0, attempts = 0, last_error = null, stop_reason = null, enrolled_at = excluded.enrolled_at, next_at = excluded.next_at
      where coalesce(p_again, false) and nurture_enrollments.status <> 'active'
    returning lead_id
  ) select count(*), count(*) filter (where not exists (select 1 from public.leads l where l.id = ins.lead_id and l.contact_only)) into n, nl from ins;
  insert into public.batch_announcements(batch_uid, template_id, sequence_id, params, header_url, filters, added, created_by)
  values (p_uid, p_template, seq, coalesce(p_params, ''), coalesce(btrim(p_header), ''),
          jsonb_build_object('contacts', p_contacts, 'from', p_from, 'to', p_to, 'lost', p_lost, 'again', p_again, 'busy', p_busy, 'campaign', p_campaign, 'language', p_language,
                             'city', p_city, 'tag', p_tag, 'per_day', per, 'limit', p_limit), n, auth.uid())
  on conflict (batch_uid, template_id) do update
    set sequence_id = excluded.sequence_id, params = excluded.params, header_url = excluded.header_url, filters = excluded.filters,
        added = public.batch_announcements.added + excluded.added, updated_at = now();
  return jsonb_build_object('added', n, 'leads', nl, 'contacts', n - nl, 'per_day', per, 'days', ceil(n::numeric / per)::int, 'sequence_id', seq);
end $$;

-- Newer versions of batch_announce_held and batch_announce_retry are in wa-marketing-pause.sql: run that file after this one.
-- Who WhatsApp held back: their announcement failed because WhatsApp limits how many promotional messages one person
-- gets from all businesses ("healthy ecosystem engagement"), and they have not received it since. Often goes through a
-- few days later. Not those who are converted, "do not contact", or lost (unless the announcement includes Lost leads).
create or replace function public.batch_announce_held(p_seq uuid, p_tpl text, p_since timestamptz)
returns table(lead_id uuid) language sql stable security definer set search_path = public as $$
  select e.lead_id from public.nurture_enrollments e
    join public.leads l on l.id = e.lead_id
    join public.nurture_sequences s on s.id = e.sequence_id
   where e.sequence_id = p_seq and e.status <> 'active'
     and not l.dnd and l.stage <> 'won' and (l.stage <> 'lost' or s.include_lost)
     and exists (select 1 from public.wa_messages w where w.lead_id = e.lead_id and w.direction = 'out' and w.template_name = p_tpl
                  and w.created_at >= p_since and w.status = 'failed' and w.error ilike '%healthy ecosystem%')
     and not exists (select 1 from public.wa_messages w where w.lead_id = e.lead_id and w.direction = 'out' and w.template_name = p_tpl
                  and w.created_at >= p_since and w.status in ('sent', 'delivered', 'read'))
$$;
revoke execute on function public.batch_announce_held(uuid, text, timestamptz) from anon, authenticated, public;

-- For the Training calendar cards: per batch, how many numbers were queued, how many got it, how many still wait,
-- and how many WhatsApp held back (they can be tried again)
drop function if exists public.batch_announce_status();
create or replace function public.batch_announce_status() returns table(batch_uid text, queued int, sent int, waiting int, held int)
language sql stable security definer set search_path = public as $$
  select a.batch_uid, sum(a.added)::int,
         coalesce(sum((select count(*) from public.nurture_enrollments e where e.sequence_id = a.sequence_id and e.last_sent_at is not null)), 0)::int,
         coalesce(sum((select count(*) from public.nurture_enrollments e where e.sequence_id = a.sequence_id and e.status = 'active')), 0)::int,
         coalesce(sum((select count(*) from public.batch_announce_held(a.sequence_id, t.name, a.created_at - interval '1 minute'))), 0)::int
    from public.batch_announcements a join public.wa_templates t on t.id = a.template_id
   where public.is_mgr()
   group by a.batch_uid
$$;

-- Try again for those WhatsApp held back: their announcement is queued again (with its latest wording and picture),
-- from p_at (now when empty), at the announcement's messages per day. Nobody who received it gets it twice.
create or replace function public.batch_announce_retry(p_uid text, p_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; at0 timestamptz := greatest(coalesce(p_at, now()), now()); per int; n int; tot int := 0;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  for a in select ba.*, t.name tpl from public.batch_announcements ba join public.wa_templates t on t.id = ba.template_id where ba.batch_uid = p_uid loop
    per := greatest(10, least(coalesce(nullif(a.filters->>'per_day', '')::int, 250), 5000));
    update public.nurture_sequences set active = true where id = a.sequence_id;
    with h as (select lead_id, row_number() over (order by lead_id) - 1 rn from public.batch_announce_held(a.sequence_id, a.tpl, a.created_at - interval '1 minute')),
    u as (update public.nurture_enrollments e
             set status = 'active', step = 0, attempts = 0, last_error = null, stop_reason = null,
                 enrolled_at = at0 + (h.rn / per) * interval '1 day', next_at = at0 + (h.rn / per) * interval '1 day'
            from h where e.sequence_id = a.sequence_id and e.lead_id = h.lead_id returning 1)
    select count(*) into n from u;
    update public.batch_announcements set filters = filters || jsonb_build_object('retried_at', now(), 'retried', n, 'retry_from', at0)
     where batch_uid = a.batch_uid and template_id = a.template_id;
    tot := tot + n;
  end loop;
  return jsonb_build_object('retried', tot, 'from', at0);
end $$;
revoke execute on function public.batch_announce_retry(text, timestamptz) from anon, public;
grant execute on function public.batch_announce_retry(text, timestamptz) to authenticated;

revoke execute on function public.batch_announce_preview(text, uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean, boolean, boolean) from anon, public;
revoke execute on function public.batch_announce_send(text, uuid, text, text, boolean, timestamptz, timestamptz, uuid, text, text, text, int, int, boolean, boolean, boolean) from anon, public;
revoke execute on function public.batch_announce_status() from anon, public;
grant execute on function public.batch_announce_preview(text, uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean, boolean, boolean) to authenticated;
grant execute on function public.batch_announce_send(text, uuid, text, text, boolean, timestamptz, timestamptz, uuid, text, text, text, int, int, boolean, boolean, boolean) to authenticated;
grant execute on function public.batch_announce_status() to authenticated;

notify pgrst, 'reload schema';
