-- "Old converted" (owner, 29 Dec 2026): people who did a training with us before Dialpro knew about it. They kept coming up in the
-- callers' follow-ups. Safe to run again.
-- It is saved as the stage Converted plus the tag "Old converted": everything that leaves Converted people alone (follow-ups, calling
-- lists, messages, automatic calls) leaves them alone too. Only the counts and the reports to Meta tell the two apart.
--
-- Where the rest is (each function has one place, the newest file that contains it):
--   calls_after            schema.sql              the call outcome "Old converted"; calls that are not answered no longer bring Converted
--                                                  people back into the follow-ups; a corrected outcome is no conversion
--   dashboard_stats        schema.sql              "Converted" counts people, from the same entries as Reports > Conversions
--   campaign_stats         schema.sql              Converted without the old ones
--   today_progress         sales-tools.sql         "Converted today" by the same rule as dashboard_stats
--   lead_summary           speed.sql               its own line "old_converted" (and the index leads_old_converted)
--   ads_week_counts        dnd-and-web-counts.sql  a new lead, but not contacted, qualified or paid
--   meta_capi_queue(_wa)   meta-capi.sql           nothing but the enquiry itself goes to Meta
--   meta_capi_on_stage     meta-unreachable.sql    the same; paying for another training is a new conversion
--   batch_countdown_run    conversion-boost.sql    no "your training starts tomorrow"
--   lead_lookup            newspaper-source.sql    the tags, for the window "This number is already a lead"
-- Run this file after those.

-- 1. An open lead with the tag (an old student who wants another training) becomes Converted by hand, by a reply or by a call:
--    that is a new conversion, so the tag goes. ("zx": after the other "before" triggers, before leads_zy_owner_left and leads_zz_dnd)
create or replace function public.leads_old_converted() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.stage = 'won' and old.stage <> 'won' and 'Old converted' = any(old.tags) then
    new.tags := array_remove(new.tags, 'Old converted');
    new.tags_text := coalesce(array_to_string(new.tags, ' | '), '');
  end if;
  return new;
end $$;
create or replace trigger leads_zx_old_converted before update of stage on public.leads
  for each row execute function public.leads_old_converted();

-- 2. Somebody presses Converted by mistake, or the payment did not come, and the lead is moved back by hand within a day: that was no
--    conversion. The entry stays in the lead's history, but the reports no longer count it (they count entries with "to" = won). Later than
--    a day it is somebody who joined and wants something new. Entries of the student list always count. Calls: see calls_after.
create or replace function public.activities_stage_undone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.activities a set data = a.data || '{"to":"Converted","was":"won","why":"moved back within a day"}'
   where a.lead_id = new.lead_id and a.kind = 'stage' and a.data->>'to' = 'won' and not (a.data ? 'student')
     and a.created_at > now() - interval '1 day' and a.id <> new.id;
  return new;
end $$;
revoke execute on function public.activities_stage_undone() from anon, authenticated, public;
create or replace trigger activities_stage_undone after insert on public.activities
  for each row when (new.kind = 'stage' and new.data->>'from' = 'won' and new.data->>'to' is distinct from 'won' and not (new.data ? 'call'))
  execute function public.activities_stage_undone();

-- 3. Conversions are a handful among tens of thousands of entries: found with their own index (Reports and Dashboard)
create index if not exists activities_won on public.activities (created_at) include (lead_id, actor_id)
  where kind = 'stage' and data->>'to' = 'won';

-- 4. The button. Last, when everything above is in place. The stage is empty on purpose: calls_after sets it, phone apps from before this
--    change would otherwise ask old students which program they want, and no report takes it for a sale.
update public.settings
   set data = jsonb_set(data, '{dispositions}', (data->'dispositions') || '{"id":"old_converted","name":"Old converted","connected":true,"stage":"","fu":false,"tag":"Old converted"}'::jsonb), updated_at = now()
 where id = 1 and jsonb_typeof(data->'dispositions') = 'array'
   and not exists (select 1 from jsonb_array_elements(data->'dispositions') x where x->>'id' = 'old_converted');
