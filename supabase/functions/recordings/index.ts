// Dialbook Pro – "recordings" edge function. Turn "Verify JWT" OFF: it checks the signed-in user, or the x-cron-token of the
// nightly GitHub job, itself.
//
// Call recordings are kept in the owner's Dropbox (CRM/recordings), see supabase/recordings-dropbox.sql.
//
// Actions (POST JSON { action, ... }):
//   play   { path }            signed-in user → { url }: plays the recording for 4 hours. Only for the people who may see it
//                              (row level security of recording_archive, the same rule as for the files in Supabase Storage)
//   links  { paths: [...] }    GitHub job only → { links: [{ path, url }] }: download links of up to 100 files still in Supabase
//   clear  { limit? }          GitHub job only → { cleared, forgotten, left, type }: deletes files from Supabase, but only after looking
//                              at each copy in Dropbox again (same size and checksum) and opening one of them as a test. A copy that is
//                              missing or changed there is forgotten: the next run copies that recording again
//
// The Dropbox key is the one of the nightly backup. Here it is only used to read.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class UserError extends Error {}

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const DROPBOX = Deno.env.get("DROPBOX_API_URL") || "https://api.dropboxapi.com";
const BUCKET = "recordings";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------------------------------------------------------------- Dropbox */
class DropboxError extends Error {
  constructor(public status: number, public summary: string) { super(`Dropbox answered ${status}: ${summary}`); }
}
let key = { token: "", until: 0 };
async function dropboxToken(): Promise<string> {
  if (key.token && Date.now() < key.until) return key.token;
  const { data: k, error } = await admin.rpc("dropbox_key");
  if (error) throw new Error(error.message);
  if (!k?.refresh_token) throw new UserError("Dialpro has no Dropbox key yet. The next run of “Call recordings to Dropbox” (GitHub → Actions) saves it.");
  // a key that can only read, although the backup's key can also write
  const r = await fetch(`${DROPBOX}/oauth2/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: k.refresh_token, client_id: k.app_key, scope: "files.content.read files.metadata.read" }),
  });
  const j: Obj = await r.json().catch(() => ({}));
  if (r.status === 429 || r.status >= 500) throw new Error(`Dropbox is busy (${r.status}). Please try again.`);
  if (!r.ok || !j.access_token) throw new UserError(`Dropbox did not accept Dialpro's key (${String(j.error_description || j.error || r.status).slice(0, 150)}).`);
  key = { token: j.access_token, until: Date.now() + Math.max(60, Number(j.expires_in || 14400) - 600) * 1000 };
  return key.token;
}
async function dropbox(call: string, body: Obj, tries = 0): Promise<Obj> {
  const r = await fetch(`${DROPBOX}/2/${call}`, {
    method: "POST", headers: { Authorization: `Bearer ${await dropboxToken()}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (r.ok) return await r.json();
  const t = await r.text();
  if (tries < 3 && (r.status === 401 || r.status === 429 || r.status >= 500)) {
    if (r.status === 401) key = { token: "", until: 0 };   // expired early: get a new one
    else await sleep(Math.min(Number(r.headers.get("retry-after")) || 1 + tries, 8) * 1000);
    return dropbox(call, body, tries + 1);
  }
  let s = t; try { s = JSON.parse(t).error_summary || t; } catch (_) { /* plain text */ }
  throw new DropboxError(r.status, String(s).slice(0, 200));
}
const gone = (e: unknown) => e instanceof DropboxError && /not_found/.test(e.summary);
/** A link that plays the file for 4 hours. Asked for by its place, because Dropbox takes the kind of file from the name's ending;
 *  when the file was renamed or moved, its id tells where it is now. */
async function linkTo(row: Obj): Promise<string> {
  try {
    const j = await dropbox("files/get_temporary_link", { path: row.dropbox_path });
    if (j.metadata?.id === row.dropbox_id || j.metadata?.content_hash === row.content_hash) return j.link;
  } catch (e) { if (!gone(e)) throw e; }
  const now = await dropbox("files/get_metadata", { path: row.dropbox_id });
  const j = await dropbox("files/get_temporary_link", { path: now.path_lower || row.dropbox_id }).catch((e): Obj => { if (gone(e)) return {}; throw e; });
  return j.metadata?.id === row.dropbox_id ? j.link : (await dropbox("files/get_temporary_link", { path: row.dropbox_id })).link;   // renamed again just now
}

/* ---------------------------------------------------------------- play */
async function play(req: Request, b: Obj): Promise<Response> {
  const user = createClient(SB_URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: { user: u } } = await user.auth.getUser();
  if (!u) return json({ error: "Please sign in again." }, 401);
  const { data: row, error } = await user.from("recording_archive").select("dropbox_id").eq("path", String(b.path || "")).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new UserError("This recording was not found, or it belongs to another caller's lead.");
  const { data: file, error: e2 } = await admin.from("recording_archive").select("dropbox_id,dropbox_path,content_hash").eq("path", String(b.path)).single();
  if (e2) throw new Error(e2.message);
  try { return json({ url: await linkTo(file) }); }
  catch (e) {
    if (gone(e)) throw new UserError("This recording is no longer in Dropbox (folder CRM/recordings). An admin can bring it back there under “Deleted files”.");
    throw e;
  }
}

/* ---------------------------------------------------------------- the nightly job */
async function jobAllowed(req: Request): Promise<boolean> {
  const t = req.headers.get("x-cron-token") || "";
  if (t.length < 20) return false;
  const { data, error } = await admin.from("integration_secrets").select("value").eq("key", "recordings_job").maybeSingle();
  if (error) throw new Error(error.message);   // a hiccup, not a wrong token: the job asks again
  return !!data?.value?.token && data.value.token === t;
}
async function links(b: Obj): Promise<Response> {
  const paths = (Array.isArray(b.paths) ? b.paths : []).map(String).slice(0, 100);
  if (!paths.length) return json({ links: [] });
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error) throw new Error(error.message);
  return json({ links: (data || []).filter((d) => d.signedUrl).map((d) => ({ path: d.path, url: d.signedUrl })) });
}
/** The kind and the first bytes of a file. Errors never carry the address: the job prints them in a public log. */
const head = async (url: string): Promise<{ type: string; bytes: string }> => {
  const r = await fetch(url, { headers: { Range: "bytes=0-2047" } }).catch(() => null);
  if (!r?.ok) { await r?.body?.cancel(); throw new Error(`a test file did not open (${r?.status || "no answer"})`); }
  const a = new Uint8Array(await r.arrayBuffer().catch(() => { throw new Error("a test file broke off"); })).slice(0, 2048);
  return { type: (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(), bytes: a.length + ":" + Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("") };
};
async function clear(b: Obj): Promise<Response> {
  const limit = Math.min(Math.max(Number(b.limit) || 200, 1), 500);
  const { data, error } = await admin.rpc("recordings_to_clear", { p_limit: limit });
  if (error) throw new Error(error.message);
  const rows: Obj[] = data || [];
  if (!rows.length) return json({ cleared: 0, forgotten: 0, left: 0 });

  // 1. what Dropbox has right now, folder by folder
  const there = new Map<string, Obj>();
  for (const folder of new Set(rows.map((r) => String(r.dropbox_path).replace(/\/[^/]*$/, "")))) {
    try {
      let p = await dropbox("files/list_folder", { path: folder, limit: 2000 });
      for (;;) {
        for (const f of p.entries || []) if (f[".tag"] === "file") there.set(f.id, f);
        if (!p.has_more) break;
        p = await dropbox("files/list_folder/continue", { cursor: p.cursor });
      }
    } catch (e) { if (!gone(e)) throw e; }   // no such folder (any more): its files are looked up one by one
  }
  const lost = rows.filter((r) => !there.has(r.dropbox_id));   // renamed or moved since
  for (let i = 0; i < lost.length; i += 10) {
    await Promise.all(lost.slice(i, i + 10).map(async (r) => {
      try { const f = await dropbox("files/get_metadata", { path: r.dropbox_id }); if (f[".tag"] === "file") there.set(r.dropbox_id, f); }
      catch (e) { if (!gone(e)) throw e; }
    }));
  }
  const intact = (r: Obj) => { const f = there.get(r.dropbox_id); return !!f && Number(f.size) === Number(r.bytes) && f.content_hash === r.content_hash; };
  const good = rows.filter(intact), bad = rows.filter((r) => !intact(r));

  // 2. one of them really opens from there, as something that can be played
  let cleared = 0, forgotten = 0, type = "";
  if (good.length) {
    const s = good[Math.floor(Math.random() * good.length)];
    const { data: here, error: e1 } = await admin.storage.from(BUCKET).createSignedUrl(s.path, 300);
    if (e1 || !here?.signedUrl) throw new Error("the test file could not be opened in Supabase");
    const copy = await linkTo(s);
    const [a, c] = await Promise.all([head(here.signedUrl), head(copy)]);
    if (a.bytes !== c.bytes) throw new Error("the test file from Dropbox is not the same as the one in Supabase");
    if (/^text\/|json|html|xml/.test(c.type)) throw new Error(`Dropbox sends the test file as ${c.type}, which no browser plays`);
    type = c.type;

    // 3. now they can go
    for (let i = 0; i < good.length; i += 100) {
      const { data: same, error: e4 } = await admin.rpc("recordings_unchanged", { p_paths: good.slice(i, i + 100).map((r) => r.path) });   // replaced in the meantime? then not
      if (e4) throw new Error(e4.message);
      const paths: string[] = same || [];
      if (!paths.length) continue;
      const { error: e2 } = await admin.storage.from(BUCKET).remove(paths);
      if (e2) throw new Error(e2.message);
      const { data: n, error: e3 } = await admin.rpc("recordings_cleared", { p_paths: paths });
      if (e3) throw new Error(e3.message);
      cleared += Number(n || 0);
    }
  }
  if (bad.length) {
    const { data: n, error: e5 } = await admin.rpc("recordings_forget", { p_paths: bad.map((r) => r.path) });
    if (e5) throw new Error(e5.message);
    forgotten = Number(n || 0);
  }
  const { data: rest, error: e6 } = await admin.rpc("recordings_to_clear", { p_limit: 500 });
  return json({ cleared, forgotten, left: e6 ? 1 : (rest || []).length, type });   // not known: the job looks once more
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b: Obj = await req.json().catch(() => ({}));
    if (b.action === "play") return await play(req, b);
    if (b.action === "links" || b.action === "clear") {
      if (!(await jobAllowed(req))) return json({ error: "Not allowed." }, 401);
      return await (b.action === "links" ? links(b) : clear(b));
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    const user = e instanceof UserError;
    if (!user) console.error("recordings:", (e as Error)?.message || e);
    return json({ error: user ? (e as Error).message : `The recording could not be opened: ${(e as Error)?.message || "unknown error"}` }, user ? 400 : 500);
  }
});
