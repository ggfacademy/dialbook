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
--    30 Dec 2026: the first opening after a pause still took 2 s, because the server had to fetch all messages (21 MB) and all leads (15 MB)
--    back into its small memory, only to count. Now it counts in two narrow indexes (3 MB and 0.3 MB) that hold nothing but the needed columns.
--    Same results again: 4,608 comparisons (admin, manager, two callers, every filter).
create index if not exists wa_messages_chats on public.wa_messages (lead_id, created_at desc) include (direction, read_at, sender_id, account_id) where lead_id is not null;
create index if not exists leads_mine on public.leads (assigned_to, id) where assigned_to is not null;
create or replace function public.wa_conversations(p_agent uuid default null, p_account uuid default null, p_unread boolean default false, p_search text default '', p_limit integer default 100)
 returns table(lead_id uuid, lead_name text, phone text, assigned_to uuid, last_body text, last_dir text, last_at timestamptz, last_sender uuid, last_account uuid, unread integer, last_in_at timestamptz)
 language plpgsql stable security definer set search_path to 'public' set plan_cache_mode to 'force_custom_plan'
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
      from public.wa_messages w
     where w.lead_id is not null
       and (mgr or w.sender_id = me or w.lead_id in (select a.id from public.leads a where a.assigned_to = me))
       and (p_account is null or w.account_id = p_account)
       and (p_agent is null or w.sender_id = p_agent or w.lead_id in (select a.id from public.leads a where a.assigned_to = p_agent))
       and (q = '' or w.lead_id in (select a.id from public.leads a where a.name ilike '%' || q || '%' or (d <> '' and a.phone_key like '%' || d || '%')))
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

-- 3. Unread WhatsApp badge: a manager's number comes straight from the index of unread messages, a caller's from their own leads.
create or replace function public.wa_unread_count() returns integer language sql stable security definer set search_path to 'public' as $function$
  select case when public.is_mgr()
    then (select count(*)::int from public.wa_messages w where w.direction = 'in' and w.read_at is null and w.lead_id is not null)
    else (select count(*)::int from public.leads l join public.wa_messages w on w.lead_id = l.id
           where l.assigned_to = auth.uid() and w.direction = 'in' and w.read_at is null) end
$function$;

-- 4. Lead summary (Dashboard, menu badge): one narrow pass over leads instead of copying every column and
--    scanning the copy six times (29 Dec 2026: one pass instead of two, and nothing is sorted on the disk any more).
--    Same numbers (checked for admin, caller, one program, one caller).
--    "Old converted" (Converted with that tag) is its own line. The tags are not in the narrow index, so these leads come from their own small one.
create index if not exists leads_old_converted on public.leads (id) where stage = 'won' and 'Old converted' = any(tags);
create or replace function public.lead_summary(p_agent uuid default null, p_campaign uuid default null, p_tz text default 'Asia/Kolkata')
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare agent uuid := p_agent; res jsonb;
  t0 timestamptz := date_trunc('day', now() at time zone public.safe_tz(p_tz)) at time zone public.safe_tz(p_tz);
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if not public.is_mgr() then agent := auth.uid(); end if;
  select jsonb_build_object(
    'total', coalesce(sum(n), 0), 'overdue', coalesce(sum(late), 0), 'today', coalesce(sum(due), 0), 'fresh', coalesce(sum(fresh), 0), 'unassigned', coalesce(sum(free), 0),
    'stages', coalesce(jsonb_object_agg(stage, jsonb_build_object('n', n, 'value', v)), '{}'::jsonb))
    into res
    from (select case when stage = 'won' and id in (select o.id from public.leads o where o.stage = 'won' and 'Old converted' = any(o.tags)) then 'old_converted' else stage end stage,
                 count(*) n, coalesce(sum(value), 0) v,
                 count(*) filter (where stage not in ('won','lost') and next_follow_up_at < now()) late,
                 count(*) filter (where stage not in ('won','lost') and next_follow_up_at >= now() and next_follow_up_at < t0 + interval '1 day') due,
                 count(*) filter (where call_count = 0 and stage not in ('won','lost')) fresh,
                 count(*) filter (where assigned_to is null) free
            from public.leads
           where (agent is null or assigned_to = agent) and (p_campaign is null or campaign_id = p_campaign) and not contact_only
           group by 1) t;
  return res;
end $function$;

-- 6. (29 Dec 2026) The website stood still for 15 seconds while 75 WhatsApp messages went out: every message changes a lead, every open
--    page then counts its leads again, and each counter read all 30,000 leads and old contacts.
--    a) The counters (Hot, Overdue, Never called …) read this small index of the 4,000 real leads: about 3 ms instead of 25.
create index if not exists leads_real on public.leads (stage, next_follow_up_at)
  include (id, assigned_to, priority, call_count, call_group, campaign_id, value) where not contact_only;
--    b) The index stays quick only while deleted row versions are cleaned up often: at 2 % of the table instead of 20 %.
alter table public.leads set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.05);
alter table public.wa_messages set (autovacuum_vacuum_scale_factor = 0.05);

-- 7. The search box on the Leads page. One search used to read all leads ten times (once for the list, once for each tab), 0.3 to 2 seconds each,
--    and again after every change. Now the text is looked up once with an index: the ids of the leads that match and that the person may see,
--    or null when it is not worth it (more than 100 matches, fewer than 3 letters): then the page filters as before.
--    The page asks the database itself because row security does not let a normal query use this index.
create index if not exists leads_search on public.leads using gin ((name || E'\n' || city || E'\n' || coalesce(state, '') || E'\n' || company || E'\n' || email
  || E'\n' || source || E'\n' || source_detail || E'\n' || note || E'\n' || tags_text || E'\n' || coalesce(phone_key, '')) gin_trgm_ops);
create or replace function public.lead_search(p_q text, p_camps uuid[] default null)
 returns uuid[] language plpgsql stable security definer set search_path to 'public', 'extensions' set plan_cache_mode to 'force_custom_plan'
as $function$
declare me uuid := auth.uid(); boss boolean := public.is_mgr(); ids uuid[];
  q text := btrim(coalesce(p_q, '')); d text := right(regexp_replace(coalesce(p_q, ''), '\D', '', 'g'), 10);
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if length(q) < 3 then return null; end if;
  select array_agg(x.id) into ids from (
    select l.id from public.leads l
     where ((l.name || E'\n' || l.city || E'\n' || coalesce(l.state, '') || E'\n' || l.company || E'\n' || l.email
             || E'\n' || l.source || E'\n' || l.source_detail || E'\n' || l.note || E'\n' || l.tags_text || E'\n' || coalesce(l.phone_key, '')) ilike '%' || q || '%'
         or (length(d) >= 3 and l.phone_key like '%' || d || '%' and
            (l.name || E'\n' || l.city || E'\n' || coalesce(l.state, '') || E'\n' || l.company || E'\n' || l.email
             || E'\n' || l.source || E'\n' || l.source_detail || E'\n' || l.note || E'\n' || l.tags_text || E'\n' || coalesce(l.phone_key, '')) ilike '%' || d || '%')
         or l.campaign_id = any (p_camps))
       and (boss or l.assigned_to = me)
     limit 101) x;
  if cardinality(ids) > 100 then return null; end if;
  return coalesce(ids, '{}'::uuid[]);
end $function$;
revoke all on function public.lead_search(text, uuid[]) from public, anon;
grant execute on function public.lead_search(text, uuid[]) to authenticated;

notify pgrst, 'reload schema';

-- 8. (29 Dec 2026) The phone app and the website stood still for seconds. The free server has too little memory and moves parts of it to the
--    disk: reading all leads or all messages took 0.4 to 1.9 seconds the first time and 0.01 seconds straight after it. So everything
--    that runs often must look things up through an index and never read a whole table. Same results, checked old against new:
--      meta_capi_reached (meta-unreachable.sql)  after every unanswered call: read all messages, now three lookups
--      today_progress    (sales-tools.sql)       targets of the day: 1.5 s for the whole team, now about 0.02 s
--      course_video_due  (course-video.sql)      every 2 minutes: looked at every lead, now only at those who wrote in the last 23 hours
--      team_inbox        (team-chat.sql)         every open page and phone, all the time: checked the rights per message, now per chat
--      lead_summary      (part 4 above)          one pass
--    The text indexes of leads collect up to 512 KB of news before they are tidied, not 4 MB: many short waits instead of a few long ones.
alter index public.leads_search set (gin_pending_list_limit = 512);
alter index if exists public.leads_note_trgm set (gin_pending_list_limit = 512);
alter index if exists public.leads_name_trgm set (gin_pending_list_limit = 512);
alter index if exists public.leads_tags_trgm set (gin_pending_list_limit = 512);
alter index if exists public.leads_source_trgm set (gin_pending_list_limit = 512);
--    Timed jobs no longer start in the same second (four to nine of them did at :00, :05, :10 …). The times are set in the file of each job:
--    openai-capi 1-59/2 · meta-capi 3-58/5 · speed-to-lead 1-56/5 · ai-backup 4-59/5 · ai-sync 5-55/10 · dialbook-fb-fetch 7-52/15 ·
--    kumud-retry 2-47/15 · training-cal-fetch 10,40 · training-cal-apply 15,45 · campaign-autolink 0,30 · program-sync 20.
--    A new job: take a minute that is still free, and never :00 or :30.

-- Tried and removed: text indexes on city, state, company, email, source_detail and phone for the lead search.
-- With row security on, Postgres still read every lead, so they only slowed down saving. That is why part 7 goes through a function.
