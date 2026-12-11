-- WhatsApp ad chats ("Hello! Can I get more info on this?"): which program the person came for.
-- Every ad's text names its batch city near the start ("…: ಮೈಸೂರು, 19-20 Dec 2026") and also the institute,
-- "MSME Technology Development Centre Chennai". A plain keyword search over the ad text therefore filed most of these
-- chats under Chennai (and short codes such as "hyd" matched the ad picture's web address). Here the batch city is the
-- FIRST city named in the ad text, the institute's name and web addresses are ignored, and city names written in
-- Tamil, Telugu, Kannada and Hindi count too. An ad without a city: Tamil → Chennai and Kannada → Mysuru (the only
-- programs in those languages); anything else stays unlinked for the team to ask.

-- 1. City names in the local scripts as well (one pattern per program, as campaign_guess expects)
update public.campaign_keywords k set pattern = x.pattern
  from public.campaigns c, (values
    ('Gold Appraisal Training - Chennai',   '\m(chennai|madras|mogappair)\M|சென்னை'),
    ('Gold Appraisal Training - Hyderabad', '\m(hyderabad|secunderabad)\M|హైదరాబాద్|హైదరాబాదు'),
    ('Gold Appraisal Training - Vijayawada','\m(vijayawada|bezawada)\M|విజయవాడ'),
    ('Gold Audit and Appraisal – Mumbai',   '\m(mumbai|andheri|bombay)\M|मुंबई|मुम्बई'),
    ('Gold Audit and Appraisal – Mysuru',   '\m(mysuru|mysore)\M|ಮೈಸೂರು|ಮೈಸೂರ')
  ) x(name, pattern)
 where c.id = k.campaign_id and c.name = x.name;

-- 2. The program an ad is for, from the ad details Dialpro keeps ("Came from an ad · … body: … headline: …").
--    Each ad's program is remembered by its ad id, for chats from the same ad that came without the ad's text.
create table if not exists public.wa_ad_programs (
  ad_id text primary key,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.wa_ad_programs enable row level security;   -- read and written only by the functions below

create or replace function public.ad_program_guess(p_text text, out campaign_id uuid, out why text)
language plpgsql stable set search_path = public as $$
declare t text; pos int; best int := 2147483647; r record; sid text;
begin
  t := coalesce(p_text, '');
  t := regexp_replace(t, 'https?://\S+', ' ', 'gi');                                         -- web addresses
  t := regexp_replace(t, '(development\s+cent(re|er)|\mtdc\M|\mcfti\M|guindy)[^·\n]{0,30}?chennai', ' ', 'gi');  -- the institute
  for r in select k.campaign_id as cid, k.pattern, c.name
             from public.campaign_keywords k join public.campaigns c on c.id = k.campaign_id and c.active loop
    pos := regexp_instr(t, r.pattern, 1, 1, 0, 'i');
    if pos > 0 and pos < best then best := pos; campaign_id := r.cid; why := 'the ad is for ' || r.name; end if;
  end loop;
  if campaign_id is not null then return; end if;
  sid := substring(coalesce(p_text, '') from 'source_id: (\d+)');          -- the same ad, seen before with its text
  if sid is not null then
    select a.campaign_id into campaign_id from public.wa_ad_programs a join public.campaigns c on c.id = a.campaign_id and c.active where a.ad_id = sid;
    if campaign_id is not null then why := 'the ad is for ' || (select name from public.campaigns where id = campaign_id); return; end if;
  end if;
  -- 3. no keyword and no saved link: the program most of this ad's other leads are in (at least 3 of them, 70% or more)
  --    (added 11 Dec 2026; uses the index activities_ad_source below)
  if sid is not null then
    select x.cid into campaign_id from (
      select l.campaign_id cid, count(*) n, sum(count(*)) over () tot
        from public.activities a join public.leads l on l.id = a.lead_id join public.campaigns c on c.id = l.campaign_id and c.active
       where a.text like 'Came from an ad%' and substring(a.text from 'source_id: (\d+)') = sid
       group by l.campaign_id) x
     where x.n >= 3 and x.n >= 0.7 * x.tot order by x.n desc limit 1;
    if campaign_id is not null then why := 'most leads from this ad are for ' || (select name from public.campaigns where id = campaign_id); return; end if;
  end if;
  if t ~ '[\u0B80-\u0BFF]' then        -- Tamil
    select k.campaign_id into campaign_id from public.campaign_keywords k join public.campaigns c on c.id = k.campaign_id and c.active
     where k.pattern ~ '[\u0B80-\u0BFF]' limit 1;
    why := 'Tamil ad';
  elsif t ~ '[\u0C80-\u0CFF]' then     -- Kannada
    select k.campaign_id into campaign_id from public.campaign_keywords k join public.campaigns c on c.id = k.campaign_id and c.active
     where k.pattern ~ '[\u0C80-\u0CFF]' limit 1;
    why := 'Kannada ad';
  end if;
  if campaign_id is null then why := null; end if;
end $$;
revoke execute on function public.ad_program_guess(text) from anon, authenticated, public;

-- 3. Link a new ad chat to its program as soon as its ad details are saved
create or replace function public.activities_ad_program() returns trigger
language plpgsql security definer set search_path = public as $$
declare g record; l public.leads;
begin
  if new.lead_id is null or coalesce(new.text, '') not like 'Came from an ad%' then return new; end if;
  select * into l from public.leads where id = new.lead_id;
  if not found or l.campaign_id is not null or coalesce(l.contact_only, false) then return new; end if;
  select * into g from public.ad_program_guess(new.text);
  if g.campaign_id is null then return new; end if;
  if g.why like 'the ad is for%' and new.text ~ 'source_id: \d+' then
    insert into public.wa_ad_programs(ad_id, campaign_id) values (substring(new.text from 'source_id: (\d+)'), g.campaign_id)
    on conflict (ad_id) do update set campaign_id = excluded.campaign_id, updated_at = now();
  end if;
  update public.leads set campaign_id = g.campaign_id where id = l.id and campaign_id is null;
  insert into public.activities(lead_id, kind, text)
  values (l.id, 'note', 'Course linked automatically: ' || (select name from public.campaigns where id = g.campaign_id) || ' (' || g.why || ')');
  return new;
exception when others then
  raise warning 'activities_ad_program: %', sqlerrm; return new;
end $$;
drop trigger if exists activities_ad_program on public.activities;
create trigger activities_ad_program after insert on public.activities for each row execute function public.activities_ad_program();

-- 4. The WhatsApp keywords the webhook also checks (Settings → WhatsApp): no "Chennai" (it is in every ad as the
--    institute's name) and no 3-letter codes (they match web addresses); city names in the local scripts added.
update public.settings set data = jsonb_set(data, '{waKeywords}', coalesce((
  select jsonb_object_agg(c.id::text, x.words)
    from public.campaigns c join (values
      ('Gold Appraisal Training - Chennai',   'சென்னை, Mogappair, Madras'),
      ('Gold Appraisal Training - Hyderabad', 'Hyderabad, Secunderabad, హైదరాబాద్'),
      ('Gold Appraisal Training - Vijayawada','Vijayawada, విజయవాడ'),
      ('Gold Audit and Appraisal – Mumbai',   'Gold Audit Mumbai, GAA Mumbai, Audit Mumbai, Mumbai, मुंबई'),
      ('Gold Audit and Appraisal – Mysuru',   'Mysuru, Mysore, ಮೈಸೂರು')
    ) x(name, words) on c.name = x.name), '{}'::jsonb))
 where id = 1 and data ? 'waKeywords';

-- 5. Remember the program of every ad seen so far (the city its text names most often)
insert into public.wa_ad_programs(ad_id, campaign_id)
select distinct on (ad) ad, cid from (
  select substring(a.text from 'source_id: (\d+)') ad, g.campaign_id cid, count(*) n
    from public.activities a cross join lateral public.ad_program_guess(a.text) g
   where a.text like 'Came from an ad%' and g.why like 'the ad is for%' and a.text ~ 'source_id: \d+'
   group by 1, 2) x
 order by ad, n desc
on conflict (ad_id) do nothing;

-- Finds the earlier leads from the same ad quickly (ad_program_guess step 3)
create index if not exists activities_ad_source on public.activities ((substring(text from 'source_id: (\d+)'))) where text like 'Came from an ad%';
