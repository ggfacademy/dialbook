-- Dialbook Pro – the Automations page (Manage → Automations): real numbers and last runs for every automation, and
-- saving a lead nurture flow without losing people's place in it. (The off-switches of the messages sent after a call or a
-- stage change are in auto-messages.sql: settings.autoMsg.off.)
-- Run once in Supabase → SQL Editor, after conversion-boost.sql, wa-marketing-pause.sql and course-video.sql. Safe to run again.

create index if not exists activities_created on public.activities (created_at);
create index if not exists leads_dnd on public.leads (id) where dnd;

-- What each automation did in the last 7 days, the next batch reminders, and whether the scheduled jobs are running
create or replace function public.automation_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t0 timestamptz := now() - interval '7 days'; today date := (now() at time zone 'Asia/Kolkata')::date;
  n jsonb; seq jsonb; team jsonb; cd jsonb; ag jsonb := '{}'::jsonb; jobs jsonb := '{}'::jsonb; fl jsonb; bad jsonb := '[]'::jsonb; top bigint; h int; hs int; he int;
  mk text[] := (select array_agg(distinct name) from public.wa_templates where category = 'MARKETING');
begin
  if not public.is_mgr() then raise exception 'managers only'; end if;
  with a as materialized (
    select lead_id, kind, text, data from public.activities
     where created_at > t0 and (text like 'Nurture: %' or text like 'Asked on WhatsApp%' or text in ('AI reply', 'Away message', 'Training video sent (automatic)', 'Poster sent (they wrote first)')
       or text like 'WhatsApp is blocking marketing%' or text like 'New batch added:%' or text like 'AI call started automatically%'
       or text like 'Course linked automatically%' or text like 'Added to campaign%' or text like 'WhatsApp reply%'
       or text like 'Lead called and the call was missed%' or kind in ('enquiry', 'created') or text like 'Moved from the contact list%' or data ?| array['ask_screen', 'notnow', 'pay_alert'])
  )
  select jsonb_build_object(
           'ask_city', count(*) filter (where text like 'Asked on WhatsApp which%'), 'ask_place', count(*) filter (where text like 'Asked on WhatsApp where%'),
           'ask_screen', count(distinct lead_id) filter (where data ? 'ask_screen'), 'agent', count(*) filter (where text = 'AI reply'), 'away', count(*) filter (where text = 'Away message'),
           'video', count(*) filter (where text = 'Training video sent (automatic)'), 'poster', count(*) filter (where text = 'Poster sent (they wrote first)'), 'blocked', count(*) filter (where text like 'WhatsApp is blocking%'),
           'newbatch', count(*) filter (where text like 'New batch added:%'), 'notnow', count(*) filter (where data ? 'notnow'), 'payalert', count(*) filter (where data ? 'pay_alert'),
           'backup', count(*) filter (where text like 'AI call started automatically%'), 'autolink', count(*) filter (where text like 'Course linked%' or text like 'Added to campaign%'),
           'stop', count(*) filter (where text like 'WhatsApp reply%do not contact%'), 'callback', count(*) filter (where text like 'Lead called and%'),
           'replies', count(*) filter (where text like 'WhatsApp reply%'), 'again', count(distinct lead_id) filter (where kind = 'enquiry'), 'oldc', count(*) filter (where text like 'Moved from the contact list%'),
           'newchat', count(*) filter (where kind = 'created' and text in ('Interakt message', 'WhatsApp message'))),
         (select jsonb_object_agg(z.k, z.c) from (
            select coalesce(x.data->>'seq', s.id::text) k, count(*) c from a x
              left join public.nurture_sequences s on x.data->>'seq' is null and s.name = btrim(split_part(substring(x.text from 10), ' · step ', 1))
             where x.text like 'Nurture: %' and coalesce(x.data->>'seq', s.id::text) is not null group by 1) z)
    into n, seq from a;
  select jsonb_build_object('hot', count(*) filter (where body like '🔥%'), 'speed', count(*) filter (where body like '⏱%'), 'late', count(*) filter (where body like '⚠ Auto alert%'),
                            'summary', count(*) filter (where body like '☀ Good morning%' or body like '📊 Team summary%'))
    into team from public.team_messages where created_at > t0 and (body like '🔥%' or body like '⏱%' or body like '⚠ Auto alert%' or body like '☀%' or body like '📊%');
  n := n || team || (select jsonb_build_object('new_leads', count(*) filter (where assigned_to is not null), 'facebook', count(*) filter (where created_by is null and source ~* 'facebook|instagram'),
                              'web', count(*) filter (where created_by is null and source !~* '(facebook|instagram|interakt|whatsapp|incoming)'),
                              'answers', count(*) filter (where created_by is null and (coalesce(screen_dates, '') <> '' or coalesce(screen_fee, '') <> '')))
                       from public.leads where created_at > t0 and not coalesce(contact_only, false))
         || jsonb_build_object('dnd', (select count(*) from public.leads where dnd),
              'noanswer', (select count(*) from public.calls where started_at > t0 and note = 'Auto: call did not connect'),
              'phone', (select count(*) from public.calls where started_at > t0 and source = 'phone'),
              -- people whose last marketing message was blocked in the past week and who have not written since (as wa_marketing_pause)
              'paused_now', (select count(*) from (select distinct on (w.lead_id) w.lead_id, w.created_at, w.status from public.wa_messages w
                                where w.direction = 'out' and w.created_at > now() - interval '6 days 20 hours' and w.template_name = any(mk)
                                  and (w.status <> 'failed' or w.error ~* '(healthy ecosystem|part of an experiment|stop receiving marketing|WhatsApp Opted)')
                                order by w.lead_id, w.created_at desc) p
                              where p.status = 'failed' and not exists (select 1 from public.wa_messages i where i.lead_id = p.lead_id and i.direction = 'in' and i.created_at > p.created_at)));

  -- batch reminders: the next one for each city (7, 3 and 1 days before; Gold Audit 7 and 3)
  select jsonb_agg(jsonb_build_object('campaign_id', c.campaign_id, 'city', c.city, 'kind', c.kind, 'active', c.active and coalesce(s.active, false), 'seq', c.sequence_id,
           'paid', coalesce(ps.active, false), 'paid_seq', c.paid_sequence_id, 'batch', b.starts, 'next', x.d, 'before', b.starts - x.d) order by x.d nulls last, c.city) into cd
    from public.batch_countdown c left join public.nurture_sequences s on s.id = c.sequence_id left join public.nurture_sequences ps on ps.id = c.paid_sequence_id
    left join lateral (select t.uid, t.starts from public.training_batches t where t.title ~* c.title_match and t.starts > today order by t.starts limit 1) b on true
    left join lateral (select b.starts - k as d from unnest(case when c.kind = 'gac' then array[7, 3, 1] else array[7, 3] end) k
                        where b.starts - k >= today and not (c.sent ? (b.uid || ':' || k)) order by k desc limit 1) x on true;

  -- people in each flow: how many wait for each message, and how many are finished or stopped
  select jsonb_object_agg(q.sequence_id, jsonb_build_object('active', q.active, 'ended', q.ended, 'wait', q.w)) into fl from (
    select g.sequence_id, coalesce(sum(g.c) filter (where g.st), 0) active, coalesce(sum(g.c) filter (where not g.st), 0) ended,
           coalesce(jsonb_object_agg(g.step, g.c) filter (where g.st), '{}'::jsonb) w
      from (select e.sequence_id, e.status = 'active' st, case when e.status = 'active' then e.step else 0 end step, count(*) c
              from public.nurture_enrollments e group by 1, 2, 3) g group by g.sequence_id) q;

  if to_regclass('public.support_agent_config') is not null then
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into ag from public.support_agent_config where key in ('enabled', 'whatsapp_mode');
  end if;
  if to_regclass('cron.job_run_details') is not null then
    select max(runid) into top from cron.job_run_details;
    select coalesce(jsonb_object_agg(j.jobname, jsonb_build_object('at', d.start_time, 'ok', d.status = 'succeeded'
             -- a job that failed only because its function was missing, and the function is there now, is waiting for its next run
             or (d.return_message like '%does not exist%' and to_regproc('public.' || coalesce(substring(d.return_message from 'function (?:public\.)?([a-z_]+)\('), '-')) is not null))), '{}'::jsonb)
      into jobs from cron.job j
      left join lateral (select r.start_time, r.status, r.return_message from cron.job_run_details r   -- left: a new job that has not run yet is listed without a time
                     where r.jobid = j.jobid and r.runid > top - 9000 and r.status in ('succeeded', 'failed') order by r.runid desc limit 1) d on true
     where j.active;
  end if;
  -- what the schedule itself cannot see: a Facebook page or the calendar that answers with an error, messages that are stuck
  select coalesce(jsonb_agg(jsonb_build_object('k', 'fb', 'name', l.name)), '[]'::jsonb) into bad from public.lead_sources l where l.active and l.kind = 'facebook' and coalesce(l.last_error, '') <> '';
  if to_regclass('public.training_cal_config') is not null then
    select bad || coalesce(jsonb_agg(jsonb_build_object('k', 'cal')), '[]'::jsonb) into bad from public.training_cal_config where coalesce(last_error, '') <> '';
  end if;
  select coalesce((data->'nurture'->>'startHour')::int, 9), coalesce((data->'nurture'->>'endHour')::int, 20) into hs, he from public.settings where id = 1;
  h := extract(hour from now() at time zone 'Asia/Kolkata');
  if h > hs and h < he and (select count(*) from public.nurture_enrollments e join public.nurture_sequences s on s.id = e.sequence_id and s.active
                             where e.status = 'active' and e.next_at < now() - interval '45 minutes') > 5 then bad := bad || '[{"k": "stuck"}]'::jsonb; end if;
  return jsonb_build_object('at', now(), 'bad', bad, 'n', n, 'sent', coalesce(seq, '{}'::jsonb), 'countdown', coalesce(cd, '[]'::jsonb), 'flows', coalesce(fl, '{}'::jsonb), 'agent', ag, 'jobs', jobs);
end $$;
revoke execute on function public.automation_overview() from anon, public;
grant execute on function public.automation_overview() to authenticated;

-- Batch reminders are switched on and off through their own flows (nurture_sequences.active). batch_countdown.active is left
-- alone: it also decides whether people who wanted a later batch come back when a new batch is added (batch_winback).
drop function if exists public.automation_countdown_set(uuid, boolean);

-- Save a flow's messages. p_from says, for each new message, which old one it was (-1 = a new one), so everyone who is
-- part-way keeps their place: next comes the first message after the last one they already had, on its own day. When a
-- message they had is moved to a later day, they go on with the ones in between, and the sender leaves out the moved one.
-- People still waiting for the first message keep their time (contact lists are spread over several days).
create or replace function public.nurture_steps_save(p_seq uuid, p_steps jsonb, p_from int[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; len int; old jsonb;
begin
  if not public.is_admin() then raise exception 'only admins can change automations'; end if;
  if jsonb_typeof(coalesce(p_steps, 'null'::jsonb)) <> 'array' then raise exception 'the messages could not be read'; end if;
  len := jsonb_array_length(p_steps);
  if len <> coalesce(array_length(p_from, 1), 0) then raise exception 'the messages could not be read'; end if;
  select coalesce(steps, '[]'::jsonb) into old from public.nurture_sequences where id = p_seq for update;
  if not found then raise exception 'flow not found'; end if;
  with m as (   -- the place after the last message they already had, so that nothing is sent twice or left out
    -- ("had" = messages 0 … step - 1), but never past one they have not had
    select e.id, least(coalesce((select max(f.i)::int from unnest(p_from) with ordinality f(o, i) where f.o >= 0 and f.o < e.step), 0),
                       coalesce((select min(f.i)::int - 1 from unnest(p_from) with ordinality f(o, i) where f.o >= e.step), len)) st
      from public.nurture_enrollments e where e.sequence_id = p_seq and e.status = 'active'
  ), x as (
    select m.id, m.st, e.step > 0 and m.st < len
             and (p_from[m.st + 1] is distinct from e.step or p_steps->m.st->>'day' is distinct from old->e.step->>'day') as replan
      from m join public.nurture_enrollments e on e.id = m.id
  )
  update public.nurture_enrollments e
     set step = x.st,
         next_at = case when x.replan then greatest(now(), coalesce(e.last_sent_at, e.enrolled_at) + interval '1 hour',
                          e.enrolled_at + coalesce(nullif(p_steps->x.st->>'day', '')::float8, 0) * interval '1 day') else e.next_at end
    from x where x.id = e.id and (x.st <> e.step or x.replan);
  get diagnostics n = row_count;
  update public.nurture_sequences set steps = p_steps where id = p_seq;
  return n;
end $$;
revoke execute on function public.nurture_steps_save(uuid, jsonb, int[]) from anon, public;
grant execute on function public.nurture_steps_save(uuid, jsonb, int[]) to authenticated;

notify pgrst, 'reload schema';
