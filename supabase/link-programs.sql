-- Leads with no program (2 Dec 2026: 412 of them). Each is linked to its training program from the clues Dialpro
-- already has, strongest first:
--   1. the Facebook form they filled ("Ad campaign: MSME GAC CHN 7-10 DEC 26 …")
--   2. a program tag ("MSME GAC HYD", "Gold Appraisal Vijayawada New"; with several, the one matching their city),
--      or the WhatsApp ad they came from (the program 70% or more of that ad's other leads are in)
--   3. the city field (Tamil Nadu → Chennai, Telangana → Hyderabad, Andhra → Vijayawada, Karnataka → Mysuru,
--      Maharashtra and the north → Mumbai)
--   4. a place named in their chats, the lead's note or the team's call notes
--   5. the language (their own, the one their call was routed by, or the script they wrote in):
--      Tamil → Chennai, Kannada → Mysuru, Hindi → Mumbai. Telugu alone can't tell Hyderabad from Vijayawada.
-- Leads with no clue at all stay without a program for the team to ask. Linking sends no WhatsApp message (the
-- automatic welcome pack is paused while this runs), and each linked lead gets a note saying why.
-- Run on 2 Dec 2026: 238 linked (Chennai 159, Vijayawada 34, Hyderabad 17, Mysuru 17, Mumbai 11); 174 left.

create or replace function public.nc_program_guess()
returns table(lead_id uuid, prog text, rnk int, why text, progs text[])
language sql stable set search_path = public as $fn$
with x as (select * from leads where campaign_id is null and not coalesce(contact_only,false)),
p(code, camp) as (values
  ('CHN','Gold Appraisal Training - Chennai'), ('HYD','Gold Appraisal Training - Hyderabad'),
  ('VJW','Gold Appraisal Training - Vijayawada'), ('MUM','Gold Audit and Appraisal – Mumbai'),
  ('MYS','Gold Audit and Appraisal – Mysuru')),
-- places, by program (free text: notes, chats, call notes; the city field also takes the short forms)
place(code, re) as (values
  ('CHN', '\m(chennai|madras|guindy|avadi|tambaram|red ?hills|vandalur|thiruvottiyur|tiruvottiyur|perambur|villivakkam|vyasarpadi|madavakkam|medavakkam|nolambur|tiruvallur|thiruvallur|kanchipuram|coimbatore|kovai|erode|tiruppur|tirupur|salem|madurai|trichy|tiruchi\w*|samayapuram|nagercoil|tirunelveli|theni|perambalur|ramanathapuram|krishnagiri|vellore|ambur|villupuram|dindivanam|tindivanam|tiruvannamalai|tvmalai|pondicherry|puducherry|pondy|thanjavur|kumbakonam|karur|namakkal|dindigul|cuddalore|hosur|sivakasi|virudhunagar|pudukkottai|tuticorin|thoothukudi|kanyakumari|veeracholan|tiruvarur|thiruvarur|tamil ?nadu)\M|சென்னை'),
  ('HYD', '\m(hyderabad|hyd|secunderabad|telangana|warangal|nizamabad|nalgonda|mahabubnagar|kalwakurti|kamareddy|kammareddy|jukkal|toopran|yellandu|kamanpur|karimnagar|khammam|siddipet|suryapet|sangareddy|medak|adilabad|mancherial|kukatpally|uppal|miyapur|dilsukhnagar|ameerpet)\M|హైదరాబాద్'),
  ('VJW', '\m(vijayawada|bezawada|guntur|vizag|visakhapatnam|anakapalli|kakinada|nellore|ongole|kurnool|anantapur|ananthapur|ananthapuram|addanki|chilakaluripet|chirala|giddalur|repalle|tanuku|vinukonda|palakonda|bukkapatnam|railway koduru|rajahmundry|eluru|tirupati|kadapa|chittoor|machilipatnam|bhimavaram|tenali|narasaraopet|srikakulam|vizianagaram|andhra)\M|విజయవాడ'),
  ('MUM', '\m(mumbai|bombay|thane|pune|navi mumbai|maharashtra|nagpur|nashik|kalyan|andheri|gujarat|surat|ahmedabad|meerut|delhi)\M|मुंबई'),
  ('MYS', '\m(mysuru|mysore|bangalore|bengaluru|bluru|karnataka|mandya|tumkur|tumakuru|hiriyur|holalkere|annigeri|mulagal|mulbagal|chamarajanagar|shimoga|davangere|hubli|dharwad|mangalore|belgaum)\M|ಮೈಸೂರು')),
-- 1. the Facebook form: "Ad campaign: MSME GAC CHN 7-10 DEC 26 …" (the latest enquiry)
f as (select distinct on (a.lead_id) a.lead_id, upper(substring(a.text from 'Ad campaign: MSME GA[AC] (\w+)')) code
        from activities a join x on x.id = a.lead_id
       where a.kind = 'enquiry' and a.text ~ 'Ad campaign: MSME GA[AC] \w+' order by a.lead_id, a.created_at desc),
-- 2. the program tags: the one that matches the lead's city, else the last one added
tall as (select x.id lead_id, u.o, u.tg,
             case when tg ~* 'chennai|\mCHN\M|\mTRY\M' then 'CHN'
                  when tg ~* 'hyderabad|\mHYD\M' then 'HYD'
                  when tg ~* 'vijayawada|\mVJW\M|\mVIZAG\M|\mGUNTUR\M' then 'VJW'
                  when tg ~* 'mumbai' then 'MUM'
                  when tg ~* 'mysuru|\mBLURU\M' then 'MYS' end code
        from x, unnest(x.tags) with ordinality u(tg, o)
       where tg ~* 'chennai|hyderabad|vijayawada|mumbai|mysuru|\m(CHN|HYD|VJW|VIZAG|GUNTUR|TRY|BLURU)\M'),
-- 3. the ad they came from: the program most of that ad's other leads are in (at least 3 of them, 70% or more)
adv as (select ad, camp from (
          select substring(a.text from 'source_id: (\d+)') ad, l.campaign_id camp, count(*) n,
                 sum(count(*)) over (partition by substring(a.text from 'source_id: (\d+)')) tot
            from activities a join leads l on l.id = a.lead_id
           where a.text like 'Came from an ad%' and l.campaign_id is not null group by 1, 2) s
         where n >= 3 and n >= 0.7 * tot),
ad as (select distinct on (a.lead_id) a.lead_id, adv.camp
         from activities a join x on x.id = a.lead_id join adv on adv.ad = substring(a.text from 'source_id: (\d+)')
        where a.text like 'Came from an ad%' order by a.lead_id, a.created_at desc),
-- 4. the city field
cf as (select x.id lead_id, pl.code from x join place pl
         on lower(x.city) ~ pl.re or (pl.code = 'HYD' and lower(btrim(x.city)) in ('hyd','ts'))
                                  or (pl.code = 'VJW' and lower(btrim(x.city)) in ('ap','vjw'))
                                  or (pl.code = 'CHN' and lower(btrim(x.city)) in ('chr','chn','tn'))
                                  or (pl.code = 'MYS' and lower(x.city) ~ '\mhassan\M')),
cf1 as (select lead_id, min(code) code from cf group by lead_id having count(distinct code) = 1),
t as (select distinct on (tall.lead_id) tall.lead_id, tall.code, tall.tg from tall left join cf1 on cf1.lead_id = tall.lead_id
       order by tall.lead_id, (tall.code = cf1.code) desc nulls last, tall.o desc),
-- 5. places named in their chats, the lead's note and the team's call notes
txt as (select x.id lead_id, lower(concat_ws(' ', x.note,
          (select string_agg(m.body, ' ') from wa_messages m where m.lead_id = x.id and m.direction = 'in'),
          (select string_agg(c.note, ' ') from calls c where c.lead_id = x.id),
          (select string_agg(a.text, ' ') from activities a where a.lead_id = x.id and a.kind in ('note','call','assign') and a.text not like 'Came from an ad%' and a.text not like 'Course linked%'))) t
          from x),
tx as (select txt.lead_id, min(pl.code) code from txt join place pl on txt.t ~ pl.re group by txt.lead_id having count(distinct pl.code) = 1),
-- 6. language: the lead's own, else the one the call was routed by ("assign: Tamil call")
lg as (select x.id lead_id, coalesce(nullif(x.language, ''),
          (select case substring(lower(a.text) from '\m(tamil|tami|telugu|kannada|kanada|hindi|hundi)\M')
                    when 'tami' then 'Tamil' when 'kanada' then 'Kannada' when 'hundi' then 'Hindi'
                    else initcap(substring(lower(a.text) from '\m(tamil|telugu|kannada|hindi)\M')) end
             from activities a
            where a.lead_id = x.id and a.kind = 'assign' and lower(a.text) ~ '\m(tamil|tami|telugu|kannada|kanada|hindi|hundi)\M' order by a.created_at desc limit 1),
          (select case when txt.t ~ '[\u0B80-\u0BFF]' then 'Tamil' when txt.t ~ '[\u0C80-\u0CFF]' or txt.t ~ '\m(kannada|kanada) (number|speaker|language)' then 'Kannada'
                       when txt.t ~ '[\u0900-\u097F]' then 'Hindi' end
             from txt where txt.lead_id = x.id)) lang
         from x),
cand as (
  select f.lead_id, f.code, 1 rnk, 'Facebook form ' || f.code why from f where f.code in ('CHN','HYD','VJW','MUM','MYS')
  union all select t.lead_id, t.code, 2, 'tag "' || t.tg || '"' from t where t.code is not null
  union all select ad.lead_id, p.code, 2, 'the ad they came from' from ad join campaigns c on c.id = ad.camp join p on p.camp = c.name
  union all select cf1.lead_id, cf1.code, 3, 'city' from cf1
  union all select tx.lead_id, tx.code, 4, 'place named in chat or call notes' from tx
  union all select lg.lead_id, case lg.lang when 'Tamil' then 'CHN' when 'Kannada' then 'MYS' when 'Hindi' then 'MUM' end, 5, lg.lang || ' speaker'
              from lg where lg.lang in ('Tamil','Kannada','Hindi'))
select distinct on (c.lead_id) c.lead_id, p.camp, c.rnk, c.why,
       (select array_agg(distinct c2.code) from cand c2 where c2.lead_id = c.lead_id and c2.rnk <= 3)
  from cand c join p on p.code = c.code order by c.lead_id, c.rnk;
$fn$;
revoke execute on function public.nc_program_guess() from anon, authenticated, public;

begin;
alter table public.leads disable trigger nurture_auto_enroll;
create temp table nc_apply on commit drop as
  select g.lead_id, c.id campaign_id, g.prog, g.why from public.nc_program_guess() g join public.campaigns c on c.name = g.prog;
update public.leads l set campaign_id = a.campaign_id from nc_apply a where l.id = a.lead_id and l.campaign_id is null;
insert into public.activities(lead_id, kind, text)
  select lead_id, 'note', 'Course linked automatically: ' || prog || ' (' || why || ')' from nc_apply;
alter table public.leads enable trigger nurture_auto_enroll;
drop function public.nc_program_guess();
commit;
