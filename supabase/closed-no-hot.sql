-- Converted and Lost leads carry no Hot / Warm / Cold label (21 Dec 2026). Already applied.
-- The label comes from the screening answers and WhatsApp replies; once a lead is Converted
-- or Lost it no longer means anything, so it is cleared when the lead is closed, and stays
-- clear while the lead is closed. Reopening a lead lets screening or replies set it again.
create or replace function public.leads_closed_no_priority() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.stage in ('won', 'lost') and coalesce(new.priority, '') <> '' then
    new.priority := '';
  end if;
  return new;
end $$;

-- runs after leads_a_screening (BEFORE triggers fire in name order), so it has the last word
drop trigger if exists leads_z_closed_no_priority on public.leads;
create trigger leads_z_closed_no_priority before insert or update on public.leads
  for each row execute function public.leads_closed_no_priority();

-- existing Converted and Lost leads
update public.leads set priority = '' where stage in ('won', 'lost') and coalesce(priority, '') <> '';
