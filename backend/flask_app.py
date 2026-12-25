"""Rep Log API — Flask + SQLite, built for PythonAnywhere.

Stores each user's documents (settings, one session per date, one body entry per date)
and syncs them between devices. Newer `updatedAt` always wins, deletions are kept as
tombstones so other devices learn about them.
"""
import datetime as dt
import glob
import gzip
import hashlib
import urllib.parse
import struct
import base64
import hmac
import io
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from functools import wraps

import shutil

from flask import Flask, Response, abort, g, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

BASE = os.path.dirname(os.path.abspath(__file__))
BACKUP_DIR = os.environ.get("REPLOG_BACKUPS", os.path.join(BASE, "backups"))
BACKUP_KEEP = 14
DB_PATH = os.environ.get("REPLOG_DB", os.path.join(BASE, "replog.sqlite3"))
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in os.environ.get("REPLOG_ORIGINS", "http://localhost:5173").split(",") if o.strip()}
MAX_USERS = int(os.environ.get("REPLOG_MAX_USERS", "20"))  # anyone can sign up until the server has this many accounts
MAX_INVITED = int(os.environ.get("REPLOG_MAX_INVITED", "5"))  # extra accounts that can join with an invite code
INVITE_DAYS = 7
TOKEN_DAYS = 180
IDLE_DAYS = 60  # a sign-in unused this long stops working
USER_QUOTA_BYTES = int(os.environ.get("REPLOG_USER_QUOTA_MB", "20")) * 1024 * 1024
DB_SOFT_LIMIT_BYTES = int(os.environ.get("REPLOG_DB_LIMIT_MB", "400")) * 1024 * 1024  # PythonAnywhere free disk is 512 MB
PW_MIN, PW_MAX = 8, 128
COMMON_PASSWORDS = set("""
password password1 password12 password123 passw0rd 12345678 123456789 1234567890 12345678910 87654321 11111111 00000000
qwertyuiop qwerty123 qwerty12 1q2w3e4r 1q2w3e4r5t asdfghjkl zxcvbnm1 iloveyou iloveyou1 sunshine princess football
baseball welcome1 welcome123 letmein1 abc12345 abcd1234 admin123 administrator trustno1 superman batman123 dragon12
monkey123 master123 shadow12 michael1 jennifer whatever starwars computer internet samsung1 google123 india123
kerala123 bharath1 krishna1 ganesh123 9876543210 123123123 1234qwer qwer1234 asdf1234 zaq12wsx 1qaz2wsx
gym12345 workout1 fitness1 replog123 rep-log1
""".split())
MAX_DOC_BYTES = 320 * 1024  # photos are compressed to ~200 KB before upload
KINDS = {"settings", "s", "b", "d", "p"}  # s = session, b = body entry, d = daily log (id = date); p = progress photo
LOGIN_WINDOW_MS = 15 * 60 * 1000
LOGIN_MAX_FAILS = 5  # per username and per IP address in the window
ID_RE = re.compile(r"^(?!(?:__proto__|constructor|prototype)$)[A-Za-z0-9_.:-]{1,40}$")
USER_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw_hash TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS docs (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  server_ts INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, id)
);
CREATE INDEX IF NOT EXISTS docs_by_ts ON docs (user_id, server_ts);
CREATE TABLE IF NOT EXISTS login_fails (
  key TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fails_by_key ON login_fails (key, ts);
CREATE TABLE IF NOT EXISTS telegram (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token TEXT,
  bot TEXT,
  chat_id TEXT,
  chat_name TEXT,
  prefs TEXT NOT NULL DEFAULT '{}',
  cron_key TEXT NOT NULL,
  last_sent INTEGER
);
CREATE TABLE IF NOT EXISTS invites (
  code_hash TEXT PRIMARY KEY,
  created_by INTEGER NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  used_by INTEGER,
  used_at INTEGER,
  note TEXT
);
CREATE TABLE IF NOT EXISTS security_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  t INTEGER NOT NULL,
  kind TEXT NOT NULL,
  device TEXT,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS sec_ev_user ON security_events (user_id, t);
CREATE TABLE IF NOT EXISTS blobs (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  data BLOB NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, name)
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (user_id, name, day)
);
"""


def now_ms():
    return int(time.time() * 1000)


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH, timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def migrate(_c):
    """Create missing tables and add columns added in later versions. Safe to run again, e.g. after a restore."""
    _c.executescript(SCHEMA)
    # Added later: set after the owner resets someone's password, so they must choose a new one.
    if "must_change" not in [r[1] for r in _c.execute("PRAGMA table_info(users)")]:
        _c.execute("ALTER TABLE users ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0")
    # Added for the "Devices" list: when a sign-in was last used and what it was.
    _tcols = [r[1] for r in _c.execute("PRAGMA table_info(tokens)")]
    if "last_used" not in _tcols:
        _c.execute("ALTER TABLE tokens ADD COLUMN last_used INTEGER")
    if "device" not in _tcols:
        _c.execute("ALTER TABLE tokens ADD COLUMN device TEXT")
    if "sudo_until" not in _tcols:
        _c.execute("ALTER TABLE tokens ADD COLUMN sudo_until INTEGER")
    # Two-step sign-in (TOTP authenticator codes) and one-time recovery codes.
    for col, decl in (("totp_secret", "TEXT"), ("totp_on", "INTEGER NOT NULL DEFAULT 0"), ("totp_last", "INTEGER NOT NULL DEFAULT 0"), ("recovery", "TEXT")):
        if col not in [r[1] for r in _c.execute("PRAGMA table_info(users)")]:
            _c.execute(f"ALTER TABLE users ADD COLUMN {col} {decl}")


with sqlite3.connect(DB_PATH) as _conn:
    migrate(_conn)


# ── CORS (only your frontend origins may call the API) ─────────────────────────

@app.before_request
def preflight():
    if request.method == "OPTIONS":
        return ("", 204)
    return None


@app.after_request
def security_headers(resp):
    # The API only returns JSON: never cache it, never sniff it, never frame it.
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    resp.headers["Strict-Transport-Security"] = "max-age=31536000"
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.after_request
def cors(resp):
    origin = (request.headers.get("Origin") or "").rstrip("/")
    if origin and (origin in ALLOWED_ORIGINS or "*" in ALLOWED_ORIGINS):
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        resp.headers["Access-Control-Max-Age"] = "86400"
    return resp


def err(msg, code):
    return jsonify({"error": msg}), code


@app.after_request
def no_server_details(resp):
    # Don't advertise what the server runs on.
    for h in ("Server", "X-Powered-By"):
        resp.headers.pop(h, None)
    return resp


@app.errorhandler(HTTPException)
def http_error(e):
    # Plain JSON instead of the framework's HTML error pages, which name the framework.
    msg = {400: "Bad request", 401: "Sign in first", 403: "Not allowed", 404: "Not found", 405: "Method not allowed",
           413: "That's too big to upload", 429: "Too many requests. Try again shortly"}.get(e.code, "Request failed")
    return jsonify({"error": msg}), e.code


@app.errorhandler(Exception)
def server_error(e):
    # Full details go to the private error log, never to the client.
    app.logger.exception("Unhandled error on %s %s", request.method, request.path)
    return jsonify({"error": "Server error. Try again in a moment"}), 500


# ── Pose model for the video form check ──────────────────────────────────────
# Public model files (MoveNet, Apache-2.0), served in pieces because the website host takes small uploads.
MODEL_DIR = os.path.join(BASE, "models")
MODEL_RE = re.compile(r"[a-z0-9-]+\.(json|bin)")


# MediaPipe BlazePose (Apache-2.0) files for the more accurate form check and the body scan. Only these names are served.
MP_DIR = os.path.join(MODEL_DIR, "mp")
MP_FILES = {"pose_landmark_full.tflite", "pose_landmark_heavy.tflite", "pose_solution_packed_assets.data", "pose_web.binarypb",
            "pose_solution_simd_wasm_bin.wasm", "pose_solution_wasm_bin.wasm", "pose_solution_simd_wasm_bin.data"}


@app.get("/models/mp/<name>")
def mp_file(name):
    if name not in MP_FILES or not os.path.isfile(os.path.join(MP_DIR, name)):
        abort(404)
    resp = send_from_directory(MP_DIR, name, max_age=31536000)
    if name.endswith(".wasm"):
        resp.mimetype = "application/wasm"
    resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return resp


@app.get("/models/<name>")
def model_file(name):
    if not MODEL_RE.fullmatch(name) or not os.path.isfile(os.path.join(MODEL_DIR, name)):
        abort(404)
    resp = send_from_directory(MODEL_DIR, name, max_age=31536000)
    resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return resp


# ── Auth ───────────────────────────────────────────────────────────────────────

def device_label():
    """A rough, non-identifying name for the device: 'Android · Chrome'."""
    ua = request.headers.get("User-Agent", "") if request else ""
    os_ = next((n for k, n in (("Android", "Android"), ("iPhone", "iPhone"), ("iPad", "iPad"), ("Windows", "Windows"),
                                ("Mac OS", "Mac"), ("CrOS", "Chromebook"), ("Linux", "Linux")) if k in ua), "Unknown device")
    br = next((n for k, n in (("EdgA", "Edge"), ("Edg/", "Edge"), ("SamsungBrowser", "Samsung Internet"), ("OPR", "Opera"),
                                ("Firefox", "Firefox"), ("FxiOS", "Firefox"), ("CriOS", "Chrome"), ("Chrome", "Chrome"),
                                ("Safari", "Safari")) if k in ua), "")
    if "; wv)" in ua:
        br = "app"
    return f"{os_} · {br}" if br else os_


def issue_token(user_id):
    token = secrets.token_urlsafe(32)
    t = now_ms()
    db = get_db()
    db.execute("DELETE FROM tokens WHERE expires < ? OR COALESCE(last_used, created) < ?", (t, t - IDLE_DAYS * 86400 * 1000))
    db.execute(
        "INSERT INTO tokens (token_hash, user_id, created, expires, last_used, device) VALUES (?, ?, ?, ?, ?, ?)",
        (hashlib.sha256(token.encode()).hexdigest(), user_id, t, t + TOKEN_DAYS * 86400 * 1000, t, device_label()),
    )
    db.commit()
    return token


def auth_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return err("Not signed in", 401)
        h = hashlib.sha256(header[7:].strip().encode()).hexdigest()
        t = now_ms()
        db = get_db()
        row = db.execute(
            "SELECT u.id, u.username, t.last_used, t.created FROM tokens t JOIN users u ON u.id = t.user_id "
            "WHERE t.token_hash = ? AND t.expires > ? AND COALESCE(t.last_used, t.created) > ?",
            (h, t, t - IDLE_DAYS * 86400 * 1000),
        ).fetchone()
        if not row:
            return err("Session expired, sign in again", 401)
        if t - (row["last_used"] or row["created"] or 0) > 10 * 60 * 1000:  # at most one write per 10 minutes
            db.execute("UPDATE tokens SET last_used = ? WHERE token_hash = ?", (t, h))
            db.commit()
        g.user_id, g.username, g.token_hash = row["id"], row["username"], h
        return fn(*args, **kwargs)
    return wrapper


def password_problem(password, username=""):
    if len(password) < PW_MIN:
        return f"Password must be at least {PW_MIN} characters"
    if len(password) > PW_MAX:
        return f"Password must be at most {PW_MAX} characters"
    low = password.lower()
    if low in COMMON_PASSWORDS or len(set(password)) < 4:
        return "That password is too easy to guess. Try three or four random words"
    if username and username.lower() in low:
        return "Don't put your username in your password"
    return None


# ── Two-step sign-in (RFC 6238 TOTP, works with Google Authenticator, Microsoft Authenticator, Aegis…) ──
def _b32(raw):
    return base64.b32encode(raw).decode().rstrip("=")


def totp_at(secret, step):
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    mac = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    o = mac[-1] & 15
    return "%06d" % ((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)


def totp_check(secret, code, last_step=0):
    """Returns the matching time step (±30 s allowed), or None. A step already used can't be used again."""
    code = re.sub(r"\D", "", str(code or ""))
    if len(code) != 6 or not secret:
        return None
    now = int(time.time() // 30)
    for st in (now - 1, now, now + 1):
        if st > last_step and hmac.compare_digest(totp_at(secret, st), code):
            return st
    return None


def make_recovery_codes():
    alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
    codes = ["".join(secrets.choice(alphabet) for _ in range(4)) + "-" + "".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(10)]
    return codes, json.dumps([hashlib.sha256(c.encode()).hexdigest() for c in codes])


def second_factor_ok(user_row, code):
    """Accepts an authenticator code or an unused recovery code. Saves what was used so it can't be reused."""
    db = get_db()
    st = totp_check(user_row["totp_secret"], code, user_row["totp_last"] or 0)
    if st:
        db.execute("UPDATE users SET totp_last = ? WHERE id = ?", (st, user_row["id"]))
        return "totp"
    norm = re.sub(r"[^a-z0-9]", "", str(code or "").lower())
    if len(norm) == 8:
        h = hashlib.sha256((norm[:4] + "-" + norm[4:]).encode()).hexdigest()
        left = json.loads(user_row["recovery"] or "[]")
        if h in left:
            left.remove(h)
            db.execute("UPDATE users SET recovery = ? WHERE id = ?", (json.dumps(left), user_row["id"]))
            log_event(user_row["id"], "recovery_used", f"{len(left)} left")
            return "recovery"
    return None


# ── Security activity: what happened to an account, shown to its owner ──
EVENT_TEXT = {
    "signin": "Signed in", "signin_fail": "Wrong password", "otp_fail": "Wrong two-step code", "password": "Password changed",
    "2fa_on": "Two-step sign-in turned on", "2fa_off": "Two-step sign-in turned off", "recovery_new": "New recovery codes made",
    "recovery_used": "Recovery code used", "device_out": "A device was signed out", "others_out": "All other devices signed out",
    "admin_reset": "Password reset by the server owner", "reauth": "Confirmed it's you for an owner action",
    "reauth_fail": "Wrong code or password when confirming an owner action",
}


def log_event(user_id, kind, detail=""):
    try:
        db = get_db()
        t = now_ms()
        db.execute("INSERT INTO security_events (user_id, t, kind, device, detail) VALUES (?, ?, ?, ?, ?)",
                   (user_id, t, kind, device_label() if request else "", str(detail)[:120]))
        db.execute("DELETE FROM security_events WHERE t < ?", (t - 90 * 86400 * 1000,))
    except Exception:  # never let logging break a request
        pass


def alert(user_id, text):
    """Best-effort Telegram alert for security events, if this account has the bot linked."""
    try:
        tg_send(user_id, "🔐 Rep Log security: " + text + "\nIf this wasn't you, sign out other devices in Plan → Devices and change your password.")
    except Exception:
        pass


def meta_get(key, default=None):
    row = get_db().execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def meta_set(key, value):
    get_db().execute("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, value))


# Used so a wrong username takes as long as a wrong password (no hint which usernames exist).
_DUMMY_HASH = generate_password_hash(secrets.token_hex(16))


def read_credentials():
    body = request.get_json(silent=True) or {}
    return str(body.get("username", "")).strip(), str(body.get("password", ""))


@app.get("/api/health")
def health():
    return jsonify({"ok": True, "time": now_ms(), "proxy": via_netlify()})


def owner_id():
    row = get_db().execute("SELECT MIN(id) FROM users").fetchone()
    return row[0]


def invite_hash(code):
    return hashlib.sha256(code.strip().upper().replace("-", "").encode()).hexdigest()


@app.post("/api/register")
def register():
    username, password = read_credentials()
    invite = str((request.get_json(silent=True) or {}).get("invite", "") or "").strip()
    if not USER_RE.match(username):
        return err("Username: 3–32 letters, numbers, dots, dashes or underscores", 400)
    problem = password_problem(password, username)
    if problem:
        return err(problem, 400)
    db = get_db()
    if db.execute("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE", (username,)).fetchone():
        return err("That username is taken", 409)
    users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    inv = None
    if invite:  # optional: still accepted, lets the owner add people beyond the limit
        inv = db.execute("SELECT * FROM invites WHERE code_hash = ? AND used_by IS NULL AND expires > ?", (invite_hash(invite), now_ms())).fetchone()
    if users and not inv and meta_get("signup", "open") == "invite":
        return err("Sign-ups are invite-only. Ask the owner for an invite code" if not invite else "That invite code is wrong, used or expired", 403)
    if users >= MAX_USERS + (MAX_INVITED if inv else 0):
        return err("This server is full. Ask the owner to make room", 403)
    # Slow down mass sign-ups: at most 5 new accounts per network every 15 minutes.
    if too_many_fails(["reg:" + client_ip()]):
        return err("Too many new accounts from this network. Try again in 15 minutes", 429)
    try:
        cur = db.execute(
            "INSERT INTO users (username, pw_hash, created) VALUES (?, ?, ?)",
            (username, generate_password_hash(password), now_ms()),
        )
    except sqlite3.IntegrityError:
        return err("That username is taken", 409)
    record_fail(["reg:" + client_ip()])
    if inv:
        db.execute("UPDATE invites SET used_by = ?, used_at = ? WHERE code_hash = ?", (cur.lastrowid, now_ms(), inv["code_hash"]))
    db.commit()
    return jsonify({"token": issue_token(cur.lastrowid), "username": username, "owner": cur.lastrowid == owner_id(), "new": True})


@app.post("/api/invites")
@auth_required
def create_invite():
    """The first account on the server (you) can invite people. Each code works once, for 7 days."""
    bad = owner_gate()
    if bad:
        return bad
    db = get_db()
    users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if users >= MAX_USERS + MAX_INVITED:
        return err(f"The server already has {users} accounts, the most allowed", 403)
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    raw = "".join(secrets.choice(alphabet) for _ in range(8))
    note = str((request.get_json(silent=True) or {}).get("note", ""))[:40]
    t = now_ms()
    db.execute("INSERT INTO invites (code_hash, created_by, created, expires, note) VALUES (?, ?, ?, ?, ?)",
               (invite_hash(raw), g.user_id, t, t + INVITE_DAYS * 86400 * 1000, note))
    db.commit()
    return jsonify({"code": f"{raw[:4]}-{raw[4:]}", "expires": t + INVITE_DAYS * 86400 * 1000, "invites": list_invites()})


def list_invites():
    rows = get_db().execute(
        "SELECT i.code_hash, i.created, i.expires, i.used_at, i.note, u.username FROM invites i LEFT JOIN users u ON u.id = i.used_by ORDER BY i.created DESC LIMIT 20"
    ).fetchall()
    t = now_ms()
    return [{"id": r["code_hash"][:10], "note": r["note"], "created": r["created"], "expires": r["expires"],
             "used_by": r["username"], "used_at": r["used_at"], "active": r["username"] is None and r["expires"] > t} for r in rows]


@app.get("/api/invites")
@auth_required
def get_invites():
    bad = owner_gate()
    if bad:
        return bad
    users = [r["username"] for r in get_db().execute("SELECT username FROM users ORDER BY id").fetchall()]
    return jsonify({"invites": list_invites(), "users": users})


@app.post("/api/invites/revoke")
@auth_required
def revoke_invite():
    bad = owner_gate()
    if bad:
        return bad
    pid = str((request.get_json(silent=True) or {}).get("id", ""))
    db = get_db()
    db.execute("UPDATE invites SET expires = 0 WHERE substr(code_hash, 1, 10) = ? AND used_by IS NULL", (pid,))
    db.commit()
    return jsonify({"invites": list_invites()})


NF_SECRET = os.environ.get("REPLOG_NF_SECRET", "")


def _b64url(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def via_netlify():
    """True when the request came through the site's Netlify proxy: Netlify signs each proxied request
    (x-nf-sign, HS256) with a secret only it and this server know, so the header can't be faked by
    someone calling the server directly."""
    if hasattr(g, "_via_nf"):
        return g._via_nf
    ok = False
    tok = request.headers.get("X-Nf-Sign", "")
    if NF_SECRET and tok.count(".") == 2:
        try:
            h, p, sig = tok.split(".")
            want = hmac.new(NF_SECRET.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest()
            if hmac.compare_digest(want, _b64url(sig)) and json.loads(_b64url(h)).get("alg") == "HS256":
                claims = json.loads(_b64url(p))
                ok = claims.get("iss") == "netlify" and float(claims.get("exp", 0)) > time.time()
        except Exception:
            ok = False
    g._via_nf = ok
    return ok


def client_ip():
    # Through the signed Netlify proxy, Netlify's header carries the visitor's address.
    if via_netlify():
        ip = (request.headers.get("X-Nf-Client-Connection-Ip") or "").strip()
        if ip:
            return ip
    # Direct: PythonAnywhere puts the real client address in X-Real-IP.
    return (request.headers.get("X-Real-IP") or request.remote_addr or "?").split(",")[0].strip()


def too_many_fails(keys):
    db = get_db()
    since = now_ms() - LOGIN_WINDOW_MS
    db.execute("DELETE FROM login_fails WHERE ts < ?", (since,))
    for k in keys:
        if db.execute("SELECT COUNT(*) FROM login_fails WHERE key = ? AND ts >= ?", (k, since)).fetchone()[0] >= LOGIN_MAX_FAILS:
            return True
    return False


SPIKE_FAILS = 15      # wrong passwords or codes across the whole server in an hour
SPRAY_ACCOUNTS = 4    # different accounts tried from one address in an hour


def owner_alert(kind, text):
    """Telegram the owner about server-wide trouble, at most once an hour per kind."""
    try:
        key, t = "alert:" + kind, now_ms()
        if t - int(meta_get(key, "0") or 0) < 3600 * 1000:
            return
        meta_set(key, str(t))
        get_db().commit()
        oid = owner_id()
        if oid:
            tg_send(oid, "🚨 Rep Log server: " + text)
    except Exception:  # alerts must never break sign-in
        pass


def watch_fails(ip):
    """Spot attacks that per-account lockouts don't: a flood of failures, or one address trying many accounts."""
    db, hour = get_db(), now_ms() - 3600 * 1000
    total = db.execute("SELECT COUNT(*) FROM security_events WHERE kind IN ('signin_fail', 'otp_fail', 'unknown_user', 'blocked') AND t > ?", (hour,)).fetchone()[0]
    if total >= SPIKE_FAILS:
        users = db.execute("SELECT COUNT(DISTINCT substr(detail, instr(detail, ' u:'))) FROM security_events WHERE kind IN ('signin_fail', 'otp_fail', 'unknown_user', 'blocked') AND t > ?", (hour,)).fetchone()[0]
        owner_alert("spike", f"{total} failed sign-ins in the last hour, against {users} account{'s' if users != 1 else ''}. "
                             "Lockouts are holding them off. If this keeps up, switch sign-ups to invite only and make sure two-step sign-in is on.")
    tried = db.execute("SELECT COUNT(DISTINCT detail) FROM security_events WHERE kind IN ('signin_fail', 'unknown_user') AND t > ? AND detail LIKE ?",
                       (hour, "ip:" + ip + " %")).fetchone()[0]
    if tried >= SPRAY_ACCOUNTS:
        owner_alert("spray:" + ip, f"one address ({ip}, {device_label()}) tried {tried} different accounts in the last hour. Someone may be guessing passwords.")


def record_fail(keys):
    db = get_db()
    t = now_ms()
    db.executemany("INSERT INTO login_fails (key, ts) VALUES (?, ?)", [(k, t) for k in keys])
    db.commit()


@app.post("/api/login")
def login():
    username, password = read_credentials()
    keys = ["u:" + username.lower(), "ip:" + client_ip()]
    if too_many_fails(keys):
        # Attempts held off by the lockout still count towards the server-wide alert (capped, so a flood can't fill the disk).
        db = get_db()
        if db.execute("SELECT COUNT(*) FROM security_events WHERE kind = 'blocked' AND t > ?", (now_ms() - 3600 * 1000,)).fetchone()[0] < 200:
            log_event(0, "blocked", f"ip:{client_ip()} u:{username.lower()[:40]}")
            db.commit()
        watch_fails(client_ip())
        return err("Too many wrong passwords. Try again in 15 minutes", 429)
    if len(password) > PW_MAX:
        return err("Wrong username or password", 401)
    db = get_db()
    row = db.execute("SELECT id, username, pw_hash, must_change, totp_on, totp_secret, totp_last, recovery FROM users WHERE username = ? COLLATE NOCASE ORDER BY id LIMIT 1", (username,)).fetchone()
    ok = check_password_hash(row["pw_hash"] if row else _DUMMY_HASH, password)
    if not row or not ok:
        record_fail(keys)
        # Remember which address and username failed, so password guessing across accounts shows up.
        log_event(row["id"] if row else 0, "signin_fail" if row else "unknown_user", f"ip:{client_ip()} u:{username.lower()[:40]}")
        db.commit()
        watch_fails(client_ip())
        if row:
            n = db.execute("SELECT COUNT(*) FROM security_events WHERE user_id = ? AND kind = 'signin_fail' AND t > ?", (row["id"], now_ms() - 15 * 60 * 1000)).fetchone()[0]
            db.commit()
            if n == 3:
                alert(row["id"], f"3 wrong passwords for {row['username']} in 15 minutes ({device_label()}).")
        return err("Wrong username or password", 401)
    if row["totp_on"]:
        code = (request.get_json(silent=True) or {}).get("otp")
        if not code:
            return jsonify({"error": "Enter the 6-digit code from your authenticator app", "otp_required": True}), 401
        used = second_factor_ok(row, code)
        if not used:
            record_fail(keys)
            log_event(row["id"], "otp_fail", f"ip:{client_ip()} u:{username.lower()[:40]}")
            db.commit()
            watch_fails(client_ip())
            return jsonify({"error": "That code is wrong or already used. Wait for a new one", "otp_required": True}), 401
    token = issue_token(row["id"])
    known = db.execute("SELECT COUNT(*) FROM security_events WHERE user_id = ? AND kind = 'signin' AND device = ?", (row["id"], device_label())).fetchone()[0]
    log_event(row["id"], "signin")
    db.commit()
    if not known:
        alert(row["id"], f"new sign-in to {row['username']} from {device_label()}.")
    return jsonify({"token": token, "username": row["username"], "owner": row["id"] == owner_id(), "must_change": bool(row["must_change"])})


@app.post("/api/password")
@auth_required
def change_password():
    """Change the password. Signs out every other device and returns a fresh token for this one."""
    body = request.get_json(silent=True) or {}
    old, new = str(body.get("password", ""))[:PW_MAX + 1], str(body.get("new_password", ""))
    keys = ["pw:" + str(g.user_id)]
    if too_many_fails(keys):
        return err("Too many wrong passwords. Try again in 15 minutes", 429)
    db = get_db()
    row = db.execute("SELECT pw_hash FROM users WHERE id = ?", (g.user_id,)).fetchone()
    if not row or not check_password_hash(row["pw_hash"], old):
        record_fail(keys)
        return err("Current password is wrong", 403)
    problem = password_problem(new, g.username)
    if problem:
        return err(problem.replace("Password", "New password", 1), 400)
    if new == old:
        return err("Choose a different password from the current one", 400)
    db.execute("UPDATE users SET pw_hash = ?, must_change = 0 WHERE id = ?", (generate_password_hash(new), g.user_id))
    db.execute("DELETE FROM tokens WHERE user_id = ?", (g.user_id,))
    log_event(g.user_id, "password")
    db.commit()
    alert(g.user_id, f"the password for {g.username} was changed.")
    return jsonify({"token": issue_token(g.user_id), "username": g.username})


@app.post("/api/account/delete")
@auth_required
def delete_account():
    """Delete this account and everything stored for it. Needs the password again."""
    body = request.get_json(silent=True) or {}
    keys = ["pw:" + str(g.user_id)]
    if too_many_fails(keys):
        return err("Too many wrong passwords. Try again in 15 minutes", 429)
    db = get_db()
    row = db.execute("SELECT id, pw_hash, totp_on, totp_secret, totp_last, recovery FROM users WHERE id = ?", (g.user_id,)).fetchone()
    if not row or not check_password_hash(row["pw_hash"], str(body.get("password", ""))):
        record_fail(keys)
        return err("Password is wrong", 403)
    if row["totp_on"] and not second_factor_ok(row, body.get("otp")):
        record_fail(keys)
        return err("Enter a current code from your authenticator app (or a recovery code)", 403)
    others = db.execute("SELECT COUNT(*) FROM users WHERE id != ?", (g.user_id,)).fetchone()[0]
    if g.user_id == owner_id() and others:
        return err("This is the server owner's account. Delete the other accounts first, or keep it", 409)
    uid = g.user_id
    for table in ("docs", "tokens", "telegram", "jobs", "security_events", "blobs"):
        db.execute(f"DELETE FROM {table} WHERE user_id = ?", (uid,))
    db.execute("DELETE FROM invites WHERE created_by = ? AND used_by IS NULL", (uid,))
    db.execute("DELETE FROM login_fails WHERE key = ? OR key = ?", ("pw:" + str(uid), "u:" + g.username.lower()))
    db.execute("DELETE FROM users WHERE id = ?", (uid,))
    db.commit()
    return jsonify({"ok": True})


# ── Workout buddies (opt-in, both ways) ─────────────────────────────────────────

def buddy_summary(uid, username, me_id):
    db = get_db()
    row = db.execute("SELECT data FROM docs WHERE user_id = ? AND kind = 'settings' AND deleted = 0", (uid,)).fetchone()
    st = json.loads(row["data"]) if row and row["data"] else {}
    share = st.get("buddy") or {}
    if not share.get("on"):
        return None
    today = local_now(uid).date()
    week0 = today - dt.timedelta(days=today.weekday())
    since = (today - dt.timedelta(days=400)).isoformat()
    sessions = []
    for r in db.execute("SELECT id, data FROM docs WHERE user_id = ? AND kind = 's' AND deleted = 0 AND id >= ?", (uid, since)):
        try:
            s = json.loads(r["data"]); s.setdefault("date", r["id"]); dt.date.fromisoformat(s["date"]); sessions.append(s)
        except (ValueError, TypeError, KeyError):
            continue
    goal = max(1, int(fnum(st.get("weeklyGoal")) or 5))
    per_week, before, this_week = {}, {}, {}
    week_sessions = week_sets = 0
    last = None
    for s in sessions:
        sets, _vol = sess_stats(s)
        if not sets:
            continue
        d = dt.date.fromisoformat(s["date"])
        ws = d - dt.timedelta(days=d.weekday())
        per_week[ws] = per_week.get(ws, 0) + 1
        last = max(last or s["date"], s["date"])
        if d >= week0:
            week_sessions += 1; week_sets += sets
        for ex in s.get("exercises", []):
            if ex.get("unit") != "reps" or ex.get("bw"):
                continue
            best = max([e1rm(x) for x in done_sets(ex)] or [0])
            if not best:
                continue
            k = str(ex.get("name", "")).strip()
            bag = this_week if d >= week0 else before
            if best > bag.get(k.lower(), (None, 0))[1]:
                bag[k.lower()] = (k, best)
    streak, w = 0, week0
    if per_week.get(w, 0) < goal:
        w -= dt.timedelta(days=7)
    while per_week.get(w, 0) >= goal:
        streak += 1; w -= dt.timedelta(days=7)
    prs = []
    for key, (name, best) in this_week.items():
        prev = before.get(key, (None, 0))[1]
        if prev and best > prev + 0.05:
            pr = {"name": name, "gain_pct": round((best - prev) / prev * 100, 1)}
            if share.get("lifts"):
                pr["e1rm"] = round(best, 1)
            prs.append(pr)
    prs.sort(key=lambda x: -x["gain_pct"])
    show = lambda k: share.get(k) is not False  # each part is shared unless switched off
    hidden = [k for k in ("prs", "streak", "last") if not show(k)]
    return {"username": username, "name": (st.get("name") or "").strip()[:30] or username, "me": uid == me_id,
            "sessions_week": week_sessions, "sets_week": week_sets, "goal": goal,
            "streak": streak if show("streak") else None, "last_workout": last if show("last") else None,
            "prs": prs[:8] if show("prs") else [], "pr_count": len(prs) if show("prs") else None,
            "lifts_shared": bool(share.get("lifts")) and show("prs"), "hidden": hidden}


@app.get("/api/buddies")
@auth_required
def buddies():
    """Everyone who has switched sharing on. You only see others once you share too."""
    me_s = buddy_summary(g.user_id, g.username, g.user_id)
    users = get_db().execute("SELECT id, username FROM users ORDER BY id").fetchall()
    if not me_s:
        others = sum(1 for u in users if u["id"] != g.user_id and buddy_summary(u["id"], u["username"], g.user_id))
        return jsonify({"opted_in": False, "others_sharing": others})
    board = [b for b in (buddy_summary(u["id"], u["username"], g.user_id) for u in users) if b]
    board.sort(key=lambda b: (-b["sets_week"], -b["sessions_week"]))
    return jsonify({"opted_in": True, "board": board, "challenge": "Most hard sets this week", "resets": "Monday"})


@app.get("/api/sessions")
@auth_required
def sessions_list():
    rows = get_db().execute(
        "SELECT token_hash, created, last_used, device FROM tokens WHERE user_id = ? AND expires > ? ORDER BY COALESCE(last_used, created) DESC",
        (g.user_id, now_ms()),
    ).fetchall()
    return jsonify({"sessions": [{
        "id": r["token_hash"][:12], "created": r["created"], "last_used": r["last_used"] or r["created"],
        "device": r["device"] or "Older sign-in", "current": r["token_hash"] == g.token_hash,
    } for r in rows]})


@app.post("/api/sessions/revoke")
@auth_required
def sessions_revoke():
    """Sign out one device ({id}) or every device except this one ({others: true})."""
    body = request.get_json(silent=True) or {}
    db = get_db()
    if body.get("others"):
        cur = db.execute("DELETE FROM tokens WHERE user_id = ? AND token_hash != ?", (g.user_id, g.token_hash))
    else:
        sid = str(body.get("id", ""))
        if not re.match(r"^[0-9a-f]{12}$", sid):
            return err("Unknown device", 400)
        if g.token_hash.startswith(sid):
            return err("Use Sign out to sign out this device", 400)
        cur = db.execute("DELETE FROM tokens WHERE user_id = ? AND substr(token_hash, 1, 12) = ?", (g.user_id, sid))
    if cur.rowcount:
        log_event(g.user_id, "others_out" if body.get("others") else "device_out")
    db.commit()
    return jsonify({"ok": True, "removed": cur.rowcount})


def _check_pw(body, prefix="pw:"):
    keys = [prefix + str(g.user_id)]
    if too_many_fails(keys):
        return None, err("Too many wrong tries. Try again in 15 minutes", 429)
    row = get_db().execute("SELECT id, pw_hash, totp_on, totp_secret, totp_last, recovery FROM users WHERE id = ?", (g.user_id,)).fetchone()
    if not row or not check_password_hash(row["pw_hash"], str(body.get("password", ""))[:PW_MAX + 1]):
        record_fail(keys)
        return None, err("Password is wrong", 403)
    return row, None


@app.post("/api/2fa/setup")
@auth_required
def twofa_setup():
    """Step 1: make a new secret (not active yet). The app shows it as a QR code."""
    body = request.get_json(silent=True) or {}
    row, bad = _check_pw(body)
    if bad:
        return bad
    if row["totp_on"]:
        return err("Two-step sign-in is already on", 409)
    secret = _b32(secrets.token_bytes(20))
    db = get_db()
    db.execute("UPDATE users SET totp_secret = ?, totp_last = 0 WHERE id = ?", (secret, g.user_id))
    db.commit()
    label = urllib.parse.quote(f"Rep Log:{g.username}")
    return jsonify({"secret": secret, "uri": f"otpauth://totp/{label}?secret={secret}&issuer=Rep%20Log&digits=6&period=30"})


@app.post("/api/2fa/enable")
@auth_required
def twofa_enable():
    """Step 2: prove the authenticator works. Returns 10 one-time recovery codes, shown once."""
    body = request.get_json(silent=True) or {}
    keys = ["otp:" + str(g.user_id)]
    if too_many_fails(keys):
        return err("Too many wrong codes. Try again in 15 minutes", 429)
    db = get_db()
    row = db.execute("SELECT totp_on, totp_secret FROM users WHERE id = ?", (g.user_id,)).fetchone()
    if row["totp_on"] or not row["totp_secret"]:
        return err("Start the setup again", 409)
    st = totp_check(row["totp_secret"], body.get("code"))
    if not st:
        record_fail(keys)
        return err("That code doesn't match. Check the time on your phone is automatic, then try the newest code", 400)
    codes, hashed = make_recovery_codes()
    db.execute("UPDATE users SET totp_on = 1, totp_last = ?, recovery = ? WHERE id = ?", (st, hashed, g.user_id))
    db.execute("DELETE FROM tokens WHERE user_id = ? AND token_hash != ?", (g.user_id, g.token_hash))  # others must sign in with a code
    log_event(g.user_id, "2fa_on")
    db.commit()
    alert(g.user_id, f"two-step sign-in was turned on for {g.username}.")
    return jsonify({"ok": True, "recovery_codes": codes})


@app.post("/api/2fa/disable")
@auth_required
def twofa_disable():
    body = request.get_json(silent=True) or {}
    row, bad = _check_pw(body)
    if bad:
        return bad
    if not row["totp_on"]:
        return jsonify({"ok": True})
    if not second_factor_ok(row, body.get("code")):
        record_fail(["pw:" + str(g.user_id)])
        return err("Enter a current code from your authenticator app (or a recovery code)", 403)
    db = get_db()
    db.execute("UPDATE users SET totp_on = 0, totp_secret = NULL, totp_last = 0, recovery = NULL WHERE id = ?", (g.user_id,))
    log_event(g.user_id, "2fa_off")
    db.commit()
    alert(g.user_id, f"two-step sign-in was turned OFF for {g.username}.")
    return jsonify({"ok": True})


@app.post("/api/2fa/recovery")
@auth_required
def twofa_recovery():
    body = request.get_json(silent=True) or {}
    row, bad = _check_pw(body)
    if bad:
        return bad
    if not row["totp_on"]:
        return err("Turn on two-step sign-in first", 409)
    if not second_factor_ok(row, body.get("code")):
        record_fail(["pw:" + str(g.user_id)])
        return err("Enter a current code from your authenticator app", 403)
    codes, hashed = make_recovery_codes()
    db = get_db()
    db.execute("UPDATE users SET recovery = ? WHERE id = ?", (hashed, g.user_id))
    log_event(g.user_id, "recovery_new")
    db.commit()
    return jsonify({"ok": True, "recovery_codes": codes})


@app.get("/api/security")
@auth_required
def security_overview():
    db = get_db()
    u = db.execute("SELECT totp_on, recovery FROM users WHERE id = ?", (g.user_id,)).fetchone()
    rows = db.execute("SELECT t, kind, device, detail FROM security_events WHERE user_id = ? ORDER BY t DESC LIMIT 40", (g.user_id,)).fetchall()
    return jsonify({
        "totp_on": bool(u["totp_on"]), "recovery_left": len(json.loads(u["recovery"] or "[]")) if u["totp_on"] else 0,
        "telegram": bool(tg_row(g.user_id) and tg_row(g.user_id)["chat_id"]),
        "events": [{"t": r["t"], "kind": r["kind"], "text": EVENT_TEXT.get(r["kind"], r["kind"]), "device": r["device"], "detail": ("from " + r["detail"][3:].split(" ")[0]) if (r["detail"] or "").startswith("ip:") else r["detail"]} for r in rows],
    })


@app.route("/api/admin/signup", methods=["GET", "POST"])
@auth_required
def admin_signup():
    """Owner switch: anyone can sign up (up to the limit), or only people with an invite code."""
    bad = owner_gate()
    if bad:
        return bad
    if request.method == "POST":
        bad = sudo_gate()
        if bad:
            return bad
        mode = (request.get_json(silent=True) or {}).get("mode")
        if mode not in ("open", "invite"):
            return err("Pick open or invite", 400)
        meta_set("signup", mode)
        get_db().commit()
    return jsonify({"mode": meta_get("signup", "open")})


@app.post("/api/logout")
@auth_required
def logout():
    db = get_db()
    db.execute("DELETE FROM tokens WHERE token_hash = ?", (g.token_hash,))
    db.commit()
    return jsonify({"ok": True})


@app.get("/api/me")
@auth_required
def me():
    row = get_db().execute("SELECT must_change, totp_on FROM users WHERE id = ?", (g.user_id,)).fetchone()
    return jsonify({"username": g.username, "owner": g.user_id == owner_id(), "must_change": bool(row and row["must_change"]), "totp_on": bool(row and row["totp_on"])})


# ── Owner tools: accounts list, password reset, removal ─────────────────────────

OWNER_NEEDS_2FA = os.environ.get("REPLOG_OWNER_2FA", "1") != "0"
SUDO_MS = 5 * 60 * 1000


def owner_gate():
    """The owner account can reset passwords, delete people and roll back the server, so it must have two-step sign-in on."""
    if g.user_id != owner_id():
        return err("Only the server owner can do this", 403)
    if OWNER_NEEDS_2FA:
        row = get_db().execute("SELECT totp_on FROM users WHERE id = ?", (g.user_id,)).fetchone()
        if not (row and row["totp_on"]):
            return jsonify({"error": "Turn on two-step sign-in (Plan › Account › Security) to use the owner tools", "need_2fa": True}), 403
    return None


def owner_only(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        bad = owner_gate()
        return bad if bad else fn(*args, **kwargs)
    return wrapper


def reauth_method(uid):
    row = get_db().execute("SELECT totp_on FROM users WHERE id = ?", (uid,)).fetchone()
    return "otp" if row and row["totp_on"] else "password"


def sudo_required(fn):
    """Dangerous actions need the code (or password) entered again in the last 5 minutes on this device,
    so a phone left signed in can't be used to wipe or copy everything."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        bad = sudo_gate()
        return bad if bad else fn(*args, **kwargs)
    return wrapper


def sudo_gate():
    row = get_db().execute("SELECT sudo_until FROM tokens WHERE token_hash = ?", (g.token_hash,)).fetchone()
    if not row or (row["sudo_until"] or 0) < now_ms():
        return jsonify({"error": "Confirm it's you first", "reauth": True, "method": reauth_method(g.user_id)}), 403
    return None


@app.post("/api/reauth")
@auth_required
def reauth():
    body = request.get_json(silent=True) or {}
    keys = ["re:" + str(g.user_id)]
    if too_many_fails(keys):
        return err("Too many wrong tries. Try again in 15 minutes", 429)
    db = get_db()
    row = db.execute("SELECT id, pw_hash, totp_on, totp_secret, totp_last, recovery FROM users WHERE id = ?", (g.user_id,)).fetchone()
    if row["totp_on"]:
        ok = bool(second_factor_ok(row, str(body.get("otp", ""))[:20]))
        wrong = "That code is wrong or already used. Wait for a new one"
    else:
        ok = check_password_hash(row["pw_hash"], str(body.get("password", ""))[:PW_MAX + 1])
        wrong = "Wrong password"
    if not ok:
        record_fail(keys)
        log_event(g.user_id, "reauth_fail")
        db.commit()
        return jsonify({"error": wrong, "method": reauth_method(g.user_id)}), 400
    until = now_ms() + SUDO_MS
    db.execute("UPDATE tokens SET sudo_until = ? WHERE token_hash = ?", (until, g.token_hash))
    log_event(g.user_id, "reauth")
    db.commit()
    return jsonify({"ok": True, "until": until})


def target_user(body):
    try:
        uid = int(body.get("user_id"))
    except (TypeError, ValueError):
        return None, err("Pick an account", 400)
    row = get_db().execute("SELECT id, username FROM users WHERE id = ?", (uid,)).fetchone()
    if not row:
        return None, err("That account no longer exists", 404)
    if row["id"] == g.user_id:
        return None, err("Use Change password or Delete account for your own account", 400)
    return row, None


@app.get("/api/admin/users")
@auth_required
@owner_only
def admin_users():
    db = get_db()
    rows = db.execute("""
        SELECT u.id, u.username, u.created, u.must_change,
               (SELECT MAX(updated_at) FROM docs d WHERE d.user_id = u.id) AS last_change,
               (SELECT MAX(created) FROM tokens t WHERE t.user_id = u.id) AS last_sign_in,
               (SELECT COUNT(*) FROM docs d WHERE d.user_id = u.id AND d.kind = 's' AND d.deleted = 0) AS workouts,
               (SELECT COALESCE(SUM(LENGTH(data)), 0) FROM docs d WHERE d.user_id = u.id) AS bytes
        FROM users u ORDER BY u.id""").fetchall()
    me_id = owner_id()
    return jsonify({"users": [{
        "id": r["id"], "username": r["username"], "created": r["created"], "owner": r["id"] == me_id, "must_change": bool(r["must_change"]),
        "last_active": max(r["last_change"] or 0, (r["last_sign_in"] or 0) * (1000 if (r["last_sign_in"] or 0) < 1e12 else 1)),
        "workouts": r["workouts"], "kb": round((r["bytes"] or 0) / 1024),
    } for r in rows], "max_users": MAX_USERS})


@app.post("/api/admin/reset-password")
@auth_required
@owner_only
@sudo_required
def admin_reset_password():
    """Give an account a one-time temporary password. They are signed out and must pick a new one."""
    row, bad = target_user(request.get_json(silent=True) or {})
    if bad:
        return bad
    alphabet = "abcdefghjkmnpqrstuvwxyz23456789"  # no look-alikes such as l/1 or o/0
    temp = "-".join("".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(3))
    db = get_db()
    # The owner checks who they're talking to in person, so this also turns off two-step sign-in (lost phone).
    db.execute("UPDATE users SET pw_hash = ?, must_change = 1, totp_on = 0, totp_secret = NULL, totp_last = 0, recovery = NULL WHERE id = ?", (generate_password_hash(temp), row["id"]))
    log_event(row["id"], "admin_reset")
    db.execute("DELETE FROM tokens WHERE user_id = ?", (row["id"],))
    db.execute("DELETE FROM login_fails WHERE key = ? OR key = ?", ("u:" + row["username"].lower(), "pw:" + str(row["id"])))
    db.commit()
    return jsonify({"ok": True, "username": row["username"], "temp_password": temp})


@app.post("/api/admin/delete-user")
@auth_required
@owner_only
@sudo_required
def admin_delete_user():
    body = request.get_json(silent=True) or {}
    row, bad = target_user(body)
    if bad:
        return bad
    if str(body.get("confirm", "")).strip().lower() != row["username"].lower():
        return err("Type the username exactly to confirm", 400)
    db = get_db(); uid = row["id"]
    for table in ("docs", "tokens", "telegram", "jobs", "security_events", "blobs"):
        db.execute(f"DELETE FROM {table} WHERE user_id = ?", (uid,))
    db.execute("DELETE FROM invites WHERE created_by = ? AND used_by IS NULL", (uid,))
    db.execute("DELETE FROM login_fails WHERE key = ? OR key = ?", ("pw:" + str(uid), "u:" + row["username"].lower()))
    db.execute("DELETE FROM users WHERE id = ?", (uid,))
    db.commit()
    return jsonify({"ok": True})


# ── Server backups (owner only): list, download, back up now, restore ─────────

BACKUP_RE = re.compile(r"(replog-\d{4}-\d{2}-\d{2}|before-restore-\d{8}-\d{6})\.sqlite3")
PRE_KEEP = 3


def backup_list():
    os.makedirs(BACKUP_DIR, exist_ok=True)
    out = []
    for path in glob.glob(os.path.join(BACKUP_DIR, "*.sqlite3")):
        name = os.path.basename(path)
        if not BACKUP_RE.fullmatch(name):
            continue
        out.append({"name": name, "kb": max(1, round(os.path.getsize(path) / 1024)), "at": int(os.path.getmtime(path) * 1000),
                    "kind": "before-restore" if name.startswith("before-restore") else "daily"})
    out.sort(key=lambda b: b["at"], reverse=True)
    return out


def backups_payload():
    return {"backups": backup_list(), "keep": BACKUP_KEEP, "db_kb": round(os.path.getsize(DB_PATH) / 1024)}


@app.get("/api/admin/backups")
@auth_required
@owner_only
def admin_backups():
    return jsonify(backups_payload())


@app.post("/api/admin/backups/now")
@auth_required
@owner_only
def admin_backup_now():
    try:
        backup_db()
    except Exception as e:
        return err(f"Backup failed: {e}", 500)
    return jsonify(backups_payload())


@app.get("/api/admin/backups/file/<name>")
@auth_required
@owner_only
@sudo_required
def admin_backup_file(name):
    path = os.path.join(BACKUP_DIR, name)
    if not BACKUP_RE.fullmatch(name) or not os.path.isfile(path):
        return err("That backup no longer exists", 404)
    with open(path, "rb") as f:
        data = gzip.compress(f.read())
    resp = Response(data, mimetype="application/gzip")
    resp.headers["Content-Disposition"] = f'attachment; filename="{name}.gz"'
    resp.headers["Cache-Control"] = "no-store"
    return resp


def check_backup_file(path):
    """Make sure a file is an undamaged Rep Log database before it replaces the live one."""
    try:
        c = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        try:
            tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            if not {"users", "docs"} <= tables:
                raise ValueError("That file isn't a Rep Log server backup")
            if c.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise ValueError("That backup file is damaged")
            return c.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        finally:
            c.close()
    except sqlite3.DatabaseError:
        raise ValueError("That file isn't a Rep Log server backup")


def restore_db(src_path):
    """Replace the live database with a backup. The current database is saved first as a before-restore copy,
    and progress photos (which daily backups leave out) are carried over from it for accounts in the backup."""
    users = check_backup_file(src_path)
    os.makedirs(BACKUP_DIR, exist_ok=True)
    stamp = dt.datetime.utcnow().strftime("%Y%m%d-%H%M%S")
    pre = os.path.join(BACKUP_DIR, f"before-restore-{stamp}.sqlite3")
    live = sqlite3.connect(DB_PATH, timeout=30)
    try:
        d = sqlite3.connect(pre)
        with d:
            live.backup(d)
        d.close()
        work = os.path.join(BACKUP_DIR, f".restore-{stamp}.tmp")
        shutil.copyfile(src_path, work)
        try:
            w = sqlite3.connect(work)
            migrate(w)
            w.execute("ATTACH DATABASE ? AS cur", (pre,))
            cols = [r[1] for r in w.execute("PRAGMA main.table_info(docs)")]
            have = {r[1] for r in w.execute("PRAGMA cur.table_info(docs)")}
            cl = ",".join(c for c in cols if c in have)
            w.execute(f"INSERT OR IGNORE INTO main.docs ({cl}) SELECT {cl} FROM cur.docs WHERE kind = 'p' AND user_id IN (SELECT id FROM main.users)")
            w.commit()
            w.execute("DETACH DATABASE cur")
            with live:
                w.backup(live)
            w.close()
        finally:
            if os.path.exists(work):
                os.remove(work)
    finally:
        live.close()
    for old in sorted(glob.glob(os.path.join(BACKUP_DIR, "before-restore-*.sqlite3")))[:-PRE_KEEP]:
        os.remove(old)
    return users


@app.post("/api/admin/backups/restore")
@auth_required
@owner_only
@sudo_required
def admin_backup_restore():
    if request.files.get("file"):
        if str(request.form.get("confirm", "")).strip().upper() != "RESTORE":
            return err("Type RESTORE to confirm", 400)
        raw = request.files["file"].read()
        if raw[:2] == b"\x1f\x8b":
            try:
                raw = gzip.decompress(raw)
            except OSError:
                return err("That file isn't a Rep Log server backup", 400)
        os.makedirs(BACKUP_DIR, exist_ok=True)
        src = os.path.join(BACKUP_DIR, f".upload-{secrets.token_hex(6)}.tmp")
        with open(src, "wb") as f:
            f.write(raw)
        cleanup = True
    else:
        body = request.get_json(silent=True) or {}
        if str(body.get("confirm", "")).strip().upper() != "RESTORE":
            return err("Type RESTORE to confirm", 400)
        name = str(body.get("name", ""))
        src = os.path.join(BACKUP_DIR, name)
        if not BACKUP_RE.fullmatch(name) or not os.path.isfile(src):
            return err("That backup no longer exists", 404)
        cleanup = False
    me = g.user_id
    db = g.pop("db", None)
    if db is not None:
        db.close()
    try:
        users = restore_db(src)
    except ValueError as e:
        return err(str(e), 400)
    except Exception as e:
        return err(f"Restore failed, nothing was changed: {e}", 500)
    finally:
        if cleanup and os.path.exists(src):
            os.remove(src)
    still_owner = get_db().execute("SELECT 1 FROM users WHERE id = ?", (me,)).fetchone() is not None
    return jsonify({"ok": True, "users": users, "signed_out": not still_owner, **backups_payload()})


# ── Sync ───────────────────────────────────────────────────────────────────────

def row_out(r):
    return {
        "kind": r["kind"], "id": r["id"], "updatedAt": r["updated_at"], "deleted": bool(r["deleted"]),
        "data": None if r["deleted"] or r["data"] is None else json.loads(r["data"]),
    }


@app.get("/api/sync")
@auth_required
def sync():
    """Everything changed on the server after `since` (a cursor from the previous call)."""
    try:
        since = int(request.args.get("since", "0"))
    except ValueError:
        since = 0
    maybe_backup()
    t = now_ms()
    rows = get_db().execute(
        "SELECT kind, id, data, updated_at, deleted FROM docs WHERE user_id = ? AND server_ts > ? ORDER BY server_ts",
        (g.user_id, since),
    ).fetchall()
    # Cursor overlaps by 2 s so a write landing in the same instant is never missed; repeats are harmless.
    return jsonify({"cursor": t - 2000, "docs": [row_out(r) for r in rows]})


@app.post("/api/batch")
@auth_required
def batch():
    """Write many documents. Each op: {kind, id, data, updatedAt, deleted}. Older writes are ignored."""
    ops = (request.get_json(silent=True) or {}).get("ops")
    if not isinstance(ops, list) or len(ops) > 1000:
        return err("Send up to 1000 ops as {ops: [...]}", 400)
    db = get_db()
    t = now_ms()
    applied = 0
    used = db.execute("SELECT COALESCE(SUM(LENGTH(data)), 0) FROM docs WHERE user_id = ?", (g.user_id,)).fetchone()[0]
    try:
        db_full = os.path.getsize(DB_PATH) > DB_SOFT_LIMIT_BYTES
    except OSError:
        db_full = False
    for op in ops:
        if not isinstance(op, dict):
            return err("Each op must be an object", 400)
        kind, doc_id = op.get("kind"), str(op.get("id", ""))
        updated = op.get("updatedAt")
        deleted = bool(op.get("deleted"))
        if kind not in KINDS or not ID_RE.match(doc_id) or not isinstance(updated, (int, float)):
            return err(f"Bad op for {kind}/{doc_id}", 400)
        data = None
        if not deleted:
            if not isinstance(op.get("data"), dict):
                return err(f"Missing data for {kind}/{doc_id}", 400)
            data = json.dumps(op["data"], separators=(",", ":"))
            if len(data) > MAX_DOC_BYTES:
                return err(f"{kind}/{doc_id} is too large", 413)
            old = db.execute("SELECT COALESCE(LENGTH(data), 0) FROM docs WHERE user_id = ? AND kind = ? AND id = ?", (g.user_id, kind, doc_id)).fetchone()
            grow = len(data) - (old[0] if old else 0)
            if grow > 0 and (used + grow > USER_QUOTA_BYTES or db_full):
                db.commit()
                return err("Your cloud storage is full. Delete some progress photos or old data, then sync again", 507)
            used += grow
        cur = db.execute(
            """INSERT INTO docs (user_id, kind, id, data, updated_at, deleted, server_ts)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT (user_id, kind, id) DO UPDATE SET
                 data = excluded.data, updated_at = excluded.updated_at,
                 deleted = excluded.deleted, server_ts = excluded.server_ts
               WHERE excluded.updated_at >= docs.updated_at""",
            (g.user_id, kind, doc_id, data, int(updated), int(deleted), t),
        )
        applied += cur.rowcount
    db.commit()
    return jsonify({"ok": True, "applied": applied})


MYBODY_MAX = 2 * 1024 * 1024


@app.route("/api/mybody", methods=["GET", "POST"])
@auth_required
def mybody():
    """The user's own 3D body (made from their photos): private to their account, synced to their devices.
    GET ?info=1 → {updatedAt}; GET → the file; POST (raw file) → save."""
    db = get_db()
    if request.method == "POST":
        data = request.get_data(cache=False)
        if not data or len(data) > MYBODY_MAX or data[:4] != b"RHB1":
            return err("That isn't a Rep Log body file", 400)
        t = now_ms()
        db.execute("INSERT INTO blobs (user_id, name, data, updated_at) VALUES (?, 'mybody', ?, ?) "
                   "ON CONFLICT (user_id, name) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at", (g.user_id, data, t))
        db.commit()
        return jsonify({"ok": True, "updatedAt": t})
    if request.args.get("info"):
        row = db.execute("SELECT updated_at FROM blobs WHERE user_id = ? AND name = 'mybody'", (g.user_id,)).fetchone()
        return jsonify({"updatedAt": row["updated_at"] if row else 0})
    row = db.execute("SELECT data FROM blobs WHERE user_id = ? AND name = 'mybody'", (g.user_id,)).fetchone()
    if not row:
        return err("No body saved", 404)
    return Response(bytes(row["data"]), mimetype="application/octet-stream")


@app.post("/api/mybody/delete")
@auth_required
def mybody_delete():
    get_db().execute("DELETE FROM blobs WHERE user_id = ? AND name = 'mybody'", (g.user_id,))
    get_db().commit()
    return jsonify({"ok": True})


@app.get("/api/export")
@auth_required
def export():
    rows = get_db().execute(
        "SELECT kind, id, data, updated_at, deleted FROM docs WHERE user_id = ? AND deleted = 0", (g.user_id,)
    ).fetchall()
    return jsonify({"username": g.username, "exported": now_ms(), "docs": [row_out(r) for r in rows]})


# ── Telegram reminders, weekly review and backups ─────────────────────────────
# Free PythonAnywhere accounts can reach api.telegram.org through PA's proxy (urllib uses it automatically).

class TelegramError(Exception):
    pass


def tg_call(token, method, params=None, files=None, timeout=20):
    url = f"https://api.telegram.org/bot{token}/{method}"
    if files:
        boundary = uuid.uuid4().hex
        buf = io.BytesIO()
        for k, v in (params or {}).items():
            buf.write(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
        for k, (fname, data) in files.items():
            buf.write(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"; filename="{fname}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode())
            buf.write(data)
            buf.write(b"\r\n")
        buf.write(f"--{boundary}--\r\n".encode())
        req = urllib.request.Request(url, data=buf.getvalue(), headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    else:
        req = urllib.request.Request(url, data=json.dumps(params or {}).encode(), headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            out = json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            out = json.loads(e.read())
        except Exception:
            raise TelegramError(f"Telegram error {e.code}")
    except Exception as e:  # proxy or network trouble
        raise TelegramError(f"Can't reach Telegram from the server ({e.__class__.__name__}). Try again later.")
    if not out.get("ok"):
        raise TelegramError(out.get("description") or "Telegram refused the request")
    return out["result"]


def cron_key():
    """Private key for /api/cron, created once per server."""
    db = get_db()
    row = db.execute("SELECT value FROM meta WHERE key = 'cron_key'").fetchone()
    if row:
        return row["value"]
    key = secrets.token_urlsafe(24)
    db.execute("INSERT OR IGNORE INTO meta (key, value) VALUES ('cron_key', ?)", (key,))
    db.commit()
    return db.execute("SELECT value FROM meta WHERE key = 'cron_key'").fetchone()["value"]


def maybe_backup():
    """At most one database backup per UTC day, from whichever request or job comes first."""
    if claim(0, "backup", dt.datetime.utcnow().strftime("%Y-%m-%d")):
        try:
            return "backup " + os.path.basename(backup_db())
        except Exception as e:
            unclaim(0, "backup", dt.datetime.utcnow().strftime("%Y-%m-%d"))
            return f"backup failed: {e}"
    return None


def tg_row(user_id):
    return get_db().execute("SELECT * FROM telegram WHERE user_id = ?", (user_id,)).fetchone()


def app_url():
    url = os.environ.get("REPLOG_APP_URL")
    if url:
        return url.rstrip("/")
    for o in sorted(ALLOWED_ORIGINS):
        if o.startswith("https://"):
            return o
    return ""


def tg_status(user_id):
    row = tg_row(user_id)
    files = sorted(glob.glob(os.path.join(BACKUP_DIR, "replog-*.sqlite3")))
    backups = {"count": len(files), "last": os.path.basename(files[-1])[7:17] if files else None}
    host = request.host_url.rstrip("/").replace("http://", "https://") if request else ""
    # Only the server owner sees the pinger address; one pinger sends messages for every account.
    cron_url = f"{host}/api/cron?key={cron_key()}" if user_id == owner_id() else None
    if not row or not row["token"]:
        return {"configured": False, "backups": backups, "cron_url": cron_url}
    return {
        "configured": True, "bot": row["bot"], "linked": bool(row["chat_id"]), "chat_name": row["chat_name"],
        "prefs": json.loads(row["prefs"] or "{}"),
        "cron_url": cron_url,
        "last_sent": row["last_sent"],
        "backups": backups,
    }


@app.get("/api/telegram")
@auth_required
def telegram_get():
    return jsonify(tg_status(g.user_id))


@app.post("/api/telegram")
@auth_required
def telegram_set():
    body = request.get_json(silent=True) or {}
    db = get_db()
    row = tg_row(g.user_id)
    if "token" in body:
        token = body["token"]
        if not token:
            db.execute("DELETE FROM telegram WHERE user_id = ?", (g.user_id,))
            db.commit()
            return jsonify({"status": tg_status(g.user_id), "message": "Bot removed"})
        token = str(token).strip()
        if not re.match(r"^\d{5,15}:[A-Za-z0-9_-]{30,60}$", token):
            return err("That doesn't look like a bot token. It looks like 123456789:ABC…", 400)
        try:
            me = tg_call(token, "getMe")
        except TelegramError as e:
            return err(str(e), 502)
        key = row["cron_key"] if row else secrets.token_urlsafe(24)
        db.execute(
            """INSERT INTO telegram (user_id, token, bot, chat_id, chat_name, prefs, cron_key) VALUES (?, ?, ?, NULL, NULL, '{}', ?)
               ON CONFLICT (user_id) DO UPDATE SET token = excluded.token, bot = excluded.bot, chat_id = NULL, chat_name = NULL""",
            (g.user_id, token, me.get("username"), key),
        )
        db.commit()
        return jsonify({"status": tg_status(g.user_id), "message": f"Bot @{me.get('username')} saved"})
    if "prefs" in body and row:
        allowed = {"morning", "weekly", "backup", "evening", "evening_hour", "tz"}
        prefs = {k: v for k, v in (body.get("prefs") or {}).items() if k in allowed}
        db.execute("UPDATE telegram SET prefs = ? WHERE user_id = ?", (json.dumps(prefs), g.user_id))
        db.commit()
    return jsonify({"status": tg_status(g.user_id)})


@app.post("/api/telegram/link")
@auth_required
def telegram_link():
    row = tg_row(g.user_id)
    if not row or not row["token"]:
        return err("Save a bot token first", 400)
    try:
        ups = tg_call(row["token"], "getUpdates", {"timeout": 0, "allowed_updates": ["message"]})
    except TelegramError as e:
        return err(str(e), 502)
    chats = [u["message"]["chat"] for u in ups if u.get("message", {}).get("chat", {}).get("type") == "private"]
    if not chats:
        return err("No message found. Open the bot in Telegram, press Start or send it any message, then tap Link again", 404)
    chat = chats[-1]
    name = " ".join(x for x in [chat.get("first_name"), chat.get("last_name")] if x) or chat.get("username") or "you"
    db = get_db()
    db.execute("UPDATE telegram SET chat_id = ?, chat_name = ? WHERE user_id = ?", (str(chat["id"]), name, g.user_id))
    db.commit()
    try:
        tg_send(g.user_id, "Rep Log is linked. You'll get your morning message here, and a weekly review every Monday.")
    except TelegramError:
        pass
    return jsonify({"status": tg_status(g.user_id), "message": f"Linked to {name}"})


@app.post("/api/telegram/test")
@auth_required
def telegram_test():
    kind = (request.get_json(silent=True) or {}).get("kind", "morning")
    data = load_user_data(g.user_id)
    text = weekly_text(data, local_now(g.user_id)) if kind == "weekly" else morning_text(data, local_now(g.user_id))
    try:
        tg_send(g.user_id, text)
    except TelegramError as e:
        return err(str(e), 502)
    return jsonify({"status": tg_status(g.user_id), "message": "Sent. Check Telegram"})


def tg_send(user_id, text):
    row = tg_row(user_id)
    if not row or not row["token"] or not row["chat_id"]:
        raise TelegramError("Telegram isn't linked yet")
    tg_call(row["token"], "sendMessage", {"chat_id": row["chat_id"], "text": text, "disable_web_page_preview": True})
    db = get_db()
    db.execute("UPDATE telegram SET last_sent = ? WHERE user_id = ?", (now_ms(), user_id))
    db.commit()


def tg_send_file(user_id, fname, data, caption):
    row = tg_row(user_id)
    tg_call(row["token"], "sendDocument", {"chat_id": row["chat_id"], "caption": caption}, files={"document": (fname, data)}, timeout=60)


# ── Reading your data for messages ──

MUSCLE_RULES = [
    (r"stretch|cat-cow|child.?s pose|open book|arm circle|mobility", "Mobility"),
    (r"walk|cardio|cycl|bike|run\b|treadmill|elliptical|stair|jumping jack|step jack|high knee|butt kick|mountain climb|burpee|skater|shadow box|jump rope|skipping|squat jump|jump squat", "Cardio"),
    (r"lateral raise|side raise|lean-away|upright row|y-raise", "Side delts"),
    (r"reverse pec|rear delt|face pull|reverse fly|y-t raise", "Rear delts"),
    (r"shoulder press|overhead press|military|arnold|front raise|landmine|pike push", "Front delts"),
    (r"triceps|pushdown|skull|dip|diamond", "Triceps"),
    (r"calf|tibialis", "Calves"),
    (r"leg ext|leg press|squat|lunge|step[- ]?up|hack|wall sit", "Quads"),
    (r"leg curl|lying curl|single-leg curl|hamstring|rdl|romanian|deadlift|good morning|nordic|glute-ham|rack pull|stiff-leg", "Hamstrings"),
    (r"hip thrust|glute|bridge|abduct|swing|pull-through|back extension|hyperextension", "Glutes"),
    (r"wrist|reverse curl|farmer|grip strength|towel wring|dead hang|pinch|zottman", "Forearms"),
    (r"shrug", "Traps"),
    (r"straight[- ]arm|pulldown|pull[- ]?up|\bchin|pullover", "Lats"),
    (r"row", "Upper back"),
    (r"curl", "Biceps"),
    (r"plank|dead bug|bird dog|crunch|\babs?\b|core|pallof|leg raise|knee raise|hollow|shoulder tap|heel tap|superman|ab wheel|rollout|woodchop|twist|toes-to-bar", "Core"),
    (r"bench|chest|fly|pec deck|push[- ]?up|press", "Chest"),
]
DEFAULT_TARGETS = {"Lats": 12, "Side delts": 14}
DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def slugify(s):
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", str(s).lower()))


def muscle_of(name, settings):
    o = (settings.get("muscleBy") or {}).get(slugify(name))
    if o:
        return o
    n = str(name).lower()
    for pat, m in MUSCLE_RULES:
        if re.search(pat, n):
            return m
    return "Other"


def fnum(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def load_user_data(user_id):
    rows = get_db().execute("SELECT kind, id, data FROM docs WHERE user_id = ? AND deleted = 0 AND kind IN ('settings','s','b','d')", (user_id,)).fetchall()
    out = {"settings": {}, "s": {}, "b": {}, "d": {}}
    for r in rows:
        d = json.loads(r["data"])
        if r["kind"] == "settings":
            out["settings"] = d
        else:
            out[r["kind"]][r["id"]] = d
    return out


def local_now(user_id):
    row = tg_row(user_id)
    tz = 330
    if row:
        tz = int((json.loads(row["prefs"] or "{}")).get("tz", 330))
    return dt.datetime.utcnow() + dt.timedelta(minutes=tz)


def done_sets(ex):
    return [x for x in ex.get("sets", []) if x.get("done") and x.get("t") != "w"]


def sess_stats(s):
    sets = vol = 0
    for ex in s.get("exercises", []):
        for x in done_sets(ex):
            sets += 1
            if ex.get("unit") == "reps":
                r = (fnum(x.get("rR")) or 0) + (fnum(x.get("rL")) or 0) if x.get("rR") not in (None, "") and x.get("rL") not in (None, "") else fnum(x.get("r")) or 0
                vol += (fnum(x.get("w")) or 0) * r
    return sets, int(round(vol))


def e1rm(x):
    w, r = fnum(x.get("w")) or 0, fnum(x.get("r")) or 0
    return w * (1 + min(r, 15) / 30) if w > 0 and r > 0 else 0


def avg7(body, day):
    start = (dt.date.fromisoformat(day) - dt.timedelta(days=6)).isoformat()
    ws = [fnum(e.get("weight")) for d, e in body.items() if start <= d <= day and fnum(e.get("weight"))]
    return sum(ws) / len(ws) if ws else None


def fmt(n):
    return f"{n:,.0f}"


def morning_text(data, now):
    st, sessions, body, daily = data["settings"], data["s"], data["b"], data["d"]
    today = now.date()
    t, y = today.isoformat(), (today - dt.timedelta(days=1)).isoformat()
    plan = (st.get("plan") or {}).get(DAY_KEYS[today.weekday()]) or {}
    exs = plan.get("ex") or []
    name = (st.get("name") or "").strip()
    lines = [f"Good morning{', ' + name if name else ''}. {today.strftime('%A %d %b')}"]
    if exs:
        lines.append(f"Today: {plan.get('title', 'Workout')} ({len(exs)} exercise{'s' if len(exs) != 1 else ''})")
    else:
        lines.append(f"Today: {plan.get('title') or 'Rest day'}. Walk and keep your steps up.")
    ys = sessions.get(y)
    if ys and sess_stats(ys)[0]:
        n, v = sess_stats(ys)
        lines.append(f"Yesterday: {ys.get('title')}, {n} sets, {fmt(v)} kg")
    else:
        yplan = (st.get("plan") or {}).get(DAY_KEYS[(today - dt.timedelta(days=1)).weekday()]) or {}
        if yplan.get("ex"):
            lines.append(f"Yesterday's {yplan.get('title')} wasn't logged.")
    yd = daily.get(y) or {}
    if fnum(yd.get("kcal")) or fnum(yd.get("protein")):
        lines.append(f"Food yesterday: {fmt(fnum(yd.get('kcal')) or 0)} kcal, {fmt(fnum(yd.get('protein')) or 0)} g protein (goal {st.get('protein', 140)} g)")
    a, b = avg7(body, y), avg7(body, (today - dt.timedelta(days=8)).isoformat())
    if a:
        chg = f" ({a - b:+.1f} kg vs last week)" if b else ""
        lines.append(f"Weight 7-day avg: {a:.1f} kg{chg}")
    url = app_url()
    lines.append(f"Log your weight: {url}/?tab=daily&focus=weight" if url else "Log your weight in the app.")
    return "\n".join(lines)


def weekly_text(data, now):
    st, sessions, body, daily = data["settings"], data["s"], data["b"], data["d"]
    today = now.date()
    end = today - dt.timedelta(days=today.weekday() + 1) if today.weekday() == 0 else today
    start = end - dt.timedelta(days=6)
    s0, e0 = start.isoformat(), end.isoformat()
    week = [x for d, x in sessions.items() if s0 <= d <= e0 and sess_stats(x)[0]]
    goal = st.get("weeklyGoal", 5)
    lines = [f"Weekly review · {start.strftime('%d %b')} to {end.strftime('%d %b')}",
             f"Sessions: {len(week)} of {goal}" + (" ✓" if len(week) >= goal else "")]
    tot_sets = sum(sess_stats(x)[0] for x in week)
    tot_vol = sum(sess_stats(x)[1] for x in week)
    if week:
        lines.append(f"Working sets: {tot_sets} · volume {fmt(tot_vol)} kg")
    counts = {}
    for x in week:
        for ex in x.get("exercises", []):
            n = len(done_sets(ex))
            if n:
                m = muscle_of(ex.get("name", ""), st)
                counts[m] = counts.get(m, 0) + n
    tg = {**DEFAULT_TARGETS, **(st.get("muscleTargets") or {})}
    for m in (st.get("priority") or ["Lats", "Side delts"]):
        mark = "✓" if counts.get(m, 0) >= tg.get(m, 0) else "below target"
        lines.append(f"{m}: {counts.get(m, 0)}/{tg.get(m, 0)} sets ({mark})")
    days = [x for d, x in daily.items() if s0 <= d <= e0]
    for key, label, unit, target in (("kcal", "Calories", "", st.get("kcal")), ("protein", "Protein", " g", st.get("protein")), ("sleep", "Sleep", " h", st.get("sleep"))):
        vals = [fnum(x.get(key)) for x in days if fnum(x.get(key)) is not None]
        if vals:
            a = sum(vals) / len(vals)
            lines.append(f"{label}: avg {a:,.1f}{unit}".replace(".0" + unit, unit) + (f" (goal {target}{unit})" if target else ""))
    a, b = avg7(body, e0), avg7(body, (end - dt.timedelta(days=7)).isoformat())
    if a and b:
        pct = (a - b) / b * 100
        lines.append(f"Weight: {a:.1f} kg avg, {a - b:+.1f} kg ({pct:+.1f}%)" + (". Losing fast, consider +150 kcal" if pct < -1 else ". Flat, trim 100–150 kcal or add steps" if a - b > -0.1 else ""))
    flares = [] if st.get("trackPain") is False else [x for x in week if fnum(x.get("painAfter")) is not None and fnum(x.get("painBefore")) is not None and fnum(x.get("painAfter")) - fnum(x.get("painBefore")) >= 2]
    if flares:
        lines.append("Back pain rose 2+ after: " + ", ".join(f"{x.get('title')} ({x.get('date')})" for x in flares))
    gains = []
    for x in week:
        for ex in x.get("exercises", []):
            if ex.get("unit") != "reps" or ex.get("bw"):
                continue
            now_b = max([e1rm(y) for y in done_sets(ex)] or [0])
            prev = 0
            for d, ps in sessions.items():
                if d < x["date"]:
                    for pe in ps.get("exercises", []):
                        if slugify(pe.get("name")) == slugify(ex.get("name")):
                            prev = max([prev] + [e1rm(y) for y in done_sets(pe)])
            if prev and now_b > prev + 0.05:
                gains.append((now_b - prev, ex.get("name")))
    if gains:
        gains.sort(reverse=True)
        lines.append("New bests: " + ", ".join(f"{n} +{g:.1f} kg" for g, n in gains[:3]))
    return "\n".join(lines)


def evening_needed(data, now):
    st, sessions = data["settings"], data["s"]
    t = now.date().isoformat()
    plan = (st.get("plan") or {}).get(DAY_KEYS[now.weekday()]) or {}
    lifts = [e for e in plan.get("ex") or [] if e.get("kind") != "x"]
    if not lifts or (sessions.get(t) and sess_stats(sessions[t])[0]):
        return None
    return f"No sets logged yet today: {plan.get('title')}. Even 2 sets per exercise keeps the streak going. {app_url()}/?tab=today"


# ── Jobs (each runs at most once per local day) ──

def claim(user_id, name, day):
    db = get_db()
    try:
        db.execute("INSERT INTO jobs (user_id, name, day) VALUES (?, ?, ?)", (user_id, name, day))
        db.commit()
        return True
    except sqlite3.IntegrityError:
        return False


def unclaim(user_id, name, day):
    db = get_db()
    db.execute("DELETE FROM jobs WHERE user_id = ? AND name = ? AND day = ?", (user_id, name, day))
    db.commit()


def backup_db():
    os.makedirs(BACKUP_DIR, exist_ok=True)
    day = dt.datetime.utcnow().strftime("%Y-%m-%d")
    path = os.path.join(BACKUP_DIR, f"replog-{day}.sqlite3")
    tmp = path + ".tmp"
    src = sqlite3.connect(DB_PATH)
    dst = sqlite3.connect(tmp)
    with dst:
        src.backup(dst)
    src.close()
    # Photos are the bulk of the database and already live on each phone and in the
    # weekly Telegram backup, so daily copies leave them out to save disk space.
    dst.execute("DELETE FROM docs WHERE kind = 'p'")
    dst.commit()
    dst.execute("VACUUM")
    dst.close()
    os.replace(tmp, path)
    files = sorted(glob.glob(os.path.join(BACKUP_DIR, "replog-*.sqlite3")))
    for old in files[:-BACKUP_KEEP]:
        os.remove(old)
    return path


def export_bytes(user_id):
    rows = get_db().execute("SELECT kind, id, data, updated_at FROM docs WHERE user_id = ? AND deleted = 0", (user_id,)).fetchall()
    out = {"app": "gymlog", "v": 2, "settings": {}, "sessions": {}, "body": {}, "daily": {}, "photos": {}}
    bags = {"s": "sessions", "b": "body", "d": "daily", "p": "photos"}
    for r in rows:
        d = json.loads(r["data"])
        if r["kind"] == "settings":
            out["settings"] = d
        elif r["kind"] in bags:
            out[bags[r["kind"]]][r["id"]] = d
    return gzip.compress(json.dumps(out, separators=(",", ":")).encode())


def run_jobs(trigger="daily"):
    """Called by the daily scheduled task (tasks.py) and by /api/cron. Safe to call many times a day."""
    log = []
    b = maybe_backup()
    if b:
        log.append(b)
    for row in get_db().execute("SELECT * FROM telegram WHERE token IS NOT NULL AND chat_id IS NOT NULL").fetchall():
        uid = row["user_id"]
        prefs = json.loads(row["prefs"] or "{}")
        now = local_now(uid)
        day = now.date().isoformat()
        data = None
        due = []
        if prefs.get("morning", True) and now.hour >= 6:
            due.append("morning")
        if prefs.get("weekly", True) and now.weekday() == 0 and now.hour >= 6:
            due.append("weekly")
        if prefs.get("backup", True) and now.weekday() == 0 and now.hour >= 6:
            due.append("tgbackup")
        if prefs.get("evening") and now.hour >= int(prefs.get("evening_hour", 19)) and now.hour < 23:
            due.append("evening")
        for job in due:
            if not claim(uid, job, day):
                continue
            try:
                data = data or load_user_data(uid)
                if job == "morning":
                    tg_send(uid, morning_text(data, now))
                elif job == "weekly":
                    tg_send(uid, weekly_text(data, now))
                elif job == "tgbackup":
                    tg_send_file(uid, f"rep-log-backup-{day}.json.gz", export_bytes(uid), "Weekly Rep Log backup. Restore it in the app: Plan → Backup → Restore from file.")
                elif job == "evening":
                    text = evening_needed(data, now)
                    if text:
                        tg_send(uid, text)
                log.append(f"{uid}:{job} sent")
            except Exception as e:
                unclaim(uid, job, day)  # try again next run
                log.append(f"{uid}:{job} failed: {e}")
    get_db().execute("DELETE FROM jobs WHERE day < ?", ((dt.date.today() - dt.timedelta(days=30)).isoformat(),))
    get_db().commit()
    return log


@app.get("/api/cron")
def cron():
    key = request.args.get("key", "")
    if not key or not hmac.compare_digest(key, cron_key()):
        return err("Not found", 404)
    return jsonify({"ok": True, "log": run_jobs("cron")})


if __name__ == "__main__":
    app.run(debug=os.environ.get("REPLOG_DEBUG") == "1", port=5000)
