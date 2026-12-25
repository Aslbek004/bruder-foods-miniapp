const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const TOKEN = "123:test";
Object.assign(process.env, { BOT_TOKEN: TOKEN, ADMIN_PASSWORD: "juda-uzun-parol", PUBLIC_URL: "https://test.example", DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "bruder-")) });
const sent = [], realFetch = fetch;
globalThis.fetch = (u, o) => String(u).startsWith("https://api.telegram.org") ? (sent.push(JSON.parse(o.body)), Promise.resolve({ json: async () => ({ ok: true, result: {} }) })) : realFetch(u, o);
Object.assign(require("../public/seed.js"), require("./fixture.js"));
const { server, verifyInitData, onMessage } = require("../server.js");
const { isOpen, createCore, memoryStore } = require("../core.js"), seed = require("../public/seed.js");
const sign = (id, token = TOKEN, at = Date.now()) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(at / 1000)), query_id: "q", user: JSON.stringify({ id, first_name: "Ali" }) });
  const s = crypto.createHmac("sha256", "WebAppData").update(token).digest();
  p.set("hash", crypto.createHmac("sha256", s).update([...p].map(([k, v]) => k + "=" + v).sort().join("\n")).digest("hex"));
  return p.toString();
};
let base, cookie = "";
const call = async (method, p, body, h = {}) => { const r = await realFetch(base + p, { method, headers: { "content-type": "application/json", ...h }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null), h: r.headers }; };
const adm = (m, p, b) => call(m, "/api/admin" + p, b, { cookie });
const ord = (o = {}) => ({ key: crypto.randomUUID(), type: "delivery", payment: "cash", name: "Ali", phone: "90 123 45 67", address: "Navoiy 1", items: [{ id: "b1", qty: 2, extras: ["cheese"] }], expectedTotal: 74000, ...o });
test.before(() => new Promise((r) => server.listen(0, () => { base = "http://127.0.0.1:" + server.address().port; r(); })));
test.after(() => server.close());

test("Telegram imzosi", () => {
  assert.equal(verifyInitData(sign(7), TOKEN).id, 7);
  assert.equal(verifyInitData(sign(7, "boshqa"), TOKEN), null);
  assert.equal(verifyInitData(sign(7).replace("%3A7", "%3A8"), TOKEN), null);
  assert.equal(verifyInitData(sign(7, TOKEN, Date.now() - 2 * 864e5), TOKEN), null);
  assert.equal(verifyInitData("", TOKEN), null);
});
test("ish vaqti", () => {
  const at = (h) => Date.UTC(2026, 0, 1, h - 5 + 24), s = { accepting: true, openAt: "10:00", closeAt: "02:00" };
  assert.deepEqual([9, 10, 23, 1, 2].map((h) => isOpen(s, at(h))), [false, true, true, true, false]);
  assert.equal(isOpen({ ...s, accepting: false }, at(12)), false);
});
test("admin himoyasi va kirish", async () => {
  assert.equal((await adm("GET", "/orders")).s, 401);
  assert.equal((await call("POST", "/api/admin/login", { password: "xato" })).s, 401);
  const r = await call("POST", "/api/admin/login", { password: "juda-uzun-parol" });
  assert.match(r.h.get("set-cookie"), /HttpOnly; SameSite=Strict.*Secure/);
  cookie = r.h.get("set-cookie").split(";")[0];
  assert.equal((await adm("GET", "/orders")).s, 200);
  const s = seed.settings;
  assert.equal((await adm("PUT", "/settings", { ...s, openAt: "00:00", closeAt: "00:00" })).s, 200);
});
test("buyurtma to'liq yo'li", async () => {
  const h = { "x-init-data": sign(7) }, b = ord();
  assert.equal((await call("POST", "/api/orders", b)).s, 401);
  const a = await call("POST", "/api/orders", b, h), again = await call("POST", "/api/orders", b, h);
  assert.equal(a.s, 200); assert.equal(a.j.id, again.j.id);
  assert.equal(sent.at(-1).reply_markup.keyboard[0][0].request_location, true);
  await onMessage({ chat: { type: "private", id: 7 }, from: { id: 7 }, location: { latitude: 41.3, longitude: 69.2 } });
  assert.deepEqual((await adm("GET", "/orders")).j[0].geo, { lat: 41.3, lng: 69.2 }); sent.length = 0;
  const id = a.j.id; let from = "new";
  assert.equal((await adm("POST", `/orders/${id}/status`, { from, status: "done" })).s, 400);
  for (const status of ["accepted", "cooking", "on_way", "done"]) { assert.equal((await adm("POST", `/orders/${id}/status`, { from, status })).s, 200); from = status; }
  assert.equal((await adm("POST", `/orders/${id}/status`, { from: "new", status: "accepted" })).s, 409);
  assert.equal(sent.length, 4); assert.equal(sent[0].chat_id, 7);
  assert.equal((await call("GET", "/api/orders", null, h)).j[0].status, "done");
  assert.equal((await call("GET", "/api/orders", null, { "x-init-data": sign(8) })).j.length, 0);
  const r = await adm("GET", "/report?date=" + new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10));
  assert.equal(r.j.revenue, 74000); assert.equal(r.j.top[0].qty, 2);
});
test("noto'g'ri buyurtmalar rad etiladi", async () => {
  const h = { "x-init-data": sign(9) }, t = async (o) => (await call("POST", "/api/orders", ord(o), h)).s;
  assert.equal(await t({ expectedTotal: 1 }), 409);
  assert.equal(await t({ phone: "123" }), 400);
  assert.equal(await t({ address: " " }), 400);
  assert.equal(await t({ items: [] }), 400);
  assert.equal(await t({ items: [{ id: "b1", qty: -1, extras: [] }] }), 400);
  assert.equal(await t({ items: [{ id: "i1", qty: 1, extras: [] }], expectedTotal: 9000 }), 400);
  await adm("PATCH", "/items/b1", { available: false }); assert.equal(await t(), 409); await adm("PATCH", "/items/b1", { available: true });
  for (let i = 0; i < 3; i++) assert.equal(await t(), 200);
  assert.equal(await t(), 429);
});
test("menyu va rasm", async () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const i = { name: "Test", desc: "", price: 1000, cat: "burger", extras: [{ name: "X", price: 5 }] };
  const r = await adm("POST", "/items", { ...i, image: png });
  assert.equal((await realFetch(base + r.j.image)).headers.get("content-type"), "image/png");
  assert.equal((await adm("POST", "/items", { ...i, image: "data:image/png;base64,PHN2Zz4=" })).s, 400);
  const np = (await adm("POST", "/items", { ...i, price: null })).j; assert.equal(np.price, 0);
  assert.equal((await call("POST", "/api/orders", ord({ type: "pickup", items: [{ id: np.id, qty: 1, extras: [] }], expectedTotal: 0 }), { "x-init-data": sign(20) })).s, 409);
  assert.equal((await adm("POST", "/items", { ...i, price: -5 })).s, 400);
  assert.equal((await adm("DELETE", "/categories/burger")).s, 409);
  assert.equal((await adm("DELETE", "/items/" + r.j.id)).s, 200);
  assert.equal((await realFetch(base + "/../server.js")).status, 404);
});
test("telefon kontakti va belgilangan yetkazish narxi", async () => {
  const h = { "x-init-data": sign(30) }, m = (user_id) => ({ chat: { type: "private", id: 30 }, from: { id: 30 }, contact: { user_id, phone_number: "+998901112233" } });
  await onMessage(m(31)); assert.equal((await call("GET", "/api/contact", null, h)).j.phone, "");
  await onMessage(m(30)); assert.equal((await call("GET", "/api/contact", null, h)).j.phone, "998901112233");
  await adm("PUT", "/settings", { ...seed.settings, openAt: "00:00", closeAt: "00:00", taxiFare: false });
  assert.equal((await call("POST", "/api/orders", ord({ address: "", geo: { lat: 41, lng: 69 }, expectedTotal: 84000 }), h)).s, 200);
});
test("yetkazishda oldindan to'lov", () => {
  const msgs = [], c = createCore(memoryStore({ ...seed, settings: { ...seed.settings, openAt: "00:00", closeAt: "00:00", deliveryCash: false } }), { notify: (o, t, x) => msgs.push([t, x]) });
  const go = (o) => c.handle("POST", "/orders", {}, ord(o), { user: { id: 1 } });
  assert.throws(() => go(), { status: 409 });
  go({ type: "pickup" }); assert.equal(msgs.length, 0);
  go({ payment: "card", geo: { lat: 41, lng: 69 } });
  assert.match(msgs[0][0], /74 000 so'm.*0000 TEST/); assert.equal(msgs[0][1].askLocation, false);
});
test("yopiq paytda buyurtma olinmaydi", () => {
  const st = memoryStore({ ...seed, settings: { ...seed.settings, accepting: false } });
  assert.throws(() => createCore(st).handle("POST", "/orders", {}, ord(), { user: { id: 1 } }), { status: 409 });
});
test("parolni terib topish cheklanadi", async () => {
  for (let i = 0; i < 8; i++) await call("POST", "/api/admin/login", { password: "x" });
  assert.equal((await call("POST", "/api/admin/login", { password: "juda-uzun-parol" })).s, 429);
});
