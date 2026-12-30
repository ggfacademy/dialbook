// Dialbook Pro – "ai" edge function
// Actions:
//   { action: "call", lead_ids?: string[], filter?: { campaign?: string, queue?: "fresh"|"due"|"open" }, limit?: number }
//      Places AI voice calls through Bolna for the chosen leads.
//   { action: "assist", lead_id: string }
//      Reads a lead's history and suggests the next step (needs ANTHROPIC_API_KEY).
//   { action: "auto" }  (pg_cron every 5 minutes, with the x-cron-token header)
//      Backup calls: a lead who tapped Interested / Reserve my seat / payment link / call me on WhatsApp and whom
//      nobody has called within Settings → AI calling → backup wait (working time) gets one AI call (ai_backup_pick in
//      ai-backup.sql chooses them: on/off, hours, daily limit, stop after 3 refused calls in a row).
//   { action: "test", lead_id }  (with the x-cron-token header, e.g. from the SQL editor through pg_net)
//      One AI call to one lead (a test to our own number), within the AI calling hours.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   BOLNA_API_KEY        required for AI calls
//   ANTHROPIC_API_KEY    optional, for "Suggest next step" and smarter call outcomes
//   ANTHROPIC_MODEL      optional, defaults to claude-sonnet-4-5
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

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

function e164(p: string): string {
  let d = String(p || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  d = d.replace(/^0+/, "");
  if (d.length === 10) return "+91" + d;
  if (d.length === 12 && d.startsWith("91")) return "+" + d;
  return "+" + d;
}

function istHour(): number {
  const s = new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false });
  return parseInt(s, 10) % 24;
}

export async function askClaude(prompt: string, maxTokens = 600): Promise<string> {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new Error("Add ANTHROPIC_API_KEY in Supabase Edge Function secrets to use AI suggestions.");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-4-5",
      max_tokens: maxTokens,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || "AI request failed");
  return (j.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
}

const waitLabel = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`);

type Obj = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any

/** One AI call per lead through Bolna; each is logged in ai_calls and on the lead. */
async function placeCalls(admin: Obj, cfg: Obj, key: string, leads: Obj[], requestedBy: string | null, auto: boolean) {
  const ai = cfg.ai || {};
  const langAgents: Record<string, string> = ai.agents || {};
  const { data: camps } = await admin.from("campaigns").select("*");
  const campOf = (id: string) => (camps || []).find((c: { id: string }) => c.id === id);
  let queued = 0; const errors: string[] = [];
  for (const l of leads) {
    const c = campOf(l.campaign_id);
    // Agent choice: the campaign's own agent (a course with its own script, e.g. Gold Audit) → the lead's
    // language agent (e.g. Tamil) → the default agent.
    const agentId = c?.ai_agent_id || langAgents[l.language || ""] || ai.agentId;
    const det = (c?.details && typeof c.details === "object") ? c.details : {};
    // A program without its own AI agent (e.g. Solar, Others) is never called by another program's or a language agent,
    // which would talk about the wrong course. Set its agent in Campaigns → Edit → AI agent ID.
    if (c && !String(c.ai_agent_id || "").trim()) { errors.push(`${l.name || l.phone}: ${c.name} has no AI agent yet (Campaigns → Edit → AI agent ID)`); continue; }
    if (!agentId) { errors.push(`${l.name || l.phone}: no AI agent for ${l.language || "this lead"}'s language`); continue; }
    const payload: Obj = {
      agent_id: agentId,
      recipient_phone_number: e164(l.phone),
      user_data: {
        lead_id: l.id, lead_name: l.name || "", first_name: (l.name || "").split(" ")[0] || "",
        city: l.city || "", company_name: cfg.company || "", company: cfg.company || "", campaign: c?.name || "", notes: l.note || "", language: l.language || "",
        course: det.course || c?.name || "", fee: det.fee || "", duration: det.duration || "", timing: det.timing || "",
        dates: det.dates || "", venue: det.venue || "", certificate: det.cert || "", payment: det.payment || "",
        agent: det.ai_name || "",   // the AI caller's own name (Campaigns → Edit → Name the AI caller uses)
      },
    };
    if (ai.fromNumber) payload.from_phone_number = ai.fromNumber;
    try {
      const r = await fetch("https://api.bolna.ai/call", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.execution_id) throw new Error(j?.message || j?.detail || `Bolna answered ${r.status}`);
      await admin.from("ai_calls").insert({ lead_id: l.id, execution_id: j.execution_id, status: j.status || "queued", requested_by: requestedBy, auto });
      await admin.from("activities").insert({ lead_id: l.id, actor_id: requestedBy, kind: "ai",
        text: auto ? `AI call started automatically: they tapped Interested on WhatsApp and nobody had called them within ${waitLabel(Number(ai.backup?.minutes) || 30)} of working time` : "AI call started" });
      queued++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`${l.name || l.phone}: ${msg}`);
      await admin.from("ai_calls").insert({ lead_id: l.id, status: "failed", requested_by: requestedBy, error: msg, auto });
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  return { queued, errors };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));

    /* ---------------- auto (backup calls, from pg_cron) ---------------- */
    if (body.action === "auto") {
      const admin = createClient(SB_URL, SERVICE);
      const t = req.headers.get("x-cron-token") || "";
      const { data: sec } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
      if (!t || !sec?.value?.token || sec.value.token !== t) return json({ error: "Not allowed" }, 401);
      const key = Deno.env.get("BOLNA_API_KEY");
      if (!key) return json({ ok: false, reason: "no BOLNA_API_KEY" });
      const { data: ids, error: pe } = await admin.rpc("ai_backup_pick", { p_limit: 5 });   // checks on/off, hours, daily limit
      if (pe) return json({ ok: false, reason: pe.message }, 500);
      const list = (ids || []).map((x: unknown) => (typeof x === "string" ? x : (x as Obj).ai_backup_pick)).filter(Boolean);
      if (!list.length) return json({ ok: true, queued: 0 });
      const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
      const { data: leads } = await admin.from("leads").select("*").in("id", list);
      return json({ ok: true, ...(await placeCalls(admin, st?.data || {}, key, leads || [], null, true)) });
    }

    /* ---------------- agent_info (read-only look at a Bolna agent's setup, with the cron token) ---------------- */
    if (body.action === "agent_info") {
      const admin = createClient(SB_URL, SERVICE);
      const t = req.headers.get("x-cron-token") || "";
      const { data: sec } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
      if (!t || !sec?.value?.token || sec.value.token !== t) return json({ error: "Not allowed" }, 401);
      const key = Deno.env.get("BOLNA_API_KEY");
      const id = String(body.agent_id || "");
      if (!key || !/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, reason: "no key or bad agent id" });
      let r = await fetch(`https://api.bolna.ai/v2/agent/${id}`, { headers: { Authorization: `Bearer ${key}` } });
      if (r.status === 404) r = await fetch(`https://api.bolna.ai/agent/${id}`, { headers: { Authorization: `Bearer ${key}` } });
      const j: Obj = await r.json().catch(() => ({}));
      if (!r.ok) return json({ ok: false, status: r.status, reason: String(j?.message || j?.detail || "").slice(0, 200) });
      // only what a person sets up in the agent: never keys, tokens or webhook links
      const hide = (x: unknown) => String(x ?? "").replace(/(token|key|secret|password)=[^&\s"']+/gi, "$1=(hidden)");
      const prompts: Obj = j.agent_prompts || {};
      const task = (j.agent_config?.tasks || j.tasks || [])[0] || {};
      const tc = task.tools_config || {};
      return json({ ok: true, name: j.agent_name || j.agent_config?.agent_name || "", welcome: hide(j.agent_welcome_message || j.agent_config?.agent_welcome_message || ""),
        prompt: hide(prompts.task_1?.system_prompt || Object.values(prompts)[0]?.system_prompt || ""),
        language: tc.transcriber?.language || "", transcriber: tc.transcriber?.provider || "", voice: tc.synthesizer?.provider_config?.voice || "",
        tts: tc.synthesizer?.provider || "", llm: tc.llm_agent?.llm_config?.model || tc.llm_agent?.model || "", has_webhook: !!(j.webhook_url || j.agent_config?.webhook_url) });
    }

    /* ---------------- test (one call to one lead, with the cron token) ---------------- */
    if (body.action === "test") {
      const admin = createClient(SB_URL, SERVICE);
      const t = req.headers.get("x-cron-token") || "";
      const { data: sec } = await admin.from("integration_secrets").select("value").eq("key", "nurture_cron").maybeSingle();
      if (!t || !sec?.value?.token || sec.value.token !== t) return json({ error: "Not allowed" }, 401);
      const key = Deno.env.get("BOLNA_API_KEY");
      if (!key) return json({ ok: false, reason: "no BOLNA_API_KEY" });
      const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
      const ai = st?.data?.ai || {};
      const h = istHour(), startH = Number(ai.startHour ?? 10), endH = Number(ai.endHour ?? 19);
      if (h < startH || h >= endH) return json({ ok: false, reason: `outside AI calling hours (${startH}:00 to ${endH}:00 IST)` });
      const { data: leads } = await admin.from("leads").select("*").eq("id", String(body.lead_id || "")).limit(1);
      if (!leads?.length) return json({ ok: false, reason: "lead not found" }, 404);
      return json({ ok: true, ...(await placeCalls(admin, st?.data || {}, key, leads, null, false)) });
    }

    const userClient = createClient(SB_URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in again." }, 401);

    const admin = createClient(SB_URL, SERVICE);
    const { data: me } = await admin.from("profiles").select("*").eq("id", user.id).single();
    if (!me?.active) return json({ error: "Your account is not approved yet." }, 403);
    const isMgr = me.role === "admin" || me.role === "manager";

    const { data: st } = await admin.from("settings").select("data:settings_lite").eq("id", 1).single();
    const cfg = st?.data || {};

    /* ---------------- assist ---------------- */
    if (body.action === "assist") {
      const { data: lead } = await admin.from("leads").select("*").eq("id", body.lead_id).single();
      if (!lead) return json({ error: "Lead not found" }, 404);
      if (!isMgr && lead.assigned_to !== me.id) return json({ error: "Not your lead" }, 403);
      const { data: calls } = await admin.from("calls").select("started_at,source,duration,outcome,note,transcript")
        .eq("lead_id", lead.id).order("started_at", { ascending: false }).limit(12);
      const { data: acts } = await admin.from("activities").select("created_at,kind,text,data")
        .eq("lead_id", lead.id).order("created_at", { ascending: false }).limit(10);
      const dname = (id: string) => (cfg.dispositions || []).find((d: { id: string }) => d.id === id)?.name || id || "no outcome";
      const hist = [
        ...(calls || []).map((c: Record<string, unknown>) =>
          `${c.started_at}: ${c.source} call, ${c.duration}s, ${dname(c.outcome as string)}${c.note ? " – " + c.note : ""}${c.transcript ? "\nTranscript excerpt: " + String(c.transcript).slice(0, 800) : ""}`),
        ...(acts || []).map((a: Record<string, unknown>) => `${a.created_at}: ${a.kind} ${a.text || JSON.stringify(a.data)}`),
      ].join("\n");
      const text = await askClaude(`You help an Indian telecalling sales team at ${cfg.company || "our company"}.
Lead: ${lead.name}, city ${lead.city || "?"}, source ${lead.source || "?"}, stage ${lead.stage === "won" && (lead.tags || []).includes("Old converted") ? "old student (joined a training with us before)" : lead.stage}, priority ${lead.priority || "not set"}.
Notes: ${lead.note || "none"}
History (newest first):
${hist || "No activity yet."}
Now: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST.
Reply in plain text under 140 words with three labelled parts:
Summary: one or two lines.
Next step: what the caller should do and when.
WhatsApp message: a short friendly message the caller (${me.name}) can send. Use Hinglish if the notes are in Hindi or Hinglish.`);
      return json({ text });
    }

    /* ---------------- call ---------------- */
    if (body.action === "call") {
      const key = Deno.env.get("BOLNA_API_KEY");
      const ai = cfg.ai || {};
      if (ai.enabled === false) return json({ error: "AI calling is switched off. An admin can turn it on in AI calling or Settings." }, 400);
      if (!key) return json({ error: "Add BOLNA_API_KEY in Supabase Edge Function secrets first." }, 400);
      const langAgents: Record<string, string> = ai.agents || {};
      if (!ai.agentId && !Object.values(langAgents).some(Boolean)) return json({ error: "Add a Bolna agent ID in Settings → AI calling first." }, 400);
      const h = istHour();
      const startH = Number(ai.startHour ?? 10), endH = Number(ai.endHour ?? 19);
      if (h < startH || h >= endH) return json({ error: `AI calls are only allowed between ${startH}:00 and ${endH}:00 IST. Change this in Settings.` }, 400);

      const max = Math.max(1, Math.min(Number(body.limit) || 1, Number(ai.maxBatch) || 50, 200));
      let q = admin.from("leads").select("*").not("stage", "in", "(won,lost)").eq("dnd", false);
      if (Array.isArray(body.lead_ids) && body.lead_ids.length) {
        q = q.in("id", body.lead_ids.slice(0, max));
      } else {
        if (!isMgr) return json({ error: "Only managers can start AI calling lists." }, 403);
        q = q.eq("contact_only", false); // the contact list (old data) is for messages only
        const f = body.filter || {};
        if (f.campaign) q = q.eq("campaign_id", f.campaign);
        const endToday = new Date(); endToday.setUTCHours(18, 30, 0, 0); // 00:00 IST next day
        if (endToday.getTime() < Date.now()) endToday.setUTCDate(endToday.getUTCDate() + 1);
        if (f.queue === "fresh") q = q.eq("call_count", 0);
        else if (f.queue === "due") q = q.lt("next_follow_up_at", endToday.toISOString());
        q = q.order("priority_rank").order("created_at").limit(max);
      }
      const { data: leads, error } = await q;
      if (error) return json({ error: error.message }, 400);
      const mine = (leads || []).filter((l: Record<string, unknown>) => isMgr || l.assigned_to === me.id);

      const { queued, errors } = await placeCalls(admin, cfg, key, mine, me.id, false);
      return json({ queued, skipped: (leads || []).length - mine.length, errors });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
