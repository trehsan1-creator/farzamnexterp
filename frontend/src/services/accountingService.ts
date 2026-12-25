import { FrappeApiError, ensureCsrfToken, frappeRequest } from './frappeClient.ts'
import { formatCurrencyAmount, todayIso } from './itemService.ts'
import {
  convertIranianAmount,
  formatIranianAmount,
  formatJalaliDate,
  formatLocalizedNumber,
  numberToPlainDecimal,
  parseLocalizedNumber,
  persianDateFromIso,
  toGregorianIso,
  toLatinDigits,
  toPersianDigits
} from '../utils/localization.ts'
import {
  formatFiscalYearRangeFa,
  translateFiscalYearName,
  translateReportColumnLabel
} from '../utils/accountingLabels.ts'
import {
  loadTreasuryContext,
  type LiquidAccount,
  type TreasuryAttachment,
  type TreasuryBankAccount,
  type TreasuryContext,
  type TreasuryFiscalYear
} from './treasuryService.ts'

export const ACCOUNT_DOCTYPE = 'Account' as const
export const GL_ENTRY_DOCTYPE = 'GL Entry' as const
export const JOURNAL_ENTRY_DOCTYPE = 'Journal Entry' as const
export const FISCAL_YEAR_DOCTYPE = 'Fiscal Year' as const
export const ACCOUNTING_PERIOD_DOCTYPE = 'Accounting Period' as const
export const PCV_DOCTYPE = 'Period Closing Voucher' as const
export const COST_CENTER_DOCTYPE = 'Cost Center' as const
export const ACCOUNTS_SETTINGS_DOCTYPE = 'Accounts Settings' as const
export const SALES_TAX_TEMPLATE_DOCTYPE = 'Sales Taxes and Charges Template' as const
export const PURCHASE_TAX_TEMPLATE_DOCTYPE = 'Purchase Taxes and Charges Template' as const
export const ACCOUNTING_PAGE_SIZE = 20

export type AccountingPermission = 'read' | 'create' | 'write' | 'delete' | 'submit' | 'cancel'
export type AccountRootType = 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense'
export type PeriodPreset = 'current_month' | 'last_month' | 'current_quarter' | 'current_fy' | 'selected_fy' | 'custom'
export type AccountingReportId =
  | 'pnl'
  | 'balance_sheet'
  | 'trial_balance'
  | 'general_ledger'
  | 'journal_register'
  | 'cash_flow'
  | 'expense_report'
  | 'gross_profit'
  | 'tax_sales'
  | 'tax_purchase'

export type JournalVoucherType =
  | 'Journal Entry'
  | 'Bank Entry'
  | 'Cash Entry'
  | 'Opening Entry'
  | 'Depreciation Entry'
  | 'Write Off Entry'
  | 'Credit Note'
  | 'Debit Note'

export interface FiscalYearRecord {
  name: string
  year?: string
  year_start_date: string
  year_end_date: string
  disabled: 0 | 1
  is_short_year?: 0 | 1
  companies?: { company: string }[]
}

export interface AccountingPeriodRecord {
  name: string
  period_name: string
  start_date: string
  end_date: string
  company: string
  closed_documents?: { document_type: string; closed: 0 | 1 }[]
}

export interface PeriodClosingVoucherRecord {
  name: string
  company: string
  fiscal_year: string
  period_start_date: string
  period_end_date: string
  closing_account_head: string
  docstatus: 0 | 1 | 2
  gle_processing_status?: string
  remarks?: string
}

export interface AccountRecord {
  name: string
  account_name: string
  account_number?: string | null
  parent_account?: string | null
  root_type: AccountRootType
  report_type?: 'Balance Sheet' | 'Profit and Loss'
  account_type?: string | null
  is_group: 0 | 1
  disabled: 0 | 1
  account_currency?: string
  tax_rate?: number | string | null
  company?: string
  balance_rial?: string | null
}

export interface AccountTreeNode extends AccountRecord {
  depth: number
  children: AccountTreeNode[]
  ownBalanceRial: bigint
  totalBalanceRial: bigint
  hasBalance: boolean
}

export interface CostCenterRecord {
  name: string
  cost_center_name: string
  parent_cost_center?: string | null
  is_group: 0 | 1
  disabled: 0 | 1
  company?: string
}

export interface TaxTemplateSummary {
  name: string
  title: string
  is_default: 0 | 1
  disabled: 0 | 1
  kind: 'sales' | 'purchase'
  taxes?: TaxTemplateRow[]
}

export interface TaxTemplateRow {
  charge_type: string
  account_head: string
  description: string
  rate: number | string
  included_in_print_rate?: 0 | 1
}

export interface CompanyAccountingDefaults {
  name: string
  abbr: string
  default_currency: string
  country?: string
  default_receivable_account?: string | null
  default_payable_account?: string | null
  default_income_account?: string | null
  default_expense_account?: string | null
  default_inventory_account?: string | null
  stock_received_but_not_billed?: string | null
  stock_adjustment_account?: string | null
  cost_center?: string | null
  round_off_account?: string | null
  round_off_cost_center?: string | null
  default_bank_account?: string | null
  default_cash_account?: string | null
  default_deferred_revenue_account?: string | null
  default_deferred_expense_account?: string | null
  expenses_included_in_valuation?: string | null
  exchange_gain_loss_account?: string | null
  enable_perpetual_inventory?: 0 | 1
}

export interface AccountsSettingsRecord {
  acc_frozen_upto?: string | null
  frozen_accounts_modifier?: string | null
  unlink_payment_on_cancellation_of_invoice?: 0 | 1
  check_supplier_invoice_uniqueness?: 0 | 1
  enable_immutable_ledger?: 0 | 1
  book_tax_discount_loss?: 0 | 1
  show_inclusive_tax_in_print?: 0 | 1
}

export interface AccountingContext {
  company: string
  currency: string
  defaults: CompanyAccountingDefaults
  settings: AccountsSettingsRecord
  fiscalYears: FiscalYearRecord[]
  costCenters: CostCenterRecord[]
  accounts: AccountRecord[]
  liquidAccounts: LiquidAccount[]
  bankAccounts: TreasuryBankAccount[]
  salesTaxTemplates: TaxTemplateSummary[]
  purchaseTaxTemplates: TaxTemplateSummary[]
  treasuryContext: TreasuryContext | null
  permissions: Record<string, boolean>
  issues: string[]
  warnings: string[]
}

export interface GlEntryRecord {
  name: string
  posting_date: string
  account: string
  debit: number | string
  credit: number | string
  debit_in_account_currency?: number | string
  credit_in_account_currency?: number | string
  voucher_type: string
  voucher_no: string
  against?: string | null
  against_voucher_type?: string | null
  against_voucher?: string | null
  party_type?: string | null
  party?: string | null
  cost_center?: string | null
  remarks?: string | null
  is_cancelled?: 0 | 1
  is_opening?: 'Yes' | 'No'
}

export interface GroupedVoucherRow {
  voucher_type: string
  voucher_no: string
  posting_date: string
  total_debit: string
  total_credit: string
  remarks: string
  row_count: number
  is_manual: boolean
  docstatus: 0 | 1 | 2
  status_label: string
  module_label: string
  party?: string | null
}

export interface JournalEntryAccountRow {
  key?: string
  account: string
  debit_in_account_currency: string | number
  credit_in_account_currency: string | number
  party_type?: string | null
  party?: string | null
  cost_center?: string | null
  reference_type?: string | null
  reference_name?: string | null
  user_remark?: string | null
}

export interface JournalEntryRecord {
  name: string
  docstatus: 0 | 1 | 2
  voucher_type: string
  posting_date: string
  company: string
  title?: string
  user_remark?: string | null
  remark?: string | null
  total_debit: number | string
  total_credit: number | string
  difference?: number | string
  is_opening?: 'Yes' | 'No'
  accounts: JournalEntryAccountRow[]
  modified?: string
}

export interface ExpenseListRow {
  id: string
  title: string
  account: string
  account_label: string
  amount_rial: string
  posting_date: string
  source_account: string
  party: string
  voucher_type: string
  voucher_no: string
  status_label: string
  remarks: string
}

export interface FinancialReportColumn {
  fieldname: string
  label: string
  fieldtype?: string
  options?: string
  width?: number
}

export interface FinancialReportResult {
  reportName: string
  columns: FinancialReportColumn[]
  rows: Record<string, unknown>[]
  summary: { label: string; value: unknown; datatype?: string; currency?: string; indicator?: string }[]
  message?: string | null
}

export interface AccountingOverviewData {
  periodLabel: string
  fromDate: string
  toDate: string
  currency: string
  incomeRial: string | null
  cogsRial: string | null
  grossProfitRial: string | null
  operatingExpenseRial: string | null
  netProfitRial: string | null
  profitMarginPct: string | null
  totalAssetsRial: string | null
  totalLiabilitiesRial: string | null
  totalEquityRial: string | null
  provisionalPnlRial: string | null
  monthlySeries: { key: string; label: string; incomeRial: number; expenseRial: number }[]
  profitabilityByGroup: { itemGroup: string; sellingRial: number; buyingRial: number; grossProfitRial: number; marginPct: number }[]
  warnings: string[]
}

export interface PeriodCloseReadiness {
  fiscalYear: FiscalYearRecord
  draftSalesInvoices: number
  draftPurchaseInvoices: number
  draftPayments: number
  draftJournalEntries: number
  unreconciledBankTx: number
  stockNegativeBins: number
  existingClosings: PeriodClosingVoucherRecord[]
  equityClosingAccounts: AccountRecord[]
  issues: string[]
  warnings: string[]
}

type Filter = [string, string, unknown]

// ---------- Pure Exact Decimal Math (Zero Binary Float Drift) ----------

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/
const AMOUNT_SCALE = 4

function decimalText(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return numberToPlainDecimal(value)
  const raw = toLatinDigits(String(value)).trim().replace(/٬/g, ',').replace(/,/g, '').replace('٫', '.')
  if (!DECIMAL_RE.test(raw)) return null
  return raw
}

function toScaled(value: unknown, scale = AMOUNT_SCALE): bigint {
  const txt = decimalText(value)
  if (!txt) return 0n
  const neg = txt.startsWith('-')
  const clean = neg ? txt.slice(1) : txt
  const [whole = '0', frac = ''] = clean.split('.')
  const padded = `${frac}${'0'.repeat(scale)}`.slice(0, scale)
  const raw = BigInt(`${whole}${padded}`)
  return neg ? -raw : raw
}

function fromScaled(value: bigint, scale = AMOUNT_SCALE): string {
  const neg = value < 0n
  const abs = neg ? -value : value
  const str = abs.toString().padStart(scale + 1, '0')
  if (scale === 0) return `${neg ? '-' : ''}${str}`
  const whole = str.slice(0, -scale)
  const frac = str.slice(-scale).replace(/0+$/, '')
  return `${neg ? '-' : ''}${frac ? `${whole}.${frac}` : whole}`
}

export function sumDecimalStrings(values: unknown[]): string {
  let total = 0n
  for (const val of values) total += toScaled(val)
  return fromScaled(total)
}

export function subtractDecimalStrings(a: unknown, b: unknown): string {
  return fromScaled(toScaled(a) - toScaled(b))
}

export function formatAccountingAmount(value: unknown, currency = 'IRR'): string {
  if (value === null || value === undefined || value === '') return '—'
  const text = decimalText(value)
  if (!text) return '—'
  if (currency.toUpperCase() === 'IRR') {
    return formatIranianAmount(text, 'rial', 'toman') ?? formatCurrencyAmount(text, 'IRR')
  }
  return formatCurrencyAmount(text, currency)
}

export function formatSignedRialAsToman(value: unknown): string {
  const text = decimalText(value)
  if (!text) return '—'
  const neg = text.startsWith('-')
  const abs = neg ? text.slice(1) : text
  const formatted = formatIranianAmount(abs, 'rial', 'toman')
  if (!formatted) return '—'
  return neg && abs !== '0' ? `−${formatted}` : formatted
}

export function formatScaledRialAsToman(scaled: bigint): string {
  return formatSignedRialAsToman(fromScaled(scaled))
}

export function formatPercentFa(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const rounded = (Math.round(num * 10) / 10).toString()
  return `${toPersianDigits(rounded).replace('.', '٫')}٪`
}

// ---------- Period & Fiscal Year Pure Logic ----------

export function isoDatesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  if (!startA || !endA || !startB || !endB) return false
  return startA <= endB && startB <= endA
}

export function isFiscalYearOverlapping(
  candidate: { name?: string; year_start_date: string; year_end_date: string },
  existing: FiscalYearRecord[]
): FiscalYearRecord | null {
  for (const fy of existing) {
    if (fy.disabled) continue
    if (candidate.name && fy.name === candidate.name) continue
    if (isoDatesOverlap(candidate.year_start_date, candidate.year_end_date, fy.year_start_date, fy.year_end_date)) {
      return fy
    }
  }
  return null
}

export function findActiveFiscalYear(fiscalYears: FiscalYearRecord[], isoDate = todayIso()): FiscalYearRecord | null {
  const active = fiscalYears.filter(fy => !fy.disabled)
  return active.find(fy => fy.year_start_date <= isoDate && isoDate <= fy.year_end_date)
    ?? active[0]
    ?? fiscalYears[0]
    ?? null
}

export function resolveDatePresetRange(
  preset: PeriodPreset,
  fiscalYear: FiscalYearRecord | null,
  customFrom = '',
  customTo = '',
  referenceIso = todayIso()
): { fromDate: string; toDate: string; label: string } {
  const jalali = persianDateFromIso(referenceIso)
  const fallbackStart = fiscalYear?.year_start_date ?? `${referenceIso.slice(0, 7)}-01`
  const fallbackEnd = fiscalYear?.year_end_date ?? referenceIso

  if (preset === 'custom' && customFrom && customTo) {
    return {
      fromDate: customFrom <= customTo ? customFrom : customTo,
      toDate: customFrom <= customTo ? customTo : customFrom,
      label: `از ${formatJalaliDate(customFrom)} تا ${formatJalaliDate(customTo)}`
    }
  }

  if ((preset === 'current_fy' || preset === 'selected_fy') && fiscalYear) {
    return {
      fromDate: fiscalYear.year_start_date,
      toDate: fiscalYear.year_end_date,
      label: translateFiscalYearName(fiscalYear.name, fiscalYear.year_start_date, fiscalYear.year_end_date)
    }
  }

  if (jalali) {
    const startOfMonth = jalali.set({ day: 1 })
    if (preset === 'current_month') {
      const endOfMonth = startOfMonth.add({ months: 1 }).subtract({ days: 1 })
      return {
        fromDate: toGregorianIso(startOfMonth),
        toDate: toGregorianIso(endOfMonth),
        label: 'ماه جاری'
      }
    }
    if (preset === 'last_month') {
      const prevStart = startOfMonth.subtract({ months: 1 })
      const prevEnd = startOfMonth.subtract({ days: 1 })
      return {
        fromDate: toGregorianIso(prevStart),
        toDate: toGregorianIso(prevEnd),
        label: 'ماه گذشته'
      }
    }
    if (preset === 'current_quarter') {
      const qStartMonth = Math.floor((jalali.month - 1) / 3) * 3 + 1
      const qStart = jalali.set({ month: qStartMonth, day: 1 })
      const qEnd = qStart.add({ months: 3 }).subtract({ days: 1 })
      return {
        fromDate: toGregorianIso(qStart),
        toDate: toGregorianIso(qEnd),
        label: `فصل ${toPersianDigits(Math.floor((jalali.month - 1) / 3) + 1)} سال ${toPersianDigits(jalali.year)}`
      }
    }
  }

  return {
    fromDate: fallbackStart,
    toDate: fallbackEnd,
    label: fiscalYear ? translateFiscalYearName(fiscalYear.name, fiscalYear.year_start_date, fiscalYear.year_end_date) : 'بازه فعال'
  }
}

export function validateFiscalYearDraft(
  draft: { name: string; year_start_date: string; year_end_date: string },
  existing: FiscalYearRecord[]
): string[] {
  const errors: string[] = []
  if (!draft.name.trim()) errors.push('نام سال مالی الزامی است.')
  if (!draft.year_start_date) errors.push('تاریخ شروع سال مالی الزامی است.')
  if (!draft.year_end_date) errors.push('تاریخ پایان سال مالی الزامی است.')
  if (draft.year_start_date && draft.year_end_date && draft.year_start_date >= draft.year_end_date) {
    errors.push('تاریخ پایان سال مالی باید بعد از تاریخ شروع باشد.')
  }
  if (draft.year_start_date && draft.year_end_date && draft.year_start_date < draft.year_end_date) {
    const overlap = isFiscalYearOverlapping(draft, existing)
    if (overlap) {
      errors.push(`این بازه با سال مالی «${overlap.name}» هم‌پوشانی دارد.`)
    }
  }
  return errors
}

// ---------- Journal Entry Pure Validation ----------

export function summarizeJournalRows(rows: { debit_toman?: string | number; credit_toman?: string | number }[]): {
  debitRial: string
  creditRial: string
  diffRial: string
  balanced: boolean
  positiveTotal: boolean
} {
  let debit = 0n
  let credit = 0n
  for (const row of rows) {
    const dr = row.debit_toman !== undefined && String(row.debit_toman).trim() !== ''
      ? convertIranianAmount(String(row.debit_toman), 'toman', 'rial')
      : '0'
    const cr = row.credit_toman !== undefined && String(row.credit_toman).trim() !== ''
      ? convertIranianAmount(String(row.credit_toman), 'toman', 'rial')
      : '0'
    if (dr) debit += toScaled(dr)
    if (cr) credit += toScaled(cr)
  }
  const diff = debit - credit
  return {
    debitRial: fromScaled(debit),
    creditRial: fromScaled(credit),
    diffRial: fromScaled(diff),
    balanced: diff === 0n,
    positiveTotal: debit > 0n && credit > 0n
  }
}

export function validateJournalDraft(
  draft: {
    posting_date: string
    voucher_type: string
    rows: {
      account: string
      debit_toman: string
      credit_toman: string
      party_type?: string
      party?: string
    }[]
  },
  options: { submit?: boolean; disabledAccounts?: Set<string> } = {}
): string[] {
  const errors: string[] = []
  if (!draft.posting_date) errors.push('تاریخ سند حسابداری الزامی است.')
  if (!draft.voucher_type) errors.push('نوع سند حسابداری الزامی است.')
  if (draft.rows.length < 2) errors.push('سند حسابداری باید حداقل دو ردیف داشته باشد.')

  let activeRows = 0
  draft.rows.forEach((row, index) => {
    const lineNo = toPersianDigits(index + 1)
    if (!row.account) {
      errors.push(`حساب ردیف ${lineNo} انتخاب نشده است.`)
      return
    }
    if (options.disabledAccounts?.has(row.account)) {
      errors.push(`حساب ردیف ${lineNo} غیرفعال است و قابل ثبت نیست.`)
    }
    const drRaw = row.debit_toman.trim() ? parseLocalizedNumber(row.debit_toman) : '0'
    const crRaw = row.credit_toman.trim() ? parseLocalizedNumber(row.credit_toman) : '0'
    if (drRaw === null || crRaw === null) {
      errors.push(`مبلغ بدهکار یا بستانکار ردیف ${lineNo} نامعتبر است.`)
      return
    }
    const dr = toScaled(drRaw)
    const cr = toScaled(crRaw)
    if (dr < 0n || cr < 0n) {
      errors.push(`مبلغ ردیف ${lineNo} نمی‌تواند منفی باشد.`)
    }
    if (dr > 0n && cr > 0n) {
      errors.push(`ردیف ${lineNo} نمی‌تواند هم‌زمان بدهکار و بستانکار داشته باشد.`)
    }
    if (dr > 0n || cr > 0n) activeRows++
    if ((row.party_type && !row.party) || (!row.party_type && row.party)) {
      errors.push(`طرف حساب و نوع آن در ردیف ${lineNo} باید با هم کامل شوند.`)
    }
  })

  if (activeRows < 2) errors.push('حداقل دو ردیف دارای مبلغ معتبر لازم است.')
  const summary = summarizeJournalRows(draft.rows)
  if (!summary.positiveTotal) errors.push('جمع سند باید بزرگ‌تر از صفر باشد.')
  if (options.submit && !summary.balanced) {
    errors.push(`سند نامتوازن است (اختلاف: ${formatSignedRialAsToman(summary.diffRial)}).`)
  }
  return errors
}

export function validateExpenseDraft(draft: {
  title: string
  expense_account: string
  amount_toman: string
  posting_date: string
  payment_mode: 'liquid' | 'unpaid'
  paid_from_account?: string
  supplier?: string
}): string[] {
  const errors: string[] = []
  if (!draft.title.trim()) errors.push('عنوان هزینه الزامی است.')
  if (!draft.expense_account) errors.push('دسته یا حساب هزینه الزامی است.')
  if (!draft.posting_date) errors.push('تاریخ هزینه الزامی است.')
  const parsed = parseLocalizedNumber(draft.amount_toman)
  const rial = parsed !== null ? convertIranianAmount(parsed, 'toman', 'rial') : null
  if (!rial || toScaled(rial) <= 0n) {
    errors.push('مبلغ هزینه باید عددی بزرگ‌تر از صفر باشد.')
  }
  if (draft.payment_mode === 'liquid' && !draft.paid_from_account) {
    errors.push('محل پرداخت (حساب بانکی، صندوق یا تنخواه) را انتخاب کنید.')
  }
  if (draft.payment_mode === 'unpaid' && !draft.supplier) {
    errors.push('برای هزینهٔ پرداخت‌نشده، انتخاب تأمین‌کننده (طرف حساب) الزامی است.')
  }
  return errors
}

export function validateAccountDraft(draft: {
  account_name: string
  parent_account: string
  account_number?: string
}, existingAccounts: AccountRecord[], editingName?: string): string[] {
  const errors: string[] = []
  if (!draft.account_name.trim()) errors.push('نام حساب الزامی است.')
  if (!editingName && !draft.parent_account) errors.push('حساب والد الزامی است.')
  const num = (draft.account_number ?? '').trim()
  if (num) {
    const dup = existingAccounts.find(acc => acc.account_number === num && acc.name !== editingName)
    if (dup) errors.push(`کد حساب «${num}» قبلاً برای حساب «${dup.account_name}» ثبت شده است.`)
  }
  return errors
}

// ---------- Account Tree Pure Builder (Never Double Counts Group + Leaf) ----------

export function buildAccountTree(
  accounts: AccountRecord[],
  leafBalancesRial: Record<string, string | number>
): AccountTreeNode[] {
  const byName = new Map<string, AccountTreeNode>()
  for (const acc of accounts) {
    const own = acc.is_group ? 0n : toScaled(leafBalancesRial[acc.name] ?? '0')
    byName.set(acc.name, {
      ...acc,
      depth: 0,
      children: [],
      ownBalanceRial: own,
      totalBalanceRial: own,
      hasBalance: !acc.is_group && own !== 0n
    })
  }
  const roots: AccountTreeNode[] = []
  for (const node of byName.values()) {
    const parent = node.parent_account ? byName.get(node.parent_account) : undefined
    if (parent && parent.name !== node.name) parent.children.push(node)
    else roots.push(node)
  }
  const sortNodes = (list: AccountTreeNode[]) => {
    list.sort((a, b) => {
      const numA = a.account_number ?? ''
      const numB = b.account_number ?? ''
      if (numA && numB && numA !== numB) return numA.localeCompare(numB, 'en')
      return a.account_name.localeCompare(b.account_name, 'fa')
    })
  }
  const rollUp = (node: AccountTreeNode, depth: number): bigint => {
    node.depth = depth
    sortNodes(node.children)
    if (node.is_group === 1) {
      let sum = 0n
      for (const child of node.children) sum += rollUp(child, depth + 1)
      node.totalBalanceRial = sum
      node.hasBalance = sum !== 0n
      return sum
    }
    return node.ownBalanceRial
  }
  sortNodes(roots)
  for (const root of roots) rollUp(root, 0)
  return roots
}

export function flattenAccountTree(nodes: AccountTreeNode[], expanded: Set<string>, query = ''): AccountTreeNode[] {
  const q = toLatinDigits(query.trim()).toLowerCase()
  const out: AccountTreeNode[] = []
  const matches = (node: AccountTreeNode): boolean => {
    if (!q) return true
    return [node.account_name, node.name, node.account_number ?? '', node.account_type ?? '']
      .some(v => toLatinDigits(v).toLowerCase().includes(q))
  }
  const hasMatchingDescendant = (node: AccountTreeNode): boolean => node.children.some(c => matches(c) || hasMatchingDescendant(c))
  const visit = (node: AccountTreeNode) => {
    const matchSelf = matches(node)
    const matchChild = q ? hasMatchingDescendant(node) : true
    if (q && !matchSelf && !matchChild) return
    out.push(node)
    if (node.children.length && (q ? matchChild : expanded.has(node.name))) {
      for (const child of node.children) visit(child)
    }
  }
  for (const root of nodes) visit(root)
  return out
}

// ---------- Voucher Routing & Labels ----------

export function voucherTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    'Sales Invoice': 'فاکتور فروش',
    'Purchase Invoice': 'فاکتور خرید',
    'Payment Entry': 'سند خزانه‌داری',
    'Journal Entry': 'سند حسابداری',
    'Stock Entry': 'عملیات انبار',
    'Stock Reconciliation': 'اصلاح موجودی',
    'Period Closing Voucher': 'سند بستن دوره',
    'Delivery Note': 'حواله خروج',
    'Purchase Receipt': 'رسید خرید',
    'Opening Entry': 'سند افتتاحیه',
    'Bank Entry': 'سند بانکی',
    'Cash Entry': 'سند صندوق',
    'Depreciation Entry': 'استهلاک',
    'Write Off Entry': 'حذف مطالبات/مانده',
    'Credit Note': 'برگشت از فروش',
    'Debit Note': 'برگشت از خرید'
  }
  return labels[type] ?? type
}

export function voucherModuleLabel(type: string): string {
  if (type === 'Sales Invoice' || type === 'Delivery Note') return 'فروش'
  if (type === 'Purchase Invoice' || type === 'Purchase Receipt') return 'خرید'
  if (type === 'Payment Entry') return 'خزانه‌داری'
  if (type === 'Stock Entry' || type === 'Stock Reconciliation') return 'انبار'
  if (type === 'Journal Entry' || type === 'Period Closing Voucher') return 'حسابداری'
  return 'ERPNext'
}

export function rootTypeLabel(type: AccountRootType | string): string {
  if (type === 'Asset') return 'دارایی'
  if (type === 'Liability') return 'بدهی'
  if (type === 'Equity') return 'حقوق مالکانه'
  if (type === 'Income') return 'درآمد'
  if (type === 'Expense') return 'هزینه'
  return type
}

export function rootTypeColor(type: AccountRootType | string): 'info' | 'warning' | 'primary' | 'success' | 'error' | 'neutral' {
  if (type === 'Asset') return 'info'
  if (type === 'Liability') return 'warning'
  if (type === 'Equity') return 'primary'
  if (type === 'Income') return 'success'
  if (type === 'Expense') return 'error'
  return 'neutral'
}

export function getVoucherSourceRoute(voucherType: string, voucherNo: string): { name: string; params: Record<string, string> } | null {
  if (!voucherType || !voucherNo) return null
  if (voucherType === 'Sales Invoice') return { name: 'sales-record', params: { id: voucherNo } }
  if (voucherType === 'Purchase Invoice') return { name: 'purchase-record', params: { id: voucherNo } }
  if (voucherType === 'Payment Entry') return { name: 'treasury-payment', params: { id: voucherNo } }
  if (voucherType === 'Journal Entry') return { name: 'accounting-voucher', params: { type: voucherType, id: voucherNo } }
  return { name: 'accounting-voucher', params: { type: voucherType, id: voucherNo } }
}

// ---------- Spreadsheet Export (UTF-8 BOM CSV with Real Numeric Cells) ----------

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text) && !DECIMAL_RE.test(text.trim())) {
    text = `'${text}`
  }
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function buildSpreadsheetCsv(
  columns: { fieldname: string; label: string; fieldtype?: string }[],
  rows: Record<string, unknown>[],
  options: { unit?: 'IRR' | 'TOMAN' } = {}
): string {
  const unit = options.unit ?? 'IRR'
  const header = columns.map(col => {
    const isCurrency = col.fieldtype === 'Currency' || col.fieldtype === 'Float'
    const suffix = col.fieldtype === 'Currency' ? (unit === 'TOMAN' ? ' (تومان)' : ' (ریال)') : ''
    return sanitizeCsvCell(`${col.label}${suffix}` || (isCurrency ? col.fieldname : col.fieldname))
  }).join(',')
  const body = rows.map(row => columns.map(col => {
    const raw = row[col.fieldname]
    if (col.fieldtype === 'Currency' && raw !== null && raw !== undefined && raw !== '') {
      const converted = unit === 'TOMAN' ? convertIranianAmount(String(raw), 'rial', 'toman') : decimalText(raw)
      return sanitizeCsvCell(converted ?? raw)
    }
    if (col.fieldtype === 'Date' && typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return sanitizeCsvCell(formatJalaliDate(raw))
    }
    return sanitizeCsvCell(raw)
  }).join(','))
  return `\uFEFF${[header, ...body].join('\r\n')}`
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// ---------- Low-Level Frappe Helpers ----------

function resource(doctype: string, name?: string): string {
  const base = `/api/resource/${encodeURIComponent(doctype)}`
  return name ? `${base}/${encodeURIComponent(name)}` : base
}

async function clientGetList<T>(params: {
  doctype: string
  fields: string[]
  filters?: Filter[]
  or_filters?: Filter[]
  limit?: number
  limit_start?: number
  order?: string
  group_by?: string
}): Promise<T[]> {
  const result = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body: {
      doctype: params.doctype,
      fields: params.fields,
      ...(params.filters?.length ? { filters: params.filters } : {}),
      ...(params.or_filters?.length ? { or_filters: params.or_filters } : {}),
      limit_page_length: params.limit ?? ACCOUNTING_PAGE_SIZE,
      limit_start: params.limit_start ?? 0,
      ...(params.order ? { order_by: params.order } : {}),
      ...(params.group_by ? { group_by: params.group_by } : {})
    }
  })
  return Array.isArray(result?.message) ? result.message : []
}

async function clientGetCount(doctype: string, filters: Filter[] = []): Promise<number> {
  const result = await frappeRequest<{ message?: number }>('/api/method/frappe.client.get_count', {
    method: 'POST',
    body: { doctype, filters }
  })
  return Number(result?.message ?? 0)
}

export async function hasAccountingPermission(
  doctype: string,
  permType: AccountingPermission,
  docname = ''
): Promise<boolean> {
  const query = new URLSearchParams({
    doctype,
    docname,
    perm_type: permType
  })
  const result = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return result?.message?.has_permission === true || result?.message?.has_permission === 1
}

export async function runErpReport(
  reportName: string,
  filters: Record<string, unknown>
): Promise<FinancialReportResult> {
  const result = await frappeRequest<{
    message?: {
      columns?: (FinancialReportColumn | string)[]
      result?: Record<string, unknown>[]
      report_summary?: FinancialReportResult['summary']
      message?: string | null
    }
  }>('/api/method/frappe.desk.query_report.run', {
    method: 'POST',
    body: { report_name: reportName, filters }
  })
  const raw = result?.message ?? {}
  const columns: FinancialReportColumn[] = (raw.columns ?? []).map(col => {
    if (typeof col === 'string') {
      const [label = col, meta = ''] = col.split(':')
      const [fieldtype = 'Data'] = meta.split('/')
      return {
        fieldname: label.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        label,
        fieldtype
      }
    }
    return {
      fieldname: col.fieldname,
      label: col.label || col.fieldname,
      fieldtype: col.fieldtype,
      options: col.options,
      width: col.width
    }
  })
  return {
    reportName,
    columns,
    rows: Array.isArray(raw.result) ? raw.result.filter(r => r && typeof r === 'object') : [],
    summary: Array.isArray(raw.report_summary) ? raw.report_summary : [],
    message: raw.message ?? null
  }
}

// ---------- Context & Master Data ----------

export async function getAccountingContext(): Promise<AccountingContext> {
  const issues: string[] = []
  const warnings: string[] = []

  const companies = await clientGetList<CompanyAccountingDefaults>({
    doctype: 'Company',
    fields: [
      'name', 'abbr', 'default_currency', 'country',
      'default_receivable_account', 'default_payable_account',
      'default_income_account', 'default_expense_account',
      'default_inventory_account', 'stock_received_but_not_billed',
      'stock_adjustment_account', 'cost_center', 'round_off_account',
      'round_off_cost_center', 'default_bank_account', 'default_cash_account',
      'default_deferred_revenue_account', 'default_deferred_expense_account',
      'expenses_included_in_valuation', 'exchange_gain_loss_account',
      'enable_perpetual_inventory'
    ],
    limit: 5
  }).catch(() => [])

  const defaults: CompanyAccountingDefaults = companies[0] ?? {
    name: '',
    abbr: '',
    default_currency: 'IRR'
  }
  if (!defaults.name) issues.push('شرکت فعال در ERPNext یافت نشد یا مجوز مشاهده آن را ندارید.')

  const [
    fiscalYears,
    costCenters,
    accounts,
    salesTaxTemplates,
    purchaseTaxTemplates,
    settings,
    treasuryContext,
    canCreateAccount,
    canWriteAccount,
    canCreateJournal,
    canSubmitJournal,
    canCreateFy,
    canWriteCompany,
    canWriteSettings,
    canCreatePcv,
    canReadGl,
    canCreatePurchase
  ] = await Promise.all([
    clientGetList<FiscalYearRecord>({
      doctype: FISCAL_YEAR_DOCTYPE,
      fields: ['name', 'year', 'year_start_date', 'year_end_date', 'disabled', 'is_short_year'],
      limit: 50,
      order: 'year_start_date desc'
    }).catch(() => []),
    clientGetList<CostCenterRecord>({
      doctype: COST_CENTER_DOCTYPE,
      fields: ['name', 'cost_center_name', 'parent_cost_center', 'is_group', 'disabled', 'company'],
      filters: defaults.name ? [['company', '=', defaults.name]] : [],
      limit: 200,
      order: 'lft asc'
    }).catch(() => []),
    clientGetList<AccountRecord>({
      doctype: ACCOUNT_DOCTYPE,
      fields: [
        'name', 'account_name', 'account_number', 'parent_account',
        'root_type', 'report_type', 'account_type', 'is_group',
        'disabled', 'account_currency', 'tax_rate', 'company'
      ],
      filters: defaults.name ? [['company', '=', defaults.name]] : [],
      limit: 1000,
      order: 'lft asc'
    }).catch(() => []),
    clientGetList<{ name: string; title: string; is_default: 0 | 1; disabled: 0 | 1 }>({
      doctype: SALES_TAX_TEMPLATE_DOCTYPE,
      fields: ['name', 'title', 'is_default', 'disabled'],
      filters: defaults.name ? [['company', '=', defaults.name]] : [],
      limit: 50
    }).catch(() => []),
    clientGetList<{ name: string; title: string; is_default: 0 | 1; disabled: 0 | 1 }>({
      doctype: PURCHASE_TAX_TEMPLATE_DOCTYPE,
      fields: ['name', 'title', 'is_default', 'disabled'],
      filters: defaults.name ? [['company', '=', defaults.name]] : [],
      limit: 50
    }).catch(() => []),
    frappeRequest<{ data?: AccountsSettingsRecord }>(resource(ACCOUNTS_SETTINGS_DOCTYPE, ACCOUNTS_SETTINGS_DOCTYPE))
      .then(r => r?.data ?? {})
      .catch(() => ({})),
    loadTreasuryContext().catch(() => null),
    hasAccountingPermission(ACCOUNT_DOCTYPE, 'create').catch(() => false),
    hasAccountingPermission(ACCOUNT_DOCTYPE, 'write').catch(() => false),
    hasAccountingPermission(JOURNAL_ENTRY_DOCTYPE, 'create').catch(() => false),
    hasAccountingPermission(JOURNAL_ENTRY_DOCTYPE, 'submit').catch(() => false),
    hasAccountingPermission(FISCAL_YEAR_DOCTYPE, 'create').catch(() => false),
    defaults.name ? hasAccountingPermission('Company', 'write', defaults.name).catch(() => false) : Promise.resolve(false),
    hasAccountingPermission(ACCOUNTS_SETTINGS_DOCTYPE, 'write').catch(() => false),
    hasAccountingPermission(PCV_DOCTYPE, 'create').catch(() => false),
    hasAccountingPermission(GL_ENTRY_DOCTYPE, 'read').catch(() => false),
    hasAccountingPermission('Purchase Invoice', 'create').catch(() => false)
  ])

  if (!fiscalYears.length) warnings.push('هنوز سال مالی فعالی تعریف یا قابل مشاهده نیست.')
  if (!defaults.default_bank_account) warnings.push('حساب بانکی پیش‌فرض شرکت تنظیم نشده است (از بخش خزانه‌داری یا تنظیمات مالی تکمیل کنید).')
  if (!defaults.default_receivable_account) issues.push('حساب دریافتنی پیش‌فرض شرکت تنظیم نشده است.')
  if (!defaults.default_payable_account) issues.push('حساب پرداختنی پیش‌فرض شرکت تنظیم نشده است.')

  return {
    company: defaults.name,
    currency: defaults.default_currency || 'IRR',
    defaults,
    settings,
    fiscalYears,
    costCenters,
    accounts,
    liquidAccounts: treasuryContext?.liquidAccounts ?? [],
    bankAccounts: treasuryContext?.bankAccounts ?? [],
    salesTaxTemplates: salesTaxTemplates.map(t => ({ ...t, kind: 'sales' as const })),
    purchaseTaxTemplates: purchaseTaxTemplates.map(t => ({ ...t, kind: 'purchase' as const })),
    treasuryContext,
    permissions: {
      canCreateAccount,
      canWriteAccount,
      canCreateJournal,
      canSubmitJournal,
      canCreateFy,
      canWriteCompany,
      canWriteSettings,
      canCreatePcv,
      canReadGl,
      canCreatePurchase
    },
    issues,
    warnings
  }
}

// ---------- Overview Dashboard (100% Real ERPNext Reports) ----------

export async function getAccountingOverview(
  company: string,
  fromDate: string,
  toDate: string,
  fiscalYearName: string | null,
  periodLabel: string,
  currency = 'IRR'
): Promise<AccountingOverviewData> {
  const warnings: string[] = []
  if (!company) {
    return {
      periodLabel, fromDate, toDate, currency,
      incomeRial: null, cogsRial: null, grossProfitRial: null,
      operatingExpenseRial: null, netProfitRial: null, profitMarginPct: null,
      totalAssetsRial: null, totalLiabilitiesRial: null, totalEquityRial: null,
      provisionalPnlRial: null, monthlySeries: [], profitabilityByGroup: [],
      warnings: ['شرکت فعال مشخص نیست.']
    }
  }

  const [pnlRes, bsRes, gpRes] = await Promise.all([
    runErpReport('Profit and Loss Statement', {
      company,
      filter_based_on: 'Date Range',
      period_start_date: fromDate,
      period_end_date: toDate,
      periodicity: 'Monthly',
      accumulated_values: 0
    }).catch(() => {
      warnings.push('دسترسی به گزارش سود و زیان برقرار نشد.')
      return null
    }),
    runErpReport('Balance Sheet', {
      company,
      filter_based_on: fiscalYearName ? 'Fiscal Year' : 'Date Range',
      ...(fiscalYearName
        ? { from_fiscal_year: fiscalYearName, to_fiscal_year: fiscalYearName }
        : { period_start_date: fromDate, period_end_date: toDate }),
      periodicity: 'Yearly',
      accumulated_values: 1
    }).catch(() => {
      warnings.push('دسترسی به گزارش ترازنامه برقرار نشد.')
      return null
    }),
    runErpReport('Gross Profit', {
      company,
      from_date: fromDate,
      to_date: toDate,
      group_by: 'Item Group'
    }).catch(() => null)
  ])

  const findSummary = (res: FinancialReportResult | null, matcher: RegExp): string | null => {
    const item = res?.summary.find(s => matcher.test(String(s.label ?? '')))
    return item ? decimalText(item.value) : null
  }

  const incomeRial = findSummary(pnlRes, /income/i)
  const totalExpenseRial = findSummary(pnlRes, /expense/i)
  const netProfitRial = findSummary(pnlRes, /profit/i)

  const cogsRow =
    pnlRes?.rows.find(r => /cost of goods sold/i.test(String(r.account_name ?? r.account ?? ''))) ??
    pnlRes?.rows.find(r => /stock expenses/i.test(String(r.account_name ?? '')))
  const cogsRial = cogsRow ? decimalText(cogsRow.total) : null
  const grossProfitRial = incomeRial !== null && cogsRial !== null
    ? subtractDecimalStrings(incomeRial, cogsRial)
    : null
  const operatingExpenseRial = totalExpenseRial !== null && cogsRial !== null
    ? subtractDecimalStrings(totalExpenseRial, cogsRial)
    : totalExpenseRial

  const incomeNum = Number(incomeRial ?? 0)
  const netNum = Number(netProfitRial ?? 0)
  const profitMarginPct = incomeNum > 0 ? ((netNum / incomeNum) * 100).toFixed(1) : null

  const totalAssetsRial = findSummary(bsRes, /total asset/i)
  const totalLiabilitiesRial = findSummary(bsRes, /total liabilit/i)
  const totalEquityRial = findSummary(bsRes, /total equity/i)
  const provisionalPnlRial = findSummary(bsRes, /provisional profit/i)

  const monthlySeries: AccountingOverviewData['monthlySeries'] = []
  if (pnlRes) {
    const periodCols = pnlRes.columns.filter(c =>
      c.fieldname !== 'account' &&
      c.fieldname !== 'currency' &&
      c.fieldname !== 'total' &&
      c.fieldtype === 'Currency'
    )
    const incomeRoot = pnlRes.rows.find(r => Number(r.indent ?? 0) === 0 && /income/i.test(String(r.account_name ?? r.account ?? '')))
    const expenseRoot = pnlRes.rows.find(r => Number(r.indent ?? 0) === 0 && /expense/i.test(String(r.account_name ?? r.account ?? '')))
    for (const col of periodCols) {
      const inc = Number(incomeRoot?.[col.fieldname] ?? 0)
      const exp = Number(expenseRoot?.[col.fieldname] ?? 0)
      monthlySeries.push({
        key: col.fieldname,
        label: translateReportColumnLabel(col.fieldname, col.label),
        incomeRial: Number.isFinite(inc) ? inc : 0,
        expenseRial: Number.isFinite(exp) ? exp : 0
      })
    }
  }

  const profitabilityByGroup: AccountingOverviewData['profitabilityByGroup'] = []
  if (gpRes) {
    for (const row of gpRes.rows) {
      const grp = String(row.item_group ?? '').trim()
      if (!grp || grp === 'Total') continue
      const selling = Number(row.selling_amount ?? 0)
      const buying = Number(row.buying_amount ?? 0)
      const gross = Number(row.gross_profit ?? 0)
      const pct = Number(row['gross_profit_%'] ?? 0)
      profitabilityByGroup.push({
        itemGroup: grp,
        sellingRial: Number.isFinite(selling) ? selling : 0,
        buyingRial: Number.isFinite(buying) ? buying : 0,
        grossProfitRial: Number.isFinite(gross) ? gross : 0,
        marginPct: Number.isFinite(pct) ? pct : 0
      })
    }
  }

  return {
    periodLabel, fromDate, toDate, currency,
    incomeRial, cogsRial, grossProfitRial,
    operatingExpenseRial, netProfitRial, profitMarginPct,
    totalAssetsRial, totalLiabilitiesRial, totalEquityRial,
    provisionalPnlRial, monthlySeries, profitabilityByGroup,
    warnings
  }
}

// ---------- Leaf Account Balances (Server-Side GL Aggregation) ----------

export async function getLeafAccountBalances(
  company: string,
  toDate?: string
): Promise<Record<string, string>> {
  const filters: Filter[] = [['is_cancelled', '=', 0]]
  if (company) filters.push(['company', '=', company])
  if (toDate) filters.push(['posting_date', '<=', toDate])
  const rows = await clientGetList<{ account: string; total_debit: number | string; total_credit: number | string }>({
    doctype: GL_ENTRY_DOCTYPE,
    fields: ['account', 'sum(debit) as total_debit', 'sum(credit) as total_credit'],
    filters,
    group_by: 'account',
    limit: 2000
  }).catch(() => [])
  const map: Record<string, string> = {}
  for (const row of rows) {
    map[row.account] = subtractDecimalStrings(row.total_debit ?? 0, row.total_credit ?? 0)
  }
  return map
}

export async function getAccountGlCount(accountName: string): Promise<number> {
  return clientGetCount(GL_ENTRY_DOCTYPE, [['account', '=', accountName], ['is_cancelled', '=', 0]]).catch(() => 0)
}

// ---------- Expenses (Derived from Real ERPNext GL Entries — No Duplicates) ----------

export async function listExpenseEntries(params: {
  company: string
  accounts: AccountRecord[]
  fromDate?: string
  toDate?: string
  accountFilter?: string
  search?: string
  limit?: number
}): Promise<ExpenseListRow[]> {
  const expenseLeafs = params.accounts.filter(a => a.root_type === 'Expense' && a.is_group === 0)
  const labelMap = new Map(expenseLeafs.map(a => [a.name, a.account_name]))
  const targetAccounts = params.accountFilter
    ? [params.accountFilter]
    : expenseLeafs.map(a => a.name)

  if (!targetAccounts.length) return []
  const filters: Filter[] = [
    ['is_cancelled', '=', 0],
    ['account', 'in', targetAccounts]
  ]
  if (params.company) filters.push(['company', '=', params.company])
  if (params.fromDate) filters.push(['posting_date', '>=', params.fromDate])
  if (params.toDate) filters.push(['posting_date', '<=', params.toDate])

  const glRows = await clientGetList<GlEntryRecord>({
    doctype: GL_ENTRY_DOCTYPE,
    fields: [
      'name', 'posting_date', 'account', 'debit', 'credit',
      'voucher_type', 'voucher_no', 'against', 'party', 'remarks', 'cost_center'
    ],
    filters,
    limit: params.limit ?? 200,
    order: 'posting_date desc, creation desc'
  })

  const q = toLatinDigits((params.search ?? '').trim()).toLowerCase()
  const mapped: ExpenseListRow[] = glRows
    .map(row => {
      const netRial = subtractDecimalStrings(row.debit ?? 0, row.credit ?? 0)
      return {
        id: row.name,
        title: row.remarks?.trim() || labelMap.get(row.account) || row.account,
        account: row.account,
        account_label: labelMap.get(row.account) || row.account,
        amount_rial: netRial,
        posting_date: row.posting_date,
        source_account: row.against || '—',
        party: row.party || '—',
        voucher_type: row.voucher_type,
        voucher_no: row.voucher_no,
        status_label: 'ثبت‌شده',
        remarks: row.remarks || ''
      }
    })
    .filter(item => toScaled(item.amount_rial) !== 0n)
    .filter(item => {
      if (!q) return true
      return [item.title, item.account_label, item.voucher_no, item.party, item.source_account]
        .some(v => toLatinDigits(v).toLowerCase().includes(q))
    })
  return mapped
}

export async function createSimpleExpense(params: {
  company: string
  costCenter: string
  title: string
  expenseAccount: string
  amountToman: string
  postingDate: string
  paymentMode: 'liquid' | 'unpaid'
  paidFromAccount?: string
  supplier?: string
  payableAccount?: string
  remarks?: string
  submit: boolean
}): Promise<{ doctype: string; name: string }> {
  const amountRialStr = convertIranianAmount(parseLocalizedNumber(params.amountToman) ?? '0', 'toman', 'rial')
  const amountRial = Number(amountRialStr ?? 0)
  if (!Number.isFinite(amountRial) || amountRial <= 0) {
    throw new Error('مبلغ هزینه معتبر نیست.')
  }
  const cleanRemarks = [params.title.trim(), params.remarks?.trim()].filter(Boolean).join(' — ')

  if (params.paymentMode === 'liquid') {
    const voucherType: JournalVoucherType = /cash|صندوق|تنخواه/i.test(params.paidFromAccount ?? '')
      ? 'Cash Entry'
      : 'Bank Entry'
    const payload = {
      voucher_type: voucherType,
      company: params.company,
      posting_date: params.postingDate,
      user_remark: cleanRemarks,
      accounts: [
        {
          account: params.expenseAccount,
          debit_in_account_currency: amountRial,
          credit_in_account_currency: 0,
          cost_center: params.costCenter || undefined,
          user_remark: params.title.trim()
        },
        {
          account: params.paidFromAccount,
          debit_in_account_currency: 0,
          credit_in_account_currency: amountRial,
          cost_center: params.costCenter || undefined,
          user_remark: params.title.trim()
        }
      ]
    }
    const created = await frappeRequest<{ data: JournalEntryRecord }>(resource(JOURNAL_ENTRY_DOCTYPE), {
      method: 'POST',
      body: payload
    })
    const name = created.data.name
    if (params.submit) {
      await submitJournalEntry(name)
    }
    return { doctype: JOURNAL_ENTRY_DOCTYPE, name }
  }

  // Unpaid expense with supplier counterparty via standard Journal Entry against Accounts Payable
  if (!params.payableAccount) {
    throw new Error('حساب پرداختنی پیش‌فرض شرکت برای ثبت بدهی هزینه تنظیم نشده است.')
  }
  const created = await frappeRequest<{ data: JournalEntryRecord }>(resource(JOURNAL_ENTRY_DOCTYPE), {
    method: 'POST',
    body: {
      voucher_type: 'Journal Entry',
      company: params.company,
      posting_date: params.postingDate,
      user_remark: cleanRemarks,
      accounts: [
        {
          account: params.expenseAccount,
          debit_in_account_currency: amountRial,
          credit_in_account_currency: 0,
          cost_center: params.costCenter || undefined,
          user_remark: params.title.trim()
        },
        {
          account: params.payableAccount,
          party_type: 'Supplier',
          party: params.supplier,
          debit_in_account_currency: 0,
          credit_in_account_currency: amountRial,
          cost_center: params.costCenter || undefined,
          user_remark: params.title.trim()
        }
      ]
    }
  })
  const name = created.data.name
  if (params.submit) {
    await submitJournalEntry(name)
  }
  return { doctype: JOURNAL_ENTRY_DOCTYPE, name }
}

// ---------- Vouchers & Journal Entries ----------

export async function listUnifiedVouchers(params: {
  company: string
  fromDate?: string
  toDate?: string
  voucherType?: string
  account?: string
  search?: string
  source?: 'all' | 'auto' | 'manual'
}): Promise<GroupedVoucherRow[]> {
  const results: GroupedVoucherRow[] = []

  if (params.source !== 'auto' && (!params.voucherType || params.voucherType === 'Journal Entry')) {
    const jeFilters: Filter[] = []
    if (params.company) jeFilters.push(['company', '=', params.company])
    if (params.fromDate) jeFilters.push(['posting_date', '>=', params.fromDate])
    if (params.toDate) jeFilters.push(['posting_date', '<=', params.toDate])
    const manualRows = await clientGetList<{
      name: string
      posting_date: string
      voucher_type: string
      docstatus: 0 | 1 | 2
      total_debit: number | string
      total_credit: number | string
      user_remark?: string
    }>({
      doctype: JOURNAL_ENTRY_DOCTYPE,
      fields: ['name', 'posting_date', 'voucher_type', 'docstatus', 'total_debit', 'total_credit', 'user_remark'],
      filters: jeFilters,
      limit: 150,
      order: 'posting_date desc, modified desc'
    }).catch(() => [])
    for (const row of manualRows) {
      results.push({
        voucher_type: 'Journal Entry',
        voucher_no: row.name,
        posting_date: row.posting_date,
        total_debit: decimalText(row.total_debit) ?? '0',
        total_credit: decimalText(row.total_credit) ?? '0',
        remarks: row.user_remark || voucherTypeLabel(row.voucher_type),
        row_count: 0,
        is_manual: true,
        docstatus: row.docstatus,
        status_label: row.docstatus === 0 ? 'پیش‌نویس' : row.docstatus === 2 ? 'لغوشده' : 'ثبت‌شده',
        module_label: 'حسابداری'
      })
    }
  }

  if (params.source !== 'manual') {
    const glFilters: Filter[] = [['is_cancelled', '=', 0], ['voucher_type', '!=', 'Journal Entry']]
    if (params.company) glFilters.push(['company', '=', params.company])
    if (params.fromDate) glFilters.push(['posting_date', '>=', params.fromDate])
    if (params.toDate) glFilters.push(['posting_date', '<=', params.toDate])
    if (params.voucherType && params.voucherType !== 'all') glFilters.push(['voucher_type', '=', params.voucherType])
    if (params.account) glFilters.push(['account', '=', params.account])

    const glRows = await clientGetList<GlEntryRecord>({
      doctype: GL_ENTRY_DOCTYPE,
      fields: ['voucher_type', 'voucher_no', 'posting_date', 'debit', 'credit', 'remarks', 'party'],
      filters: glFilters,
      limit: 500,
      order: 'posting_date desc, creation desc'
    }).catch(() => [])

    const grouped = new Map<string, {
      voucher_type: string
      voucher_no: string
      posting_date: string
      debit: bigint
      credit: bigint
      remarks: string
      row_count: number
      party: string | null
    }>()
    for (const row of glRows) {
      const key = `${row.voucher_type}::${row.voucher_no}`
      const existing = grouped.get(key)
      if (existing) {
        existing.debit += toScaled(row.debit ?? 0)
        existing.credit += toScaled(row.credit ?? 0)
        existing.row_count++
        if (!existing.remarks && row.remarks) existing.remarks = row.remarks
        if (!existing.party && row.party) existing.party = row.party
      } else {
        grouped.set(key, {
          voucher_type: row.voucher_type,
          voucher_no: row.voucher_no,
          posting_date: row.posting_date,
          debit: toScaled(row.debit ?? 0),
          credit: toScaled(row.credit ?? 0),
          remarks: row.remarks || '',
          row_count: 1,
          party: row.party || null
        })
      }
    }
    for (const item of grouped.values()) {
      results.push({
        voucher_type: item.voucher_type,
        voucher_no: item.voucher_no,
        posting_date: item.posting_date,
        total_debit: fromScaled(item.debit),
        total_credit: fromScaled(item.credit),
        remarks: item.remarks || voucherTypeLabel(item.voucher_type),
        row_count: item.row_count,
        is_manual: false,
        docstatus: 1,
        status_label: 'ثبت‌شده',
        module_label: voucherModuleLabel(item.voucher_type),
        party: item.party
      })
    }
  }

  const q = toLatinDigits((params.search ?? '').trim()).toLowerCase()
  return results
    .filter(item => {
      if (!q) return true
      return [item.voucher_no, item.remarks, item.voucher_type, item.module_label, item.party ?? '']
        .some(v => toLatinDigits(v).toLowerCase().includes(q))
    })
    .sort((a, b) => b.posting_date.localeCompare(a.posting_date) || b.voucher_no.localeCompare(a.voucher_no))
}

export async function getDocumentGlEntries(
  voucherType: string,
  voucherNo: string
): Promise<GlEntryRecord[]> {
  return clientGetList<GlEntryRecord>({
    doctype: GL_ENTRY_DOCTYPE,
    fields: [
      'name', 'posting_date', 'account', 'debit', 'credit',
      'voucher_type', 'voucher_no', 'party_type', 'party',
      'cost_center', 'remarks', 'against', 'is_cancelled'
    ],
    filters: [
      ['voucher_type', '=', voucherType],
      ['voucher_no', '=', voucherNo]
    ],
    limit: 200,
    order: 'creation asc'
  })
}

export async function getJournalEntry(name: string): Promise<JournalEntryRecord> {
  const res = await frappeRequest<{ data: JournalEntryRecord }>(resource(JOURNAL_ENTRY_DOCTYPE, name))
  return res.data
}

export async function saveJournalEntry(payload: {
  name?: string
  company: string
  posting_date: string
  voucher_type: JournalVoucherType
  user_remark?: string
  is_opening?: 'Yes' | 'No'
  accounts: {
    account: string
    debit_toman: string
    credit_toman: string
    party_type?: string
    party?: string
    cost_center?: string
    reference_type?: string
    reference_name?: string
    user_remark?: string
  }[]
  submit?: boolean
}): Promise<JournalEntryRecord> {
  const accounts = payload.accounts.map(row => {
    const drRial = row.debit_toman.trim()
      ? Number(convertIranianAmount(parseLocalizedNumber(row.debit_toman) ?? '0', 'toman', 'rial') ?? 0)
      : 0
    const crRial = row.credit_toman.trim()
      ? Number(convertIranianAmount(parseLocalizedNumber(row.credit_toman) ?? '0', 'toman', 'rial') ?? 0)
      : 0
    return {
      account: row.account,
      debit_in_account_currency: drRial,
      credit_in_account_currency: crRial,
      ...(row.party_type ? { party_type: row.party_type } : {}),
      ...(row.party ? { party: row.party } : {}),
      ...(row.cost_center ? { cost_center: row.cost_center } : {}),
      ...(row.reference_type ? { reference_type: row.reference_type } : {}),
      ...(row.reference_name ? { reference_name: row.reference_name } : {}),
      ...(row.user_remark?.trim() ? { user_remark: row.user_remark.trim() } : {})
    }
  })

  const body = {
    company: payload.company,
    posting_date: payload.posting_date,
    voucher_type: payload.voucher_type,
    user_remark: payload.user_remark?.trim() || '',
    is_opening: payload.is_opening ?? 'No',
    accounts
  }

  const res = payload.name
    ? await frappeRequest<{ data: JournalEntryRecord }>(resource(JOURNAL_ENTRY_DOCTYPE, payload.name), { method: 'PUT', body })
    : await frappeRequest<{ data: JournalEntryRecord }>(resource(JOURNAL_ENTRY_DOCTYPE), { method: 'POST', body })

  if (payload.submit) {
    return submitJournalEntry(res.data.name)
  }
  return res.data
}

export async function submitJournalEntry(name: string): Promise<JournalEntryRecord> {
  const doc = await getJournalEntry(name)
  const res = await frappeRequest<{ message: JournalEntryRecord }>('/api/method/frappe.client.submit', {
    method: 'POST',
    body: { doc }
  })
  return res.message
}

export async function cancelJournalEntry(name: string): Promise<void> {
  await frappeRequest('/api/method/frappe.client.cancel', {
    method: 'POST',
    body: { doctype: JOURNAL_ENTRY_DOCTYPE, name }
  })
}

export async function deleteJournalEntry(name: string): Promise<void> {
  await frappeRequest(resource(JOURNAL_ENTRY_DOCTYPE, name), { method: 'DELETE' })
}

// ---------- Private Attachments ----------

export async function listDocumentAttachments(doctype: string, docname: string): Promise<TreasuryAttachment[]> {
  return clientGetList<TreasuryAttachment>({
    doctype: 'File',
    fields: ['name', 'file_name', 'file_url', 'is_private', 'creation'],
    filters: [['attached_to_doctype', '=', doctype], ['attached_to_name', '=', docname]],
    limit: 50,
    order: 'creation desc'
  }).catch(() => [])
}

export async function uploadPrivateAccountingFile(doctype: string, docname: string, file: File): Promise<TreasuryAttachment> {
  const token = await ensureCsrfToken()
  const formData = new FormData()
  formData.append('file', file)
  formData.append('is_private', '1')
  formData.append('doctype', doctype)
  formData.append('docname', docname)
  const response = await fetch('/api/method/upload_file', {
    method: 'POST',
    credentials: 'include',
    headers: token ? { 'X-Frappe-CSRF-Token': token } : {},
    body: formData
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.message) {
    throw new FrappeApiError({
      status: response.status,
      kind: response.status === 403 ? 'permission' : 'validation',
      userMessage: 'بارگذاری پیوست خصوصی انجام نشد.'
    })
  }
  return payload.message as TreasuryAttachment
}

// ---------- Chart of Accounts CRUD ----------

export async function createAccount(payload: {
  company: string
  account_name: string
  account_number?: string
  parent_account: string
  is_group: 0 | 1
  account_type?: string
  account_currency?: string
}): Promise<AccountRecord> {
  const res = await frappeRequest<{ data: AccountRecord }>(resource(ACCOUNT_DOCTYPE), {
    method: 'POST',
    body: {
      company: payload.company,
      account_name: payload.account_name.trim(),
      ...(payload.account_number?.trim() ? { account_number: payload.account_number.trim() } : {}),
      parent_account: payload.parent_account,
      is_group: payload.is_group,
      ...(payload.account_type ? { account_type: payload.account_type } : {}),
      ...(payload.account_currency ? { account_currency: payload.account_currency } : {})
    }
  })
  return res.data
}

export async function updateAccount(name: string, patch: {
  account_name?: string
  account_number?: string | null
  disabled?: 0 | 1
  account_type?: string | null
}): Promise<AccountRecord> {
  const res = await frappeRequest<{ data: AccountRecord }>(resource(ACCOUNT_DOCTYPE, name), {
    method: 'PUT',
    body: patch
  })
  return res.data
}

// ---------- Fiscal Year, Accounting Period & Period Closing ----------

export async function saveFiscalYear(payload: {
  name?: string
  year: string
  year_start_date: string
  year_end_date: string
  company?: string
  disabled?: 0 | 1
  is_short_year?: 0 | 1
}): Promise<FiscalYearRecord> {
  if (payload.name) {
    const res = await frappeRequest<{ data: FiscalYearRecord }>(resource(FISCAL_YEAR_DOCTYPE, payload.name), {
      method: 'PUT',
      body: {
        disabled: payload.disabled ?? 0
      }
    })
    return res.data
  }
  const res = await frappeRequest<{ data: FiscalYearRecord }>(resource(FISCAL_YEAR_DOCTYPE), {
    method: 'POST',
    body: {
      year: payload.year.trim(),
      year_start_date: payload.year_start_date,
      year_end_date: payload.year_end_date,
      is_short_year: payload.is_short_year ?? 0,
      ...(payload.company ? { companies: [{ company: payload.company }] } : {})
    }
  })
  return res.data
}

export async function listAccountingPeriods(company?: string): Promise<AccountingPeriodRecord[]> {
  return clientGetList<AccountingPeriodRecord>({
    doctype: ACCOUNTING_PERIOD_DOCTYPE,
    fields: ['name', 'period_name', 'start_date', 'end_date', 'company'],
    filters: company ? [['company', '=', company]] : [],
    limit: 50,
    order: 'start_date desc'
  }).catch(() => [])
}

export async function createAccountingPeriod(payload: {
  period_name: string
  start_date: string
  end_date: string
  company: string
  closed_document_types: string[]
}): Promise<AccountingPeriodRecord> {
  const res = await frappeRequest<{ data: AccountingPeriodRecord }>(resource(ACCOUNTING_PERIOD_DOCTYPE), {
    method: 'POST',
    body: {
      period_name: payload.period_name.trim(),
      start_date: payload.start_date,
      end_date: payload.end_date,
      company: payload.company,
      closed_documents: payload.closed_document_types.map(document_type => ({ document_type, closed: 1 }))
    }
  })
  return res.data
}

export async function deleteAccountingPeriod(name: string): Promise<void> {
  await frappeRequest(resource(ACCOUNTING_PERIOD_DOCTYPE, name), { method: 'DELETE' })
}

export async function listPeriodClosingVouchers(company?: string): Promise<PeriodClosingVoucherRecord[]> {
  return clientGetList<PeriodClosingVoucherRecord>({
    doctype: PCV_DOCTYPE,
    fields: ['name', 'company', 'fiscal_year', 'period_start_date', 'period_end_date', 'closing_account_head', 'docstatus', 'gle_processing_status', 'remarks'],
    filters: company ? [['company', '=', company]] : [],
    limit: 50,
    order: 'period_end_date desc'
  }).catch(() => [])
}

export async function checkPeriodCloseReadiness(
  company: string,
  fiscalYear: FiscalYearRecord,
  accounts: AccountRecord[]
): Promise<PeriodCloseReadiness> {
  const rangeFilters: Filter[] = [
    ['company', '=', company],
    ['posting_date', '>=', fiscalYear.year_start_date],
    ['posting_date', '<=', fiscalYear.year_end_date],
    ['docstatus', '=', 0]
  ]
  const [
    draftSalesInvoices,
    draftPurchaseInvoices,
    draftPayments,
    draftJournalEntries,
    unreconciledBankTx,
    stockNegativeBins,
    existingClosings
  ] = await Promise.all([
    clientGetCount('Sales Invoice', rangeFilters).catch(() => 0),
    clientGetCount('Purchase Invoice', rangeFilters).catch(() => 0),
    clientGetCount('Payment Entry', rangeFilters).catch(() => 0),
    clientGetCount(JOURNAL_ENTRY_DOCTYPE, rangeFilters).catch(() => 0),
    clientGetCount('Bank Transaction', [['company', '=', company], ['status', '=', 'Unreconciled']]).catch(() => 0),
    clientGetCount('Bin', [['actual_qty', '<', 0]]).catch(() => 0),
    listPeriodClosingVouchers(company)
  ])

  const equityClosingAccounts = accounts.filter(a => (a.root_type === 'Equity' || a.root_type === 'Liability') && a.is_group === 0 && a.disabled === 0)
  const issues: string[] = []
  const warnings: string[] = []

  if (!equityClosingAccounts.length) issues.push('حساب حقوق مالکانه (مانند سود انباشته) برای بستن سال مالی یافت نشد.')
  const totalDrafts = draftSalesInvoices + draftPurchaseInvoices + draftPayments + draftJournalEntries
  if (totalDrafts > 0) warnings.push(`${toPersianDigits(totalDrafts)} سند پیش‌نویس در این بازه وجود دارد؛ بهتر است پیش از بستن سال مالی تعیین تکلیف شوند.`)
  if (unreconciledBankTx > 0) warnings.push(`${toPersianDigits(unreconciledBankTx)} تراکنش بانکی مغایرت‌گیری‌نشده وجود دارد.`)
  if (stockNegativeBins > 0) warnings.push(`${toPersianDigits(stockNegativeBins)} رکورد موجودی منفی در انبار وجود دارد.`)

  return {
    fiscalYear,
    draftSalesInvoices,
    draftPurchaseInvoices,
    draftPayments,
    draftJournalEntries,
    unreconciledBankTx,
    stockNegativeBins,
    existingClosings: existingClosings.filter(c => c.fiscal_year === fiscalYear.name),
    equityClosingAccounts,
    issues,
    warnings
  }
}

export async function createPeriodClosingVoucher(payload: {
  company: string
  fiscal_year: string
  period_start_date: string
  period_end_date: string
  closing_account_head: string
  remarks: string
  submit?: boolean
}): Promise<PeriodClosingVoucherRecord> {
  const res = await frappeRequest<{ data: PeriodClosingVoucherRecord }>(resource(PCV_DOCTYPE), {
    method: 'POST',
    body: {
      company: payload.company,
      fiscal_year: payload.fiscal_year,
      period_start_date: payload.period_start_date,
      period_end_date: payload.period_end_date,
      closing_account_head: payload.closing_account_head,
      remarks: payload.remarks.trim()
    }
  })
  if (payload.submit) {
    const submitted = await frappeRequest<{ message: PeriodClosingVoucherRecord }>('/api/method/frappe.client.submit', {
      method: 'POST',
      body: { doc: res.data }
    })
    return submitted.message
  }
  return res.data
}

// ---------- Company Defaults, Accounts Settings, Cost Centers & Opening Balance Check ----------

export async function saveCompanyAccountingDefaults(
  company: string,
  patch: Partial<CompanyAccountingDefaults>
): Promise<void> {
  await frappeRequest(resource('Company', company), {
    method: 'PUT',
    body: patch
  })
}

export async function saveAccountsSettings(patch: Partial<AccountsSettingsRecord>): Promise<void> {
  await frappeRequest(resource(ACCOUNTS_SETTINGS_DOCTYPE, ACCOUNTS_SETTINGS_DOCTYPE), {
    method: 'PUT',
    body: patch
  })
}

export async function createCostCenter(payload: {
  company: string
  cost_center_name: string
  parent_cost_center: string
  is_group: 0 | 1
}): Promise<CostCenterRecord> {
  const res = await frappeRequest<{ data: CostCenterRecord }>(resource(COST_CENTER_DOCTYPE), {
    method: 'POST',
    body: payload
  })
  return res.data
}

export async function getTaxTemplateDetail(kind: 'sales' | 'purchase', name: string): Promise<TaxTemplateSummary> {
  const doctype = kind === 'sales' ? SALES_TAX_TEMPLATE_DOCTYPE : PURCHASE_TAX_TEMPLATE_DOCTYPE
  const res = await frappeRequest<{ data: { name: string; title: string; is_default: 0 | 1; disabled: 0 | 1; taxes?: TaxTemplateRow[] } }>(
    resource(doctype, name)
  )
  return { ...res.data, kind }
}

export async function createTaxTemplate(payload: {
  kind: 'sales' | 'purchase'
  company: string
  title: string
  account_head: string
  rate: number
  description: string
}): Promise<void> {
  const doctype = payload.kind === 'sales' ? SALES_TAX_TEMPLATE_DOCTYPE : PURCHASE_TAX_TEMPLATE_DOCTYPE
  await frappeRequest(resource(doctype), {
    method: 'POST',
    body: {
      title: payload.title.trim(),
      company: payload.company,
      taxes: [
        {
          charge_type: 'On Net Total',
          account_head: payload.account_head,
          description: payload.description.trim() || payload.title.trim(),
          rate: payload.rate
        }
      ]
    }
  })
}

export async function getOpeningEntryStatus(company: string): Promise<{
  openingJournalCount: number
  openingGlCount: number
  stockReconciliationOpeningCount: number
}> {
  const [openingJournalCount, openingGlCount, stockReconciliationOpeningCount] = await Promise.all([
    clientGetCount(JOURNAL_ENTRY_DOCTYPE, [['company', '=', company], ['voucher_type', '=', 'Opening Entry'], ['docstatus', '=', 1]]).catch(() => 0),
    clientGetCount(GL_ENTRY_DOCTYPE, [['company', '=', company], ['is_opening', '=', 'Yes'], ['is_cancelled', '=', 0]]).catch(() => 0),
    clientGetCount('Stock Reconciliation', [['company', '=', company], ['purpose', '=', 'Opening Stock'], ['docstatus', '=', 1]]).catch(() => 0)
  ])
  return { openingJournalCount, openingGlCount, stockReconciliationOpeningCount }
}

// ---------- Error Localization ----------

export function accountingError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) {
    return error instanceof Error && error.message ? error.message : fallback
  }
  if (error.excType === 'TimestampMismatchError') return 'این رکورد هم‌زمان تغییر کرده است. صفحه را بازخوانی کنید.'
  if (error.excType === 'LinkExistsError') return 'این رکورد دارای گردش یا اسناد مرتبط است و قابل حذف نیست؛ می‌توانید آن را غیرفعال کنید.'
  if (error.excType === 'DuplicateEntryError') return 'رکوردی با همین نام یا شناسه قبلاً ثبت شده است.'
  if (error.excType === 'BalanceMismatchError') return 'جمع بدهکار و بستانکار سند برابر نیست.'
  if (error.excType === 'PeriodClosingVoucherError' || /closed|frozen|بسته/i.test(error.userMessage)) {
    return 'تاریخ این سند در یک دورهٔ مالی بسته‌شده یا قفل‌شده قرار دارد.'
  }
  if (error.kind === 'permission') return 'مجوز انجام این عملیات حسابداری را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') {
    return 'ارتباط با ERPNext برقرار نشد. برای جلوگیری از ثبت تکراری، پیش از تلاش دوباره وضعیت سند را بررسی کنید.'
  }
  if (error.status === 404) return 'سند یا حساب موردنظر یافت نشد.'
  return error.userMessage || fallback
}

export function formatFiscalYearDisplay(fy: TreasuryFiscalYear | FiscalYearRecord): string {
  const title = translateFiscalYearName(fy.name, fy.year_start_date, fy.year_end_date)
  return `${title} (${formatFiscalYearRangeFa(fy.year_start_date, fy.year_end_date)})`
}

export { formatLocalizedNumber }
