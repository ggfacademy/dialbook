-- Ads team requests, built 25 Dec 2026 at the owner's request ("Build all three").
--  1. No answer is never Lost: a lead marked Lost for a no-answer reason stays in Follow-up, next call in 7 days, tagged
--     "Unreachable" (Meta then gets "Unreachable" from supabase/meta-unreachable.sql). The tag goes when a call is answered.
--  2. "Not interested now" leads are tagged "Not now". A daily job puts them back in their caller's Follow-ups 3 to 14 days
--     before their program's next batch on the Training calendar: lost in the last 180 days, at most once every 60 days,
--     at most 15 a day per caller. The caller gets a team-chat alert. No message goes to the customer.
--     People who wrote "Not interested" to us themselves stay Lost (owner's decision, 29 Dec 2026).
--  3. ads_week_counts(): leads per Meta form and per WhatsApp program for a week, for Reports → Weekly ads counts.
-- Run once in the Supabase SQL editor (safe to run again).

-- no-answer reasons, including the call outcomes "Did not pick", "Busy / Cut the call", "Switched off / Not reachable"
create or replace function public.lost_is_unreach(p text) returns boolean
language sql immutable as $$
  select coalesce(p, '') ~* '(not reachable|unreachable|switched off|did ?n.?t pick|not picking|no answer|not answering|no response|not responding|cut the call|ringing)'
     and coalesce(p, '') !~* 'wrong'
$$;

-- a time of day in India, p_days from today (default 10:30 am)
create or replace function public.ist_day_at(p_days int, p_time interval default interval '10 hours 30 minutes') returns timestamptz
language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Kolkata') + make_interval(days => p_days) + p_time) at time zone 'Asia/Kolkata'
$$;

-- runs after leads_lost_reason (names run in alphabetical order), which fills a missing reason from the last call outcome.
-- Only when Lost or its reason is being set now, so editing an old lost lead leaves it alone.
create or replace function public.leads_lost_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage = 'lost' and (old.stage is distinct from 'lost' or new.lost_reason is distinct from old.lost_reason) then
    if public.lost_is_unreach(new.lost_reason) then
      new.stage := 'followup';
      new.lost_reason := '';
      new.lost_at := null;
      if new.next_follow_up_at is null or new.next_follow_up_at < now() + interval '1 day' then
        new.next_follow_up_at := public.ist_day_at(7);
      end if;
      if not ('Unreachable' = any(coalesce(new.tags, '{}'))) then new.tags := coalesce(new.tags, '{}') || 'Unreachable'::text; end if;
    elsif coalesce(new.lost_reason, '') ~* '^\s*not interested now' then
      if not ('Not now' = any(coalesce(new.tags, '{}'))) then new.tags := coalesce(new.tags, '{}') || 'Not now'::text; end if;
    end if;
    new.tags_text := coalesce(array_to_string(new.tags, ' | '), '');
  end if;
  return new;
end $$;
drop trigger if exists leads_lost_rules on public.leads;
create trigger leads_lost_rules before update of stage, lost_reason on public.leads
  for each row execute function public.leads_lost_rules();

-- the app calls this when the caller picks a no-answer reason: next call in 7 days, tag, and a note on the lead
create or replace function public.leads_unreachable(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int; due timestamptz := public.ist_day_at(7);
begin
  if not public.is_active() then raise exception 'not approved'; end if;
  with u as (
    update public.leads l
       set stage = case when l.stage = 'lost' then 'followup' else l.stage end,
           next_follow_up_at = due,
           tags = case when 'Unreachable' = any(coalesce(l.tags, '{}')) then l.tags else coalesce(l.tags, '{}') || 'Unreachable'::text end
     where l.id = any(p_ids) and l.stage <> 'won' and (l.assigned_to = auth.uid() or public.is_mgr())
    returning l.id)
  insert into public.activities(lead_id, actor_id, kind, text, data)
  select id, auth.uid(), 'note', 'Not reachable: kept in Follow-up instead of Lost. Next call on '
         || to_char(due at time zone 'Asia/Kolkata', 'FMDD Mon') || '.', jsonb_build_object('unreachable', true)
    from u;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.leads_unreachable(uuid[]) to authenticated;

-- an answered call (by the team or the AI) means the lead is reachable again
create or replace function public.calls_zz_unreach_tag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lead_id is not null and new.connected then
    update public.leads set tags = array_remove(tags, 'Unreachable')
     where id = new.lead_id and 'Unreachable' = any(coalesce(tags, '{}'));
  end if;
  return new;
exception when others then raise warning 'calls_zz_unreach_tag: %', sqlerrm; return new;
end $$;
drop trigger if exists calls_zz_unreach_tag on public.calls;
create trigger calls_zz_unreach_tag after insert or update of connected on public.calls
  for each row execute function public.calls_zz_unreach_tag();

-- program of a Training calendar batch, from its title ("MSME CHN", "MSME GAA MUMBAI", "MSME GAC TRICHY"…).
-- Same rule as tbInfo() in web/app.js.
create or replace function public.batch_campaign(p_title text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  w text[] := regexp_split_to_array(lower(coalesce(p_title, '')), '[^a-z]+');
  cities jsonb := '{"chn":"Chennai","chennai":"Chennai","vjw":"Vijayawada","vijayawada":"Vijayawada","hyd":"Hyderabad",
    "hyderabad":"Hyderabad","mum":"Mumbai","mumbai":"Mumbai","mys":"Mysuru","mysuru":"Mysuru","mysore":"Mysuru",
    "blr":"Bengaluru","bangalore":"Bengaluru","bengaluru":"Bengaluru","cbe":"Coimbatore","coimbatore":"Coimbatore",
    "madurai":"Madurai","try":"Trichy","trichy":"Trichy","trichi":"Trichy","tiruchy":"Trichy","tiruchi":"Trichy",
    "tiruchirappalli":"Trichy","delhi":"Delhi","pune":"Pune","kolkata":"Kolkata"}';
  x text; city text; kind text;
begin
  foreach x in array w loop
    if x <> '' and cities ? x then city := cities->>x; exit; end if;
  end loop;
  if city is null then return null; end if;
  kind := case when 'spi' = any(w) or 'solar' = any(w) then 'spi' when 'gjsci' = any(w) then 'gjsci'
               when 'gaa' = any(w) or 'audit' = any(w) then 'gaa' else 'gac' end;
  return (select c.id from public.campaigns c
           where position(lower(left(city, 6)) in lower(c.name)) > 0
             and case kind when 'spi' then c.name ~* 'solar' when 'gaa' then c.name ~* 'audit'
                           when 'gjsci' then c.name ~* 'gjsci' else c.name !~* 'audit|gjsci|solar' end
           order by c.active desc nulls last, c.name limit 1);
end $$;

-- "Not interested", "no longer needed": written to us by the person themselves since their last enquiry, and nothing like
-- YES, PAY, CALL or LATER after it. They stay Lost (owner, 29 Dec 2026); only leads that a caller marked come back.
create or replace function public.lead_said_no(p_lead uuid, p_since timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.wa_messages m
     where m.lead_id = p_lead and m.direction = 'in' and m.created_at >= p_since - interval '1 hour' and length(m.body) < 200
       and m.body ~* '(\m(not|n[o'']t) ?(at all |really |very |so |now |yet |any ?more )?(interested|intrested|intersted|needed|required)|\mno (longer|more) (needed|interested|required)|\mno (need|interest)\M|\m(don.?t|do not) (want|need)\M|\m(vendam|venda|vaddu|beda)\M|\mnahin? chahiye|வேண்டாம்|వద్దు|नहीं चाहिए|ಬೇಡ)'
       and not exists (select 1 from public.wa_messages y where y.lead_id = m.lead_id and y.direction = 'in' and y.created_at > m.created_at
                          and public.wa_reply_action(y.body) in ('yes', 'pay', 'call', 'later')))
$$;
revoke execute on function public.lead_said_no(uuid, timestamptz) from anon, authenticated, public;

-- the daily job. Settings → data.notNow can change it: {"on":true,"days":14,"cap":15,"gap":60,"age":180}
-- A lead whose caller is paused in Settings → Lead assignment (or switched off) goes to whoever gets new leads for that
-- language now, the same way as a new lead. "cap" counts each caller's own leads and the ones moved to them.
create or replace function public.notnow_reopen_run() returns int
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select data->'notNow' from public.settings where id = 1), '{}');
  paused text[] := coalesce((select array_agg(x) from public.settings s,
                     jsonb_array_elements_text(coalesce(s.data->'assignment'->'paused', '[]'::jsonb)) x where s.id = 1), '{}');
  days int := coalesce((cfg->>'days')::int, 14);
  cap int := coalesce((cfg->>'cap')::int, 15);
  gap int := coalesce((cfg->>'gap')::int, 60);
  age int := coalesce((cfg->>'age')::int, 180);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  h int := extract(hour from now() at time zone 'Asia/Kolkata');
  due timestamptz; snd uuid; o record; r record; nw uuid; tot int := 0;
  done jsonb; cand jsonb; pick jsonb; num jsonb;   -- brought back today, who could come back, who does, and how many per caller
begin
  if coalesce((cfg->>'on')::boolean, true) = false then return 0; end if;
  due := case when h between 9 and 18 then now() else public.ist_day_at(case when h >= 19 then 1 else 0 end) end;
  snd := (select id from public.profiles where role = 'admin' and active order by created_at limit 1);
  -- brought back earlier today (if the job is run again by hand), so the daily limit holds
  select coalesce(jsonb_object_agg(x.o, x.c), '{}') into done
    from (select l.assigned_to o, count(*) c from public.activities a join public.leads l on l.id = a.lead_id
           where a.data ? 'notnow' and a.created_at >= public.ist_day_at(0, interval '0') and l.assigned_to is not null group by 1) x;
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'owner', l.assigned_to, 'moved', p.id is null or not p.active or l.assigned_to::text = any(paused),
           'language', l.language, 'source', l.source, 'campaign_id', l.campaign_id, 'uid', b.uid, 'starts', b.starts, 'city', b.city, 'lost_at', l.lost_at)), '[]') into cand
    from public.leads l
    left join public.profiles p on p.id = l.assigned_to
    cross join lateral (
      select tb.uid, tb.starts, regexp_replace(c.name, '^.*[-–]\s*', '') city
        from public.training_batches tb
        join public.campaigns c on c.id = l.campaign_id
       where tb.starts between today + 3 and today + days and public.batch_program(tb.title) = l.campaign_id   -- supabase/batch-files.sql: only batches open to everyone
       order by tb.starts limit 1) b
   where l.stage = 'lost' and 'Not now' = any(coalesce(l.tags, '{}'))
     and coalesce(l.lost_reason, '') ~* '^\s*not interested now'
     and l.lost_at > now() - make_interval(days => age)
     and not coalesce(l.dnd, false) and not coalesce(l.contact_only, false) and l.campaign_id is not null
     and not exists (select 1 from public.activities a
                      where a.lead_id = l.id and a.data ? 'notnow' and a.created_at > now() - make_interval(days => gap))
     and not public.lead_said_no(l.id, coalesce(l.last_enquiry_at, l.created_at));
  -- each caller's own leads, most recently lost first
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'owner', x.owner, 'moved', false, 'old_owner', x.owner, 'uid', x.uid, 'starts', x.starts, 'city', x.city,
           'lost_on', (x.lost_at at time zone 'Asia/Kolkata')::date)), '[]') into pick
    from (select c.*, row_number() over (partition by c.owner order by c.lost_at desc) rn
            from jsonb_to_recordset(cand) as c(id uuid, owner uuid, moved boolean, uid text, starts date, city text, lost_at timestamptz) where not c.moved) x
   where x.rn <= cap - coalesce((done->>(x.owner::text))::int, 0);
  select coalesce(jsonb_object_agg(x.o, x.c), '{}') into num from (select n->>'owner' o, count(*) c from jsonb_array_elements(pick) n group by 1) x;
  -- leads of people who no longer take leads
  for r in select * from jsonb_to_recordset(cand) as c(id uuid, owner uuid, moved boolean, language text, source text, campaign_id uuid, uid text, starts date, city text, lost_at timestamptz)
            where c.moved order by c.lost_at desc limit cap * 4 loop
    nw := public.pick_assignee(r.language, r.source, r.campaign_id);
    continue when nw is null or coalesce((num->>(nw::text))::int, 0) + coalesce((done->>(nw::text))::int, 0) >= cap;
    pick := pick || jsonb_build_object('id', r.id, 'owner', nw, 'moved', true, 'old_owner', r.owner, 'uid', r.uid, 'starts', r.starts, 'city', r.city,
                                       'lost_on', (r.lost_at at time zone 'Asia/Kolkata')::date);
    num := num || jsonb_build_object(nw::text, coalesce((num->>(nw::text))::int, 0) + 1);
  end loop;
  update public.leads l set stage = 'followup', next_follow_up_at = due from jsonb_to_recordset(pick) as n(id uuid, owner uuid, moved boolean, old_owner uuid, uid text, starts date, city text, lost_on date)
   where l.id = n.id and not n.moved;
  update public.leads l set stage = 'followup', next_follow_up_at = due, assigned_to = n.owner
    from jsonb_to_recordset(pick) as n(id uuid, owner uuid, moved boolean, old_owner uuid, uid text, starts date, city text, lost_on date)
   where l.id = n.id and n.moved;
  insert into public.activities(lead_id, kind, text, data)
  select n.id, 'assign', '', jsonb_build_object('to', n.owner)
    from jsonb_to_recordset(pick) as n(id uuid, owner uuid, moved boolean, old_owner uuid, uid text, starts date, city text, lost_on date) where n.moved;
  insert into public.activities(lead_id, kind, text, data)
  select n.id, 'note', 'Not interested now (lost on ' || to_char(n.lost_on, 'FMDD Mon') || '): back in Follow-ups for the '
         || n.city || ' batch starting ' || to_char(n.starts, 'FMDD Mon YYYY') || '. Please call once to offer it.'
         || case when n.moved then ' Moved here from ' || coalesce((select p.name from public.profiles p where p.id = n.old_owner), 'no one')
                 || ', who no longer takes leads.' else '' end,
         jsonb_build_object('notnow', n.uid)
    from jsonb_to_recordset(pick) as n(id uuid, owner uuid, moved boolean, old_owner uuid, uid text, starts date, city text, lost_on date);
  get diagnostics tot = row_count;
  if snd is not null then
    for o in select n.owner, count(*) c, (array_agg(n.id))[1] one,
                    string_agg(distinct n.city || ' (' || to_char(n.starts, 'FMDD Mon') || ')', ', ') b
               from jsonb_to_recordset(pick) as n(id uuid, owner uuid, moved boolean, old_owner uuid, uid text, starts date, city text, lost_on date)
               join public.profiles p on p.id = n.owner and p.active
              where n.owner <> snd group by n.owner loop
      insert into public.team_messages(channel, sender_id, body, lead_id)
      values (public.team_dm(snd, o.owner), snd,
              'Auto alert: ' || o.c || ' "Not interested now" lead' || case when o.c = 1 then ' is' else 's are' end
              || ' back in your Follow-ups because the next batch is coming up: ' || o.b
              || '. Please call each once to offer it.', o.one);
    end loop;
  end if;
  return tot;
end $$;
revoke execute on function public.notnow_reopen_run() from anon, authenticated, public;   -- only the daily job uses it

-- tag the leads already lost as "Not interested now"
update public.leads set tags = coalesce(tags, '{}') || 'Not now'::text
 where stage = 'lost' and coalesce(lost_reason, '') ~* '^\s*not interested now' and not ('Not now' = any(coalesce(tags, '{}')));

-- every day at 9:37 am India time
select cron.unschedule('notnow-reopen') where exists (select 1 from cron.job where jobname = 'notnow-reopen');
select cron.schedule('notnow-reopen', '7 4 * * *', 'select public.notnow_reopen_run()');

-- Weekly ads counts: leads that came in during the week (new, or enquired again), per Meta form and per WhatsApp program,
-- and where they stand now. Contacted = an answered call by the team. Qualified = the QualifiedLead rule
-- (supabase/qualified-lead.sql), now or earlier. Paid = Converted. Lost = Lost now.
create or replace function public.ads_week_counts(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_mgr() then raise exception 'managers only'; end if;
  with c as (
    select l.id, l.stage, l.campaign_id, l.screen_dates, l.screen_fee,
           l.created_at >= p_from and l.created_at < p_to is_new,
           case when l.source = 'FACEBOOK' or exists (select 1 from public.lead_refs r where r.lead_id = l.id and r.ref like 'fb:%') then 'form'
                when l.source in ('INTERAKT', 'WHATSAPP') or exists (select 1 from public.wa_ctwa w where w.lead_id = l.id) then 'wa'
                else 'other' end kind,
           nullif(btrim(l.extra->>'form'), '') form,
           exists (select 1 from public.calls k where k.lead_id = l.id and k.connected and k.ai_call_id is null
                      and coalesce(k.source, '') <> 'ai') spoke
      from public.leads l
     where not coalesce(l.contact_only, false)
       and ((l.created_at >= p_from and l.created_at < p_to) or (l.last_enquiry_at >= p_from and l.last_enquiry_at < p_to))),
  f as (
    select c.kind,
           case c.kind when 'form' then coalesce(c.form, 'Form name not recorded')
                       when 'wa' then coalesce((select p.name from public.campaigns p where p.id = c.campaign_id), 'No program')
                       else 'Other sources' end name,
           c.is_new, c.spoke or c.stage = 'won' contacted,
           c.stage = 'won' or (c.stage in ('interested', 'negotiation') and c.screen_dates in ('yes', 'next') and c.screen_fee = 'yes' and c.spoke)
             or exists (select 1 from public.meta_capi_events e where e.lead_id = c.id and e.event = 'QualifiedLead') qualified,
           c.stage = 'won' paid, c.stage = 'lost' lost
      from c)
  select jsonb_build_object('at', now(), 'rows', coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'name', name, 'n', n, 'repeat', rep,
           'contacted', ct, 'qualified', q, 'paid', pd, 'lost', ls) order by kind, n desc, name), '[]'::jsonb))
    into res
    from (select kind, name, count(*) n, count(*) filter (where not is_new) rep, count(*) filter (where contacted) ct,
                 count(*) filter (where qualified) q, count(*) filter (where paid) pd, count(*) filter (where lost) ls
            from f group by 1, 2) z;
  return res;
end $$;
grant execute on function public.ads_week_counts(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
