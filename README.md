# Kiyimchi — lokal AI serverli full-stack loyiha

Kiyimchi ayollar kiyimini tanlangan qiz model, poza va studio bilan virtual reklama rasmiga aylantirish uchun yopiq tizim. Loyiha tashqi pullik API’siz ishlashga tayyorlangan:

- Node.js backend va premium frontend;
- login, ro‘yxatdan o‘tish, bloklash va foydalanish muddati;
- admin panel: foydalanuvchilar, IP, qurilma, brauzer, login jurnali;
- model, studio va 6 xil poza tanlash;
- alohida Python lokal AI server;
- AI server holati va joblari admin panelda;
- GPU bo‘lmasa aniq `DEMO REJIM` belgili zaxira natija;
- NVIDIA GPU bo‘lsa CatVTON orqali haqiqiy virtual try-on.

## Kirish

Admin:

```text
login: mohi1234
parol: 200810
```

Demo foydalanuvchi:

```text
login: demo
parol: 1234
```

Birinchi real serverga joylashdan oldin admin parolini va `JWT_SECRET`ni albatta o‘zgartiring.

## Eng oson ishga tushirish

### macOS / Linux

```bash
chmod +x start-all.sh
./start-all.sh
```

### Windows

`start-all.bat` faylini ikki marta bosing yoki terminalda:

```bat
start-all.bat
```

So‘ng brauzerda:

```text
http://localhost:3000
```

AI server holati:

```text
http://127.0.0.1:8000/health
```

## Qo‘lda ishga tushirish

1. Asosiy backend:

```bash
npm install
cp .env.example .env
npm start
```

2. Boshqa terminalda lokal AI server:

```bash
cd ai-server
python3 -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements-api.txt -r requirements-dev.txt
cp .env.example .env
python start.py
```

Standart holatda `AI_MODE=mock`. Bu texnik oqimni to‘liq ishlatadi, tanlangan qiz/studio/poza farqini ko‘rsatadi, ammo kiyimni haqiqatan almashtirmaydi.

## Haqiqiy lokal CatVTON

NVIDIA GPU va CUDA o‘rnatilgan kompyuter/serverda:

```bash
cd ai-server
./install-catvton.sh
```

Windows PowerShell:

```powershell
cd ai-server
.\install-catvton.ps1
```

Keyin `ai-server/.env` ichida:

```env
AI_MODE=catvton
AI_SERVER_TOKEN=uzun-maxfiy-token
CATVTON_REPO_DIR=./vendor/CatVTON
CATVTON_DEVICE=cuda
```

Asosiy `.env` ichidagi `AI_SERVER_TOKEN` ham xuddi shu qiymat bo‘lishi kerak.

CatVTON birinchi ishga tushganda model checkpointlarini Hugging Face’dan yuklaydi. 1024×768 atrofidagi generatsiya uchun rasmiy loyiha taxminan 8 GB VRAM ko‘rsatadi. MacBook’da NVIDIA CUDA bo‘lmasa CatVTON rejimi amaliy ishlamaydi; Node saytni Mac’da, AI serverni NVIDIA kompyuterda ishga tushirish mumkin.

## Model kutubxonasi

CatVTON poza yoki qizni noldan yaratmaydi. U tayyor to‘liq gavdali suratdagi kiyimni almashtiradi. Bazaviy suratlar:

```text
ai-server/model-library/
```

Aniq kombinatsiya nomlari:

```text
malika__front__white.jpg
malika__waist__beige.jpg
sofiya__walk__boutique.jpg
zarina__side__loft.jpg
amira__turn__gray.jpg
```

Hozir paketda bitta namuna mavjud. Mos rasm topilmasa zaxira `preview.jpg` ishlatiladi. Keyingi muhim ish — kerakli qiz, poza va studio kombinatsiyalari uchun to‘liq gavdali suratlar bazasini to‘ldirish.

## Xavfsizlik

- Parollar `bcrypt` bilan xeshlanadi; admin eski parolni ko‘rmaydi.
- Sessiya HTTP-only cookie orqali ishlaydi.
- Login, ro‘yxatdan o‘tish va generatsiya rate-limit bilan himoyalangan.
- AI server token bilan yopilgan va standart holatda faqat `127.0.0.1`da tinglaydi.
- `.env`, foydalanuvchi bazasi, yuklangan va generatsiya qilingan rasmlar Git’ga qo‘shilmaydi.

## Litsenziya ogohlantirishi

CatVTON materiallari CC BY-NC-SA 4.0 litsenziyasida va notijoriy foydalanish uchun. Ushbu lokal integratsiya 3–4 kishilik yopiq sinov uchun mos. Pullik obuna yoki mijozlarga xizmat boshlashdan oldin tijoriy foydalanishga ruxsat beruvchi model yoki alohida litsenziya kerak.
