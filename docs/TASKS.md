# Tasks Tracker — Farzam Next ERP (Antigravity Worktree)

مأموریت ۰۷.۰۱ ماژول فروش ساده‌شده (`/app/sales`، `/app/sales/new` و `/app/sales/:id`) را بر پایهٔ `Sales Invoice` استاندارد ERPNext v15 با `Update Stock`، انتخابگر سریال/IMEI، تخفیف، تفکیک وضعیت سند و تسویه، سوابق پرداخت/انبار/برگشت و اتصال متقابل به انبار پیاده و تأیید کرد. جزئیات در [HANDOFF](HANDOFF.md) آمده است.

- **آخرین به‌روزرسانی:** `2026-12-26`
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

- [x] **MISSION 14.01 — مرکز تنظیمات یکپارچه** · پیاده‌سازی `/app/settings` و `/app/settings/:section` با ۱۰ دسته، جستجوی فارسی، قفل ایمنی کاربران/آخرین مدیر، Allowlist پچ شرکت، تفکیک ترجیح شخصی از تنظیمات سازمان، وضعیت واقعی سیستم و پایان فاز ساخت اولیه پنل. جزئیات و جمع‌بندی کل ماژول‌ها در [HANDOFF](HANDOFF.md).
- [x] **MISSION 13.01 — داشبورد مدیریتی و مرکز گزارش‌ها** · پیاده‌سازی `/app` (داشبورد مدیریتی مجوزمحور + نمای دسترسی سریع برای کاربران محدود) و `/app/reports` (۲۹ گزارش در ۷ دسته)، نمودارهای خالص SVG/CSS (`FzTrendChart`, `FzBreakdownBars`)، خروجی Excel راست‌به‌چپ (`.xls` SpreadsheetML)، PDF آفلاین `WeasyPrint 70.0` (`print/farzam_report/`)، تست واحد و تطابق زنده با گزارش‌های ERPNext v15. جزئیات در [HANDOFF](HANDOFF.md).
- [ ] **MISSION 12.01 — پرسنل و حقوق و دستمزد (موارد باز مالک/حسابدار)** · زیرساخت HRMS `v15.64.14` و رابط ۵بخشی + فیش حقوقی PDF تکمیل شدند. تصمیمات باز: تغییر `account_type` حساب `Employee Advances - AFC` از `Payable` به `Receivable`، تعریف `Holiday List` ۱۴۰۵، و تأیید نرخ‌های قانونی حقوق ایران. جزئیات در [HANDOFF](HANDOFF.md).
- [ ] **MISSION 11.01 — قراردادهای فرزام** · تأیید رابط و فرایند توسط مالک پیش از ورود قرارداد واقعی. روش بازآزمایی در [HANDOFF](HANDOFF.md) ثبت شده است.
- [ ] **مجوز دارایی‌ها** · بررسی تفصیلی حق انتشار عمومی فونت Peyda و تعهدات GPL دادهٔ شهرها در Backlog باقی است. این ثبت تأیید حق انتشار عمومی نیست.
- [ ] **UX.04 — تصمیم استعلام شناسهٔ ملی** · تأیید پوشش وضعیت ثبتی و انتخاب دسترسی، پس از بررسی [HANDOFF](HANDOFF.md).
- [ ] **Mission 03.01 — تصمیم دربارهٔ schema تأمین‌کننده** · بررسی سه فیلد اختیاری هویتی پیشنهادی در [HANDOFF](HANDOFF.md).
- [ ] **امنیت — حفاظت از اطلاعات هویتی در لاگ خطای Frappe** · راهکار حذف داده‌های هویتی از بدنهٔ ثبت‌شده و Error Log را بررسی کنید و با دادهٔ مصنوعی و خطای کنترل‌شده تأیید کنید.

## تکمیل‌شده در این گام (Added to Done)

- [x] **Mission 10.01 — حسابداری فرزام (Farzam Accounting)** · ماژول ۵بخشی درون‌پنلی `/app/accounting` (`نمای مالی`, `هزینه‌ها`, `اسناد حسابداری`, `گزارش‌ها`, `تنظیمات مالی`) و پروندهٔ سند `/app/accounting/vouchers/:type/:id` مبتنی بر ERPNext v15؛ درخت سرفصل حساب‌ها، مدیریت سال مالی و ویزارد ۵مرحله‌ای بستن دوره (`Period Closing Voucher` پیش‌نویس)، قفل دوره (`Accounting Period`/`acc_frozen_upto`)، ثبت ساده هزینه، سند دستی متوازن، ۹+ گزارش استاندارد با خروجی Excel عددی و چاپ RTL و پنل `FzDocumentGlPanel` در فروش/خرید/خزانه‌داری. Quick، ۸/۸ تست تراکنشی Rollback واقعی و آزمون بصری پاس شدند. جزئیات و تصمیمات باز در [HANDOFF](HANDOFF.md).
- [x] **Mission 09.01 — خزانه‌داری فرزام (Farzam Treasury)** · فضای کاری درون‌پنلی `/app/treasury`، پرونده‌های `/app/treasury/accounts/:id` و `/app/treasury/payments/:id`، ۲۸ لوگوی واقعی آفلاین بانک‌های ایرانی (`FzBankLogo.vue`)، دریافت/پرداخت/انتقال داخلی/پیش‌پرداخت/تخصیص چندفاکتوری، مغایرت بانکی بومی درون‌پنل، مطالبات/بدهی‌ها، تقویم سررسید شمسی، تنظیمات خزانه‌داری، اتصال به فروش/خرید/مشتری/تأمین‌کننده و حذف لینک‌های خروجی به Frappe Desk. شواهد و طرح‌های منتظر تأیید مالک (مدل تنخواه و چرخه کامل چک صیادی) در [HANDOFF](HANDOFF.md).
- [x] **Mission 08.01 — فاکتور اختصاصی فرزام (Farzam Signature Invoice)** · قالب واحد آفلاین `print/farzam_signature_invoice/` با فونت اصلی `Peyda` خالص، WeasyPrint 70.0، مسیر مجوزمحور `/__farzam_invoice/:name`، `FzInvoicePreviewModal.vue`، جریان `ثبت فروش و صدور فاکتور` با حفظ فروش در خطای PDF، پیوست هوشمند تا ۵۰۰ سریال، واترمارک غیرقابل‌حذف پیش‌نویس/لغو، و اتصال به فهرست/پرونده فروش، مشتری و کالا. شواهد و شکاف‌های داده واقعی در [HANDOFF](HANDOFF.md).
- [x] **Mission 07.01 — فروش ساده‌شده** · فهرست `/app/sales` (بدون اسکرول افقی در دسکتاپ) و فرم/پروندهٔ `/app/sales/:id` مبتنی بر `Sales Invoice` و `Update Stock`؛ فروش ترکیبی ردیاب/لایسنس/خدمات؛ `FzSerialPickerModal` + `SerialBulkInput`؛ تخفیف ردیف/کل و کنترل الگوی تأییدشدهٔ ارزش افزوده؛ تفکیک وضعیت سند و تسویه؛ لینک پرداخت/انبار/برگشت/چاپ استاندارد و اتصال پروندهٔ سریال انبار به فروش. شواهد و یافتهٔ نبود الگوی ۱۰٪ فروش در [HANDOFF](HANDOFF.md).
- [x] **Mission 06.01 — مدیریت انبار و موجودی** · فضای کاری پنج‌بخشی `/app/inventory` (موجودی کالاها، سریال و IMEI، عملیات انبار، گردش کالا، مدیریت انبارها)، پروندهٔ `/app/inventory/items/:id`، بخش موجودی در پروندهٔ کالا، ورود گروهی سریال در خرید و عملیات انبار با `Serial No`/`Serial and Batch Bundle`، عملیات `Stock Entry`/`Stock Reconciliation`، گردش `Stock Ledger Entry` و مدیریت `Warehouse`. Quick/Full، تست‌های واحد انبار و خرید، مرورگر انبار/خرید/کالا و تراکنش Rollback واقعی ERPNext موفق؛ شواهد در [HANDOFF](HANDOFF.md).
- [x] **Mission 04.04 — تفکیک فرم کالا و خدمت** · تفکیک عنوان، برچسب‌ها، گروه و بخش انبار در فرم مشترک کالا و خدمت (`ItemRecord.vue`).
- [x] **Mission 05.02 — ساده‌سازی خرید** · یک فهرست `/app/purchasing` و یک فرم `Purchase Invoice` با ارزش افزودهٔ ۱۰٪ تأییدشده، محاسبهٔ دقیق پیش‌نمایش، پیلود عددی و کنترل انبار/رسید خرید؛ حذف سفارش و رسید مستقل از رابط؛ دکمه‌های مشاهده/ویرایش/حذف در فهرست خریدها و کالاها و خدمات. Quick، ۲۳ تست واحد، مرورگر ۶ ترکیب خرید + عملیات فهرست کالا و آزمون تراکنشی Rollback موفق؛ شواهد در [HANDOFF](HANDOFF.md).
- [x] **01.02.00 — داده‌های پایه و UI/UX** · اصلاحات مشتریان، تأمین‌کنندگان، کالاها و الگوهای رابط طبق دستور مالک تکمیل‌شده در نظر گرفته شدند.
- [x] **Mission 04.02 — رفع پنج یافتهٔ بازبینی ۰۴.۰۱** · سیم‌کشی `is_purchase_item`/`is_sales_item`، قیمت‌گذاری فقط IRR با دقت `Decimal(21,9)`، استقلال بارگیری گزینه‌ها از مجوز Company، پروکسی امن فایل‌های عمومی/خصوصی و بهبود رابط/ناوبری موبایل؛ رگرسیون واحد (۲۱ تست)، مرورگر در ۶ ترکیب عرض/تم، REST واقعی با Rollback، پروکسی واقعی فایل‌ها، رگرسیون مشتریان/تأمین‌کنندگان و Quick/Full PASS. شواهد و محدودیت‌ها در [HANDOFF](HANDOFF.md).
- [x] **Mission 04.01 — کالاها و خدمات** · فهرست و پروندهٔ مستقل `/app/items` و `/app/items/:id`، ثبت سریع کالا/خدمت، ویرایش با حفظ Item Defaults چندشرکتی و تصویر امن، قیمت‌های استاندارد تومان/ریال با مجوز و خطای تکراری، فیلترها و صفحه‌بندی سمت سرور؛ آزمون واحد (۱۳)، مرورگر در ۳۲۰/۳۹۰/۱۴۴۰ و هر دو تم، REST واقعی با Rollback، رگرسیون مشتریان/تأمین‌کنندگان و Quick/Full PASS. شواهد در [HANDOFF](HANDOFF.md).
- [x] **Mission 03.01 — تأمین‌کنندگان** · مسیر فهرست و پرونده، ثبت سریع، ویرایش، Contact و Address، خواندن واقعی، آزمون Rollback و رگرسیون مشتریان.
- [x] **Mission 02.03** — پشتیبان‌گیری، ایجاد قابل‌تکرار فیلدهای هویتی، اتصال فرم و جستجو، مسیر مستقل پرونده و آزمون‌های ذخیره، بازیابی و رابط. [شواهد و روش اجرا](HANDOFF.md)
- [x] **Mission 02.02 — تکمیل فیلدهای استاندارد** · ثبت سریع، شمارهٔ اقتصادی و توضیحات، تماس و نشانی اصلی، اعتبارسنجی محلی، رسیدگی به خطای ثبت و رفع بریدگی فیلترها در ۳۲۰ پیکسل.
- [x] **Mission 02.01** — پیاده‌سازی مدیریت مشتریان، خواندن واقعی منابع استاندارد ERPNext، آزمون ثبت و ویرایش با Rollback و آزمون مرورگر در سه عرض و هر دو تم. جزئیات در [HANDOFF](HANDOFF.md).
- [x] **Mission 01.02** — ابزار مشترک مبلغ دقیق ریال و تومان، اعداد فارسی و لاتین، تقویم شمسی با خروجی میلادی و بررسی اولیهٔ موبایل ایران در [HANDOFF](HANDOFF.md). نمونه‌ها در Design Playground موجودند و تست‌های هدفمند در بررسی سریع اجرا می‌شوند.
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
﻿- [x] **T-19** — بررسی فقط‌خواندنی تنظیمات پایه ایران در ERPNext نصب‌شده. نتیجه و مسیرهای پنل در [HANDOFF](HANDOFF.md#t-19--مرحله-۱--بررسی-خواندنی-مبنای-ایران) ثبت شد.
- [ ] **T-19a** — تطبیق زبان ذخیره‌شده با تنظیم موردنظر مالک، تأیید تقویم مالی و نرخ‌ها، تعیین شناسهٔ مالیاتی شرکت و تکمیل حساب بانک یا انبارهای خاص بر اساس نیاز واقعی. اجرای تنظیمات در مأموریت جداگانه.
- [x] **T-20** — Customer، Supplier و Item با DocTypeها و فرم‌های استاندارد پیاده‌سازی شدند (Item در مأموریت‌های ۰۴.۰۱ و ۰۴.۰۲).

## مسدودشده / خارج از محدوده Antigravity (Blocked / Codex Scope)

- [x] **B-01** — ثبت فونت Peyda با دستور مالک مجاز شد.
- [!] **B-02** — ایجاد اسکلت اپ اختصاصی `farzam_erp` و بررسی مسیر ادغام با `compose.local.yaml` و اسکریپت‌های Docker مشترک (مأموریت زیرساخت / Codex).
- [x] **B-03** — به‌روزرسانی `AGENTS.md` برای جهت‌گیری Local-only در Phase 01.
- [!] **B-04** — ساب‌ایجنت `browser` (`flash`) به دلیل خطای محدودیت منطقه‌ای API در دسترس نیست (جایگزین آینده: Playwright محلی با تأیید مالک).
- [!] **B-05** — تعریف اسکیمای نهایی DocTypeهای `اشتراک عمده`، `تجهیزات ردیابی` و `سیم‌کارت` (مسئولیت بک‌اند / Codex + تأیید مالک).

- [x] **Foundation audit** — یکپارچه‌سازی تفسیر نشست، مهلت خواندن پاسخ، اعتبار زمانی Route Guard، پیام نشست نامشخص و مسیر قابل‌حمل Playwright تکمیل و کنترل کامل موفق شد.
- [ ] **پیش از توسعه تجاری** — مجوزهای واقعی حساب غیرادمین، دریافت CSRF حساب Website User و رفتار نشست بین تب‌ها با حساب آزمایشی بررسی شوند.
