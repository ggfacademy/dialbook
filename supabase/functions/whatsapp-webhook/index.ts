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

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ok = (msg = "ok") => new Response(JSON.stringify({ ok: true, msg }), { headers: { "Content-Type": "application/json" } });
type Obj = Record<string, any>;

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

type Incoming = { phone: string; body: string; id: string; at?: string; name?: string; media?: string; fromMe?: boolean; hint?: string; ad?: AdClick | null };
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
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).single();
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
  const { data: a } = await admin.from("activities").select("data,created_at").eq("lead_id", lead.id).not("data->ask_screen", "is", null)
    .order("created_at", { ascending: false }).limit(1);
  if (!a?.length || Date.now() - Date.parse(a[0].created_at) > 3 * 864e5) return null;
  const step = String(a[0].data?.ask_screen?.step || "");
  if (step !== "dates" && step !== "fee") return null;
  const { data: l } = await admin.from("leads").select("screen_dates,screen_fee").eq("id", lead.id).maybeSingle();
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
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
    body: JSON.stringify({ action: "ask_screen", lead_id: lead.id, account_id: acc.id }),
  });
  const j = await r.json().catch(() => ({}));
  console.log("ask_screen:", j?.sent ? `sent ${j.step}` : j?.skipped || j?.error || "not sent");
}

/** "Where do you live?" (whatsapp function, ask_place or the screening step "place") was asked in the last 3 days and the
 *  lead still has no City or State: this message may be the answer. */
async function placePending(lead: Obj): Promise<boolean> {
  const { data: a } = await admin.from("activities").select("created_at").eq("lead_id", lead.id).not("data->ask_place", "is", null)
    .order("created_at", { ascending: false }).limit(1);
  if (!a?.length || Date.now() - Date.parse(a[0].created_at) > 3 * 864e5) return false;
  const { data: l } = await admin.from("leads").select("city,state").eq("id", lead.id).maybeSingle();
  return !!l && !String(l.state || "").trim() && !String(l.city || "").trim();
}
/** Reads a reply like "Madurai", "Guntur, AP" or "I am from Hosur" into the lead's City / State (supabase/city-state.sql).
 *  Null when the message isn't a place ("ok", a question…): it is then handled like any other message. */
async function savePlaceAnswer(lead: Obj, text: string): Promise<Obj | null> {
  const { data, error } = await admin.rpc("lead_place_answer", { p_lead: lead.id, p_text: text });
  if (error) { console.error("place answer", error.message); return null; }
  return data || null;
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
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp`, {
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
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp`, {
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
  const { data } = await admin.from("leads").select("id,name,assigned_to,campaign_id").eq("phone_key", k).order("updated_at", { ascending: false }).limit(1);
  if (data && data.length) return data[0];
  if (!createIfMissing) return null;
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).single();
  if (st?.data?.autoCreateIncoming === false) return null;
  // Source shows where the enquiry came from: "Interakt" for an Interakt number, otherwise "WhatsApp"
  const source = /interakt/i.test(String(acc.name || "") + JSON.stringify(acc.config || {})) ? "Interakt" : "WhatsApp";
  const { data: l, error } = await admin.from("leads").insert({
    name: name || `WhatsApp ${k.slice(-4)}`, phone: "+" + String(phone).replace(/\D/g, ""), source,
    assigned_to: acc.provider === "qr" ? acc.owner_id : null, created_by: acc.owner_id || null,
  }).select("id,name,assigned_to,campaign_id").single();
  if (!l) {
    // One lead per number (supabase/no-duplicates.sql): a second message from a new number, arriving at the
    // same moment, finds the lead the first one has just created instead of making another.
    const { data: again } = await admin.from("leads").select("id,name,assigned_to,campaign_id").eq("phone_key", k).order("updated_at", { ascending: false }).limit(1);
    if (again && again.length) return again[0];
    if (error) console.error(error.message);
    return null;
  }
  await admin.from("activities").insert({ lead_id: l.id, kind: "created", text: `${source} message` });
  return l;
}

async function storeIncoming(acc: Obj, m: Incoming) {
  // Personal WhatsApp (QR): only chats with existing leads are stored, never personal chats.
  const lead = await leadFor(acc, m.phone, m.name, acc.provider !== "qr" && !m.fromMe);
  if (!lead) return;
  // An answer to the automatic dates / fee question: marked, so it doesn't stop the welcome messages or count as a button tap
  let screen: { step: string; value: string } | null = null;
  if (!m.fromMe && acc.provider !== "qr") {
    const step = await screenPending(lead).catch(() => null);
    const value = step ? pickScreenReply(m.body || "", step) : null;
    if (step && value) screen = { step, value };
  }
  // An answer to "where do you live?": saved to City / State
  let place: Obj | null = null;
  if (!screen && !m.fromMe && acc.provider !== "qr" && !m.media && await placePending(lead).catch(() => false))
    place = await savePlaceAnswer(lead, m.body || "").catch(() => null);
  const row: Obj = {
    account_id: acc.id, lead_id: lead.id, phone_key: pkey(m.phone),
    direction: m.fromMe ? "out" : "in", sender_id: m.fromMe ? acc.owner_id : null,
    body: m.body || "", media_type: m.media || null, status: m.fromMe ? "sent" : "received",
    provider_id: m.id || null, created_at: m.at || new Date().toISOString(), auto_answer: !!screen || !!place,
  };
  const { data: saved, error } = await admin.from("wa_messages").insert(row).select("id").single();
  if (error && !String(error.message).includes("duplicate")) console.error(error.message);
  if (!error) await admin.from("leads").update({ updated_at: new Date().toISOString() }).eq("id", lead.id);
  if (!error && !m.fromMe) {
    // Meta's click ID from a WhatsApp ad: kept with the lead so its later stages can be reported to Meta
    if (m.ad) await admin.rpc("wa_ctwa_save", { p_lead: lead.id, p_clid: m.ad.ctwa_clid, p_ad: m.ad.ad_id, p_at: m.at || new Date().toISOString() })
      .then(({ error: e }) => { if (e) console.error("wa_ctwa_save", e.message); });
    if (m.hint && !lead.campaign_id) await admin.from("activities").insert({ lead_id: lead.id, kind: "note", text: `Came from an ad · ${m.hint.slice(0, 500)}` });
    // An automatic question was answered or asked: the away message as before, never the AI assistant
    let automated = !!screen || !!place;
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
    if (acc.provider !== "qr") {
      const agent = !automated && !m.media && saved?.id
        ? await agentReply(acc, lead.id, saved.id).catch((e) => { console.error("agent", e); return false; })
        : false;
      if (!agent) await awayReply(acc, lead.id).catch((e) => console.error("away", e));
      if (!automated) await schedulePlace(acc, lead).catch((e) => console.error("ask_place", e));
    }
  }
}

/** The AI assistant ("support-agent" function) decides at once whether it answers this message: its settings
 *  (support_agent_config: whatsapp_mode off | test | on), office hours, and whether the team is replying. When it
 *  answers, it does so a few seconds later, and no away message is sent. If it can't be reached: the away message. */
async function agentReply(acc: Obj, leadId: string, messageId: string): Promise<boolean> {
  const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  if (!tk?.value?.token) return false;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/support-agent`, {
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
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).single();
  if (!st?.data?.away?.on) return;
  const { data: tk } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  if (!tk?.value?.token) { console.error("away: no scheduler token (nurture.sql)"); return; }
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-cron-token": tk.value.token },
    body: JSON.stringify({ action: "away_reply", lead_id: leadId, account_id: acc.id }),
  });
  const j = await r.json().catch(() => ({}));
  if (j?.sent !== undefined || j?.error) console.log("away:", j.sent ? `sent (${j.why})` : j.error || "not sent");
}

async function storeStatus(acc: Obj, providerId: string, status: string, err?: string) {
  if (!providerId) return;
  const rank: Record<string, number> = { failed: 9, read: 4, delivered: 3, sent: 2, queued: 1 };
  const { data: m } = await admin.from("wa_messages").select("id,status").eq("account_id", acc.id).eq("provider_id", providerId).maybeSingle();
  if (!m) return;
  if ((rank[status] || 0) < (rank[m.status] || 0) && status !== "failed") return;
  await admin.from("wa_messages").update({ status, error: err || null }).eq("id", m.id);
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
  for (const e of p.entry || []) for (const ch of e.changes || []) {
    const v = ch.value || {};
    // Meta approved, rejected, paused or disabled a template (webhook field "message_template_status_update")
    if (ch.field === "message_template_status_update") {
      const status = String(v.event || "").toUpperCase();
      if (status && v.message_template_id) {
        const { data: hit } = await admin.from("wa_templates").update({ status, updated_at: new Date().toISOString() })
          .eq("account_id", acc.id).eq("external_id", String(v.message_template_id)).select("id");
        if (!hit?.length && v.message_template_name) await admin.from("wa_templates").update({ status, updated_at: new Date().toISOString() })
          .eq("account_id", acc.id).eq("name", v.message_template_name).eq("language", v.message_template_language || "en");
        console.log("template status", v.message_template_name, status, v.reason || "");
      }
      continue;
    }
    const names: Record<string, string> = {};
    for (const c of v.contacts || []) names[c.wa_id] = c.profile?.name;
    for (const msg of v.messages || []) {
      const t = metaText(msg);
      await storeIncoming(acc, { phone: msg.from, body: t.body, media: t.media, id: msg.id, name: names[msg.from],
        at: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : undefined, hint: adHints({ referral: msg.referral }).join(" · "), ad: adClick({ referral: msg.referral }) });
    }
    for (const s of v.statuses || []) {
      await storeStatus(acc, s.id, s.status, s.errors?.[0]?.error_data?.details || s.errors?.[0]?.title);
    }
  }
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
    const state = p.data?.state;
    const status = state === "open" ? "connected" : state === "connecting" ? "setup" : "disconnected";
    const upd: Obj = { status, updated_at: new Date().toISOString() };
    const wuid = p.data?.wuid || p.sender;
    if (state === "open" && wuid) upd.phone = "+" + String(wuid).split("@")[0].replace(/\D/g, "");
    await admin.from("wa_accounts").update(upd).eq("id", acc.id);
    return;
  }
  if (ev === "messages.upsert" || ev === "send.message") {
    const list = Array.isArray(p.data) ? p.data : Array.isArray(p.data?.messages) ? p.data.messages : [p.data];
    for (const d of list) {
      const jid = String(d?.key?.remoteJid || "");
      if (!jid || jid.endsWith("@g.us") || jid.includes("broadcast") || jid.endsWith("@newsletter")) continue;
      const phone = (d.key?.remoteJidAlt || d.key?.senderPn || jid).split("@")[0];
      const t = evoText(d.message);
      const ts = Number(d.messageTimestamp || 0);
      await storeIncoming(acc, { phone, body: t.body, media: t.media, id: d.key?.id || "", name: d.key?.fromMe ? undefined : d.pushName,
        fromMe: !!d.key?.fromMe, at: ts ? new Date(ts * 1000).toISOString() : undefined });
    }
    return;
  }
  if (ev === "messages.update") {
    const list = Array.isArray(p.data) ? p.data : [p.data];
    const map: Record<string, string> = { SERVER_ACK: "sent", DELIVERY_ACK: "delivered", READ: "read", PLAYED: "read", ERROR: "failed" };
    for (const d of list) {
      const id = d?.keyId || d?.key?.id || d?.messageId;
      const st = map[String(d?.status || d?.update?.status || "")];
      if (id && st) await storeStatus(acc, id, st);
    }
  }
}

/* ---------------- Interakt ---------------- */
// Interakt posts { type, data: { customer, message } }. "message_received" is a customer message;
// "message_api_*" / "message_campaign_*" report on templates sent by the CRM or by Interakt campaigns.
export function interaktText(msg: Obj): { body: string; media?: string } {
  let raw: unknown = msg?.message ?? "";
  if (typeof raw === "string" && /^\s*\{/.test(raw)) { try { raw = JSON.parse(raw); } catch { /* plain text */ } }
  if (raw && typeof raw === "object") {
    const j = raw as Obj;
    const r = j.list_reply || j.button_reply || j.interactive?.list_reply || j.interactive?.button_reply;
    raw = r?.title ? [r.title, r.description].filter(Boolean).join(" – ") : j.button?.text || j.text?.body || j.body || j.caption || JSON.stringify(j);
  }
  const kind = String(msg?.message_content_type || "").toLowerCase();
  const media = ["image", "video", "document", "audio", "sticker"].find((k) => kind.includes(k));
  const body = String(raw || "").trim() || (media ? `[${media}]` : "");
  return { body, media };
}
export function isInterakt(p: Obj) { return typeof p?.type === "string" && p?.data && typeof p.data === "object" && ("customer" in p.data || "message" in p.data); }

async function handleInterakt(acc: Obj, p: Obj) {
  const type = String(p.type || ""), d = p.data || {}, c = d.customer || {}, msg = d.message || {};
  const phone = String(c.channel_phone_number || `${String(c.country_code || "").replace(/\D/g, "")}${c.phone_number || ""}`);
  const { body, media } = interaktText(msg);
  if (type === "message_received") {
    const hint = adHints({ message: msg, customer: { traits: c.traits }, referral: d.referral, meta: d.meta_data }).join(" · ");
    if (hint) console.log("interakt ad details:", hint);
    const ad = adClick({ message: msg, customer: { traits: c.traits }, referral: d.referral, meta: d.meta_data });
    await storeIncoming(acc, { phone, body, media, id: String(msg.id || ""), name: c.traits?.name || undefined, at: msg.received_at_utc || undefined, hint, ad });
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
  for (const it of items) {
    if (c.status_id_path && c.status_path) {
      const sid = pick(it, c.status_id_path), st = pick(it, c.status_path);
      if (sid && st) { await storeStatus(acc, String(sid), String(st).toLowerCase()); continue; }
    }
    const phone = pick(it, c.from_path || "from"), body = pick(it, c.text_path || "text");
    if (!phone) continue;
    await storeIncoming(acc, { phone: String(phone), body: String(body ?? ""), id: String(pick(it, c.id_path || "id") ?? ""), name: c.name_path ? String(pick(it, c.name_path) ?? "") : undefined });
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("a") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("unknown", { status: 404 });
  const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", id).maybeSingle();
  if (!acc) return new Response("unknown", { status: 404 });

  // Meta's one-time address check
  if (req.method === "GET") {
    if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === acc.webhook_token) {
      return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
    }
    return new Response("forbidden", { status: 403 });
  }
  if (req.method !== "POST") return ok("ignored");

  const raw = await req.text();
  const token = url.searchParams.get("t");
  let trusted = token === acc.webhook_token;
  // Meta can also be verified by its signature when an App Secret is saved.
  if (!trusted && acc.provider === "meta") {
    const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", acc.id).maybeSingle();
    const sig = req.headers.get("x-hub-signature-256") || "";
    if (s?.data?.app_secret && sig === "sha256=" + await hmacHex(s.data.app_secret, raw)) trusted = true;
  }
  if (!trusted) return new Response("forbidden", { status: 403 });

  try {
    if (acc.provider === "twilio") await handleTwilio(acc, new URLSearchParams(raw));
    else {
      const p = JSON.parse(raw || "{}");
      if (acc.provider === "meta") await handleMeta(acc, p);
      else if (acc.provider === "qr") await handleEvolution(acc, p);
      else if (isInterakt(p)) await handleInterakt(acc, p);
      else await handleCustom(acc, p);
    }
  } catch (e) {
    console.error("webhook error", e);
  }
  // Twilio expects an XML (or empty) answer; others accept any 200.
  if (acc.provider === "twilio") return new Response("<Response></Response>", { headers: { "Content-Type": "text/xml" } });
  return ok();
});
