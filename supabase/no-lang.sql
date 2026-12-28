-- "Never give these leads": a person can be kept away from leads in a language (owner's decision, 23 Dec 2026:
-- Soundarya takes no Telugu leads). Stored in settings as assignment.noLang = {"<profile id>": ["Telugu"], ...} and
-- edited in Settings → Lead sources → Lead assignment. A lead counts as Telugu when its program's language or its own
-- language is Telugu.
--  * Automatic assignment (pick_assignee) skips such people. If that leaves no one for the program's language, the
--    lead goes by the rules for its own language (a Telugu speaker on the Mysuru program goes to the Telugu people).
--  * Moving a lead by hand in the app (lead page, bulk assign, import) to such a person is refused with a message.
--    Automatic paths (webhooks, cron) are never refused, so no lead is lost.
--  * A lead that such a person adds themselves (their phone rings and the caller wants a training in another language) is saved
--    and goes straight on to someone who speaks it, with a note and a message in Team chat (28 Dec 2026). The same for an old contact
--    who calls them or whose number they enter (log_phone_call in personal-calls.sql, lead_update_existing in newspaper-source.sql).
--  * "Share out leads" in Team gives each lead only to someone who takes its language, first to people who speak it (28 Dec 2026).
--  * No telecaller left for a lead without a rule (both on leave): it goes to a manager instead of to nobody (28 Dec 2026).
-- Applied via the Supabase tools. Safe to run again.

create or replace function public.pick_assignee(p_language text, p_source text, p_campaign uuid)
 returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare a jsonb; r jsonb; cands uuid[]; backs uuid[]; free uuid[]; k text; pos bigint; i int := 0; paused text[];
        v_lang text := p_language; cl text; v_cap int; tier text;
        ws int[]; cur int[]; seq uuid[]; tot int; nc int; s int; q int; best int; refuse text[]; excl boolean := false;
begin
  select data->'assignment' into a from public.settings where id = 1;
  if a is null or not coalesce((a->>'enabled')::boolean, false) then return null; end if;
  if p_campaign is not null then
    select nullif(btrim(language), '') into cl from public.campaigns where id = p_campaign;
    if cl is not null then v_lang := cl; end if;
  end if;
  -- people paused in Settings → Lead assignment get no new leads (e.g. phone not working)
  paused := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(a->'paused','[]'::jsonb)) x), '{}');
  -- people who never take leads in the program's language or the lead's own language (Settings → Lead assignment)
  refuse := coalesce((select array_agg(e.k) from jsonb_each(case when jsonb_typeof(a->'noLang') = 'object' then a->'noLang' else '{}'::jsonb end) e(k, v)
              where jsonb_typeof(e.v) = 'array' and exists (select 1 from jsonb_array_elements_text(e.v) y
                where lower(y) in (lower(coalesce(v_lang, '')), lower(coalesce(p_language, ''))) and y <> '')), '{}');
  for r in select * from jsonb_array_elements(coalesce(a->'rules','[]'::jsonb)) loop
    i := i + 1;
    if coalesce(r->>'language','') <> '' and lower(r->>'language') <> lower(coalesce(v_lang,'')) then continue; end if;
    if coalesce(r->>'source','') <> '' and lower(r->>'source') <> lower(coalesce(p_source,'')) then continue; end if;
    if coalesce(r->>'campaign','') <> '' and (p_campaign is null or r->>'campaign' <> p_campaign::text) then continue; end if;
    cands := null; backs := null; tier := '';
    if coalesce(r->>'mode','speakers') = 'people' then
      if exists (select 1 from jsonb_array_elements_text(coalesce(r->'agents','[]'::jsonb) || coalesce(r->'backup','[]'::jsonb)) x where x = any(refuse)) then excl := true; end if;
      select array_agg(p.id order by p.created_at) into cands from public.profiles p
       where p.active and p.id::text <> all(paused) and p.id::text <> all(refuse) and p.id::text in (select jsonb_array_elements_text(coalesce(r->'agents','[]'::jsonb)));
      select array_agg(p.id order by p.created_at) into backs from public.profiles p
       where p.active and p.id::text <> all(paused) and p.id::text <> all(refuse) and p.id::text in (select jsonb_array_elements_text(coalesce(r->'backup','[]'::jsonb)))
         and not (p.id = any(coalesce(cands, '{}')));
      v_cap := case when btrim(coalesce(r->>'cap','')) ~ '^[0-9]{1,4}$' then btrim(r->>'cap')::int end;
      if v_cap is not null and v_cap > 0 then
        select array_agg(x order by o) into free from unnest(cands) with ordinality u(x, o) where public.agent_open_new(x) < v_cap;
        if coalesce(array_length(free,1),0) > 0 then cands := free;
        else
          select array_agg(x order by o) into free from unnest(backs) with ordinality u(x, o) where public.agent_open_new(x) < v_cap;
          if coalesce(array_length(free,1),0) > 0 then cands := free; tier := ':backup';
          elsif coalesce(array_length(cands,1),0) = 0 then cands := backs; tier := ':backup';
          end if;   -- everyone is at the limit: keep sharing among the first group
        end if;
      elsif coalesce(array_length(cands,1),0) = 0 then cands := backs; tier := ':backup';
      end if;
      -- shares: one cycle of turns where each person appears as often as their share, spread out
      -- (smooth weighted round-robin: shares 3,1,1 give S D S M S)
      if tier = '' and jsonb_typeof(r->'weights') = 'object' and coalesce(array_length(cands,1),0) > 1 then
        nc := array_length(cands,1);
        ws := array(select case when (r->'weights'->>x::text) ~ '^[0-9]+$'
                                then least(greatest((r->'weights'->>x::text)::int, 1), 9) else 1 end
                      from unnest(cands) with ordinality t(x, o) order by o);
        tot := 0; for q in 1..nc loop tot := tot + ws[q]; end loop;
        cur := array_fill(0, array[nc]); seq := '{}';
        for s in 1..tot loop
          for q in 1..nc loop cur[q] := cur[q] + ws[q]; end loop;
          best := 1;
          for q in 2..nc loop if cur[q] > cur[best] then best := q; end if; end loop;
          cur[best] := cur[best] - tot;
          seq := seq || cands[best];
        end loop;
        cands := seq;
      end if;
    else
      if coalesce(v_lang,'') = '' then continue; end if;
      select array_agg(p.id order by p.created_at) into cands from public.profiles p
       where p.active and p.id::text <> all(paused) and p.id::text <> all(refuse) and p.role = 'telecaller' and exists (select 1 from unnest(p.languages) x where lower(x) = lower(v_lang));
    end if;
    if cands is null or coalesce(array_length(cands,1),0) = 0 then continue; end if;
    k := 'rule:' || coalesce(nullif(r->>'id',''), i::text) || tier;
    insert into public.assign_state(key, n) values (k, 1)
      on conflict (key) do update set n = public.assign_state.n + 1 returning n into pos;
    return cands[((pos - 1) % array_length(cands,1)) + 1];
  end loop;
  -- everyone for the program's language refuses this lead's own language (e.g. a Telugu speaker on a Kannada
  -- program, and the Kannada person takes no Telugu leads): use the rules for the lead's own language
  if excl and p_campaign is not null and coalesce(p_language, '') <> '' and lower(p_language) <> lower(coalesce(v_lang, '')) then
    return public.pick_assignee(p_language, p_source, null);
  end if;
  if coalesce(a->>'fallback','all') = 'all' then
    select array_agg(id order by created_at) into cands from public.profiles where active and role = 'telecaller' and id::text <> all(paused) and id::text <> all(refuse)
       and id::text not in (select jsonb_array_elements_text(coalesce(a->'fallbackSkip','[]'::jsonb)));
    if cands is null then
      select array_agg(id order by created_at) into cands from public.profiles where active and role = 'manager' and id::text <> all(paused) and id::text <> all(refuse);
    end if;
    if cands is null then return null; end if;
    insert into public.assign_state(key, n) values ('fallback', 1)
      on conflict (key) do update set n = public.assign_state.n + 1 returning n into pos;
    return cands[((pos - 1) % array_length(cands,1)) + 1];
  end if;
  return null;
end $function$;

create or replace function public.leads_no_lang_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v_prog text; v_lang text; v_name text;
begin
  if new.assigned_to is null then return new; end if;
  if tg_op = 'UPDATE' and new.assigned_to is not distinct from old.assigned_to then return new; end if;
  if auth.uid() is null then return new; end if;   -- automatic paths: pick_assignee already skips them
  if tg_op = 'INSERT' and new.assigned_to = auth.uid() then return new; end if;   -- added by the person themselves: saved, then handed on (leads_hand_on)
  if new.campaign_id is not null then select nullif(btrim(language), '') into v_prog from public.campaigns where id = new.campaign_id; end if;
  select y into v_lang from public.settings s, jsonb_array_elements_text(
           case when jsonb_typeof(s.data->'assignment'->'noLang'->(new.assigned_to::text)) = 'array'
                then s.data->'assignment'->'noLang'->(new.assigned_to::text) else '[]'::jsonb end) y
   where s.id = 1 and y <> '' and lower(y) in (lower(coalesce(v_prog, '')), lower(coalesce(new.language, ''))) limit 1;
  if v_lang is null then return new; end if;
  select name into v_name from public.profiles where id = new.assigned_to;
  raise exception '% does not take % leads. Give "%" to someone else.', coalesce(v_name, 'This person'), v_lang, coalesce(nullif(btrim(new.name), ''), 'this lead')
    using errcode = 'P0001';
end $function$;

drop trigger if exists leads_y_no_lang on public.leads;
create trigger leads_y_no_lang before insert or update of assigned_to on public.leads
  for each row execute function public.leads_no_lang_guard();

-- does this person take no leads in the program's language or in the lead's own language?
create or replace function public.agent_refuses(p_agent uuid, p_campaign uuid, p_language text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.settings s, jsonb_array_elements_text(
           case when jsonb_typeof(s.data->'assignment'->'noLang'->(p_agent::text)) = 'array' then s.data->'assignment'->'noLang'->(p_agent::text) else '[]'::jsonb end) y
          where s.id = 1 and y <> '' and lower(y) in (lower(coalesce((select btrim(c.language) from public.campaigns c where c.id = p_campaign), '')), lower(btrim(coalesce(p_language, '')))))
$function$;
revoke execute on function public.agent_refuses(uuid, uuid, text) from public, anon, authenticated;

-- "📥 … is your lead now" in Team chat, from the person who just handed it on. At most 5 in one go, and never in the way of saving.
create or replace function public.tell_new_owner(p_lead uuid, p_to uuid, p_why text) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null or p_to is null or p_to = auth.uid() then return; end if;
  if (select count(*) from public.team_messages where sender_id = auth.uid() and body like '📥%' and created_at > now() - interval '1 minute') >= 5 then return; end if;
  insert into public.team_messages(channel, sender_id, body, lead_id)
    select public.team_dm(auth.uid(), p_to), auth.uid(), '📥 ' || coalesce(nullif(btrim(l.name), ''), l.phone, 'This lead') || ' is your lead now: ' || p_why || '. Please call.', l.id
      from public.leads l where l.id = p_lead;
exception when others then raise warning 'tell_new_owner: %', sqlerrm;
end $function$;
revoke execute on function public.tell_new_owner(uuid, uuid, text) from public, anon, authenticated;

-- the language this person doesn't take, of the program or of the lead itself ('' when they take it)
create or replace function public.agent_refused_language(p_agent uuid, p_campaign uuid, p_language text) returns text
language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select y from public.settings s, jsonb_array_elements_text(
           case when jsonb_typeof(s.data->'assignment'->'noLang'->(p_agent::text)) = 'array' then s.data->'assignment'->'noLang'->(p_agent::text) else '[]'::jsonb end) y
          where s.id = 1 and y <> '' and lower(y) in (lower(coalesce((select btrim(c.language) from public.campaigns c where c.id = p_campaign), '')), lower(btrim(coalesce(p_language, '')))) limit 1), '')
$function$;
revoke execute on function public.agent_refused_language(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.leads_hand_on() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v_who uuid; v_note text;
begin
  if auth.uid() is null or new.assigned_to is distinct from auth.uid() or coalesce(new.contact_only, false)
     or not public.agent_refuses(new.assigned_to, new.campaign_id, new.language) then return null; end if;
  v_who := public.pick_assignee(new.language, new.source, new.campaign_id);
  if v_who is null or v_who = new.assigned_to then return null; end if;   -- nobody else takes it: it stays
  v_note := coalesce((select name from public.profiles where id = new.assigned_to), 'This person') || ' takes no ' || public.agent_refused_language(new.assigned_to, new.campaign_id, new.language) || ' leads';
  perform set_config('dialbook.assign_ok', '1', true);
  update public.leads set assigned_to = v_who, next_follow_up_at = coalesce(next_follow_up_at, now()) where id = new.id;
  perform set_config('dialbook.assign_ok', '', true);
  insert into public.activities(lead_id, actor_id, kind, text, data) values (new.id, auth.uid(), 'assign',
    'Given to ' || coalesce((select name from public.profiles where id = v_who), 'a telecaller') || ' automatically: ' || v_note,
    jsonb_build_object('from', new.assigned_to, 'to', v_who, 'auto', true, 'note', v_note));
  perform public.tell_new_owner(new.id, v_who, v_note);
  return null;
end $function$;
revoke execute on function public.leads_hand_on() from public, anon, authenticated;
create or replace trigger zz_leads_hand_on after insert on public.leads for each row execute function public.leads_hand_on();

-- "Share out leads": equal shares, each lead only to someone who takes its language, first to those who speak it (Team → Languages);
-- a lead nobody chosen takes stays where it is
create or replace function public.distribute_leads(p_which text, p_campaign uuid, p_agents uuid[]) returns int
language plpgsql security definer set search_path to 'public' as $function$
declare r record; nl jsonb; sp jsonb; k int := coalesce(array_length(p_agents, 1), 0); got int[]; i int; best int; pass int; n int := 0;
begin
  if not public.is_mgr() then raise exception 'only managers can share out leads'; end if;
  if k = 0 then return 0; end if;
  got := array_fill(0, array[k]);
  select case when jsonb_typeof(data->'assignment'->'noLang') = 'object' then data->'assignment'->'noLang' else '{}'::jsonb end into nl from public.settings where id = 1;
  select coalesce(jsonb_object_agg(p.id::text, (select coalesce(jsonb_agg(lower(btrim(x))), '[]'::jsonb) from unnest(p.languages) x)), '{}'::jsonb) into sp from public.profiles p where p.id = any(p_agents);
  for r in select l.id, lower(coalesce(btrim(c.language), '')) as prog, lower(coalesce(btrim(l.language), '')) as own
             from public.leads l left join public.campaigns c on c.id = l.campaign_id
            where (p_campaign is null or l.campaign_id = p_campaign) and not l.contact_only and not l.dnd
              and case p_which when 'unassigned' then l.assigned_to is null
                               when 'fresh' then l.call_count = 0 and l.stage not in ('won','lost')
                               else l.stage not in ('won','lost') end
            order by l.created_at loop
    best := null;
    for pass in 1..2 loop   -- 1: people who speak it, 2: anyone who takes it
      for i in 1..k loop
        if (best is null or got[i] < got[best]) and (pass = 2 or coalesce(sp->(p_agents[i]::text), '[]'::jsonb) ? coalesce(nullif(r.prog, ''), r.own)) and not exists (
          select 1 from jsonb_array_elements_text(case when jsonb_typeof(nl->(p_agents[i]::text)) = 'array' then nl->(p_agents[i]::text) else '[]'::jsonb end) y
           where y <> '' and lower(y) in (r.prog, r.own)) then best := i; end if;
      end loop;
      exit when best is not null;
    end loop;
    continue when best is null;
    update public.leads set assigned_to = p_agents[best] where id = r.id;
    got[best] := got[best] + 1; n := n + 1;
  end loop;
  return n;
end $function$;
revoke execute on function public.distribute_leads(text, uuid, uuid[]) from public, anon;
grant execute on function public.distribute_leads(text, uuid, uuid[]) to authenticated;

-- 23 Dec 2026: Soundarya takes no Telugu leads.
update public.settings set data = jsonb_set(data, '{assignment,noLang}',
  coalesce(data->'assignment'->'noLang', '{}'::jsonb) || '{"6458d355-dd29-44a0-b7bc-47309feb3982": ["Telugu"]}'::jsonb, true)
 where id = 1;
