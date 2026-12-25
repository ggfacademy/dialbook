-- Google Ads enquiry page update (asked for by Global Gold Foundation, 25 Dec 2026). Safe to run again.
--  1. The page sends a new field "state". It is saved with the lead (leads.state, shown next to City).
--     A number already in Dialpro that enquires again gets its city and state filled in if they were blank.
--  2. Ad details: utm_source, utm_medium, utm_campaign, utm_content, utm_term, gclid, gbraid and wbraid were already saved
--     in the lead's details. Now the ad campaign (utm_campaign) is also the lead's source detail, so it shows next to the
--     source on the lead and in the Leads received reports, and utm_source "youtube" makes the source YOUTUBE
--     (Google Search ads stay GOOGLE ADS).

-- the same as before, plus: utm_source "youtube" → YOUTUBE (checked first: YouTube ads also carry Google's click ID)
create or replace function public.ingest_lead(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  k text := right(regexp_replace(coalesce(p->>'phone',''), '\D', '', 'g'), 10);
  v_ref text := nullif(p->>'ref','');
  ex_id uuid; ex_stage text; ex_who uuid;
  new_id uuid;
  who uuid;
  src uuid := nullif(p->>'source_id','')::uuid;
  v_tags text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'tags','[]'::jsonb)) x), '{}');
  v_src text := coalesce(p->>'source','');
begin
  if auth.uid() is not null and not public.is_mgr() then raise exception 'not allowed'; end if;
  if v_ref is not null and exists (select 1 from public.lead_refs r where r.ref = v_ref) then
    return jsonb_build_object('status', 'duplicate');
  end if;
  if length(k) < 6 and coalesce(p->>'email','') = '' then
    return jsonb_build_object('status', 'skipped', 'reason', 'no phone or email');
  end if;

  -- An enquiry from a YouTube ad (utm_source=youtube) counts as YOUTUBE. One that came from another Google ad (the website
  -- passes Google's click ID, or utm_source=google) counts as GOOGLE ADS.
  if lower(btrim(coalesce(p->'extra'->>'utm_source', ''))) in ('youtube', 'yt', 'youtube_ads', 'youtube-ads') then
    v_src := 'YOUTUBE';
  elsif coalesce(p->'extra'->>'gclid', '') <> '' or coalesce(p->'extra'->>'gbraid', '') <> '' or coalesce(p->'extra'->>'wbraid', '') <> ''
     or lower(coalesce(p->'extra'->>'utm_source', '')) in ('google', 'googleads', 'google_ads', 'adwords') then
    v_src := 'GOOGLE ADS';
  end if;

  if length(k) >= 6 then
    perform pg_advisory_xact_lock(hashtext('dialbook.lead_phone:' || k));
    select l.id, l.stage, l.assigned_to into ex_id, ex_stage, ex_who from public.leads l where l.phone_key = k order by l.updated_at desc limit 1;
  end if;

  if ex_id is not null then
    update public.leads l
       set stage = case when l.stage = 'lost' then 'new' else l.stage end,
           next_follow_up_at = case when l.stage = 'won' then l.next_follow_up_at else now() end,
           language = case when l.language = '' then public.norm_language(p->>'language') else l.language end,
           tags = array(select distinct t from unnest(l.tags || v_tags) t),
           updated_at = now()
     where l.id = ex_id;
    insert into public.activities(lead_id, kind, text, data)
    values (ex_id, 'enquiry', 'Enquired again via ' || coalesce(nullif(v_src,''), 'a form') || coalesce(': ' || nullif(p->>'note',''), ''),
            jsonb_build_object('source', v_src, 'extra', coalesce(p->'extra','{}'::jsonb)));
    new_id := ex_id; who := ex_who;
  else
    insert into public.leads(name, phone, email, city, language, source, source_id, campaign_id, tags, note, extra)
    values (coalesce(nullif(p->>'name',''), 'New lead'),
            case when length(k) >= 6 then coalesce(p->>'phone','') else '' end,
            coalesce(p->>'email',''), coalesce(p->>'city',''), coalesce(p->>'language',''),
            v_src, src, nullif(p->>'campaign_id','')::uuid,
            v_tags || case when coalesce((p->>'test')::boolean,false) then array['Test lead'] else '{}'::text[] end,
            coalesce(p->>'note',''), coalesce(p->'extra','{}'::jsonb))
    returning id, assigned_to into new_id, who;
    insert into public.activities(lead_id, kind, text) values (new_id, 'created', v_src);
  end if;

  if v_ref is not null then insert into public.lead_refs(ref, lead_id) values (v_ref, new_id) on conflict do nothing; end if;
  if src is not null then
    update public.lead_sources set lead_count = lead_count + 1, last_lead_at = now(), last_error = null where id = src;
  end if;
  return jsonb_build_object('status', case when ex_id is not null then 'existing' else 'created' end, 'lead_id', new_id, 'assigned_to', who);
end $function$;

-- the same checks as supabase/web-enquiry.sql, plus "state" and the ad campaign as the source detail
create or replace function public.web_enquiry(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.web_enquiry_forms; s public.lead_sources; mob text; nm text; r jsonb; extra jsonb := '{}'; k text; note text := '';
  v_city text := left(btrim(coalesce(p->>'city', '')), 60); v_state text := left(btrim(coalesce(p->>'state', '')), 40); lid uuid; v_camp text;
begin
  select * into f from public.web_enquiry_forms where key = p->>'form' and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown form'); end if;
  select * into s from public.lead_sources where id = f.source_id and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'form paused'); end if;
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true, 'status', 'ignored'); end if;   -- bot

  mob := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g');
  if length(mob) = 12 and mob like '91%' then mob := substr(mob, 3); end if;
  if length(mob) = 11 and mob like '0%' then mob := substr(mob, 2); end if;
  if mob !~ '^[6-9][0-9]{9}$' then return jsonb_build_object('ok', false, 'error', 'mobile'); end if;
  nm := left(btrim(coalesce(p->>'name', '')), 80);
  if length(nm) < 2 then return jsonb_build_object('ok', false, 'error', 'name'); end if;

  if (select count(*) from public.leads l where l.source_id = s.id and l.created_at > now() - interval '1 minute') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;

  -- answers and ad tracking codes go into the lead's details and notes (never into the ad platforms from here).
  -- "state" in the details also fills the lead's State (supabase/city-state.sql).
  foreach k in array array['course', 'state', 'gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'page'] loop
    if coalesce(btrim(p->>k), '') <> '' then extra := extra || jsonb_build_object(k, left(btrim(p->>k), 300)); end if;
  end loop;
  if extra ? 'course' then note := 'Course: ' || (extra->>'course'); end if;
  if extra ? 'utm_campaign' then note := note || case when note = '' then '' else E'\n' end || 'Ad campaign: ' || (extra->>'utm_campaign'); end if;

  r := public.ingest_lead(jsonb_build_object(
    'name', nm, 'phone', '+91' || mob, 'email', left(btrim(coalesce(p->>'email', '')), 100),
    'city', v_city,
    'language', coalesce(nullif(btrim(p->>'language'), ''), f.default_language),
    'source', s.name, 'source_id', s.id, 'campaign_id', f.campaign_id,
    'tags', '[]'::jsonb, 'note', note, 'extra', extra));
  lid := nullif(r->>'lead_id', '')::uuid;
  v_camp := left(extra->>'utm_campaign', 80);
  if lid is not null and r->>'status' = 'created' and v_camp <> '' then
    update public.leads set source_detail = v_camp where id = lid and coalesce(source_detail, '') = '';
  end if;
  if lid is not null and r->>'status' = 'existing' then
    if v_city <> '' then update public.leads set city = v_city where id = lid and coalesce(btrim(city), '') = ''; end if;
    if v_state <> '' then update public.leads set state = v_state where id = lid and coalesce(btrim(state), '') = ''; end if;
  end if;
  return jsonb_build_object('ok', r->>'status' in ('created', 'existing'), 'status', r->>'status');
end $$;
revoke execute on function public.web_enquiry(jsonb) from public;
grant execute on function public.web_enquiry(jsonb) to anon, authenticated;

-- YouTube in the Source list (lead form and Leads filters)
update public.settings set data = jsonb_set(data, '{sources}', coalesce(data->'sources', '[]'::jsonb) || '["YouTube"]'::jsonb)
 where id = 1 and not (coalesce(data->'sources', '[]'::jsonb) ? 'YouTube');

notify pgrst, 'reload schema';
