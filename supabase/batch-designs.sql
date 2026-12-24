-- Batch designs: pamphlet, ad images and Day-1 reminder made from each training batch
-- (developer brief "Dialpro: batch designs from the training schedule", 24 Dec 2026).
-- Dialpro draws the designs in the browser from the templates in web/designs/ and only makes files to
-- download: nothing here posts, sends or broadcasts anything.
--   design_batches  one row per batch, filled in with the New batch form (managers and admins)
--   design_sets     each time "Make designs" runs: a draft, then approved by the owner (admin), later replaced
--   design_wording  the fixed wording per course and language, with who checked each language and when
-- Nothing is deleted automatically: a set whose batch details change is marked "replaced" and kept.

create table if not exists public.design_batches (
  id uuid primary key default gen_random_uuid(),
  course text not null check (course in ('ga','gaa','spi')),          -- Gold Appraisal, Gold Audit & Appraisal, Solar Power Installation
  city text not null check (length(btrim(city)) between 2 and 40),
  state text,
  label text,                                                          -- "Batch 2", only when a city has two batches in a month
  starts date not null,
  ends date not null,
  timing text not null,                                                -- "11.00 am to 5.00 pm"
  venue text not null,
  address text not null,
  pin text not null check (pin ~ '^[0-9]{6}$'),
  venue_local text,                                                    -- venue in the class language, used on the reminder
  venue_local_checked_by text,                                         -- the native speaker who checked it
  venue_local_checked_at timestamptz,
  fee integer not null check (fee > 0),
  fee_gst boolean not null default true,
  phones text[] not null check (array_length(phones, 1) between 1 and 3),
  lang text not null check (lang in ('ta','te','kn','hi','en')),
  qr_url text,                                                         -- payment QR (public wa-media file), for the pamphlet and reminder only
  campaign_id uuid references public.campaigns(id) on delete set null,
  archived boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends >= starts)
);

create table if not exists public.design_sets (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.design_batches(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','approved','replaced')),
  data jsonb not null,               -- exactly what was filled into the templates
  sig text not null,                 -- fingerprint of the batch details when the set was made
  scopes text[] not null default '{}',  -- the design_wording rows it used
  no_ads text,                       -- why the ad images were left out (one batch per city in ads)
  files jsonb,                       -- approved files: [{name, url}]
  made_by uuid default auth.uid(),
  made_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  replaced_at timestamptz
);
create index if not exists design_sets_batch on public.design_sets (batch_id, made_at desc);

create table if not exists public.design_wording (
  scope text primary key check (scope ~ '^(lang:(ta|te|kn|hi)|course:(ga|gaa|spi):(en|ta|te|kn|hi))$'),
  data jsonb not null default '{}',
  text_at timestamptz not null default now(),   -- when the words last changed
  checked_by text,                              -- native speaker who checked this language (not needed for English)
  checked_at timestamptz,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);

-- the batch details that appear on the designs
create or replace function public.design_batch_sig(b public.design_batches) returns text
language sql immutable as $$
  select md5(concat_ws('|', b.course, b.city, b.label, b.starts, b.ends, b.timing, b.venue, b.address, b.pin,
    b.venue_local, b.fee, b.fee_gst, array_to_string(b.phones, ','), b.lang, b.qr_url))
$$;

create or replace function public.design_batches_before() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  -- a changed local-language venue needs a new native check, unless this same save records one
  if new.venue_local is distinct from old.venue_local and new.venue_local_checked_at is not distinct from old.venue_local_checked_at then
    new.venue_local_checked_by := null; new.venue_local_checked_at := null;
  end if;
  return new;
end $$;

create or replace function public.design_batches_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.design_batch_sig(new) <> public.design_batch_sig(old) then
    update design_sets set status = 'replaced', replaced_at = now()
     where batch_id = new.id and status in ('draft','approved');
  end if;
  return null;
end $$;

drop trigger if exists design_batches_before on public.design_batches;
create trigger design_batches_before before update on public.design_batches
  for each row execute function public.design_batches_before();
drop trigger if exists design_batches_after on public.design_batches;
create trigger design_batches_after after update on public.design_batches
  for each row execute function public.design_batches_after();

create or replace function public.design_wording_before() returns trigger
language plpgsql as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  if new.data is distinct from old.data then
    new.text_at := now();
    -- changed words need a new native check, unless this same save records one
    if new.checked_at is not distinct from old.checked_at then new.checked_by := null; new.checked_at := null; end if;
  end if;
  return new;
end $$;
drop trigger if exists design_wording_before on public.design_wording;
create trigger design_wording_before before update on public.design_wording
  for each row execute function public.design_wording_before();

alter table public.design_batches enable row level security;
alter table public.design_sets enable row level security;
alter table public.design_wording enable row level security;
drop policy if exists design_batches_sel on public.design_batches;
create policy design_batches_sel on public.design_batches for select to authenticated using (public.is_mgr());
drop policy if exists design_batches_ins on public.design_batches;
create policy design_batches_ins on public.design_batches for insert to authenticated with check (public.is_mgr());
drop policy if exists design_batches_upd on public.design_batches;
create policy design_batches_upd on public.design_batches for update to authenticated using (public.is_mgr()) with check (public.is_mgr());
drop policy if exists design_sets_sel on public.design_sets;
create policy design_sets_sel on public.design_sets for select to authenticated using (public.is_mgr());
drop policy if exists design_wording_sel on public.design_wording;
create policy design_wording_sel on public.design_wording for select to authenticated using (public.is_mgr());
drop policy if exists design_wording_ins on public.design_wording;
create policy design_wording_ins on public.design_wording for insert to authenticated with check (public.is_admin());
drop policy if exists design_wording_upd on public.design_wording;
create policy design_wording_upd on public.design_wording for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.design_batches, public.design_sets, public.design_wording from anon;
grant select, insert, update on public.design_batches to authenticated;
grant select on public.design_sets to authenticated;
grant select, insert, update on public.design_wording to authenticated;

-- "Make designs": keep what was filled in; an older draft of the same batch is marked replaced
create or replace function public.design_set_new(p_batch uuid, p_data jsonb, p_scopes text[], p_no_ads text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare b design_batches; nid uuid;
begin
  if not public.is_mgr() then raise exception 'Only managers and admins can make designs'; end if;
  select * into b from design_batches where id = p_batch;
  if not found or b.archived then raise exception 'Batch not found'; end if;
  if b.qr_url is null then raise exception 'Upload the payment QR first'; end if;
  insert into design_sets (batch_id, data, sig, scopes, no_ads) values (p_batch, p_data, public.design_batch_sig(b), coalesce(p_scopes, '{}'), nullif(btrim(p_no_ads), ''))
  returning id into nid;
  update design_sets set status = 'replaced', replaced_at = now() where batch_id = p_batch and status = 'draft' and id <> nid;
  return nid;
end $$;

-- The owner approves a draft set: every local-language line it uses must be checked, and nothing may have changed since it was made
create or replace function public.design_approve(p_set uuid, p_files jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare s design_sets; b design_batches; w design_wording; sc text; f jsonb;
begin
  if not public.is_admin() then raise exception 'Only the owner (an admin) can approve designs'; end if;
  select * into s from design_sets where id = p_set for update;
  if not found then raise exception 'Design set not found'; end if;
  if s.status <> 'draft' then raise exception 'This set is no longer waiting for approval'; end if;
  select * into b from design_batches where id = s.batch_id;
  if public.design_batch_sig(b) <> s.sig then raise exception 'The batch details changed after these designs were made. Make them again.'; end if;
  if b.lang <> 'en' and b.venue_local_checked_at is null then raise exception 'A native speaker has not checked the venue in the local language yet (edit the batch)'; end if;
  foreach sc in array s.scopes loop
    select * into w from design_wording where scope = sc;
    if not found then raise exception 'Wording missing: %', sc; end if;
    if sc !~ ':en$' and w.checked_at is null then raise exception 'Not checked by a native speaker yet: %', sc; end if;
    if w.text_at > s.made_at then raise exception 'The wording (%) changed after these designs were made. Make them again.', sc; end if;
  end loop;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) not between 1 and 10 then raise exception 'Files missing'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'url', '') !~ '^https://yyrovakknsuanlolrlth\.supabase\.co/storage/v1/object/public/wa-media/designs/' or coalesce(f->>'name', '') = '' then
      raise exception 'Bad file in the approved set';
    end if;
  end loop;
  update design_sets set status = 'approved', approved_by = auth.uid(), approved_at = now(), files = p_files where id = p_set;
  update design_sets set status = 'replaced', replaced_at = now() where batch_id = s.batch_id and status = 'approved' and id <> p_set;
end $$;

revoke all on function public.design_set_new(uuid, jsonb, text[], text) from public, anon;
revoke all on function public.design_approve(uuid, jsonb) from public, anon;
grant execute on function public.design_set_new(uuid, jsonb, text[], text) to authenticated;
grant execute on function public.design_approve(uuid, jsonb) to authenticated;

-- Starting wording, copied from the handover templates (January 2027 designs). Every local-language row starts
-- "not checked": the owner records the native speaker's name in Batch designs → Design wording.
insert into public.design_wording (scope, data) values
  ('lang:ta', $w${"reminder": "முக்கிய நினைவூட்டல்", "govt": "இந்திய அரசின் தன்னாட்சி அமைப்பு", "venue": "இடம்", "bring": "முதல் நாள் இவற்றைத் தவறாமல் கொண்டு வாருங்கள்", "photo": "பாஸ்போர்ட் அளவு புகைப்படம்", "aadhaar": "ஆதார் அட்டை", "copy": "நகல்", "edu": "கல்வித் தகுதிச் சான்றிதழ்", "eduNote": "8ஆம் வகுப்பு அல்லது அதற்கு மேல்", "proof": "கட்டணம் செலுத்திய சான்று", "proofNote": "QR கட்டண ரசீது அல்லது ஸ்கிரீன்ஷாட்", "feePay": "கட்டணம் செலுத்துதல்", "notPaid": "இன்னும் கட்டணம் செலுத்தவில்லையா?", "complete": "வகுப்பு தொடங்கும் <b>முன்பே</b> கட்டணத்தைச் செலுத்தி முடிக்கவும்.", "courseFee": "பயிற்சிக் கட்டணம்", "gst": "GST உட்பட", "cash": "ரொக்கம் ஏற்கப்படாது", "qrOnly": "QR குறியீடு மூலம் மட்டுமே கட்டணம்", "scan": "ஸ்கேன் செய்து செலுத்தவும்", "call": "மேலும் விவரங்களுக்கு அழைக்கவும்", "months": "ஜனவரி, பிப்ரவரி, மார்ச், ஏப்ரல், மே, ஜூன், ஜூலை, ஆகஸ்ட், செப்டம்பர், அக்டோபர், நவம்பர், டிசம்பர்", "days": "ஞாயிறு, திங்கள், செவ்வாய், புதன், வியாழன், வெள்ளி, சனி", "morning": "காலை", "afternoon": "மதியம்", "evening": "மாலை"}$w$::jsonb),
  ('lang:te', $w${"reminder": "ముఖ్య గమనిక", "govt": "భారత ప్రభుత్వ స్వయంప్రతిపత్తి సంస్థ", "venue": "స్థలం", "bring": "మొదటి రోజు ఇవి తప్పక తీసుకురండి", "photo": "పాస్‌పోర్ట్ సైజు ఫోటో", "aadhaar": "ఆధార్ కార్డు", "copy": "జిరాక్స్ కాపీ", "edu": "విద్యార్హత సర్టిఫికెట్", "eduNote": "8వ తరగతి లేదా అంతకంటే ఎక్కువ", "proof": "ఫీజు చెల్లింపు రుజువు", "proofNote": "QR చెల్లింపు రసీదు లేదా స్క్రీన్‌షాట్", "feePay": "ఫీజు చెల్లింపు", "notPaid": "ఇంకా ఫీజు చెల్లించలేదా?", "complete": "తరగతి ప్రారంభానికి <b>ముందే</b> చెల్లింపు పూర్తి చేయండి.", "courseFee": "కోర్సు ఫీజు", "gst": "GST తో కలిపి", "cash": "నగదు స్వీకరించబడదు", "qrOnly": "QR కోడ్ ద్వారా మాత్రమే చెల్లింపు", "scan": "స్కాన్ చేసి చెల్లించండి", "call": "మరిన్ని వివరాలకు కాల్ చేయండి", "months": "జనవరి, ఫిబ్రవరి, మార్చి, ఏప్రిల్, మే, జూన్, జూలై, ఆగస్టు, సెప్టెంబర్, అక్టోబర్, నవంబర్, డిసెంబర్", "days": "ఆది, సోమ, మంగళ, బుధ, గురు, శుక్ర, శని", "morning": "ఉదయం", "afternoon": "మధ్యాహ్నం", "evening": "సాయంత్రం"}$w$::jsonb),
  ('lang:kn', $w${"reminder": "ಪ್ರಮುಖ ಜ್ಞಾಪನೆ", "govt": "ಭಾರತ ಸರ್ಕಾರದ ಸ್ವಾಯತ್ತ ಸಂಸ್ಥೆ", "venue": "ಸ್ಥಳ", "bring": "ಮೊದಲ ದಿನ ಇವುಗಳನ್ನು ತಪ್ಪದೇ ತನ್ನಿ", "photo": "ಪಾಸ್‌ಪೋರ್ಟ್ ಅಳತೆಯ ಭಾವಚಿತ್ರ", "aadhaar": "ಆಧಾರ್ ಕಾರ್ಡ್", "copy": "ಜೆರಾಕ್ಸ್ ಪ್ರತಿ", "edu": "ಶೈಕ್ಷಣಿಕ ಅರ್ಹತಾ ಪ್ರಮಾಣಪತ್ರ", "eduNote": "8ನೇ ತರಗತಿ ಅಥವಾ ಅದಕ್ಕಿಂತ ಹೆಚ್ಚು", "proof": "ಶುಲ್ಕ ಪಾವತಿಯ ಪುರಾವೆ", "proofNote": "QR ಪಾವತಿಯ ರಶೀದಿ ಅಥವಾ ಸ್ಕ್ರೀನ್‌ಶಾಟ್", "feePay": "ಶುಲ್ಕ ಪಾವತಿ", "notPaid": "ಇನ್ನೂ ಶುಲ್ಕ ಪಾವತಿಸಿಲ್ಲವೇ?", "complete": "ತರಗತಿ ಆರಂಭವಾಗುವ <b>ಮೊದಲೇ</b> ಪಾವತಿಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.", "courseFee": "ತರಬೇತಿ ಶುಲ್ಕ", "gst": "GST ಸಹಿತ", "cash": "ನಗದು ಸ್ವೀಕರಿಸಲಾಗುವುದಿಲ್ಲ", "qrOnly": "QR ಕೋಡ್ ಮೂಲಕ ಮಾತ್ರ ಪಾವತಿಸಿ", "scan": "ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಪಾವತಿಸಿ", "call": "ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗೆ ಕರೆ ಮಾಡಿ", "months": "ಜನವರಿ, ಫೆಬ್ರವರಿ, ಮಾರ್ಚ್, ಏಪ್ರಿಲ್, ಮೇ, ಜೂನ್, ಜುಲೈ, ಆಗಸ್ಟ್, ಸೆಪ್ಟೆಂಬರ್, ಅಕ್ಟೋಬರ್, ನವೆಂಬರ್, ಡಿಸೆಂಬರ್", "days": "ಭಾನು, ಸೋಮ, ಮಂಗಳ, ಬುಧ, ಗುರು, ಶುಕ್ರ, ಶನಿ", "morning": "ಬೆಳಿಗ್ಗೆ", "afternoon": "ಮಧ್ಯಾಹ್ನ", "evening": "ಸಂಜೆ"}$w$::jsonb),
  ('lang:hi', $w${"reminder": "महत्वपूर्ण सूचना", "govt": "भारत सरकार का स्वायत्त निकाय", "venue": "स्थान", "bring": "पहले दिन ये ज़रूर साथ लाएँ", "photo": "पासपोर्ट साइज़ फोटो", "aadhaar": "आधार कार्ड", "copy": "फोटोकॉपी", "edu": "शैक्षणिक योग्यता प्रमाणपत्र", "eduNote": "8वीं कक्षा या उससे अधिक", "proof": "शुल्क भुगतान का प्रमाण", "proofNote": "QR भुगतान की रसीद या स्क्रीनशॉट", "feePay": "शुल्क भुगतान", "notPaid": "अभी तक शुल्क नहीं भरा?", "complete": "कक्षा शुरू होने से <b>पहले</b> भुगतान पूरा करें।", "courseFee": "प्रशिक्षण शुल्क", "gst": "GST सहित", "cash": "नकद स्वीकार नहीं", "qrOnly": "केवल QR कोड से भुगतान करें", "scan": "स्कैन करके भुगतान करें", "call": "अधिक जानकारी के लिए कॉल करें", "months": "जनवरी, फ़रवरी, मार्च, अप्रैल, मई, जून, जुलाई, अगस्त, सितंबर, अक्टूबर, नवंबर, दिसंबर", "days": "रवि, सोम, मंगल, बुध, गुरु, शुक्र, शनि", "morning": "सुबह", "afternoon": "दोपहर", "evening": "शाम"}$w$::jsonb),
  ('course:ga:en', $w${"t1": "GOLD", "t2": "APPRAISAL", "rib": "TRAINING PROGRAM", "banner": "GOVT. OF INDIA CERTIFICATE", "title": "Gold Appraisal", "sub": "4-day practical & theory training programme", "cert": "Govt. of India certificate will be issued to successful candidates", "w1a": "No experience needed", "w1b": "Age 18+ · 8th standard or above", "w2a": "Hands-on practical training", "w2b": "Touchstone, purity testing & fake jewellery detection", "w3a": "Govt. of India certificate", "w3b": "Issued by MSME TDC, Chennai to successful candidates", "w4a": "Skills for jewellery, pawn & gold-loan work", "w4b": "Gold quality checks and net weight calculation", "w5a": "Just 4 days · mornings only", "w5b": "{timing}", "job": "Employers set their own selection rules, and we don’t guarantee a job."}$w$::jsonb),
  ('course:gaa:en', $w${"t1": "GOLD AUDIT &", "t2": "APPRAISAL", "rib": "TRAINING PROGRAM", "banner": "GOVT. CERTIFICATE", "title": "Gold Audit & Appraisal", "sub": "2-day practical & theory training programme", "cert": "Government certificate will be issued to candidates", "w1a": "No experience needed", "w1b": "Age 18+ · 8th standard or above", "w2a": "Hands-on practical training", "w2b": "Purity testing, fake & fraud detection, gold audit", "w3a": "Government certificate", "w3b": "Issued by MSME TDC, Chennai to candidates", "w4a": "Skills for jewellery, pawn & gold-loan audit", "w4b": "Net weight calculation and gold quality audit", "w5a": "Just 2 days · weekend batch", "w5b": "{timing}", "job": "Employers set their own selection rules, and we don’t guarantee a job."}$w$::jsonb),
  ('course:spi:en', $w${"t1": "SOLAR POWER", "t2": "INSTALLATION", "rib": "TRAINING PROGRAM", "banner": "GOVT. OF INDIA CERTIFICATE", "title": "Solar Power Installation", "sub": "3-day practical & theory training programme", "cert": "Govt. of India certificate will be issued to successful candidates", "w1a": "No experience needed", "w1b": "Entrepreneurs, job seekers, engineers, retired people", "w2a": "Hands-on practical training", "w2b": "Panels, batteries, charge controllers & inverters", "w3a": "Govt. of India certificate", "w3b": "Issued by MSME TDC, Chennai to successful candidates", "w4a": "Load calculation & subsidy schemes", "w4b": "Power formulas, market rates, central & state policies", "w5a": "Just 3 days", "w5b": "{timing}", "job": "Employers set their own selection rules, and we don’t guarantee a job."}$w$::jsonb),
  ('course:ga:ta', $w${"title": "தங்க நகை மதிப்பீட்டாளர் பயிற்சி", "sub": "4 நாள் செய்முறை மற்றும் கோட்பாட்டுப் பயிற்சித் திட்டம்", "cert": "மத்திய அரசு சான்றிதழ் வழங்கப்படும்", "w1": "அனுபவம் தேவையில்லை · 18 வயது மேல், 8ஆம் வகுப்பு", "w2": "உரைகல், தரம் சோதனை, போலி நகை கண்டறிதல்", "w3": "மத்திய அரசு சான்றிதழ் வழங்கப்படும்", "w4": "நகைக்கடை, அடகு, தங்கக் கடன் பணிக்கான திறன்", "w5": "4 நாட்கள் · {time}"}$w$::jsonb),
  ('course:ga:te', $w${"title": "బంగారు ఆభరణాల వెలకట్టడం", "sub": "4 రోజుల ప్రాక్టికల్ మరియు థియరీ శిక్షణా కార్యక్రమం", "cert": "విజయవంతమైన అభ్యర్థులకు భారత ప్రభుత్వ సర్టిఫికెట్ ఇవ్వబడుతుంది", "w1": "అనుభవం అవసరం లేదు · 18 ఏళ్లు పైబడినవారు, 8వ తరగతి", "w2": "గీటురాయి, స్వచ్ఛత పరీక్ష, నకిలీ ఆభరణాల గుర్తింపు", "w3": "విజయవంతమైన అభ్యర్థులకు భారత ప్రభుత్వ సర్టిఫికెట్", "w4": "ఆభరణాలు, కుదువ, గోల్డ్ లోన్ పనికి నైపుణ్యాలు", "w5": "4 రోజులు మాత్రమే · {time}"}$w$::jsonb),
  ('course:gaa:kn', $w${"title": "ಚಿನ್ನದ ಆಡಿಟ್ ಮತ್ತು ಮೌಲ್ಯಮಾಪನ", "sub": "2 ದಿನಗಳ ಪ್ರಾಯೋಗಿಕ ಮತ್ತು ಸೈದ್ಧಾಂತಿಕ ತರಬೇತಿ ಕಾರ್ಯಕ್ರಮ", "cert": "ಅಭ್ಯರ್ಥಿಗಳಿಗೆ ಸರ್ಕಾರಿ ಪ್ರಮಾಣಪತ್ರ ನೀಡಲಾಗುವುದು", "w1": "ಅನುಭವ ಅಗತ್ಯವಿಲ್ಲ · 18 ವರ್ಷ ಮೇಲ್ಪಟ್ಟವರು, 8ನೇ ತರಗತಿ", "w2": "ಶುದ್ಧತೆ ಪರೀಕ್ಷೆ, ನಕಲಿ ಆಭರಣ ಗುರುತಿಸುವಿಕೆ, ಆಡಿಟ್", "w3": "ಅಭ್ಯರ್ಥಿಗಳಿಗೆ ಸರ್ಕಾರಿ ಪ್ರಮಾಣಪತ್ರ ನೀಡಲಾಗುವುದು", "w4": "ಆಭರಣ, ಗಿರವಿ, ಚಿನ್ನದ ಸಾಲದ ಆಡಿಟ್ ಕೌಶಲ್ಯ", "w5": "ಕೇವಲ 2 ದಿನ · ಶನಿವಾರ ಮತ್ತು ಭಾನುವಾರ"}$w$::jsonb),
  ('course:gaa:hi', $w${"title": "स्वर्ण ऑडिट एवं मूल्यांकन", "sub": "2 दिवसीय प्रायोगिक एवं सैद्धांतिक प्रशिक्षण कार्यक्रम", "cert": "अभ्यर्थियों को सरकारी प्रमाणपत्र दिया जाएगा", "w1": "अनुभव की आवश्यकता नहीं · 18 वर्ष या अधिक, न्यूनतम 8वीं कक्षा", "w2": "सोने की शुद्धता, कपटपूर्ण एवं नकली आभूषणों की पहचान, स्वर्ण ऑडिट", "w3": "अभ्यर्थियों को सरकारी प्रमाणपत्र दिया जाएगा", "w4": "आभूषण, गिरवी एवं गोल्ड लोन ऑडिट के लिए कौशल", "w5": "केवल 2 दिन · शनिवार एवं रविवार"}$w$::jsonb),
  ('course:spi:ta', $w${"title": "சோலார் பவர் இன்ஸ்டாலேஷன் பயிற்சி", "sub": "3 நாள் செய்முறை மற்றும் கோட்பாட்டுப் பயிற்சித் திட்டம்", "cert": "மத்திய அரசு சான்றிதழ் வழங்கப்படும்", "w1": "அனுபவம் தேவையில்லை · 8ஆம் வகுப்பு முதல்", "w2": "சோலார் பேனல், பேட்டரி, இன்வெர்ட்டர் பயிற்சி", "w3": "மத்திய அரசு சான்றிதழ் வழங்கப்படும்", "w4": "லோடு கணக்கீடு, அரசு மானியத் திட்டங்கள்", "w5": "3 நாட்கள் மட்டும் · {days}"}$w$::jsonb)
on conflict (scope) do nothing;
