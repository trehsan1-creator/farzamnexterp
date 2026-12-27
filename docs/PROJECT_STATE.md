# Project State — Farzam Next ERP

نسخه توسعهٔ محلی و انتشار `01.07.00` شامل **حسابداری فرزام (`MISSION 10.01`)** بر پایهٔ `01.06.00` (`c19abbd`, تگ `v01.06.00`) است. انتشار عمومی منوط به تعیین تکلیف مجوز دارایی‌ها است.

مأموریت ۱۴.۰۱ (**مرکز تنظیمات یکپارچه — آخرین ماژول فاز ساخت اولیه پنل**) در `/app/settings` و `/app/settings/:section` با ۱۰ دستهٔ مجوزمحور متصل به منابع واقعی ERPNext/Frappe/HRMS (بدون Settings Store موازی، بدون تغییر Schema، بدون ذخیره تنظیمات مالی در `localStorage` و بدون دسترسی Docker/Shell) تکمیل شد. جمع‌بندی وضعیت کل ماژول‌ها در [HANDOFF](HANDOFF.md) آمده است.

مأموریت ۱۳.۰۱ (**داشبورد مدیریتی و مرکز گزارش‌ها**) بدون افزودن هیچ وابستگی جدیدی، `/app` را به داشبورد تصمیم‌گیری واقعی (برای کاربران دارای مجوز مدیریتی، با حفظ نمای دسترسی سریع برای کاربران محدود) و `/app/reports` را به مرکز ۲۹ گزارش فعال در ۷ دسته با خروجی **Excel (`.xls` SpreadsheetML راست‌به‌چپ با نوع عددی واقعی)** و **PDF آفلاین `WeasyPrint 70.0`** مجهز کرده است. جزئیات، فرمول‌های مالی و شواهد در [HANDOFF](HANDOFF.md) آمده‌اند.

مأموریت ۱۲.۰۱ (**پرسنل و حقوق و دستمزد — `Farzam HR & Payroll`**) پس از نصب پایدار **Frappe HRMS `v15.64.14`** با ایمیج اختصاصی `farzam-erpnext-hrms:15.129.3-hrms15.64.14` (`weasyprint 70.0` حفظ شد، بکاپ کامل خارج از Git و Docker) به‌صورت درون‌پنلی در `/app/hr` و `/app/hr/employees/:id` همراه با ۳ فیلد اختیاری روی `Employee` و قالب فیش حقوقی آفلاین (`print/farzam_payslip/`) اضافه شده است. یافته‌های واقعی بک‌اند (`Employee Advances - AFC` نیازمند نوع `Receivable`، نبود `Holiday List` پیش‌فرض و نرخ‌های قانونی ایران) در [HANDOFF](HANDOFF.md) ثبت شده‌اند.

مأموریت ۱۱.۰۱ فهرست و پروندهٔ قرارداد را بر پایهٔ `Contract` و `File` بومی ERPNext به پنل محلی اضافه کرده است. وضعیت تحویل، روش بازآزمایی و محدودیت فیلدهای استاندارد در [HANDOFF](HANDOFF.md) آمده‌اند.

مأموریت ۱۰.۰۱ ماژول **حسابداری فرزام (`Farzam Accounting`)** را به‌صورت ۱۰۰٪ درون‌پنلی در `/app/accounting` (۵ تب اصلی) و `/app/accounting/vouchers/:type/:id` بر پایهٔ DocTypeها و گزارش‌های استاندارد ERPNext v15 (`Account`, `GL Entry`, `Journal Entry`, `Fiscal Year`, `Accounting Period`, `Period Closing Voucher`, `Cost Center`, `Company`, `Accounts Settings` و `query_report.run`) پیاده کرد و پنل مجوزمحور آثار حسابداری (`FzDocumentGlPanel`) را به فروش، خرید و خزانه‌داری متصل نمود. جزئیات و تصمیمات باز در [HANDOFF](HANDOFF.md) ثبت شده‌اند.

مأموریت ۰۹.۰۱ ماژول **خزانه‌داری فرزام (`Farzam Treasury`)** را به‌صورت ۱۰۰٪ درون‌پنلی در `/app/treasury`، `/app/treasury/accounts/:id` و `/app/treasury/payments/:id` بر پایهٔ DocTypeها و گزارش‌های استاندارد ERPNext v15 همراه با ۲۸ لوگوی واقعی آفلاین بانک‌های ایرانی (`FzBankLogo.vue`)، مغایرت بانکی بومی درون‌پنل و اتصال به فروش/خرید/مشتری/تأمین‌کننده پیاده کرد. تمام لینک‌های خروجی به Frappe Desk حذف شدند. جزئیات، شواهد تراکنش Rollback و شکاف‌های منتظر تأیید مالک در [HANDOFF](HANDOFF.md) ثبت شده‌اند.

مأموریت ۰۸.۰۱ فاکتور اختصاصی فرزام (**Farzam Signature Invoice**) را به‌صورت قالب واحد آفلاین (`print/farzam_signature_invoice/` + WeasyPrint 70.0 + فونت اصلی `Peyda` خالص) با پیش‌نمایش و دریافت PDF مجوزمحور (`/__farzam_invoice/:name`)، `FzInvoicePreviewModal.vue`، جریان `ثبت فروش و صدور فاکتور` ایمن و اتصال به فروش، مشتری و کالا پیاده کرد. جزئیات، ۹ نمونه PDF تأییدشده و شکاف‌های داده واقعی در [HANDOFF](HANDOFF.md) ثبت شده‌اند.

مأموریت ۰۷.۰۱ ماژول فروش ساده‌شده را در `/app/sales`، `/app/sales/new` و `/app/sales/:id` بر پایهٔ `Sales Invoice` استاندارد ERPNext v15 با `Update Stock`، انتخابگر سریال/IMEI، تخفیف، کنترل الگوی ارزش افزودهٔ تأییدشده، تفکیک وضعیت سند و تسویه، سوابق پرداخت/انبار/برگشت و اتصال متقابل با انبار پیاده کرد. جزئیات، یافتهٔ الگوی مالیاتی فروش (نبود الگوی ۱۰٪ در ERPNext محلی) و شواهد در [HANDOFF](HANDOFF.md) آمده‌اند.

مأموریت ۰۶.۰۱ ماژول انبار و موجودی را در `/app/inventory`، `/app/inventory/items/:id` و `/app/inventory/operations/:kind/:id` بر پایهٔ DocTypeهای استاندارد ERPNext v15 (`Item`, `Warehouse`, `Bin`, `Serial No`, `Serial and Batch Bundle`, `Stock Entry`, `Stock Ledger Entry`, `Stock Reconciliation`, `Purchase Invoice`) پیاده کرد و ورود گروهی سریال/IMEI و خلاصهٔ موجودی را به خرید و پروندهٔ کالا متصل نمود. جزئیات و شواهد در [HANDOFF](HANDOFF.md) آمده‌اند.

مأموریت ۰۵.۰۲ خرید را به یک فهرست و یک فرم مبتنی بر `Purchase Invoice` ساده کرد؛ سفارش و رسید مستقل از رابط اصلی حذف شدند و دکمه‌های مشاهده/ویرایش/حذف به فهرست خریدها و کالاها و خدمات اضافه شد. جزئیات، شواهد و روش بازآزمایی در [HANDOFF](HANDOFF.md) آمده‌اند.

UX.03.1 و UX.04 در شاخهٔ محلی شامل حفظ وضعیت سایدبار، پنجره‌های ویرایش، نشانی ایران، ورودی مبلغ و تقویم مشترک و تاریخ مرجع خرید در فروش هستند. پوشش و شواهد آزمون در [HANDOFF](HANDOFF.md) آمده‌اند.

مأموریت ۰۴.۰۳: محدودیت مصوب قیمت کالا از صفر تا ۱۰ میلیارد ریال صحیح در رابط اعمال و آزمون مرزها با Rollback و Quick تأیید شد. جزئیات در HANDOFF آمده است.

- **آخرین به‌روزرسانی:** `2026-12-26`
- **وضعیت فاز Design Foundation:** تأیید فنی و ثبت محلی توسط مالک مجاز شده است.
- **نسخه پایه قبلی (Git Tag):** `v01.06.00` (`c19abbd`)
- **نسخه توسعهٔ محلی:** `01.07.00` مطابق [CHANGELOG.md](../CHANGELOG.md).
- **Worktree فعال:** `C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity`
- **Branch فعال:** `antigravity/ui` با نسخهٔ پایهٔ حسابداری و تغییرات محلی مأموریت قراردادها.
- **مرجع طراحی و استاندارد کامپوننت‌ها:** [Fluid Luxury v1](DESIGN_SYSTEM.md)
- **نقشه و محدوده اجرایی مصوب:** [ROADMAP](ROADMAP.md)، تصمیم D-25 در [DECISIONS](DECISIONS.md). اولین ماژول عملیاتی، مدیریت مشتریان، آمادهٔ بازبینی بصری مالک است.

---

## 1. محیط ERPNext v15 لوکال (شواهد قبلی؛ در Phase 01 دوباره بررسی نشد)

- **پشته اجرا:** Windows + WSL2 (`docker-desktop` Running) + Docker Desktop (`C:\Program Files\Docker\Docker\resources\bin\docker.exe`)
- **URL محلی ERPNext:** `http://farzam.localhost:8080`
- **نسخه‌های واقعی داخل `farzam-local-backend-1`:** `erpnext 15.129.3` · `frappe 15.132.1` · `hrms 15.64.14` · `weasyprint 70.0` · `mariadb 10.11` (healthy) · `redis 7-alpine` (دو نمونه `cache` / `queue`)
- **کانتینرهای فعال (9 سرویس):** `frontend`, `backend`, `websocket`, `queue-short`, `queue-long`, `scheduler`, `redis-cache`, `redis-queue`, `db` (۸ سرویس Frappe روی ایمیج `farzam-erpnext-hrms:15.129.3-hrms15.64.14`)
- **وضعیت اپ اختصاصی `farzam_erp`:** هنوز ایجاد نشده (`apps/` و `sites/apps.txt` شامل `frappe`, `erpnext`, `hrms`).
- محیط محلی ایمیج رسمی ERPNext را مستقیم اجرا می‌کند. زیرساخت دموی تک‌کانتینری از مخزن کنار گذاشته شد.

## 2. ساختار Git و Worktreeها

| Worktree | Branch | Commit | وضعیت |
|---|---|---|---|
| `C:\Users\PC-01\Documents\ChatGPT\farzam-antigravity` | `antigravity/ui` | `65a7f54` | پیاده‌سازی و مستندات مأموریت‌های ۰۱.۰۲ تا ۰۴.۰۲ در درخت کاری |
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
  - مسیر **`/app`** از `FarzamAppShell` با سایدبار جمع‌شونده، نوار و کشوی موبایل، جستجوی سریع و اقدامات نشست استفاده می‌کند.
  - مسیر **`/app/customers`** فهرست واقعی مشتریان، جستجو و فیلتر سمت ERPNext، ثبت و ویرایش و اطلاعات مرتبط Contact و Address را ارائه می‌دهد. شواهد خواندن واقعی، آزمون ثبت و ویرایش در تراکنش برگشت‌پذیر و تصاویر بازبینی در [HANDOFF](HANDOFF.md) ثبت شده‌اند.
  - مأموریت **۰۲.۰۳** سه فیلد هویتی اختیاری را پس از پشتیبان‌گیری روی سایت محلی نصب کرد. پرونده در `/app/customers/:id` و ثبت سریع و جستجو در فهرست مشتریان در دسترس‌اند. تعریف فیلدها و شواهد در [HANDOFF](HANDOFF.md) ثبت شده‌اند.
  - مأموریت **۰۳.۰۱** فهرست `/app/suppliers` و پروندهٔ مستقل `/app/suppliers/:id` را به App Shell افزود. ثبت سریع و ویرایش روی DocTypeهای استاندارد آزموده شده‌اند. تعریف فیلدهای هویتی Supplier و کار باز حفاظت داده‌های هویتی در لاگ در [HANDOFF](HANDOFF.md) ثبت شده‌اند.
  - مأموریت **۰۴.۰۱** فهرست `/app/items` و پروندهٔ مستقل `/app/items/:id` را برای کالاها، خدمات، لایسنس‌ها و اشتراک‌ها با DocTypeهای استاندارد `Item`، `Item Group`، `UOM`، `Item Price` و `Price List` افزود. ثبت سریع کالا/خدمت، ویرایش، قیمت‌های استاندارد تومان/ریال، فیلترها و صفحه‌بندی سمت سرور پیاده و با تست‌های واحد، مرورگر، REST تراکنشی و Foundation تأیید شدند. جزئیات و تصاویر در [HANDOFF](HANDOFF.md) ثبت شده‌اند.
  - مأموریت **۰۴.۰۲** پنج یافتهٔ بازبینی ۰۴.۰۱ را رفع کرد: پرچم‌های خرید/فروش و تمایز غیرانبارشونده از خدمت، قیمت‌گذاری فقط روی Price Listهای فعال `IRR` با دقت `Decimal(21,9)` و ارز واقعی رکورد، استقلال ثبت سریع از خطای `403` شرکت، پروکسی هم‌مبدأ فایل‌های عمومی/خصوصی با حفظ کنترل دسترسی، و بهبود رابط/ناوبری موبایل و نمایش کد کالا و UOM ترجمه‌شده. شواهد کامل و محدودیت‌ها (از جمله نبود فیلد استاندارد خدمت و گرد شدن مرزی Frappe) در [HANDOFF](HANDOFF.md) ثبت شده‌اند.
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
- فایل‌های فونت Peyda به دستور مالک در مخزن قرار می‌گیرند.
- مبنای اجرایی کنونی **Fluid Luxury v1** است. Petrol Hybrid مبنای اولیهٔ تاریخی است.
- ثبت و ارسال نسخه محلی و فونت با دستور مالک انجام می‌شود. آزمون دستگاه فیزیکی و حساب واقعی غیرادمین همچنان باز است.
