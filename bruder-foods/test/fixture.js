// Testlar uchun namuna menyu
(function (root) {
  const cheese = { id: "cheese", name: "Pishloq", price: 5000 }, sauce = { id: "sauce", name: "Qo'shimcha sous", price: 3000 };
  const hot = { id: "hot", name: "Achchiq qalampir", price: 2000 }, meat = { id: "meat", name: "Ikki hissa go'sht", price: 14000 };
  const it = (id, cat, name, desc, price, art, extras = []) => ({ id, cat, name, desc, price, art, image: "", available: true, extras });
  const seed = {
    settings: { name: "Bruder Foods", phone: "", address: "", openAt: "10:00", closeAt: "23:00", deliveryFee: 10000, minOrder: 30000, deliveryCash: true, cardInfo: "0000 TEST", taxiFare: true, accepting: true },
    menu: {
      categories: [["burger", "Burger"], ["lavash", "Lavash"], ["hotdog", "Hot-dog"], ["combo", "Combo"], ["garnir", "Garnir"], ["ichimlik", "Ichimlik"]].map(([id, name]) => ({ id, name })),
      items: [
        it("b1", "burger", "Bruder burger", "Mol go'shti kotleti, pishloq, pomidor, salat, firma sousi", 32000, "burger", [cheese, meat, hot]),
        it("b2", "burger", "Double burger", "Ikkita kotlet, ikki qavat pishloq, tuzlangan bodring", 45000, "double", [cheese, hot]),
        it("b3", "burger", "Chicken burger", "Qarsildoq tovuq filesi, salat, sarimsoqli sous", 29000, "chicken", [cheese, sauce, hot]),
        it("l1", "lavash", "Mol go'shtli lavash", "Mol go'shti, pomidor, chips, oq sous", 33000, "lavash", [cheese, meat, hot]),
        it("l2", "lavash", "Tovuqli lavash", "Tovuq go'shti, bodring, pomidor, sarimsoqli sous", 29000, "lavash", [cheese, hot]),
        it("h1", "hotdog", "Klassik hot-dog", "Sosiska, ketchup, xantal, tuzlangan bodring", 16000, "hotdog", [cheese, sauce]),
        it("h2", "hotdog", "Big hot-dog", "Ikkita sosiska, pishloq, qovurilgan piyoz", 25000, "hotdog", [cheese, sauce]),
        it("c1", "combo", "Bruder combo", "Bruder burger, fri kartoshka va kola 0,5 l", 52000, "combo", [cheese, sauce]),
        it("c2", "combo", "Lavash combo", "Tovuqli lavash, fri kartoshka va kola 0,5 l", 49000, "combo", [cheese, sauce]),
        it("g1", "garnir", "Fri kartoshka", "Oltinrang, tuzlangan, 150 g", 14000, "fries", [sauce]),
        it("g2", "garnir", "Naggets", "Tovuq go'shtidan, 8 dona", 24000, "nuggets", [sauce]),
        it("i1", "ichimlik", "Kola", "Sovuq, 0,5 l", 9000, "cola"),
        it("i2", "ichimlik", "Limonli choy", "Issiq qora choy, limon, 0,4 l", 8000, "tea"),
      ],
    },
  };
  if (typeof module !== "undefined") module.exports = seed; else root.BruderSeed = seed;
})(globalThis);
