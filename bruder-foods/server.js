"use strict";
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { createCore } = require("./core.js");
const seed = require("./public/seed.js");

const env = process.env;
const DEMO = env.DEMO === "1"; // faqat kompyuterda sinash uchun: Telegram tekshiruvi o'chadi
const PORT = +env.PORT || 3000, DATA = env.DATA_DIR || path.join(__dirname, "data");
const TOKEN = env.BOT_TOKEN || "", PASSWORD = env.ADMIN_PASSWORD || "", URL_ = (env.PUBLIC_URL || "").replace(/\/+$/, "");
if (!DEMO) {
  const miss = [];
  if (!TOKEN) miss.push("BOT_TOKEN");
  if (PASSWORD.length < 10 || PASSWORD === "almashtiring-uzun-parol") miss.push("ADMIN_PASSWORD (o'zingizniki, kamida 10 belgi)");
  if (!URL_.startsWith("https://")) miss.push("PUBLIC_URL (https:// bilan)");
  if (miss.length) { console.error("Sozlanmagan: " + miss.join(", ")); process.exit(1); }
}
const adminPassword = PASSWORD || "demo";

/* ---------- Baza ---------- */
const UPLOADS = path.join(DATA, "uploads");
fs.mkdirSync(UPLOADS, { recursive: true });
const db = new DatabaseSync(path.join(DATA, "bruder.db"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, key TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, body TEXT NOT NULL, UNIQUE(user_id,key));
CREATE INDEX IF NOT EXISTS o_status ON orders(status); CREATE INDEX IF NOT EXISTS o_time ON orders(created_at);
CREATE TABLE IF NOT EXISTS contacts(user_id INTEGER PRIMARY KEY, phone TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);`);
const row = (r) => r && { ...JSON.parse(r.body), id: r.id };
const store = {
  get: (k) => JSON.parse(db.prepare("SELECT v FROM kv WHERE k=?").get(k).v),
  set: (k, v) => { db.prepare("INSERT INTO kv VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(k, JSON.stringify(v)); },
  addOrder: (o) => {
    const r = db.prepare("INSERT INTO orders(user_id,key,status,created_at,body) VALUES(?,?,?,?,?)").run(o.userId, o.key, o.status, o.createdAt, JSON.stringify(o));
    return { ...o, id: Number(r.lastInsertRowid) };
  },
  getOrder: (id) => row(db.prepare("SELECT id,body FROM orders WHERE id=?").get(id)),
  updateOrder: (o) => { db.prepare("UPDATE orders SET status=?, body=? WHERE id=?").run(o.status, JSON.stringify(o), o.id); },
  findByKey: (u, k) => row(db.prepare("SELECT id,body FROM orders WHERE user_id=? AND key=?").get(u, k)),
  listOrders: ({ userId, statuses, from, to, limit = 1000 }) => {
    const w = ["1=1"], a = [];
    if (userId !== undefined) { w.push("user_id=?"); a.push(userId); }
    if (statuses) { w.push(`status IN (${statuses.map(() => "?")})`); a.push(...statuses); }
    if (from !== undefined) { w.push("created_at>=? AND created_at<?"); a.push(from, to); }
    return db.prepare(`SELECT id,body FROM orders WHERE ${w.join(" AND ")} ORDER BY id DESC LIMIT ?`).all(...a, limit).map(row);
  },
  getContact: (u) => db.prepare("SELECT phone FROM contacts WHERE user_id=?").get(u)?.phone,
  setContact: (u, phone) => { db.prepare("INSERT INTO contacts VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET phone=excluded.phone").run(u, phone); },
  saveImage: (d) => {
    const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(d);
    if (!m) return null;
    const buf = Buffer.from(m[1], "base64");
    if (buf.length > 3e6) return null;
    const ext = buf.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? "jpg" : buf.subarray(1, 4).toString() === "PNG" ? "png" : buf.subarray(8, 12).toString() === "WEBP" ? "webp" : null;
    if (!ext) return null;
    const name = crypto.randomBytes(12).toString("hex") + "." + ext;
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return "/uploads/" + name;
  },
};
for (const k of ["menu", "settings"]) if (!db.prepare("SELECT 1 FROM kv WHERE k=?").get(k)) store.set(k, seed[k]);

/* ---------- Telegram ---------- */
async function tg(method, body, timeout = 15000) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}
const appButton = { text: "Buyurtma berish", web_app: { url: URL_ + "/" } };
const notify = (o, msg, { askLocation } = {}) => {
  if (!TOKEN) return console.log(`[bot → ${o.userId}] ${msg}`);
  // Mijoz botni bloklagan bo'lishi mumkin: buyurtma jarayoni to'xtamasin
  tg("sendMessage", {
    chat_id: o.userId, text: msg,
    ...(askLocation && { reply_markup: { keyboard: [[{ text: "📍 Lokatsiyamni yuborish", request_location: true }]], resize_keyboard: true, one_time_keyboard: true } }),
  }).catch((e) => console.error(`Xabar yuborilmadi (№${o.id}): ${e.message}`));
};
async function onMessage(m) {
  if (m?.chat.type !== "private") return;
  const chat_id = m.chat.id;
  if (m.contact) {
    // Faqat o'zining raqami: boshqa odamning kontakti yuborilsa, qabul qilinmaydi
    if (m.contact.user_id === m.from.id) store.setContact(m.from.id, String(m.contact.phone_number).replace(/\D/g, ""));
    return;
  }
  if (m.location) return tg("sendMessage", { chat_id, text: core.attachGeo(m.from.id, m.location.latitude, m.location.longitude), reply_markup: { remove_keyboard: true } });
  return tg("sendMessage", {
    chat_id, text: `Assalomu alaykum! ${store.get("settings").name} menyusini ochib, buyurtma bering. Buyurtma holatini shu yerda yozib boramiz.`,
    reply_markup: { inline_keyboard: [[appButton]] },
  });
}
async function bot() {
  let offset = 0, ready = false;
  for (;;) {
    try {
      if (!ready) {
        await tg("deleteWebhook", {});
        await tg("setChatMenuButton", { menu_button: { type: "web_app", ...appButton } });
        await tg("setMyCommands", { commands: [{ command: "start", description: "Menyuni ochish" }] });
        ready = true; console.log("Bot ishga tushdi");
      }
      for (const u of await tg("getUpdates", { offset, timeout: 50, allowed_updates: ["message"] }, 60000)) {
        offset = u.update_id + 1;
        await onMessage(u.message).catch((e) => console.error(e.message));
      }
    } catch (e) {
      console.error("Bot xatosi, 5 soniyadan keyin qayta urinadi: " + e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
// Telegram initData imzosi: so'rov haqiqatan shu bot foydalanuvchisidan ekanini tasdiqlaydi
function verifyInitData(raw, token, now = Date.now()) {
  const p = new URLSearchParams(raw), hash = p.get("hash") || "";
  p.delete("hash");
  const check = [...p].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  const mine = crypto.createHmac("sha256", secret).update(check).digest();
  const theirs = Buffer.from(hash, "hex");
  if (theirs.length !== 32 || !crypto.timingSafeEqual(mine, theirs)) return null;
  if (now / 1000 - Number(p.get("auth_date")) > 86400) return null;
  try { const u = JSON.parse(p.get("user")); return Number.isSafeInteger(u.id) ? u : null; } catch { return null; }
}

/* ---------- Admin kirishi ---------- */
const sha = (s) => crypto.createHash("sha256").update(s).digest();
const fails = new Map(), WEEK = 7 * 864e5;
const cookieOf = (req) => /(?:^|;\s*)bruder=([a-f0-9]{64})/.exec(req.headers.cookie || "")?.[1];
const isAdmin = (req) => {
  const c = cookieOf(req);
  return !!c && !!db.prepare("SELECT 1 FROM sessions WHERE hash=? AND expires>?").get(sha(c).toString("hex"), Date.now());
};
const ipOf = (req) => (env.TRUST_PROXY === "1" && (req.headers["x-forwarded-for"] || "").split(",").pop().trim()) || req.socket.remoteAddress;
const setCookie = (v, age) => `bruder=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${URL_.startsWith("https") ? "; Secure" : ""}`;
function login(req, body) {
  const ip = ipOf(req), now = Date.now(), f = (fails.get(ip) || []).filter((t) => now - t < 9e5);
  if (f.length >= 8) return [429, { error: "Ko'p xato urinish. 15 daqiqadan keyin qayta kiring" }];
  if (!crypto.timingSafeEqual(sha(String(body?.password ?? "")), sha(adminPassword))) {
    fails.set(ip, [...f, now]);
    return [401, { error: "Parol noto'g'ri" }];
  }
  fails.delete(ip);
  const t = crypto.randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires<?").run(now);
  db.prepare("INSERT INTO sessions VALUES(?,?)").run(sha(t).toString("hex"), now + WEEK);
  return [200, { ok: true }, { "set-cookie": setCookie(t, WEEK / 1000) }];
}

/* ---------- HTTP ---------- */
const core = createCore(store, { notify });
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", woff: "font/woff", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const PAGES = { "/": "index.html", "/admin": "admin.html" };
const ASSETS = new Set(["/common.js", "/display.woff", "/text.woff", "/logo.png"]);

function readBody(req) {
  return new Promise((ok, no) => {
    const parts = []; let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > 45e5) { no(Object.assign(new Error("So'rov juda katta"), { status: 413 })); req.pause(); } else parts.push(c);
    });
    req.on("end", () => { try { ok(size ? JSON.parse(Buffer.concat(parts)) : {}); } catch { no(Object.assign(new Error("So'rov noto'g'ri"), { status: 400 })); } });
    req.on("error", no);
  });
}
function file(res, full, cache) {
  fs.readFile(full, (e, buf) => {
    if (e) { res.writeHead(404); return res.end("Topilmadi"); }
    res.writeHead(200, { "content-type": TYPES[path.extname(full).slice(1)] || "application/octet-stream", "cache-control": cache, "x-content-type-options": "nosniff" });
    res.end(buf);
  });
}
const server = http.createServer(async (req, res) => {
  const send = (s, j, h = {}) => { res.writeHead(s, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(s === 413 && { connection: "close" }), ...h }); res.end(JSON.stringify(j)); };
  try {
    const u = new URL(req.url, "http://x"), p = u.pathname;
    if (!p.startsWith("/api/")) {
      if (req.method !== "GET" && req.method !== "HEAD") return send(405, { error: "Ruxsat yo'q" });
      if (PAGES[p]) { if (PAGES[p] === "admin.html") res.setHeader("x-frame-options", "DENY"); return file(res, path.join(__dirname, "public", PAGES[p]), "no-cache"); }
      if (p === "/admin/") { res.writeHead(302, { location: "/admin" }); return res.end(); }
      if (/^\/menu\/[a-z0-9-]+\.jpg$/.test(p)) return file(res, path.join(__dirname, "public", p), "public, max-age=86400");
      if (ASSETS.has(p)) return file(res, path.join(__dirname, "public", p), "no-cache");
      if (/^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp)$/.test(p)) return file(res, path.join(DATA, p), "public, max-age=31536000, immutable");
      if (p === "/health") return send(200, { ok: true });
      return send(404, { error: "Topilmadi" });
    }
    let body = {};
    if (req.method !== "GET") {
      if (!/^application\/json/.test(req.headers["content-type"] || "")) return send(415, { error: "JSON kerak" });
      body = await readBody(req);
    }
    if (p === "/api/admin/login" && req.method === "POST") return send(...login(req, body));
    if (p === "/api/admin/logout" && req.method === "POST") {
      const c = cookieOf(req);
      if (c) db.prepare("DELETE FROM sessions WHERE hash=?").run(sha(c).toString("hex"));
      return send(200, { ok: true }, { "set-cookie": setCookie("", 0) });
    }
    const user = DEMO ? { id: 1, first_name: "Demo" } : verifyInitData(req.headers["x-init-data"] || "", TOKEN);
    send(200, core.handle(req.method, p.slice(4), Object.fromEntries(u.searchParams), body, { user, admin: isAdmin(req) }));
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(e.status || 500, { error: e.status ? e.message : "Serverda xato. Birozdan keyin qayta urining" });
  }
});
if (require.main === module) {
  server.listen(PORT, DEMO ? "127.0.0.1" : undefined, () => console.log(`Bruder Foods: http://localhost:${PORT}  (admin: /admin)${DEMO ? "  DEMO rejim" : ""}`));
  if (TOKEN) bot();
}
module.exports = { server, verifyInitData, onMessage };
