"""Full copy of the CRM for the nightly backup, downloaded compressed.

Supabase's free plan allows 5 GB of downloads a month. pg_dump gets every row as plain text, about 60 MB a night. Here the server
packs the rows before it sends them (pgcrypto, zlib), and they are unpacked into exactly the text that pg_dump writes. The password "x"
is no secret and protects nothing: pgcrypto is only used because it can compress. The connection itself is encrypted as always.

  python3 -I small_dump.py <folder>             writes database.sql and logins.sql into the folder
  python3 -I small_dump.py <folder> --compare   the same, and takes a normal pg_dump of the same moment and compares the two

The address of the database comes from SUPABASE_DB_URL. Everything is read in one snapshot. Any doubt (a row too few, a damaged piece,
an unknown table) ends the program with an error: backup.sh then takes a normal copy. The log is public: numbers and table names only."""
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

PIECE = 1_500_000        # about this much stored data per piece, so that the small server never holds much at once
PLAIN = {"uuid", "int2", "int4", "int8", "oid", "bool", "date", "timestamptz", "timestamp", "time", "numeric", "float4", "float8"}
END = "@@end@@"
HEAD = """--
-- PostgreSQL database dump
--

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

"""


class Problem(Exception):
    pass


class Session:
    """One psql that stays connected, so that everything is read in the same snapshot."""

    def __init__(self, url, folder):
        self.err = open(os.path.join(folder, "psql.err"), "w+", encoding="utf-8", errors="replace")
        self.p = subprocess.Popen(["psql", url, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"], stdin=subprocess.PIPE,
                                  stdout=subprocess.PIPE, stderr=self.err, encoding="utf-8", env=dict(os.environ, PGCLIENTENCODING="UTF8"))

    def ask(self, sql):
        try:
            self.p.stdin.write(sql + "\n\\echo " + END + "\n")
            self.p.stdin.flush()
        except BrokenPipeError:
            pass
        out = []
        for line in self.p.stdout:
            if line.rstrip("\n") == END:
                return out
            out.append(line.rstrip("\n"))
        self.p.wait()
        self.err.seek(0)
        raise Problem(self.err.read().strip()[:400] or "psql stopped")

    def close(self):
        try:
            self.p.stdin.close()
            self.p.wait(timeout=20)
        except Exception:
            self.p.kill()


def run(args):
    r = subprocess.run(args, capture_output=True)
    if r.returncode:
        raise Problem("%s: %s" % (args[0], r.stderr.decode("utf-8", "replace").strip()[:300]))
    return r


def column(name, typ):
    """SQL for one column, as COPY writes it."""
    c = "t." + name
    if typ in PLAIN:
        x = "pg_catalog.format('%s', " + c + ")"
    else:
        x = c if typ == "text" else "pg_catalog.format('%s', " + c + ")"
        for a, b in (("'\\'", "'\\\\'"), ("E'\\b'", "'\\b'"), ("E'\\f'", "'\\f'"), ("E'\\n'", "'\\n'"), ("E'\\r'", "'\\r'"), ("E'\\t'", "'\\t'"), ("E'\\x0B'", "'\\v'")):
            x = "pg_catalog.replace(%s, %s, %s)" % (x, a, b)
    return "case when %s is null then '\\N' else %s end" % (c, x)


def read_copy(path):
    """The one row (packed bytes, number of rows, fingerprint) of a COPY ... (format binary) file."""
    with open(path, "rb") as f:
        b = f.read()
    if b[:11] != b"PGCOPY\n\xff\r\n\0":
        raise Problem("a piece did not arrive")
    i = 19 + struct.unpack("!i", b[15:19])[0]
    fields, row = struct.unpack("!h", b[i:i + 2])[0], []
    i += 2
    for _ in range(fields):
        n = struct.unpack("!i", b[i:i + 4])[0]
        i += 4
        row.append(None if n < 0 else b[i:i + n])
        i += max(n, 0)
    if fields != 3 or struct.unpack("!h", b[i:i + 2])[0] != -1:
        raise Problem("a piece is not complete")
    return row[0], struct.unpack("!q", row[1])[0], row[2]


def unpack(path):
    data, rows, md5 = read_copy(path)
    if not rows:
        return b"", 0, 0
    with open(path, "wb") as f:
        f.write(data)
    text = run(["gpg", "--batch", "--quiet", "--no-tty", "--pinentry-mode", "loopback", "--passphrase", "x", "--decrypt", path]).stdout
    if text.count(b"\n") + 1 != rows or hashlib.md5(text).hexdigest().encode() != md5:
        raise Problem("a piece is not what the server sent")
    return text + b"\n", rows, len(data)


def tables(db, where):
    return [json.loads(x) for x in db.ask(
        "select json_build_object('s', quote_ident(n.nspname), 't', quote_ident(c.relname), 'name', c.relname, 'pages', pg_relation_size(c.oid) / current_setting('block_size')::int,"
        " 'bytes', pg_relation_size(c.oid) + 4 * coalesce(pg_relation_size(nullif(c.reltoastrelid, 0)), 0),"
        " 'cols', (select json_agg(json_build_array(quote_ident(a.attname), y.typname) order by a.attnum) from pg_attribute a join pg_type y on y.oid = a.atttypid"
        " where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''))"
        " from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and " + where + " order by c.relname collate \"C\";")]


def copy_table(db, crypt, t, folder, pool):
    """Fetches one table. Returns the parts of its text in order."""
    full, cols = t["s"] + "." + t["t"], t["cols"] or []
    if not cols:
        raise Problem("table %s has no columns" % t["name"])
    line = " || E'\\t' || ".join(column(*c) for c in cols)
    n = max(1, -(-t["bytes"] // PIECE))
    step = max(1, -(-t["pages"] // n))
    jobs, start = [], 0
    while start < t["pages"]:
        path = os.path.join(folder, "%s-%d.bin" % (hashlib.md5(full.encode()).hexdigest()[:12], start))
        end = start + step
        db.ask("\\copy (select %s.pgp_sym_encrypt_bytea(pg_catalog.convert_to(x, 'UTF8'), 'x', 'compress-algo=2,compress-level=6'), n, pg_catalog.md5(x)"
               " from (select pg_catalog.string_agg(%s, E'\\n') x, pg_catalog.count(*) n from only %s t where t.ctid >= '(%d,0)'::pg_catalog.tid and t.ctid < '(%d,0)'::pg_catalog.tid) q)"
               " to '%s' with (format binary)" % (crypt, line, full, start, end, path))
        jobs.append(pool.submit(unpack, path))
        start = end
    count = int(db.ask("select count(*) from only %s;" % full)[0])
    return ["COPY %s (%s) FROM stdin;\n" % (full, ", ".join(c[0] for c in cols)), jobs, count]


def write_table(out, t, got):
    head, jobs, count = got
    out.write(("--\n-- Data for Name: %s; Type: TABLE DATA; Schema: %s; Owner: -\n--\n\n" % (t["name"], t["s"]) + head).encode())
    rows = packed = size = 0
    for j in jobs:
        text, n, p = j.result()
        out.write(text)
        rows, packed, size = rows + n, packed + p, size + len(text)
    if rows != count:
        raise Problem("%s: %d rows instead of %d" % (t["name"], rows, count))
    out.write(b"\\.\n\n\n")
    return rows, packed, size


def blocks(path):
    """A dump as {table: fingerprint of its columns and rows} and the lines outside of the tables."""
    data, rest, now = {}, [], None
    with open(path, "rb") as f:
        for line in f:
            if now:
                if line == b"\\.\n":
                    data[now[0]] = now[1].hexdigest()
                    now = None
                else:
                    now[1].update(line)
            elif line.startswith(b"COPY ") and line.endswith(b" FROM stdin;\n"):
                now = (line.split(b" ", 2)[1].decode(), hashlib.sha256(line))
            elif line.strip() and not line.startswith((b"--", b"SET ", b"\\restrict", b"\\unrestrict", b"SELECT pg_catalog.set_config")):
                rest.append(line)
    return data, rest


def main(folder, compare):
    url = os.environ["SUPABASE_DB_URL"]
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(4) as pool:
        os.environ["GNUPGHOME"] = os.path.join(tmp, "gnupg")
        os.mkdir(os.environ["GNUPGHOME"], 0o700)
        db = Session(url, tmp)
        try:
            db.ask("begin isolation level repeatable read read only;" + "".join(" set local %s;" % x for x in (
                "statement_timeout = 0", "lock_timeout = '60s'", "idle_in_transaction_session_timeout = 0", "datestyle = iso", "intervalstyle = postgres",
                "extra_float_digits = 3", "bytea_output = hex", "row_security = off", "synchronize_seqscans = off", "max_parallel_workers_per_gather = 0",
                "standard_conforming_strings = on", "search_path = pg_catalog")))
            snapshot = db.ask("select pg_export_snapshot();")[0]
            crypt = db.ask("select quote_ident(n.nspname) from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto';")
            if not crypt:
                raise Problem("pgcrypto is not installed")
            # the structure: tables and functions before the rows, indexes, triggers and rules after them
            arch = os.path.join(tmp, "structure")
            run(["pg_dump", url, "--schema=public", "--schema-only", "--no-owner", "--no-privileges", "--format=custom", "--snapshot=" + snapshot, "-f", arch])
            for part in ("pre-data", "post-data"):
                run(["pg_restore", "--section=" + part, "--no-owner", "--no-privileges", "-f", os.path.join(tmp, part), arch])
            pre = open(os.path.join(tmp, "pre-data"), "rb").read()
            known = set(re.findall(rb"^CREATE (?:UNLOGGED )?TABLE (.+) \($", pre, re.M))
            todo = tables(db, "n.nspname = 'public'")
            if known != {(t["s"] + "." + t["t"]).encode() for t in todo}:
                raise Problem("the list of tables is not the same as in the structure")
            got = [(t, copy_table(db, crypt[0], t, tmp, pool)) for t in todo]
            seqs = []
            for name in db.ask("select quote_ident(c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S' order by c.relname collate \"C\";"):
                seqs += db.ask("select format('SELECT pg_catalog.setval(%%L, %%s, %%s);', 'public.%s', last_value, is_called) from public.%s;" % (name.replace("'", "''"), name))
            total = [0, 0, 0]
            with open(os.path.join(folder, "database.sql"), "wb") as out:
                out.write(pre)
                for t, g in got:
                    total = [a + b for a, b in zip(total, write_table(out, t, g))]
                for s in seqs:
                    out.write(("--\n-- Type: SEQUENCE SET; Schema: public; Owner: -\n--\n\n" + s.replace(", t);", ", true);").replace(", f);", ", false);") + "\n\n\n").encode())
                out.write(open(os.path.join(tmp, "post-data"), "rb").read())
            users = tables(db, "n.nspname = 'auth' and c.relname = 'users'")
            if len(users) != 1:
                raise Problem("the table of the logins was not found")
            with open(os.path.join(folder, "logins.sql"), "wb") as out:
                out.write(HEAD.encode())
                logins = write_table(out, users[0], copy_table(db, crypt[0], users[0], tmp, pool))
                out.write(b"--\n-- PostgreSQL database dump complete\n--\n\n")
            print("Copied %d tables with %d rows and %d logins. Rows: %.1f MB downloaded instead of %.1f MB."
                  % (len(todo), total[0], logins[0], (total[1] + logins[1]) / 1e6, (total[2] + logins[2]) / 1e6))
            if compare:
                same(folder, tmp, url, snapshot, len(todo))
        finally:
            db.close()
            subprocess.run(["gpgconf", "--kill", "gpg-agent"], capture_output=True)


def same(folder, tmp, url, snapshot, n):
    for name, how in (("database.sql", ["--schema=public"]), ("logins.sql", ["--table=auth.users", "--data-only"])):
        plain = os.path.join(tmp, "plain-" + name)
        run(["pg_dump", url, "--no-owner", "--no-privileges", "--snapshot=" + snapshot, "-f", plain] + how)
        (a, x), (b, y) = blocks(os.path.join(folder, name)), blocks(plain)
        bad = sorted(k for k in set(a) | set(b) if a.get(k) != b.get(k))
        if bad or x != y:
            raise Problem("the compressed copy differs from a normal one: %s" % (", ".join(bad) or "structure"))
    print("Compared with a normal copy of the same moment: all %d tables, the logins and the structure are the same." % n)


if __name__ == "__main__":
    try:
        main(sys.argv[1], "--compare" in sys.argv[2:])
    except Problem as e:
        sys.exit(str(e))
