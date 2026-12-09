-- One lead per mobile number (9 Dec 2026).
-- A number that is already in Dialpro (as a lead or in the contact list) can never be added again, from any
-- path: the Add lead form, Excel import, WhatsApp, Facebook / website forms or the phone app. Instead the
-- person adding it sees the existing lead and can change its status there, even when it is another
-- telecaller's lead (the lead stays with that telecaller; a note says who changed what).
-- Leads that were already duplicated before this date are left as they are.

-- 1. The rule itself: checked on every new lead and whenever a lead's phone number is changed.
--    The lock makes two messages from the same new number, arriving at the same moment, wait for each other.
create or replace function public.leads_no_duplicate() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text := right(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), 10); ex record;
begin
  if length(k) < 6 then return new; end if;
  if tg_op = 'UPDATE' and k = right(regexp_replace(coalesce(old.phone, ''), '\D', '', 'g'), 10) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('dialbook.lead_phone:' || k));
  select l.id, l.name into ex from public.leads l where l.phone_key = k and l.id <> new.id limit 1;
  if found then
    raise exception using errcode = '23505',
      message = 'DUPLICATE_LEAD: this number is already a lead (' || coalesce(nullif(trim(ex.name), ''), 'no name') || '). Update that lead instead.',
      detail = ex.id::text;
  end if;
  return new;
end $$;
drop trigger if exists a0_leads_no_duplicate on public.leads;
create trigger a0_leads_no_duplicate before insert or update of phone on public.leads
  for each row execute function public.leads_no_duplicate();

-- 2. Finds the lead for a number, whoever it is assigned to (telecallers can't see each other's leads).
create or replace function public.lead_lookup(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); r jsonb;
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if length(k) < 6 then return null; end if;
  select jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'stage', l.stage, 'assigned_to', l.assigned_to,
           'agent', (select p.name from public.profiles p where p.id = l.assigned_to),
           'campaign_id', l.campaign_id, 'program', (select c.name from public.campaigns c where c.id = l.campaign_id),
           'source', l.source, 'contact_only', coalesce(l.contact_only, false), 'created_at', l.created_at,
           'can_open', public.is_mgr() or coalesce(l.assigned_to = auth.uid(), false))
    into r from public.leads l where l.phone_key = k
   order by coalesce(l.contact_only, false), l.updated_at desc limit 1;
  return r;
end $$;
revoke execute on function public.lead_lookup(text) from public, anon;
grant execute on function public.lead_lookup(text) to authenticated;

-- 3. Which of these numbers are already in Dialpro (for Excel import, which can't see other people's leads).
create or replace function public.existing_phone_keys(p_keys text[]) returns setof text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  return query select distinct l.phone_key from public.leads l where l.phone_key = any(p_keys);
end $$;
revoke execute on function public.existing_phone_keys(text[]) from public, anon;
grant execute on function public.existing_phone_keys(text[]) to authenticated;

-- 4. "Update this lead" when someone enters a number that is already in Dialpro.
--    Changes the status (with the lost reason, if lost), fills in details that are still blank
--    (program, source, city, email, language, a placeholder name) and never overwrites anything.
--    A number from the contact list (old data, nobody's lead yet) becomes a lead of the person adding it.
create or replace function public.lead_update_existing(p_lead uuid, p_stage text default null, p_patch jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l public.leads; me text; v_stage text := nullif(trim(coalesce(p_stage, '')), ''); v_camp uuid; v_to uuid;
  v_reason text := left(trim(coalesce(p_patch->>'lost_reason', '')), 200); chg text[] := '{}'; r public.leads;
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
    perform set_config('dialbook.assign_ok', '1', true);
    update public.leads set contact_only = false, assigned_to = v_to where id = l.id;
    chg := chg || ('moved from the contact list to ' || coalesce((select name from public.profiles where id = v_to), 'the leads'));
  end if;

  update public.leads set
    name = case when coalesce(nullif(trim(name), ''), 'Unnamed') in ('Unnamed', 'New lead') or name ~ '^(New caller|WhatsApp) \d{4}$'
                then coalesce(nullif(trim(p_patch->>'name'), ''), name) else name end,
    source = case when coalesce(trim(source), '') = '' then coalesce(nullif(trim(p_patch->>'source'), ''), source) else source end,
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
            jsonb_build_object('from', l.stage, 'to', r.stage) || case when v_reason <> '' and r.stage = 'lost' then jsonb_build_object('reason', v_reason) else '{}'::jsonb end);
  end if;
  if r.campaign_id is distinct from l.campaign_id then chg := chg || ('program set to ' || (select name from public.campaigns where id = r.campaign_id)); end if;
  if r.source is distinct from l.source then chg := chg || ('source set to ' || r.source); end if;
  insert into public.activities(lead_id, actor_id, kind, text)
  values (l.id, auth.uid(), 'note', 'Number entered again by ' || coalesce(me, 'a team member') || ': '
          || case when r.stage is distinct from l.stage then 'status changed instead of adding a duplicate lead' else 'no duplicate lead added' end
          || coalesce('; ' || nullif(array_to_string(chg, '; '), ''), ''));
  return jsonb_build_object('id', r.id, 'name', r.name, 'stage', r.stage,
                            'agent', (select name from public.profiles where id = r.assigned_to),
                            'can_open', public.is_mgr() or coalesce(r.assigned_to = auth.uid(), false));
end $$;
revoke execute on function public.lead_update_existing(uuid, text, jsonb) from public, anon;
grant execute on function public.lead_update_existing(uuid, text, jsonb) to authenticated;

-- 5. The two server paths that create leads take the same lock first, so they never race each other.
create or replace function public.add_call_lead(p_phone text, p_name text, p_direction text, p_started_at timestamp with time zone, p_duration integer, p_external_id text, p_campaign uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10); lid uuid; camp uuid; res jsonb;
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  if length(k) < 6 then raise exception 'this number is too short'; end if;
  select id into camp from public.campaigns where id = p_campaign and active;
  delete from public.personal_numbers where owner_id = auth.uid() and phone_key = k;
  perform pg_advisory_xact_lock(hashtext('dialbook.lead_phone:' || k));
  if not exists (select 1 from public.leads where phone_key = k) then
    insert into public.leads(name, phone, source, assigned_to, created_by, campaign_id)
    values (coalesce(nullif(trim(p_name), ''), 'New caller ' || right(k, 4)), p_phone,
            case when p_direction = 'outgoing' then 'PHONE CALL' else 'Incoming call' end, auth.uid(), auth.uid(), camp)
    returning id into lid;
    insert into public.activities(lead_id, actor_id, kind, text) values (lid, auth.uid(), 'created',
      'Added by the telecaller after a phone call' || coalesce(' · program: ' || (select name from public.campaigns where id = camp), ''));
  end if;
  res := public.log_phone_call(p_phone, p_direction, p_started_at, p_duration, p_external_id);
  if lid is null and camp is not null then
    begin perform public.set_lead_program((res->>'lead_id')::uuid, camp); exception when others then null; end;
  end if;
  return res;
end $function$;

CREATE OR REPLACE FUNCTION public.ingest_lead(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  k text := right(regexp_replace(coalesce(p->>'phone',''), '\D', '', 'g'), 10);
  v_ref text := nullif(p->>'ref','');
  ex_id uuid; ex_stage text; ex_who uuid;
  new_id uuid;
  who uuid;
  src uuid := nullif(p->>'source_id','')::uuid;
  v_tags text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'tags','[]'::jsonb)) x), '{}');
begin
  if auth.uid() is not null and not public.is_mgr() then raise exception 'not allowed'; end if;
  if v_ref is not null and exists (select 1 from public.lead_refs r where r.ref = v_ref) then
    return jsonb_build_object('status', 'duplicate');
  end if;
  if length(k) < 6 and coalesce(p->>'email','') = '' then
    return jsonb_build_object('status', 'skipped', 'reason', 'no phone or email');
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
    values (ex_id, 'enquiry', 'Enquired again via ' || coalesce(nullif(p->>'source',''), 'a form') || coalesce(': ' || nullif(p->>'note',''), ''),
            jsonb_build_object('source', p->>'source', 'extra', coalesce(p->'extra','{}'::jsonb)));
    new_id := ex_id; who := ex_who;
  else
    insert into public.leads(name, phone, email, city, language, source, source_id, campaign_id, tags, note, extra)
    values (coalesce(nullif(p->>'name',''), 'New lead'),
            case when length(k) >= 6 then coalesce(p->>'phone','') else '' end,
            coalesce(p->>'email',''), coalesce(p->>'city',''), coalesce(p->>'language',''),
            coalesce(p->>'source',''), src, nullif(p->>'campaign_id','')::uuid,
            v_tags || case when coalesce((p->>'test')::boolean,false) then array['Test lead'] else '{}'::text[] end,
            coalesce(p->>'note',''), coalesce(p->'extra','{}'::jsonb))
    returning id, assigned_to into new_id, who;
    insert into public.activities(lead_id, kind, text) values (new_id, 'created', coalesce(p->>'source',''));
  end if;

  if v_ref is not null then insert into public.lead_refs(ref, lead_id) values (v_ref, new_id) on conflict do nothing; end if;
  if src is not null then
    update public.lead_sources set lead_count = lead_count + 1, last_lead_at = now(), last_error = null where id = src;
  end if;
  return jsonb_build_object('status', case when ex_id is not null then 'existing' else 'created' end, 'lead_id', new_id, 'assigned_to', who);
end $function$;
