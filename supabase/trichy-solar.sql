-- Trichy programs (18 Dec 2026): Gold Appraisal Training - Trichy (4 half days, MSME CFTI certificate) and
-- Solar Power Installation Training - Trichy (3 full days), both in Tamil, at the Tiruchirappalli District Chamber
-- of Commerce. Already applied through the Supabase tools; kept here as the record. Safe to run again.

-- 1. The two programs
with v as (select 'THE TIRUCHIRAPALLI DISTRICT CHAMBER OF COMMERCE, 167, Madurai Rd, Palakarai, Sangillyandapuram, Tiruchirappalli, Tamil Nadu 620008'::text venue)
insert into public.campaigns(name, description, script, ai_agent_id, active, language, details)
select x.name, x.descr, x.script, x.agent, true, 'Tamil', x.det from v, lateral (values
 ('Gold Appraisal Training - Trichy',
  'Gold Appraisal training in Trichy: hands-on gold testing, purity identification and valuation, 4 half days, with the MSME Technology Development Centre (CFTI) Government of India certificate.',
  'Hi {Name}' || chr(10) || 'Good Morning. We are calling from Global Gold Foundation. The purpose of this call is regarding the Central Govt. certified Gold Appraisal Training program in Trichy for which you have shown interest. Is this a right time to explain about this training program?',
  '8d88ca51-2884-48d0-9018-a5ccc63efce2',   -- the Tamil Gold Appraisal Bolna agent (gets venue, dates, fee… per call)
  jsonb_build_object('course','Gold Appraisal','fee','Rs. 15,000 including GST','cert','MSME Technology Development Centre (CFTI), Chennai','dates','',
    'venue', v.venue,'timing','10 am to 1 pm','duration','4 half days',
    'payment','DD in the name of "Director, MSME TDC Chennai", payable at Chennai, or the payment details we send on WhatsApp','specimen','media/certificate-msme.jpg')),
 ('Solar Power Installation Training - Trichy',
  'Solar Power Installation training in Trichy by MSME Technology Development Centre (CFTI), Chennai: install, operate and maintain solar power systems, 3 full days. Government of India certificate, which can be used to apply for MNRE vendor registration.',
  'Hi {Name}' || chr(10) || 'Good Morning. We are calling from Global Gold Foundation about the Central Govt. certified Solar Power Installation Training program in Trichy for which you have shown interest. Is this a right time to explain about this training program?',
  '',                                        -- no AI agent yet: AI calls skip Solar leads until one is set
  jsonb_build_object('course','Solar Power Installation','fee','Rs. 9,000 including GST','cert','MSME Technology Development Centre (CFTI), Chennai','dates','',
    'venue', v.venue,'timing','','duration','3 full days',
    'payment','DD in favour of "Director, MSME TDC", payable at Chennai, or the payment details we send on WhatsApp','specimen',''))
) x(name, descr, script, agent, det)
where not exists (select 1 from public.campaigns c where c.name = x.name);

-- 2. WhatsApp chat and Meta lead-form keywords (whatsapp-webhook scores them, so "solar … Trichy" → Solar,
--    "gold … Trichy" → Gold Appraisal Trichy, and "Trichy" alone is left for the "Which city?" question)
update public.settings s set data = jsonb_set(s.data, '{waKeywords}', coalesce(s.data->'waKeywords','{}'::jsonb)
  || jsonb_build_object((select id::text from public.campaigns where name = 'Gold Appraisal Training - Trichy'),
       'Trichy, Tiruchirappalli, Tiruchy, Trichi, திருச்சி, Gold Appraisal Trichy, Gold Appraisal Trichy 2027')
  || jsonb_build_object((select id::text from public.campaigns where name = 'Solar Power Installation Training - Trichy'),
       'Solar, சோலார், Solar Power, Solar Installation, Trichy, திருச்சி, Solar Trichy, Solar Power Installation Trichy 2027'), true)
 where s.id = 1;

-- 3. Training calendar: also read events titled SPI / SOLAR (e.g. "MSME SPI TRY"; Gold Appraisal: "MSME GAC TRY")
update public.training_cal_config set keywords = keywords || '|SPI|SOLAR' where keywords !~* 'SOLAR';

-- 4. program_sync (welcome-pack.sql): two more rows, so each program's dates follow the Training calendar
--      ('Gold Appraisal Training - Trichy',      'GAC TRY', 'GAC',         '(TRY|TRICHY)', 'Trichy', 'gac_batch_announce', ''),
--      ('Solar Power Installation Training - Trichy', '',   '(SPI|SOLAR)', '(TRY|TRICHY)', 'Trichy', '', '')
--    (applied by replacing the Mysuru row in the live function; "GAC TRY" gets its poster step once a Trichy poster exists)

-- 5. Batch countdown (7, 3, 1 days before) for Trichy Gold Appraisal, like the other GAC cities
insert into public.batch_countdown(campaign_id, title_match, city, kind)
select id, '^(?=.*\mMSME\M)(?=.*\mGAC\M)(?=.*\m(TRY|TRICHY)\M)', 'Trichy', 'gac' from public.campaigns where name = 'Gold Appraisal Training - Trichy'
on conflict (campaign_id) do update set title_match = excluded.title_match;
--    (+ its "Batch countdown – Trichy" sequence, made the same way as in conversion-boost.sql)

-- 6. ai_backup_pick (ai-backup.sql): one more condition, so the AI backup never calls a lead whose program has no
--    agent of its own (Solar until its Bolna agent exists, Others):
--      and (l.campaign_id is null or exists (select 1 from public.campaigns c where c.id = l.campaign_id and coalesce(c.ai_agent_id, '') <> ''))

-- 7. The Skilldevelopmenttraining page's active Solar form → Solar program (its new 2027 form links by its name)
update public.lead_sources s set config = jsonb_set(s.config, '{forms}', coalesce(s.config->'forms', '{}'::jsonb) || jsonb_build_object('2350907468719256',
    jsonb_build_object('name', 'MSME Solar Power Installation Training Enquiry 2026-copy', 'language', 'Tamil',
      'campaign_id', (select id::text from public.campaigns where name = 'Solar Power Installation Training - Trichy'), 'linked_by', 'set for the Solar program')))
 where s.kind = 'facebook' and s.config->>'page_id' = '323062010894867';

-- 8. Call scripts (Settings → Targets & scripts): "GAC Trichy – Tamil" (the GAC Tamil script with the Trichy venue,
--    for the Trichy campaign), "Solar – Tamil" (for the Solar campaign), and a Trichy line in "GAC Tamil".

-- 9. WhatsApp follow-ups (auto-enrolled): "GAC TRY" = the GAC CHN follow-ups from day 1 (promo, details with the
--    Trichy venue, career, few seats, last call); "Solar TRY" = spijul26 welcome (day 0), gac_seats (day 5) and
--    gac_last_call (day 7) for "the Solar Power Installation training in Trichy".

-- 10. (19 Dec 2026) Trichy Gold Appraisal pamphlet and payment QR, the same as Chennai. Already applied.
--     Files: web/media/msme-gac-try.png (pamphlet), web/media/qr-trichy-payment.png (QR);
--     the poster uploaded on the MSME GAC TRICHY batch in Training calendar wins over the pamphlet file.
insert into public.nurture_sequences (name, active, cities, address, language, account_id, auto_enroll, campaign_id, include_won, end_followup, include_lost, stop_on_reply, steps)
select 'Details - TRY', true, '', (select address from public.nurture_sequences where name = 'GAC TRY'), '', 'c369c5bb-85d9-42bb-b130-d0f8c39923c0', false, null, false, false, false, true,
       jsonb_build_array(jsonb_build_object('day', 0, 'params', '{first_name}|{address}', 'template_id', (select id::text from public.wa_templates where name = 'gac_details' limit 1)))
where not exists (select 1 from public.nurture_sequences where name = 'Details - TRY');
insert into public.nurture_sequences (name, active, cities, address, language, account_id, auto_enroll, campaign_id, include_won, end_followup, include_lost, stop_on_reply, steps)
select 'Payment - TRY', true, '', '', '', 'c369c5bb-85d9-42bb-b130-d0f8c39923c0', false, null, false, true, false, true,
       jsonb_build_array(jsonb_build_object('day', 0, 'params', '{first_name}|the Gold Appraisal Training in Trichy',
         'header_url', 'https://ggfacademy.github.io/dialbook/media/qr-trichy-payment.png', 'template_id', (select id::text from public.wa_templates where name = 'payment_details' limit 1)))
where not exists (select 1 from public.nurture_sequences where name = 'Payment - TRY');
-- Interested → Details - TRY, Payment pending → Payment - TRY (Settings → WhatsApp follow-ups → Per program)
update public.settings set data = jsonb_set(data, '{autoMsg,campStages,359899db-b2e9-49f9-868f-ea759f97044f}',
  jsonb_build_object('interested', (select id::text from public.nurture_sequences where name = 'Details - TRY'),
                     'negotiation', (select id::text from public.nurture_sequences where name = 'Payment - TRY')), true)
 where id = 1;
-- New Trichy leads: day 0 welcome with the pamphlet (gac_batch_announce; program_sync fills dates, venue and poster)
-- and day 0 payment QR, before the day 1–7 follow-ups.
update public.nurture_sequences set steps = jsonb_build_array(
    jsonb_build_object('day', 0, 'params', '{first_name}', 'header_url', '', 'template_id', (select id::text from public.wa_templates where name = 'gac_batch_announce' and status ~* 'approved' order by (language = 'en') desc limit 1)),
    jsonb_build_object('day', 0, 'params', '{first_name}|the Gold Appraisal Training in Trichy', 'header_url', 'https://ggfacademy.github.io/dialbook/media/qr-trichy-payment.png',
      'template_id', (select id::text from public.wa_templates where name = 'payment_details' limit 1))) || steps
 where name = 'GAC TRY' and steps->0->>'template_id' is distinct from (select id::text from public.wa_templates where name = 'gac_batch_announce' and status ~* 'approved' order by (language = 'en') desc limit 1);
-- program_sync's Trichy row now falls back to 'msme-gac-try.png' instead of no poster.
do $$ declare d text := pg_get_functiondef('public.program_sync'::regproc);
begin
  if position($q$'Trichy', 'gac_batch_announce', '')$q$ in d) > 0 then
    execute replace(d, $q$'Trichy', 'gac_batch_announce', '')$q$, $q$'Trichy', 'gac_batch_announce', 'msme-gac-try.png')$q$);
  end if;
end $$;
select public.program_sync();

-- 11. (19 Dec 2026) Solar Trichy payment QR. Already applied.
--     Template payment_spi_try (UTILITY, image header web/media/qr-trichyspi-payment.png, Rs. 9,000) was submitted
--     to Meta (id 1882841399421349) and approved the same day; Interakt lists it.
--     Body: "Hi {{1}}, thank you for choosing the *Solar Power Installation* training (MSME TDC, Govt of India) – Trichy batch.
--            💰 Fee: Rs. 9,000 (including GST) / Pay by scanning the QR code above, or by DD in the name of
--            "Director, MSME TDC Chennai". / Cash is not accepted. After paying, please send the payment screenshot here to confirm your seat."
insert into public.nurture_sequences (name, active, cities, address, language, account_id, auto_enroll, campaign_id, include_won, end_followup, include_lost, stop_on_reply, steps)
select 'Payment - SPI TRY', true, '', '', '', 'c369c5bb-85d9-42bb-b130-d0f8c39923c0', false, null, false, true, false, true,
       jsonb_build_array(jsonb_build_object('day', 0, 'params', '{first_name}', 'header_url', 'https://ggfacademy.github.io/dialbook/media/qr-trichyspi-payment.png',
         'template_id', (select id::text from public.wa_templates where name = 'payment_spi_try' limit 1)))
where not exists (select 1 from public.nurture_sequences where name = 'Payment - SPI TRY');
-- Payment pending → Payment - SPI TRY for the Solar program
update public.settings set data = jsonb_set(data, '{autoMsg,campStages,5b3f90fc-6751-4215-b5e8-6ab4c24f3193}',
  coalesce(data->'autoMsg'->'campStages'->'5b3f90fc-6751-4215-b5e8-6ab4c24f3193', '{}'::jsonb)
  || jsonb_build_object('negotiation', (select id::text from public.nurture_sequences where name = 'Payment - SPI TRY')), true)
 where id = 1;
-- New Solar leads: the payment QR on day 0, right after the spijul26 welcome
update public.nurture_sequences set steps = jsonb_build_array(steps->0,
    jsonb_build_object('day', 0, 'params', '{first_name}', 'header_url', 'https://ggfacademy.github.io/dialbook/media/qr-trichyspi-payment.png',
      'template_id', (select id::text from public.wa_templates where name = 'payment_spi_try' limit 1))) || (steps - 0)
 where name = 'Solar TRY' and not steps @> jsonb_build_array(jsonb_build_object('template_id', (select id::text from public.wa_templates where name = 'payment_spi_try' limit 1)));

-- 12. (21 Dec 2026) Solar welcome with the Solar poster. Already applied.
--     spijul26 has no image slot, so the day-0 welcome is now spiinfomsg (approved, image header: dates, venue, fee,
--     certificate) with the poster uploaded on the MSME SPI TRICHY batch; then the payment QR; spijul26 moves to day 1.
--     Solar TRY = spiinfomsg (day 0) → payment_spi_try (day 0) → spijul26 (day 1) → gac_seats (day 5) → gac_last_call (day 7).
with t as (select id::text spiinfo from public.wa_templates where name = 'spiinfomsg' and status ~* 'approved' limit 1),
     s as (select steps from public.nurture_sequences where name = 'Solar TRY')
update public.nurture_sequences set steps =
  jsonb_build_array(
    jsonb_build_object('day', 0, 'params', '{dates}|{venue}|{first_name}',
      'header_url', (select poster_url from public.training_batches where title = 'MSME SPI TRICHY' and poster_url ~ '^https://' limit 1),
      'template_id', (select spiinfo from t)),
    (select steps->1 from s),
    jsonb_set((select steps->0 from s), '{day}', '1'::jsonb))
  || ((select steps from s) - 0 - 0)
where name = 'Solar TRY'
  and steps->0->>'template_id' = (select id::text from public.wa_templates where name = 'spijul26' limit 1)
  and steps->1->>'template_id' = (select id::text from public.wa_templates where name = 'payment_spi_try' limit 1);

-- 13. (21 Dec 2026) Utility welcomes. Already applied.
--     Submitted two image-header welcomes as UTILITY so WhatsApp's marketing limit doesn't drop them:
--       spi_enquiry_details (Meta id 1184398014125388) – Meta approved it as UTILITY.
--       gac_enquiry_details (Meta id 1607377071452081) – Meta approved it but reclassified it as MARKETING,
--         so it is NOT used; the Gold Appraisal welcomes stay on gac_batch_announce.
--     Solar TRY day 0 is now spi_enquiry_details (Solar poster header kept), replacing spiinfomsg.
update public.nurture_sequences
   set steps = jsonb_set(jsonb_set(steps, '{0,template_id}', to_jsonb((select id::text from public.wa_templates where name = 'spi_enquiry_details' limit 1))),
                         '{0,params}', '"{first_name}|{dates}|{venue}"')
 where name = 'Solar TRY'
   and steps->0->>'template_id' = (select id::text from public.wa_templates where name = 'spiinfomsg' limit 1);

-- 14. (21 Dec 2026) Mysuru venue changed. Already applied.
update public.campaigns set details = details || jsonb_build_object('venue', 'The President, Bangalore Nilgiri Road, near Hardinge Circle, Mysuru – 570010')
 where name = 'Gold Audit and Appraisal – Mysuru';
update public.nurture_sequences set address = 'The President, Bangalore Nilgiri Road, near Hardinge Circle, Mysuru – 570010'
 where name = 'Gold Audit – Mysuru';
select public.program_sync();   -- refreshes the Mysuru welcome's venue
--     The 30 open Mysuru leads that got the 19 Dec RCS card with the old Hotel Golden Castle address got a
--     "⚠ Venue changed (21 Dec)" line at the top of their note and a timeline note, for the telecallers.

-- 15. (22 Dec 2026) The Trichy Solar batch is CANCELLED. Already applied. To revive it, reverse these
--     (the old AI agent id and WhatsApp keywords are kept in the campaign's details).
update public.campaigns set active = false,
  details = coalesce(details, '{}'::jsonb) || jsonb_build_object('cancelled', '22 Dec 2026 – Trichy Solar batch cancelled',
    'ai_agent_before_cancel', ai_agent_id,
    'wa_keywords_before_cancel', (select data->'waKeywords'->>'5b3f90fc-6751-4215-b5e8-6ab4c24f3193' from public.settings where id = 1)),
  ai_agent_id = ''                                                    -- no AI calls to Solar leads
 where id = '5b3f90fc-6751-4215-b5e8-6ab4c24f3193';
update public.nurture_sequences set active = false where name in ('Solar TRY', 'Payment - SPI TRY');   -- no welcome, follow-ups or QR
update public.nurture_enrollments e set status = 'stopped', stop_reason = 'Solar Trichy batch cancelled'
  from public.nurture_sequences s where s.id = e.sequence_id and s.name in ('Solar TRY', 'Payment - SPI TRY') and e.status = 'active';
update public.settings set data = jsonb_set(jsonb_set(data,
    '{autoMsg,campStages}', (data->'autoMsg'->'campStages') - '5b3f90fc-6751-4215-b5e8-6ab4c24f3193'),   -- no QR at Payment pending
    '{waKeywords}', (data->'waKeywords') - '5b3f90fc-6751-4215-b5e8-6ab4c24f3193')                       -- "Trichy" now means Gold Appraisal Trichy
 where id = 1;
--     The two Solar Meta forms stay linked to the (switched-off) Solar program, so any late form lead still lands there
--     and a telecaller can tell them the batch is cancelled.
