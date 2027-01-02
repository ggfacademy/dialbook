-- =====================================================================
-- Phones and call recordings (Team page, "Phones and call recordings")
--
-- Every phone with the Dialbook app from January 2027 on says by itself which phone it is and whether its call recordings can be
-- saved: model, Android, version of the app, the Phone app that makes the calls, whether Dialbook may read recordings, when the last
-- one was sent and when the phone itself last saved one. No names, no numbers, no file names. The app sends this when something
-- changes, otherwise twice a day (android …/Sync.kt, PhoneReport).
--   phone_report(p)  for the app: the signed-in person's own phone
--   team_phones()    for the Team page, managers and admins only: everybody with their phones, and how many answered calls of the last
--                    7 days have a recording. A phone whose app is too old to report is known from its sign-in.
-- Run once. Safe to run again.
-- =====================================================================
create table if not exists public.phone_status (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  device    text not null,                     -- a random name the app gives itself when it is installed
  model     text not null default '',
  android   text not null default '',
  version   int not null default 0,            -- build number, and the fingerprint of the app's files (download/version.json)
  tree      text not null default '',
  dialer    text not null default '',          -- the Phone app that makes the calls, e.g. com.samsung.android.dialer
  sees_calls boolean not null default true,    -- may Dialbook see the phone's calls, and read its recordings
  can_read  boolean not null default false,
  saving    boolean not null default true,     -- "Saving recordings: On" on the app's Status page
  missing   int not null default 0,            -- answered calls in a row without a recording
  waiting   int not null default 0,            -- recordings that wait to be sent
  last_sent timestamptz,
  newest    timestamptz,                       -- when the phone itself last saved a call recording
  first_at  timestamptz not null default now(),
  seen_at   timestamptz not null default now(),
  primary key (user_id, device)
);
alter table public.phone_status enable row level security;   -- no policies: only the two functions below
revoke all on public.phone_status from anon, authenticated;
grant all on public.phone_status to service_role;

create or replace function public.phone_report(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); dev text := left(btrim(coalesce(p->>'device', '')), 40);
begin
  if dev = '' or not public.is_active() then return; end if;
  -- six phones per person are plenty: a seventh takes the place of the one not seen for longest
  if not exists (select 1 from public.phone_status where user_id = me and device = dev)
     and (select count(*) from public.phone_status where user_id = me) >= 6 then
    update public.phone_status set device = dev, first_at = now()
     where user_id = me and device = (select s.device from public.phone_status s where s.user_id = me order by s.seen_at limit 1);
  end if;
  insert into public.phone_status as s (user_id, device, model, android, version, tree, dialer, sees_calls, can_read, saving, missing, waiting, last_sent, newest)
  values (me, dev, left(coalesce(p->>'model', ''), 60), left(coalesce(p->>'android', ''), 12),
          case when p->>'version' ~ '^\d{1,7}$' then (p->>'version')::int else 0 end, left(coalesce(p->>'tree', ''), 40), left(coalesce(p->>'dialer', ''), 80),
          coalesce(p->>'sees_calls', 'true') <> 'false', coalesce(p->>'can_read', '') = 'true', coalesce(p->>'saving', 'true') <> 'false',
          case when p->>'missing' ~ '^\d{1,7}$' then (p->>'missing')::int else 0 end, case when p->>'waiting' ~ '^\d{1,7}$' then (p->>'waiting')::int else 0 end,
          -- the phone's clock may run ahead
          case when p->>'last_sent' ~ '^\d{12,13}$' then least(to_timestamp((p->>'last_sent')::bigint / 1000.0), now()) end,
          case when p->>'newest' ~ '^\d{12,13}$' then least(to_timestamp((p->>'newest')::bigint / 1000.0), now()) end)
  on conflict (user_id, device) do update set model = excluded.model, android = excluded.android, version = excluded.version, tree = excluded.tree,
    dialer = excluded.dialer, sees_calls = excluded.sees_calls, can_read = excluded.can_read, saving = excluded.saving, missing = excluded.missing, waiting = excluded.waiting,
    last_sent = excluded.last_sent, newest = excluded.newest, seen_at = now();
end $$;
revoke execute on function public.phone_report(jsonb) from public, anon;
grant execute on function public.phone_report(jsonb) to authenticated;

create or replace function public.team_phones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mgr() then raise exception 'Only managers and admins can see the phones'; end if;
  return (
    with c as (   -- calls of the last 7 days that the app logged
      select agent_id, count(*) filter (where duration > 0) answered, count(*) filter (where duration > 0 and recording_path is not null) recorded
        from public.calls where started_at > now() - interval '7 days' and source = 'phone' and agent_id is not null group by 1),
    r as (select agent_id, max(started_at) last_rec from public.calls where recording_path is not null and started_at > now() - interval '120 days' group by 1),
    a as (        -- the app they are signed in with: "Dialpro/1.304 okhttp/…", before 30 December 2026 only "okhttp/…"
      select distinct on (s.user_id) s.user_id, coalesce(substring(s.user_agent from '^Dialpro/1\.(\d{1,7})')::int, 0) version,
             coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at) seen
        from auth.sessions s where s.user_agent ~* '^(okhttp|dialpro)/' order by s.user_id, 3 desc),
    f as (        -- a phone that changed hands counts for whoever has it now
      select distinct on (device) * from public.phone_status where seen_at > now() - interval '30 days' order by device, seen_at desc)
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'app', a.version, 'seen', a.seen, 'answered', coalesce(c.answered, 0), 'recorded', coalesce(c.recorded, 0),
             'last_rec', r.last_rec,
             'phones', coalesce((select jsonb_agg(to_jsonb(f) - 'user_id' order by f.seen_at desc) from f where f.user_id = p.id), '[]'::jsonb)) order by p.created_at), '[]'::jsonb)
      from public.profiles p left join c on c.agent_id = p.id left join r on r.agent_id = p.id left join a on a.user_id = p.id
     where p.active and (p.role <> 'admin' or a.user_id is not null or c.agent_id is not null or exists (select 1 from f where f.user_id = p.id)));
end $$;
revoke execute on function public.team_phones() from public, anon;
grant execute on function public.team_phones() to authenticated;
