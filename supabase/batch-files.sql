-- Dialbook Pro – every batch has its own designs and its own payment code.
-- Run once in Supabase → SQL Editor, after training-calendar.sql, welcome-pack.sql, batch-announce.sql, auto-messages.sql and
-- course-video.sql, and before deploying the "whatsapp" function. Safe to run again.
--
-- MSME makes a new payment page (so a new QR code) for every batch and closes it when the batch starts, and posters and
-- pamphlets carry the dates of one batch. So both belong to a batch of the Training calendar, not to a program:
--   training_batches.poster_url                               the poster (as before)
--   training_batches.designs  pamphlet, pamphlet2, reminder, poster_bw    links to pictures
--                             pay_link, pay_qr, pay_at        the payment page, the picture of its code, when it was added
--                             <name>_d                        the first day the batch had when the file was added: the app warns
--                                                             when the batch is moved in the calendar later
-- What Dialpro does with them:
--   * First welcome message: the poster of the program's next batch. No poster yet: its pamphlet, else the course's sample
--     certificate, never a poster of a finished batch. Tamil message of day 1: the pamphlet, else the poster. (program_sync)
--   * Payment messages: the "whatsapp" function asks program_payment() for the code of the next batch at the moment it sends.
--     No code yet: the message waits, the rest of the welcome flow goes on, and training_batch_payment() lets the waiting
--     ones go as soon as a manager adds the code (Campaigns → Payment QR, or the Training calendar).
--   * No batch planned: the first message says "To be announced" instead of the dates of the finished batch.
-- This file also replaces set_program_payment() of payment-qr.sql, which had never been run in the live database
-- ("Use this QR" could not save a code before 28 Dec 2026).

alter table public.training_batches add column if not exists designs jsonb not null default '{}'::jsonb;

-- "18th Jan to 21st Jan 2027", "9th and 10th Jan 2027", as the welcome messages and the programs' details say it
create or replace function public.batch_dates(p_from date, p_to date) returns text
language sql stable set search_path = public as $$
  select case when p_to <= p_from then to_char(p_from, 'FMDDth Mon YYYY')
              when p_to = p_from + 1 then to_char(p_from, case when extract(day from p_to) = 1 then 'FMDDth Mon' else 'FMDDth' end) || ' and ' || to_char(p_to, 'FMDDth Mon YYYY')
              else to_char(p_from, 'FMDDth Mon') || ' to ' || to_char(p_to, 'FMDDth Mon YYYY') end
$$;

-- The batch people can still join (a batch that starts today is too late: MSME closes the payment page that morning)
create or replace function public.batch_next(p_campaign uuid) returns setof public.training_batches
language sql stable security definer set search_path = public as $$
  select t.* from public.training_batches t
   where t.starts > (now() at time zone 'Asia/Kolkata')::date and public.batch_campaign(t.title) = p_campaign
   order by t.starts, t.uid limit 1
$$;

-- The payment code a program's messages carry now. null = the program has no batches in the calendar: its messages keep
-- their own picture. missing = there is no coming batch, or MSME's code for it has not been added yet: the message waits.
create or replace function public.program_payment(p_campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.training_batches;
begin
  select * into b from public.batch_next(p_campaign);
  if b.uid is null and not exists (select 1 from public.training_batches t where public.batch_campaign(t.title) = p_campaign) then return null; end if;
  return jsonb_build_object('uid', b.uid, 'starts', b.starts, 'ends', b.ends, 'qr', nullif(b.designs->>'pay_qr', ''),
                            'missing', coalesce(b.designs->>'pay_qr', '') = '');
end $$;

-- A welcome flow came to its payment message while there is no code: the lead gets the program's payment message instead,
-- which waits for the code (the welcome flow goes on). false = this program has no payment message.
create or replace function public.payment_when_ready(p_lead uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_seq uuid;
begin
  select nullif(s.data->'autoMsg'->'campStages'->(l.campaign_id::text)->>'negotiation', '')::uuid into v_seq
    from public.leads l, public.settings s where l.id = p_lead and s.id = 1;
  if v_seq is null then return false; end if;
  perform public.auto_msg_enroll(p_lead, v_seq, interval '1 day');
  return true;
end $$;

-- The code is there: everyone who waits for it gets it with the next run
create or replace function public.payment_release(p_campaign uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_seq uuid; n int := 0;
begin
  if p_campaign is null or coalesce((public.program_payment(p_campaign)->>'missing')::boolean, false) then return 0; end if;
  select nullif(data->'autoMsg'->'campStages'->(p_campaign::text)->>'negotiation', '')::uuid into v_seq from public.settings where id = 1;
  if v_seq is null then return 0; end if;
  update public.nurture_enrollments e set status = 'stopped', stop_reason = 'Now in another program', last_error = null
    from public.leads l
   where l.id = e.lead_id and l.campaign_id is distinct from p_campaign
     and e.sequence_id = v_seq and e.status = 'active' and e.last_error = 'Waiting for the payment code';
  update public.nurture_enrollments set next_at = now(), last_error = null
   where sequence_id = v_seq and status = 'active' and last_error = 'Waiting for the payment code';
  get diagnostics n = row_count;
  return n;
end $$;

-- A manager adds a batch's payment code (or takes it away: empty link)
create or replace function public.training_batch_payment(p_uid text, p_link text, p_qr text) returns jsonb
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
  if p_link !~* '^(https?://|upi:)\S+$' or length(p_link) > 1500 then raise exception 'The payment link must be a full link starting with https://'; end if;
  if p_qr !~ '^https://yyrovakknsuanlolrlth\.supabase\.co/storage/v1/object/public/wa-media/qr/[^/]+\.png$' then
    raise exception 'The QR picture must be one Dialpro made';
  end if;
  -- MSME makes a new page for every batch, so a link that is on another batch already is that batch's
  select * into o from public.training_batches t
   where t.uid <> p_uid and regexp_replace(lower(t.designs->>'pay_link'), '/+$', '') = regexp_replace(lower(p_link), '/+$', '')
   order by t.starts desc limit 1;
  if found then
    raise exception 'This is the payment link of another batch: % (%). Ask MSME for the link of this batch.',
      coalesce((select c.name from public.campaigns c where c.id = public.batch_campaign(o.title)), o.title), public.batch_dates(o.starts, o.ends);
  end if;
  update public.training_batches
     set designs = designs || jsonb_build_object('pay_link', p_link, 'pay_qr', p_qr, 'pay_at', now(), 'pay_d', starts) where uid = p_uid;
  return jsonb_build_object('waiting', public.payment_release(public.batch_campaign(b.title)));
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
  else   -- a program without batches in the calendar: the code stays on the program and its payment message
    p_link := btrim(coalesce(p_link, '')); p_qr := btrim(coalesce(p_qr, ''));
    if p_link !~* '^(https?://|upi:)\S+$' or length(p_link) > 1500 then raise exception 'The payment link must be a full link starting with https://'; end if;
    if p_qr !~ '^https://yyrovakknsuanlolrlth\.supabase\.co/storage/v1/object/public/wa-media/qr/[^/]+\.png$' then raise exception 'The QR picture must be one Dialpro made'; end if;
    update public.campaigns set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('pay_link', p_link, 'pay_qr', p_qr, 'pay_qr_at', now()) where id = p_campaign;
    if not found then raise exception 'Program not found'; end if;
    update public.nurture_sequences s
       set steps = (select jsonb_agg(case when exists (select 1 from public.wa_templates t where t.id::text = st->>'template_id' and t.header_type = 'image')
                                          then st || jsonb_build_object('header_url', p_qr) else st end order by o)
                      from jsonb_array_elements(s.steps) with ordinality x(st, o))
     where s.id = v_seq and jsonb_typeof(s.steps) = 'array' and jsonb_array_length(s.steps) > 0;
  end if;
  return jsonb_build_object('sequences', case when nm is null then '[]'::jsonb else jsonb_build_array(nm) end);
end $$;

-- A manager adds, replaces or removes (empty link) one of a batch's designs
create or replace function public.training_batch_design(p_uid text, p_kind text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  if p_kind is null or p_kind not in ('poster', 'pamphlet', 'pamphlet2', 'reminder', 'poster_bw') then raise exception 'unknown kind of design'; end if;
  p_url := btrim(coalesce(p_url, ''));
  if p_url <> '' and p_url !~ '^https://\S+$' then raise exception 'The design needs a public https link.'; end if;
  select case when p_kind = 'poster' then poster_url else designs->>p_kind end into v_old from public.training_batches where uid = p_uid for update;
  if not found then raise exception 'That batch is no longer in the training calendar.'; end if;
  update public.training_batches
     set poster_url = case when p_kind = 'poster' then p_url else poster_url end,
         designs = case when p_url = '' then designs - p_kind - (p_kind || '_d')
                        else designs || jsonb_build_object(p_kind || '_d', starts) || case when p_kind = 'poster' then '{}'::jsonb else jsonb_build_object(p_kind, p_url) end end
   where uid = p_uid;
  -- a new poster also goes into this batch's announcements that are still being sent
  if p_kind = 'poster' and p_url <> '' and coalesce(v_old, '') <> '' and v_old <> p_url then
    update public.nurture_sequences s
       set steps = (select jsonb_agg(case when st->>'header_url' = v_old then st || jsonb_build_object('header_url', p_url) else st end order by i)
                      from jsonb_array_elements(s.steps) with ordinality x(st, i))
     where s.id in (select a.sequence_id from public.batch_announcements a where a.batch_uid = p_uid)
       and jsonb_typeof(s.steps) = 'array' and exists (select 1 from jsonb_array_elements(s.steps) st where st->>'header_url' = v_old);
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
declare r record; b public.training_batches; c public.campaigns; d text; v text; plain text; poster text; card text; tpl uuid; p text; out jsonb := '[]'::jsonb;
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
    -- the next batch that has not started yet
    select * into b from public.batch_next(c.id);
    if b.uid is not null then
      d := public.batch_dates(b.starts, b.ends);
    elsif exists (select 1 from public.training_batches t where public.batch_campaign(t.title) = c.id and public.batch_dates(t.starts, t.ends) = c.details->>'dates') then
      d := 'To be announced';   -- no batch planned: not the dates of the one that is over
    else
      d := coalesce(c.details->>'dates', '');
    end if;
    if d <> '' and coalesce(c.details->>'dates', '') <> d then
      update public.campaigns set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('dates', d) where id = c.id;
    end if;
    poster := substring(b.poster_url from '^https://.*$');
    card := coalesce(substring(b.designs->>'pamphlet' from '^https://.*$'), poster, plain);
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
      -- the Tamil message of day 1 (gactamilintamil, since 28 Dec 2026) shows the pamphlet
      update public.nurture_sequences s
         set steps = (select jsonb_agg(case when st->>'template_id' in (select id::text from public.wa_templates where name = 'gactamilintamil') then st || jsonb_build_object('header_url', card) else st end order by i)
                        from jsonb_array_elements(s.steps) with ordinality x(st, i))
       where s.campaign_id = c.id and s.auto_enroll
         and exists (select 1 from jsonb_array_elements(s.steps) st join public.wa_templates w on w.id::text = st->>'template_id' and w.name = 'gactamilintamil'
                      where st->>'header_url' is distinct from card);
    end if;
    out := out || jsonb_build_object('program', r.camp, 'dates', d, 'poster', poster, 'pamphlet', card, 'payment', public.program_payment(c.id));
  end loop;
  return out;
end $$;

-- ---------------------------------------------------------------------
-- Calendar sync: an event that was deleted and made again (same course, same first day) keeps its designs and payment code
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
  delete from tmp_tb;
  insert into tmp_tb select distinct on (p.uid) p.* from public.training_cal_parse_text(r.content, c.keywords) p where p.ends >= current_date - 90 order by p.uid, p.starts desc;
  insert into public.training_batches(uid, title, starts, ends, location, notes, updated_at)
    select uid, title, starts, ends, location, notes, now() from tmp_tb
  on conflict (uid) do update set title = excluded.title, starts = excluded.starts, ends = excluded.ends,
    location = excluded.location, notes = excluded.notes, updated_at = now();
  get diagnostics n = row_count;
  update public.training_batches t
     set poster_url = coalesce(nullif(t.poster_url, ''), o.poster_url), designs = o.designs || t.designs
    from public.training_batches o
   where o.ends >= current_date - 90 and not exists (select 1 from tmp_tb x where x.uid = o.uid)
     and exists (select 1 from tmp_tb x where x.uid = t.uid)
     and t.starts = o.starts and public.batch_campaign(t.title) = public.batch_campaign(o.title)
     and (o.designs <> '{}'::jsonb or coalesce(o.poster_url, '') <> '');
  delete from public.training_batches b where b.ends >= current_date - 90 and not exists (select 1 from tmp_tb t where t.uid = b.uid);
  update public.training_cal_config set last_sync = now(), last_error = null, request_id = null where id = 1;
  return jsonb_build_object('ok', true, 'batches', n);
end $$;

-- ---------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------
revoke execute on function public.batch_dates(date, date) from anon, public;
revoke execute on function public.batch_next(uuid) from anon, authenticated, public;
revoke execute on function public.program_payment(uuid) from anon, authenticated, public;
revoke execute on function public.payment_when_ready(uuid) from anon, authenticated, public;
revoke execute on function public.payment_release(uuid) from anon, authenticated, public;
revoke execute on function public.program_sync() from anon, authenticated, public;
grant execute on function public.program_payment(uuid), public.payment_when_ready(uuid) to service_role;
revoke execute on function public.training_batch_payment(text, text, text) from anon, public;
revoke execute on function public.set_program_payment(uuid, text, text) from anon, public;
revoke execute on function public.training_batch_design(text, text, text) from anon, public;
revoke execute on function public.training_batch_poster(text, text) from anon, public;
revoke execute on function public.training_cal_apply() from anon, public;
grant execute on function public.training_batch_payment(text, text, text), public.set_program_payment(uuid, text, text),
  public.training_batch_design(text, text, text), public.training_batch_poster(text, text), public.training_cal_apply() to authenticated;

notify pgrst, 'reload schema';
