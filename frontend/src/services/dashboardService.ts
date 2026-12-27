import { CalendarDate, PersianCalendar } from '@internationalized/date'
import { frappeRequest } from './frappeClient.ts'
import { todayIso } from './itemService.ts'
import {
  findActiveFiscalYear,
  formatAccountingAmount,
  formatSignedRialAsToman,
  getLeafAccountBalances,
  hasAccountingPermission,
  runErpReport,
  sumDecimalStrings,
  subtractDecimalStrings,
  type FiscalYearRecord
} from './accountingService.ts'
import {
  formatJalaliDate,
  numberToPlainDecimal,
  persianDateFromIso,
  toGregorianIso,
  toLatinDigits,
  toPersianDigits
} from '../utils/localization.ts'
import { stripCompanyAbbr, translateAccountName, translateReportColumnLabel } from '../utils/accountingLabels.ts'

export type DashboardPeriodPreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'current_fy'
  | 'previous_fy'
  | 'custom'

export interface DashboardDateRange {
  preset: DashboardPeriodPreset
  label: string
  fromDate: string
  toDate: string
  asOfDate: string
  prevFromDate: string | null
  prevToDate: string | null
  prevLabel: string | null
  fiscalYear: string | null
  unavailableReason?: string
}

export interface PeriodDelta {
  diffRial: string
  pct: number | null
  direction: 'up' | 'down' | 'flat'
  label: string
}

export interface TrendSeriesPoint {
  key: string
  label: string
  salesRial: number
  grossProfitRial: number
  netProfitRial: number
  receiptsRial: number
  paymentsRial: number
  expensesRial: number
}

export interface BreakdownItem {
  key: string
  label: string
  amountRial: string
  numericValue: number
  count?: number
  sharePct: number
  to?: { name: string; params?: Record<string, string>; query?: Record<string, string> }
}

export interface AttentionItem {
  id: string
  title: string
  detail: string
  severity: 'error' | 'warning' | 'info'
  count: number
  amountRial?: string
  to: { name: string; params?: Record<string, string>; query?: Record<string, string> }
}

export interface BankCashBalanceRow {
  account: string
  label: string
  accountType: 'Bank' | 'Cash'
  bankName: string
  balanceRial: string
}

export interface DashboardSnapshot {
  meta: {
    company: string
    currency: string
    range: DashboardDateRange
    fetchMs: number
    requestCount: number
    generatedAt: string
    hasErrors: boolean
    partialWarnings: string[]
  }
  permissions: {
    canAccounting: boolean
    canSales: boolean
    canPurchase: boolean
    canTreasury: boolean
    canInventory: boolean
    canContracts: boolean
    canHr: boolean
  }
  kpis: {
    netSalesRial: string | null
    netSalesDelta: PeriodDelta | null
    grossProfitRial: string | null
    grossProfitDelta: PeriodDelta | null
    netProfitRial: string | null
    netProfitDelta: PeriodDelta | null
    cashAndBankRial: string | null
    receivablesRial: string | null
    payablesRial: string | null
    inventoryValueRial: string | null
    operatingExpensesRial: string | null
    operatingExpensesDelta: PeriodDelta | null
  }
  trend: TrendSeriesPoint[]
  revenueByGroup: BreakdownItem[]
  expensesByAccount: BreakdownItem[]
  sales: {
    invoiceCount: number
    returnCount: number
    grossSalesBeforeReturnRial: string
    returnsRial: string
    netSalesRial: string
    avgInvoiceRial: string
    topCustomers: BreakdownItem[]
    topItems: BreakdownItem[]
  } | null
  purchasing: {
    invoiceCount: number
    returnCount: number
    netPurchaseRial: string
    returnsRial: string
    topSuppliers: BreakdownItem[]
    topItems: BreakdownItem[]
  } | null
  inventory: {
    totalValueRial: string
    totalQty: number
    skuCount: number
    outOfStockCount: number
    lowStockCount: number
    hasReorderRules: boolean
    activeSerialCount: number
    warehouses: BreakdownItem[]
    fastItems: BreakdownItem[]
    slowItems: BreakdownItem[]
    slowWindowDays: number
  } | null
  treasury: {
    bankTotalRial: string
    cashTotalRial: string
    pettyCashTotalRial: string
    receiptsRial: string
    paymentsRial: string
    overdueReceivablesRial: string
    overdueReceivablesCount: number
    overduePayablesRial: string
    overduePayablesCount: number
    upcomingChequesCount: number
    accounts: BankCashBalanceRow[]
  } | null
  contracts: {
    activeCount: number
    expiringSoonCount: number
    expiredCount: number
    linkedValueRial: string
  } | null
  hr: {
    activeEmployees: number
    monthlyPayrollCostRial: string
    paidPayrollRial: string
    unpaidPayrollRial: string
    unpaidSlipsCount: number
    openAdvancesRial: string
    payrollTrend: TrendSeriesPoint[]
  } | null
  attention: AttentionItem[]
  fiscalYears: FiscalYearRecord[]
}

export const DASHBOARD_PERIOD_ITEMS: { value: DashboardPeriodPreset; label: string }[] = [
  { value: 'today', label: 'امروز' },
  { value: 'this_week', label: 'هفته جاری' },
  { value: 'this_month', label: 'ماه جاری' },
  { value: 'last_month', label: 'ماه گذشته' },
  { value: 'this_quarter', label: 'فصل جاری' },
  { value: 'current_fy', label: 'سال مالی جاری' },
  { value: 'previous_fy', label: 'سال مالی گذشته' },
  { value: 'custom', label: 'بازه دلخواه' }
]

const persianCal = new PersianCalendar()

function toDecNum(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0
  const clean = toLatinDigits(String(val)).replace(/٬/g, ',').replace(/,/g, '').replace('٫', '.').trim()
  const n = Number(clean)
  return Number.isFinite(n) ? n : 0
}

function scaledInt(val: unknown): bigint {
  const rawTxt = typeof val === 'number' ? (numberToPlainDecimal(val) ?? '0') : String(val ?? '0')
  const txt = toLatinDigits(rawTxt).replace(/٬/g, ',').replace(/,/g, '').replace('٫', '.').trim()
  if (!/^-?\d+(?:\.\d+)?$/.test(txt)) return 0n
  const neg = txt.startsWith('-')
  const clean = neg ? txt.slice(1) : txt
  const [w = '0', f = ''] = clean.split('.')
  const raw = BigInt(`${w}${f.padEnd(4, '0').slice(0, 4)}`)
  return neg ? -raw : raw
}

function fromScaled(val: bigint): string {
  const neg = val < 0n
  const abs = neg ? -val : val
  const s = abs.toString().padStart(5, '0')
  const w = s.slice(0, -4)
  const f = s.slice(-4).replace(/0+$/, '')
  return `${neg ? '-' : ''}${f ? `${w}.${f}` : w}`
}

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

function diffDaysInclusive(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`)
  const b = Date.parse(`${toIso}T00:00:00Z`)
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1)
}

/**
 * Pure Jalali + Fiscal Year date range resolver.
 * Never alters document dates or ERPNext company fiscal settings.
 */
export function resolveDashboardRange(
  preset: DashboardPeriodPreset,
  fiscalYears: FiscalYearRecord[],
  referenceIso = todayIso(),
  customFrom?: string,
  customTo?: string
): DashboardDateRange {
  const ref = persianDateFromIso(referenceIso)
  const activeFy = findActiveFiscalYear(fiscalYears, referenceIso) ?? fiscalYears[0] ?? null
  const sortedFys = [...fiscalYears].sort((a, b) => b.year_start_date.localeCompare(a.year_start_date))
  const prevFy = activeFy
    ? sortedFys.find(f => f.year_end_date < activeFy.year_start_date) ?? null
    : null

  const pDate = ref ? new CalendarDate(persianCal, ref.year, ref.month, ref.day) : null

  const makePrevBySpan = (from: string, to: string, label: string) => {
    const days = diffDaysInclusive(from, to)
    const prevTo = addDaysIso(from, -1)
    const prevFrom = addDaysIso(prevTo, -(days - 1))
    return { prevFromDate: prevFrom, prevToDate: prevTo, prevLabel: label }
  }

  if (preset === 'today') {
    const prev = addDaysIso(referenceIso, -1)
    return {
      preset,
      label: `امروز (${formatJalaliDate(referenceIso)})`,
      fromDate: referenceIso,
      toDate: referenceIso,
      asOfDate: referenceIso,
      prevFromDate: prev,
      prevToDate: prev,
      prevLabel: 'دیروز',
      fiscalYear: activeFy?.name ?? null
    }
  }

  if (preset === 'this_week') {
    // Iran week starts on Saturday (day 6 in JS getDay(): Sun=0..Sat=6)
    const jsDay = new Date(`${referenceIso}T12:00:00Z`).getUTCDay()
    const offsetFromSat = (jsDay + 1) % 7
    const fromDate = addDaysIso(referenceIso, -offsetFromSat)
    const toDate = referenceIso
    return {
      preset,
      label: `هفته جاری (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`,
      fromDate,
      toDate,
      asOfDate: toDate,
      ...makePrevBySpan(fromDate, toDate, 'بازه مشابه هفته قبل'),
      fiscalYear: activeFy?.name ?? null
    }
  }

  if (preset === 'this_month' && pDate) {
    const start = new CalendarDate(persianCal, pDate.year, pDate.month, 1)
    const fromDate = toGregorianIso(start)
    const toDate = referenceIso
    const prevStart = start.subtract({ months: 1 })
    const prevEnd = prevStart.add({ days: Math.max(0, diffDaysInclusive(fromDate, toDate) - 1) })
    const lastDayPrev = start.subtract({ days: 1 })
    const prevToDate = toGregorianIso(prevEnd.compare(lastDayPrev) > 0 ? lastDayPrev : prevEnd)
    return {
      preset,
      label: `ماه جاری (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`,
      fromDate,
      toDate,
      asOfDate: toDate,
      prevFromDate: toGregorianIso(prevStart),
      prevToDate,
      prevLabel: 'بازه مشابه ماه قبل',
      fiscalYear: activeFy?.name ?? null
    }
  }

  if (preset === 'last_month' && pDate) {
    const thisStart = new CalendarDate(persianCal, pDate.year, pDate.month, 1)
    const prevStart = thisStart.subtract({ months: 1 })
    const prevEnd = thisStart.subtract({ days: 1 })
    const prevPrevStart = prevStart.subtract({ months: 1 })
    const prevPrevEnd = prevStart.subtract({ days: 1 })
    const fromDate = toGregorianIso(prevStart)
    const toDate = toGregorianIso(prevEnd)
    return {
      preset,
      label: `ماه گذشته (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`,
      fromDate,
      toDate,
      asOfDate: toDate,
      prevFromDate: toGregorianIso(prevPrevStart),
      prevToDate: toGregorianIso(prevPrevEnd),
      prevLabel: 'دو ماه قبل',
      fiscalYear: activeFy?.name ?? null
    }
  }

  if (preset === 'this_quarter' && pDate) {
    const qStartMonth = Math.floor((pDate.month - 1) / 3) * 3 + 1
    const qStart = new CalendarDate(persianCal, pDate.year, qStartMonth, 1)
    const fromDate = toGregorianIso(qStart)
    const toDate = referenceIso
    const prevQStart = qStart.subtract({ months: 3 })
    const prevQEnd = prevQStart.add({ days: Math.max(0, diffDaysInclusive(fromDate, toDate) - 1) })
    const prevQLast = qStart.subtract({ days: 1 })
    return {
      preset,
      label: `فصل جاری (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`,
      fromDate,
      toDate,
      asOfDate: toDate,
      prevFromDate: toGregorianIso(prevQStart),
      prevToDate: toGregorianIso(prevQEnd.compare(prevQLast) > 0 ? prevQLast : prevQEnd),
      prevLabel: 'بازه مشابه فصل قبل',
      fiscalYear: activeFy?.name ?? null
    }
  }

  if (preset === 'previous_fy') {
    if (!prevFy) {
      return {
        preset,
        label: 'سال مالی گذشته',
        fromDate: activeFy?.year_start_date ?? referenceIso,
        toDate: activeFy?.year_end_date ?? referenceIso,
        asOfDate: activeFy?.year_end_date ?? referenceIso,
        prevFromDate: null,
        prevToDate: null,
        prevLabel: null,
        fiscalYear: null,
        unavailableReason: 'سال مالی گذشته در ERPNext تعریف نشده است.'
      }
    }
    return {
      preset,
      label: `سال مالی گذشته (${formatJalaliDate(prevFy.year_start_date)} تا ${formatJalaliDate(prevFy.year_end_date)})`,
      fromDate: prevFy.year_start_date,
      toDate: prevFy.year_end_date,
      asOfDate: prevFy.year_end_date,
      prevFromDate: null,
      prevToDate: null,
      prevLabel: null,
      fiscalYear: prevFy.name
    }
  }

  if (preset === 'custom' && customFrom && customTo) {
    const fromDate = customFrom <= customTo ? customFrom : customTo
    const toDate = customFrom <= customTo ? customTo : customFrom
    return {
      preset,
      label: `بازه دلخواه (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`,
      fromDate,
      toDate,
      asOfDate: toDate,
      ...makePrevBySpan(fromDate, toDate, 'دوره مشابه قبل'),
      fiscalYear: findActiveFiscalYear(fiscalYears, toDate)?.name ?? activeFy?.name ?? null
    }
  }

  // Default: current_fy
  const fromDate = activeFy?.year_start_date ?? `${referenceIso.slice(0, 4)}-01-01`
  const toDate = activeFy?.year_end_date ?? referenceIso
  const effectiveTo = toDate > referenceIso ? referenceIso : toDate
  return {
    preset: 'current_fy',
    label: activeFy
      ? `سال مالی جاری (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`
      : `سال جاری (${formatJalaliDate(fromDate)} تا ${formatJalaliDate(toDate)})`,
    fromDate,
    toDate: effectiveTo,
    asOfDate: effectiveTo,
    prevFromDate: prevFy?.year_start_date ?? null,
    prevToDate: prevFy?.year_end_date ?? null,
    prevLabel: prevFy ? 'سال مالی گذشته' : null,
    fiscalYear: activeFy?.name ?? null
  }
}

/**
 * Pure comparison helper.
 * NEVER computes misleading percentage growth when previous value is zero!
 */
export function computePeriodDelta(currentRial: string | number | null, previousRial: string | number | null): PeriodDelta | null {
  if (currentRial === null || previousRial === null) return null
  const cur = scaledInt(currentRial)
  const prev = scaledInt(previousRial)
  const diff = cur - prev
  const direction: PeriodDelta['direction'] = diff > 0n ? 'up' : diff < 0n ? 'down' : 'flat'
  if (prev === 0n) {
    return {
      diffRial: fromScaled(diff),
      pct: null,
      direction,
      label: diff === 0n ? 'بدون تغییر' : 'دوره قبل صفر بوده است'
    }
  }
  const pct = (Number(diff) / Math.abs(Number(prev))) * 100
  const rounded = Math.round(pct * 10) / 10
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  return {
    diffRial: fromScaled(diff),
    pct: rounded,
    direction,
    label: `${sign}${toPersianDigits(Math.abs(rounded).toString().replace('.', '٫'))}٪`
  }
}

/**
 * Extracts core P&L metrics from standard ERPNext Profit and Loss Statement report output.
 * Strictly prioritizes exact `Cost of Goods Sold` row (never raw `Stock Expenses` or Purchases).
 */
export function extractPlMetrics(result: { rows?: Record<string, unknown>[]; summary?: { label?: string; value?: unknown }[] } | null): {
  incomeRial: string
  cogsRial: string
  grossProfitRial: string
  operatingExpensesRial: string
  netProfitRial: string
} | null {
  if (!result?.rows) return null
  const rows = result.rows
  const summary = result.summary ?? []

  const getRowTotal = (row: Record<string, unknown> | undefined) => {
    if (!row) return '0'
    if (row.total !== undefined && row.total !== null && row.total !== '') return String(row.total)
    let sum = 0n
    for (const [k, v] of Object.entries(row)) {
      if (['account', 'account_name', 'parent_account', 'indent', 'is_group', 'currency', 'has_value', 'total'].includes(k)) continue
      if (v !== null && v !== undefined && v !== '' && typeof v !== 'boolean') {
        sum += scaledInt(v)
      }
    }
    return fromScaled(sum)
  }

  const labelOf = (row: Record<string, unknown>) => stripCompanyAbbr(String(row.account_name || row.account || '').replace(/^'+|'+$/g, '').trim())

  const incomeRow = rows.find(r => labelOf(r) === 'Total Income (Credit)') ?? rows.find(r => labelOf(r) === 'Income')
  const totalExpenseRow = rows.find(r => labelOf(r) === 'Total Expense (Debit)') ?? rows.find(r => labelOf(r) === 'Expenses')
  const cogsRow = rows.find(r => labelOf(r) === 'Cost of Goods Sold')
  const indirectExpRow = rows.find(r => labelOf(r) === 'Indirect Expenses')
  const profitRow = rows.find(r => labelOf(r) === 'Profit for the year')

  const incomeRial = incomeRow
    ? getRowTotal(incomeRow)
    : String(summary.find(s => /Total Income/i.test(String(s.label ?? '')))?.value ?? '0')
  const totalExpenseRial = totalExpenseRow
    ? getRowTotal(totalExpenseRow)
    : String(summary.find(s => /Total Expense/i.test(String(s.label ?? '')))?.value ?? '0')
  const cogsRial = cogsRow ? getRowTotal(cogsRow) : '0'
  const grossProfitRial = subtractDecimalStrings(incomeRial, cogsRial)
  const operatingExpensesRial = indirectExpRow
    ? getRowTotal(indirectExpRow)
    : subtractDecimalStrings(totalExpenseRial, cogsRial)
  const netProfitRial = profitRow
    ? getRowTotal(profitRow)
    : String(summary.find(s => /Profit/i.test(String(s.label ?? '')))?.value ?? subtractDecimalStrings(incomeRial, totalExpenseRial))

  return {
    incomeRial: sumDecimalStrings([incomeRial]),
    cogsRial: sumDecimalStrings([cogsRial]),
    grossProfitRial,
    operatingExpensesRial,
    netProfitRial: sumDecimalStrings([netProfitRial])
  }
}

export function buildBreakdown(
  entries: { key: string; label: string; amountRial: string; count?: number; to?: BreakdownItem['to'] }[],
  limit = 6
): BreakdownItem[] {
  const positive = entries
    .map(e => ({ ...e, numericValue: Math.abs(toDecNum(e.amountRial)) }))
    .filter(e => e.numericValue > 0)
    .sort((a, b) => b.numericValue - a.numericValue)
  const total = positive.reduce((s, e) => s + e.numericValue, 0)
  return positive.slice(0, limit).map(e => ({
    key: e.key,
    label: e.label,
    amountRial: e.amountRial,
    numericValue: e.numericValue,
    count: e.count,
    sharePct: total > 0 ? Math.round((e.numericValue / total) * 1000) / 10 : 0,
    to: e.to
  }))
}

async function safeGetList<T>(
  doctype: string,
  fields: string[],
  filters: unknown[] = [],
  limit = 100,
  orderBy?: string
): Promise<T[]> {
  const res = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body: {
      doctype,
      fields,
      ...(filters.length ? { filters } : {}),
      limit_page_length: limit,
      ...(orderBy ? { order_by: orderBy } : {})
    }
  })
  return res?.message ?? []
}

async function safeGetCount(doctype: string, filters: unknown[] = []): Promise<number> {
  const res = await frappeRequest<{ message?: number }>('/api/method/frappe.client.get_count', {
    method: 'POST',
    body: { doctype, filters }
  })
  return Number(res?.message ?? 0)
}

async function checkPerm(doctype: string): Promise<boolean> {
  return hasAccountingPermission(doctype, 'read').catch(() => false)
}

/**
 * Fetches the unified Management Dashboard snapshot from real ERPNext v15 / HRMS v15.64.14 endpoints.
 * UI-independent so it can be reused by future automation, digest emails, or MCP tools.
 */
export async function fetchManagementDashboard(options: {
  preset: DashboardPeriodPreset
  customFrom?: string
  customTo?: string
  comparePrevious?: boolean
  slowWindowDays?: number
} = { preset: 'current_fy', comparePrevious: true, slowWindowDays: 90 }): Promise<DashboardSnapshot> {
  const started = performance.now()
  let requestCount = 0
  const track = <T>(p: Promise<T>): Promise<T> => {
    requestCount++
    return p
  }
  const warnings: string[] = []

  // 1. Check real module permissions (server-side, deny-by-default)
  const [
    canAccounting, canSales, canPurchase, canTreasury, canInventory, canContracts, canHrEmp, canHrSlip,
    companies, fiscalYears
  ] = await Promise.all([
    track(checkPerm('Account')),
    track(checkPerm('Sales Invoice')),
    track(checkPerm('Purchase Invoice')),
    track(checkPerm('Payment Entry')),
    track(checkPerm('Bin')),
    track(checkPerm('Contract')),
    track(checkPerm('Employee')),
    track(checkPerm('Salary Slip')),
    track(safeGetList<{ name: string; default_currency: string }>('Company', ['name', 'default_currency'], [], 5).catch(() => [])),
    track(safeGetList<FiscalYearRecord>('Fiscal Year', ['name', 'year_start_date', 'year_end_date', 'disabled'], [['disabled', '=', 0]], 20, 'year_start_date desc').catch(() => []))
  ])

  const canHr = canHrEmp || canHrSlip
  const company = companies[0]?.name ?? ''
  const currency = companies[0]?.default_currency ?? 'IRR'
  const range = resolveDashboardRange(options.preset, fiscalYears, todayIso(), options.customFrom, options.customTo)
  const slowWindowDays = options.slowWindowDays ?? 90

  const fyName = range.fiscalYear || fiscalYears[0]?.name || ''

  // 2. Parallel batched real backend queries (zero N+1!)
  interface PlMetrics {
    incomeRial: string
    cogsRial: string
    grossProfitRial: string
    operatingExpensesRial: string
    netProfitRial: string
  }
  const tasks: Promise<void>[] = []
  let plCurrent: PlMetrics | null = null
  let plPrev: PlMetrics | null = null
  let trend: TrendSeriesPoint[] = []
  let expensesByAccount: BreakdownItem[] = []
  let cashAndBankRial: string | null = null
  let receivablesRial: string | null = null
  let payablesRial: string | null = null
  let inventoryValueRial: string | null = null
  let revenueByGroup: BreakdownItem[] = []
  let sales: DashboardSnapshot['sales'] = null
  let purchasing: DashboardSnapshot['purchasing'] = null
  let inventory: DashboardSnapshot['inventory'] = null
  let treasury: DashboardSnapshot['treasury'] = null
  let contracts: DashboardSnapshot['contracts'] = null
  let hr: DashboardSnapshot['hr'] = null
  const attention: AttentionItem[] = []

  if (company && canAccounting && fyName && !range.unavailableReason) {
    tasks.push((async () => {
      try {
        const res = await track(runErpReport('Profit and Loss Statement', {
          company,
          filter_based_on: 'Date Range',
          period_start_date: range.fromDate,
          period_end_date: range.toDate,
          from_fiscal_year: fyName,
          to_fiscal_year: fyName,
          periodicity: 'Monthly',
          accumulated_values: 0
        }))
        plCurrent = extractPlMetrics(res)

        // Monthly trend series from P&L columns (real Jalali labels!)
        const cols = (res.columns ?? []) as { fieldname?: string; label?: string }[]
        const periodCols = cols.filter(c => c.fieldname && !['account', 'currency', 'total', 'parent_account', 'indent', 'is_group'].includes(c.fieldname))
        const labelOf = (r: Record<string, unknown>) => stripCompanyAbbr(String(r.account_name || r.account || '').replace(/^'+|'+$/g, '').trim())
        const incomeRow = res.rows.find(r => labelOf(r) === 'Total Income (Credit)') ?? res.rows.find(r => labelOf(r) === 'Income')
        const cogsRow = res.rows.find(r => labelOf(r) === 'Cost of Goods Sold')
        const indirectRow = res.rows.find(r => labelOf(r) === 'Indirect Expenses')
        const expTotalRow = res.rows.find(r => labelOf(r) === 'Total Expense (Debit)') ?? res.rows.find(r => labelOf(r) === 'Expenses')
        const profitRow = res.rows.find(r => labelOf(r) === 'Profit for the year')

        trend = periodCols.map(c => {
          const k = c.fieldname!
          const inc = toDecNum(incomeRow?.[k])
          const cogs = toDecNum(cogsRow?.[k])
          const exp = indirectRow ? toDecNum(indirectRow[k]) : Math.max(0, toDecNum(expTotalRow?.[k]) - cogs)
          const net = profitRow ? toDecNum(profitRow[k]) : inc - toDecNum(expTotalRow?.[k])
          return {
            key: k,
            label: translateReportColumnLabel(k, c.label || k),
            salesRial: inc,
            grossProfitRial: inc - cogs,
            netProfitRial: net,
            receiptsRial: 0,
            paymentsRial: 0,
            expensesRial: exp
          }
        })

        // Real leaf Expense accounts breakdown
        const expRows = res.rows
          .filter(r => {
            const lbl = labelOf(r)
            return Number(r.is_group ?? 0) === 0
              && lbl
              && !lbl.startsWith('Total ')
              && lbl !== 'Profit for the year'
              && lbl !== 'Cost of Goods Sold'
              && Number(r.indent ?? 0) >= 2
          })
          .map(r => {
            const rawName = String(r.account || r.account_name || '')
            const amt = r.total !== undefined ? String(r.total) : '0'
            return { rawName, label: translateAccountName(rawName), amt: toDecNum(amt) }
          })
          .filter(r => r.amt > 0 && !['Total Expense', 'Total Income'].includes(stripCompanyAbbr(r.rawName)))

        if (expRows.length) {
          expensesByAccount = buildBreakdown(expRows.map(e => ({
            key: e.rawName,
            label: e.label,
            amountRial: String(e.amt),
            to: { name: 'reports', query: { report: 'expense-report', from: range.fromDate, to: range.toDate } }
          })), 6)
        }
      } catch {
        warnings.push('گزارش سود و زیان برای بازه انتخابی در دسترس نبود.')
      }

      // Optional comparison period P&L
      if (options.comparePrevious && range.prevFromDate && range.prevToDate) {
        try {
          const prevRes = await track(runErpReport('Profit and Loss Statement', {
            company,
            filter_based_on: 'Date Range',
            period_start_date: range.prevFromDate,
            period_end_date: range.prevToDate,
            from_fiscal_year: fyName,
            to_fiscal_year: fyName,
            periodicity: 'Yearly',
            accumulated_values: 0
          }))
          plPrev = extractPlMetrics(prevRes)
        } catch {
          plPrev = null
        }
      }
    })())
  }

  // Sales + Revenue by real Item Group (Gross Profit report)
  if (company && canSales && !range.unavailableReason) {
    tasks.push((async () => {
      try {
        const [invRows, gpGroup, gpCust, gpItem] = await Promise.all([
          track(safeGetList<{ name: string; is_return: 0 | 1; net_total: number; grand_total: number; outstanding_amount: number; due_date?: string; posting_date: string }>(
            'Sales Invoice',
            ['name', 'is_return', 'net_total', 'grand_total', 'outstanding_amount', 'due_date', 'posting_date'],
            [['company', '=', company], ['docstatus', '=', 1], ['posting_date', '>=', range.fromDate], ['posting_date', '<=', range.toDate]],
            500
          )),
          track(runErpReport('Gross Profit', { company, from_date: range.fromDate, to_date: range.toDate, group_by: 'Item Group' }).catch(() => null)),
          track(runErpReport('Gross Profit', { company, from_date: range.fromDate, to_date: range.toDate, group_by: 'Customer' }).catch(() => null)),
          track(runErpReport('Gross Profit', { company, from_date: range.fromDate, to_date: range.toDate, group_by: 'Item Code' }).catch(() => null))
        ])

        const normal = invRows.filter(i => !i.is_return)
        const returns = invRows.filter(i => i.is_return === 1)
        const grossBeforeReturn = sumDecimalStrings(normal.map(i => i.net_total))
        const returnsTotal = sumDecimalStrings(returns.map(i => Math.abs(Number(i.net_total || 0))))
        const netSalesTotal = subtractDecimalStrings(grossBeforeReturn, returnsTotal)
        const avgNum = normal.length > 0 ? toDecNum(grossBeforeReturn) / normal.length : 0

        const mapGp = (res: Awaited<ReturnType<typeof runErpReport>> | null, keyField: string, target: 'item' | 'customer' | 'group') => {
          if (!res?.rows) return []
          return buildBreakdown(res.rows
            .filter(r => r[keyField] && String(r[keyField]).toLowerCase() !== 'total')
            .map(r => {
              const k = String(r[keyField])
              const lbl = String(r.item_name || r.customer_name || k)
              return {
                key: k,
                label: lbl,
                amountRial: String(r.selling_amount ?? 0),
                to: target === 'customer'
                  ? { name: 'customer-record', params: { id: k } }
                  : target === 'item'
                    ? { name: 'item-record', params: { id: k } }
                    : { name: 'reports', query: { report: 'gross-profit', from: range.fromDate, to: range.toDate } }
              }
            }), 6)
        }

        revenueByGroup = mapGp(gpGroup, 'item_group', 'group')
        sales = {
          invoiceCount: normal.length,
          returnCount: returns.length,
          grossSalesBeforeReturnRial: grossBeforeReturn,
          returnsRial: returnsTotal,
          netSalesRial: netSalesTotal,
          avgInvoiceRial: String(Math.round(avgNum)),
          topCustomers: mapGp(gpCust, 'customer', 'customer'),
          topItems: mapGp(gpItem, 'item_code', 'item')
        }
      } catch {
        warnings.push('اطلاعات فروش برای بازه انتخابی کامل دریافت نشد.')
      }
    })())
  }

  // Purchasing summary
  if (company && canPurchase && !range.unavailableReason) {
    tasks.push((async () => {
      try {
        const piRows = await track(safeGetList<{ name: string; supplier: string; supplier_name?: string; is_return: 0 | 1; net_total: number; grand_total: number }>(
          'Purchase Invoice',
          ['name', 'supplier', 'supplier_name', 'is_return', 'net_total', 'grand_total'],
          [['company', '=', company], ['docstatus', '=', 1], ['posting_date', '>=', range.fromDate], ['posting_date', '<=', range.toDate]],
          500
        ))
        const normal = piRows.filter(i => !i.is_return)
        const returns = piRows.filter(i => i.is_return === 1)
        const netPurchase = sumDecimalStrings(piRows.map(i => i.net_total))
        const returnsTotal = sumDecimalStrings(returns.map(i => Math.abs(Number(i.net_total || 0))))
        const bySup = new Map<string, { label: string; amt: bigint; count: number }>()
        for (const row of normal) {
          const cur = bySup.get(row.supplier) ?? { label: row.supplier_name || row.supplier, amt: 0n, count: 0 }
          cur.amt += scaledInt(row.net_total)
          cur.count++
          bySup.set(row.supplier, cur)
        }
        purchasing = {
          invoiceCount: normal.length,
          returnCount: returns.length,
          netPurchaseRial: netPurchase,
          returnsRial: returnsTotal,
          topSuppliers: buildBreakdown([...bySup.entries()].map(([k, v]) => ({
            key: k,
            label: v.label,
            amountRial: fromScaled(v.amt),
            count: v.count,
            to: { name: 'supplier-record', params: { id: k } }
          })), 5),
          topItems: []
        }
      } catch {
        warnings.push('اطلاعات خرید در دسترس نبود.')
      }
    })())
  }

  // Treasury: leaf Bank/Cash book balances + Payment Entry (excluding Internal Transfer!) + AR/AP
  if (company && (canTreasury || canAccounting)) {
    tasks.push((async () => {
      try {
        const [leafAccounts, peRows, arRes, apRes, overdueArRows, overdueApRows, bankAccts] = await Promise.all([
          track(safeGetList<{ name: string; account_name: string; account_type: string }>(
            'Account', ['name', 'account_name', 'account_type'],
            [['company', '=', company], ['is_group', '=', 0], ['disabled', '=', 0], ['account_type', 'in', ['Bank', 'Cash']]], 50
          )),
          canTreasury && !range.unavailableReason
            ? track(safeGetList<{ name: string; payment_type: string; paid_amount: number; received_amount: number; posting_date: string; mode_of_payment?: string }>(
              'Payment Entry', ['name', 'payment_type', 'paid_amount', 'received_amount', 'posting_date', 'mode_of_payment'],
              [['company', '=', company], ['docstatus', '=', 1], ['payment_type', 'in', ['Receive', 'Pay']], ['posting_date', '>=', range.fromDate], ['posting_date', '<=', range.toDate]],
              500
            ))
            : Promise.resolve([]),
          canSales ? track(runErpReport('Accounts Receivable Summary', { company, report_date: range.asOfDate }).catch(() => null)) : Promise.resolve(null),
          canPurchase ? track(runErpReport('Accounts Payable Summary', { company, report_date: range.asOfDate }).catch(() => null)) : Promise.resolve(null),
          canSales
            ? track(safeGetList<{ name: string; outstanding_amount: number }>('Sales Invoice', ['name', 'outstanding_amount'],
              [['company', '=', company], ['docstatus', '=', 1], ['outstanding_amount', '>', 0], ['due_date', '<', todayIso()]], 200).catch(() => []))
            : Promise.resolve([]),
          canPurchase
            ? track(safeGetList<{ name: string; outstanding_amount: number }>('Purchase Invoice', ['name', 'outstanding_amount'],
              [['company', '=', company], ['docstatus', '=', 1], ['outstanding_amount', '>', 0], ['due_date', '<', todayIso()]], 200).catch(() => []))
            : Promise.resolve([]),
          track(safeGetList<{ account: string; bank: string }>('Bank Account', ['account', 'bank'], [['company', '=', company], ['disabled', '=', 0]], 30).catch(() => []))
        ])

        const bankNameMap = new Map(bankAccts.filter(b => b.account).map(b => [b.account, b.bank || '']))
        const leafBalances: Record<string, string> = leafAccounts.length
          ? await track(getLeafAccountBalances(company, range.asOfDate).catch(() => ({})))
          : {}

        let bankTotal = 0n
        let cashTotal = 0n
        let pettyTotal = 0n
        const accounts: BankCashBalanceRow[] = leafAccounts.map(a => {
          const bal = leafBalances[a.name] ?? '0'
          const b = scaledInt(bal)
          if (a.account_type === 'Bank') bankTotal += b
          else {
            cashTotal += b
            if (/petty|تنخواه/i.test(a.name)) pettyTotal += b
          }
          return {
            account: a.name,
            label: translateAccountName(a.name),
            accountType: a.account_type === 'Bank' ? 'Bank' : 'Cash',
            bankName: bankNameMap.get(a.name) ?? '',
            balanceRial: bal
          }
        })

        cashAndBankRial = fromScaled(bankTotal + cashTotal)

        const sumCol = (res: Awaited<ReturnType<typeof runErpReport>> | null) => {
          if (!res?.rows) return null
          return sumDecimalStrings(res.rows.filter(r => r.party || r.customer || r.supplier).map(r => r.outstanding ?? r.outstanding_amount ?? 0))
        }
        receivablesRial = sumCol(arRes)
        payablesRial = sumCol(apRes)

        const receiptsRial = sumDecimalStrings(peRows.filter(p => p.payment_type === 'Receive').map(p => p.received_amount || p.paid_amount))
        const paymentsRial = sumDecimalStrings(peRows.filter(p => p.payment_type === 'Pay').map(p => p.paid_amount))
        const overdueReceivablesRial = sumDecimalStrings(overdueArRows.map(r => r.outstanding_amount))
        const overduePayablesRial = sumDecimalStrings(overdueApRows.map(r => r.outstanding_amount))

        if (overdueArRows.length > 0) {
          attention.push({
            id: 'overdue-ar',
            title: 'مطالبات سررسیدگذشته',
            detail: `${toPersianDigits(overdueArRows.length)} فاکتور فروش · ${formatAccountingAmount(overdueReceivablesRial, currency)}`,
            severity: 'error',
            count: overdueArRows.length,
            amountRial: overdueReceivablesRial,
            to: { name: 'reports', query: { report: 'ar-summary' } }
          })
        }
        if (overdueApRows.length > 0) {
          attention.push({
            id: 'overdue-ap',
            title: 'بدهی‌های سررسیدگذشته تأمین‌کنندگان',
            detail: `${toPersianDigits(overdueApRows.length)} فاکتور خرید · ${formatAccountingAmount(overduePayablesRial, currency)}`,
            severity: 'warning',
            count: overdueApRows.length,
            amountRial: overduePayablesRial,
            to: { name: 'reports', query: { report: 'ap-summary' } }
          })
        }

        treasury = {
          bankTotalRial: fromScaled(bankTotal),
          cashTotalRial: fromScaled(cashTotal),
          pettyCashTotalRial: fromScaled(pettyTotal),
          receiptsRial,
          paymentsRial,
          overdueReceivablesRial,
          overdueReceivablesCount: overdueArRows.length,
          overduePayablesRial,
          overduePayablesCount: overdueApRows.length,
          upcomingChequesCount: 0,
          accounts
        }
      } catch {
        warnings.push('بخشی از اطلاعات خزانه‌داری دریافت نشد.')
      }
    })())
  }

  // Inventory: standard Stock Balance report + real Item Reorder + active Serial No count
  if (company && canInventory) {
    tasks.push((async () => {
      try {
        const [sbRes, serialCount, reorderRules] = await Promise.all([
          track(runErpReport('Stock Balance', { company, from_date: range.fromDate, to_date: range.asOfDate }).catch(() => null)),
          track(safeGetCount('Serial No', [['status', '=', 'Active']]).catch(() => 0)),
          track(safeGetList<{ parent: string; warehouse: string; warehouse_reorder_level: number }>(
            'Item Reorder', ['parent', 'warehouse', 'warehouse_reorder_level'], [['warehouse_reorder_level', '>', 0]], 200
          ).catch(() => []))
        ])

        const rows = (sbRes?.rows ?? []).filter(r => r.item_code)
        let totalVal = 0n
        let totalQty = 0
        let outOfStock = 0
        const byWh = new Map<string, bigint>()
        const reorderMap = new Map(reorderRules.map(r => [`${r.parent}::${r.warehouse}`, Number(r.warehouse_reorder_level)]))
        let lowStock = 0

        for (const r of rows) {
          const val = scaledInt(r.bal_val ?? 0)
          const qty = toDecNum(r.bal_qty ?? 0)
          totalVal += val
          totalQty += qty
          if (qty <= 0) outOfStock++
          const wh = String(r.warehouse || 'سایر')
          byWh.set(wh, (byWh.get(wh) ?? 0n) + val)
          const thr = reorderMap.get(`${r.item_code}::${wh}`)
          if (thr && qty > 0 && qty <= thr) lowStock++
        }

        inventoryValueRial = fromScaled(totalVal)
        if (lowStock > 0) {
          attention.push({
            id: 'low-stock',
            title: 'کالاهای دارای کمبود موجودی',
            detail: `${toPersianDigits(lowStock)} قلم زیر نقطه سفارش تعریف‌شده`,
            severity: 'warning',
            count: lowStock,
            to: { name: 'reports', query: { report: 'stock-balance' } }
          })
        }

        inventory = {
          totalValueRial: fromScaled(totalVal),
          totalQty,
          skuCount: new Set(rows.map(r => String(r.item_code))).size,
          outOfStockCount: outOfStock,
          lowStockCount: lowStock,
          hasReorderRules: reorderRules.length > 0,
          activeSerialCount: serialCount,
          warehouses: buildBreakdown([...byWh.entries()].map(([k, v]) => ({
            key: k,
            label: stripCompanyAbbr(k),
            amountRial: fromScaled(v),
            to: { name: 'inventory' }
          })), 6),
          fastItems: [],
          slowItems: [],
          slowWindowDays
        }
      } catch {
        warnings.push('گزارش موجودی انبار در دسترس نبود.')
      }
    })())
  }

  // Contracts (NEVER counted as revenue!)
  if (canContracts) {
    tasks.push((async () => {
      try {
        const rows = await track(safeGetList<{ name: string; status?: string; docstatus: number; end_date?: string }>(
          'Contract', ['name', 'status', 'docstatus', 'end_date'], [['docstatus', '=', 1]], 200
        ))
        const today = todayIso()
        const soon = addDaysIso(today, 30)
        const active = rows.filter(r => r.status === 'Active')
        const expiringSoon = active.filter(r => r.end_date && r.end_date >= today && r.end_date <= soon)
        const expired = rows.filter(r => r.status === 'Inactive' || (r.end_date && r.end_date < today))
        if (expiringSoon.length > 0) {
          attention.push({
            id: 'expiring-contracts',
            title: 'قراردادهای نزدیک پایان',
            detail: `${toPersianDigits(expiringSoon.length)} قرارداد در ۳۰ روز آینده`,
            severity: 'warning',
            count: expiringSoon.length,
            to: { name: 'reports', query: { report: 'contracts-expiring' } }
          })
        }
        contracts = {
          activeCount: active.length,
          expiringSoonCount: expiringSoon.length,
          expiredCount: expired.length,
          linkedValueRial: '0'
        }
      } catch {
        contracts = null
      }
    })())
  }

  // HRMS & Payroll (strictly permission-gated!)
  if (company && canHr) {
    tasks.push((async () => {
      try {
        const [empCount, slips, advances] = await Promise.all([
          canHrEmp ? track(safeGetCount('Employee', [['company', '=', company], ['status', '=', 'Active']]).catch(() => 0)) : Promise.resolve(0),
          canHrSlip && !range.unavailableReason
            ? track(safeGetList<{ name: string; docstatus: number; status?: string; gross_pay: number; net_pay: number; posting_date: string }>(
              'Salary Slip', ['name', 'docstatus', 'status', 'gross_pay', 'net_pay', 'posting_date'],
              [['company', '=', company], ['docstatus', '=', 1], ['posting_date', '>=', range.fromDate], ['posting_date', '<=', range.toDate]],
              200
            ).catch(() => []))
            : Promise.resolve([]),
          canHrEmp
            ? track(safeGetList<{ name: string; advance_amount: number; claimed_amount?: number; return_amount?: number }>(
              'Employee Advance', ['name', 'advance_amount', 'claimed_amount', 'return_amount'],
              [['company', '=', company], ['docstatus', '=', 1], ['status', '=', 'Paid']], 100
            ).catch(() => []))
            : Promise.resolve([])
        ])
        const monthlyPayrollCostRial = sumDecimalStrings(slips.map(s => s.gross_pay))
        const paidPayrollRial = sumDecimalStrings(slips.filter(s => s.status === 'Paid').map(s => s.net_pay))
        const unpaidSlips = slips.filter(s => s.status !== 'Paid')
        const unpaidPayrollRial = sumDecimalStrings(unpaidSlips.map(s => s.net_pay))
        const openAdvancesRial = sumDecimalStrings(advances.map(a => Math.max(0, Number(a.advance_amount) - Number(a.claimed_amount || 0) - Number(a.return_amount || 0))))
        if (unpaidSlips.length > 0) {
          attention.push({
            id: 'unpaid-payroll',
            title: 'حقوق تأییدشده و پرداخت‌نشده',
            detail: `${toPersianDigits(unpaidSlips.length)} فیش · ${formatAccountingAmount(unpaidPayrollRial, currency)}`,
            severity: 'warning',
            count: unpaidSlips.length,
            amountRial: unpaidPayrollRial,
            to: { name: 'reports', query: { report: 'payroll-history' } }
          })
        }
        hr = {
          activeEmployees: empCount,
          monthlyPayrollCostRial,
          paidPayrollRial,
          unpaidPayrollRial,
          unpaidSlipsCount: unpaidSlips.length,
          openAdvancesRial,
          payrollTrend: []
        }
      } catch {
        hr = null
      }
    })())
  }

  await Promise.allSettled(tasks)

  const curPl = plCurrent as PlMetrics | null
  const prevPl = plPrev as PlMetrics | null
  const curSales = sales as DashboardSnapshot['sales']
  const netSalesRial = curSales?.netSalesRial ?? (curPl?.incomeRial ?? null)
  const netSalesDelta = (options.comparePrevious && prevPl && netSalesRial !== null)
    ? computePeriodDelta(curPl?.incomeRial ?? netSalesRial, prevPl.incomeRial)
    : null
  const grossProfitDelta = (options.comparePrevious && prevPl && curPl)
    ? computePeriodDelta(curPl.grossProfitRial, prevPl.grossProfitRial)
    : null
  const netProfitDelta = (options.comparePrevious && prevPl && curPl)
    ? computePeriodDelta(curPl.netProfitRial, prevPl.netProfitRial)
    : null
  const opExpDelta = (options.comparePrevious && prevPl && curPl)
    ? computePeriodDelta(curPl.operatingExpensesRial, prevPl.operatingExpensesRial)
    : null

  return {
    meta: {
      company,
      currency,
      range,
      fetchMs: Math.round(performance.now() - started),
      requestCount,
      generatedAt: new Date().toISOString(),
      hasErrors: false,
      partialWarnings: warnings
    },
    permissions: { canAccounting, canSales, canPurchase, canTreasury, canInventory, canContracts, canHr },
    kpis: {
      netSalesRial,
      netSalesDelta,
      grossProfitRial: curPl?.grossProfitRial ?? null,
      grossProfitDelta,
      netProfitRial: curPl?.netProfitRial ?? null,
      netProfitDelta,
      cashAndBankRial,
      receivablesRial,
      payablesRial,
      inventoryValueRial,
      operatingExpensesRial: curPl?.operatingExpensesRial ?? null,
      operatingExpensesDelta: opExpDelta
    },
    trend,
    revenueByGroup,
    expensesByAccount,
    sales,
    purchasing,
    inventory,
    treasury,
    contracts,
    hr,
    attention: attention.sort((a, b) => (a.severity === 'error' ? -1 : b.severity === 'error' ? 1 : 0)),
    fiscalYears
  }
}

export { formatAccountingAmount, formatSignedRialAsToman }
