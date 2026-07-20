# Xavfsizlik eslatmalari

- Parollar ochiq matn ko‘rinishida saqlanmaydi va admin panelda ko‘rsatilmaydi.
- Admin faqat parolni yangisiga almashtira oladi.
- IP va qurilma jurnali faqat xavfsizlik va kirishni nazorat qilish uchun ishlatilishi kerak.
- Foydalanuvchilarga IP va qurilma jurnali yuritilishi haqida maxfiylik siyosatida ma’lumot bering.
- `JWT_SECRET` va `AI_SERVER_TOKEN` faqat `.env`/server environment o‘zgaruvchilarida saqlansin.
- Node backend va Python AI serverdagi `AI_SERVER_TOKEN` aynan bir xil, uzun va tasodifiy bo‘lsin.
- AI server standart holatda `127.0.0.1`da ishlaydi. Uni internetga bevosita ochmang; zarur bo‘lsa private network/VPN ishlating.
- Production’da HTTPS va `COOKIE_SECURE=true` ishlating.
- Dastlabki admin parolini birinchi ishga tushirishdan keyin almashtiring.
- Yuklangan va yaratilgan rasmlarni saqlash muddati hamda o‘chirish siyosatini belgilang.
- CatVTON notijoriy litsenziyada; pullik xizmatda ishlatishdan oldin mos tijoriy litsenziya oling.
