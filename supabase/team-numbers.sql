-- Dialbook Pro – people with several mobile numbers, and people who left the team (28 Dec 2026).
-- Run in Supabase → SQL Editor, after team.sql. Safe to run again.
--
-- 1. The login email belongs to a mobile number (<number>@company). When a caller also handles other numbers, those are saved in
--    profiles.more_phones, and the email of each of them opens the same Dialpro (function login_email, used by the website and the
--    phone app when signing in). So one person stays one person: one list of leads, one line in the reports.
-- 2. Someone who left is blocked (active = false) but keeps their name, calls and closed leads in the reports. left_at tells them
--    apart from new people who wait for approval, so that nobody rejects (= deletes) them by mistake.

alter table public.profiles add column if not exists more_phones text[] not null default '{}';
alter table public.profiles add column if not exists left_at timestamptz;

create or replace function public.profiles_numbers() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_no text; v_who text;
begin
  -- only admins decide about extra numbers and about who left
  if auth.uid() is not null and not public.is_admin() then
    new.more_phones := case when tg_op = 'UPDATE' then old.more_phones else '{}' end;
    new.left_at := case when tg_op = 'UPDATE' then old.left_at end;
    return new;
  end if;
  -- ten digits each, no doubles, not the main number again
  new.more_phones := coalesce((select array_agg(z.x order by z.o) from (
      select right(regexp_replace(u.y, '\D', '', 'g'), 10) as x, min(u.o) as o from unnest(coalesce(new.more_phones, '{}')) with ordinality u(y, o) group by 1) z
    where length(z.x) = 10 and z.x <> right(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), 10)), '{}');
  if new.active and cardinality(new.more_phones) > 0 then
    select n.x, p.name into v_no, v_who from unnest(new.more_phones) n(x) join public.profiles p on p.id <> new.id and p.active
       and (right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = n.x or n.x = any(p.more_phones)) limit 1;
    if v_no is not null then raise exception 'The number % already belongs to %.', v_no, v_who using errcode = 'P0001'; end if;
  end if;
  if new.active then new.left_at := null;
  elsif tg_op = 'UPDATE' and old.active and new.left_at is null then new.left_at := now();
  end if;
  return new;
end $$;
-- "zz": after protect_profile, which undoes changes of role and active by others
create or replace trigger zz_profiles_numbers before insert or update on public.profiles for each row execute function public.profiles_numbers();

-- the email to sign in with: normally the one that was typed; for an extra number the email of the person's own login.
-- It answers people who are not signed in yet, so it only ever turns an extra number into that person's login email.
create or replace function public.login_email(p_email text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select lower(u.email) from public.profiles p join auth.users u on u.id = p.id
     where p.active and split_part(t.e, '@', 1) = any(p.more_phones) and split_part(t.e, '@', 2) = split_part(lower(u.email), '@', 2)
       and not exists (select 1 from auth.users x where lower(x.email) = t.e)
     limit 1), btrim(p_email))
    from (select lower(btrim(coalesce(p_email, ''))) as e) t
$$;
revoke execute on function public.profiles_numbers() from public, anon, authenticated;
revoke execute on function public.login_email(text) from public;
grant execute on function public.login_email(text) to anon, authenticated;

notify pgrst, 'reload schema';
