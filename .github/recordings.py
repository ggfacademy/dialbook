"""Moves the call recordings from Supabase to the owner's Dropbox (CRM/recordings).

The phones send theirs straight to Dropbox (edge function "recordings"). Only when that did not work, and from phones with an older version
of the app, they come to Supabase first and are moved here. The job also looks whether the straight way works.

For each recording: download it from Supabase, compare size and checksum, upload it to Dropbox, compare Dropbox's own checksum,
write down where it is (table recording_archive). When that is done, the edge function "recordings" looks at every copy again and
deletes the copied files from Supabase. A recording without a checked copy always stays in Supabase and is tried again the next night.

Needs the same repository secrets as the nightly backup: SUPABASE_DB_URL, DROPBOX_APP_KEY, DROPBOX_REFRESH_TOKEN.
This repository is public and so is this log: only numbers may be printed, never a name, phone number, file name or link.
Uses only what Python and the psql program bring along.
"""
import hashlib
import http.client
import json
import os
import re
import secrets as rnd
import ssl
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode, urlsplit

ENV = os.environ
DB = ENV.get("SUPABASE_DB_URL", "")
FN = ENV.get("RECORDINGS_FN_URL") or "https://yyrovakknsuanlolrlth.supabase.co/functions/v1/recordings"
API = ENV.get("DROPBOX_API_URL") or "https://api.dropboxapi.com"
CONTENT = ENV.get("DROPBOX_CONTENT_URL") or "https://content.dropboxapi.com"
LIMIT = int(ENV.get("RECORDINGS_LIMIT") or 0)                       # 0 = all
CLEAR = (ENV.get("RECORDINGS_CLEAR") or "true").lower() != "false"  # false = only copy
BLOCK = 4 * 1024 * 1024                                              # Dropbox's checksum works in blocks of 4 MB
SPARE = 300_000_000                                                  # leave this much space free in Dropbox
PAUSE = float(ENV.get("RECORDINGS_PAUSE") or 1)                      # seconds between tries (0 in the tests)


class Stop(Exception):
    """A problem in plain words, safe to print."""


def say(text):
    print(text, flush=True)


# ---------------------------------------------------------------- database (psql)
def sql(text, env=None):
    p = subprocess.run(["psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=terse", DB], input=text, text=True,
                       capture_output=True, env={**ENV, "PGCONNECT_TIMEOUT": "30", **(env or {})}, timeout=300)
    if p.returncode:
        line = next((x for x in p.stderr.splitlines() if x.strip()), "no answer")
        if "connection to server at" not in line:   # psql could not read the address: it quotes parts of it, the password too
            line = re.sub('".*', "(hidden)", line)
        line = re.sub(r'"[^"]*"|postgres(ql)?://\S+', "(hidden)", line)
        raise Stop("The database did not accept a request: " + line[:200])
    return p.stdout.strip()


def quoted(value):
    """A JSON value as an SQL text that can hold anything."""
    text = json.dumps(value, ensure_ascii=False)
    while True:
        tag = "$j" + rnd.token_hex(6) + "$"
        if tag not in text:
            return tag + text + tag + "::jsonb"


# ---------------------------------------------------------------- web requests
class Web:
    """Requests to one server over one connection that is kept open."""

    def __init__(self, base):
        u = urlsplit(base)
        self.secure, self.host, self.con = u.scheme == "https", u.netloc, None

    def once(self, method, path, headers, body):
        if self.con is None:
            self.con = (http.client.HTTPSConnection(self.host, timeout=120, context=ssl.create_default_context()) if self.secure
                        else http.client.HTTPConnection(self.host, timeout=120))
        self.con.request(method, path, body=body, headers={"User-Agent": "Dialpro-recordings/1.0", **headers})
        r = self.con.getresponse()
        return r.status, {k.lower(): v for k, v in r.getheaders()}, r.read()

    def ask(self, method, path, headers=None, body=None, tries=6):
        """Tries again when the server is busy or the connection breaks. Every request made here may safely be repeated."""
        for n in range(1, tries + 1):
            try:
                status, h, data = self.once(method, path, headers or {}, body)
                if status != 429 and status < 500:
                    return status, data
                wait = float(h.get("retry-after") or 0) or 2 ** n
            except (OSError, http.client.HTTPException):
                status, data, wait = 0, b"", 2 ** n
                if self.con:
                    self.con.close()
                self.con = None
            if n < tries:
                time.sleep(min(wait, 60) * PAUSE)
        return status, data


def as_json(data):
    try:
        v = json.loads(data)
        return v if isinstance(v, dict) else {}
    except ValueError:
        return {}


# ---------------------------------------------------------------- Dropbox
class Dropbox:
    def __init__(self):
        self.api, self.content, self.token, self.until = Web(API), Web(CONTENT), "", 0

    def auth(self):
        if time.time() > self.until:
            status, data = self.api.ask("POST", "/oauth2/token", {"Content-Type": "application/x-www-form-urlencoded"}, urlencode({
                "grant_type": "refresh_token", "refresh_token": ENV["DROPBOX_REFRESH_TOKEN"], "client_id": ENV["DROPBOX_APP_KEY"]}))
            j = as_json(data)
            if status != 200 or not j.get("access_token"):
                raise Stop("Dropbox did not accept the key (%s). Get a new one at https://dialpro.globalgoldfoundation.com/backup-setup.html and save "
                           "DROPBOX_APP_KEY and DROPBOX_REFRESH_TOKEN again." % str(j.get("error_description") or j.get("error") or status)[:120])
            self.token = j["access_token"]
            say("::add-mask::" + self.token)
            self.until = time.time() + float(j.get("expires_in") or 14400) - 900
        return "Bearer " + self.token

    def space(self):
        """Free bytes, or None when Dropbox doesn't say."""
        status, data = self.api.ask("POST", "/2/users/get_space_usage", {"Authorization": self.auth()})
        j = as_json(data)
        a = j.get("allocation") or {}
        if status != 200 or not a.get("allocated"):
            return None
        free = a["allocated"] - max(j.get("used") or 0, a.get("used") or 0)
        own = a.get("user_within_team_space_allocated") or 0
        return min(free, own - (j.get("used") or 0)) if own else free

    def readable(self, row):
        """Can this key read a recording that was moved earlier? By its id, or the same content at the same place."""
        for where in (row["dropbox_id"], row["dropbox_path"]):
            status, data = self.api.ask("POST", "/2/files/get_metadata", {"Authorization": self.auth(), "Content-Type": "application/json"}, json.dumps({"path": where}))
            if status == 200 and as_json(data).get("content_hash") == row["content_hash"]:
                return True
        return False

    def upload(self, path, data, made_at):
        # "add": nothing in Dropbox is ever overwritten. The same content at the same place is no conflict (so a repeated upload is safe),
        # another content gets a number behind its name. json.dumps writes only plain letters, all others as \uXXXX.
        arg = json.dumps({"path": path, "mode": "add", "autorename": True, "mute": True, "client_modified": made_at})
        status, answer = self.content.ask("POST", "/2/files/upload", {"Authorization": self.auth(), "Dropbox-API-Arg": arg, "Content-Type": "application/octet-stream"}, data)
        j = as_json(answer)
        if status == 200 and j.get("id"):
            return j
        why = str(j.get("error_summary") or answer[:120].decode("utf-8", "replace"))
        if "insufficient_space" in why:
            raise Stop("Your Dropbox is full. Make room or get more space, then the rest is copied the next night. Nothing was lost.")
        if status == 401 or "scope" in why:
            raise Stop("Dropbox refused the upload (%s). In the Dropbox app → Permissions, tick files.content.write, files.content.read and files.metadata.read, "
                       "press Submit, then get a new key on the backup setup page." % (why.split("/")[0][:60] or status))
        return None


def content_hash(data):
    return hashlib.sha256(b"".join(hashlib.sha256(data[i:i + BLOCK]).digest() for i in range(0, len(data), BLOCK))).hexdigest()


# ---------------------------------------------------------------- the edge function "recordings"
def function(token, body):
    u = urlsplit(FN)
    status, data = Web(FN).ask("POST", u.path, {"Content-Type": "application/json", "x-cron-token": token}, json.dumps(body))
    j = as_json(data)
    if status != 200 or j.get("error"):
        raise Stop("Dialpro's “recordings” function answered %s: %s" % (status, str(j.get("error") or "no answer")[:200]))
    return j


def fetch(item, url):
    """The recording from Supabase, or None when it is not exactly the file that the database describes."""
    u = urlsplit(url)
    status, data = Web(url).ask("GET", u.path + "?" + u.query)
    if status != 200 or len(data) != item["bytes"]:
        return None
    if re.fullmatch("[0-9a-f]{32}", item["etag"]) and hashlib.md5(data).hexdigest() != item["etag"]:
        return None
    return data


def copy_all(todo, token, box):
    """Copies and writes down each checked copy. Returns how many are done, their size and how many failed."""
    done, size, ready, unread, refused = 0, 0, [], 0, 0

    def save():
        nonlocal ready
        if ready:
            n = int(sql("select public.recordings_copied(" + quoted(ready) + ");") or 0)
            if n != len(ready):
                raise Stop("The database wrote down %d of %d copies." % (n, len(ready)))
            ready = []

    try:
        with ThreadPoolExecutor(4) as pool:
            for i in range(0, len(todo), 40):
                part = todo[i:i + 40]
                url = {x["path"]: x["url"] for x in function(token, {"action": "links", "paths": [x["path"] for x in part]})["links"]}
                files = [(x, pool.submit(fetch, x, url[x["path"]]) if x["path"] in url else None) for x in part]
                for item, job in files:
                    data = job.result() if job else None
                    if data is None:
                        unread += 1
                        if unread >= 80 and not done:
                            raise Stop("Supabase did not deliver the first %d recordings, so I stopped. Nothing was changed." % unread)
                        continue
                    j = box.upload(item["dropbox_path"], data, item["made_at"])
                    if not j or j.get("size") != len(data) or j.get("content_hash") != content_hash(data):
                        refused += 1
                        if refused >= 25 and refused > done:
                            raise Stop("Dropbox did not store the first files correctly, so I stopped. They are still in Supabase.")
                        continue
                    ready.append({"path": item["path"], "dropbox_id": j["id"], "dropbox_path": j.get("path_display") or item["dropbox_path"],
                                  "bytes": len(data), "etag": item["etag"], "content_hash": j["content_hash"]})
                    done, size = done + 1, size + len(data)
                save()
                if (i // 40) % 5 == 4:
                    say("  %d of %d copied (%.0f MB)" % (done, len(todo), size / 1e6))
    finally:
        save()
    return done, size, unread + refused


def main():
    missing = [v for v in ("SUPABASE_DB_URL", "DROPBOX_APP_KEY", "DROPBOX_REFRESH_TOKEN") if not ENV.get(v)]
    if missing:
        raise Stop("These secrets are missing: %s (GitHub → Settings → Secrets and variables → Actions)." % ", ".join(missing))
    token = sql("select value->>'token' from public.integration_secrets where key = 'recordings_job';")
    if not token:
        raise Stop("Run supabase/recordings-dropbox.sql in Supabase first.")
    say("::add-mask::" + token)

    # Dialpro plays from Dropbox with the same key. It is kept up to date there (encrypted; sent as a parameter, so it is in no log),
    # but a key that does not work never replaces the one that does
    box = Dropbox()
    box.auth()
    save = "\\getenv a DROPBOX_APP_KEY\n\\getenv r DROPBOX_REFRESH_TOKEN\nselect public.dropbox_key_save($1, $2, $3) \\bind :a :r %s \\g\n"
    if sql(save % "false") == "other":
        moved = json.loads(sql("select coalesce(jsonb_agg(x), '[]') from (select dropbox_id, dropbox_path, content_hash from public.recording_archive order by random() limit 5) x;"))
        if moved and not any(box.readable(row) for row in moved):
            raise Stop("The new Dropbox key in GitHub cannot find the recordings that were moved earlier. Is it from another Dropbox account? Dialpro keeps the old key, nothing was changed.")
        sql(save % "true")
        say("Dialpro has the new Dropbox key now.")

    direct = None
    try:
        if not function(token, {"action": "check"}).get("ok"):
            raise Stop("No clear answer.")
        say("The phones' straight way to Dropbox works.")
    except Stop as e:
        direct = Stop("Phones cannot send recordings straight to Dropbox at the moment, so they come through Supabase (nothing is lost). %s" % e)

    todo = json.loads(sql("select public.recordings_todo(%d);" % (LIMIT or 100000)) or "[]")
    total = sum(x["bytes"] for x in todo)
    say("Recordings to copy: %d (%.0f MB)" % (len(todo), total / 1e6))
    failed, problem = 0, None
    if todo:
        free = box.space()
        if free is not None:
            say("Free space in Dropbox: %.1f GB" % (free / 1e9))
            if free < total + SPARE:
                raise Stop("Dropbox has %.1f GB free, but %.1f GB are needed. Make room or get more space; everything is still in Supabase." % (free / 1e9, (total + SPARE) / 1e9))
        try:
            done, size, failed = copy_all(todo, token, box)
            say("Copied to Dropbox and checked: %d (%.0f MB)" % (done, size / 1e6))
        except Stop as e:
            problem = e   # what was copied until here is written down; it can still be cleared below

    if CLEAR:
        gone, forgotten, kind = 0, 0, ""
        while True:
            r = function(token, {"action": "clear", "limit": 200})
            gone, forgotten, kind = gone + r["cleared"], forgotten + r["forgotten"], r.get("type") or kind
            if not r["left"] or not (r["cleared"] or r["forgotten"]):
                break
        say("Deleted from Supabase: %d%s" % (gone, " (a test file opened from Dropbox as %s)" % re.sub("[^a-z0-9/.+-]", "", kind)[:40] if kind else ""))
        if forgotten and not problem:
            problem = Stop("%d copies were missing or changed in Dropbox. These recordings are still in Supabase and are copied again the next night." % forgotten)

    s = json.loads(sql("select public.recordings_state();"))
    say("Now in Supabase: %(in_supabase)s recordings (%(in_supabase_mb)s MB), %(not_copied)s of them without a copy. In Dropbox: %(in_dropbox)s (%(in_dropbox_mb)s MB)." % s)
    if problem:
        raise problem
    if failed:
        raise Stop("%d recordings could not be copied. They are still in Supabase and are tried again the next night." % failed)
    if direct:
        raise direct
    say("::notice title=Recordings::%s recordings are in Dropbox, %s MB are left in Supabase" % (s["in_dropbox"], s["in_supabase_mb"]))


if __name__ == "__main__":
    try:
        main()
    except Stop as e:
        say("::error title=Recordings::" + str(e))
        sys.exit(1)
    except Exception as e:   # noqa: BLE001 – the details could hold a name or a link, so only the kind of problem is shown
        say("::error title=Recordings::The job stopped unexpectedly (%s, line %s). Recordings without a checked copy are still in Supabase."
            % (type(e).__name__, e.__traceback__.tb_next.tb_lineno if e.__traceback__ and e.__traceback__.tb_next else "?"))
        sys.exit(1)
