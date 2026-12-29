-- Screening answers from the Meta lead forms, and the calling order they give (12 Dec 2026).
-- From the 2027 forms brief: "Store the answers to the screening questions with each lead, as fields
-- the team can see and sort by", and "Yes to both first, within about 15 minutes in office hours;
-- next batch / discuss the fee second, the same day; No to either last".
-- Applied in the Supabase SQL editor / via the Supabase tools. Safe to run again.
--
-- The form questions are matched by their wording, not by the form, so the current forms
-- ("Can you attend in Andheri East, Mumbai on 12-13 Dec?", "Is the fee of Rs.25,000/- incl. GST
-- suitable for you?") and the five 2027 forms both fill them:
--   screen_dates  yes | next (not these dates / next batch / not sure) | no
--   screen_fee    yes | discuss | no
--   screen_use    what they'll use the training for (or "why do you want to attend")
--   call_group    1 = yes to both, 2 = next batch or discuss, 3 = no to either, null = no answers
-- The team can also set dates and fee on the lead after a call (WhatsApp and phone leads).

alter table public.leads
  add column if not exists screen_dates text check (screen_dates in ('yes', 'next', 'no')),
  add column if not exists screen_fee text check (screen_fee in ('yes', 'discuss', 'no')),
  add column if not exists screen_use text;
alter table public.leads add column if not exists call_group smallint generated always as (
  case when screen_dates = 'no' or screen_fee = 'no' then 3
       when screen_dates = 'yes' and screen_fee = 'yes' then 1
       when screen_dates is not null or screen_fee is not null then 2 end) stored;
create index if not exists leads_call_group on public.leads (call_group) where call_group is not null;

-- Reads the answers out of a lead's form fields (leads.extra, as Meta sends them: "i'd_like_to_discuss_it").
-- Meta's Lead Ads Testing Tool sends "<test lead: dummy data …>", which is skipped.
create or replace function public.lead_screen_parse(p jsonb, out dates text, out fee text, out use_for text)
language plpgsql immutable as $$
declare k text; raw text; v text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return; end if;
  for k, raw in select key, value from jsonb_each_text(p) loop
    v := lower(btrim(replace(coalesce(raw, ''), '_', ' ')));
    if v = '' or v like '<test lead%' then continue; end if;
    k := lower(replace(k, '_', ' '));
    if k ~ '^why' or k ~ 'use this training' then
      use_for := left(upper(left(v, 1)) || substr(v, 2), 80);
    elsif k ~ 'can you attend' or k ~ 'these dates' then
      dates := case when v ~ '(not these dates|next batch|not sure|maybe|later)' then 'next'
                    when v ~ '^yes' then 'yes'
                    when v ~ '^no\M' then 'no' else dates end;
    elsif k ~ '\mfees?\M' then
      fee := case when v ~ 'discuss' then 'discuss'
                  when v ~ '^yes' then 'yes'
                  when v ~ '^no\M' then 'no' else fee end;
    end if;
  end loop;
end $$;

-- Fills the answers when a lead arrives or its form fields change (a new form from the same number).
-- A lead with answers and no priority gets one from the calling order (also when the team sets the answers):
-- yes to both = Hot, "no" to either = Cold, otherwise Warm. Runs before leads_from_form,
-- so the answers win over the guess from the note text.
create or replace function public.leads_screening() returns trigger
language plpgsql as $$
declare s record;
begin
  if tg_op = 'INSERT' or new.extra is distinct from old.extra then
    select * into s from public.lead_screen_parse(new.extra);
    new.screen_dates := coalesce(s.dates, new.screen_dates);
    new.screen_fee := coalesce(s.fee, new.screen_fee);
    new.screen_use := coalesce(s.use_for, new.screen_use);
  end if;
  if coalesce(new.priority, '') = '' and (new.screen_dates is not null or new.screen_fee is not null)
     and (tg_op = 'INSERT' or new.screen_dates is distinct from old.screen_dates or new.screen_fee is distinct from old.screen_fee) then
    new.priority := case when new.screen_dates = 'no' or new.screen_fee = 'no' then 'cold'
                         when new.screen_dates = 'yes' and new.screen_fee = 'yes' then 'hot'
                         else 'warm' end;
  end if;
  return new;
end $$;
drop trigger if exists leads_a_screening on public.leads;
create trigger leads_a_screening before insert or update of extra, screen_dates, screen_fee on public.leads
  for each row execute function public.leads_screening();

alter table public.leads disable trigger user;
update public.leads l set (screen_dates, screen_fee, screen_use) =
  (select coalesce(s.dates, l.screen_dates), coalesce(s.fee, l.screen_fee), coalesce(s.use_for, l.screen_use)
     from public.lead_screen_parse(l.extra) s)
 where l.extra is not null and l.extra <> '{}'::jsonb;
update public.leads set priority = case call_group when 1 then 'hot' when 3 then 'cold' else 'warm' end
 where coalesce(priority, '') = '' and call_group is not null
   and stage not in ('won', 'lost') and not coalesce(contact_only, false);
alter table public.leads enable trigger user;

-- New-lead alerts (speed_to_lead_run): a lead that said yes to both is due for its first call after
-- 15 minutes (settings speedToLead.yesMinutes) instead of 30, and its alert says so; a lead that
-- said "no" to either is called last, so it gets no "call now" alert. The check runs every 5 minutes.
-- Applied by replacing these lines in the live function:
--   greatest(l.created_at, day_start) + make_interval(mins => mins)
--     -> ... + make_interval(mins => case when l.call_group = 1 then least(mins, coalesce((cfg->>'yesMinutes')::int, 15)) else mins end)
--   coalesce(nullif(l.name, ''), l.phone)
--     -> coalesce(nullif(l.name, ''), l.phone) || case when l.call_group = 1 then ' (✅ yes to dates and fee)' else '' end
--   and not coalesce(l.contact_only, false)
--     -> and not coalesce(l.contact_only, false) and coalesce(l.call_group, 0) <> 3
select cron.alter_job(jobid, schedule := '1-56/5 * * * *') from cron.job where jobname = 'speed-to-lead';
