// Mini app va admin panel uchun umumiy yordamchilar
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const som = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0so'm";
const STATUS = { new: "Yangi", accepted: "Qabul qilindi", cooking: "Tayyorlanmoqda", on_way: "Yo'lda", ready: "Tayyor", done: "Yakunlandi", cancelled: "Bekor qilindi" };
const tzTime = (t) => new Date(t + 5 * 3600e3).toISOString().slice(11, 16);
const tzDate = (t) => new Date(t + 5 * 3600e3).toISOString().slice(0, 10);

// Demo sahifasida so'rovlar serverga emas, ota-sahifadagi mantiqqa boradi
const PREVIEW = window.parent !== window && location.hash === "#demo";
const waiting = new Map(); let rpcId = 0;
if (PREVIEW) addEventListener("message", (e) => {
  if (e.source !== parent || !e.data || !waiting.has(e.data.rpc)) return;
  const [ok, no] = waiting.get(e.data.rpc); waiting.delete(e.data.rpc);
  e.data.error ? no(Object.assign(new Error(e.data.error), { status: e.data.status })) : ok(e.data.result);
});
async function api(method, path, body) {
  if (PREVIEW) return new Promise((ok, no) => { waiting.set(++rpcId, [ok, no]); parent.postMessage({ rpc: rpcId, method, path, body }, "*"); });
  let r;
  try {
    r = await fetch("/api" + path, {
      method, headers: { ...(method !== "GET" && { "content-type": "application/json" }), "x-init-data": window.Telegram?.WebApp?.initData || "" },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
    });
  } catch { throw new Error("Internet aloqasi yo'q. Qayta urinib ko'ring"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "Xato yuz berdi"), { status: r.status });
  return j;
}

// Surati yo'q taom uchun oddiy likopcha
const pic = (it) => it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy">` : `<svg viewBox="0 0 160 100" aria-hidden="true"><path fill="#1C1C1F" d="M0 0h160v100H0z"/><g fill="none" stroke="#A97C35"><circle cx="80" cy="50" r="30"/><circle cx="80" cy="50" r="20"/></g></svg>`;
