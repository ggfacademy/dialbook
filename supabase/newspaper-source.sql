-- Newspaper as a lead source, with the newspaper's name (9 Dec 2026).
-- Calls from a newspaper ad: the telecaller picks Source "Newspaper" and types which newspaper, on the phone app's
-- "New number" screen after the call or in Add / Edit lead on the website. The name is kept in leads.source_detail
-- (the source itself stays "NEWSPAPER", so every newspaper lead can be filtered together, and the lead-source
-- report shows each newspaper separately).

alter table public.leads add column if not exists source_detail text not null default '';

-- "Newspaper" in the source list (Settings → Source names)
update public.settings set data = jsonb_set(data, '{sources}', coalesce(data->'sources', '[]'::jsonb) || '["Newspaper"]'::jsonb)
 where id = 1 and not exists (select 1 from jsonb_array_elements_text(coalesce(data->'sources', '[]'::jsonb)) s where upper(s) = 'NEWSPAPER');

-- Newspaper names already used, most used first, so everyone spells them the same way
create or replace function public.newspaper_names() returns setof text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  return query select n from (select trim(source_detail) n, count(*) c from public.leads
                               where upper(source) = 'NEWSPAPER' and trim(source_detail) <> '' group by 1) z
               order by c desc, n limit 40;
end $$;
revoke execute on function public.newspaper_names() from public, anon;
grant execute on function public.newspaper_names() to authenticated;

-- Phone app "New number" screen: where they heard about us. A new lead gets the source; a number that is already
-- a lead keeps its first source and gets an "Enquired again via NEWSPAPER (…)" entry instead.
drop function if exists public.add_call_lead(text, text, text, timestamp with time zone, integer, text, uuid);
create or replace function public.add_call_lead(p_phone text, p_name text, p_direction text, p_started_at timestamp with time zone,
  p_duration integer, p_external_id text, p_campaign uuid default null, p_source text default null, p_source_detail text default null)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare k text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10); lid uuid; camp uuid; res jsonb;
        v_src text := upper(nullif(trim(coalesce(p_source, '')), ''));
        v_det text := left(trim(coalesce(p_source_detail, '')), 120);
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if length(k) < 6 then raise exception 'this number is too short'; end if;
  select id into camp from public.campaigns where id = p_campaign and active;
  delete from public.personal_numbers where owner_id = auth.uid() and phone_key = k;
  perform pg_advisory_xact_lock(hashtext('dialbook.lead_phone:' || k));
  if not exists (select 1 from public.leads where phone_key = k) then
    insert into public.leads(name, phone, source, source_detail, assigned_to, created_by, campaign_id)
    values (coalesce(nullif(trim(p_name), ''), 'New caller ' || right(k, 4)), p_phone,
            coalesce(v_src, case when p_direction = 'outgoing' then 'PHONE CALL' else 'Incoming call' end),
            case when v_src is not null then v_det else '' end, auth.uid(), auth.uid(), camp)
    returning id into lid;
    insert into public.activities(lead_id, actor_id, kind, text) values (lid, auth.uid(), 'created',
      'Added by the telecaller after a phone call'
      || case when v_src = 'NEWSPAPER' then ' · saw the newspaper ad' || coalesce(' (' || nullif(v_det, '') || ')', '') else '' end
      || coalesce(' · program: ' || (select name from public.campaigns where id = camp), ''));
  end if;
  res := public.log_phone_call(p_phone, p_direction, p_started_at, p_duration, p_external_id);
  if lid is null and camp is not null then
    begin perform public.set_lead_program((res->>'lead_id')::uuid, camp); exception when others then null; end;
  end if;
  if lid is null and v_src is not null and (res->>'lead_id') is not null then
    insert into public.activities(lead_id, actor_id, kind, text, data)
    values ((res->>'lead_id')::uuid, auth.uid(), 'enquiry', 'Enquired again via ' || v_src || coalesce(' (' || nullif(v_det, '') || ')', '') || ': phoned in',
            jsonb_build_object('source', v_src, 'detail', v_det));
    update public.leads set source = v_src, source_detail = v_det
     where id = (res->>'lead_id')::uuid and coalesce(trim(source), '') = '';
  end if;
  return res;
end $function$;
revoke execute on function public.add_call_lead(text, text, text, timestamp with time zone, integer, text, uuid, text, text) from public, anon;
grant execute on function public.add_call_lead(text, text, text, timestamp with time zone, integer, text, uuid, text, text) to authenticated;

-- "This number is already a lead" (supabase/no-duplicates.sql) also takes the newspaper name: it fills a blank source
-- and newspaper, and when they now say they saw the newspaper ad, that is recorded as a new enquiry.
create or replace function public.lead_update_existing(p_lead uuid, p_stage text default null, p_patch jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l public.leads; me text; v_stage text := nullif(trim(coalesce(p_stage, '')), ''); v_camp uuid; v_to uuid;
  v_reason text := left(trim(coalesce(p_patch->>'lost_reason', '')), 200); chg text[] := '{}'; r public.leads;
  v_src text := upper(nullif(trim(coalesce(p_patch->>'source', '')), ''));
  v_det text := left(trim(coalesce(p_patch->>'source_detail', '')), 120); v_no text := '';
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  select * into l from public.leads where id = p_lead for update;
  if not found then raise exception 'lead not found'; end if;
  if v_stage is not null and not exists (select 1 from public.settings s, jsonb_array_elements(s.data->'stages') x
                                          where s.id = 1 and x->>'id' = v_stage) then
    raise exception 'unknown status %', v_stage;
  end if;
  select name into me from public.profiles where id = auth.uid();
  select id into v_camp from public.campaigns where id::text = nullif(p_patch->>'campaign_id', '');

  if coalesce(l.contact_only, false) then
    v_to := case when public.is_mgr() and p_patch ? 'assigned_to' then nullif(p_patch->>'assigned_to', '')::uuid else auth.uid() end;
    -- a language this person doesn't take: it goes to someone who does (no-lang.sql)
    v_no := case when v_to = auth.uid() then public.agent_refused_language(v_to, coalesce(l.campaign_id, v_camp), coalesce(nullif(l.language, ''), public.norm_language(coalesce(p_patch->>'language', '')))) else '' end;
    if v_no <> '' then v_to := public.pick_assignee(coalesce(nullif(l.language, ''), public.norm_language(coalesce(p_patch->>'language', ''))), coalesce(v_src, l.source), coalesce(l.campaign_id, v_camp)); end if;
    perform set_config('dialbook.assign_ok', '1', true);
    update public.leads set contact_only = false, assigned_to = v_to where id = l.id;
    chg := chg || ('moved from the contact list to ' || coalesce((select name from public.profiles where id = v_to), 'the leads'));
  end if;

  update public.leads set
    name = case when coalesce(nullif(trim(name), ''), 'Unnamed') in ('Unnamed', 'New lead') or name ~ '^(New caller|WhatsApp) \d{4}$'
                then coalesce(nullif(trim(p_patch->>'name'), ''), name) else name end,
    source = case when coalesce(trim(source), '') = '' then coalesce(v_src, source) else source end,
    source_detail = case when coalesce(trim(source), '') = '' and v_src is not null then v_det
                         when upper(source) = v_src and coalesce(trim(source_detail), '') = '' then v_det else source_detail end,
    campaign_id = coalesce(campaign_id, v_camp),
    city = case when coalesce(trim(city), '') = '' then coalesce(trim(p_patch->>'city'), '') else city end,
    email = case when coalesce(trim(email), '') = '' then coalesce(trim(p_patch->>'email'), '') else email end,
    language = case when coalesce(language, '') = '' then public.norm_language(coalesce(p_patch->>'language', '')) else language end,
    stage = coalesce(v_stage, stage),
    lost_reason = case when v_stage = 'lost' and v_reason <> '' then v_reason else lost_reason end
  where id = l.id returning * into r;

  if r.stage is distinct from l.stage then
    insert into public.activities(lead_id, actor_id, kind, text, data)
    values (l.id, auth.uid(), 'stage', case when r.stage = 'lost' and v_reason <> '' then 'Reason: ' || v_reason else '' end,
            jsonb_build_object('from', case when l.stage = 'won' and 'Old converted' = any(l.tags) then 'Old converted' else l.stage end, 'to', r.stage) || case when v_reason <> '' and r.stage = 'lost' then jsonb_build_object('reason', v_reason) else '{}'::jsonb end);
  end if;
  if r.campaign_id is distinct from l.campaign_id then chg := chg || ('program set to ' || (select name from public.campaigns where id = r.campaign_id)); end if;
  if r.source is distinct from l.source then chg := chg || ('source set to ' || r.source || coalesce(' (' || nullif(r.source_detail, '') || ')', '')); end if;
  -- they came back through a different channel (e.g. a newspaper ad): a new enquiry, the first source is kept
  if v_src is not null and r.source is not distinct from l.source and upper(coalesce(l.source, '')) <> v_src then
    insert into public.activities(lead_id, actor_id, kind, text, data)
    values (l.id, auth.uid(), 'enquiry', 'Enquired again via ' || v_src || coalesce(' (' || nullif(v_det, '') || ')', ''),
            jsonb_build_object('source', v_src, 'detail', v_det));
  end if;
  insert into public.activities(lead_id, actor_id, kind, text)
  values (l.id, auth.uid(), 'note', 'Number entered again by ' || coalesce(me, 'a team member') || ': '
          || case when r.stage is distinct from l.stage then 'status changed instead of adding a duplicate lead' else 'no duplicate lead added' end
          || coalesce('; ' || nullif(array_to_string(chg, '; '), ''), ''));
  if v_no <> '' then perform public.tell_new_owner(r.id, r.assigned_to, coalesce(me, 'I') || ' takes no ' || v_no || ' leads'); end if;
  return jsonb_build_object('id', r.id, 'name', r.name, 'stage', r.stage,
                            'agent', (select name from public.profiles where id = r.assigned_to),
                            'can_open', public.is_mgr() or coalesce(r.assigned_to = auth.uid(), false));
end $$;

-- The "already a lead" window shows the newspaper too
create or replace function public.lead_lookup(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); r jsonb;
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if length(k) < 6 then return null; end if;
  select jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'stage', l.stage, 'tags', to_jsonb(l.tags), 'assigned_to', l.assigned_to,
           'agent', (select p.name from public.profiles p where p.id = l.assigned_to),
           'campaign_id', l.campaign_id, 'program', (select c.name from public.campaigns c where c.id = l.campaign_id),
           'source', l.source, 'source_detail', l.source_detail, 'contact_only', coalesce(l.contact_only, false), 'created_at', l.created_at,
           'can_open', public.is_mgr() or coalesce(l.assigned_to = auth.uid(), false))
    into r from public.leads l where l.phone_key = k
   order by coalesce(l.contact_only, false), l.updated_at desc limit 1;
  return r;
end $$;
