# Kiyimchi Local AI Server

Bu server Kiyimchi Node.js backendidan rasm qabul qiladi va ikki rejimda ishlaydi:

- `AI_MODE=mock`: GPU talab qilmaydi; tanlangan model, poza va studioni farqlaydigan, **DEMO REJIM** belgili preview beradi.
- `AI_MODE=catvton`: rasmiy CatVTON repository va NVIDIA CUDA bilan haqiqiy virtual try-on qiladi.

## Tez ishga tushirish (demo)

macOS/Linux:

```bash
./start-mock.sh
```

Windows:

```bat
start-mock.bat
```

AI server: `http://127.0.0.1:8000/health`

## CatVTON o‘rnatish

NVIDIA GPU va CUDA o‘rnatilgan kompyuterda:

macOS/Linux server:

```bash
./install-catvton.sh
```

Windows PowerShell:

```powershell
.\install-catvton.ps1
```

Keyin `.env` ichida token va yo‘llarni tekshirib `python start.py` ni ishga tushiring.

## Muhim litsenziya

CatVTON kodi, checkpointlari va demo materiallari CC BY-NC-SA 4.0 litsenziyasida. Ushbu integratsiya yopiq, notijoriy sinov uchun tayyorlangan. Pullik xizmatga chiqarishdan oldin tijoriy foydalanishga ruxsat beruvchi model/litsenziya tanlash kerak.
