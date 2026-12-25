/**
 * Single source of truth for Persian display labels of standard ERPNext v15
 * accounting accounts, types, report columns, summary KPIs, and rows.
 *
 * Display-only: never alter underlying ERPNext document names in API calls.
 */

export const ACCOUNT_NAME_FA: Record<string, string> = {
  // Roots & Balance Sheet Groups
  'Application of Funds (Assets)': 'دارایی‌ها',
  'Current Assets': 'دارایی‌های جاری',
  'Fixed Assets': 'دارایی‌های ثابت',
  'Investments': 'سرمایه‌گذاری‌ها',
  'Loans and Advances (Assets)': 'وام‌ها و پیش‌پرداخت‌ها',
  'Stock Assets': 'موجودی‌های کالا',
  'Tax Assets': 'دارایی‌های مالیاتی',
  'Temporary Accounts': 'حساب‌های موقت',
  'Source of Funds (Liabilities)': 'بدهی‌ها',
  'Current Liabilities': 'بدهی‌های جاری',
  'Loans (Liabilities)': 'وام‌ها و تسهیلات',
  'Stock Liabilities': 'بدهی‌های مرتبط با انبار',
  'Duties and Taxes': 'مالیات‌ها و عوارض',
  'Equity': 'حقوق مالکانه',
  'Income': 'درآمدها',
  'Direct Income': 'درآمدهای عملیاتی',
  'Indirect Income': 'سایر درآمدها',
  'Expenses': 'هزینه‌ها',
  'Direct Expenses': 'هزینه‌های مستقیم',
  'Indirect Expenses': 'هزینه‌های اداری و عملیاتی',
  'Stock Expenses': 'بهای تمام‌شده و انبار',

  // Assets
  'Accounts Receivable': 'حساب‌های دریافتنی',
  'Debtors': 'دریافتنی‌های تجاری (مشتریان)',
  'Bank Accounts': 'حساب‌های بانکی',
  'Cash In Hand': 'وجوه نقد و صندوق',
  'Cash': 'صندوق',
  'Employee Advances': 'مساعده و پیش‌پرداخت کارکنان',
  'Stock In Hand': 'موجودی کالا در انبار',
  'Securities and Deposits': 'سپرده‌ها و تضامین',
  'Earnest Money': 'ودیعه و تضمین',
  'Buildings': 'ساختمان',
  'Capital Equipments': 'تجهیزات سرمایه‌ای',
  'CWIP Account': 'دارایی در جریان ساخت',
  'Electronic Equipments': 'تجهیزات الکترونیکی',
  'Furnitures and Fixtures': 'اثاثیه و منصوبات',
  'Office Equipments': 'تجهیزات اداری',
  'Plants and Machineries': 'ماشین‌آلات و تأسیسات',
  'Softwares': 'نرم‌افزارها',
  'Accumulated Depreciation': 'استهلاک انباشته',
  'Temporary Opening': 'حساب موقت افتتاحیه',

  // Liabilities
  'Accounts Payable': 'حساب‌های پرداختنی',
  'Creditors': 'پرداختنی‌های تجاری (تأمین‌کنندگان)',
  'Bank Overdraft Account': 'اضافه‌برداشت بانکی',
  'Payroll Payable': 'حقوق و دستمزد پرداختنی',
  'Secured Loans': 'وام‌های تضمین‌شده',
  'Unsecured Loans': 'وام‌های بدون تضمین',
  'Stock Received But Not Billed': 'کالای رسید‌شده فاکتورنشده',
  'Asset Received But Not Billed': 'دارایی رسید‌شده فاکتورنشده',
  'VAT': 'مالیات بر ارزش افزوده',

  // Equity
  'Capital Stock': 'سرمایه ثبت‌شده',
  'Dividends Paid': 'سود سهام پرداخت‌شده',
  'Opening Balance Equity': 'تراز افتتاحیه حقوق مالکانه',
  'Retained Earnings': 'سود (زیان) انباشته',
  'Revaluation Surplus': 'مازاد تجدید ارزیابی',

  // Income
  'Sales': 'فروش کالا و تجهیزات',
  'Service': 'درآمد خدمات',

  // Expenses
  'Cost of Goods Sold': 'بهای تمام‌شده کالای فروش‌رفته',
  'Expenses Included In Asset Valuation': 'هزینه‌های منظور‌شده در ارزش دارایی',
  'Expenses Included In Valuation': 'هزینه‌های منظور‌شده در ارزش کالا',
  'Stock Adjustment': 'تعدیل و کسری/اضافی موجودی',
  'Administrative Expenses': 'هزینه‌های اداری',
  'Commission on Sales': 'پورسانت و کمیسیون فروش',
  'Depreciation': 'هزینه استهلاک',
  'Entertainment Expenses': 'هزینه‌های پذیرایی',
  'Exchange Gain/Loss': 'سود/زیان تسعیر ارز',
  'Freight and Forwarding Charges': 'هزینه حمل‌ونقل و ارسال',
  'Gain/Loss on Asset Disposal': 'سود/زیان واگذاری دارایی',
  'Impairment': 'کاهش ارزش دارایی',
  'Legal Expenses': 'هزینه‌های حقوقی',
  'Marketing Expenses': 'هزینه‌های بازاریابی و تبلیغات',
  'Miscellaneous Expenses': 'هزینه‌های متفرقه',
  'Office Maintenance Expenses': 'نگهداری و تعمیرات دفتر',
  'Office Rent': 'اجاره دفتر',
  'Postal Expenses': 'هزینه‌های پست و پیک',
  'Print and Stationery': 'چاپ و ملزومات اداری',
  'Round Off': 'تفاوت گرد کردن مبالغ',
  'Salary': 'حقوق و دستمزد',
  'Sales Expenses': 'هزینه‌های فروش',
  'Telephone Expenses': 'اینترنت، تلفن و ارتباطات',
  'Travel Expenses': 'هزینه‌های ایاب‌وذهاب و سفر',
  'Utility Expenses': 'آب، برق و گاز',
  'Write Off': 'حذف مطالبات و مانده‌ها'
}

export const ACCOUNT_TYPE_FA: Record<string, string> = {
  'Accumulated Depreciation': 'استهلاک انباشته',
  'Asset Received But Not Billed': 'دارایی فاکتورنشده',
  'Bank': 'بانک',
  'Capital Work in Progress': 'در جریان ساخت',
  'Cash': 'صندوق / نقدی',
  'Chargeable': 'قابل تخصیص هزینه',
  'Cost of Goods Sold': 'بهای تمام‌شده',
  'Depreciation': 'استهلاک',
  'Equity': 'حقوق مالکانه',
  'Expenses Included In Asset Valuation': 'هزینه ارزش دارایی',
  'Expenses Included In Valuation': 'هزینه ارزش کالا',
  'Fixed Asset': 'دارایی ثابت',
  'Income Account': 'درآمد',
  'Expense Account': 'هزینه',
  'Payable': 'پرداختنی',
  'Receivable': 'دریافتنی',
  'Round Off': 'تفاوت گرد کردن',
  'Stock': 'موجودی کالا',
  'Stock Adjustment': 'تعدیل موجودی',
  'Stock Received But Not Billed': 'رسید فاکتورنشده',
  'Tax': 'مالیات',
  'Temporary': 'موقت',
  'Current Asset': 'دارایی جاری',
  'Current Liability': 'بدهی جاری'
}

export const REPORT_ROW_LABEL_FA: Record<string, string> = {
  ...ACCOUNT_NAME_FA,
  // P&L & Balance Sheet Totals
  'Profit for the year': 'سود (زیان) سال',
  'Total Income (Credit)': 'جمع درآمدها (بستانکار)',
  'Total Expense (Debit)': 'جمع هزینه‌ها (بدهکار)',
  'Total Asset (Debit)': 'جمع دارایی‌ها (بدهکار)',
  'Total Liability (Credit)': 'جمع بدهی‌ها (بستانکار)',
  'Total (Credit)': 'جمع کل (بستانکار)',
  'Total (Debit)': 'جمع کل (بدهکار)',
  'Provisional Profit / Loss (Credit)': 'سود (زیان) جاری دوره',
  'Provisional Profit / Loss (Debit)': 'زیان جاری دوره',
  'Opening': 'مانده افتتاحیه',
  'Total': 'جمع کل',
  'Closing (Opening + Total)': 'مانده پایانی (افتتاحیه + گردش)',
  // Cash Flow
  'Cash Flow from Operations': 'جریان نقد حاصل از فعالیت‌های عملیاتی',
  'Net Change in Accounts Receivable': 'تغییر خالص حساب‌های دریافتنی',
  'Net Change in Accounts Payable': 'تغییر خالص حساب‌های پرداختنی',
  'Net Change in Inventory': 'تغییر خالص موجودی کالا',
  'Net Change in Other Balance Sheet Accounts': 'تغییر خالص سایر حساب‌های ترازنامه',
  'Net Cash from Operations': 'خالص جریان نقد عملیاتی',
  'Cash Flow from Investing': 'جریان نقد حاصل از فعالیت‌های سرمایه‌گذاری',
  'Net Change in Fixed Asset': 'تغییر خالص دارایی‌های ثابت',
  'Net Cash from Investing': 'خالص جریان نقد سرمایه‌گذاری',
  'Cash Flow from Financing': 'جریان نقد حاصل از فعالیت‌های تأمین مالی',
  'Net Change in Equity': 'تغییر خالص حقوق مالکانه',
  'Net Change in Loans': 'تغییر خالص وام‌ها و تسهیلات',
  'Net Cash from Financing': 'خالص جریان نقد تأمین مالی',
  'Net Change in Cash': 'خالص تغییر در وجه نقد'
}

export const REPORT_SUMMARY_LABEL_FA: Record<string, string> = {
  'Total Income This Year': 'کل درآمد دوره',
  'Total Income': 'کل درآمد',
  'Total Expense This Year': 'کل هزینه‌های دوره',
  'Total Expense': 'کل هزینه',
  'Profit This Year': 'سود (زیان) دوره',
  'Net Profit': 'سود (زیان) خالص',
  'Total Asset': 'مجموع دارایی‌ها',
  'Total Liability': 'مجموع بدهی‌ها',
  'Total Equity': 'مجموع حقوق مالکانه',
  'Provisional Profit / Loss (Credit)': 'سود (زیان) جاری دوره',
  'Provisional Profit / Loss (Debit)': 'زیان جاری دوره',
  'Provisional Profit / Loss': 'سود (زیان) جاری دوره',
  'Net Cash from Operations': 'خالص نقد عملیاتی',
  'Net Cash from Investing': 'خالص نقد سرمایه‌گذاری',
  'Net Cash from Financing': 'خالص نقد تأمین مالی',
  'Net Change in Cash': 'تغییر خالص وجه نقد'
}

export const REPORT_COLUMN_LABEL_FA: Record<string, string> = {
  account: 'حساب',
  section: 'بخش',
  currency: 'ارز',
  total: 'جمع',
  opening_debit: 'افتتاحیه (بدهکار)',
  opening_credit: 'افتتاحیه (بستانکار)',
  debit: 'بدهکار',
  credit: 'بستانکار',
  closing_debit: 'پایانی (بدهکار)',
  closing_credit: 'پایانی (بستانکار)',
  balance: 'مانده',
  posting_date: 'تاریخ ثبت',
  voucher_type: 'نوع سند',
  voucher_subtype: 'زیرنوع سند',
  voucher_no: 'شماره سند',
  against: 'حساب مقابل',
  party_type: 'نوع طرف حساب',
  party: 'طرف حساب',
  against_voucher_type: 'نوع سند مرجع',
  against_voucher: 'سند مرجع',
  bill_no: 'شماره فاکتور تأمین‌کننده',
  bill_date: 'تاریخ فاکتور',
  remarks: 'توضیحات',
  item_group: 'گروه کالا / فعالیت',
  item_code: 'کد قلم',
  item_name: 'نام کالا / خدمت',
  sales_invoice: 'فاکتور فروش',
  qty: 'تعداد',
  'avg._selling_rate': 'میانگین قیمت فروش',
  valuation_rate: 'بهای واحد',
  selling_amount: 'مبلغ فروش',
  buying_amount: 'بهای تمام‌شده',
  gross_profit: 'سود ناخالص',
  'gross_profit_%': 'حاشیه سود (٪)',
  customer: 'کد مشتری',
  customer_name: 'نام مشتری',
  customer_group: 'گروه مشتری',
  supplier_id: 'کد تأمین‌کننده',
  supplier_name: 'نام تأمین‌کننده',
  supplier_group: 'گروه تأمین‌کننده',
  tax_id: 'شناسه اقتصادی',
  receivable_account: 'حساب دریافتنی',
  payable_account: 'حساب پرداختنی',
  mode_of_payment: 'روش پرداخت',
  cost_center: 'مرکز هزینه',
  warehouse: 'انبار',
  net_total: 'جمع خالص',
  tax_total: 'جمع مالیات',
  total_tax: 'جمع مالیات',
  grand_total: 'مبلغ نهایی',
  rounded_total: 'مبلغ گردشده',
  outstanding_amount: 'مانده قابل پرداخت/دریافت',
  'sales___afc': 'فروش',
  'stock_in_hand___afc': 'موجودی کالا',
  'vat___afc': 'ارزش افزوده'
}

const MONTH_FA: Record<string, string> = {
  jan: 'دی', feb: 'بهمن', mar: 'اسفند', apr: 'فروردین',
  may: 'اردیبهشت', jun: 'خرداد', jul: 'تیر', aug: 'مرداد',
  sep: 'شهریور', oct: 'مهر', nov: 'آبان', dec: 'آذر'
}

/** Strip trailing company suffix like " - AFC" for clean Persian lookup. */
export function stripCompanyAbbr(name: string): string {
  return name.replace(/\s+-\s+[A-Z0-9]{2,8}$/, '').trim()
}

export function translateAccountName(raw: string | null | undefined): string {
  if (!raw) return '—'
  const clean = raw.replace(/^'+|'+$/g, '').trim()
  if (!clean) return '—'
  if (ACCOUNT_NAME_FA[clean]) return ACCOUNT_NAME_FA[clean]
  const base = stripCompanyAbbr(clean)
  if (ACCOUNT_NAME_FA[base]) return ACCOUNT_NAME_FA[base]
  return base
}

export function translateAccountType(raw: string | null | undefined): string {
  if (!raw) return 'عمومی'
  return ACCOUNT_TYPE_FA[raw] ?? raw
}

export function translateReportRowLabel(raw: string | null | undefined): string {
  if (!raw) return ''
  const clean = raw.replace(/^'+|'+$/g, '').trim()
  if (!clean) return ''
  if (REPORT_ROW_LABEL_FA[clean]) return REPORT_ROW_LABEL_FA[clean]
  const base = stripCompanyAbbr(clean)
  if (REPORT_ROW_LABEL_FA[base]) return REPORT_ROW_LABEL_FA[base]
  return base
}

export function translateReportSummaryLabel(raw: string | null | undefined): string {
  if (!raw) return ''
  const clean = raw.trim()
  return REPORT_SUMMARY_LABEL_FA[clean] ?? clean
}

import { formatJalaliDate, persianDateFromIso, toPersianDigits } from './localization.ts'

export function translateFiscalYearName(name: string, startIso?: string, endIso?: string): string {
  if (startIso && endIso) {
    const s = persianDateFromIso(startIso)
    const e = persianDateFromIso(endIso)
    if (s && e) {
      return s.year === e.year
        ? `سال مالی ${toPersianDigits(s.year)}`
        : `سال مالی ${toPersianDigits(s.year)}–${toPersianDigits(e.year)}`
    }
  }
  return toPersianDigits(name)
}

export function formatFiscalYearRangeFa(startIso?: string, endIso?: string): string {
  if (!startIso || !endIso) return '—'
  return `${formatJalaliDate(startIso)} تا ${formatJalaliDate(endIso)}`
}

export function translateReportColumnLabel(fieldname: string, fallback: string): string {
  if (REPORT_COLUMN_LABEL_FA[fieldname]) return REPORT_COLUMN_LABEL_FA[fieldname]
  const cleanFallback = fallback.trim()
  if (REPORT_COLUMN_LABEL_FA[cleanFallback.toLowerCase()]) return REPORT_COLUMN_LABEL_FA[cleanFallback.toLowerCase()]
  // Strip company abbr in dynamic register account columns (e.g. "Sales - AFC")
  const base = stripCompanyAbbr(cleanFallback)
  if (ACCOUNT_NAME_FA[base]) return ACCOUNT_NAME_FA[base]
  // Period columns like "dec_2026" or "Dec 2026" -> pure Jalali month + Jalali year (e.g. آذر ۱۴۰۵)
  const m = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\s_](\d{4})$/i.exec(fieldname || cleanFallback)
  if (m) {
    const monthIndex: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    }
    const mm = monthIndex[m[1]!.toLowerCase()]
    const jDate = mm ? persianDateFromIso(`${m[2]}-${mm}-15`) : undefined
    if (jDate) {
      return `${MONTH_FA[m[1]!.toLowerCase()] ?? m[1]} ${toPersianDigits(jDate.year)}`
    }
    return `${MONTH_FA[m[1]!.toLowerCase()] ?? m[1]} ${toPersianDigits(m[2]!)}`
  }
  // Year range column headers like "2026-2027"
  if (/^\d{4}-\d{4}$/.test(cleanFallback)) {
    const [y1, y2] = cleanFallback.split('-')
    const s = persianDateFromIso(`${y1}-06-23`)
    const e = persianDateFromIso(`${y2}-06-22`)
    if (s && e) return `${toPersianDigits(s.year)}–${toPersianDigits(e.year)}`
    return toPersianDigits(cleanFallback)
  }
  return toPersianDigits(base || fallback)
}

export function translateCostCenterName(raw: string | null | undefined): string {
  if (!raw) return '—'
  const base = stripCompanyAbbr(raw)
  if (base === 'Main') return 'مرکزی'
  if (base === 'Ati farzam Co.') return 'آتی فرزام ایرانیان'
  return base
}

export function translatePartyType(raw: string | null | undefined): string {
  if (raw === 'Customer') return 'مشتری'
  if (raw === 'Supplier') return 'تأمین‌کننده'
  if (raw === 'Employee') return 'کارمند'
  return raw || '—'
}

export function translateRemarks(raw: string | null | undefined): string {
  if (!raw) return '—'
  const clean = raw.trim()
  if (!clean || clean.toLowerCase() === 'no remarks') return '—'
  return clean
}

export function isReportSectionHeader(label: string): boolean {
  return [
    'Cash Flow from Operations',
    'Cash Flow from Investing',
    'Cash Flow from Financing',
    'Application of Funds (Assets)',
    'Source of Funds (Liabilities)',
    'Equity',
    'Income',
    'Expenses'
  ].includes(stripCompanyAbbr(label.replace(/^'+|'+$/g, '').trim()))
}

export function isReportTotalRow(label: string): boolean {
  const clean = stripCompanyAbbr(label.replace(/^'+|'+$/g, '').trim())
  return (
    /^Total\b/i.test(clean) ||
    /^Net\s+(Cash|Profit)\b/i.test(clean) ||
    clean === 'Profit for the year' ||
    clean.startsWith('Provisional Profit') ||
    clean.startsWith('Closing (Opening')
  )
}
