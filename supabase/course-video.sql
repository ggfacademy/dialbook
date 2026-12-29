-- Dialbook Pro – training video after an enquiry, and program dates that follow the calendar whatever the title looks like.
-- Run once in Supabase → SQL Editor, after welcome-pack.sql, conversion-boost.sql and wa-marketing-pause.sql, and after
-- deploying the "whatsapp" function (it fills in {video_note}). Safe to run again.
--
-- 1. Training video: a program's details can hold a link (Campaigns → the program → Edit → Training video). Everyone who
--    enquires about that program gets it once:
--      wrote to us on WhatsApp in the last 24 hours → its own message, about 2 minutes after the first welcome message
--                                                     (course_video_due(), sent by nurture_run in the "whatsapp" function)
--      form, phone or hand-added enquiry            → inside the first welcome message, after the venue ({video_note})
--    If they write to us later and never got the link (the welcome message was blocked), the message goes then.
--    {video_note} in a later message of the welcome flow brings the link only to people nobody sent it to yet: on 26 Dec 2026
--    added to "Only a few seats are left" (gac_seats) of GAC VJW, HYD, CHN and TRY, for leads who enquired before they had a video.
--    (CHN and TRY also got the dates in gac_seats and gac_last_call. The later messages of the two Gold Audit flows have no place for it.)
-- 2. program_sync() and the batch reminders match calendar titles with batch_campaign(): "MSME CHN" is the same as
--    "MSME GAC CHN". Before, Chennai kept telling people about the finished 21–24 Dec batch.

-- ---------------------------------------------------------------------
-- Dates, venue and poster of the next batch, into the program and its first welcome message (hourly)
-- ---------------------------------------------------------------------
-- (batch-files.sql replaces this function: run that file again after this one)
create or replace function public.program_sync() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; b public.training_batches; c public.campaigns; d text; v text; poster text; tpl uuid; p text; out jsonb := '[]'::jsonb;
begin
  for r in select * from (values
    ('Gold Appraisal Training - Chennai',         'GAC CHN',             'Chennai',    'gac_batch_announce', 'msme-gac-chn.png'),
    ('Gold Appraisal Training - Hyderabad',       'GAC HYD',             'Hyderabad',  'gac_batch_announce', 'msme-gac-hyd.png'),
    ('Gold Appraisal Training - Vijayawada',      'GAC VJW',             'Vijayawada', 'gac_batch_announce', 'msme-gac-vjw.png'),
    ('Gold Audit and Appraisal – Mumbai',         'Gold Audit – Mumbai', 'Mumbai',     'gaa_batch_announce', 'msme-gaa-mumbai.png'),
    ('Gold Audit and Appraisal – Mysuru',         'Gold Audit – Mysuru', 'Mysuru',     'gaa_batch_announce', 'msme-gac-mysuru.png'),
    ('Gold Appraisal Training - Trichy',          'GAC TRY',             'Trichy',     'gac_batch_announce', 'msme-gac-try.png'),
    ('Solar Power Installation Training - Trichy', '',                   'Trichy',     '',                   '')
  ) x(camp, seq, city, tpl_name, poster_file) loop
    select * into c from public.campaigns where name = r.camp;
    if not found then continue; end if;
    poster := 'https://dialpro.globalgoldfoundation.com/media/' || r.poster_file;
    -- the next batch that has not started yet (a batch starting today is too late to join)
    select * into b from public.training_batches t
     where t.starts > (now() at time zone 'Asia/Kolkata')::date and public.batch_campaign(t.title) = c.id
     order by t.starts limit 1;
    if found then
      d := case when b.ends <= b.starts then to_char(b.starts, 'FMDDth Mon YYYY')
                when b.ends = b.starts + 1 then to_char(b.starts, 'FMDDth') || ' and ' || to_char(b.ends, 'FMDDth Mon YYYY')
                else to_char(b.starts, 'FMDDth Mon') || ' to ' || to_char(b.ends, 'FMDDth Mon YYYY') end;
      if coalesce(c.details->>'dates', '') <> d then
        update public.campaigns set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('dates', d) where id = c.id;
      end if;
      if coalesce(b.poster_url, '') ~ '^https://' then poster := b.poster_url; end if;
    else
      d := coalesce(c.details->>'dates', '');
    end if;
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
      -- the Tamil message of day 1 (gac_promo_tamil; Interakt refuses gactamilintamil with error 500) shows the same poster
      update public.nurture_sequences s
         set steps = (select jsonb_agg(case when st->>'template_id' in (select id::text from public.wa_templates where name in ('gac_promo_tamil', 'gactamilintamil')) then st || jsonb_build_object('header_url', poster) else st end order by i)
                        from jsonb_array_elements(s.steps) with ordinality x(st, i))
       where s.campaign_id = c.id and s.auto_enroll
         and exists (select 1 from jsonb_array_elements(s.steps) st join public.wa_templates w on w.id::text = st->>'template_id' and w.name in ('gac_promo_tamil', 'gactamilintamil')
                      where st->>'header_url' is distinct from poster);
    end if;
    out := out || jsonb_build_object('program', r.camp, 'dates', d, 'poster', poster);
  end loop;
  return out;
end $$;

-- Batch reminders (7, 3 and 1 days before) and "new batch added" alerts: "GAC" in the title is optional for Gold Appraisal
update public.batch_countdown set title_match = '^(?=.*\mMSME\M)(?!.*\m(GAA|AUDIT|SPI|SOLAR|GJSCI)\M)(?=.*\m(CHN|CHENNAI)\M)' where kind = 'gac' and city = 'Chennai';
update public.batch_countdown set title_match = '^(?=.*\mMSME\M)(?!.*\m(GAA|AUDIT|SPI|SOLAR|GJSCI)\M)(?=.*\m(HYD|HYDERABAD)\M)' where kind = 'gac' and city = 'Hyderabad';
update public.batch_countdown set title_match = '^(?=.*\mMSME\M)(?!.*\m(GAA|AUDIT|SPI|SOLAR|GJSCI)\M)(?=.*\m(VJW|VIJAYAWADA)\M)' where kind = 'gac' and city = 'Vijayawada';
update public.batch_countdown set title_match = '^(?=.*\mMSME\M)(?!.*\m(GAA|AUDIT|SPI|SOLAR|GJSCI)\M)(?=.*\m(TRY|TRICHY)\M)' where kind = 'gac' and city = 'Trichy';

-- ---------------------------------------------------------------------
-- Who gets the training video as its own message now
-- ---------------------------------------------------------------------
create or replace function public.course_video_due(p_limit int default 20)
returns table(lead_id uuid, account_id uuid, course text, video text, language text)
language sql stable security definer set search_path = public as $$
  select l.id, i.account_id, coalesce(nullif(btrim(c.details->>'course'), ''), c.name), btrim(c.details->>'video'), coalesce(c.language, '')
    from public.leads l
    join public.campaigns c on c.id = l.campaign_id and c.active and btrim(coalesce(c.details->>'video', '')) ~* '^https://\S+$'
    cross join lateral (select w.account_id, w.created_at from public.wa_messages w
                         where w.lead_id = l.id and w.direction = 'in' and w.account_id is not null
                         order by w.created_at desc limit 1) i
    join public.wa_accounts a on a.id = i.account_id and a.provider <> 'qr'          -- the company number only
   where i.created_at > now() - interval '23 hours'                                  -- normal messages are allowed for 24 hours
     -- the same 23 hours again, for speed: only the few who wrote are looked at, not every lead (this runs every 2 minutes)
     and l.id in (select w.lead_id from public.wa_messages w where w.direction = 'in' and w.account_id is not null and w.created_at > now() - interval '23 hours')
     and l.stage in ('new', 'contacted', 'followup', 'interested') and not coalesce(l.dnd, false) and not coalesce(l.contact_only, false)
     -- they enquired (again) or joined the welcome messages in the last 2 days
     and greatest(l.created_at, coalesce(l.last_enquiry_at, l.created_at),
                  coalesce((select max(e.enrolled_at) from public.nurture_enrollments e join public.nurture_sequences s on s.id = e.sequence_id and s.auto_enroll
                             where e.lead_id = l.id), l.created_at)) > now() - interval '48 hours'
     -- the first welcome message (poster, dates, venue) goes first
     and not exists (select 1 from public.nurture_enrollments e join public.nurture_sequences s on s.id = e.sequence_id and s.auto_enroll and s.active
                      where e.lead_id = l.id and e.status = 'active' and e.step = 0 and (e.next_at < now() + interval '15 minutes' or e.attempts > 0))   -- or is tried again
     -- once in 30 days, whoever sent the link (this, a caller, the assistant); a failed try waits 12 hours
     and not exists (select 1 from public.wa_messages o where o.lead_id = l.id and o.direction = 'out'
                       and position(coalesce(substring(c.details->>'video' from '(?:youtu\.be/|[?&]v=|/shorts/|/live/|/embed/)([A-Za-z0-9_-]{6,})'), btrim(c.details->>'video')) in o.body) > 0
                       and (o.created_at > now() - interval '12 hours' or (o.status <> 'failed' and o.created_at > now() - interval '30 days')))
   order by i.created_at
   limit greatest(1, least(coalesce(p_limit, 20), 100))
$$;
revoke execute on function public.course_video_due(int) from anon, authenticated, public;
grant execute on function public.course_video_due(int) to service_role;

-- ---------------------------------------------------------------------
-- The video for Gold Appraisal in Chennai and Trichy (Tamil), asked for by the owner on 25 Dec 2026
-- ---------------------------------------------------------------------
-- Set once on 25 Dec 2026: details.video = https://youtu.be/PRwY8aJlVZ0 for Gold Appraisal Training - Chennai and - Trichy.
-- Set once on 26 Dec 2026 (asked for by the owner): details.video = https://youtu.be/NMWuO83MTOc for - Vijayawada and - Hyderabad,
-- https://youtu.be/_kOiHLQg4-0 (Kannada) for Gold Audit and Appraisal – Mysuru, https://youtu.be/qgjMlrmDLMc (Hindi) for – Mumbai.
-- Not repeated here, so that running this file again never brings back a link that was emptied on the Automations page or in Campaigns.
select public.program_sync();

-- A saved reply callers can use ({video} is the program's link; shown only for programs that have one)
update public.settings
   set data = jsonb_set(data, '{templates}', coalesce(data->'templates', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('id', 'tvideo', 'name', 'Training video', 'channel', 'whatsapp',
         'body', 'Hi {name}, this video explains our complete {course} training, the certificate and the fees: {video}' || E'\n\n' || 'If you have any questions, please reply here. – {agent}, {company}')))
 where id = 1 and not exists (select 1 from jsonb_array_elements(coalesce(data->'templates', '[]'::jsonb)) x where x->>'id' = 'tvideo');

-- The assistant that answers outside office hours shares links from its FAQ
do $$ begin
  if to_regclass('public.support_agent_config') is not null then
    update public.support_agent_config
       set value = rtrim(value) || E'\n\n' || 'Training video' || E'\n' ||
           '- Gold Appraisal in Chennai or Trichy has a video in Tamil that explains the complete training, the certificate and the fees: https://youtu.be/PRwY8aJlVZ0' || E'\n' ||
           '- When someone asks about Gold Appraisal in Chennai or Trichy, share this link once, unless it is already in the chat. Don''t share it for other courses or cities.',
           updated_at = now()
     where key = 'faq' and position('PRwY8aJlVZ0' in value) = 0;
  end if;
end $$;

-- 26 Dec 2026: Vijayawada and Hyderabad have their own video
do $$ begin
  if to_regclass('public.support_agent_config') is not null then
    update public.support_agent_config
       set value = replace(value, '- When someone asks about Gold Appraisal in Chennai or Trichy, share this link once, unless it is already in the chat. Don''t share it for other courses or cities.',
             '- Gold Appraisal in Vijayawada or Hyderabad has its own video that explains the complete training, the certificate and the fees: https://youtu.be/NMWuO83MTOc' || E'\n' ||
             '- When someone asks about Gold Appraisal in one of these four cities, share the link for that city once, unless it is already in the chat. Don''t share a video for other courses or cities.'),
           updated_at = now()
     where key = 'faq' and position('NMWuO83MTOc' in value) = 0;
    -- Mysuru (Kannada) and Mumbai (Hindi)
    update public.support_agent_config
       set value = replace(value, '- When someone asks about Gold Appraisal in one of these four cities, share the link for that city once, unless it is already in the chat. Don''t share a video for other courses or cities.',
             '- Gold Audit and Appraisal in Mysuru has its own video in Kannada that explains the complete training, the certificate and the fees: https://youtu.be/_kOiHLQg4-0' || E'\n' ||
             '- Gold Audit and Appraisal in Mumbai has its own video in Hindi that explains the complete training, the certificate and the fees: https://youtu.be/qgjMlrmDLMc' || E'\n' ||
             '- When someone asks about one of these trainings, share the link for that training and city once, unless it is already in the chat. Don''t share a video for other courses or cities.'),
           updated_at = now()
     where key = 'faq' and position('kOiHLQg4-0' in value) = 0;
  end if;
end $$;

notify pgrst, 'reload schema';
