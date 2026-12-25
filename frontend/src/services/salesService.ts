import { FrappeApiError, frappeRequest } from './frappeClient.ts'
import { requiredSerialCount } from './inventoryService.ts'
import { formatCurrencyAmount, todayIso } from './itemService.ts'
import { convertIranianAmount, formatIranianAmount, parseLocalizedNumber, toPersianDigits } from '../utils/localization.ts'
import { parseSerialInput, serialInputIssues, serialPayloadText } from '../utils/serialInput.ts'

export const SALES_DOCTYPE = 'Sales Invoice' as const
export const SALES_PAGE_SIZE = 20

export type SalesPermission = 'read' | 'create' | 'write' | 'delete' | 'submit' | 'cancel'
export type SalesDocStatusFilter = 'all' | 'draft' | 'submitted' | 'return' | 'cancelled'
export type SalesSettlementFilter = 'all' | 'unpaid' | 'partly_paid' | 'paid' | 'overdue'
export type SalesDiscountMode = 'percent' | 'amount'
export type SalesApplyDiscountOn = 'Net Total' | 'Grand Total'

export const SALES_DOC_STATUSES = [
  { value: 'all', label: 'همه' },
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'submitted', label: 'ثبت‌شده' },
  { value: 'return', label: 'برگشت از فروش' },
  { value: 'cancelled', label: 'لغوشده' }
] as const

export const SALES_SETTLEMENT_STATUSES = [
  { value: 'all', label: 'همه' },
  { value: 'unpaid', label: 'تسویه‌نشده' },
  { value: 'partly_paid', label: 'تسویه جزئی' },
  { value: 'paid', label: 'تسویه‌شده' },
  { value: 'overdue', label: 'سررسید گذشته' }
] as const

export type BadgeColor = 'success' | 'primary' | 'neutral' | 'warning' | 'error' | 'info'

export function salesDocStatusLabel(doc: { docstatus: 0 | 1 | 2; is_return?: 0 | 1 }): string {
  if (doc.docstatus === 0) return doc.is_return ? 'پیش‌نویس برگشت' : 'پیش‌نویس'
  if (doc.docstatus === 2) return doc.is_return ? 'برگشت لغوشده' : 'لغوشده'
  return doc.is_return ? 'برگشت از فروش' : 'ثبت‌شده'
}

export function salesDocStatusColor(doc: { docstatus: 0 | 1 | 2; is_return?: 0 | 1 }): BadgeColor {
  if (doc.docstatus === 0) return 'neutral'
  if (doc.docstatus === 2) return 'error'
  return doc.is_return ? 'warning' : 'primary'
}

export interface SalesSettlementInfo {
  key: 'na' | 'return' | 'credit_issued' | 'paid' | 'partly_paid' | 'overdue' | 'unpaid' | 'other'
  label: string
  color: BadgeColor
}

/** Separates payment settlement state from document lifecycle status using real ERPNext fields. */
export function salesSettlementInfo(doc: {
  docstatus: 0 | 1 | 2
  is_return?: 0 | 1
  status?: string | null
  grand_total?: string | number | null
  outstanding_amount?: string | number | null
}): SalesSettlementInfo {
  if (doc.docstatus === 0 || doc.docstatus === 2) return { key: 'na', label: '—', color: 'neutral' }
  if (doc.is_return || doc.status === 'Return') return { key: 'return', label: 'برگشت از فروش', color: 'warning' }
  if (doc.status === 'Credit Note Issued') return { key: 'credit_issued', label: 'برگشت ثبت‌شده', color: 'warning' }
  if (doc.status === 'Overdue' || doc.status === 'Overdue and Discounted') {
    return { key: 'overdue', label: 'سررسید گذشته', color: 'error' }
  }
  if (doc.status === 'Paid') return { key: 'paid', label: 'تسویه‌شده', color: 'success' }
  if (doc.status === 'Partly Paid' || doc.status === 'Partly Paid and Discounted') {
    return { key: 'partly_paid', label: 'تسویه جزئی', color: 'info' }
  }
  if (doc.status === 'Unpaid' || doc.status === 'Unpaid and Discounted') {
    return { key: 'unpaid', label: 'تسویه‌نشده', color: 'warning' }
  }
  const grand = numberOrNull(doc.grand_total)
  const outstanding = numberOrNull(doc.outstanding_amount)
  if (grand !== null && outstanding !== null) {
    if (grand > 0 && outstanding <= 0) return { key: 'paid', label: 'تسویه‌شده', color: 'success' }
    if (outstanding > 0 && outstanding < grand) return { key: 'partly_paid', label: 'تسویه جزئی', color: 'info' }
    if (outstanding >= grand && grand > 0) return { key: 'unpaid', label: 'تسویه‌نشده', color: 'warning' }
  }
  return { key: 'other', label: doc.status || 'نامشخص', color: 'neutral' }
}

/** Real settled amount for submitted non-return invoices (ERPNext tracks Payment Entry settlements via outstanding_amount). */
export function salesSettledAmount(doc: {
  docstatus: 0 | 1 | 2
  is_return?: 0 | 1
  grand_total?: string | number | null
  outstanding_amount?: string | number | null
}): string | null {
  if (doc.docstatus !== 1 || doc.is_return) return null
  const grand = decimal(doc.grand_total)
  const outstanding = decimal(doc.outstanding_amount)
  if (grand === null || outstanding === null) return null
  const diff = subtractDecimals(grand, outstanding)
  return diff.startsWith('-') ? '0' : diff
}

export interface SalesItem {
  name?: string
  item_code: string
  item_name: string
  description?: string | null
  qty: string | number
  uom: string
  stock_uom?: string | null
  conversion_factor?: string | number | null
  price_list_rate?: string | number | null
  rate?: string | number | null
  discount_percentage?: string | number | null
  discount_amount?: string | number | null
  distributed_discount_amount?: string | number | null
  amount?: string | number | null
  net_amount?: string | number | null
  warehouse?: string | null
  income_account?: string | null
  expense_account?: string | null
  cost_center?: string | null
  item_tax_template?: string | null
  is_stock_item?: 0 | 1
  has_serial_no?: 0 | 1
  serial_no?: string | null
  serial_and_batch_bundle?: string | null
  use_serial_batch_fields?: 0 | 1
  actual_qty?: string | number | null
  sales_order?: string | null
  so_detail?: string | null
  delivery_note?: string | null
  dn_detail?: string | null
  sales_invoice_item?: string | null
}

export interface SalesTax {
  name?: string
  charge_type: string
  account_head: string
  description: string
  rate?: string | number | null
  tax_amount?: string | number | null
  total?: string | number | null
  included_in_print_rate?: 0 | 1
  cost_center?: string | null
}

export interface SalesDocument {
  name: string
  modified: string
  doctype?: typeof SALES_DOCTYPE
  docstatus: 0 | 1 | 2
  status?: string | null
  is_return?: 0 | 1
  return_against?: string | null
  customer: string
  customer_name?: string | null
  tax_id?: string | null
  company: string
  company_tax_id?: string | null
  company_address?: string | null
  company_address_display?: string | null
  currency: string
  conversion_rate?: string | number | null
  selling_price_list?: string | null
  price_list_currency?: string | null
  plc_conversion_rate?: string | number | null
  set_warehouse?: string | null
  posting_date?: string | null
  due_date?: string | null
  contact_person?: string | null
  contact_display?: string | null
  contact_mobile?: string | null
  contact_email?: string | null
  customer_address?: string | null
  address_display?: string | null
  po_no?: string | null
  remarks?: string | null
  update_stock?: 0 | 1
  debit_to?: string | null
  taxes_and_charges?: string | null
  apply_discount_on?: SalesApplyDiscountOn | string | null
  additional_discount_percentage?: string | number | null
  discount_amount?: string | number | null
  items: SalesItem[]
  taxes?: SalesTax[]
  total?: string | number | null
  net_total?: string | number | null
  total_taxes_and_charges?: string | number | null
  grand_total?: string | number | null
  base_grand_total?: string | number | null
  rounded_total?: string | number | null
  paid_amount?: string | number | null
  outstanding_amount?: string | number | null
}

export interface SalesListRow {
  name: string
  modified: string
  docstatus: 0 | 1 | 2
  is_return?: 0 | 1
  status?: string | null
  customer: string
  customer_name?: string | null
  company: string
  currency: string
  grand_total?: string | number | null
  outstanding_amount?: string | number | null
  posting_date?: string | null
  due_date?: string | null
}

export interface SalesItemChoice {
  name: string
  item_name: string
  item_group?: string | null
  stock_uom: string
  is_stock_item: 0 | 1
  has_serial_no?: 0 | 1
  uoms?: { uom: string; conversion_factor: string | number }[]
}

export interface SalesCustomerChoice {
  name: string
  customer_name: string
  customer_type?: string | null
  tax_id?: string | null
  default_currency?: string | null
  default_price_list?: string | null
}

export interface SalesContactChoice {
  name: string
  full_name: string
  mobile_no?: string | null
  email_id?: string | null
  is_primary_contact?: 0 | 1
}

export interface SalesAddressChoice {
  name: string
  address_title?: string | null
  address_line1?: string | null
  city?: string | null
  state?: string | null
  is_primary_address?: 0 | 1
}

export interface SalesContext {
  company: string
  currency: string
  conversionRate: string
  sellingPriceList: string
  defaultWarehouse: string
  defaultReceivableAccount: string
  defaultIncomeAccount: string
  defaultExpenseAccount: string
  defaultCostCenter: string
  perpetualInventory: boolean
  customers: SalesCustomerChoice[]
  items: SalesItemChoice[]
  warehouses: string[]
  priceLists: string[]
  vatTemplate: string
  vatRate: number
  vatDescription: string
  unapprovedTemplates: { name: string; rate: number }[]
  fiscalYears: { name: string; year_start_date: string; year_end_date: string; disabled: 0 | 1 }[]
  warnings: string[]
  financialIssues: string[]
}

export function emptySalesContext(): SalesContext {
  return {
    company: '', currency: '', conversionRate: '', sellingPriceList: '', defaultWarehouse: '',
    defaultReceivableAccount: '', defaultIncomeAccount: '', defaultExpenseAccount: '', defaultCostCenter: '',
    perpetualInventory: true, customers: [], items: [], warehouses: [], priceLists: [],
    vatTemplate: '', vatRate: 0, vatDescription: '', unapprovedTemplates: [],
    fiscalYears: [], warnings: [], financialIssues: []
  }
}

export interface SalesItemForm {
  key: string
  name?: string
  item_code: string
  item_name: string
  description: string
  qty: string
  uom: string
  stock_uom: string
  conversion_factor: string
  price_list_rate_toman: string
  rate_toman: string
  discount_mode: SalesDiscountMode
  discount_percentage: string
  discount_amount_toman: string
  warehouse: string
  available_qty: number | null
  item_tax_template: string
  income_account: string
  expense_account: string
  cost_center: string
  is_stock_item: 0 | 1
  has_serial_no: 0 | 1
  serial_no: string
  server_amount?: string | number | null
  uom_options: { uom: string; conversion_factor: string | number }[]
  sales_order: string
  so_detail: string
  delivery_note: string
  dn_detail: string
}

export interface SalesForm {
  name: string
  modified: string
  customer: string
  company: string
  currency: string
  conversion_rate: string
  selling_price_list: string
  set_warehouse: string
  date: string
  due_date: string
  contact_person: string
  customer_address: string
  remarks: string
  debit_to: string
  taxes_and_charges: string
  apply_discount_on: SalesApplyDiscountOn
  discount_mode: SalesDiscountMode
  additional_discount_percentage: string
  discount_amount_toman: string
  is_return: 0 | 1
  return_against: string
  items: SalesItemForm[]
  taxes: SalesTax[]
}

export interface SalesReturnLineInput {
  item: SalesItem
  returnQty: string
  serialNo: string
  maxQty: number
}

export interface LinkedPaymentRow {
  name: string
  posting_date?: string | null
  allocated_amount: number
  mode_of_payment?: string | null
  reference_no?: string | null
}

export interface LinkedReturnRow {
  name: string
  docstatus: 0 | 1 | 2
  posting_date?: string | null
  grand_total?: number | string | null
  currency?: string | null
}

export interface LinkedStockRow {
  name: string
  item_code: string
  warehouse: string
  actual_qty: number | string
  qty_after_transaction: number | string
  stock_uom?: string | null
  posting_date?: string | null
  posting_time?: string | null
}

export interface AvailableSerialRow {
  name: string
  serial_no: string
  item_code: string
  warehouse?: string | null
  status?: string | null
}

type Filter =
  | [field: string, operator: string, value: string | number | string[] | null]
  | [doctype: string, field: string, operator: string, value: string | number | string[] | null]
const resource = (doctype: string, name?: string) =>
  `/api/resource/${encodeURIComponent(doctype)}${name ? '/' + encodeURIComponent(name) : ''}`

async function clientGetList<T>(options: {
  doctype: string
  fields: string[]
  filters?: Filter[]
  orFilters?: Filter[]
  parent?: string
  start?: number
  limit?: number
  order?: string
}): Promise<T[]> {
  const body: Record<string, unknown> = {
    doctype: options.doctype,
    fields: options.fields,
    filters: options.filters ?? [],
    limit_start: options.start ?? 0,
    limit_page_length: options.limit ?? 20,
    order_by: options.order ?? 'name asc'
  }
  if (options.orFilters?.length) body.or_filters = options.orFilters
  if (options.parent) body.parent = options.parent
  const response = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST', body
  })
  if (!Array.isArray(response?.message)) throw new Error('Invalid Frappe list response')
  return response.message
}

async function listAllClient<T>(
  doctype: string, fields: string[], filters?: Filter[], order = 'name asc', parent?: string
): Promise<T[]> {
  const rows: T[] = []
  for (let start = 0; ; start += 100) {
    const page = await clientGetList<T>({ doctype, fields, filters, start, limit: 100, order, parent })
    rows.push(...page)
    if (page.length < 100) return rows
  }
}

async function getDocument<T>(doctype: string, name: string) {
  const response = await frappeRequest<{ data: T }>(resource(doctype, name))
  return response.data
}

function escapeLike(value: string) {
  return value.trim().replace(/[\\%_]/g, '\\$&')
}

export async function hasSalesPermission(permission: SalesPermission, name = ''): Promise<boolean> {
  const query = new URLSearchParams({ doctype: SALES_DOCTYPE, docname: name, perm_type: permission })
  const result = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return result?.message?.has_permission === true || result?.message?.has_permission === 1
}

export function salesPrintUrl(name: string): string {
  return `/__frappe/printview?doctype=${encodeURIComponent(SALES_DOCTYPE)}&name=${encodeURIComponent(name)}&trigger_print=0`
}

// ---------- Exact decimal helpers ----------

const decimal = (value: unknown) => typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint'
  ? parseLocalizedNumber(value) : null
const numberOrNull = (value: unknown): number | null => {
  const d = decimal(value)
  if (d === null) return null
  const n = Number(d)
  return Number.isFinite(n) ? n : null
}

function decimalParts(value: string): [whole: string, fraction: string] {
  const negative = value.startsWith('-')
  const raw = negative ? value.slice(1) : value
  const [whole = '0', fraction = ''] = raw.split('.')
  return [negative ? `-${whole}` : whole, fraction]
}

function scaledBigInt(value: string, scale: number): bigint {
  const negative = value.startsWith('-')
  const [whole, fraction] = decimalParts(value)
  const absWhole = negative ? whole.slice(1) : whole
  const scaled = BigInt((absWhole || '0') + fraction.padEnd(scale, '0'))
  return negative ? -scaled : scaled
}

function formatScaled(total: bigint, scale: number): string {
  const negative = total < 0n
  const abs = negative ? -total : total
  const digits = abs.toString().padStart(scale + 1, '0')
  const body = scale
    ? (() => {
      const whole = digits.slice(0, -scale) || '0'
      const fraction = digits.slice(-scale).replace(/0+$/, '')
      return fraction ? `${whole}.${fraction}` : whole
    })()
    : digits
  return negative && body !== '0' ? `-${body}` : body
}

function addDecimals(a: string, b: string): string {
  const [, af] = decimalParts(a)
  const [, bf] = decimalParts(b)
  const scale = Math.max(af.length, bf.length)
  return formatScaled(scaledBigInt(a, scale) + scaledBigInt(b, scale), scale)
}

function subtractDecimals(a: string, b: string): string {
  const [, af] = decimalParts(a)
  const [, bf] = decimalParts(b)
  const scale = Math.max(af.length, bf.length)
  return formatScaled(scaledBigInt(a, scale) - scaledBigInt(b, scale), scale)
}

function multiplyDecimals(a: string, b: string): string {
  const [, af] = decimalParts(a)
  const [, bf] = decimalParts(b)
  const scale = af.length + bf.length
  return formatScaled(scaledBigInt(a, af.length) * scaledBigInt(b, bf.length), scale)
}

function divideByHundred(value: string): string {
  return multiplyDecimals(value, '0.01')
}

export const amountToToman = (value: unknown) => decimal(value) === null
  ? '' : convertIranianAmount(decimal(value)!, 'rial', 'toman') ?? ''

function documentRial(toman: string): string | null {
  const value = decimal(toman)
  if (value === null || value.startsWith('-')) return null
  return convertIranianAmount(value, 'toman', 'rial')
}

// ---------- Sales List ----------

export async function listSalesInvoices(options: {
  search: string
  customer: string
  docStatus: SalesDocStatusFilter
  settlement: SalesSettlementFilter
  dateFrom: string
  dateTo: string
  page: number
}): Promise<{ rows: SalesListRow[]; hasNext: boolean }> {
  const filters: Filter[] = []
  if (options.customer && options.customer !== 'all') filters.push(['customer', '=', options.customer])
  if (options.docStatus === 'draft') filters.push(['docstatus', '=', 0])
  else if (options.docStatus === 'submitted') {
    filters.push(['docstatus', '=', 1], ['is_return', '=', 0])
  } else if (options.docStatus === 'return') {
    filters.push(['is_return', '=', 1])
  } else if (options.docStatus === 'cancelled') filters.push(['docstatus', '=', 2])

  if (options.settlement === 'unpaid') filters.push(['docstatus', '=', 1], ['status', 'in', ['Unpaid', 'Unpaid and Discounted']])
  else if (options.settlement === 'partly_paid') filters.push(['docstatus', '=', 1], ['status', 'in', ['Partly Paid', 'Partly Paid and Discounted']])
  else if (options.settlement === 'paid') filters.push(['docstatus', '=', 1], ['status', '=', 'Paid'])
  else if (options.settlement === 'overdue') filters.push(['docstatus', '=', 1], ['status', 'in', ['Overdue', 'Overdue and Discounted']])

  if (options.dateFrom) filters.push(['posting_date', '>=', options.dateFrom])
  if (options.dateTo) filters.push(['posting_date', '<=', options.dateTo])

  const fields = [
    'name', 'modified', 'docstatus', 'is_return', 'status', 'customer', 'customer_name',
    'company', 'currency', 'grand_total', 'outstanding_amount', 'posting_date', 'due_date'
  ]
  const search = escapeLike(options.search)
  const orFilters: Filter[] = search ? [
    ['name', 'like', `%${search}%`],
    ['customer', 'like', `%${search}%`],
    ['customer_name', 'like', `%${search}%`]
  ] : []
  const rows = await clientGetList<SalesListRow>({
    doctype: SALES_DOCTYPE, fields, filters, orFilters,
    start: (options.page - 1) * SALES_PAGE_SIZE,
    limit: SALES_PAGE_SIZE + 1,
    order: 'posting_date desc, modified desc, name asc'
  })
  return { rows: rows.slice(0, SALES_PAGE_SIZE), hasNext: rows.length > SALES_PAGE_SIZE }
}

export const listSalesCustomers = () => listAllClient<SalesCustomerChoice>(
  'Customer', ['name', 'customer_name', 'customer_type', 'tax_id', 'default_currency', 'default_price_list'],
  [['disabled', '=', 0]], 'customer_name asc'
)

// ---------- Tax Template helpers ----------

const isVatRow = (row: SalesTax) =>
  row.charge_type !== 'Actual'
  && /ارزش[\s\u200c]*افزوده|\bvat\b/i.test(`${row.description ?? ''} ${row.account_head ?? ''}`)

const isApprovedSalesVat = (row: SalesTax) =>
  isVatRow(row) && Boolean(row.account_head) && Number(row.rate) === 10
  && !row.included_in_print_rate && row.charge_type === 'On Net Total'

export async function loadSalesTaxes(template: string): Promise<SalesTax[]> {
  if (!template) return []
  const response = await frappeRequest<{ message: SalesTax[] }>(
    '/api/method/erpnext.controllers.accounts_controller.get_taxes_and_charges', {
      method: 'POST', body: { master_doctype: 'Sales Taxes and Charges Template', master_name: template }
    }
  )
  if (!Array.isArray(response?.message)) throw new Error('ردیف‌های مالیات فروش از ERPNext دریافت نشد.')
  return response.message
}

export async function loadSalesContext(documentCompany = ''): Promise<SalesContext> {
  const context = emptySalesContext()
  const defaults = await getDocument<{ default_company?: string; default_currency?: string }>('Global Defaults', 'Global Defaults')
    .catch(() => null)
  context.company = documentCompany || defaults?.default_company?.trim() || ''
  if (!context.company) {
    const companies = await clientGetList<{ name: string }>({
      doctype: 'Company', fields: ['name'], start: 0, limit: 2, order: 'name asc'
    }).catch(() => [])
    if (companies.length === 1) context.company = companies[0]!.name
  }
  if (!context.company) {
    context.financialIssues.push('شرکت پیش‌فرض در Global Defaults مشخص نیست.')
    context.warnings.push('برای ثبت فروش جدید، شرکت پیش‌فرض لازم است.')
    return context
  }
  const [company, selling, stock, customers, items, warehouses, priceLists, taxTemplates, fiscalYears] = await Promise.allSettled([
    getDocument<{
      default_currency?: string; default_receivable_account?: string; default_income_account?: string
      default_expense_account?: string; cost_center?: string; enable_perpetual_inventory?: 0 | 1
    }>('Company', context.company),
    getDocument<{ selling_price_list?: string }>('Selling Settings', 'Selling Settings'),
    getDocument<{ default_warehouse?: string }>('Stock Settings', 'Stock Settings'),
    listSalesCustomers(),
    listAllClient<SalesItemChoice>('Item', ['name', 'item_name', 'item_group', 'stock_uom', 'is_stock_item', 'has_serial_no'],
      [['disabled', '=', 0], ['is_sales_item', '=', 1]], 'item_name asc'),
    listAllClient<{ name: string }>('Warehouse', ['name'],
      [['company', '=', context.company], ['is_group', '=', 0], ['disabled', '=', 0]]),
    listAllClient<{ name: string; currency: string }>('Price List', ['name', 'currency'],
      [['enabled', '=', 1], ['selling', '=', 1]]),
    listAllClient<{ name: string }>('Sales Taxes and Charges Template', ['name'],
      [['company', '=', context.company], ['disabled', '=', 0]]),
    listAllClient<{ name: string; year_start_date: string; year_end_date: string; disabled: 0 | 1 }>(
      'Fiscal Year', ['name', 'year_start_date', 'year_end_date', 'disabled'], [['disabled', '=', 0]]
    )
  ])
  if (company.status === 'fulfilled') {
    context.currency = company.value.default_currency?.trim() ?? ''
    context.defaultReceivableAccount = company.value.default_receivable_account?.trim() ?? ''
    context.defaultIncomeAccount = company.value.default_income_account?.trim() ?? ''
    context.defaultExpenseAccount = company.value.default_expense_account?.trim() ?? ''
    context.defaultCostCenter = company.value.cost_center?.trim() ?? ''
    context.perpetualInventory = Boolean(company.value.enable_perpetual_inventory)
  } else context.financialIssues.push('تنظیمات حساب‌های شرکت بارگیری نشد.')
  if (selling.status === 'fulfilled') context.sellingPriceList = selling.value.selling_price_list?.trim() ?? ''
  else context.warnings.push('فهرست قیمت پیش‌فرض فروش بارگیری نشد.')
  if (stock.status === 'fulfilled') context.defaultWarehouse = stock.value.default_warehouse?.trim() ?? ''
  if (customers.status === 'fulfilled') context.customers = customers.value
  else context.warnings.push('فهرست مشتریان بارگیری نشد.')
  if (items.status === 'fulfilled') context.items = items.value
  else context.warnings.push('فهرست اقلام قابل فروش بارگیری نشد.')
  if (warehouses.status === 'fulfilled') context.warehouses = warehouses.value.map(row => row.name)
  else context.warnings.push('فهرست انبارها بارگیری نشد.')
  if (!context.warehouses.includes(context.defaultWarehouse)) context.defaultWarehouse = ''
  if (priceLists.status === 'fulfilled') context.priceLists = priceLists.value.filter(row => row.currency === context.currency).map(row => row.name)
  else context.warnings.push('فهرست‌های قیمت فروش بارگیری نشد.')
  if (taxTemplates.status === 'fulfilled') {
    const definitions = await Promise.all(taxTemplates.value.map(async ({ name }) => ({
      name, rows: await loadSalesTaxes(name).catch(() => null)
    })))
    const approved = definitions.find(({ rows }) => rows?.length === 1 && isApprovedSalesVat(rows[0]!))
    if (approved) {
      const row = approved.rows![0]!
      context.vatTemplate = approved.name
      context.vatRate = Number(row.rate)
      context.vatDescription = row.description?.trim() || approved.name
    }
    for (const def of definitions) {
      if (def.name === approved?.name) continue
      const row = def.rows?.[0]
      if (row && isVatRow(row)) context.unapprovedTemplates.push({ name: def.name, rate: Number(row.rate ?? 0) })
    }
  } else context.warnings.push('الگوهای مالیات فروش بارگیری نشدند.')
  if (!context.vatTemplate) {
    const historical = context.unapprovedTemplates.length
      ? ` (الگوهای غیرتأییدشدهٔ موجود: ${context.unapprovedTemplates.map(t => `${t.name} با نرخ ${toPersianDigits(t.rate)}٪`).join('، ')})`
      : ''
    context.warnings.push(`الگوی تأییدشدهٔ ارزش افزودهٔ فروش (یک ردیف ۱۰٪ بر مبنای مبلغ خالص) در ERPNext فعال نیست${historical}. تا تعریف و تأیید الگو، فاکتور مشمول ارزش افزوده قابل ثبت نهایی نیست.`)
  }
  if (fiscalYears.status === 'fulfilled') context.fiscalYears = fiscalYears.value
  else context.financialIssues.push('سال‌های مالی فعال بارگیری نشدند.')
  if (!context.currency) context.financialIssues.push('ارز پیش‌فرض شرکت مشخص نیست.')
  else {
    context.conversionRate = '1'
    if (context.currency !== 'IRR') context.financialIssues.push('ارز پیش‌فرض شرکت باید ریال (IRR) باشد.')
  }
  if (!context.defaultReceivableAccount) context.financialIssues.push('حساب دریافتنی پیش‌فرض شرکت مشخص نیست.')
  if (!context.defaultIncomeAccount) context.financialIssues.push('حساب درآمد پیش‌فرض شرکت مشخص نیست.')
  if (context.perpetualInventory && !context.defaultExpenseAccount) {
    context.financialIssues.push('حساب بهای تمام‌شده / هزینهٔ پیش‌فرض شرکت مشخص نیست.')
  }
  if (!context.defaultCostCenter) context.financialIssues.push('مرکز هزینهٔ پیش‌فرض شرکت مشخص نیست.')
  return context
}

// ---------- Customer Contacts & Addresses ----------

export async function loadCustomerContactsAndAddresses(customer: string): Promise<{
  contacts: SalesContactChoice[]
  addresses: SalesAddressChoice[]
}> {
  if (!customer) return { contacts: [], addresses: [] }
  const [contacts, addresses] = await Promise.all([
    clientGetList<SalesContactChoice>({
      doctype: 'Contact',
      fields: ['name', 'full_name', 'mobile_no', 'email_id', 'is_primary_contact'],
      filters: [['Dynamic Link', 'link_doctype', '=', 'Customer'], ['Dynamic Link', 'link_name', '=', customer]],
      limit: 50, order: 'is_primary_contact desc, modified desc'
    }).catch(() => [] as SalesContactChoice[]),
    clientGetList<SalesAddressChoice>({
      doctype: 'Address',
      fields: ['name', 'address_title', 'address_line1', 'city', 'state', 'is_primary_address'],
      filters: [['Dynamic Link', 'link_doctype', '=', 'Customer'], ['Dynamic Link', 'link_name', '=', customer]],
      limit: 50, order: 'is_primary_address desc, modified desc'
    }).catch(() => [] as SalesAddressChoice[])
  ])
  return { contacts, addresses }
}

// ---------- Form state & math ----------

let itemSequence = 0
const nextItemKey = () => `sales-item-${++itemSequence}`

export function emptySalesItem(defaults: Partial<SalesItemForm> = {}): SalesItemForm {
  return {
    key: nextItemKey(), item_code: '', item_name: '', description: '', qty: '1', uom: '', stock_uom: '',
    conversion_factor: '1', price_list_rate_toman: '', rate_toman: '',
    discount_mode: 'percent', discount_percentage: '0', discount_amount_toman: '0',
    warehouse: '', available_qty: null, item_tax_template: '', income_account: '', expense_account: '',
    cost_center: '', is_stock_item: 0, has_serial_no: 0, serial_no: '', uom_options: [],
    sales_order: '', so_detail: '', delivery_note: '', dn_detail: '', ...defaults
  }
}

export function newSalesForm(context: SalesContext): SalesForm {
  return {
    name: '', modified: '', customer: '', company: context.company, currency: context.currency,
    conversion_rate: context.conversionRate, selling_price_list: context.sellingPriceList,
    set_warehouse: context.defaultWarehouse, date: todayIso(), due_date: todayIso(),
    contact_person: '', customer_address: '', remarks: '',
    debit_to: context.defaultReceivableAccount, taxes_and_charges: '',
    apply_discount_on: 'Net Total', discount_mode: 'amount',
    additional_discount_percentage: '0', discount_amount_toman: '0',
    is_return: 0, return_against: '',
    items: [emptySalesItem({
      income_account: context.defaultIncomeAccount,
      expense_account: context.defaultExpenseAccount,
      cost_center: context.defaultCostCenter
    })],
    taxes: []
  }
}

export function toSalesForm(document: SalesDocument): SalesForm {
  const additionalPct = decimal(document.additional_discount_percentage) ?? '0'
  const additionalAmt = decimal(document.discount_amount) ?? '0'
  const invDiscountMode: SalesDiscountMode = Number(additionalPct) > 0 ? 'percent' : 'amount'
  return {
    name: document.name, modified: document.modified, customer: document.customer,
    company: document.company, currency: document.currency,
    conversion_rate: decimal(document.conversion_rate) ?? '1',
    selling_price_list: document.selling_price_list ?? '',
    set_warehouse: document.set_warehouse ?? '',
    date: document.posting_date ?? '', due_date: document.due_date ?? '',
    contact_person: document.contact_person ?? '',
    customer_address: document.customer_address ?? '',
    remarks: document.remarks ?? '',
    debit_to: document.debit_to ?? '',
    taxes_and_charges: document.taxes_and_charges ?? '',
    apply_discount_on: document.apply_discount_on === 'Grand Total' ? 'Grand Total' : 'Net Total',
    discount_mode: invDiscountMode,
    additional_discount_percentage: additionalPct,
    discount_amount_toman: invDiscountMode === 'amount' && Number(additionalAmt) > 0 ? amountToToman(additionalAmt) : '0',
    is_return: document.is_return ? 1 : 0,
    return_against: document.return_against ?? '',
    items: (document.items ?? []).map(item => {
      const discPct = decimal(item.discount_percentage) ?? '0'
      const discAmt = decimal(item.discount_amount) ?? '0'
      const rowDiscMode: SalesDiscountMode = Number(discAmt) > 0 && Number(discPct) === 0 ? 'amount' : 'percent'
      const baseRate = Number(decimal(item.price_list_rate) ?? 0) > 0 ? item.price_list_rate : item.rate
      return emptySalesItem({
        name: item.name, item_code: item.item_code, item_name: item.item_name,
        description: item.description ?? '',
        qty: decimal(item.qty) ?? '', uom: item.uom, stock_uom: item.stock_uom ?? '',
        conversion_factor: decimal(item.conversion_factor) ?? '1',
        price_list_rate_toman: amountToToman(item.price_list_rate),
        rate_toman: amountToToman(Number(discPct) > 0 || Number(discAmt) > 0 ? baseRate : item.rate),
        discount_mode: rowDiscMode,
        discount_percentage: discPct,
        discount_amount_toman: rowDiscMode === 'amount' && Number(discAmt) > 0 ? amountToToman(discAmt) : '0',
        warehouse: item.warehouse ?? '',
        available_qty: numberOrNull(item.actual_qty),
        item_tax_template: item.item_tax_template ?? '',
        income_account: item.income_account ?? '',
        expense_account: item.expense_account ?? '',
        cost_center: item.cost_center ?? '',
        server_amount: item.amount,
        is_stock_item: item.is_stock_item ? 1 : 0,
        has_serial_no: item.has_serial_no ? 1 : 0,
        serial_no: item.serial_no ?? '',
        sales_order: item.sales_order ?? '', so_detail: item.so_detail ?? '',
        delivery_note: item.delivery_note ?? '', dn_detail: item.dn_detail ?? ''
      })
    }),
    taxes: (document.taxes ?? []).map(tax => ({ ...tax }))
  }
}

export function hasStockedItem(value: Pick<SalesForm, 'items'> | SalesItemForm[]): boolean {
  const items = Array.isArray(value) ? value : value.items
  return items.some(item => item.is_stock_item === 1)
}

export function hasDeliveryNoteLink(value: Pick<SalesForm, 'items'> | SalesItemForm[]): boolean {
  const items = Array.isArray(value) ? value : value.items
  return items.some(item => Boolean(item.delivery_note))
}

export function needsStockUpdate(value: Pick<SalesForm, 'items'> | SalesItemForm[]): boolean {
  return hasStockedItem(value) && !hasDeliveryNoteLink(value)
}

/** Exact per-row net total preview in Toman after row-level discount. */
export function salesRowTotal(item: Pick<SalesItemForm, 'qty' | 'rate_toman' | 'discount_mode' | 'discount_percentage' | 'discount_amount_toman'>): string | null {
  const qty = decimal(item.qty)
  const rate = decimal(item.rate_toman)
  if (qty === null || rate === null || qty.startsWith('-') || rate.startsWith('-')) return null
  const gross = multiplyDecimals(qty, rate)
  if (item.discount_mode === 'percent') {
    const pct = decimal(item.discount_percentage || '0')
    if (pct === null || pct.startsWith('-') || Number(pct) > 100) return null
    const discount = multiplyDecimals(gross, divideByHundred(pct))
    return subtractDecimals(gross, discount)
  }
  const discAmt = decimal(item.discount_amount_toman || '0')
  if (discAmt === null || discAmt.startsWith('-')) return null
  const totalDiscount = multiplyDecimals(discAmt, qty)
  const result = subtractDecimals(gross, totalDiscount)
  return result.startsWith('-') ? null : result
}

export interface SalesFinancialPreview {
  subtotal: string | null
  rowDiscount: string | null
  invoiceDiscount: string | null
  totalDiscount: string | null
  afterDiscount: string | null
}

/** Client-side preview in Toman; authoritative tax and grand total always come from ERPNext. */
export function salesFinancialPreview(form: Pick<SalesForm, 'items' | 'discount_mode' | 'additional_discount_percentage' | 'discount_amount_toman' | 'apply_discount_on'>): SalesFinancialPreview {
  const rows = form.items.filter(item => item.item_code)
  if (!rows.length) return { subtotal: null, rowDiscount: null, invoiceDiscount: null, totalDiscount: null, afterDiscount: null }
  let grossSum = '0'
  let netSum = '0'
  for (const row of rows) {
    const qty = decimal(row.qty)
    const rate = decimal(row.rate_toman)
    const rowNet = salesRowTotal(row)
    if (qty === null || rate === null || rowNet === null) {
      return { subtotal: null, rowDiscount: null, invoiceDiscount: null, totalDiscount: null, afterDiscount: null }
    }
    grossSum = addDecimals(grossSum, multiplyDecimals(qty, rate))
    netSum = addDecimals(netSum, rowNet)
  }
  const rowDiscount = subtractDecimals(grossSum, netSum)
  let invoiceDiscount = '0'
  if (form.discount_mode === 'percent') {
    const pct = decimal(form.additional_discount_percentage || '0')
    if (pct === null || pct.startsWith('-') || Number(pct) > 100) {
      return { subtotal: grossSum, rowDiscount, invoiceDiscount: null, totalDiscount: null, afterDiscount: null }
    }
    if (form.apply_discount_on === 'Net Total') {
      invoiceDiscount = multiplyDecimals(netSum, divideByHundred(pct))
    }
  } else {
    const amt = decimal(form.discount_amount_toman || '0')
    if (amt === null || amt.startsWith('-')) {
      return { subtotal: grossSum, rowDiscount, invoiceDiscount: null, totalDiscount: null, afterDiscount: null }
    }
    invoiceDiscount = amt
  }
  const totalDiscount = addDecimals(rowDiscount, invoiceDiscount)
  const afterDiscount = subtractDecimals(netSum, invoiceDiscount)
  return {
    subtotal: netSum,
    rowDiscount,
    invoiceDiscount: form.apply_discount_on === 'Grand Total' && form.discount_mode === 'percent' && Number(decimal(form.additional_discount_percentage || '0')) > 0
      ? null : invoiceDiscount,
    totalDiscount: form.apply_discount_on === 'Grand Total' && form.discount_mode === 'percent' && Number(decimal(form.additional_discount_percentage || '0')) > 0
      ? null : totalDiscount,
    afterDiscount: afterDiscount.startsWith('-') ? null : afterDiscount
  }
}

// ---------- Validation ----------

export function salesFormErrors(form: SalesForm): { name: string; message: string }[] {
  const errors: { name: string; message: string }[] = []
  if (!form.customer) errors.push({ name: 'customer', message: 'مشتری را انتخاب کنید.' })
  if (!form.company) errors.push({ name: 'company', message: 'شرکت مشخص نیست.' })
  if (!form.currency || Number(decimal(form.conversion_rate)) <= 0) {
    errors.push({ name: 'currency', message: 'ارز و نرخ تبدیل معتبر لازم است.' })
  }
  if (form.currency && form.currency !== 'IRR') {
    errors.push({ name: 'currency', message: 'ثبت فروش در فرزام فقط برای ارز ریال (IRR) فعال است.' })
  }
  if (!form.date) errors.push({ name: 'date', message: 'تاریخ فروش را انتخاب کنید.' })
  if (form.due_date && form.date && form.due_date < form.date) {
    errors.push({ name: 'due_date', message: 'تاریخ سررسید نباید قبل از تاریخ فروش باشد.' })
  }
  if (!form.items.length) errors.push({ name: 'items', message: 'حداقل یک قلم به فروش اضافه کنید.' })

  if (form.discount_mode === 'percent') {
    const pct = decimal(form.additional_discount_percentage || '0')
    if (pct === null || pct.startsWith('-') || Number(pct) > 100) {
      errors.push({ name: 'additional_discount_percentage', message: 'درصد تخفیف کل فاکتور باید بین ۰ تا ۱۰۰ باشد.' })
    }
  } else {
    const amt = decimal(form.discount_amount_toman || '0')
    if (amt === null || amt.startsWith('-')) {
      errors.push({ name: 'discount_amount_toman', message: 'مبلغ تخفیف کل فاکتور معتبر و غیرمنفی باشد.' })
    }
  }

  const updatesStock = needsStockUpdate(form)
  const seenSerials = new Map<string, number>()

  form.items.forEach((item, index) => {
    if (!item.item_code) errors.push({ name: `item_code_${index}`, message: 'کالا یا خدمت را انتخاب کنید.' })
    const qty = decimal(item.qty)
    if (qty === null || qty.startsWith('-') || Number(qty) === 0) {
      errors.push({ name: `qty_${index}`, message: 'تعداد باید بزرگ‌تر از صفر باشد.' })
    }
    if (!item.uom) errors.push({ name: `uom_${index}`, message: 'واحد اندازه‌گیری را انتخاب کنید.' })
    const unitRial = documentRial(item.rate_toman)
    if (unitRial === null) errors.push({ name: `rate_${index}`, message: 'قیمت واحد را معتبر و غیرمنفی وارد کنید.' })
    if (item.discount_mode === 'percent') {
      const pct = decimal(item.discount_percentage || '0')
      if (pct === null || pct.startsWith('-') || Number(pct) > 100) {
        errors.push({ name: `discount_${index}`, message: 'درصد تخفیف ردیف باید بین ۰ تا ۱۰۰ باشد.' })
      }
    } else {
      const discRial = documentRial(item.discount_amount_toman || '0')
      if (discRial === null) errors.push({ name: `discount_${index}`, message: 'مبلغ تخفیف ردیف معتبر و غیرمنفی باشد.' })
      else if (unitRial !== null && Number(discRial) > Number(unitRial)) {
        errors.push({ name: `discount_${index}`, message: 'تخفیف ردیف نباید بیشتر از قیمت واحد باشد.' })
      }
    }
    if (updatesStock && item.is_stock_item === 1 && item.item_code) {
      if (!item.warehouse && !form.set_warehouse) {
        errors.push({ name: `warehouse_${index}`, message: 'انبار مبدأ این کالای انبارشونده را انتخاب کنید.' })
      }
      if (item.has_serial_no === 1) {
        const required = requiredSerialCount(item.qty, item.conversion_factor)
        if (required === null) {
          errors.push({ name: `qty_${index}`, message: 'برای کالای سریال‌دار تعداد باید عدد صحیح باشد.' })
        } else {
          for (const message of serialInputIssues(item.serial_no, required)) {
            errors.push({ name: `serial_${index}`, message })
          }
          const parsed = parseSerialInput(item.serial_no)
          for (const serial of parsed.unique) {
            const key = serial.toLowerCase()
            const previousRow = seenSerials.get(key)
            if (previousRow !== undefined && previousRow !== index) {
              errors.push({
                name: `serial_${index}`,
                message: `شماره سریال «${serial}» قبلاً در ردیف ${toPersianDigits(previousRow + 1)} انتخاب شده است.`
              })
            } else {
              seenSerials.set(key, index)
            }
          }
        }
      }
    }
  })

  if (form.discount_mode === 'amount') {
    const preview = salesFinancialPreview(form)
    if (preview.subtotal !== null && preview.invoiceDiscount !== null && Number(preview.invoiceDiscount) > Number(preview.subtotal)) {
      errors.push({ name: 'discount_amount_toman', message: 'تخفیف کل فاکتور نباید بیشتر از جمع اقلام باشد.' })
    }
  }
  return errors
}

export function salesSubmissionIssues(form: SalesForm, context: SalesContext): string[] {
  const issues = [
    ...context.financialIssues,
    ...salesFormErrors(form).map(error => error.message)
  ]
  if (form.date && !context.fiscalYears.some(year => !year.disabled && year.year_start_date <= form.date && year.year_end_date >= form.date)) {
    issues.push('سال مالی فعال برای تاریخ فروش وجود ندارد.')
  }
  if (form.taxes.some(tax => !tax.account_head)) issues.push('حساب ردیف‌های مالیات باید مشخص باشد.')
  if (form.taxes.some(row => isVatRow(row) && !isApprovedSalesVat(row))) {
    issues.push('نرخ یا الگوی ارزش افزودهٔ فروش با الگوی تأییدشدهٔ ۱۰٪ هم‌خوانی ندارد. ثبت نهایی فاکتور مشمول مالیات تا تأیید الگو مسدود است.')
  }
  if (form.taxes_and_charges && !context.vatTemplate && form.taxes.some(isVatRow)) {
    issues.push('الگوی تأییدشدهٔ ارزش افزودهٔ فروش در ERPNext فعال نیست.')
  }
  if (!form.debit_to) issues.push('حساب دریافتنی فاکتور فروش مشخص نیست.')
  if (form.items.some(item => !item.income_account)) {
    issues.push('حساب درآمد همهٔ اقلام فروش باید از ERPNext تعیین شده باشد.')
  }
  if (context.perpetualInventory && needsStockUpdate(form) && form.items.some(item => item.is_stock_item === 1 && !item.expense_account)) {
    issues.push('حساب بهای تمام‌شدهٔ اقلام انبارشونده مشخص نیست.')
  }
  return [...new Set(issues)]
}

/** Client pre-check for stock & serial availability before submit; ERPNext always enforces final validation. */
export async function checkSalesAvailability(form: SalesForm): Promise<string[]> {
  const issues: string[] = []
  if (form.is_return || !needsStockUpdate(form)) return issues
  const stockRows = form.items.filter(item => item.is_stock_item === 1 && item.item_code)
  if (!stockRows.length) return issues

  const demandByKey = new Map<string, { itemCode: string; itemName: string; warehouse: string; qty: number }>()
  for (const row of stockRows) {
    const warehouse = row.warehouse || form.set_warehouse
    if (!warehouse) continue
    const qty = decimal(row.qty)
    const factor = decimal(row.conversion_factor || '1')
    if (qty === null || factor === null) continue
    const stockQty = Number(multiplyDecimals(qty, factor))
    const key = `${row.item_code}::${warehouse}`
    const existing = demandByKey.get(key)
    if (existing) existing.qty += stockQty
    else demandByKey.set(key, { itemCode: row.item_code, itemName: row.item_name || row.item_code, warehouse, qty: stockQty })
  }

  const codes = [...new Set([...demandByKey.values()].map(d => d.itemCode))]
  const warehouses = [...new Set([...demandByKey.values()].map(d => d.warehouse))]
  const bins = codes.length && warehouses.length
    ? await clientGetList<{ item_code: string; warehouse: string; actual_qty: number | string }>({
      doctype: 'Bin', fields: ['item_code', 'warehouse', 'actual_qty'],
      filters: [['item_code', 'in', codes], ['warehouse', 'in', warehouses]], limit: 500
    }).catch(() => [])
    : []
  const availableMap = new Map(bins.map(bin => [`${bin.item_code}::${bin.warehouse}`, Number(bin.actual_qty ?? 0)]))
  for (const [key, demand] of demandByKey) {
    const available = availableMap.get(key) ?? 0
    if (demand.qty > available + 1e-9) {
      issues.push(`موجودی «${demand.itemName}» در انبار «${demand.warehouse}» کافی نیست (موجودی فعلی: ${toPersianDigits(available)}).`)
    }
  }

  for (const row of stockRows) {
    if (!row.has_serial_no) continue
    const warehouse = row.warehouse || form.set_warehouse
    const serials = parseSerialInput(row.serial_no).unique
    if (!warehouse || !serials.length) continue
    const found = await clientGetList<{ name: string }>({
      doctype: 'Serial No', fields: ['name'],
      filters: [['name', 'in', serials], ['item_code', '=', row.item_code], ['warehouse', '=', warehouse], ['status', '=', 'Active']],
      limit: Math.max(50, serials.length + 5)
    }).catch(() => [] as { name: string }[])
    const foundSet = new Set(found.map(entry => entry.name.toLowerCase()))
    const missing = serials.filter(serial => !foundSet.has(serial.toLowerCase()))
    if (missing.length) {
      issues.push(`این شماره سریال‌ها در انبار «${warehouse}» برای «${row.item_name || row.item_code}» موجود یا فعال نیستند: ${missing.join('، ')}`)
    }
  }
  return issues
}

// ---------- Serial & Stock lookup helpers ----------

export async function getSalesItemStock(itemCode: string, warehouse: string): Promise<number | null> {
  if (!itemCode || !warehouse) return null
  const rows = await clientGetList<{ actual_qty: number | string }>({
    doctype: 'Bin', fields: ['actual_qty'],
    filters: [['item_code', '=', itemCode], ['warehouse', '=', warehouse]], limit: 1
  }).catch(() => null)
  if (!rows) return null
  return rows.length ? Number(rows[0]!.actual_qty ?? 0) : 0
}

export async function listAvailableSerials(options: {
  itemCode: string
  warehouse: string
  search?: string
  limit?: number
}): Promise<AvailableSerialRow[]> {
  if (!options.itemCode || !options.warehouse) return []
  const filters: Filter[] = [
    ['item_code', '=', options.itemCode],
    ['warehouse', '=', options.warehouse],
    ['status', '=', 'Active']
  ]
  const search = escapeLike(options.search ?? '')
  const orFilters: Filter[] = search ? [['serial_no', 'like', `%${search}%`]] : []
  return clientGetList<AvailableSerialRow>({
    doctype: 'Serial No',
    fields: ['name', 'serial_no', 'item_code', 'warehouse', 'status'],
    filters, orFilters, limit: options.limit ?? 100, order: 'name asc'
  })
}

export const getSalesItem = (itemCode: string) => getDocument<SalesItemChoice>('Item', itemCode)

export async function getSalesItemDetails(form: SalesForm, item: SalesItemForm, itemCode: string, uom?: string): Promise<Record<string, unknown>> {
  const args: Record<string, unknown> = {
    doctype: SALES_DOCTYPE, item_code: itemCode, customer: form.customer, company: form.company,
    currency: form.currency, conversion_rate: decimal(form.conversion_rate) ?? '1',
    price_list: form.selling_price_list || null, price_list_currency: form.currency,
    plc_conversion_rate: '1', qty: decimal(item.qty) || '1', uom,
    posting_date: form.date, set_warehouse: item.warehouse || form.set_warehouse || null
  }
  const response = await frappeRequest<{ message?: Record<string, unknown> }>('/api/method/erpnext.stock.get_item_details.get_item_details', {
    method: 'POST', body: { args }
  })
  if (!response?.message?.item_code) throw new Error('جزئیات قلم فروش از ERPNext دریافت نشد.')
  return response.message
}

// ---------- Payloads & CRUD ----------

function numeric(value: string): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) throw new Error('مقدار عددی فروش معتبر نیست.')
  return parsed
}

function salesItemPayload(
  item: SalesItemForm, form: SalesForm, updatesStock: boolean, previous?: SalesItem
): Record<string, unknown> {
  const rial = documentRial(item.rate_toman)
  const qty = decimal(item.qty)
  if (rial === null || qty === null) throw new Error('اطلاعات عددی قلم فروش معتبر نیست.')
  const baseRate = numeric(rial)
  const isPercentDisc = item.discount_mode === 'percent'
  const discPct = isPercentDisc ? numeric(decimal(item.discount_percentage || '0') ?? '0') : 0
  const discAmtRial = !isPercentDisc ? numeric(documentRial(item.discount_amount_toman || '0') ?? '0') : 0
  const hasRowDiscount = discPct > 0 || discAmtRial > 0
  const rowWarehouse = updatesStock && item.is_stock_item === 1
    ? item.warehouse || form.set_warehouse || null
    : previous?.warehouse || null
  const body: Record<string, unknown> = {
    ...(previous ?? {}),
    item_code: item.item_code, item_name: item.item_name, qty: numeric(qty), uom: item.uom,
    stock_uom: item.stock_uom || previous?.stock_uom || null,
    conversion_factor: numeric(decimal(item.conversion_factor) || '1'),
    price_list_rate: baseRate,
    discount_percentage: isPercentDisc ? discPct : 0,
    discount_amount: !isPercentDisc ? discAmtRial : 0,
    ...(hasRowDiscount ? {} : { rate: baseRate }),
    margin_type: null, margin_rate_or_amount: 0,
    warehouse: rowWarehouse,
    description: item.description || null
  }
  if (item.name) body.name = item.name
  if (updatesStock && item.is_stock_item === 1 && item.has_serial_no === 1) {
    body.use_serial_batch_fields = 1
    body.serial_no = serialPayloadText(item.serial_no)
    body.serial_and_batch_bundle = null
  } else {
    body.use_serial_batch_fields = 0
    body.serial_no = null
  }
  if (item.item_tax_template) body.item_tax_template = item.item_tax_template
  if (item.income_account) body.income_account = item.income_account
  if (item.expense_account) body.expense_account = item.expense_account
  if (item.cost_center) body.cost_center = item.cost_center
  for (const key of ['sales_order', 'so_detail', 'delivery_note', 'dn_detail'] as const) {
    if (item[key]) body[key] = item[key]
  }
  return body
}

export function salesPayload(form: SalesForm, previous?: SalesDocument): Record<string, unknown> {
  const errors = salesFormErrors(form)
  if (errors.length) throw new Error(errors[0]!.message)
  const updatesStock = needsStockUpdate(form)
  const conversionRate = decimal(form.conversion_rate)
  if (conversionRate === null) throw new Error('ارز و نرخ تبدیل معتبر لازم است.')
  const additionalPct = form.discount_mode === 'percent' ? numeric(decimal(form.additional_discount_percentage || '0') ?? '0') : 0
  const additionalAmtRial = form.discount_mode === 'amount' ? numeric(documentRial(form.discount_amount_toman || '0') ?? '0') : 0
  const body: Record<string, unknown> = {
    customer: form.customer, company: form.company, currency: form.currency,
    conversion_rate: numeric(conversionRate),
    selling_price_list: form.selling_price_list || null,
    set_warehouse: updatesStock ? form.set_warehouse || null : null,
    posting_date: form.date,
    due_date: form.due_date || form.date,
    contact_person: form.contact_person || null,
    customer_address: form.customer_address || null,
    remarks: form.remarks.trim() || null,
    update_stock: updatesStock ? 1 : 0,
    debit_to: form.debit_to || null,
    taxes_and_charges: form.taxes_and_charges || null,
    taxes: form.taxes.map(tax => ({ ...tax })),
    apply_discount_on: form.apply_discount_on || 'Net Total',
    additional_discount_percentage: additionalPct,
    discount_amount: additionalAmtRial,
    items: form.items.map(item => salesItemPayload(
      item, form, updatesStock, previous?.items.find(row => item.name && row.name === item.name)
    ))
  }
  if (previous) body.modified = previous.modified
  return body
}

export function salesReturnPayload(
  original: SalesDocument, lines: SalesReturnLineInput[], postingDate: string, remarks = ''
): Record<string, unknown> {
  const chosen = lines.filter(line => Number(decimal(line.returnQty) ?? 0) > 0)
  if (!chosen.length) throw new Error('حداقل یک قلم برای برگشت از فروش مشخص کنید.')
  const items = chosen.map(line => {
    const qty = Number(decimal(line.returnQty)!)
    if (!Number.isFinite(qty) || qty <= 0 || qty > line.maxQty + 1e-9) {
      throw new Error(`تعداد برگشتی برای «${line.item.item_name}» نامعتبر است.`)
    }
    const serialized = Boolean(original.update_stock && line.item.has_serial_no)
    const row: Record<string, unknown> = {
      item_code: line.item.item_code,
      item_name: line.item.item_name,
      qty: -qty,
      uom: line.item.uom,
      stock_uom: line.item.stock_uom || line.item.uom,
      conversion_factor: Number(decimal(line.item.conversion_factor ?? 1) ?? 1),
      rate: Number(decimal(line.item.rate ?? 0) ?? 0),
      price_list_rate: Number(decimal(line.item.price_list_rate ?? line.item.rate ?? 0) ?? 0),
      discount_percentage: Number(decimal(line.item.discount_percentage ?? 0) ?? 0),
      discount_amount: Number(decimal(line.item.discount_amount ?? 0) ?? 0),
      warehouse: original.update_stock ? line.item.warehouse || original.set_warehouse || null : null,
      income_account: line.item.income_account || null,
      expense_account: line.item.expense_account || null,
      cost_center: line.item.cost_center || null,
      item_tax_template: line.item.item_tax_template || null,
      sales_invoice_item: line.item.name || null
    }
    if (serialized) {
      const required = requiredSerialCount(qty, line.item.conversion_factor ?? 1)
      const issues = serialInputIssues(line.serialNo, required)
      if (issues.length) throw new Error(`${line.item.item_name}: ${issues[0]}`)
      row.use_serial_batch_fields = 1
      row.serial_no = serialPayloadText(line.serialNo)
      row.serial_and_batch_bundle = null
    }
    return row
  })
  return {
    customer: original.customer,
    company: original.company,
    currency: original.currency,
    conversion_rate: Number(decimal(original.conversion_rate ?? 1) ?? 1),
    selling_price_list: original.selling_price_list || null,
    set_warehouse: original.update_stock ? original.set_warehouse || null : null,
    posting_date: postingDate,
    is_return: 1,
    return_against: original.name,
    update_stock: original.update_stock ? 1 : 0,
    debit_to: original.debit_to || null,
    taxes_and_charges: original.taxes_and_charges || null,
    taxes: (original.taxes ?? []).map(tax => ({
      charge_type: tax.charge_type,
      account_head: tax.account_head,
      description: tax.description,
      rate: tax.rate,
      included_in_print_rate: tax.included_in_print_rate,
      cost_center: tax.cost_center
    })),
    remarks: remarks.trim() || `برگشت از فاکتور فروش ${original.name}`,
    items
  }
}

export async function saveSalesDocument(form: SalesForm, previous?: SalesDocument): Promise<SalesDocument> {
  const body = salesPayload(form, previous)
  const response = await frappeRequest<{ data: SalesDocument }>(resource(SALES_DOCTYPE, previous?.name), {
    method: previous ? 'PUT' : 'POST', body
  })
  if (!response?.data?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ذخیره از ERPNext قابل‌تأیید نیست.' })
  return response.data
}

export const getSalesDocument = (name: string) => getDocument<SalesDocument>(SALES_DOCTYPE, name)

export async function submitSalesDocument(document: SalesDocument): Promise<SalesDocument> {
  const response = await frappeRequest<{ message?: SalesDocument }>('/api/method/frappe.client.submit', {
    method: 'POST', body: { doc: { ...document, doctype: SALES_DOCTYPE } }
  })
  if (!response?.message?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ثبت از ERPNext قابل‌تأیید نیست.' })
  return response.message
}

export async function cancelSalesDocument(name: string): Promise<void> {
  await frappeRequest<unknown>('/api/method/frappe.client.cancel', {
    method: 'POST', body: { doctype: SALES_DOCTYPE, name }
  })
}

export async function deleteSalesDocument(document: Pick<SalesDocument, 'name' | 'docstatus'>) {
  if (document.docstatus !== 0) throw new Error('فقط پیش‌نویس فروش قابل حذف است.')
  const response = await frappeRequest<unknown>(resource(SALES_DOCTYPE, document.name), { method: 'DELETE' })
  if (response !== 'ok') {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ حذف از ERPNext قابل‌تأیید نیست.' })
  }
}

export async function createSalesReturnDraft(
  original: SalesDocument, lines: SalesReturnLineInput[], postingDate: string, remarks = ''
): Promise<SalesDocument> {
  const body = salesReturnPayload(original, lines, postingDate, remarks)
  const response = await frappeRequest<{ data: SalesDocument }>(resource(SALES_DOCTYPE), { method: 'POST', body })
  if (!response?.data?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ثبت برگشت از فروش قابل‌تأیید نیست.' })
  return response.data
}

// ---------- Linked documents for Sales Record ----------

export async function listLinkedPayments(invoiceName: string): Promise<LinkedPaymentRow[]> {
  const refs = await clientGetList<{ parent: string; allocated_amount: number | string }>({
    doctype: 'Payment Entry Reference',
    fields: ['parent', 'allocated_amount'],
    filters: [['reference_doctype', '=', SALES_DOCTYPE], ['reference_name', '=', invoiceName], ['docstatus', '=', 1]],
    parent: 'Payment Entry', limit: 50
  }).catch(() => [])
  if (!refs.length) return []
  const names = [...new Set(refs.map(row => row.parent))]
  const parents = await clientGetList<{ name: string; posting_date?: string; mode_of_payment?: string; reference_no?: string }>({
    doctype: 'Payment Entry',
    fields: ['name', 'posting_date', 'mode_of_payment', 'reference_no'],
    filters: [['name', 'in', names]], limit: 50
  }).catch(() => [])
  const map = new Map(parents.map(p => [p.name, p]))
  return refs.map(ref => {
    const parent = map.get(ref.parent)
    return {
      name: ref.parent,
      posting_date: parent?.posting_date ?? null,
      allocated_amount: Number(ref.allocated_amount ?? 0),
      mode_of_payment: parent?.mode_of_payment ?? null,
      reference_no: parent?.reference_no ?? null
    }
  })
}

export async function listLinkedReturns(invoiceName: string): Promise<LinkedReturnRow[]> {
  return clientGetList<LinkedReturnRow>({
    doctype: SALES_DOCTYPE,
    fields: ['name', 'docstatus', 'posting_date', 'grand_total', 'currency'],
    filters: [['return_against', '=', invoiceName], ['is_return', '=', 1]],
    limit: 50, order: 'posting_date desc, name desc'
  }).catch(() => [])
}

export async function listLinkedStockLedger(invoiceName: string): Promise<LinkedStockRow[]> {
  return clientGetList<LinkedStockRow>({
    doctype: 'Stock Ledger Entry',
    fields: ['name', 'item_code', 'warehouse', 'actual_qty', 'qty_after_transaction', 'stock_uom', 'posting_date', 'posting_time'],
    filters: [['voucher_type', '=', SALES_DOCTYPE], ['voucher_no', '=', invoiceName], ['is_cancelled', '=', 0]],
    limit: 100, order: 'posting_datetime asc, creation asc'
  }).catch(() => [])
}

export async function listInvoiceSerials(invoiceName: string): Promise<Record<string, string[]>> {
  const entries = await clientGetList<{ serial_no: string; warehouse?: string | null; item_code?: string | null; parent: string }>({
    doctype: 'Serial and Batch Entry',
    fields: ['serial_no', 'warehouse', 'parent'],
    filters: [['voucher_type', '=', SALES_DOCTYPE], ['voucher_no', '=', invoiceName], ['docstatus', '=', 1], ['is_cancelled', '=', 0]],
    parent: 'Serial and Batch Bundle', limit: 200
  }).catch(() => [])
  if (!entries.length) return {}
  const bundleNames = [...new Set(entries.map(e => e.parent))]
  const bundles = await clientGetList<{ name: string; item_code: string; voucher_detail_no?: string | null }>({
    doctype: 'Serial and Batch Bundle',
    fields: ['name', 'item_code', 'voucher_detail_no'],
    filters: [['name', 'in', bundleNames]], limit: 100
  }).catch(() => [])
  const bundleMap = new Map(bundles.map(b => [b.name, b]))
  const grouped: Record<string, string[]> = {}
  for (const entry of entries) {
    const bundle = bundleMap.get(entry.parent)
    const key = bundle?.voucher_detail_no || bundle?.item_code || 'default'
    ;(grouped[key] ??= []).push(entry.serial_no)
  }
  return grouped
}

// ---------- Formatting & Errors ----------

export function formatSalesAmount(amount: unknown, currency = 'IRR'): string {
  const value = decimal(amount)
  if (value === null) return '—'
  return currency === 'IRR' ? formatIranianAmount(value, 'rial', 'toman') ?? '—' : formatCurrencyAmount(value, currency)
}

export function formatSalesToman(amount: unknown): string {
  const value = decimal(amount)
  return value === null ? '—' : formatIranianAmount(value, 'toman', 'toman') ?? '—'
}

export function salesError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return error instanceof Error && error.message ? error.message : fallback
  if (error.excType === 'TimestampMismatchError') return 'این فاکتور فروش هم‌زمان تغییر کرده است. آخرین نسخه را باز کنید و دوباره تلاش کنید.'
  if (error.excType === 'LinkExistsError') return 'این فاکتور فروش با اسناد دیگر ارتباط دارد و قابل حذف نیست.'
  if (error.excType === 'NegativeStockError') return 'موجودی انبار برای فروش این مقدار کافی نیست؛ ERPNext اجازهٔ موجودی منفی نمی‌دهد.'
  if (error.excType === 'SerialNoWarehouseError') return 'یکی از شماره سریال‌های انتخاب‌شده در انبار مبدأ موجود یا فعال نیست.'
  if (error.excType === 'SerialNoDuplicateError') return 'شماره سریال تکراری است و قابل ثبت دوباره نیست.'
  if (error.excType === 'SerialNoExistsInFutureTransactionError') return 'برای یکی از سریال‌ها سند آینده ثبت شده است؛ ابتدا آن را بررسی کنید.'
  if (error.kind === 'permission') return 'مجوز انجام این عملیات روی فروش‌ها را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') return 'ارتباط با سرور ERPNext برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.'
  if (error.status === 404) return 'فاکتور فروش موردنظر پیدا نشد.'
  if (error.kind === 'validation' || error.excType === 'ValidationError') {
    return 'اطلاعات فروش در ERPNext تأیید نشد؛ موجودی، سریال‌ها، حساب‌ها و تنظیمات مالیاتی را بررسی کنید.'
  }
  return error.userMessage
}
