// Dialbook Pro – "leadsources" edge function ("Verify JWT" OFF: it checks the sign-in itself). Admins only,
// except the 15-minute Facebook check, which the scheduler calls with its password (x-cron-token).
// Actions:
//   status                         → Facebook setup state and webhook addresses
//   fb_setup    { app_secret?, user_token?, api_version? }
//   fb_pages                       → every Facebook Page the token can manage
//   fb_connect  { page_ids: [] }   → subscribe Pages to lead ads and add them as sources
//   fb_forms    { source_id }      → lead forms on that Page
//   fb_fetch    { source_id, days } → pull recent leads (catch-up)
//   source_save { id?, kind, name, active, config }
//   source_delete { id }
//   test_lead   { source_id }      → creates a test lead through the assignment rules

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const HOOK = `${SB_URL}/functions/v1/leads-webhook`;
type Obj = Record<string, any>;
class UserError extends Error {}

async function fbConfig(): Promise<Obj> {
  const { data } = await admin.from("integration_secrets").select("value").eq("key", "facebook").maybeSingle();
  return data?.value || {};
}
/** Error text without any access token (network errors quote the whole link, token included). */
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/access_token=[^&\s"')]+/gi, "access_token=(hidden)");
/** fetch, tried once more after a short pause if the connection itself fails (e.g. "error sending request"). */
async function fetchRetry(url: string, init?: RequestInit): Promise<Response> {
  try { return await fetch(url, init); }
  catch { await new Promise((ok) => setTimeout(ok, 1500)); return await fetch(url, init); }
}
async function graph(path: string, token: string, ver: string, method = "GET"): Promise<Obj> {
  const sep = path.includes("?") ? "&" : "?";
  const r = await fetchRetry(`https://graph.facebook.com/${ver}/${path}${sep}access_token=${encodeURIComponent(token)}`, { method });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new UserError(j?.error?.message || `Facebook answered ${r.status}`);
  return j;
}
/** All lead forms of a Page (Meta gives at most a few hundred per page of results), newest first. */
async function pageForms(pageId: string, token: string, ver: string, fields = "id,name"): Promise<Obj[]> {
  const out: Obj[] = [];
  let next: string | null = `https://graph.facebook.com/${ver}/${pageId}/leadgen_forms?fields=${fields},created_time&limit=200&access_token=${encodeURIComponent(token)}`;
  for (let n = 0; next && n < 25; n++) {
    const r: Response = await fetchRetry(next);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new UserError(j?.error?.message || `Facebook answered ${r.status}`);
    out.push(...(j.data || []));
    next = j?.paging?.next || null;
  }
  return out.sort((a, b) => String(b.created_time || "").localeCompare(String(a.created_time || "")));
}
/* ---- A lead form not linked to a campaign: link it by the campaign's keywords (Campaigns → Edit → Keywords) ---- */
const kwWords = (s: string) => String(s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
/** The campaign one of whose keywords has all its words in the form name or the ad campaign name. The keyword with
 *  the most words wins (“Gold Audit Mumbai” beats “Mumbai”); two campaigns equally specific → none (ambiguous). */
export function campaignByFormKeywords(map: Record<string, string>, text: string): { id: string; kw: string } | null {
  const t = " " + kwWords(text).join(" ") + " ";
  if (!t.trim()) return null;
  const best: Record<string, { n: number; kw: string }> = {};
  for (const [cid, list] of Object.entries(map || {})) for (const raw of String(list || "").split(",")) {
    const w = kwWords(raw);
    if (!w.length || w.join("").length < 3 || !w.every((x) => t.includes(` ${x} `))) continue;
    if (!best[cid] || w.length > best[cid].n) best[cid] = { n: w.length, kw: raw.trim() };
  }
  const ranked = Object.entries(best).sort((a, b) => b[1].n - a[1].n);
  if (!ranked.length || (ranked[1] && ranked[1][1].n === ranked[0][1].n)) return null;
  return { id: ranked[0][0], kw: ranked[0][1].kw };
}
/** Finds the campaign for an unlinked form and saves the link on the lead source, so the Forms window shows it. */
async function linkFormByKeywords(srcId: string, formId: string, formName: string, adCampaign: string): Promise<string | null> {
  if (!formId) return null;
  const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
  const hit = campaignByFormKeywords(st?.data?.waKeywords || {}, `${formName} ${adCampaign || ""}`);
  if (!hit) return null;
  const { data: c } = await admin.from("campaigns").select("id,active").eq("id", hit.id).maybeSingle();
  if (!c || c.active === false) return null;
  const { data: cur } = await admin.from("lead_sources").select("config").eq("id", srcId).single();
  const cfg = cur?.config || {}; const forms = { ...(cfg.forms || {}) };
  if (forms[formId]?.campaign_id) return forms[formId].campaign_id;   // linked by hand meanwhile
  forms[formId] = { ...(forms[formId] || {}), name: formName || forms[formId]?.name || "", campaign_id: c.id, linked_by: `keyword “${hit.kw}”` };
  await admin.from("lead_sources").update({ config: { ...cfg, forms } }).eq("id", srcId);
  return c.id;
}

/* Meta's Lead Ads Testing Tool fills the form with "<test lead: dummy data for …>", so there is no real phone number.
 * Such a lead is still added, tagged "Test lead", with a number that cannot belong to anyone (+91 0000…). */
function metaTestLead(fieldData: Obj[], m: Obj, formName: string): boolean {
  const isTest = (fieldData || []).some((f: Obj) => (f.values || []).some((x: unknown) => /test lead|dummy data/i.test(String(x))));
  if (!isTest) return false;
  const t = new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  if (!m.name || /test lead|dummy data/i.test(m.name)) m.name = `Facebook test lead ${t}`;
  if (String(m.phone || "").replace(/\D/g, "").length < 6) m.phone = "+910000" + String(Math.floor(100000 + Math.random() * 899999));
  if (/test lead|dummy data/i.test(m.email || "") || !/@/.test(m.email || "")) m.email = "";
  if (/test lead|dummy data/i.test(m.city || "")) m.city = "";
  m.note = [`Test lead from Meta's Lead Ads Testing Tool${formName ? ` (form “${formName}”)` : ""}. Delete it after checking.`, m.note].filter(Boolean).join("\n");
  return true;
}

async function allPages(fb: Obj): Promise<Obj[]> {
  if (!fb.user_token) throw new UserError("Add your Facebook access token first.");
  const out: Obj[] = [];
  let next: string | null = `https://graph.facebook.com/${fb.api_version || "v23.0"}/me/accounts?fields=id,name,category,access_token,tasks&limit=100&access_token=${encodeURIComponent(fb.user_token)}`;
  while (next) {
    const r: Response = await fetch(next);
    const j = await r.json();
    if (!r.ok) throw new UserError(j?.error?.message || "Facebook did not return your Pages");
    out.push(...(j.data || []));
    next = j?.paging?.next || null;
  }
  return out;
}

/* Same mapping as leads-webhook (kept here so each function is one file). */
function mapAnswers(pairs: Array<[string, string]>) {
  const m = { name: "", phone: "", email: "", city: "", language: "", note: "", extra: {} as Obj };
  let first = "", last = "";
  for (const [rawKey, rawVal] of pairs) {
    const key = String(rawKey || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const val = String(rawVal ?? "").trim();
    if (!val) continue;
    if (["full_name", "name", "fullname", "customer_name", "your_name"].includes(key)) m.name = m.name || val;
    else if (key === "first_name") first = val;
    else if (key === "last_name") last = val;
    else if (/^(phone|phone_number|mobile|mobile_number|contact_number|whatsapp|whatsapp_number)$/.test(key)) m.phone = m.phone || val;
    else if (/^(email|email_address|work_email)$/.test(key)) m.email = m.email || val;
    else if (/^(city|location|town|district)$/.test(key)) m.city = m.city || val;
    else if (key.includes("language") || key.includes("bhasha")) m.language = m.language || val;
    else m.extra[rawKey] = val;
  }
  if (!m.name && (first || last)) m.name = `${first} ${last}`.trim();
  m.note = Object.entries(m.extra).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join("\n");
  return m;
}

/* Pull the leads a Facebook Page received in the last `days` days. Leads already in the CRM are skipped. */
async function fetchSource(src: Obj, days: number, ver: string): Promise<Obj> {
  const { data: s } = await admin.from("lead_source_secrets").select("data").eq("source_id", src.id).maybeSingle();
  const token = s?.data?.page_token || "";
  const since = Math.floor(Date.now() / 1000) - Math.min(90, Math.max(1, days || 7)) * 86400;
  // archived or deleted forms get no new leads: skip them so big Pages stay quick
  const forms = (await pageForms(src.config.page_id, token, ver, "id,name,status")).filter((f) => !/ARCHIVED|DELETED/i.test(f.status || ""));
  const counts: Obj = { created: 0, existing: 0, duplicate: 0, skipped: 0 };
  const cfg = src.config || {};
  const tried = new Set<string>();   // forms already looked up by keyword in this run
  for (const f of forms) {
    const filtering = encodeURIComponent(JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since }]));
    let next: string | null = `https://graph.facebook.com/${ver}/${f.id}/leads?fields=id,created_time,field_data,ad_name,campaign_name,platform&limit=100&filtering=${filtering}&access_token=${encodeURIComponent(token)}`;
    while (next) {
      const r: Response = await fetchRetry(next);
      const j = await r.json();
      if (!r.ok) throw new UserError(`${f.name}: ${j?.error?.message || "could not read leads"}`);
      for (const lead of j.data || []) {
        const m = mapAnswers((lead.field_data || []).map((x: Obj) => [x.name, (x.values || []).join(", ")]));
        const test = metaTestLead(lead.field_data || [], m, f.name);
        const fc = cfg.forms?.[f.id] || {};
        if (!fc.campaign_id && !tried.has(f.id)) { tried.add(f.id); const cid = await linkFormByKeywords(src.id, f.id, f.name, lead.campaign_name || ""); if (cid) { fc.campaign_id = cid; cfg.forms = { ...(cfg.forms || {}), [f.id]: { ...fc } }; } }
        const { data: res, error } = await admin.rpc("ingest_lead", { p: {
          name: m.name, phone: m.phone, email: m.email, city: m.city, test,
          language: m.language || fc.language || cfg.default_language || "",
          source: src.name, source_id: src.id, ref: `fb:${lead.id}`, campaign_id: fc.campaign_id || cfg.campaign_id || null,
          tags: [f.name, lead.platform === "ig" ? "Instagram" : ""].filter(Boolean),
          note: [lead.campaign_name ? `Ad campaign: ${lead.campaign_name}` : "", m.note].filter(Boolean).join("\n"),
          extra: { ...m.extra, form: f.name, ad: lead.ad_name, campaign: lead.campaign_name } } });
        if (error) throw new Error(error.message);
        counts[res?.status || "skipped"] = (counts[res?.status || "skipped"] || 0) + 1;
      }
      next = j?.paging?.next || null;
    }
  }
  return counts;
}

/* Every 15 minutes (pg_cron, see supabase/sales-tools.sql): check each active Facebook Page for missed leads. */
async function cronFetch(): Promise<Obj> {
  const fb = await fbConfig();
  const ver = fb.api_version || "v23.0";
  const { data: srcs } = await admin.from("lead_sources").select("*").eq("kind", "facebook").eq("active", true);
  const out: Obj = { pages: 0, created: 0, existing: 0, failed: 0 };
  for (const src of srcs || []) {
    out.pages++;
    try {
      const c = await fetchSource(src, 2, ver);
      out.created += c.created || 0; out.existing += c.existing || 0;
      if (String(src.last_error || "").startsWith("Automatic check:"))      // it works again: clear the old problem
        await admin.from("lead_sources").update({ last_error: null }).eq("id", src.id);
    } catch (e) {
      out.failed++;
      await admin.from("lead_sources").update({ last_error: `Automatic check: ${errText(e)}`.slice(0, 300) }).eq("id", src.id);
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const cronToken = req.headers.get("x-cron-token") || "";
    if (cronToken) {
      const { data } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
      if (!data?.value?.token || data.value.token !== cronToken) return json({ error: "Not allowed" }, 401);
      return json(await cronFetch());
    }
    const userClient = createClient(SB_URL, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in again." }, 401);
    const { data: me } = await admin.from("profiles").select("*").eq("id", user.id).single();
    if (!me?.active || me.role !== "admin") return json({ error: "Only admins can manage lead sources." }, 403);
    const b: Obj = await req.json();
    const fb = await fbConfig();
    const ver = fb.api_version || "v23.0";

    switch (b.action) {
      case "status":
        return json({
          facebook: { configured: !!(fb.app_secret && fb.user_token), has_secret: !!fb.app_secret, has_token: !!fb.user_token, api_version: ver,
            verify_token: fb.verify_token || "", webhook_url: `${HOOK}?fb=1`, account: fb.account_name || "" },
          webhook_base: HOOK,
        });

      case "fb_setup": {
        const v: Obj = { ...fb };
        if (b.app_secret) v.app_secret = String(b.app_secret).trim();
        if (b.api_version) v.api_version = String(b.api_version).trim();
        if (!v.verify_token) v.verify_token = crypto.randomUUID().replace(/-/g, "");
        if (b.user_token) {
          const token = String(b.user_token).trim();
          const who = await graph("me?fields=id,name", token, v.api_version || "v23.0");
          v.user_token = token; v.account_name = who.name || "";
        }
        await admin.from("integration_secrets").upsert({ key: "facebook", value: v });
        return json({ ok: true, account: v.account_name || "", verify_token: v.verify_token, webhook_url: `${HOOK}?fb=1` });
      }

      case "fb_pages": {
        const pages = await allPages(fb);
        const { data: srcs } = await admin.from("lead_sources").select("config").eq("kind", "facebook");
        const connected = new Set((srcs || []).map((s: Obj) => String(s.config?.page_id)));
        return json({ pages: pages.map((p) => ({ id: p.id, name: p.name, category: p.category, connected: connected.has(String(p.id)),
          can_advertise: !p.tasks || p.tasks.includes("ADVERTISE") })) });
      }

      case "fb_connect": {
        const want = new Set((b.page_ids || []).map(String));
        const pages = (await allPages(fb)).filter((p) => want.has(String(p.id)));
        const results: Obj[] = [];
        for (const p of pages) {
          try {
            await graph(`${p.id}/subscribed_apps?subscribed_fields=leadgen`, p.access_token, ver, "POST");
            const { data: existing } = await admin.from("lead_sources").select("id,config").eq("kind", "facebook").filter("config->>page_id", "eq", String(p.id)).maybeSingle();
            let id = existing?.id;
            if (!id) {
              const { data, error } = await admin.from("lead_sources").insert({ kind: "facebook", name: `Facebook – ${p.name}`, config: { page_id: String(p.id), page_name: p.name, default_language: "", campaign_id: "", forms: {} } }).select("id").single();
              if (error) throw new Error(error.message);
              id = data.id;
            } else {
              await admin.from("lead_sources").update({ active: true, last_error: null }).eq("id", id);
            }
            await admin.from("lead_source_secrets").upsert({ source_id: id, data: { page_token: p.access_token } });
            results.push({ page: p.name, ok: true });
          } catch (e) {
            results.push({ page: p.name, ok: false, error: errText(e) });
          }
        }
        return json({ results });
      }

      case "fb_forms": {
        const { data: src } = await admin.from("lead_sources").select("*").eq("id", b.source_id).single();
        const { data: s } = await admin.from("lead_source_secrets").select("data").eq("source_id", src.id).maybeSingle();
        return json({ forms: await pageForms(src.config.page_id, s?.data?.page_token || "", ver, "id,name,status,locale") });
      }

      case "fb_fetch": {
        const { data: src } = await admin.from("lead_sources").select("*").eq("id", b.source_id).single();
        return json(await fetchSource(src, Number(b.days) || 7, ver));
      }

      case "source_save": {
        const kind = String(b.kind || "");
        if (!["facebook", "google", "webhook"].includes(kind)) throw new UserError("Unknown source type.");
        const row: Obj = { name: String(b.name || "").trim() || (kind === "google" ? "Google Ads" : "Website"), active: b.active !== false };
        if (b.id) {
          const { data: old } = await admin.from("lead_sources").select("config").eq("id", b.id).single();
          row.config = { ...(old?.config || {}), ...(b.config || {}) };
          const { data, error } = await admin.from("lead_sources").update(row).eq("id", b.id).select("*").single();
          if (error) throw new Error(error.message);
          return json({ source: data });
        }
        if (kind === "facebook") throw new UserError("Add Facebook Pages with “Add Pages”.");
        const { data, error } = await admin.from("lead_sources").insert({ ...row, kind, config: b.config || {} }).select("*").single();
        if (error) throw new Error(error.message);
        return json({ source: data });
      }

      case "source_delete": {
        const { data: src } = await admin.from("lead_sources").select("*").eq("id", b.id).single();
        if (src?.kind === "facebook") {
          const { data: s } = await admin.from("lead_source_secrets").select("data").eq("source_id", src.id).maybeSingle();
          try { await graph(`${src.config.page_id}/subscribed_apps`, s?.data?.page_token || "", ver, "DELETE"); } catch { /* already removed */ }
        }
        await admin.from("lead_sources").delete().eq("id", b.id);
        return json({ ok: true });
      }

      case "test_lead": {
        const { data: src } = await admin.from("lead_sources").select("*").eq("id", b.source_id).single();
        const phone = "+9199" + String(Math.floor(10000000 + Math.random() * 89999999));
        const { data: res, error } = await admin.rpc("ingest_lead", { p: {
          name: "Test lead " + new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }), phone,
          language: b.language || src.config?.default_language || "", source: src.name, source_id: src.id,
          campaign_id: src.config?.campaign_id || null, test: true, note: "Created with the Test button in Settings → Lead sources." } });
        if (error) throw new Error(error.message);
        const { data: who } = res?.assigned_to ? await admin.from("profiles").select("name").eq("id", res.assigned_to).single() : { data: null };
        return json({ ...res, assigned_name: who?.name || "" });
      }
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    if (e instanceof UserError) return json({ error: errText(e) }, 400);
    return json({ error: errText(e) }, 500);
  }
});
