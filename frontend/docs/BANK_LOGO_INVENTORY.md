# Bank Logo Inventory — Farzam Treasury

Local, offline-served SVG assets for Iranian banks used by the shared `FzBankLogo.vue` component (`frontend/public/brand/banks/`).

- **Primary source:** [`snapp-store/iranian-banks-react-icons`](https://github.com/snapp-store/iranian-banks-react-icons) (`optimized/*-color.svg`), **MIT License**.
- **Secondary source (`melli.svg`):** [`BaseMax/DetectIranianBankWeb`](https://github.com/BaseMax/DetectIranianBankWeb) (`images/melli-22.svg`, pure vector, 2.4x lighter than the primary `melli-color.svg`).
- **Runtime behavior:** 100% local files served from `/brand/banks/<slug>.svg` with **zero runtime CDN or external bank website dependency**.
- **Security verification:** Every SVG was verified to contain no `<script>`, `<foreignObject>`, inline event handlers (`on*`), or external `http://` / `https://` references.
- **Fallback:** Unknown or unmapped banks automatically render the generic Lucide `i-lucide-landmark` icon. Users can still create and manage accounts for any bank regardless of logo availability.
- **Trademark notice:** Bank names and official logos are trademarks of their respective Iranian banks and are used solely for nominative identification of bank accounts inside the ERP treasury module. Before distributing a public build or commercial bundle, verify trademark/redistribution requirements alongside the existing Peyda/iran-cities license review.
- **Note:** This asset catalog does **not** represent active company accounts. Real accounts are loaded dynamically from ERPNext `Bank Account` and `Account`.

## Included Assets

| Slug | Bank (FA) | Bank (EN) | File |
|---|---|---|---|
| `melli` | بانک ملی ایران | Bank Melli Iran | `/brand/banks/melli.svg` |
| `mellat` | بانک ملت | Bank Mellat | `/brand/banks/mellat.svg` |
| `tejarat` | بانک تجارت | Bank Tejarat | `/brand/banks/tejarat.svg` |
| `saderat` | بانک صادرات ایران | Bank Saderat Iran | `/brand/banks/saderat.svg` |
| `sepah` | بانک سپه | Bank Sepah | `/brand/banks/sepah.svg` |
| `keshavarzi` | بانک کشاورزی | Bank Keshavarzi | `/brand/banks/keshavarzi.svg` |
| `maskan` | بانک مسکن | Bank Maskan | `/brand/banks/maskan.svg` |
| `refah` | بانک رفاه کارگران | Refah Bank | `/brand/banks/refah.svg` |
| `pasargad` | بانک پاسارگاد | Bank Pasargad | `/brand/banks/pasargad.svg` |
| `saman` | بانک سامان | Saman Bank | `/brand/banks/saman.svg` |
| `parsian` | بانک پارسیان | Parsian Bank | `/brand/banks/parsian.svg` |
| `eghtesad-novin` | بانک اقتصاد نوین | Eghtesad Novin Bank | `/brand/banks/eghtesad-novin.svg` |
| `karafarin` | بانک کارآفرین | Karafarin Bank | `/brand/banks/karafarin.svg` |
| `shahr` | بانک شهر | Shahr Bank | `/brand/banks/shahr.svg` |
| `gardeshgari` | بانک گردشگری | Tourism Bank | `/brand/banks/gardeshgari.svg` |
| `sina` | بانک سینا | Sina Bank | `/brand/banks/sina.svg` |
| `day` | بانک دی | Day Bank | `/brand/banks/day.svg` |
| `mehr-iran` | بانک قرض‌الحسنه مهر ایران | Mehr Iran Bank | `/brand/banks/mehr-iran.svg` |
| `resalat` | بانک قرض‌الحسنه رسالت | Resalat Bank | `/brand/banks/resalat.svg` |
| `post-bank` | پست بانک ایران | Post Bank Iran | `/brand/banks/post-bank.svg` |
| `ayandeh` | بانک آینده | Ayandeh Bank | `/brand/banks/ayandeh.svg` |
| `blu` | بلوبانک | BluBank | `/brand/banks/blu.svg` |
| `iran-zamin` | بانک ایران زمین | Iran Zamin Bank | `/brand/banks/iran-zamin.svg` |
| `khavar-mianeh` | بانک خاورمیانه | Middle East Bank | `/brand/banks/khavar-mianeh.svg` |
| `sarmayeh` | بانک سرمایه | Sarmayeh Bank | `/brand/banks/sarmayeh.svg` |
| `tosee-taavon` | بانک توسعه تعاون | Tosee Taavon Bank | `/brand/banks/tosee-taavon.svg` |
| `sanat-madan` | بانک صنعت و معدن | Bank of Industry and Mine | `/brand/banks/sanat-madan.svg` |
| `tosee-saderat` | بانک توسعه صادرات | Export Development Bank | `/brand/banks/tosee-saderat.svg` |
