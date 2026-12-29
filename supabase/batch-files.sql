-- Dialbook Pro – every batch has its own designs and its own payment code.
-- Run in Supabase → SQL Editor before deploying the "whatsapp" function. Safe to run again.
-- Run it AFTER these files, and again whenever one of them is run again, because it replaces functions of theirs:
-- training-calendar.sql, welcome-pack.sql, course-video.sql, payment-qr.sql, contacts.sql, nurture.sql, nurture-language.sql,
-- batch-announce.sql, sales-tools.sql, conversion-boost.sql, ai-backup.sql (it also needs auto-messages.sql).
--
-- MSME makes a new payment page (so a new QR code) for every batch and closes it when the batch starts, and posters and
-- pamphlets carry the dates of one batch. So both belong to a batch of the Training calendar, not to a program:
--   training_batches.poster_url                               the poster (as before)
--   training_batches.designs  pamphlet, pamphlet2, reminder, poster_bw    links to pictures
--                             pay_link, pay_qr, pay_at        the payment page, the picture of its code, when it was added
--                             <name>_d                        the first day the batch had when the file was added: after a move in the
--                                                             calendar the app warns, and welcome messages leave poster and pamphlet out
--                             <name>_was                      the file a manager took away: running announcements still show it, so the
--                                                             next one that is added replaces it there too
-- What Dialpro does with them:
--   * First welcome message: the poster of the program's next batch. No poster yet: its pamphlet, else the course's sample
--     certificate, never a poster of a finished batch. Tamil message of day 1: the pamphlet, else the poster. (program_sync)
--   * Payment messages: the "whatsapp" function asks program_payment() for the code of the next batch at the moment it sends.
--     No code yet: the lead waits in the program's payment message, the rest of the welcome flow goes on, and
--     training_batch_payment() lets the waiting ones go as soon as a manager adds the code (Campaigns → Payment QR, or the
--     Training calendar). Who waits doesn't count as "in a running flow" for announcements and other flows, and keeps the
--     place when the town, the language or the program of the lead changes.
--   * No batch planned (none yet, or the last one was cancelled): messages say "To be announced" instead of old dates, and
--     payment messages wait. campaigns.details.dates_cal = the dates last taken from the calendar, to tell them from typed ones.
-- This file also replaces set_program_payment() of payment-qr.sql, which had never been run in the live database
-- ("Use this QR" could not save a code before 29 Dec 2026).

alter table public.training_batches add column if not exists designs jsonb not null default '{}'::jsonb;

-- Files of an event that left the calendar, or whose title now names another course: put aside for two weeks, for when it
-- comes back (an event deleted by mistake, a title corrected). Only the functions below use it.
create table if not exists public.training_batch_files (
  course     text not null,               -- the program's id, or the title of an event that matches no program
  starts     date not null,
  poster_url text not null default '',
  designs    jsonb not null default '{}'::jsonb,
  kept_at    timestamptz not null default now(),
  primary key (course, starts)
);
alter table public.training_batch_files enable row level security;
revoke all on public.training_batch_files from anon, authenticated;

-- "18th Jan to 21st Jan 2027", "9th and 10th Jan 2027", as the welcome messages and the programs' details say it
create or replace function public.batch_dates(p_from date, p_to date) returns text
language sql stable set search_path = public as $$
  select case when p_to <= p_from then to_char(p_from, 'FMDDth Mon YYYY')
              when p_to = p_from + 1 then to_char(p_from, case when extract(day from p_to) = 1 then 'FMDDth Mon' else 'FMDDth' end) || ' and ' || to_char(p_to, 'FMDDth Mon YYYY')
              else to_char(p_from, 'FMDDth Mon') || ' to ' || to_char(p_to, 'FMDDth Mon YYYY') end
$$;

-- The program of a batch that is open to everyone: those have MSME (or GJSCI, the other certificate) in the title. An event like
-- "IB CHN GAC", a training held for one company, has no payment page and must not become Chennai's next batch.
-- (batch_countdown.title_match asks for MSME too; the app has the same rule in tbOpen(), the sender in nextBatch().)
create or replace function public.batch_program(p_title text) returns uuid
language sql stable set search_path = public as $$
  select case when p_title ~* '\m(MSME|GJSCI)\M' then public.batch_campaign(p_title) end
$$;

-- The batch people can still join (a batch that starts today is too late: MSME closes the payment page that morning)
create or replace function public.batch_next(p_campaign uuid) returns setof public.training_batches
language sql stable security definer set search_path = public as $$
  select t.* from public.training_batches t
   where t.starts > (now() at time zone 'Asia/Kolkata')::date and public.batch_program(t.title) = p_campaign
   order by t.starts, coalesce(t.designs->>'pay_qr', '') = '', t.uid limit 1   -- twice in the calendar: the one with the code (tbOf in web/app.js does the same)
$$;

-- The payment code a program's messages carry now. null = the program was never in the calendar: its messages keep their own
-- picture. missing = there is no coming batch, or MSME's code for it has not been added yet: the message waits.
create or replace function public.program_payment(p_campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.training_batches;
begin
  select * into b from public.batch_next(p_campaign);
  if b.uid is null and not exists (select 1 from public.training_batches t where public.batch_program(t.title) = p_campaign)
     and not exists (select 1 from public.campaigns c where c.id = p_campaign and c.details ? 'dates_cal') then return null; end if;
  return jsonb_build_object('uid', b.uid, 'starts', b.starts, 'ends', b.ends, 'qr', nullif(b.designs->>'pay_qr', ''),
                            'missing', coalesce(b.designs->>'pay_qr', '') = '');
end $$;

-- Puts a lead into the payment message of their program ("Payment - CHN": Automations → Payment pending), where they wait until
-- there is a code. Not again within a day of the last one, unless the program has no code now (then that was the last batch's).
-- false = the program has no payment message.
create or replace function public.payment_queue(p_lead uuid, p_campaign uuid default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_seq uuid; v_camp uuid;
begin
  select q.id, x.c into v_seq, v_camp
    from public.leads l
    join public.settings s on s.id = 1
    cross join lateral (values (l.campaign_id, 1), (p_campaign, 2)) x(c, o)
    join public.nurture_sequences q on q.id::text = s.data->'autoMsg'->'campStages'->(x.c::text)->>'negotiation'
   where l.id = p_lead
     and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(q.steps) = 'array' then q.steps else '[]'::jsonb end) st
                   join public.wa_templates t on t.id::text = st->>'template_id' and t.header_type = 'image' and t.name ~* '^payment')
   order by x.o limit 1;
  if v_seq is null then return false; end if;
  insert into public.nurture_enrollments as e (sequence_id, lead_id, next_at, last_error) values (v_seq, p_lead, now(), 'Waiting for the payment code')
  on conflict (sequence_id, lead_id) do update
     set status = 'active', step = 0, attempts = 0, last_error = excluded.last_error, stop_reason = null, enrolled_at = now(), next_at = now()
   where not (e.status = 'active' and e.step = 0)
     and (e.last_sent_at is null or e.last_sent_at < now() - interval '1 day' or coalesce((public.program_payment(v_camp)->>'missing')::boolean, false));
  return true;
end $$;

-- For the "whatsapp" function: a welcome flow came to its payment message (p_step) while there is no code. The lead goes on to the
-- next message of the flow (due at p_next; null = that was the last one) and waits for the code in the program's payment message.
-- Both or nothing, so that two runs at the same time can't make a message go twice. Answers: moved · waits (the program has no
-- payment message, so the welcome flow itself waits here) · changed (another run or a person was faster)
create or replace function public.payment_when_ready(p_enrollment uuid, p_step int, p_next timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare v_lead uuid; v_flow uuid;
begin
  update public.nurture_enrollments
     set step = step + 1, attempts = 0, last_error = null, next_at = coalesce(p_next, next_at), status = case when p_next is null then 'done' else 'active' end
   where id = p_enrollment and step = p_step and status = 'active' and next_at <= now()
  returning lead_id, sequence_id into v_lead, v_flow;
  if not found then return 'changed'; end if;
  if public.payment_queue(v_lead, (select campaign_id from public.nurture_sequences where id = v_flow)) then return 'moved'; end if;   -- the flow's program, if the lead's own has no payment message
  update public.nurture_enrollments
     set step = p_step, status = 'active', next_at = now() + interval '12 hours', last_error = 'Waiting for the payment code' where id = p_enrollment;
  return 'waits';
end $$;

-- The code is there: everyone who waits for it gets it with the next run, in the program's own payment message and in other
-- flows with a payment message about this program
create or replace function public.payment_release(p_campaign uuid) returns int
language plpgsql security definer set search_path = public as $$
declare pay jsonb; n int := 0;
begin
  if p_campaign is null or coalesce((public.program_payment(p_campaign)->>'missing')::boolean, false) then return 0; end if;
  select case when jsonb_typeof(data->'autoMsg'->'campStages') = 'object' then data->'autoMsg'->'campStages' else '{}'::jsonb end into pay from public.settings where id = 1;
  update public.nurture_enrollments e set next_at = now(), last_error = null
    from public.leads l, public.nurture_sequences s
   where l.id = e.lead_id and s.id = e.sequence_id and e.status = 'active' and e.last_error = 'Waiting for the payment code'
     and (e.sequence_id::text = pay->(p_campaign::text)->>'negotiation'
          or (coalesce(s.campaign_id, l.campaign_id) = p_campaign
              and not exists (select 1 from jsonb_each(pay) x where x.value->>'negotiation' = e.sequence_id::text)));
  get diagnostics n = row_count;
  -- a flow of no program can be about this program whatever program the lead is in (its template names the city): the sender looks again
  update public.nurture_enrollments e set next_at = now() from public.nurture_sequences s
   where s.id = e.sequence_id and s.campaign_id is null and e.status = 'active' and e.last_error = 'Waiting for the payment code'
     and not exists (select 1 from jsonb_each(pay) x where x.value->>'negotiation' = e.sequence_id::text);
  return n;
end $$;

-- One payment page, however its link is written: http, without www, with a line break of the QR picture, a slash at the end. An MSME
-- page is known by the number of its event, whatever comes behind it. Other links can carry their number after ? or #, so those count.
create or replace function public.pay_link_key(p text) returns text
language sql immutable set search_path = public as $$
  select coalesce('cftichennai.in/event/' || substring(k from '^cftichennai\.in/event/[^/?#]*-([0-9]+)([/?#]|$)'), regexp_replace(k, '/+$', ''))
    from (select regexp_replace(lower(regexp_replace(coalesce(p, ''), '\s+', '', 'g')), '^https?://(www\.)?', '') as k) x
$$;

-- A manager adds a batch's payment code (or takes it away: empty link). p_move: the link was saved on another batch by mistake
create or replace function public.training_batch_payment(p_uid text, p_link text, p_qr text, p_move boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.training_batches; o public.training_batches;
begin
  if not public.is_mgr() then raise exception 'Only an admin or a manager can change a payment code'; end if;
  p_link := btrim(coalesce(p_link, '')); p_qr := btrim(coalesce(p_qr, ''));
  select * into b from public.training_batches where uid = p_uid for update;
  if not found then raise exception 'That batch is no longer in the Training calendar'; end if;
  if p_link = '' then
    update public.training_batches set designs = designs - 'pay_link' - 'pay_qr' - 'pay_at' - 'pay_d' where uid = p_uid;
    return jsonb_build_object('waiting', 0);
  end if;
  if b.starts <= (now() at time zone 'Asia/Kolkata')::date then raise exception 'That batch has started, so its payment page is closed.'; end if;
  if p_link !~* '^(https?://|upi:)\S+$' or length(p_link) > 1500 then raise exception 'The payment link must be a full link starting with https://'; end if;
  if p_qr !~ '^https://yyrovakknsuanlolrlth\.supabase\.co/storage/v1/object/public/wa-media/qr/[^/]+\.png$' then
    raise exception 'The QR picture must be one Dialpro made';
  end if;
  -- MSME makes a new page for every batch, so a link that is on another batch already is that batch's (a UPI address can be the same)
  select * into o from public.training_batches t
   where t.uid <> p_uid and p_link !~* '^upi:' and public.pay_link_key(t.designs->>'pay_link') = public.pay_link_key(p_link)
   order by t.starts desc limit 1;
  if found and not coalesce(p_move, false) then
    raise exception 'This is the payment link of another batch: % (%). MSME gives every batch its own link, so ask them for the link of this one.',
      coalesce((select c.name from public.campaigns c where c.id = public.batch_campaign(o.title)), o.title), public.batch_dates(o.starts, o.ends);
  elsif found then
    update public.training_batches t set designs = t.designs - 'pay_link' - 'pay_qr' - 'pay_at' - 'pay_d'
     where t.uid <> p_uid and public.pay_link_key(t.designs->>'pay_link') = public.pay_link_key(p_link);
  end if;
  update public.training_batches
     set designs = designs || jsonb_build_object('pay_link', p_link, 'pay_qr', p_qr, 'pay_at', now(), 'pay_d', starts) where uid = p_uid;
  return jsonb_build_object('waiting', public.payment_release(public.batch_program(b.title)));
end $$;

-- Payment QR in older versions of the app: the code goes to the program's next batch
create or replace function public.set_program_payment(p_campaign uuid, p_link text, p_qr text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid text; v_seq uuid; nm text;
begin
  if not public.is_mgr() then raise exception 'Only an admin or a manager can change a program''s payment QR'; end if;
  select nullif(data->'autoMsg'->'campStages'->(p_campaign::text)->>'negotiation', '')::uuid into v_seq from public.settings where id = 1;
  select name into nm from public.nurture_sequences where id = v_seq;
  select uid into v_uid from public.batch_next(p_campaign);
  if v_uid is not null then
    perform public.training_batch_payment(v_uid, p_link, p_qr);
  elsif public.program_payment(p_campaign) is not null then
    raise exception 'There is no coming batch of this program in the Training calendar. Add it to the Google Calendar first, then its payment code.';
  else   -- a program without batches in the calendar: the code stays on the program and in its payment messages
    p_link := btrim(coalesce(p_link, '')); p_qr := btrim(coalesce(p_qr, ''));
    if p_link !~* '^(https?://|upi:)\S+$' or length(p_link) > 1500 then raise exception 'The payment link must be a full link starting with https://'; end if;
    if p_qr !~ '^https://yyrovakknsuanlolrlth\.supabase\.co/storage/v1/object/public/wa-media/qr/[^/]+\.png$' then raise exception 'The QR picture must be one Dialpro made'; end if;
    update public.campaigns set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('pay_link', p_link, 'pay_qr', p_qr, 'pay_qr_at', now()) where id = p_campaign;
    if not found then raise exception 'Program not found'; end if;
    update public.nurture_sequences s
       set steps = (select jsonb_agg(case when exists (select 1 from public.wa_templates t where t.id::text = st->>'template_id' and t.header_type = 'image'
                                                                                          and (s.id = v_seq or t.name ~* '^payment'))
                                          then st || jsonb_build_object('header_url', p_qr) else st end order by o)
                      from jsonb_array_elements(s.steps) with ordinality x(st, o))
     where (s.id = v_seq or (s.auto_enroll and s.campaign_id = p_campaign)) and jsonb_typeof(s.steps) = 'array' and jsonb_array_length(s.steps) > 0;
  end if;
  return jsonb_build_object('sequences', case when nm is null then '[]'::jsonb else jsonb_build_array(nm) end);
end $$;

-- A manager adds, replaces, confirms (the same link again, after the batch was moved) or removes (empty link) one of a batch's designs
create or replace function public.training_batch_design(p_uid text, p_kind text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  if p_kind is null or p_kind not in ('poster', 'pamphlet', 'pamphlet2', 'reminder', 'poster_bw') then raise exception 'unknown kind of design'; end if;
  p_url := btrim(coalesce(p_url, ''));
  if p_url <> '' and p_url !~ '^https://\S+$' then raise exception 'The design needs a public https link.'; end if;
  select coalesce(nullif(case when p_kind = 'poster' then poster_url else designs->>p_kind end, ''), designs->>(p_kind || '_was'), '') into v_old
    from public.training_batches where uid = p_uid for update;
  if not found then raise exception 'That batch is no longer in the training calendar.'; end if;
  update public.training_batches
     set poster_url = case when p_kind = 'poster' then p_url else poster_url end,
         designs = (designs - p_kind - (p_kind || '_d') - (p_kind || '_was'))
                   || case when p_url <> '' then jsonb_build_object(p_kind || '_d', starts) when v_old <> '' then jsonb_build_object(p_kind || '_was', v_old) else '{}'::jsonb end
                   || case when p_url <> '' and p_kind <> 'poster' then jsonb_build_object(p_kind, p_url) else '{}'::jsonb end
   where uid = p_uid;
  -- a new picture also goes into this batch's announcements that are still being sent
  if p_url <> '' and v_old <> '' and v_old <> p_url then
    update public.nurture_sequences s
       set steps = (select jsonb_agg(case when st->>'header_url' = v_old then st || jsonb_build_object('header_url', p_url) else st end order by i)
                      from jsonb_array_elements(s.steps) with ordinality x(st, i))
     where s.id in (select a.sequence_id from public.batch_announcements a where a.batch_uid = p_uid)
       and case when jsonb_typeof(s.steps) = 'array' then exists (select 1 from jsonb_array_elements(s.steps) st where st->>'header_url' = v_old) else false end;
    update public.batch_announcements set header_url = p_url where batch_uid = p_uid and header_url = v_old;
  end if;
  perform public.program_sync();
end $$;

-- "Change poster" in older versions of the app
create or replace function public.training_batch_poster(p_uid text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.training_batch_design(p_uid, 'poster', p_url);
end $$;

-- ---------------------------------------------------------------------
-- Dates, venue, poster and pamphlet of the next batch, into the program and its welcome messages (hourly)
-- ---------------------------------------------------------------------
create or replace function public.program_sync() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; b public.training_batches; c public.campaigns; d text; cal text; v text; plain text; poster text; card text; tpl uuid; p text; out jsonb := '[]'::jsonb;
begin
  for r in select * from (values
    ('Gold Appraisal Training - Chennai',         'Chennai',    'gac_batch_announce'),
    ('Gold Appraisal Training - Hyderabad',       'Hyderabad',  'gac_batch_announce'),
    ('Gold Appraisal Training - Vijayawada',      'Vijayawada', 'gac_batch_announce'),
    ('Gold Audit and Appraisal – Mumbai',         'Mumbai',     'gaa_batch_announce'),
    ('Gold Audit and Appraisal – Mysuru',         'Mysuru',     'gaa_batch_announce'),
    ('Gold Appraisal Training - Trichy',          'Trichy',     'gac_batch_announce'),
    ('Solar Power Installation Training - Trichy', 'Trichy',    '')
  ) x(camp, city, tpl_name) loop
    select * into c from public.campaigns where name = r.camp;
    if not found then continue; end if;
    -- without a poster of the batch: the course's sample certificate, never the poster of a finished batch
    select case when x ~* '^https://' then x else 'https://dialpro.globalgoldfoundation.com/' || ltrim(x, '/') end into plain
      from regexp_split_to_table(coalesce(c.details->>'specimen', ''), '[\s,]+') with ordinality s(x, i)
     where x ~* '\.(jpe?g|png)(\?\S*)?$' order by i limit 1;
    plain := coalesce(plain, 'https://dialpro.globalgoldfoundation.com/media/ggf-emblem.png');
    -- the next batch that has not started yet. cal = the dates last taken from the calendar, to tell them from dates a manager typed
    select * into b from public.batch_next(c.id);
    cal := case when b.uid is not null then public.batch_dates(b.starts, b.ends)
                else coalesce(c.details->>'dates_cal', (select public.batch_dates(t.starts, t.ends) from public.training_batches t
                                                         where public.batch_program(t.title) = c.id order by t.starts desc limit 1)) end;
    d := case when b.uid is not null then cal
              when c.details->>'dates' = cal then 'To be announced'   -- no batch planned: not the dates of the one that is over or was cancelled
              else coalesce(c.details->>'dates', '') end;
    if cal is distinct from c.details->>'dates_cal' or d <> coalesce(c.details->>'dates', '') then
      update public.campaigns set details = coalesce(details, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('dates', nullif(d, ''), 'dates_cal', cal)) where id = c.id;
    end if;
    -- a picture that shows other dates (the batch was moved since it was added) stays out until a manager confirms or replaces it
    poster := case when coalesce(nullif(b.designs->>'poster_d', ''), b.starts::text) = b.starts::text then substring(b.poster_url from '^https://.*$') end;
    card := coalesce(case when coalesce(nullif(b.designs->>'pamphlet_d', ''), b.starts::text) = b.starts::text then substring(b.designs->>'pamphlet' from '^https://.*$') end, poster, plain);
    poster := coalesce(poster, card);
    v := regexp_replace(regexp_replace(coalesce(c.details->>'venue', ''), '\s*\n\s*', ', ', 'g'), ',\s*,', ',', 'g');
    p := left('{first_name}|' || r.city || '|' || replace(coalesce(nullif(d, ''), '-'), '|', '/') || '|' || replace(coalesce(nullif(v, ''), '-'), '|', '/'), 800)
         || case when coalesce(c.details->>'video', '') ~* '^https://\S+$' then '{video_note}' else '' end;
    select id into tpl from public.wa_templates
     where name = r.tpl_name and status ~* 'approved' and unsupported = '' order by (language = 'en') desc limit 1;
    if tpl is not null then
      update public.nurture_sequences
         set steps = jsonb_set(jsonb_set(steps, '{0,params}', to_jsonb(p)), '{0,header_url}', to_jsonb(poster))
       where campaign_id = c.id and auto_enroll and steps->0->>'template_id' = tpl::text   -- by program, so a flow can be renamed
         and (steps->0->>'params' is distinct from p or steps->0->>'header_url' is distinct from poster);
      -- the Tamil message of day 1 (gac_promo_tamil; Interakt refuses gactamilintamil with error 500) shows the pamphlet
      update public.nurture_sequences s
         set steps = (select jsonb_agg(case when st->>'template_id' in (select id::text from public.wa_templates where name in ('gac_promo_tamil', 'gactamilintamil')) then st || jsonb_build_object('header_url', card) else st end order by i)
                        from jsonb_array_elements(s.steps) with ordinality x(st, i))
       where s.campaign_id = c.id and s.auto_enroll
         and exists (select 1 from jsonb_array_elements(s.steps) st join public.wa_templates w on w.id::text = st->>'template_id' and w.name in ('gac_promo_tamil', 'gactamilintamil')
                      where st->>'header_url' is distinct from card);
    end if;
    perform public.payment_release(c.id);   -- nobody keeps waiting when the code is there, however it got there
    out := out || jsonb_build_object('program', r.camp, 'dates', d, 'poster', poster, 'pamphlet', card, 'payment', public.program_payment(c.id));
  end loop;
  return out;
end $$;

-- ---------------------------------------------------------------------
-- Calendar sync: designs and payment code belong to a course and a first day. An event that was deleted and made again keeps
-- them, an event whose title now names another course doesn't take them along, and an empty answer of Google changes nothing.
-- ---------------------------------------------------------------------
create or replace function public.training_cal_apply() returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.training_cal_config; r record; n int := 0;
begin
  select * into c from public.training_cal_config where id = 1;
  if c.request_id is null then return jsonb_build_object('ok', false, 'reason', 'not set up'); end if;
  select status_code, content, error_msg, timed_out into r from net._http_response where id = c.request_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'waiting for Google'); end if;
  if coalesce(r.status_code, 0) <> 200 or coalesce(r.content, '') !~ 'BEGIN:VCALENDAR' then
    update public.training_cal_config set last_error = 'Google answered ' || coalesce(r.status_code::text, 'nothing') ||
      case when r.timed_out then ' (timed out)' else '' end || ': check the calendar link', request_id = null where id = 1;
    return jsonb_build_object('ok', false, 'reason', 'bad answer');
  end if;
  create temp table if not exists tmp_tb (uid text primary key, title text, starts date, ends date, location text, notes text) on commit drop;
  delete from tmp_tb where true;   -- the API refuses a delete without a condition
  insert into tmp_tb select distinct on (p.uid) p.* from public.training_cal_parse_text(r.content, c.keywords) p where p.ends >= current_date - 90 order by p.uid, p.starts desc;
  if not exists (select 1 from tmp_tb) and exists (select 1 from public.training_batches where starts > current_date) then
    update public.training_cal_config set last_error = 'There is no training batch in the calendar: check the calendar link. The batches stay as they were', request_id = null where id = 1;
    return jsonb_build_object('ok', false, 'reason', 'empty calendar');
  end if;
  -- the event is gone, or its title now names another course: put its files aside ... (a title that named no course before,
  -- "MSME GAC CHNN", was a typo: the files stay with the event when it is corrected)
  insert into public.training_batch_files(course, starts, poster_url, designs)
    select distinct on (1, 2) coalesce(public.batch_program(b.title)::text, b.title), b.starts, coalesce(b.poster_url, ''), b.designs
      from public.training_batches b left join tmp_tb x on x.uid = b.uid
     where b.ends >= current_date - 90 and (b.designs <> '{}'::jsonb or coalesce(b.poster_url, '') <> '')
       and (x.uid is null or public.batch_program(b.title) <> coalesce(public.batch_program(x.title), '00000000-0000-0000-0000-000000000000'))
     order by 1, 2, coalesce(b.designs->>'pay_qr', '') = '', b.uid
  on conflict (course, starts) do update set poster_url = excluded.poster_url, designs = excluded.designs, kept_at = now();
  update public.training_batches b set poster_url = '', designs = '{}'::jsonb
    from tmp_tb x where x.uid = b.uid and public.batch_program(b.title) <> coalesce(public.batch_program(x.title), '00000000-0000-0000-0000-000000000000');
  insert into public.training_batches(uid, title, starts, ends, location, notes, updated_at)
    select uid, title, starts, ends, location, notes, now() from tmp_tb
  on conflict (uid) do update set title = excluded.title, starts = excluded.starts, ends = excluded.ends,
    location = excluded.location, notes = excluded.notes, updated_at = now();
  get diagnostics n = row_count;
  delete from public.training_batches b where b.ends >= current_date - 90 and not exists (select 1 from tmp_tb t where t.uid = b.uid);
  -- ... and give them to the batch of that course and day, now or in a later sync
  update public.training_batches t set poster_url = coalesce(nullif(t.poster_url, ''), f.poster_url), designs = f.designs || t.designs
    from public.training_batch_files f
   where f.starts = t.starts and f.course = coalesce(public.batch_program(t.title)::text, t.title) and f.kept_at > now() - interval '14 days';
  delete from public.training_batch_files f where f.kept_at <= now() - interval '14 days'
     or exists (select 1 from public.training_batches t where t.starts = f.starts and coalesce(public.batch_program(t.title)::text, t.title) = f.course);
  update public.training_cal_config set last_sync = now(), last_error = null, request_id = null where id = 1;
  return jsonb_build_object('ok', true, 'batches', n);
end $$;

-- ---------------------------------------------------------------------
-- Waiting for a payment code is not a running flow
-- ---------------------------------------------------------------------
-- New leads and changed leads get the flow that fits best (replaces the one in contacts.sql). Only a welcome flow makes room for a
-- better one: a payment message that waits, an announcement or another single message stays when a town or a language is filled in.
-- With another program the old program's payment message, if it has not gone out, is replaced by the new program's. A program without
-- a payment message ("Others", or "No message" on the Automations page) replaces nothing.
create or replace function public.nurture_auto_enroll() returns trigger
language plpgsql security definer set search_path = public as $$
declare best uuid; cur public.nurture_enrollments; pay jsonb; owed boolean := false;
begin
  if new.dnd or new.contact_only or new.stage in ('won','lost') then return new; end if;
  if tg_op = 'UPDATE' and new.campaign_id is not distinct from old.campaign_id
     and new.language is not distinct from old.language and new.city is not distinct from old.city then return new; end if;
  if tg_op = 'UPDATE' and new.campaign_id is distinct from old.campaign_id then
    select case when jsonb_typeof(data->'autoMsg'->'campStages') = 'object' then data->'autoMsg'->'campStages' end into pay from public.settings where id = 1;
    if pay->(new.campaign_id::text)->>'negotiation' <> '' then   -- without a program, or in one without a payment message, the lead keeps the place
      update public.nurture_enrollments e set status = 'stopped', stop_reason = 'Now in another program', last_error = null
       where e.lead_id = new.id and e.status = 'active' and e.step = 0
         and (e.sequence_id::text = pay->(old.campaign_id::text)->>'negotiation'
              or (coalesce(pay->(old.campaign_id::text)->>'negotiation', '') = ''
                  and exists (select 1 from jsonb_each(pay) x where x.value->>'negotiation' = e.sequence_id::text)))
         and e.sequence_id::text is distinct from pay->(new.campaign_id::text)->>'negotiation';
      owed := found or exists (select 1 from public.nurture_enrollments e where e.lead_id = new.id and e.status = 'stopped' and e.stop_reason = 'Now in another program'
                                  and e.sequence_id::text = pay->(new.campaign_id::text)->>'negotiation');   -- back in the program they waited in
    end if;
  end if;
  best := public.nurture_best(new.campaign_id, new.language, new.city);
  if best is not null then
    select e.* into cur from public.nurture_enrollments e join public.nurture_sequences s on s.id = e.sequence_id
     where e.lead_id = new.id and e.status = 'active'
       and (s.auto_enroll or (e.last_sent_at is not null and e.last_error is distinct from 'Waiting for the payment code'))
     order by s.auto_enroll desc limit 1;
    if cur.id is null or (cur.sequence_id <> best and cur.last_sent_at is null) then
      delete from public.nurture_enrollments where id = cur.id;   -- nothing sent yet: switch to the better match
      insert into public.nurture_enrollments(sequence_id, lead_id, next_at)
      select s.id, new.id, public.nurture_first_at(s) from public.nurture_sequences s where s.id = best
      on conflict (sequence_id, lead_id) do nothing;
      if found then
        -- the welcome messages of the new program bring its payment message. Who asked to pay gets the code at once
        if new.stage <> 'negotiation' and exists (select 1 from public.nurture_sequences s where s.id = best and s.campaign_id = new.campaign_id) then owed := false; end if;
        -- They start with the poster of the next batch. An announcement of that batch waits behind it: announce_covered() stops it
        -- when the poster goes out, and it goes out itself if they get no poster (messages off, blocked, they wrote first)
        update public.nurture_enrollments e set next_at = greatest(e.next_at, now() + interval '2 hours')
          from public.batch_announcements a, public.batch_next(new.campaign_id) b
         where e.lead_id = new.id and e.status = 'active' and e.last_sent_at is null and e.sequence_id = a.sequence_id and a.batch_uid = b.uid;
      end if;
    end if;
  end if;
  if owed then
    begin perform public.payment_queue(new.id); exception when others then raise warning 'payment_queue: %', sqlerrm; end;   -- never in the way of saving a lead
  end if;
  return new;
end $$;

-- The poster of a batch has gone out with the welcome messages: the same poster as an announcement would be a second time
create or replace function public.announce_covered() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.nurture_enrollments e set status = 'stopped', stop_reason = 'Got the poster with the welcome messages', last_error = null
    from public.nurture_sequences w, public.leads l, public.batch_next(l.campaign_id) b, public.batch_announcements a
   where w.id = new.sequence_id and w.auto_enroll and l.id = new.lead_id and a.batch_uid = b.uid and a.template_id::text = w.steps->0->>'template_id'
     and e.lead_id = new.lead_id and e.sequence_id = a.sequence_id and e.status = 'active' and e.last_sent_at is null;
  return new;
exception when others then raise warning 'announce_covered: %', sqlerrm; return new;   -- never in the way of sending
end $$;
create or replace trigger announce_covered after update of last_sent_at on public.nurture_enrollments for each row
  when (old.step = 0 and old.last_sent_at is null and new.last_sent_at is not null) execute function public.announce_covered();

-- "Add existing leads" of a flow (replaces the one in nurture-language.sql)
create or replace function public.nurture_enroll_existing(p_seq uuid, p_days int default 30) returns int
language plpgsql security definer set search_path = public as $$
declare s public.nurture_sequences; n int;
begin
  if not public.is_mgr() then raise exception 'not allowed'; end if;
  select * into s from public.nurture_sequences where id = p_seq;
  if not found then raise exception 'sequence not found'; end if;
  insert into public.nurture_enrollments(sequence_id, lead_id, next_at)
  select s.id, l.id, public.nurture_first_at(s) from public.leads l
   where not l.dnd and l.stage not in ('won','lost')
     and (s.campaign_id is null or l.campaign_id = s.campaign_id)
     and (s.language = '' or lower(l.language) = lower(s.language))
     and public.nurture_city_match(s.cities, l.city)
     and l.created_at > now() - make_interval(days => greatest(1, coalesce(p_days, 30)))
     and not exists (select 1 from public.nurture_enrollments e where e.lead_id = l.id and e.status = 'active' and e.last_error is distinct from 'Waiting for the payment code')
  on conflict (sequence_id, lead_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Who gets an announcement (replaces the one in batch-announce.sql, where the rules are explained)
create or replace function public.batch_announce_pick(p_seq uuid, p_contacts boolean, p_from timestamptz, p_to timestamptz,
  p_campaign uuid, p_language text, p_city text, p_tag text, p_lost boolean default false, p_again boolean default false,
  p_busy boolean default false)
returns table(id uuid, created_at timestamptz, is_contact boolean, is_lost boolean)
language sql stable security definer set search_path = public as $$
  select l.id, l.created_at, l.contact_only, l.stage = 'lost' from public.leads l
   where not l.dnd and coalesce(l.phone_key, '') <> ''
     and (l.stage not in ('won', 'lost')
          or (p_lost and l.stage = 'lost' and not l.contact_only
              and coalesce(l.lost_reason, '') !~* '(wrong number|not to be contacted|personal number|joined another|completed)'))
     and ((p_contacts and l.contact_only)
          or (p_from is not null and not l.contact_only
              and ((l.created_at >= p_from and l.created_at < coalesce(p_to, now()))
                   or (l.last_enquiry_at >= p_from and l.last_enquiry_at < coalesce(p_to, now())))))
     and (p_campaign is null or l.campaign_id = p_campaign)
     and (coalesce(p_language, '') = '' or lower(l.language) = lower(p_language) or (not l.contact_only and coalesce(l.language, '') = ''))
     and (coalesce(trim(p_city), '') = '' or l.city ilike '%' || trim(p_city) || '%')
     and (coalesce(trim(p_tag), '') = '' or exists (select 1 from unnest(l.tags) t where lower(t) = lower(trim(p_tag))))
     and not exists (select 1 from public.nurture_enrollments e
                      where e.lead_id = l.id
                        and ((e.status = 'active' and e.last_error is distinct from 'Waiting for the payment code'
                              and (not coalesce(p_busy, false) or e.sequence_id is not distinct from p_seq))
                             or (e.sequence_id = p_seq and not coalesce(p_again, false))))
$$;

-- Contact-list numbers for a flow (replaces the one in sales-tools.sql)
create or replace function public.contact_batch_pick(p_seq uuid, p_campaign uuid, p_language text, p_city text, p_tag text)
returns table(id uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, l.created_at from public.leads l
   where l.contact_only and not l.dnd and l.phone_key <> '' and l.stage not in ('won','lost')
     and (p_campaign is null or l.campaign_id = p_campaign)
     and (coalesce(p_language, '') = '' or lower(l.language) = lower(p_language))
     and (coalesce(trim(p_city), '') = '' or l.city ilike '%' || trim(p_city) || '%')
     and (coalesce(trim(p_tag), '') = '' or exists (select 1 from unnest(l.tags) t where lower(t) = lower(trim(p_tag))))
     and not exists (select 1 from public.nurture_enrollments e where e.lead_id = l.id
                       and ((e.status = 'active' and e.last_error is distinct from 'Waiting for the payment code') or e.sequence_id = p_seq))
$$;

-- "PAY" while there is no code: the note on the lead must not say that the payment details were sent (wa_reply_auto of ai-backup.sql)
do $do$
declare d text := pg_get_functiondef('public.wa_reply_auto()'::regprocedure); a text := 'note := ''Payment pending – payment details sent'';';
begin
  if position('program_payment' in d) = 0 then
    if position(a in d) = 0 then raise exception 'wa_reply_auto: the note about the payment details was not found'; end if;
    execute replace(d, a, 'note := ''Payment pending – '' || case when coalesce((public.program_payment(l.campaign_id)->>''missing'')::boolean, false)
        then ''the next batch has no payment code yet, so the payment details go out when a manager adds it'' else ''payment details sent'' end;');
  end if;
end $do$;

-- ---------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------
revoke execute on function public.batch_dates(date, date) from anon, public;
revoke execute on function public.batch_program(text) from anon, authenticated, public;
revoke execute on function public.batch_next(uuid) from anon, authenticated, public;
revoke execute on function public.program_payment(uuid) from anon, authenticated, public;
revoke execute on function public.payment_queue(uuid, uuid) from anon, authenticated, public;
revoke execute on function public.announce_covered() from anon, authenticated, public;
revoke execute on function public.payment_when_ready(uuid, int, timestamptz) from anon, authenticated, public;
revoke execute on function public.payment_release(uuid) from anon, authenticated, public;
revoke execute on function public.pay_link_key(text) from anon, authenticated, public;
revoke execute on function public.batch_announce_pick(uuid, boolean, timestamptz, timestamptz, uuid, text, text, text, boolean, boolean, boolean) from anon, authenticated, public;
revoke execute on function public.contact_batch_pick(uuid, uuid, text, text, text) from anon, authenticated, public;
revoke execute on function public.program_sync() from anon, authenticated, public;
grant execute on function public.program_payment(uuid), public.payment_when_ready(uuid, int, timestamptz) to service_role;
revoke execute on function public.training_batch_payment(text, text, text, boolean) from anon, public;
revoke execute on function public.set_program_payment(uuid, text, text) from anon, public;
revoke execute on function public.training_batch_design(text, text, text) from anon, public;
revoke execute on function public.training_batch_poster(text, text) from anon, public;
revoke execute on function public.training_cal_apply() from anon, public;
grant execute on function public.training_batch_payment(text, text, text, boolean), public.set_program_payment(uuid, text, text),
  public.training_batch_design(text, text, text), public.training_batch_poster(text, text), public.training_cal_apply(),
  public.nurture_enroll_existing(uuid, int) to authenticated;

select public.program_sync();

notify pgrst, 'reload schema';
