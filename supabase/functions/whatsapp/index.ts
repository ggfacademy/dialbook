// Dialbook Pro – "whatsapp" edge function. Turn "Verify JWT" OFF: the nurture scheduler calls it without a
// user token (it sends x-cron-token instead). Every other action checks the signed-in user itself.
// Sends WhatsApp messages and manages connected numbers for the CRM website.
//
// Actions (POST JSON { action, ... }):
//   status                                  → { gateway: boolean, gatewayUrl }
//   set_gateway   { url, api_key }          admin: address + key of the WhatsApp gateway (for QR login)
//   save_account  { id?, name, provider, shared, phone, config, secrets }   admin
//   delete_account{ id }                    admin, or the owner of a QR account
//   sync_templates{ account_id }            admin: fetch approved templates (Meta, Twilio, Interakt)
//   create_template { account_id, template: { name, language, category, header{type,text,url}, body, examples[],
//                     footer, buttons[{type,text,url,phone}] } }   admin, Meta numbers (or Interakt with a Meta token): sends a new template to Meta for approval
//   template_info { template_id }           admin, Meta numbers: live status (and why Meta rejected it)
//   delete_template { template_id }         admin: deletes it (at Meta too, for Meta numbers)
//   kumud_get / kumud_save { phone, token?, waba_id? } / kumud_templates / kumud_create { template } / kumud_delete { name, id }
//                 admin: Kumud Gemstones' own templates, straight at Meta with Kumud's token (kept apart from GGF)
//   send          { lead_id, account_id, text? | template_id + params[] + header_url? }
//   qr_start      { }                       any user: link their own WhatsApp, returns QR
//   qr_status     { account_id }
//   qr_logout     { account_id }
//   test_account  { account_id }            admin: checks the credentials work
//   away_reply    { lead_id, account_id }   x-cron-token only (from whatsapp-webhook): the away message, when the office is closed
//   ask_program   { lead_id, account_id }   x-cron-token only (from whatsapp-webhook): asks a chat with no program, once,
//                                           which city's training they want (whatsapp-webhook reads the reply)
//   ask_screen    { lead_id, account_id }   x-cron-token only (from whatsapp-webhook): after that reply, asks one at a time
//                                           whether they can attend the next batch and whether the fee is OK, then thanks them
//   ask_place     { lead_id, account_id }   x-cron-token only (from whatsapp-webhook, about 40 s after a message from a lead
//                                           with no State): asks once where they live; whatsapp-webhook reads the reply into City / State
//   nurture_run   { }                       sends due nurture steps (called every 15 min by pg_cron with
//                                           the x-cron-token header, or by an admin with "Run now"), and first the
//                                           training video of a program to people who enquired and wrote to us
//                                           (course_video_due() in supabase/course-video.sql)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SB_URL, SERVICE);
const HOOK = `${SB_URL}/functions/v1/whatsapp-webhook`;

type Obj = Record<string, any>;
class UserError extends Error {}

export function digits(p: string): string {
  let d = String(p || "").replace(/\D/g, "");
  d = d.replace(/^0+/, "");
  if (d.length === 10) d = "91" + d;
  return d;
}
const pkey = (p: string) => String(p || "").replace(/\D/g, "").slice(-10);

/** Replaces {{name}} placeholders; values are JSON-escaped when the text is JSON. */
export function fill(tpl: string, vars: Obj, forJson: boolean): string {
  return String(tpl || "").replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, k) => {
    const v = vars[k] ?? "";
    if (typeof v !== "string") return JSON.stringify(v); // lists (params_json) go in as real JSON
    return forJson ? JSON.stringify(v).slice(1, -1) : v;
  });
}
export function pick(o: unknown, path: string): unknown {
  if (!path) return undefined;
  return path.split(".").reduce((a: any, k) => (a == null ? undefined : a[/^\d+$/.test(k) ? Number(k) : k]), o);
}
export function renderTemplate(body: string, params: string[]): string {
  return String(body || "").replace(/\{\{(\d+)\}\}/g, (_m, n) => params[Number(n) - 1] ?? "");
}

async function gateway(): Promise<{ url: string; key: string }> {
  const { data } = await admin.from("wa_gateway").select("*").eq("id", 1).maybeSingle();
  if (!data?.url || !data?.api_key) throw new UserError("The WhatsApp gateway is not set up yet. An admin can add it in Settings → WhatsApp.");
  return { url: String(data.url).replace(/\/+$/, ""), key: data.api_key };
}
async function gw(path: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const g = await gateway();
  const r = await fetch(g.url + path, {
    method,
    headers: { apikey: g.key, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}
const gwError = (d: any) => {
  const m = d?.response?.message ?? d?.message ?? d?.error;
  return Array.isArray(m) ? m.join(", ") : typeof m === "string" ? m : JSON.stringify(m ?? d);
};

/* ------------------------------------------------------------------ */
/* Provider senders. Each returns the provider's message id.          */
/* ------------------------------------------------------------------ */
type Media = { type: "image" | "document" | "video"; url: string; name: string };
type SendReq = { to: string; text?: string; template?: Obj; params: string[]; header?: { type: string; url: string }; media?: Media };
// A file sent as a plain link, for providers without a media format: the caption, then the link
const mediaAsText = (m: SendReq) => [m.text, m.media!.url].filter(Boolean).join("\n");

async function sendMeta(cfg: Obj, sec: Obj, m: SendReq): Promise<string> {
  const v = cfg.api_version || "v23.0";
  const body: Obj = { messaging_product: "whatsapp", recipient_type: "individual", to: m.to };
  if (m.template) {
    body.type = "template";
    body.template = { name: m.template.name, language: { code: m.template.language || "en" } };
    const comps: Obj[] = [];
    if (m.header) comps.push({ type: "header", parameters: [{ type: m.header.type, [m.header.type]: { link: m.header.url } }] });
    if (m.params.length) comps.push({ type: "body", parameters: m.params.map((t) => ({ type: "text", text: t || "-" })) });
    if (comps.length) body.template.components = comps;
  } else if (m.media) {
    body.type = m.media.type;
    body[m.media.type] = { link: m.media.url, ...(m.text ? { caption: m.text } : {}), ...(m.media.type === "document" ? { filename: m.media.name } : {}) };
  } else {
    body.type = "text";
    body.text = { preview_url: true, body: m.text };
  }
  const r = await fetch(`https://graph.facebook.com/${v}/${cfg.phone_number_id}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${sec.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j?.error;
    let msg = e?.error_data?.details || e?.message || `Meta answered ${r.status}`;
    if (e?.code === 131047) msg = "More than 24 hours have passed since the customer last replied. Send an approved template instead.";
    throw new UserError(msg);
  }
  return j?.messages?.[0]?.id || "";
}

async function sendTwilio(cfg: Obj, sec: Obj, m: SendReq): Promise<string> {
  const f = new URLSearchParams();
  const from = String(cfg.from || "").startsWith("whatsapp:") ? cfg.from : `whatsapp:+${digits(cfg.from)}`;
  if (cfg.messaging_service_sid) f.set("MessagingServiceSid", cfg.messaging_service_sid); else f.set("From", from);
  f.set("To", `whatsapp:+${m.to}`);
  if (m.template) {
    f.set("ContentSid", m.template.external_id);
    if (m.params.length) f.set("ContentVariables", JSON.stringify(Object.fromEntries(m.params.map((p, i) => [String(i + 1), p]))));
  } else { f.set("Body", m.text || ""); if (m.media) f.set("MediaUrl", m.media.url); }
  f.set("StatusCallback", `${HOOK}?a=${cfg.__id}&t=${cfg.__token}`);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cfg.account_sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${cfg.account_sid}:${sec.auth_token}`), "Content-Type": "application/x-www-form-urlencoded" },
    body: f.toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new UserError(j?.message || `Twilio answered ${r.status}`);
  return j?.sid || "";
}

async function sendCustom(cfg: Obj, sec: Obj, m: SendReq): Promise<string> {
  const vars: Obj = {
    to: "+" + m.to, to_digits: m.to, to_local: m.to.slice(-10), text: m.text || "",
    template: m.template?.name || "", language: m.template?.language || "en",
    params_json: m.params, header_type: m.header?.type || "", header_url: m.header?.url || "",
    header_values_json: m.header ? [m.header.url] : [],
    media_type: m.media ? m.media.type[0].toUpperCase() + m.media.type.slice(1) : "", media_type_lower: m.media?.type || "",
    media_url: m.media?.url || "", file_name: m.media?.name || "", ...Object.fromEntries(m.params.map((p, i) => [`param${i + 1}`, p])),
    ...Object.fromEntries(Object.entries(sec).map(([k, v]) => [`secret.${k}`, v])),
  };
  if (m.media && !cfg.media_body) { vars.text = mediaAsText(m); }   // no file format set up: send the link as text
  const bodyTpl = m.template ? (cfg.template_body || cfg.text_body) : (m.media && cfg.media_body) ? cfg.media_body : cfg.text_body;
  if (!bodyTpl) throw new UserError(m.template ? "This provider has no template message format set up." : "This provider has no text message format set up.");
  const url = fill(m.template && cfg.template_url ? cfg.template_url : cfg.url, vars, false);
  let headers: Obj = { "Content-Type": "application/json" };
  try { headers = { ...headers, ...JSON.parse(fill(cfg.headers || "{}", vars, true)) }; } catch { throw new UserError("The headers for this provider are not valid JSON."); }
  const body = fill(bodyTpl, vars, String(headers["Content-Type"] || "").includes("json"));
  let r: Response, text = "";
  try { r = await fetch(url, { method: cfg.method || "POST", headers, body, signal: AbortSignal.timeout(65e3) }); text = await r.text(); }   // a usual gateway gives up after 60 s: its answer is still received
  catch (e) { throw e instanceof Error && e.name === "TimeoutError" ? new UserError("Provider did not answer within a minute. The message may still have arrived.") : e; }
  let j: unknown = {}; try { j = JSON.parse(text); } catch { /* plain text answer */ }
  if (!r.ok) throw new UserError(`Provider answered ${r.status}: ${text.slice(0, 200)}`);
  const id = pick(j, cfg.id_path || "");
  return id == null ? "" : String(id);
}

async function sendQr(cfg: Obj, m: SendReq): Promise<string> {
  const text = m.template ? renderTemplate(m.template.body, m.params) : (m.text || "");
  if (m.media) {
    const rm = await gw(`/message/sendMedia/${encodeURIComponent(cfg.instance)}`, "POST",
      { number: m.to, mediatype: m.media.type, media: m.media.url, caption: text, fileName: m.media.name });
    if (rm.ok) return rm.data?.key?.id || "";
  }
  const r = await gw(`/message/sendText/${encodeURIComponent(cfg.instance)}`, "POST", { number: m.to, text: m.media ? mediaAsText(m) : text });
  if (!r.ok) {
    if (r.status === 404) throw new UserError("This WhatsApp is not linked any more. Scan the QR code again in Settings → WhatsApp.");
    throw new UserError("WhatsApp gateway: " + gwError(r.data));
  }
  return r.data?.key?.id || "";
}

/* ------------------------------------------------------------------ */
/* Own WhatsApp via QR (Evolution API gateway)                        */
/* ------------------------------------------------------------------ */
async function setGatewayWebhook(instance: string, url: string) {
  const events = ["MESSAGES_UPSERT", "MESSAGES_UPDATE", "CONNECTION_UPDATE", "SEND_MESSAGE"];
  let r = await gw(`/webhook/set/${encodeURIComponent(instance)}`, "POST", { webhook: { enabled: true, url, byEvents: false, base64: false, events } });
  if (!r.ok) r = await gw(`/webhook/set/${encodeURIComponent(instance)}`, "POST", { enabled: true, url, webhookByEvents: false, webhookBase64: false, events });
  if (!r.ok) throw new UserError("Could not connect the gateway to the CRM: " + gwError(r.data));
}

async function qrConnect(acc: Obj) {
  const inst = acc.config.instance;
  let c = await gw(`/instance/connect/${encodeURIComponent(inst)}`);
  if (c.status === 404) {
    const cr = await gw(`/instance/create`, "POST", { instanceName: inst, qrcode: true, integration: "WHATSAPP-BAILEYS" });
    if (!cr.ok && cr.status !== 403 && cr.status !== 409) throw new UserError("Gateway: " + gwError(cr.data));
    await setGatewayWebhook(inst, `${HOOK}?a=${acc.id}&t=${acc.webhook_token}`);
    c = await gw(`/instance/connect/${encodeURIComponent(inst)}`);
  } else {
    await setGatewayWebhook(inst, `${HOOK}?a=${acc.id}&t=${acc.webhook_token}`);
  }
  const state = c.data?.instance?.state || c.data?.state || "";
  const qrImage = c.data?.base64 || c.data?.qrcode?.base64 || "";
  const qrCode = c.data?.code || c.data?.qrcode?.code || "";
  if (state === "open") await admin.from("wa_accounts").update({ status: "connected", updated_at: new Date().toISOString() }).eq("id", acc.id);
  return { account_id: acc.id, state: state || (qrImage || qrCode ? "qr" : "unknown"), qr_image: qrImage, qr_code: qrCode, pairing_code: c.data?.pairingCode || "" };
}

async function qrState(acc: Obj): Promise<string> {
  const r = await gw(`/instance/connectionState/${encodeURIComponent(acc.config.instance)}`);
  const state = r.data?.instance?.state || r.data?.state || (r.status === 404 ? "missing" : "unknown");
  const status = state === "open" ? "connected" : state === "connecting" ? "setup" : "disconnected";
  if (status !== acc.status) await admin.from("wa_accounts").update({ status, updated_at: new Date().toISOString() }).eq("id", acc.id);
  return state;
}

/* ------------------------------------------------------------------ */
/* Templates                                                          */
/* ------------------------------------------------------------------ */
const countParams = (body: string) => { let n = 0; for (const m of body.matchAll(/\{\{(\d+)\}\}/g)) n = Math.max(n, Number(m[1])); return n; };

async function syncTemplates(acc: Obj, sec: Obj): Promise<number> {
  const rows: Obj[] = [];
  if (acc.provider === "meta") {
    const v = acc.config.api_version || "v23.0";
    let url: string | null = `https://graph.facebook.com/${v}/${acc.config.waba_id}/message_templates?fields=name,language,status,category,components&limit=200`;
    while (url) {
      const r = await fetch(url, { headers: { Authorization: `Bearer ${sec.token}` } });
      const j = await r.json();
      if (!r.ok) throw new UserError(j?.error?.message || "Meta did not return templates");
      for (const t of j.data || []) {
        const body = (t.components || []).find((c: Obj) => c.type === "BODY")?.text || "";
        // A picture, video or PDF header must be sent with every message: remember its kind, and keep the link already saved
        const fmt = String((t.components || []).find((c: Obj) => c.type === "HEADER")?.format || "").toUpperCase();
        const hType = ({ IMAGE: "image", VIDEO: "video", DOCUMENT: "document" } as Obj)[fmt] || "";
        rows.push({ account_id: acc.id, name: t.name, language: t.language, category: t.category || "", status: t.status || "", body, params: countParams(body), external_id: t.id || "", header_type: hType });
      }
      url = j?.paging?.next || null;
    }
  } else if (acc.provider === "twilio") {
    let url: string | null = "https://content.twilio.com/v1/Content?PageSize=100";
    while (url) {
      const r = await fetch(url, { headers: { Authorization: "Basic " + btoa(`${acc.config.account_sid}:${sec.auth_token}`) } });
      const j = await r.json();
      if (!r.ok) throw new UserError(j?.message || "Twilio did not return templates");
      for (const t of j.contents || []) {
        const types = t.types || {};
        const first = Object.values(types)[0] as Obj | undefined;
        const body = types["twilio/text"]?.body || first?.body || "";
        rows.push({ account_id: acc.id, name: t.friendly_name || t.sid, language: t.language || "en", category: "", status: "SYNCED", body, params: countParams(body), external_id: t.sid });
      }
      url = j?.meta?.next_page_url || null;
    }
  } else if (acc.provider === "custom" && /api\.interakt\.ai/i.test(String(acc.config.url || ""))) {
    // Interakt: its public API lists the approved templates (name, language, body, header) with the same key used for sending
    if (!sec.token) throw new UserError("Save the Interakt API key as the secret \"token\" in Settings → WhatsApp first.");
    const kinds: Obj = { IMAGE: "image", VIDEO: "video", DOCUMENT: "document" };
    const { data: had } = await admin.from("wa_templates").select("name,language,header_url").eq("account_id", acc.id);
    const keep: Obj = Object.fromEntries((had || []).map((t: Obj) => [`${t.name}|${t.language}`, t.header_url || ""]));
    for (let offset = 0, page = 0; page < 20; page++) {
      const r = await fetch(`https://api.interakt.ai/v1/public/track/organization/templates?offset=${offset}&autosubmitted_for=all&approval_status=APPROVED&language=all`,
        { headers: { Authorization: `Basic ${sec.token}`, "Content-Type": "application/json" } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new UserError(`Interakt answered ${r.status}: ${String(j?.message || "").slice(0, 160)}`);
      const list: Obj[] = j?.results?.templates || [];
      for (const t of list) {
        const body = String(t.body || "");
        const hType = kinds[String(t.header_format || "").toUpperCase()] || "";
        const key = `${t.name}|${t.language || "en"}`;
        rows.push({ account_id: acc.id, name: t.name, language: t.language || "en", category: t.category || "", status: t.approval_status || "APPROVED", body, params: countParams(body),
          external_id: t.id || "", header_type: hType, header_url: hType ? (keep[key] || t.header_handle_file_url || "") : "" });
      }
      offset += list.length;
      if (!j?.has_next || !list.length) break;
    }
  } else {
    throw new UserError("For this kind of number, add templates by hand in Settings → WhatsApp.");
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await admin.from("wa_templates").upsert(rows.slice(i, i + 200).map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: "account_id,name,language" });
    if (error) throw new Error(error.message);
  }
  return rows.length;
}

/* ------------------------------------------------------------------ */
/* Template builder: new templates sent to Meta for approval          */
/* ------------------------------------------------------------------ */
/** Meta access to the number's WhatsApp Business Account: a Meta number's own token, or, for a number sent through
 *  Interakt or another provider, an optional Meta token saved as the secret "meta_token" with config.waba_id. */
function metaCreds(acc: Obj, sec: Obj): { waba: string; tok: string } | null {
  const waba = String(acc.config?.waba_id || "").trim(), tok = String((acc.provider === "meta" ? sec.token : sec.meta_token) || "").trim();
  return waba && tok && ["meta", "custom"].includes(acc.provider) ? { waba, tok } : null;
}
const graph = (acc: Obj) => `https://graph.facebook.com/${acc.config.api_version || "v23.0"}`;
const metaErr = (j: Obj, fallback: string) => j?.error?.error_user_msg || j?.error?.error_data?.details || j?.error?.message || fallback;
const MEDIA_TYPES: Obj = {
  image: { mimes: ["image/jpeg", "image/png"], max: 5, ext: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" } },
  video: { mimes: ["video/mp4"], max: 16, ext: { mp4: "video/mp4" } },
  document: { mimes: ["application/pdf"], max: 100, ext: { pdf: "application/pdf" } },
};

/** The Meta app the access token belongs to (needed to upload a sample header file). */
async function metaAppId(acc: Obj, tok: string): Promise<string> {
  if (acc.config.app_id) return String(acc.config.app_id);
  const r = await fetch(`${graph(acc)}/debug_token?input_token=${encodeURIComponent(tok)}&access_token=${encodeURIComponent(tok)}`);
  const j = await r.json().catch(() => ({}));
  const id = j?.data?.app_id;
  if (!id) throw new UserError("Could not find the Meta app of this number's access token. Add the App ID to the number's settings (config.app_id).");
  return String(id);
}

/** Meta needs a sample of a picture / video / PDF header, uploaded once, before it reviews the template. */
async function metaHeaderHandle(acc: Obj, tok: string, kind: string, url: string): Promise<string> {
  const spec = MEDIA_TYPES[kind];
  const f = await fetch(url).catch(() => null);
  if (!f || !f.ok) throw new UserError(`Could not download the header file (${f ? f.status : "no answer"}). Use a public https link.`);
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!bytes.length) throw new UserError("The header file is empty.");
  if (bytes.length > spec.max * 1024 * 1024) throw new UserError(`The header file is too big: WhatsApp allows up to ${spec.max} MB for a ${kind}.`);
  let mime = String(f.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!spec.mimes.includes(mime)) mime = spec.ext[(new URL(url).pathname.split(".").pop() || "").toLowerCase()] || "";
  if (!mime) throw new UserError(`The header ${kind} must be ${kind === "image" ? "a JPG or PNG" : kind === "video" ? "an MP4" : "a PDF"} file.`);
  const appId = await metaAppId(acc, tok);
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || `header.${mime.split("/")[1]}`);
  const s = await fetch(`${graph(acc)}/${appId}/uploads?file_name=${encodeURIComponent(name)}&file_length=${bytes.length}&file_type=${encodeURIComponent(mime)}`,
    { method: "POST", headers: { Authorization: `Bearer ${tok}` } });
  const sj = await s.json().catch(() => ({}));
  if (!s.ok || !sj.id) throw new UserError("Meta did not accept the header file: " + metaErr(sj, `answered ${s.status}`));
  const u = await fetch(`${graph(acc)}/${sj.id}`, { method: "POST", headers: { Authorization: `OAuth ${tok}`, file_offset: "0" }, body: bytes });
  const uj = await u.json().catch(() => ({}));
  if (!u.ok || !uj.h) throw new UserError("Meta did not accept the header file: " + metaErr(uj, `answered ${u.status}`));
  return uj.h;
}

/** Checks a template made in the builder and turns it into Meta's components. Throws a UserError naming what to fix. */
export function buildMetaTemplate(t: Obj): { name: string; language: string; category: string; body: string; components: Obj[]; header: { type: string; url: string } } {
  const name = String(t.name || "").trim();
  if (!/^[a-z0-9_]{1,512}$/.test(name)) throw new UserError("Template name: use only small letters, numbers and _ (for example batch_reminder_2).");
  const language = String(t.language || "").trim();
  if (!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(language)) throw new UserError("Choose the template's language.");
  const category = String(t.category || "").toUpperCase();
  if (!["MARKETING", "UTILITY"].includes(category)) throw new UserError("Choose Marketing or Utility.");
  const body = String(t.body || "").trim();
  if (!body) throw new UserError("Write the message.");
  if (body.length > 1024) throw new UserError(`The message is ${body.length} characters; WhatsApp allows 1024.`);
  const nums = [...body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
  if (nums.some((n) => !/^\d+$/.test(n))) throw new UserError("Write values in the message as {{1}}, {{2}}, … (numbers only).");
  const n = countParams(body);
  for (let i = 1; i <= n; i++) if (!nums.includes(String(i))) throw new UserError(`The message uses {{${n}}} but not {{${i}}}: number the values 1, 2, 3 … without gaps.`);
  if (/^\{\{\s*\d+\s*\}\}/.test(body) || /\{\{\s*\d+\s*\}\}\s*$/.test(body)) throw new UserError("WhatsApp does not accept a message that starts or ends with a value like {{1}}. Add a word before or after it.");
  const examples: string[] = (Array.isArray(t.examples) ? t.examples : []).map((x: unknown) => String(x ?? "").trim());
  for (let i = 0; i < n; i++) if (!examples[i]) throw new UserError(`Give a sample for {{${i + 1}}} (for example a real name or date). Meta reviews the template with these.`);

  const components: Obj[] = [];
  const h = t.header || {};
  const hType = String(h.type || "none");
  let header = { type: "", url: "" };
  if (hType === "text") {
    const text = String(h.text || "").trim();
    if (!text) throw new UserError("Write the header text, or choose no header.");
    if (text.length > 60) throw new UserError("The header text can be at most 60 characters.");
    if (/\{\{/.test(text)) throw new UserError("The header text can't have values like {{1}} here. Put them in the message.");
    components.push({ type: "HEADER", format: "TEXT", text });
  } else if (MEDIA_TYPES[hType]) {
    const url = String(h.url || "").trim();
    if (!/^https:\/\//i.test(url)) throw new UserError(`Paste a public https link to the header ${hType}. It is sent with every message (you can change it per message).`);
    header = { type: hType, url };
    components.push({ type: "HEADER", format: hType.toUpperCase(), example: { header_handle: [] } }); // handle filled in after the upload
  } else if (hType !== "none") throw new UserError("Unknown header type.");

  components.push({ type: "BODY", text: body, ...(n ? { example: { body_text: [examples.slice(0, n)] } } : {}) });

  const footer = String(t.footer || "").trim();
  if (footer.length > 60) throw new UserError("The footer can be at most 60 characters.");
  if (/\{\{/.test(footer)) throw new UserError("The footer can't have values like {{1}}.");
  if (footer) components.push({ type: "FOOTER", text: footer });

  const quick: Obj[] = [], cta: Obj[] = [], shop: Obj[] = [];
  for (const b of Array.isArray(t.buttons) ? t.buttons : []) {
    const text = String(b?.text || "").trim();
    if (!text) continue;
    if (text.length > 25) throw new UserError(`Button "${text}" is too long: at most 25 characters.`);
    if (b.type === "QUICK_REPLY") quick.push({ type: "QUICK_REPLY", text });
    else if (b.type === "URL") {
      const url = String(b.url || "").trim();
      if (!/^https?:\/\/\S+$/i.test(url)) throw new UserError(`Button "${text}": paste the full web address, starting with https://`);
      if (/\{\{/.test(url)) throw new UserError(`Button "${text}": the link can't have values like {{1}}.`);
      cta.push({ type: "URL", text, url });
    } else if (b.type === "PHONE_NUMBER") {
      const phone = "+" + String(b.phone || "").replace(/\D/g, "");
      if (phone.length < 9) throw new UserError(`Button "${text}": write the phone number with the country code, e.g. +91 98765 43210.`);
      cta.push({ type: "PHONE_NUMBER", text, phone_number: phone });
    } else if (b.type === "CATALOG" || b.type === "MPM") shop.push({ type: b.type, text });
    else throw new UserError("Unknown button type.");
  }
  // Catalogue buttons (the business's Meta catalogue connected to this WhatsApp account): one per template, on its own
  if (shop.length) {
    if (shop.length > 1 || quick.length + cta.length) throw new UserError("A catalogue or product-list button must be the template's only button.");
    if (category !== "MARKETING") throw new UserError("Catalogue templates must be Marketing.");
    if (shop[0].type === "CATALOG" && hType !== "none") throw new UserError("A catalogue template has no header: WhatsApp shows a product picture from the catalogue. Choose no header.");
    if (shop[0].type === "MPM" && hType !== "text") throw new UserError("A product-list template needs a text header, for example: Our new collection.");
    components.push({ type: "BUTTONS", buttons: shop });
    return { name, language, category, body, components, header };
  }
  if (quick.length > 10) throw new UserError("At most 10 quick-reply buttons.");
  if (cta.filter((b) => b.type === "URL").length > 2) throw new UserError("At most 2 website buttons.");
  if (cta.filter((b) => b.type === "PHONE_NUMBER").length > 1) throw new UserError("At most 1 call button.");
  if (quick.length + cta.length > 10) throw new UserError("At most 10 buttons in all.");
  // WhatsApp wants the quick replies together, before the website / call buttons
  if (quick.length + cta.length) components.push({ type: "BUTTONS", buttons: [...quick, ...cta] });

  return { name, language, category, body, components, header };
}

async function createMetaTemplate(acc: Obj, sec: Obj, t: Obj): Promise<Obj> {
  const mc = metaCreds(acc, sec);
  if (!mc) throw new UserError(acc.provider === "meta" ? "Add this number's WhatsApp Business Account ID and access token first."
    : "To make templates for this number, add its WhatsApp Business Account ID and a Meta access token (Edit → Make templates in Dialbook).");
  const tpl = buildMetaTemplate(t);
  const { data: same } = await admin.from("wa_templates").select("id").eq("account_id", acc.id).eq("name", tpl.name).eq("language", tpl.language).maybeSingle();
  if (same) throw new UserError(`There is already a template "${tpl.name}" in this language. Choose another name.`);
  if (tpl.header.type) tpl.components[0].example.header_handle = [await metaHeaderHandle(acc, mc.tok, tpl.header.type, tpl.header.url)];
  const r = await fetch(`${graph(acc)}/${mc.waba}/message_templates`, {
    method: "POST",
    headers: { Authorization: `Bearer ${mc.tok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: tpl.name, language: tpl.language, category: tpl.category, components: tpl.components }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new UserError("Meta did not accept the template: " + metaErr(j, `answered ${r.status}`));
  const row = { account_id: acc.id, name: tpl.name, language: tpl.language, category: j.category || tpl.category,
    // Through Interakt it can be sent only after Interakt's own sync, which then marks it approved here
    status: acc.provider === "meta" ? j.status || "PENDING" : (j.status && j.status !== "APPROVED" ? j.status : "PENDING"),
    body: tpl.body, params: countParams(tpl.body), external_id: String(j.id || ""), header_type: tpl.header.type, header_url: tpl.header.url, updated_at: new Date().toISOString() };
  const { data, error } = await admin.from("wa_templates").upsert(row, { onConflict: "account_id,name,language" }).select("*").single();
  if (error) throw new Error(error.message);
  return data;
}

/** Which WhatsApp Business Account a Meta token should use for this number: the accounts the token may manage
 *  (from Meta's token check), the one whose phone numbers include this number. Checks an ID typed by hand too. */
async function findWaba(acc: Obj, tok: string, typed: string, useKnown = true): Promise<{ waba: string; note: string }> {
  const r = await fetch(`${graph(acc)}/debug_token?input_token=${encodeURIComponent(tok)}&access_token=${encodeURIComponent(tok)}`);
  const j = await r.json().catch(() => ({}));
  const d = j?.data || {};
  if (!r.ok || d.is_valid === false) throw new UserError("Meta did not accept the access token: " + metaErr(j, d?.error?.message || "check that it was copied in full"));
  const scope = (d.granular_scopes || []).find((x: Obj) => x.scope === "whatsapp_business_management");
  if (!scope) throw new UserError("The token is missing the permission whatsapp_business_management. Generate it again and tick that permission.");
  // Some system-user tokens don't list their accounts: then also try the account saved for WhatsApp ad tracking
  let known = "";
  if (useKnown && !(scope.target_ids || []).length) {
    const { data: c } = await admin.from("meta_capi_config").select("waba_id").limit(1).maybeSingle();
    known = /^\d+$/.test(String(c?.waba_id || "")) ? String(c!.waba_id) : "";
  }
  const ids: string[] = [...new Set([...(scope.target_ids || []), ...(typed ? [typed] : []), ...(known ? [known] : [])].map(String))];
  if (!ids.length) throw new UserError("The token works, but Meta doesn't say which WhatsApp account it is for. Type this number's WhatsApp Business Account ID in the field below (WhatsApp Manager → the address bar shows waba_id=…) and save again.");
  const want = pkey(acc.phone || "");
  const seen: string[] = [], why: string[] = [];
  const H = { headers: { Authorization: `Bearer ${tok}` } };
  const numbersOf = async (id: string): Promise<{ ok: boolean; nums: string[]; err: string }> => {
    const p = await fetch(`${graph(acc)}/${id}/phone_numbers?fields=display_phone_number&limit=50`, H);
    const pj = await p.json().catch(() => ({}));
    return { ok: p.ok, nums: (pj.data || []).map((x: Obj) => String(x.display_phone_number || "")), err: p.ok ? "" : metaErr(pj, `answered ${p.status}`) };
  };
  const hit = (id: string, nums: string[]) => !want || nums.some((n) => pkey(n) === want)
    ? { waba: id, note: `Meta access works: WhatsApp account ${id}${nums.length ? ` (${nums.join(", ")})` : ""}.` } : null;
  for (const id of ids) {
    const r = await numbersOf(id);
    if (r.ok) { seen.push(...r.nums); const h = hit(id, r.nums); if (h) return h; continue; }
    // Not a WhatsApp account the token can open: it may be the business portfolio ID, so look at the portfolio's WhatsApp accounts
    let viaBiz = false, bizErr = "";
    const owned: { id: string; nums: string[] }[] = [];
    for (const edge of ["owned_whatsapp_business_accounts", "client_whatsapp_business_accounts"]) {
      const q = await fetch(`${graph(acc)}/${id}/${edge}?fields=id,name&limit=50`, H);
      const qj = await q.json().catch(() => ({}));
      if (!q.ok) { bizErr = bizErr || metaErr(qj, `answered ${q.status}`); continue; }
      viaBiz = true;
      const list = (qj.data || []) as Obj[];
      why.push(`portfolio ${id} ${edge.startsWith("owned") ? "owns" : "has client"} ${list.length ? list.map((w) => `${w.id}${w.name ? ` "${w.name}"` : ""}`).join(", ") : "no WhatsApp accounts"}`);
      for (const w of list) {
        const r2 = await numbersOf(String(w.id));
        if (!r2.ok) { why.push(`${w.id}: ${r2.err}`); continue; }
        seen.push(...r2.nums);
        if (edge.startsWith("owned")) owned.push({ id: String(w.id), nums: r2.nums });
        const h = hit(String(w.id), r2.nums); if (h) return h;
      }
    }
    // The portfolio owns just one WhatsApp account and Meta lists no numbers for it: that is the one
    if (owned.length === 1 && !owned[0].nums.length) return { waba: owned[0].id, note: `Meta access works: WhatsApp account ${owned[0].id} (the only one in this portfolio).` };
    if (!viaBiz) why.push(`${id}: ${r.err}${bizErr && !/nonexist|does not exist/i.test(bizErr) ? ` (as a business portfolio: ${bizErr})` : ""}`);
  }
  const app = d.application ? ` The token is for the app "${d.application}".` : "";
  throw new UserError(`The token can't reach the WhatsApp account of ${acc.phone || "this number"}${seen.length ? ` (it reaches ${seen.join(", ")})` : ""}. In Meta Business settings → System users → Assign assets → WhatsApp accounts, give it this number with full control, then save again.${app}${why.length ? ` Meta said: ${why.join(" · ")}` : ""}`);
}

/** The template as Meta has it, found by name and language. */
async function metaFind(acc: Obj, mc: { waba: string; tok: string }, tpl: Obj): Promise<Obj | null> {
  const r = await fetch(`${graph(acc)}/${mc.waba}/message_templates?name=${encodeURIComponent(tpl.name)}&fields=id,name,language,status,category,rejected_reason,quality_score&limit=50`,
    { headers: { Authorization: `Bearer ${mc.tok}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new UserError(metaErr(j, `Meta answered ${r.status}`));
  return (j.data || []).find((x: Obj) => x.name === tpl.name && x.language === tpl.language) || null;
}

/** Live status of one template from Meta: approved / pending / rejected (and why). */
async function metaTemplateInfo(acc: Obj, sec: Obj, tpl: Obj): Promise<Obj> {
  const mc = metaCreds(acc, sec);
  if (!mc) throw new UserError("This number has no Meta access to check templates. Press Sync to refresh the list.");
  const j = await metaFind(acc, mc, tpl);
  if (!j) throw new UserError("Meta has no template with this name and language.");
  const upd: Obj = { updated_at: new Date().toISOString() };
  // Through Interakt, a template can be sent only once Interakt has it too: its own sync marks it approved here.
  const viaMeta = acc.provider === "meta";
  if (j.status && (viaMeta || j.status !== "APPROVED")) upd.status = j.status;
  if (j.category) upd.category = j.category;
  await admin.from("wa_templates").update(upd).eq("id", tpl.id);
  return { status: j.status || tpl.status, category: j.category || tpl.category, reason: j.rejected_reason && j.rejected_reason !== "NONE" ? j.rejected_reason : "",
    quality: j.quality_score?.score || "", next: !viaMeta && j.status === "APPROVED" ? "Approved by Meta. Press Sync in Interakt's Templates page, then Sync here, and it is ready to send." : "" };
}

async function deleteMetaTemplate(acc: Obj, sec: Obj, tpl: Obj) {
  const mc = metaCreds(acc, sec);
  if (mc) {
    const found = await metaFind(acc, mc, tpl);
    if (found) {
      const q = new URLSearchParams({ name: tpl.name, hsm_id: String(found.id) });
      const r = await fetch(`${graph(acc)}/${mc.waba}/message_templates?${q}`, { method: "DELETE", headers: { Authorization: `Bearer ${mc.tok}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new UserError("Meta did not delete the template: " + metaErr(j, `answered ${r.status}`));
    }
  }
  const { error } = await admin.from("wa_templates").delete().eq("id", tpl.id);
  if (error) throw new Error(error.message);
}

/* ------------------------------------------------------------------ */
/* Kumud Gemstones templates: Kumud's own WhatsApp account and Meta   */
/* token, kept apart from GGF. Its templates live only at Meta: they  */
/* never enter wa_templates, so they can't be sent to GGF leads.      */
/* ------------------------------------------------------------------ */
const KUMUD_KEY = "kumud_whatsapp";
async function kumudLoad(): Promise<{ acc: Obj; sec: Obj; tok: string }> {
  const { data } = await admin.from("integration_secrets").select("value").eq("key", KUMUD_KEY).maybeSingle();
  const v = (data?.value || {}) as Obj;
  const acc = { id: "kumud", provider: "meta", phone: String(v.phone || ""), config: { waba_id: String(v.waba_id || "") } };
  return { acc, sec: { token: String(v.token || "") }, tok: String(v.token || "") };
}
function kumudCreds(k: { acc: Obj; tok: string }) {
  if (!k.tok || !k.acc.config.waba_id) throw new UserError("Connect Kumud's WhatsApp first: its number and a Meta access token.");
  return { waba: k.acc.config.waba_id, tok: k.tok };
}
async function kumudSave(b: Obj): Promise<Obj> {
  const { data } = await admin.from("integration_secrets").select("value").eq("key", KUMUD_KEY).maybeSingle();
  const old = (data?.value || {}) as Obj;
  const phone = String(b.phone ?? old.phone ?? "").trim(), tok = String(b.token || old.token || "").trim(), typed = String(b.waba_id ?? "").trim();
  if (!pkey(phone)) throw new UserError("Type Kumud's WhatsApp number (the one customers message).");
  if (!tok) throw new UserError("Paste a Meta access token for Kumud's WhatsApp account.");
  if (typed && !/^\d+$/.test(typed)) throw new UserError("The WhatsApp Business Account ID is only digits.");
  // Keep the number and token even if the check below fails, so a new token never has to be made again
  const prevWaba = pkey(phone) === pkey(old.phone || "") ? String(old.waba_id || "") : "";
  const { error: e1 } = await admin.from("integration_secrets").upsert({ key: KUMUD_KEY, value: { phone, token: tok, waba_id: tok === old.token ? prevWaba : "" } });
  if (e1) throw new Error(e1.message);
  const w = await findWaba({ id: "kumud", phone, config: {} }, tok, typed || prevWaba, false);
  const { error } = await admin.from("integration_secrets").upsert({ key: KUMUD_KEY, value: { phone, token: tok, waba_id: w.waba } });
  if (error) throw new Error(error.message);
  return { ok: true, note: w.note, phone, waba_id: w.waba };
}
/** Kumud's templates as Meta has them, with the message text and header type pulled out. */
async function kumudTemplates(): Promise<Obj[]> {
  const k = await kumudLoad(), mc = kumudCreds(k), out: Obj[] = [];
  let url: string | null = `${graph(k.acc)}/${mc.waba}/message_templates?fields=id,name,language,status,category,components,rejected_reason,quality_score&limit=200`;
  for (let i = 0; url && i < 10; i++) {
    const r: Response = await fetch(url, { headers: { Authorization: `Bearer ${mc.tok}` } });
    const j: Obj = await r.json().catch(() => ({}));
    if (!r.ok) throw new UserError("Meta: " + metaErr(j, `answered ${r.status}`));
    for (const t of j.data || []) {
      const c = (t.components || []) as Obj[], h = c.find((x) => x.type === "HEADER"), bt = c.find((x) => x.type === "BUTTONS");
      out.push({ id: String(t.id), name: t.name, language: t.language, status: t.status || "", category: t.category || "",
        body: c.find((x) => x.type === "BODY")?.text || "", footer: c.find((x) => x.type === "FOOTER")?.text || "",
        header_type: h ? String(h.format || "").toLowerCase() : "", header_text: h?.format === "TEXT" ? h.text || "" : "",
        buttons: (bt?.buttons || []).map((x: Obj) => ({ type: x.type, text: x.text || "", url: x.url || "", phone: x.phone_number || "" })),
        reason: t.rejected_reason && t.rejected_reason !== "NONE" ? t.rejected_reason : "", quality: t.quality_score?.score || "" });
    }
    url = j.paging?.next || null;
  }
  return out.sort((x, y) => String(x.name).localeCompare(String(y.name)));
}
async function kumudCreate(t: Obj): Promise<Obj> {
  const k = await kumudLoad(), mc = kumudCreds(k), tpl = buildMetaTemplate(t);
  if (await metaFind(k.acc, mc, tpl)) throw new UserError(`Kumud already has a template "${tpl.name}" in this language. Choose another name.`);
  if (tpl.header.type) tpl.components[0].example.header_handle = [await metaHeaderHandle(k.acc, mc.tok, tpl.header.type, tpl.header.url)];
  const r = await fetch(`${graph(k.acc)}/${mc.waba}/message_templates`, {
    method: "POST", headers: { Authorization: `Bearer ${mc.tok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: tpl.name, language: tpl.language, category: tpl.category, components: tpl.components }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new UserError("Meta did not accept the template: " + metaErr(j, `answered ${r.status}`));
  return { id: String(j.id || ""), name: tpl.name, status: j.status || "PENDING", category: j.category || tpl.category };
}
async function kumudDelete(b: Obj) {
  const k = await kumudLoad(), mc = kumudCreds(k);
  const name = String(b.name || ""), id = String(b.id || "");
  if (!/^[a-z0-9_]+$/.test(name) || !/^\d+$/.test(id)) throw new UserError("That template was not found.");
  const r = await fetch(`${graph(k.acc)}/${mc.waba}/message_templates?${new URLSearchParams({ name, hsm_id: id })}`, { method: "DELETE", headers: { Authorization: `Bearer ${mc.tok}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new UserError("Meta did not delete the template: " + metaErr(j, `answered ${r.status}`));
}

/* ------------------------------------------------------------------ */
/* Sending to a lead (used by "send" and by nurture sequences)        */
/* ------------------------------------------------------------------ */
async function deliver(acc: Obj, sec: Obj, lead: Obj, o: { template?: Obj; params: string[]; text?: string; headerUrl?: string; media?: Media; senderId: string | null; note?: string; data?: Obj }) {
  const template = o.template;
  const headerUrl = String(o.headerUrl || template?.header_url || "").trim();
  if (template?.header_type && !/^https:\/\//i.test(headerUrl)) throw new UserError(`This template needs a public https link to its ${template.header_type}.`);
  const header = template?.header_type ? { type: String(template.header_type), url: headerUrl } : undefined;
  // WhatsApp rejects a template whose {{1}}, {{2}}… value is empty ("variable value can not be null or empty"): never send one empty
  const params = template ? o.params.map((p) => String(p ?? "").replace(/\s+/g, " ").trim() || "-") : o.params;
  const m: SendReq = { to: digits(lead.phone), text: String(o.text || ""), template, params, header, media: template ? undefined : o.media };
  const shown = template ? renderTemplate(template.body || template.name, params)
    : m.media ? [`📎 ${m.media.name}`, m.text, m.media.url].filter(Boolean).join("\n") : m.text!;
  let providerId = "", status = "sent", error: string | null = null;
  try {
    const cfg = { ...acc.config, __id: acc.id, __token: acc.webhook_token };
    providerId = acc.provider === "meta" ? await sendMeta(cfg, sec, m)
      : acc.provider === "twilio" ? await sendTwilio(cfg, sec, m)
      : acc.provider === "custom" ? await sendCustom(cfg, sec, m)
      : await sendQr(cfg, m);
  } catch (e) {
    status = "failed"; error = e instanceof Error ? e.message : String(e);
  }
  const row = {
    account_id: acc.id, lead_id: lead.id, phone_key: pkey(lead.phone), direction: "out", sender_id: o.senderId,
    body: shown, template_name: template?.name || null, status, error, provider_id: providerId || null,
    media_type: m.media?.type || null,
  };
  let { data: msg, error: insErr } = await admin.from("wa_messages").insert(row).select("*").single();
  if (insErr && providerId) {
    // The provider's delivery report arrived first; attach our details to that message.
    ({ data: msg } = await admin.from("wa_messages").update({ sender_id: o.senderId, template_name: row.template_name, body: shown })
      .eq("account_id", acc.id).eq("provider_id", providerId).select("*").single());
  }
  if (status === "sent") {
    await admin.from("activities").insert({ lead_id: lead.id, actor_id: o.senderId, kind: "msg", text: o.note || (template ? `Template: ${template.name}` : shown.slice(0, 120)), data: { channel: "whatsapp", ...(o.data || {}) } });
    await admin.from("leads").update({ updated_at: new Date().toISOString() }).eq("id", lead.id);
  }
  return { msg, status, error };
}

/* ------------------------------------------------------------------ */
/* Nurture sequences                                                  */
/* ------------------------------------------------------------------ */
const istHour = () => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
async function cronAllowed(req: Request): Promise<boolean> {
  const t = req.headers.get("x-cron-token") || "";
  if (!t) return false;
  const { data } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
  return !!data?.value?.token && data.value.token === t;
}
export function fillLeadVars(text: string, v: Obj): string {
  return String(text || "").replace(/\{(first_name|name|city|program|course|fee|duration|timing|dates|venue|certificate|payment|company|agent|phone|address|video_note|video)\}/g, (_m, k) => String(v[k] ?? ""));
}
/* ------------------------------------------------------------------ */
/* Away message: an automatic reply to a lead who writes outside office hours or on a holiday   */
/* Automations → Away message (settings.data.away: on, text, start "09:30", end "19:00",          */
/* days [1..6] with 0 = Sunday, holidays "2026-12-25" one per line). At most once in 12 hours.   */
/* ------------------------------------------------------------------ */
const hm = (x: unknown, d: number) => { const m = String(x || "").match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : d; };
/** Is the office closed at this moment (India time)? Returns why, or "" when open. */
export function awayNow(a: Obj, at = Date.now()): string {
  const ist = new Date(at + 330 * 60e3);
  const day = ist.getUTCDay(), mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const ymd = ist.toISOString().slice(0, 10), dmy = `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}-${ymd.slice(0, 4)}`;
  const hol = String(a.holidays || "").split(/[\n,]+/).map((x) => x.trim().replace(/\//g, "-")).filter(Boolean);
  if (hol.some((h) => h === ymd || h === dmy || h.startsWith(ymd + " ") || h.startsWith(dmy + " "))) return "holiday";
  const days: number[] = Array.isArray(a.days) ? a.days.map(Number) : [1, 2, 3, 4, 5, 6];
  if (!days.includes(day)) return "closed day";
  const start = hm(a.start, 570), end = hm(a.end, 1140);
  if (mins < start || mins >= end) return "after hours";
  return "";
}
async function awayReply(b: Obj): Promise<Obj> {
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  const cfg = st?.data || {}, a = cfg.away || {};
  if (!a.on || !String(a.text || "").trim()) return { skipped: "off" };
  const why = awayNow(a);
  if (!why) return { skipped: "office open" };
  const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", b.account_id).maybeSingle();
  if (!acc || acc.provider === "qr") return { skipped: "not a company number" };
  const { data: lead } = await admin.from("leads").select("*").eq("id", b.lead_id).maybeSingle();
  if (!lead || lead.dnd) return { skipped: "no lead or do not contact" };
  const since = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
  const { count: sentAway } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("text", "Away message").gte("created_at", since(12));
  if (sentAway) return { skipped: "already sent" };
  // Someone on the team is answering this chat right now: no automatic reply
  const { count: live } = await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "out").not("sender_id", "is", null).gte("created_at", since(0.5));
  if (live) return { skipped: "team is replying" };
  let program = "";
  if (lead.campaign_id) { const { data: c } = await admin.from("campaigns").select("name").eq("id", lead.campaign_id).maybeSingle(); program = c?.name || ""; }
  const text = fillLeadVars(String(a.text), { first_name: firstNameOf(lead.name) || "there", name: lead.name || "", city: lead.city || "", program, course: program, company: cfg.company || "", phone: lead.phone || "" }).trim();
  const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", acc.id).maybeSingle();
  const r = await deliver(acc, s?.data || {}, lead, { text, params: [], senderId: null, note: "Away message" });
  return { sent: !r.error, why, error: r.error || null };
}

/* "Which city's training?": a chat with no program (just "Hello! Can I get more info on this?") is asked once, as a
   numbered list of the active programs. whatsapp-webhook reads the reply ("2", "Hyderabad", "2️⃣"…) with the options
   saved here, sets the program, and that program's welcome messages follow. Settings → Messaging can switch it off. */
export type ProgOption = { n: number; id: string; name: string; label: string; words: string[] };
export function programOptions(camps: Obj[], keywords: Obj = {}): ProgOption[] {
  return camps.filter((c) => c?.id && c?.name).sort((a, b) => String(a.name).localeCompare(String(b.name))).map((c, i) => {
    const name = String(c.name);
    const city = (name.split(/\s[-–]\s/).pop() || name).trim();
    const course = /solar/i.test(name) ? "Solar Power Installation" : /audit/i.test(name) ? "Gold Audit & Appraisal" : "Gold Appraisal";
    const lang = String(c.language || "").trim() || (/mumbai/i.test(city) ? "Hindi" : "");
    // the course's own words too ("gold", "audit", "solar"), so "Trichy solar" or "2 gold" picks one of two Trichy programs
    const courseWords = /solar/i.test(name) ? ["solar", "சோலார்"] : /audit/i.test(name) ? ["audit", "gold"] : ["gold", "appraisal"];
    const words = [city, ...courseWords, ...String(keywords[c.id] || "").split(",")].map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 3);
    return { n: i + 1, id: String(c.id), name, label: `${city} – ${course}${lang ? ` (${lang})` : ""}`, words: [...new Set(words)] };
  });
}
export function askProgramText(firstName: string, opts: ProgOption[]): string {
  return [`Hi ${firstName || "there"}, thank you for your interest in our training 🙏`,
    "Which city's training would you like to join? Please reply with the number:", "",
    ...opts.map((o) => `${o.n}. ${o.label}`)].join("\n");
}
async function askProgram(b: Obj): Promise<Obj> {
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  const cfg = st?.data || {};
  if (cfg.askProgram?.on === false) return { skipped: "off" };
  const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", b.account_id).maybeSingle();
  if (!acc || acc.provider === "qr") return { skipped: "not a company number" };
  const { data: lead } = await admin.from("leads").select("*").eq("id", b.lead_id).maybeSingle();
  if (!lead || lead.dnd || lead.contact_only || lead.campaign_id || ["won", "lost"].includes(lead.stage)) return { skipped: "has a program, or closed" };
  const { count: asked } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_program", "is", null);
  if (asked) return { skipped: "already asked" };
  // Someone on the team is answering this chat right now: no automatic question
  const { count: live } = await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "out")
    .not("sender_id", "is", null).gte("created_at", new Date(Date.now() - 1800e3).toISOString());
  if (live) return { skipped: "team is replying" };
  const { data: camps } = await admin.from("campaigns").select("id,name,language,details").eq("active", true);
  const opts = programOptions((camps || []).filter((c: Obj) => !isOthers(c)), cfg.waKeywords || {});
  if (opts.length < 2) return { skipped: "fewer than two programs" };
  // Claim the question first: two messages arriving together must not both ask it
  const { data: claim } = await admin.from("activities").insert({ lead_id: lead.id, kind: "note", text: "Waiting for their reply: which city's training they want",
    data: { ask_program: opts.map((o) => ({ n: o.n, id: o.id, name: o.name, words: o.words })) } }).select("id").single();
  if (!claim) return { skipped: "could not save the question" };
  const { data: first } = await admin.from("activities").select("id").eq("lead_id", lead.id).not("data->ask_program", "is", null).order("created_at").order("id").limit(1);
  if (first?.[0]?.id !== claim.id) { await admin.from("activities").delete().eq("id", claim.id); return { skipped: "already asked" }; }
  const text = askProgramText(firstNameOf(lead.name), opts);
  const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", acc.id).maybeSingle();
  const r = await deliver(acc, s?.data || {}, lead, { text, params: [], senderId: null, note: "Asked on WhatsApp which city's training they want (automatic)" });
  if (r.error) { await admin.from("activities").delete().eq("id", claim.id); return { sent: false, error: r.error }; }
  return { sent: true };
}

/* Dates and fee: once a chat has picked its city from "Which city's training?", it is asked (one question at a time) whether
   it can attend the next batch in the Training calendar and whether the fee is OK, then thanked. whatsapp-webhook reads the
   answers ("1", "Yes", "next batch"…) into the lead's screen_dates / screen_fee, the same answers a Facebook form gives,
   which set its priority for calling, and calls this again for the next question. Answers are marked auto_answer, so they
   don't stop the program's welcome messages. Settings → Messaging switches it off (askProgram.screening). */
/** The "Others" campaign (another city, job seekers…): no welcome messages, never offered in the city question. */
export const isOthers = (c: Obj) => String(c?.details?.kind || "") === "others" || /^others?$/i.test(String(c?.name || "").trim());
const TB_CITY: Obj = { chn: "Chennai", chennai: "Chennai", vjw: "Vijayawada", vijayawada: "Vijayawada", hyd: "Hyderabad", hyderabad: "Hyderabad",
  mum: "Mumbai", mumbai: "Mumbai", mys: "Mysuru", mysuru: "Mysuru", mysore: "Mysuru",
  try: "Trichy", trichy: "Trichy", trichi: "Trichy", tiruchy: "Trichy", tiruchi: "Trichy", tiruchirappalli: "Trichy" };
/** Does a Training calendar batch ("MSME GAC CHN", "MSME GAA MUMBAI") belong to this program? Same rule as the website's batch cards. */
export function batchForProgram(title: string, campName: string): boolean {
  const w = String(title || "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const city = String(w.map((x) => TB_CITY[x]).find(Boolean) || "");
  const kind = (w.includes("spi") || w.includes("solar")) ? "spi" : w.includes("gjsci") ? "gjsci" : (w.includes("gaa") || w.includes("audit")) ? "gaa" : "gac";
  const n = String(campName || "").toLowerCase();
  return !!city && n.includes(city.toLowerCase().slice(0, 6)) &&
    (kind === "spi" ? /solar/.test(n) : kind === "gaa" ? /audit/.test(n) : kind === "gjsci" ? /gjsci/.test(n) : !/audit|gjsci|solar/.test(n));
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-21", "2026-12-24" → "21–24 Dec 2026" (as on the Training calendar). */
export function batchDates(a: string, b?: string): string {
  const [y1, m1, d1] = String(a).split("-").map(Number), [y2, m2, d2] = String(b || a).split("-").map(Number);
  if (y1 === y2 && m1 === m2) return d1 === d2 ? `${d1} ${MON[m1 - 1]} ${y1}` : `${d1}–${d2} ${MON[m1 - 1]} ${y1}`;
  return `${d1} ${MON[m1 - 1]}${y1 === y2 ? "" : " " + y1} – ${d2} ${MON[m2 - 1]} ${y2}`;
}
async function nextBatch(campName: string): Promise<string> {
  const today = new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);   // India date: a batch starting today is too late
  const { data } = await admin.from("training_batches").select("title,starts,ends").gt("starts", today).order("starts").limit(40);
  const b = (data || []).find((x: Obj) => /\b(msme|gjsci)\b/i.test(x.title) && batchForProgram(x.title, campName));   // else it is a training held for one company (batch_program)
  return b ? batchDates(b.starts, b.ends) : "";
}
/** An example answer near the program's city, so the reply comes as "town, state". */
export function placeExample(campName: string, language: string): string {
  const n = String(campName || "").toLowerCase(), lg = String(language || "").toLowerCase();
  if (/hyderabad/.test(n)) return "Warangal, Telangana";
  if (/vijayawada/.test(n) || lg === "telugu") return "Guntur, Andhra Pradesh";
  if (/mysuru|mysore|bengaluru|bangalore/.test(n) || lg === "kannada") return "Mandya, Karnataka";
  if (/mumbai|pune/.test(n) || lg === "marathi" || lg === "hindi") return "Thane, Maharashtra";
  if (lg === "malayalam") return "Palakkad, Kerala";
  return "Madurai, Tamil Nadu";
}
/** "Where do you live?" (on its own, or as the last screening question). */
export function placeText(o: Obj): string {
  const eg = `Please reply with your town or city and state, for example: *${o.example || "Madurai, Tamil Nadu"}*`;
  if (o.screen) return [...(o.thank ? [`Thank you${o.first ? " " + o.first : ""} 🙏`] : []), "One more question: where do you live?", eg].join("\n");
  return [`${o.first ? `Hi ${o.first}, may` : "May"} we know where you live? 🙏`, eg].join("\n");
}
/** First name for a greeting, or "" when there is no real name ("WhatsApp 1234", "New caller 1234", "Unnamed", ".", an email
 *  address, a saying such as "I love my family", a company). web/app.js has the same rule (firstName). */
const NO_NAME = /^(whatsapp|new caller|unnamed|unknown|no name|hi|hello|ok|yes|no)[\s\d]*$|\S@\S|\b(my|is|am|the|love|life|family|army|number|rules?|work|namah|business|group|marketing|school|college|estate|jewel\w*|gold|limited|ltd|pvt|enterprises?|traders?|company|computers?|engineering|management|stores?|shop|fashions?|finance|bank|services|solutions|academy|institute)\b/i;
export function firstNameOf(name: string): string {
  const nm = String(name || "").normalize("NFKC").trim();
  if (NO_NAME.test(nm)) return "";
  // "Kesavan.c" → Kesavan, "S Kumar" → Kumar, "Dr. A Rao" → Rao, "ramesh0074" → ramesh: the first part that isn't an initial or a title
  const parts = nm.split(/[\s.]+/).map((w) => w.replace(/(\p{L})\d.*$/u, "$1").replace(/[^\p{L}\p{M}\u200c\u200d'-]|[\ufe00-\ufe0f]/gu, "").replace(/^\P{L}+|['\u200c\u200d-]+$/gu, ""))
    .filter((w) => w.length > 1 && !/^(dr|mr|mrs|ms|miss|prof|adv|advocate|er|ca|smt)$/i.test(w));
  return parts.find((w) => w.length > 2) || parts[0] || "";
}
export function screenText(step: string, o: Obj): string {
  const hi = `Thank you${o.first ? " " + o.first : ""} 🙏`;
  if (step === "dates") return [hi, `The next ${o.city} batch is on ${o.dates}.`, "Can you attend these dates? Please reply with the number:", "",
    "1. Yes", "2. I'll join the next batch", "3. No"].join("\n");
  if (step === "fee") return [...(o.thank ? [hi] : []), `The course fee is ${o.fee}.`, "Is the fee OK for you? Please reply with the number:", "",
    "1. Yes", "2. I'd like to discuss it", "3. No"].join("\n");
  if (step === "place") return placeText({ ...o, screen: true });
  return "Thank you 🙏 Our team will contact you shortly.";
}
async function askScreen(b: Obj): Promise<Obj> {
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  const cfg = st?.data || {};
  if (cfg.askProgram?.on === false || cfg.askProgram?.screening === false) return { skipped: "off" };
  const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", b.account_id).maybeSingle();
  if (!acc || acc.provider === "qr") return { skipped: "not a company number" };
  const { data: lead } = await admin.from("leads").select("*").eq("id", b.lead_id).maybeSingle();
  if (!lead || lead.dnd || lead.contact_only || !lead.campaign_id || ["interested", "negotiation", "won", "lost"].includes(lead.stage)) return { skipped: "no program, or further along" };
  const { data: camp } = await admin.from("campaigns").select("id,name,active,details").eq("id", lead.campaign_id).maybeSingle();
  if (!camp || camp.active === false || isOthers(camp)) return { skipped: "not a training program" };
  // Only chats that were asked "Which city's training?": this follows their answer
  const { count: askedCity } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_program", "is", null);
  if (!askedCity) return { skipped: "not from the city question" };
  const { data: prev } = await admin.from("activities").select("data").eq("lead_id", lead.id).not("data->ask_screen", "is", null);
  const asked = new Set((prev || []).map((a: Obj) => String(a.data?.ask_screen?.step || "")));
  const noPlace = !String(lead.state || "").trim() && !String(lead.city || "").trim();
  if ((asked.has("dates") && !lead.screen_dates) || (asked.has("fee") && !lead.screen_fee) || (asked.has("place") && noPlace)) return { skipped: "waiting for their answer" };
  const city = (String(camp.name).split(/\s[-–]\s/).pop() || camp.name).trim();
  const fee = String(camp.details?.fee || "").replace(/\s*\n\s*/g, ", ").trim();
  const dates = lead.screen_dates || asked.has("dates") ? "" : await nextBatch(camp.name);
  // Where they live: asked last, unless already known or asked in this chat before (ask_place)
  let place = cfg.askPlace?.on !== false && !String(lead.state || "").trim() && !asked.has("place");
  if (place) {
    const { count } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_place", "is", null);
    place = !count;
  }
  const step = dates ? "dates" : lead.screen_dates !== "no" && !lead.screen_fee && !asked.has("fee") && fee ? "fee"
    : place ? "place" : asked.size && !asked.has("thanks") ? "thanks" : "";
  if (!step) return { skipped: "nothing to ask" };
  // Someone on the team is answering this chat right now: no automatic question
  const { count: live } = await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "out")
    .not("sender_id", "is", null).gte("created_at", new Date(Date.now() - 1800e3).toISOString());
  if (live) return { skipped: "team is replying" };
  const what = step === "dates" ? `can they attend the ${city} batch on ${dates}` : step === "fee" ? `is the fee (${fee}) OK`
    : step === "place" ? "where do they live (town or city, and state)" : "";
  // Claim the question first: two messages arriving together must not both ask it
  const { data: claim } = await admin.from("activities").insert({ lead_id: lead.id, kind: "note",
    text: what ? `Waiting for their reply: ${what}` : "Thanked them for their answers",
    data: { ask_screen: { step, camp: camp.id }, ...(step === "place" ? { ask_place: { via: "screen" } } : {}) } }).select("id").single();
  if (!claim) return { skipped: "could not save the question" };
  const { data: first } = await admin.from("activities").select("id").eq("lead_id", lead.id).eq("data->ask_screen->>step", step).order("created_at").order("id").limit(1);
  if (first?.[0]?.id !== claim.id) { await admin.from("activities").delete().eq("id", claim.id); return { skipped: "already asked" }; }
  const text = screenText(step, { first: firstNameOf(lead.name), city, dates, fee, thank: !asked.size, example: placeExample(camp.name, lead.language) });
  const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", acc.id).maybeSingle();
  const r = await deliver(acc, s?.data || {}, lead, { text, params: [], senderId: null,
    note: step === "dates" ? "Asked on WhatsApp whether they can attend the batch dates (automatic)" : step === "fee" ? "Asked on WhatsApp whether the fee is OK (automatic)"
      : step === "place" ? "Asked on WhatsApp where they live (automatic)" : "Thanked them on WhatsApp for their answers (automatic)" });
  if (r.error) { await admin.from("activities").delete().eq("id", claim.id); return { sent: false, error: r.error }; }
  return { sent: true, step };
}

/* "Where do you live?": asked once on WhatsApp when a lead has no State, about 40 seconds after their message (so it comes
   after the AI assistant's answer). whatsapp-webhook reads the reply ("Madurai", "Guntur, AP", "I am from Hosur") into the
   lead's City and State (public.lead_place_answer, supabase/city-state.sql). Chats in the "which city's training" flow are
   asked it as their last screening question instead. Settings → Messaging switches it off (askPlace.on). */
async function askPlace(b: Obj): Promise<Obj> {
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  const cfg = st?.data || {};
  if (cfg.askPlace?.on === false) return { skipped: "off" };
  const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", b.account_id).maybeSingle();
  if (!acc || acc.provider === "qr") return { skipped: "not a company number" };
  const { data: lead } = await admin.from("leads").select("*").eq("id", b.lead_id).maybeSingle();
  if (!lead || lead.dnd || lead.contact_only || ["won", "lost"].includes(lead.stage)) return { skipped: "not an open lead" };
  if (String(lead.state || "").trim()) return { skipped: "state known" };
  const { count: before } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_place", "is", null);
  if (before) return { skipped: "already asked" };
  if (cfg.askProgram?.on !== false && cfg.askProgram?.screening !== false) {
    const { count: askedCity } = await admin.from("activities").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).not("data->ask_program", "is", null);
    if (askedCity) return { skipped: "asked with the screening questions" };
  }
  // A free text message is allowed only within 24 hours of their last message
  const { data: lastIn } = await admin.from("wa_messages").select("created_at").eq("lead_id", lead.id).eq("direction", "in").order("created_at", { ascending: false }).limit(1);
  if (!lastIn?.length || Date.now() - Date.parse(lastIn[0].created_at) > 23 * 3600e3) return { skipped: "no recent message from them" };
  // Someone on the team is answering this chat right now: no automatic question
  const { count: live } = await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "out")
    .not("sender_id", "is", null).gte("created_at", new Date(Date.now() - 1800e3).toISOString());
  if (live) return { skipped: "team is replying" };
  // Claim the question first: two messages arriving together must not both ask it
  const { data: claim } = await admin.from("activities").insert({ lead_id: lead.id, kind: "note",
    text: "Waiting for their reply: where do they live (town or city, and state)", data: { ask_place: { via: "chat" } } }).select("id").single();
  if (!claim) return { skipped: "could not save the question" };
  const { data: first } = await admin.from("activities").select("id").eq("lead_id", lead.id).not("data->ask_place", "is", null).order("created_at").order("id").limit(1);
  if (first?.[0]?.id !== claim.id) { await admin.from("activities").delete().eq("id", claim.id); return { skipped: "already asked" }; }
  const { data: camp } = lead.campaign_id ? await admin.from("campaigns").select("name").eq("id", lead.campaign_id).maybeSingle() : { data: null };
  const text = placeText({ first: firstNameOf(lead.name), example: placeExample(camp?.name || "", lead.language) });
  const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", acc.id).maybeSingle();
  const r = await deliver(acc, s?.data || {}, lead, { text, params: [], senderId: null, note: "Asked on WhatsApp where they live (automatic)" });
  if (r.error) { await admin.from("activities").delete().eq("id", claim.id); return { sent: false, error: r.error }; }
  return { sent: true };
}

/* ------------------------------------------------------------------ */
/* Training video: a program's details can hold a video link (Campaigns → Edit → Training video). Someone who   */
/* enquired and wrote to us in the last 24 hours gets it as its own message; others get it inside the first     */
/* welcome message ({video_note}, below).                                                                       */
/* ------------------------------------------------------------------ */
const VIDEO_LINE: Obj = {
  Tamil: "பயிற்சி, சான்றிதழ், கட்டணம் பற்றிய முழு விவரங்கள் இந்த வீடியோவில் உள்ளன.",
  Telugu: "శిక్షణ, సర్టిఫికేట్, ఫీజు గురించిన పూర్తి వివరాలు ఈ వీడియోలో ఉన్నాయి.",
  Kannada: "ತರಬೇತಿ, ಪ್ರಮಾಣಪತ್ರ ಮತ್ತು ಶುಲ್ಕದ ಸಂಪೂರ್ಣ ವಿವರಗಳು ಈ ವೀಡಿಯೊದಲ್ಲಿವೆ.",
  Hindi: "ट्रेनिंग, सर्टिफिकेट और फीस की पूरी जानकारी इस वीडियो में है।",
};
export function videoText(o: { course: string; video: string; language?: string }): string {
  return [`🎥 *${o.course || "Our"} training – full details*`, `This video explains the complete training, the certificate and the fees:\n${o.video}`,
    VIDEO_LINE[String(o.language || "").trim()] || "", "Any questions? Just reply here."].filter(Boolean).join("\n\n");
}
/** A run must end by itself: Supabase stops a long one half-way, and the person being sent to at that moment would be lost.
 *  True after a minute, or when one person took more than 20 seconds (the provider is slow or down). The rest goes with the next run. */
const runClock = () => { const t0 = Date.now(); let prev = Infinity; return () => { const now = Date.now(), late = now - t0 > 60e3 || now - prev > 20e3; prev = now; return late; }; };
async function sendCourseVideos(late: () => boolean): Promise<number> {
  const { data, error } = await admin.rpc("course_video_due", { p_limit: 20 });
  if (error) { console.error("course_video_due:", error.message); return 0; }
  const accs: Obj = {};
  let sent = 0;
  for (const v of (data || []) as Obj[]) {
    if (late()) break;
    if (!(v.account_id in accs)) {
      const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", v.account_id).maybeSingle();
      const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", v.account_id).maybeSingle();
      accs[v.account_id] = acc ? { acc, sec: s?.data || {} } : null;
    }
    const a = accs[v.account_id];
    const { data: lead } = await admin.from("leads").select("id,name,phone,dnd").eq("id", v.lead_id).maybeSingle();
    if (!a || !lead || lead.dnd) continue;
    const r = await deliver(a.acc, a.sec, lead, { text: videoText({ course: v.course, video: v.video, language: v.language }), params: [], senderId: null, note: "Training video sent (automatic)" });
    if (r.status === "sent") sent++;
  }
  return sent;
}

/* ------------------------------------------------------------------ */
/* The poster for people who write first: a new lead who writes to us before the first welcome message went out   */
/* (right after a form, with a second message in the chat, or at night) gets that message as a normal chat        */
/* message, the poster with the dates, the venue and the fee. The rest of the flow stops, as after every reply.   */
/* (The one message that opens a chat is stored before its program is known, so it does not count as a reply.)    */
/* Automations → "Poster for people who write first" (settings.data.nurture.poster, on unless it is false).       */
/* ------------------------------------------------------------------ */
/** A template's words as a normal message: it has no button, so "Tap *Reserve my seat* or reply *YES*" becomes "Reply *YES*"
 *  (also "Tap below …" and the Telugu "press the button below or"). The page shows the same words: chatWords in web/app.js. */
export function chatText(body: string, params: string[]): string {
  const p = params.map((x) => String(x ?? "").replace(/\s+/g, " ").trim() || "-");
  return renderTemplate(body, p).replace(/\btap\s+\*[^*\n]+\*\s+or\s+reply\b/gi, "Reply").replace(/\btap\s+below\b[^\n]*/gi, "").replace(/క్రింది బటన్ నొక్కండి లేదా\s*/g, "").replace(/^[ \t]+|[ \t]+$/gm, "").trim().slice(0, 1024);   // WhatsApp's limit for the text under a picture
}
const NO_ANSWER = /did not answer within|answered 504/i;
/** Only once, while the chat is open, and not when the team already answered there or a picture is in the chat or on its way. */
async function posterFits(e: Obj, noCode = false): Promise<boolean> {   // noCode: the program's next batch has no payment code yet
  if (!e.seq.auto_enroll || e.step > 0 || e.last_sent_at) return false;
  const { data: l } = await admin.from("leads").select("stage,dnd").eq("id", e.lead.id).maybeSingle();   // as it is now: this run may have read it a minute ago
  if (!l || l.dnd || !["new", "contacted", "followup", "interested", ...(noCode ? ["negotiation"] : [])].includes(l.stage)) return false;   // "PAY": the payment message goes instead, if there is a code
  const { count } = await admin.from("wa_messages").select("id", { count: "exact", head: true })
    .eq("lead_id", e.lead.id).eq("account_id", e.seq.account_id).eq("direction", "in").gt("created_at", new Date(Date.now() - 23 * 3600e3).toISOString());   // normal messages are allowed for 24 hours
  if (!count) return false;
  const { data, error } = await admin.from("wa_messages").select("sender_id,media_type,template_name,status,error,body")
    .eq("lead_id", e.lead.id).eq("direction", "out");
  if (error) { console.error("poster:", error.message); return false; }
  const out = (data || []).filter((m: Obj) => m.status !== "failed" || NO_ANSWER.test(m.error || ""));   // without an answer it may have arrived all the same: nobody gets it twice
  if (out.some((m: Obj) => m.sender_id || m.media_type === "image")) return false;
  // messages with a picture that were sent, or that go out to them right now (the payment QR, an announcement of the batch)
  const { data: also } = await admin.from("nurture_enrollments").select("step,seq:nurture_sequences(active,steps)")
    .eq("lead_id", e.lead.id).eq("status", "active").neq("id", e.id).lte("next_at", new Date().toISOString());
  const names = [...new Set(out.map((m: Obj) => m.template_name || String(m.body || "").match(/^Template: (\S+)/)?.[1]).filter(Boolean))];   // "Template: …" = sent from Interakt's own campaign page
  let ids = (also || []).map((x: Obj) => x.seq?.active && x.seq.steps?.[x.step]?.template_id).filter(Boolean);
  if (noCode && ids.length) {   // a payment message without a code waits: it is not on its way
    const { data: t } = await admin.from("wa_templates").select("id,name,header_type").in("id", ids);
    ids = (t || []).filter((x: Obj) => !isPayment(x)).map((x: Obj) => x.id);
  }
  const pics = async (col: string, vals: unknown[]) => vals.length ? (await admin.from("wa_templates").select("id", { count: "exact", head: true }).in(col, vals).eq("header_type", "image")).count || 0 : 0;
  return !(await pics("name", names)) && !(await pics("id", ids));
}

/* MSME makes a new payment page for every batch and closes it when the batch starts, so a payment message takes the code of the
   program's next batch at the moment it is sent (supabase/batch-files.sql). null = a program without batches in the calendar. */
const isPayment = (t: Obj) => t.header_type === "image" && /^payment/i.test(String(t.name || ""));
const NO_CODE = "Waiting for the payment code";   // payment_release() in the database looks for these words
async function paymentOf(campaign: unknown, seen: Obj): Promise<Obj | null> {
  const id = String(campaign || "");
  if (!id) return null;
  if (id in seen) return seen[id];
  const { data, error } = await admin.rpc("program_payment", { p_campaign: id });
  if (error) throw new Error(`program_payment: ${error.message}`);
  if (!data?.missing) seen[id] = data || null;   // "no code" is asked again for every person: a manager may add it during this run
  return data || null;
}
/** A flow made by hand that belongs to no program: a payment message whose words name a city is about that city's program, whatever
 *  program the lead is in. (All of them name Chennai as well: MSME's office, and where a bank draft is payable.) "" = a general one. */
async function programOfTemplate(tpl: Obj, words: string, stages: Obj): Promise<string> {
  const { data: flows, error: fErr } = await admin.from("nurture_sequences").select("id,steps").in("id", Object.values(stages).map((s) => (s as Obj)?.negotiation).filter(Boolean));   // on or off
  const { data: all, error } = await admin.from("campaigns").select("id,name");
  if (fErr || error) throw new Error((fErr || error)!.message);
  const uses = (c: Obj) => (flows || []).some((q: Obj) => q.id === stages[c.id]?.negotiation && Array.isArray(q.steps) && q.steps.some((x: Obj) => x.template_id === tpl.id));
  const named = (L: Obj[], said: string): Obj | undefined => {   // the city, and the course when two programs are in that city
    const text = said.replace(/(MSME|TDC|payable at),?\s+Chennai/gi, "").toLowerCase();
    const part = (c: Obj) => String(c.name || "").toLowerCase().split(/\s[-–]\s/).map((x) => x.trim());
    const hit = L.filter((c) => part(c)[1] && text.includes(part(c)[1])), both = hit.filter((c) => text.includes(part(c)[0]));
    return both.length === 1 ? both[0] : hit.length === 1 ? hit[0] : undefined;   // several cities: everybody's own program
  };
  return (named((all || []).filter(uses), String(tpl.body || "")) || named(all || [], words))?.id || "";
}

async function runNurture(): Promise<Obj> {
  const late = runClock();
  const { data: st, error: stErr } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  if (stErr) throw new Error(stErr.message);   // without the settings nobody knows whose code "Payment - CHN" carries
  const cfg: Obj = st?.data || {};
  const nu: Obj = cfg.nurture || {};
  const h = istHour(), from = Number(nu.startHour ?? 9), to = Number(nu.endHour ?? 20);
  if (h < from || h >= to) return { skipped: `Outside sending hours (${from}:00–${to}:00 IST)` };
  // First, so that a long run of other messages can't overlap with the next run and send it twice
  const videos = await sendCourseVideos(late).catch((e) => { console.error("training video:", e); return 0; });
  late();   // a slow video must not take the turn of the messages as well
  const nowIso = new Date().toISOString();
  // Only flows that are on: people of a flow that is switched off wait outside the queue, or 100 of them would block everyone else
  const { data: on, error: onErr } = await admin.from("nurture_sequences").select("id,steps").eq("active", true);
  if (onErr) throw new Error(onErr.message);
  const ids = (on || []).map((q: Obj) => q.id);
  const { data: due, error } = await admin.from("nurture_enrollments")
    .select("*, seq:nurture_sequences(*), lead:leads(id,name,phone,city,stage,dnd,campaign_id,assigned_to)")
    .eq("status", "active").in("sequence_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]).lte("next_at", nowIso).order("next_at").limit(100);
  if (error) throw new Error(error.message);
  const out = { sent: 0, failed: 0, stopped: 0, done: 0, waiting: 0, paused: 0, posters: 0, videos };
  const names: Obj = {};
  const accounts: Obj = {};
  const payments: Obj = {};
  const stages: Obj = cfg.autoMsg?.campStages || {};
  for (const e of due || []) {
    if (late()) break;
    const set = (patch: Obj) => admin.from("nurture_enrollments").update(patch).eq("id", e.id);
    const stop = async (reason: string) => { await set({ status: "stopped", stop_reason: reason }); out.stopped++; };
    const seq = e.seq, lead = e.lead;
    if (!seq || !lead) { await stop("Sequence or lead removed"); continue; }
    if (!seq.active) { out.waiting++; continue; }            // paused: keep the lead waiting
    if (lead.dnd) { await stop("Marked do not call"); continue; }
    // Converted leads only get sequences made for paid students ("Paid students – day-before reminder"); Lost leads only
    // get batch announcements sent to them on purpose (include_lost)
    if ((lead.stage === "won" && !seq.include_won) || (lead.stage === "lost" && !seq.include_lost)) { await stop(lead.stage === "won" ? "Converted" : "Lost"); continue; }
    let inChat = false;   // they wrote before their first message went out: it goes into the open chat (below)
    if (seq.stop_on_reply) {
      const { count } = await admin.from("wa_messages").select("id", { count: "exact", head: true })
        .eq("lead_id", lead.id).eq("direction", "in").eq("auto_answer", false).gt("created_at", e.enrolled_at);   // answers to the dates/fee questions don't count
      if (count) {
        let noCode = false;
        try { noCode = !!(await paymentOf(seq.campaign_id || lead.campaign_id, payments))?.missing; } catch (err) { console.error(err); }
        inChat = nu.poster !== false && await posterFits(e, noCode);
        if (!inChat) { await stop("Replied on WhatsApp"); continue; }
      }
    }
    const steps: Obj[] = Array.isArray(seq.steps) ? seq.steps : [];
    const step = steps[e.step];
    // After the last message the lead is due for a call now, unless a call is already planned for later
    const callNow = async () => { if (seq.end_followup) await admin.from("leads").update({ next_follow_up_at: nowIso }).eq("id", lead.id).or(`next_follow_up_at.is.null,next_follow_up_at.lt.${nowIso}`); };
    if (!step) { await set({ status: "done" }); out.done++; await callNow(); continue; }
    if (!seq.account_id) { await stop("The sequence has no WhatsApp number"); continue; }
    if (!step.template_id) { await stop(`Step ${e.step + 1} has no template`); continue; }
    // Something could not be read: again in ten minutes. Not at once, or 100 people whose read keeps failing would block everyone else
    const later = () => { out.waiting++; return set({ next_at: new Date(Date.now() + 6e5).toISOString() }).eq("step", e.step).eq("status", "active").lte("next_at", nowIso); };
    const { data: tpl, error: tErr } = await admin.from("wa_templates").select("*").eq("id", step.template_id).maybeSingle();
    if (tErr) { console.error("template:", tErr.message); await later(); continue; }
    if (!tpl || tpl.account_id !== seq.account_id) { await stop(`Step ${e.step + 1}: template not found for this number`); continue; }
    if (!accounts[seq.account_id]) {
      const { data: acc, error: aErr } = await admin.from("wa_accounts").select("*").eq("id", seq.account_id).maybeSingle();
      const { data: s, error: sErr } = await admin.from("wa_secrets").select("data").eq("account_id", seq.account_id).maybeSingle();
      if (aErr || sErr) { console.error("account:", (aErr || sErr)!.message); await later(); continue; }
      accounts[seq.account_id] = acc ? { acc, sec: s?.data || {} } : null;
    }
    const a = accounts[seq.account_id];
    if (!a) { await stop("WhatsApp number not found"); continue; }
    const picture = String(step.header_url || tpl.header_url || "").trim();
    if (inChat && !(tpl.header_type === "image" && /^https:\/\//i.test(picture))) { await stop("Replied on WhatsApp"); continue; }   // no poster to send
    // On to the next step (or finish), but only if nothing changed since this run read the person: another run, or an admin who
    // saved the flow meanwhile, must not make a message go twice. minWait keeps two steps at least an hour apart after a real
    // send. Someone who gets this one later than a night explains (the closed hours and one hour more: the flow was off) gets the
    // next day's message a day later, not the same day. Messages for the same day, such as the payment QR, still follow.
    const next = steps[e.step + 1];
    const behind = !!next && Number(next.day || 0) > Number(step.day || 0) && Date.now() - new Date(e.enrolled_at).getTime() - Number(step.day || 0) * 864e5 > (25.5 - to + from) * 3600e3;
    const advance = async (extra: Obj, minWait: number): Promise<boolean> => {
      const plan = next ? new Date(e.enrolled_at).getTime() + Number(next.day || 0) * 864e5 : 0;
      const at = next ? Math.max(plan, Date.now() + (minWait && behind ? 864e5 : minWait)) : 0;
      const { data: mine, error: mErr } = await admin.from("nurture_enrollments")
        .update({ step: e.step + 1, attempts: 0, last_error: null, ...(next ? { next_at: new Date(at).toISOString() } : { status: "done" }), ...extra })
        .eq("id", e.id).eq("step", e.step).eq("status", "active").lte("next_at", nowIso).select("id");
      if (mErr) { console.error("nurture claim:", mErr.message); return false; }
      return !!mine?.length;
    };
    const finish = async () => { if (next) return; out.done++; await callNow(); };
    // A message they already had from this flow (an admin moved it to a later day) is not sent again. The template's id counts,
    // because the English and the Hindi version of a message have the same name
    if ((e.step > 0 || e.last_sent_at) && steps.filter((x) => x.template_id === step.template_id).length === 1) {
      const { data: had } = await admin.from("activities").select("text,data").eq("lead_id", lead.id).eq("kind", "msg").gte("created_at", e.enrolled_at).like("text", "Nurture: %");
      if ((had || []).some((x: Obj) => (x.data?.tpl ? x.data.tpl === tpl.id : String(x.text).endsWith(`(${tpl.name})`)) && (x.data?.seq ? x.data.seq === seq.id : String(x.text).startsWith(`Nurture: ${seq.name} · `)))) {
        if (await advance({}, 0)) await finish();
        continue;
      }
    }
    // A payment message: the code of the next batch of the flow's program ("Payment - CHN" is always about Chennai, whatever
    // program the lead is in). No code yet: a welcome flow goes on, and the lead gets the code as soon as a manager adds it.
    // An announcement keeps the picture that was chosen for its batch.
    let code = "";
    if (isPayment(tpl) && !/^Announcement/.test(String(seq.name || ""))) {
      const own = Object.keys(stages).filter((c) => stages[c]?.negotiation === seq.id);
      let pay: Obj | null;
      try {
        const program = seq.campaign_id || (own.includes(String(lead.campaign_id)) ? lead.campaign_id : own[0]) || await programOfTemplate(tpl, String(step.params ?? ""), stages) || lead.campaign_id;
        // moved to another program that has a payment message of its own: that one goes out, not the code of the program they left
        const left = seq.auto_enroll && lead.campaign_id && String(lead.campaign_id) !== String(program) && stages[String(lead.campaign_id)]?.negotiation;
        pay = left ? { missing: true } : await paymentOf(program, payments);
      } catch (err) { console.error(err); await later(); continue; }
      if (pay?.missing) {
        out.waiting++;
        if (!seq.auto_enroll) {   // not if the code came in meanwhile and payment_release() has just let them go
          await set({ next_at: new Date(Date.now() + 12 * 3600e3).toISOString(), last_error: NO_CODE }).eq("step", e.step).eq("status", "active").lte("next_at", nowIso);
          continue;
        }
        const then = next ? new Date(Math.max(new Date(e.enrolled_at).getTime() + Number(next.day || 0) * 864e5, Date.now() + (behind ? 864e5 : 0))).toISOString() : null;
        const { data: how, error: pErr } = await admin.rpc("payment_when_ready", { p_enrollment: e.id, p_step: e.step, p_next: then });
        if (pErr) { console.error("payment_when_ready:", pErr.message); await set({ next_at: new Date(Date.now() + 6e5).toISOString() }).eq("step", e.step).eq("status", "active"); }
        else if (how === "moved") await finish();
        continue;
      }
      code = String(pay?.qr || "");
      if (code) {
        // They got this very code from another flow since this one began ("Payment pending" in the first hour): not a second time,
        // unless WhatsApp refused it. It says so a moment after it took the message, so the activity alone proves nothing.
        const { data: had } = await admin.from("activities").select("created_at").eq("lead_id", lead.id).eq("kind", "msg").eq("data->>code", code).neq("data->>seq", seq.id)
          .gte("created_at", e.enrolled_at).order("created_at", { ascending: false }).limit(1);
        const { count } = had?.length ? await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "out").ilike("template_name", "payment%")
          .neq("status", "failed").gte("created_at", new Date(new Date(had[0].created_at).getTime() - 6e4).toISOString()) : { count: 0 };
        if (count) { if (await advance({}, 1)) await finish(); continue; }
      }
    }
    // WhatsApp blocked this person's last marketing message: the next one is blocked half the time too, so marketing
    // pauses for a week (supabase/wa-marketing-pause.sql). If the check itself fails, the message goes as usual.
    if (tpl.category === "MARKETING" && !inChat) {   // a normal message in an open chat is not a marketing message
      const { data: pz, error: pe } = await admin.rpc("nurture_pause_check", { p_enrollment: e.id });
      if (pe) console.error("nurture_pause_check:", pe.message);
      if (pz?.do) {
        out.paused++;
        if (pz.do === "wait") await set({ next_at: pz.until });
        else if (pz.do === "skip") { if (await advance({}, 0)) await finish(); }
        else await stop(pz.optout ? "WhatsApp pause: turned off marketing messages" : "WhatsApp pause: their last marketing message was blocked");
        continue;
      }
    }
    if (lead.assigned_to && !(lead.assigned_to in names)) {
      const { data: pr } = await admin.from("profiles").select("name").eq("id", lead.assigned_to).maybeSingle();
      names[lead.assigned_to] = pr?.name || "";
    }
    let program = "", det: Obj = {};
    if (lead.campaign_id) {
      const { data: c } = await admin.from("campaigns").select("*").eq("id", lead.campaign_id).maybeSingle();
      program = c?.name || ""; if (c?.details && typeof c.details === "object") det = c.details;
    }
    // "Only a few seats are left for …, To be announced": a later message about the dates is left out while no batch is planned (program_sync)
    if (e.step > 0 && det.dates === "To be announced" && String(step.params ?? "").includes("{dates}")) { if (await advance({}, 0)) await finish(); continue; }
    const line = (x: unknown) => String(x || "").replace(/\s*\n\s*/g, ", ");
    const video = /^https:\/\/\S+$/i.test(String(det.video || "").trim()) ? String(det.video).trim() : "";
    let videoNote = "";
    if (video && String(step.params ?? "").includes("{video_note}")) {
      const id = video.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/)([\w-]{6,})/)?.[1] || video;
      const { count } = e.step > 0
        // a later message brings the link only to people nobody sent it to yet (they enquired before the program had a video, or the first message was blocked)
        ? await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "out").neq("status", "failed").like("body", `%${id}%`)
        // the first one only when they can't get a normal message (sendCourseVideos)
        : await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("lead_id", lead.id).eq("direction", "in").gt("created_at", new Date(Date.now() - 23 * 3600e3).toISOString());
      if (!count) videoNote = ` 🎥 Full training video: ${video}`;
    }
    const vars = { video, video_note: videoNote, first_name: firstNameOf(lead.name) || "there", name: lead.name || "", city: lead.city || "", program,
      course: det.course || program, fee: line(det.fee), duration: line(det.duration), timing: line(det.timing), dates: line(det.dates), venue: line(det.venue), certificate: line(det.cert), payment: line(det.payment),
      company: cfg.company || "", agent: names[lead.assigned_to] || "", phone: lead.phone || "", address: line(seq.address || det.venue) };  // template values may not contain line breaks
    const params = String(step.params ?? "").split("|").map((x) => fillLeadVars(x.trim(), vars)).slice(0, Number(tpl.params) || 0);
    while (params.length < (Number(tpl.params) || 0)) params.push("");
    // After a failed try: again an hour later, three times at most. `put` gives the person back, unless the team stopped them meanwhile
    const tryLater = async (error: unknown, put: (patch: Obj) => PromiseLike<unknown>) => {
      out.failed++;
      // these never work on a second try: opted out, wrong number, template gone, chat closed. No answer from the provider: the
      // message may have arrived all the same, so one more try, not two
      const why = String(error || "");
      const attempts = /WhatsApp Opted|Phone Number & Country Code|No approved template|not messaged within/i.test(why) ? 3 : (e.attempts || 0) + (NO_ANSWER.test(why) ? 2 : 1);
      if (attempts >= 3) await put({ status: "stopped", stop_reason: `Could not send: ${why.slice(0, 200)}`, attempts, last_error: error });
      else await put({ attempts, last_error: error, next_at: new Date(Date.now() + 3600e3).toISOString() });
    };
    if (inChat) {
      const { data: mine } = await admin.from("nurture_enrollments").update({ status: "stopped", stop_reason: "Replied on WhatsApp", last_sent_at: nowIso, last_error: null })
        .eq("id", e.id).eq("step", 0).eq("status", "active").lte("next_at", nowIso).select("id");
      if (!mine?.length) continue;   // changed meanwhile
      let r: Obj;
      try { r = await deliver(a.acc, a.sec, lead, { text: chatText(tpl.body, params), media: { type: "image", url: code || picture, name: `Poster.${/\.png(\?|$)/i.test(code || picture) ? "png" : "jpg"}` }, params: [], senderId: null, note: "Poster sent (they wrote first)", data: { poster: seq.id } }); }
      catch (err) { r = { status: "failed", error: err instanceof Error ? err.message : String(err) }; }
      if (r.status === "sent") { out.posters++; out.stopped++; }
      else if (NO_ANSWER.test(String(r.error || ""))) out.failed++;   // it may have arrived all the same: not again
      else await tryLater(r.error, (patch) => admin.from("nurture_enrollments").update({ status: "active", stop_reason: null, last_sent_at: null, ...patch }).eq("id", e.id).eq("step", 0).eq("status", "stopped").eq("stop_reason", "Replied on WhatsApp"));
      continue;
    }
    if (!(await advance({ last_sent_at: nowIso }, 3600e3))) continue;   // changed meanwhile: the next run takes this person
    const back = (patch: Obj) => admin.from("nurture_enrollments").update({ step: e.step, status: "active", last_sent_at: e.last_sent_at || null, ignore_pause: !!e.ignore_pause, ...patch }).eq("id", e.id).eq("step", e.step + 1).eq("status", next ? "active" : "done");
    let r: Obj;
    try { r = await deliver(a.acc, a.sec, lead, { template: tpl, params, headerUrl: code || step.header_url || "", senderId: null, note: `Nurture: ${seq.name} · step ${e.step + 1} (${tpl.name})`, data: { seq: seq.id, tpl: tpl.id, ...(code ? { code } : {}) } }); }
    catch (err) { r = { status: "failed", error: err instanceof Error ? err.message : String(err) }; }
    if (r.status !== "sent") { await tryLater(r.error, back); continue; }
    out.sent++;
    await finish();
  }
  return out;
}

/* ------------------------------------------------------------------ */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b: Obj = await req.json().catch(() => ({}));
    if (b.action === "nurture_run" && await cronAllowed(req)) return json(await runNurture());
    if (b.action === "away_reply" && await cronAllowed(req)) return json(await awayReply(b));
    if (b.action === "ask_program" && await cronAllowed(req)) return json(await askProgram(b));
    if (b.action === "ask_screen" && await cronAllowed(req)) return json(await askScreen(b));
    if (b.action === "ask_place" && await cronAllowed(req)) return json(await askPlace(b));
    const userClient = createClient(SB_URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in again." }, 401);
    const { data: me } = await admin.from("profiles").select("*").eq("id", user.id).single();
    if (!me?.active) return json({ error: "Your account is not approved yet." }, 403);
    const isAdmin = me.role === "admin";
    const isMgr = isAdmin || me.role === "manager";

    const loadAccount = async (id: string) => {
      const { data: acc } = await admin.from("wa_accounts").select("*").eq("id", id).maybeSingle();
      if (!acc) throw new UserError("That WhatsApp number was not found.");
      const { data: s } = await admin.from("wa_secrets").select("data").eq("account_id", id).maybeSingle();
      return { acc, sec: (s?.data || {}) as Obj };
    };

    switch (b.action) {
      case "nurture_run": {
        if (!isAdmin) throw new UserError("Only admins can run nurture sequences.");
        return json(await runNurture());
      }
      case "status": {
        const { data } = await admin.from("wa_gateway").select("url,api_key").eq("id", 1).maybeSingle();
        return json({ gateway: !!(data?.url && data?.api_key), gatewayUrl: isAdmin ? data?.url || "" : "" });
      }
      case "set_gateway": {
        if (!isAdmin) throw new UserError("Only admins can change this.");
        const url = String(b.url || "").trim().replace(/\/+$/, "");
        if (url && !/^https:\/\//.test(url)) throw new UserError("The gateway address must start with https://");
        const row: Obj = { id: 1, url };
        if (b.api_key) row.api_key = String(b.api_key).trim();
        const { error } = await admin.from("wa_gateway").upsert(row);
        if (error) throw new Error(error.message);
        if (url) { const t = await gw("/instance/fetchInstances"); if (!t.ok) throw new UserError(`Saved, but the gateway did not answer correctly (${t.status}). Check the address and key.`); }
        return json({ ok: true });
      }
      case "save_account": {
        if (!isAdmin) throw new UserError("Only admins can connect company numbers.");
        if (!["meta", "twilio", "custom"].includes(b.provider)) throw new UserError("Unknown provider.");
        const row: Obj = { name: String(b.name || "WhatsApp").trim(), provider: b.provider, shared: b.shared !== false, phone: String(b.phone || ""), config: b.config || {}, updated_at: new Date().toISOString() };
        let id = b.id;
        if (id) { const { error } = await admin.from("wa_accounts").update(row).eq("id", id); if (error) throw new Error(error.message); }
        else { const { data, error } = await admin.from("wa_accounts").insert({ ...row, status: "connected" }).select("id").single(); if (error) throw new Error(error.message); id = data.id; }
        const secrets = Object.fromEntries(Object.entries(b.secrets || {}).filter(([, v]) => v !== "" && v != null));
        if (Object.keys(secrets).length) {
          const { data: old } = await admin.from("wa_secrets").select("data").eq("account_id", id).maybeSingle();
          await admin.from("wa_secrets").upsert({ account_id: id, data: { ...(old?.data || {}), ...secrets } });
        }
        let { data: acc } = await admin.from("wa_accounts").select("*").eq("id", id).single();
        // Interakt (or another provider) with a Meta token for making templates: find and check its WhatsApp account
        let note = "";
        if (acc.provider === "custom" && (secrets.meta_token || b.config?.waba_id || !acc.config?.waba_id)) {   // also when a saved token has no account yet
          const { data: sx } = await admin.from("wa_secrets").select("data").eq("account_id", id).maybeSingle();
          const tok = String(sx?.data?.meta_token || "");
          if (tok) {
            const w = await findWaba(acc, tok, String(acc.config?.waba_id || "").trim());
            note = w.note;
            if (w.waba !== acc.config?.waba_id) {
              ({ data: acc } = await admin.from("wa_accounts").update({ config: { ...acc.config, waba_id: w.waba } }).eq("id", id).select("*").single());
            }
          }
        }
        return json({ ok: true, note, account: acc, webhook_url: `${HOOK}?a=${acc.id}&t=${acc.webhook_token}`, verify_token: acc.webhook_token });
      }
      case "delete_account": {
        const { acc } = await loadAccount(b.id);
        if (!isAdmin && acc.owner_id !== me.id) throw new UserError("You can only remove your own WhatsApp.");
        if (acc.provider === "qr") { try { await gw(`/instance/logout/${encodeURIComponent(acc.config.instance)}`, "DELETE"); await gw(`/instance/delete/${encodeURIComponent(acc.config.instance)}`, "DELETE"); } catch { /* gateway may be gone */ } }
        await admin.from("wa_accounts").delete().eq("id", acc.id);
        return json({ ok: true });
      }
      case "sync_templates": {
        if (!isAdmin) throw new UserError("Only admins can sync templates.");
        const { acc, sec } = await loadAccount(b.account_id);
        return json({ count: await syncTemplates(acc, sec) });
      }
      case "create_template": {
        if (!isAdmin) throw new UserError("Only admins can create templates.");
        const { acc, sec } = await loadAccount(b.account_id);
        return json({ ok: true, template: await createMetaTemplate(acc, sec, b.template || {}) });
      }
      case "template_info":
      case "delete_template": {
        if (!isAdmin) throw new UserError("Only admins can do this.");
        const { data: tpl } = await admin.from("wa_templates").select("*").eq("id", b.template_id).maybeSingle();
        if (!tpl) throw new UserError("That template was not found.");
        const { acc, sec } = await loadAccount(tpl.account_id);
        if (b.action === "template_info") return json(await metaTemplateInfo(acc, sec, tpl));
        await deleteMetaTemplate(acc, sec, tpl);
        return json({ ok: true });
      }
      case "kumud_get": {
        if (!isAdmin) throw new UserError("Only admins can do this.");
        const k = await kumudLoad();
        return json({ phone: k.acc.phone, waba_id: k.acc.config.waba_id, has_token: !!k.tok });
      }
      case "kumud_save":
      case "kumud_templates":
      case "kumud_create":
      case "kumud_delete": {
        if (!isAdmin) throw new UserError("Only admins can manage Kumud's templates.");
        if (b.action === "kumud_save") return json(await kumudSave(b));
        if (b.action === "kumud_templates") return json({ templates: await kumudTemplates() });
        if (b.action === "kumud_create") return json({ ok: true, template: await kumudCreate(b.template || {}) });
        await kumudDelete(b);
        return json({ ok: true });
      }
      case "test_account": {
        if (!isAdmin) throw new UserError("Only admins can do this.");
        const { acc, sec } = await loadAccount(b.account_id);
        if (acc.provider === "meta") {
          const r = await fetch(`https://graph.facebook.com/${acc.config.api_version || "v23.0"}/${acc.config.phone_number_id}?fields=display_phone_number,verified_name,quality_rating`, { headers: { Authorization: `Bearer ${sec.token}` } });
          const j = await r.json(); if (!r.ok) throw new UserError(j?.error?.message || "Meta rejected the details");
          await admin.from("wa_accounts").update({ phone: j.display_phone_number || acc.phone, status: "connected" }).eq("id", acc.id);
          return json({ ok: true, message: `Connected: ${j.verified_name || ""} ${j.display_phone_number || ""} (quality ${j.quality_rating || "unknown"})` });
        }
        if (acc.provider === "twilio") {
          const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${acc.config.account_sid}.json`, { headers: { Authorization: "Basic " + btoa(`${acc.config.account_sid}:${sec.auth_token}`) } });
          const j = await r.json(); if (!r.ok) throw new UserError(j?.message || "Twilio rejected the details");
          return json({ ok: true, message: `Connected to Twilio account ${j.friendly_name || ""}` });
        }
        if (acc.provider === "qr") return json({ ok: true, message: `State: ${await qrState(acc)}` });
        return json({ ok: true, message: "Send a message to a test lead to check this provider." });
      }
      case "qr_start": {
        let { data: acc } = await admin.from("wa_accounts").select("*").eq("provider", "qr").eq("owner_id", me.id).maybeSingle();
        if (!acc) {
          const inst = `dialbook_${me.id.replace(/-/g, "").slice(0, 12)}`;
          const { data, error } = await admin.from("wa_accounts").insert({ name: `${me.name}'s WhatsApp`, provider: "qr", owner_id: me.id, shared: false, status: "setup", config: { instance: inst } }).select("*").single();
          if (error) throw new Error(error.message);
          acc = data;
        }
        return json(await qrConnect(acc));
      }
      case "qr_status": {
        const { acc } = await loadAccount(b.account_id);
        if (!isMgr && acc.owner_id !== me.id) throw new UserError("Not your WhatsApp.");
        return json({ state: await qrState(acc) });
      }
      case "qr_logout": {
        const { acc } = await loadAccount(b.account_id);
        if (!isAdmin && acc.owner_id !== me.id) throw new UserError("Not your WhatsApp.");
        await gw(`/instance/logout/${encodeURIComponent(acc.config.instance)}`, "DELETE");
        await admin.from("wa_accounts").update({ status: "disconnected" }).eq("id", acc.id);
        return json({ ok: true });
      }
      case "send": {
        const { data: lead } = await admin.from("leads").select("id,name,phone,assigned_to,dnd").eq("id", b.lead_id).maybeSingle();
        if (!lead) throw new UserError("Lead not found.");
        if (!isMgr && lead.assigned_to !== me.id) throw new UserError("This lead is not assigned to you.");
        if (lead.dnd) throw new UserError("This customer asked not to be contacted (Do not contact is on). Untick it on the lead first if they agreed again.");
        const { acc, sec } = await loadAccount(b.account_id);
        if (!acc.shared && acc.owner_id !== me.id) throw new UserError("You can only send from company numbers or your own WhatsApp.");
        const params: string[] = Array.isArray(b.params) ? b.params.map((p: unknown) => String(p ?? "")) : [];
        let template: Obj | undefined;
        if (b.template_id) {
          const { data: t } = await admin.from("wa_templates").select("*").eq("id", b.template_id).maybeSingle();
          if (!t || t.account_id !== acc.id) throw new UserError("That template does not belong to this number.");
          template = t;
        }
        let media: Media | undefined;
        if (!template && b.media) {
          const url = String(b.media.url || "").trim();
          if (!/^https:\/\//i.test(url)) throw new UserError("The file needs a public https link.");
          const type = ["image", "document", "video"].includes(b.media.type) ? b.media.type : "document";
          media = { type, url, name: String(b.media.name || url.split("/").pop() || "file").slice(0, 120) };
        }
        if (!template && !media && !String(b.text || "").trim()) throw new UserError("Type a message or pick a template.");
        const { msg, status, error } = await deliver(acc, sec, lead, { template, params, text: String(b.text || ""), headerUrl: b.header_url, media, senderId: me.id });
        if (status === "failed") return json({ error, message: msg }, 400);
        return json({ ok: true, message: msg });
      }
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
