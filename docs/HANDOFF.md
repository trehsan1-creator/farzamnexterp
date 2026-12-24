# Bidirectional Agent Handoff — Farzam Next ERP

**وضعیت فعلی همکاری و اولویت بعدی** — مالک Foundation را از نظر فنی تأیید کرد و [نقشه اجرایی محلی](ROADMAP.md) را تصویب کرد. مالک ثبت محلی نسخه `01.01.00-foundation.1` را در دو Commit و Tag مجاز کرده است. مرحله بعد بومی‌سازی و تنظیمات پایه ایران است.

## Phase 01 — Local-only cleanup

- مالک توقف ویرایش Antigravity را تأیید کرد؛ Codex موقتاً مسئول سامان‌دهی فنی است.
- پیکربندی، مستند و CI اختصاصی استقرار قبلی حذف شد. Dockerfile، `deployment/` و `compose.local.yaml` حفظ شدند؛ ایمیج Dockerfile از منبع رسمی استفاده می‌کند.
- محیط در حال اجرا، دیتابیس، volumeها، سرور توسعه و فایل‌های Antigravity دست‌نخورده‌اند. تست اجرای مجدد انجام نشد.
- شاخه `antigravity/ui` روی `70eb827` است؛ `docs/` و `prototypes/` همچنان untracked هستند. تغییرات Phase 01 نیز commit نشده‌اند.
- ادغام آیندهٔ farzam_erp در مأموریتی جداگانه بررسی می‌شود. آزمایش واقعی حساب غیرادمین باز است.
- اطلاعات زیر گزارش تاریخی پیش از Phase 01 است و وضعیت جاری مسئولیت و Git را نشان نمی‌دهد.

---

> مستقل از تاریخچه گفتگو. هر ایجنت (Codex ↔ Antigravity) پیش از شروع کار و پس از هر گام مهم این سند را به‌روزرسانی می‌کند. هیچ رمز، Token، API Key یا محتوای `.env` ثبت نشود.

- **ایجنت فعال:** **Codex (واگذاری موقت توسط مالک از Antigravity → Codex برای سامان‌دهی فنی و ساختاری)**
- **زمان آخرین به‌روزرسانی:** `2026-12-23T15:57:00+03:30`
- **وضعیت انتقال:** `HANDED_OFF_TO_CODEX` *(تمام عملیات ویرایشی Antigravity متوقف شد؛ هیچ عملیات معلقی وجود ندارد؛ Docker، ERPNext و Vite روشن نگه داشته شده‌اند)*
- **آخرین وضعیت سرویس‌های زنده در لحظه واگذاری:**
  - **Vite dev server (`task-263`):** فعال روی `http://127.0.0.1:5173/` (`HTTP 200`)
  - **ERPNext v15 Proxy (`/api/method/ping`):** فعال (`HTTP 200`)
  - **Docker (`farzam-local-*`):** تمام `9` کانتینر `Up` (`farzam-local-db-1` healthy)
- **هدف آخرین مأموریت تکمیل‌شده Antigravity:** تثبیت زیرساخت UI (`01.01.00-foundation.1` پیشنهادی در [CHANGELOG.md](../CHANGELOG.md)) — نصب محلی `@iconify-json/lucide` (`1.2.169`)، تأیید `externalRequests: []`، ساخت `FarzamTechId.vue`، افزودن fallback امن `/__frappe/me` برای `Website User`، ساخت اسکریپت تکرارپذیر `scripts/verify-foundation.mjs` (`EXIT 0`)، رفع موارد بصری/RTL و تفکیک `57` فایل قابل انتقال به Git.

---

## وضعیت Git و Worktree

- **Worktree:** `C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity`
- **Branch:** `antigravity/ui` (محلی، بدون Push)
- **Base Commit:** `70eb82723f72d8b37a383b68ea90a044a96fe957` (`tag: v01.00.00`)
- **وضعیت مخزن GitHub (`farzamnexterp`):** `PUBLIC` (`isPrivate: false`)
- **تغییرات ثبت‌نشده:** فقط `docs/` و `prototypes/` (بدون هیچ تغییر در فایل‌های ریشه، `AGENTS.md`، Docker، DB یا `farzamerpnext`).

## تفکیک دقیق فایل‌ها (قابل انتقال به Git در برابر مستثنی‌شده‌ها)

### الف) فایل‌های قابل انتقال به Git (`57` فایل متنی/SVG/وب — بدون رمز، بدون فونت تجاری و بدون فایل‌های تولیدشده)
- **مستندات (`docs/` — `7` فایل):** `PROJECT_STATE.md`، `HANDOFF.md`، `DECISIONS.md`، `TASKS.md`، `MULTI_AGENT_PROTOCOL.md`، `DESIGN_SYSTEM.md`، `CHANGELOG.md` *(جدید)*
- **پیکربندی و اسکریپت پروژه (`frontend/`):** `.gitignore`، `README.md`، `package.json`، `package-lock.json`، `vite.config.ts`، `tsconfig.json`، `tsconfig.app.json`، `tsconfig.node.json`، `index.html`، `scripts/verify-foundation.mjs` *(جدید)*
- **کد منبع (`frontend/src/`):** `vite-env.d.ts`، `assets/css/main.css`، `main.ts`، `App.vue`، `config/navigation.ts`، `services/frappeClient.ts`، `services/authService.ts`، `composables/useFarzamTheme.ts`، `composables/useAuth.ts`، `components/farzam/FarzamBrandLockup.vue`، `components/farzam/FarzamColorModeButton.vue`، `components/farzam/FarzamUserMenu.vue`، `components/farzam/FarzamAppShell.vue`، `components/farzam/FarzamTechId.vue` *(جدید)*، `data/playground.ts`، `pages/index.vue`، `pages/login.vue`، `pages/app.vue`
- **دارایی‌های گرافیکی برند (`frontend/public/brand/` — ۱۹ دارایی + `README.md`)** و **فهرست برند (`frontend/docs/`):** `BRAND_ASSET_INVENTORY.md`، `brand-preview.html`

### ب) فایل‌های مستثنی‌شده (توسط `.gitignore` محافظت‌شده — نباید وارد Git عمومی شوند)
- **فونت‌های تجاری `Peyda` (۷ فایل):** `frontend/public/brand/fonts/*.woff` و `*.woff2` *(مجوز استفاده برای ERP توسط مالک تأیید شده، اما به‌دلیل `PUBLIC` بودن `farzamnexterp` نباید در مخزن عمومی commit شوند)*
- **فایل‌های تولیدشده و وابستگی‌ها:** `node_modules/`، `dist/`، `auto-imports.d.ts`، `components.d.ts`، `test-artifacts/` (خروجی اسکرین‌شات‌های `verify:foundation`)
- **اسکرین‌شات‌های آرتیفکت گفتگو:** خارج از مخزن نگهداری شده‌اند
- **اطلاعات محرمانه:** هیچ فایل `.env`، رمز عبور، `sid`، توکن CSRF یا API Key در `docs/` یا `frontend/` وجود ندارد.

## وابستگی‌ها و نسخه‌های دقیق (`package-lock.json` — `341` بسته)

- `Node.js v24.12.0` · `npm 11.6.2` · `Playwright` محلی از قبل نصب است (`C:\Users\PC-01\node_modules\playwright`) — هیچ پکیج تستی جدیدی اضافه نشد.
- `dependencies`: `@nuxt/ui: 4.13.3` (`reka-ui: 2.11.0`) · `vue: 3.5.48` · `vue-router: 5.7.6` · `tailwindcss: 4.3.5` · `@internationalized/date: 3.12.4` · `@unhead/vue: 3.5.5` *(مورد استفاده در `main.ts` و `App.vue` برای `theme-color` داینامیک)* · `@vueuse/core: 14.4.0`
- `devDependencies`: `@iconify-json/lucide: 1.2.169` *(جدید — باندل آفلاین)* · `@vitejs/plugin-vue: 6.1.2` · `vite: 8.4.5` · `typescript: 6.0.3` · `vue-tsc: 3.4.4`
- **ممیزی وابستگی‌های غیرضروری:** هیچ وابستگی بلااستفاده یا CDN خارجی وجود ندارد (`src/` و `index.html` صفر URL خارجی دارند).

## دستورات اجرا و تست قابل تکرار

```powershell
Set-Location -LiteralPath "C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity\frontend"
npm install --no-audit --no-fund
npm run typecheck
npm run build
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
# در ترمینال دوم:
npm run verify:foundation
```

## نتایج واقعی تست‌ها (`2026-12-23` — پس از تثبیت زیرساخت)

| تست | نوع | نتیجه واقعی |
|---|---|---|
| `npm run typecheck` | محلی | `EXIT 0` |
| `npm run build` | محلی | `EXIT 0` (`1.16s`, `913 modules`، صفر هشدار >`500 kB`) · `index-BS7te7gv.js 285.78 kB (gzip 98.72 kB)` · `app-1YKMAEAE.js 47.50 kB (gzip 13.72 kB)` · `login-C1PUwSyx.js 15.41 kB (gzip 6.18 kB)` · `pages-BMHqHy6O.js 348.71 kB (gzip 79.45 kB)` |
| `npm run verify:foundation` (کل مجموعه) | ترکیبی | **`EXIT 0`** · `failures: []` · `pageErrors: []` |
| **درخواست‌های خارجی (آیکون/فونت/CDN)** | **واقعی (Playwright)** | **`externalRequests: []`** *(۱۰۰٪ آفلاین پس از افزودن `i-lucide-type`)* |
| ورود موفق، Refresh، بررسی نشست و خروج واقعی | **تأیید مالک (زنده)** | همه تأیید شدند (`D-19`) |
| `ping`، `get_logged_user` مهمان، `/app` redirect، `401` رمز اشتباه | **واقعی (زنده)** | `200` · `403` · `/login?redirect=/app` · پیام فارسی خطا |
| بررسی `localStorage` / `sessionStorage` | **واقعی (زنده)** | فقط `vueuse-color-scheme`, `farzam-playground-theme`, `vue-router:scroll` |
| قطع ارتباط ERPNext و انقضای نشست | شبیه‌سازی Playwright | بنر فارسی آفلاین · ریدایرکت به `/login?reason=expired&redirect=/app` |
| **فول‌بک CSRF کاربر `Website User` (`/__frappe/me`)** | شبیه‌سازی Playwright | `/__frappe/app` (`403`) → `/__frappe/me` → ارسال دقیق `X-Frappe-CSRF-Token` در `logout` |
| `Peyda`، `Brand SVGs`، `FarzamTechId` (`IMEI`/`ICCID`)، `UCalendar` | Playwright (زنده روی `/`) | `4` وزن تأییدشده (`400..700`) · `brokenImgs: []` · `dir="ltr"` + `textAlign: "right"` · `۱۵ دی ۱۴۰۵ ↔ 2027-01-05` · `hasLatinDayDigits: false` |
| ۸ ویوپورت `/app` (`320`, `360`, `390`, `430`, `768`, `1024`, `1440`, `1920`) | شبیه‌سازی نشست (Playwright) | همه `overflow: false` · سایدبار باز `248px` / جمع‌شده `68px` · کشوی موبایل Light (`rgb(16, 35, 51)`) و Dark (`rgb(7, 16, 24)`) · `Ctrl+K` ✅ |
| تست مرورگر واقعی با حساب غیرادمین (`System User` / `Website User`) | **باز / انجام‌نشده** | هیچ کاربر یا دسترسی جدیدی بدون تأیید مالک ایجاد نشد |

## یافته‌های بصری و فنی باز (برای رفع در فاز طراحی/زیرساخت)

1. *(اصلاح‌شده در App Shell)* کشوی موبایل (`UDrawer` پورتال‌شده از `UDashboardSidebar`) در حالت روشن پس‌زمینه سفید می‌گرفت؛ با انتقال کلاس‌های Petrol Navy به `:ui.content`، `:ui.overlay` و `[&_[data-slot=handle]]:!bg-white/25` در `FarzamAppShell.vue` و اصلاح `tone="nav-icon"` + `dir="auto"` + `text-right` در `FarzamUserMenu.vue` کاملاً رفع شد.
2. *(اصلاح‌شده)* کنتراست پایین `warning`، تمایز دو دکمه `Primary`/`Neutral Solid`، ارقام فارسی `UCalendar` و `۱۳` در badge صفحه `/app` اصلاح شدند.
3. *(اصلاح‌شده)* حجم `pages-*.js` از `594.78 kB` به `345.71 kB` (`gzip 78.69 kB`) رسید؛ هشدار باندل بالای `500 kB` صفر است.
4. *(اصلاح‌شده)* آیکون‌های Lucide اکنون از `@iconify-json/lucide` محلی (`icon.clientBundle.scan: true` + `icons: ['i-lucide-type']`) باندل می‌شوند (`externalRequests: []`).
5. **معماری دسترسی غیرادمین و CSRF پایدار (تأییدشده از کد `frappe v15.132.1`):**
   - `frappe.sessions.get_csrf_token()` **whitelisted نیست** (`@frappe.whitelist()` روی `get_boot_assets_json()` در خط `191` است، نه `get_csrf_token()` در خط `196`).
   - کاربران غیرادمین `System User` به `/__frappe/app` دسترسی دارند و `www/app.py` توکن را تولید و commit می‌کند.
   - کاربران `Website User` از `/__frappe/app` خطای `403` می‌گیرند؛ اکنون fallback امن به `/__frappe/me` (`templates/base.html:110` + `base_template_page.py:18-23`) فعال و تست شده است. *(اگر توکن قبلاً توسط Frappe تولید نشده باشد، `auth.py:91` مقایسه را تا زمان تولید رد می‌کند.)*
   - راهکار پایدار بلندمدت در فاز `farzam_erp`: یک endpoint سبک `@frappe.whitelist()` (مثلاً `farzam_erp.api.session.get_context`) برای تولید/بازگرداندن CSRF و `allowed_workspaces` برای همه انواع کاربر.
6. **اتصال واقعی مجوز منوها:** `filterNavByServerPermissions` در `src/config/navigation.ts` با سیاست `deny-by-default` آماده است؛ اتصال آن به `frappe.desk.desktop.get_workspace_sidebar_items` در فاز ماژول‌های عملیاتی انجام می‌شود.
7. **نکته `@internationalized/date` + Vue 3:** نگهداری `CalendarDate` باید با `shallowRef` باشد؛ و `toString()` همچنان رشته میلادی برمی‌گرداند.
8. **ریپوی `farzamnexterp` عمومی است:** قبل از هر push فونت‌های تجاری، یا مخزن Private شود یا فونت‌ها در build/deploy خصوصی تزریق شوند.

## تصمیمات قطعی و موارد باز

- رجوع کامل به [DECISIONS.md](DECISIONS.md) (`D-14` تا `D-20`)، [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)، [MULTI_AGENT_PROTOCOL.md](MULTI_AGENT_PROTOCOL.md) و [CHANGELOG.md](../CHANGELOG.md).
- هیچ صفحه عملیاتی تجاری (`CEO Dashboard`, `Customers`, `Sales`...) هنوز شروع نشده است.

## نقطه دقیق ادامه فعالیت

- **تحویل‌گیرنده فعلی (Codex):** پروژه موقتاً برای سامان‌دهی فنی و ساختاری واگذار شد. قبل از هر تغییر، `docs/` و وضعیت Git را در هر دو Worktree (`antigravity/ui` و `dev/local`) بررسی کنید. موارد آماده بررسی ساختاری: اسکلت `farzam_erp`، `compose.local.yaml`، هماهنگ‌سازی `AGENTS.md`، تصمیم درباره `PUBLIC` بودن `farzamnexterp` (فونت تجاری `Peyda`) و در صورت نیاز افزودن endpoint سبک `get_context` برای CSRF و `get_workspace_sidebar_items`.
- **Antigravity:** تمام عملیات ویرایشی متوقف شده و تا دستور جدید مالک هیچ مأموریتی اجرا نمی‌شود.

## اقداماتی که ایجنت بعدی نباید تکرار کند

- دارایی‌های برند را دوباره از `Atiwebsite2` استخراج نکنید (`public/brand/` تکمیل و اعتبارسنجی شده).
- مقایسه‌های React / shadcn-vue / PrimeVue / Frappe UI را تکرار نکنید.
- فونت‌های تجاری `Peyda` را در ریپوی عمومی GitHub commit/push نکنید.
- اسکرین‌شات‌ها یا `node_modules/` یا `dist/` را در Git قرار ندهید.

## محدودیت‌های امنیتی و عملیاتی

- هیچ Commit، Merge، Push، Tag، Release یا تغییر در `AGENTS.md`، `farzamerpnext`، `main`، Docker و DB بدون تأیید صریح مالک محصول مجاز نیست.
- نسخه رسمی پروژه همچنان `01.00.00` است.

## انتقال ساختاری رابط کاربری

پوشهٔ رابط کاربری از `prototypes/ui-nuxt/` به `frontend/` منتقل شد. فایل‌های اصلی، `package-lock.json` و هفت فونت Peyda تأیید شدند و فونت‌ها همچنان در Git نادیده گرفته می‌شوند. Vite برای انتقال متوقف شد. اجرای مجدد و تست کامل به مرحلهٔ بعد موکول شد.

**بررسی پس از انتقال:** Typecheck و Production Build از `frontend/` موفق بودند. Vite روی `127.0.0.1:5173` فعال ماند. مسیرهای `/` و `/login` پاسخ HTTP 200 دادند و `/api/method/ping` از طریق Vite Proxy پاسخ HTTP 200 با `pong` داد.

**پاک‌سازی دمو (D-22).** Dockerfile ریشه و چهار اسکریپت دمو از مخزن خارج شدند. نسخهٔ پیش از حذف با تطبیق SHA-256 در پوشهٔ محلی پشتیبان حفظ شد. فایل .dockerignore و پیکربندی اجرای محلی حفظ شدند.

**ادغام تاریخچهٔ تغییرات.** تاریخچهٔ UI و نسخهٔ رسمی 01.00.00 در [CHANGELOG.md](../CHANGELOG.md) یکپارچه شدند. 01.01.00-foundation.1 همچنان پیشنهادی و منتشرنشده است.

**بررسی انقضای نشست پس از خطای API.** کلاینت پس از خطای مجوز یا احراز هویت، نشست را با `get_logged_user` بررسی می‌کند. فقط پاسخ قطعی سرور باعث ابطال محلی می‌شود و خطای اصلی به فراخواننده برمی‌گردد. هفت بررسی Mock، Typecheck و Build موفق بودند. Login و Logout واقعی با حساب Administrator آزمایش نشدند. بررسی هم‌زمانی و چرخهٔ CSRF به مأموریت جداگانه واگذار شد.

**اصلاح نتیجهٔ Logout (D-23)** — خروج فقط با پاسخ معتبر Frappe یا تأیید پایان نشست پذیرفته می‌شود. بازیابی ناموفق CSRF، خطای مجوز و وضعیت نامعلوم موفقیت محسوب نمی‌شوند. هفت بررسی مأموریت ۱۷ در مخزن موجود نبودند و اکنون همراه با نه تست رگرسیون Logout قابل تکرارند. از پوشهٔ frontend فرمان `node --test scripts/auth-regression.test.mjs` را اجرا کنید. هر ۱۶ تست Mock، Typecheck و Build موفق بودند. نشست واقعی Administrator استفاده نشد و هم‌زمانی و چرخهٔ عمومی CSRF خارج از دامنه بودند.

**هم‌زمانی نشست** — Login و Logout به ترتیب درخواست اجرا می‌شوند. نتیجهٔ بررسی و رویداد انقضا فقط در نسل جاری نشست اعمال می‌شوند. هر ۲۰ تست Mock (۱۶ قبلی و ۴ جدید)، Typecheck و Build موفق بودند. اجرای مجدد از frontend با `node --test scripts/auth-regression.test.mjs` انجام می‌شود. نشست واقعی Administrator استفاده نشد و هم‌زمانی دریافت CSRF خارج از دامنه بود.

**چرخهٔ CSRF** — توکن فقط در حافظه و برای نسل جاری نشست نگه داشته می‌شود. پاک‌سازی و تغییر نسل، درخواست قبلی را لغو می‌کنند و پاسخ دیررس کنار گذاشته می‌شود. درخواست‌های هم‌زمان از یک دریافت مشترک استفاده می‌کنند و درخواست نوشتنی نیازمند CSRF بدون توکن معتبر ارسال نمی‌شود. هر ۲۸ تست Mock (۲۰ قبلی و ۸ جدید)، Typecheck و Build موفق بودند. اجرای مجدد از frontend با `node --test scripts/auth-regression.test.mjs` انجام می‌شود. Login، Logout و fallback کاربر وب با Mock بررسی شدند. نشست واقعی Administrator استفاده نشد.

**وضعیت نشست و محافظ مسیر** — نشست معتبر، مهمان و نامشخص از هم متمایزند. اختلال شبکه هویت قبلی را پاک نمی‌کند و ورود به مسیر محافظت‌شده تا تأیید نشست متوقف می‌ماند. تلاش مجدد برای ورود به مسیر یا بررسی دستی، نشست را دوباره می‌سنجد. مسیرهای عمومی بدون بررسی نشست باز می‌شوند. هر ۳۲ تست (۲۸ قبلی و ۴ جدید)، Typecheck و Build موفق بودند. فرمان اجرا از frontend برابر `node --test scripts/auth-regression.test.mjs` است. تست‌ها از پاسخ Mock و Vue Router با تاریخچهٔ حافظه استفاده کردند و نشست واقعی Administrator استفاده نشد.

**پیام خطای ورود و API** — پیام نام کاربری یا رمز عبور نادرست فقط برای رد اعتبارنامه در Login ارائه می‌شود. خطاهای عمومی احراز هویت، مجوز، شبکه و سرور پیام فارسی دارند و وضعیت HTTP، نوع خطا و شناسهٔ استثنا حفظ می‌شوند. هر ۳۸ تست Mock (۳۲ قبلی و ۶ جدید)، Typecheck و Build موفق بودند. اجرای مجدد از frontend با `node --test scripts/auth-regression.test.mjs` است. نشست واقعی Administrator استفاده نشد.

**پاک‌سازی نشست و وضعیت CSRF** — چهار مسیر پاک‌سازی نشست از یک تابع مشترک استفاده می‌کنند. csrfReady از توکن واقعی در حافظه محاسبه می‌شود و با دریافت، تازه‌سازی یا پاک‌سازی آن به‌روز می‌ماند. هر ۴۳ تست Mock (۳۸ قبلی و ۵ جدید)، Typecheck و Build موفق بودند. اجرای مجدد از frontend با `node --test scripts/auth-regression.test.mjs` است. نشست واقعی Administrator استفاده نشد.

**نشان اتصال ERPNext** — Login و App وضعیت متصل، قطع یا نامشخص را از نتیجهٔ درخواست‌های موجود API به دست می‌آورند. این وضعیت از احراز هویت مستقل است و درخواست اضافه ندارد. هر ۴۶ تست Mock (۴۳ قبلی و ۳ جدید)، Typecheck و Build موفق بودند. اجرای مجدد از frontend با `node --test scripts/auth-regression.test.mjs` است. ظاهر در مرورگر به‌صورت جداگانه بررسی نشد.

**مقصدهای Navigation** — منو و Command Palette از نام مسیر استفاده می‌کنند و URL از تعریف Vue Router به دست می‌آید. مقصدهای واقعی، Route Guard، مسیر فعال و فیلتر مجوز با Vue Router در حافظه بررسی شدند. هر ۴۸ تست (۴۶ قبلی و ۲ جدید)، Typecheck و Build موفق بودند. فرمان اجرا از frontend برابر `node --test scripts/auth-regression.test.mjs` است. Command Palette در مرورگر به‌صورت جداگانه آزموده نشد.

**کنترل کیفیت مرکزی (D-23)** — `node scripts/check.mjs --quick` از مسیر frontend با مسیر نسبی به اسکریپت ریشه اجرا شد و هر چهار کنترل PASS و Exit 0 داشتند. `node scripts/check.mjs --full` از ریشه اجرا شد و هر نه کنترل PASS و Exit 0 داشتند، شامل Build، HTTP مسیرهای / و /login، پاسخ pong از Frappe و Foundation فقط‌خواندنی (۲۰٫۵۵ ثانیه). ۴۸ تست رگرسیون موجود و ۴ تست گزارش و Exit Code ابزار اجرا شدند. در Foundation ورود ناموفق و خروج شبیه‌سازی شدند و اسکرین‌شات ذخیره نشد.

**یکپارچه‌سازی بررسی نشست** — Login، Route Guard و تشخیص ابطال نشست از تفسیر مشترک `get_logged_user` در Frappe v15 استفاده می‌کنند. پاسخ مبهم وضعیت نشست را نامشخص نگه می‌دارد و درخواست اضافه‌ای ایجاد نمی‌شود. کنترل‌های Session Generation و CSRF حفظ شدند. `node scripts/check.mjs --quick` هر ۴ کنترل را با Exit 0 گذراند و مجموعه شامل ۵۴ تست رگرسیون، از جمله ۶ تست جدید، بود. تست‌های جدید با پاسخ Mock اجرا شدند.

**Timeout بدنهٔ پاسخ Frappe** — مهلت درخواست تا پایان خواندن و پردازش بدنه فعال می‌ماند. Timeout، خطای انتقال، Abort و پاسخ خطای HTTP پس از دریافت کامل بدنه متمایز هستند. مسیرهای Session Generation و CSRF و تعداد درخواست‌ها حفظ شدند. `node scripts/check.mjs --quick` هر ۴ کنترل را با Exit 0 گذراند و هر ۶۱ تست رگرسیون، شامل ۷ تست Mock جدید، موفق بودند.

**اعتبار زمانی بررسی نشست در Route Guard** — نتیجهٔ تأییدشدهٔ نشست تا ۶۰ ثانیه استفاده می‌شود تا جابه‌جایی‌های پی‌درپی درخواست اضافه نسازند و استفاده از نتیجهٔ قدیمی محدود بماند. پس از این بازه، اولین Navigation وابسته به نشست آن را بررسی می‌کند. بررسی‌های هم‌زمان در هر نسل نشست از یک درخواست مشترک استفاده می‌کنند و اختلال شبکه وضعیت را `unknown` نگه می‌دارد. مسیر باز در حالت بیکار بررسی دوره‌ای ندارد و مجوز هر درخواست همچنان در Frappe اعمال می‌شود. `node scripts/check.mjs --quick` هر ۴ کنترل را با Exit 0 گذراند و هر ۶۴ تست رگرسیون، شامل ۳ تست Mock جدید، موفق بودند.

**پیام نشست نامشخص و پیش‌نیاز Playwright** — مسیر محافظت‌شده در اختلال شبکه به Login با هشدار فارسی اختصاصی هدایت می‌شود. Playwright از مسیر صریح، شناسایی استاندارد Node یا Home سیستم پیدا می‌شود و نبود پیش‌نیاز با BLOCKED و Exit 2 گزارش می‌شود. Quick با Exit 0 و ۶۵ تست رگرسیون موفق شد. پیش‌نیاز Chromium و نمایش هشدار با قطع Mock درخواست API در مرورگر محلی نیز PASS شدند.

**کنترل نهایی Foundation** — Technical Foundation آماده ورود به Design Foundation است و مأموریت بعدی T-18 برای ممیزی UI و تثبیت Design System با تأیید مالک است. هر ۹ کنترل Full با Exit 0 موفق شدند. مدت کنترل‌ها به ترتیب ساختار ۰٫۰۰، Git ۰٫۰۴، Typecheck برابر ۳٫۸۱، رگرسیون ۰٫۴۹، Build برابر ۱٫۹۲، HTTP ریشه ۰٫۰۳، HTTP ورود ۰٫۰۰، Ping برابر ۰٫۰۲ و Foundation برابر ۲۰٫۲۳ ثانیه بود. مجموعه شامل ۶۵ تست رگرسیون و ۴ تست ابزار کنترل کیفیت بود. یافته‌های قطعی ممیزی اصلاح شدند. پیش از توسعه تجاری تست واقعی مجوز غیرادمین، CSRF حساب Website User و رفتار نشست بین تب‌ها باز است.

**T-18 — ممیزی بصری** — در Chromium با Playwright، Login، App Shell، ناوبری، جستجو و Playground در ۳۹۰×۸۴۴ و ۱۴۴۰×۹۰۰ با هر دو تم داخلی بررسی شدند. نشست و API شبیه‌سازی شدند. ۵۹ تصویر خارج مخزن در `%LOCALAPPDATA%\FarzamNextERP\visual-audit\T18-1798033206102` قرار دارند. پیشنهاد، حفظ و پالایش پوستهٔ Petrol Hybrid است. اولویت با مهار فوکوس کشوی موبایل، نام‌گذاری کنترل‌های آیکونی، کنتراست متن‌ها و حفظ شناسهٔ ردیف هنگام پیمایش جدول است. گام بعدی بررسی پیشنهادها با مالک برای تثبیت Design System v1 است.

**T-18 — فوکوس کشوی موبایل** — مشکل High شمارهٔ ۱ رفع شد. رویدادهای رسمی Drawer فوکوس را به محدودهٔ مودال Reka می‌برند و هنگام بستن به دکمهٔ بازکننده بازمی‌گردانند. تست رگرسیون مرورگری به `frontend/scripts/verify-foundation.mjs` اضافه شد. Quick و Foundation `--read-only` با Exit 0 موفق بودند. در Chromium با نشست Mock ایزوله، عرض ۳۹۰، RTL و هر دو تم، بازشدن لمسی شبیه‌سازی‌شده، چرخهٔ Tab و Shift+Tab و Escape بررسی شد. آزمون شامل دستگاه فیزیکی، صفحه‌خوان یا نشست واقعی نبود.

**T-18 — نام دسترس‌پذیر کنترل‌های آیکونی** — یافتهٔ High شمارهٔ ۲ اصلاح شد. لینک‌های Sidebar جمع‌شده و کنترل‌های ورود یا میز کار و جستجو در Navbar موبایل Playground نام فارسی دارند. تست رگرسیون Playwright در عرض‌های ۳۹۰ و ۱۴۴۰ و با نشست Mock برای App Shell به `verify-foundation.mjs` اضافه شد. Quick و Foundation `--read-only` با Exit 0 موفق شدند. آزمون نام‌ها بر اساس نقش و نام دسترس‌پذیر در Chromium بود و صفحه‌خوان واقعی بررسی نشد.

**T-18 — کنتراست متن‌ها و وضعیت‌ها** — یافته‌های ۳ و ۴ با توکن‌های مشترک Nuxt UI اصلاح شدند و متن وضعیت اتصال و CSRF به ۱۲ پیکسل رسید. نسبت‌های روشن/تاریک قبل و بعد در Chromium چنین بودند: اتصال فعال و CSRF، ۲٫۰۲/۷٫۶۵ ← ۶٫۰۹/۷٫۶۵، Placeholder و توضیح گزینه‌های Palette، ۲٫۵۶/۳٫۴۸ ← ۵٫۷۷/۵٫۴۹، خطای اعتبارسنجی، ۳٫۸۱/۵٫۷۴ ← ۶٫۴۷/۵٫۷۴. وضعیت هشدار در آزمون Mock جداگانه ۶٫۰۷/۸٫۲۰ بود. کنترل خودکار ۲۰ اندازه‌گیری در Foundation --read-only و Quick هر دو با Exit 0 موفق شدند. آزمون محدود به نمونه‌های مشخص Chromium و نشست Mock برای App Shell بود. قواعد در DESIGN_SYSTEM.md ثبت شدند.

**T-18 · Fluid Luxury ۰۱** — جهت هنری تأیید شده است. پنج مرجع 01، تم موجود و ضوابط بسته بررسی شدند. پیشنهاد توکن‌ها، نگاشت Nuxt UI، تعارض‌ها و انتخاب CSS/SVG در بخش ۲٫۷ [Design System](DESIGN_SYSTEM.md) منتظر تصویب مالک است. بسته در `../Farzam-Fluid-Luxury-Design-Pack/` نگهداری می‌شود. بازبینی از ریشه با `git diff --check` و `rg -n 'Fluid Luxury|2\.7' docs/DESIGN_SYSTEM.md docs/HANDOFF.md` انجام می‌شود. این مرحله مستنداتی است و آزمون رندر پس از پیاده‌سازی انجام خواهد شد.

**T-18 · Fluid Luxury ۰۲ — PASS** — توکن‌های مشترک در `frontend/src/assets/css/main.css` و نگاشت Nuxt UI 4 در `frontend/vite.config.ts` اجرا شدند. نمونهٔ محدود Playground منحنی CSS، سطوح Pearl/Ivory و Obsidian و دکمهٔ نارنجی مصوب را نشان می‌دهد. دستورهای بازآزمایی از ریشه `node scripts/check.mjs --quick` و `node frontend/scripts/verify-foundation.mjs --read-only` هر دو Exit 0 داشتند. Chromium در هر دو تم واقعی، ۸ عرض، RTL و کنتراست را تأیید کرد. کنتراست دکمه ۵٫۴۶، Hover برابر ۶٫۷۲ و فوکوس در روشن و تاریک ۱۵٫۵۶ و ۱۳٫۰۲ بود. مدت دکمه، منو و کشو ۱۵۰/۲۰۰/۲۸۰ms بود و در حالت کاهش حرکت هر سه صفر شدند. ۸ تصویر قبل و بعد در ۳۹۰ و ۱۴۴۰ و گزارش Foundation خارج مخزن در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/fluid-luxury-02-1798036369007` هستند. این نتیجه مربوط به تم مشترک و نمونهٔ Playground است. تطبیق کامل صفحه‌ها با تصاویر مرجع در مأموریت‌های صفحه انجام می‌شود. از مالک برای ادامه تأیید گرفته شود.

**T-18 · Fluid Luxury ۰۲.۱** — Technical PASS. Visual acceptance pending. پوستهٔ مشترک شناور دسکتاپ و موبایل، سلسله‌مراتب سطوح Pearl/Petrol و قوس CSS، کنترل‌های مشترک Playground و فیلتر وضعیت نمونه پیاده شدند. `node scripts/check.mjs --quick` و `node frontend/scripts/verify-foundation.mjs --read-only` هر دو Exit 0 داشتند. تست مرورگر فاصلهٔ سایدبار، حداقل ۴۴ پیکسل هدف لمس، Escape و بازگشت فوکوس، قرارگیری Sheet بالای نوار پایین، اعمال و پاک‌سازی فیلتر و کنتراست Badge را پوشش می‌دهد. تصاویر Chromium و مقایسه با پنج مرجع در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/fluid-luxury-02.1-1798036998828/visual-review.html` هستند. نشست App مصنوعی بود و safe area روی دستگاه فیزیکی آزموده نشد. نور و هندسهٔ قوس ساده‌تر از مرجع‌اند، فیلتر فقط وضعیت نمونه را پوشش می‌دهد و چیدمان اختصاصی Login به مرحلهٔ صفحه تعلق دارد. مأموریت ۰۳ در انتظار تأیید بصری مالک است.

**T-18 · Fluid Luxury ۰۲.۲ — Technical PASS / Visual Review PENDING** — فقط [نمای داده](http://127.0.0.1:5173/?view=data) و [آزمایشگاه بصری](http://127.0.0.1:5173/?view=lab) روی پوستهٔ Playground. تصمیم‌ها در [بخش ۲.۷](DESIGN_SYSTEM.md) و شواهد در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/fluid-luxury-02.2-1798038012874/review.html` هستند. در اندازهٔ مرجع، جدول و تقویم ۷۷۰ و ۳۷۷ پیکسل‌اند. نوار بالا و سایدبار شناورند، بازتاب منحنی پایین‌تر و رنگ اقدام تیره‌تر از مرجع است.

- از ریشه، `node scripts/check.mjs --quick` با ۶۹ تست، `npm --prefix frontend run build` و `node frontend/scripts/verify-foundation.mjs --read-only` به‌ترتیب در ۵٫۳۲، ۳٫۲۳ و ۲۸٫۳۴ ثانیه با Exit 0 اجرا شدند. Foundation بدون خطا و درخواست خارجی بود. هندسه، منو، بازگشت فوکوس، ایجاد و بازنشانی نمونه، سرریز و تمایز سطوح به کنترل دائمی اضافه شد.
- در Playwright با Chromium 149، Firefox 151 و WebKit 26.5، تعامل و RTL، کاهش حرکت و هشت عرض از ۳۲۰ تا ۱۴۴۰ بررسی شدند. Firefox و WebKit با اجازهٔ مالک در کش کاربر نصب شدند. کمینهٔ کنتراست متن در ۲۶ نمونهٔ Chromium برابر ۴٫۶۴ بود. شبیه‌سازی safe area با ۳۴ پیکسل، فاصلهٔ ۴۶ و هدف ۴۴ داد. در ۸۰ فریم تغییر واحد، میانه ۱۶٫۶ و صدک ۹۵ برابر ۱۷٫۷ میلی‌ثانیه بود. اعداد محلی‌اند. Safari واقعی، دستگاه فیزیکی، صفحه‌خوان و کارایی سخت‌افزار ضعیف بررسی نشدند. مرحلهٔ ۰۳ تا تأیید بصری مالک متوقف است.

**T-18 · Fluid Luxury — تثبیت ۰۱ | ممیزی پایان یافت، پیاده‌سازی متوقف است** — [گزارش و ترتیب اصلاحات](DESIGN_STABILIZATION.md) شامل مقایسه با پنج مرجع و ۱۶ رندر Chromium در ۱۴۴۰ و ۳۹۰، دو تم و نشست مصنوعی است. چهار ماه یا سال در ردیف هفت‌ستونی قرار می‌گیرند و اندازهٔ روز روی نام ماه اعمال می‌شود. ترتیب ماه و تبدیل ISO در سناریوی آزمون درست بود. در موبایل نوار پایین مرکز روز فوکوس‌دار را می‌پوشاند، با وجود فاصلهٔ کافی در انتهای صفحه. چند هدف لمس کوچک‌اند. پس از مجوز مالک، اول A و سپس C و B بررسی شوند. پذیرش بصری ۰۲.۲ و مجوز مرحلهٔ بعد باز است. شواهد در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/stabilization-01-1798047636195/` قرار دارند. کنترل پیش‌نیاز Foundation و بررسی فاصله‌های Git موفق بودند. مجموعه‌های شامل Auth خارج از محدوده بودند. فقط مستندات تغییر کردند.

**T-18 · Fluid Luxury — تثبیت ۰۲ | تقویم شمسی PASS** — مورد A در [گزارش تثبیت](DESIGN_STABILIZATION.md) رفع شد. `frontend/src/components/farzam/FzPersianCalendar.vue` شبکهٔ ۷ ستونی روز و ۴ ستونی ماه و سال را به تم UCalendar واگذار می‌کند. در `frontend/src/assets/css/materials.css` ابعاد روز به محتوای اسلات day محدود شده و خانه‌های ماه و سال از عرض ستون استفاده می‌کنند. مدل تاریخ و تبدیل ISO همان مسیر قبلی را دارند.

- `frontend/scripts/verify-foundation.mjs` رگرسیون چیدمان و اندازهٔ متن، ترتیب RTL، ارقام فارسی، انتخاب هر ۱۲ ماه، عبور دوطرفهٔ اسفند و فروردین، انتخاب سال و نگهداری ISO هنگام مرور و مقدار دقیق پس از انتخاب روز را پوشش می‌دهد.
- `node frontend/scripts/verify-foundation.mjs --calendar-only` قبل از اصلاح در هر شش حالت خطای ۷ ستون و سرریز نام ماه ثبت کرد. پس از اصلاح، هر شش حالت Chromium در عرض‌های ۳۲۰، ۳۹۰ و ۱۴۴۰ و دو تم با Exit 0 و بدون خطای صفحه موفق شدند. `node scripts/check.mjs --quick` نیز Exit 0 داشت. Bottom Navigation برای مأموریت بعدی باز است.

**T-18 · Fluid Luxury — تثبیت ۰۳ | عملکرد موبایل** — موارد هم‌پوشانی فوکوس و اهداف لمسی در [ممیزی](DESIGN_STABILIZATION.md) بررسی و اصلاح شدند. Playground و پنل داخلی App از ارتفاع اندازه‌گیری‌شدهٔ نوار، فاصلهٔ پایین آن و safe area برای فضای انتهایی و حریم اسکرول استفاده می‌کنند. در بازتولید ۳۹۰ پیکسل در هر دو تم، پایین روز دارای فوکوس در y≈405 و بالای نوار در y=774 بود. لایه‌های بازشده از طریق مدل، فوکوس را به فراخوان برمی‌گردانند. اندازهٔ کنترل‌های کوچک ممیزی در موبایل حداقل ۴۴×۴۴ شد.

- این مرحله فایل‌های `frontend/index.html`، `frontend/vite.config.ts`، `frontend/src/App.vue`، `frontend/src/assets/css/{main,materials}.css`، `frontend/src/composables/{useMobileViewport,useDialogFocusReturn}.ts`، `frontend/src/pages/{index,app,login}.vue`، `frontend/src/components/farzam/{FarzamAppShell,FarzamColorModeButton,FarzamUserMenu,FzPersianCalendar}.vue` و `frontend/scripts/verify-foundation.mjs` را تغییر داد.
- آزمون Chromium با `node frontend/scripts/verify-foundation.mjs --mobile-only` برای ۳۲۰، ۳۶۰، ۳۹۰، ۴۳۰، ۷۶۸ و ۱۴۴۰ و هر دو تم در ۱۲ حالت با Exit 0 موفق شد. شش حالت رگرسیون تقویم نیز موفق شدند و خطای صفحه ثبت نشد. این آزمون پوشش فوکوس، آخرین بخش قابل اسکرول، اهداف لمس، سرریز افقی، کشوها، Modal، بازگشت فوکوس و ماتریس تقویم را می‌سنجد. `node scripts/check.mjs --quick` موفق شد.
- در Login ارتفاع viewport در ۳۹۰ به ۳۴۰ کاهش داده شد تا دسترسی به فیلد رمز و دکمهٔ ورود سنجیده شود. در Chromium با Safe Area شبیه‌سازی‌شدهٔ ۳۴ پیکسل، بالای نوار از ۷۷۴ به ۷۴۰ و فضای انتهای Playground به ۱۱۲ پیکسل رسید. App با نشست مصنوعی باز شد. کیبورد واقعی، جابه‌جایی visual viewport روی گوشی، safe area بریدگی صفحه و رفتار لمس روی دستگاه فیزیکی تأیید نشده‌اند.
- شواهد تصویری در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/stabilization-03/` قرار دارند. تصاویر کنار هم برای نمای کلی، نمای داده، آزمایشگاه، ورود و میز کار در ۳۹۰ و ۱۴۴۰ و هر دو تم ذخیره شدند. فایل‌های `calendar-focus-390-*.png` بازتولید فوکوس روز را نشان می‌دهند.

**T-18 · Fluid Luxury — تثبیت ۰۴ | Design System v1** — قرارداد اجرایی در [DESIGN_SYSTEM](DESIGN_SYSTEM.md#27-قرارداد-fluid-luxury-برای-v1) به‌روز شد. توکن‌های دو تم در `frontend/src/assets/css/main.css` و نگاشت اسلات‌های Nuxt UI در `frontend/vite.config.ts` مشترک‌اند. `materials.css` هندسه و جلوه را از همان ورودی می‌گیرد. بوم Pearl/Obsidian و قوس SVG مشترک با نور موضعی در عرض صفحه کار می‌کنند. سطح داده مات است. شیشهٔ سبک نوارها و یک نمونهٔ Lab حفظ شد. پوشش بازشوها و حالت فعال ناوبری از قواعد مشترک می‌آیند. کلاس‌های موازی کارت، کنترل، Badge و شیشه، قوس CSS قدیمی و نمونهٔ شکست نور حذف شدند. سازهٔ ورود و پوسته حفظ شد و تم مشترک را مصرف می‌کند.

- فایل‌های اجرایی شامل CSS و Vite، `App.vue`، صفحه‌های `index.vue`، `login.vue` و `app.vue`، پوستهٔ `FarzamAppShell.vue`، نمونه‌های `FzVisualLab.vue`، `FzControlShelf.vue`، `FzFinancialTable.vue`، `FarzamTechId.vue` و `data/playground.ts` هستند. کنترل زمینهٔ مستقل، مات ماندن داده و حالت مات/شیشه‌ای در `frontend/scripts/verify-foundation.mjs` اضافه یا به‌روز شد.
- `node scripts/check.mjs --full` با Exit 0 موفق شد. ساخت تولیدی، مسیرهای محلی، ping و Foundation تأیید شدند. اجرای مستقیم `node frontend/scripts/verify-foundation.mjs --read-only` نیز بدون خطای صفحه و درخواست خارجی موفق شد. ۱۲ حالت پاسخ‌گویی شامل ۳۲۰، ۳۹۰ و ۱۴۴۰ و شش حالت تقویم در دو تم موفق شدند. پوشش آزمون شامل فوکوس و دسترسی موبایل، بازشوها، تغییر ماه و ISO و کاهش حرکت است. کنتراست فوری حلقهٔ فوکوس در روشن ۱۵٫۵۶ و در تاریک ۱۳٫۰۲ بود. دستگاه فیزیکی در این نوبت بررسی نشد.
- تصاویر Chromium بیرون مخزن در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/stabilization-04/` قرار دارند. فایل‌های `overview.jpg`، `data.jpg` و `visual-lab.jpg` هر دو تم را در ۳۹۰ و ۱۴۴۰ دارند. نمای داده یک قاب جدا برای تقویم موبایل دارد. نتیجه برای بازبینی بصری مالک آماده است.

**T-18 · Fluid Luxury — تثبیت ۰۵ | ورود، میز کار و Playground** — ورود با نسخهٔ روشن و تاریک مرجع تطبیق داده شد. قاب دسکتاپ و فرم موبایل، ترتیب لوگو تا وضعیت، جای فیلد و آیکون‌ها، دکمهٔ گرادیانی و انتخاب مستقیم تم از مرجع پیروی می‌کنند. هندسهٔ موج‌های ورود با SVG و توکن‌های v1 ساخته شد. قاب و نوار وضعیت دستگاه در نمونهٔ مرجع بخشی از رابط وب نیستند. لوگو پیوند بازگشت به مرجع طراحی را حفظ می‌کند. منطق نشست، اعتبارسنجی، رفع خطا و مسیرهای ورود همان مسیر قبلی را دارند.

- `login.vue`، `FzSignatureCurve.vue` و CSS پایه برای قاب ورود و موج‌های دو فرم‌فکتور تغییر کردند. `FarzamAppShell.vue` و `app.vue` از ظاهر ناوبری مشترک استفاده می‌کنند و توضیحات برنامه‌ریزی از میز کار برداشته شد. `index.vue`، `data/playground.ts` و `FzVisualLab.vue` نمونه‌های تکراری را ادغام کردند و مرجع زندهٔ فرم، بازخورد، تقویم و داده باقی است.
- `node scripts/check.mjs --full` با Exit 0 موفق شد. Foundation و ساخت تولیدی گذشتند و Playwright عرض‌های ۳۲۰، ۳۹۰ و ۱۴۴۰ را در هر دو تم پوشش داد. رگرسیون جایگاه ورود، انتخاب تم، نمایش رمز و رفت‌وبرگشت بازیابی به `frontend/scripts/verify-foundation.mjs` اضافه شد. کنترل‌های دسترسی موبایل، تقویم، اتصال، خطای ورود و خروج در مجموعهٔ موجود حفظ شده‌اند. بازبینی مرورگری از نشست مصنوعی برای App استفاده می‌کند و روی دستگاه فیزیکی انجام نشده است.
- تصاویر روشن و تاریک در عرض ۳۹۰ و ۱۴۴۰ در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/stabilization-05/` ذخیره شدند. `login.jpg`، `app.jpg` با نمای کشو، `playground.jpg`، `data.jpg` و `visual-lab.jpg` شواهد تصویری این مرحله‌اند.

**T-18 · Fluid Luxury — تثبیت ۰۶ | READY FOR OWNER APPROVAL** — نسخهٔ پیشنهادی `01.01.00-foundation.1` و نسخهٔ رسمی موجود `01.00.00` است. تغییر آمادهٔ بازبینی شامل تم و کامپوننت‌های مشترک Fluid Luxury v1، ورود، میز کار، Playground، کنترل‌های رگرسیون و اسناد تحویل است. ورودی سراسری `main.css` و نگاشت Nuxt UI در `frontend/vite.config.ts` نقطهٔ رجوع هستند. کنترل «راهنمای بازیابی رمز عبور» لحن اقدام مستقیم را حذف می‌کند و راهنمای مراجعه به مدیر سامانه را نشان می‌دهد. رفتار ورود و نشست تغییر نکرد.

- تطابق مصرف استایل‌ها و دارایی‌های اخیر با منبع و پیش‌نمایش مستند بررسی شد. موردی با بی‌استفاده‌بودن قطعی برای حذف پیدا نشد. دارایی‌های برند دارای پیش‌نمایش مستند حفظ شدند. تصمیم دربارهٔ انتشار دارایی‌های سه‌بعدی آرشیوی همچنان جداگانه با مالک است.
- فهرست فایل‌های تغییرکرده و ثبت‌نشدهٔ قابل‌افزودن به Git از نظر مسیرهای حساس، الگوهای رایج توکن و کلید، باینری فونت، تصاویر موقت و خروجی‌های آزمون بررسی شد. مورد مشکوکی در محدودهٔ بررسی دیده نشد. نمونه‌های کد برای بازآزمایی، دادهٔ مصنوعی دارند. `frontend/public/brand/fonts/`، `frontend/dist/` و `frontend/test-artifacts/` در Git مستثنی‌اند. بستهٔ ساخت محلی حاوی Peyda برای انتشار عمومی آماده نیست و فونت باید طبق مجوز از مسیر خصوصی جدا از سورس تأمین شود.
- `node scripts/check.mjs --full` و `git diff --check` با Exit 0 موفق شدند. آزمون مستقل راهنمای بازیابی در دو تم، بازگشت به فرم ورود و نبود درخواست POST را تأیید کرد.

- تغییرات زیرساختی قبلی و فایل‌های ثبت‌نشدهٔ درخت کاری هنوز برای بررسی دامنهٔ انتشار نزد مالک‌اند. آزمون دستگاه فیزیکی، ورود با حساب واقعی غیرادمین و انتخاب اولین صفحهٔ عملیاتی بازند. هیچ عملیات انتشار یا نسخه‌گذاری انجام نشد.

**مأموریت ۰۰.۰۳** — پیکربندی محلی Compose از ایمیج آماده استفاده می‌کند و ارجاعی به فایل‌های استقرار حذف‌شده ندارد. Commit زیرساخت `f813d0f` است. فایل‌های سه‌بعدی و فونت Peyda از Git مستثنی‌اند. نسخه Foundation در Commit پس از این رکورد ثبت می‌شود.
