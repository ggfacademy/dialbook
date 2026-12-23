-- Lead assignment: a bigger share for some people in a rule (owner's decision, 23 Dec 2026: Samkalpana gets most of
-- the Tamil and Telugu leads, the rest is shared by the others in the rule).
-- A "These people" rule can carry  "weights": {"<profile id>": 3, ...}  (Settings → Lead assignment → Share).
-- Someone with share 3 gets 3 turns for every 1 turn of someone with share 1 (missing = 1, at most 9).
-- The turns are spread out (S D S M S, not S S S D M). The limit on untouched new leads still applies first:
-- someone at the limit is skipped, so their turns go to the others in the rule until they catch up.
-- Backup people always share equally. Applied via the Supabase tools. Safe to run again.

create or replace function public.pick_assignee(p_language text, p_source text, p_campaign uuid)
 returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare a jsonb; r jsonb; cands uuid[]; backs uuid[]; free uuid[]; k text; pos bigint; i int := 0; paused text[];
        v_lang text := p_language; cl text; v_cap int; tier text;
        ws int[]; cur int[]; seq uuid[]; tot int; nc int; s int; q int; best int;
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

-- 23 Dec 2026: Samkalpana 3 shares in the Tamil and Telugu rules; the Telugu rule gets the same limit as Tamil (10).
update public.settings s set data = jsonb_set(s.data, '{assignment,rules}', (
  select jsonb_agg(case
           when r->>'language' in ('Tamil', 'Telugu') and coalesce(r->>'mode','') = 'people'
             then r || jsonb_build_object('weights', jsonb_build_object('406f27ef-2dca-4a8d-b2a5-640ead115da9', 3))
                    || case when coalesce(r->>'cap','') = '' then jsonb_build_object('cap', '10') else '{}'::jsonb end
           else r end order by ord)
    from jsonb_array_elements(s.data->'assignment'->'rules') with ordinality e(r, ord)))
 where s.id = 1;

-- 23 Dec 2026, one-off (already run): Soundarya does not take Telugu leads. Her 17 open leads on a Telugu program or with
-- lead language Telugu (most passed to her by Chamu / V Deepa) were moved to Samkalpana, with a note on each lead.
-- with mv as (select l.id, c.name prog, c.language prog_lang from leads l left join campaigns c on c.id = l.campaign_id
--   where l.assigned_to = '6458d355-dd29-44a0-b7bc-47309feb3982' and l.stage not in ('won','lost') and not coalesce(l.contact_only,false)
--     and (lower(coalesce(c.language,'')) = 'telugu' or lower(coalesce(l.language,'')) = 'telugu'))
-- update leads ... set assigned_to = '406f27ef-2dca-4a8d-b2a5-640ead115da9' + an 'assign' activity per lead.
