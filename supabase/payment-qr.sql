-- Payment QR per program (Campaigns → Payment QR in the app).
-- Each month every program gets a new payment link. In the app an admin or manager pastes the link, Dialpro draws the QR,
-- saves the picture in the public wa-media bucket (qr/<campaign id>-<time>.png) and calls set_program_payment, which
--   1. keeps the link and picture on the program: campaigns.details.pay_link, pay_qr, pay_qr_at;
--   2. puts the picture on the program's payment WhatsApp message: the sequence set for the program's "negotiation"
--      (Payment) stage in Settings → Auto messages (settings.data.autoMsg.campStages[<campaign id>].negotiation), on
--      every step whose template has an image header.
-- Never run in the live database. Since 29 Dec 2026 supabase/batch-files.sql takes its place: a code belongs to a batch, not to a
-- program. Do not run this file any more.

create or replace function public.set_program_payment(p_campaign uuid, p_link text, p_qr text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  seq uuid;
  names text[] := '{}';
  nm text;
begin
  if not is_mgr() then raise exception 'Only an admin or a manager can change a program''s payment QR'; end if;
  p_link := btrim(coalesce(p_link, ''));
  p_qr := btrim(coalesce(p_qr, ''));
  if p_link !~* '^(https?://|upi:)' or length(p_link) > 1500 then
    raise exception 'The payment link must be a full link starting with https://';
  end if;
  if p_qr !~ '^https://yyrovakknsuanlolrlth\.supabase\.co/storage/v1/object/public/wa-media/qr/[^/]+\.png$' then
    raise exception 'The QR picture must be one Dialpro made';
  end if;

  update campaigns
     set details = coalesce(details, '{}'::jsonb) || jsonb_build_object('pay_link', p_link, 'pay_qr', p_qr, 'pay_qr_at', now())
   where id = p_campaign;
  if not found then raise exception 'Program not found'; end if;

  select (data->'autoMsg'->'campStages'->(p_campaign::text)->>'negotiation')::uuid into seq
    from settings where id = 1 and coalesce(data->'autoMsg'->'campStages'->(p_campaign::text)->>'negotiation', '') ~ '^[0-9a-f-]{36}$';

  if seq is not null then
    update nurture_sequences s
       set steps = (select jsonb_agg(case when exists (select 1 from wa_templates t where t.id::text = st->>'template_id' and t.header_type = 'image')
                                          then st || jsonb_build_object('header_url', p_qr) else st end order by o)
                      from jsonb_array_elements(s.steps) with ordinality x(st, o))
     where s.id = seq and jsonb_typeof(s.steps) = 'array' and jsonb_array_length(s.steps) > 0
     returning s.name into nm;
    if nm is not null then names := names || nm; end if;
  end if;

  return jsonb_build_object('sequences', to_jsonb(names));
end $$;

revoke all on function public.set_program_payment(uuid, text, text) from public, anon;
grant execute on function public.set_program_payment(uuid, text, text) to authenticated;

-- 24 Dec 2026: "Payment - MYS" and "Payment - MUM" had no picture link of their own, so they sent the template's sample
-- picture (for Mysuru an old copy kept by Interakt). Both now point at the files in web/media, like the other programs:
-- update nurture_sequences s set steps = (select jsonb_agg(st || jsonb_build_object('header_url', 'https://ggfacademy.github.io/dialbook/media/' ||
--   case s.name when 'Payment - MYS' then 'qr-mysuru-payment.png' else 'qr-mumbai-payment.png' end) order by o)
--   from jsonb_array_elements(s.steps) with ordinality x(st, o)) where s.name in ('Payment - MYS', 'Payment - MUM');

-- 26 Dec 2026, asked for by the owner: the payment code always goes out, also when the customer writes something just before
-- it (5 leads had not got theirs in 30 days). Done once; the tick "Stop when they reply on WhatsApp" is in each message's
-- settings on the Automations page. STOP, Lost and Converted still hold it back.
-- update nurture_sequences set stop_on_reply = false where name like 'Payment - %' and not auto_enroll;
