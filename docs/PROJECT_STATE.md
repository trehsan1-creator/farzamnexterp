# Project State — Farzam Next ERP

- **آخرین به‌روزرسانی:** `2026-12-23T19:16:58Z`
- **وضعیت فاز Design Foundation:** تأیید فنی و ثبت محلی توسط مالک مجاز شده است.
- **نسخه پایه قبلی (Git Tag):** `01.00.00` (`70eb82723f72d8b37a383b68ea90a044a96fe957`)
- **نسخه محلی UI Foundation:** `01.01.00-foundation.1` مطابق [CHANGELOG.md](../CHANGELOG.md).
- **Worktree فعال:** `C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity`
- **Branch فعال:** `antigravity/ui` (محلی؛ هنوز روی `origin` نیست)
- **مرجع طراحی و استاندارد کامپوننت‌ها:** [Fluid Luxury v1](DESIGN_SYSTEM.md)
- **نقشه و محدوده اجرایی مصوب:** [ROADMAP](ROADMAP.md)، تصمیم D-25 در [DECISIONS](DECISIONS.md). مرحله بعد پس از ثبت Foundation، بومی‌سازی و تنظیمات پایه ایران است.

---

## 1. محیط ERPNext v15 لوکال (شواهد قبلی؛ در Phase 01 دوباره بررسی نشد)

- **پشته اجرا:** Windows + WSL2 (`docker-desktop` Running) + Docker Desktop (`C:\Program Files\Docker\Docker\resources\bin\docker.exe`)
- **URL محلی ERPNext:** `http://farzam.localhost:8080`
- **نسخه‌های واقعی داخل `farzam-local-backend-1`:** `erpnext 15.129.3` · `frappe 15.132.1` · `mariadb 10.11` (healthy) · `redis 7-alpine` (دو نمونه `cache` / `queue`)
- **کانتینرهای فعال (9 سرویس):** `frontend`, `backend`, `websocket`, `queue-short`, `queue-long`, `scheduler`, `redis-cache`, `redis-queue`, `db`
- **وضعیت اپ اختصاصی `farzam_erp`:** هنوز ایجاد نشده (`apps/` و `sites/apps.txt` فقط `erpnext` و `frappe`).
- محیط محلی ایمیج رسمی ERPNext را مستقیم اجرا می‌کند. زیرساخت دموی تک‌کانتینری از مخزن کنار گذاشته شد.

## 2. ساختار Git و Worktreeها

| Worktree | Branch | Commit | وضعیت |
|---|---|---|---|
| `C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity` | `antigravity/ui` | `70eb827` | تغییرات ردیابی‌شدهٔ قبلی Phase 01 و فایل‌های ثبت‌نشده در `frontend/`، `docs/` و `scripts/` |
| `C:\Users\PC-01\Documents\ChatGPT\farzamerpnext` | `dev/local` | `70eb827` | فضای کاری Codex (دست‌نخورده) |

- **مخزن GitHub:** `https://github.com/trehsan1-creator/farzamnexterp` — **توجه امنیتی/لایسنس:** در بررسی `gh repo view` وضعیت مخزن **`PUBLIC` (`isPrivate: false`)** تأیید شد.
- **وضعیت `AGENTS.md`:** مطابق تصمیم Local-only به‌روزرسانی شد.

## 3. وضعیت محیط مستقل UI (`frontend/`)

- **پشته فنی:** `Vue 3.5.48` + `@nuxt/ui 4.13.3` (`reka-ui 2.11.0`) + `Vite 8.4.5` + `Tailwind CSS 4.3.5` + `@internationalized/date 3.12.4` + `@unhead/vue 3.5.5` + `@vueuse/core 14.4.0` + `@iconify-json/lucide 1.2.169` (`devDependencies`, `341` بسته در `package-lock.json`) + `TypeScript 6.0.3` + `vue-tsc 3.4.4`
- **استقلال از اینترنت و CDN:** آیکون‌های Lucide از بسته محلی `@iconify-json/lucide` (`icon.clientBundle.scan: true` + `icons: ['i-lucide-type']`) و فونت `Peyda` به‌صورت Self-hosted بارگذاری می‌شوند؛ در اسکریپت `verify:foundation` **`externalRequests: []`** تأیید شد. `index.html` و `src/` هیچ URL خارجی/CDN ندارند.
- **URL اجرای محلی (Vite dev server):** `http://127.0.0.1:5173/`
- **وضعیت فعلی `frontend/` (Fluid Luxury v1):**
  - مسیر **`/` (`Design Playground`)** مرجع زندهٔ توکن‌ها، کامپوننت‌های Nuxt UI، تقویم و نمونهٔ داده است.
  - مسیر **`/login`** از قاب ورود Fluid Luxury استفاده می‌کند و جریان ورود و خطاهای فارسی را حفظ کرده است. کنترل بازیابی فقط راهنمای مراجعه به مدیر سامانه را باز می‌کند.
  - مسیر **`/app`** از `FarzamAppShell` با سایدبار جمع‌شونده، نوار و کشوی موبایل، جستجوی سریع و اقدامات نشست استفاده می‌کند. ماژول‌های blueprint همچنان خارج از صفحات فعال‌اند.
  - **لایه مشترک API و راهکار پایدار CSRF (سه‌لایه، تأییدشده از کد Frappe `v15.132.1`):**
    1. *فعلی:* دریافت توکن از `/__frappe/app` (مناسب `Administrator` و همه `System User`های غیرادمین؛ تولید و commit خودکار توکن)، همراه fallback امن روی `/__frappe/me` هنگام `403` (برای `Website User` دارای توکن فعال؛ منبع: `templates/base.html:110` و `base_template_page.py:18-23`).
    2. *پایدار پیشنهادی در فاز `farzam_erp`:* یک endpoint سبک `@frappe.whitelist()` (مثل `farzam_erp.api.session.get_context`) که `get_csrf_token()`، `user_type`، `full_name` و منوهای مجاز سرور را برای هر دو نوع کاربر برمی‌گرداند.
    3. *استقرار نهایی:* سرو هم‌مبدأ SPA و Frappe پشت Reverse Proxy با `ignore_csrf: false` و کوکی `HttpOnly` / `SameSite=Lax`.
  - **اسکریپت تست تکرارپذیر:** `frontend/scripts/verify-foundation.mjs` (`npm run verify:foundation`).
  - معیار بازآزمایی تحویل `node scripts/check.mjs --full` است. نتیجهٔ اجرای نهایی در [HANDOFF](HANDOFF.md) ثبت می‌شود.
  - **مورد باز احراز هویت:** تست واقعی مرورگر با حساب غیرادمین (`System User` / `Website User`) هنوز انجام نشده است (هیچ کاربری بدون تأیید مالک ایجاد نشد).

## 4. وضعیت برند و فونت `Peyda`

- **۱۹ دارایی گرافیکی برند** بدون تغییر هندسه از `Atiwebsite2` در `frontend/public/brand/` موجودند (`logo/`, `elements/`, `3d/`, `favicon/`).
- **فونت `Peyda` (۷ فایل، مجوز استفاده توسط مالک تأیید شده):** به‌صورت Self-hosted در `frontend/public/brand/fonts/` استخراج و با `@font-face` (`font-display: swap`) تعریف شده است. وزن‌های `400`, `500`, `600`, `700` در تست Playwright با وضعیت `loaded` تأیید شدند.
- **حفاظت انتشار در GitHub:** به‌دلیل `PUBLIC` بودن مخزن `farzamnexterp`، مسیر `public/brand/fonts/*.woff` و `*.woff2` در `frontend/.gitignore` مستثنی شده‌اند تا فایل‌های تجاری فونت در GitHub عمومی منتشر نشوند.
- مبنای اجرایی کنونی **Fluid Luxury v1** است. Petrol Hybrid مبنای اولیهٔ تاریخی است.
- ثبت Git و انتشار نسخه پیشنهادی `01.01.00-foundation.1` به تأیید جداگانه نیاز دارند. خروجی محلی `frontend/dist/` ممکن است فونت تجاری را همراه داشته باشد و خارج از بستهٔ قابل انتشار عمومی است. فونت باید طبق مجوز از مسیر خصوصی تأمین شود. آزمون دستگاه فیزیکی و حساب واقعی غیرادمین همچنان باز است.
