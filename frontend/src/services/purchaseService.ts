import { FrappeApiError, frappeRequest } from './frappeClient.ts'
import { requiredSerialCount } from './inventoryService.ts'
import { formatCurrencyAmount, todayIso } from './itemService.ts'
import { convertIranianAmount, formatIranianAmount, parseLocalizedNumber } from '../utils/localization.ts'
import { serialInputIssues, serialPayloadText } from '../utils/serialInput.ts'

export const PURCHASE_DOCTYPE = 'Purchase Invoice' as const
export const PURCHASE_PAGE_SIZE = 20

export type PurchasePermission = 'read' | 'create' | 'write' | 'delete' | 'submit'
export type PurchaseStatusFilter = 'all' | 'draft' | 'submitted' | 'completed' | 'cancelled'

export const PURCHASE_STATUSES = [
  { value: 'all', label: 'همه' },
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'submitted', label: 'ثبت‌شده' },
  { value: 'completed', label: 'تسویه‌شده' },
  { value: 'cancelled', label: 'لغوشده' }
] as const

const statusLabels: Readonly<Record<string, string>> = {
  Draft: 'پیش‌نویس',
  Submitted: 'ثبت‌شده',
  Completed: 'تسویه‌شده',
  Cancelled: 'لغوشده',
  Paid: 'پرداخت‌شده',
  'Partly Paid': 'بخشی پرداخت شده',
  Unpaid: 'پرداخت‌نشده',
  Overdue: 'سررسید گذشته',
  Return: 'برگشتی',
  'Debit Note Issued': 'سند بدهکار صادر شد',
  'Credit Note Issued': 'سند بستانکار صادر شد',
  'On Hold': 'متوقف'
}

export const purchaseStatusLabel = (status?: string | null) => status ? statusLabels[status] ?? status : '—'
export function purchaseStatusColor(status?: string | null): 'success' | 'primary' | 'neutral' | 'warning' | 'error' {
  if (status === 'Paid' || status === 'Completed') return 'success'
  if (status === 'Cancelled') return 'error'
  if (status === 'Draft') return 'neutral'
  if (status === 'On Hold' || status === 'Overdue') return 'warning'
  return 'primary'
}

export interface PurchaseItem {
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
  amount?: string | number | null
  warehouse?: string | null
  schedule_date?: string | null
  item_tax_template?: string | null
  expense_account?: string | null
  cost_center?: string | null
  is_stock_item?: 0 | 1
  has_serial_no?: 0 | 1
  serial_no?: string | null
  use_serial_batch_fields?: 0 | 1
  purchase_order?: string | null
  purchase_order_item?: string | null
  po_detail?: string | null
  purchase_receipt?: string | null
  pr_detail?: string | null
}

export interface PurchaseTax {
  name?: string
  charge_type: string
  account_head: string
  description: string
  rate?: string | number | null
  tax_amount?: string | number | null
  total?: string | number | null
  add_deduct_tax?: string | null
  category?: string | null
  included_in_print_rate?: 0 | 1
  included_in_paid_amount?: 0 | 1
  cost_center?: string | null
}

export interface PurchaseDocument {
  name: string
  modified: string
  doctype?: typeof PURCHASE_DOCTYPE
  docstatus: 0 | 1 | 2
  status?: string | null
  supplier: string
  supplier_name?: string | null
  company: string
  currency: string
  conversion_rate?: string | number | null
  buying_price_list?: string | null
  price_list_currency?: string | null
  plc_conversion_rate?: string | number | null
  set_warehouse?: string | null
  posting_date?: string | null
  due_date?: string | null
  bill_no?: string | null
  bill_date?: string | null
  remarks?: string | null
  update_stock?: 0 | 1
  credit_to?: string | null
  taxes_and_charges?: string | null
  apply_discount_on?: string | null
  additional_discount_percentage?: string | number | null
  discount_amount?: string | number | null
  items: PurchaseItem[]
  taxes?: PurchaseTax[]
  total?: string | number | null
  net_total?: string | number | null
  grand_total?: string | number | null
  base_grand_total?: string | number | null
  rounded_total?: string | number | null
  outstanding_amount?: string | number | null
}

export interface PurchaseListRow {
  name: string
  modified: string
  docstatus: 0 | 1 | 2
  status?: string | null
  supplier: string
  supplier_name?: string | null
  company: string
  currency: string
  grand_total?: string | number | null
  posting_date?: string | null
  bill_no?: string | null
  outstanding_amount?: string | number | null
}

export interface PurchaseItemChoice {
  name: string
  item_name: string
  stock_uom: string
  is_stock_item: 0 | 1
  has_serial_no?: 0 | 1
  uoms?: { uom: string, conversion_factor: string | number }[]
}

export interface PurchaseSupplierChoice {
  name: string
  supplier_name: string
  default_currency?: string | null
  default_price_list?: string | null
}

export interface PurchaseContext {
  company: string
  currency: string
  conversionRate: string
  buyingPriceList: string
  defaultWarehouse: string
  defaultPayableAccount: string
  defaultExpenseAccount: string
  defaultInventoryAccount: string
  stockReceivedButNotBilled: string
  suppliers: PurchaseSupplierChoice[]
  items: PurchaseItemChoice[]
  warehouses: string[]
  priceLists: string[]
  vatTemplate: string
  vatRate: number
  vatDescription: string
  fiscalYears: { name: string, year_start_date: string, year_end_date: string, disabled: 0 | 1 }[]
  warnings: string[]
  financialIssues: string[]
}

export function emptyPurchaseContext(): PurchaseContext {
  return {
    company: '', currency: '', conversionRate: '', buyingPriceList: '', defaultWarehouse: '',
    defaultPayableAccount: '', defaultExpenseAccount: '', defaultInventoryAccount: '', stockReceivedButNotBilled: '',
    suppliers: [], items: [], warehouses: [], priceLists: [], vatTemplate: '', vatRate: 0, vatDescription: '',
    fiscalYears: [], warnings: [], financialIssues: []
  }
}

export interface PurchaseItemForm {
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
  warehouse: string
  item_tax_template: string
  expense_account: string
  cost_center: string
  is_stock_item: 0 | 1
  has_serial_no: 0 | 1
  serial_no: string
  server_amount?: string | number | null
  uom_options: { uom: string, conversion_factor: string | number }[]
  purchase_order: string
  purchase_order_item: string
  po_detail: string
  purchase_receipt: string
  pr_detail: string
}

export interface PurchaseForm {
  name: string
  modified: string
  supplier: string
  company: string
  currency: string
  conversion_rate: string
  buying_price_list: string
  set_warehouse: string
  date: string
  bill_no: string
  remarks: string
  credit_to: string
  taxes_and_charges: string
  items: PurchaseItemForm[]
  taxes: PurchaseTax[]
}

type Filter = [field: string, operator: string, value: string | number | string[]]
const resource = (doctype: string, name?: string) =>
  `/api/resource/${encodeURIComponent(doctype)}${name ? '/' + encodeURIComponent(name) : ''}`

async function getList<T>(doctype: string, fields: string[], options: {
  start: number
  limit: number
  order: string
  filters?: Filter[]
}) {
  const query = new URLSearchParams({
    fields: JSON.stringify(fields), limit_start: String(options.start),
    limit_page_length: String(options.limit), order_by: options.order
  })
  if (options.filters?.length) query.set('filters', JSON.stringify(options.filters))
  const response = await frappeRequest<{ data: T[] }>(`${resource(doctype)}?${query}`)
  if (!Array.isArray(response?.data)) throw new Error('Invalid Frappe list response')
  return response.data
}

async function listAll<T>(doctype: string, fields: string[], filters?: Filter[]) {
  const rows: T[] = []
  for (let start = 0; ; start += 100) {
    const page = await getList<T>(doctype, fields, { start, limit: 100, order: 'name asc', filters })
    rows.push(...page)
    if (page.length < 100) return rows
  }
}

async function getDocument<T>(doctype: string, name: string) {
  const response = await frappeRequest<{ data: T }>(resource(doctype, name))
  return response.data
}

export async function hasPurchasePermission(permission: PurchasePermission, name = '') {
  const query = new URLSearchParams({ doctype: PURCHASE_DOCTYPE, docname: name, perm_type: permission })
  const result = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return result?.message?.has_permission === true || result?.message?.has_permission === 1
}

export async function listPurchaseInvoices(options: {
  search: string
  supplier: string
  status: PurchaseStatusFilter
  page: number
}) {
  const filters: Filter[] = []
  if (options.supplier !== 'all') filters.push(['supplier', '=', options.supplier])
  if (options.status === 'draft') filters.push(['docstatus', '=', 0])
  else if (options.status === 'submitted') filters.push(['docstatus', '=', 1])
  else if (options.status === 'cancelled') filters.push(['docstatus', '=', 2])
  else if (options.status === 'completed') filters.push(['status', 'in', ['Completed', 'Paid']])
  const fields = [
    'name', 'modified', 'docstatus', 'status', 'supplier', 'supplier_name', 'company', 'currency',
    'grand_total', 'posting_date', 'bill_no', 'outstanding_amount'
  ]
  const search = options.search.trim().replace(/[\\%_]/g, '\\$&')
  const pagination = {
    start: (options.page - 1) * PURCHASE_PAGE_SIZE,
    limit: PURCHASE_PAGE_SIZE + 1,
    order: 'modified desc, name asc'
  }
  let rows: PurchaseListRow[]
  if (search) {
    const response = await frappeRequest<{ message: PurchaseListRow[] }>('/api/method/frappe.client.get_list', {
      method: 'POST',
      body: {
        doctype: PURCHASE_DOCTYPE, fields, filters,
        or_filters: [
          ['name', 'like', `%${search}%`],
          ['supplier', 'like', `%${search}%`],
          ['supplier_name', 'like', `%${search}%`],
          ['bill_no', 'like', `%${search}%`]
        ],
        limit_start: pagination.start, limit_page_length: pagination.limit, order_by: pagination.order
      }
    })
    if (!Array.isArray(response?.message)) throw new Error('Invalid Frappe list response')
    rows = response.message
  } else {
    rows = await getList<PurchaseListRow>(PURCHASE_DOCTYPE, fields, { ...pagination, filters })
  }
  return { rows: rows.slice(0, PURCHASE_PAGE_SIZE), hasNext: rows.length > PURCHASE_PAGE_SIZE }
}

export const listPurchaseSuppliers = () => listAll<PurchaseSupplierChoice>(
  'Supplier', ['name', 'supplier_name', 'default_currency', 'default_price_list'], [['disabled', '=', 0]]
)

const isVatRow = (row: PurchaseTax) =>
  row.charge_type !== 'Actual'
  && /ارزش[\s\u200c]*افزوده|\bvat\b/i.test(`${row.description ?? ''} ${row.account_head ?? ''}`)

const isPurchaseVat = (row: PurchaseTax) =>
  isVatRow(row) && Boolean(row.account_head) && Number(row.rate) === 10
  && row.add_deduct_tax === 'Add' && row.category !== 'Valuation' && row.charge_type === 'On Net Total'

export async function loadPurchaseTaxes(template: string): Promise<PurchaseTax[]> {
  if (!template) return []
  const response = await frappeRequest<{ message: PurchaseTax[] }>(
    '/api/method/erpnext.controllers.accounts_controller.get_taxes_and_charges', {
      method: 'POST', body: { master_doctype: 'Purchase Taxes and Charges Template', master_name: template }
    }
  )
  if (!Array.isArray(response?.message)) throw new Error('ردیف‌های مالیات از ERPNext دریافت نشد.')
  return response.message
}

export async function loadPurchaseContext(documentCompany = ''): Promise<PurchaseContext> {
  const context = emptyPurchaseContext()
  const defaults = await getDocument<{ default_company?: string, default_currency?: string }>('Global Defaults', 'Global Defaults')
    .catch(() => null)
  context.company = documentCompany || defaults?.default_company?.trim() || ''
  if (!context.company) {
    const companies = await getList<{ name: string }>('Company', ['name'], { start: 0, limit: 2, order: 'name asc' })
      .catch(() => [])
    if (companies.length === 1) context.company = companies[0]!.name
  }
  if (!context.company) {
    context.financialIssues.push('شرکت پیش‌فرض در Global Defaults مشخص نیست.')
    context.warnings.push('برای ساخت خرید جدید، شرکت پیش‌فرض لازم است.')
    return context
  }
  const [company, buying, stock, suppliers, items, warehouses, priceLists, taxTemplates, fiscalYears] = await Promise.allSettled([
    getDocument<{
      default_currency?: string, default_payable_account?: string, default_expense_account?: string,
      default_inventory_account?: string, stock_received_but_not_billed?: string
    }>('Company', context.company),
    getDocument<{ buying_price_list?: string }>('Buying Settings', 'Buying Settings'),
    getDocument<{ default_warehouse?: string }>('Stock Settings', 'Stock Settings'),
    listPurchaseSuppliers(),
    listAll<PurchaseItemChoice>('Item', ['name', 'item_name', 'stock_uom', 'is_stock_item', 'has_serial_no'], [['disabled', '=', 0], ['is_purchase_item', '=', 1]]),
    listAll<{ name: string }>('Warehouse', ['name'], [['company', '=', context.company], ['is_group', '=', 0], ['disabled', '=', 0]]),
    listAll<{ name: string, currency: string }>('Price List', ['name', 'currency'], [['enabled', '=', 1], ['buying', '=', 1]]),
    listAll<{ name: string }>('Purchase Taxes and Charges Template', ['name'], [['company', '=', context.company], ['disabled', '=', 0]]),
    listAll<{ name: string, year_start_date: string, year_end_date: string, disabled: 0 | 1 }>(
      'Fiscal Year', ['name', 'year_start_date', 'year_end_date', 'disabled'], [['disabled', '=', 0]]
    )
  ])
  if (company.status === 'fulfilled') {
    context.currency = company.value.default_currency?.trim() ?? ''
    context.defaultPayableAccount = company.value.default_payable_account?.trim() ?? ''
    context.defaultExpenseAccount = company.value.default_expense_account?.trim() ?? ''
    context.defaultInventoryAccount = company.value.default_inventory_account?.trim() ?? ''
    context.stockReceivedButNotBilled = company.value.stock_received_but_not_billed?.trim() ?? ''
  } else context.financialIssues.push('تنظیمات حساب‌های شرکت بارگیری نشد.')
  if (buying.status === 'fulfilled') context.buyingPriceList = buying.value.buying_price_list?.trim() ?? ''
  else context.warnings.push('فهرست قیمت پیش‌فرض خرید بارگیری نشد.')
  if (stock.status === 'fulfilled') context.defaultWarehouse = stock.value.default_warehouse?.trim() ?? ''
  if (suppliers.status === 'fulfilled') context.suppliers = suppliers.value
  else context.warnings.push('فهرست تأمین‌کنندگان بارگیری نشد.')
  if (items.status === 'fulfilled') context.items = items.value
  else context.warnings.push('فهرست اقلام قابل خرید بارگیری نشد.')
  if (warehouses.status === 'fulfilled') context.warehouses = warehouses.value.map(row => row.name)
  else context.warnings.push('فهرست انبارها بارگیری نشد.')
  if (!context.warehouses.includes(context.defaultWarehouse)) context.defaultWarehouse = ''
  if (priceLists.status === 'fulfilled') context.priceLists = priceLists.value.filter(row => row.currency === context.currency).map(row => row.name)
  else context.warnings.push('فهرست‌های قیمت خرید بارگیری نشد.')
  if (taxTemplates.status === 'fulfilled') {
    const definitions = await Promise.all(taxTemplates.value.map(async ({ name }) => ({
      name, rows: await loadPurchaseTaxes(name).catch(() => null)
    })))
    const approved = definitions.find(({ rows }) => rows?.length === 1 && isPurchaseVat(rows[0]!))
    if (approved) {
      const row = approved.rows![0]!
      context.vatTemplate = approved.name
      context.vatRate = Number(row.rate)
      context.vatDescription = row.description?.trim() || approved.name
    }
  } else context.warnings.push('الگوهای ارزش افزودهٔ خرید بارگیری نشدند.')
  if (!context.vatTemplate) context.warnings.push('الگوی تأییدشدهٔ ارزش افزوده (یک ردیف ۱۰٪ بر مبنای مبلغ خالص) در ERPNext فعال نیست.')
  if (fiscalYears.status === 'fulfilled') context.fiscalYears = fiscalYears.value
  else context.financialIssues.push('سال‌های مالی فعال بارگیری نشدند.')
  if (!context.currency) context.financialIssues.push('ارز پیش‌فرض شرکت مشخص نیست.')
  else {
    context.conversionRate = '1'
    if (context.currency !== 'IRR') context.financialIssues.push('ارز پیش‌فرض شرکت باید ریال (IRR) باشد.')
  }
  if (!context.defaultPayableAccount) context.financialIssues.push('حساب پرداختنی پیش‌فرض شرکت مشخص نیست.')
  if (!context.defaultExpenseAccount) context.financialIssues.push('حساب هزینهٔ پیش‌فرض شرکت مشخص نیست.')
  if (!context.defaultInventoryAccount) context.financialIssues.push('حساب موجودی پیش‌فرض شرکت مشخص نیست.')
  if (!context.stockReceivedButNotBilled) context.financialIssues.push('حساب «موجودی دریافت‌شده بدون فاکتور» مشخص نیست.')
  return context
}

let itemSequence = 0
const nextItemKey = () => `purchase-item-${++itemSequence}`
const decimal = (value: unknown) => typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint'
  ? parseLocalizedNumber(value) : null
export const amountToToman = (value: unknown) => decimal(value) === null ? '' : convertIranianAmount(decimal(value)!, 'rial', 'toman') ?? ''

export function emptyPurchaseItem(defaults: Partial<PurchaseItemForm> = {}): PurchaseItemForm {
  return {
    key: nextItemKey(), item_code: '', item_name: '', description: '', qty: '1', uom: '', stock_uom: '',
    conversion_factor: '1', price_list_rate_toman: '', rate_toman: '', warehouse: '', item_tax_template: '',
    expense_account: '', cost_center: '', is_stock_item: 0, has_serial_no: 0, serial_no: '', uom_options: [],
    purchase_order: '', purchase_order_item: '', po_detail: '', purchase_receipt: '', pr_detail: '', ...defaults
  }
}

export function newPurchaseForm(context: PurchaseContext): PurchaseForm {
  return {
    name: '', modified: '', supplier: '', company: context.company, currency: context.currency,
    conversion_rate: context.conversionRate, buying_price_list: context.buyingPriceList,
    set_warehouse: context.defaultWarehouse, date: todayIso(), bill_no: '', remarks: '',
    credit_to: context.defaultPayableAccount, taxes_and_charges: '',
    items: [emptyPurchaseItem({ expense_account: context.defaultExpenseAccount })], taxes: []
  }
}

export function toPurchaseForm(document: PurchaseDocument): PurchaseForm {
  return {
    name: document.name, modified: document.modified, supplier: document.supplier,
    company: document.company, currency: document.currency,
    conversion_rate: decimal(document.conversion_rate) ?? '', buying_price_list: document.buying_price_list ?? '',
    set_warehouse: document.set_warehouse ?? '', date: document.posting_date ?? '',
    bill_no: document.bill_no ?? '', remarks: document.remarks ?? '',
    credit_to: document.credit_to ?? '', taxes_and_charges: document.taxes_and_charges ?? '',
    items: (document.items ?? []).map(item => emptyPurchaseItem({
      name: item.name, item_code: item.item_code, item_name: item.item_name, description: item.description ?? '',
      qty: decimal(item.qty) ?? '', uom: item.uom, stock_uom: item.stock_uom ?? '',
      conversion_factor: decimal(item.conversion_factor) ?? '1',
      price_list_rate_toman: amountToToman(item.price_list_rate), rate_toman: amountToToman(item.rate),
      warehouse: item.warehouse ?? '', item_tax_template: item.item_tax_template ?? '',
      expense_account: item.expense_account ?? '', cost_center: item.cost_center ?? '',
      server_amount: item.amount, is_stock_item: item.is_stock_item ? 1 : 0,
      has_serial_no: item.has_serial_no ? 1 : 0, serial_no: item.serial_no ?? '',
      purchase_order: item.purchase_order ?? '', purchase_order_item: item.purchase_order_item ?? '',
      po_detail: item.po_detail ?? '', purchase_receipt: item.purchase_receipt ?? '', pr_detail: item.pr_detail ?? ''
    })),
    taxes: (document.taxes ?? []).map(tax => ({ ...tax }))
  }
}

export function hasStockedItem(value: Pick<PurchaseForm, 'items'> | PurchaseItemForm[]): boolean {
  const items = Array.isArray(value) ? value : value.items
  return items.some(item => item.is_stock_item === 1)
}

// ERPNext rejects Update Stock when any row is linked to a Purchase Receipt (stock was already received).
export function hasPurchaseReceiptLink(value: Pick<PurchaseForm, 'items'> | PurchaseItemForm[]): boolean {
  const items = Array.isArray(value) ? value : value.items
  return items.some(item => Boolean(item.purchase_receipt))
}

export function needsStockUpdate(value: Pick<PurchaseForm, 'items'> | PurchaseItemForm[]): boolean {
  return hasStockedItem(value) && !hasPurchaseReceiptLink(value)
}

function decimalParts(value: string): [whole: string, fraction: string] {
  const [whole = '0', fraction = ''] = value.split('.')
  return [whole, fraction]
}

function decimalFromProduct(product: bigint, scale: number): string {
  const digits = product.toString().padStart(scale + 1, '0')
  if (!scale) return digits
  const whole = digits.slice(0, -scale) || '0'
  const fraction = digits.slice(-scale).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

function multiplyDecimals(a: string, b: string): string {
  const [aWhole, aFraction] = decimalParts(a)
  const [bWhole, bFraction] = decimalParts(b)
  return decimalFromProduct(BigInt(aWhole + aFraction) * BigInt(bWhole + bFraction), aFraction.length + bFraction.length)
}

function addDecimals(a: string, b: string): string {
  const [aWhole, aFraction] = decimalParts(a)
  const [bWhole, bFraction] = decimalParts(b)
  const scale = Math.max(aFraction.length, bFraction.length)
  const total = BigInt(aWhole + aFraction.padEnd(scale, '0')) + BigInt(bWhole + bFraction.padEnd(scale, '0'))
  return decimalFromProduct(total, scale)
}

export function purchaseRowTotal(item: Pick<PurchaseItemForm, 'qty' | 'rate_toman'>): string | null {
  const qty = decimal(item.qty)
  const rate = decimal(item.rate_toman)
  if (qty === null || rate === null || qty.startsWith('-') || rate.startsWith('-')) return null
  return multiplyDecimals(qty, rate)
}

export function purchaseSubtotalPreview(items: PurchaseItemForm[]): string | null {
  const rows = items.filter(item => item.item_code)
  if (!rows.length) return null
  let total = '0'
  for (const item of rows) {
    const rowTotal = purchaseRowTotal(item)
    if (rowTotal === null) return null
    total = addDecimals(total, rowTotal)
  }
  return total
}

function documentRial(toman: string): string | null {
  const value = decimal(toman)
  if (value === null || value.startsWith('-')) return null
  return convertIranianAmount(value, 'toman', 'rial')
}

export function purchaseFormErrors(form: PurchaseForm): { name: string, message: string }[] {
  const errors: { name: string, message: string }[] = []
  if (!form.supplier) errors.push({ name: 'supplier', message: 'تأمین‌کننده را انتخاب کنید.' })
  if (!form.company) errors.push({ name: 'company', message: 'شرکت مشخص نیست.' })
  if (!form.currency || Number(decimal(form.conversion_rate)) <= 0) errors.push({ name: 'currency', message: 'ارز و نرخ تبدیل معتبر لازم است.' })
  if (form.currency && form.currency !== 'IRR') errors.push({ name: 'currency', message: 'ثبت خرید در فرزام فقط برای ارز ریال فعال است.' })
  if (!form.date) errors.push({ name: 'date', message: 'تاریخ خرید را انتخاب کنید.' })
  if (!form.items.length) errors.push({ name: 'items', message: 'حداقل یک قلم به خرید اضافه کنید.' })
  const updatesStock = needsStockUpdate(form)
  form.items.forEach((item, index) => {
    if (!item.item_code) errors.push({ name: `item_code_${index}`, message: 'قلم خرید را انتخاب کنید.' })
    const qty = decimal(item.qty)
    if (qty === null || qty.startsWith('-') || Number(qty) === 0) errors.push({ name: `qty_${index}`, message: 'تعداد باید بزرگ‌تر از صفر باشد.' })
    if (!item.uom) errors.push({ name: `uom_${index}`, message: 'واحد قلم را انتخاب کنید.' })
    if (documentRial(item.rate_toman) === null) errors.push({ name: `rate_${index}`, message: 'قیمت واحد را معتبر و غیرمنفی وارد کنید.' })
    if (updatesStock && item.is_stock_item === 1 && item.has_serial_no === 1 && item.item_code) {
      const required = requiredSerialCount(item.qty, item.conversion_factor)
      if (required === null) {
        errors.push({ name: `qty_${index}`, message: 'برای کالای سریال‌دار تعداد باید عدد صحیح باشد.' })
      } else {
        for (const message of serialInputIssues(item.serial_no, required)) {
          errors.push({ name: `serial_${index}`, message })
        }
      }
    }
  })
  if (needsStockUpdate(form) && !form.set_warehouse) {
    errors.push({ name: 'set_warehouse', message: 'انبار مقصد اقلام انبارشونده را انتخاب کنید.' })
  }
  return errors
}

// ERPNext Float fields receive JSON numbers; numeric strings break server-side arithmetic.
function numeric(value: string): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) throw new Error('مقدار عددی خرید معتبر نیست.')
  return parsed
}

function itemPayload(
  item: PurchaseItemForm, form: PurchaseForm, updatesStock: boolean, previous?: PurchaseItem
): Record<string, unknown> {
  const rial = documentRial(item.rate_toman)
  const qty = decimal(item.qty)
  if (rial === null || qty === null) throw new Error('اطلاعات عددی قلم خرید معتبر نیست.')
  const rate = numeric(rial)
  const body: Record<string, unknown> = {
    ...(previous ?? {}),
    item_code: item.item_code, item_name: item.item_name, qty: numeric(qty), uom: item.uom,
    stock_uom: item.stock_uom || previous?.stock_uom || null,
    conversion_factor: numeric(decimal(item.conversion_factor) || '1'),
    price_list_rate: rate, rate, discount_percentage: 0, discount_amount: 0,
    margin_type: null, margin_rate_or_amount: 0,
    // ERPNext clears the header set_warehouse when rows differ, so mirror it on every row of a stock-updating invoice.
    warehouse: updatesStock ? form.set_warehouse || null : previous?.warehouse || null,
    description: item.description || null
  }
  if (item.name) body.name = item.name
  if (updatesStock) {
    if (item.is_stock_item === 1 && item.has_serial_no === 1) {
      body.use_serial_batch_fields = 1
      body.serial_no = serialPayloadText(item.serial_no)
      body.serial_and_batch_bundle = null
    } else {
      body.use_serial_batch_fields = 0
      body.serial_no = null
    }
  }
  if (item.item_tax_template) body.item_tax_template = item.item_tax_template
  if (item.expense_account) body.expense_account = item.expense_account
  if (item.cost_center) body.cost_center = item.cost_center
  for (const key of ['purchase_order', 'purchase_order_item', 'po_detail', 'purchase_receipt', 'pr_detail'] as const) {
    if (item[key]) body[key] = item[key]
  }
  return body
}

export function purchasePayload(form: PurchaseForm, previous?: PurchaseDocument): Record<string, unknown> {
  const errors = purchaseFormErrors(form)
  if (errors.length) throw new Error(errors[0]!.message)
  const updatesStock = needsStockUpdate(form)
  const conversionRate = decimal(form.conversion_rate)
  if (conversionRate === null) throw new Error('ارز و نرخ تبدیل معتبر لازم است.')
  const destinationWarehouse = updatesStock
    ? form.set_warehouse || null
    : previous?.set_warehouse ? form.set_warehouse || previous.set_warehouse : null
  const body: Record<string, unknown> = {
    supplier: form.supplier, company: form.company, currency: form.currency,
    conversion_rate: numeric(conversionRate),
    buying_price_list: form.buying_price_list || null,
    set_warehouse: destinationWarehouse,
    posting_date: form.date,
    bill_no: form.bill_no.trim() || null,
    remarks: form.remarks.trim() || null,
    update_stock: updatesStock ? 1 : 0,
    credit_to: form.credit_to || null,
    taxes_and_charges: form.taxes_and_charges || null,
    taxes: form.taxes.map(tax => ({ ...tax })),
    apply_discount_on: 'Grand Total',
    additional_discount_percentage: 0,
    discount_amount: 0,
    items: form.items.map(item => itemPayload(
      item, form, updatesStock, previous?.items.find(row => item.name && row.name === item.name)
    ))
  }
  if (previous) body.modified = previous.modified
  return body
}

export async function savePurchaseDocument(form: PurchaseForm, previous?: PurchaseDocument): Promise<PurchaseDocument> {
  const body = purchasePayload(form, previous)
  const response = await frappeRequest<{ data: PurchaseDocument }>(resource(PURCHASE_DOCTYPE, previous?.name), {
    method: previous ? 'PUT' : 'POST', body
  })
  if (!response?.data?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ذخیره از ERPNext قابل‌تأیید نیست.' })
  return response.data
}

export const getPurchaseDocument = (name: string) => getDocument<PurchaseDocument>(PURCHASE_DOCTYPE, name)

export async function submitPurchaseDocument(document: PurchaseDocument): Promise<PurchaseDocument> {
  const response = await frappeRequest<{ message?: PurchaseDocument }>('/api/method/frappe.client.submit', {
    method: 'POST', body: { doc: { ...document, doctype: PURCHASE_DOCTYPE } }
  })
  if (!response?.message?.name) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ثبت از ERPNext قابل‌تأیید نیست.' })
  return response.message
}

export async function deletePurchaseDocument(document: Pick<PurchaseDocument, 'name' | 'docstatus'>) {
  if (document.docstatus !== 0) throw new Error('فقط پیش‌نویس خرید قابل حذف است.')
  const response = await frappeRequest<unknown>(resource(PURCHASE_DOCTYPE, document.name), { method: 'DELETE' })
  if (response !== 'ok') {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ حذف از ERPNext قابل‌تأیید نیست.' })
  }
}

export const getPurchaseItem = (itemCode: string) => getDocument<PurchaseItemChoice>('Item', itemCode)

export async function getPurchaseItemDetails(form: PurchaseForm, item: PurchaseItemForm, itemCode: string, uom?: string): Promise<Record<string, unknown>> {
  const args: Record<string, unknown> = {
    doctype: PURCHASE_DOCTYPE, item_code: itemCode, supplier: form.supplier, company: form.company,
    currency: form.currency, conversion_rate: decimal(form.conversion_rate) ?? '1',
    price_list: form.buying_price_list || null, price_list_currency: form.currency,
    plc_conversion_rate: '1', qty: decimal(item.qty) || '1', uom,
    posting_date: form.date, set_warehouse: form.set_warehouse || null
  }
  const response = await frappeRequest<{ message?: Record<string, unknown> }>('/api/method/erpnext.stock.get_item_details.get_item_details', {
    method: 'POST', body: { args }
  })
  if (!response?.message?.item_code) throw new Error('جزئیات قلم از ERPNext دریافت نشد.')
  return response.message
}

export function purchaseSubmissionIssues(form: PurchaseForm, context: PurchaseContext): string[] {
  const issues = [
    ...context.financialIssues,
    ...purchaseFormErrors(form).map(error => error.message)
  ]
  if (form.date && !context.fiscalYears.some(year => !year.disabled && year.year_start_date <= form.date && year.year_end_date >= form.date)) {
    issues.push('سال مالی فعال برای تاریخ خرید وجود ندارد.')
  }
  if (form.taxes.some(tax => !tax.account_head)) issues.push('حساب ردیف‌های ارزش افزوده باید مشخص باشد.')
  if (form.taxes.some(row => isVatRow(row) && !isPurchaseVat(row))) {
    issues.push('نرخ یا نوع ردیف ارزش افزوده با الگوی تأییدشدهٔ ERPNext هم‌خوانی ندارد.')
  }
  if (!form.credit_to) issues.push('حساب پرداختنی فاکتور خرید مشخص نیست.')
  if (form.items.some(item => !item.expense_account)) issues.push('حساب هزینهٔ همهٔ اقلام خرید باید از ERPNext تعیین شده باشد.')
  return [...new Set(issues)]
}

export function formatPurchaseAmount(amount: unknown, currency = 'IRR'): string {
  const value = decimal(amount)
  if (value === null) return '—'
  return currency === 'IRR' ? formatIranianAmount(value, 'rial', 'toman') ?? '—' : formatCurrencyAmount(value, currency)
}

export function formatPurchaseToman(amount: unknown): string {
  const value = decimal(amount)
  return value === null ? '—' : formatIranianAmount(value, 'toman', 'toman') ?? '—'
}

export function purchaseError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return error instanceof Error && error.message ? error.message : fallback
  if (error.excType === 'TimestampMismatchError') return 'این خرید هم‌زمان تغییر کرده است. آخرین نسخه را باز کنید و دوباره ویرایش کنید.'
  if (error.excType === 'LinkExistsError') return 'این خرید با اسناد دیگر ارتباط دارد و قابل حذف نیست.'
  if (error.kind === 'permission') return 'مجوز انجام این عملیات روی خریدها را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') return 'ارتباط با سرور ERPNext برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.'
  if (error.status === 404) return 'خرید موردنظر پیدا نشد.'
  if (error.kind === 'validation') return 'اطلاعات خرید در ERPNext تأیید نشد. فیلدهای الزامی، انبار مقصد و امکان ثبت با تنظیمات فعلی را بررسی کنید.'
  return error.userMessage
}
