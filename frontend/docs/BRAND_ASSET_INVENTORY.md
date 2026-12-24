# Brand Asset Inventory — Farzam Next ERP

- **مرجع رسمی (Read-Only):** `https://github.com/trehsan1-creator/Atiwebsite2` (شاخه `main`)
- **مسیر ذخیره محلی:** `frontend/public/brand/`
- **پیش‌نمایش بصری آفلاین:** [brand-preview.html](brand-preview.html) *(در مرورگر باز کنید)*
- **وضعیت:** دارایی‌ها بدون تغییر فرم، نسبت ابعاد یا هویت اصلی استخراج شده‌اند. این سند **به معنی تأیید نهایی پالت، فونت، چیدمان یا طراحی هیچ صفحه ERP نیست.**

---

دو WebP سه‌بعدی تا تأیید منبع فقط محلی‌اند و در Git ثبت نمی‌شوند.

## 1. فهرست دارایی‌های استخراج‌شده (`19` فایل)

| # | نام دارایی | مسیر اصلی در `Atiwebsite2` | مسیر محلی (`public/brand/...`) | فرمت / `viewBox` / حجم | کاربرد پیشنهادی در ERP | وضعیت مجوز / مالکیت |
|---|---|---|---|---|---|---|
| 1 | نشان اصلی برند (تیره) | `public/assets/aistudio/logo_f3624f9a.svg` | `logo/brand-mark.svg` | SVG · `234.21×324.76` · 801 B | سایدبار جمع‌شده، هدر روشن | دارایی رسمی برند — نیازمند تأیید داخلی مالک |
| 2 | نشان اصلی برند (روشن) | مشتق رنگ (`#102333 → #FFFFFF`) از #1 | `logo/brand-mark-light.svg` | SVG · `234.21×324.76` · 801 B | سایدبار/پنل تیره (`#102333`) | دارایی رسمی برند (فقط تغییر fill) |
| 3 | نشان مربعی برند (تیره) | `public/assets/aistudio/af-logo.svg` | `logo/brand-mark-square.svg` | SVG · `1024×1024` · 790 B | آیکون اپ / PWA / پایه Favicon | دارایی رسمی برند — نیازمند تأیید داخلی مالک |
| 4 | نشان مربعی برند (روشن) | مشتق رنگ (`#102333 → #FFFFFF`) از #3 | `logo/brand-mark-square-light.svg` | SVG · `1024×1024` · 790 B | آیکون روی پس‌زمینه تیره | دارایی رسمی برند (فقط تغییر fill) |
| 5 | تایپوگرافی رسمی فارسی (تیره) | `public/assets/aistudio/typography_41de26c7.svg` | `logo/wordmark-fa.svg` | SVG · `497.03×166.91` · 4,232 B | هدر/ورود روشن (نکته: با `typography-fa.svg` باینری یکسان بود) | دارایی رسمی برند — نیازمند تأیید داخلی مالک |
| 6 | تایپوگرافی رسمی فارسی (روشن) | مشتق رنگ (`#102333 → #FFFFFF`) از #5 | `logo/wordmark-fa-light.svg` | SVG · `497.03×166.91` · 4,232 B | هدر/ورود تیره | دارایی رسمی برند (فقط تغییر fill) |
| 7 | تایپوگرافی رسمی انگلیسی (تیره) | `public/assets/aistudio/typography-en.svg` | `logo/wordmark-en.svg` | SVG · `710.84×143.41` · 4,237 B | مستندات انگلیسی، پرینت، خروجی PDF | دارایی رسمی برند — نیازمند تأیید داخلی مالک |
| 8 | تایپوگرافی رسمی انگلیسی (روشن) | مشتق رنگ (`#102333 → #FFFFFF`) از #7 | `logo/wordmark-en-light.svg` | SVG · `710.84×143.41` · 4,237 B | اسلاید/پنل تیره انگلیسی | دارایی رسمی برند (فقط تغییر fill) |
| 9 | Lockup کامل RTL (تیره) | ترکیب دقیق #1 و #5 مطابق `BrandLogo.tsx` (`md`) | `logo/lockup-dark.svg` | SVG · `151×42` · 4,792 B | لوگوی اصلی سایدبار/هدر روشن | ترکیب بدون تغییر هندسه (nested `<svg viewBox>`) |
| 10 | Lockup کامل RTL (روشن) | ترکیب دقیق #2 و #6 مطابق `BrandLogo.tsx` (`md`) | `logo/lockup-light.svg` | SVG · `151×42` · 4,792 B | لوگوی اصلی صفحه ورود/پنل تیره | ترکیب بدون تغییر هندسه (nested `<svg viewBox>`) |
| 11 | Brand Wedge نارنجی | `public/assets/aistudio/brand_wedge_orange.svg` | `elements/brand-wedge-orange.svg` | SVG · `150×150` · 496 B | نشانگر ریز/اکسنت برند (فقط با تأیید مالک) | دارایی رسمی برند — نیازمند تأیید داخلی مالک |
| 12 | Brand Wedge Flipped | `public/assets/aistudio/brand_wedge_flipped.svg` | `elements/brand-wedge-flipped.svg` | SVG · `150×150` · 495 B | نسخه مخزن مبدا *(هش/مسیر آن با #11 پس از trim یکسان است)* | دارایی رسمی برند — نیازمند بازبینی جهت در صفحه |
| 13 | Brand Wedge (PNG) | `public/assets/aistudio/brand_wedge_orange.png` | `elements/brand-wedge-orange.png` | PNG · 1,453 B | رندر fallback/پرینت/ایمیل | دارایی رسمی برند |
| 14 | Brand Wedge (WebP) | `public/assets/aistudio/brand_wedge_orange.webp` | `elements/brand-wedge-orange.webp` | WebP · 544 B | استفاده سبک وب | دارایی رسمی برند |
| 15 | نشان چهارگانه (تیره، ایستا) | استخراج هندسه دقیق `BrandLoader.tsx` / `index.html` | `elements/brand-loader-quad.svg` | SVG · `316×316` · 2,128 B | نشان بارگذاری/splash روشن *(بدون حلقه انیمیشن)* | دارایی رسمی برند |
| 16 | نشان چهارگانه (روشن، ایستا) | مشتق رنگ (`#0E1F2A → #FFFFFF`) از #15 | `elements/brand-loader-quad-light.svg` | SVG · `316×316` · 2,128 B | نشان بارگذاری/splash تیره | دارایی رسمی برند |
| 17 | لوگوی سه‌بعدی شیشه‌ای | `public/assets/aistudio/farzam_3d_glass_logo.webp` | `3d/farzam-3d-glass-logo.webp` | WebP · 90,032 B | **فقط** پنل بصری صفحه ورود (در صورت تأیید مالک)؛ در داشبورد روزمره توصیه نمی‌شود | دارایی رسمی برند — **نیازمند تأیید منبع/ساخت** |
| 18 | لوگوی سه‌بعدی ساده | `public/assets/aistudio/farzam_3d_logo.webp` | `3d/farzam-3d-logo.webp` | WebP · 77,218 B | کاربرد محدود تبلیغاتی/ورود (در صورت تأیید) | دارایی رسمی برند — **نیازمند تأیید منبع/ساخت** |
| 19 | Favicon پایه (SVG) | کپی دقیق `public/assets/aistudio/af-logo.svg` | `favicon/favicon.svg` | SVG · `1024×1024` · 790 B | `<link rel="icon" type="image/svg+xml">` | دارایی رسمی برند *(خروجی‌های PNG/ICO پس از تأیید رنگ پس‌زمینه)* |

### یادداشت‌های فنی استخراج
- **`typography-fa.svg`** و **`typography_41de26c7.svg`** دارای SHA-256 کاملاً یکسان (`41DE26C7A0A132A96C23E887B39705B1F9595FEC02694D4049DE4D9C9C49A784`) بودند؛ نسخه تکراری حذف شد تا فقط یک فایل معتبر نگهداری شود.
- **`brand_wedge_orange.svg`** و **`brand_wedge_flipped.svg`** پس از حذف فاصله/خط جدید انتهایی، مسیر SVG یکسان دارند. جهت برعکس (`pathOriginal` در `BrandWedgeIcon.tsx`) صرفاً در کد React آن کامپوننت وجود داشت و هنگام نیاز با CSS (`scale-x-[-1]`) یا prop جهت در Vue قابل اعمال است.
- در `Atiwebsite2/index.html` هیچ `<link rel="icon">` تعریف نشده بود؛ بنابراین `af-logo.svg` (نسخه مربعی `1024×1024`) به‌عنوان پایه Favicon انتخاب شد.
- تمامی ۱۵ فایل SVG استخراج‌شده و تولیدی از نظر ساختار XML معتبر هستند (`valid=15, invalid=0`).

---

## 2. دارایی‌های عمداً مستثنی‌شده (Excluded)

| مورد | مسیر در `Atiwebsite2` | دلیل عدم کپی | وضعیت |
|---|---|---|---|
| **فونت تجاری Peyda** (7 فایل) | `public/fonts/Peyda-*.woff(2)` | استخراج محلی به `frontend/public/brand/fonts/` با تأیید مجوز مالک محصول؛ **به‌دلیل عمومی (`PUBLIC`) بودن مخزن `farzamnexterp`، فایل‌های باینری فونت در `.gitignore` محلی قرار گرفته‌اند** تا در GitHub عمومی منتشر نشوند | **مجاز برای استفاده محلی/ERP · مستثنی از GitHub عمومی** |
| **لوگوی ۱۷ مشتری/شریک** | `public/assets/partners/*` | علائم تجاری اشخاص ثالث | **مستثنی — خارج از هویت برند ERP** |
| **تصاویر تبلیغاتی/سخت‌افزار/بک‌گراند** | `public/assets/aistudio/*` (سایر فایل‌ها) | مناسب وب‌سایت تبلیغاتی، غیرضروری برای حجم و سرعت پنل ERP | **مستثنی** |
| **کامپوننت‌های React** (`BrandLogo.tsx`, `BrandWedgeIcon.tsx`, `FarzamGlass3DLogo.tsx`, `ui.tsx`) | `src/` | پروژه منتخب Vue 3 + Nuxt UI v4 است؛ هیچ کد React وارد پروژه نمی‌شود | **صرفاً مرجع طراحی و الگو** |
| **استایل‌های نیومورفیسم / سه‌بعدی / CSS leftover** | `src/index.css` | نامناسب برای پنل سازمانی پرتراکم و شامل کلاس‌های اضافی `Focus Mode` | **مستثنی** |

---

## 3. توکن‌های رنگی مرجع (فقط مرجع — نهایی نشده برای ERP)

استخراج‌شده از `DESIGN.md`، `src/index.css` و `src/admin/ui.tsx`:

| نقش در سایت/ادمین مرجع | کد رنگ | یادداشت برای ERP |
|---|---|---|
| Brand Orange (اصلی) | `#F26422` | استفاده حداقلی برای CTA اصلی و وضعیت فعال |
| Brand Orange Glow | `#FF7B3D` | هایلایت/hover (در ERP بدون گرادیان تزیینی) |
| Brand Orange Deep | `#D95114` | حالت pressed / hover |
| Petrol Navy (لنگر تیره) | `#102333` | لوگوی تیره، پنل تیره ورود یا سایدبار (در صورت انتخاب) |
| Petrol 900 / Primary Text | `#0E1F2A` | متن اصلی در `admin/ui.tsx` |
| Petrol 950 / 800 / 700 | `#0A161E` / `#142B39` / `#1C3A4B` | سطوح تیره مکمل |
| Canvas BG / Elevated | `#EFF2F6` / `#F6F8FB` | زمینه روشن (در `AdminApp.tsx`: `#F3F5F8`) |
| Card Surface | `#FFFFFF` | سطح کارت‌ها |
| Secondary / Muted Text | `#526574` / `#8395A4` | *(هشدار: `#8395A4` روی سفید کنتراست پایین دارد؛ در ERP باید بررسی WCAG 4.5:1 شود)* |
| Telemetry Cyan / Emerald | `#38BDF8` / `#10B981` | رنگ‌های معنایی/تله‌متری مرجع |
| Danger (از `admin/ui.tsx`) | `#B42318` | خطا / دکمه حذف |
| Teal (از `index.css`) | `#1E88A8` | رنگ مکمل مرجع |

---

## 4. قواعد تایپوگرافی مرجع (نیازمند تأیید نهایی مالک)

استخراج‌شده از `DESIGN.md` و `src/index.css`:

- **فونت برند:** `Peyda` *(مجوز استفاده در Farzam Next ERP توسط مالک محصول تأیید شده است؛ Self-hosted محلی در `public/brand/fonts/` با `font-display: swap` و مستثنی از انتشار در ریپوی عمومی GitHub)* · fallback فعلی در `main.css`: `system-ui, -apple-system, sans-serif`
- **وضعیت نهایی‌سازی تایپوگرافی:** اندازه‌ها، وزن‌های کاربردی و فاصله خطوط نهایی هنوز توسط مالک محصول تعیین نشده‌اند.
- **اصول طراحی مرجع:** [DESIGN_SYSTEM.md](../../../docs/DESIGN_SYSTEM.md)
- **وزن‌های موجود در فایل‌های `Peyda` سایت:** `200`, `300` (woff)، `400`, `500`, `600`, `700`, `800 900` (woff2)
- **مقیاس مرجع در `DESIGN.md` (تبلیغاتی):** display `2rem/900` · headline `1.6rem/800` · title `1.25rem/700` · body `0.95rem/500/1.75` · label `0.75rem/800`
- **مقیاس آرام‌تر در `src/admin/ui.tsx`:** input/button `13px` · label/sm `12px` · hint/badge `11px` · modal title `15px/600` · page header `14px/500`
- **اصلاح اجباری RTL برای ERP:** `DESIGN.md` مقدار `letter-spacing: -0.02em` و `0.02em` را ثبت کرده که در متن فارسی پیوسته باعث شکستن اتصال حروف می‌شود؛ در ERP باید **`letter-spacing: 0`** رعایت شود و از `<bdi>` برای عبارات لاتین/کدها و `tabular-nums` برای اعداد استفاده شود.

---

## 5. نگاشت آیکون‌های تخصصی GPS و IoT (`Lucide` — مجوز `ISC`)

استخراج‌شده از `Atiwebsite2/src/lib/icons.tsx` (۳۱ آیکون رسمی برند — در **Nuxt UI v4** مستقیماً از طریق مجموعه آیکون `i-lucide-*` در دسترس هستند):

| دسته | کلیدهای `Lucide` در `Atiwebsite2` | نام معادل در Nuxt UI v4 |
|---|---|---|
| ردیابی و ناوگان | `MapPin`, `Route`, `Truck`, `CarFront`, `Gauge`, `Activity`, `Clock` | `i-lucide-map-pin`, `i-lucide-route`, `i-lucide-truck`, `i-lucide-car-front`, `i-lucide-gauge`, `i-lucide-activity`, `i-lucide-clock` |
| سخت‌افزار و تله‌متری IoT | `Cpu`, `Radio`, `Satellite`, `Wifi`, `BatteryCharging`, `Thermometer`, `Fuel`, `Package`, `Layers` | `i-lucide-cpu`, `i-lucide-radio`, `i-lucide-satellite`, `i-lucide-wifi`, `i-lucide-battery-charging`, `i-lucide-thermometer`, `i-lucide-fuel`, `i-lucide-package`, `i-lucide-layers` |
| نرم‌افزار و پلتفرم | `Monitor`, `Laptop`, `Smartphone`, `Code2`, `Globe`, `BarChart3`, `FileSpreadsheet` | `i-lucide-monitor`, `i-lucide-laptop`, `i-lucide-smartphone`, `i-lucide-code-2`, `i-lucide-globe`, `i-lucide-bar-chart-3`, `i-lucide-file-spreadsheet` |
| امنیت، مالی و عملیات | `Coins`, `ShieldCheck`, `ShieldAlert`, `Lock`, `Bell`, `Headphones`, `Zap`, `Settings` | `i-lucide-coins`, `i-lucide-shield-check`, `i-lucide-shield-alert`, `i-lucide-lock`, `i-lucide-bell`, `i-lucide-headphones`, `i-lucide-zap`, `i-lucide-settings` |
