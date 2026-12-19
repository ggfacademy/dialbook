-- Tamil-first lead assignment, with a backup group (19 Dec 2026).
-- Why: Tamil-only executives (Amsaveni, Jayashri, Jeshna) received 36–56 leads each since 1 Dec, while bilingual
-- staff received 110–296, because they also take Telugu, Hindi or Kannada leads. Chamu (Telugu, English) was in the
-- Tamil group too. The owner asked for Tamil leads to go first to Tamil-speaking executives, and to bilingual
-- executives only after that.
--
-- A "These people" rule in Settings → Lead assignment can now also have:
--   backup  people who get the rule's leads only when everyone in the first group is paused, or has reached the limit
--   cap     the limit: how many untouched new leads (last 14 days) a person may have: still in the first stage (New),
--           no call and no result logged. A lead someone moved to another stage by hand counts as handled, so people
--           on an iPhone (no Dialpro phone app) aren't blocked when they update their leads on the website.
-- With a limit: first group under the limit → backup under the limit → first group (everyone is full, keep sharing).
-- Without one: the backup only takes over when the whole first group is paused or inactive.
-- "If no rule matches → share among all telecallers" leaves out anyone listed in assignment.fallbackSkip
-- (e.g. Chamu takes Telugu leads only; a WhatsApp lead whose program isn't known yet isn't given to her).
-- People take turns within each group. agent_covers() still counts only the first group, so a Tamil WhatsApp lead
-- that landed on a backup person before its program was known is moved to the first group (program-routing.sql).
-- Safe to run again.

-- Untouched new leads (last 14 days) a person has: the "limit" count.
create or replace function public.agent_open_new(p_agent uuid) returns int
language sql stable security definer set search_path = public as $function$
  select count(*)::int from public.leads l
   where l.assigned_to = p_agent and coalesce(l.call_count, 0) = 0 and l.stage = 'new' and coalesce(l.last_outcome, '') = ''
     and not coalesce(l.contact_only, false) and not coalesce(l.dnd, false)
     and coalesce(l.last_enquiry_at, l.created_at) > now() - interval '14 days'
$function$;
revoke execute on function public.agent_open_new(uuid) from anon, authenticated, public;

create or replace function public.pick_assignee(p_language text, p_source text, p_campaign uuid)
returns uuid language plpgsql security definer set search_path = public as $function$
declare a jsonb; r jsonb; cands uuid[]; backs uuid[]; free uuid[]; k text; pos bigint; i int := 0; paused text[];
        v_lang text := p_language; cl text; v_cap int; tier text;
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
    cands := null; backs := null; tier := '';
    if coalesce(r->>'mode','speakers') = 'people' then
      select array_agg(p.id order by p.created_at) into cands from public.profiles p
       where p.active and p.id::text <> all(paused) and p.id::text in (select jsonb_array_elements_text(coalesce(r->'agents','[]'::jsonb)));
      select array_agg(p.id order by p.created_at) into backs from public.profiles p
       where p.active and p.id::text <> all(paused) and p.id::text in (select jsonb_array_elements_text(coalesce(r->'backup','[]'::jsonb)))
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
    else
      if coalesce(v_lang,'') = '' then continue; end if;
      select array_agg(p.id order by p.created_at) into cands from public.profiles p
       where p.active and p.id::text <> all(paused) and p.role = 'telecaller' and exists (select 1 from unnest(p.languages) x where lower(x) = lower(v_lang));
    end if;
    if cands is null or coalesce(array_length(cands,1),0) = 0 then continue; end if;
    k := 'rule:' || coalesce(nullif(r->>'id',''), i::text) || tier;
    insert into public.assign_state(key, n) values (k, 1)
      on conflict (key) do update set n = public.assign_state.n + 1 returning n into pos;
    return cands[((pos - 1) % array_length(cands,1)) + 1];
  end loop;
  if coalesce(a->>'fallback','all') = 'all' then
    select array_agg(id order by created_at) into cands from public.profiles where active and role = 'telecaller' and id::text <> all(paused)
       and id::text not in (select jsonb_array_elements_text(coalesce(a->'fallbackSkip','[]'::jsonb)));
    if cands is null then return null; end if;
    insert into public.assign_state(key, n) values ('fallback', 1)
      on conflict (key) do update set n = public.assign_state.n + 1 returning n into pos;
    return cands[((pos - 1) % array_length(cands,1)) + 1];
  end if;
  return null;
end $function$;

-- The Tamil rule: first Amsaveni, Jayashri, Jeshna and Soundarya; backup V Deepa, Samkalpana and Munieswari;
-- limit 5 untouched new leads (the owner's choice). (Chamu, who doesn't speak Tamil, is no longer in it.)
update public.settings s set data = jsonb_set(s.data, '{assignment,rules}', (
  select jsonb_agg(case when r->>'id' = 'r1' then r
      || jsonb_build_object('mode', 'people', 'language', 'Tamil',
           'agents', jsonb_build_array('7dbe471d-a815-4992-9a06-ac4d1178201d', 'fd32c133-4d68-4d2c-805c-d2452cdefb4e',
                                       '11d4e637-4066-43ed-83d1-97d394febd07', '6458d355-dd29-44a0-b7bc-47309feb3982'),
           'backup', jsonb_build_array('66e4fca9-5162-462f-9cee-aaf85272c99a', '406f27ef-2dca-4a8d-b2a5-640ead115da9',
                                       '74b71356-5dcf-4513-a283-a42fb14767b0'),
           'cap', 5)
    else r end order by o)
  from jsonb_array_elements(s.data->'assignment'->'rules') with ordinality e(r, o)))
where s.id = 1;

-- Chamu (Telugu, English) takes Telugu leads only: she isn't in the shared fallback (19 Dec 2026, owner's request).
update public.settings set data = jsonb_set(data, '{assignment,fallbackSkip}', '["0fa5cea5-4b68-4071-ab59-95e2cddec689"]'::jsonb, true)
 where id = 1;
