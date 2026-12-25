# Bruder Foods: Telegram mini app va admin panel

Mijoz bot ichida menyuni ochib buyurtma beradi. Xodim buyurtma, menyu, narx va sozlamalarni `/admin` sahifasida boshqaradi.

## Ishga tushirish

Kerak bo'ladi: Docker o'rnatilgan kichik Linux server (VPS), domen (masalan `buyurtma.sizningsayt.uz`) va Telegram bot.

1. **Bot oching.** Telegramda @BotFather ga `/newbot` yozing va tokenni oling. Token parol kabi maxfiy.
2. **Domenni ulang.** Domenning A yozuvini server IP manziliga yo'naltiring. Serverda 80 va 443 portlar ochiq bo'lsin.
3. **Loyihani serverga ko'chiring** va shu papkada:
   ```
   cp .env.example .env
   nano .env          # BOT_TOKEN, ADMIN_PASSWORD (kamida 10 belgi), DOMAIN
   docker compose up -d --build
   docker compose logs -f app    # "Bot ishga tushdi" chiqishi kerak
   ```
4. **Admin panelga kiring:** `https://DOMENINGIZ/admin`. Avval **Sozlamalar**ni to'ldiring, keyin **Menyu**da har bir taomning narxini kiriting (narx kiritilmaguncha buyurtma qilib bo'lmaydi).
5. **Sinang.** Botga `/start` yozing, "Buyurtma berish" tugmasini bosing va buyurtma bering.

## Kundalik ish

- Admin panel ish vaqtida biror qurilmada **ochiq tursin**. Yangi buyurtmada ovoz chiqadi va qabul qilinmaguncha takrorlanadi. Sahifa yangilansa, ovozni yoqish uchun ekranni bir marta bosing.
- Taom tugasa, **Menyu**da "Sotuvda" tugmasini o'chiring.
- Narxi kiritilmagan taom menyuda ko'rinadi, lekin buyurtma qilib bo'lmaydi. Narxni **Menyu**, "Tahrirlash" orqali kiriting.
- Yetkazishda mijoz pulni oldindan kartaga o'tkazadi. Bank ilovangizda pul tushganini ko'rib, keyin "To'lovni tasdiqlash"ni bosing. Karta raqamini **Sozlamalar**ga kiriting.
- Kuryer olganingizda **Sozlamalar**da "Yetkazib berishda naqd to'lov ham bor"ni yoqing, taksi sozlamasini o'chirib, yetkazish narxini kiriting.
- Mijoz lokatsiyani ilovada bermasa, bot uni chatda tugma bilan so'raydi. Kelgan lokatsiya buyurtmada xarita havolasi bo'lib chiqadi.
- Vaqtincha to'xtash uchun **Sozlamalar**da "Buyurtma qabul qilinmoqda"ni o'chiring.

## Kompyuterda sinash

Node.js 22.13 yoki yangisi kerak: `npm run demo`, keyin http://localhost:3000 va http://localhost:3000/admin (parol: `demo`). Testlar: `npm test`.

## Zaxira nusxa

Buyurtma, menyu va rasmlar `data` hajmida saqlanadi:
```
docker compose stop app
docker compose cp app:/app/data ./zaxira
docker compose start app
```

## Hozircha yo'q

Click va Payme orqali onlayn to'lov, bir nechta filial, xodimlar uchun alohida login.
