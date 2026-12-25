import { FrappeApiError, frappeRequest } from './frappeClient.ts'
import { formatLocalizedNumber, parseLocalizedNumber } from '../utils/localization.ts'
import { parseSerialInput, serialInputIssues, serialPayloadText } from '../utils/serialInput.ts'

export const INVENTORY_PAGE_SIZE = 20
export const SERIAL_PAGE_SIZE = 20
export const MOVEMENT_PAGE_SIZE = 20
export const WAREHOUSE_PAGE_SIZE = 20

export type InventoryDoctype =
  | 'Bin' | 'Stock Entry' | 'Stock Reconciliation' | 'Stock Ledger Entry' | 'Serial No'
  | 'Warehouse' | 'Item' | 'Serial and Batch Bundle' | 'Purchase Invoice'
export type InventoryPermission = 'read' | 'create' | 'write' | 'delete' | 'submit' | 'cancel'

type Filter = [field: string, operator: string, value: string | number | string[] | null]

const resource = (doctype: string, name?: string) =>
  `/api/resource/${encodeURIComponent(doctype)}${name ? '/' + encodeURIComponent(name) : ''}`

export async function hasInventoryPermission(
  doctype: InventoryDoctype, permission: InventoryPermission, name = ''
): Promise<boolean> {
  const query = new URLSearchParams({ doctype, docname: name, perm_type: permission })
  const result = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return result?.message?.has_permission === true || result?.message?.has_permission === 1
}

interface ClientListOptions {
  doctype: string
  fields: string[]
  filters?: Filter[]
  orFilters?: Filter[]
  parent?: string
  start?: number
  limit?: number
  order?: string
}

async function clientGetList<T>(options: ClientListOptions): Promise<T[]> {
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
  doctype: string, fields: string[], filters?: Filter[], order = 'name asc',
  parent?: string, orFilters?: Filter[]
): Promise<T[]> {
  const limit = 200
  const rows: T[] = []
  for (let start = 0; ; start += limit) {
    const page = await clientGetList<T>({ doctype, fields, filters, orFilters, parent, start, limit, order })
    rows.push(...page)
    if (page.length < limit) return rows
  }
}

async function clientGetCount(doctype: string, filters: Filter[]): Promise<number> {
  const response = await frappeRequest<{ message?: number | string }>('/api/method/frappe.client.get_count', {
    method: 'POST', body: { doctype, filters }
  })
  const count = Number(response?.message)
  if (!Number.isFinite(count)) throw new Error('Invalid Frappe count response')
  return count
}

async function getDocument<T>(doctype: string, name: string): Promise<T> {
  const response = await frappeRequest<{ data: T }>(resource(doctype, name))
  return response.data
}

function escapeLike(value: string) {
  return value.trim().replace(/[\\%_]/g, '\\$&')
}

// ---------- Decimal helpers (exact, no binary floating point) ----------

function decimalParts(value: string): [string, string] {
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

export function multiplyDecimalStrings(a: string, b: string): string | null {
  const [aWhole, aFraction] = decimalParts(a)
  const [bWhole, bFraction] = decimalParts(b)
  if (!/^\d+$/.test(aWhole + aFraction) || !/^\d+$/.test(bWhole + bFraction)) return null
  return decimalFromProduct(BigInt(aWhole + aFraction) * BigInt(bWhole + bFraction), aFraction.length + bFraction.length)
}

/** Serial-tracked rows require an integer stock quantity; returns null when qty/conversion is invalid or fractional. */
export function requiredSerialCount(
  qty: string | number | null | undefined, conversionFactor: string | number | null | undefined
): number | null {
  const q = parseLocalizedNumber(qty ?? '')
  const c = parseLocalizedNumber(conversionFactor ?? '1')
  if (q === null || c === null || q.startsWith('-') || c.startsWith('-')) return null
  const product = multiplyDecimalStrings(q, c)
  if (product === null || !/^\d+$/.test(product)) return null
  const count = Number(product)
  return Number.isSafeInteger(count) ? count : null
}

function numericDecimal(value: string): number {
  const parsed = parseLocalizedNumber(value)
  if (parsed === null) throw new Error('مقدار عددی واردشده معتبر نیست.')
  const number = Number(parsed)
  if (!Number.isFinite(number)) throw new Error('مقدار عددی واردشده معتبر نیست.')
  return number
}

function toRialNumber(toman: string): number | null {
  const value = parseLocalizedNumber(toman)
  if (value === null || value.startsWith('-')) return null
  const rial = convertTomanToRial(value)
  if (rial === null || rial.startsWith('-')) return null
  const number = Number(rial)
  return Number.isFinite(number) ? number : null
}

function convertTomanToRial(value: string): string | null {
  const [whole = '0', fraction = ''] = value.split('.')
  const rial = whole + (fraction[0] ?? '0') + fraction.slice(1)
  return rial.replace(/^0+(?=\d)/, '') || '0'
}

function tomanFromRial(value: unknown): string {
  const plain = typeof value === 'string' || typeof value === 'number' ? parseLocalizedNumber(value) : null
  if (plain === null || plain.startsWith('-')) return ''
  const [whole = '0', fraction = ''] = plain.split('.')
  const tomanWhole = whole.length === 1 ? '0' : whole.slice(0, -1)
  const tomanFraction = whole.slice(-1) + fraction
  const normalized = (tomanWhole + '.' + tomanFraction).replace(/\.?0+$/, '') || '0'
  return normalized
}

// ---------- Shared warehouse / reorder helpers ----------

export interface WarehouseInfo {
  name: string
  warehouse_name?: string | null
  company?: string | null
  is_group: 0 | 1
  parent_warehouse?: string | null
  disabled?: 0 | 1
  warehouse_type?: string | null
  is_rejected_warehouse?: 0 | 1
  account?: string | null
  modified?: string
}

export interface BinRecord {
  item_code: string
  warehouse: string
  actual_qty: number | string
  stock_uom?: string | null
  valuation_rate?: number | string | null
  stock_value?: number | string | null
}

export interface ReorderLevelRow {
  parent: string
  warehouse?: string | null
  warehouse_group?: string | null
  warehouse_reorder_level?: number | string | null
  warehouse_reorder_qty?: number | string | null
}

export type StockStatus = 'in' | 'out' | 'low'
export type StockStatusFilter = 'all' | StockStatus

export function warehouseAncestorGroups(warehouses: WarehouseInfo[], name: string): Set<string> {
  const byName = new Map(warehouses.map(row => [row.name, row]))
  const groups = new Set<string>()
  const guard = new Set<string>()
  let current = byName.get(name)?.parent_warehouse ?? null
  while (current && !guard.has(current)) {
    guard.add(current)
    groups.add(current)
    current = byName.get(current)?.parent_warehouse ?? null
  }
  return groups
}

/**
 * Maps each leaf warehouse to the highest valid Item Reorder level that applies to it.
 * Levels come only from ERPNext Item Reorder rows; rows without a positive level are ignored.
 */
export function reorderLevelsByWarehouse(
  reorderRows: ReorderLevelRow[], warehouses: WarehouseInfo[]
): Map<string, number> {
  const leafWarehouses = warehouses.filter(row => !row.is_group)
  const ancestors = new Map(leafWarehouses.map(row => [row.name, warehouseAncestorGroups(warehouses, row.name)]))
  const levels = new Map<string, number>()
  const apply = (warehouse: string, level: number) => {
    if (level > 0) levels.set(warehouse, Math.max(levels.get(warehouse) ?? 0, level))
  }
  for (const row of reorderRows) {
    const level = Number(row.warehouse_reorder_level ?? 0)
    if (!Number.isFinite(level) || level <= 0) continue
    if (row.warehouse) {
      if (leafWarehouses.some(warehouse => warehouse.name === row.warehouse)) apply(row.warehouse, level)
    }
    if (row.warehouse_group) {
      for (const warehouse of leafWarehouses) {
        if (warehouse.name === row.warehouse_group) continue
        if (ancestors.get(warehouse.name)?.has(row.warehouse_group)) apply(warehouse.name, level)
      }
    }
  }
  return levels
}

export interface ItemStockAggregate {
  stockUom: string
  quantity: number
  quantityByUom: { uom: string; qty: number }[]
  warehouses: { name: string; qty: number }[]
  bookValue: number
  status: StockStatus
  lowStockLevel: number | null
  lowStockWarehouse: string | null
}

/**
 * Aggregates Bin rows for one item without ever summing different UOMs together.
 * Status: out when primary stock quantity <= 0; low only when a real Item Reorder level is set
 * and 0 < quantity <= level; otherwise in.
 */
export function aggregateItemStock(
  item: { stock_uom?: string | null }, bins: BinRecord[],
  reorderLevels: Map<string, number>, options: { warehouse?: string } = {}
): ItemStockAggregate {
  const scoped = options.warehouse ? bins.filter(bin => bin.warehouse === options.warehouse) : bins
  const uomMap = new Map<string, number>()
  for (const bin of scoped) {
    const uom = bin.stock_uom || item.stock_uom || ''
    uomMap.set(uom, (uomMap.get(uom) ?? 0) + Number(bin.actual_qty ?? 0))
  }
  const quantityByUom = [...uomMap.entries()].map(([uom, qty]) => ({ uom, qty }))
  const primaryUom = item.stock_uom && uomMap.has(item.stock_uom)
    ? item.stock_uom : quantityByUom[0]?.uom ?? item.stock_uom ?? ''
  const quantity = uomMap.get(primaryUom) ?? 0
  const warehouseMap = new Map<string, number>()
  for (const bin of scoped) {
    const uom = bin.stock_uom || item.stock_uom || ''
    if (uom !== primaryUom) continue
    warehouseMap.set(bin.warehouse, (warehouseMap.get(bin.warehouse) ?? 0) + Number(bin.actual_qty ?? 0))
  }
  const warehouses = [...warehouseMap.entries()]
    .map(([name, qty]) => ({ name, qty }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const bookValue = scoped.reduce((sum, bin) => sum + Number(bin.stock_value ?? 0), 0)
  let lowStockLevel: number | null = null
  let lowStockWarehouse: string | null = null
  if (options.warehouse) {
    const level = reorderLevels.get(options.warehouse) ?? null
    if (level !== null && level > 0 && quantity > 0 && quantity <= level) {
      lowStockLevel = level
      lowStockWarehouse = options.warehouse
    }
  } else {
    for (const [warehouse, level] of [...reorderLevels.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const qty = warehouseMap.get(warehouse) ?? 0
      if (level > 0 && qty > 0 && qty <= level) {
        lowStockLevel = level
        lowStockWarehouse = warehouse
        break
      }
    }
  }
  const status: StockStatus = quantity <= 0 ? 'out' : lowStockLevel !== null ? 'low' : 'in'
  return { stockUom: primaryUom, quantity, quantityByUom, warehouses, bookValue, status, lowStockLevel, lowStockWarehouse }
}

export const stockStatusLabel = (status: StockStatus) =>
  status === 'out' ? 'بدون موجودی' : status === 'low' ? 'کم‌موجودی' : 'موجود'
export const stockStatusColor = (status: StockStatus): 'success' | 'neutral' | 'warning' =>
  status === 'out' ? 'neutral' : status === 'low' ? 'warning' : 'success'

// ---------- Stock list ----------

export interface InventoryItemChoice {
  name: string
  item_name: string
  item_group?: string
  stock_uom: string
  has_serial_no?: 0 | 1
  disabled?: 0 | 1
  image?: string | null
}

export interface StockListRow {
  item_code: string
  item_name: string
  item_group: string
  stock_uom: string
  image?: string | null
  has_serial_no: 0 | 1
  disabled: 0 | 1
  quantity: number
  quantityByUom: { uom: string; qty: number }[]
  warehouses: { name: string; qty: number }[]
  bookValue: number
  status: StockStatus
  lowStockLevel: number | null
  lowStockWarehouse: string | null
}

export interface StockSummary {
  itemCount: number
  outOfStockCount: number
  lowStockCount: number
}

export interface StockListOptions {
  company?: string
  search: string
  group: string
  warehouse: string
  status: StockStatusFilter
  page: number
}

export interface StockListResult {
  rows: StockListRow[]
  hasNext: boolean
  summary: StockSummary
}

export async function getDefaultCompany(): Promise<string> {
  const defaults = await getDocument<{ default_company?: string }>('Global Defaults', 'Global Defaults').catch(() => null)
  const fromDefaults = defaults?.default_company?.trim()
  if (fromDefaults) return fromDefaults
  const companies = await listAllClient<{ name: string }>('Company', ['name']).catch(() => [])
  return companies.length === 1 ? companies[0]!.name : ''
}

export async function listStockItems(options: StockListOptions): Promise<StockListResult> {
  const warehouse = options.warehouse && options.warehouse !== 'all' ? options.warehouse : ''
  const company = options.company?.trim() ?? ''
  const filters: Filter[] = [['is_stock_item', '=', 1]]
  if (options.group && options.group !== 'all') filters.push(['item_group', '=', options.group])
  const search = escapeLike(options.search)
  const orFilters: Filter[] = search ? [
    ['item_name', 'like', `%${search}%`],
    ['item_code', 'like', `%${search}%`]
  ] : []
  const [warehouses, rawBins, reorderRows, baseItems] = await Promise.all([
    listAllClient<WarehouseInfo>('Warehouse', ['name', 'warehouse_name', 'company', 'is_group', 'parent_warehouse', 'disabled', 'is_rejected_warehouse']),
    listAllClient<BinRecord>('Bin', ['item_code', 'warehouse', 'actual_qty', 'stock_uom', 'stock_value'],
      warehouse ? [['warehouse', '=', warehouse]] : undefined),
    listAllClient<ReorderLevelRow>('Item Reorder',
      ['parent', 'warehouse', 'warehouse_group', 'warehouse_reorder_level', 'warehouse_reorder_qty'],
      undefined, 'name asc', 'Item'),
    listAllClient<{ name: string }>('Item', ['name'], filters, 'name asc', undefined, orFilters)
  ])
  const companyWarehouses = company ? new Set(warehouses.filter(row => row.company === company).map(row => row.name)) : null
  const scopeBins = companyWarehouses
    ? rawBins.filter(bin => companyWarehouses.has(bin.warehouse) && (!warehouse || bin.warehouse === warehouse))
    : rawBins
  const binsByItem = new Map<string, BinRecord[]>()
  for (const bin of scopeBins) {
    const rows = binsByItem.get(bin.item_code)
    if (rows) rows.push(bin)
    else binsByItem.set(bin.item_code, [bin])
  }
  // Item Reorder rows are child rows keyed by parent item; levels must never leak to other items.
  const reorderRowsByItem = new Map<string, ReorderLevelRow[]>()
  for (const row of reorderRows) {
    if (!row.parent) continue
    const rows = reorderRowsByItem.get(row.parent)
    if (rows) rows.push(row)
    else reorderRowsByItem.set(row.parent, [row])
  }
  const levelsByItem = new Map<string, Map<string, number>>()
  const levelsFor = (itemCode: string) => {
    let levels = levelsByItem.get(itemCode)
    if (!levels) {
      levels = reorderLevelsByWarehouse(reorderRowsByItem.get(itemCode) ?? [], warehouses)
      levelsByItem.set(itemCode, levels)
    }
    return levels
  }
  const positiveCodes = new Set<string>()
  const outCodes = new Set<string>()
  const lowCodes = new Set<string>()
  let itemCount = 0
  for (const row of baseItems) {
    const bins = binsByItem.get(row.name)
    if (warehouse && !bins?.length) continue
    itemCount++
    const aggregate = aggregateItemStock({ stock_uom: '' }, bins ?? [], levelsFor(row.name), warehouse ? { warehouse } : {})
    if (aggregate.quantity > 0) positiveCodes.add(row.name)
    else outCodes.add(row.name)
    if (aggregate.status === 'low') lowCodes.add(row.name)
  }
  const summary: StockSummary = { itemCount, outOfStockCount: outCodes.size, lowStockCount: lowCodes.size }
  const pageFilters: Filter[] = [...filters]
  if (warehouse) {
    const warehouseCodes = [...binsByItem.keys()]
    if (!warehouseCodes.length) return { rows: [], hasNext: false, summary }
    pageFilters.push(['name', 'in', warehouseCodes])
  }
  if (options.status === 'in') {
    if (!positiveCodes.size) return { rows: [], hasNext: false, summary }
    pageFilters.push(['name', 'in', [...positiveCodes]])
  } else if (options.status === 'out') {
    if (warehouse) {
      if (!outCodes.size) return { rows: [], hasNext: false, summary }
      pageFilters.push(['name', 'in', [...outCodes]])
    } else if (positiveCodes.size) {
      pageFilters.push(['name', 'not in', [...positiveCodes]])
    }
  } else if (options.status === 'low') {
    if (!lowCodes.size) return { rows: [], hasNext: false, summary }
    pageFilters.push(['name', 'in', [...lowCodes]])
  }
  const page = await clientGetList<InventoryItemChoice>({
    doctype: 'Item',
    fields: ['name', 'item_code', 'item_name', 'item_group', 'stock_uom', 'image', 'has_serial_no', 'disabled'],
    filters: pageFilters,
    orFilters,
    start: (options.page - 1) * INVENTORY_PAGE_SIZE,
    limit: INVENTORY_PAGE_SIZE + 1,
    order: 'item_name asc, name asc'
  })
  const rows = page.slice(0, INVENTORY_PAGE_SIZE).map(item => {
    const aggregate = aggregateItemStock(item, binsByItem.get(item.name) ?? [], levelsFor(item.name), warehouse ? { warehouse } : {})
    return {
      item_code: item.name,
      item_name: item.item_name,
      item_group: item.item_group ?? '',
      stock_uom: item.stock_uom,
      image: item.image ?? null,
      has_serial_no: item.has_serial_no ? 1 : 0,
      disabled: item.disabled ? 1 : 0,
      quantity: aggregate.quantity,
      quantityByUom: aggregate.quantityByUom,
      warehouses: aggregate.warehouses,
      bookValue: aggregate.bookValue,
      status: aggregate.status,
      lowStockLevel: aggregate.lowStockLevel,
      lowStockWarehouse: aggregate.lowStockWarehouse
    } satisfies StockListRow
  })
  return { rows, hasNext: page.length > INVENTORY_PAGE_SIZE, summary }
}

export async function listStockItemChoices(): Promise<InventoryItemChoice[]> {
  return listAllClient<InventoryItemChoice>('Item', ['name', 'item_name', 'stock_uom', 'has_serial_no'],
    [['is_stock_item', '=', 1]], 'item_name asc')
}

export async function loadStockFilterOptions(company = ''): Promise<{ groups: string[]; warehouses: string[] }> {
  const [groups, warehouses] = await Promise.all([
    listAllClient<{ name: string }>('Item Group', ['name'], [['is_group', '=', 0]]),
    listAllClient<{ name: string }>('Warehouse', ['name'], company
      ? [['is_group', '=', 0], ['company', '=', company]]
      : [['is_group', '=', 0]])
  ])
  return { groups: groups.map(row => row.name), warehouses: warehouses.map(row => row.name) }
}

// ---------- Stock item inventory record ----------

export interface InventoryItemMaster {
  name: string
  item_code: string
  item_name: string
  item_group: string
  stock_uom: string
  image?: string | null
  disabled: 0 | 1
  is_stock_item: 0 | 1
  has_serial_no?: 0 | 1
  description?: string | null
  uoms?: { uom: string }[]
  item_defaults?: { company: string; default_warehouse?: string | null }[]
}

export async function getInventoryItemMaster(itemCode: string): Promise<InventoryItemMaster> {
  return getDocument<InventoryItemMaster>('Item', itemCode)
}

export interface InventoryItemRecord {
  item: InventoryItemMaster
  aggregate: ItemStockAggregate
  bins: (BinRecord & { valuation_rate?: number | string | null; stock_value?: number | string | null })[]
  reorderLevels: ReorderLevelRow[]
  movements: StockMovementRow[]
  serialCount: number | null
  permissions: { bin: boolean; sle: boolean; serial: boolean }
}

export async function getInventoryItemRecord(itemCode: string, company = ''): Promise<InventoryItemRecord> {
  const [item, rawBins, reorderRows, warehouses, movements, bin, sle, serial] = await Promise.all([
    getInventoryItemMaster(itemCode),
    listAllClient<BinRecord>('Bin', ['item_code', 'warehouse', 'actual_qty', 'stock_uom', 'valuation_rate', 'stock_value'],
      [['item_code', '=', itemCode]]),
    listAllClient<ReorderLevelRow>('Item Reorder',
      ['parent', 'warehouse', 'warehouse_group', 'warehouse_reorder_level', 'warehouse_reorder_qty'],
      [['parent', '=', itemCode]], 'name asc', 'Item'),
    listAllClient<WarehouseInfo>('Warehouse', ['name', 'is_group', 'parent_warehouse', 'company']),
    fetchMovementRows({
      company, search: '', item: itemCode, warehouse: 'all', type: 'all', dateFrom: '', dateTo: '', page: 1
    }, 8, 0),
    hasInventoryPermission('Bin', 'read').catch(() => false),
    hasInventoryPermission('Stock Ledger Entry', 'read').catch(() => false),
    hasInventoryPermission('Serial No', 'read').catch(() => false)
  ])
  const companyWarehouses = company
    ? new Set(warehouses.filter(row => row.company === company).map(row => row.name)) : null
  const bins = companyWarehouses ? rawBins.filter(row => companyWarehouses.has(row.warehouse)) : rawBins
  const serialCount = serial
    ? await clientGetCount('Serial No', [['item_code', '=', itemCode]]).catch(() => null)
    : null
  return {
    item,
    aggregate: aggregateItemStock(item, bins, reorderLevelsByWarehouse(reorderRows, warehouses)),
    bins,
    reorderLevels: reorderRows,
    movements,
    serialCount,
    permissions: { bin, sle, serial }
  }
}

export interface ItemStockSummary {
  quantity: number
  quantityByUom: { uom: string; qty: number }[]
  bookValue: number
  warehouseCount: number
  status: StockStatus
}

/** Compact real stock summary for the existing Item record page. */
export async function getItemStockSummary(itemCode: string, company = ''): Promise<ItemStockSummary> {
  const [rawBins, warehouses] = await Promise.all([
    listAllClient<BinRecord>('Bin', ['item_code', 'warehouse', 'actual_qty', 'stock_uom', 'stock_value'],
      [['item_code', '=', itemCode]]),
    company ? listAllClient<WarehouseInfo>('Warehouse', ['name', 'company'], [['company', '=', company]]) : Promise.resolve([])
  ])
  const companyWarehouses = company ? new Set(warehouses.map(row => row.name)) : null
  const bins = companyWarehouses ? rawBins.filter(row => companyWarehouses.has(row.warehouse)) : rawBins
  const aggregate = aggregateItemStock({ stock_uom: '' }, bins, new Map())
  return {
    quantity: aggregate.quantity,
    quantityByUom: aggregate.quantityByUom,
    bookValue: aggregate.bookValue,
    warehouseCount: aggregate.warehouses.length,
    status: aggregate.status
  }
}

// ---------- Serial / IMEI ----------

export type SerialStatusFilter = 'all' | 'active' | 'inactive' | 'delivered' | 'consumed'
export type SerialState = 'in_stock' | 'returned' | 'sold' | 'out' | 'consumed' | 'expired'

export interface SerialMovement {
  serial_no: string
  qty: number
  warehouse?: string | null
  voucherType: string
  voucherNo: string
  postingDatetime: string
  isOutward?: boolean
  typeOfTransaction?: string | null
}

export interface SerialNoRecord {
  name: string
  serial_no: string
  item_code: string
  item_name?: string | null
  warehouse?: string | null
  status?: string | null
  company?: string | null
  customer?: string | null
  purchase_document_no?: string | null
  modified?: string
}

export interface SerialListRow extends SerialNoRecord {
  state: SerialState
  stateLabel: string
  stateColor: 'success' | 'primary' | 'neutral' | 'warning' | 'error'
  entryDate: string | null
  purchaseDocNo: string | null
  salesDocNo: string | null
  supplier: string | null
  supplierName: string | null
}

interface SerialEntryRaw {
  serial_no: string
  qty: number | string
  warehouse?: string | null
  voucher_type: string
  voucher_no: string
  posting_datetime: string
  is_outward?: 0 | 1
  type_of_transaction?: string | null
}

async function loadSerialEntries(serialNos: string[]): Promise<SerialMovement[]> {
  if (!serialNos.length) return []
  const rows = await listAllClient<SerialEntryRaw>('Serial and Batch Entry',
    ['serial_no', 'qty', 'warehouse', 'voucher_type', 'voucher_no', 'posting_datetime', 'is_outward', 'type_of_transaction'],
    [['serial_no', 'in', serialNos], ['docstatus', '=', 1], ['is_cancelled', '=', 0]],
    'posting_datetime asc, name asc', 'Serial and Batch Bundle')
  return rows.map(row => ({
    serial_no: row.serial_no,
    qty: Number(row.qty ?? 0),
    warehouse: row.warehouse ?? null,
    voucherType: row.voucher_type,
    voucherNo: row.voucher_no,
    postingDatetime: String(row.posting_datetime ?? ''),
    isOutward: row.is_outward ? true : false,
    typeOfTransaction: row.type_of_transaction ?? null
  }))
}

function historyFor(serial: string, entries: SerialMovement[]): SerialMovement[] {
  return entries
    .filter(entry => entry.serial_no === serial)
    .sort((a, b) => a.postingDatetime.localeCompare(b.postingDatetime))
}

/**
 * Derives the device state from real ERPNext documents: stored Serial No status/warehouse/customer
 * plus active movement history. A transfer creates an out+in pair in the same voucher and is not a return.
 */
export function deriveSerialState(
  serial: Pick<SerialNoRecord, 'status' | 'warehouse' | 'customer'>,
  history: SerialMovement[]
): SerialState {
  const status = serial.status ?? ''
  if (status === 'Consumed') return 'consumed'
  if (status === 'Expired') return 'expired'
  if (status === 'Delivered') return serial.customer ? 'sold' : 'out'
  if (status === 'Inactive') return 'out'
  if (!serial.warehouse) return 'out'
  const sorted = [...history].sort((a, b) => a.postingDatetime.localeCompare(b.postingDatetime))
  const latest = sorted[sorted.length - 1]
  if (latest && latest.qty > 0) {
    const sameVoucherOutward = sorted.some(entry => entry.voucherNo === latest.voucherNo && entry.qty < 0)
    if (!sameVoucherOutward) {
      const earlierOutward = sorted.some(entry =>
        entry.qty < 0 && !(entry.voucherNo === latest.voucherNo && entry.voucherType === latest.voucherType))
      if (earlierOutward) return 'returned'
    }
  }
  return 'in_stock'
}

const serialStateMeta: Record<SerialState, { label: string; color: SerialListRow['stateColor'] }> = {
  in_stock: { label: 'در انبار', color: 'success' },
  returned: { label: 'برگشتی', color: 'primary' },
  sold: { label: 'فروخته‌شده', color: 'success' },
  out: { label: 'خارج از انبار', color: 'neutral' },
  consumed: { label: 'مصرف‌شده', color: 'warning' },
  expired: { label: 'منقضی', color: 'error' }
}
export const serialStateLabel = (state: SerialState) => serialStateMeta[state].label
export const serialStateColor = (state: SerialState) => serialStateMeta[state].color

const serialStatusFilters: Record<Exclude<SerialStatusFilter, 'all'>, string> = {
  active: 'Active', inactive: 'Inactive', delivered: 'Delivered', consumed: 'Consumed'
}

interface PurchaseDocInfo { name: string; supplier: string; supplier_name?: string | null }

async function loadPurchaseDocs(names: string[]): Promise<Map<string, PurchaseDocInfo>> {
  const unique = [...new Set(names.filter(Boolean))]
  if (!unique.length) return new Map()
  const rows = await listAllClient<PurchaseDocInfo>('Purchase Invoice', ['name', 'supplier', 'supplier_name'],
    [['name', 'in', unique]]).catch(() => [] as PurchaseDocInfo[])
  return new Map(rows.map(row => [row.name, row]))
}

function serialPurchaseInfo(row: SerialNoRecord, history: SerialMovement[]) {
  const piEntries = history.filter(entry => entry.voucherType === 'Purchase Invoice')
  const purchaseDocNo = piEntries.length ? piEntries[piEntries.length - 1]!.voucherNo : row.purchase_document_no || null
  const siEntries = history.filter(entry => entry.voucherType === 'Sales Invoice' && entry.qty < 0)
  const salesDocNo = siEntries.length ? siEntries[siEntries.length - 1]!.voucherNo : null
  const inward = history.find(entry => entry.qty > 0)
  const entryDate = inward?.postingDatetime?.slice(0, 10) ?? history[0]?.postingDatetime?.slice(0, 10) ?? null
  return { purchaseDocNo, salesDocNo, entryDate }
}

export interface SerialListOptions {
  company?: string
  search: string
  item: string
  warehouse: string
  status: SerialStatusFilter
  page: number
}

export async function listSerials(options: SerialListOptions): Promise<{ rows: SerialListRow[]; hasNext: boolean }> {
  const filters: Filter[] = []
  if (options.company?.trim()) filters.push(['company', '=', options.company.trim()])
  if (options.item && options.item !== 'all') filters.push(['item_code', '=', options.item])
  if (options.warehouse && options.warehouse !== 'all') filters.push(['warehouse', '=', options.warehouse])
  if (options.status !== 'all') filters.push(['status', '=', serialStatusFilters[options.status]])
  const search = escapeLike(options.search)
  const orFilters: Filter[] = search ? [
    ['serial_no', 'like', `%${search}%`],
    ['item_code', 'like', `%${search}%`],
    ['item_name', 'like', `%${search}%`],
    ['purchase_document_no', 'like', `%${search}%`]
  ] : []
  const page = await clientGetList<SerialNoRecord>({
    doctype: 'Serial No',
    fields: ['name', 'serial_no', 'item_code', 'item_name', 'warehouse', 'status', 'company', 'customer', 'purchase_document_no', 'modified'],
    filters, orFilters,
    start: (options.page - 1) * SERIAL_PAGE_SIZE,
    limit: SERIAL_PAGE_SIZE + 1,
    order: 'modified desc, name asc'
  })
  const rows = page.slice(0, SERIAL_PAGE_SIZE)
  const entries = await loadSerialEntries(rows.map(row => row.serial_no || row.name))
  const histories = new Map(rows.map(row => [row.serial_no || row.name, historyFor(row.serial_no || row.name, entries)]))
  const purchaseDocs = await loadPurchaseDocs(rows.flatMap(row => {
    const history = histories.get(row.serial_no || row.name) ?? []
    const pi = history.filter(entry => entry.voucherType === 'Purchase Invoice')
    return pi.length ? [pi[pi.length - 1]!.voucherNo] : []
  }))
  return {
    rows: rows.map(row => {
      const key = row.serial_no || row.name
      const history = histories.get(key) ?? []
      const state = deriveSerialState(row, history)
      const { purchaseDocNo, salesDocNo, entryDate } = serialPurchaseInfo(row, history)
      const purchase = purchaseDocNo ? purchaseDocs.get(purchaseDocNo) : undefined
      return {
        ...row,
        state,
        stateLabel: serialStateLabel(state),
        stateColor: serialStateColor(state),
        entryDate,
        purchaseDocNo,
        salesDocNo,
        supplier: purchase?.supplier ?? null,
        supplierName: purchase?.supplier_name ?? null
      }
    }),
    hasNext: page.length > SERIAL_PAGE_SIZE
  }
}

export interface SerialDetail {
  serial: SerialNoRecord
  movements: SerialMovement[]
  state: SerialState
  stateLabel: string
  stateColor: SerialListRow['stateColor']
  entryDate: string | null
  purchaseDocNo: string | null
  salesDocNo: string | null
  supplier: string | null
  supplierName: string | null
}

export async function getSerialDetail(serialNo: string): Promise<SerialDetail> {
  const [serial, entries] = await Promise.all([
    getDocument<SerialNoRecord>('Serial No', serialNo),
    loadSerialEntries([serialNo])
  ])
  const history = historyFor(serial.serial_no || serial.name || serialNo, entries)
  const state = deriveSerialState(serial, history)
  const { purchaseDocNo, salesDocNo, entryDate } = serialPurchaseInfo(serial, history)
  const purchase = purchaseDocNo ? (await loadPurchaseDocs([purchaseDocNo])).get(purchaseDocNo) : undefined
  return {
    serial,
    movements: [...history].reverse(),
    state,
    stateLabel: serialStateLabel(state),
    stateColor: serialStateColor(state),
    entryDate,
    purchaseDocNo,
    salesDocNo,
    supplier: purchase?.supplier ?? null,
    supplierName: purchase?.supplier_name ?? null
  }
}

export async function listSerialItemChoices(): Promise<InventoryItemChoice[]> {
  return listAllClient<InventoryItemChoice>('Item', ['name', 'item_name', 'item_group', 'stock_uom', 'has_serial_no'],
    [['is_stock_item', '=', 1], ['has_serial_no', '=', 1]], 'item_name asc')
}

// ---------- Stock movements (Stock Ledger Entry) ----------

export type MovementTypeFilter = 'all' | 'in' | 'out' | 'purchase' | 'reconciliation' | 'transfer'
export type MovementOperationKind = 'in' | 'out' | 'transfer' | 'adjust' | 'purchase' | 'other'

export interface StockMovementRow {
  name: string
  item_code: string
  item_name: string
  warehouse: string
  postingDate: string
  postingTime: string
  postingDatetime: string
  actualQty: number
  displayQty: number
  qtyAfter: number
  uom: string
  voucherType: string
  voucherNo: string
  voucherDetailNo: string
  operationLabel: string
  operationKind: MovementOperationKind
  sourceRoute: { name: string; params: Record<string, string> } | null
}

export interface MovementQuery {
  company?: string
  search: string
  item: string
  warehouse: string
  type: MovementTypeFilter
  dateFrom: string
  dateTo: string
  page: number
}

interface SleRaw {
  name: string
  item_code: string
  warehouse: string
  posting_date: string
  posting_time?: string | null
  posting_datetime?: string | null
  voucher_type: string
  voucher_no: string
  voucher_detail_no?: string | null
  actual_qty: number | string
  qty_after_transaction: number | string
  stock_uom?: string | null
  has_serial_no?: 0 | 1
  is_adjustment_entry?: 0 | 1
}

export function operationKindForPurpose(purpose?: string | null): StockOperationKind | null {
  if (purpose === 'Material Receipt') return 'receipt'
  if (purpose === 'Material Issue') return 'issue'
  if (purpose === 'Material Transfer') return 'transfer'
  return null
}

export function movementOperation(
  voucherType: string, purpose: string | null | undefined, actualQty: number
): { label: string; kind: MovementOperationKind } {
  if (voucherType === 'Purchase Invoice') return { label: 'خرید', kind: 'purchase' }
  if (voucherType === 'Stock Reconciliation') return { label: 'اصلاح موجودی', kind: 'adjust' }
  if (voucherType === 'Stock Entry') {
    if (purpose === 'Material Receipt') return { label: 'ورود کالا', kind: 'in' }
    if (purpose === 'Material Issue') return { label: 'خروج کالا', kind: 'out' }
    if (purpose === 'Material Transfer') return { label: 'انتقال کالا', kind: 'transfer' }
    return { label: purpose || 'سند انبار', kind: actualQty > 0 ? 'in' : actualQty < 0 ? 'out' : 'other' }
  }
  if (voucherType === 'Sales Invoice') return { label: 'فروش', kind: 'out' }
  if (voucherType === 'Delivery Note') return { label: 'تحویل فروش', kind: 'out' }
  return { label: voucherType || 'سند', kind: actualQty > 0 ? 'in' : actualQty < 0 ? 'out' : 'other' }
}

export function movementSourceRoute(
  voucherType: string, voucherNo: string, purpose?: string | null
): { name: string; params: Record<string, string> } | null {
  if (!voucherNo) return null
  if (voucherType === 'Purchase Invoice') return { name: 'purchase-record', params: { id: voucherNo } }
  if (voucherType === 'Sales Invoice') return { name: 'sales-record', params: { id: voucherNo } }
  if (voucherType === 'Stock Reconciliation') {
    return { name: 'inventory-operation', params: { kind: 'reconciliation', id: voucherNo } }
  }
  if (voucherType === 'Stock Entry') {
    return { name: 'inventory-operation', params: { kind: operationKindForPurpose(purpose) ?? 'entry', id: voucherNo } }
  }
  return null
}

async function fetchMovementRows(query: MovementQuery, limit: number, start: number): Promise<StockMovementRow[]> {
  const filters: Filter[] = [['is_cancelled', '=', 0]]
  if (query.company?.trim()) filters.push(['company', '=', query.company.trim()])
  if (query.item && query.item !== 'all') filters.push(['item_code', '=', query.item])
  if (query.warehouse && query.warehouse !== 'all') filters.push(['warehouse', '=', query.warehouse])
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateFrom)) filters.push(['posting_date', '>=', query.dateFrom])
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateTo)) filters.push(['posting_date', '<=', query.dateTo])
  if (query.type === 'in') filters.push(['actual_qty', '>', 0])
  else if (query.type === 'out') filters.push(['actual_qty', '<', 0])
  else if (query.type === 'purchase') filters.push(['voucher_type', '=', 'Purchase Invoice'])
  else if (query.type === 'reconciliation') filters.push(['voucher_type', '=', 'Stock Reconciliation'])
  else if (query.type === 'transfer') {
    const transfers = await listAllClient<{ name: string }>('Stock Entry', ['name'], [['purpose', '=', 'Material Transfer']])
    if (!transfers.length) return []
    filters.push(['voucher_no', 'in', transfers.map(row => row.name)])
  }
  const search = escapeLike(query.search)
  const orFilters: Filter[] = search ? [
    ['item_code', 'like', `%${search}%`],
    ['voucher_no', 'like', `%${search}%`]
  ] : []
  const page = await clientGetList<SleRaw>({
    doctype: 'Stock Ledger Entry',
    fields: [
      'name', 'item_code', 'warehouse', 'posting_date', 'posting_time', 'posting_datetime', 'voucher_type',
      'voucher_no', 'voucher_detail_no', 'actual_qty', 'qty_after_transaction', 'stock_uom', 'has_serial_no', 'is_adjustment_entry'
    ],
    filters, orFilters, start, limit, order: 'posting_datetime desc, creation desc, name desc'
  })
  if (!page.length) return []
  const itemCodes = [...new Set(page.map(row => row.item_code))]
  const entryNos = [...new Set(page.filter(row => row.voucher_type === 'Stock Entry').map(row => row.voucher_no))]
  const recoDetailNos = [...new Set(page
    .filter(row => row.voucher_type === 'Stock Reconciliation' && !row.has_serial_no && Number(row.actual_qty) === 0)
    .map(row => row.voucher_detail_no ?? '')
    .filter(Boolean))]
  const [items, entries, recoItems] = await Promise.all([
    listAllClient<{ name: string; item_name: string }>('Item', ['name', 'item_name'], [['name', 'in', itemCodes]])
      .catch(() => [] as { name: string; item_name: string }[]),
    entryNos.length
      ? listAllClient<{ name: string; purpose: string }>('Stock Entry', ['name', 'purpose'], [['name', 'in', entryNos]])
        .catch(() => [] as { name: string; purpose: string }[])
      : Promise.resolve([] as { name: string; purpose: string }[]),
    recoDetailNos.length
      ? listAllClient<{ name: string; quantity_difference: number | string }>('Stock Reconciliation Item',
        ['name', 'quantity_difference'], [['name', 'in', recoDetailNos]], 'name asc', 'Stock Reconciliation')
        .catch(() => [] as { name: string; quantity_difference: number | string }[])
      : Promise.resolve([] as { name: string; quantity_difference: number | string }[])
  ])
  const itemNames = new Map(items.map(row => [row.name, row.item_name]))
  const purposes = new Map(entries.map(row => [row.name, row.purpose]))
  const recoDiffs = new Map(recoItems.map(row => [row.name, Number(row.quantity_difference ?? 0)]))
  return page.map(row => {
    const actualQty = Number(row.actual_qty ?? 0)
    const purpose = row.voucher_type === 'Stock Entry' ? purposes.get(row.voucher_no) ?? null : null
    const operation = movementOperation(row.voucher_type, purpose, actualQty)
    const detailNo = row.voucher_detail_no ?? ''
    const displayQty = row.voucher_type === 'Stock Reconciliation' && !row.has_serial_no && actualQty === 0
      && recoDiffs.has(detailNo) ? recoDiffs.get(detailNo)! : actualQty
    const postingTime = row.posting_time ?? ''
    const postingDatetime = row.posting_datetime ?? (row.posting_date ? `${row.posting_date} ${postingTime}`.trim() : '')
    return {
      name: row.name,
      item_code: row.item_code,
      item_name: itemNames.get(row.item_code) ?? row.item_code,
      warehouse: row.warehouse,
      postingDate: row.posting_date,
      postingTime,
      postingDatetime,
      actualQty,
      displayQty,
      qtyAfter: Number(row.qty_after_transaction ?? 0),
      uom: row.stock_uom ?? '',
      voucherType: row.voucher_type,
      voucherNo: row.voucher_no,
      voucherDetailNo: detailNo,
      operationLabel: operation.label,
      operationKind: operation.kind,
      sourceRoute: movementSourceRoute(row.voucher_type, row.voucher_no, purpose)
    } satisfies StockMovementRow
  })
}

export async function listStockMovements(query: MovementQuery): Promise<{ rows: StockMovementRow[]; hasNext: boolean }> {
  const page = await fetchMovementRows(query, MOVEMENT_PAGE_SIZE + 1, (query.page - 1) * MOVEMENT_PAGE_SIZE)
  return { rows: page.slice(0, MOVEMENT_PAGE_SIZE), hasNext: page.length > MOVEMENT_PAGE_SIZE }
}

// ---------- Operations (Stock Entry / Stock Reconciliation) ----------

export type StockOperationKind = 'receipt' | 'issue' | 'transfer' | 'reconciliation'
export const STOCK_OPERATION_KINDS: { kind: StockOperationKind; label: string; description: string; icon: string }[] = [
  { kind: 'receipt', label: 'ورود کالا', description: 'افزودن موجودی به انبار با سند دریافت', icon: 'i-lucide-package-plus' },
  { kind: 'issue', label: 'خروج کالا', description: 'کسر موجودی از انبار با سند مصرف', icon: 'i-lucide-package-minus' },
  { kind: 'transfer', label: 'انتقال کالا', description: 'جابه‌جایی موجودی بین دو انبار', icon: 'i-lucide-arrow-left-right' },
  { kind: 'reconciliation', label: 'اصلاح موجودی', description: 'ثبت موجودی واقعی شمارش‌شده', icon: 'i-lucide-clipboard-check' }
]
export const operationKindLabel = (kind: StockOperationKind) =>
  STOCK_OPERATION_KINDS.find(row => row.kind === kind)?.label ?? kind

export interface OperationPermissions {
  stockEntry: Record<InventoryPermission, boolean>
  reconciliation: Record<InventoryPermission, boolean>
  bin: boolean
  sle: boolean
  serial: boolean
  warehouse: boolean
  warehouseCreate: boolean
  warehouseWrite: boolean
  warehouseDelete: boolean
}

export interface InventoryContext {
  company: string
  currency: string
  defaultWarehouse: string
  defaultExpenseAccount: string
  stockAdjustmentAccount: string
  costCenter: string
  perpetualInventory: boolean
  allowNegativeStock: boolean
  warehouses: WarehouseInfo[]
  operationWarehouses: string[]
  items: InventoryItemChoice[]
  fiscalYears: { name: string; year_start_date: string; year_end_date: string; disabled: 0 | 1 }[]
  permissions: OperationPermissions
  warnings: string[]
  financialIssues: string[]
}

export function emptyInventoryContext(): InventoryContext {
  const emptyPerms = (): Record<InventoryPermission, boolean> => ({
    read: false, create: false, write: false, delete: false, submit: false, cancel: false
  })
  return {
    company: '', currency: '', defaultWarehouse: '', defaultExpenseAccount: '', stockAdjustmentAccount: '',
    costCenter: '', perpetualInventory: true, allowNegativeStock: false, warehouses: [], operationWarehouses: [],
    items: [], fiscalYears: [],
    permissions: {
      stockEntry: emptyPerms(), reconciliation: emptyPerms(), bin: false, sle: false, serial: false,
      warehouse: false, warehouseCreate: false, warehouseWrite: false, warehouseDelete: false
    },
    warnings: [], financialIssues: []
  }
}

export async function loadInventoryContext(companyOverride = ''): Promise<InventoryContext> {
  const context = emptyInventoryContext()
  const defaults = await getDocument<{ default_company?: string }>('Global Defaults', 'Global Defaults').catch(() => null)
  context.company = companyOverride || defaults?.default_company?.trim() || ''
  if (!context.company) {
    const companies = await listAllClient<{ name: string }>('Company', ['name']).catch(() => [])
    if (companies.length === 1) context.company = companies[0]!.name
  }
  if (!context.company) {
    context.financialIssues.push('شرکت پیش‌فرض در Global Defaults مشخص نیست.')
    return context
  }
  const permission = (doctype: InventoryDoctype, perm: InventoryPermission) =>
    hasInventoryPermission(doctype, perm).catch(() => false)
  const [company, stock, warehouses, items, fiscalYears, perms] = await Promise.allSettled([
    getDocument<{
      default_currency?: string; default_expense_account?: string; stock_adjustment_account?: string;
      cost_center?: string; enable_perpetual_inventory?: 0 | 1
    }>('Company', context.company),
    getDocument<{ default_warehouse?: string; allow_negative_stock?: 0 | 1 }>('Stock Settings', 'Stock Settings'),
    listAllClient<WarehouseInfo>('Warehouse',
      ['name', 'warehouse_name', 'company', 'is_group', 'parent_warehouse', 'disabled', 'warehouse_type', 'is_rejected_warehouse'],
      [['company', '=', context.company]]),
    listAllClient<InventoryItemChoice>('Item', ['name', 'item_name', 'item_group', 'stock_uom', 'has_serial_no', 'image'],
      [['is_stock_item', '=', 1], ['disabled', '=', 0]], 'item_name asc'),
    listAllClient<{ name: string; year_start_date: string; year_end_date: string; disabled: 0 | 1 }>(
      'Fiscal Year', ['name', 'year_start_date', 'year_end_date', 'disabled'], [['disabled', '=', 0]]),
    Promise.all([
      permission('Stock Entry', 'read'), permission('Stock Entry', 'create'), permission('Stock Entry', 'write'),
      permission('Stock Entry', 'delete'), permission('Stock Entry', 'submit'), permission('Stock Entry', 'cancel'),
      permission('Stock Reconciliation', 'read'), permission('Stock Reconciliation', 'create'), permission('Stock Reconciliation', 'write'),
      permission('Stock Reconciliation', 'delete'), permission('Stock Reconciliation', 'submit'), permission('Stock Reconciliation', 'cancel'),
      permission('Bin', 'read'), permission('Stock Ledger Entry', 'read'), permission('Serial No', 'read'),
      permission('Warehouse', 'read'), permission('Warehouse', 'create'), permission('Warehouse', 'write'), permission('Warehouse', 'delete')
    ])
  ])
  if (company.status === 'fulfilled') {
    context.currency = company.value.default_currency?.trim() ?? ''
    context.defaultExpenseAccount = company.value.default_expense_account?.trim() ?? ''
    context.stockAdjustmentAccount = company.value.stock_adjustment_account?.trim() ?? ''
    context.costCenter = company.value.cost_center?.trim() ?? ''
    context.perpetualInventory = Boolean(company.value.enable_perpetual_inventory)
  } else context.financialIssues.push('تنظیمات حساب‌های شرکت بارگیری نشد.')
  if (stock.status === 'fulfilled') {
    context.defaultWarehouse = stock.value.default_warehouse?.trim() ?? ''
    context.allowNegativeStock = Boolean(stock.value.allow_negative_stock)
  }
  if (warehouses.status === 'fulfilled') {
    context.warehouses = warehouses.value
    context.operationWarehouses = warehouses.value
      .filter(row => !row.is_group && !row.disabled && !row.is_rejected_warehouse)
      .map(row => row.name)
  } else context.warnings.push('فهرست انبارها بارگیری نشد.')
  if (!context.operationWarehouses.includes(context.defaultWarehouse)) context.defaultWarehouse = ''
  if (items.status === 'fulfilled') context.items = items.value
  else context.warnings.push('فهرست کالاهای انبارشونده بارگیری نشد.')
  if (fiscalYears.status === 'fulfilled') context.fiscalYears = fiscalYears.value
  else context.financialIssues.push('سال‌های مالی فعال بارگیری نشدند.')
  if (context.currency && context.currency !== 'IRR') context.financialIssues.push('ارز پیش‌فرض شرکت باید ریال (IRR) باشد.')
  if (!context.currency) context.financialIssues.push('ارز پیش‌فرض شرکت مشخص نیست.')
  if (perms.status === 'fulfilled') {
    const p = perms.value
    const fill = (offset: number): Record<InventoryPermission, boolean> => ({
      read: p[offset]!, create: p[offset + 1]!, write: p[offset + 2]!, delete: p[offset + 3]!, submit: p[offset + 4]!, cancel: p[offset + 5]!
    })
    context.permissions = {
      stockEntry: fill(0), reconciliation: fill(6), bin: p[12]!, sle: p[13]!, serial: p[14]!,
      warehouse: p[15]!, warehouseCreate: p[16]!, warehouseWrite: p[17]!, warehouseDelete: p[18]!
    }
  }
  return context
}

export interface OperationItemForm {
  key: string
  name?: string
  item_code: string
  item_name: string
  qty: string
  uom: string
  stock_uom: string
  conversion_factor: string
  has_serial_no: 0 | 1
  serial_no: string
  rate_toman: string
  expense_account: string
  cost_center: string
  uom_options: { uom: string; conversion_factor: string | number }[]
}

export interface StockOperationForm {
  kind: StockOperationKind
  name: string
  modified: string
  docstatus: 0 | 1 | 2
  company: string
  date: string
  fromWarehouse: string
  toWarehouse: string
  warehouse: string
  remarks: string
  items: OperationItemForm[]
}

let operationItemSequence = 0
const nextOperationItemKey = () => `stock-operation-item-${++operationItemSequence}`

export function emptyOperationItem(defaults: Partial<OperationItemForm> = {}): OperationItemForm {
  return {
    key: nextOperationItemKey(), item_code: '', item_name: '', qty: '1', uom: '', stock_uom: '', conversion_factor: '1',
    has_serial_no: 0, serial_no: '', rate_toman: '', expense_account: '', cost_center: '', uom_options: [], ...defaults
  }
}

export function newStockOperationForm(kind: StockOperationKind, context: InventoryContext, date: string): StockOperationForm {
  return {
    kind, name: '', modified: '', docstatus: 0, company: context.company, date,
    fromWarehouse: kind === 'issue' || kind === 'transfer' ? context.defaultWarehouse : '',
    toWarehouse: kind === 'receipt' || kind === 'transfer' ? (kind === 'transfer' ? '' : context.defaultWarehouse) : '',
    warehouse: kind === 'reconciliation' ? context.defaultWarehouse : '',
    remarks: '',
    items: [emptyOperationItem({
      expense_account: kind === 'issue' ? context.defaultExpenseAccount : context.stockAdjustmentAccount,
      cost_center: context.costCenter
    })]
  }
}

export interface StockOperationItemDocument {
  name?: string
  item_code: string
  item_name?: string
  qty: number | string
  uom?: string
  stock_uom?: string | null
  conversion_factor?: number | string | null
  s_warehouse?: string | null
  t_warehouse?: string | null
  warehouse?: string | null
  basic_rate?: number | string | null
  valuation_rate?: number | string | null
  expense_account?: string | null
  cost_center?: string | null
  serial_no?: string | null
  use_serial_batch_fields?: 0 | 1
  has_serial_no?: 0 | 1
}

export interface StockOperationDocument {
  name: string
  modified: string
  docstatus: 0 | 1 | 2
  company: string
  posting_date?: string | null
  posting_time?: string | null
  purpose?: string | null
  stock_entry_type?: string | null
  from_warehouse?: string | null
  to_warehouse?: string | null
  set_warehouse?: string | null
  remarks?: string | null
  expense_account?: string | null
  cost_center?: string | null
  items: StockOperationItemDocument[]
}

export function stockOperationFromDocument(
  kind: StockOperationKind, doc: StockOperationDocument, context: InventoryContext
): StockOperationForm {
  const choices = new Map(context.items.map(row => [row.name, row]))
  const first = doc.items?.[0]
  const fromWarehouse = doc.from_warehouse || doc.items?.find(row => row.s_warehouse)?.s_warehouse || ''
  const toWarehouse = doc.to_warehouse || doc.items?.find(row => row.t_warehouse)?.t_warehouse || ''
  const warehouse = doc.set_warehouse || first?.warehouse || ''
  return {
    kind, name: doc.name, modified: doc.modified, docstatus: doc.docstatus, company: doc.company,
    date: doc.posting_date ?? '', fromWarehouse, toWarehouse, warehouse,
    remarks: doc.remarks ?? '',
    items: (doc.items ?? []).map(row => {
      const choice = choices.get(row.item_code)
      const rate = kind === 'receipt' ? row.basic_rate : kind === 'reconciliation' ? row.valuation_rate : null
      return emptyOperationItem({
        name: row.name, item_code: row.item_code, item_name: row.item_name ?? choice?.item_name ?? row.item_code,
        qty: parseLocalizedNumber(row.qty) ?? '', uom: row.uom ?? row.stock_uom ?? choice?.stock_uom ?? '',
        stock_uom: row.stock_uom ?? choice?.stock_uom ?? '', conversion_factor: parseLocalizedNumber(row.conversion_factor ?? '1') ?? '1',
        has_serial_no: row.has_serial_no ?? choice?.has_serial_no ?? (row.serial_no ? 1 : 0),
        serial_no: row.serial_no ?? '', rate_toman: rate === null || rate === undefined ? '' : tomanFromRial(rate),
        expense_account: row.expense_account ?? '', cost_center: row.cost_center ?? ''
      })
    })
  }
}

export function operationFormErrors(
  form: StockOperationForm
): { name: string; message: string }[] {
  const errors: { name: string; message: string }[] = []
  if (!form.company) errors.push({ name: 'company', message: 'شرکت مشخص نیست.' })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) errors.push({ name: 'date', message: 'تاریخ عملیات را انتخاب کنید.' })
  if (form.kind === 'receipt' && !form.toWarehouse) errors.push({ name: 'toWarehouse', message: 'انبار مقصد را انتخاب کنید.' })
  if (form.kind === 'issue' && !form.fromWarehouse) errors.push({ name: 'fromWarehouse', message: 'انبار مبدأ را انتخاب کنید.' })
  if (form.kind === 'transfer') {
    if (!form.fromWarehouse) errors.push({ name: 'fromWarehouse', message: 'انبار مبدأ را انتخاب کنید.' })
    if (!form.toWarehouse) errors.push({ name: 'toWarehouse', message: 'انبار مقصد را انتخاب کنید.' })
    if (form.fromWarehouse && form.toWarehouse && form.fromWarehouse === form.toWarehouse) {
      errors.push({ name: 'toWarehouse', message: 'انبار مبدأ و مقصد باید متفاوت باشند.' })
    }
  }
  if (form.kind === 'reconciliation' && !form.warehouse) errors.push({ name: 'warehouse', message: 'انبار اصلاح موجودی را انتخاب کنید.' })
  if (!form.items.length) errors.push({ name: 'items', message: 'حداقل یک قلم اضافه کنید.' })
  form.items.forEach((item, index) => {
    if (!item.item_code) {
      errors.push({ name: `item_code_${index}`, message: 'کالا را انتخاب کنید.' })
      return
    }
    const qty = parseLocalizedNumber(item.qty)
    const qtyNumber = qty === null ? NaN : Number(qty)
    if (form.kind === 'reconciliation') {
      if (qty === null || qtyNumber < 0) errors.push({ name: `qty_${index}`, message: 'موجودی شمارش‌شده باید معتبر و نامنفی باشد.' })
    } else if (qty === null || qtyNumber <= 0) {
      errors.push({ name: `qty_${index}`, message: 'مقدار باید بزرگ‌تر از صفر باشد.' })
    }
    if (form.kind !== 'reconciliation' && !item.uom) errors.push({ name: `uom_${index}`, message: 'واحد را انتخاب کنید.' })
    if (form.kind === 'receipt') {
      if (!item.rate_toman.trim() || toRialNumber(item.rate_toman) === null) {
        errors.push({ name: `rate_${index}`, message: 'ارزش واحد (تومان) را معتبر و غیرمنفی وارد کنید.' })
      }
    } else if (form.kind === 'reconciliation' && item.rate_toman.trim() && toRialNumber(item.rate_toman) === null) {
      errors.push({ name: `rate_${index}`, message: 'ارزش واحد (تومان) واردشده معتبر نیست.' })
    }
    if (item.has_serial_no) {
      const required = form.kind === 'reconciliation'
        ? (qty !== null && Number.isInteger(qtyNumber) && qtyNumber >= 0 ? qtyNumber : null)
        : requiredSerialCount(item.qty, item.conversion_factor)
      if (required === null) {
        errors.push({ name: `qty_${index}`, message: 'برای کالای سریال‌دار تعداد باید عدد صحیح باشد.' })
      } else {
        for (const message of serialInputIssues(item.serial_no, required)) {
          errors.push({ name: `serial_${index}`, message })
        }
      }
    }
  })
  return errors
}

export function operationSubmissionIssues(form: StockOperationForm, context: InventoryContext): string[] {
  const issues = [...context.financialIssues, ...operationFormErrors(form).map(error => error.message)]
  if (/^\d{4}-\d{2}-\d{2}$/.test(form.date) && !context.fiscalYears.some(year =>
    !year.disabled && year.year_start_date <= form.date && year.year_end_date >= form.date)) {
    issues.push('سال مالی فعال برای تاریخ عملیات وجود ندارد.')
  }
  if (context.perpetualInventory) {
    if (form.kind === 'issue') {
      if (!context.defaultExpenseAccount) issues.push('حساب هزینهٔ پیش‌فرض شرکت در ERPNext مشخص نیست.')
    } else if (!context.stockAdjustmentAccount) {
      issues.push('حساب تعدیل موجودی شرکت در ERPNext مشخص نیست.')
    }
    if (!context.costCenter) issues.push('مرکز هزینهٔ پیش‌فرض شرکت در ERPNext مشخص نیست.')
  }
  return [...new Set(issues)]
}

const stockEntryPurpose: Record<Exclude<StockOperationKind, 'reconciliation'>, string> = {
  receipt: 'Material Receipt', issue: 'Material Issue', transfer: 'Material Transfer'
}

export function stockEntryPayload(form: StockOperationForm, context: InventoryContext, previous?: StockOperationDocument): Record<string, unknown> {
  const errors = operationFormErrors(form)
  if (errors.length) throw new Error(errors[0]!.message)
  if (form.kind === 'reconciliation') throw new Error('سند اصلاح موجودی باید با Stock Reconciliation ثبت شود.')
  const purpose = stockEntryPurpose[form.kind]
  const items = form.items.map(item => {
    const payload: Record<string, unknown> = {
      ...(item.name ? { name: item.name } : {}),
      item_code: item.item_code,
      item_name: item.item_name,
      qty: numericDecimal(item.qty),
      uom: item.uom,
      stock_uom: item.stock_uom || item.uom,
      conversion_factor: numericDecimal(item.conversion_factor || '1'),
      expense_account: item.expense_account || (form.kind === 'issue' ? context.defaultExpenseAccount : context.stockAdjustmentAccount) || null,
      cost_center: item.cost_center || context.costCenter || null
    }
    if (form.kind === 'receipt') {
      payload.t_warehouse = form.toWarehouse
      payload.basic_rate = toRialNumber(item.rate_toman)
    } else if (form.kind === 'issue') {
      payload.s_warehouse = form.fromWarehouse
    } else {
      payload.s_warehouse = form.fromWarehouse
      payload.t_warehouse = form.toWarehouse
    }
    if (item.has_serial_no) {
      payload.use_serial_batch_fields = 1
      payload.serial_no = serialPayloadText(item.serial_no)
    }
    return payload
  })
  const body: Record<string, unknown> = {
    stock_entry_type: purpose,
    purpose,
    company: form.company,
    posting_date: form.date,
    remarks: form.remarks.trim() || null,
    from_warehouse: form.kind === 'issue' || form.kind === 'transfer' ? form.fromWarehouse : null,
    to_warehouse: form.kind === 'receipt' || form.kind === 'transfer' ? form.toWarehouse : null,
    items
  }
  if (previous?.name) body.modified = previous.modified
  return body
}

export function stockReconciliationPayload(form: StockOperationForm, context: InventoryContext, previous?: StockOperationDocument): Record<string, unknown> {
  const errors = operationFormErrors(form)
  if (errors.length) throw new Error(errors[0]!.message)
  if (form.kind !== 'reconciliation') throw new Error('این فرم برای سند اصلاح موجودی نیست.')
  const items = form.items.map(item => {
    const payload: Record<string, unknown> = {
      ...(item.name ? { name: item.name } : {}),
      item_code: item.item_code,
      item_name: item.item_name,
      warehouse: form.warehouse,
      qty: numericDecimal(item.qty),
      stock_uom: item.stock_uom || item.uom
    }
    if (item.rate_toman.trim()) {
      const rate = toRialNumber(item.rate_toman)
      if (rate !== null) payload.valuation_rate = rate
    }
    if (item.has_serial_no) {
      payload.use_serial_batch_fields = 1
      payload.serial_no = serialPayloadText(item.serial_no)
    }
    return payload
  })
  const body: Record<string, unknown> = {
    company: form.company,
    purpose: 'Stock Reconciliation',
    posting_date: form.date,
    set_warehouse: form.warehouse,
    expense_account: context.stockAdjustmentAccount || null,
    cost_center: context.costCenter || null,
    items
  }
  if (previous?.name) body.modified = previous.modified
  return body
}

export function stockOperationPayload(
  form: StockOperationForm, context: InventoryContext, previous?: StockOperationDocument
): { doctype: 'Stock Entry' | 'Stock Reconciliation'; body: Record<string, unknown> } {
  return form.kind === 'reconciliation'
    ? { doctype: 'Stock Reconciliation', body: stockReconciliationPayload(form, context, previous) }
    : { doctype: 'Stock Entry', body: stockEntryPayload(form, context, previous) }
}

export function stockOperationDoctype(kind: StockOperationKind): 'Stock Entry' | 'Stock Reconciliation' {
  return kind === 'reconciliation' ? 'Stock Reconciliation' : 'Stock Entry'
}

export async function getStockOperation(kind: StockOperationKind, name: string): Promise<StockOperationDocument> {
  return getDocument<StockOperationDocument>(stockOperationDoctype(kind), name)
}

export async function saveStockOperation(
  form: StockOperationForm, context: InventoryContext, previous?: StockOperationDocument
): Promise<StockOperationDocument> {
  const { doctype, body } = stockOperationPayload(form, context, previous)
  const response = await frappeRequest<{ data: StockOperationDocument }>(resource(doctype, previous?.name), {
    method: previous ? 'PUT' : 'POST', body
  })
  if (!response?.data?.name) {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ذخیره از ERPNext قابل‌تأیید نیست.' })
  }
  return response.data
}

export async function submitStockOperation(kind: StockOperationKind, document: StockOperationDocument): Promise<StockOperationDocument> {
  const response = await frappeRequest<{ message?: StockOperationDocument }>('/api/method/frappe.client.submit', {
    method: 'POST', body: { doc: { ...document, doctype: stockOperationDoctype(kind) } }
  })
  if (!response?.message?.name) {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ثبت از ERPNext قابل‌تأیید نیست.' })
  }
  return response.message
}

export async function cancelStockOperation(kind: StockOperationKind, name: string): Promise<void> {
  await frappeRequest<unknown>('/api/method/frappe.client.cancel', {
    method: 'POST', body: { doctype: stockOperationDoctype(kind), name }
  })
}

export async function deleteStockOperation(kind: StockOperationKind, document: Pick<StockOperationDocument, 'name' | 'docstatus'>) {
  if (document.docstatus !== 0) throw new Error('فقط پیش‌نویس سند انبار قابل حذف است.')
  const response = await frappeRequest<unknown>(resource(stockOperationDoctype(kind), document.name), { method: 'DELETE' })
  if (response !== 'ok') {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ حذف از ERPNext قابل‌تأیید نیست.' })
  }
}

/** Client pre-check before final submit; ERPNext still validates negative stock and serial availability. */
export async function checkOperationAvailability(form: StockOperationForm, context: InventoryContext): Promise<string[]> {
  const issues: string[] = []
  if (form.kind !== 'issue' && form.kind !== 'transfer') return issues
  const source = form.fromWarehouse
  const rows = form.items.filter(row => row.item_code)
  if (!source || !rows.length) return issues
  const codes = [...new Set(rows.map(row => row.item_code))]
  const bins = await listAllClient<BinRecord>('Bin', ['item_code', 'warehouse', 'actual_qty'],
    [['warehouse', '=', source], ['item_code', 'in', codes]]).catch(() => [] as BinRecord[])
  const quantities = new Map(bins.map(row => [row.item_code, Number(row.actual_qty ?? 0)]))
  for (const row of rows) {
    const qty = parseLocalizedNumber(row.qty)
    const factor = parseLocalizedNumber(row.conversion_factor || '1')
    if (qty === null || factor === null) continue
    const product = multiplyDecimalStrings(qty, factor)
    if (product === null) continue
    const stockQty = Number(product)
    const available = quantities.get(row.item_code) ?? 0
    if (stockQty > available + 1e-9) {
      const shown = formatLocalizedNumber(available) ?? String(available)
      issues.push(`موجودی «${row.item_name || row.item_code}» در انبار «${source}» کافی نیست (موجودی فعلی: ${shown}).`)
    }
  }
  const serialRows = rows.filter(row => row.has_serial_no)
  if (serialRows.length) {
    const serials = [...new Set(serialRows.flatMap(row => parseSerialInput(row.serial_no).unique))]
    if (serials.length) {
      const found = await listAllClient<{ name: string }>('Serial No', ['name'],
        [['name', 'in', serials], ['warehouse', '=', source], ['status', '=', 'Active']])
        .catch(() => [] as { name: string }[])
      const foundSet = new Set(found.map(row => row.name.toLowerCase()))
      const missing = serials.filter(serial => !foundSet.has(serial.toLowerCase()))
      if (missing.length) issues.push(`این شماره سریال‌ها در انبار «${source}» موجود یا فعال نیستند: ${missing.join('، ')}`)
    }
  }
  void context
  return issues
}

export interface OperationListRow {
  name: string
  kind: StockOperationKind | 'entry'
  kindLabel: string
  date: string
  warehouseLabel: string
  docstatus: 0 | 1 | 2
  statusLabel: string
  statusColor: 'success' | 'neutral' | 'error'
  modified: string
  route: { name: string; params: Record<string, string> }
}

export function operationStatusLabel(docstatus: 0 | 1 | 2) {
  return docstatus === 0 ? 'پیش‌نویس' : docstatus === 1 ? 'ثبت‌شده' : 'لغوشده'
}
export function operationStatusColor(docstatus: 0 | 1 | 2): 'success' | 'neutral' | 'error' {
  return docstatus === 0 ? 'neutral' : docstatus === 1 ? 'success' : 'error'
}

export async function listStockOperations(company: string): Promise<{ rows: OperationListRow[]; warnings: string[] }> {
  const warnings: string[] = []
  interface EntryRow {
    name: string; purpose?: string | null; stock_entry_type?: string | null; posting_date?: string | null;
    posting_time?: string | null; docstatus: 0 | 1 | 2; from_warehouse?: string | null; to_warehouse?: string | null;
    remarks?: string | null; modified: string
  }
  interface RecoRow {
    name: string; purpose?: string | null; posting_date?: string | null; posting_time?: string | null;
    docstatus: 0 | 1 | 2; set_warehouse?: string | null; modified: string
  }
  const [entries, reconciliations] = await Promise.all([
    clientGetList<EntryRow>({
      doctype: 'Stock Entry',
      fields: ['name', 'purpose', 'stock_entry_type', 'posting_date', 'posting_time', 'docstatus', 'from_warehouse', 'to_warehouse', 'remarks', 'modified'],
      filters: [['company', '=', company], ['purpose', 'in', ['Material Receipt', 'Material Issue', 'Material Transfer']]],
      start: 0, limit: 20, order: 'modified desc, name asc'
    }).catch(() => { warnings.push('فهرست اسناد ورود، خروج و انتقال بارگیری نشد یا مجوز مشاهدهٔ آن را ندارید.'); return [] as EntryRow[] }),
    clientGetList<RecoRow>({
      doctype: 'Stock Reconciliation',
      fields: ['name', 'purpose', 'posting_date', 'posting_time', 'docstatus', 'set_warehouse', 'modified'],
      filters: [['company', '=', company]],
      start: 0, limit: 20, order: 'modified desc, name asc'
    }).catch(() => { warnings.push('فهرست اسناد اصلاح موجودی بارگیری نشد یا مجوز مشاهدهٔ آن را ندارید.'); return [] as RecoRow[] })
  ])
  const mapped: OperationListRow[] = [
    ...entries.map(row => {
      const kind: StockOperationKind | 'entry' = operationKindForPurpose(row.purpose) ?? 'entry'
      const warehouseLabel = kind === 'transfer'
        ? `از ${row.from_warehouse || '—'} به ${row.to_warehouse || '—'}`
        : kind === 'receipt' ? row.to_warehouse || '—' : row.from_warehouse || '—'
      return {
        name: row.name, kind, kindLabel: kind === 'entry' ? row.purpose || 'سند انبار' : operationKindLabel(kind),
        date: row.posting_date ?? '', warehouseLabel, docstatus: row.docstatus,
        statusLabel: operationStatusLabel(row.docstatus), statusColor: operationStatusColor(row.docstatus),
        modified: `${row.posting_date ?? ''} ${row.posting_time ?? ''} ${row.modified}`.trim(),
        route: { name: 'inventory-operation', params: { kind, id: row.name } }
      }
    }),
    ...reconciliations.map(row => ({
      name: row.name, kind: 'reconciliation' as const, kindLabel: operationKindLabel('reconciliation'),
      date: row.posting_date ?? '', warehouseLabel: row.set_warehouse || '—', docstatus: row.docstatus,
      statusLabel: operationStatusLabel(row.docstatus), statusColor: operationStatusColor(row.docstatus),
      modified: `${row.posting_date ?? ''} ${row.posting_time ?? ''} ${row.modified}`.trim(),
      route: { name: 'inventory-operation', params: { kind: 'reconciliation', id: row.name } }
    }))
  ]
  mapped.sort((a, b) => b.modified.localeCompare(a.modified))
  return { rows: mapped.slice(0, 20), warnings }
}

// ---------- Warehouses ----------

export interface WarehouseListOptions {
  search: string
  company: string
  page: number
}

export async function listWarehouses(options: WarehouseListOptions): Promise<{ rows: WarehouseInfo[]; hasNext: boolean }> {
  const filters: Filter[] = []
  if (options.company && options.company !== 'all') filters.push(['company', '=', options.company])
  const search = escapeLike(options.search)
  const orFilters: Filter[] = search ? [
    ['name', 'like', `%${search}%`],
    ['warehouse_name', 'like', `%${search}%`],
    ['company', 'like', `%${search}%`]
  ] : []
  const page = await clientGetList<WarehouseInfo>({
    doctype: 'Warehouse',
    fields: ['name', 'warehouse_name', 'company', 'is_group', 'parent_warehouse', 'disabled', 'warehouse_type', 'is_rejected_warehouse', 'account'],
    filters, orFilters,
    start: (options.page - 1) * WAREHOUSE_PAGE_SIZE,
    limit: WAREHOUSE_PAGE_SIZE + 1,
    order: 'company asc, is_group desc, name asc'
  })
  return { rows: page.slice(0, WAREHOUSE_PAGE_SIZE), hasNext: page.length > WAREHOUSE_PAGE_SIZE }
}

export interface WarehouseForm {
  warehouse_name: string
  company: string
  parent_warehouse: string
  disabled: boolean
}

export interface WarehouseFormOptions {
  companies: string[]
  groups: { name: string; company: string; disabled: 0 | 1 }[]
}

export async function loadWarehouseFormOptions(): Promise<WarehouseFormOptions> {
  const [companies, groups] = await Promise.all([
    listAllClient<{ name: string }>('Company', ['name']),
    listAllClient<{ name: string; company: string; disabled: 0 | 1 }>('Warehouse', ['name', 'company', 'disabled'], [['is_group', '=', 1]])
  ])
  return { companies: companies.map(row => row.name), groups }
}

export function warehouseFormErrors(
  form: WarehouseForm, isNew: boolean, options?: WarehouseFormOptions, isGroup = false
): { name: keyof WarehouseForm; message: string }[] {
  const errors: { name: keyof WarehouseForm; message: string }[] = []
  if (!form.warehouse_name.trim()) errors.push({ name: 'warehouse_name', message: 'نام انبار را وارد کنید.' })
  if (!form.company.trim()) errors.push({ name: 'company', message: 'شرکت را انتخاب کنید.' })
  if (isNew || !isGroup) {
    if (!form.parent_warehouse) errors.push({ name: 'parent_warehouse', message: 'گروه انبار والد را انتخاب کنید.' })
    else if (options) {
      const parent = options.groups.find(group => group.name === form.parent_warehouse)
      if (!parent || (form.company && parent.company !== form.company)) {
        errors.push({ name: 'parent_warehouse', message: 'گروه انبار والد باید متعلق به همان شرکت باشد.' })
      }
    }
  }
  return errors
}

export async function saveWarehouse(
  form: WarehouseForm, options: WarehouseFormOptions, previous?: WarehouseInfo
): Promise<WarehouseInfo> {
  const isNew = !previous
  const errors = warehouseFormErrors(form, isNew, options, Boolean(previous?.is_group))
  if (errors.length) throw new Error(errors[0]!.message)
  if (previous && !previous.is_group && form.disabled && !previous.disabled) {
    const stock = await clientGetList<{ name: string }>({
      doctype: 'Bin', fields: ['name'],
      filters: [['warehouse', '=', previous.name], ['actual_qty', '!=', 0]], limit: 1
    }).catch(() => [] as { name: string }[])
    if (stock.length) throw new Error('این انبار دارای موجودی است و قابل غیرفعال‌سازی نیست.')
  }
  const body: Record<string, unknown> = isNew
    ? {
      warehouse_name: form.warehouse_name.trim(), company: form.company,
      parent_warehouse: form.parent_warehouse, is_group: 0, disabled: Number(form.disabled)
    }
    : {
      warehouse_name: form.warehouse_name.trim(), disabled: Number(form.disabled), modified: previous.modified,
      ...(previous.is_group ? {} : { parent_warehouse: form.parent_warehouse })
    }
  const response = await frappeRequest<{ data: WarehouseInfo }>(resource('Warehouse', previous?.name), {
    method: isNew ? 'POST' : 'PUT', body
  })
  if (!response?.data?.name) {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ذخیره از ERPNext قابل‌تأیید نیست.' })
  }
  return response.data
}

export async function deleteWarehouse(warehouse: Pick<WarehouseInfo, 'name' | 'is_group'>) {
  if (!warehouse.is_group) {
    const [children, stock, ledger] = await Promise.all([
      clientGetList<{ name: string }>({ doctype: 'Warehouse', fields: ['name'], filters: [['parent_warehouse', '=', warehouse.name]], limit: 1 }).catch(() => []),
      clientGetList<{ name: string }>({ doctype: 'Bin', fields: ['name'], filters: [['warehouse', '=', warehouse.name], ['actual_qty', '!=', 0]], limit: 1 }).catch(() => []),
      clientGetList<{ name: string }>({ doctype: 'Stock Ledger Entry', fields: ['name'], filters: [['warehouse', '=', warehouse.name]], limit: 1 }).catch(() => [])
    ])
    if (children.length) throw new Error('این انبار دارای انبار زیرمجموعه است و قابل حذف نیست.')
    if (stock.length) throw new Error('این انبار دارای موجودی است و قابل حذف نیست.')
    if (ledger.length) throw new Error('برای این انبار گردش کالا ثبت شده است و قابل حذف نیست.')
  } else {
    const children = await clientGetList<{ name: string }>({
      doctype: 'Warehouse', fields: ['name'], filters: [['parent_warehouse', '=', warehouse.name]], limit: 1
    }).catch(() => [] as { name: string }[])
    if (children.length) throw new Error('این انبار گروهی دارای انبار زیرمجموعه است و قابل حذف نیست.')
  }
  const response = await frappeRequest<unknown>(resource('Warehouse', warehouse.name), { method: 'DELETE' })
  if (response !== 'ok') {
    throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ حذف از ERPNext قابل‌تأیید نیست.' })
  }
}

// ---------- Errors ----------

export function inventoryError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return error instanceof Error && error.message ? error.message : fallback
  if (error.excType === 'TimestampMismatchError') return 'این رکورد هم‌زمان تغییر کرده است. آخرین نسخه را باز کنید و دوباره تلاش کنید.'
  if (error.excType === 'LinkExistsError') return 'این رکورد با اسناد دیگر ارتباط دارد و قابل حذف نیست.'
  if (error.excType === 'NegativeStockError') return 'موجودی انبار برای این مقدار کافی نیست؛ ERPNext اجازهٔ موجودی منفی نمی‌دهد.'
  if (error.excType === 'SerialNoExistsInFutureTransactionError') {
    return 'برای این سریال سند آینده ثبت شده است؛ ابتدا سند آینده را لغو کنید.'
  }
  if (error.excType === 'SerialNoWarehouseError') return 'یکی از شماره سریال‌ها در انبار انتخاب‌شده موجود یا فعال نیست.'
  if (error.excType === 'SerialNoDuplicateError') return 'شماره سریال تکراری است و در ERPNext قابل ثبت دوباره نیست.'
  if (error.excType === 'SerialNoCannotCannotChangeError' || error.excType === 'SerialNoCannotCreateDirectError') {
    return 'وضعیت این شماره سریال فقط از طریق اسناد معتبر انبار قابل تغییر است.'
  }
  if (error.excType === 'LinkValidationError') return 'یکی از اقلام، انبارها یا شماره سریال‌های انتخاب‌شده در ERPNext معتبر نیست.'
  if (error.kind === 'permission') return 'مجوز انجام این عملیات انبار را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') return 'ارتباط با سرور ERPNext برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.'
  if (error.status === 404) return 'سند یا رکورد موردنظر پیدا نشد.'
  if (error.kind === 'validation' || error.excType === 'ValidationError') {
    return 'اطلاعات سند در ERPNext تأیید نشد؛ تعداد سریال‌ها، موجودی، انبارها و تنظیمات حساب‌ها را بررسی کنید.'
  }
  return error.userMessage
}
