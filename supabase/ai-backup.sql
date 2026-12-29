-- AI backup calls for hot leads.
-- When a customer taps Interested / Reserve my seat (or Send payment link, Call me) on a WhatsApp message:
--   1. the lead becomes Hot (and Interested / Payment pending, as before) with a "call now" follow-up, and its
--      telecaller gets a team-chat message right away;
--   2. if nobody has called them within the waiting time (working time only: between the AI start and stop hours, so
--      nights don't count), the AI agent calls them once (Bolna, through the "ai" edge function, which pg_cron calls
--      every 5 minutes). Never in the first 30 minutes of the day, so the team gets the morning start for these leads.
-- Settings → AI calling (settings.data.ai.backup): enabled, minutes (300 = 5 hours), dailyCap (30). AI calls only go out between
-- the AI start and stop hours, never to "do not contact" or converted leads, and stop for the day after 3 calls in a
-- row that Bolna refused (for example while the Bolna account cannot call), so a problem can't use up the balance.
-- This replaces wa_reply_auto from conversion-boost.sql.

-- 0. Backup calls are marked on their record (Bolna's results overwrite ai_calls.raw, so not there)
alter table public.ai_calls add column if not exists auto boolean not null default false;

-- 1. A tap makes the lead Hot and alerts its telecaller
-- (batch-files.sql corrects one of its notes: run that file again after this one)
create or replace function public.wa_reply_auto() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text; l public.leads; note text; ai jsonb; snd uuid; mins int; ai_on boolean; wait text;
begin
  if new.direction <> 'in' or new.lead_id is null then return new; end if;
  a := public.wa_reply_action(new.body);
  if a is null then return new; end if;
  select * into l from public.leads where id = new.lead_id;
  if not found then return new; end if;
  if a = 'yes' then
    if l.stage in ('new', 'contacted', 'followup', 'lost') then
      update public.leads set stage = 'interested', priority = 'hot', next_follow_up_at = now() where id = l.id;
      note := 'Interested – call now';
    else update public.leads set priority = 'hot', next_follow_up_at = now() where id = l.id and stage <> 'won'; note := 'call now'; end if;
  elsif a = 'pay' then
    if l.stage not in ('won', 'negotiation') then
      update public.leads set stage = 'negotiation', priority = 'hot', next_follow_up_at = now() where id = l.id;
      note := 'Payment pending – payment details sent';
    else update public.leads set priority = 'hot', next_follow_up_at = now() where id = l.id and stage <> 'won'; note := 'call now'; end if;
  elsif a = 'call' then
    update public.leads set priority = 'hot', next_follow_up_at = now() where id = l.id and stage not in ('won', 'lost'); note := 'call now';
  elsif a = 'stop' then
    update public.leads set dnd = true, next_follow_up_at = null where id = l.id;
    update public.nurture_enrollments set status = 'stopped', stop_reason = 'replied STOP' where lead_id = l.id and status = 'active';
    note := 'do not contact (messages stopped)';
  elsif a = 'no' then
    if l.stage in ('new', 'contacted', 'followup', 'interested') then
      update public.leads set stage = 'lost', lost_reason = 'Not interested now', lost_at = now(), next_follow_up_at = null where id = l.id;
      note := 'Lost (not interested)';
    end if;
  elsif a = 'later' then   -- the dates don't suit: tag for the next batch
    if l.stage not in ('won') then
      update public.leads set tags = array_append(array_remove(coalesce(tags, '{}'), 'Next batch'), 'Next batch'), next_follow_up_at = null
       where id = l.id;
      note := 'wants a later batch (tagged “Next batch”)';
    end if;
  end if;
  if note is not null then
    insert into public.activities(lead_id, kind, text) values (l.id, 'note', 'WhatsApp reply “' || left(btrim(new.body), 30) || '” → ' || note);
  end if;

  -- Tell the lead's telecaller now (once in 2 hours per lead)
  if a in ('yes', 'pay', 'call') and l.stage <> 'won' and not coalesce(l.dnd, false) and l.assigned_to is not null
     and exists (select 1 from public.profiles p where p.id = l.assigned_to and p.active)
     and not exists (select 1 from public.team_messages t where t.lead_id = l.id and t.body like '🔥%' and t.created_at > now() - interval '2 hours') then
    select coalesce(data->'ai', '{}'::jsonb) into ai from public.settings where id = 1;
    ai_on := coalesce((ai->>'enabled')::boolean, true) and coalesce((ai->'backup'->>'enabled')::boolean, false);
    mins := coalesce((ai->'backup'->>'minutes')::int, 30);
    wait := case when mins >= 60 and mins % 60 = 0 then (mins / 60) || case when mins = 60 then ' hour' else ' hours' end else mins || ' minutes' end;
    select coalesce(nullif(s.data->'speedToLead'->>'sender', '')::uuid,
                    (select id from public.profiles where role = 'admin' and active order by created_at limit 1))
      into snd from public.settings s where s.id = 1;
    if snd is not null and snd <> l.assigned_to then
      insert into public.team_messages(channel, sender_id, body, lead_id)
      values (public.team_dm(snd, l.assigned_to), snd,
              '🔥 ' || coalesce(nullif(l.name, ''), l.phone) || ' tapped “' || left(btrim(new.body), 30) || '” on WhatsApp. Please call now' ||
              case when ai_on then ' (within ' || wait || ' of working time, otherwise the AI agent calls them).' else '.' end,
              l.id);
    end if;
  end if;
  return new;
exception when others then raise warning 'wa_reply_auto: %', sqlerrm; return new;
end $$;
drop trigger if exists wa_reply_auto on public.wa_messages;
create trigger wa_reply_auto after insert on public.wa_messages for each row execute function public.wa_reply_auto();

-- 2. Which hot leads the AI calls now (used by the "ai" edge function, action "auto").
--    Working minutes between two times: only the part of each day between the start and stop hours (IST) counts.
create or replace function public.ai_work_minutes(p_from timestamptz, p_to timestamptz, p_sh int, p_eh int) returns numeric
language sql immutable as $$
  select coalesce(sum(greatest(0, extract(epoch from
           least(p_to, ((d + make_interval(hours => p_eh)) at time zone 'Asia/Kolkata'))
         - greatest(p_from, ((d + make_interval(hours => p_sh)) at time zone 'Asia/Kolkata'))) / 60)), 0)
    from generate_series(date_trunc('day', p_from at time zone 'Asia/Kolkata'), date_trunc('day', p_to at time zone 'Asia/Kolkata'), interval '1 day') d
$$;

create or replace function public.ai_backup_pick(p_limit int default 5) returns setof uuid
language plpgsql security definer set search_path = public as $$
declare ai jsonb; b jsonb; mins int; cap int; sh int; eh int; now_ist timestamp; day0 timestamptz; day_start timestamptz;
        used int; refused int; n int;
begin
  select coalesce(data->'ai', '{}'::jsonb) into ai from public.settings where id = 1;
  b := coalesce(ai->'backup', '{}'::jsonb);
  if coalesce((ai->>'enabled')::boolean, true) = false or coalesce((b->>'enabled')::boolean, false) = false then return; end if;
  mins := greatest(coalesce((b->>'minutes')::int, 30), 5);
  cap := coalesce((b->>'dailyCap')::int, 30);
  sh := coalesce((ai->>'startHour')::int, 10); eh := coalesce((ai->>'endHour')::int, 19);
  now_ist := now() at time zone 'Asia/Kolkata';
  if extract(hour from now_ist) < sh or extract(hour from now_ist) >= eh then return; end if;
  day0 := date_trunc('day', now_ist) at time zone 'Asia/Kolkata';
  day_start := (date_trunc('day', now_ist) + make_interval(hours => sh)) at time zone 'Asia/Kolkata';
  if now() < day_start + interval '30 minutes' then return; end if;   -- the team gets the first half hour of the day
  select count(*) into used from public.ai_calls where auto and created_at >= day0;
  n := least(greatest(coalesce(p_limit, 5), 1), cap - used);
  if n <= 0 then return; end if;
  -- the last 3 backup calls today were all refused by Bolna (no call placed): stop for today
  select count(*) filter (where x.status = 'failed' and x.execution_id is null) into refused
    from (select status, execution_id from public.ai_calls where auto and created_at >= day0
           order by created_at desc limit 3) x;
  if refused >= 3 then return; end if;
  return query
  select h.lead_id from (
    select distinct on (m.lead_id) m.lead_id, m.created_at as tapped
      from public.wa_messages m
     where m.direction = 'in' and m.lead_id is not null and m.created_at > now() - interval '4 days'
       and public.wa_reply_action(m.body) in ('yes', 'pay', 'call')
     order by m.lead_id, m.created_at desc) h
  join public.leads l on l.id = h.lead_id
  where l.stage not in ('won', 'lost') and not coalesce(l.dnd, false) and length(coalesce(l.phone_key, '')) = 10
    and l.pay_alert_at is null   -- may have paid: a person checks that first (payment-alert.sql)
    and not ('Test lead' = any(coalesce(l.tags, '{}')))
    and (l.campaign_id is null or exists (select 1 from public.campaigns c where c.id = l.campaign_id and coalesce(c.ai_agent_id, '') <> ''))   -- only programs that have an AI caller of their own
    and public.ai_work_minutes(h.tapped, now(), sh, eh) >= mins
    and not exists (select 1 from public.calls c where c.lead_id = l.id and c.started_at >= h.tapped)
    and not exists (select 1 from public.ai_calls a where a.lead_id = l.id and a.created_at >= h.tapped)
  order by h.tapped
  limit n;
end $$;
revoke execute on function public.ai_backup_pick(int) from anon, authenticated, public;
grant execute on function public.ai_backup_pick(int) to service_role;

-- 3. On, with 30 minutes and at most 30 calls a day (only if not set yet; changed to 5 hours on 3 Dec 2026)
update public.settings
   set data = jsonb_set(data, '{ai,backup}', '{"enabled": true, "minutes": 30, "dailyCap": 30}'::jsonb, true)
 where id = 1 and data->'ai'->'backup' is null;

-- 4. Every 5 minutes during the day (the function itself checks the AI calling hours)
select cron.unschedule('ai-backup') where exists (select 1 from cron.job where jobname = 'ai-backup');
select cron.schedule('ai-backup', '4-59/5 4-13 * * *', $cron$
  select net.http_post(
    url := 'https://yyrovakknsuanlolrlth.supabase.co/functions/v1/ai',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select value->>'token' from public.integration_secrets where key = 'nurture_cron')),
    body := '{"action":"auto"}'::jsonb)
$cron$);

notify pgrst, 'reload schema';

-- 3 Dec 2026: wait 5 working hours (300 minutes) before the AI calls
update public.settings set data = jsonb_set(data, '{ai,backup,minutes}', '300'::jsonb, true) where id = 1;
