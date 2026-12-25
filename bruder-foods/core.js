// Biznes mantiqi. Serverda (SQLite bilan) ham, brauzerdagi demoda (xotira bilan) ham ishlaydi.
(function (root) {
  const TZ = 5 * 3600e3; // O'zbekiston: UTC+5, yozgi vaqt yo'q
  const DAY = 864e5;
  const FLOW = {
    delivery: ["new", "accepted", "cooking", "on_way", "done"],
    pickup: ["new", "accepted", "cooking", "ready", "done"],
  };
  const ACTIVE = ["new", "accepted", "cooking", "on_way", "ready"];

  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const fail = (status, message) => { throw new ApiError(status, message); };

  const text = (v, max, label, required) => {
    const s = typeof v === "string" ? v.trim() : "";
    if (required && !s) fail(400, `${label} kiritilmagan`);
    if (s.length > max) fail(400, `${label} juda uzun (${max} belgigacha)`);
    return s;
  };
  const money = (v, label) => {
    if (!Number.isInteger(v) || v < 0 || v > 1e8) fail(400, `${label}: butun musbat son kiriting`);
    return v;
  };
  const clock = (v, label) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v || "")) fail(400, `${label} noto'g'ri`);
    return v;
  };
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  const sum = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, " ") + " so'm";

  function isOpen(s, now) {
    if (!s.accepting) return false;
    const d = new Date(now + TZ), m = d.getUTCHours() * 60 + d.getUTCMinutes();
    const a = mins(s.openAt), b = mins(s.closeAt);
    if (a === b) return true; // 24 soat
    return a < b ? m >= a && m < b : m >= a || m < b; // yarim tundan o'tadigan ish vaqti
  }

  function createCore(store, { now = Date.now, notify = () => {} } = {}) {
    let n = 0;
    const newId = (p) => p + now().toString(36) + (n++).toString(36);
    const menu = () => store.get("menu");
    const settings = () => store.get("settings");

    function publicMenu() {
      const s = settings(), m = menu();
      return { settings: { ...s, open: isOpen(s, now()) }, categories: m.categories, items: m.items };
    }

    function placeOrder(user, b) {
      const s = settings(), m = menu();
      const key = text(b.key, 64, "Buyurtma kaliti", true);
      const dup = store.findByKey(user.id, key);
      if (dup) return dup; // ikki marta bosilsa ham bitta buyurtma
      if (!isOpen(s, now())) fail(409, s.accepting ? `Hozir yopiqmiz. Ish vaqti: ${s.openAt}–${s.closeAt}` : "Hozircha buyurtma qabul qilinmayapti");
      if (!FLOW[b.type]) fail(400, "Yetkazish yoki olib ketishni tanlang");
      if (!["cash", "card"].includes(b.payment)) fail(400, "To'lov turini tanlang");
      if (b.type === "delivery" && b.payment === "cash" && !s.deliveryCash) fail(409, "Yetkazib berishda to'lov oldindan kartaga o'tkaziladi");
      if (!Array.isArray(b.items) || !b.items.length) fail(400, "Savat bo'sh");
      if (b.items.length > 40) fail(400, "Savatda juda ko'p taom bor");
      const digits = String(b.phone || "").replace(/\D/g, "");
      const phone = digits.length === 9 ? "998" + digits : digits;
      if (!/^998\d{9}$/.test(phone)) fail(400, "Telefon raqamni to'liq kiriting, masalan 90 123 45 67");

      const lines = b.items.map((l) => {
        const it = m.items.find((x) => x.id === l?.id);
        if (!it) fail(409, "Menyu yangilandi. Savatni tekshiring");
        if (!it.available) fail(409, `${it.name} tugagan. Uni savatdan olib tashlang`);
        if (!it.price) fail(409, `${it.name} narxi hali belgilanmagan`);
        if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 50) fail(400, "Taom soni noto'g'ri");
        const extras = [...new Set(Array.isArray(l.extras) ? l.extras : [])].map((id) => {
          const e = it.extras.find((x) => x.id === id);
          if (!e) fail(409, "Menyu yangilandi. Savatni tekshiring");
          return { name: e.name, price: e.price };
        });
        const price = it.price + extras.reduce((a, e) => a + e.price, 0);
        return { id: it.id, name: it.name, qty: l.qty, extras, price, total: price * l.qty };
      });
      const subtotal = lines.reduce((a, l) => a + l.total, 0);
      const delivery = b.type === "delivery" && !s.taxiFare ? s.deliveryFee : 0;
      if (b.type === "delivery" && subtotal < s.minOrder) fail(400, `Yetkazib berish uchun eng kam buyurtma: ${sum(s.minOrder)}`);
      const total = subtotal + delivery;
      if (b.expectedTotal !== total) fail(409, "Narxlar yangilandi. Yangi summani tekshirib, qayta yuboring");
      if (store.listOrders({ userId: user.id, statuses: ["new"] }).length >= 3) fail(429, "Oldingi buyurtmalaringiz hali tasdiqlanmagan. Biroz kuting");

      const geo = b.geo && Number.isFinite(b.geo.lat) && Number.isFinite(b.geo.lng) && Math.abs(b.geo.lat) <= 90 && Math.abs(b.geo.lng) <= 180
        ? { lat: b.geo.lat, lng: b.geo.lng } : null;
      const t = now();
      const order = store.addOrder({
        key, userId: user.id, status: "new", createdAt: t, type: b.type, payment: b.payment, taxiFare: b.type === "delivery" && !!s.taxiFare, prepay: b.type === "delivery" && b.payment === "card",
        name: text(b.name, 60, "Ism", true), username: user.username || "", phone: "+" + phone,
        address: b.type === "delivery" ? text(b.address, 300, "Manzil", !geo) : "",
        geo: b.type === "delivery" ? geo : null,
        comment: text(b.comment, 300, "Izoh"),
        items: lines, subtotal, delivery, total, history: [{ status: "new", at: t }],
      });
      const ask = [];
      if (order.prepay) ask.push(`№${order.id} buyurtma uchun ${sum(total)} o'tkazing. ` + (s.cardInfo ? `Karta: ${s.cardInfo}. ` : "Karta raqamini operator yuboradi. ") + "To'lov tushgach, buyurtmani qabul qilamiz.");
      if (b.type === "delivery" && !geo) ask.push("Lokatsiyangizni ham yuboring: pastdagi tugmani bosing, taksi sizni tez topadi.");
      if (ask.length) notify(order, ask.join("\n\n"), { askLocation: b.type === "delivery" && !geo });
      return order;
    }

    // Mijoz lokatsiyani bot chatiga yuborsa, uning oxirgi faol buyurtmasiga biriktiriladi
    function attachGeo(userId, lat, lng) {
      const o = store.listOrders({ userId, statuses: ["new", "accepted", "cooking"] }).find((x) => x.type === "delivery");
      if (!o) return "Hozir yetkaziladigan faol buyurtmangiz yo'q. Avval menyudan buyurtma bering.";
      o.geo = { lat, lng };
      store.updateOrder(o);
      return `Rahmat! Lokatsiya №${o.id} buyurtmaga qo'shildi.`;
    }

    function setStatus(id, b) {
      const o = store.getOrder(id) || fail(404, "Buyurtma topilmadi");
      if (b.from !== o.status) fail(409, "Buyurtma holati allaqachon o'zgargan");
      const flow = FLOW[o.type];
      const next = flow[flow.indexOf(o.status) + 1];
      const cancel = b.status === "cancelled" && ACTIVE.includes(o.status);
      if (!cancel && (!next || b.status !== next)) fail(400, "Bu holatga o'tkazib bo'lmaydi");
      if (cancel) o.reason = text(b.reason, 200, "Bekor qilish sababi", true);
      o.status = b.status;
      o.history.push({ status: b.status, at: now() });
      store.updateOrder(o);
      notify(o, statusText(o, settings()));
      return o;
    }

    function statusText(o, s) {
      const t = {
        accepted: `✅ №${o.id} buyurtmangiz qabul qilindi. Jami: ${sum(o.total)}`,
        cooking: `🔥 №${o.id} buyurtmangiz tayyorlanmoqda.`,
        on_way: `🛵 №${o.id} buyurtmangiz taksida yo'lga chiqdi. Haydovchi ${o.phone} raqamiga qo'ng'iroq qilishi mumkin.`,
        ready: `🛍 №${o.id} buyurtmangiz tayyor, olib ketishingiz mumkin.${s.address ? " Manzil: " + s.address : ""}`,
        done: `Yoqimli ishtaha! №${o.id} buyurtma yakunlandi. ${s.name}ni tanlaganingiz uchun rahmat.`,
        cancelled: `❌ №${o.id} buyurtmangiz bekor qilindi. Sabab: ${o.reason}`,
      };
      return t[o.status];
    }

    function saveItem(id, b) {
      const m = menu();
      const old = id ? m.items.find((x) => x.id === id) || fail(404, "Taom topilmadi") : null;
      if (!m.categories.some((c) => c.id === b.cat)) fail(400, "Bo'limni tanlang");
      if (b.extras !== undefined && !Array.isArray(b.extras)) fail(400, "Qo'shimchalar noto'g'ri");
      if ((b.extras || []).length > 20) fail(400, "Qo'shimchalar juda ko'p");
      const item = {
        id: id || newId("i"), cat: b.cat, name: text(b.name, 60, "Nomi", true), desc: text(b.desc, 200, "Tarkibi"),
        price: money(b.price ?? 0, "Narx"), available: b.available !== false, image: old?.image || "",
        extras: (b.extras || []).map((e) => ({
          id: typeof e.id === "string" && /^\w{1,24}$/.test(e.id) ? e.id : newId("e"),
          name: text(e.name, 40, "Qo'shimcha nomi", true), price: money(e.price, "Qo'shimcha narxi"),
        })),
      };
      if (typeof b.image === "string" && b.image.startsWith("data:")) item.image = store.saveImage(b.image) || fail(400, "Rasm JPG, PNG yoki WebP bo'lishi kerak (3 MB gacha)");
      else if (b.image === "") item.image = "";
      if (old) m.items[m.items.indexOf(old)] = item; else m.items.push(item);
      store.set("menu", m);
      return item;
    }

    function dayReport(date) {
      if (!/^\d{4}-\d\d-\d\d$/.test(date || "") || isNaN(Date.parse(date))) fail(400, "Sana noto'g'ri");
      const from = Date.parse(date) - TZ;
      const orders = store.listOrders({ from, to: from + DAY });
      const done = orders.filter((o) => o.status === "done"), top = {};
      for (const o of done) for (const l of o.items) top[l.name] = (top[l.name] || 0) + l.qty;
      return {
        orders, doneCount: done.length, revenue: done.reduce((a, o) => a + o.total, 0),
        cancelled: orders.filter((o) => o.status === "cancelled").length,
        top: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty })),
      };
    }

    function admin(method, p, q, b) {
      const [a, id, sub] = p;
      const r = `${method} ${a}`;
      if (r === "GET orders") return store.listOrders({ statuses: ACTIVE }).reverse();
      if (r === "POST orders" && sub === "status") return setStatus(+id, b);
      if (r === "GET report") return dayReport(q.date);
      if (r === "GET menu") return { ...menu(), settings: settings() };
      if (r === "POST items") return saveItem(null, b);
      if (r === "PUT items") return saveItem(id, b);
      if (r === "PATCH items") {
        const m = menu(), it = m.items.find((x) => x.id === id) || fail(404, "Taom topilmadi");
        it.available = !!b.available; store.set("menu", m); return it;
      }
      if (r === "DELETE items") {
        const m = menu(); m.items = m.items.filter((x) => x.id !== id); store.set("menu", m); return { ok: true };
      }
      if (r === "POST categories") {
        const m = menu(), c = { id: newId("c"), name: text(b.name, 30, "Bo'lim nomi", true) };
        m.categories.push(c); store.set("menu", m); return c;
      }
      if (r === "DELETE categories") {
        const m = menu();
        if (m.items.some((x) => x.cat === id)) fail(409, "Bo'limda taom bor. Avval ularni o'chiring yoki ko'chiring");
        m.categories = m.categories.filter((c) => c.id !== id); store.set("menu", m); return { ok: true };
      }
      if (r === "PUT settings") {
        const s = {
          name: text(b.name, 40, "Nomi", true), phone: text(b.phone, 30, "Telefon"), address: text(b.address, 200, "Manzil"),
          openAt: clock(b.openAt, "Ochilish vaqti"), closeAt: clock(b.closeAt, "Yopilish vaqti"),
          deliveryFee: money(b.deliveryFee, "Yetkazish narxi"), minOrder: money(b.minOrder, "Eng kam buyurtma"), accepting: !!b.accepting, taxiFare: !!b.taxiFare,
          deliveryCash: !!b.deliveryCash, cardInfo: text(b.cardInfo, 120, "Karta ma'lumoti"),
        };
        store.set("settings", s); return s;
      }
      fail(404, "Topilmadi");
    }

    // path: "/menu", "/orders", "/admin/orders/12/status" ...
    function handle(method, path, query, body, ctx) {
      const p = path.split("/").filter(Boolean), b = body && typeof body === "object" ? body : {};
      if (p[0] === "admin") return ctx.admin ? admin(method, p.slice(1), query, b) : fail(401, "Avval tizimga kiring");
      if (method === "GET" && p[0] === "menu") return publicMenu();
      if (method === "GET" && p[0] === "contact") {
        if (!ctx.user) fail(401, "Mini appni Telegram ichidan qayta oching");
        return { phone: store.getContact(ctx.user.id) || "" };
      }
      if (p[0] === "orders") {
        if (!ctx.user) fail(401, "Mini appni Telegram ichidan qayta oching");
        if (method === "GET") return store.listOrders({ userId: ctx.user.id, limit: 20 }).map(({ key, userId, ...o }) => o);
        if (method === "POST") return { id: placeOrder(ctx.user, b).id };
      }
      fail(404, "Topilmadi");
    }
    return { handle, attachGeo };
  }

  // Buyurtmalar ro'yxatini filtrlash: eng yangisi birinchi
  function memoryStore(seed) {
    const kv = JSON.parse(JSON.stringify(seed)), orders = [];
    const copy = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
    return {
      get: (k) => copy(kv[k]), set: (k, v) => { kv[k] = copy(v); }, saveImage: (d) => d, getContact: () => "",
      addOrder: (o) => { o.id = 101 + orders.length; orders.push(copy(o)); return o; },
      getOrder: (id) => copy(orders.find((o) => o.id === id)),
      updateOrder: (o) => { orders[orders.findIndex((x) => x.id === o.id)] = copy(o); },
      findByKey: (u, k) => copy(orders.find((o) => o.userId === u && o.key === k)),
      listOrders: ({ userId, statuses, from, to, limit = 1000 }) => copy(orders.filter((o) =>
        (userId === undefined || o.userId === userId) && (!statuses || statuses.includes(o.status)) &&
        (from === undefined || (o.createdAt >= from && o.createdAt < to))).reverse().slice(0, limit)),
    };
  }

  const api = { createCore, memoryStore, isOpen, ApiError };
  if (typeof module !== "undefined") module.exports = api; else root.BruderCore = api;
})(globalThis);
