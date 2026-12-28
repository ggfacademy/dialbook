-- Dialbook Pro – people with several mobile numbers, and people who left the team (28 Dec 2026).
-- Run in Supabase → SQL Editor, after team.sql and no-lang.sql. Safe to run again.
--
-- 1. The login email belongs to a mobile number (<number>@company). When a caller also handles other numbers, those are saved in
--    profiles.more_phones, and the email of each of them opens the same Dialpro (function login_email, used by the website and the
--    phone app when signing in). So one person stays one person: one list of leads, one line in the reports.
-- 2. Someone who left is blocked (active = false) but keeps their name, calls and closed leads in the reports. left_at tells them
--    apart from new people who wait for approval, so that nobody rejects (= deletes) them by mistake.
-- 3. Their open leads must be given to others. Closed ones stay with their name, but when such a customer comes back (a form again,
--    a tap on WhatsApp, a call, the status set by hand) the lead goes to someone who is here (trigger leads_owner_left).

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
       and not exists (select 1 from auth.users x join public.profiles q on q.id = x.id and q.active where lower(x.email) = t.e)   -- someone who left, or a new sign-up nobody approved, doesn't count
     limit 1), btrim(p_email))
    from (select lower(btrim(coalesce(p_email, ''))) as e) t
$$;
revoke execute on function public.profiles_numbers() from public, anon, authenticated;
revoke execute on function public.login_email(text) from public;
grant execute on function public.login_email(text) to anon, authenticated;

-- An open lead never stays with someone who can't sign in: nobody would call. It goes to the caller who brought it back when they
-- take its language (a manager only after a call of their own), else by the rules of Settings → Lead assignment. The same for a closed
-- lead without a telecaller that is opened again.
create or replace function public.leads_owner_left() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_left text; v_why text; v_who uuid; v_me uuid := auth.uid();
begin
  if new.stage in ('won', 'lost') or coalesce(new.contact_only, false) or coalesce(new.dnd, false) then return new; end if;
  if new.assigned_to is null then
    if old.stage not in ('won', 'lost') then return new; end if;   -- an open lead may be "Unassigned" on purpose
    v_why := 'it had no telecaller';
  else
    select name into v_left from public.profiles where id = new.assigned_to and not active;
    if not found then return new; end if;
    v_why := coalesce(v_left, 'the telecaller') || ' left the team';
  end if;
  select p.id into v_who from public.profiles p where p.id = v_me and p.active and not public.agent_refuses(p.id, new.campaign_id, new.language)
     and (p.role = 'telecaller' or (p.role = 'manager' and exists (select 1 from public.calls k where k.lead_id = new.id and k.agent_id = p.id and k.created_at > now() - interval '1 day')));
  v_who := coalesce(v_who, public.pick_assignee(new.language, new.source, new.campaign_id));
  if v_who is null then   -- nobody can take it now (everyone on leave, or automatic assignment is off): "Unassigned", where managers see it
    if new.assigned_to is not null then
      insert into public.activities(lead_id, actor_id, kind, text, data) values (new.id, v_me, 'assign', v_why || ', and nobody could take this lead automatically. Please assign it.',
        jsonb_build_object('from', new.assigned_to, 'to', '', 'auto', true, 'note', v_why));
      new.assigned_to := null;
    end if;
    return new;
  end if;
  insert into public.activities(lead_id, actor_id, kind, text, data) values (new.id, v_me, 'assign',
    'Given to ' || coalesce((select name from public.profiles where id = v_who), 'a telecaller') || ' automatically: ' || v_why,
    jsonb_build_object('from', new.assigned_to, 'to', v_who, 'auto', true, 'note', v_why));
  if v_who is distinct from v_me then
    new.next_follow_up_at := coalesce(new.next_follow_up_at, now());
    if exists (select 1 from public.profiles where id = v_me and role = 'telecaller') then perform public.tell_new_owner(new.id, v_who, v_why); end if;
  end if;
  new.assigned_to := v_who;
  return new;
end $$;
revoke execute on function public.leads_owner_left() from public, anon, authenticated;
-- after leads_before_update (which undoes changes of the owner by telecallers), before leads_zz_dnd
create or replace trigger leads_zy_owner_left before update on public.leads for each row execute function public.leads_owner_left();

-- "🔥 … tapped … on WhatsApp. Please call now": to the person who has the lead now, after the change above (function from ai-backup.sql and wa-screening.sql)
do $do$
declare d text := pg_get_functiondef('public.wa_reply_auto()'::regprocedure); a text := 'if a in (''yes'', ''pay'', ''call'') and l.stage <> ''won''';
begin
  if position('may just have gone to someone else' in d) = 0 then
    if position(a in d) = 0 then raise exception 'wa_reply_auto: the alert line was not found'; end if;
    execute replace(d, a, 'select assigned_to into l.assigned_to from public.leads where id = l.id;   -- it may just have gone to someone else' || chr(10) || '  ' || a);
  end if;
end $do$;

notify pgrst, 'reload schema';
