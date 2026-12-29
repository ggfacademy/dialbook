-- Welcome pack: a new enquiry for a known program gets, automatically,
--   1. right away (in sending hours): the batch poster (it shows the payment QR) with the batch city, dates and venue
--      (gac_batch_announce / gaa_batch_announce; the template's "About certificate" button opens the certificate page),
--   2. about an hour later: that city's payment message (payment_chn, payment_vjw, …: QR code, fee, DD details),
--   3. then the program's usual follow-ups.
-- The program sequences are chosen by program (an ad chat's program is known from the ad: see ad-program.sql), not by
-- language and city, which most ad chats don't have. As before, a reply stops the sequence and the team takes over.

-- 1. A poster for each batch in the Training calendar (the calendar sync never overwrites it)
alter table public.training_batches add column if not exists poster_url text not null default '';

-- 2. Keep each program's details and its welcome poster in step with the Training calendar: the next batch's dates
--    (also saved as the program's dates), venue and poster (the batch's own, else the city's poster on the website)
-- (batch-files.sql replaces this function: run that file again after this one)
create or replace function public.program_sync() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; b public.training_batches; c public.campaigns; d text; v text; poster text; tpl uuid; p text; out jsonb := '[]'::jsonb;
begin
  for r in select * from (values
    ('Gold Appraisal Training - Chennai',    'GAC CHN',             'GAC', 'CHN',    'Chennai',    'gac_batch_announce', 'msme-gac-chn.png'),
    ('Gold Appraisal Training - Hyderabad',  'GAC HYD',             'GAC', 'HYD',    'Hyderabad',  'gac_batch_announce', 'msme-gac-hyd.png'),
    ('Gold Appraisal Training - Vijayawada', 'GAC VJW',             'GAC', 'VJW',    'Vijayawada', 'gac_batch_announce', 'msme-gac-vjw.png'),
    ('Gold Audit and Appraisal – Mumbai',    'Gold Audit – Mumbai', 'GAA', 'MUMBAI', 'Mumbai',     'gaa_batch_announce', 'msme-gaa-mumbai.png'),
    ('Gold Audit and Appraisal – Mysuru',    'Gold Audit – Mysuru', 'GAA', 'MYSURU', 'Mysuru',     'gaa_batch_announce', 'msme-gac-mysuru.png')
  ) x(camp, seq, course, code, city, tpl_name, poster_file) loop
    select * into c from public.campaigns where name = r.camp;
    if not found then continue; end if;
    poster := 'https://ggfacademy.github.io/dialbook/media/' || r.poster_file;
    select * into b from public.training_batches
     where ends >= (now() at time zone 'Asia/Kolkata')::date and title ~* ('\m' || r.course || '\M') and title ~* ('\m' || r.code || '\M')
     order by starts limit 1;
    if found then
      d := case when b.ends <= b.starts then to_char(b.starts, 'FMDDth Mon YYYY')
                when b.ends = b.starts + 1 then to_char(b.starts, 'FMDDth') || ' and ' || to_char(b.ends, 'FMDDth Mon YYYY')
                when to_char(b.starts, 'MM') = to_char(b.ends, 'MM') then to_char(b.starts, 'FMDDth Mon') || ' to ' || to_char(b.ends, 'FMDDth Mon YYYY')
                else to_char(b.starts, 'FMDDth Mon') || ' to ' || to_char(b.ends, 'FMDDth Mon YYYY') end;
      if coalesce(c.details->>'dates', '') <> d then
        update public.campaigns set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('dates', d) where id = c.id;
      end if;
      if coalesce(b.poster_url, '') ~ '^https://' then poster := b.poster_url; end if;
    else
      d := coalesce(c.details->>'dates', '');
    end if;
    v := regexp_replace(regexp_replace(coalesce(c.details->>'venue', ''), '\s*\n\s*', ', ', 'g'), ',\s*,', ',', 'g');
    p := left('{first_name}|' || r.city || '|' || replace(coalesce(nullif(d, ''), '-'), '|', '/') || '|' || replace(coalesce(nullif(v, ''), '-'), '|', '/'), 900);
    select id into tpl from public.wa_templates
     where name = r.tpl_name and status ~* 'approved' and unsupported = '' order by (language = 'en') desc limit 1;
    if tpl is not null then
      update public.nurture_sequences
         set steps = jsonb_set(jsonb_set(steps, '{0,params}', to_jsonb(p)), '{0,header_url}', to_jsonb(poster))
       where name = r.seq and steps->0->>'template_id' = tpl::text
         and (steps->0->>'params' is distinct from p or steps->0->>'header_url' is distinct from poster);
    end if;
    out := out || jsonb_build_object('program', r.camp, 'dates', d, 'poster', poster);
  end loop;
  return out;
end $$;
revoke execute on function public.program_sync() from anon, authenticated, public;

-- A manager sets (or clears) a batch's poster from the Training calendar
-- (batch-files.sql replaces this function: run that file again after this one)
create or replace function public.training_batch_poster(p_uid text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  if coalesce(btrim(p_url), '') <> '' and btrim(p_url) !~ '^https://' then raise exception 'The poster needs a public https link.'; end if;
  update public.training_batches set poster_url = coalesce(btrim(p_url), '') where uid = p_uid;
  if not found then raise exception 'That batch is no longer in the training calendar.'; end if;
  perform public.program_sync();
end $$;
revoke execute on function public.training_batch_poster(text, text) from anon, public;
grant execute on function public.training_batch_poster(text, text) to authenticated;

-- 3. The five program sequences: chosen by program, and starting with the welcome pack (once)
do $$
declare r record; s public.nurture_sequences; c uuid; pt uuid; pay uuid; ns jsonb;
begin
  for r in select * from (values
    ('GAC CHN',             'Gold Appraisal Training - Chennai',    'gac_batch_announce', 'payment_chn', 'Chennai'),
    ('GAC HYD',             'Gold Appraisal Training - Hyderabad',  'gac_batch_announce', 'payment_hyd', 'Hyderabad'),
    ('GAC VJW',             'Gold Appraisal Training - Vijayawada', 'gac_batch_announce', 'payment_vjw', 'Vijayawada'),
    ('Gold Audit – Mumbai', 'Gold Audit and Appraisal – Mumbai',    'gaa_batch_announce', 'payment_mum', 'Mumbai'),
    ('Gold Audit – Mysuru', 'Gold Audit and Appraisal – Mysuru',    'gaa_batch_announce', 'payment_mys', 'Mysuru')
  ) x(seq, camp, tpl_name, pay_name, city) loop
    select * into s from public.nurture_sequences where name = r.seq;
    select id into c from public.campaigns where name = r.camp;
    select id into pt from public.wa_templates where name = r.tpl_name and status ~* 'approved' and unsupported = '' order by (language = 'en') desc limit 1;
    select id into pay from public.wa_templates where name = r.pay_name and status ~* 'approved' and unsupported = '' order by (language = 'en') desc limit 1;
    if s.id is null or c is null or pt is null or pay is null then continue; end if;
    update public.nurture_sequences set campaign_id = c, language = '', cities = '' where id = s.id;
    if s.steps->0->>'template_id' = pt::text then continue; end if;            -- already has the welcome pack
    ns := jsonb_build_array(
            jsonb_build_object('day', 0, 'template_id', pt, 'params', '{first_name}|' || r.city || '|-|-', 'header_url', ''),
            jsonb_build_object('day', 0, 'template_id', pay, 'params', '{first_name}'))
          || coalesce((select jsonb_agg(e.v order by e.o) from jsonb_array_elements(s.steps) with ordinality e(v, o) where e.o > 1), '[]'::jsonb);
    update public.nurture_sequences set steps = ns where id = s.id;
    -- leads already in the sequence keep their place (the old first step, a text welcome, is replaced by the poster)
    update public.nurture_enrollments set step = step + 1 where sequence_id = s.id and status = 'active' and step >= 1;
  end loop;
end $$;

select public.program_sync();

-- 4. Every hour, after the Training calendar sync
select cron.unschedule('program-sync') where exists (select 1 from cron.job where jobname = 'program-sync');
select cron.schedule('program-sync', '20 * * * *', $$ select public.program_sync() $$);

notify pgrst, 'reload schema';
