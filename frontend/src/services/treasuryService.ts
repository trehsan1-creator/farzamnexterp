import { FrappeApiError, ensureCsrfToken, frappeRequest } from './frappeClient.ts'
import { formatCurrencyAmount, todayIso } from './itemService.ts'
import { convertIranianAmount, formatIranianAmount, toPersianDigits } from '../utils/localization.ts'

export const PAYMENT_DOCTYPE = 'Payment Entry' as const
export const BANK_ACCOUNT_DOCTYPE = 'Bank Account' as const
export const BANK_DOCTYPE = 'Bank' as const
export const ACCOUNT_DOCTYPE = 'Account' as const
export const MOP_DOCTYPE = 'Mode of Payment' as const
export const TREASURY_PAGE_SIZE = 20

export type PaymentType = 'Receive' | 'Pay' | 'Internal Transfer'
export type TreasuryPartyType = 'Customer' | 'Supplier'
export type TreasuryPermission = 'read' | 'create' | 'write' | 'delete' | 'submit' | 'cancel'
export type PaymentStatusFilter = 'all' | 'draft' | 'submitted' | 'cancelled'
export type DueDateBucket = 'overdue' | 'today' | 'tomorrow' | 'week' | 'month' | 'all'

export interface TreasuryFiscalYear {
  name: string
  year_start_date: string
  year_end_date: string
  disabled?: 0 | 1
}

export interface LiquidAccount {
  name: string
  account_name: string
  account_type: 'Bank' | 'Cash'
  parent_account: string | null
  is_group: 0 | 1
  disabled: 0 | 1
  account_currency: string
  balance_rial: string | null
}

export interface TreasuryBank {
  name: string
  bank_name?: string
  website?: string | null
  swift_number?: string | null
}

export interface TreasuryBankAccount {
  name: string
  account_name: string
  bank: string | null
  account: string | null
  company: string | null
  account_type: string | null
  bank_account_no: string | null
  iban: string | null
  branch_code?: string | null
  mask?: string | null
  is_company_account: 0 | 1
  is_default: 0 | 1
  disabled: 0 | 1
  balance_rial: string | null
}

export interface ModeOfPaymentEntry {
  name: string
  type: 'Bank' | 'Cash' | 'General'
  enabled: 0 | 1
  default_account: string | null
}

export interface TreasuryContext {
  company: string
  currency: string
  defaultBankAccount: string
  defaultCashAccount: string
  defaultReceivableAccount: string
  defaultPayableAccount: string
  defaultCostCenter: string
  bankGroupAccount: string
  cashGroupAccount: string
  fiscalYears: TreasuryFiscalYear[]
  liquidAccounts: LiquidAccount[]
  banks: TreasuryBank[]
  bankAccounts: TreasuryBankAccount[]
  modesOfPayment: ModeOfPaymentEntry[]
  financialIssues: string[]
  warnings: string[]
}

export interface PaymentListRow {
  name: string
  modified: string
  docstatus: 0 | 1 | 2
  payment_type: PaymentType
  party_type?: string | null
  party?: string | null
  party_name?: string | null
  posting_date: string
  mode_of_payment?: string | null
  paid_from?: string | null
  paid_to?: string | null
  paid_amount: number | string
  received_amount: number | string
  paid_from_account_currency?: string | null
  paid_to_account_currency?: string | null
  reference_no?: string | null
  reference_date?: string | null
  clearance_date?: string | null
  unallocated_amount?: number | string | null
  total_allocated_amount?: number | string | null
  status?: string | null
  bank_account?: string | null
}

export interface PaymentReferenceRow {
  name?: string
  reference_doctype: 'Sales Invoice' | 'Purchase Invoice'
  reference_name: string
  due_date?: string | null
  total_amount: number | string
  outstanding_amount: number | string
  allocated_amount: number | string
  exchange_rate?: number | string
}

export interface PaymentDocument extends PaymentListRow {
  company: string
  cost_center?: string | null
  remarks?: string | null
  references?: PaymentReferenceRow[]
}

export interface OutstandingDocument {
  voucher_type: 'Sales Invoice' | 'Purchase Invoice'
  voucher_no: string
  posting_date: string
  due_date?: string | null
  invoice_amount: number | string
  outstanding_amount: number | string
  payment_amount?: number | string
  currency: string
  account: string
  exchange_rate?: number | string
}

export interface LedgerEntryRow {
  name: string
  posting_date: string
  account: string
  voucher_type: string
  voucher_no: string
  party_type?: string | null
  party?: string | null
  debit: number | string
  credit: number | string
  remarks?: string | null
  against?: string | null
}

export interface PartySummaryRow {
  party_type: TreasuryPartyType
  party: string
  party_name: string
  invoiced: number
  paid: number
  credit_note: number
  advance: number
  outstanding: number
  total_due: number
  currency: string
  overdue_amount: number
  open_invoices: number
  nearest_due_date: string | null
}

export interface DueDateEntry {
  voucher_type: 'Sales Invoice' | 'Purchase Invoice'
  voucher_no: string
  party: string
  party_name: string
  posting_date: string
  due_date: string
  outstanding_amount: number | string
  currency: string
  is_overdue: boolean
}

export interface TreasuryOverviewData {
  totalLiquidRial: string | null
  totalBankRial: string | null
  totalCashRial: string | null
  todayReceivedRial: string | null
  todayPaidRial: string | null
  totalReceivablesRial: number | null
  totalPayablesRial: number | null
  pendingReceiveChequesRial: string | null
  pendingReceiveChequesCount: number
  pendingPayChequesRial: string | null
  pendingPayChequesCount: number
  recentPayments: PaymentListRow[]
  upcomingDues: DueDateEntry[]
  accessErrors: string[]
}

export interface TreasuryAttachment {
  name: string
  file_name: string
  file_url: string
  is_private: 0 | 1
  creation?: string
}

type Filter = [string, string, unknown]

// ---------- Pure Math & Masking Helpers (Zero Float Drift) ----------

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/

function decimal(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  const text = String(value).trim()
  if (!DECIMAL_RE.test(text)) return null
  return text
}

function decimalParts(value: string): [string, string, boolean] {
  const neg = value.startsWith('-')
  const clean = neg ? value.slice(1) : value
  const [whole = '0', frac = ''] = clean.split('.')
  return [whole, frac, neg]
}

function scaledBigInt(value: string, scale: number): bigint {
  const [whole, frac, neg] = decimalParts(value)
  const raw = BigInt(`${whole}${frac.padEnd(scale, '0')}`)
  return neg ? -raw : raw
}

function formatScaled(total: bigint, scale: number): string {
  const neg = total < 0n
  const abs = neg ? -total : total
  const digits = abs.toString().padStart(scale + 1, '0')
  const body = scale
    ? (() => {
      const whole = digits.slice(0, -scale) || '0'
      const frac = digits.slice(-scale).replace(/0+$/, '')
      return frac ? `${whole}.${frac}` : whole
    })()
    : digits
  return neg && body !== '0' ? `-${body}` : body
}

export function addExact(a: unknown, b: unknown): string {
  const da = decimal(a) ?? '0'
  const db = decimal(b) ?? '0'
  const scale = Math.max(decimalParts(da)[1].length, decimalParts(db)[1].length)
  return formatScaled(scaledBigInt(da, scale) + scaledBigInt(db, scale), scale)
}

export function subtractExact(a: unknown, b: unknown): string {
  const da = decimal(a) ?? '0'
  const db = decimal(b) ?? '0'
  const scale = Math.max(decimalParts(da)[1].length, decimalParts(db)[1].length)
  return formatScaled(scaledBigInt(da, scale) - scaledBigInt(db, scale), scale)
}

export function rialToTomanInput(value: unknown): string {
  const d = decimal(value)
  return d === null ? '' : convertIranianAmount(d, 'rial', 'toman') ?? ''
}

export function tomanToRial(value: string): string | null {
  const d = decimal(value)
  if (d === null || d.startsWith('-')) return null
  return convertIranianAmount(d, 'toman', 'rial')
}

export function formatTreasuryAmount(amount: unknown, currency = 'IRR'): string {
  const d = decimal(amount)
  if (d === null) return '—'
  if (currency === 'IRR') return formatIranianAmount(d, 'rial', 'toman') ?? '—'
  return formatCurrencyAmount(d, currency)
}

export function formatTreasuryToman(toman: unknown): string {
  const d = decimal(toman)
  if (d === null) return '—'
  return formatIranianAmount(d, 'toman', 'toman') ?? '—'
}

/** Masks sensitive bank account numbers while keeping leading zeros and last 4 chars intact. */
export function maskAccountNumber(value?: string | null): string {
  const raw = String(value ?? '').trim()
  if (!raw) return '—'
  if (raw.length <= 4) return raw
  const last4 = raw.slice(-4)
  return `${'•'.repeat(Math.min(8, raw.length - 4))}${last4}`
}

/** Pure helper summing only leaf (non-group) accounts to prevent parent/child double counting. */
export function sumLeafBalances(accounts: Pick<LiquidAccount, 'is_group' | 'account_type' | 'balance_rial'>[], type?: 'Bank' | 'Cash'): string | null {
  let sum = '0'
  let foundAny = false
  for (const acc of accounts) {
    if (acc.is_group === 1) continue
    if (type && acc.account_type !== type) continue
    if (acc.balance_rial === null) continue
    foundAny = true
    sum = addExact(sum, acc.balance_rial)
  }
  return foundAny ? sum : null
}

/** Validates transfer and payment allocations deterministically (unit-testable, no DOM). */
export function validatePaymentAllocation(paidAmountRial: string, allocations: { allocatedRial: string; outstandingRial: string; voucherNo: string }[]): string[] {
  const errors: string[] = []
  const paid = decimal(paidAmountRial)
  if (!paid || Number(paid) <= 0) {
    errors.push('مبلغ باید عددی بزرگ‌تر از صفر باشد.')
    return errors
  }
  let allocatedTotal = '0'
  for (const row of allocations) {
    const alloc = decimal(row.allocatedRial) ?? '0'
    const out = decimal(row.outstandingRial) ?? '0'
    if (alloc.startsWith('-')) {
      errors.push(`مبلغ تخصیصی فاکتور ${row.voucherNo} نمی‌تواند منفی باشد.`)
      continue
    }
    if (Number(alloc) > Number(out)) {
      errors.push(`مبلغ تخصیصی فاکتور ${row.voucherNo} نباید از ماندهٔ آن بیشتر باشد.`)
    }
    allocatedTotal = addExact(allocatedTotal, alloc)
  }
  if (Number(allocatedTotal) > Number(paid)) {
    errors.push('مجموع مبالغ تخصیص‌یافته به فاکتورها نباید از مبلغ دریافت/پرداخت بیشتر باشد.')
  }
  return errors
}

export function validateTransferAccounts(fromAccount: string, toAccount: string): string[] {
  const errors: string[] = []
  if (!fromAccount) errors.push('حساب مبدأ را انتخاب کنید.')
  if (!toAccount) errors.push('حساب مقصد را انتخاب کنید.')
  if (fromAccount && toAccount && fromAccount === toAccount) {
    errors.push('حساب مبدأ و حساب مقصد نباید یکسان باشند.')
  }
  return errors
}

// ---------- Low-level Frappe Client Helpers ----------

function escapeLike(value: string): string {
  return value.trim().replace(/[\\%_]/g, '\\$&')
}

function resource(doctype: string, name?: string): string {
  const base = `/api/resource/${encodeURIComponent(doctype)}`
  return name ? `${base}/${encodeURIComponent(name)}` : base
}

async function clientGetList<T>(options: {
  doctype: string
  fields: string[]
  filters?: Filter[]
  orFilters?: Filter[]
  start?: number
  limit?: number
  order?: string
  groupBy?: string
}): Promise<T[]> {
  const body: Record<string, unknown> = {
    doctype: options.doctype,
    fields: options.fields,
    filters: options.filters ?? [],
    limit_start: options.start ?? 0,
    limit_page_length: options.limit ?? TREASURY_PAGE_SIZE,
    order_by: options.order ?? 'modified desc'
  }
  if (options.orFilters?.length) body.or_filters = options.orFilters
  if (options.groupBy) body.group_by = options.groupBy
  const response = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body
  })
  return Array.isArray(response.message) ? response.message : []
}

export async function hasTreasuryPermission(doctype: string, permission: TreasuryPermission, docname = ''): Promise<boolean> {
  const params = new URLSearchParams({ doctype, docname, perm_type: permission })
  const response = await frappeRequest<{ message?: { has_permission?: boolean } }>(`/api/method/frappe.client.has_permission?${params}`)
  return response.message?.has_permission === true
}

export async function getDefaultCompany(): Promise<string> {
  const defaults = await frappeRequest<{ data?: { default_company?: string } }>(resource('Global Defaults', 'Global Defaults'))
  return defaults.data?.default_company?.trim() ?? ''
}

// ---------- Server-side Balances (GL Entry aggregation, zero parallel engine) ----------

export async function getAccountBalances(company: string, accountNames: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (!company || !accountNames.length) return map
  const rows = await clientGetList<{ account: string; total_debit: number | string; total_credit: number | string }>({
    doctype: 'GL Entry',
    fields: ['account', 'sum(debit) as total_debit', 'sum(credit) as total_credit'],
    filters: [
      ['company', '=', company],
      ['is_cancelled', '=', 0],
      ['account', 'in', accountNames]
    ],
    groupBy: 'account',
    limit: Math.max(50, accountNames.length + 10)
  })
  for (const name of accountNames) map.set(name, '0')
  for (const row of rows) {
    map.set(row.account, subtractExact(row.total_debit, row.total_credit))
  }
  return map
}

// ---------- Context & Settings ----------

export function emptyTreasuryContext(): TreasuryContext {
  return {
    company: '',
    currency: 'IRR',
    defaultBankAccount: '',
    defaultCashAccount: '',
    defaultReceivableAccount: '',
    defaultPayableAccount: '',
    defaultCostCenter: '',
    bankGroupAccount: '',
    cashGroupAccount: '',
    fiscalYears: [],
    liquidAccounts: [],
    banks: [],
    bankAccounts: [],
    modesOfPayment: [],
    financialIssues: [],
    warnings: []
  }
}

export async function loadTreasuryContext(explicitCompany?: string): Promise<TreasuryContext> {
  const context = emptyTreasuryContext()
  const companyName = explicitCompany?.trim() || await getDefaultCompany().catch(() => '')
  if (!companyName) {
    context.financialIssues.push('شرکت پیش‌فرض در ERPNext تنظیم نشده است.')
    return context
  }
  context.company = companyName

  const [companyRes, fyRes, accRes, bankRes, baRes, mopRes, mopAccRes] = await Promise.allSettled([
    frappeRequest<{ data: Record<string, unknown> }>(resource('Company', companyName)),
    clientGetList<TreasuryFiscalYear>({
      doctype: 'Fiscal Year',
      fields: ['name', 'year_start_date', 'year_end_date', 'disabled'],
      filters: [['disabled', '=', 0]],
      limit: 20,
      order: 'year_start_date desc'
    }),
    clientGetList<Omit<LiquidAccount, 'balance_rial'>>({
      doctype: ACCOUNT_DOCTYPE,
      fields: ['name', 'account_name', 'account_type', 'parent_account', 'is_group', 'disabled', 'account_currency'],
      filters: [['company', '=', companyName], ['account_type', 'in', ['Bank', 'Cash']]],
      limit: 200,
      order: 'is_group desc, account_type asc, name asc'
    }),
    clientGetList<TreasuryBank>({
      doctype: BANK_DOCTYPE,
      fields: ['name', 'website', 'swift_number'],
      limit: 200,
      order: 'name asc'
    }),
    clientGetList<Omit<TreasuryBankAccount, 'balance_rial'>>({
      doctype: BANK_ACCOUNT_DOCTYPE,
      fields: ['name', 'account_name', 'bank', 'account', 'company', 'account_type', 'bank_account_no', 'iban', 'branch_code', 'mask', 'is_company_account', 'is_default', 'disabled'],
      filters: [['is_company_account', '=', 1], ['company', '=', companyName]],
      limit: 200,
      order: 'disabled asc, is_default desc, account_name asc'
    }),
    clientGetList<{ name: string; type: 'Bank' | 'Cash' | 'General'; enabled: 0 | 1 }>({
      doctype: MOP_DOCTYPE,
      fields: ['name', 'type', 'enabled'],
      limit: 100,
      order: 'name asc'
    }),
    clientGetList<{ parent: string; company: string; default_account: string | null }>({
      doctype: 'Mode of Payment Account',
      fields: ['parent', 'company', 'default_account'],
      filters: [['company', '=', companyName]],
      limit: 100,
      order: 'parent asc'
    })
  ])

  if (companyRes.status === 'fulfilled' && companyRes.value?.data) {
    const c = companyRes.value.data
    context.currency = String(c.default_currency ?? '').trim()
    context.defaultBankAccount = String(c.default_bank_account ?? '').trim()
    context.defaultCashAccount = String(c.default_cash_account ?? '').trim()
    context.defaultReceivableAccount = String(c.default_receivable_account ?? '').trim()
    context.defaultPayableAccount = String(c.default_payable_account ?? '').trim()
    context.defaultCostCenter = String(c.cost_center ?? '').trim()
  } else {
    context.financialIssues.push('تنظیمات شرکت از ERPNext بارگیری نشد.')
  }

  if (fyRes.status === 'fulfilled') context.fiscalYears = fyRes.value
  else context.financialIssues.push('سال‌های مالی فعال بارگیری نشدند.')

  let rawAccounts: Omit<LiquidAccount, 'balance_rial'>[] = []
  if (accRes.status === 'fulfilled') {
    rawAccounts = accRes.value
    const bankGroup = rawAccounts.find(a => a.is_group === 1 && a.account_type === 'Bank')
    const cashGroup = rawAccounts.find(a => a.is_group === 1 && a.account_type === 'Cash')
    context.bankGroupAccount = bankGroup?.name ?? ''
    context.cashGroupAccount = cashGroup?.name ?? ''
  } else {
    context.warnings.push('فهرست حساب‌های بانکی و صندوق بارگیری نشد.')
  }

  const leafNames = rawAccounts.filter(a => a.is_group === 0).map(a => a.name)
  let balances: Map<string, string> | null = null
  if (leafNames.length) {
    balances = await getAccountBalances(companyName, leafNames).catch(() => null)
    if (!balances) context.warnings.push('مجوز خواندن مانده دفتری (GL Entry) در دسترس نیست.')
  }

  context.liquidAccounts = rawAccounts.map(acc => ({
    ...acc,
    balance_rial: acc.is_group === 1 ? null : (balances ? (balances.get(acc.name) ?? '0') : null)
  }))

  if (bankRes.status === 'fulfilled') context.banks = bankRes.value
  if (baRes.status === 'fulfilled') {
    context.bankAccounts = baRes.value.map(ba => ({
      ...ba,
      balance_rial: ba.account && balances ? (balances.get(ba.account) ?? '0') : null
    }))
  }

  const mopMap = new Map<string, string | null>()
  if (mopAccRes.status === 'fulfilled') {
    for (const row of mopAccRes.value) mopMap.set(row.parent, row.default_account ?? null)
  }
  if (mopRes.status === 'fulfilled') {
    context.modesOfPayment = mopRes.value.map(m => ({
      ...m,
      default_account: mopMap.get(m.name) ?? null
    }))
  }

  if (!context.currency) context.financialIssues.push('ارز پیش‌فرض شرکت مشخص نیست.')
  else if (context.currency !== 'IRR') context.financialIssues.push('ارز پیش‌فرض شرکت باید ریال (IRR) باشد.')
  if (!context.defaultReceivableAccount) context.financialIssues.push('حساب دریافتنی پیش‌فرض شرکت تعریف نشده است.')
  if (!context.defaultPayableAccount) context.financialIssues.push('حساب پرداختنی پیش‌فرض شرکت تعریف نشده است.')
  if (!context.defaultCostCenter) context.financialIssues.push('مرکز هزینهٔ پیش‌فرض شرکت تعریف نشده است.')
  if (!leafNames.length) context.warnings.push('هنوز هیچ حساب بانکی یا صندوق فعالی تعریف نشده است.')
  if (!rawAccounts.some(a => a.is_group === 0 && a.account_type === 'Bank' && !a.disabled)) {
    context.warnings.push('هنوز حساب بانکی فعال (GL Bank Account) تعریف نشده است؛ برای دریافت و پرداخت بانکی ابتدا یک حساب بانکی ایجاد کنید.')
  }

  return context
}

// ---------- Overview ----------

export async function loadTreasuryOverview(context: TreasuryContext): Promise<TreasuryOverviewData> {
  const today = todayIso()
  const accessErrors: string[] = []

  const totalLiquidRial = sumLeafBalances(context.liquidAccounts)
  const totalBankRial = sumLeafBalances(context.liquidAccounts, 'Bank')
  const totalCashRial = sumLeafBalances(context.liquidAccounts, 'Cash')

  const [todayPeRes, recentRes, arRes, apRes, chequeRes, duesRes] = await Promise.allSettled([
    clientGetList<{ payment_type: PaymentType; received_amount: number | string; paid_amount: number | string }>({
      doctype: PAYMENT_DOCTYPE,
      fields: ['payment_type', 'received_amount', 'paid_amount'],
      filters: [['company', '=', context.company], ['docstatus', '=', 1], ['posting_date', '=', today]],
      limit: 500
    }),
    listPayments({ company: context.company, page: 1, limit: 8 }),
    runPartySummaryReport('Accounts Receivable Summary', context.company, today),
    runPartySummaryReport('Accounts Payable Summary', context.company, today),
    listChequeEntries(context.company),
    listDueDates(context.company)
  ])

  let todayReceivedRial: string | null = null
  let todayPaidRial: string | null = null
  if (todayPeRes.status === 'fulfilled') {
    todayReceivedRial = '0'
    todayPaidRial = '0'
    for (const row of todayPeRes.value) {
      if (row.payment_type === 'Receive') todayReceivedRial = addExact(todayReceivedRial, row.received_amount)
      if (row.payment_type === 'Pay') todayPaidRial = addExact(todayPaidRial, row.paid_amount)
    }
  } else accessErrors.push('دریافت و پرداخت امروز')

  let totalReceivablesRial: number | null = null
  if (arRes.status === 'fulfilled') {
    totalReceivablesRial = arRes.value.reduce((acc, r) => acc + (Number(r.outstanding) || 0), 0)
  } else accessErrors.push('مطالبات مشتریان')

  let totalPayablesRial: number | null = null
  if (apRes.status === 'fulfilled') {
    totalPayablesRial = apRes.value.reduce((acc, r) => acc + (Number(r.outstanding) || 0), 0)
  } else accessErrors.push('بدهی تأمین‌کنندگان')

  let pendingReceiveChequesRial: string | null = null
  let pendingReceiveChequesCount = 0
  let pendingPayChequesRial: string | null = null
  let pendingPayChequesCount = 0
  if (chequeRes.status === 'fulfilled') {
    pendingReceiveChequesRial = '0'
    pendingPayChequesRial = '0'
    for (const row of chequeRes.value) {
      if (row.docstatus !== 1 || row.clearance_date) continue
      if (row.payment_type === 'Receive') {
        pendingReceiveChequesRial = addExact(pendingReceiveChequesRial, row.received_amount)
        pendingReceiveChequesCount++
      } else if (row.payment_type === 'Pay') {
        pendingPayChequesRial = addExact(pendingPayChequesRial, row.paid_amount)
        pendingPayChequesCount++
      }
    }
  }

  return {
    totalLiquidRial,
    totalBankRial,
    totalCashRial,
    todayReceivedRial,
    todayPaidRial,
    totalReceivablesRial,
    totalPayablesRial,
    pendingReceiveChequesRial,
    pendingReceiveChequesCount,
    pendingPayChequesRial,
    pendingPayChequesCount,
    recentPayments: recentRes.status === 'fulfilled' ? recentRes.value.rows : [],
    upcomingDues: duesRes.status === 'fulfilled' ? duesRes.value.slice(0, 8) : [],
    accessErrors
  }
}

// ---------- Payments & Transfers ----------

export async function listPayments(options: {
  company?: string
  paymentType?: PaymentType | 'all'
  status?: PaymentStatusFilter
  modeOfPayment?: string
  account?: string
  party?: string
  dateFrom?: string
  dateTo?: string
  search?: string
  page?: number
  limit?: number
}): Promise<{ rows: PaymentListRow[]; hasNext: boolean }> {
  const limit = options.limit ?? TREASURY_PAGE_SIZE
  const page = Math.max(1, options.page ?? 1)
  const filters: Filter[] = []
  if (options.company) filters.push(['company', '=', options.company])
  if (options.paymentType && options.paymentType !== 'all') filters.push(['payment_type', '=', options.paymentType])
  if (options.status === 'draft') filters.push(['docstatus', '=', 0])
  else if (options.status === 'submitted') filters.push(['docstatus', '=', 1])
  else if (options.status === 'cancelled') filters.push(['docstatus', '=', 2])
  if (options.modeOfPayment && options.modeOfPayment !== 'all') filters.push(['mode_of_payment', '=', options.modeOfPayment])
  if (options.party && options.party !== 'all') filters.push(['party', '=', options.party])
  if (options.dateFrom) filters.push(['posting_date', '>=', options.dateFrom])
  if (options.dateTo) filters.push(['posting_date', '<=', options.dateTo])

  const orFilters: Filter[] = []
  if (options.account && options.account !== 'all') {
    orFilters.push(['paid_from', '=', options.account], ['paid_to', '=', options.account])
  }
  const q = escapeLike(options.search ?? '')
  if (q) {
    orFilters.push(
      ['name', 'like', `%${q}%`],
      ['party_name', 'like', `%${q}%`],
      ['reference_no', 'like', `%${q}%`]
    )
  }

  const rows = await clientGetList<PaymentListRow>({
    doctype: PAYMENT_DOCTYPE,
    fields: [
      'name', 'modified', 'docstatus', 'payment_type', 'party_type', 'party', 'party_name',
      'posting_date', 'mode_of_payment', 'paid_from', 'paid_to', 'paid_amount', 'received_amount',
      'paid_from_account_currency', 'paid_to_account_currency', 'reference_no', 'reference_date',
      'clearance_date', 'unallocated_amount', 'total_allocated_amount', 'status', 'bank_account'
    ],
    filters,
    orFilters,
    start: (page - 1) * limit,
    limit: limit + 1,
    order: 'posting_date desc, modified desc, name asc'
  })
  return { rows: rows.slice(0, limit), hasNext: rows.length > limit }
}

export async function getPaymentEntry(name: string): Promise<PaymentDocument> {
  const response = await frappeRequest<{ data: PaymentDocument }>(resource(PAYMENT_DOCTYPE, name))
  if (!response?.data?.name) throw new Error('سند پرداخت/دریافت پیدا نشد.')
  return response.data
}

export async function getPartyDetailsForPayment(company: string, partyType: TreasuryPartyType, party: string, date: string): Promise<{ party_account: string; party_name: string; party_account_currency: string }> {
  const response = await frappeRequest<{ message?: Record<string, unknown> }>(
    '/api/method/erpnext.accounts.doctype.payment_entry.payment_entry.get_party_details',
    {
      method: 'POST',
      body: { company, party_type: partyType, party, date }
    }
  )
  const msg = response.message ?? {}
  return {
    party_account: String(msg.party_account ?? ''),
    party_name: String(msg.party_name ?? party),
    party_account_currency: String(msg.party_account_currency ?? 'IRR')
  }
}

export async function getOutstandingReferenceDocs(args: {
  company: string
  partyType: TreasuryPartyType
  party: string
  partyAccount: string
  postingDate: string
}): Promise<OutstandingDocument[]> {
  const response = await frappeRequest<{ message?: OutstandingDocument[] }>(
    '/api/method/erpnext.accounts.doctype.payment_entry.payment_entry.get_outstanding_reference_documents',
    {
      method: 'POST',
      body: {
        args: JSON.stringify({
          posting_date: args.postingDate,
          company: args.company,
          party_type: args.partyType,
          party: args.party,
          party_account: args.partyAccount
        })
      }
    }
  )
  return Array.isArray(response.message) ? response.message : []
}

export async function savePaymentEntry(payload: Record<string, unknown>, existingName?: string): Promise<PaymentDocument> {
  const method = existingName ? 'PUT' : 'POST'
  const path = existingName ? resource(PAYMENT_DOCTYPE, existingName) : resource(PAYMENT_DOCTYPE)
  const response = await frappeRequest<{ data: PaymentDocument }>(path, { method, body: payload })
  if (!response?.data?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ثبت سند مالی قابل‌تأیید نیست.' })
  return response.data
}

export async function submitPaymentEntry(doc: PaymentDocument): Promise<PaymentDocument> {
  const response = await frappeRequest<{ message: PaymentDocument }>('/api/method/frappe.client.submit', {
    method: 'POST',
    body: { doc }
  })
  if (!response?.message?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ثبت نهایی سند مالی قابل‌تأیید نیست.' })
  return response.message
}

export async function cancelPaymentEntry(name: string): Promise<void> {
  await frappeRequest('/api/method/frappe.client.cancel', {
    method: 'POST',
    body: { doctype: PAYMENT_DOCTYPE, name }
  })
}

export async function deletePaymentEntry(name: string): Promise<void> {
  await frappeRequest(resource(PAYMENT_DOCTYPE, name), { method: 'DELETE' })
}

export async function listPaymentAttachments(name: string): Promise<TreasuryAttachment[]> {
  return clientGetList<TreasuryAttachment>({
    doctype: 'File',
    fields: ['name', 'file_name', 'file_url', 'is_private', 'creation'],
    filters: [['attached_to_doctype', '=', PAYMENT_DOCTYPE], ['attached_to_name', '=', name]],
    limit: 20,
    order: 'creation desc'
  }).catch(() => [])
}

export async function uploadPrivatePaymentReceipt(paymentName: string, file: File): Promise<TreasuryAttachment> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('حجم فایل پیوست نباید بیشتر از ۵ مگابایت باشد.')
  }
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
  if (!allowed.includes(file.type)) {
    throw new Error('فقط فایل‌های تصویر (PNG, JPG, WebP) یا PDF مجاز هستند.')
  }
  await ensureCsrfToken()
  const formData = new FormData()
  formData.append('file', file)
  formData.append('is_private', '1')
  formData.append('doctype', PAYMENT_DOCTYPE)
  formData.append('docname', paymentName)
  const response = await fetch('/api/method/upload_file', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData
  })
  if (!response.ok) throw new Error('بارگذاری رسید پیوست انجام نشد.')
  const data = await response.json() as { message?: TreasuryAttachment }
  if (!data?.message?.name) throw new Error('پاسخ بارگذاری رسید قابل‌تأیید نیست.')
  return data.message
}

// ---------- Banks, Bank Accounts & Cash Funds ----------

export async function saveBank(input: { name: string; website?: string; swift_number?: string }, existingName?: string): Promise<TreasuryBank> {
  const bankName = input.name.trim()
  if (!bankName) throw new Error('نام بانک را وارد کنید.')
  const body = {
    bank_name: bankName,
    website: input.website?.trim() || null,
    swift_number: input.swift_number?.trim() || null
  }
  const res = await frappeRequest<{ data: TreasuryBank }>(
    existingName ? resource(BANK_DOCTYPE, existingName) : resource(BANK_DOCTYPE),
    { method: existingName ? 'PUT' : 'POST', body }
  )
  if (!res?.data?.name) throw new Error('ذخیرهٔ بانک انجام نشد.')
  return res.data
}

export async function createLiquidGlAccount(input: {
  account_name: string
  account_type: 'Bank' | 'Cash'
  parent_account: string
  company: string
  currency?: string
}): Promise<LiquidAccount> {
  const title = input.account_name.trim()
  if (!title) throw new Error('نام حساب را وارد کنید.')
  if (!input.parent_account) throw new Error('گروه حساب والد در سیستم یافت نشد.')
  const body = {
    account_name: title,
    account_type: input.account_type,
    parent_account: input.parent_account,
    company: input.company,
    account_currency: input.currency || 'IRR',
    is_group: 0
  }
  const res = await frappeRequest<{ data: Omit<LiquidAccount, 'balance_rial'> }>(resource(ACCOUNT_DOCTYPE), {
    method: 'POST',
    body
  })
  if (!res?.data?.name) throw new Error('ایجاد حساب حسابداری انجام نشد.')
  return { ...res.data, balance_rial: '0' }
}

export async function saveBankAccount(input: {
  account_name: string
  bank: string
  account: string
  company: string
  account_type?: string
  bank_account_no?: string
  iban?: string
  branch_code?: string
  is_default?: boolean
  disabled?: boolean
}, existingName?: string): Promise<TreasuryBankAccount> {
  if (!input.account_name.trim()) throw new Error('نام نمایشی حساب را وارد کنید.')
  if (!input.bank.trim()) throw new Error('بانک را انتخاب کنید.')
  if (!input.account.trim()) throw new Error('حساب حسابداری مرتبط را انتخاب کنید.')
  const body = {
    account_name: input.account_name.trim(),
    bank: input.bank.trim(),
    account: input.account.trim(),
    company: input.company,
    account_type: input.account_type?.trim() || null,
    // Keep account numbers and IBANs strictly as strings so leading zeros are preserved.
    bank_account_no: input.bank_account_no?.trim() || null,
    iban: input.iban?.trim() || null,
    branch_code: input.branch_code?.trim() || null,
    is_company_account: 1,
    is_default: input.is_default ? 1 : 0,
    disabled: input.disabled ? 1 : 0
  }
  const res = await frappeRequest<{ data: Omit<TreasuryBankAccount, 'balance_rial'> }>(
    existingName ? resource(BANK_ACCOUNT_DOCTYPE, existingName) : resource(BANK_ACCOUNT_DOCTYPE),
    { method: existingName ? 'PUT' : 'POST', body }
  )
  if (!res?.data?.name) throw new Error('ذخیرهٔ حساب بانکی انجام نشد.')
  return { ...res.data, balance_rial: null }
}

export async function updateAccountDisabled(accountName: string, disabled: boolean): Promise<void> {
  await frappeRequest(resource(ACCOUNT_DOCTYPE, accountName), {
    method: 'PUT',
    body: { disabled: disabled ? 1 : 0 }
  })
}

export async function updateAccountDisplayName(accountName: string, accountTitle: string): Promise<void> {
  const clean = accountTitle.trim()
  if (!clean) throw new Error('نام نمایشی حساب نمی‌تواند خالی باشد.')
  await frappeRequest(resource(ACCOUNT_DOCTYPE, accountName), {
    method: 'PUT',
    body: { account_name: clean }
  })
}

export async function listAccountLedger(options: {
  account: string
  company: string
  dateFrom?: string
  dateTo?: string
  search?: string
  page?: number
  limit?: number
}): Promise<{ rows: LedgerEntryRow[]; hasNext: boolean }> {
  const limit = options.limit ?? TREASURY_PAGE_SIZE
  const page = Math.max(1, options.page ?? 1)
  const filters: Filter[] = [
    ['company', '=', options.company],
    ['account', '=', options.account],
    ['is_cancelled', '=', 0]
  ]
  if (options.dateFrom) filters.push(['posting_date', '>=', options.dateFrom])
  if (options.dateTo) filters.push(['posting_date', '<=', options.dateTo])
  const q = escapeLike(options.search ?? '')
  const orFilters: Filter[] = q ? [
    ['voucher_no', 'like', `%${q}%`],
    ['remarks', 'like', `%${q}%`],
    ['party', 'like', `%${q}%`]
  ] : []
  const rows = await clientGetList<LedgerEntryRow>({
    doctype: 'GL Entry',
    fields: ['name', 'posting_date', 'account', 'voucher_type', 'voucher_no', 'party_type', 'party', 'debit', 'credit', 'remarks', 'against'],
    filters,
    orFilters,
    start: (page - 1) * limit,
    limit: limit + 1,
    order: 'posting_date desc, creation desc'
  })
  return { rows: rows.slice(0, limit), hasNext: rows.length > limit }
}

// ---------- Receivables, Payables & Due Dates ----------

export async function runPartySummaryReport(
  reportName: 'Accounts Receivable Summary' | 'Accounts Payable Summary',
  company: string,
  reportDate = todayIso()
): Promise<PartySummaryRow[]> {
  const response = await frappeRequest<{ message?: { result?: Record<string, unknown>[] } }>(
    '/api/method/frappe.desk.query_report.run',
    {
      method: 'POST',
      body: {
        report_name: reportName,
        filters: JSON.stringify({ company, report_date: reportDate })
      }
    }
  )
  const raw = response.message?.result ?? []
  const out: PartySummaryRow[] = []
  for (const row of raw) {
    if (!row || Array.isArray(row) || !row.party) continue
    out.push({
      party_type: reportName.includes('Receivable') ? 'Customer' : 'Supplier',
      party: String(row.party),
      party_name: String(row.customer_name ?? row.supplier_name ?? row.party),
      invoiced: Number(row.invoiced ?? 0),
      paid: Number(row.paid ?? 0),
      credit_note: Number(row.credit_note ?? 0),
      advance: Number(row.advance ?? 0),
      outstanding: Number(row.outstanding ?? 0),
      total_due: Number(row.total_due ?? 0),
      currency: String(row.currency ?? 'IRR'),
      overdue_amount: Number(row.range1 ?? 0) + Number(row.range2 ?? 0) + Number(row.range3 ?? 0) + Number(row.range4 ?? 0) + Number(row.range5 ?? 0),
      open_invoices: 0,
      nearest_due_date: null
    })
  }
  return out
}

export async function listDueDates(company: string): Promise<DueDateEntry[]> {
  const today = todayIso()
  const [sinv, pinv] = await Promise.all([
    clientGetList<{ name: string; customer: string; customer_name: string; posting_date: string; due_date: string; outstanding_amount: number | string; currency: string }>({
      doctype: 'Sales Invoice',
      fields: ['name', 'customer', 'customer_name', 'posting_date', 'due_date', 'outstanding_amount', 'currency'],
      filters: [['company', '=', company], ['docstatus', '=', 1], ['outstanding_amount', '>', 0]],
      limit: 100,
      order: 'due_date asc'
    }).catch(() => []),
    clientGetList<{ name: string; supplier: string; supplier_name: string; posting_date: string; due_date: string; outstanding_amount: number | string; currency: string }>({
      doctype: 'Purchase Invoice',
      fields: ['name', 'supplier', 'supplier_name', 'posting_date', 'due_date', 'outstanding_amount', 'currency'],
      filters: [['company', '=', company], ['docstatus', '=', 1], ['outstanding_amount', '>', 0]],
      limit: 100,
      order: 'due_date asc'
    }).catch(() => [])
  ])
  const entries: DueDateEntry[] = [
    ...sinv.map(r => ({
      voucher_type: 'Sales Invoice' as const,
      voucher_no: r.name,
      party: r.customer,
      party_name: r.customer_name || r.customer,
      posting_date: r.posting_date,
      due_date: r.due_date || r.posting_date,
      outstanding_amount: r.outstanding_amount,
      currency: r.currency || 'IRR',
      is_overdue: (r.due_date || r.posting_date) < today
    })),
    ...pinv.map(r => ({
      voucher_type: 'Purchase Invoice' as const,
      voucher_no: r.name,
      party: r.supplier,
      party_name: r.supplier_name || r.supplier,
      posting_date: r.posting_date,
      due_date: r.due_date || r.posting_date,
      outstanding_amount: r.outstanding_amount,
      currency: r.currency || 'IRR',
      is_overdue: (r.due_date || r.posting_date) < today
    }))
  ]
  entries.sort((a, b) => a.due_date.localeCompare(b.due_date))
  return entries
}

export function filterDueDatesByBucket(entries: DueDateEntry[], bucket: DueDateBucket, today = todayIso()): DueDateEntry[] {
  if (bucket === 'all') return entries
  const dToday = new Date(`${today}T00:00:00Z`)
  const addDays = (n: number) => {
    const d = new Date(dToday)
    d.setUTCDate(d.getUTCDate() + n)
    return d.toISOString().slice(0, 10)
  }
  const tomorrow = addDays(1)
  const weekEnd = addDays(7)
  const monthEnd = addDays(30)
  return entries.filter(e => {
    if (bucket === 'overdue') return e.due_date < today
    if (bucket === 'today') return e.due_date === today
    if (bucket === 'tomorrow') return e.due_date === tomorrow
    if (bucket === 'week') return e.due_date >= today && e.due_date <= weekEnd
    if (bucket === 'month') return e.due_date >= today && e.due_date <= monthEnd
    return true
  })
}

// ---------- Cheques (Read-only native ERPNext Cheque-mode Payment Entries) ----------

export async function listChequeEntries(company: string): Promise<PaymentListRow[]> {
  return clientGetList<PaymentListRow>({
    doctype: PAYMENT_DOCTYPE,
    fields: [
      'name', 'modified', 'docstatus', 'payment_type', 'party_type', 'party', 'party_name',
      'posting_date', 'mode_of_payment', 'paid_from', 'paid_to', 'paid_amount', 'received_amount',
      'reference_no', 'reference_date', 'clearance_date', 'status', 'bank_account'
    ],
    filters: [['company', '=', company], ['mode_of_payment', 'like', '%Cheque%']],
    limit: 100,
    order: 'reference_date asc, posting_date desc'
  }).catch(() => [])
}

export interface BankTransactionRow {
  name: string
  date: string
  bank_account: string
  status: string
  deposit: number | string
  withdrawal: number | string
  unallocated_amount: number | string
  allocated_amount: number | string
  reference_number?: string | null
  description?: string | null
  currency?: string | null
  docstatus: 0 | 1 | 2
}

export interface LinkedReconVoucher {
  rank?: number
  doctype: string
  name: string
  posting_date: string
  reference_no?: string | null
  paid_amount: number | string
  party?: string | null
  party_name?: string | null
  currency?: string | null
}

// ---------- Bank Reconciliation Summary & Native In-Panel Actions ----------

export async function loadBankReconciliationSummary(company: string, bankGlAccounts: string[]): Promise<{
  bankTransactionCount: number
  unreconciledCount: number
  bankTransactions: BankTransactionRow[]
  unclearedPayments: PaymentListRow[]
}> {
  const [txRows, uncleared] = await Promise.all([
    clientGetList<BankTransactionRow>({
      doctype: 'Bank Transaction',
      fields: ['name', 'date', 'bank_account', 'status', 'deposit', 'withdrawal', 'unallocated_amount', 'allocated_amount', 'reference_number', 'description', 'currency', 'docstatus'],
      filters: [['company', '=', company]],
      limit: 100,
      order: 'date desc, creation desc'
    }).catch(() => []),
    bankGlAccounts.length
      ? clientGetList<PaymentListRow>({
        doctype: PAYMENT_DOCTYPE,
        fields: [
          'name', 'modified', 'docstatus', 'payment_type', 'party_type', 'party', 'party_name',
          'posting_date', 'mode_of_payment', 'paid_from', 'paid_to', 'paid_amount', 'received_amount',
          'reference_no', 'reference_date', 'clearance_date', 'status', 'bank_account'
        ],
        filters: [['company', '=', company], ['docstatus', '=', 1], ['clearance_date', 'is', 'not set']],
        orFilters: [['paid_from', 'in', bankGlAccounts], ['paid_to', 'in', bankGlAccounts]],
        limit: 100,
        order: 'posting_date desc'
      }).catch(() => [])
      : Promise.resolve([])
  ])
  return {
    bankTransactionCount: txRows.length,
    unreconciledCount: txRows.filter(t => t.docstatus === 1 && t.status !== 'Reconciled').length,
    bankTransactions: txRows,
    unclearedPayments: uncleared
  }
}

export async function createBankTransaction(input: {
  company: string
  bank_account: string
  date: string
  depositRial?: number
  withdrawalRial?: number
  reference_number?: string
  description?: string
}): Promise<BankTransactionRow> {
  if (!input.bank_account) throw new Error('حساب بانکی را انتخاب کنید.')
  const dep = Number(input.depositRial ?? 0)
  const wdr = Number(input.withdrawalRial ?? 0)
  if ((dep <= 0 && wdr <= 0) || (dep > 0 && wdr > 0)) {
    throw new Error('دقیقاً یکی از مبلغ‌های واریز یا برداشت را بزرگ‌تر از صفر وارد کنید.')
  }
  const created = await frappeRequest<{ data: BankTransactionRow }>(resource('Bank Transaction'), {
    method: 'POST',
    body: {
      company: input.company,
      bank_account: input.bank_account,
      date: input.date,
      deposit: dep > 0 ? dep : 0,
      withdrawal: wdr > 0 ? wdr : 0,
      reference_number: input.reference_number?.trim() || undefined,
      description: input.description?.trim() || undefined
    }
  })
  if (!created?.data?.name) throw new Error('ثبت تراکنش بانکی انجام نشد.')
  const submitted = await frappeRequest<{ message: BankTransactionRow }>('/api/method/frappe.client.submit', {
    method: 'POST',
    body: { doc: created.data }
  })
  return submitted?.message ?? created.data
}

export async function getReconMatchSuggestions(bankTransactionName: string): Promise<LinkedReconVoucher[]> {
  const res = await frappeRequest<{ message?: unknown[] }>(
    '/api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.get_linked_payments',
    {
      method: 'POST',
      body: {
        bank_transaction_name: bankTransactionName,
        document_types: JSON.stringify(['payment_entry', 'sales_invoice', 'purchase_invoice'])
      }
    }
  )
  const rows = Array.isArray(res.message) ? res.message : []
  return rows.map(row => {
    // ERPNext returns tuples/arrays: [rank, doctype, name, paid_amount, reference_no, reference_date, posting_date, currency, party_type, party, ...]
    if (Array.isArray(row)) {
      return {
        rank: Number(row[0] ?? 0),
        doctype: String(row[1] ?? ''),
        name: String(row[2] ?? ''),
        paid_amount: (row[3] as number | string) ?? 0,
        reference_no: row[4] ? String(row[4]) : null,
        posting_date: String(row[6] ?? row[5] ?? ''),
        currency: row[7] ? String(row[7]) : 'IRR',
        party: row[9] ? String(row[9]) : null
      }
    }
    const obj = row as Record<string, unknown>
    return {
      doctype: String(obj.doctype ?? obj.payment_doctype ?? ''),
      name: String(obj.name ?? obj.payment_name ?? ''),
      paid_amount: (obj.paid_amount as number | string) ?? 0,
      reference_no: obj.reference_no ? String(obj.reference_no) : null,
      posting_date: String(obj.posting_date ?? ''),
      currency: obj.currency ? String(obj.currency) : 'IRR',
      party: obj.party ? String(obj.party) : null
    }
  }).filter(v => Boolean(v.doctype && v.name))
}

export async function reconcileBankTransaction(bankTransactionName: string, vouchers: { payment_doctype: string; payment_name: string; amount: number }[]): Promise<void> {
  await frappeRequest(
    '/api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.reconcile_vouchers',
    {
      method: 'POST',
      body: {
        bank_transaction_name: bankTransactionName,
        vouchers: JSON.stringify(vouchers)
      }
    }
  )
}

// ---------- Settings Persistence (Server-side ERPNext only) ----------

export async function saveModeOfPaymentDefault(mopName: string, company: string, defaultAccount: string): Promise<void> {
  const existing = await frappeRequest<{ data: { accounts?: { company: string; default_account?: string }[] } }>(resource(MOP_DOCTYPE, mopName))
  const accounts = [...(existing.data?.accounts ?? [])]
  const idx = accounts.findIndex(a => a.company === company)
  if (idx >= 0) {
    if (defaultAccount) accounts[idx] = { ...accounts[idx]!, default_account: defaultAccount }
    else accounts.splice(idx, 1)
  } else if (defaultAccount) {
    accounts.push({ company, default_account: defaultAccount })
  }
  await frappeRequest(resource(MOP_DOCTYPE, mopName), {
    method: 'PUT',
    body: { accounts }
  })
}

export async function createModeOfPayment(name: string, type: 'Bank' | 'Cash' | 'General', company: string, defaultAccount?: string): Promise<void> {
  const clean = name.trim()
  if (!clean) throw new Error('نام روش دریافت/پرداخت را وارد کنید.')
  await frappeRequest(resource(MOP_DOCTYPE), {
    method: 'POST',
    body: {
      mode_of_payment: clean,
      type,
      enabled: 1,
      accounts: defaultAccount ? [{ company, default_account: defaultAccount }] : []
    }
  })
}

export async function saveCompanyTreasuryDefaults(company: string, patch: { default_bank_account?: string; default_cash_account?: string }): Promise<void> {
  await frappeRequest(resource('Company', company), {
    method: 'PUT',
    body: {
      default_bank_account: patch.default_bank_account || null,
      default_cash_account: patch.default_cash_account || null
    }
  })
}

// ---------- Linked Lists for Parties ----------

export async function listPartyPayments(partyType: TreasuryPartyType, party: string, limit = 8): Promise<PaymentListRow[]> {
  return clientGetList<PaymentListRow>({
    doctype: PAYMENT_DOCTYPE,
    fields: [
      'name', 'modified', 'docstatus', 'payment_type', 'party_type', 'party', 'party_name',
      'posting_date', 'mode_of_payment', 'paid_from', 'paid_to', 'paid_amount', 'received_amount',
      'reference_no', 'reference_date', 'clearance_date', 'unallocated_amount', 'status'
    ],
    filters: [['party_type', '=', partyType], ['party', '=', party]],
    limit,
    order: 'posting_date desc, modified desc'
  }).catch(() => [])
}

export async function listCustomersAndSuppliers(partyType: TreasuryPartyType): Promise<{ name: string; label: string }[]> {
  const field = partyType === 'Customer' ? 'customer_name' : 'supplier_name'
  const rows = await clientGetList<Record<string, string>>({
    doctype: partyType,
    fields: ['name', field],
    filters: [['disabled', '=', 0]],
    limit: 200,
    order: `${field} asc`
  })
  return rows.map(r => ({ name: r.name!, label: r[field] || r.name! }))
}

// ---------- Labels & Error Messages ----------

export function paymentTypeLabel(type: PaymentType | string): string {
  if (type === 'Receive') return 'دریافت وجه'
  if (type === 'Pay') return 'پرداخت وجه'
  if (type === 'Internal Transfer') return 'انتقال داخلی'
  return type
}

export function paymentTypeColor(type: PaymentType | string): 'success' | 'error' | 'info' | 'neutral' {
  if (type === 'Receive') return 'success'
  if (type === 'Pay') return 'error'
  if (type === 'Internal Transfer') return 'info'
  return 'neutral'
}

export function paymentDocStatusLabel(docstatus: 0 | 1 | 2): string {
  if (docstatus === 0) return 'پیش‌نویس'
  if (docstatus === 2) return 'لغوشده'
  return 'ثبت‌شده'
}

export function paymentDocStatusColor(docstatus: 0 | 1 | 2): 'neutral' | 'primary' | 'error' {
  if (docstatus === 0) return 'neutral'
  if (docstatus === 2) return 'error'
  return 'primary'
}

export function paymentAmountForDisplay(row: Pick<PaymentListRow, 'payment_type' | 'paid_amount' | 'received_amount'>): number | string {
  return row.payment_type === 'Receive' ? row.received_amount : row.paid_amount
}

export function treasuryError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return error instanceof Error && error.message ? error.message : fallback
  if (error.excType === 'TimestampMismatchError') return 'این سند هم‌زمان تغییر کرده است. صفحه را بازخوانی کنید و دوباره تلاش کنید.'
  if (error.excType === 'LinkExistsError') return 'این رکورد دارای گردش یا اسناد مرتبط است و قابل حذف نیست؛ در صورت نیاز آن را غیرفعال کنید.'
  if (error.excType === 'DuplicateEntryError') return 'این رکورد قبلاً با همین نام یا شناسه ثبت شده است.'
  if (error.kind === 'permission') return 'مجوز انجام این عملیات خزانه‌داری را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') return 'ارتباط با ERPNext برقرار نشد. پیش از ثبت دوباره، وضعیت سند را بررسی کنید.'
  if (error.status === 404) return 'سند یا حساب موردنظر پیدا نشد.'
  if (error.kind === 'validation' || error.excType === 'ValidationError') {
    return error.userMessage || 'اطلاعات در ERPNext تأیید نشد؛ حساب‌ها، مبلغ، تاریخ و سال مالی را بررسی کنید.'
  }
  return error.userMessage || fallback
}

export function formatDueSummaryText(count: number): string {
  return `${toPersianDigits(count)} مورد`
}
