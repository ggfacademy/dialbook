-- Dialbook Pro – pause automatic marketing messages to people WhatsApp is blocking.
-- Run once in Supabase → SQL Editor, after nurture.sql, batch-announce.sql and conversion-boost.sql. Safe to run again.
--
-- Why: WhatsApp limits how many marketing messages one person gets from all businesses together ("healthy ecosystem
-- engagement"). In the 30 days to 25 Dec 2026 (without the mass announcement of 2–3 Dec), someone whose last marketing
-- message was blocked had the next one within a week blocked 62% of the time, against about 1 in 10 for everyone else
-- in the welcome sequences. Trying again after 2 days did not help; after a week it was 39%. People in WhatsApp's own
-- "no marketing" test group were blocked 98% of the time, so they wait 30 days.
--
-- What the "whatsapp" function does with nurture_pause_check() before each automatic MARKETING template:
--   welcome sequences    skip the marketing step; payment (utility) steps and later steps still go
--   batch countdown      leave this person out of today's message
--   batch announcement   wait until the pause ends, if that is before the batch starts
--   Details, Missed call (sent because of a call): not paused
-- The pause ends early when the person writes to us. Someone who turned off marketing messages from us gets none at all.

alter table public.nurture_enrollments add column if not exists ignore_pause boolean not null default false;   -- "Try everyone now"
-- It counts for one try only
create or replace function public.nurture_ignore_pause_reset() returns trigger language plpgsql set search_path = public as $$
begin new.ignore_pause := false; return new; end $$;
drop trigger if exists nurture_ignore_pause_reset on public.nurture_enrollments;
create trigger nurture_ignore_pause_reset before update on public.nurture_enrollments
  for each row when (new.ignore_pause and new.status <> 'active') execute function public.nurture_ignore_pause_reset();

-- Until when marketing messages to this lead should wait (null = no pause; 10 years = they turned marketing off)
create or replace function public.wa_marketing_pause(p_lead uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  with mk as (   -- their latest marketing messages; other failures (provider down, wrong value) say nothing about the person
    select w.created_at, w.status, case when w.status = 'failed' then w.error else '' end error
      from public.wa_messages w
     where w.lead_id = p_lead and w.direction = 'out'
       and w.template_name in (select t.name from public.wa_templates t where t.category = 'MARKETING')
       and (w.status <> 'failed' or w.error ~* '(healthy ecosystem|131049|part of an experiment|130472|stop receiving marketing|131050|WhatsApp Opted)')
     order by w.created_at desc limit 30
  ), last as (
    select mk.*, mk.created_at + case when mk.error ~* '(part of an experiment|130472)' then interval '30 days'
                                      else interval '6 days 20 hours' end as until   -- just under 7 days, so a "day 7" step still goes
      from mk order by mk.created_at desc limit 1
  )
  select case
    when exists (select 1 from mk o where o.error ~* '(stop receiving marketing|131050|WhatsApp Opted)'
                    and not exists (select 1 from mk d where d.status in ('delivered', 'read') and d.created_at > o.created_at))
      then now() + interval '10 years'
    when l.error ~* '(healthy ecosystem|131049|part of an experiment|130472)' and l.until > now()
     and not exists (select 1 from public.wa_messages i where i.lead_id = p_lead and i.direction = 'in' and i.created_at > l.created_at)
      then l.until end
  from last l
$$;
revoke execute on function public.wa_marketing_pause(uuid) from anon, authenticated, public;
grant execute on function public.wa_marketing_pause(uuid) to service_role;

-- The same, for the chat screen: only for leads the user may see
create or replace function public.wa_lead_pause(p_lead uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when public.is_mgr() or (public.is_active() and exists (select 1 from public.leads l where l.id = p_lead and l.assigned_to = auth.uid()))
              then public.wa_marketing_pause(p_lead) end
$$;
revoke execute on function public.wa_lead_pause(uuid) from anon, public;
grant execute on function public.wa_lead_pause(uuid) to authenticated;

-- Asked by the sender before each automatic marketing step. null = send it. Otherwise { do: skip | wait | stop, until, optout }.
create or replace function public.nurture_pause_check(p_enrollment uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.nurture_enrollments; s public.nurture_sequences; until timestamptz; act text; starts date;
  is_ann boolean; is_cd boolean; many boolean; optout boolean; note text;
begin
  select * into e from public.nurture_enrollments where id = p_enrollment;
  if not found then return null; end if;
  until := public.wa_marketing_pause(e.lead_id);
  if until is null or until <= now() then return null; end if;
  optout := until > now() + interval '1 year';
  select * into s from public.nurture_sequences where id = e.sequence_id;
  many := jsonb_array_length(coalesce(s.steps, '[]'::jsonb)) > 1;
  is_ann := exists (select 1 from public.batch_announcements a where a.sequence_id = s.id);
  is_cd := exists (select 1 from public.batch_countdown c where c.sequence_id = s.id);
  -- "Try everyone now", or a single message sent because of a call (Details, Missed call): try it
  if not optout and (e.ignore_pause or not (many or is_ann or is_cd or s.auto_enroll)) then return null; end if;
  if many then act := 'skip';
  elsif is_cd or optout then act := 'stop';
  elsif is_ann then
    select max(b.starts) into starts from public.batch_announcements a join public.training_batches b on b.uid = a.batch_uid where a.sequence_id = s.id;
    act := case when starts is null or (until at time zone 'Asia/Kolkata')::date + 1 < starts then 'wait' else 'stop' end;
  else act := 'wait'; end if;
  -- Tell the caller once per pause (not for the old contact list)
  note := case when optout then 'WhatsApp: this person turned off marketing messages. Automatic marketing messages are stopped; please call instead.'
               else 'WhatsApp is blocking marketing messages to this person. Automatic ones are paused until ' ||
                    to_char(until at time zone 'Asia/Kolkata', 'FMDD Mon') || '; please call instead.' end;
  insert into public.activities(lead_id, kind, text)
  select e.lead_id, 'note', note
   where exists (select 1 from public.leads l where l.id = e.lead_id and not coalesce(l.contact_only, false) and l.stage not in ('won', 'lost'))
     and not exists (select 1 from public.activities a where a.lead_id = e.lead_id and a.kind = 'note' and a.text = note);
  return jsonb_build_object('do', act, 'until', until, 'optout', optout);
end $$;
revoke execute on function public.nurture_pause_check(uuid) from anon, authenticated, public;
grant execute on function public.nurture_pause_check(uuid) to service_role;

-- "Try again" list of an announcement: also those left out because of the pause (never tried)
create or replace function public.batch_announce_held(p_seq uuid, p_tpl text, p_since timestamptz)
returns table(lead_id uuid) language sql stable security definer set search_path = public as $$
  select e.lead_id from public.nurture_enrollments e
    join public.leads l on l.id = e.lead_id
    join public.nurture_sequences s on s.id = e.sequence_id
   where e.sequence_id = p_seq and e.status <> 'active'
     and not l.dnd and l.stage <> 'won' and (l.stage <> 'lost' or s.include_lost)
     and (e.stop_reason like 'WhatsApp pause: their last%'
          or exists (select 1 from public.wa_messages w where w.lead_id = e.lead_id and w.direction = 'out' and w.template_name = p_tpl
                  and w.created_at >= p_since and w.status = 'failed' and w.error ilike '%healthy ecosystem%'))
     and not exists (select 1 from public.wa_messages w where w.lead_id = e.lead_id and w.direction = 'out' and w.template_name = p_tpl
                  and w.created_at >= p_since and w.status in ('sent', 'delivered', 'read'))
$$;
revoke execute on function public.batch_announce_held(uuid, text, timestamptz) from anon, authenticated, public;

-- Try again: each person waits for the end of their own pause, unless p_force ("Try everyone now")
drop function if exists public.batch_announce_retry(text, timestamptz);
create or replace function public.batch_announce_retry(p_uid text, p_at timestamptz default null, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; at0 timestamptz := greatest(coalesce(p_at, now()), now()); per int; n int; tot int := 0;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  for a in select ba.*, t.name tpl from public.batch_announcements ba join public.wa_templates t on t.id = ba.template_id where ba.batch_uid = p_uid loop
    per := greatest(10, least(coalesce(nullif(a.filters->>'per_day', '')::int, 250), 5000));
    update public.nurture_sequences set active = true where id = a.sequence_id;
    with h as (select lead_id, row_number() over (order by lead_id) - 1 rn from public.batch_announce_held(a.sequence_id, a.tpl, a.created_at - interval '1 minute')),
    u as (update public.nurture_enrollments e
             set status = 'active', step = 0, attempts = 0, last_error = null, stop_reason = null, ignore_pause = coalesce(p_force, false),
                 enrolled_at = at0 + (h.rn / per) * interval '1 day', next_at = at0 + (h.rn / per) * interval '1 day'
            from h where e.sequence_id = a.sequence_id and e.lead_id = h.lead_id returning 1)
    select count(*) into n from u;
    update public.batch_announcements set filters = filters || jsonb_build_object('retried_at', now(), 'retried', n, 'retry_from', at0)
     where batch_uid = a.batch_uid and template_id = a.template_id;
    tot := tot + n;
  end loop;
  return jsonb_build_object('retried', tot, 'from', at0);
end $$;
revoke execute on function public.batch_announce_retry(text, timestamptz, boolean) from anon, public;
grant execute on function public.batch_announce_retry(text, timestamptz, boolean) to authenticated;

notify pgrst, 'reload schema';
