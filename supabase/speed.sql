-- Speed fixes (25 Dec 2026). Already applied to the live database; kept here as the record.
-- Safe to run again.

-- 1. Row security checks run once per request instead of once per row.
--    is_mgr(), is_active(), is_admin() and auth.uid() inside a policy were re-run for every row a query looked at.
--    Wrapped as (select ...), Postgres works them out once. Same rules, same rows visible to everyone.
--    (The dashboard's calls query went from about 470 ms to about 30 ms.)
do $$ declare r record; nq text; nw text;
  re constant text := '(?<!SELECT )\m(public\.)?(is_mgr|is_active|is_admin)\(\)|(?<!SELECT )auth\.uid\(\)';
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    nq := case when r.qual is null then null else regexp_replace(r.qual, re, '(select \&)', 'g') end;
    nw := case when r.with_check is null then null else regexp_replace(r.with_check, re, '(select \&)', 'g') end;
    if nq is distinct from r.qual or nw is distinct from r.with_check then
      execute format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename)
        || case when nq is not null then format(' using (%s)', nq) else '' end
        || case when nw is not null then format(' with check (%s)', nw) else '' end;
    end if;
  end loop;
end $$;

-- 2. WhatsApp chat list: count per chat without dragging every message's text through a big sort,
--    then fetch only the last message of the 200 newest chats. Same filters and same results (checked
--    for admin and caller, with every filter). About 9 s before, about 0.2 s after.
create or replace function public.wa_conversations(p_agent uuid default null, p_account uuid default null, p_unread boolean default false, p_search text default '', p_limit integer default 100)
 returns table(lead_id uuid, lead_name text, phone text, assigned_to uuid, last_body text, last_dir text, last_at timestamptz, last_sender uuid, last_account uuid, unread integer, last_in_at timestamptz)
 language plpgsql stable security definer set search_path to 'public'
as $function$
declare mgr boolean := public.is_mgr(); me uuid := auth.uid();
  q text := btrim(coalesce(p_search, '')); d text := right(regexp_replace(coalesce(p_search, ''), '\D', '', 'g'), 10);
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  return query
  with c as (
    select w.lead_id as lid, max(w.created_at) as at_last,
           count(*) filter (where w.direction = 'in' and w.read_at is null)::int as n_unread,
           max(w.created_at) filter (where w.direction = 'in') as in_at
      from public.wa_messages w join public.leads l on l.id = w.lead_id
     where (mgr or l.assigned_to = me or w.sender_id = me)
       and (p_account is null or w.account_id = p_account)
       and (p_agent is null or l.assigned_to = p_agent or w.sender_id = p_agent)
       and (q = '' or l.name ilike '%' || q || '%' or (d <> '' and l.phone_key like '%' || d || '%'))
     group by w.lead_id
    having (not p_unread or count(*) filter (where w.direction = 'in' and w.read_at is null) > 0)
     order by max(w.created_at) desc
     limit greatest(1, least(p_limit, 500))
  )
  select l.id, l.name, l.phone, l.assigned_to, x.body, x.direction, x.created_at, x.sender_id, x.account_id, c.n_unread, c.in_at
    from c join public.leads l on l.id = c.lid
    cross join lateral (
      select w.body, w.direction, w.created_at, w.sender_id, w.account_id from public.wa_messages w
       where w.lead_id = c.lid and w.created_at = c.at_last
         and (mgr or l.assigned_to = me or w.sender_id = me)
         and (p_account is null or w.account_id = p_account)
         and (p_agent is null or l.assigned_to = p_agent or w.sender_id = p_agent)
       limit 1) x
   order by c.at_last desc;
end $function$;

-- 3. Unread WhatsApp badge: "is a manager / who am I" worked out once, not for every unread message.
create or replace function public.wa_unread_count() returns integer language sql stable security definer set search_path to 'public' as $function$
  select count(*)::int from public.wa_messages w join public.leads l on l.id = w.lead_id
   where w.direction = 'in' and w.read_at is null
     and ((select public.is_mgr()) or l.assigned_to = (select auth.uid()))
$function$;

-- 4. Lead summary (Dashboard, menu badge): two narrow passes over leads instead of copying every column and
--    scanning the copy six times. Same numbers (checked for admin, caller, one program, one caller).
create or replace function public.lead_summary(p_agent uuid default null, p_campaign uuid default null, p_tz text default 'Asia/Kolkata')
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare agent uuid := p_agent; res jsonb; st jsonb;
  t0 timestamptz := date_trunc('day', now() at time zone public.safe_tz(p_tz)) at time zone public.safe_tz(p_tz);
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if not public.is_mgr() then agent := auth.uid(); end if;
  select jsonb_build_object(
    'total', count(*),
    'overdue', count(*) filter (where stage not in ('won','lost') and next_follow_up_at < now()),
    'today', count(*) filter (where stage not in ('won','lost') and next_follow_up_at >= now() and next_follow_up_at < t0 + interval '1 day'),
    'fresh', count(*) filter (where call_count = 0 and stage not in ('won','lost')),
    'unassigned', count(*) filter (where assigned_to is null))
    into res
    from public.leads
   where (agent is null or assigned_to = agent) and (p_campaign is null or campaign_id = p_campaign) and not contact_only;
  select coalesce(jsonb_object_agg(stage, jsonb_build_object('n', n, 'value', v)), '{}'::jsonb) into st
    from (select stage, count(*) n, coalesce(sum(value),0) v from public.leads
           where (agent is null or assigned_to = agent) and (p_campaign is null or campaign_id = p_campaign) and not contact_only
           group by stage) t;
  return res || jsonb_build_object('stages', st);
end $function$;

notify pgrst, 'reload schema';

-- Tried and removed: text indexes on city, state, company, email, source_detail and phone for the lead search.
-- With row security on, Postgres still read every lead, so they only slowed down saving. Search reads ~31k leads
-- in about 50 ms in the database; the slower times seen in the app come from the network and the exact count.
