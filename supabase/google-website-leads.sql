-- Google Ads enquiries through the company website (12 Dec 2026).
-- The Google ads send people to globalgoldfoundation.com, whose forms send enquiries to Dialpro's "Website" lead source
-- (see the developer instructions). When the website also passes Google's click ID (gclid / gbraid / wbraid) or
-- utm_source=google, the enquiry is saved with source GOOGLE ADS, so it shows as Google in the lead-source report.
-- Same as ingest_lead in no-duplicates.sql, plus that one rule. Already applied.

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
  v_src text := coalesce(p->>'source','');
begin
  if auth.uid() is not null and not public.is_mgr() then raise exception 'not allowed'; end if;
  if v_ref is not null and exists (select 1 from public.lead_refs r where r.ref = v_ref) then
    return jsonb_build_object('status', 'duplicate');
  end if;
  if length(k) < 6 and coalesce(p->>'email','') = '' then
    return jsonb_build_object('status', 'skipped', 'reason', 'no phone or email');
  end if;

  -- An enquiry that came from a Google ad (the website passes Google's click ID, or utm_source=google) counts as GOOGLE ADS
  if coalesce(p->'extra'->>'gclid', '') <> '' or coalesce(p->'extra'->>'gbraid', '') <> '' or coalesce(p->'extra'->>'wbraid', '') <> ''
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
