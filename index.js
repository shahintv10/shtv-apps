var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
import STORE_HTML from "./4312030f459faea5d96220cc240c60ae45d2a45c-store.html";
import ADMIN_HTML from "./80ccbaf60ba009d3fa2a980503540267cdc785b0-admin.html";
import ADMIN_JS from "./de8fee8072c4969a4c808f35c418c3bfb6af739f-admin.js";
import STYLE_CSS from "./3669c01966e252acc8fa3477d62ecd180ceddbbe-style.css";
var SESSION_SECONDS = 60 * 60 * 24 * 14;
var RESERVED = /* @__PURE__ */ new Set(["admin", "api", "windows", "assets", "style.css", "admin.js", "favicon.ico", "robots.txt"]);
var CSS_VERSION = (() => {
  let h = 0;
  for (const c of STYLE_CSS) h = h * 31 + c.charCodeAt(0) | 0;
  return (h >>> 0).toString(36);
})();
var JS_VERSION = (() => {
  let h = 0;
  for (const c of ADMIN_JS) h = h * 31 + c.charCodeAt(0) | 0;
  return (h >>> 0).toString(36);
})();
var APK_TYPE = "application/vnd.android.package-archive";
var EXE_TYPE = "application/octet-stream";
function installerExtension(name) {
  return String(name || "").match(/\.(apk|apks|xapk|zip|exe)$/i)?.[0].toLowerCase();
}
function isWindowsApp(app) {
  if (app.code === "windows") return true;
  if (app.file_key) return installerExtension(app.file_name) === ".exe";
  return installerExtension(String(app.url || "").split(/[?#]/, 1)[0]) === ".exe";
}
var SCHEMA = [
  `CREATE TABLE IF NOT EXISTS apps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    version TEXT DEFAULT '',
    category TEXT DEFAULT '',
    url TEXT DEFAULT '',
    file_key TEXT DEFAULT '',
    file_name TEXT DEFAULT '',
    file_size INTEGER DEFAULT 0,
    icon_key TEXT DEFAULT '',
    aftv_code TEXT DEFAULT '',
    visible INTEGER DEFAULT 1,
    sort INTEGER DEFAULT 0,
    downloads INTEGER DEFAULT 0,
    created INTEGER,
    updated INTEGER
  )`,
  // Keep aliases after deletion so a shared link can never point at another app.
  `CREATE TABLE IF NOT EXISTS app_links (code TEXT PRIMARY KEY COLLATE NOCASE, app_id INTEGER UNIQUE NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS link_history (code TEXT PRIMARY KEY COLLATE NOCASE, app_id INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS logins (ip TEXT PRIMARY KEY, fails INTEGER, until INTEGER)`
];
// Apply the requested store grouping once. Preserve owner and previous aliases.
async function groupStoreLinks(db) {
  if (await db.prepare("SELECT 1 FROM settings WHERE key='family_links_v1'").first()) return;
  const changes = [[6, "SHAMNA GOLD", "f", "b1"],
    [7, "Shamna ultra", "g", "b2"],
    [37, "Shamna app", "h", "b3"],
    [27, "Zain tv", "i", "c1"],
    [28, "Zain ultra", "j", "c2"],
    [9, "V8k", "k", "d1"],
    [10, "VAR8K", "l", "d2"],
    [13, "Look pro", "m", "e1"],
    [14, "Look plus", "n", "e2"],
    [15, "Dlta v7", "o", "f1"],
    [16, "Dlta pro", "p", "f2"],
    [25, "4matic c7", "q", "g1"],
    [26, "4matic  pro", "r", "g2"],
    [20, "Tango v7", "s", "h1"],
    [21, "Tango pro", "t", "h2"],
    [22, "Temu v7", "u", "i1"],
    [24, "Temu pro", "v", "i2"],
    [34, "+Neo 4k", "w", "j1"],
    [35, "Neo pro", "x", "j2"],
    [30, "Dar player", "y", "k1"],
    [31, "Dar super", "z", "k2"],
    [32, "Aroma tv", "aa", "l1"],
    [33, "Aroma xc", "ab", "l2"]];
  const statements = changes.flatMap(([id, name, oldCode, newCode]) => [
    db.prepare(`INSERT OR IGNORE INTO link_history(code,app_id)
      SELECT ?,a.id FROM apps a JOIN app_links l ON l.app_id=a.id
      WHERE a.id=? AND a.name=? AND a.visible=1 AND l.code=?
      AND NOT EXISTS (SELECT 1 FROM settings WHERE key='family_links_v1')`).bind(newCode,id,name,oldCode),
    db.prepare(`UPDATE app_links SET code=? WHERE app_id=? AND code=?
      AND EXISTS (SELECT 1 FROM link_history WHERE code=? AND app_id=?)
      AND EXISTS (SELECT 1 FROM apps WHERE id=? AND name=? AND visible=1)
      AND NOT EXISTS (SELECT 1 FROM settings WHERE key='family_links_v1')`).bind(newCode,id,oldCode,newCode,id,id,name)
  ]);
  statements.push(db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('family_links_v1','done')"));
  await db.batch(statements);
}
var schemaReady = false;
async function schema(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  const cols = (await env.DB.prepare("PRAGMA table_info(apps)").all()).results.map((c) => c.name);
  for (const col of ["shot_key", "promo_key", "share_text", "play_url"]) {
    if (!cols.includes(col)) await env.DB.prepare(`ALTER TABLE apps ADD COLUMN ${col} TEXT DEFAULT ''`).run();
  }
  await ensureLinks(env);
  // Reserve both the original numeric URLs and all current letter aliases.
  await env.DB.prepare(`INSERT OR IGNORE INTO link_history(code,app_id)
    SELECT code,id FROM apps UNION ALL SELECT code,app_id FROM app_links`).run();
  await groupStoreLinks(env.DB);
  schemaReady = true;
}
__name(schema, "schema");
var now = /* @__PURE__ */ __name(() => Math.floor(Date.now() / 1e3), "now");
var enc = new TextEncoder();
var b64url = /* @__PURE__ */ __name((buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64url");
var randomToken = /* @__PURE__ */ __name((n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n))), "randomToken");
function json(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}
__name(json, "json");
function html(body, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "referrer-policy": "same-origin" } });
}
__name(html, "html");
async function setting(env, key) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first();
  return row ? row.value : null;
}
__name(setting, "setting");
async function setSetting(env, key, value) {
  await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, value).run();
}
__name(setSetting, "setSetting");
async function pbkdf2(password, saltB64) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1e5 }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
__name(pbkdf2, "pbkdf2");
async function makePasswordRecord(password) {
  const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return "pbkdf2$" + salt + "$" + await pbkdf2(password, salt);
}
__name(makePasswordRecord, "makePasswordRecord");
async function checkPassword(record, password) {
  if (!record) return false;
  const [, salt, hashed] = record.split("$");
  const test = await pbkdf2(password, salt);
  return timingSafe(test, hashed);
}
__name(checkPassword, "checkPassword");
function timingSafe(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(timingSafe, "timingSafe");
async function sessionSecret(env) {
  let s = await setting(env, "session_secret");
  if (!s) {
    s = randomToken();
    await setSetting(env, "session_secret", s);
  }
  return s;
}
__name(sessionSecret, "sessionSecret");
async function sign(env, payload) {
  const secret = await sessionSecret(env);
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
}
__name(sign, "sign");
async function makeSession(env) {
  const version = await setting(env, "password_version") || "1";
  const payload = now() + SESSION_SECONDS + "." + version;
  return payload + "." + await sign(env, payload);
}
__name(makeSession, "makeSession");
async function isAdmin(request, env) {
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)shtv_admin=([^;]+)/);
  if (!m) return false;
  const parts = m[1].split(".");
  if (parts.length !== 3) return false;
  const [exp, version, sig] = parts;
  if (Number(exp) < now()) return false;
  if (version !== (await setting(env, "password_version") || "1")) return false;
  return timingSafe(sig, await sign(env, exp + "." + version));
}
__name(isAdmin, "isAdmin");
var sessionCookie = /* @__PURE__ */ __name((value, maxAge) => `shtv_admin=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`, "sessionCookie");
function cleanCode(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
}
__name(cleanCode, "cleanCode");
function letters(n) {
  let code = "";
  while (n > 0) {
    n--;
    code = String.fromCharCode(97 + n % 26) + code;
    n = Math.floor(n / 26);
  }
  return code;
}

// Keep original apps.code values for old links. Assign missing aliases once,
// in numeric order, even for hidden apps. /i is distinct from /i/:imageId.
async function ensureLinks(env) {
  const { results } = await env.DB.prepare(`
    SELECT id, code FROM apps WHERE id NOT IN (SELECT app_id FROM app_links)
    ORDER BY CAST(code AS INTEGER), id`).all();
  if (!results.length) return;
  const allocate = await allocator(env);
  const inserts = results.map(({id, code}) => env.DB.prepare(
    "INSERT OR IGNORE INTO app_links(code, app_id) VALUES(?, ?)"
  ).bind(/^\d+$/.test(code) ? allocate() : code, id));
  await env.DB.batch(inserts);
}

async function allocator(env) {
  const { results } = await env.DB.prepare("SELECT code FROM app_links UNION SELECT code FROM apps UNION SELECT code FROM link_history").all();
  const taken = new Set(results.map(row => row.code.toLowerCase()));
  let n = 0;
  return () => {
    let code;
    do { code = letters(++n); } while (taken.has(code) || RESERVED.has(code));
    return code;
  };
}

async function nextCode(env) {
  return (await allocator(env))();
}
function publicApp(a, origin) {
  return {
    id: a.id,
    code: a.short_code || a.code,
    name: a.name,
    description: a.description,
    version: a.version,
    category: a.category,
    size: a.file_size || 0,
    hasFile: !!a.file_key,
    platform: isWindowsApp(a) ? "windows" : "android",
    url: a.url,
    icon: a.icon_key ? "/i/" + a.id + "?v=" + a.updated : "",
    shot: a.shot_key ? "/s/" + a.id + "?v=" + a.updated : "",
    promo: a.promo_key ? "/p/" + a.id + "?v=" + a.updated : "",
    share: a.share_text || "",
    play: a.play_url || "",
    aftv: a.aftv_code,
    link: origin + "/" + (a.short_code || a.code),
    downloads: a.downloads,
    visible: !!a.visible,
    sort: a.sort,
    fileName: a.file_name,
    updated: a.updated
  };
}
__name(publicApp, "publicApp");
function safeFileName(name) {
  const clean = String(name || "app.apk").replace(/[^A-Za-z0-9._ -]/g, "_");
  const ext = installerExtension(clean) || "";
  return clean.length > 120 && ext ? clean.slice(0, 120 - ext.length) + ext : clean.slice(0, 120) || "app.apk";
}
__name(safeFileName, "safeFileName");
async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}
__name(readJson, "readJson");
function sameOrigin(request) {
  const o = request.headers.get("origin");
  if (!o) return true;
  return o === new URL(request.url).origin;
}
__name(sameOrigin, "sameOrigin");
async function retry(fn, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1) * (i + 1)));
    }
  }
  throw last;
}
__name(retry, "retry");
async function serveDownload(request, env, app, ctx) {
  const range0 = request.headers.get("range");
  if (request.method === "GET" && (!range0 || /^bytes=0-/.test(range0))) ctx.waitUntil(env.DB.prepare("UPDATE apps SET downloads=downloads+1 WHERE id=?").bind(app.id).run());
  if (!app.file_key) {
    if (!app.url) return new Response("No file", { status: 404 });
    return Response.redirect(app.url, 302);
  }
  const range = request.headers.get("range");
  let options = {};
  let rangeInfo = null;
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const size = app.file_size;
      let start = m[1] === "" ? size - Number(m[2]) : Number(m[1]);
      let end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
      if (start >= 0 && start <= end && start < size) {
        options.range = { offset: start, length: end - start + 1 };
        rangeInfo = { start, end, size };
      }
    }
  }
  const object = await retry(() => request.method === "HEAD" ? env.FILES.head(app.file_key) : env.FILES.get(app.file_key, options), 3);
  if (!object) return new Response("File missing", { status: 404 });
  const ext = installerExtension(app.file_name) || ".apk";
  const pretty = String(app.name || "app").replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().slice(0, 80) || "app";
  const ascii = pretty.replace(/[^A-Za-z0-9._ +-]/g, "").replace(/\s+/g, " ").trim() || "app-" + app.code;
  const headers = new Headers({
    "content-type": ext === ".exe" ? EXE_TYPE : APK_TYPE,
    "content-disposition": `attachment; filename="${ascii}${ext}"`,
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=300",
    "etag": object.httpEtag
  });
  if (rangeInfo) {
    headers.set("content-range", `bytes ${rangeInfo.start}-${rangeInfo.end}/${rangeInfo.size}`);
    headers.set("content-length", String(rangeInfo.end - rangeInfo.start + 1));
    return new Response(request.method === "HEAD" ? null : object.body, { status: 206, headers });
  }
  headers.set("content-length", String(object.size));
  return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
}
__name(serveDownload, "serveDownload");
async function serveIcon(env, id, col = "icon_key") {
  const app = await env.DB.prepare(`SELECT ${col} AS k FROM apps WHERE id=?`).bind(id).first();
  if (!app || !app.k) return new Response("", { status: 404 });
  const object = await env.FILES.get(app.k);
  if (!object) return new Response("", { status: 404 });
  return new Response(object.body, { headers: { "content-type": object.httpMetadata?.contentType || "image/png", "cache-control": "public, max-age=86400" } });
}
__name(serveIcon, "serveIcon");
async function listApps(env, origin, all) {
  const { results } = await env.DB.prepare(`
    SELECT apps.*, app_links.code AS short_code FROM apps
    LEFT JOIN app_links ON app_links.app_id=apps.id
    ${all ? "" : "WHERE visible=1"} ORDER BY sort, apps.id`).all();
  return results.map(a => publicApp(a, origin))
    .sort((a,b) => Number(a.platform === "windows") - Number(b.platform === "windows"));
}

async function saveOrder(env, ids) {
  if (ids.length) await env.DB.batch(ids.map((id, i) =>
    env.DB.prepare("UPDATE apps SET sort=? WHERE id=?").bind(i + 1, id)));
}
async function codeError(env, code, id) {
  if (!/^[a-z0-9_-]{1,32}$/.test(code))
    return json({error: "استخدم أحرف إنجليزية أو أرقام أو - أو _ بحد أقصى 32 خانة"}, 400);
  const owner = await env.DB.prepare("SELECT app_id FROM link_history WHERE code=?").bind(code).first();
  if (owner && owner.app_id !== id)
    return json({error: "هذا الكود مرتبط برابط سابق لتطبيق آخر. اختر كوداً مختلفاً."}, 409);
  if (!owner && RESERVED.has(code)) return json({error: "هذا الكود محجوز"}, 409);
}

async function adminApi(request, env, path, origin) {
  const method = request.method;
  if (path === "/api/login" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || "x";
    const lock = await env.DB.prepare("SELECT fails, until FROM logins WHERE ip=?").bind(ip).first();
    if (lock && lock.until > now()) return json({ error: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629\u060C \u0627\u0646\u062A\u0638\u0631 " + Math.ceil((lock.until - now()) / 60) + " \u062F\u0642\u064A\u0642\u0629" }, 429);
    const { password } = await readJson(request);
    const stored = await setting(env, "admin_password");
    const ok = stored ? await checkPassword(stored, String(password || "")) : !!env.ADMIN_PASSWORD && timingSafe(String(password || ""), String(env.ADMIN_PASSWORD));
    if (!ok) {
      const fails = (lock ? lock.fails : 0) + 1;
      const until = fails >= 5 ? now() + 15 * 60 : 0;
      await env.DB.prepare("INSERT INTO logins(ip,fails,until) VALUES(?,?,?) ON CONFLICT(ip) DO UPDATE SET fails=?, until=?").bind(ip, fails >= 5 ? 0 : fails, until, fails >= 5 ? 0 : fails, until).run();
      return json({ error: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" }, 401);
    }
    await env.DB.prepare("DELETE FROM logins WHERE ip=?").bind(ip).run();
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(await makeSession(env), SESSION_SECONDS) });
  }
  if (path === "/api/logout") return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
  if (!await isAdmin(request, env)) return json({ error: "unauthorized" }, 401);
  if (method !== "GET" && !sameOrigin(request)) return json({ error: "bad origin" }, 403);
  if (path === "/api/me") return json({ ok: true });
  if (path === "/api/password" && method === "POST") {
    const { current, next } = await readJson(request);
    const stored = await setting(env, "admin_password");
    const currentOk = stored ? await checkPassword(stored, String(current || "")) : !!env.ADMIN_PASSWORD && timingSafe(String(current || ""), String(env.ADMIN_PASSWORD));
    if (!currentOk) return json({ error: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062D\u0627\u0644\u064A\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" }, 400);
    if (String(next || "").length < 8) return json({ error: "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 8 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" }, 400);
    await setSetting(env, "admin_password", await makePasswordRecord(String(next)));
    const v = String(Number(await setting(env, "password_version") || "1") + 1);
    await setSetting(env, "password_version", v);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(await makeSession(env), SESSION_SECONDS) });
  }
  if (path === "/api/apps" && method === "GET") {
    const site = { title: await setting(env, "site_title") || "SHAHIN TV", subtitle: await setting(env, "site_subtitle") || "" };
    return json({ apps: await listApps(env, origin, true), nextCode: await nextCode(env), site });
  }
  if (path === "/api/order" && method === "POST") {
    const { ids } = await readJson(request);
    if (!Array.isArray(ids)) return json({ error: "bad order" }, 400);
    const all = (await env.DB.prepare("SELECT id FROM apps").all()).results.map((r) => r.id);
    const list = ids.slice(0, 500).map(Number).filter((id) => all.includes(id));
    await saveOrder(env, [...new Set([...list, ...all])]);
    return json({ ok: true });
  }
  if (path === "/api/site" && method === "POST") {
    const { title, subtitle } = await readJson(request);
    await setSetting(env, "site_title", String(title || "").slice(0, 80));
    await setSetting(env, "site_subtitle", String(subtitle || "").slice(0, 300));
    return json({ ok: true });
  }
  if (path === "/api/apps" && method === "POST") {
    const b = await readJson(request);
    const code = String(b.code ?? "").trim().toLowerCase() || await nextCode(env);
    const error = await codeError(env, code);
    if (error) return error;
    if (!String(b.name || "").trim()) return json({ error: "\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u062A\u0637\u0628\u064A\u0642" }, 400);
    const t = now();
    const insert = env.DB.prepare(`INSERT INTO apps(code,name,description,version,category,url,aftv_code,visible,sort,created,updated)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(
      code,
      String(b.name).trim().slice(0, 100),
      String(b.description || "").slice(0, 2e3),
      String(b.version || "").slice(0, 40),
      String(b.category || "").slice(0, 60),
      validUrl(b.url),
      String(b.aftv || "").replace(/\D/g, "").slice(0, 12),
      b.visible === false ? 0 : 1,
      ((await env.DB.prepare("SELECT MAX(sort) AS m FROM apps").first())?.m || 0) + 1,
      t,
      t
    );
    const [r] = await env.DB.batch([
      insert,
      env.DB.prepare("INSERT INTO app_links(code,app_id) SELECT code,id FROM apps WHERE code=?").bind(code),
      env.DB.prepare("INSERT INTO link_history(code,app_id) SELECT code,id FROM apps WHERE code=?").bind(code)
    ]);
    if (b.share) await env.DB.prepare("UPDATE apps SET share_text=? WHERE id=?").bind(String(b.share).slice(0, 3e3), r.meta.last_row_id).run();
    if (b.play) await env.DB.prepare("UPDATE apps SET play_url=? WHERE id=?").bind(validUrl(b.play), r.meta.last_row_id).run();
    return json({ ok: true, id: r.meta.last_row_id, code });
  }
  const one = path.match(/^\/api\/apps\/(\d+)$/);
  if (one && method === "PUT") {
    const id = Number(one[1]);
    const app = await env.DB.prepare("SELECT * FROM apps WHERE id=?").bind(id).first();
    if (!app) return json({ error: "not found" }, 404);
    const b = await readJson(request);
    const currentCode = (await env.DB.prepare("SELECT code FROM app_links WHERE app_id=?").bind(id).first())?.code || app.code;
    if (!String(b.name || "").trim()) return json({ error: "\u0627\u0643\u062A\u0628 \u0627\u0633\u0645 \u0627\u0644\u062A\u0637\u0628\u064A\u0642" }, 400);
    const code = String(b.code ?? currentCode).trim().toLowerCase();
    const error = await codeError(env, code, id);
    if (error) return error;
    const update = env.DB.prepare(`UPDATE apps SET name=?, description=?, version=?, category=?, url=?, aftv_code=?, visible=?, sort=?, updated=? WHERE id=?`).bind(
      String(b.name).trim().slice(0, 100),
      String(b.description || "").slice(0, 2e3),
      String(b.version || "").slice(0, 40),
      String(b.category || "").slice(0, 60),
      validUrl(b.url),
      String(b.aftv || "").replace(/\D/g, "").slice(0, 12),
      b.visible === false ? 0 : 1,
      app.sort,
      now(),
      id
    );
    // Claim atomically. Re-selecting this app's own alias is allowed.
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO link_history(code,app_id)
        SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM link_history WHERE code=? AND app_id=?)`).bind(code,id,code,id),
      env.DB.prepare("UPDATE app_links SET code=? WHERE app_id=?").bind(code,id),
      update
    ]);
    if (b.share !== void 0) await env.DB.prepare("UPDATE apps SET share_text=? WHERE id=?").bind(String(b.share || "").slice(0, 3e3), id).run();
    if (b.play !== void 0) await env.DB.prepare("UPDATE apps SET play_url=? WHERE id=?").bind(validUrl(b.play), id).run();
    return json({ ok: true, code });
  }
  if (one && method === "DELETE") {
    const id = Number(one[1]);
    const app = await env.DB.prepare("SELECT * FROM apps WHERE id=?").bind(id).first();
    if (!app) return json({ error: "not found" }, 404);
    const keys = [app.file_key, app.icon_key, app.shot_key, app.promo_key].filter(Boolean);
    if (keys.length) await env.FILES.delete(keys);
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO app_links(code,app_id) SELECT code,id FROM apps WHERE id=?").bind(id),
      env.DB.prepare("DELETE FROM apps WHERE id=?").bind(id)
    ]);

    return json({ ok: true });
  }
  const icon = path.match(/^\/api\/apps\/(\d+)\/(icon|shot|promo)$/);
  if (icon && method === "DELETE") {
    const col = icon[2] + "_key";
    const app = await env.DB.prepare(`SELECT ${col} AS k FROM apps WHERE id=?`).bind(Number(icon[1])).first();
    if (app && app.k) await env.FILES.delete(app.k);
    await env.DB.prepare(`UPDATE apps SET ${col}='', updated=? WHERE id=?`).bind(now(), Number(icon[1])).run();
    return json({ ok: true });
  }
  if (icon && method === "PUT") {
    const id = Number(icon[1]);
    const col = icon[2] + "_key";
    const app = await env.DB.prepare(`SELECT ${col} AS icon_key FROM apps WHERE id=?`).bind(id).first();
    if (!app) return json({ error: "not found" }, 404);
    const type = request.headers.get("content-type") || "image/png";
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(type)) return json({ error: "\u0627\u0644\u0635\u0648\u0631\u0629 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 PNG \u0623\u0648 JPG \u0623\u0648 WEBP" }, 400);
    const len = Number(request.headers.get("content-length") || 0);
    if (len > 8 * 1024 * 1024) return json({ error: "\u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0643\u0628\u0631 \u0645\u0646 8MB" }, 400);
    const key = icon[2] + "s/" + id + "-" + randomToken(6);
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength) return json({ error: "\u0627\u0644\u0635\u0648\u0631\u0629 \u0641\u0627\u0631\u063A\u0629\u060C \u0627\u062E\u062A\u0627\u0631\u0647\u0627 \u0645\u0631\u0629 \u062B\u0627\u0646\u064A\u0629" }, 400);
    if (bytes.byteLength > 8 * 1024 * 1024) return json({ error: "\u0627\u0644\u0635\u0648\u0631\u0629 \u0623\u0643\u0628\u0631 \u0645\u0646 8MB" }, 400);
    await retry(() => env.FILES.put(key, bytes, { httpMetadata: { contentType: type } }));
    if (app.icon_key) await env.FILES.delete(app.icon_key);
    await env.DB.prepare(`UPDATE apps SET ${col}=?, updated=? WHERE id=?`).bind(key, now(), id).run();
    return json({ ok: true });
  }
  const up = path.match(/^\/api\/apps\/(\d+)\/upload\/(start|part|complete|abort)$/);
  if (up && method === "POST") {
    const id = Number(up[1]);
    const app = await env.DB.prepare("SELECT * FROM apps WHERE id=?").bind(id).first();
    if (!app) return json({ error: "not found" }, 404);
    const url = new URL(request.url);
    if (up[2] === "start") {
      const { fileName: fileName2 } = await readJson(request);
      const fileName = safeFileName(fileName2);
      const key2 = "apk/" + id + "-" + randomToken(6) + "/" + fileName;
      const contentType = installerExtension(fileName) === ".exe" ? EXE_TYPE : APK_TYPE;
      const mp2 = await retry(() => env.FILES.createMultipartUpload(key2, { httpMetadata: { contentType } }));
      return json({ key: key2, uploadId: mp2.uploadId });
    }
    const key = url.searchParams.get("key") || "";
    const uploadId = url.searchParams.get("uploadId") || "";
    if (!key.startsWith("apk/" + id + "-")) return json({ error: "bad key" }, 400);
    const mp = env.FILES.resumeMultipartUpload(key, uploadId);
    if (up[2] === "part") {
      const n = Number(url.searchParams.get("n"));
      const chunk = await request.arrayBuffer();
      const part = await retry(() => mp.uploadPart(n, chunk));
      return json({ partNumber: part.partNumber, etag: part.etag });
    }
    if (up[2] === "abort") {
      await mp.abort();
      return json({ ok: true });
    }
    const { parts, size } = await readJson(request);
    const fileName = key.slice(key.lastIndexOf("/") + 1);
    await retry(() => mp.complete(parts));
    const head = await env.FILES.head(key);
    if (app.file_key && app.file_key !== key) await env.FILES.delete(app.file_key);
    await env.DB.prepare("UPDATE apps SET file_key=?, file_name=?, file_size=?, updated=? WHERE id=?").bind(key, safeFileName(fileName), head ? head.size : Number(size) || 0, now(), id).run();
    return json({ ok: true });
  }
  const rmFile = path.match(/^\/api\/apps\/(\d+)\/file$/);
  if (rmFile && method === "DELETE") {
    const id = Number(rmFile[1]);
    const app = await env.DB.prepare("SELECT file_key FROM apps WHERE id=?").bind(id).first();
    if (app && app.file_key) await env.FILES.delete(app.file_key);
    await env.DB.prepare("UPDATE apps SET file_key='', file_name='', file_size=0, updated=? WHERE id=?").bind(now(), id).run();
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}
__name(adminApi, "adminApi");
function validUrl(value) {
  const v = String(value || "").trim();
  if (!v) return "";
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString().slice(0, 1e3) : "";
  } catch {
    return "";
  }
}
__name(validUrl, "validUrl");
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === "www.shtv.us") {
      url.hostname = "shtv.us";
      return Response.redirect(url.toString(), 301);
    }
    await schema(env);
    const origin = url.origin.replace("http://", "https://");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (path === "/style.css") return new Response(STYLE_CSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=86400" } });
    if (path === "/admin.js") return new Response(ADMIN_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /admin\nDisallow: /api\n", { headers: { "content-type": "text/plain" } });
    if (path.startsWith("/api/")) {
      try {
        return await adminApi(request, env, path, origin);
      } catch (e) {
        return json({ error: "\u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645: " + (e && e.message || e) }, 500);
      }
    }
    if (path === "/admin") return html(ADMIN_HTML.replace("/style.css", "/style.css?v=" + CSS_VERSION).replace("/admin.js", "/admin.js?v=" + JS_VERSION));
    if (path === "/apps.json") return json({ apps: await listApps(env, origin, false) }, 200, { "access-control-allow-origin": "*", "cache-control": "public, max-age=60" });
    const iconMatch = path.match(/^\/i\/(\d+)$/);
    if (iconMatch) return serveIcon(env, Number(iconMatch[1]));
    const shotMatch = path.match(/^\/s\/(\d+)$/);
    if (shotMatch) return serveIcon(env, Number(shotMatch[1]), "shot_key");
    const promoMatch = path.match(/^\/p\/(\d+)$/);
    if (promoMatch) return serveIcon(env, Number(promoMatch[1]), "promo_key");
    if (path === "/") {
      const apps = await listApps(env, origin, false);
      const title = await setting(env, "site_title") || "SHAHIN TV";
      const subtitle = await setting(env, "site_subtitle") || "\u062D\u0645\u0651\u0644 \u062A\u0637\u0628\u064A\u0642\u0627\u062A\u0646\u0627 \u0645\u0628\u0627\u0634\u0631\u0629 \u0623\u0648 \u0639\u0628\u0631 \u062A\u0637\u0628\u064A\u0642 Downloader";
      const page = STORE_HTML.replaceAll("/style.css", "/style.css?v=" + CSS_VERSION).replaceAll("{{TITLE}}", escapeHtml(title)).replaceAll("{{SUBTITLE}}", escapeHtml(subtitle)).replace("{{APPS}}", renderApps(apps));
      return html(page);
    }
    const code = cleanCode(decodeURIComponent(path.slice(1)));
    if (code && code === decodeURIComponent(path.slice(1)).toLowerCase()) {
      const app = await env.DB.prepare(`SELECT * FROM apps WHERE id=(SELECT app_id FROM link_history WHERE code=?)`).bind(code).first();
      if (app) return serveDownload(request, env, app, ctx);
    }
    return html(STORE_HTML.replaceAll("{{TITLE}}", "SHAHIN TV").replaceAll("{{SUBTITLE}}", "\u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F").replace("{{APPS}}", '<p class="empty">\u0644\u0627 \u064A\u0648\u062C\u062F \u062A\u0637\u0628\u064A\u0642 \u0628\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F. <a href="/">\u0639\u0631\u0636 \u0643\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\u0627\u062A</a></p>'), 404);
  }
};
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
__name(escapeHtml, "escapeHtml");
var DEFAULT_SHARE = "\u{1F680} \u062D\u0645\u0651\u0644 \u062A\u0637\u0628\u064A\u0642 {name} \u0627\u0644\u0622\u0646 \u0628\u0643\u0644 \u0633\u0647\u0648\u0644\u0629!\n\u{1F4E5} \u0639\u0646 \u0637\u0631\u064A\u0642 Downloader:\n{downloader}\n\u{1F310} \u0631\u0627\u0628\u0637 \u0645\u0628\u0627\u0634\u0631:\n{link}";
function shareText(a) {
  const link = "shtv.us/" + a.code;
  let t = a.share && a.share.trim() ? a.share : DEFAULT_SHARE;
  if (!a.aftv) t = t.replace(/.*\n\{downloader\}\n?/, "");
  if (a.play && !t.includes("{play}")) t = t.replace(/\s*$/, "") + "\n\u25B6\uFE0F \u0645\u062A\u0648\u0641\u0631 \u0639\u0644\u0649 Google Play:\n{play}";
  if (!a.play) t = t.replace(/.*\n\{play\}\n?/, "").replace(/.*\{play\}.*\n?/, "");
  return t.replaceAll("{play}", a.play || "").replaceAll("{name}", a.name).replaceAll("{downloader}", a.aftv || "").replaceAll("{link}", link).replaceAll("{code}", a.code);
}
__name(shareText, "shareText");
function renderControls(a) {
  return a.aftv ? `<span class="dcode"><small>Downloader</small><span class="crow"><button class="cp" type="button" data-code="${escapeHtml(a.aftv)}" title="\u0627\u0636\u063A\u0637 \u0644\u0644\u0646\u0633\u062E"><b dir="ltr">${escapeHtml(a.aftv)}</b><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M5 15V6a2 2 0 0 1 2-2h9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button><button class="sh" type="button" data-text="${escapeHtml(shareText(a))}" data-img="${escapeHtml(a.promo || a.shot || "")}" data-name="${escapeHtml(a.name)}" aria-label="\u0645\u0634\u0627\u0631\u0643\u0629" title="\u0645\u0634\u0627\u0631\u0643\u0629"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="19" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3" stroke="currentColor" stroke-width="2"/></svg></button></span></span>` : `<span class="dcode empty-code"><button class="sh" type="button" data-text="${escapeHtml(shareText(a))}" data-img="${escapeHtml(a.promo || a.shot || "")}" data-name="${escapeHtml(a.name)}" aria-label="\u0645\u0634\u0627\u0631\u0643\u0629" title="\u0645\u0634\u0627\u0631\u0643\u0629"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="19" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3" stroke="currentColor" stroke-width="2"/></svg></button></span>`;
}

function renderApps(apps) {
  const ready = apps.filter(a => a.platform !== "windows" || a.hasFile || a.url);
  if (!ready.length) return '<p class="empty">\u0644\u0627 \u062A\u0648\u062C\u062F \u062A\u0637\u0628\u064A\u0642\u0627\u062A \u0628\u0639\u062F.</p>';
  ready.sort((a, b) => Number(a.platform === "windows") - Number(b.platform === "windows"));
  const firstWindows = ready.findIndex(a => a.platform === "windows");
  return ready.map((a, i) => {
    const windows = a.platform === "windows";
    const heading = i === firstWindows ? '<h2 class="pc-heading">تحميل للكمبيوتر</h2>' : "";
    const name = windows && a.name.trim() === "تحميل للكمبيوتر" ? "Windows" : a.name;
    return `${heading}<div class="app${windows ? " pc-app" : ""}">
      <span class="head"><span class="nm${a.name.length > 22 ? " xlong" : a.name.length > 14 ? " long" : ""}" dir="auto">${escapeHtml(name)}</span><span dir="ltr" class="num${a.code.length > 2 ? " long-code" : ""}">${windows && a.code === "windows" ? '<svg viewBox="0 0 21 21" width="18" height="18" fill="currentColor" aria-label="Windows"><path d="M0 0h10v10H0zM11 0h10v10H11zM0 11h10v10H0zM11 11h10v10H11z"/></svg>' : escapeHtml(a.code)}</span>${a.icon ? `<img class="logo" src="${escapeHtml(a.icon)}" alt="">` : ""}</span>
      ${a.shot ? `<img class="shot" src="${escapeHtml(a.shot)}" alt="" loading="lazy">` : a.icon ? `<div class="shot as-icon"><img class="icon" src="${escapeHtml(a.icon)}" alt="" loading="lazy"></div>` : `<div class="shot as-icon"><div class="icon ph">${escapeHtml(a.name.slice(0, 1))}</div></div>`}
      ${windows ? '<div class="pc-actions">' : ""}
      ${renderControls(a)}
      <a class="dl" href="/${encodeURIComponent(a.code)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M5 21h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>\u062A\u062D\u0645\u064A\u0644</a>
    ${windows ? "</div>" : ""}</div>`;
  }).join("");
}
__name(renderApps, "renderApps");
export {
  index_default as default
};
