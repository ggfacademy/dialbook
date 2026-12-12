-- WhatsApp dates and fee questions (12 Dec 2026, owner's request). Applied via the Supabase tools; safe to run again.
-- After a chat answers "Which city's training?", the whatsapp function (action ask_screen) asks whether they can attend the
-- next batch (from the Training calendar) and whether the fee is OK. whatsapp-webhook reads the answers into
-- leads.screen_dates / screen_fee (the same answers a Facebook form gives), which set the lead's priority for calling.
--
-- An answer to one of these automatic questions is marked auto_answer, so it
--   * does not stop the program's welcome messages (nurture "stop on reply"), and
--   * is not read as an "Interested" / "Next batch" button tap by wa_reply_auto (the answer is handled instead).

alter table public.wa_messages add column if not exists auto_answer boolean not null default false;

do $$
declare d text := pg_get_functiondef('public.wa_reply_auto'::regproc);
begin
  if position('auto_answer' in d) = 0 then
    d := replace(d, 'if new.direction <> ''in'' or new.lead_id is null then return new; end if;',
                    'if new.direction <> ''in'' or new.lead_id is null or coalesce(new.auto_answer, false) then return new; end if;');
    if position('auto_answer' in d) = 0 then raise exception 'wa_reply_auto: start line not found'; end if;
    execute d;
  end if;
end $$;

-- "Others" campaign: enquiries that don't fit any program (another city, job seekers). No welcome messages and not
-- offered in the WhatsApp "Which city?" question (whatsapp function skips details.kind = 'others').
insert into public.campaigns (name, description, active, language, details)
select 'Others', 'Enquiries that don''t fit any training program: another city, job seekers, other questions. No automatic WhatsApp messages and not offered in the WhatsApp "Which city?" question.', true, '', '{"kind":"others"}'::jsonb
where not exists (select 1 from public.campaigns where details->>'kind' = 'others');
