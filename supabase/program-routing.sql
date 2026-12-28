-- Leads go to a telecaller who speaks their PROGRAM's language (12 Dec 2026).
-- Why: a WhatsApp lead has no language when it arrives, so it was shared round-robin among everyone; its program
-- (Chennai = Tamil, Hyderabad / Vijayawada = Telugu, Mumbai = Hindi, Mysuru = Kannada) only becomes known seconds
-- later from the ad, the WhatsApp keywords or the "Which city?" reply. In the week to 12 Dec, 83 of 246
-- automatically assigned leads were with someone who doesn't speak their program's language.
-- Safe to run again.

-- 1. Mumbai's classes are in Hindi (the "Which city?" question already says so).
update public.campaigns set language = 'Hindi'
 where name ilike '%mumbai%' and coalesce(btrim(language), '') = '';

-- 2. The program's language decides the telecaller; the lead's own language only when it has no program.
create or replace function public.pick_assignee(p_language text, p_source text, p_campaign uuid)
returns uuid language plpgsql security definer set search_path = public as $function$
declare a jsonb; r jsonb; cands uuid[]; k text; pos bigint; i int := 0; paused text[]; v_lang text := p_language; cl text;
begin
  select data->'assignment' into a from public.settings where id = 1;
  if a is null or not coalesce((a->>'enabled')::boolean, false) then return null; end if;
  if p_campaign is not null then
    select nullif(btrim(language), '') into cl from public.campaigns where id = p_campaign;
    if cl is not null then v_lang := cl; end if;
  end if;
  -- people paused in Settings → Lead assignment get no new leads (e.g. phone not working)
  paused := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(a->'paused','[]'::jsonb)) x), '{}');
  for r in select * from jsonb_array_elements(coalesce(a->'rules','[]'::jsonb)) loop
    i := i + 1;
    if coalesce(r->>'language','') <> '' and lower(r->>'language') <> lower(coalesce(v_lang,'')) then continue; end if;
    if coalesce(r->>'source','') <> '' and lower(r->>'source') <> lower(coalesce(p_source,'')) then continue; end if;
    if coalesce(r->>'campaign','') <> '' and (p_campaign is null or r->>'campaign' <> p_campaign::text) then continue; end if;
    cands := null;
    if coalesce(r->>'mode','speakers') = 'people' then
      select array_agg(p.id order by p.created_at) into cands from public.profiles p
       where p.active and p.id::text <> all(paused) and p.id::text in (select jsonb_array_elements_text(coalesce(r->'agents','[]'::jsonb)));
    else
      if coalesce(v_lang,'') = '' then continue; end if;
      select array_agg(p.id order by p.created_at) into cands from public.profiles p
       where p.active and p.id::text <> all(paused) and p.role = 'telecaller' and exists (select 1 from unnest(p.languages) x where lower(x) = lower(v_lang));
    end if;
    if cands is null or coalesce(array_length(cands,1),0) = 0 then continue; end if;
    k := 'rule:' || coalesce(nullif(r->>'id',''), i::text);
    insert into public.assign_state(key, n) values (k, 1)
      on conflict (key) do update set n = public.assign_state.n + 1 returning n into pos;
    return cands[((pos - 1) % array_length(cands,1)) + 1];
  end loop;
  if coalesce(a->>'fallback','all') = 'all' then
    select array_agg(id order by created_at) into cands from public.profiles where active and role = 'telecaller' and id::text <> all(paused);
    if cands is null then return null; end if;
    insert into public.assign_state(key, n) values ('fallback', 1)
      on conflict (key) do update set n = public.assign_state.n + 1 returning n into pos;
    return cands[((pos - 1) % array_length(cands,1)) + 1];
  end if;
  return null;
end $function$;
revoke execute on function public.pick_assignee(text, text, uuid) from anon, authenticated, public;

-- Does this person take leads in this language? (Settings → Lead assignment, or their own languages when no rule names it)
create or replace function public.agent_covers(p_agent uuid, p_language text) returns boolean
language sql stable security definer set search_path = public as $function$
  select case
    when exists (select 1 from public.settings s, jsonb_array_elements(coalesce(s.data->'assignment'->'rules','[]'::jsonb)) r
                  where s.id = 1 and lower(r->>'language') = lower(p_language) and coalesce(r->>'mode','speakers') = 'people')
      then exists (select 1 from public.settings s, jsonb_array_elements(coalesce(s.data->'assignment'->'rules','[]'::jsonb)) r
                    where s.id = 1 and lower(r->>'language') = lower(p_language) and coalesce(r->>'mode','speakers') = 'people'
                      and r->'agents' ? p_agent::text)
    else exists (select 1 from public.profiles p where p.id = p_agent and exists (select 1 from unnest(p.languages) x where lower(x) = lower(p_language)))
  end
$function$;
revoke execute on function public.agent_covers(uuid, text) from anon, authenticated, public;

-- 3. When the system finds a new lead's program (ad, keywords, "Which city?" reply) and the lead is still untouched,
--    it goes to someone who speaks that program's language. Never when a person set the program or assigned the lead,
--    or once anyone has spoken to them.
create or replace function public.leads_program_route() returns trigger
language plpgsql security definer set search_path = public as $function$
declare v_lang text; v_prog text; v_who uuid; v_name text;
begin
  if new.campaign_id is null or old.campaign_id is not null then return new; end if;
  if auth.uid() is not null then return new; end if;
  if coalesce(new.contact_only, false) or new.stage not in ('new','contacted','followup','interested') then return new; end if;
  if new.created_at < now() - interval '3 days' then return new; end if;
  if new.assigned_to is distinct from old.assigned_to then return new; end if;
  if exists (select 1 from public.activities a where a.lead_id = new.id and a.kind = 'assign') then return new; end if;
  if exists (select 1 from public.calls k where k.lead_id = new.id and k.connected) then return new; end if;
  select nullif(btrim(language), ''), name into v_lang, v_prog from public.campaigns where id = new.campaign_id;
  if v_lang is null then return new; end if;
  if new.assigned_to is not null and public.agent_covers(new.assigned_to, v_lang) and not public.agent_refuses(new.assigned_to, new.campaign_id, new.language) then return new; end if;
  v_who := public.pick_assignee(coalesce(nullif(new.language, ''), v_lang), new.source, new.campaign_id);   -- skips people who don't take the lead's own language
  if v_who is null or v_who is not distinct from new.assigned_to then return new; end if;
  select name into v_name from public.profiles where id = v_who;
  insert into public.activities(lead_id, kind, text, data) values (new.id, 'assign',
    'Given to ' || coalesce(v_name, 'a telecaller') || ' automatically: program ' || v_prog || ' (' || v_lang || ')',
    jsonb_build_object('from', new.assigned_to, 'to', v_who, 'auto', true, 'note', 'Program ' || v_prog || ' (' || v_lang || ')'));
  new.assigned_to := v_who;
  return new;
end $function$;
drop trigger if exists leads_program_route on public.leads;
create trigger leads_program_route before update of campaign_id on public.leads
  for each row execute function public.leads_program_route();
