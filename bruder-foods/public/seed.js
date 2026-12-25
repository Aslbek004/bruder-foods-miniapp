// Brüder Foods menyusi. Faqat birinchi ishga tushirishda bazaga yoziladi, keyin admin paneldan o'zgartiriladi.
// price: 0 = narx hali belgilanmagan, buyurtma qilib bo'lmaydi.
(function (root) {
  const it = (id, cat, name, desc) => ({ id, cat, name, desc, price: 0, image: `menu/${id}.jpg`, available: true, extras: [] });
  const seed = {
    settings: { name: "Brüder Foods", phone: "", address: "", openAt: "10:00", closeAt: "23:00", deliveryFee: 10000, minOrder: 30000, taxiFare: true, deliveryCash: false, cardInfo: "", accepting: true },
    menu: {
      categories: [["ufo", "UFO burger"], ["box", "Box"], ["toast", "Tost"], ["fries", "Fri"], ["drinks", "Ichimlik"]].map(([id, name]) => ({ id, name })),
      items: [
        it("beef-ufo", "ufo", "Brüder Beef UFO", "100 g mol go'shti kotleti, erigan pishloq, karamellangan piyoz, tuzlangan bodring, maxsus sous"),
        it("double-beef-ufo", "ufo", "Double Beef UFO", "Ikkita mol go'shti kotleti, ikki hissa erigan pishloq, tuzlangan bodring, maxsus sous"),
        it("mini-beef-box", "box", "Mini Beef Box", "10 ta mini burger va maxsus sous, davra uchun"),
        it("hot-dog-box", "box", "Hot Dog Box", "Mol go'shtli sosiska, yumshoq briosh non, firma souslari"),
        it("sucuk-toast", "toast", "Sucuk & Kaşar Toast", "Turk sujugi, erigan qashar pishlog'i, qarsildoq tost non"),
        it("french-fries", "fries", "French Fries", "Oltinrang qarsildoq kartoshka, dengiz tuzi"),
        it("cheesy-fries", "fries", "Cheesy Fries", "Qarsildoq fri va erigan cheddar pishloq sousi"),
        it("coca-cola", "drinks", "Coca-Cola 0.5 L", "Muzdek, klassik ta'm"),
        it("fanta", "drinks", "Fanta 0.5 L", "Muzdek, apelsin ta'mli"),
        it("sprite", "drinks", "Sprite 0.5 L", "Muzdek, limon va laym ta'mli"),
      ],
    },
  };
  if (typeof module !== "undefined") module.exports = seed; else root.BruderSeed = seed;
})(globalThis);
