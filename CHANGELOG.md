# Farzam Next ERP - Changelog

> نسخه توسعهٔ محلی `01.06.00` بر مبنای نسخهٔ `01.05.00` است.

---

## [01.06.00] — Farzam Treasury (In-Panel) and Iranian Bank Logos (2026-12-25)

- **خزانه‌داری درون‌پنلی (`MISSION 09.01`):** افزودن فضای کاری یکپارچه `/app/treasury` (۹ تب: نمای کلی، دریافت و پرداخت، حساب‌ها و صندوق، تنخواه، مطالبات و بدهی، تقویم سررسید، چک‌ها، مغایرت بانکی، تنظیمات) همراه با پروندهٔ حساب `/app/treasury/accounts/:id` و پروندهٔ سند `/app/treasury/payments/:id`. تمام عملیات کاربر داخل پنل انجام می‌شوند و لینک‌های خروجی به Frappe Desk و `printview` حذف شدند.
- **لوگوهای واقعی بانک‌های ایرانی:** افزودن ۲۸ لوگوی SVG خالص، امن و آفلاین در `frontend/public/brand/banks/` (`snapp-store/iranian-banks-react-icons` MIT + `melli.svg` از `BaseMax/DetectIranianBankWeb`) با کامپوننت مشترک `FzBankLogo.vue` و fallback استاندارد `i-lucide-landmark`. مستند منبع و مجوز در `frontend/docs/BANK_LOGO_INVENTORY.md`.
- **یکپارچگی مالی واقعی ERPNext v15:** `Payment Entry` (دریافت/پرداخت/انتقال داخلی/پیش‌پرداخت/تخصیص چندفاکتوری/ابطال)، `Bank` و `Bank Account` (چند حساب در هر بانک با حفظ صفر ابتدایی و اعتبارسنجی IBAN)، صندوق نقدی برگ (`Cash In Hand`)، `GL Entry` با تجمیع سمت سرور فقط روی حساب‌های برگ، گزارش‌های `Accounts Receivable/Payable Summary`، پیوست رسید خصوصی (`is_private=1`) و مغایرت بانکی بومی درون‌پنل (`Bank Transaction` + `get_linked_payments` + `reconcile_vouchers`).
- **اتصال به ماژول‌ها:** دکمه‌های مستقیم `ثبت دریافت وجه` در فروش، `ثبت پرداخت وجه` در خرید و بخش مجوزمحور «سوابق دریافت/پرداخت» در پروندهٔ مشتری و تأمین‌کننده.
- **تأیید و ثبت شکاف‌ها:** `verify-treasury-transaction.py` (۷/۷ Rollback واقعی)، `verify-treasury.mjs` (۸/۸)، `verify-sales.mjs` (۶/۶)، `verify-purchasing.mjs` (۶/۶)، `verify-items.mjs --mock-only` و `check.mjs --full` (۹/۹، ۱۳۷/۱۳۷ تست واحد) موفق شدند. وضعیت نصب‌نبودن HRMS و تصمیم‌های باز در `docs/HANDOFF.md` ثبت شدند.

## [01.05.00] — Farzam Signature Invoice (2026-12-25)

- **فاکتور اختصاصی فرزام (`MISSION 08.01`):** افزودن قالب واحد سرورمحور و کاملاً آفلاین (`print/farzam_signature_invoice/`) مبتنی بر `Sales Invoice` استاندارد ERPNext v15 با موتور **WeasyPrint 70.0** و استفادهٔ یکپارچه از فونت اصلی **`Peyda`** در تمام بخش‌ها (متن‌ها، اعداد، کدها، پاورقی و سریال/IMEI، بدون fallback/DejaVu).
- **قابلیت‌های هوشمند و امن:** تفکیک خریدار حقیقی/حقوقی، مبلغ نهایی به حروف فارسی دقیق، واترمارک غیرقابل‌حذف `پیش‌نویس`/`ابطال‌شده`، بنر برگشت از فروش، پیوست ۳ ستونهٔ هوشمند سریال/IMEI (آزموده‌شده تا ۵۰۰ سریال در ۵ صفحه)، محافظت XSS و escape رشته‌های CSS `@page`، و مسدودسازی کامل منابع شبکهٔ خارجی.
- **مسیر مجوزمحور و اصلاح زنده:** افزودن میان‌افزار `/__farzam_invoice/:name` (`frontend/scripts/signature-invoice-middleware.mjs`) با کنترل مجوز واقعی کاربر (`read` + `has_permission('print')` از طریق `GET`) و دانلود `Farzam-Invoice-<NAME>.pdf`.
- **یکپارچه‌سازی رابط کاربری:** افزودن `FzInvoicePreviewModal.vue` (بوم همیشه سفید در هر دو تم، مقیاس A4 صحیح در موبایل، بزرگ‌نمایی، چاپ تمیز و تنظیمات نمایشی)، جریان `ثبت فروش و صدور فاکتور` با حفظ فروش ثبت‌شده در خطای PDF، دکمه‌های سریع پیش‌نمایش/PDF در جدول دسکتاپ `/app/sales` (فشرده‌شده بدون اسکرول افقی)، و بخش‌های مجوزمحور «فاکتورهای فروش» در پروندهٔ مشتری و کالا.
- **مستندسازی و آزمون:** افزودن استاندارد اسناد چاپی به `docs/DESIGN_SYSTEM.md`، به‌روزرسانی `HANDOFF`/`TASKS`/`PROJECT_STATE`؛ تأیید `test_renderer.py` (۵/۵)، ۹ نمونه PDF واقعی، `verify-signature-invoice.mjs`، `verify-sales.mjs` (۶/۶)، `verify-items.mjs --mock-only`، `verify-customers.mjs --ux04-only` (۹/۹) و `check.mjs --full` (۹/۹).

## [01.04.00] — Simplified Sales and Inventory Serial Integration (2026-12-25)

- **فروش ساده‌شده (`MISSION 07.01`):** افزودن فهرست `/app/sales` (با جدول کامل دسکتاپ بدون اسکرول افقی، بازهٔ زمانی شمسی و تفکیک وضعیت سند و تسویه) و فرم/پروندهٔ `/app/sales/:id` مبتنی بر `Sales Invoice` و `Update Stock`.
- **فروش ترکیبی و سریال/IMEI:** فروش ردیاب GPS سریال‌دار، کالای عادی، لایسنس غیرانبارشونده و خدمات در یک فاکتور مشترک؛ انتخابگر چندتایی `FzSerialPickerModal` همراه با `SerialBulkInput` و کنترل سریال تکراری بین ردیف‌ها.
- **مالی، برگشت و اتصال متقابل:** تخفیف ردیف و کل فاکتور، کنترل الگوی تأییدشدهٔ ارزش افزودهٔ ۱۰٪، نمایش پرداخت‌های `Payment Entry`، اسناد انباری، برگشت از فروش استاندارد، چاپ استاندارد و اتصال پروندهٔ سریال انبار به `/app/sales/:id`.
- **بهبود پوسته:** افزایش سقف عرض بدنهٔ `FarzamAppShell` به `max-w-7xl` برای نمایش بهتر جداول دسکتاپ.
- **تأیید محلی:** `check.mjs --quick`، `check.mjs --full`، `verify-sales.mjs`، `verify-inventory.mjs`، `verify-items.mjs --mock-only` و تراکنش Rollback واقعی `verify-sales-transaction.py` با موفقیت اجرا شدند.

## [01.03.00] — Purchasing, Inventory, Serial/IMEI, and Motion Foundation (2026-12-25)

- **خرید ساده‌شده (`MISSION 05.02`):** یکپارچه‌سازی خرید در یک فهرست `/app/purchasing` و یک فرم/پرونده `/app/purchasing/:id` مبتنی بر `Purchase Invoice` با `Update Stock`، ارزش افزودهٔ ۱۰٪ تأییدشدهٔ ERPNext، کنترل دکمه‌های مشاهده/ویرایش/حذف در فهرست خریدها و کالاها، و حذف صفحات مستقل سفارش و رسید خرید از رابط اصلی.
- **تفکیک فرم کالا و خدمت (`MISSION 04.04`):** تنظیم فرم مشترک `ItemRecord.vue` بر اساس `kind` (`product`/`service`)، حذف کامل بخش انبار و سریال از فرم خدمت، و فیلتر گروه‌های معتبر.
- **سیستم Motion پایه (`MOTION.01`):** پایداری پوستهٔ `FarzamAppShell` بین مسیرها، توکن‌های حرکت، کامپوزابل‌های `useCollapseMotion` / `useFarzamShell` / `useListMemory`، اسکلتون بارگیری `FzRecordSkeleton` و بخش آزمایش حرکت در Playground.
- **مدیریت انبار و موجودی (`MISSION 06.01`):** افزودن فضای کاری پنج‌بخشی `/app/inventory` (موجودی کالاها، سریال و IMEI، عملیات انبار، گردش کالا، مدیریت انبارها)، پروندهٔ موجودی کالا `/app/inventory/items/:id`، فرم‌های عملیات استاندارد `Stock Entry` و `Stock Reconciliation` در `/app/inventory/operations/:kind/:id`، ثبت گروهی سریال/IMEI مشترک بین خرید و عملیات انبار (`SerialBulkInput.vue`) و نمایش خلاصهٔ موجودی در پروندهٔ کالا.
- **تأیید محلی:** `node scripts/check.mjs --full`، آزمون‌های مرورگر و تراکنشی Rollback ERPNext با موفقیت اجرا شدند.

## [01.02.00] — Master Data and UX Foundation (2026-12-24)

- مدیریت مشتریان، تأمین‌کنندگان و کالاها با پرونده، جستجو، فیلتر و فرم‌های مرتبط تکمیل شد.
- الگوهای مشترک رابط، سایدبار، پنجره‌ها، نمایش فهرست، نشانی ایران، تقویم شمسی و ورودی دقیق مبلغ تکمیل شدند.
- اعتبارسنجی مبلغ و حفظ جداکنندهٔ نامعتبر با آزمون مرورگر و رگرسیون بررسی شد. Foundation و آزمون‌های کالا در محیط محلی موفق شدند.
- بررسی حقوق انتشار عمومی دارایی‌ها و استعلام آنلاین شناسه ملی در Backlog قرار دارند.

## [01.01.00-foundation.1] — Local UI Foundation (2026-12-23)

**دامنه:** رابط `frontend/`، مستندات `docs/`، کنترل‌های `scripts/` و راهنمای پروژه. پیکربندی محلی و حذف زیرساخت پیشین در Commit مستقل ثبت شده‌اند.

### Owner-approved publication update
- Local Peyda font files are included by owner instruction and the login glass surface is refined for both themes.

### Fluid Luxury v1
- تم مشترک، ورود، پوسته، Playground، تقویم شمسی و رفتار موبایل با رگرسیون‌های مرتبط تثبیت شدند.
- نقشه اجرایی محلی و محدوده کسب‌وکار در `docs/ROADMAP.md` ثبت شده‌اند.

### Added
- **پوسته اصلی محافظت‌شده (`FarzamAppShell`):** سایدبار سرمه‌ای Petrol جمع‌شونده (`248px ↔ 68px` در RTL)، هدر مینیمال، کشوی موبایل (`UDrawer` با تم Petrol Navy در Light/Dark)، جستجوی سریع `Ctrl+K` (`UCommandPalette`)، منوی کاربری واقعی (`FarzamUserMenu` با ۴ حالت `bar` / `nav` / `nav-icon` / `icon`) و رجیستری ماژولار ناوبری (`src/config/navigation.ts` با سیاست `deny-by-default` و ۱۳ ماژول مصوب صرفاً در blueprint).
- **کامپوننت مشترک `FarzamTechId` (`src/components/farzam/FarzamTechId.vue`):** نمایش استاندارد شناسه‌های فنی LTR (`IMEI`، `ICCID`، `Serial No`) بدون وارونگی دونقطه، با `dir="ltr"`، `tabular-nums`، `text-right`، `select-all` و دکمه کپی (حالت‌های باکسی و `inline`).
- **استقلال کامل آیکون‌ها از اینترنت:** نصب محلی `@iconify-json/lucide` (`1.2.169` — `devDependencies`) و پیکربندی `icon.clientBundle` (`scan: true` + `icons: ['i-lucide-type']`) در `vite.config.ts`؛ تأیید صفر درخواست خارجی (`externalRequests: []`) در Playwright.
- **اسکریپت تست قابل تکرار:** `frontend/scripts/verify-foundation.mjs` (`npm run verify:foundation`) برای تست آفلاین، احراز هویت زنده، edge-caseهای شبیه‌سازی‌شده، تایپوگرافی/RTL/`FarzamTechId`/تقویم شمسی، ۸ عرض واکنش‌گرا (`320` تا `1920`) و کشوی موبایل Light/Dark.
- **فول‌بک CSRF برای `Website User`:** در `src/services/frappeClient.ts`، در صورت دریافت `403` از `/__frappe/app`، توکن CSRF از صفحه استاندارد `/__frappe/me` خوانده می‌شود (بدون تضعیف کنترل‌های امنیتی Frappe).
- **استانداردسازی مستندات:** ثبت `docs/CHANGELOG.md`، تصویب `D-20` (تأیید App Shell)، تقویت استاندارد توسعه آزاد و کنترل‌شده کامپوننت‌های اختصاصی در `docs/DESIGN_SYSTEM.md` و `docs/MULTI_AGENT_PROTOCOL.md` و به‌روزرسانی `frontend/README.md`.

### Changed
- به‌روزرسانی زنده **`Design Playground`** (`src/pages/index.vue`): ادغام `FarzamTechId` در بخش تایپوگرافی و کارت مرجع کتابخانه داخلی، هم‌تراز کردن کارت `ارقام لاتین`، حذف بک‌تیک‌های اضافی تیتر فونت `Peyda` و مستندسازی `@iconify-json/lucide` و fallback `/__frappe/me`.
- هم‌راستاسازی کد رنگ نمایشی `Warning` در `src/data/playground.ts` از `#A16207` به `#92400E` (مطابق با `--ui-warning` واقعی در `src/assets/css/main.css`).
- تبدیل عدد badge رجیستری در `src/pages/app.vue` به ارقام فارسی (`۱۳`).

### Fixed
- **کنتراست کشوی موبایل (`UDrawer`):** اعمال Petrol Navy (`#102333` Light / `#071018` Dark) روی پورتال کشو (`:ui.content`، `:ui.overlay` و دسته `bg-white/25`).
- **آواتار ریل جمع‌شده سایدبار:** اصلاح `FarzamUserMenu` با حالت `tone="nav-icon"` (`bg-white/15` و متن سفید).
- **تراز و برش ایمیل در سایدبار و کشو:** اعمال `dir="auto"` و `text-right` روی نام/ایمیل کاربر.
- **نشت تک‌درخواست آنلاین آیکون:** افزودن صریح `i-lucide-type` به `clientBundle.icons` پس از کشف در `verify-foundation.mjs`.

### Verification Summary
- `npm run typecheck`: `EXIT 0`
- `npm run build`: `EXIT 0` (`1.16s`, `913 modules`، صفر هشدار >`500 kB`) — `index-BS7te7gv.js 285.78 kB (gzip 98.72 kB)` · `app-1YKMAEAE.js 47.50 kB (gzip 13.72 kB)` · `login-C1PUwSyx.js 15.41 kB (gzip 6.18 kB)` · `pages-BMHqHy6O.js 348.71 kB (gzip 79.45 kB)`.
- `npm run verify:foundation`: `EXIT 0` · `externalRequests: []` · `pageErrors: []` · `failures: []` · ۸ عرض (`320`–`1920`) بدون Overflow · `Website User` `/__frappe/me` CSRF fallback تأیید شد.

---

## [01.00.00] — Initial Local ERP Baseline (`tag: v01.00.00`, `70eb827`)
- Initial local release using Docker Compose. ERPNext 15.129.3 and Frappe 15.132.1 ran at http://farzam.localhost:8080.
- MariaDB 10.11
- Redis 7
- Successful site installation
- Initial site backup
