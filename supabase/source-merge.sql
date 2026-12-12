-- Merged lead sources (11 Dec 2026, owner's request). Applied in the SQL editor / via the Supabase tools.
--   * every "Facebook – <page name>" source  → FACEBOOK   (743 leads were "FACEBOOK – GOLD APPRAISAL TRAINING")
--   * "Phone call" and "Others"              → INCOMING CALL (5,254 were OTHERS: 5,073 of them the old contact list)
-- The OTHERS leads' old source is kept in source_merge_backup, so that part can be undone:
--   update leads l set source = b.old_source from source_merge_backup b where b.lead_id = l.id;  (disable leads_source_upper first)
-- New leads are merged the same way by the trigger below (it already saved sources in capitals: sources-caps.sql).

create table if not exists public.source_merge_backup (lead_id uuid not null, old_source text not null, new_source text not null, merged_at timestamptz not null default now());
alter table public.source_merge_backup enable row level security;   -- no policies: only the admin tools can read it

create or replace function public.leads_source_upper() returns trigger language plpgsql as $function$
begin
  new.source := upper(btrim(new.source));
  -- every Facebook page's leads count as one source, "FACEBOOK" (the page is still in the lead's notes and history)
  if new.source ~ '^FACEBOOK\s*[–—-]' then new.source := 'FACEBOOK'; end if;
  -- callers added after a phone call (made or received), and "Others", count as one source: "INCOMING CALL"
  if new.source in ('PHONE CALL', 'OTHERS', 'OTHER') then new.source := 'INCOMING CALL'; end if;
  return new;
end $function$;

-- One-time merge of the existing leads (each lead's "last updated" time is kept)
-- insert into source_merge_backup(lead_id, old_source, new_source) select id, source, 'INCOMING CALL' from leads where source = 'OTHERS';
-- alter table leads disable trigger leads_before_update;
-- update leads set source = 'FACEBOOK' where source ~ '^FACEBOOK\s*[–—-]';
-- update leads set source = 'INCOMING CALL' where source in ('PHONE CALL', 'OTHERS');
-- alter table leads enable trigger leads_before_update;

-- 12 Dec 2026 (owner's request): "Facebook Ads", "FB", "Meta ads" and any other source starting with FACEBOOK
-- are all saved as FACEBOOK. The one FACEBOOK ADS lead was moved (old source kept in source_merge_backup), and
-- the Source list choice "Facebook Ads" in Settings was renamed "Facebook".
create or replace function public.leads_source_upper() returns trigger language plpgsql as $function$
begin
  new.source := upper(btrim(new.source));
  if new.source ~ '^(FACEBOOK.*|FB( ADS?| LEADS?)?|META( ADS?| LEADS?)?)$' then new.source := 'FACEBOOK'; end if;
  if new.source in ('PHONE CALL', 'OTHERS', 'OTHER') then new.source := 'INCOMING CALL'; end if;
  return new;
end $function$;
