-- How many times a number enquired again (22 Dec 2026). Already applied.
-- Dialpro keeps one lead per number; each repeat enquiry adds an activity of kind 'enquiry'
-- ("Enquired again via …"). leads.enquiry_count counts them, for the "N× enquired" chip in the
-- lead lists; the lead page's "Enquiry and call history" card lists them with the calls.
alter table public.leads add column if not exists enquiry_count integer not null default 0;
comment on column public.leads.enquiry_count is 'How many times this number enquired again after the first time (activities of kind enquiry).';

create or replace function public.activities_enquiry_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.leads set enquiry_count = enquiry_count + 1 where id = new.lead_id;
  return null;
end $$;
drop trigger if exists activities_enquiry_count on public.activities;
create trigger activities_enquiry_count after insert on public.activities
  for each row when (new.kind = 'enquiry') execute function public.activities_enquiry_count();

-- backfill (272 leads on 22 Dec 2026)
update public.leads l set enquiry_count = z.n
  from (select lead_id, count(*) n from public.activities where kind = 'enquiry' group by 1) z
 where z.lead_id = l.id and l.enquiry_count is distinct from z.n;
