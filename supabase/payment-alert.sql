-- =====================================================================
-- Payment alert: a customer may have paid
-- =====================================================================
-- Fees are paid outside Dialpro: with the QR code (GPay scanner), where the customer sends the screenshot on WhatsApp,
-- or on the CFTI website, where the details come to the admin by mail. So Dialpro cannot see a payment itself, and the
-- caller must know at once when a customer
--   * sends a photo or a file, and is in Interested / Payment pending or got a way to pay from us in the last 30 days
--     (payment code, "book your seat" message, poster or pamphlet with the code). Not a picture with a link or a long
--     text (a forwarded advert), unless the text is about a payment or the lead is in Payment pending; or
--   * writes that they have paid ("paid", "payment done", "UTR ...", and the usual words in Tamil, Telugu, Kannada, Hindi).
-- Then the caller gets a Team chat message, the lead gets a note, and it is due now and on top of Follow-ups
-- (leads.pay_alert_at) until someone has spoken to the customer, the lead is closed, or it is marked "Not a payment".
-- Lost: only the message and the note, the lead does not go back into Follow-ups. "Do not contact": the same, only when they
-- write that they paid, and only to the managers, so that nobody calls them.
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

-- 1. Does the customer say that they have paid? Not: questions and plans ("when should it be paid", "not paid yet", "sent fees details").
create or replace function public.wa_says_paid(p text) returns boolean language sql immutable as $$
  -- the message, and each of its sentences on its own ("I have paid. How much is to be paid for the hostel?")
  -- first one quick look: without any word about money there is nothing to read (most messages end here)
  with x as (select p s where octet_length(p) > length(p) or p ~* 'pa[iy]|pym|fee|amount|money|cash|rupee|\mrs|utr|txn|transaction|upi|\mref|shot|receipt|challan|phone ?pe|neft|imps|bank|panam|ka+su|dabb|hana|duddu|[0-9][0-9., ]*[0-9]{3}'
             union all
             select m[1] from regexp_matches(p, '[^.!?;\n]+[?]?', 'g') m
              where length(p) <= 300 and p ~ '[.!?;\n]\s*\S' and p ~* '\m(paid|payed|pay|payments?|fees?|amount|money|g ?pay|sent|transferred)\M' and m[1] !~* '^\s*(or|and)\M'
                and p !~* '\m(another|other) (institut[a-z]*|academy|place|course|company)\M|\m(stipend|salary|jobs?)\M'),
  -- usual spellings become "payment", GPay, PhonePe ... too, and an amount (15000, 15,000; not a year, phone number or PIN code) becomes "amount"
       t as (select s, regexp_replace(regexp_replace(regexp_replace(
                      btrim(regexp_replace(regexp_replace(lower(s), '[’''`]', '', 'g'), '[\s_*~.,!?:;()/"“”-]+', ' ', 'g')),
                      '\m(pay?e?m[ae]?n?t|pyment)(s?)\M', 'payment\2', 'g'),
                      '\m(g ?pay|google pay|phone ?pe|phonepay|paytm|neft|imps|net ?banking|bank transfer)( payment)?\M', 'payment', 'g'),
                      '(?<![0-9] )\m((?!(19|20)[0-9]{2}\M)[0-9]{4,5}|[0-9]{1,2} [0-9]{3})( 00)?\M(?! [0-9]{4})', 'amount', 'g') b from x)
  select coalesce(bool_or(length(b) between 4 and 300
     and (b ~ '\m(paid|payed)\M'
       or b ~ '\m(payments?|pay) (process )?(is |was |has |have |been |got |already |successfully )*(done|compl[ei]a?ted|complete|made|sent|suc+es+(ful+y?)?|over|finished|transferred|remitted|cleared|rec[ei]+ved|credited)\M(?! (pan|che|kar|ma+d|a+na\M|na\M))'
       or b ~ '\m(done|made|completed|finished|did|sent|transferred|deposited|remitted|(did|have) you (get|got|rec[ei]+ved?)) (with )?(the |my |our |full |course |training |batch |rs |inr )*(payments?|fees?|amount|money)\M(?! (details?|links?|qr|code|scanner|structure|numbers?|info[a-z]*|include[a-z]*|enquiry))'
       or b ~ '\m(amount|money|cash|fees?|rupees|rs) (is |was |has |have |been |already |successfully )*(sent|transferred|deposited|remitted|credited|debited|rec[ei]+ved)\M(?! (me|us|details?|links?|qr)\M)'
       or b ~ '\m(utr|txn|transaction|upi|ref|reference) ((id|no|num|number|ref|is|my) )*([a-z]{0,6}[0-9]{4,}|amount\M)' or b ~ '\m(txn|transaction) (is |was )?(suc+es+(ful+)?|completed|done)\M'
       or b ~ '\m(confirm|check|verify) (my |our |the )?payment\M(?! (details?|links?|qr|code|modes?|methods?|options?|dates?|procedure|process|page|numbers?|amount|status))'
       or b ~ '\m(screen ?shot|receipt|challan) (is |was )?(sent|shared|attached)\M' or b ~ '\m(sent|shared|attached) (the |my |payment )*(screen ?shot|receipt|challan)\M'
       -- Tamil, Telugu, Hindi and Kannada in English letters: a money word, at most one word between (not "how much", "link", "details"), a finished verb
       or b ~ '\m(payment|pay|panam|kaasu|kasu|cash|amount|fees?|dabbulu|dabbu|paise|paisa|hana|duddu|screen ?shot)( (?!(evlo|evalo|links?|details?|qr|code)\M)\S+)? ((anup+i|kat+i|pan+i)(t+en|y?achu|nen|ten|t+om|t+aen| ?i?ruk+ea?n)|kat+en\M|pot+(u ?t+)?en\M)' or b ~ '\mpayment a+chu\M'
       or b ~ '\m(payment|pay|amount|fees?|dabbulu|dabbu|money)( (?!(entha|enta|links?|details?|qr|code)\M)\S+)? (ches(es)?a+(nu|mu?)?|pamp(in?ch|es)?a+(nu|mu)|vesa+(nu|mu)|kat+(es)?a+nu|a[iy]+(po[iy]+)?ndi)\M'
       or b ~ '\m(payment|pay|amount|fees?|paise|paisa|money)( (?!(kitn[aie]|links?|details?|qr|code)\M)\S+)? ((ka?r|bhej|bhar|da+l|de) ?[dl]i(y?a|ye|e)?\M|ka?r chuk|ho ?(ga?y[ai]|gai|chuk[ai])\M|jama ka?r ?di)' or b ~ '\m(payment|fees?) kiya\M(?! ja)'
       or b ~ '\m(payment|pay|amount|fees?|hana|duddu|money)( (?!(eshtu|yeshtu|estu|links?|details?|qr|code)\M)\S+)? ((ma+di?|ha+ki?)dh?d?h?(ini|ivi|eeni|ene|e)\M|ma+di ?ay?i?thu|kal(uh)?i?sid|kat+id(ini|d?ene)|a+gide\M|a+[iy]+th?u\M)'
       or b ~ '(பணம்|பேமென்ட்|பேமெண்ட்|கட்டணம்|ஃபீஸ்|பீஸ்|ஜிபே).{0,25}((அனுப்பி|கட்டி|செலுத்தி|பண்ணி|செய்து) ?(ட்டே|ட்டோ|விட்டே|விட்டோ|யாச்சு|யுள்ளே|யிருக்கே|இருக்கே|ருக்கே|னேன்|னோம்)|போட்டேன்|போட்டுட்டே|போட்டாச்சு)'
       or b ~ '(డబ్బు|పేమెంట్|ఫీజు|అమౌంట్|జీపే).{0,25}(పంపాను|పంపించాను|కట్టాను|కట్టేశాను|కట్టేసాను|చేశాను|చేసాను|చెల్లించాను|వేశాను|వేసాను|అయింది|అయ్యింది|అయిపోయింది)'
       or b ~ '(पैसे|पैसा|पेमेंट|भुगतान|फीस|रुपये).{0,25}((भेज|कर|भर|डाल) (दि|दी)|हो (गया|गई|गयी|चुक)|कर चुक)' or b ~ '(पेमेंट|भुगतान) किया( है)?( |$)(?!जा)'
       or b ~ '(ಹಣ|ಪೇಮೆಂಟ್|ಪಾವತಿ|ಶುಲ್ಕ|ದುಡ್ಡು|ಫೀಸ್).{0,25}((ಕಳುಹಿಸಿ|ಕಳಿಸಿ|ಮಾಡಿ|ಕಟ್ಟಿ|ಹಾಕಿ|ಪಾವತಿಸಿ)(ದ್ದ|ದೆ( |$))|ಆಗಿದೆ|ಆಯಿತು|ಆಯ್ತು)')
     -- not yet, only later, or a question
     and b !~ '\m(not|never|didnt|didn t|havent|haven t|hasnt|cant|cannot|dont|wont|unable to|yet to) (yet |been |have |able to |i |we )*(paid|payed|pay|done|made|make|completed?|sent|send|transferred|did)\M'
     and b !~ '\m(be|get|getting|gets|once|unless|until|till|if|is it|is this|are these|free or|how|whom|how much|should|shall|can|could|will|want to|need to|have to) (i |we |you |to |have |has |be |a |the |already )*(paid|payed)\M'
     and b !~ '\mis (the |this |that |your |it |these |any )([^ ]+ ){0,2}(paid|payed)\M'
     and b !~ '\m(once|after|unless|until|till|if|when|before|how|where|can|could|shall|should|will) ([^ ]+ ){0,3}(payments?|pay|fees?|amount|money) (is |was |gets? |be |has |been )*(done|made|completed?|sent|success(ful)?|over|finished)\M'
     and b !~ '\m(once|after|before|when|if) (i |we |you |the )*(done|made|completed|finished|did)\M'
     -- unless the message says it itself: "please sent payment details" (= send), "when payment received"; but not "Paid. Please sent the address"
     and (b ~ '\m(paid|payed|payments? (is |was )?(done|made|completed)|(done|made|completed) (the |my )?payment)\M' or b !~ '\m(pls|plz|please|kindly) (me |us )?sent\M'
          and b !~ '\m(once|after|unless|until|till|if|when|before|how|where|can|could|shall|should|will) ([^ ]+ ){0,3}(payments?|pay|fees?|amount|money) (is |was |gets? |be |has |been )*received\M')
     and b !~ '\m(to|after|where|before) (paid|payed)\M' and b !~ '\m(once|after|before|when|if|how much|how many) (the )?(fees?|amount|money|people|persons|students|members) (is |are |have )?(paid|payed)\M'
     and b !~ '\m(this|course|training|class|program(me)?) is (a |fully )?paid\M'
     -- these ask about the payment only before it or directly after it ("to whom payment made", "paid amount refundable"), not "I have paid. Whom should I contact?"
     and s !~* '\m(whom|which|refund[a-z]*|stipend|salary|scholarship)\M[^.,;!?\n]*\m(paid|payed|payments?|g ?pay|made|done|sent|transferred)\M'
     and s !~* '\m(paid|payed|made|done|completed|sent|transferred) +((the +)?(fees?|amount|money) +)?((is|are|will|be) +)*((to|in|on|by|for|through) +(whom|which)|online or offline|refund[a-z]*|stipend|salary|scholarship|include[sd]?)\M'
     and b !~ '\m(another|other) (institut[a-z]*|academy|place|course|company)\M'
     and b !~ '^(is|are) (the )?(payments?|fees?) (done|made|sent) (online|through|via|by|in)\M' and b !~ '^(is|are) there\M'
     and b !~ '\m(free|unpaid)( (ah?|aa|or|r|na|illa|leka|hai|ya|one|iruka|course|training|class|batch))* paid\M'   -- "free or paid?" in every order
     and b !~ '(\mpaid (a+h|aa+|or not)\M|\mpaid a$|(?<!\m(i|we|have|already) )\mpaid na\M)' and b !~ '\mpaid( (or|r|illa|leka|hai|ya|one))* (free|unpaid|kya)\M' and s !~* '^\s*paid\s*\?'
     and b !~ '\mpaid (courses?|class(es)?|trainings?|program(me)?s?|or free|services?|followers?|promotions?|ads?|advert[a-z]*|members?[a-z]*|jobs?|intern[a-z]*|work|leave|partners?[a-z]*|collab[a-z]*|reviews?)\M(?! ([^ ]+ )?(fees?|amount|money|charges))'
     and b !~ '\m(followers|social media|seo|google reviews?)\M' and (b !~ '\minstagram\M' or b ~ '\m(i|we)( have| already)* paid\M')), false)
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
  if not paid and pic is null then return new; end if;
  if new.created_at < now() - interval '1 day' then return new; end if;                               -- old chats that are being copied in

  select coalesce(data->'payAlert', '{}'::jsonb), nullif(data->'speedToLead'->>'sender', '')::uuid into cfg, snd from public.settings where id = 1;
  if coalesce((cfg->>'enabled')::boolean, true) = false then return new; end if;
  select * into l from public.leads where id = new.lead_id for no key update;   -- several pictures at the same moment: one after another ("for update" would block the other message being saved)
  if not found or l.stage = 'won' or (l.dnd and not paid) then return new; end if;
  -- a picture with a link or a long text is a forwarded advert, unless we wait for the payment or the text is about it
  if not paid and l.stage <> 'negotiation' and (cap ~* 'https?://' or length(cap) > 60)
     and cap !~* '\m(payment|paid|screen ?shot|receipt|g ?pay|phone ?pe|upi|utr)\M' then return new; end if;
  if not paid and l.stage not in ('interested', 'negotiation') and not exists (
       select 1 from public.wa_messages o
        where o.lead_id = l.id and o.direction = 'out' and o.created_at > now() - interval '30 days' and coalesce(o.status, '') <> 'failed'
          and (o.template_name ~* '(payment|gaa_seat|batch_announce)' or o.body ~* '(payment (qr|code|link)|cftichennai\.in|-(payment|poster|pamphlet)[-a-z0-9]*\.(png|jpe?g))')) then
    return new;
  end if;
  -- already told, and nobody has looked yet. The screenshot that follows on a text is told once more, but not within ten minutes
  if (l.pay_alert_at is not null or l.stage = 'lost' or coalesce(l.dnd, false))
     and exists (select 1 from public.activities a
                  where a.lead_id = l.id and a.data ? 'pay_alert' and a.created_at > now() - interval '6 hours'
                    and (pic is null or a.data->>'pay_alert' = 'file' or a.created_at > now() - interval '10 minutes')) then
    -- no second message for this picture, but a call before it does not count as "checked"
    if pic is not null and l.pay_alert_at is not null then update public.leads set pay_alert_at = now() where id = l.id; end if;
    return new;
  end if;

  cap := left(regexp_replace(cap, '\s+', ' ', 'g'), 80);
  what := case when pic is null then 'wrote “' || cap || '”' when paid then 'sent ' || pic || ' and wrote “' || cap || '”' else 'sent ' || pic end || ' on WhatsApp';
  if l.stage <> 'lost' and not coalesce(l.dnd, false) then
    update public.leads set pay_alert_at = now(), next_follow_up_at = now() where id = l.id
    returning assigned_to into l.assigned_to;   -- it may just have gone to someone else, when its caller has left the team
  end if;
  insert into public.activities(lead_id, kind, text, data)
  values (l.id, 'note', 'May have paid: ' || what || '. Check the payment, then mark Converted.', jsonb_build_object('pay_alert', case when pic is null then 'text' else 'file' end));

  -- to the caller; to the managers when the lead has no caller (or it is the login these messages are sent from)
  snd := coalesce(snd, (select id from public.profiles where role = 'admin' and active order by created_at limit 1));
  own := (select id from public.profiles where id = l.assigned_to and active and id <> snd and not coalesce(l.dnd, false));
  msg := '💰 May have paid: ' || coalesce(nullif(btrim(l.name), ''), l.phone) || case when l.dnd then ' (Do not contact)' when l.stage = 'lost' then ' (marked Lost)' else '' end || E'\n' ||
         'They ' || what || '. ' || case when l.dnd then 'They asked us not to contact them: please do not call or write to them, only check whether the fee has arrived.'
         else 'Please open the chat and check it now.' || E'\n' ||
         '• Paid with the GPay scanner: ' || case when pic is null then 'ask them for the payment screenshot if it is not in the chat.'
                                                  else 'it should be the payment screenshot. If it is not, ask them for it.' end || E'\n' ||
         '• Paid on the CFTI website: ask the admin, the details come by mail.' || E'\n' ||
         'If the fee is paid, mark the lead Converted.' end;
  insert into public.team_messages(channel, sender_id, body, lead_id)
  select public.team_dm(snd, p.id), snd, msg, l.id from public.profiles p
   where p.active and p.id <> snd and (p.id = own or (own is null and p.role in ('admin', 'manager')));
  return new;
exception when others then raise warning 'wa_payment_alert: %', sqlerrm; return new;   -- the customer's message is always saved
end $$;
revoke execute on function public.wa_payment_alert() from anon, authenticated, public;
create or replace trigger wa_payment_alert after insert on public.wa_messages for each row
  when (new.direction = 'in' and new.lead_id is not null) execute function public.wa_payment_alert();

-- 3. Checked: the lead is closed, or someone has spoken to the customer since (a call that was answered and ended after the
--    alert, with the next step planned). After a call that was not answered the mark stays, and also when
--    the AI or a rule moves the follow-up. The website clears it too: "Not a payment", or a follow-up on a later day.
create or replace function public.leads_pay_alert_done() returns trigger
language plpgsql set search_path = public as $$
declare called boolean;
begin
  if new.pay_alert_at is distinct from old.pay_alert_at then   -- set or cleared on purpose
    -- "Not a payment": the day planned with the last call counts again (the alert, or the rule below, had put it aside), unless
    -- something else has set the date since: a missed call, YES / PAY / CALL, a new enquiry, or somebody by hand
    if new.pay_alert_at is null and new.next_follow_up_at = old.next_follow_up_at and old.next_follow_up_at <= now() then
      new.next_follow_up_at := coalesce((
        select case when c.follow_up_at > now() and not exists (
                      select 1 from public.activities a where a.lead_id = new.id and a.created_at > c.started_at
                         and (a.kind = 'enquiry' or a.text ~ '^(Follow-up |WhatsApp reply|Lead called)')) then c.follow_up_at end
          from public.calls c where c.lead_id = new.id and c.outcome is not null order by c.started_at desc limit 1), new.next_follow_up_at);
    end if;
    return new;
  end if;
  if new.stage in ('won', 'lost') or coalesce(new.dnd, false) or coalesce(new.contact_only, false) then new.pay_alert_at := null; return new; end if;
  if new.next_follow_up_at is not distinct from old.next_follow_up_at or new.next_follow_up_at <= now() + interval '1 minute' then return new; end if;
  -- the last call: by a person (the AI cannot check a payment), and it ended after the alert?
  select c.source <> 'ai' and c.started_at + make_interval(secs => coalesce(c.duration, 0)) > old.pay_alert_at into called
    from public.calls c where c.lead_id = new.id order by c.started_at desc limit 1;
  if called then
    -- answered, and it is the outcome of a call after the alert, not of an earlier one that was only saved now
    if coalesce((public.dispo(new.last_outcome)->>'connected')::boolean, false)
       and exists (select 1 from public.calls c where c.lead_id = new.id and c.source <> 'ai' and (c.connected or c.outcome = new.last_outcome)
                      and c.started_at + make_interval(secs => coalesce(c.duration, 0)) > old.pay_alert_at) then new.pay_alert_at := null; end if;
  elsif pg_trigger_depth() > 1 then   -- the AI, the outcome of an older call or a rule moved it, not a person: due until somebody has looked
    new.next_follow_up_at := old.next_follow_up_at;
  end if;
  return new;
end $$;
-- the first version of this rule (conversion-boost.sql until December 2026): it missed customers in Follow-up and sent the payment code to people who had just paid
drop trigger if exists wa_payment_proof on public.wa_messages;
drop function if exists public.wa_payment_proof();

create or replace trigger leads_zz_pay_alert before update on public.leads for each row
  when (old.pay_alert_at is not null) execute function public.leads_pay_alert_done();

notify pgrst, 'reload schema';
