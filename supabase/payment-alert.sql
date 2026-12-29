-- =====================================================================
-- Payment alert: a customer may have paid
-- =====================================================================
-- Fees are paid outside Dialpro: with the QR code (GPay scanner), where the customer sends the screenshot on WhatsApp,
-- or on the CFTI website, where the details come to the admin by mail. So Dialpro cannot see a payment itself, and the
-- caller must know at once when a customer
--   * sends a photo or a file, and is in Interested / Payment pending or got a way to pay from us in the last 30 days
--     (payment code, "book your seat" message, poster or pamphlet with the code), or
--   * writes that they have paid ("paid", "payment done", "UTR ...", and the usual words in Tamil, Telugu, Kannada, Hindi).
-- Then the caller gets a Team chat message, the lead gets a note, and it is due now and on top of Follow-ups
-- (leads.pay_alert_at) until someone has spoken to the customer, the lead is closed, or it is marked "Not a payment".
-- The stage is never changed here: Payment pending would send the payment code to somebody who has just paid.
--
-- On / off: settings.data.payAlert.enabled, the switch on the Automations page (on unless it is switched off).
-- Order: run this file BEFORE the whatsapp-webhook version that saves wa_messages.media_url, before automations.sql
-- (it counts these alerts) and before the website and phone app versions that sort by leads.pay_alert_at.
-- It can be run again at any time.

set lock_timeout = '4s';   -- rather stop and run it again than make the team wait
alter table public.wa_messages add column if not exists media_url text;       -- the link of a photo or file a customer sent
alter table public.leads add column if not exists pay_alert_at timestamptz;   -- may have paid, and nobody has checked it yet
reset lock_timeout;

-- 1. Does the customer say that they have paid? Not: questions and plans ("when should it be paid", "not paid yet").
create or replace function public.wa_says_paid(p text) returns boolean language sql immutable as $$
  with t as (select btrim(regexp_replace(regexp_replace(lower(coalesce(p, '')), '[’''`]', '', 'g'), '[\s_*~.,!?:;()/"“”-]+', ' ', 'g')) b)
  select length(b) between 4 and 300
     and (b ~ '\m(paid|payed)\M'
       or b ~ '\m(payments?|pay) (is |was |has |have |been |got |already |successfully )*(done|completed?|made|sent|success(ful)?|over|finished|transferred|cleared)\M'
       or b ~ '\m(done|made|completed?|finished|did|sent|transferred|deposited) (with )?(the |my |our |full |course |training |batch )*(payments?|fees?|amount|money)\M'
       or b ~ '\m(amount|money|cash|fees?|rupees|rs|[0-9]{4,}|[0-9]{1,2} [0-9]{3}) (is |was |has |have |been |already |successfully )*(sent|transferred|deposited|credited|debited)\M'
       or b ~ '\m(utr|txn|transaction) (id|no|num|number|ref|success(ful)?|completed?|done|[0-9])' or b ~ '\mupi ref'
       or b ~ '\m(screen ?shot|receipt|challan) (is |was )?(sent|shared|attached)\M' or b ~ '\m(sent|shared|attached) (the |my |payment )*(screen ?shot|receipt|challan)\M'
       -- Tamil, Telugu, Hindi and Kannada in English letters
       or b ~ '\m(payment|pay|panam|kaasu|kasu|amount|fees?|dabbulu|dabbu|paise|paisa|hana|duddu)( \S+)? ((anup+i|kat+i|pan+i)(t+en|yachu|nen|ten|t+om|t+aen|iruk+en)|kat+en\M)'
       or b ~ '\m(payment|pay|amount|fees?|dabbulu|dabbu|money)( \S+)? (chesa|chesanu|chesaanu|chesamu|chesesanu|chesesa|pampanu|pampinchanu|pampincha|kat+anu|kat+esanu|ayindi|ayipoyindi)\M'
       or b ~ '\m(payment|pay|amount|fees?|paise|paisa|money)( \S+)? ((kar|bhej|bhar) ?di(y?a|ye)?\M|kar chuk|ho ?(ga?y[ai]|gai)\M|jama kar ?di)'
       or b ~ '\m(payment|pay|amount|fees?|hana|duddu|money)( \S+)? (ma+di?d(d?ini|ivi|eeni|d?ene|d?e)\M|ma+di ?ay?i?thu|kaluhisid|kalisid|kat+id(ini|d?ene)|ayi?th?u)'
       or b ~ '(பணம்|பேமென்ட்|பேமெண்ட்|கட்டணம்|ஃபீஸ்|பீஸ்).{0,25}(அனுப்பி|கட்டிட்ட|கட்டிவிட்ட|கட்டியாச்சு|செலுத்தி|பண்ணிட்ட|செய்துவிட்ட)'
       or b ~ '(డబ్బు|పేమెంట్|ఫీజు|అమౌంట్).{0,25}(పంపాను|పంపించాను|కట్టాను|కట్టేశాను|చేశాను|చేసాను|చెల్లించాను|అయింది|అయిపోయింది)'
       or b ~ '(पैसे|पैसा|पेमेंट|भुगतान|फीस|रुपये).{0,25}(भेज दि|कर दि|हो गया|हो गई|जमा कर|भर दि)'
       or b ~ '(ಹಣ|ಪೇಮೆಂಟ್|ಪಾವತಿ|ಶುಲ್ಕ|ದುಡ್ಡು|ಫೀಸ್).{0,25}(ಕಳುಹಿಸಿ|ಕಳಿಸಿ|ಮಾಡಿದ್ದೇ|ಮಾಡಿದೆ|ಮಾಡಿದ್ದಿ|ಕಟ್ಟಿದ್ದೇ|ಕಟ್ಟಿದೆ|ಪಾವತಿಸಿದ|ಆಗಿದೆ|ಆಯಿತು)')
     -- not yet, only later, or a question
     and b !~ '\m(not|never|didnt|didn t|havent|haven t|hasnt|cant|cannot|dont|wont|unable to|yet to) (yet |been |have |able to |i |we )*(paid|payed|pay|done|made|make|completed?|sent|send|transferred|did)\M'
     and b !~ '\m(be|get|getting|gets|once|unless|until|till|if|is it|is this|are these|free or|how|whom|how much|should|shall|can|could|will|want to|need to|have to) (i |we |you |to |have |has |be |a |the |already )*(paid|payed)\M'
     and b !~ '\mis (the |this |that |your |it |these |any )([^ ]+ ){0,2}(paid|payed)\M'
     and b !~ '\m(once|after|unless|until|till|if|when|before|how|where|can|could|shall|should|will) ([^ ]+ ){0,3}(payments?|pay|fees?|amount|money) (is |was |gets? |be |has |been )*(done|made|completed?|sent|success(ful)?|over|finished)\M'
     and b !~ '\mpaid (courses?|class(es)?|trainings?|program(me)?s?|or free|services?|followers?|promotions?|ads?|advert[a-z]*|members?[a-z]*|jobs?|intern[a-z]*|work|leave|partners?[a-z]*|collab[a-z]*|reviews?)\M(?! (fees?|amount|money))'
     and b !~ '\m(instagram|followers|social media|seo|google reviews?)\M'
  from t
$$;

-- 2. The alert
create or replace function public.wa_payment_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare l public.leads; pic text; cap text; paid boolean; cfg jsonb; snd uuid; own uuid; what text; msg text;
begin
  pic := case when new.media_type ~* '^(image|photo)' then 'a photo' when new.media_type ~* '^(document|media)' then 'a file' end;
  cap := btrim(coalesce(new.body, ''));
  if pic is not null and (cap ~* '^(none|null)$' or cap ~ '^\[[a-z ]+\]$') then cap := ''; end if;   -- sent without a text
  paid := public.wa_says_paid(cap);
  if not paid and (pic is null or cap ~* 'https?://' or length(cap) > 60) then return new; end if;    -- a picture with a link or a long text is a forwarded advert
  if new.created_at < now() - interval '1 day' then return new; end if;                               -- old chats that are being copied in

  select coalesce(data->'payAlert', '{}'::jsonb), nullif(data->'speedToLead'->>'sender', '')::uuid into cfg, snd from public.settings where id = 1;
  if coalesce((cfg->>'enabled')::boolean, true) = false then return new; end if;
  select * into l from public.leads where id = new.lead_id for update;   -- several pictures at the same moment: one after another
  if not found or l.stage = 'won' or coalesce(l.dnd, false) then return new; end if;
  if not paid and l.stage not in ('interested', 'negotiation') and not exists (
       select 1 from public.wa_messages o
        where o.lead_id = l.id and o.direction = 'out' and o.created_at > now() - interval '30 days' and coalesce(o.status, '') <> 'failed'
          and (o.template_name ~* '(payment|gaa_seat|batch_announce)' or o.body ~* '(payment (qr|code|link)|cftichennai\.in|-(payment|poster|pamphlet)[-a-z0-9]*\.(png|jpe?g))')) then
    return new;
  end if;
  -- already told, and nobody has looked yet
  if l.pay_alert_at > now() - interval '6 hours'
     or (l.stage = 'lost' and exists (select 1 from public.activities a where a.lead_id = l.id and a.data ? 'pay_alert' and a.created_at > now() - interval '6 hours')) then
    return new;
  end if;

  cap := left(regexp_replace(cap, '\s+', ' ', 'g'), 80);
  what := case when pic is null then 'wrote “' || cap || '”' when paid then 'sent ' || pic || ' and wrote “' || cap || '”' else 'sent ' || pic end || ' on WhatsApp';
  if l.stage <> 'lost' then update public.leads set pay_alert_at = now(), next_follow_up_at = now() where id = l.id; end if;
  insert into public.activities(lead_id, kind, text, data)
  values (l.id, 'note', 'May have paid: ' || what || '. Check the payment, then mark Converted.', jsonb_build_object('pay_alert', case when pic is null then 'text' else 'file' end));

  -- to the caller; to the managers when the lead has no caller (or it is the login these messages are sent from)
  snd := coalesce(snd, (select id from public.profiles where role = 'admin' and active order by created_at limit 1));
  own := (select id from public.profiles where id = l.assigned_to and active and id <> snd);
  msg := '💰 May have paid: ' || coalesce(nullif(btrim(l.name), ''), l.phone) || case when l.stage = 'lost' then ' (marked Lost)' else '' end || E'\n' ||
         'They ' || what || '. Please open the chat and check it now.' || E'\n' ||
         '• Paid with the GPay scanner: ' || case when pic is null then 'ask them for the payment screenshot if it is not in the chat.'
                                                  else 'it should be the payment screenshot. If it is not, ask them for it.' end || E'\n' ||
         '• Paid on the CFTI website: ask the admin, the details come by mail.' || E'\n' ||
         'If the fee is paid, mark the lead Converted.';
  insert into public.team_messages(channel, sender_id, body, lead_id)
  select public.team_dm(snd, p.id), snd, msg, l.id from public.profiles p
   where p.active and p.id <> snd and (p.id = own or (own is null and p.role in ('admin', 'manager')));
  return new;
exception when others then raise warning 'wa_payment_alert: %', sqlerrm; return new;   -- the customer's message is always saved
end $$;
revoke execute on function public.wa_payment_alert() from anon, authenticated, public;
create or replace trigger wa_payment_alert after insert on public.wa_messages for each row
  when (new.direction = 'in' and new.lead_id is not null) execute function public.wa_payment_alert();

-- 3. Checked: the lead is closed, or someone has spoken to the customer (a call that was answered, with the next step planned).
--    After a call that was not answered it stays on top. The website clears it too: "Not a payment", or a new follow-up date.
create or replace function public.leads_pay_alert_done() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.pay_alert_at is distinct from old.pay_alert_at then return new; end if;   -- set or cleared on purpose
  if new.stage in ('won', 'lost') or coalesce(new.dnd, false) or coalesce(new.contact_only, false)
     or (new.next_follow_up_at is distinct from old.next_follow_up_at
         and (new.next_follow_up_at is null or new.next_follow_up_at > now() + interval '1 minute')
         and coalesce((public.dispo(new.last_outcome)->>'connected')::boolean, false)
         and coalesce((select c.source from public.calls c where c.lead_id = new.id order by c.started_at desc limit 1), '') <> 'ai') then   -- the AI cannot check a payment
    new.pay_alert_at := null;
  end if;
  return new;
end $$;
-- the first version of this rule (conversion-boost.sql until December 2026): it missed customers in Follow-up and sent the payment code to people who had just paid
drop trigger if exists wa_payment_proof on public.wa_messages;
drop function if exists public.wa_payment_proof();

create or replace trigger leads_zz_pay_alert before update on public.leads for each row
  when (old.pay_alert_at is not null) execute function public.leads_pay_alert_done();

notify pgrst, 'reload schema';
