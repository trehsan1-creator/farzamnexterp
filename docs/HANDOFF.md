# Bidirectional Agent Handoff — Farzam Next ERP

**وضعیت فعلی همکاری** — نسخهٔ پایه `v01.07.00` (`a775f57`) شامل حسابداری و ماژول‌های پیشین است. مأموریت قراردادها در شاخهٔ محلی `antigravity/ui` روی این نسخه قرار دارد. مبنای رابط [Fluid Luxury v1](DESIGN_SYSTEM.md) است.

## حرکت رابط

تغییر تم در ورود، پوسته و مرجع طراحی از مسیر مشترک `useFarzamTheme` انجام می‌شود. حرکت بازشوها و کنترل‌ها از تنظیمات Nuxt UI و توکن‌های مشترک می‌آید. جابه‌جایی صفحه و تب ورود کوتاه دارد، و حالت کاهش حرکت شامل تغییر تم هم می‌شود. برای بازآزمایی دسکتاپ، موبایل و مسیر جایگزین تغییر تم، `node frontend/scripts/verify-motion.mjs` را روی Vite محلی اجرا کنید.

## MISSION 14.01 — مرکز تنظیمات یکپارچه (پایان فاز ساخت اولیه پنل)

- **ساختار یکپارچه (`/app/settings` و `/app/settings/:section`):** ۱۰ دستهٔ واقعی و مجوزمحور با جستجوی فارسی، ریل ناوبری دسکتاپ، صفحه‌های مستقل موبایل، بارگذاری Lazy فقط برای دستهٔ فعال و هشدار تغییرات ذخیره‌نشده (`onBeforeRouteLeave` + `beforeunload`):
  1. `اطلاعات سازمان` (`Company`: مشاهده و ویرایش امن `tax_id`, `registration_details`, `phone_no`, `email`, `website` با تأیید صریح و Allowlist بدون تغییر ارز پایه/کشور)
  2. `کاربران و دسترسی‌ها` (`User`/`Role Profile`: فعال/غیرفعال‌سازی با قفل جلوگیری از حذف آخرین `System Manager` یا خود کاربر، بازنشانی رمز استاندارد Frappe، نمایش ۹ نقش پیشنهادی آینده بدون ایجاد خودکار)
  3. `تنظیمات عمومی` (تفکیک ترجیحات شخصی UI: تم روشن/تاریک و واحد تومان/ریال از `System Settings` فقط‌خواندنی سازمان)
  4. `مالی و حسابداری` (وضعیت واقعی `Accounts Settings`/`Fiscal Year`/`Cost Center` + لینک مستقیم به `/app/accounting?tab=settings`)
  5. `خرید و فروش` (`Selling Settings`/`Buying Settings`/`Price List`ها + دسترسی مستقیم به فروش و خرید بدون افزودن پیش‌فاکتور/سفارش خرید)
  6. `انبار و کالا` (`Stock Settings`: انبار پیش‌فرض، روش ارزش‌گذاری و وضعیت مسدودبودن موجودی منفی + هشدار صریح)
  7. `خزانه‌داری` (بانک‌ها با `FzBankLogo`، حساب‌های بانکی، صندوق‌ها و روش‌های پرداخت + لینک به `/app/treasury?tab=settings`)
  8. `پرسنل و حقوق` (وضعیت واقعی HRMS `v15.64.14` و هشدار نبود `Holiday List` پیش‌فرض + لینک به `/app/hr?tab=settings`)
  9. `چاپ و اسناد` (`Print Settings` + دسترسی به قالب‌های آفلاین فاکتور فروش، فیش حقوقی و گزارش‌های PDF)
  10. `سیستم و نگهداری` (فقط‌خواندنی، بدون Docker socket/shell/env/delete/restart — نمایش نسخه‌های واقعی `Frappe 15.132.1`, `ERPNext 15.129.3`, `HRMS 15.64.14`, وضعیت اتصال و `Scheduler`).
- **شواهد آزمون:** `node scripts/check.mjs --full`: **PASS overall** (`Project structure`, `Git whitespace`, `Typecheck 11.91s`, `Regression tests 1.11s`, `Production build 3.44s`, `HTTP /`, `HTTP /login`, `Frappe API ping`, `Foundation 127.61s`). `frontend/scripts/settings-regression.test.mjs` (ثبت ۱۰ دسته، جستجوی فارسی، قفل آخرین مدیر، Allowlist پچ شرکت)، `node frontend/scripts/verify-settings.mjs` (۳۲۰/۳۹۰/۷۶۸/۱۴۴۰ × روشن/تاریک، جستجوی فارسی، سازمان، کاربران و سیستم — تصاویر در `$env:TEMP\farzam-settings\`). بدون Commit/Tag/Push.

## جمع‌بندی وضعیت کل ماژول‌های پنل (پایان فاز ساخت اولیه)

- **تکمیل‌شده و متصل به ERPNext/HRMS واقعی:** پوسته و ورود، مشتریان، تأمین‌کنندگان، کالاها و خدمات، قراردادها (`11.01`)، خرید ساده‌شده، انبار و موجودی/سریال، فروش ساده‌شده، فاکتور اختصاصی PDF، خزانه‌داری + ۲۸ لوگوی بانک، حسابداری درون‌پنلی + چاپ، پرسنل و حقوق (`12.01` + HRMS `v15.64.14` + فیش حقوقی PDF)، داشبورد مدیریتی و مرکز گزارش‌ها (`13.01` + نمودارهای تعاملی + Excel/PDF)، مرکز تنظیمات یکپارچه (`14.01`).
- **باز / نیازمند تأیید مالک یا حسابدار:** تغییر `account_type` حساب `Employee Advances - AFC` از `Payable` به `Receivable`، تعریف `Holiday List` ۱۴۰۵، نرخ‌های قانونی حقوق ایران، الگوی ارزش افزوده ۱۰٪ فروش، اطلاعات ثبتی/مالیاتی/بانکی واقعی `Ati farzam Co.`، ماتریس نقش‌ها و دسترسی‌های کاربران واقعی، فیلد `IMEI` مجزا، چرخه کامل چک صیادی، مدل ۲ تنخواه، سال مالی گذشته و بررسی مجوز انتشار عمومی فونت `Peyda` و دارایی‌ها.

## MISSION 13.01 — داشبورد مدیریتی و مرکز گزارش‌ها

- **ساختار ۲بخشی (بدون منوی اضافی و بدون وابستگی جدید):**
  - `/app` (**داشبورد مدیریتی**): برای کاربران دارای دسترسی مدیریتی/مالی/فروش/خرید/خزانه‌داری/انبار، با انتخابگر زمانی مشترک شمسی (`امروز`, `هفته جاری`, `ماه جاری`, `ماه گذشته`, `فصل جاری`, `سال مالی جاری`, `سال مالی گذشته`, `بازه دلخواه`) و مقایسهٔ اختیاری با دوره قبل (در صورت صفر بودن دوره قبل، درصد رشد گمراهکننده نمایش داده نمی‌شود). برای کاربران محدود، فقط نمای دسترسی سریع مطابق مجوز نمایش داده می‌شود. بخش `جزئیات اتصال` و کنترل نشست (`verify-session-btn`، `logout-btn`) حفظ شدند.
  - `/app/reports` (**مرکز گزارش‌ها**): ۲۹ گزارش فعال و مجوزمحور در ۷ دسته (`فروش`, `خرید`, `انبار`, `مالی`, `خزانه‌داری`, `پرسنل و حقوق`, `قراردادها`) با الگوی مشترک شامل فیلتر اختصاصی، خلاصه KPI، جستجو، مرتب‌سازی، صفحه‌بندی، چاپ، خروجی Excel و خروجی PDF.
- **سرویس‌های مستقل از رابط (آمادهٔ اتوماسیون/MCP آینده):**
  - `frontend/src/services/dashboardService.ts`: تجمیع موازی `Promise.allSettled` از گزارش‌ها و منابع استاندارد ERPNext v15 و HRMS v15.64.14 (بدون N+1، بدون انتقال همه اسناد به فرانت‌اند).
  - `frontend/src/services/reportsService.ts`: کاتالوگ `REPORT_CATALOG`، اجرای گزارش‌ها و `buildExcelSpreadsheetXml` (فایل `.xls` SpreadsheetML راست‌به‌چپ واقعی با نوع `Number` برای مبالغ تومانی، حفظ صفرهای ابتدایی کدها و خنثی‌سازی Formula Injection).
- **تعریف دقیق و صحت محاسبات مالی:**
  - **فروش خالص:** جمع `Sales Invoice.net_total` ثبت‌شده (`docstatus=1`) پس از کسر برگشت از فروش و بدون مالیات.
  - **سود ناخالص و سود خالص:** از `Profit and Loss Statement` رسمی با اولویت دقیق ردیف `Cost of Goods Sold` (هرگز `Stock Expenses` یا مبلغ خرید معادل بهای تمام‌شده گرفته نمی‌شود).
  - **نقد و بانک:** تجمیع `GL Entry` (`is_cancelled=0`) فقط روی حساب‌های برگ (`is_group=0`) و با برچسب صریح **«مانده دفتری سیستم»**.
  - **گردش نقدی:** از `Payment Entry` (`Receive`/`Pay`) با حذف قطعی `Internal Transfer`.
  - **ارزش انبار:** از `Stock Balance` رسمی (`bal_val`) و هشدار کمبود موجودی فقط از `Item Reorder` واقعی.
  - **قراردادها و پرسنل:** ارزش قراردادها بدون سند مالی درآمد محسوب نمی‌شود. اطلاعات حقوقی فقط با مجوز واقعی `Employee`/`Salary Slip` نمایش داده می‌شوند.
- **کامپوننت‌های نمودار قابل استفاده مجدد و موتور PDF واحد:**
  - `FzTrendChart.vue` و `FzBreakdownBars.vue` (Pure SVG/CSS، واکنش‌گرا، RTL، تم روشن و تاریک، Tooltip فارسی، بدون کتابخانه جدید).
  - `print/farzam_report/{farzam_report.html,renderer.py}` + میان‌افزار مجوزمحور `frontend/scripts/report-pdf-middleware.mjs` روی `/__farzam_report_pdf` (Allowlist دقیق شناسه‌های گزارش و چک `has_permission(refDoctype, 'read', docname='')`، فونت `Peyda` خالص، لوگوی فرزام، A4 عمودی/افقی خودکار، تکرار `<thead>` و شماره‌صفحه).
- **عملکرد و شواهد واقعی:**
  - اجرای واقعی ۸ گزارش استاندارد ERPNext v15 در `farzam.localhost`: مجموع **`721ms`** (`Profit and Loss Statement` ۱۳ ردیف، `Gross Profit` ۲ ردیف، `AR Summary` ۲ ردیف، `AP Summary` ۲ ردیف، `Sales Register` ۲ ردیف، `Cash Flow` ۱۹ ردیف، `Stock Balance` ۰ ردیف واقعی، نقد `Cash - AFC` = `70,000,000` ریال دقیقاً منطبق با `pe_receive_rial` و ۰ انتقال داخلی).
  - PDF واقعی `WeasyPrint 70.0` (`sample-report.pdf`، `22,831` بایت، A4 افقی ۷ ستونه، فونت `Peyda` و شماره‌صفحه) بازبینی بصری و تأیید شد.
  - `node scripts/check.mjs --full`: **PASS overall** (`Project structure`, `Git whitespace`, `Typecheck 11.93s`, `Regression tests 1.19s`, `Production build 3.89s`, `Local HTTP /`, `Local HTTP /login`, `Frappe API ping`, `Foundation 135.19s`).
  - نمودارها با درخواست مالک به نسخهٔ تعاملی **Combo (ستون گرادیانی + منحنی نرم + Fill مساحتی + تعویض حالت ترکیبی/منحنی/ستونی)** و **حلقه‌ای (Donut Ring با نمایش زنده مرکز)** و **میله‌های رتبه‌بندی‌شده گرادیانی** بدون هیچ وابستگی جدید ارتقا یافتند.
  - تست واحد: `frontend/scripts/dashboard-regression.test.mjs`. تست مرورگر: `frontend/scripts/verify-dashboard.mjs` (تصاویر در `$env:TEMP\farzam-dashboard\`). بدون Commit/Tag/Push.

## MISSION 12.01 — پرسنل و حقوق و دستمزد (HRMS v15.64.14)

- **زیرساخت پایدار Docker و بازیابی:**
  - بکاپ کامل پیش از نصب در مسیر خارج از Docker و Git: `C:\Users\PC-01\AppData\Local\FarzamBackups\pre-hrms-20261226\` (دیتابیس، فایل‌های عمومی/خصوصی، `site_config_backup.json` و `compose.local.yaml.bak` — همه با `ALL_ARCHIVES_OK`).
  - ایمیج پایدار `farzam-erpnext-hrms:15.129.3-hrms15.64.14` از `docker/Dockerfile.hrms` بر پایهٔ `frappe/erpnext:v15.129.3` با نصب `--no-cache-dir --no-deps -e` و پین کامل (`HRMS_VERSION=v15.64.14`, `HRMS_COMMIT=d3234063835fc4d1612ba0db2e2ce3ad7211a7b2`) ساخته شد. اختلاف حجم فقط ~۶۰ مگابایت است؛ فضای آزاد دیسک `C:` پس از اجرا **`7.64 GB`**. `weasyprint 70.0` بدون تغییر حفظ شد.
  - همه ۸ سرویس Frappe در `compose.local.yaml` به ایمیج جدید منتقل و بازسازی شدند. در اجرای محلی `--env-file "C:\Users\PC-01\Documents\ChatGPT\farzamerpnext\.env"` استفاده می‌شود.
  - **روش بازیابی (Rollback):** ابتدا سرویس‌های نویسنده (`backend`, `websocket`, `queue-short`, `queue-long`, `scheduler`, `frontend`) را متوقف کنید، `compose.local.yaml.bak` را بازگردانید و دیتابیس و فایل‌ها را از بکاپ `pre-hrms-20261226` قبل از بالاآوردن ایمیج قدیمی بازیابی کنید. دیتابیس مهاجرت‌یافته را بدون بررسی با ایمیج قدیمی اجرا نکنید.
- **اسکیمای تأییدشده و Idempotent (`scripts/setup-hrms-farzam.py`):**
  - سه Custom Field اختیاری روی `Employee` (حفظ صفرهای ابتدایی): `farzam_national_id` (`Data`, 10)، `farzam_insurance_no` (`Data`, 30)، `farzam_insurance_status` (`Select`: `بیمه‌شده` / `در حال بررسی` / `معاف` / `بدون بیمه`).
  - اتصال حساب‌های پیش‌فرض شرکت `Ati farzam Co.`: `default_payroll_payable_account -> Payroll Payable - AFC` و `default_employee_advance_account -> Employee Advances - AFC` (بدون حساب جدید، مانده اولیه یا سند واقعی).
- **رابط درون‌پنلی و PDF:**
  - ۵ بخش اصلی در `/app/hr` (`نمای کلی`, `پرسنل`, `کارکرد ماهانه`, `حقوق و دستمزد`, `تنظیمات`) و پروندهٔ مستقل `/app/hr/employees/:id` متصل به `App Shell` با مجوز `Employee` / `Salary Slip` / `Payroll Entry`.
  - فرم‌های مشترک: `FzEmployeeModal.vue`، `FzAdvanceModal.vue`، `FzLeaveModal.vue` و `FzPayslipPreviewModal.vue`.
  - فیش حقوقی اختصاصی آفلاین `print/farzam_payslip/{farzam_payslip.html,renderer.py}` با WeasyPrint 70.0، فونت `Peyda` خالص، لوگوی رسمی، ارقام فارسی، مبلغ به حروف، تاریخ شمسی، تفکیک سهم کارفرما از خالص پرداختی و واترمارک وضعیت سند. میان‌افزار محلی مجوزمحور: `frontend/scripts/payslip-middleware.mjs` روی `/__farzam_payslip/:name`.
  - **اصلاحات کنترل‌شده در بازبینی بصری و PDF:** حذف `dir="ltr"` اضافی از مبالغ `تومان`، هم‌ترازی LTR کدهای پرسنلی زیر نام کارمند، اصلاح باگ `rstrip("0")` در `renderer.py` (تبدیل اشتباه `30` به `3` با `format_num_fa` رفع شد)، جای‌گذاری دقیق واترمارک `لغوشده` و `flex-wrap` در `FzRecordHeader.vue` برای عرض ۳۲۰ پیکسل.
- **یافته‌های واقعی ERPNext/HRMS نیازمند تأیید مالک و حسابدار (بدون تغییر خودسرانه):**
  1. **حساب `Employee Advances - AFC` ناسازگار است:** `account_type` فعلی آن **`Payable`** است (۰ رکورد GL)، اما HRMS `v15.64.14` (`employee_advance.py:80`) اکیداً نوع **`Receivable`** می‌خواهد و ثبت `Employee Advance` را مسدود می‌کند. حساب واقعی دستکاری نشد.
  2. **نیاز به `Holiday List` پیش‌فرض:** `Salary Slip` روی ERPNext/HRMS برای محاسبهٔ روزهای کاری به `Holiday List` روی شرکت یا کارمند نیاز دارد (`Please set a default Holiday List`). تقویم رسمی تعطیلات ۱۴۰۵ بدون تأیید مالک ایجاد نشد.
  3. **نرخ‌های قانونی حقوق ایران:** هیچ نرخ بیمه، مالیات، حداقل دستمزد، حق مسکن، بن خواربار یا ضریب اضافه‌کاری حدس زده نشد. قوانین باید با دورهٔ اعتبار (`Payroll Period` و `Income Tax Slab`) توسط مالک/حسابدار تأیید و ثبت شوند.
  4. **`Employee.iban`:** اعتبارسنجی mod-97 بومی Frappe فعال است.
- **شواهد آزمون:**
  - `node scripts/check.mjs --quick`: **PASS** (ساختار، whitespace، `vue-tsc` و همه تست‌های واحد شامل `hr-regression.test.mjs`).
  - `node scripts/check.mjs --full`: **PASS overall** (`Project structure`, `Git whitespace`, `Typecheck`, `Regression tests`, `Production build 3.62s`, `Local HTTP /`, `Local HTTP /login`, `Frappe API ping`, `Foundation 128.34s`).
  - `scripts/verify-hr-transaction.py` (تراکنش Rollback واقعی ERPNext v15 + HRMS، بدون باقی‌مانده در DB): **PASS** (`company_defaults`, `employee_leading_zeros`, `payroll_period`, `salary_structure_and_assignment`, `attendance_duplicate_guard`, `salary_slip_draft_no_gl`, `salary_slip_submit_and_dup_guard`, `salary_slip_cancel`, `employee_advance_synthetic_receivable` با `gl=0`, `leave_application` و گزارش دقیق ناسازگاری `Employee Advances - AFC`).
  - تولید PDF واقعی WeasyPrint 70.0 (`sample-payslip.pdf`, `26480` بایت, `%PDF-`, `format_num_fa` assert PASS) و بازبینی بصری صفحه ۱ تأیید شد.
  - `node frontend/scripts/verify-hr.mjs` (دادهٔ شبیه‌سازی‌شده، عرض‌های ۳۲۰/۳۹۰/۷۶۸/۱۴۴۰ × روشن/تاریک، ۵ تب، مودال‌ها و پروندهٔ کارمند، ۰ overflow و ۰ لینک خارجی به `/__frappe/`): **PASS** (تصاویر در `$env:TEMP\farzam-hr\`).
  - **بدون Commit، Tag، Push یا Merge** (تغییرات `MISSION 11.01` قراردادها و Motion دست‌نخورده حفظ شدند).

## MISSION 11.01 — قراردادهای فرزام

- `/app/contracts` فهرست، جستجو، فیلتر وضعیت و طرف، صفحه‌بندی و شمارش قراردادهای فعال و نزدیک سررسید است. `/app/contracts/:id` پروندهٔ مستقل است. هر دو از فرم مشترک، تقویم شمسی و کنترل مجوزهای ERPNext استفاده می‌کنند.
- ذخیره در `Contract` استاندارد ERPNext v15 انجام می‌شود. شماره بومی `CON-.YYYY.-.#####` است. عنوان، شرایط پرداخت و شرح در متن خوانای `contract_terms` نگهداری می‌شوند. انتخاب الگو فقط از `Contract Template` است و به معنی اجرای قالب در فرزام نیست. ویرایش پیش‌نویس فیلدهای خارج از فرم را حفظ می‌کند.
- وضعیت سند از `docstatus` و وضعیت بومی `Unsigned/Active/Inactive` می‌آید. برچسب سررسید جداگانه محاسبه می‌شود. لغو سند سابقه را حفظ می‌کند و معنای فسخ حقوقی ندارد. حذف در رابط به پیش‌نویس مجاز و تأیید صریح محدود است.
- فاکتور خرید یا فروش فقط با انتخاب صریح ثبت می‌شود. مبلغ از همان فاکتور مجاز خوانده می‌شود و ریال به تومان نمایش داده می‌شود. `Contract` فیلد مبلغ مستقل یا شماره بیرونی ندارد. پیوست اصلی و الحاقیه‌ها با نام روشن در `File` خصوصی همان قرارداد نگهداری می‌شوند. فیلد مستقل «فایل اصلی» و «توضیح فایل» در مدل استاندارد موجود نیست.
- بازآزمایی: `node scripts/check.mjs --quick`، سپس با Vite محلی `node frontend/scripts/verify-contracts.mjs`. تصاویر دادهٔ مصنوعی خارج از مخزن در پوشهٔ موقت `farzam-contracts` هستند. آزمون ERPNext روی دادهٔ مصنوعی از `Get-Content -Raw -Encoding utf8 scripts/verify-contract-transaction.py | docker exec -i farzam-local-backend-1 env/bin/python -` استفاده می‌کند.
- شواهد: Quick، ساخت پروژه و اتصال HTTP به ERPNext موفق بودند. مرحلهٔ Foundation پس از رسیدن اجرای اولیهٔ Full به سقف زمان، جداگانه با `node frontend/scripts/verify-foundation.mjs --read-only` پاس شد. آزمون مرورگر قراردادها با نشست شبیه‌سازی‌شده در عرض‌های ۳۲۰، ۳۹۰ و ۱۴۴۰ و هر دو تم موفق شد و ثبت، پیوست خصوصی، ویرایش، جستجو، فیلتر و کنترل‌های حساب فقط‌خواندنی را پوشش داد. آزمون واقعی ERPNext در ۱۲ سناریو با Rollback و بدون اثر مالی یا انباری موفق شد. بازبینی با نشست واقعی یک کاربر عملیاتی باز است.
- تأیید مالک برای استفاده از دادهٔ واقعی و تصمیم دربارهٔ مبلغ مستقل، شمارهٔ بیرونی یا تفکیک ساختاریافتهٔ مستندات پس از بررسی نمونهٔ قرارداد در [DECISIONS](DECISIONS.md) باز است. تغییرات مأموریت محلی و بدون Commit، Tag یا Push هستند.

## MISSION 10.01 — حسابداری فرزام (Farzam Accounting)

- **ساختار سادهٔ ۵بخشی درون‌پنلی:** ماژول `/app/accounting` با پنج تب اصلی (`نمای مالی`, `هزینه‌ها`, `اسناد حسابداری`, `گزارش‌ها`, `تنظیمات مالی`) و پروندهٔ سند `/app/accounting/vouchers/:type/:id`، کاملاً درون‌پنلی و متصل به `App Shell` با مجوز `Account`.
- **موتور واقعی ERPNext v15 (بدون موتور موازی و بدون Hardcode):** `Account` (درخت سرفصل حساب‌ها با تجمیع مانده برگ بدون شمارش مضاعف گروه/فرزند)، `GL Entry`، `Journal Entry` (ثبت دستی متوازن با کنترل دقیق اعشاری بدون افزودن ردیف حدسی)، `Fiscal Year` (جلوگیری از هم‌پوشانی و فیلتر مشاهده مجزا از تاریخ سند)، `Accounting Period`، `Accounts Settings` (`acc_frozen_upto`)، `Period Closing Voucher` (ویزارد ۵ مرحله‌ای بررسی آمادگی — فقط پیش‌نویس بدون بستن خودکار سال واقعی)، `Company` defaults، `Cost Center`، الگوهای مالیات خرید و فروش (بدون نرخ ثابت) و بررسی مانده افتتاحیه.
- **نمای مالی، هزینه‌ها و اسناد:** داشبورد سود و زیان/ترازنامه/سودآوری بر اساس `query_report.run` (نه کسر پرداخت از دریافت!)، روند ماهانه CSS خالص؛ ثبت ساده هزینه بدون بدهکار/بستانکار از بانک/صندوق/تنخواه (`FzAccountSelector` با لوگوهای واقعی بانک) یا بدهی به تأمین‌کننده با پیوست خصوصی؛ تفکیک روشن ثبت‌های خودکار `GL Entry` از اسناد دستی `Journal Entry` با پیوند به سند مبدأ.
- **گزارش‌های مالی، Excel و چاپ:** گروه کامل صورت‌های مالی اصلی (`سود و زیان`, `ترازنامه`, `تراز آزمایشی`, `جریان وجوه نقد`), دفاتر (`دفتر کل`, `دفتر روزنامه`, `گزارش هزینه‌ها`) و سودآوری/مالیات (`Gross Profit`, `Sales Register`, `Purchase Register`)؛ خروجی CSV/Excel با BOM UTF-8، اعداد واقعی (واحد تومان یا ریال) و خنثی‌سازی Formula Injection؛ چاپ رسمی راست‌به‌چپ (`window.print()` با سرصفحه برند فرزام و فونت `Peyda`).
- **یکپارچگی با ماژول‌های قبلی:** پنل جمع‌وجور و مجوزمحور `FzDocumentGlPanel` («آثار حسابداری — دفتر کل») در پروندهٔ `SalesDocumentRecord.vue`، `PurchaseDocumentRecord.vue` و `treasury-payment.vue` بدون شلوغ‌کردن فرم‌های عادی خرید و فروش.
- **تصمیمات باز نیازمند تأیید مالک یا حسابدار:** ساختار نهایی کدینگ حساب‌ها، تاریخ واقعی سال مالی، نرخ‌های مالیات فروش ۱۰٪، مانده‌های افتتاحیه، روش شناسایی درآمد/بهای تمام‌شده لایسنس نرم‌افزار، مدل مالی تنخواه (مدل ۲ / HRMS)، حساب‌های واسط چک صیادی و سیاست بستن سال مالی.
- **شواهد:** `node scripts/check.mjs --quick` (**PASS overall** — ۱۴۴/۱۴۴ تست واحد شامل `accounting-regression.test.mjs` + Typecheck + whitespace)، تراکنش Rollback واقعی `scripts/verify-accounting-transaction.py` (**۸/۸ PASS** برای `Fiscal Year` و رد هم‌پوشانی، هزینه نقدی و اعتباری `Journal Entry`، رد سند نامتوازن، ۶ گزارش زنده، لغو و برگشت GL، `Accounting Period` و پیش‌نویس افتتاحیه بدون تغییر دادهٔ واقعی)، و آزمون بصری `node frontend/scripts/verify-accounting.mjs` (تصاویر در پوشهٔ موقت `farzam-accounting`). Commit/Tag/Push انجام نشد.

## بک‌لاگ تصمیمات باز و زیرساخت‌های نصب‌نشده (Open Gaps for Owner / Future Phases)

- **HRMS `v15.64.14` نصب شد (مأموریت ۱۲.۰۱):** اپ‌های نصب‌شده اکنون `frappe`، `erpnext` و `hrms` هستند. استفاده عملیاتی از `Employee Advance` منتظر تغییر `account_type` حساب `Employee Advances - AFC` از `Payable` به `Receivable` است. پیاده‌سازی مدل ۲ تنخواه (مسئول/سقف/ثبت هزینه با رسید) در گام جداگانه قابل بررسی است.
- **چرخه کامل چک ایرانی (صیادی):** ERPNext v15 به‌صورت بومی فقط چک در `Payment Entry` (`reference_no`, `reference_date`, `clearance_date`) دارد. ثبت چک پایه داخل پنل فعال است؛ پیاده‌سازی چرخهٔ کامل (`دریافت‌شده` ← `در جریان وصول` ← `وصول‌شده` ← `برگشتی`/`واگذارشده`/`عودت‌شده`) نیازمند طراحی DocType حداقلی چک و تأیید حساب‌های واسط توسط مالک و حسابدار است.
- **اطلاعات واقعی شرکت `Ati farzam Co.` در ERPNext:** فیلدهای `tax_id`، `registration_details`، تلفن، وب‌سایت، نشانی، `Letter Head`، `Bank` و `Bank Account` واقعی هنوز وارد نشده‌اند. همچنین در `Mode of Payment` فعلاً فقط `Cash` دارای `default_account` است. سیستم هیچ مقدار جعلی نمایش نمی‌دهد و پس از ثبت واقعی در ERPNext یا از تب «تنظیمات/حساب‌ها»، خودکار در خزانه‌داری و فاکتور اعمال می‌شوند.
- **الگوی ارزش افزودهٔ ۱۰٪ فروش:** فقط الگوی تاریخی ۷٪ (`Iran Tax - AFC`) وجود دارد؛ کلید ارزش افزوده در فرم فروش تا تعریف و تأیید الگوی رسمی ۱۰٪ غیرفعال است.
- **تنظیم چاپ فاکتور ابطال‌شده:** `Print Settings.allow_print_for_cancelled` روی `0` است (در پیش‌نمایش اختصاصی فرزام با واترمارک `ابطال‌شده` قابل مشاهده است).
- **فیلد `IMEI` مجزا روی `Serial No`:** نسخهٔ v15 فقط `serial_no` دارد؛ نگهداری هم‌زمان IMEI و شماره سریال مستقل نیازمند تأیید Custom Field است.
- **انتقال میان‌افزار فاکتور به بک‌اند تولیدی:** مسیر محلی `/__farzam_invoice/:name` در فاز استقرار / اپ `farzam_erp` مستقیماً به متد `@frappe.whitelist()` منتقل می‌شود.
- **حقوق انتشار عمومی دارایی‌ها:** تطبیق مجوز تجاری فونت `Peyda`، تعهدات GPL دادهٔ `iran-cities.json` و حقوق علائم تجاری ۲۸ لوگوی بانک‌های ایرانی ([BANK_LOGO_INVENTORY.md](../frontend/docs/BANK_LOGO_INVENTORY.md)) پیش از انتشار عمومی/تجاری باز است.
- **آزمون با نقش عملیاتی غیر Administrator:** آزمون زندهٔ مرورگر با کاربر غیرادمین (`System User` / `Website User`) و استعلام آنلاین شناسه ملی همچنان در Backlog هستند.

## MISSION 09.01 — خزانه‌داری فرزام (Farzam Treasury)

- **ساختار کاملاً درون‌پنلی:** ماژول `/app/treasury` (۹ تب: `نمای کلی`, `دریافت و پرداخت`, `حساب‌ها و صندوق`, `تنخواه`, `مطالبات و بدهی`, `تقویم سررسید`, `چک‌ها`, `مغایرت بانکی`, `تنظیمات`) همراه با پروندهٔ حساب `/app/treasury/accounts/:id` و پروندهٔ سند `/app/treasury/payments/:id`. **تمام عملیات کاربر داخل همین پنل انجام می‌شوند** و هیچ لینک خروجی به Frappe Desk یا `printview` باقی نماند.
- **موتور واقعی ERPNext v15 (بدون موتور موازی و بدون Hardcode):** `Payment Entry` (دریافت/پرداخت/انتقال داخلی/پیش‌پرداخت/تخصیص چندفاکتوری/ابطال)، `Bank`، `Bank Account` (چند حساب در هر بانک با حفظ صفرهای ابتدایی شماره حساب/شبا و اعتبارسنجی IBAN بومی Frappe)، حساب‌های برگ `Account` زیر `Cash In Hand`/`Bank Accounts`، `Mode of Payment` و `Mode of Payment Account`، گزارش‌های `Accounts Receivable Summary`/`Accounts Payable Summary`، تجمیع سمت سرور `GL Entry` (`sum(debit)/sum(credit)` با `group_by=account` و فقط روی حساب‌های برگ بدون شمارش دوبارهٔ والد/فرزند)، پیوست خصوصی `File` (`is_private=1`)، و مغایرت بانکی بومی داخل پنل از طریق `Bank Transaction` + `get_linked_payments` + `reconcile_vouchers`.
- **لوگوهای واقعی بانک‌های ایرانی:** ۲۸ لوگوی SVG خالص، بررسی‌شده و آفلاین در `frontend/public/brand/banks/` (مستند منبع و مجوز در `frontend/docs/BANK_LOGO_INVENTORY.md`) با کامپوننت مشترک `FzBankLogo.vue` و fallback استاندارد `i-lucide-landmark` برای بانک ناشناخته یا خطای بارگذاری.
- **اتصال یکپارچه:** دکمه‌های `ثبت دریافت وجه` در `SalesDocumentRecord.vue`، `ثبت پرداخت وجه` در `PurchaseDocumentRecord.vue` و بخش مجوزمحور «سوابق دریافت/پرداخت» با شروع سریع در `CustomerRecord.vue` (مشتری و تأمین‌کننده).
- **شکاف‌های واقعی و موارد نیازمند تأیید مالک (بدون دکمهٔ ساختگی):**
  - **HRMS نصب نیست** (`Employee Advance: false`, `Expense Claim: false`). تنخواه فعلاً بر پایهٔ **مدل ۱** (حساب نقدی تحت کنترل شرکت با شارژ/بازگشت داخلی) فعال است. ثبت مستقیم هزینهٔ تنخواه، تعیین مسئول، سقف مجاز و حداقل مانده هشدار نیازمند تأیید مدل مالی و Schema حداقلی توسط مالک است.
  - **چرخه کامل چک ایرانی (صیادی):** ERPNext v15 فقط چک در `Payment Entry` (`reference_no`, `reference_date`, `clearance_date`) دارد. ثبت چک پایه داخل پنل فعال است و چرخهٔ کامل (دریافت‌شده ← در جریان وصول ← وصول‌شده ← برگشتی/واگذارشده/عودت‌شده) نیازمند تأیید DocType چک و حساب‌های واسط توسط مالک و حسابدار است.
  - شرکت `Ati farzam Co.` فعلاً هیچ `Bank`، `Bank Account` یا حساب بانکی برگ ندارد و در `Mode of Payment` فقط `Cash` حساب پیش‌فرض دارد.
- **شواهد:** `node scripts/check.mjs --quick` (۱۳۷/۱۳۷ تست واحد + Typecheck + whitespace)، تراکنش Rollback واقعی `scripts/verify-treasury-transaction.py` (۷/۷ PASS بدون باقی‌مانده در DB)، `node frontend/scripts/verify-treasury.mjs` (۳۲۰/۳۹۰/۷۶۸/۱۴۴۰ × روشن/تاریک + بارگذاری لوگوهای واقعی بانک + بررسی نبود لینک خروجی به `/__frappe/`). تصاویر در پوشهٔ موقت `farzam-treasury`. Commit/Tag/Push انجام نشد.

## MISSION 08.01 — فاکتور اختصاصی فرزام (Farzam Signature Invoice)

- **قالب واحد و موتور PDF:** قالب سرورمحور `print/farzam_signature_invoice/{farzam_signature_invoice.html,renderer.py,test_renderer.py}` مبتنی بر `Sales Invoice` استاندارد ERPNext v15 (بدون DocType موازی، بدون تغییر هسته/Schema و بدون LLM). هر دو پیش‌نمایش HTML و خروجی PDF از همان قالب واحد و با **WeasyPrint 70.0** موجود در کانتینر `farzam-local-backend-1` تولید می‌شوند (`URLFetcher(allowed_protocols=("data",), allow_redirects=False)` کاملاً آفلاین).
- **فونت اصلی و هویت بصری:** تمام متن‌ها، اعداد، کدها، پاورقی و سریال/IMEI با **فونت اصلی `Peyda`** (`400`/`500`/`600`/`700` و بدون هیچ fallback/DejaVu) جاسازی‌شده به‌صورت `data:` رندر می‌شوند؛ `lockup-dark.svg` و `brand-wedge-orange.svg` محلی، `#102333` Petrol Navy و `#F26422` / `#B8430B` محدود، بوم همیشه سفید در تم روشن و تاریک، ارقام فارسی و ایزولهٔ LTR برای کدها، شبا، سریال و علامت منفی.
- **مسیر مجوزمحور و امنیت:** میان‌افزار محلی `frontend/scripts/signature-invoice-middleware.mjs` روی `/__farzam_invoice/:name` کوکی واقعی کاربر را به ERPNext ارسال و مجوز `read` + `has_permission('print')` را کنترل می‌کند (بدون Administrator bypass)، هدرهای CSP سخت‌گیرانه اعمال می‌کند، و در فاز `farzam_erp` مستقیماً به متد `@frappe.whitelist()` منتقل می‌شود. در `renderer.py` خروجی HTML و رشته‌های CSS `@page` (`css_str` با `Markup`) escape می‌شوند و واترمارک `پیش‌نویس`/`ابطال‌شده` با کلیدهای نمایشی قابل حذف نیست.
- **اتصال به ماژول‌ها:** `FzInvoicePreviewModal.vue` (پیش‌نمایش `<iframe>` سفید، بزرگ‌نمایی موبایل، دریافت `Farzam-Invoice-<NAME>.pdf` با retry، چاپ و تنظیمات نمایشی `serials`, `unit`, `payment`, `words`, `remarks`, `settlement`, `signatures`, `terms`)؛ دکمه‌های پیش‌نمایش/PDF در فهرست `/app/sales`؛ جریان `ثبت نهایی فروش` و `ثبت فروش و صدور فاکتور` در `SalesDocumentRecord.vue` (اگر PDF خطا بدهد فروش ثبت‌شده حفظ و دکمهٔ «دریافت دوباره PDF» بدون ثبت مجدد نمایش داده می‌شود، و خطای شبکه روی ثبت نهایی با `uncertainSubmit` قفل می‌شود)؛ بخش‌های مجوزمحور «فاکتورهای فروش» در `CustomerRecord.vue` و `ItemRecord.vue`.
- **یافته‌های داده واقعی (بدون جعل):** شرکت `Ati farzam Co.` فعلاً `tax_id`، `registration_details`، تلفن، وب‌سایت، نشانی، Letter Head و حساب بانکی فعال ندارد؛ الگوی ارزش افزودهٔ ۱۰٪ فروش در ERPNext هنوز تعریف نشده؛ `Print Settings` روی `allow_print_for_cancelled: 0` است؛ و `Serial No` فیلد `IMEI` مجزا ندارد.
- **شواهد:** ۹ نمونه PDF واقعی (شامل ۷ سناریوی الزامی، پیوست ۵۰۰ سریال و برگشت از فروش) در پوشهٔ موقت `farzam-signature-invoices` تولید و بصری بررسی شدند (`Peyda` خالص + متن فارسی منطقی قابل جستجو). تست‌های واحد `test_renderer.py`، `verify-signature-invoice.mjs` (۳۲۰/۳۹۰/۷۶۸/۱۴۴۰ × روشن/تاریک + جریان خطای PDF بدون ثبت مجدد + ۴۰۱/۴۰۰)، `verify-sales.mjs` (۶/۶)، `verify-items.mjs`، `verify-customers.mjs` و `check.mjs --quick`/`--full` پس از تغییرات اجرا شدند. Commit/Tag/Push انجام نشد.

## MISSION 07.01 — فروش ساده‌شده

- **دو بخش اصلی:** فهرست `/app/sales` و فرم/پروندهٔ `/app/sales/new` و `/app/sales/:id` مبتنی بر `Sales Invoice` استاندارد ERPNext v15 با `Update Stock` برای کالاهای انبارشونده و بدون عملیات انباری برای لایسنس و خدمات. مسیرهای `Sales Order`، `Quotation` و `Delivery Note` در رابط اصلی قرار نگرفتند ولی امکانات استاندارد بک‌اند دست‌نخورده‌اند.
- **فهرست و تفکیک وضعیت‌ها:** جستجوی شماره فاکتور/مشتری، فیلتر مشتری، بازهٔ زمانی شمسی، **وضعیت سند** (`پیش‌نویس`/`ثبت‌شده`/`برگشت از فروش`/`لغوشده`) و **وضعیت تسویه** (`تسویه‌نشده`/`تسویه جزئی`/`تسویه‌شده`/`سررسید گذشته`) به‌صورت کاملاً جداگانه، صفحه‌بندی سمت سرور، جدول کامل دسکتاپ بدون اسکرول افقی (بهبود سقف عرض بدنهٔ پوسته به `max-w-7xl` و چیدمان فشردهٔ ستون‌ها)، کارت موبایل و عملیات `FzListActions`. مبلغ تسویه‌شده از `grand_total - outstanding_amount` خوانده می‌شود تا پرداخت‌های `Payment Entry` درست نمایش داده شوند.
- **فروش ترکیبی و سریال/IMEI:** ثبت ردیاب سریال‌دار، کالای عادی، لایسنس غیرانبارشونده و خدمات در یک فاکتور مشترک؛ نمایش موجودی واقعی `Bin`، انتخاب انبار مبدأ، قیمت پایه از `Item Price`/`Price List` (بدون تغییر خودکار قیمت پایه)، ورود گروهی سریال با `SerialBulkInput` و انتخابگر چندتایی جدید `FzSerialPickerModal` (با جلوگیری از سریال تکراری درون ردیف و بین ردیف‌ها، حذف خودکار سریال‌های نامرتبط هنگام تغییر انبار/کالا و حفظ صفرهای ابتدایی).
- **اتصال به انبار، مشتری و مالی:** لینک تماس و نشانی `Contact`/`Address` مشتری، نمایش اسناد انباری مرتبط (`Stock Ledger Entry`)، سوابق پرداخت (`Payment Entry`)، اسناد برگشت از فروش (`is_return=1`, `return_against`) و چاپ استاندارد (`/__frappe/printview`). در ماژول انبار نیز `movementSourceRoute` و `InventorySerialsPanel.vue` به `/app/sales/:id` و مشتری مرتبط متصل شدند.
- **یافتهٔ مهم مالیاتی و فیلدهای تاریخ لایسنس:** در ERPNext محلی برای شرکت `Ati farzam Co.` فعلاً هیچ `Sales Taxes and Charges Template` با نرخ ۱۰٪ وجود ندارد و فقط الگوی تاریخی ۷٪ (`Iran Tax - AFC`) فعال است؛ مطابق قاعدهٔ عدم حدس نرخ، کلید ارزش افزوده غیرفعال نگه داشته شده و ثبت نهایی فاکتور دارای الگوی مالیاتی غیرتأییدشده با پیام فارسی مسدود می‌شود. برای تاریخ شروع/پایان لایسنس نیز فیلدهای استاندارد `service_start_date`/`service_end_date` روی `Sales Invoice Item` وجود دارند و هیچ Custom Field یا Subscription System بدون تأیید مالک ایجاد نشد.
- **تأیید و اصلاحات:** در تست مرورگر یک خطای واقعی Reka UI (`value: ''` در `<USelect>` تماس/نشانی)، یک نیاز عرض دسکتاپ جدول فروش و کوتاه‌شدن متن «درصد» روی موبایل شناسایی و رفع شدند. `node scripts/check.mjs --quick`، `node scripts/check.mjs --full`، `node frontend/scripts/verify-sales.mjs` (۶ ترکیب عرض/تم + انتخابگر سریال + برگشت + خطای API و مجوز)، `node frontend/scripts/verify-inventory.mjs` و `scripts/verify-sales-transaction.py` (تراکنش Rollback واقعی ERPNext برای ترکیبی، تخفیف+ارزش افزودهٔ ۱۰٪، سریال+مشتری+GL متوازن، لایسنس/خدمت بدون SLE، بیش‌فروش/تکراری/بازفروش، برگشت سریال‌دار، لغو، پرداخت جزئی و مجوز) موفق شدند. تصاویر در `farzam-sales` مسیر موقت سیستم‌اند. Commit/Tag/Push انجام نشد.

## MISSION 06.01 — مدیریت انبار و موجودی

- **ساختار یکپارچه:** صفحهٔ `/app/inventory` با پنج بخشِ مبتنی بر مجوز (`موجودی کالاها`, `سریال و IMEI`, `عملیات انبار`, `گردش کالا`, `مدیریت انبارها`)، پروندهٔ موجودی کالا `/app/inventory/items/:id` و فرم/سند عملیات انبار `/app/inventory/operations/:kind/:id` (`receipt`, `issue`, `transfer`, `reconciliation`) متصل به App Shell.
- **موجودی و ارتباط با کالاها:** فهرست کالاهای انبارشونده از `Item`، `Bin` و `Item Reorder` با جستجو، فیلتر گروه/انبار/وضعیت (موجود، بدون موجودی، کم‌موجودی فقط از `Item Reorder` واقعی)، صفحه‌بندی سمت سرور، جدول/کارت و نمایش کالاهای با موجودی صفر بدون ادغام واحدهای متفاوت و بدون ورود خدمات. در `ItemRecord.vue` برای کالاهای انبارشونده بخش جمع‌وجور «موجودی انبار» (با مجوز `Bin`) و دسترسی مستقیم به پروندهٔ موجودی و گردش کالا اضافه شد.
- **سریال، IMEI و ثبت گروهی:** مبتنی بر `Serial No`، `Serial and Batch Bundle` و `Serial and Batch Entry` استاندارد ERPNext v15. کامپوننت مشترک `SerialBulkInput.vue` و `serialInput.ts` در خرید (`PurchaseDocumentRecord.vue` / `FzDocumentItems.vue`) و عملیات انبار (`StockOperationRecord.vue`) ورود دستی، Paste چندخطی/Excel و بارکدخوان صفحه‌کلیدی را با حفظ صفرهای ابتدایی، حذف خطوط خالی، شمارش لحظه‌ای، جلوگیری از تکرار و تطبیق تعداد پشتیبانی می‌کند. وضعیت‌های `در انبار`, `برگشتی`, `فروخته‌شده`, `خارج از انبار`, `مصرف‌شده` و `منقضی` از وضعیت واقعی `Serial No` و تاریخچهٔ `Serial and Batch Entry` استخراج می‌شوند.
- **محدودیت IMEI:** بررسی فرادادهٔ `Serial No` در ERPNext v15 تأیید کرد که تنها فیلد شناسهٔ استاندارد `serial_no` است و فیلد مستقلی برای `IMEI` ندارد؛ فعلاً شناسهٔ دستگاه در `Serial No` ثبت می‌شود و ثبت همزمان IMEI و شماره سریال مستقل روی یک دستگاه نیازمند Custom Field با تأیید مالک است (بدون تغییر Schema).
- **عملیات مستقل، گردش کالا و انبارها:** ورود/خروج/انتقال با `Stock Entry` و اصلاح موجودی با `Stock Reconciliation` (پیش‌نویس، ویرایش، ثبت نهایی، لغو، حذف پیش‌نویس، کنترل حساب‌ها/مرکز هزینه/سال مالی و پیش‌کنترل موجودی/سریال). گردش فقط‌خواندنی از `Stock Ledger Entry` با بازهٔ زمانی شمسی و پیوند به سند مبنا. مدیریت `Warehouse` با حذف انبار گروهی/غیرفعال از فهرست عملیات و مسدودسازی حذف/غیرفعال‌سازی انبار دارای موجودی یا سابقه.
- **بازآزمایی:** `node scripts/check.mjs --quick` (شامل `inventory-regression.test.mjs`)، `node scripts/check.mjs --full`، `node frontend/scripts/verify-inventory.mjs` (۶ ترکیب عرض/تم در ۳۲۰/۳۹۰/۱۴۴۰ + خرید سریال‌دار + خطای API و مجوز)، `node frontend/scripts/verify-purchasing.mjs`، `node frontend/scripts/verify-items.mjs --mock-only` و `Get-Content -Raw scripts/verify-inventory-transaction.py | docker exec -i farzam-local-backend-1 env/bin/python -` (تراکنش Rollback واقعی ERPNext برای `Bin`/`Item`/`Purchase Invoice`/`Stock Entry`/`Stock Reconciliation`/`Serial No`/`Serial and Batch Bundle`/`Stock Ledger Entry`/`Warehouse` و مجوز). تصاویر در `farzam-inventory` در مسیر موقت سیستم‌اند. تست حساب غیرادمین واقعی و تأیید بصری مالک بازند؛ Commit/Push انجام نشد.

## MISSION 04.04 — تفکیک فرم کالا و خدمت

- هر دو فرم از همان `ItemRecord.vue` با پراپ `kind` (`product`/`service`) استفاده می‌کنند؛ عنوان، برچسب‌ها، گزینه‌های گروه، اعتبارسنجی و پیام‌ها بر اساس نوع تنظیم می‌شوند. فرم کالا «ثبت کالای جدید»/«ثبت کالا» با کالای انبارشوندهٔ پیش‌فرض و امکان ثبت کالای غیرانبارشونده است؛ فرم خدمت «ثبت خدمت جدید»/«ثبت خدمت» است و بخش انبار/شماره سریال را اصلاً ندارد. عنوان‌ها و بخش‌ها در ویرایش و پرونده نیز بر اساس نوع تفکیک می‌شوند.
- طبقه‌بندی موجود ERPNext: `Item` فیلد بومی کالا/خدمت ندارد و `is_stock_item` وضعیت انبار است، نه نوع. تنها تفکیک پایدار موجود، گروه برگ `Services` در درخت `Item Group` است؛ گروه‌های محصول همهٔ برگ‌های دیگر هستند. بنابراین کالای غیرانبارشونده در گروه محصول، کالا می‌ماند. خدمت هنگام ارسال همیشه با `is_stock_item=0`، `has_serial_no=0`، `serial_no_series=null` و بدون انبار پیش‌فرض ارسال می‌شود.
- محدودیت: گروه‌های خدمت سفارشی یا زیرگروه‌های `Services` شناسایی نمی‌شوند و تفکیک مستقل از گروه در ERPNext به فیلد یا گروه جدید نیاز دارد که بدون تأیید مالک ساخته نشد.
- بازآزمایی: `node scripts/check.mjs --quick` (PASS)، `node --test frontend/scripts/item-regression.test.mjs` (۱۸ تست PASS)، `node frontend/scripts/verify-items.mjs --mock-only` (شش ترکیب عرض/تم، فرم و پروندهٔ کالا و خدمت، کالای غیرانبارشونده، سریال و عملیات فهرست PASS). تصاویر به‌روز در پوشهٔ `farzam-items` مسیر موقت سیستم شامل `service-form`، `service-record` و `product-nonstock-record` هستند. Commit/Push انجام نشد.

## MISSION 05.02 — ساده‌سازی خرید

- رابط خرید به یک فهرست `/app/purchasing` و یک فرم ثبت/نمایش `/app/purchasing/new` و `/app/purchasing/:id` با سند استاندارد `Purchase Invoice` محدود شد. مسیرهای قدیمی ۰۵.۰۱ به مسیرهای تازه هدایت می‌شوند؛ دکمهٔ «ثبت قلم جدید» و صفحات مستقل سفارش خرید و رسید خرید از رابط اصلی حذف شدند، اما DocTypeها و اسناد قبلی در ERPNext دست‌نخورده‌اند.
- فرم شامل تأمین‌کننده، تاریخ خرید، شماره فاکتور اختیاری، انبار مقصد برای اقلام انبارشونده، ردیف‌های کالا/خدمت با واحد، تعداد، قیمت واحد و جمع ردیف، کلید سادهٔ ارزش افزوده، شرح اختیاری، جمع‌ها، ذخیرهٔ پیش‌نویس و ثبت نهایی است. قیمت‌ها به تومان وارد و به ریال ارسال می‌شوند؛ جمع ردیف و جمع اقلام به‌صورت اعشاری دقیق پیش‌نمایش داده می‌شوند و ارزش افزوده و جمع نهایی فقط از ERPNext خوانده می‌شوند.
- ارزش افزوده فقط با الگوی فعال تأییدشده (یک ردیف `On Net Total`، `Add`، ۱۰٪، غیر Valuation با شرح یا حساب حاوی «ارزش افزوده» یا VAT) روشن می‌شود؛ در نبود آن یا نقص تنظیمات مالی، ثبت نهایی با پیام فارسی مشخص مسدود می‌شود. الگوی تاریخی ۷٪ در ERPNext حفظ شده است.
- فیلدهای Float به‌صورت عدد JSON ارسال می‌شوند. هنگام نیاز به به‌روزرسانی موجودی، انبار مقصد روی همهٔ ردیف‌ها اعمال می‌شود؛ خرید فقط غیرانبارشونده `update_stock=0` دارد؛ ردیف متصل به رسید خرید (Purchase Receipt) مجبور به `update_stock=0` و حفظ انبار قبلی می‌شود.
- فهرست خریدها دکمه‌های مشاهده، ویرایش و حذف را برای همهٔ ردیف‌ها دارد؛ ویرایش و حذف فقط برای پیش‌نویس فعال‌اند و برای سند ثبت‌شده یا بدون مجوز غیرفعال با راهنمای فارسی نمایش داده می‌شوند. حذف پس از تأیید و با پیام فارسی برای وابستگی‌های ERPNext است.
- درخواست افزون مالک: همان دکمه‌های مشاهده/ویرایش/حذف به فهرست کالاها و خدمات اضافه شد. ویرایش با `?edit=1` پنجرهٔ ویرایش را باز می‌کند؛ حذف پس از تأیید با `DELETE /api/resource/Item/{name}` انجام می‌شود و خطای `LinkExistsError` پیام «اسناد یا اطلاعات مرتبط» دارد؛ کاربر فقط‌خواندنی فقط دکمهٔ مشاهده را می‌بیند.
- بازآزمایی: `node scripts/check.mjs --quick`، `node --test frontend/scripts/purchase-regression.test.mjs frontend/scripts/item-regression.test.mjs`، `node frontend/scripts/verify-purchasing.mjs`، `node frontend/scripts/verify-items.mjs --mock-only` (شامل عملیات فهرست در ۱۴۴۰، ۷۶۸ و ۳۹۰) و ارسال UTF-8 فایل `scripts/verify-purchasing-transaction.py` به `docker exec -i farzam-local-backend-1 env/bin/python -`. آزمون‌های مرورگر فقط دادهٔ شبیه‌سازی‌شده دارند؛ تصاویر در `farzam-purchasing` و `farzam-items` در مسیر موقت سیستم‌اند.
- نتیجه: Quick، ۲۳ آزمون واحد خرید/کالا، مرورگر خرید در ۳۲۰/۳۹۰/۱۴۴۰ و هر دو تم، و آزمون تراکنشی Rollback موفق شدند. آزمون واقعی ERPNext شناسایی الگوی تأییدشدهٔ ارزش افزوده، جزئیات قلم/UOM، پیش‌نویس ترکیبی کالا+خدمت+لایسنس (خالص ۵۳۵٬۰۰۰، ارزش افزوده ۵۳٬۵۰۰، نهایی ۵۸۸٬۵۰۰)، ویرایش (۷۲۶٬۰۰۰)، جستجوی سرور، ثبت نهایی با یک Stock Ledger Entry برای کالای انبارشونده (۳۰ عدد)، GL متوازن و حساب پرداختنی، خرید فقط غیرانبارشونده بدون SLE، حذف پیش‌نویس و نبود باقی‌مانده پس از Rollback را تأیید کرد. تأیید بصری مالک و آزمون با نقش عملیاتی واقعی باز است. Commit/Push انجام نشد.

## RELEASE.02 — بررسی انتشار

- توقف قبلی Foundation در آزمون تقویم و اعتبارسنجی مبلغ Playground رخ داد. فاصله‌های ناخواسته در متن روزها و تبدیل خاموش جداکننده اصلاح شدند. خروجی شکست مراحل اکنون هنگام اجرا گزارش می‌شود. خطای کدگذاری گزارش قبلی مربوط به چاپ فارسی توسط پوشش موقت Python در Windows بود و اجرای مستقیم Node به آن پوشش وابسته نیست.
- بازآزمایی RELEASE.02: آزمون واحد مبلغ و قیمت ۲۳ مورد موفق، آزمون مرورگر کالا با Mock موفق، Foundation مستقل و Full Check موفق شدند. اجرای قبلی Full در شرایط اجرای هم‌زمان چند آزمون مرورگر ناموفق شد.
- فایل‌های Peyda در `frontend/public/brand/fonts/` تجاری‌اند. مجوز استفاده توسط مالک اعلام شده و حق انتشار سورس عمومی نیاز به مستند قراردادی دارد. برای استفادهٔ داخلی، دامنه و شمار کاربران باید با مجوز خریداری‌شده تطبیق داده شوند. https://noonfont.com/about-licenses
- دادهٔ `frontend/src/data/iran-cities.json` مشتق دادهٔ GPL-3.0 است و متن مجوز در فایل مجاور موجود است. باندل تولیدی اعلامیهٔ مجزا ندارد. شرایط انتشار سورس و باندل و دامنهٔ تعهدات GPL باید پیش از توزیع بررسی شود. https://github.com/sajaddp/list-of-cities-in-Iran/blob/0c3b77bb294b7a9c45ce6cd815a107b8065b6192/LICENSE

## UX.03.1 و UX.04 — فرم‌ها، پرونده‌ها و بازخورد مالک

- نوار دسکتاپ وضعیت جمع‌شده را با شناسهٔ ثابت Nuxt UI بین میز کار، فهرست، پرونده و بارگذاری دوباره حفظ می‌کند. کنترل صفحه‌کلید و عرض جمع‌شده در آزمون مرورگر بررسی می‌شوند.
- ثبت ناموفق، کنترل نامعتبر نخست را با خطای فارسی در محدودهٔ دید فرم قرار می‌دهد. ویرایش مشتری، تأمین‌کننده، کالا، تماس، نشانی و قیمت از پنجرهٔ مشترک استفاده می‌کند.
- نشانی ایران از فهرست محلی ۳۱ استان و ۱٬۴۷۹ ترکیب یکتای استان و نام شهر استفاده می‌کند. منبع ۱٬۴۸۱ شهر تا پایان ۱۴۰۴ دارد و دو نام تکراری درون استان در فیلدهای متنی استاندارد ERPNext با یک برچسب نمایش داده می‌شوند. سطر دوم از فرم حذف شده و مقدار قبلی آن در نمایش و ذخیره حفظ می‌شود. [منبع داده و مجوز](../frontend/src/data/iran-cities.LICENSE)
- پروندهٔ کالا به مشخصات پایه، خرید و فروش و موجودی، و قیمت‌ها تفکیک شد. مبلغ هنگام تایپ گروه‌بندی می‌شود. قیمت فروش آخرین تاریخ شروع خرید همان کالا و واحد را از فهرست‌های فعال ریالی نمایش می‌دهد. روز در تقویم شمسی نشان دارد و انتخاب پیشنهادی فقط با ذخیرهٔ قیمت اعمال می‌شود.
- الگوهای پرونده، عملیات و تغییر نوع نمایش در Playground موجودند. کنترل زندهٔ مبلغ و انتخاب تاریخ شمسی نیز در بخش ورودی‌ها نمونه دارند.
- برای بازآزمایی، `node scripts/check.mjs --quick`، `node frontend/scripts/verify-customers.mjs`، همان فرمان با `--suppliers`، و `node frontend/scripts/verify-items.mjs --mock-only` را اجرا کنید. آزمون متمرکز سایدبار با `--sidebar-only` اجرا می‌شود. در صورت تفاوت میزبان Vite، متغیر `FARZAM_VERIFY_URL` را تنظیم کنید. تصاویر در پوشه‌های `farzam-customers`، `farzam-suppliers` و `farzam-items` در مسیر موقت سیستم هستند. نوشتن و حذف در مرورگر با دادهٔ آزمایشی Mock انجام می‌شود. فیلترهای خواندن تاریخ مرجع در ERPNext محلی نیز بررسی شدند.
- Quick و هر سه آزمون Chromium در عرض‌های ۳۲۰، ۳۹۰ و ۱۴۴۰ و هر دو تم موفق شدند. آزمون‌های مشتری مجوز و وابستگی در حذف، جستجوی شناسه‌ها و حفظ فیلترها را پوشش دادند. آزمون قیمت، انتخاب روز مرجع خرید و ثبت آن فقط پس از ذخیرهٔ فروش را پوشش داد.

### استعلام شناسهٔ ملی

- [پایگاه اطلاعات اشخاص حقوقی سازمان ثبت](https://ilenc.ssaa.ir/) مرجع جستجوی دستی است. دسترسی مستقیم از محیط پژوهش و مستند رسمی API عمومی آن تأیید نشد. راهنمای مؤسسهٔ مالکیت فکری سوئیس جستجو با شناسه، نام و شمارهٔ ثبت و فرم دارای تصویر امنیتی را نشان می‌دهد. [راهنمای تصویری](https://www.ige.ch/fileadmin/user_upload/recht/entwicklungszusammenarbeit/IPI_Farsi_Booklet_2023.pdf#page=24)
- احرازینو برای شناسهٔ ۱۱ رقمی، نام، شناسه، شماره و تاریخ ثبت و تاریخ پایان دورهٔ فعالیت را مستند کرده است. وضعیت ثبتی صریح و کد فعال/منحل در پاسخ مستند نیست. تعرفهٔ مشاهده‌شده در صفحهٔ اختصاصی ۵٬۶۰۰ تومان برای هر فراخوان با حداقل شارژ ۱٬۰۰۰٬۰۰۰ تومان است و پاسخ «رکورد یافت نشد» هم هزینه دارد. حساب تجاری و کلید لازم است و سقف نرخ و تعرفهٔ حساب باید پیش از خرید بررسی شوند. [صفحهٔ سرویس](https://ehrazino.com/api/business/company-inquiry/) · [مستندات API](https://ehrazino.com/api/docs/)
- اتصال، ارسال شناسه و خرید در انتظار تأیید مالک است. قبل از انتخاب سرویس باید پوشش فعال/منحل، خطاهای مرجع، نگهداری داده و شرایط قرارداد تأیید شوند. وضعیت ثبتی مستقل از وضعیت فعال/غیرفعال مشتری در ERP است.

## مأموریت ۰۴.۰۳ — دقت قیمت کالا

- طبق تأیید مالک، فقط ثبت و ویرایش Item Price به بازهٔ صفر تا ۱۰٬۰۰۰٬۰۰۰٬۰۰۰ ریال صحیح محدود است. ورودی تومان حداکثر یک رقم اعشار دارد و مبالغ نامعتبر پیش از درخواست رد می‌شوند. مقادیر قدیمی خارج از این دامنه همچنان نمایش داده می‌شوند. محدودیت در رابط فرزام اعمال می‌شود و تنظیمات حسابداری و ERPNext را تغییر نمی‌دهد. آزمون واقعی ذخیره و بازخوانی صفر، یک، ۹٬۹۹۹٬۹۹۹٬۹۹۹ و ۱۰٬۰۰۰٬۰۰۰٬۰۰۰ ریال با Rollback و آزمون رگرسیون مرزها موفق شدند.

## مأموریت ۰۴.۰۲ — رفع پنج یافتهٔ بازبینی ۰۴.۰۱

- خرید/فروش/نوع: `is_purchase_item` و `is_sales_item` استاندارد در فرم، اعتبارسنجی، پیلود ایجاد/ویرایش و آزمون REST سیم‌کشی شدند. ERPNext فیلد استاندارد جداگانه‌ای برای «خدمت» ندارد؛ «غیرانبارشونده» با «خدمت» یکی نیست و لایسنس/اشتراک هم می‌تواند غیرانبارشونده باشد. تفکیک صریح «خدمت» با فیلد سفارشی نیازمند تأیید مالک است و در این مأموریت انجام نشد.
- قیمت و دقت در ۰۴.۰۲ (محدودهٔ ثبت با ۰۴.۰۳ جایگزین شد): مدیریت قیمت فقط برای Price Listهای فعال و `IRR` فعال است؛ ردیف‌های غیر `IRR` فقط‌خواندنی‌اند و ارز واقعی رکورد در نمایش استفاده می‌شود. نرخ‌های اعشاری ریال/تومان به‌صورت رشتهٔ اعشاری دقیق و بدون گرد کردن با سقف `DECIMAL(21,9)` (۱۲ رقم صحیح و ۹ رقم اعشار) ارسال و نمایش داده می‌شوند. محدودیت: Frappe هنگام تبدیل JSON به float در مرز حداکثری مانند `999999999999.999999999` ممکن است گرد کند؛ آزمون تراکنشی مقادیر `12.123456789`، `0.000000001`، `12.5`، `999999999.123` و `999999999999` را عیناً در DB تأیید کرد.
- مجوزها: بارگیری Item Group، UOM و انبار از Company/Global Defaults جدا شد؛ خطای `403` شرکت‌ها ثبت سریع کالا و بارگیری گزینه‌ها را متوقف نمی‌کند. مجوزهای استاندارد ERPNext تغییر نکردند و آزمون Item Manager بدون مجوز Company با پاسخ `403` شبیه‌سازی شد.
- تصاویر: پروکسی هم‌مبدأ فایل‌ها در Vite از کنترل دسترسی Frappe استفاده می‌کند. آزمون مرورگر از مسیر خصوصی ساختگی و دادهٔ mock استفاده می‌کند و آزمون تراکنشی مجوز فایل خصوصی را با fixture در حافظه بررسی می‌کند.
- رابط: `Nos`/`Hour` فقط در نمایش به «عدد»/«ساعت» ترجمه شدند و مقدار ذخیره‌شده دست‌نخورده است؛ کد کالا در فهرست دسکتاپ و موبایل نمایش داده می‌شود؛ پروندهٔ کالا فشرده‌تر و خوانا شد؛ ناوبری موبایل سه مقصد اصلی، دکمهٔ «منو» و دسترسی به کشوی موجود بدون بریدگی عنوان دارد و Design System حفظ شد.
- شواهد:
  - `node scripts/check.mjs --quick` → همهٔ کنترل‌ها PASS شامل Typecheck و ۲۱ تست واحد `localization`/`item-regression`.
  - `node scripts/check.mjs --full` → هر ۹ کنترل PASS شامل Production build، HTTP `/` و `/login`، `frappe.ping` و Foundation (`116.15s`، `failures: []`).
  - `node frontend/scripts/verify-items.mjs` → PASS برای پروکسی واقعی فایل‌ها، شش ترکیب عرض/تم (`320`، `390`، `1440` روشن/تاریک)، خطای `403` شرکت و ثبت سریع، و خطا/اعتبارسنجی/مجوز/جستجو/صفحه‌بندی/تصاویر. تصاویر در `C:/Users/PC-01/AppData/Local/Temp/farzam-items` و فایل عمومی موقت حذف و `404` تأیید شد.
  - `Get-Content -Raw scripts/verify-item-transaction.py | docker exec -i farzam-local-backend-1 env/bin/python` → PASS برای پرچم‌ها، Item Defaults، دقت `Decimal(21,9)`، مجوزها، فایل خصوصی و Rollback؛ هیچ رکورد آزمایشی باقی نمانده و پوشهٔ `public/files` خالی است.
  - رگرسیون مشتریان/تأمین‌کنندگان: `verify-customers.mjs`، `verify-customers.mjs --suppliers` و هر دو حالت `verify-customer-transaction.py` PASS.
- بازبینی مالک و تصمیم دربارهٔ فیلد سفارشی «خدمت» باز است؛ هیچ Commit یا Push انجام نشده است.

## مأموریت ۰۴.۰۱ — مدیریت کالاها و خدمات

- مسیرهای `/app/items` (فهرست، جستجو، فیلتر و صفحه‌بندی سمت سرور) و `/app/items/:id` (پروندهٔ مستقل کالا/خدمت) به App Shell متصل‌اند. ثبت سریع «کالای جدید» و «خدمت جدید»، ویرایش، مدیریت قیمت‌های استاندارد و نمایش شرطی تنظیمات انبار و شماره سریال پیاده شد. آیتم منوی «کالاها و خدمات» با مجوز خواندن `Item` فیلتر می‌شود و در پروندهٔ کالا نیز مسیر فعال می‌ماند.
- فقط DocTypeهای استاندارد ERPNext v15 (`Item`، `Item Group`، `UOM`، `Item Price` و `Price List`) استفاده می‌شوند؛ بدون تغییر هسته، Custom App، Custom Field، گروه کالایی یا تنظیمات مالی جدید. فقط Price Listهای فعال `Standard Buying` و `Standard Selling` با ارز `IRR` و UOMهای فعال از API خوانده می‌شوند. مبلغ در رابط به تومان نمایش/ورودی می‌گیرد و به `price_list_rate` ریالی (IRR) ذخیره می‌شود؛ تبدیل اعشاری دقیق و بدون گرد کردن است.
- فرادادهٔ واقعی: `Item.autoname = field:item_code`، الزامی‌های سرور `item_code`، `item_group`، `stock_uom`؛ `item_name` در UI الزامی است؛ `description`، `image`، `disabled`، `is_stock_item`، `has_serial_no`، `serial_no_series`، `is_purchase_item`، `is_sales_item` و `item_defaults` استانداردند. `Item Price` الزامی‌های `item_code`، `uom`، `price_list`، `price_list_rate` و پیش‌فرض `valid_from` امروز دارد. خطای تکراری `ItemPriceDuplicateItem` با پیام فارسی مدیریت می‌شود. مجوزهای واقعی: `Item Manager` ایجاد/ویرایش Item؛ فقط `Sales Master Manager` و `Purchase Master Manager` ایجاد/ویرایش/حذف Item Price.
- در ویرایش، `item_code` ارسال نمی‌شود و `item_defaults` با حفظ ردیف شرکت‌های دیگر و به‌روزرسانی ردیف شرکت پیش‌فرض ذخیره می‌شود. تصویر خارجی موجود در DB بدون تغییر دست‌نخورده می‌ماند و تصویر جدید فقط با مسیر نسبی محلی امن (`/...`، بدون `//`، `\` یا کاراکتر کنترلی) پذیرفته می‌شود. لینک‌های `https://evil.example/...` هیچ درخواست خارجی ایجاد نکردند.
- رفع خطای Foundation: در بخش App Shell تست `verify-foundation.mjs` (نشست مصنوعی و حالت read-only)، مسیر `frappe.client.has_permission` نیز با پاسخ مجاز mock شد تا درخواست‌های جدید مجوز منو توسط route مسدودکنندهٔ تست abort نشوند و نشانگر اتصال به‌اشتباه «آفلاین» نشود. کنترل‌های موجود تست تضعیف نشدند.
- شواهد واقعی:
  - `node scripts/check.mjs --quick` → همهٔ کنترل‌ها PASS (ساختار، Git whitespace، Typecheck، ۹۴ تست Node شامل ۱۳ تست `item-regression`).
  - `node scripts/check.mjs --full` → هر ۹ کنترل PASS شامل Production build، Local HTTP `/` و `/login`، `frappe.ping` (پاسخ `pong`) و Foundation (۱۰۱٫۸۰ ثانیه، `failures: []`).
  - `node frontend/scripts/verify-items.mjs` → شش ترکیب عرض/تم (`320`، `390`، `1440` در روشن/تاریک) و سناریوهای API/خطا/اعتبارسنجی/مجوز/جستجو/صفحه‌بندی PASS؛ ۱۸ تصویر در `C:/Users/PC-01/AppData/Local/FarzamNextERP/visual-audit/items`.
  - `Get-Content -Raw scripts/verify-item-transaction.py | docker exec -i farzam-local-backend-1 env/bin/python` → ساخت/ویرایش/جستجوی واقعی Item و Item Price داخل تراکنش با Rollback و `frappe.db.commit = forbid_commit` PASS؛ شامل رد سریال برای کالای غیرانبارشونده، حفظ Item Defaults چندشرکتی، رد نسخهٔ کهنه، خطای تکراری و مجوزها.
  - رگرسیون مشتریان/تأمین‌کنندگان: `verify-customers.mjs`، `verify-customers.mjs --suppliers` و هر دو حالت `scripts/verify-customer-transaction.py` PASS.
- بازبینی بصری مالک باز است؛ هیچ Commit یا Push انجام نشده است.

## مأموریت ۰۳.۰۱ — مدیریت تأمین‌کنندگان

- فرادادهٔ ERPNext `15.129.3` تأیید کرد که `Supplier.supplier_name` و `supplier_type` الزامی‌اند. انواع نصب‌شده Company، Individual و Partnership هستند. `supplier_group` به Supplier Group وصل است. `tax_id`، `supplier_details` و `disabled` استانداردند. در خواندن واقعی API سه تأمین‌کننده و منابع مرتبط Contact و Address در دسترس بودند.
- فهرست در `/app/suppliers` و پرونده در `/app/suppliers/:id` است. ثبت سریع، صفحه‌بندی و فیلتر سمت ERPNext، ویرایش و اطلاعات مرتبط با فرم‌ها و رابط مشترک مشتریان اجرا می‌شوند. سرویس Supplier کلیدهای استاندارد خود را به فرم مشترک نگاشت می‌کند. ارتباط Contact و Address با `Dynamic Link` از نوع Supplier ثبت می‌شود.
- سه فیلد هویتی روی Supplier معادل مستقل استاندارد ندارند. پیشنهاد زیر از نوع `Data`، اختیاری و مشابه Customer است. ایجاد و افزودن به فرم به تأیید مالک وابسته است.

| عنوان | نام فنی پیشنهادی روی Supplier | کاربرد |
|---|---|---|
| کد ملی | `custom_ir_personal_national_id` | هویت تأمین‌کنندهٔ حقیقی، ۱۰ رقم با رقم کنترل |
| شناسهٔ ملی | `custom_ir_company_national_id` | هویت تأمین‌کنندهٔ حقوقی، ۱۱ رقم با رقم کنترل، مستقل از `tax_id` |
| شمارهٔ ثبت | `custom_ir_company_registration_number` | شمارهٔ رقمی سند ثبت شرکت با حفظ صفر ابتدایی |

- بازآزمایی با `node scripts/check.mjs --quick`، `node frontend/scripts/verify-customers.mjs --suppliers` و اجرای همان اسکریپت بدون گزینه برای رگرسیون مشتریان انجام شد. تست REST در ERPNext محلی با `Get-Content -Raw scripts/verify-customer-transaction.py | docker exec -i farzam-local-backend-1 env/bin/python - --suppliers` ثبت، ویرایش، پیوندها و Rollback را تأیید کرد. [تصاویر آزمون](/C:/Users/PC-01/.codex/visualizations/2026/12/24/01a2a6e7-2880-7082-b770-9f2d28922157/suppliers-03.01)
- موضوع امنیتی باز در TASKS ثبت شد. ثبت بدنهٔ درخواست در خطاهای داخلی Frappe باید برای داده‌های هویتی بررسی و با یک خطای کنترل‌شده و دادهٔ مصنوعی بازآزمایی شود.

## مأموریت ۰۲.۰۳ — فیلدهای هویتی و مسیر مستقل پرونده

- پشتیبان پیش از تغییر با `bench --site farzam.localhost backup --with-files` در `sites/farzam.localhost/private/backups/` با پیشوند `20261224_113340-farzam_localhost` ایجاد شد و آرشیوهای پایگاه داده و فایل‌ها خوانده شدند. پشتیبان حاوی دادهٔ محلی است و در مخزن قرار نمی‌گیرد.
- تعریف سه فیلد اختیاری `Data` در `scripts/install-customer-identity-fields.py` نسخه‌بندی می‌شود. در محیط مقصدِ مجاز ابتدا پشتیبان تهیه کنید و سپس در PowerShell اجرا کنید `Get-Content -Raw scripts/install-customer-identity-fields.py | docker exec -i farzam-local-backend-1 env/bin/python`. نصب اول سه فیلد ایجاد کرد و تکرار آن صفر مورد جدید و سه فیلد تأییدشده گزارش کرد.
- فهرست در `/app/customers` و پروندهٔ مستقل در `/app/customers/:id` است. ثبت سریع پس از ذخیره به پرونده می‌رود. شمارهٔ اقتصادی مستقل در `tax_id` است و قالب مالیاتی اجباری در فرم اعمال نمی‌شود. فیلدهای هویت بر اساس نوع مشتری نمایش داده می‌شوند.
- جستجوی نام و شناسهٔ داخلی و تطبیق دقیق کد ملی و شناسهٔ ملی از متد استاندارد `frappe.client.get_list` با نشست، CSRF و مجوزهای ERPNext استفاده می‌کند. عبارت جستجو در بدنهٔ POST می‌ماند و پاسخ فهرست و جدول فیلدهای هویتی را دریافت نمی‌کنند. لاگ خطای داخلی ERPNext در پاسخ‌های ۵۰۰ ممکن است اطلاعات بدنهٔ درخواست را ثبت کند. سیاست لاگ خطای سراسری Frappe برای این مأموریت تغییر نکرده است.
- ذخیره و بازیابی هر سه فیلد و حفظ صفرهای ابتدایی در تراکنش برگشت‌پذیر و جستجوی استاندارد در مرورگر واقعی تأیید شدند. `node scripts/check.mjs --quick` و `node frontend/scripts/verify-customers.mjs` برای بازآزمایی در دسترس‌اند. [تصاویر آزمون در سه عرض و هر دو تم](/C:/Users/PC-01/.codex/visualizations/2026/12/24/01a2a6e7-2880-7082-b770-9f2d28922157/customers-02.03)

## مأموریت ۰۲.۰۲ — تکمیل پروندهٔ مشتری

فرادادهٔ محیط `farzam.localhost` در تراکنش فقط‌خواندنی بررسی شد. نسخه‌ها `ERPNext 15.129.3` و `Frappe 15.132.1` هستند.

| نیاز | نگاشت و رفتار |
|---|---|
| نام، نوع، گروه، وضعیت و توضیحات | `Customer.customer_name` و `customer_type` برای ثبت سریع الزامی‌اند. `customer_group`، `disabled` و `customer_details` استانداردند. |
| شماره اقتصادی | `Customer.tax_id` از نوع `Data` است و `Sales Invoice.tax_id` آن را از `customer.tax_id` می‌گیرد. ورودی تازه به‌صورت رشته ذخیره می‌شود. قالب اشخاص حقیقی ۱۴ رقم با کد ملی معتبر و پسوند غیرصفر، حقوقی ۱۱ رقم با کنترل شناسهٔ ملی و مشارکت مدنی ۱۱ رقم است. مقادیر قدیمی بدون ویرایش یا تغییر نوع مشتری دست‌نخورده می‌مانند. [اطلاعیهٔ شمارهٔ ۳۶ سازمان امور مالیاتی](https://www.atiyehtaraz.com/tax-laws/direct-tax/art-169/circular-dcd71d4a) |
| رابط، موبایل، تلفن و ایمیل | `Contact` با `Dynamic Link` به مشتری وصل است. `is_primary_contact` رابط اصلی را تعیین می‌کند. ایمیل اصلی در `Contact Email` و موبایل و تلفن اصلی در `Contact Phone` با پرچم‌های مستقل ذخیره می‌شوند. |
| نشانی | `Address` با `Dynamic Link` به مشتری وصل است. `country`، `state`، `city`، `address_line1/2` و `pincode` استانداردند. برای ثبت نشانی، نوع، کشور، شهر و سطر اول لازم‌اند. کدپستی ایران در صورت ورود ۱۰ رقم است و `is_primary_address` نشانی اصلی را تعیین می‌کند. |

سه فیلد زیر روی `Customer` معادل استاندارد مستقل ندارند. پیشنهاد مأموریت ۰۲.۰۲ پس از تأیید مالک در ۰۲.۰۳ اجرا شد.

| عنوان | نام فنی پیشنهادی | کاربرد |
|---|---|---|
| کد ملی | `custom_ir_personal_national_id` | هویت شخص حقیقی. ۱۰ رقم با کنترل رقم پایانی. |
| شناسهٔ ملی | `custom_ir_company_national_id` | هویت شخص حقوقی. ۱۱ رقم با کنترل رقم پایانی. منبع مستقل هویتی حتی وقتی مقدار شمارهٔ اقتصادی حقوقی با آن برابر است. |
| شمارهٔ ثبت شرکت | `custom_ir_company_registration_number` | شمارهٔ مندرج در سند ثبت شخص حقوقی. رشتهٔ رقمی با طول متغیر. |

اعتبارسنجی محلی کد ملی و شناسهٔ ملی در `iranianIdentifiers.ts` پوشش آزمون دارد. ثبت شمارهٔ اقتصادی مقدار هیچ فیلد هویتی مستقلی را تعیین نمی‌کند. [کنترل کد ملی](https://www.npmjs.com/package/%40alwatr/iranian-national-code-validator) · [کنترل شناسهٔ ملی](https://stackoverflow.com/questions/68150111/how-to-validate-national-identity-shenaseh-meli-of-iranian-legal-people/68150189)

هر ذخیره فقط یک DocType را ثبت می‌کند. اگر نشانی یا تماس خطا بدهد، پروندهٔ ذخیره‌شده قابل استفاده است و ورودی بخش ناموفق در فرم می‌ماند. اگر نتیجهٔ ایجاد نامشخص باشد، فهرست بازخوانی می‌شود تا کاربر قبل از تلاش دوباره ثبت قبلی را بررسی کند.

پیشنهاد مرحلهٔ بعد، مسیر مستقل `/app/customers/:id` با پیوند مستقیم، بخش مشخصات و هویت و بخش‌های مجزای تماس و نشانی است. ثبت سریع می‌تواند از فهرست آغاز شود و بعد از دریافت شناسهٔ ERPNext به همان پرونده برود.

شواهد در `node scripts/check.mjs --quick`، `node frontend/scripts/verify-customers.mjs` و آزمون تراکنشی `scripts/verify-customer-transaction.py` قابل بازتولیدند. [تصاویر آزمون مرورگر](/C:/Users/PC-01/.codex/visualizations/2026/12/24/01a2a6e7-2880-7082-b770-9f2d28922157/customers-02.02)

## مأموریت ۰۲.۰۱ — مدیریت مشتریان

- مسیر محلی [مدیریت مشتریان](http://127.0.0.1:5173/app/customers) از App Shell در دسترس کاربران دارای مجوز خواندن `Customer` است. مجوز ایجاد و ویرایش از ERPNext بررسی می‌شود و عملیات از مسیرهای استاندارد Frappe با نشست و CSRF مشترک انجام می‌شوند. [مستند REST Frappe](https://docs.frappe.io/framework/user/en/api/rest)
- در `ERPNext 15.129.3 / Frappe 15.132.1`، نام و نوع مشتری الزامی‌اند. انواع نصب‌شده Individual، Company و Partnership هستند. گروه مشتری اختیاری و از شاخه‌های نهایی Customer Group است. وضعیت در `disabled` ذخیره می‌شود. شناسه مطابق تنظیم نام‌گذاری نصب‌شده توسط ERPNext تعیین می‌شود.
- بخش تماس از `Contact Email` و `Contact Phone` برای ایمیل و موبایل اصلی استفاده می‌کند و شماره‌ها و ایمیل‌های دیگر را هنگام ویرایش نگه می‌دارد. `Address` به نوع، سطر اول نشانی، شهر و کشور نیاز دارد. تماس و نشانی با `Dynamic Link` به مشتری وصل‌اند و هر رکورد جداگانه ذخیره می‌شود.
- خواندن واقعی فهرست، پرونده و منابع Contact و Address از مرورگر روی سرویس محلی تأیید شد. آزمون ثبت، ویرایش، اعتبارسنجی و تداخل نسخه با اجرا و Rollback در ERPNext نصب‌شده انجام شد. تست مرورگر برای نوشتن از پاسخ‌های آزمایشی استفاده می‌کند.
- فرمان‌ها: `node scripts/check.mjs --quick`، `node frontend/scripts/verify-customers.mjs`، و `Get-Content -Raw scripts/verify-customer-transaction.py | docker exec -i farzam-local-backend-1 env/bin/python`. گزینهٔ `--live-read` فقط برای خواندن واقعی است و رمز محلی را از ورودی استاندارد فرایند می‌گیرد.
- تصاویر آزمایشی فهرست، پرونده و فرم در هر دو تم و عرض‌های ۳۲۰، ۳۹۰ و ۱۴۴۰ در پوشهٔ [تصاویر مأموریت](/C:/Users/PC-01/.codex/visualizations/2026/12/24/01a2a6e7-2880-7082-b770-9f2d28922157/customers-02.01) ذخیره شده‌اند. بازبینی بصری مالک و آزمون حساب واقعی غیرادمین بازند.

## مأموریت ۰۱.۰۲ — ابزارهای مشترک بومی‌سازی رابط

- ابزارهای مشترک در `frontend/src/utils/localization.ts` قرار دارند. `parseLocalizedNumber` متن فارسی و لاتین را به رشتهٔ اعشاری لاتین تبدیل می‌کند. برای مبلغ اعشاری یا بزرگ، رشتهٔ دقیق را از زمان ورود داده حفظ کنید.
- `convertIranianAmount(input, inputUnit, 'rial')` مقدار ریالی را برای مرز API آماده می‌کند. `formatIranianAmount` برای نمایش با واحد صریح است. کلید و مقدار عددی `amountRial` در خروجی JSON جدول نمونه حفظ شده‌اند.
- `FzPersianCalendar` همان تقویم شمسی موجود است و `v-model` آن تاریخ میلادی `YYYY-MM-DD` یا رشتهٔ خالی را نگه می‌دارد. `normalizeIranianMobile` بررسی اولیهٔ ساختار را انجام می‌دهد و شمارهٔ معتبر را در قالب لاتین `+98…` برمی‌گرداند.
- نمونه‌های تعاملی در بخش «جدول، تاریخ و مبلغ» Design Playground قرار دارند. پیش‌نمایش‌ها با دادهٔ آزمایشی کار می‌کنند. تغییرات این مأموریت در شاخهٔ `antigravity/ui` محلی‌اند.
- تأیید محلی با `node --test frontend/scripts/localization.test.mjs` (۵ تست)، `node scripts/check.mjs --quick` و `node frontend/scripts/verify-foundation.mjs --data-only` (تقویم و ورودی‌ها در عرض‌های ۳۲۰، ۳۹۰ و ۱۴۴۰ در هر دو تم) انجام شد.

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

﻿### T-19 · مرحله ۱ — بررسی خواندنی مبنای ایران

منبع شواهد، سایت `farzam.localhost` در کانتینر محلی ERPNext `15.129.3` و Frappe `15.132.1`، تراکنش READ ONLY، تعریف DocTypeهای نصب‌شده و لینک‌های Workspace همین سایت بودند. هیچ تنظیم، داده، کد یا وابستگی تغییر نکرد. مسیرهای زیر برای اقدام بعدی هستند.

| موضوع | مشاهده و آمادگی | مسیر پنل استاندارد و اقدام پس از تصمیم مالک |
|---|---|---|
| تنظیم پایه | Country ایران در System Settings و Global Defaults، منطقهٔ زمانی Asia/Tehran در System Settings و ارز IRR در Global Defaults و هر دو شرکت تأیید شدند. `fa` فعال است، ولی System Settings → Language و پیش‌فرض‌های ذخیره‌شدهٔ زبان `en` هستند و برای کاربران فعال مقدار ذخیره‌شدهٔ `fa` دیده نشد. زبان جلسهٔ مرورگر مالک بررسی نشده است. | ERPNext Settings → System Settings → Language و Global Defaults → Default Currency. برای زبان ترجیحی حساب، User → Language. مقادیر فعلی طبق دستور مالک دست‌نخورده‌اند. |
| شرکت و سال مالی | شرکت پیش‌فرض `Ati farzam Co.` و شرکت Demo موجودند. شناسه مالیاتی شرکت اصلی خالی است. سال فعال `2026-2027` از 2026-06-23 تا 2027-06-22 است و جدول Companies آن خالی است. تاریخ مصوب شرکت هنوز باید تأیید شود. رکوردهای GL، فاکتور فروش و خرید و Stock Ledger مشاهده‌شده فقط متعلق به Demo هستند. | Accounting → Company → Ati farzam Co. → Tax ID. Accounting → Fiscal Year → 2026-2027 → Start Date / End Date / Companies. قبل از اصلاح تاریخ یا دامنه، وابستگی اسناد Demo بررسی شود. |
| کدینگ و حساب‌ها | Chart of Accounts از نوع Standard با ۸۲ حساب در شرکت اصلی و ۸۳ در Demo است و شمارهٔ حسابی وارد نشده است. در شرکت اصلی صندوق، دریافتنی، پرداختنی، فروش، بهای تمام‌شده، موجودی، تعدیل انبار، گردکردن و سوخت مطالبات تنظیم شده‌اند. حساب پیش‌فرض بانک خالی است و Bank Account ثبت نشده است. کدینگ عملیاتی و شماره‌گذاری، در صورت نیاز مالی، نیازمند تأیید هستند. | Accounting → Chart of Accounts → انتخاب شرکت اصلی → Account → Account Number. برای بانک، ابتدا حساب دفترکل بانکی را در Chart of Accounts تعریف و Bank Account را در Accounting → Bank Account به آن وصل کنید. سپس Accounting → Company → Accounts → Default Accounts → Default Bank Account. |
| انبار | برای شرکت اصلی یک گروه و چهار انبار فعال Stores، Finished Goods، Work In Progress و Goods In Transit وجود دارد. Stores - AFC پیش‌فرض است. ثبت دائمی موجودی فعال و حساب موجودی شرکت تنظیم است. اتصال حساب جداگانه در رکوردهای Warehouse و انبار ترانزیت پیش‌فرض شرکت خالی‌اند. | Stock → Stock Settings → Default Warehouse. Stock → Warehouse → انتخاب انبار → Account فقط در صورت نیاز به حساب جداگانه. Accounting → Company → Stock and Manufacturing → Default In Transit Warehouse در صورت نیاز به گردش ترانزیت. |
| مالیات | برای هر شرکت الگوی فعال فروش، خرید و کالا با حساب VAT و نرخ موجود ۷٪ ثبت شده است. الگوهای فروش و خرید پیش‌فرض نیستند. Tax Category و Tax Rule و انتساب Item Tax Template به کالا وجود ندارد. این بررسی انطباق نرخ را تأیید نمی‌کند. | Accounting → Sales Taxes and Charges Template / Purchase Taxes and Charges Template / Item Tax Template → انتخاب شرکت و بررسی ردیف حساب و نرخ با واحد مالی. پس از تأیید، در صورت نیاز از Is Default، Tax Category، Tax Rule و Item → Taxes استفاده شود. |

برای شروع توسعه از فرم‌های استاندارد همین نسخه استفاده شود:

- **CRM → Customer:** نام و نوع الزامی‌اند. گروه، Territory، Tax ID، Tax Category، ارز، فهرست قیمت، شرایط پرداخت و حساب‌های طرف قرارداد موجودند. تلفن و ایمیل نمایشی از Contact و نشانی از Address می‌آیند.
- **Buying → Supplier:** نام و نوع الزامی‌اند. گروه، Country، Tax ID، Tax Category، شرایط پرداخت، ارز، فهرست قیمت، حساب‌ها، Contact و Address در فرم موجودند. در Address استان، شهر و کدپستی موجود است. Contact موبایل و جدول شماره‌ها و ایمیل‌ها دارد.
- **Stock → Item:** Item Code، Item Group و Stock UOM الزامی‌اند. نام، شرح، برند، بارکد، سریال و بچ، واحدهای تبدیل، پیش‌فرض شرکتی/انبار، خرید و فروش و Taxes استانداردند. Standard Buying و Standard Selling فعال و IRR هستند. برای لایسنس/اشتراک از Item خدماتی بدون Maintain Stock و در صورت نیاز Deferred Revenue استفاده شود. شمار رکوردهای پایه ۳ Customer، ۳ Supplier و ۱۰ Item است. داده‌های موجود صرفاً بر اساس شمار، عملیاتی فرض نمی‌شوند.

**حداقل سفارشی‌سازی:** در Customer، Supplier و Item هیچ Custom Field ثبت نشده است و برای شروع مرحلهٔ ۲ فیلد یا کد جدید لازم نیست. Tax ID استاندارد می‌تواند شناسهٔ مالیاتی مصوب را نگه دارد. فقط اگر نمونهٔ واقعی اسناد نشان دهد که کد ملی اشخاص یا شناسهٔ ملی و شماره ثبت اشخاص حقوقی باید **جداگانه** از Tax ID ذخیره شوند، فیلد Data از Build → Customize Form روی DocType مربوط تعریف شود. شهر، استان، کدپستی و تماس دوباره ساخته نشوند. برای IMEI ابتدا Serial No استاندارد بررسی شود و فقط در صورت نیاز به نگهداری IMEI مستقل از سریال یا چند IMEI برای یک واحد، در مرحلهٔ انبار مدل جداگانه تعیین شود. نمایش شمسی در رابط و PDF مرحلهٔ خود بررسی شود. اعتبارسنجی پیشرفته و اتصال مؤدیان خارج از کار فعلی هستند.
