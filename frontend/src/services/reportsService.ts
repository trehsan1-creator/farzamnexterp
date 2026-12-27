import { frappeRequest } from './frappeClient.ts'
import { todayIso } from './itemService.ts'
import {
  findActiveFiscalYear,
  formatAccountingAmount,
  hasAccountingPermission,
  runErpReport,
  sanitizeCsvCell,
  sumDecimalStrings,
  type FiscalYearRecord
} from './accountingService.ts'
import { formatJalaliDate, toLatinDigits, toPersianDigits } from '../utils/localization.ts'
import { translateAccountName, translateReportColumnLabel, translateReportRowLabel, translateReportSummaryLabel } from '../utils/accountingLabels.ts'
import { translateLeaveTypeName } from '../utils/hrLabels.ts'

export type ReportCategoryId = 'sales' | 'purchasing' | 'inventory' | 'finance' | 'treasury' | 'hr' | 'contracts'

export interface ReportFilterConfig {
  dateRange?: boolean
  asOfDate?: boolean
  warehouse?: boolean
  groupBy?: { value: string; label: string }[]
}

export interface ReportDefinition {
  id: string
  category: ReportCategoryId
  title: string
  description: string
  icon: string
  refDoctype: string
  erpReportName?: string
  filters: ReportFilterConfig
  supportsPdf: boolean
  supportsExcel: boolean
}

export interface ReportColumn {
  key: string
  label: string
  type: 'text' | 'currency' | 'number' | 'date' | 'percent' | 'code'
  align?: 'start' | 'end' | 'center'
}

export interface ReportSummaryItem {
  label: string
  value: string
  tone?: 'default' | 'success' | 'warning' | 'error'
}

export interface ReportRunResult {
  report: ReportDefinition
  columns: ReportColumn[]
  rows: Record<string, string | number | null>[]
  summary: ReportSummaryItem[]
  totalCount: number
  fromDate?: string
  toDate?: string
  generatedAt: string
  notes: string[]
}

export const REPORT_CATEGORIES: { id: ReportCategoryId; label: string; icon: string }[] = [
  { id: 'sales', label: 'فروش', icon: 'i-lucide-receipt' },
  { id: 'purchasing', label: 'خرید', icon: 'i-lucide-shopping-cart' },
  { id: 'inventory', label: 'انبار', icon: 'i-lucide-warehouse' },
  { id: 'finance', label: 'مالی', icon: 'i-lucide-calculator' },
  { id: 'treasury', label: 'خزانه‌داری', icon: 'i-lucide-landmark' },
  { id: 'hr', label: 'پرسنل و حقوق', icon: 'i-lucide-id-card' },
  { id: 'contracts', label: 'قراردادها', icon: 'i-lucide-file-signature' }
]

/**
 * Single catalog of ALL active reports backed by real ERPNext v15 / HRMS v15.64.14 data sources.
 * Only real, implemented reports appear here.
 */
export const REPORT_CATALOG: ReportDefinition[] = [
  // Sales
  { id: 'sales-register', category: 'sales', title: 'گزارش فروش', description: 'دفتر فاکتورهای فروش ثبت‌شده، خالص، مالیات و مبلغ نهایی', icon: 'i-lucide-receipt', refDoctype: 'Sales Invoice', erpReportName: 'Sales Register', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'sales-by-customer', category: 'sales', title: 'فروش بر اساس مشتری', description: 'جمع فروش، بهای تمام‌شده و سود ناخالص به تفکیک مشتری', icon: 'i-lucide-users', refDoctype: 'Sales Invoice', erpReportName: 'Gross Profit', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'sales-by-item', category: 'sales', title: 'فروش بر اساس کالا و خدمات', description: 'تحلیل فروش، تعداد و سودآوری به تفکیک قلم', icon: 'i-lucide-package', refDoctype: 'Sales Invoice', erpReportName: 'Gross Profit', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'gross-profit', category: 'sales', title: 'سود ناخالص فروش', description: 'بررسی درآمد، بهای تمام‌شده و حاشیه سود فاکتورهای فروش', icon: 'i-lucide-trending-up', refDoctype: 'Sales Invoice', erpReportName: 'Gross Profit', filters: { dateRange: true, groupBy: [{ value: 'Invoice', label: 'فاکتور' }, { value: 'Item Group', label: 'گروه کالا' }, { value: 'Customer', label: 'مشتری' }, { value: 'Item Code', label: 'کالا / خدمت' }] }, supportsPdf: true, supportsExcel: true },
  { id: 'sales-returns', category: 'sales', title: 'برگشت از فروش', description: 'فهرست فاکتورهای برگشت از فروش ثبت‌شده و مبلغ برگشتی', icon: 'i-lucide-undo-2', refDoctype: 'Sales Invoice', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },

  // Purchasing
  { id: 'purchase-register', category: 'purchasing', title: 'گزارش خرید', description: 'دفتر فاکتورهای خرید ثبت‌شده، خالص، مالیات و مبلغ نهایی', icon: 'i-lucide-shopping-cart', refDoctype: 'Purchase Invoice', erpReportName: 'Purchase Register', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'purchase-by-supplier', category: 'purchasing', title: 'خرید بر اساس تأمین‌کننده', description: 'تعداد فاکتور و جمع خالص خرید به تفکیک تأمین‌کننده', icon: 'i-lucide-truck', refDoctype: 'Purchase Invoice', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'purchase-returns', category: 'purchasing', title: 'برگشت از خرید', description: 'فهرست اسناد برگشت از خرید ثبت‌شده', icon: 'i-lucide-rotate-ccw', refDoctype: 'Purchase Invoice', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },

  // Inventory
  { id: 'stock-balance', category: 'inventory', title: 'موجودی و ارزش انبار', description: 'تعداد، میانگین بهای واحد و ارزش ریالی موجودی هر انبار', icon: 'i-lucide-boxes', refDoctype: 'Bin', erpReportName: 'Stock Balance', filters: { dateRange: true, warehouse: true }, supportsPdf: true, supportsExcel: true },
  { id: 'stock-ledger', category: 'inventory', title: 'گردش کالا', description: 'ورود و خروج واقعی کالاها به تفکیک سند مبنا و انبار', icon: 'i-lucide-arrow-down-up', refDoctype: 'Stock Ledger Entry', erpReportName: 'Stock Ledger', filters: { dateRange: true, warehouse: true }, supportsPdf: true, supportsExcel: true },
  { id: 'stock-ageing', category: 'inventory', title: 'کالاهای کم‌گردش و ماندگاری', description: 'تحلیل سن موجودی و شناسایی کالاهای راکد انبار', icon: 'i-lucide-clock', refDoctype: 'Item', erpReportName: 'Stock Ageing', filters: { asOfDate: true, warehouse: true }, supportsPdf: true, supportsExcel: true },
  { id: 'serial-ledger', category: 'inventory', title: 'وضعیت سریال‌ها و IMEI', description: 'فهرست سریال‌های ثبت‌شده، وضعیت، انبار و کالا', icon: 'i-lucide-scan-barcode', refDoctype: 'Serial No', filters: { warehouse: true }, supportsPdf: true, supportsExcel: true },

  // Finance
  { id: 'profit-loss', category: 'finance', title: 'سود و زیان', description: 'صورت سود و زیان رسمی ERPNext بر اساس دفتر کل', icon: 'i-lucide-scale', refDoctype: 'GL Entry', erpReportName: 'Profit and Loss Statement', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'balance-sheet', category: 'finance', title: 'ترازنامه', description: 'وضعیت دارایی‌ها، بدهی‌ها و حقوق مالکانه در تاریخ مرجع', icon: 'i-lucide-landmark', refDoctype: 'GL Entry', erpReportName: 'Balance Sheet', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'trial-balance', category: 'finance', title: 'تراز آزمایشی', description: 'مانده افتتاحیه، گردش بدهکار/بستانکار و مانده پایانی حساب‌ها', icon: 'i-lucide-file-spreadsheet', refDoctype: 'GL Entry', erpReportName: 'Trial Balance', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'general-ledger', category: 'finance', title: 'دفتر کل', description: 'ریز گردش بدهکار و بستانکار حساب‌ها با شماره سند مرجع', icon: 'i-lucide-book-open', refDoctype: 'GL Entry', erpReportName: 'General Ledger', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'cash-flow', category: 'finance', title: 'جریان وجوه نقد', description: 'ورود و خروج نقدی عملیاتی، سرمایه‌گذاری و تأمین مالی', icon: 'i-lucide-waves', refDoctype: 'GL Entry', erpReportName: 'Cash Flow', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'expense-report', category: 'finance', title: 'گزارش هزینه‌ها', description: 'ریز ثبت‌های هزینه از حساب‌های برگ هزینه در بازه زمانی', icon: 'i-lucide-wallet', refDoctype: 'GL Entry', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },

  // Treasury
  { id: 'bank-cash-ledger', category: 'treasury', title: 'گردش حساب‌های بانکی و صندوق', description: 'مانده دفتری و گردش برگ‌های بانک، صندوق و تنخواه', icon: 'i-lucide-building-2', refDoctype: 'GL Entry', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'payments-report', category: 'treasury', title: 'دریافت‌ها و پرداخت‌ها', description: 'اسناد دریافت و پرداخت ثبت‌شده (تفکیک‌شده از انتقال داخلی)', icon: 'i-lucide-arrow-left-right', refDoctype: 'Payment Entry', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'ar-summary', category: 'treasury', title: 'مطالبات مشتریان', description: 'خلاصه مانده دریافتنی و سنی‌سازی بدهی مشتریان', icon: 'i-lucide-arrow-down-left', refDoctype: 'Sales Invoice', erpReportName: 'Accounts Receivable Summary', filters: { asOfDate: true }, supportsPdf: true, supportsExcel: true },
  { id: 'ap-summary', category: 'treasury', title: 'بدهی تأمین‌کنندگان', description: 'خلاصه مانده پرداختنی به تأمین‌کنندگان', icon: 'i-lucide-arrow-up-right', refDoctype: 'Purchase Invoice', erpReportName: 'Accounts Payable Summary', filters: { asOfDate: true }, supportsPdf: true, supportsExcel: true },

  // HR & Payroll
  { id: 'payroll-cost', category: 'hr', title: 'هزینه حقوق و دستمزد', description: 'گزارش رسمی حقوق، مزایا، کسورات و خالص پرداختی', icon: 'i-lucide-banknote', refDoctype: 'Salary Slip', erpReportName: 'Salary Register', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'payroll-history', category: 'hr', title: 'سوابق پرداخت حقوق', description: 'وضعیت سند و وضعیت پرداخت فیش‌های حقوقی', icon: 'i-lucide-receipt-text', refDoctype: 'Salary Slip', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'employee-advances', category: 'hr', title: 'مساعده کارکنان', description: 'فهرست مساعده‌های ثبت‌شده، پرداختی و تسویه‌نشده', icon: 'i-lucide-coins', refDoctype: 'Employee Advance', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },
  { id: 'monthly-attendance', category: 'hr', title: 'کارکرد و حضوروغیاب', description: 'سوابق ثبت‌شده حضور، غیبت و مرخصی پرسنل', icon: 'i-lucide-calendar-check', refDoctype: 'Attendance', filters: { dateRange: true }, supportsPdf: true, supportsExcel: true },

  // Contracts
  { id: 'contracts-active', category: 'contracts', title: 'قراردادهای فعال', description: 'فهرست قراردادهای رسمی فعال و تاریخ پایان', icon: 'i-lucide-file-check', refDoctype: 'Contract', filters: {}, supportsPdf: true, supportsExcel: true },
  { id: 'contracts-expiring', category: 'contracts', title: 'قراردادهای نزدیک سررسید', description: 'قراردادهای فعال که تا ۳۰ روز آینده به پایان می‌رسند', icon: 'i-lucide-calendar-clock', refDoctype: 'Contract', filters: {}, supportsPdf: true, supportsExcel: true },
  { id: 'contracts-expired', category: 'contracts', title: 'قراردادهای پایان‌یافته', description: 'قراردادهای منقضی یا غیرفعال‌شده', icon: 'i-lucide-file-x', refDoctype: 'Contract', filters: {}, supportsPdf: true, supportsExcel: true }
]

async function getList<T>(doctype: string, fields: string[], filters: unknown[] = [], limit = 500, orderBy?: string): Promise<T[]> {
  const res = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body: { doctype, fields, ...(filters.length ? { filters } : {}), limit_page_length: limit, ...(orderBy ? { order_by: orderBy } : {}) }
  })
  return res?.message ?? []
}

export async function getPermittedReports(): Promise<ReportDefinition[]> {
  const doctypes = [...new Set(REPORT_CATALOG.map(r => r.refDoctype))]
  const checks = await Promise.all(doctypes.map(dt => hasAccountingPermission(dt, 'read').catch(() => false)))
  const allowed = new Set(doctypes.filter((_, i) => checks[i]))
  return REPORT_CATALOG.filter(r => allowed.has(r.refDoctype))
}

function guessColType(fieldname: string, fieldtype?: string): ReportColumn['type'] {
  if (fieldtype === 'Currency') return 'currency'
  if (fieldtype === 'Float' || fieldtype === 'Int') return 'number'
  if (fieldtype === 'Date') return 'date'
  if (fieldtype === 'Percent' || fieldname.includes('%')) return 'percent'
  if (/(amount|total|val|profit|debit|credit|balance|paid|outstanding|rate|gross|net)/i.test(fieldname)) return 'currency'
  if (/(date|from|to)/i.test(fieldname)) return 'date'
  if (/(code|voucher_no|name|serial|iban)/i.test(fieldname)) return 'code'
  return 'text'
}

export async function runCatalogReport(
  reportId: string,
  options: { fromDate?: string; toDate?: string; asOfDate?: string; warehouse?: string; groupBy?: string } = {}
): Promise<ReportRunResult> {
  const report = REPORT_CATALOG.find(r => r.id === reportId)
  if (!report) throw new Error('گزارش درخواستی یافت نشد.')

  const [companies, fys] = await Promise.all([
    getList<{ name: string }>('Company', ['name'], [], 5),
    getList<FiscalYearRecord>('Fiscal Year', ['name', 'year_start_date', 'year_end_date', 'disabled'], [['disabled', '=', 0]], 10, 'year_start_date desc')
  ])
  const company = companies[0]?.name ?? ''
  const activeFy = findActiveFiscalYear(fys, todayIso()) ?? fys[0] ?? null
  const fromDate = options.fromDate || activeFy?.year_start_date || `${todayIso().slice(0, 4)}-01-01`
  const toDate = options.toDate || todayIso()
  const asOfDate = options.asOfDate || toDate
  const generatedAt = new Date().toISOString()

  const normalizeErp = (res: Awaited<ReturnType<typeof runErpReport>>, notes: string[] = []): ReportRunResult => {
    const rawCols = (res.columns ?? []) as { fieldname?: string; label?: string; fieldtype?: string }[]
    const cols: ReportColumn[] = rawCols
      .filter(c => c.fieldname && !['parent_account', 'indent', 'is_group', 'has_value', 'currency'].includes(c.fieldname))
      .map(c => {
        const key = c.fieldname!
        const type = guessColType(key, c.fieldtype)
        return {
          key,
          label: translateReportColumnLabel(key, c.label || key),
          type,
          align: type === 'currency' || type === 'number' || type === 'percent' ? 'end' : 'start'
        }
      })
    const rows = (res.rows ?? []).map(r => {
      const out: Record<string, string | number | null> = {}
      for (const c of cols) {
        const v = r[c.key]
        if (v === null || v === undefined) out[c.key] = null
        else if (c.key === 'account' || c.key === 'account_name' || c.key === 'section') out[c.key] = translateReportRowLabel(String(v))
        else if (c.type === 'currency' || c.type === 'number' || c.type === 'percent') out[c.key] = Number(v)
        else out[c.key] = String(v)
      }
      return out
    })
    const summary: ReportSummaryItem[] = (res.summary ?? [])
      .filter(s => s.label && s.value !== undefined && s.value !== null && s.value !== '-')
      .slice(0, 4)
      .map(s => {
        const lbl = translateReportSummaryLabel(String(s.label))
        const isCurrency = s.datatype === 'Currency' || /(Income|Expense|Profit|Asset|Liability|Equity|Cash|Total)/i.test(String(s.label))
        return {
          label: lbl,
          value: isCurrency ? formatAccountingAmount(String(s.value), s.currency || 'IRR') : toPersianDigits(String(s.value))
        }
      })
    return { report, columns: cols, rows, summary, totalCount: rows.length, fromDate, toDate, generatedAt, notes }
  }

  // Standard ERPNext Script Reports
  if (report.id === 'sales-register' || report.id === 'purchase-register') {
    return normalizeErp(await runErpReport(report.erpReportName!, { company, from_date: fromDate, to_date: toDate }))
  }
  if (report.id === 'sales-by-customer') {
    return normalizeErp(await runErpReport('Gross Profit', { company, from_date: fromDate, to_date: toDate, group_by: 'Customer' }))
  }
  if (report.id === 'sales-by-item') {
    return normalizeErp(await runErpReport('Gross Profit', { company, from_date: fromDate, to_date: toDate, group_by: 'Item Code' }))
  }
  if (report.id === 'gross-profit') {
    return normalizeErp(await runErpReport('Gross Profit', { company, from_date: fromDate, to_date: toDate, group_by: options.groupBy || 'Invoice' }))
  }
  if (report.id === 'stock-balance') {
    return normalizeErp(await runErpReport('Stock Balance', { company, from_date: fromDate, to_date: toDate, ...(options.warehouse ? { warehouse: options.warehouse } : {}) }))
  }
  if (report.id === 'stock-ledger') {
    return normalizeErp(await runErpReport('Stock Ledger', { company, from_date: fromDate, to_date: toDate, ...(options.warehouse ? { warehouse: options.warehouse } : {}) }))
  }
  if (report.id === 'stock-ageing') {
    return normalizeErp(await runErpReport('Stock Ageing', { company, to_date: asOfDate, ...(options.warehouse ? { warehouse: options.warehouse } : {}) }))
  }
  if (report.id === 'profit-loss' || report.id === 'balance-sheet' || report.id === 'cash-flow') {
    return normalizeErp(await runErpReport(report.erpReportName!, {
      company,
      filter_based_on: 'Date Range',
      period_start_date: fromDate,
      period_end_date: toDate,
      from_fiscal_year: activeFy?.name || '',
      to_fiscal_year: activeFy?.name || '',
      periodicity: 'Yearly',
      accumulated_values: 0
    }))
  }
  if (report.id === 'trial-balance') {
    return normalizeErp(await runErpReport('Trial Balance', { company, fiscal_year: activeFy?.name || '', from_date: fromDate, to_date: toDate }))
  }
  if (report.id === 'general-ledger') {
    return normalizeErp(await runErpReport('General Ledger', { company, from_date: fromDate, to_date: toDate, group_by: 'Group by Voucher (Consolidated)' }))
  }
  if (report.id === 'ar-summary' || report.id === 'ap-summary') {
    return normalizeErp(await runErpReport(report.erpReportName!, { company, report_date: asOfDate }))
  }
  if (report.id === 'payroll-cost') {
    return normalizeErp(await runErpReport('Salary Register', { company, from_date: fromDate, to_date: toDate, docstatus: 'Submitted' }))
  }

  // Focused real resource queries
  if (report.id === 'sales-returns') {
    const rows = await getList<Record<string, unknown>>('Sales Invoice',
      ['name', 'posting_date', 'customer_name', 'net_total', 'grand_total', 'return_against'],
      [['company', '=', company], ['docstatus', '=', 1], ['is_return', '=', 1], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]], 500, 'posting_date desc')
    return {
      report,
      columns: [
        { key: 'name', label: 'شماره فاکتور', type: 'code' },
        { key: 'posting_date', label: 'تاریخ', type: 'date' },
        { key: 'customer_name', label: 'مشتری', type: 'text' },
        { key: 'return_against', label: 'فاکتور مرجع', type: 'code' },
        { key: 'net_total', label: 'خالص برگشتی', type: 'currency', align: 'end' },
        { key: 'grand_total', label: 'مبلغ نهایی', type: 'currency', align: 'end' }
      ],
      rows: rows as Record<string, string | number | null>[],
      summary: [{ label: 'تعداد برگشت', value: toPersianDigits(rows.length) }],
      totalCount: rows.length, fromDate, toDate, generatedAt, notes: []
    }
  }

  if (report.id === 'purchase-by-supplier') {
    const rows = await getList<{ supplier: string; supplier_name?: string; net_total: number; grand_total: number }>(
      'Purchase Invoice', ['supplier', 'supplier_name', 'net_total', 'grand_total'],
      [['company', '=', company], ['docstatus', '=', 1], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]], 500)
    const agg = new Map<string, { name: string; count: number; net: number; grand: number }>()
    for (const r of rows) {
      const cur = agg.get(r.supplier) ?? { name: r.supplier_name || r.supplier, count: 0, net: 0, grand: 0 }
      cur.count++; cur.net += Number(r.net_total || 0); cur.grand += Number(r.grand_total || 0)
      agg.set(r.supplier, cur)
    }
    const out = [...agg.entries()].map(([id, v]) => ({ supplier: id, supplier_name: v.name, invoice_count: v.count, net_total: v.net, grand_total: v.grand }))
    return {
      report,
      columns: [
        { key: 'supplier', label: 'کد تأمین‌کننده', type: 'code' },
        { key: 'supplier_name', label: 'تأمین‌کننده', type: 'text' },
        { key: 'invoice_count', label: 'تعداد فاکتور', type: 'number', align: 'center' },
        { key: 'net_total', label: 'جمع خالص', type: 'currency', align: 'end' },
        { key: 'grand_total', label: 'جمع نهایی', type: 'currency', align: 'end' }
      ],
      rows: out,
      summary: [{ label: 'تعداد تأمین‌کننده', value: toPersianDigits(out.length) }],
      totalCount: out.length, fromDate, toDate, generatedAt, notes: []
    }
  }

  if (report.id === 'purchase-returns') {
    const rows = await getList<Record<string, unknown>>('Purchase Invoice',
      ['name', 'posting_date', 'supplier_name', 'net_total', 'grand_total', 'return_against'],
      [['company', '=', company], ['docstatus', '=', 1], ['is_return', '=', 1], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]], 500, 'posting_date desc')
    return {
      report,
      columns: [
        { key: 'name', label: 'شماره فاکتور', type: 'code' },
        { key: 'posting_date', label: 'تاریخ', type: 'date' },
        { key: 'supplier_name', label: 'تأمین‌کننده', type: 'text' },
        { key: 'return_against', label: 'فاکتور مرجع', type: 'code' },
        { key: 'net_total', label: 'خالص برگشتی', type: 'currency', align: 'end' },
        { key: 'grand_total', label: 'مبلغ نهایی', type: 'currency', align: 'end' }
      ],
      rows: rows as Record<string, string | number | null>[],
      summary: [{ label: 'تعداد برگشت', value: toPersianDigits(rows.length) }],
      totalCount: rows.length, fromDate, toDate, generatedAt, notes: []
    }
  }

  if (report.id === 'serial-ledger') {
    const filters: unknown[] = options.warehouse ? [['warehouse', '=', options.warehouse]] : []
    const rows = await getList<Record<string, unknown>>('Serial No', ['name', 'item_code', 'item_name', 'warehouse', 'status'], filters, 500, 'modified desc')
    return {
      report,
      columns: [
        { key: 'name', label: 'سریال / IMEI', type: 'code' },
        { key: 'item_code', label: 'کد کالا', type: 'code' },
        { key: 'item_name', label: 'نام کالا', type: 'text' },
        { key: 'warehouse', label: 'انبار', type: 'text' },
        { key: 'status', label: 'وضعیت', type: 'text' }
      ],
      rows: rows as Record<string, string | number | null>[],
      summary: [{ label: 'تعداد سریال', value: toPersianDigits(rows.length) }],
      totalCount: rows.length, generatedAt, notes: []
    }
  }

  if (report.id === 'expense-report' || report.id === 'bank-cash-ledger') {
    const accTypes = report.id === 'expense-report' ? ['Expense Account', 'Direct Expense', 'Indirect Expense'] : ['Bank', 'Cash']
    const accts = await getList<{ name: string }>('Account', ['name'],
      report.id === 'expense-report'
        ? [['company', '=', company], ['is_group', '=', 0], ['root_type', '=', 'Expense']]
        : [['company', '=', company], ['is_group', '=', 0], ['account_type', 'in', accTypes]], 100)
    const names = accts.map(a => a.name)
    const rows = names.length
      ? await getList<{ posting_date: string; account: string; voucher_type: string; voucher_no: string; debit: number; credit: number; remarks?: string }>(
        'GL Entry', ['posting_date', 'account', 'voucher_type', 'voucher_no', 'debit', 'credit', 'remarks'],
        [['company', '=', company], ['is_cancelled', '=', 0], ['account', 'in', names], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]],
        500, 'posting_date desc')
      : []
    const mapped = rows.map(r => ({ ...r, account: translateAccountName(r.account) }))
    return {
      report,
      columns: [
        { key: 'posting_date', label: 'تاریخ', type: 'date' },
        { key: 'account', label: 'حساب', type: 'text' },
        { key: 'voucher_no', label: 'شماره سند', type: 'code' },
        { key: 'debit', label: 'بدهکار', type: 'currency', align: 'end' },
        { key: 'credit', label: 'بستانکار', type: 'currency', align: 'end' },
        { key: 'remarks', label: 'توضیحات', type: 'text' }
      ],
      rows: mapped,
      summary: [{ label: 'تعداد ردیف', value: toPersianDigits(mapped.length) }],
      totalCount: mapped.length, fromDate, toDate, generatedAt,
      notes: report.id === 'bank-cash-ledger' ? ['مانده نمایش‌داده‌شده بر اساس مانده دفتری سیستم است.'] : []
    }
  }

  if (report.id === 'payments-report') {
    const rows = await getList<{ name: string; posting_date: string; payment_type: string; party_name?: string; mode_of_payment?: string; paid_amount: number }>(
      'Payment Entry', ['name', 'posting_date', 'payment_type', 'party_name', 'mode_of_payment', 'paid_amount'],
      [['company', '=', company], ['docstatus', '=', 1], ['payment_type', 'in', ['Receive', 'Pay']], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]],
      500, 'posting_date desc')
    const mapped = rows.map(r => ({
      ...r,
      payment_type: r.payment_type === 'Receive' ? 'دریافت' : 'پرداخت'
    }))
    return {
      report,
      columns: [
        { key: 'name', label: 'شماره سند', type: 'code' },
        { key: 'posting_date', label: 'تاریخ', type: 'date' },
        { key: 'payment_type', label: 'نوع', type: 'text' },
        { key: 'party_name', label: 'طرف حساب', type: 'text' },
        { key: 'mode_of_payment', label: 'روش پرداخت', type: 'text' },
        { key: 'paid_amount', label: 'مبلغ', type: 'currency', align: 'end' }
      ],
      rows: mapped,
      summary: [{ label: 'مجموع اسناد', value: toPersianDigits(mapped.length) }],
      totalCount: mapped.length, fromDate, toDate, generatedAt,
      notes: ['انتقال‌های داخلی بین حساب‌های شرکت برای جلوگیری از تورم مصنوعی گردش حذف شده‌اند.']
    }
  }

  if (report.id === 'payroll-history') {
    const rows = await getList<Record<string, unknown>>('Salary Slip',
      ['name', 'employee_name', 'posting_date', 'gross_pay', 'total_deduction', 'net_pay', 'docstatus', 'status'],
      [['company', '=', company], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]], 500, 'posting_date desc')
    const mapped = rows.map(r => ({
      ...r,
      doc_label: r.docstatus === 1 ? 'تأییدشده' : r.docstatus === 2 ? 'لغوشده' : 'پیش‌نویس',
      pay_label: r.status === 'Paid' ? 'پرداخت کامل' : r.status === 'Partly Paid' ? 'پرداخت ناقص' : r.docstatus === 1 ? 'پرداخت‌نشده' : 'منتظر تأیید'
    }))
    return {
      report,
      columns: [
        { key: 'name', label: 'شماره فیش', type: 'code' },
        { key: 'employee_name', label: 'کارمند', type: 'text' },
        { key: 'posting_date', label: 'تاریخ', type: 'date' },
        { key: 'gross_pay', label: 'ناخالص', type: 'currency', align: 'end' },
        { key: 'total_deduction', label: 'کسورات', type: 'currency', align: 'end' },
        { key: 'net_pay', label: 'خالص پرداختی', type: 'currency', align: 'end' },
        { key: 'doc_label', label: 'وضعیت سند', type: 'text' },
        { key: 'pay_label', label: 'وضعیت پرداخت', type: 'text' }
      ],
      rows: mapped as Record<string, string | number | null>[],
      summary: [{ label: 'تعداد فیش', value: toPersianDigits(mapped.length) }],
      totalCount: mapped.length, fromDate, toDate, generatedAt, notes: []
    }
  }

  if (report.id === 'employee-advances') {
    const rows = await getList<Record<string, unknown>>('Employee Advance',
      ['name', 'employee_name', 'posting_date', 'purpose', 'advance_amount', 'paid_amount', 'status'],
      [['company', '=', company], ['posting_date', '>=', fromDate], ['posting_date', '<=', toDate]], 500, 'posting_date desc')
    return {
      report,
      columns: [
        { key: 'name', label: 'شماره سند', type: 'code' },
        { key: 'employee_name', label: 'کارمند', type: 'text' },
        { key: 'posting_date', label: 'تاریخ', type: 'date' },
        { key: 'purpose', label: 'شرح', type: 'text' },
        { key: 'advance_amount', label: 'مبلغ مساعده', type: 'currency', align: 'end' },
        { key: 'paid_amount', label: 'پرداخت‌شده', type: 'currency', align: 'end' },
        { key: 'status', label: 'وضعیت', type: 'text' }
      ],
      rows: rows as Record<string, string | number | null>[],
      summary: [{ label: 'تعداد مساعده', value: toPersianDigits(rows.length) }],
      totalCount: rows.length, fromDate, toDate, generatedAt, notes: []
    }
  }

  if (report.id === 'monthly-attendance') {
    const rows = await getList<{ name: string; employee_name?: string; attendance_date: string; status: string; leave_type?: string }>(
      'Attendance', ['name', 'employee_name', 'attendance_date', 'status', 'leave_type'],
      [['company', '=', company], ['attendance_date', '>=', fromDate], ['attendance_date', '<=', toDate]], 500, 'attendance_date desc')
    const statusFa: Record<string, string> = { Present: 'حاضر', Absent: 'غایب', 'On Leave': 'مرخصی', 'Half Day': 'نیم‌روز', 'Work From Home': 'دورکاری' }
    const mapped = rows.map(r => ({
      ...r,
      status: statusFa[r.status] ?? r.status,
      leave_type: r.leave_type ? translateLeaveTypeName(r.leave_type) : '—'
    }))
    return {
      report,
      columns: [
        { key: 'employee_name', label: 'کارمند', type: 'text' },
        { key: 'attendance_date', label: 'تاریخ', type: 'date' },
        { key: 'status', label: 'وضعیت', type: 'text' },
        { key: 'leave_type', label: 'نوع مرخصی', type: 'text' }
      ],
      rows: mapped,
      summary: [{ label: 'تعداد رکورد', value: toPersianDigits(mapped.length) }],
      totalCount: mapped.length, fromDate, toDate, generatedAt, notes: []
    }
  }

  // Contracts
  const today = todayIso()
  const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  const cFilters: unknown[] = report.id === 'contracts-active'
    ? [['docstatus', '=', 1], ['status', '=', 'Active']]
    : report.id === 'contracts-expiring'
      ? [['docstatus', '=', 1], ['status', '=', 'Active'], ['end_date', '>=', today], ['end_date', '<=', soon]]
      : [['docstatus', '=', 1], ['status', '!=', 'Active']]
  const cRows = await getList<Record<string, unknown>>('Contract', ['name', 'party_type', 'party_name', 'start_date', 'end_date', 'status'], cFilters, 500, 'end_date asc')
  return {
    report,
    columns: [
      { key: 'name', label: 'شماره قرارداد', type: 'code' },
      { key: 'party_name', label: 'طرف قرارداد', type: 'text' },
      { key: 'start_date', label: 'تاریخ شروع', type: 'date' },
      { key: 'end_date', label: 'تاریخ پایان', type: 'date' },
      { key: 'status', label: 'وضعیت', type: 'text' }
    ],
    rows: cRows as Record<string, string | number | null>[],
    summary: [{ label: 'تعداد قرارداد', value: toPersianDigits(cRows.length) }],
    totalCount: cRows.length, generatedAt,
    notes: ['ارزش قراردادها بدون سند مالی معتبر به‌عنوان درآمد قطعی محاسبه نمی‌شود.']
  }
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Generates an RTL SpreadsheetML (.xls) Excel workbook with ZERO external dependencies:
 * - Real RTL sheet direction
 * - True numeric cells for amounts (converted to Toman for IRR!)
 * - String cells preserving leading zeros for IDs/codes/serials
 * - Formula-injection neutralized text via sanitizeCsvCell
 * - Report title, Jalali period, generation timestamp & ALL filtered rows
 */
export function buildExcelSpreadsheetXml(result: ReportRunResult, currencyUnit: 'toman' | 'rial' = 'toman'): string {
  const factor = currencyUnit === 'toman' ? 0.1 : 1
  const unitLabel = currencyUnit === 'toman' ? 'تومان' : 'ریال'
  const genFa = formatJalaliDate(result.generatedAt.slice(0, 10))
  const rangeText = result.fromDate && result.toDate
    ? `${formatJalaliDate(result.fromDate)} تا ${formatJalaliDate(result.toDate)}`
    : 'همه سوابق'

  const headerRows = [
    `<Row><Cell><Data ss:Type="String">${escapeXml(result.report.title)}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">${escapeXml(`بازه گزارش: ${rangeText} | تاریخ تهیه: ${genFa} | واحد مبالغ: ${unitLabel}`)}</Data></Cell></Row>`,
    `<Row></Row>`,
    `<Row>${result.columns.map(c => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`).join('')}</Row>`
  ]

  const dataRows = result.rows.map(row => {
    const cells = result.columns.map(c => {
      const raw = row[c.key]
      if (raw === null || raw === undefined || raw === '') {
        return `<Cell><Data ss:Type="String"></Data></Cell>`
      }
      if (c.type === 'currency') {
        const n = Number(toLatinDigits(String(raw)).replace(/,/g, ''))
        const scaled = Number.isFinite(n) ? Math.round(n * factor * 100) / 100 : 0
        return `<Cell ss:StyleID="num"><Data ss:Type="Number">${scaled}</Data></Cell>`
      }
      if (c.type === 'number' || c.type === 'percent') {
        const n = Number(toLatinDigits(String(raw)).replace(/,/g, ''))
        if (Number.isFinite(n)) return `<Cell ss:StyleID="num"><Data ss:Type="Number">${n}</Data></Cell>`
      }
      if (c.type === 'date') {
        return `<Cell><Data ss:Type="String">${escapeXml(formatJalaliDate(String(raw)))}</Data></Cell>`
      }
      // Sanitize against formula injection while preserving leading zeros
      const safe = sanitizeCsvCell(String(raw))
      return `<Cell><Data ss:Type="String">${escapeXml(safe)}</Data></Cell>`
    })
    return `<Row>${cells.join('')}</Row>`
  })

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Font ss:FontName="Tahoma" ss:Size="10"/></Style>
  <Style ss:ID="hdr"><Font ss:FontName="Tahoma" ss:Size="10" ss:Bold="1"/><Interior ss:Color="#EEF2F6" ss:Pattern="Solid"/></Style>
  <Style ss:ID="num"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><NumberFormat ss:Format="#,##0.##"/></Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(result.report.title.slice(0, 30))}">
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><DisplayRightToLeft/></WorksheetOptions>
  <Table>
   ${headerRows.join('\n   ')}
   ${dataRows.join('\n   ')}
  </Table>
 </Worksheet>
</Workbook>`
}

export function downloadExcelReport(result: ReportRunResult, currencyUnit: 'toman' | 'rial' = 'toman'): void {
  const xml = buildExcelSpreadsheetXml(result, currencyUnit)
  const blob = new Blob(['\uFEFF', xml], { type: 'application/vnd.ms-excel;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Farzam-${result.report.id}-${todayIso()}.xls`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export { sumDecimalStrings }
