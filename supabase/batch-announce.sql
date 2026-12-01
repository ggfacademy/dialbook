-- Dialbook Pro – announce a new training batch to the old contact list (Training calendar → "Announce to old contacts").
-- Run once in Supabase → SQL Editor. Safe to run again. Needs sales-tools.sql (contact list batches) and nurture.sql.
--
-- Each announcement is a one-message automatic-message sequence for one batch and one WhatsApp template
-- ("Announcement – <batch> · <template>"), sent to the contact-list numbers that match (language, city, program, tag)
-- in daily batches from the template's WhatsApp number, within the automatic-message sending hours.
--   • A number gets each announcement once; the next batch's announcement can reach it again.
--   • Numbers marked "do not contact", Converted or Lost, or already in a running sequence are skipped.
--   • Replies bring the contact into the Pipeline as usual (YES / Reserve my seat / CALL / STOP are acted on).
-- Template values: {{1}} is the contact's first name; the next values are written in the announcement form
-- (city, dates, venue … filled in from the batch).

create table if not exists public.batch_announcements (
  id uuid primary key default gen_random_uuid(),
  batch_uid text not null,
  template_id uuid not null,
  sequence_id uuid references public.nurture_sequences(id) on delete cascade,
  params text not null default '',
  header_url text not null default '',
  filters jsonb not null default '{}',
  added int not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_uid, template_id)
);
alter table public.batch_announcements enable row level security;
drop policy if exists ba_sel on public.batch_announcements;
create policy ba_sel on public.batch_announcements for select to authenticated using (public.is_mgr());
grant select on public.batch_announcements to authenticated;

-- How many contact-list numbers would get it (numbers that already got this announcement are not counted)
create or replace function public.batch_announce_preview(p_uid text, p_template uuid, p_campaign uuid default null,
  p_language text default '', p_city text default '', p_tag text default '')
returns int language plpgsql stable security definer set search_path = public as $$
declare seq uuid; n int;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  select sequence_id into seq from public.batch_announcements where batch_uid = p_uid and template_id = p_template;
  select count(*) into n from public.contact_batch_pick(seq, p_campaign, p_language, p_city, p_tag);
  return n;
end $$;

-- Create (or update) the announcement and queue the numbers: the first p_per_day today, the next tomorrow, …
create or replace function public.batch_announce_send(p_uid text, p_template uuid, p_params text, p_header text default '',
  p_campaign uuid default null, p_language text default '', p_city text default '', p_tag text default '',
  p_per_day int default 250, p_limit int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.training_batches; t public.wa_templates; a public.batch_announcements; seq uuid; r jsonb; step jsonb;
begin
  if not public.is_mgr() then raise exception 'only managers can do this'; end if;
  select * into b from public.training_batches where uid = p_uid;
  if not found then raise exception 'That batch is no longer in the training calendar.'; end if;
  select * into t from public.wa_templates where id = p_template;
  if not found then raise exception 'Pick a WhatsApp template.'; end if;
  if t.account_id is null then raise exception 'That template has no WhatsApp number.'; end if;
  if t.header_type <> '' and coalesce(nullif(btrim(p_header), ''), t.header_url, '') !~ '^https://' then
    raise exception 'This template needs a public https link to its %.', t.header_type;
  end if;
  step := jsonb_build_object('day', 0, 'template_id', t.id, 'params', left(coalesce(p_params, ''), 1000))
          || case when coalesce(btrim(p_header), '') <> '' then jsonb_build_object('header_url', btrim(p_header)) else '{}'::jsonb end;
  select * into a from public.batch_announcements where batch_uid = p_uid and template_id = p_template;
  seq := a.sequence_id;
  if seq is null or not exists (select 1 from public.nurture_sequences where id = seq) then
    insert into public.nurture_sequences(name, active, auto_enroll, campaign_id, account_id, stop_on_reply, end_followup, steps)
    values (left('Announcement – ' || b.title || ' ' || to_char(b.starts, 'FMDD Mon YYYY') || ' · ' || t.name, 200),
            true, false, null, t.account_id, false, false, jsonb_build_array(step))
    returning id into seq;
  else
    -- the waiting numbers get the latest wording too
    update public.nurture_sequences set steps = jsonb_build_array(step), active = true, account_id = t.account_id where id = seq;
  end if;
  r := public.contact_batch_send(seq, p_campaign, p_language, p_city, p_tag, p_per_day, p_limit);
  insert into public.batch_announcements(batch_uid, template_id, sequence_id, params, header_url, filters, added, created_by)
  values (p_uid, p_template, seq, coalesce(p_params, ''), coalesce(btrim(p_header), ''),
          jsonb_build_object('campaign', p_campaign, 'language', p_language, 'city', p_city, 'tag', p_tag, 'per_day', p_per_day, 'limit', p_limit),
          coalesce((r->>'added')::int, 0), auth.uid())
  on conflict (batch_uid, template_id) do update
    set sequence_id = excluded.sequence_id, params = excluded.params, header_url = excluded.header_url, filters = excluded.filters,
        added = public.batch_announcements.added + excluded.added, updated_at = now();
  return r || jsonb_build_object('sequence_id', seq);
end $$;

-- For the Training calendar cards: per batch, how many numbers were queued, how many got it, how many still wait
create or replace function public.batch_announce_status() returns table(batch_uid text, queued int, sent int, waiting int)
language sql stable security definer set search_path = public as $$
  select a.batch_uid, sum(a.added)::int,
         coalesce(sum((select count(*) from public.nurture_enrollments e where e.sequence_id = a.sequence_id and e.last_sent_at is not null)), 0)::int,
         coalesce(sum((select count(*) from public.nurture_enrollments e where e.sequence_id = a.sequence_id and e.status = 'active' and e.last_sent_at is null)), 0)::int
    from public.batch_announcements a
   where public.is_mgr()
   group by a.batch_uid
$$;

revoke execute on function public.batch_announce_preview(text, uuid, uuid, text, text, text) from anon, public;
revoke execute on function public.batch_announce_send(text, uuid, text, text, uuid, text, text, text, int, int) from anon, public;
revoke execute on function public.batch_announce_status() from anon, public;
grant execute on function public.batch_announce_preview(text, uuid, uuid, text, text, text) to authenticated;
grant execute on function public.batch_announce_send(text, uuid, text, text, uuid, text, text, text, int, int) to authenticated;
grant execute on function public.batch_announce_status() to authenticated;

notify pgrst, 'reload schema';
