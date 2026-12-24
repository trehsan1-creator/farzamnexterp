# Tasks Tracker — Farzam Next ERP (Antigravity Worktree)

- **آخرین به‌روزرسانی:** `2026-12-23T19:16:58Z`
- **Branch / Worktree:** `antigravity/ui` (`C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity`)

---

## انجام‌شده (Done)

- [x] **T-01** — مأموریت صفر: Audit مخزن، Git، Docker محلی (`erpnext 15.129.3`, `frappe 15.132.1`, `mariadb 10.11`, `redis 7-alpine`) و تطبیق ماژول‌های فرزام.
- [x] **T-02** — تحقیق و مقایسه کتابخانه‌های UI (Frappe Desk، Frappe UI، shadcn-vue، PrimeVue v4، Nuxt UI v4 و React track).
- [x] **T-03** — بررسی Read-Only ریپوی `Atiwebsite2` (`DESIGN.md`, `src/index.css`, `package.json`, `BrandLogo.tsx`, `BrandWedgeIcon.tsx`, `FarzamGlass3DLogo.tsx`, `BrandLoader.tsx`, `admin/ui.tsx`, `admin/Login.tsx`, `lib/icons.tsx`, `public/assets/`, `public/fonts/`).
- [x] **T-04** — استخراج ۱۹ دارایی رسمی برند بدون تغییر هندسه به `prototypes/ui-nuxt/public/brand/` + اعتبارسنجی XML (`15/15` سالم) + عدم کپی فونت تجاری `Peyda` و کد React.
- [x] **T-05** — تهیه `prototypes/ui-nuxt/docs/BRAND_ASSET_INVENTORY.md` و پیش‌نمایش بصری آفلاین `prototypes/ui-nuxt/docs/brand-preview.html`.
- [x] **T-06** — ایجاد نسخه اولیه مستندات Handoff دائمی (`PROJECT_STATE.md`, `HANDOFF.md`, `DECISIONS.md`, `TASKS.md`, `MULTI_AGENT_PROTOCOL.md`).

## جاری (In Progress)

- Foundation از نظر فنی توسط مالک تأیید شده است. مرحله ۰ برای ثبت محلی `01.01.00-foundation.1` مجاز شده است. مرحله بعد، بومی‌سازی و تنظیمات پایه ایران طبق [ROADMAP](ROADMAP.md) است.

## تکمیل‌شده در این گام (Added to Done)

- [x] **T-07** — اسکفولد محیط ایزوله `Vue 3 + Nuxt UI v4 + Vite + Tailwind CSS v4` داخل `prototypes/ui-nuxt/` (بدون طراحی صفحات کسب‌وکار).
- [x] **T-08** — نصب ۲۹۸ پکیج با `npm` و ثبت نسخه‌های دقیق از `package-lock.json`.
- [x] **T-09** — اجرای موفق `npm run typecheck` (`exit 0` پس از اصلاح `shallowRef`)، `npm run build` (`exit 0`, `1.13s`) و تأیید واقعی `fa_ir` و `PersianCalendar` (`1405-10-02` / `۲ دی ۱۴۰۵` ↔ `2026-12-23`).
- [x] **T-09b** — استخراج Self-hosted هفت فایل فونت `Peyda` (با تأیید مالک + `.gitignore` برای محافظت در مخزن `PUBLIC`) و تعریف `@font-face` (`font-display: swap`).
- [x] **T-09c** — ایجاد `docs/DESIGN_SYSTEM.md` (فلسفه **Premium Minimal Enterprise UI**) و ارجاع در مستندات مشترک.
- [x] **T-09d** — تست بصری و تعاملی با Playwright محلی روی `http://127.0.0.1:5173/` در ۵ ویوپورت (`1920×1080` تا `360×800`)، بررسی RTL، `UCalendar` round-trip (`۱۵ دی ۱۴۰۵ ↔ 2027-01-05`)، `USelect`، `UDropdownMenu`، `UCommandPalette`، `UDrawer`، بارگذاری فونت `Peyda` و دارایی‌های برند (۰ خطای Console/Overflow).
- [x] **T-09e** — بررسی آماده انتقال به Codex (بررسی `git status`، استثناهای `.gitignore` و تهیه دستورالعمل انتقال امن).
- [x] **T-09f** — توسعه `Design Playground` تعاملی بر پایه جهت‌گیری اولیه **`Option B — Petrol Hybrid`** (۶ بخش، Dark/Light Mode، `Peyda`، کامپوننت‌های رسمی Nuxt UI v4، Mobile-first) و تست واقعی Playwright در ۵ ویوپورت.
- [x] **T-10** — تأیید `Design Playground` و مبنای **`Option B — Petrol Hybrid`** (`D-17`) + اعمال اصلاحات فنی (کنتراست `warning`، تمایز `Primary`/`Neutral`، تراز `UAlert`، ارقام فارسی `UCalendar`، route lazy-loading).
- [x] **T-11a** — ساخت کامپوننت‌های مشترک کتابخانه داخلی فرزام (`useFarzamTheme`, `FarzamBrandLockup`, `FarzamColorModeButton`) و پیاده‌سازی/تست اولین صفحه محصول **`Login` (`/login`)** صرفاً در لایه UI.

## باقی‌مانده (Backlog — نیازمند تأیید مالک یا مأموریت بعد)

- [x] **T-12a** — اتصال واقعی `/login`، صفحه محافظت‌شده `/app` و Route Guardها به ERPNext v15 (پروکسی هم‌مبدأ Vite، `frappeClient.ts`، `authService.ts`، `useAuth.ts`، CSRF در حافظه فرار) و اجرای تست‌های زنده غیرمحرمانه (`ping`، `403` مهمان، `401` رمز اشتباه، redirect `/app`، بررسی `localStorage` و ۵ ویوپورت).
- [x] **T-12b** — **تست تعاملی توسط مالک محصول (`D-19`):** ورود موفق واقعی، Refresh پس از ورود، بررسی مجدد نشست و خروج واقعی تأیید شدند. *(تست مرورگر با حساب غیرادمین همچنان باز است — ر.ک. `T-14`.)*
- [x] **T-12c** — **پیاده‌سازی و تست `Farzam Application Shell`:** ساخت `src/config/navigation.ts`، `FarzamUserMenu.vue`، `FarzamAppShell.vue`، ادغام در `/app`، مستندسازی زنده در `Design Playground`، رفع باگ کنتراست کشوی موبایل (`UDrawer` Light/Dark)، رفع آواتار ریل جمع‌شده (`nav-icon`)، تراز راست نام/ایمیل کاربر و ارقام فارسی (`۱۳`)، همراه با `typecheck`، `build` (`1.13s`, `911 modules`) و Playwright در **۸ عرض** (`320` تا `1920`).
- [x] **T-14** — تأیید رسمی `FarzamAppShell` توسط مالک محصول (`D-20`).
- [x] **T-13** — نصب محلی `@iconify-json/lucide` (`1.2.169`) + پیکربندی `icon.clientBundle` (`scan: true` + `icons: ['i-lucide-type']`) و اثبات `externalRequests: []`.
- [x] **T-15** — **تثبیت زیرساخت UI (`01.01.00-foundation.1` پیشنهادی):** تقویت استاندارد توسعه آزاد و کنترل‌شده کامپوننت‌ها در `DESIGN_SYSTEM.md` و `MULTI_AGENT_PROTOCOL.md`، ممیزی وابستگی‌ها، ساخت `FarzamTechId.vue` برای `IMEI`/`ICCID`، رفع بک‌تیک تیتر `Peyda` و رنگ `Warning` `#92400E`، افزودن fallback امن `/__frappe/me` برای `Website User`، ساخت اسکریپت تکرارپذیر `scripts/verify-foundation.mjs` (`EXIT 0`)، تهیه تاریخچهٔ UI در `docs/CHANGELOG.md` (اکنون در [CHANGELOG.md](../CHANGELOG.md))، به‌روزرسانی `prototypes/ui-nuxt/README.md` و تفکیک فایل‌های قابل انتقال به Git.
- [ ] **T-16** — تست واقعی مرورگر با حساب غیر Administrator (`System User` / `Website User`) در صورت ایجاد کاربر آزمایشی توسط مالک.
- [ ] **T-11b** — تعریف جزئیات صفحات عملیاتی مطابق ترتیب مصوب [ROADMAP](ROADMAP.md).

- [ ] **T-17** — در صورت تصمیم به فعال‌سازی 2FA، جریان ورود Frontend برای پاسخ مرحلهٔ تأیید و ارسال OTP توسعه و با حساب آزمایشی بررسی شود. تنظیم سراسری 2FA در بررسی خواندنی محیط محلی غیرفعال بود.
- [x] **T-18** — تثبیت و تأیید فنی Design Foundation توسط مالک. ثبت Git در مرحله ۰ نقشه اجرایی باقی است.

## مسدودشده / خارج از محدوده Antigravity (Blocked / Codex Scope)

- [!] **B-01** — باینری Peyda و خروجی ساخت محلی حاوی آن از انتشار عمومی مستثنی‌اند. تأمین خصوصی فونت طبق مجوز مالک جدا از انتشار سورس انجام می‌شود.
- [!] **B-02** — ایجاد اسکلت اپ اختصاصی `farzam_erp` و بررسی مسیر ادغام با `compose.local.yaml` و اسکریپت‌های Docker مشترک (مأموریت زیرساخت / Codex).
- [x] **B-03** — به‌روزرسانی `AGENTS.md` برای جهت‌گیری Local-only در Phase 01.
- [!] **B-04** — ساب‌ایجنت `browser` (`flash`) به دلیل خطای محدودیت منطقه‌ای API در دسترس نیست (جایگزین آینده: Playwright محلی با تأیید مالک).
- [!] **B-05** — تعریف اسکیمای نهایی DocTypeهای `اشتراک عمده`، `تجهیزات ردیابی` و `سیم‌کارت` (مسئولیت بک‌اند / Codex + تأیید مالک).

- [x] **Foundation audit** — یکپارچه‌سازی تفسیر نشست، مهلت خواندن پاسخ، اعتبار زمانی Route Guard، پیام نشست نامشخص و مسیر قابل‌حمل Playwright تکمیل و کنترل کامل موفق شد.
- [ ] **پیش از توسعه تجاری** — مجوزهای واقعی حساب غیرادمین، دریافت CSRF حساب Website User و رفتار نشست بین تب‌ها با حساب آزمایشی بررسی شوند.
