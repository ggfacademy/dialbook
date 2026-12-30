-- "Old converted" (owner, 29 Dec 2026): people who did a training with us before Dialpro knew about it. They kept coming up in the
-- callers' follow-ups. Safe to run again.
-- It is saved as the stage Converted plus the tag "Old converted": everything that leaves Converted people alone (follow-ups, calling
-- lists, messages, automatic calls) leaves them alone too. Only the counts and the reports to Meta tell the two apart.
--
-- Where the rest is (each function has one place, the newest file that contains it):
--   calls_after            schema.sql              the call outcome "Old converted"; calls that are not answered no longer bring Converted
--                                                  people back into the follow-ups; a corrected outcome acts as if it had been the first
--   dashboard_stats        schema.sql              "Converted" counts people, from the same entries as Reports > Conversions
--   campaign_stats         schema.sql              Converted without the old ones
--   today_progress         sales-tools.sql         "Converted today" by the same rule as dashboard_stats
--   lead_summary           speed.sql               its own line "old_converted" (and the index leads_old_converted)
--   ads_week_counts        dnd-and-web-counts.sql  a new lead; contacted only when somebody spoke to them; not qualified or paid
--   meta_capi_queue(_wa)   meta-capi.sql           nothing but the enquiry itself goes to Meta
--   meta_capi_on_stage     meta-unreachable.sql    the same; paying for another training is a new conversion
--   batch_countdown_run    conversion-boost.sql    no "your training starts tomorrow"
--   lead_lookup            newspaper-source.sql    the tags, for the window "This number is already a lead"
-- To install: apply these functions (and only these: the older files also hold older versions of other functions, such as log_phone_call,
-- so never run a whole one again on the live database), then this file.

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

-- 2. Changes by hand (website). The website changes the lead first and then writes the entry; the reports count the entries with "to" = won.
--    (What a call does, and a corrected call, is in calls_after.)
--    * Moved away from Converted within a day: pressed by mistake, or the payment did not come. That was no conversion: the entry stays in
--      the lead's history, but it is no longer counted. Later than a day it is somebody who joined and wants something new: stays counted.
--      "uncount" (the website has asked): taken out at any age, for an old student who had been marked Converted by mistake.
--    * Back to Converted within a day after it was moved away: the same conversion, with its own day and caller, not a second one.
--    * A page that was not up to date (the lead belongs to somebody else by now, so nothing was changed) changes no count either.
--    Entries of the student list ("student") always count.
create or replace function public.activities_stage_undone() returns trigger
language plpgsql security definer set search_path = public as $$
declare converted boolean := exists (select 1 from public.leads l where l.id = new.lead_id and l.stage = 'won' and not ('Old converted' = any(l.tags)));
begin
  if new.data->>'to' = 'won' then
    if converted and exists (select 1 from public.activities a where a.lead_id = new.lead_id and a.kind = 'stage' and a.id <> new.id
                               and a.data->>'from' = 'won' and a.data->>'to' <> 'won' and a.created_at > now() - interval '1 day') then
      update public.activities set data = (data - 'was' - 'why' - 'off') || '{"to":"won"}'
       where id = (select a.id from public.activities a where a.lead_id = new.lead_id and a.kind = 'stage' and a.id <> new.id
                      and (a.data->>'off')::timestamptz > now() - interval '1 day' order by a.created_at desc limit 1);
      if not exists (select 1 from public.activities a where a.lead_id = new.lead_id and a.kind = 'stage' and a.id <> new.id and a.data->>'to' = 'won'
                       and (a.actor_id is not null or a.data ? 'student')) then return new; end if;
    elsif converted then return new;
    end if;
    update public.activities set data = data || jsonb_build_object('to', 'Converted', 'was', 'won', 'why', case when converted then 'back within a day' else 'the lead was not changed' end)
     where id = new.id;
  elsif not converted then
    update public.activities a set data = a.data || jsonb_build_object('to', 'Converted', 'was', 'won', 'why', 'moved back by hand', 'off', now())
     where a.lead_id = new.lead_id and a.kind = 'stage' and a.data->>'to' = 'won' and not (a.data ? 'student') and a.id <> new.id
       and (a.created_at > now() - interval '1 day'
            or (new.data->>'uncount' = 'true' and a.id = (select x.id from public.activities x where x.lead_id = new.lead_id and x.kind = 'stage'
                                                             and x.data->>'to' = 'won' and not (x.data ? 'student') order by x.created_at desc limit 1)));
    if found then   -- not reported to Meta yet: taken back
      delete from public.meta_capi_events where lead_id = new.lead_id and status = 'queued' and event in ('RegistrationPaid', 'Purchase');
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.activities_stage_undone() from anon, authenticated, public;
create or replace trigger activities_stage_undone after insert on public.activities
  for each row when (new.kind = 'stage' and not (new.data ? 'call') and (new.data->>'from' = 'won') is distinct from (new.data->>'to' = 'won')
                     and (new.data->>'from' = 'won' or new.data->>'to' = 'won'))
  execute function public.activities_stage_undone();

-- 3. Conversions are a handful among tens of thousands of entries: found with their own index (Reports and Dashboard)
create index if not exists activities_won on public.activities (created_at) include (lead_id, actor_id)
  where kind = 'stage' and data->>'to' = 'won';

--    A telecaller sees only their own customers, so Reports > Conversions would miss the people they converted who are with somebody else
--    by now. This gives everyone their own entries, the same ones the Dashboard counts.
create or replace function public.my_conversions(p_from timestamptz, p_to timestamptz)
returns table (id uuid, lead_id uuid, actor_id uuid, created_at timestamptz, student jsonb, lead jsonb)
language sql stable security definer set search_path = public as $$
  select a.id, a.lead_id, a.actor_id, a.created_at, a.data->'student', jsonb_build_object('campaign_id', l.campaign_id, 'value', l.value)
    from public.activities a join public.leads l on l.id = a.lead_id
   where public.is_active() and a.actor_id = auth.uid() and a.kind = 'stage' and a.data->>'to' = 'won' and a.created_at >= p_from and a.created_at < p_to
   order by a.created_at, a.id
$$;
revoke execute on function public.my_conversions(timestamptz, timestamptz) from anon, public;
grant execute on function public.my_conversions(timestamptz, timestamptz) to authenticated;

-- 4. The button. Last, when everything above is in place. The stage is empty on purpose: calls_after sets it, phone apps from before this
--    change would otherwise ask old students which program they want, and no report takes it for a sale.
update public.settings
   set data = jsonb_set(data, '{dispositions}', (data->'dispositions') || '{"id":"old_converted","name":"Old converted","connected":true,"stage":"","fu":false,"tag":"Old converted"}'::jsonb), updated_at = now()
 where id = 1 and jsonb_typeof(data->'dispositions') = 'array'
   and not exists (select 1 from jsonb_array_elements(data->'dispositions') x where x->>'id' = 'old_converted');
