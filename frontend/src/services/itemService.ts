import { FrappeApiError, frappeRequest } from './frappeClient.ts'
import {
  convertIranianAmount, formatIranianAmount, formatLocalizedNumber, numberToPlainDecimal, persianDateFromIso, toLatinDigits
} from '../utils/localization.ts'

export const ITEM_PAGE_SIZE = 20
export const ITEM_PRICE_PAGE_SIZE = 5
export const ITEM_PRICE_MAX_RIAL = 10_000_000_000

export const ITEM_KINDS = [
  { value: 'all', label: 'همه' },
  { value: 'stock', label: 'انبارشونده' },
  { value: 'non_stock', label: 'غیرانبارشونده' }
] as const
export type ItemKindFilter = typeof ITEM_KINDS[number]['value']
export type ItemStatus = 'all' | 'active' | 'disabled'

const itemGroupLabels: Readonly<Record<string, string>> = {
  Products: 'محصولات',
  'Raw Material': 'مواد اولیه',
  Services: 'خدمات',
  'Sub Assemblies': 'نیم‌ساخته‌ها',
  Consumable: 'مصرفی',
  'Demo Item Group': 'گروه کالای آزمایشی'
}

const priceListLabels: Readonly<Record<string, string>> = {
  'Standard Buying': 'خرید استاندارد',
  'Standard Selling': 'فروش استاندارد'
}

const uomLabels: Readonly<Record<string, string>> = {
  Nos: 'عدد',
  Hour: 'ساعت',
  Unit: 'واحد',
  Kg: 'کیلوگرم'
}

export const itemGroupLabel = (name: string) =>
  Object.prototype.hasOwnProperty.call(itemGroupLabels, name) ? itemGroupLabels[name]! : name
export const priceListLabel = (name: string) =>
  Object.prototype.hasOwnProperty.call(priceListLabels, name) ? priceListLabels[name]! : name
export const uomLabel = (name: string) =>
  Object.prototype.hasOwnProperty.call(uomLabels, name) ? uomLabels[name]! : name
// Stock status is not a service classification: licenses and subscriptions can also be non-stock.
export const itemKindLabel = (stockItem: boolean | number) => stockItem ? 'انبارشونده' : 'غیرانبارشونده'

export type ItemType = 'product' | 'service'
// ERPNext Item has no native product/service flag. The standard leaf Item Group `Services` is the
// only existing service categorization; every other leaf group is treated as a product group.
// is_stock_item is deliberately never used here so non-stock products stay products.
export const SERVICE_ITEM_GROUP = 'Services'
export const isServiceItemGroup = (group: string) => group === SERVICE_ITEM_GROUP
export const itemTypeFromGroup = (group: string): ItemType => isServiceItemGroup(group) ? 'service' : 'product'
export const itemTypeLabel = (type: ItemType) => type === 'service' ? 'خدمت' : 'کالا'
export const itemGroupsForType = (type: ItemType, groups: readonly string[]) =>
  groups.filter(group => (type === 'service') === isServiceItemGroup(group))

// Render only same-origin ERPNext file paths; external URLs and arbitrary local paths are never sent.
export function safeItemImage(path?: string | null): string | null {
  if (typeof path !== 'string') return null
  const value = path.trim()
  const prefix = value.startsWith('/private/files/') ? '/private/files/' : value.startsWith('/files/') ? '/files/' : ''
  if (!prefix || value.length > 500) return null
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return null
  if (/[?#]/.test(value) || /%2e|%2f|%5c|%00/i.test(value)) return null
  const relative = value.slice(prefix.length)
  if (!relative || relative.includes('..')) return null
  if (relative.split('/').some(segment => !segment || segment === '.')) return null
  return value
}

export const isLocalItemImage = (path: string) => safeItemImage(path) !== null

export function todayIso(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const isIsoDate = (value: string) => persianDateFromIso(value) !== undefined

// Item Price accepts whole rials within the owner-approved limit.
export function parseIrrRate(input: string | number | bigint): string | null {
  const plain = numberToPlainDecimal(input)
  if (plain === null || plain.startsWith('-') || !/^\d+(?:\.\d+)?$/.test(plain)) return null
  if (!/^\d+$/.test(plain) || BigInt(plain) > BigInt(ITEM_PRICE_MAX_RIAL)) return null
  return plain
}

// ERPNext stores Item Price rates in IRR. Toman input converts to exact Rials without rounding.
// One decimal place in toman represents one rial.
export function tomanToRial(input: string | number | bigint): string | null {
  if (typeof input === 'string' && /[.٫]\d{2,}/.test(toLatinDigits(input))) return null
  const rial = convertIranianAmount(input, 'toman', 'rial')
  return rial === null ? null : parseIrrRate(rial)
}

export function tomanFromRial(rial: string | number | bigint): string | null {
  return convertIranianAmount(rial, 'rial', 'toman')
}

export function formatRialAsToman(rial: string | number | bigint): string {
  return formatIranianAmount(rial, 'rial', 'toman') ?? '—'
}

export function formatCurrencyAmount(amount: string | number | bigint, currency?: string | null): string {
  const plain = numberToPlainDecimal(amount)
  const formatted = plain === null ? null : formatLocalizedNumber(plain)
  if (formatted === null) return '—'
  const code = typeof currency === 'string' ? currency.trim() : ''
  return code ? `${formatted} ${code}` : formatted
}

export function formatItemPrice(price: Pick<ItemPrice, 'price_list_rate' | 'currency'>): string {
  return price.currency === 'IRR' ? formatRialAsToman(price.price_list_rate) : formatCurrencyAmount(price.price_list_rate, price.currency)
}

export interface ItemUom {
  uom: string
}

export interface ItemDefaultRow {
  company: string
  default_warehouse?: string | null
  [key: string]: unknown
}

export interface Item {
  name: string
  modified: string
  item_code: string
  item_name: string
  item_group: string
  stock_uom: string
  description?: string | null
  image?: string | null
  disabled: 0 | 1
  is_stock_item: 0 | 1
  has_serial_no?: 0 | 1
  serial_no_series?: string | null
  is_purchase_item?: 0 | 1
  is_sales_item?: 0 | 1
  uoms?: ItemUom[]
  item_defaults?: ItemDefaultRow[]
}

export interface ItemListOptions {
  search: string
  group: string
  kind: ItemKindFilter
  status: ItemStatus
  page: number
}

export interface ItemForm {
  item_code: string
  item_name: string
  item_group: string
  stock_uom: string
  description: string
  image: string
  disabled: boolean
  is_stock_item: boolean
  is_purchase_item: boolean
  is_sales_item: boolean
  has_serial_no: boolean
  serial_no_series: string
  default_warehouse: string
  default_company: string
}

export interface ItemFormOptions {
  itemGroups: string[]
  uoms: string[]
  warehouses: string[]
  defaultCompany: string
}

export interface PriceListOption {
  name: string
  buying: 0 | 1
  selling: 0 | 1
  currency: string
}

export interface ItemPrice {
  name: string
  modified: string
  item_code: string
  price_list: string
  price_list_rate: number | string
  currency?: string | null
  uom: string
  valid_from?: string | null
  valid_upto?: string | null
  note?: string | null
  buying?: 0 | 1
  selling?: 0 | 1
}

export interface ItemPriceForm {
  price_list: string
  uom: string
  price_list_rate_toman: string
  valid_from: string
  note: string
}

type ListFilter = [field: string, operator: string, value: string | number | string[]]

const resource = (doctype: string, name?: string) =>
  `/api/resource/${encodeURIComponent(doctype)}${name ? '/' + encodeURIComponent(name) : ''}`

async function getList<T>(doctype: string, fields: string[], options: {
  start: number
  limit: number
  order: string
  filters?: ListFilter[]
}) {
  const query = new URLSearchParams({
    fields: JSON.stringify(fields),
    limit_start: String(options.start),
    limit_page_length: String(options.limit),
    order_by: options.order
  })
  if (options.filters?.length) query.set('filters', JSON.stringify(options.filters))
  const response = await frappeRequest<{ data: T[] }>(`${resource(doctype)}?${query}`)
  if (!Array.isArray(response?.data)) throw new Error('Invalid Frappe list response')
  return response.data
}

async function listAll<T>(doctype: string, fields: string[], filters?: ListFilter[]) {
  const limit = 100
  const rows: T[] = []
  for (let start = 0; ; start += limit) {
    const page = await getList<T>(doctype, fields, { start, limit, order: 'name asc', filters })
    rows.push(...page)
    if (page.length < limit) return rows
  }
}

async function documentRequest<T extends { name?: string }>(doctype: string, name?: string, body?: Record<string, unknown>) {
  const response = await frappeRequest<{ data: T }>(resource(doctype, name), {
    method: body ? (name ? 'PUT' : 'POST') : 'GET',
    body
  })
  if (!response?.data?.name) {
    if (body) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ذخیره از ERPNext قابل‌تأیید نیست.' })
    throw new Error('Invalid Frappe document response')
  }
  return response.data
}

async function checkPermission(doctype: 'Item' | 'Item Price', permission: 'read' | 'create' | 'write' | 'delete', name = '') {
  const query = new URLSearchParams({ doctype, docname: name, perm_type: permission })
  const result = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return result?.message?.has_permission === true || result?.message?.has_permission === 1
}

export const hasItemPermission = (permission: 'read' | 'create' | 'write' | 'delete', name = '') =>
  checkPermission('Item', permission, name)
export const hasItemPricePermission = (permission: 'read' | 'create' | 'write', name = '') =>
  checkPermission('Item Price', permission, name)

export async function listItems(options: ItemListOptions) {
  const filters: ListFilter[] = []
  if (options.group && options.group !== 'all') filters.push(['item_group', '=', options.group])
  if (options.kind === 'stock') filters.push(['is_stock_item', '=', 1])
  else if (options.kind === 'non_stock') filters.push(['is_stock_item', '=', 0])
  if (options.status === 'active') filters.push(['disabled', '=', 0])
  else if (options.status === 'disabled') filters.push(['disabled', '=', 1])

  const search = options.search.trim().replace(/[\\%_]/g, '\\$&')
  const orFilters: ListFilter[] = search ? [
    ['item_name', 'like', `%${search}%`],
    ['item_code', 'like', `%${search}%`],
    ['description', 'like', `%${search}%`]
  ] : []
  const fields = ['name', 'item_code', 'item_name', 'item_group', 'stock_uom', 'is_stock_item', 'disabled', 'has_serial_no']
  const pagination = {
    start: (options.page - 1) * ITEM_PAGE_SIZE,
    limit: ITEM_PAGE_SIZE + 1,
    order: 'modified desc, name asc'
  }
  let rows: Item[]
  if (search) {
    // Keep search input out of access-log URLs while using standard server-side or_filters.
    const response = await frappeRequest<{ message: Item[] }>('/api/method/frappe.client.get_list', {
      method: 'POST',
      body: {
        doctype: 'Item', fields, filters, or_filters: orFilters,
        limit_start: pagination.start, limit_page_length: pagination.limit, order_by: pagination.order
      }
    })
    if (!Array.isArray(response?.message)) throw new Error('Invalid Frappe list response')
    rows = response.message
  } else {
    rows = await getList<Item>('Item', fields, { ...pagination, filters })
  }
  return { rows: rows.slice(0, ITEM_PAGE_SIZE), hasNext: rows.length > ITEM_PAGE_SIZE }
}

export async function listItemGroupChoices(): Promise<string[]> {
  const rows = await listAll<{ name: string }>('Item Group', ['name'], [['is_group', '=', 0]])
  return rows.map(row => row.name)
}

export async function getPriceLists(): Promise<PriceListOption[]> {
  const rows = await listAll<PriceListOption & { enabled?: 0 | 1 }>(
    'Price List', ['name', 'buying', 'selling', 'currency', 'enabled'],
    [['enabled', '=', 1], ['currency', '=', 'IRR']]
  )
  return rows
    .filter(row => row.currency === 'IRR' && row.enabled === 1)
    .map(row => ({ name: row.name, buying: row.buying, selling: row.selling, currency: row.currency }))
}

export async function loadItemFormOptions(): Promise<ItemFormOptions> {
  // Optional Company/Global Defaults/Warehouse failures must never block Item Group and UOM loading.
  const [groupsResult, uomsResult, companiesResult, defaultsResult] = await Promise.allSettled([
    listItemGroupChoices(),
    listAll<{ name: string }>('UOM', ['name'], [['enabled', '=', 1]]).then(rows => rows.map(row => row.name)),
    listAll<{ name: string }>('Company', ['name']).then(rows => rows.map(row => row.name)),
    frappeRequest<{ data?: { default_company?: string } }>(resource('Global Defaults', 'Global Defaults'))
  ])
  const itemGroups = groupsResult.status === 'fulfilled' ? groupsResult.value : []
  const uoms = uomsResult.status === 'fulfilled' ? uomsResult.value : []
  const companies = companiesResult.status === 'fulfilled' ? companiesResult.value : []
  const defaults = defaultsResult.status === 'fulfilled' ? defaultsResult.value : null
  const defaultCompany = defaults?.data?.default_company?.trim() || companies[0] || ''
  let warehouses: string[] = []
  if (defaultCompany) {
    try {
      warehouses = (await listAll<{ name: string }>('Warehouse', ['name'], [
        ['company', '=', defaultCompany], ['is_group', '=', 0], ['disabled', '=', 0]
      ])).map(row => row.name)
    } catch {
      warehouses = []
    }
  }
  return { itemGroups, uoms, warehouses, defaultCompany }
}

export function itemFormErrors(form: ItemForm, type: ItemType = 'product'): { name: keyof ItemForm, message: string }[] {
  const noun = itemTypeLabel(type)
  const errors: { name: keyof ItemForm, message: string }[] = []
  if (!form.item_code.trim()) errors.push({ name: 'item_code', message: `کد ${noun} را وارد کنید.` })
  if (!form.item_name.trim()) errors.push({ name: 'item_name', message: `نام ${noun} را وارد کنید.` })
  if (!form.item_group) errors.push({ name: 'item_group', message: `گروه ${noun} را انتخاب کنید.` })
  else if (type === 'service' && !isServiceItemGroup(form.item_group)) {
    errors.push({ name: 'item_group', message: 'گروه خدمت را از گروه‌های خدمات انتخاب کنید.' })
  } else if (type === 'product' && isServiceItemGroup(form.item_group)) {
    errors.push({ name: 'item_group', message: 'گروه کالا نمی‌تواند از گروه‌های خدمات باشد.' })
  }
  if (!form.stock_uom) errors.push({ name: 'stock_uom', message: 'واحد اندازه‌گیری را انتخاب کنید.' })
  const image = form.image.trim()
  if (image && !isLocalItemImage(image)) {
    errors.push({ name: 'image', message: 'نشانی تصویر باید یک مسیر محلی امن با /files/ یا /private/files/ باشد.' })
  }
  return errors
}

const itemDefaultMetadata = new Set([
  'name', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx',
  'parent', 'parentfield', 'parenttype', 'doctype'
])

function cleanItemDefault(row: ItemDefaultRow): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !itemDefaultMetadata.has(key)))
}

export const getItem = (name: string) => documentRequest<Item>('Item', name)

export function saveItem(form: ItemForm, previous?: Item, type: ItemType = 'product') {
  const errors = itemFormErrors(form, type)
  if (errors.length) throw new Error(errors[0]!.message)

  // A service is always non-stock with no serial tracking and no item-default warehouse.
  const stockItem = type === 'product' && form.is_stock_item
  const hasSerial = stockItem && form.has_serial_no
  const body: Record<string, unknown> = {
    item_name: form.item_name.trim(),
    item_group: form.item_group,
    stock_uom: form.stock_uom,
    disabled: Number(form.disabled),
    is_stock_item: Number(stockItem),
    is_purchase_item: Number(form.is_purchase_item),
    is_sales_item: Number(form.is_sales_item),
    has_serial_no: Number(hasSerial),
    serial_no_series: hasSerial ? form.serial_no_series.trim() || null : null
  }
  if (!previous) body.item_code = form.item_code.trim()
  else body.modified = previous.modified

  const description = form.description.trim()
  if (!previous || description !== (previous.description ?? '')) body.description = description

  const image = form.image.trim()
  const previousImage = previous ? safeItemImage(previous.image) ?? '' : ''
  if (!previous) {
    if (image) body.image = image
  } else if (image !== previousImage) {
    body.image = image || null
  }

  const rows = (previous?.item_defaults ?? []).map(cleanItemDefault)
  const company = form.default_company.trim()
  let defaultsChanged = false
  if (type === 'service') {
    for (let index = 0; index < rows.length; index++) {
      if (rows[index]!.default_warehouse) {
        rows[index] = { ...rows[index]!, default_warehouse: null }
        defaultsChanged = true
      }
    }
  } else if (stockItem && company) {
    const index = rows.findIndex(row => row.company === company)
    const warehouse = form.default_warehouse.trim() || null
    if (index >= 0) {
      if ((rows[index]!.default_warehouse ?? null) !== warehouse) {
        rows[index] = { ...rows[index]!, default_warehouse: warehouse }
        defaultsChanged = true
      }
    } else if (warehouse) {
      rows.push({ company, default_warehouse: warehouse })
      defaultsChanged = true
    }
  }
  if (!previous) {
    if (rows.length) body.item_defaults = rows
  } else if (defaultsChanged) {
    body.item_defaults = rows
  }
  return documentRequest<Item>('Item', previous?.name, body)
}

export async function deleteItem(name: string) {
  const response = await frappeRequest<unknown>(resource('Item', name), { method: 'DELETE' })
  if (response !== 'ok') {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ حذف از ERPNext قابل‌تأیید نیست.' })
  }
}

export function itemDeleteError(error: unknown): string {
  if (error instanceof FrappeApiError && (error.kind === 'permission' || error.excType === 'PermissionError')) {
    return 'مجوز حذف کالا یا خدمت را ندارید.'
  }
  if (error instanceof FrappeApiError && error.excType === 'LinkExistsError') {
    return 'این کالا یا خدمت دارای اسناد یا اطلاعات مرتبط در ERPNext است و قابل حذف نیست. می‌توانید آن را غیرفعال کنید.'
  }
  return itemError(error, 'حذف کالا یا خدمت انجام نشد.')
}

export async function listItemPrices(itemCode: string, page = 1) {
  const fields = [
    'name', 'modified', 'item_code', 'price_list', 'price_list_rate', 'currency', 'uom',
    'valid_from', 'valid_upto', 'note', 'buying', 'selling'
  ]
  const rows = await getList<ItemPrice>('Item Price', fields, {
    start: (page - 1) * ITEM_PRICE_PAGE_SIZE,
    limit: ITEM_PRICE_PAGE_SIZE + 1,
    order: 'price_list asc, valid_from desc, name asc',
    filters: [['item_code', '=', itemCode]]
  })
  return { rows: rows.slice(0, ITEM_PRICE_PAGE_SIZE), hasNext: rows.length > ITEM_PRICE_PAGE_SIZE }
}

export async function latestPurchasePriceDate(itemCode: string, uom: string, priceLists: string[]) {
  const [price] = await getList<Pick<ItemPrice, 'valid_from'>>('Item Price', ['valid_from'], {
    start: 0,
    limit: 1,
    order: 'valid_from desc, name asc',
    filters: [
      ['item_code', '=', itemCode],
      ['uom', '=', uom],
      ['currency', '=', 'IRR'],
      ['price_list', 'in', priceLists],
      ['valid_from', 'is', 'set']
    ]
  })
  return price?.valid_from && isIsoDate(price.valid_from) ? price.valid_from : ''
}

export const NON_IRR_PRICE_MESSAGE = 'فقط فهرست‌های قیمت فعال با ارز ریال ایران (IRR) قابل مدیریت هستند.'

export function isManageableItemPrice(
  price: Pick<ItemPrice, 'price_list' | 'currency'>, priceLists: readonly PriceListOption[]
): boolean {
  return price.currency === 'IRR' && priceLists.some(list => list.name === price.price_list && list.currency === 'IRR')
}

export function itemPriceFormFromRecord(
  price: Pick<ItemPrice, 'price_list' | 'price_list_rate' | 'uom' | 'valid_from' | 'note' | 'currency'>
): ItemPriceForm {
  return {
    price_list: price.price_list,
    uom: price.uom,
    price_list_rate_toman: price.currency === 'IRR' ? tomanFromRial(price.price_list_rate) ?? '' : '',
    valid_from: price.valid_from ?? '',
    note: price.note ?? ''
  }
}

export function itemPriceFormErrors(
  form: ItemPriceForm, allowedPriceLists?: readonly PriceListOption[]
): { name: keyof ItemPriceForm, message: string }[] {
  const errors: { name: keyof ItemPriceForm, message: string }[] = []
  const listName = form.price_list.trim()
  if (!listName) errors.push({ name: 'price_list', message: 'فهرست قیمت را انتخاب کنید.' })
  else if (allowedPriceLists && !allowedPriceLists.some(list => list.name === listName && list.currency === 'IRR')) {
    errors.push({ name: 'price_list', message: NON_IRR_PRICE_MESSAGE })
  }
  if (!form.uom.trim()) errors.push({ name: 'uom', message: 'واحد را انتخاب کنید.' })
  const price = form.price_list_rate_toman.trim()
  if (!price) errors.push({ name: 'price_list_rate_toman', message: 'مبلغ را به تومان وارد کنید.' })
  else if (tomanToRial(price) === null) {
    errors.push({
      name: 'price_list_rate_toman',
      message: 'مبلغ تومان را معتبر و غیرمنفی وارد کنید؛ حداکثر یک رقم اعشار و سقف ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان مجاز است.'
    })
  }
  const validFrom = form.valid_from.trim()
  if (validFrom && !isIsoDate(validFrom)) {
    errors.push({ name: 'valid_from', message: 'تاریخ شروع اعتبار را به‌صورت YYYY-MM-DD وارد کنید.' })
  }
  return errors
}

export function saveItemPrice(
  item: Pick<Item, 'name'>, form: ItemPriceForm, previous?: ItemPrice,
  allowedPriceLists?: readonly PriceListOption[]
) {
  const errors = itemPriceFormErrors(form, allowedPriceLists)
  if (errors.length) throw new Error(errors[0]!.message)
  if (previous) {
    if (previous.currency !== 'IRR') throw new Error(NON_IRR_PRICE_MESSAGE)
    if (allowedPriceLists && !allowedPriceLists.some(list => list.name === previous.price_list && list.currency === 'IRR')) {
      throw new Error(NON_IRR_PRICE_MESSAGE)
    }
  }
  const rial = tomanToRial(form.price_list_rate_toman.trim())
  if (rial === null) throw new Error('مبلغ تومان واردشده معتبر نیست.')

  const body: Record<string, unknown> = {
    item_code: item.name,
    price_list: form.price_list.trim(),
    uom: form.uom.trim(),
    price_list_rate: rial
  }
  const validFrom = form.valid_from.trim()
  if (validFrom) body.valid_from = validFrom
  else if (previous?.valid_from) body.valid_from = null
  const note = form.note.trim()
  if (note) body.note = note
  else if (previous?.note) body.note = null
  if (previous) body.modified = previous.modified
  return documentRequest<ItemPrice>('Item Price', previous?.name, body)
}

export function isItemSaveUncertain(error: unknown): boolean {
  return error instanceof FrappeApiError && ['network', 'timeout', 'aborted', 'server'].includes(error.kind)
}

export function itemError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return fallback
  if (error.excType === 'TimestampMismatchError') {
    return 'این رکورد هم‌زمان تغییر کرده است. آخرین نسخه را باز کنید و دوباره ویرایش کنید.'
  }
  if (error.status === 404) return 'رکورد موردنظر پیدا نشد.'
  if (error.excType === 'ItemPriceDuplicateItem') {
    return 'برای این کالا با همین فهرست قیمت، واحد و تاریخ شروع قبلاً قیمتی ثبت شده است.'
  }
  if (error.excType === 'DuplicateEntryError') {
    return 'کد یا شناسهٔ واردشده با رکورد دیگری در ERPNext تداخل دارد.'
  }
  if (error.excType === 'NameError') {
    return 'کد کالای واردشده با رکورد دیگری در ERPNext تداخل دارد.'
  }
  return error.userMessage
}
