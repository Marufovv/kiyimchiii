# Windows uchun tez ishga tushirish

## 1. Avval faqat saytni ochish

PowerShell yoki CMD ichida loyiha papkasida:

```powershell
.\start-web.bat
```

Brauzer: `http://localhost:3000`

## 2. Sayt + lokal AI server

```powershell
.\start-all.bat
```

Python ishlamasa, sayt demo rejimida baribir ochiladi.

## Muhim

Bu paketdagi `.npmrc` rasmiy npm registridan foydalanadi. Eski paketdagi ichki `packages.applied-caas...` manzilli `package-lock.json` olib tashlangan.

Windows'da `chmod` va `.sh` komandalarini ishlatmang.

## Python xatosi chiqsa

Quyidagini tekshiring:

```powershell
py -0p
```

AI API server uchun Python 3.11 yoki 3.10 ishlatish mumkin. CatVTON'ning to'liq modeli keyinchalik alohida Python 3.9 muhitida o'rnatiladi.
