-- WhatsApp templates Dialpro can't send.
-- Carousel templates (cards with pictures) come through the Interakt sync as plain text templates: Interakt's template
-- list doesn't pass the cards, so Dialpro sends them without and WhatsApp refuses every one ("header component parameter
-- should not be empty", error 132012). Such templates are hidden from the template pickers (chat, announcements,
-- sequences) and labelled in Settings → WhatsApp → Templates. The sync never writes this column, so the mark stays.
alter table public.wa_templates add column if not exists unsupported text not null default '';

-- The first time WhatsApp refuses a template for this reason, mark it, so nobody keeps sending it.
create or replace function public.wa_template_mark_unsupported() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.direction = 'out' and new.status = 'failed' and new.template_name is not null
     and coalesce(new.error, '') ilike 'header component parameter should not be empty%' then
    update public.wa_templates
       set unsupported = 'WhatsApp refused it: it has carousel cards or a picture that Interakt does not pass to Dialpro. Send it from Interakt, or make a version with Header: Image.'
     where account_id = new.account_id and name = new.template_name and header_type = '' and unsupported = '';
  end if;
  return new;
end $$;
drop trigger if exists wa_messages_template_unsupported on public.wa_messages;
create trigger wa_messages_template_unsupported after insert or update of status, error on public.wa_messages
  for each row execute function public.wa_template_mark_unsupported();

-- Known carousel templates (checked in Interakt on 1 Dec 2026)
update public.wa_templates
   set unsupported = 'Carousel template: Dialpro can''t send carousel cards. Send it from Interakt, or make a version with Header: Image.'
 where name in ('ad_for_gac', 'gac_new_batch') and unsupported = '';

notify pgrst, 'reload schema';
