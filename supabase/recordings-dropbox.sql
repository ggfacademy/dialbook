-- Dialbook Pro – call recordings are kept in the owner's Dropbox (CRM/recordings), not in Supabase Storage (27 Dec 2026).
-- Run in Supabase → SQL Editor, after schema.sql. Safe to run again.
--
-- Why: the free Supabase plan allows 1 GB of files and 5 GB of downloads a month, and blocks the whole account when it stays above that.
--
-- The phone app sends a recording straight to Dropbox (30 Dec 2026): the edge function "recordings" gives it a link that works once, for
-- the place chosen here (recording_target), then looks at the file in Dropbox and writes it down (recording_saved).
-- When that does not work, and from older versions of the app, the recording goes to Supabase first.
--
-- Every night GitHub (.github/workflows/recordings.yml, .github/recordings.py) copies the recordings that are in Supabase to Dropbox and
-- compares the checksums. Then the edge function "recordings" looks at every copy again, plays one of them as a test, and only then
-- deletes the copied files from Supabase. "Play recording" in Dialpro gets its link to the file in Dropbox from the same function.

-- 1. Where each recording is -------------------------------------------------------------------------------------------
create table if not exists public.recording_archive (
  path         text primary key,                      -- name in Supabase Storage (bucket "recordings") = calls.recording_path
  dropbox_id   text not null,                         -- Dropbox's own id: still right after the file is renamed or moved there
  dropbox_path text not null,                         -- where it was put: /CRM/recordings/2026-12/2026-12-26 18.31 Name 9198… (Caller) 1a2b3c4d.m4a
  bytes        bigint not null,
  etag         text not null,                         -- Supabase's checksum of the file that was copied; 'direct' = never was in Supabase
  content_hash text not null,                         -- Dropbox's checksum, the same before and after the upload
  copied_at    timestamptz not null default now(),
  cleared_at   timestamptz                            -- deleted from Supabase (or came straight to Dropbox)
);
alter table public.recording_archive enable row level security;
-- who may play it: the same people as in Supabase Storage (policy rec_select in schema.sql)
drop policy if exists ra_select on public.recording_archive;
create policy ra_select on public.recording_archive for select to authenticated using (
  (select public.is_active()) and (
    (select public.is_mgr())
    or split_part(path, '/', 1) = (select auth.uid())::text
    or exists (select 1 from public.calls c join public.leads l on l.id = c.lead_id
                where c.recording_path = recording_archive.path and l.assigned_to = (select auth.uid())
                  and (c.agent_id is null or c.agent_id::text = split_part(recording_archive.path, '/', 1)))));   -- the call it really belongs to
revoke all on public.recording_archive from anon, authenticated;
grant select (path, dropbox_id) on public.recording_archive to authenticated;   -- not dropbox_path: it holds the lead's name and number
grant all on public.recording_archive to service_role;
create index if not exists calls_recording on public.calls(recording_path) where recording_path is not null;

-- 2. For the GitHub job (it connects as the database owner, so these run with the caller's own rights: useless for anybody else) ----
-- a name that Windows and Dropbox accept: no \ / : * ? " < > | , control characters, emojis
create or replace function public.recording_clean(p text, p_max int) returns text
language sql immutable set search_path = public as $$
  select btrim(left(btrim(regexp_replace(regexp_replace(coalesce(p, ''),
    '[\\/:*?"<>|\x01-\x1f\x7f\u200e\u200f\u202a-\u202e\ufe0f\U00010000-\U0010ffff]', ' ', 'g'), '\s+', ' ', 'g')), p_max), ' .')
$$;

-- the ending of a file name, when it is one of a sound file: never a program
create or replace function public.recording_ext(p text) returns text
language sql immutable set search_path = public as $$
  select coalesce(substring(lower(p) from '(?:^|\.)(m4a|mp4|mp3|aac|amr|awb|3gpp?|3ga|ogg|oga|opus|wav|flac|wma|qcp)$'), 'm4a')
$$;

-- where a recording belongs in Dropbox: /CRM/recordings/2026-12/2026-12-26 18.31 Name 9198… (Caller) 1a2b3c4d.m4a (the first 8 letters of the call's id)
create or replace function public.recording_place(p_made timestamptz, p_lead text, p_phone text, p_who text, p_stem text, p_ext text) returns text
language sql stable set search_path = public as $$
  select '/CRM/recordings/' || to_char(p_made at time zone 'Asia/Kolkata', 'YYYY-MM') || '/' || to_char(p_made at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24.MI')
    || coalesce(' ' || nullif(public.recording_clean(p_lead, 40), ''), '') || coalesce(' ' || nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), ''), '')
    || coalesce(' (' || nullif(public.recording_clean(p_who, 20), '') || ')', '') || ' ' || left(public.recording_clean(p_stem, 40), 8) || '.' || p_ext
$$;

-- recordings that have no copy in Dropbox yet (or were uploaded again since), oldest first. The phone app names a file <caller>/<call id>.m4a
-- and may still replace it in the first half hour, so the last hour waits for the next run.
create or replace function public.recordings_todo(p_limit int default 100000) returns jsonb
language sql stable security invoker set search_path = public as $$
  with o as (
    select s.name, s.created_at, (s.metadata->>'size')::bigint as bytes, btrim(s.metadata->>'eTag', '"') as etag,
           split_part(split_part(s.name, '/', 2), '.', 1) as stem, public.recording_ext(s.name) as ext
      from storage.objects s
     where s.bucket_id = 'recordings' and coalesce(s.updated_at, s.created_at) < now() - interval '1 hour'
       and (s.metadata->>'size')::bigint > 0 and coalesce(s.metadata->>'eTag', '') <> ''
       and not exists (select 1 from public.recording_archive a where a.path = s.name
                        and a.etag = btrim(s.metadata->>'eTag', '"') and a.bytes = (s.metadata->>'size')::bigint)
     order by s.created_at, s.name limit greatest(coalesce(p_limit, 0), 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object('path', name, 'bytes', bytes, 'etag', etag,
           'made_at', to_char(made at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'dropbox_path', public.recording_place(made, lead, phone, who, stem, ext)) order by created_at, name), '[]'::jsonb)
    from (select o.*, coalesce(c.started_at, o.created_at) as made, l.name as lead, l.phone, p.name as who
            from o
            left join public.calls c on c.id = case when o.stem ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then o.stem::uuid end
                                    and (c.recording_path = o.name or c.agent_id::text = split_part(o.name, '/', 1))   -- not somebody else's call
            left join public.leads l on l.id = c.lead_id
            left join public.profiles p on p.id = c.agent_id) x
$$;

-- the job reports each checked copy: [{ path, dropbox_id, dropbox_path, bytes, etag, content_hash }]
create or replace function public.recordings_copied(p jsonb) returns int
language sql security invoker set search_path = public as $$
  with i as (
    insert into public.recording_archive(path, dropbox_id, dropbox_path, bytes, etag, content_hash)
    select x->>'path', x->>'dropbox_id', x->>'dropbox_path', (x->>'bytes')::bigint, x->>'etag', x->>'content_hash' from jsonb_array_elements(p) x
    on conflict (path) do update set dropbox_id = excluded.dropbox_id, dropbox_path = excluded.dropbox_path, bytes = excluded.bytes,
      etag = excluded.etag, content_hash = excluded.content_hash, copied_at = now(), cleared_at = null
    returning 1)
  select count(*)::int from i
$$;

-- the Dropbox key of the nightly backup (GitHub secrets), so that Dialpro can play from Dropbox. Encrypted in the Vault, which is not
-- part of the backup. A new key in GitHub reaches Dialpro by itself: the job asks here every night ('same' | 'saved' | 'other'), and
-- replaces another key (p_replace) only after it has read a moved recording with the new one.
create or replace function public.dropbox_key_save(p_app_key text, p_refresh text, p_replace boolean) returns text
language plpgsql security invoker set search_path = public as $$
declare v text; old text; sid uuid;
begin
  if length(coalesce(p_app_key, '')) < 5 or length(coalesce(p_refresh, '')) < 10 then raise exception 'the Dropbox key is empty'; end if;
  v := jsonb_build_object('app_key', p_app_key, 'refresh_token', p_refresh)::text;
  select id, decrypted_secret into sid, old from vault.decrypted_secrets where name = 'dropbox_backup';
  if sid is null then perform vault.create_secret(v, 'dropbox_backup', 'Dropbox key of the nightly backup: plays the call recordings');
  elsif old = v then return 'same';
  elsif not coalesce(p_replace, false) then return 'other';
  else perform vault.update_secret(sid, v);
  end if;
  return 'saved';
end $$;

-- 3. For the edge function "recordings" (service role) ---------------------------------------------------------------------
create or replace function public.dropbox_key() returns jsonb
language sql stable security definer set search_path = public as $$
  -- checked here too: the REVOKE below is lost when schema.sql is run again or a backup is restored
  select decrypted_secret::jsonb from vault.decrypted_secrets where name = 'dropbox_backup' and current_setting('role', true) = 'service_role' limit 1
$$;

-- files that are still in Supabase although exactly this version is in Dropbox
create or replace function public.recordings_to_clear(p_limit int default 200) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select a.path, a.dropbox_id, a.dropbox_path, a.bytes, a.content_hash
      from public.recording_archive a join storage.objects o on o.bucket_id = 'recordings' and o.name = a.path
     where btrim(o.metadata->>'eTag', '"') = a.etag and (o.metadata->>'size')::bigint = a.bytes
       and current_setting('role', true) = 'service_role'   -- it shows names and numbers
     order by a.copied_at, a.path limit least(greatest(coalesce(p_limit, 0), 0), 500)) x
$$;

-- asked again right before deleting: which of these are still exactly the files that were copied
create or replace function public.recordings_unchanged(p_paths text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(a.path order by a.path), '{}') from public.recording_archive a join storage.objects o on o.bucket_id = 'recordings' and o.name = a.path
   where a.path = any(p_paths) and btrim(o.metadata->>'eTag', '"') = a.etag and (o.metadata->>'size')::bigint = a.bytes
$$;

-- a copy that is missing or changed in Dropbox is forgotten, so that the next run copies the recording again; only while the original is still in Supabase
create or replace function public.recordings_forget(p_paths text[]) returns int
language sql security definer set search_path = public as $$
  with d as (
    delete from public.recording_archive a using storage.objects o
     where a.path = any(p_paths) and o.bucket_id = 'recordings' and o.name = a.path
       and btrim(o.metadata->>'eTag', '"') = a.etag and (o.metadata->>'size')::bigint = a.bytes
    returning 1)
  select count(*)::int from d
$$;

-- after deleting: only what is really gone from Supabase is marked
create or replace function public.recordings_cleared(p_paths text[]) returns int
language sql security definer set search_path = public as $$
  with u as (
    update public.recording_archive a set cleared_at = now()
     where a.path = any(p_paths) and not exists (select 1 from storage.objects o where o.bucket_id = 'recordings' and o.name = a.path)
    returning 1)
  select count(*)::int from u
$$;

-- Straight from the phone. Where the recording of this person's own call belongs; nothing (null) for somebody else's call or a closed account.
-- done = exactly this recording is there already (the phone did not get the answer and asks again).
create or replace function public.recording_target(p_user uuid, p_call uuid, p_ext text, p_hash text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('path', x.path, 'made_at', to_char(x.started_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'dropbox_path', public.recording_place(x.started_at, x.lead, x.phone, x.who, x.id::text, x.ext),
           'done', x.recording_path is not distinct from x.path and exists (select 1 from public.recording_archive a where a.path = x.path and a.content_hash = p_hash))
    from (select c.id, c.started_at, c.recording_path, l.name as lead, l.phone, p.name as who, public.recording_ext(p_ext) as ext,
                 c.agent_id || '/' || c.id || '.' || public.recording_ext(p_ext) as path      -- the same name as in Supabase Storage
            from public.calls c join public.profiles p on p.id = c.agent_id and p.active left join public.leads l on l.id = c.lead_id
           where c.id = p_call and c.agent_id = p_user) x
   where current_setting('role', true) = 'service_role'   -- it shows names and numbers
$$;

-- The recording is in Dropbox: written down and tied to the call. p_place is what Dropbox says about the file; only a file of this very call
-- is accepted (its name ends with the call's id), so nobody can make Dialpro play another file of the owner's Dropbox.
create or replace function public.recording_saved(p_user uuid, p_call uuid, p_ext text, p_id text, p_place text, p_bytes bigint, p_hash text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_path text;
begin
  if current_setting('role', true) is distinct from 'service_role' then raise exception 'not allowed'; end if;
  if coalesce(p_place, '') !~* ('^/CRM/recordings/\d{4}-\d{2}/[^/]* ' || left(p_call::text, 8) || '\.[a-z0-9]{2,4}$') or coalesce(p_bytes, 0) <= 0 then return false; end if;
  select c.agent_id || '/' || c.id || '.' || public.recording_ext(p_ext) into v_path
    from public.calls c join public.profiles p on p.id = c.agent_id and p.active where c.id = p_call and c.agent_id = p_user;
  if v_path is null then return false; end if;
  insert into public.recording_archive(path, dropbox_id, dropbox_path, bytes, etag, content_hash, cleared_at)
  values (v_path, p_id, p_place, p_bytes, 'direct', p_hash, now())
  on conflict (path) do update set dropbox_id = excluded.dropbox_id, dropbox_path = excluded.dropbox_path, bytes = excluded.bytes,
    etag = excluded.etag, content_hash = excluded.content_hash, copied_at = now(), cleared_at = now();
  update public.calls set recording_path = v_path where id = p_call and recording_path is distinct from v_path;
  return true;
end $$;

-- numbers only, for the job's public log
create or replace function public.recordings_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'in_supabase', (select count(*) from storage.objects where bucket_id = 'recordings'),
    'in_supabase_mb', (select round(coalesce(sum((metadata->>'size')::bigint), 0) / 1e6, 1) from storage.objects where bucket_id = 'recordings'),
    'not_copied', (select count(*) from storage.objects s where s.bucket_id = 'recordings' and not exists (select 1 from public.recording_archive a
                     where a.path = s.name and a.etag = btrim(s.metadata->>'eTag', '"') and a.bytes = (s.metadata->>'size')::bigint)),
    'in_dropbox', (select count(*) from public.recording_archive), 'in_dropbox_mb', (select round(coalesce(sum(bytes), 0) / 1e6, 1) from public.recording_archive),
    'only_in_dropbox', (select count(*) from public.recording_archive where cleared_at is not null))
$$;

-- the job's own password for the edge function (made here, never shown)
insert into public.integration_secrets(key, value)
values ('recordings_job', jsonb_build_object('token', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
on conflict (key) do nothing;

-- 4. Nobody else may call these ----------------------------------------------------------------------------------------------
revoke execute on function public.recording_clean(text, int), public.recording_ext(text), public.recording_place(timestamptz, text, text, text, text, text),
  public.recording_target(uuid, uuid, text, text), public.recording_saved(uuid, uuid, text, text, text, bigint, text), public.recordings_todo(int), public.recordings_copied(jsonb),
  public.dropbox_key_save(text, text, boolean), public.dropbox_key(), public.recordings_to_clear(int), public.recordings_unchanged(text[]),
  public.recordings_forget(text[]), public.recordings_cleared(text[]), public.recordings_state() from public, anon, authenticated, service_role;
grant execute on function public.dropbox_key(), public.recordings_to_clear(int), public.recordings_unchanged(text[]), public.recordings_forget(text[]),
  public.recordings_cleared(text[]), public.recordings_state(), public.recording_target(uuid, uuid, text, text),
  public.recording_saved(uuid, uuid, text, text, text, bigint, text) to service_role;

notify pgrst, 'reload schema';
