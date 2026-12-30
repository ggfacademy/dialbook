// Dialbook Pro – "whatsapp-webhook" edge function
// Receives incoming WhatsApp messages and delivery updates from every connected number.
// Turn OFF "Verify JWT" for this function. Each number has its own address:
//   https://<project>.supabase.co/functions/v1/whatsapp-webhook?a=<number id>&t=<token>
// (The CRM shows the exact address in Settings → WhatsApp.)
//
// Understands: Meta WhatsApp Cloud API, Twilio, the Evolution API gateway (own WhatsApp by QR),
// Interakt (detected from its payload), and any other provider for which you set the "incoming message" field paths.
//
// Outside office hours a customer's message can be answered by the AI assistant (the "support-agent" function)
// instead of the away message: see agentReply below. Messages that answer or trigger an automatic question
// (which city, batch dates, fee) and pictures or files still get the away message, as before.
//
// Interakt switches this address off after 5 failures in 10 minutes (any answer but 200, or none within 3 seconds),
// never repeats an event, and somebody has to switch it on again by hand. So the answer goes out after ANSWER_MS at the
// latest, even while the work is still going on; and while the database can't be reached (a restart, an overload) the
// event waits in a list and is stored as soon as the database is back. See "The entrance" below.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// Every request to the database ends after 20 seconds: during a restart it would otherwise hang
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { global: { fetch: (u: any, o: any) => fetch(u, { ...o, signal: o?.signal || AbortSignal.timeout(20_000) }) } });
const ok = (msg = "ok") => new Response(JSON.stringify({ ok: true, msg }), { headers: { "Content-Type": "application/json" } });
type Obj = Record<string, any>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Work that goes on after the answer: the function is not ended before it is done. */
const keepAlive = (p: Promise<unknown>) => (globalThis as Obj).EdgeRuntime?.waitUntil?.(p);

/** Calls another function. Counted, because the platform allows one request to start only 30 such calls in a minute. */
const calls: number[] = [];
const callFn = (name: string, init: RequestInit) => { calls.push(Date.now()); return fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/${name}`, init); };
/** The automatic answers to everything that waited during an absence of the database: four customers at a time, and only
 *  while there is room for the two calls that each of them takes. */
let answering = 0;
async function answerLater(answer: () => Promise<void>) {
  while (answering > 3 || calls.filter((t) => t > Date.now() - 60_000).length + 2 * answering > 27) await sleep(1000);
  answering++;
  try { await answer(); } finally { answering--; }
}

/** The database did not answer (restart, overload): worth trying again, unlike a refusal such as "duplicate". */
class Away extends Error {}
/** The data of an answer. A real refusal comes from the database itself, with its own code and a 4xx status; anything
 *  else (no answer, 5xx, a page of the gateway in front, 405 = read-only) means that it is away. */
type Answer<T> = { data: T; error: { code?: string } | null; status?: number };
const isRefusal = (r: Answer<unknown>) => !!r.error?.code && r.status! >= 400 && r.status! < 500 && ![405, 408, 429].includes(r.status!);
function need<T>(r: Answer<T>): T {
  if (r.error && !isRefusal(r)) throw new Away(String(r.status || "no answer"));
  return r.data;
}

/** Does every part of an event, also when one of them fails; the event then counts as failed and is tried again. */
async function each<T>(items: T[], f: (x: T) => Promise<unknown>) {
  let away: Away | null = null;
  for (const x of items) try { await f(x); } catch (e) { if (!(e instanceof Away)) throw e; away = e; }
  if (away) throw away;
}

const pkey = (p: string) => String(p || "").replace(/\D/g, "").slice(-10);
function pick(o: unknown, path: string): unknown {
  if (!path) return undefined;
  return path.split(".").reduce((a: any, k) => (a == null ? undefined : a[/^\d+$/.test(k) ? Number(k) : k]), o);
}
async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Incoming = { phone: string; body: string; id: string; at?: string; name?: string; media?: string; url?: string; fromMe?: boolean; hint?: string; ad?: AdClick | null };
type AdClick = { ctwa_clid: string; ad_id: string };

/** The first value of a key anywhere in a payload (e.g. ctwa_clid inside referral / meta data). */
function findDeep(o: unknown, key: string, depth = 0): string {
  if (!o || typeof o !== "object" || depth > 6) return "";
  for (const [k, v] of Object.entries(o as Obj)) {
    if (k === key && (typeof v === "string" || typeof v === "number") && String(v).trim()) return String(v).trim();
    if (v && typeof v === "object") { const f = findDeep(v, key, depth + 1); if (f) return f; }
  }
  return "";
}
/** Meta's click ID for a chat that started from a click-to-WhatsApp ad, and the ad's ID. */
export function adClick(o: unknown): AdClick | null {
  const clid = findDeep(o, "ctwa_clid");
  if (!clid) return null;
  const sid = findDeep(o, "source_id");
  return { ctwa_clid: clid.slice(0, 500), ad_id: /^\d+$/.test(sid) ? sid : "" };
}

/** Ad details a provider sends with a message from a click-to-WhatsApp ad (referral, ad id/name, headline…). */
export function adHints(o: unknown, path = "", out: string[] = [], depth = 0): string[] {
  if (!o || typeof o !== "object" || depth > 6 || out.length > 20) return out;
  for (const [k, v] of Object.entries(o as Obj)) {
    const p = path + "." + k;
    if (v && typeof v === "object") adHints(v, p, out, depth + 1);
    else if ((typeof v === "string" || typeof v === "number") && String(v).trim() &&
      /referral|ctwa|headline|source_url|source_id|source_type|ad_id|ad_name|adset|campaign|utm/i.test(p)) out.push(`${k}: ${String(v).slice(0, 200)}`);
  }
  return out;
}

/** Puts a lead without a campaign into the campaign whose WhatsApp keywords appear in the message or its ad details. */
async function campaignByKeywords(lead: Obj, text: string) {
  if (!lead || lead.campaign_id || !text.trim()) return;
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  const map = (st?.data?.waKeywords || {}) as Record<string, string>;
  const t = text.toLowerCase();
  // Every program whose keywords appear, scored by how many of its keywords appear: "solar class in Trichy" → Solar
  // (solar + trichy) over Gold Appraisal Trichy (trichy). A tie ("Trichy" alone) links nothing, so the city question asks.
  const hits: { cid: string; kw: string; n: number }[] = [];
  for (const [cid, list] of Object.entries(map)) {
    const kws = String(list || "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3 && t.includes(x));
    if (kws.length) hits.push({ cid, kw: kws.sort((a, b) => b.length - a.length)[0], n: new Set(kws).size });
  }
  hits.sort((a, b) => b.n - a.n);
  for (const [i, h] of hits.entries()) {
    if (i > 0 && h.n < hits[0].n) break;
    if (hits.filter((x) => x.n === h.n).length > 1) return;   // two programs match equally well: let the city question ask
    const cid = h.cid, kw = h.kw;
    const { data: c } = await admin.from("campaigns").select("id,name,active").eq("id", cid).maybeSingle();
    if (!c || c.active === false) continue;
    await admin.from("leads").update({ campaign_id: c.id }).eq("id", lead.id).is("campaign_id", null);
    await admin.from("activities").insert({ lead_id: lead.id, kind: "note", text: `Added to campaign ${c.name} (WhatsApp keyword “${kw}”)` });
    lead.campaign_id = c.id;
    return;
  }
}

/** The reply to "Which city's training would you like to join?" (whatsapp function, ask_program): "2", "2️⃣",
 *  "Hyderabad" or the city in their own script sets the program, and that program's welcome messages follow. */
export function pickProgramReply(text: string, opts: Obj[]): Obj | null {
  const t = String(text || "").toLowerCase().trim();
  if (!t || !Array.isArray(opts) || !opts.length) return null;
  const num = t.match(/^\s*(\d{1,2})(?!\d)/);
  if (num) { const o = opts.find((x) => Number(x.n) === Number(num[1])); if (o) return o; }
  // the option with the most of its words in the reply ("Trichy solar" → Solar, not Gold Appraisal Trichy); a tie picks none
  const scored = opts.map((o) => ({ o, n: new Set((o.words || []).filter((w: string) => w && t.includes(String(w).toLowerCase()))).size }))
    .filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  return scored.length && !(scored[1] && scored[1].n === scored[0].n) ? scored[0].o : null;
}
async function programFromReply(lead: Obj, text: string): Promise<boolean> {
  if (!lead || lead.campaign_id || !String(text || "").trim()) return false;
  const { data: a } = await admin.from("activities").select("data,created_at").eq("lead_id", lead.id).not("data->ask_program", "is", null)
    .order("created_at", { ascending: false }).limit(1);
  if (!a?.length || Date.now() - Date.parse(a[0].created_at) > 7 * 864e5) return false;   // asked more than a week ago: a number now means something else
  const hit = pickProgramReply(text, a[0].data?.ask_program);
  if (!hit) return false;
  const { data: c } = await admin.from("campaigns").select("id,name,active,language").eq("id", hit.id).maybeSingle();
  if (!c || c.active === false) return false;
  const { data: cur } = await admin.from("leads").select("language").eq("id", lead.id).maybeSingle();
  const patch: Obj = { campaign_id: c.id };
  if (!cur?.language && c.language) patch.language = c.language;
  const { data: upd } = await admin.from("leads").update(patch).eq("id", lead.id).is("campaign_id", null).select("id");
  if (!upd?.length) return false;
  await admin.from("activities").insert({ lead_id: lead.id, kind: "note", text: `Program set from their WhatsApp reply “${String(text).trim().slice(0, 40)}”: ${c.name}` });
  lead.campaign_id = c.id;
  return true;
}

/** Answers to the dates and fee questions (whatsapp function, ask_screen). Step "dates": yes | next | no;
 *  step "fee": yes | discuss | no. "1", "1️⃣", "Yes", "next batch", "illa"… Longer messages are questions, not answers. */
export function pickScreenReply(text: string, step: string): string | null {
  const raw = String(text || "").trim();
  if (!raw || raw.length > 40 || (step !== "dates" && step !== "fee")) return null;
  const vals = step === "fee" ? ["yes", "discuss", "no"] : ["yes", "next", "no"];
  const num = raw.match(/^([1-3])(?!\d)/);
  if (num) return vals[Number(num[1]) - 1];
  const t = raw.toLowerCase().replace(/[^\p{L}\p{M}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (step === "dates" && /\b(next|later|another|agla|agle|adutha|aduttha|tarvatha|tarvata|mundina)\b/.test(t)) return "next";
  if (step === "fee" && /\b(discuss|talk|call|negotia\w*|discount|reduce|less|kam|concession|emi|instal\w*)\b/.test(t)) return "discuss";
  if (/\b(no problem|no issue|no issues)\b/.test(t)) return "yes";
  if (/^(no|nope|not|nahi|nahin|nai|illa|illai|ledu|ledhu|kaadu|beda|cant|can't|cannot|costly|expensive|too much|too high)\b/.test(t) ||
      /^(இல்லை|வேண்டாம்|లేదు|వద్దు|ಇಲ್ಲ|ಬೇಡ|नहीं|नही)/.test(t)) return "no";
  if (/^(yes|yeah|yep|ya|yaa|s|ok|okay|k|sure|fine|done|haan|han|ha|haa|ji|ama|aama|aamaa|avunu|avnu|sare|houdu|hodu|sari)\b/.test(t) ||
      /^(ஆம்|ஆமா|சரி|అవును|సరే|ಹೌದು|ಸರಿ|हाँ|हां|हा|ठीक)/.test(t)) return "yes";
  return null;
}
/** A dates or fee question that is still waiting for this chat's answer (asked in the last 3 days). */
async function screenPending(lead: Obj): Promise<string | null> {
  if (!lead?.campaign_id) return null;
  const a = need(await admin.from("activities").select("data,created_at").eq("lead_id", lead.id).not("data->ask_screen", "is", null)
    .order("created_at", { ascending: false }).limit(1));
  if (!a?.length || Date.now() - Date.parse(a[0].created_at) > 3 * 864e5) return null;
  const step = String(a[0].data?.ask_screen?.step || "");
  if (step !== "dates" && step !== "fee") return null;
  const l = need(await admin.from("leads").select("screen_dates,screen_fee").eq("id", lead.id).maybeSingle());
  if (!l || (step === "dates" ? l.screen_dates : l.screen_fee)) return null;
  return step;
}
const SCREEN_LABEL: Obj = { dates: { yes: "Yes", next: "Next batch", no: "No" }, fee: { yes: "Yes", discuss: "Wants to discuss", no: "No" } };
/** Saves an answer as the lead's screening answer (like a Facebook form's), with the priority it gives for calling:
 *  any "No" → Cold, Yes + Yes → Hot (and due for a call now), otherwise Warm. "Next batch" also tags the lead. */
async function saveScreenAnswer(lead: Obj, step: string, value: string, text: string) {
  const { data: l } = await admin.from("leads").select("screen_dates,screen_fee,tags,stage").eq("id", lead.id).maybeSingle();
  if (!l || ["won", "lost"].includes(l.stage)) return;
  const patch: Obj = step === "dates" ? { screen_dates: value } : { screen_fee: value };
  const dates = step === "dates" ? value : l.screen_dates, fee = step === "fee" ? value : l.screen_fee;
  if (dates === "no" || fee === "no") patch.priority = "cold";
  else if (dates && fee) {
    patch.priority = dates !== "next" && fee === "yes" ? "hot" : "warm";
    if (patch.priority === "hot") patch.next_follow_up_at = new Date().toISOString();
  }
  if (step === "dates" && value === "next") patch.tags = [...new Set([...(l.tags || []), "Next batch"])];
  await admin.from("leads").update(patch).eq("id", lead.id);
  await admin.from("activities").insert({ lead_id: lead.id, kind: "note",
    text: `WhatsApp answer “${String(text).trim().slice(0, 30)}”: ${step === "dates" ? "can attend the batch dates" : "fee OK"}? ${SCREEN_LABEL[step][value]}` +
      (patch.priority ? ` → ${patch.priority[0].toUpperCase()}${patch.priority.slice(1)}` : "") });
}

/** The next dates / fee question, or the thank-you (the "whatsapp" function decides and sends it). */
async function askScreen(acc: Obj, lead: Obj) {
  const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  if (!tk?.value?.token) { console.error("ask_screen: no scheduler token (nurture.sql)"); return; }
  const r = await callFn("whatsapp", {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
    body: JSON.stringify({ action: "ask_screen", lead_id: lead.id, account_id: acc.id }),
  });
  const j = await r.json().catch(() => ({}));
  console.log("ask_screen:", j?.sent ? `sent ${j.step}` : j?.skipped || j?.error || "not sent");
}

/** "Where do you live?" (whatsapp function, ask_place or the screening step "place") was asked in the last 3 days and the
 *  lead still has no City or State: this message may be the answer. */
async function placePending(lead: Obj): Promise<boolean> {
  const a = need(await admin.from("activities").select("created_at").eq("lead_id", lead.id).not("data->ask_place", "is", null)
    .order("created_at", { ascending: false }).limit(1));
  if (!a?.length || Date.now() - Date.parse(a[0].created_at) > 3 * 864e5) return false;
  const l = need(await admin.from("leads").select("city,state").eq("id", lead.id).maybeSingle());
  return !!l && !String(l.state || "").trim() && !String(l.city || "").trim();
}
/** Reads a reply like "Madurai", "Guntur, AP" or "I am from Hosur" into the lead's City / State (supabase/city-state.sql).
 *  Null when the message isn't a place ("ok", a question…): it is then handled like any other message. */
async function savePlaceAnswer(lead: Obj, text: string): Promise<Obj | null> {
  const r = await admin.rpc("lead_place_answer", { p_lead: lead.id, p_text: text }), place = need(r);
  if (r.error) { console.error("place answer", r.error.message); return null; }
  return place || null;
}
/** A lead with no State yet, never asked: about 40 seconds from now (after the AI assistant's answer) the "whatsapp"
 *  function asks once where they live. It checks everything again before sending. */
async function schedulePlace(acc: Obj, lead: Obj) {
  const { data: l } = await admin.from("leads").select("state,contact_only,dnd,stage").eq("id", lead.id).maybeSingle();
  if (!l || String(l.state || "").trim() || l.contact_only || l.dnd || ["won", "lost"].includes(l.stage)) return;
  const { count } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_place", "is", null);
  if (count) return;
  const er = (globalThis as Obj).EdgeRuntime;
  if (!er?.waitUntil) return;
  er.waitUntil((async () => {
    await new Promise((r) => setTimeout(r, 40_000));
    const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
    if (!tk?.value?.token) { console.error("ask_place: no scheduler token (nurture.sql)"); return; }
    const r = await callFn("whatsapp", {
      method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
      body: JSON.stringify({ action: "ask_place", lead_id: lead.id, account_id: acc.id }),
    });
    const j = await r.json().catch(() => ({}));
    console.log("ask_place:", j?.sent ? "sent" : j?.skipped || j?.error || "not sent");
  })().catch((e) => console.error("ask_place", e)));
}

/** Still no program after the ad and keywords: ask once which city's training they want (the "whatsapp" function sends it).
 *  True when the question was sent. */
async function askProgram(acc: Obj, lead: Obj): Promise<boolean> {
  if (!lead || lead.campaign_id) return false;
  const { count } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_program", "is", null);
  if (count) return false;
  const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  if (!tk?.value?.token) { console.error("ask_program: no scheduler token (nurture.sql)"); return false; }
  const r = await callFn("whatsapp", {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
    body: JSON.stringify({ action: "ask_program", lead_id: lead.id, account_id: acc.id }),
  });
  const j = await r.json().catch(() => ({}));
  console.log("ask_program:", j?.sent ? "sent" : j?.skipped || j?.error || "not sent");
  return j?.sent === true;
}

/** Finds the lead for a phone number, or creates one when that is allowed. */
async function leadFor(acc: Obj, phone: string, name: string | undefined, createIfMissing: boolean): Promise<Obj | null> {
  const k = pkey(phone);
  if (k.length < 6) return null;
  const data = need(await admin.from("leads").select("id,name,assigned_to,campaign_id").eq("phone_key", k).order("updated_at", { ascending: false }).limit(1));
  if (data && data.length) return data[0];
  if (!createIfMissing) return null;
  const st = need(await admin.from("settings").select("data:settings_lite").eq("id", 1).single());
  if (st?.data?.autoCreateIncoming === false) return null;
  // Source shows where the enquiry came from: "Interakt" for an Interakt number, otherwise "WhatsApp"
  const source = /interakt/i.test(String(acc.name || "") + JSON.stringify(acc.config || {})) ? "Interakt" : "WhatsApp";
  const made = await admin.from("leads").insert({
    name: name || `WhatsApp ${k.slice(-4)}`, phone: "+" + String(phone).replace(/\D/g, ""), source,
    assigned_to: acc.provider === "qr" ? acc.owner_id : null, created_by: acc.owner_id || null,
  }).select("id,name,assigned_to,campaign_id").single();
  const l = need(made), error = made.error;
  if (!l) {
    // One lead per number (supabase/no-duplicates.sql): a second message from a new number, arriving at the
    // same moment, finds the lead the first one has just created instead of making another.
    const again = need(await admin.from("leads").select("id,name,assigned_to,campaign_id").eq("phone_key", k).order("updated_at", { ascending: false }).limit(1));
    if (again && again.length) return again[0];
    if (error) console.error(error.message);
    return null;
  }
  await admin.from("activities").insert({ lead_id: l.id, kind: "created", text: `${source} message` });
  return l;
}

async function storeIncoming(acc: Obj, m: Incoming) {
  // Personal WhatsApp (QR): only chats with existing leads are stored, never personal chats.
  const ev = acc.event as Kept, nr = acc.nr = (acc.nr || 0) + 1;
  const mid = m.id || `${ev.key}-${nr}`;   // a provider without message ids: the event's own key and place in the event
  const lead = await leadFor(acc, m.phone, m.name, acc.provider !== "qr" && !m.fromMe);
  if (!lead) return;
  const memo = (ev.memo ??= {})[mid] ??= {};   // what an earlier try of this event already did
  // A question that gets no answer: nothing is stored yet, so the event is tried again. But the message itself matters
  // more: after three failed tries it is stored without knowing whether it answers one of our questions
  const orAgain = (e: unknown) => { if (e instanceof Away && (ev.bad || 0) < 3) throw e; return null; };
  // An answer to the automatic dates / fee question: marked, so it doesn't stop the welcome messages or count as a button tap
  let screen: { step: string; value: string } | null = null;
  if (!m.fromMe && acc.provider !== "qr") {
    const step = await screenPending(lead).catch(orAgain);
    const value = step ? pickScreenReply(m.body || "", step) : null;
    if (step && value) screen = { step, value };
  }
  // An answer to "where do you live?": saved to City / State
  let place = !!memo.place;
  if (!place && !screen && !m.fromMe && acc.provider !== "qr" && !m.media) {
    if (await placePending(lead).catch(orAgain)) { memo.tried = true; memo.place = place = !!await savePlaceAnswer(lead, m.body || "").catch(orAgain); }
    else if (memo.tried) memo.place = place = true;   // an earlier try did save it, only the answer got lost
  }
  const row: Obj = {
    account_id: acc.id, lead_id: lead.id, phone_key: pkey(m.phone),
    direction: m.fromMe ? "out" : "in", sender_id: m.fromMe ? acc.owner_id : null,
    body: m.body || "", media_type: m.media || null, ...(m.url ? { media_url: m.url } : {}), status: m.fromMe ? "sent" : "received",
    provider_id: mid, created_at: m.at || new Date(ev.at).toISOString(), auto_answer: !!screen || place,
  };
  const put = await admin.from("wa_messages").insert(row).select("id").single();
  if (put.error && !isRefusal(put)) memo.sent = true;   // it may be saved all the same, only the answer got lost
  let saved = need(put), error = put.error;   // from here on the message is safe; tried again, it would only be a "duplicate"
  if (error && memo.sent && !ev.copies) {   // the duplicate is our own first try: go on with the automatic answers
    const own = need(await admin.from("wa_messages").select("id").eq("account_id", acc.id).eq("provider_id", mid).limit(1));
    if (own?.length) { saved = own[0]; error = null; }
  }
  memo.sent = false;
  if (error && !String(error.message).includes("duplicate")) console.error(error.message);
  if (!error) await admin.from("leads").update({ updated_at: new Date().toISOString() }).eq("id", lead.id);
  if (!error && !m.fromMe) {
    // Meta's click ID from a WhatsApp ad: kept with the lead so its later stages can be reported to Meta
    if (m.ad) await admin.rpc("wa_ctwa_save", { p_lead: lead.id, p_clid: m.ad.ctwa_clid, p_ad: m.ad.ad_id, p_at: m.at || new Date().toISOString() })
      .then(({ error: e }) => { if (e) console.error("wa_ctwa_save", e.message); });
    if (m.hint && !lead.campaign_id) await admin.from("activities").insert({ lead_id: lead.id, kind: "note", text: `Came from an ad · ${m.hint.slice(0, 500)}` });
    // An automatic question was answered or asked: the away message as before, never the AI assistant
    let automated = !!screen || place;
    if (screen) {
      await saveScreenAnswer(lead, screen.step, screen.value, m.body || "").catch((e) => console.error("screen answer", e));
      await askScreen(acc, lead).catch((e) => console.error("ask_screen", e));
    }
    if (place) await askScreen(acc, lead).catch((e) => console.error("ask_screen", e));   // the thank-you, in the screening flow
    if (acc.provider !== "qr" && await programFromReply(lead, m.body || "").catch((e) => { console.error("program reply", e); return false; })) {
      automated = true;
      await askScreen(acc, lead).catch((e) => console.error("ask_screen", e));
    }
    await campaignByKeywords(lead, `${m.body || ""} ${m.hint || ""}`).catch((e) => console.error("keywords", e));
    if (acc.provider !== "qr" && await askProgram(acc, lead).catch((e) => { console.error("ask_program", e); return false; })) automated = true;
    if (acc.provider === "qr") return;
    const answer = async () => {
      const agent = !automated && !m.media && saved?.id
        ? await agentReply(acc, lead.id, saved.id).catch((e) => { console.error("agent", e); return false; })
        : false;
      if (!agent) await awayReply(acc, lead.id).catch((e) => console.error("away", e));
      if (!automated && !ev.late) await schedulePlace(acc, lead).catch((e) => console.error("ask_place", e));
    };
    if (!ev.late) return await answer();
    // After an absence of the database everything a customer wrote is stored at the same moment: only the newest message
    // is answered, or the away message would go out twice. So wait a little, and longer while more of this customer waits here
    keepAlive((async () => {
      await sleep(8000);
      for (let i = 0; i < 10 && [...open.values()].some((o) => o.ev !== ev && o.ev.raw.includes(pkey(m.phone))); i++) await sleep(4000);
      const { data } = await admin.from("wa_messages").select("id").eq("lead_id", lead.id).eq("direction", "in")
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1);
      if (data?.length && data[0].id !== saved?.id) return;
      await answerLater(answer);
    })().catch((e) => console.error("late answer", e)));
  }
}

/** The AI assistant ("support-agent" function) decides at once whether it answers this message: its settings
 *  (support_agent_config: whatsapp_mode off | test | on), office hours, and whether the team is replying. When it
 *  answers, it does so a few seconds later, and no away message is sent. If it can't be reached: the away message. */
async function agentReply(acc: Obj, leadId: string, messageId: string): Promise<boolean> {
  const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  if (!tk?.value?.token) return false;
  const r = await callFn("support-agent", {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
    body: JSON.stringify({ action: "whatsapp", lead_id: leadId, account_id: acc.id, message_id: messageId }),
    signal: AbortSignal.timeout(10_000),
  });
  const j = await r.json().catch(() => ({}));
  console.log("agent:", j?.handled ? "answering" : j?.skipped || j?.error || `status ${r.status}`);
  return j?.handled === true;
}

/** Settings → WhatsApp → Away message: when it is on, the "whatsapp" function decides (office hours, holidays,
 *  at most once in 12 hours) and sends it. Only called for company numbers, never for personal (QR) ones. */
async function awayReply(acc: Obj, leadId: string) {
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  if (!st?.data?.away?.on) return;
  const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  if (!tk?.value?.token) { console.error("away: no scheduler token (nurture.sql)"); return; }
  const r = await callFn("whatsapp", {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
    body: JSON.stringify({ action: "away_reply", lead_id: leadId, account_id: acc.id }),
  });
  const j = await r.json().catch(() => ({}));
  if (j?.sent !== undefined || j?.error) console.log("away:", j.sent ? `sent (${j.why})` : j.error || "not sent");
}

async function storeStatus(acc: Obj, providerId: string, status: string, err?: string) {
  if (!providerId) return;
  const rank: Record<string, number> = { failed: 9, read: 4, delivered: 3, sent: 2, queued: 1 };
  const m = need(await admin.from("wa_messages").select("id,status").eq("account_id", acc.id).eq("provider_id", providerId).maybeSingle());
  if (!m) return;
  if ((rank[status] || 0) < (rank[m.status] || 0) && status !== "failed") return;
  // "delivered" and "read" often arrive together: written only while nothing higher is there
  const higher = Object.keys(rank).filter((s) => rank[s] > (rank[status] || 0));
  let q = admin.from("wa_messages").update({ status, error: err || null }).eq("id", m.id);
  if (status !== "failed") q = q.not("status", "in", `(${higher.join(",")})`);
  need(await q);
}

/* ---------------- Meta ---------------- */
function metaText(msg: Obj): { body: string; media?: string } {
  switch (msg.type) {
    case "text": return { body: msg.text?.body || "" };
    case "button": return { body: msg.button?.text || "" };
    case "interactive": return { body: msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || "" };
    case "image": case "video": case "document": case "audio": case "sticker":
      return { body: msg[msg.type]?.caption || `[${msg.type}]`, media: msg.type };
    case "location": return { body: `[location] ${msg.location?.latitude},${msg.location?.longitude}` };
    default: return { body: `[${msg.type || "message"}]` };
  }
}
async function handleMeta(acc: Obj, p: Obj) {
  await each((p.entry || []).flatMap((e: Obj) => e.changes || []), async (ch: Obj) => {
    const v = ch.value || {};
    // Meta approved, rejected, paused or disabled a template (webhook field "message_template_status_update")
    if (ch.field === "message_template_status_update") {
      const status = String(v.event || "").toUpperCase();
      if (status && v.message_template_id) {
        const hit = need(await admin.from("wa_templates").update({ status, updated_at: new Date().toISOString() })
          .eq("account_id", acc.id).eq("external_id", String(v.message_template_id)).select("id"));
        if (!hit?.length && v.message_template_name) await admin.from("wa_templates").update({ status, updated_at: new Date().toISOString() })
          .eq("account_id", acc.id).eq("name", v.message_template_name).eq("language", v.message_template_language || "en");
        console.log("template status", v.message_template_name, status, v.reason || "");
      }
      return;
    }
    const names: Record<string, string> = {};
    for (const c of v.contacts || []) names[c.wa_id] = c.profile?.name;
    await each(v.messages || [], (msg: Obj) => {
      const t = metaText(msg);
      return storeIncoming(acc, { phone: msg.from, body: t.body, media: t.media, id: msg.id, name: names[msg.from],
        at: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : undefined, hint: adHints({ referral: msg.referral }).join(" · "), ad: adClick({ referral: msg.referral }) });
    });
    await each(v.statuses || [], (s: Obj) => storeStatus(acc, s.id, s.status, s.errors?.[0]?.error_data?.details || s.errors?.[0]?.title));
  });
}

/* ---------------- Twilio ---------------- */
async function handleTwilio(acc: Obj, f: URLSearchParams) {
  const sid = f.get("MessageSid") || f.get("SmsSid") || "";
  const st = (f.get("MessageStatus") || f.get("SmsStatus") || "").toLowerCase();
  if (f.get("Body") !== null && (st === "received" || !st) && f.get("From")) {
    const n = Number(f.get("NumMedia") || 0);
    await storeIncoming(acc, { phone: String(f.get("From")).replace("whatsapp:", ""), body: f.get("Body") || (n ? "[media]" : ""),
      media: n ? "media" : undefined, id: sid, name: f.get("ProfileName") || undefined });
    return;
  }
  const map: Record<string, string> = { queued: "queued", accepted: "queued", sending: "queued", sent: "sent", delivered: "delivered", read: "read", failed: "failed", undelivered: "failed" };
  if (map[st]) await storeStatus(acc, sid, map[st], f.get("ErrorMessage") || f.get("ErrorCode") || undefined);
}

/* ---------------- Evolution API gateway (QR) ---------------- */
function evoText(m: Obj): { body: string; media?: string } {
  if (!m) return { body: "" };
  if (m.conversation) return { body: m.conversation };
  if (m.extendedTextMessage?.text) return { body: m.extendedTextMessage.text };
  for (const k of ["imageMessage", "videoMessage", "documentMessage", "audioMessage", "stickerMessage"]) {
    if (m[k]) return { body: m[k].caption || `[${k.replace("Message", "")}]`, media: k.replace("Message", "") };
  }
  if (m.buttonsResponseMessage) return { body: m.buttonsResponseMessage.selectedDisplayText || "" };
  if (m.listResponseMessage) return { body: m.listResponseMessage.title || "" };
  return { body: "[message]" };
}
async function handleEvolution(acc: Obj, p: Obj) {
  const ev = String(p.event || "").toLowerCase().replace(/_/g, ".");
  if (ev === "connection.update") {
    if ((acc.event as Kept).late) return;   // old news: a newer state may already be stored
    const state = p.data?.state;
    const status = state === "open" ? "connected" : state === "connecting" ? "setup" : "disconnected";
    const upd: Obj = { status, updated_at: new Date().toISOString() };
    const wuid = p.data?.wuid || p.sender;
    if (state === "open" && wuid) upd.phone = "+" + String(wuid).split("@")[0].replace(/\D/g, "");
    need(await admin.from("wa_accounts").update(upd).eq("id", acc.id));
    return;
  }
  if (ev === "messages.upsert" || ev === "send.message") {
    const list = Array.isArray(p.data) ? p.data : Array.isArray(p.data?.messages) ? p.data.messages : [p.data];
    await each(list, async (d: Obj) => {
      const jid = String(d?.key?.remoteJid || "");
      if (!jid || jid.endsWith("@g.us") || jid.includes("broadcast") || jid.endsWith("@newsletter")) return;
      const phone = (d.key?.remoteJidAlt || d.key?.senderPn || jid).split("@")[0];
      const t = evoText(d.message);
      const ts = Number(d.messageTimestamp || 0);
      await storeIncoming(acc, { phone, body: t.body, media: t.media, id: d.key?.id || "", name: d.key?.fromMe ? undefined : d.pushName,
        fromMe: !!d.key?.fromMe, at: ts ? new Date(ts * 1000).toISOString() : undefined });
    });
    return;
  }
  if (ev === "messages.update") {
    const list = Array.isArray(p.data) ? p.data : [p.data];
    const map: Record<string, string> = { SERVER_ACK: "sent", DELIVERY_ACK: "delivered", READ: "read", PLAYED: "read", ERROR: "failed" };
    await each(list, async (d: Obj) => {
      const id = d?.keyId || d?.key?.id || d?.messageId;
      const st = map[String(d?.status || d?.update?.status || "")];
      if (id && st) await storeStatus(acc, id, st);
    });
  }
}

/* ---------------- Interakt ---------------- */
// Interakt posts { type, data: { customer, message } }. "message_received" is a customer message;
// "message_api_*" / "message_campaign_*" report on templates sent by the CRM or by Interakt campaigns.
export function interaktText(msg: Obj): { body: string; media?: string; url?: string } {
  let raw: unknown = msg?.message ?? "";
  if (typeof raw === "string" && /^\s*\{/.test(raw)) { try { raw = JSON.parse(raw); } catch { /* plain text */ } }
  if (raw && typeof raw === "object") {
    const j = raw as Obj;
    const r = j.list_reply || j.button_reply || j.interactive?.list_reply || j.interactive?.button_reply;
    raw = r?.title ? [r.title, r.description].filter(Boolean).join(" – ") : j.button?.text || j.text?.body || j.body || j.caption || JSON.stringify(j);
  }
  const kind = String(msg?.message_content_type || "").toLowerCase();
  // a photo or file: media_url is Interakt's public link to it, and without a caption the text is the word "None"
  const url = /^https:\/\/\S+$/.test(String(msg?.media_url || "")) ? String(msg.media_url) : undefined;
  const media = ["image", "video", "document", "audio", "sticker"].find((k) => kind.includes(k)) || (url ? "document" : undefined);
  const text = String(raw || "").trim();
  return { body: (media && /^(none|null)$/i.test(text) ? "" : text) || (media ? `[${media}]` : ""), media, url };
}
export function isInterakt(p: Obj) { return typeof p?.type === "string" && p?.data && typeof p.data === "object" && ("customer" in p.data || "message" in p.data); }

async function handleInterakt(acc: Obj, p: Obj) {
  const type = String(p.type || ""), d = p.data || {}, c = d.customer || {}, msg = d.message || {};
  const phone = String(c.channel_phone_number || `${String(c.country_code || "").replace(/\D/g, "")}${c.phone_number || ""}`);
  const { body, media, url } = interaktText(msg);
  if (type === "message_received") {
    const hint = adHints({ message: msg, customer: { traits: c.traits }, referral: d.referral, meta: d.meta_data }).join(" · ");
    if (hint) console.log("interakt ad details:", hint);
    const ad = adClick({ message: msg, customer: { traits: c.traits }, referral: d.referral, meta: d.meta_data });
    await storeIncoming(acc, { phone, body, media, url, id: String(msg.id || ""), name: c.traits?.name || undefined, at: msg.received_at_utc || undefined, hint, ad });
    return;
  }
  const st = (type.match(/_(sent|delivered|read|failed)$/) || [])[1];
  if (!st || !msg.id) return;
  // Templates sent from an Interakt campaign are not in the CRM yet: record them in the lead's chat.
  if (type.startsWith("message_campaign") && phone) {
    const tpl = msg.meta_data?.template?.name || msg.template?.name || "";
    await storeIncoming(acc, { phone, body: body || (tpl ? `Template: ${tpl}` : "Template sent from Interakt"), id: String(msg.id), fromMe: true });
  }
  await storeStatus(acc, String(msg.id), st, st === "failed" ? String(msg.channel_failure_reason || msg.failure_reason || "") : undefined);
}

/* ---------------- Any other provider ---------------- */
async function handleCustom(acc: Obj, p: Obj) {
  const c = acc.config?.inbound || {};
  const items = c.list_path ? (pick(p, c.list_path) as unknown[] || []) : [p];
  await each(items, async (it: unknown) => {
    if (c.status_id_path && c.status_path) {
      const sid = pick(it, c.status_id_path), st = pick(it, c.status_path);
      if (sid && st) return await storeStatus(acc, String(sid), String(st).toLowerCase());
    }
    const phone = pick(it, c.from_path || "from"), body = pick(it, c.text_path || "text");
    if (!phone) return;
    await storeIncoming(acc, { phone: String(phone), body: String(body ?? ""), id: String(pick(it, c.id_path || "id") ?? ""), name: c.name_path ? String(pick(it, c.name_path) ?? "") : undefined });
  });
}

/* ---------------- The entrance ---------------- */
// An event that can't be stored now waits in a list of this worker, in the order of arrival. The list is stored as soon as
// the database is back. A worker of the free plan takes new events for 75 seconds and ends after 150, so in time before
// its end it gives the whole list to a fresh one: one call for all events, not one for each. Doing an event twice is
// harmless: a message is saved once (its provider id is unique), only the call that saved it sends the automatic answers,
// and a delivery update only ever goes up.
const ANSWER_MS = 1000;           // Interakt waits 3 seconds, the start of a function and the way included
const MOVE_AT = 75_000;           // age of a worker when its list moves on
const MOVE_EVERY = 20_000;        // next try when that did not work
const SLOW_MS = 30_000;           // an event still in work after this time moves on as well
const KEEP_MS = 60 * 60_000;      // given up after an hour
const BROKEN_MS = 15 * 60_000;    // given up earlier when the database is there but refuses the event every time
const BIG = 100_000, MANY = 1000; // letters of one event, events in the list: more than that is never real
const FULL = 150;                 // a worker with so many events takes no list of another one: its computing time is limited
const LAST_AT = 90_000;           // from this age on a list must go, also to a worker that is rather full
const COPIES = 3;                 // after so many hand-ons without an answer an event stays where it is
const born = Date.now(), worker = crypto.randomUUID();
const listKey = hmacHex(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, "the list of whatsapp-webhook");   // only this function knows it

/** An event as it came in. "late": it had to wait; "bad": failed tries with the database there; "copies": how often it
 *  may have been doubled. */
type Kept = { key: string; id: string; token: string | null; sig: string; raw: string; at: number; late?: boolean; bad?: number; copies?: number;
  memo?: Record<string, { tried?: boolean; place?: boolean; sent?: boolean }> };
type Open = { ev: Kept; busy: boolean; since: number; next: number };
const open = new Map<string, Open>();   // every event of this worker that is not finished yet
let away = false;                       // what the last question to the database said
let isStoring = false, isMoving = false, lastMove = 0;

/** The number this event belongs to, when its address and password are right. Throws Away when the database can't say. */
async function check(ev: Kept): Promise<Obj | "unknown" | "forbidden"> {
  const r = await admin.from("wa_accounts").select("*").eq("id", ev.id).limit(1).abortSignal(AbortSignal.timeout(8000));
  if (r.error || !Array.isArray(r.data)) throw new Away(String(r.status || "no answer"));
  const acc = r.data[0] as Obj | undefined;
  if (!acc) return "unknown";
  acc.event = ev;
  if (ev.token === acc.webhook_token) return acc;
  // Meta can also be verified by its signature when an App Secret is saved.
  if (acc.provider === "meta") {
    const s = need(await admin.from("wa_secrets").select("data").eq("account_id", acc.id).maybeSingle());
    if (s?.data?.app_secret && ev.sig === "sha256=" + await hmacHex(s.data.app_secret, ev.raw)) return acc;
  }
  return "forbidden";
}

async function store(acc: Obj, raw: string) {
  if (acc.provider === "twilio") return await handleTwilio(acc, new URLSearchParams(raw));
  const p = JSON.parse(raw || "{}");
  if (acc.provider === "meta") await handleMeta(acc, p);
  else if (acc.provider === "qr") await handleEvolution(acc, p);
  else if (isInterakt(p)) await handleInterakt(acc, p);
  else await handleCustom(acc, p);
}

/** One try to store an event. "again": the database is away, or it refused this time. */
async function attempt(o: Open): Promise<"done" | "unknown" | "forbidden" | "again"> {
  const { ev } = o;
  o.busy = true; o.since = Date.now();
  let res: "done" | "unknown" | "forbidden" | "again" = "done", known = false;
  try {
    const acc = await check(ev);
    if (typeof acc === "string") res = acc;
    else { known = true; await store(acc, ev.raw); }
  } catch (e) {
    if (e instanceof Away) res = "again"; else console.error("webhook error", e);
    if (res === "again" && Date.now() - ev.at < 30_000) console.log("database away, event waits:", (e as Error).message);
  }
  o.busy = false;
  if (!open.has(ev.key)) return res;   // moved on in the meantime
  if (res !== "again") {
    open.delete(ev.key);
    if (res === "done" && Date.now() - ev.at > 10_000) console.log(`stored ${Math.round((Date.now() - ev.at) / 1000)} s after it came in`);
    return res;
  }
  ev.late = true;
  if (known) ev.bad = (ev.bad || 0) + 1; else if (ev.raw.length <= BIG) away = true;
  // The database is there, but it refuses this event again and again: ask less and less often
  const bad = ev.bad || 0;
  o.next = Date.now() + (bad > 2 ? Math.min(60_000, 2500 * 2 ** (bad - 2)) : 0);
  if (ev.raw.length > BIG) giveUp(ev, "too big to wait");
  else if (Date.now() - ev.at > (bad >= 8 ? BROKEN_MS : KEEP_MS)) giveUp(ev, bad ? `refused ${bad} times` : "no database for an hour");
  return res;
}
function giveUp(ev: Kept, why: string) { open.delete(ev.key); console.error("event given up:", why); }

/** Runs while events wait. */
const watch = () => Promise.all([storing(), moving()]).catch((e) => console.error("waiting list", e));

/** Asks every few seconds whether the database is back, and then stores what waits: one customer's events one after
 *  another, in the order of arrival, several customers at the same time. */
async function storing() {
  if (isStoring) return;
  isStoring = true;
  try { while (open.size) {
    await sleep(3000 + Math.random() * 2000);
    const idle = [...open.values()].filter((o) => !o.busy);
    if (!idle.length) { away = false; continue; }
    away = await admin.from("wa_accounts").select("id").limit(1).abortSignal(AbortSignal.timeout(5000)).then((r) => !!r.error || r.status !== 200, () => true);
    if (away) { for (const o of idle) if (Date.now() - o.ev.at > KEEP_MS) giveUp(o.ev, "no database for an hour"); continue; }
    const lanes = new Map<string, Open[]>();
    for (const o of idle.filter((o) => o.next <= Date.now()).sort((a, b) => a.ev.at - b.ev.at)) {
      const who = o.ev.id + (o.ev.raw.match(/"(?:channel_phone_number|from|recipient_id|remoteJid)"\s*:\s*"\D{0,3}(\d{8,15})/)?.[1] || "");
      lanes.set(who, [...(lanes.get(who) || []), o]);
    }
    const queue = [...lanes.values()];
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let lane; !away && (lane = queue.shift());) for (const o of lane) if (!away && !o.busy && open.has(o.ev.key)) await attempt(o);
    }));
  } } finally { isStoring = away = false; }
}

/** Gives the list to a fresh worker before this one ends. */
async function moving() {
  if (isMoving) return;
  isMoving = true;
  try { for (; open.size; await sleep(1000)) {
    const now = Date.now();
    if (now - born < MOVE_AT || now - lastMove < MOVE_EVERY) continue;
    const list = [...open.values()].filter((o) => (o.ev.copies || 0) <= COPIES && (!o.busy || now - o.since > SLOW_MS)).map((o) => o.ev);
    if (!list.length) continue;
    lastMove = now;
    for (let i = 0; i < list.length; i += 50) await handOn(list.slice(i, i + 50).filter((ev) => open.has(ev.key)));
  } } finally { isMoving = false; }
}

async function handOn(list: Kept[]) {
  if (!list.length) return;
  // On its way an event is not stored here as well, or both workers could answer the customer. One that is in work since
  // long is doubled: it is saved once all the same, and "copies" keeps the next worker from answering a second time.
  const idle = list.map((ev) => open.get(ev.key)!).filter((o) => !o.busy), here = new Set(idle.map((o) => o.ev));
  for (const o of idle) { o.busy = true; o.since = Date.now(); }
  let arrived = false;
  try {
    const r = await callFn("whatsapp-webhook", { method: "POST",
      headers: { "Content-Type": "application/json", "x-kept-by": worker, "x-kept-key": await listKey, "x-kept-last": Date.now() - born > LAST_AT ? "1" : "" },
      body: JSON.stringify(list.map((ev) => here.has(ev) ? ev : { ...ev, copies: (ev.copies || 0) + 1 })), signal: AbortSignal.timeout(15_000) });
    await r.body?.cancel();
    arrived = r.ok;
    if (!arrived) console.error("list not moved:", r.status);
  } catch {
    // No answer: perhaps it arrived, perhaps not. It stays here too, and is not sent without end, or the copies would multiply.
    console.error("list perhaps not moved: no answer");
    for (const ev of list) ev.copies = (ev.copies || 0) + 1;
  }
  for (const o of idle) o.busy = false;
  if (arrived) for (const ev of list) open.delete(ev.key);
}
addEventListener("beforeunload", () => { if (open.size) console.error("worker ends while events wait here:", open.size); });

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // The list of a worker that ends
  if (req.headers.has("x-kept-key")) {
    if (req.headers.get("x-kept-key") !== await listKey) return new Response("forbidden", { status: 403 });
    if (req.headers.get("x-kept-by") === worker || open.size > (req.headers.get("x-kept-last") ? 2 * FULL : FULL)) return new Response("not here", { status: 409 });
    for (const ev of await req.json() as Kept[]) if (!open.has(ev.key)) open.set(ev.key, { ev, busy: false, since: 0, next: 0 });
    keepAlive(watch());
    return ok();
  }

  const id = url.searchParams.get("a") || "";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return new Response("unknown", { status: 404 });

  if (req.method !== "POST") {
    const { data: acc, error } = await admin.from("wa_accounts").select("*").eq("id", id).maybeSingle();
    if (!acc) return new Response(error ? "try again" : "unknown", { status: error ? 503 : 404 });
    if (req.method !== "GET") return ok("ignored");
    // Meta's one-time address check
    if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === acc.webhook_token) {
      return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
    }
    return new Response("forbidden", { status: 403 });
  }

  const token = url.searchParams.get("t"), sig = req.headers.get("x-hub-signature-256") || "";
  if (token === null && !sig) return new Response("forbidden", { status: 403 });
  if (away && (open.size > MANY || Number(req.headers.get("content-length")) > BIG)) return new Response("try again", { status: 503 });
  const o: Open = { ev: { key: crypto.randomUUID(), id, token, sig, raw: await req.text(), at: Date.now(), late: away }, busy: false, since: 0, next: 0 };
  if (away && o.ev.raw.length > BIG) return new Response("try again", { status: 503 });
  open.set(o.ev.key, o);
  // Normally the work is done before the answer goes out, as it always was. The answer never waits longer than ANSWER_MS.
  const job = o.ev.late ? Promise.resolve("again") : attempt(o);
  keepAlive(job);
  const done = await Promise.race([job, sleep(ANSWER_MS)]);
  if (open.has(o.ev.key)) keepAlive(watch());
  if (done === "unknown") return new Response("unknown", { status: 404 });
  if (done === "forbidden") return new Response("forbidden", { status: 403 });
  // Twilio (the only one that sends a form) expects an XML answer; others accept any 200.
  if (/form-urlencoded/i.test(req.headers.get("content-type") || "")) return new Response("<Response></Response>", { headers: { "Content-Type": "text/xml" } });
  return ok();
});
