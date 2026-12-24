# Farzam Next ERP — UI Foundation (`frontend`)

لایه رابط کاربری **Vue 3 + Nuxt UI v4 + Vite + Tailwind CSS v4 + TypeScript** بر پایه جهت‌گیری بصری تأییدشده **`Option B — Petrol Hybrid`**، متصل به احراز هویت واقعی **ERPNext v15 / Frappe v15** از طریق Vite Proxy هم‌مبدأ.

## Routes

- `/` — **Design Playground** (مرجع زنده کامپوننت‌ها، توکن‌ها، تقویم شمسی و دارایی‌های برند)
- `/login` — صفحه ورود متصل به `POST /api/method/login`
- `/app` — پوسته اصلی محافظت‌شده (`FarzamAppShell`) و اطلاعات واقعی نشست جاری

## Prerequisites

- `Node.js` (تست‌شده با `v24.12.0`) و `npm` (`11.6.2`)
- سرویس محلی ERPNext v15 روی `http://127.0.0.1:8080` (`X-Frappe-Site-Name: farzam.localhost`)
- فونت محلی `Peyda` در `public/brand/fonts/` (به‌دلیل عمومی بودن مخزن `farzamnexterp` در `.gitignore` مستثنی شده است)

## Commands

```powershell
npm install --no-audit --no-fund
npm run dev
npm run typecheck
npm run build
npm run preview
```

## Repeatable Verification Scripts

اسکریپت‌های تست قابل تکرار در پوشه `scripts/` نگهداری می‌شوند (خروجی‌های موقت و اسکرین‌شات‌ها داخل `test-artifacts/` و در `.gitignore` هستند):

```powershell
npm run verify:foundation
```

*(یا اجرای مستقیم `node scripts/verify-foundation.mjs` هنگام فعال بودن `npm run dev` روی `127.0.0.1:5173` — از Playwright نصب‌شده محلی استفاده می‌کند و هیچ پکیج اضافی به `package.json` تحمیل نمی‌کند.)*

## Notes

- آیکون‌های Lucide از بسته محلی `@iconify-json/lucide` (`icon.clientBundle.scan: true`) در باندل تزریق می‌شوند — **صفر درخواست خارجی به اینترنت/Iconify CDN**.
- دارایی‌های گرافیکی برند: `public/brand/` (ر.ک. `docs/BRAND_ASSET_INVENTORY.md`).
- مستندات Handoff و تصمیمات: `../../docs/HANDOFF.md` · `../../docs/DESIGN_SYSTEM.md` · `../../CHANGELOG.md`.
- این پوشه هیچ تغییری در Docker، MariaDB، هسته Frappe، `AGENTS.md` یا Worktree کدکس ایجاد نمی‌کند.
