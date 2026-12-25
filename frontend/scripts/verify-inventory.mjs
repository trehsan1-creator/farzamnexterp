import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173'
const out = process.env.FARZAM_INVENTORY_SHOTS || join(tmpdir(), 'farzam-inventory')
const company = 'Ati farzam Co.'

function localIso(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const today = localIso()

const warehouses = [
  { name: 'All Warehouses - AFC', warehouse_name: 'All Warehouses', company, is_group: 1, parent_warehouse: null, disabled: 0, is_rejected_warehouse: 0 },
  { name: 'Stores - AFC', warehouse_name: 'Stores', company, is_group: 0, parent_warehouse: 'All Warehouses - AFC', disabled: 0, is_rejected_warehouse: 0 },
  { name: 'Finished Goods - AFC', warehouse_name: 'Finished Goods', company, is_group: 0, parent_warehouse: 'All Warehouses - AFC', disabled: 0, is_rejected_warehouse: 0 },
  { name: 'Disabled WH - AFC', warehouse_name: 'Disabled WH', company, is_group: 0, parent_warehouse: 'All Warehouses - AFC', disabled: 1, is_rejected_warehouse: 0 },
  { name: 'All Warehouses - AFCD', warehouse_name: 'All Warehouses', company: 'Ati farzam Co. (Demo)', is_group: 1, parent_warehouse: null, disabled: 0, is_rejected_warehouse: 0 },
  { name: 'Demo WH - AFCD', warehouse_name: 'Demo WH', company: 'Ati farzam Co. (Demo)', is_group: 0, parent_warehouse: 'All Warehouses - AFCD', disabled: 0, is_rejected_warehouse: 0 }
]

const baseItem = {
  item_group: 'Products', stock_uom: 'Nos', is_stock_item: 1, disabled: 0, is_purchase_item: 1,
  is_sales_item: 1, image: null, uoms: []
}
const tracker = { ...baseItem, name: 'EQ-001', item_code: 'EQ-001', item_name: 'دستگاه ردیاب', has_serial_no: 1 }
const cable = { ...baseItem, name: 'CABLE-01', item_code: 'CABLE-01', item_name: 'کابل اتصال', has_serial_no: 0 }
const zero = { ...baseItem, name: 'ZERO-01', item_code: 'ZERO-01', item_name: 'کالای بدون موجودی', has_serial_no: 0 }
const service = {
  ...baseItem, name: 'SVC-01', item_code: 'SVC-01', item_name: 'خدمات نصب', item_group: 'Services',
  is_stock_item: 0, is_sales_item: 1, is_purchase_item: 1, has_serial_no: 0
}
const fillers = Array.from({ length: 21 }, (_, index) => {
  const code = `FILL-${String(index + 1).padStart(2, '0')}`
  return { ...baseItem, name: code, item_code: code, item_name: `کالای تکمیلی ${String(index + 1).padStart(2, '0')}`, has_serial_no: 0 }
})
const items = [tracker, cable, zero, service, ...fillers]

const bins = [
  { item_code: 'EQ-001', warehouse: 'Stores - AFC', actual_qty: 2, stock_uom: 'Nos', valuation_rate: 500000, stock_value: 1000000 },
  { item_code: 'EQ-001', warehouse: 'Finished Goods - AFC', actual_qty: 1, stock_uom: 'Nos', valuation_rate: 500000, stock_value: 500000 },
  { item_code: 'CABLE-01', warehouse: 'Stores - AFC', actual_qty: 40, stock_uom: 'Nos', valuation_rate: 10000, stock_value: 400000 },
  { item_code: 'EQ-001', warehouse: 'Demo WH - AFCD', actual_qty: 99, stock_uom: 'Nos', valuation_rate: 1, stock_value: 99 }
]
const reorderLevels = [
  { parent: 'CABLE-01', warehouse: 'Stores - AFC', warehouse_group: null, warehouse_reorder_level: 50, warehouse_reorder_qty: 100 }
]

const serials = [
  { name: 'SN-0001', serial_no: 'SN-0001', item_code: 'EQ-001', item_name: 'دستگاه ردیاب', warehouse: 'Stores - AFC', status: 'Active', company, customer: null, purchase_document_no: 'ACC-PINV-2026-00001', modified: '2026-12-20 10:00:00' },
  { name: 'SN-0002', serial_no: 'SN-0002', item_code: 'EQ-001', item_name: 'دستگاه ردیاب', warehouse: 'Finished Goods - AFC', status: 'Active', company, customer: null, purchase_document_no: 'ACC-PINV-2026-00001', modified: '2026-12-21 09:00:00' },
  { name: 'SN-0003', serial_no: 'SN-0003', item_code: 'EQ-001', item_name: 'دستگاه ردیاب', warehouse: null, status: 'Delivered', company, customer: 'CUST-01', purchase_document_no: 'ACC-PINV-2026-00001', modified: '2026-12-23 14:00:00' },
  { name: 'SN-0004', serial_no: 'SN-0004', item_code: 'EQ-001', item_name: 'دستگاه ردیاب', warehouse: null, status: 'Consumed', company, customer: null, purchase_document_no: 'ACC-PINV-2026-00001', modified: '2026-12-24 08:00:00' }
]
const serialEntries = [
  { serial_no: 'SN-0001', qty: 1, warehouse: 'Stores - AFC', voucher_type: 'Purchase Invoice', voucher_no: 'ACC-PINV-2026-00001', posting_datetime: '2026-12-20 10:00:00', is_outward: 0, type_of_transaction: 'Inward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0002', qty: 1, warehouse: 'Stores - AFC', voucher_type: 'Purchase Invoice', voucher_no: 'ACC-PINV-2026-00001', posting_datetime: '2026-12-20 10:00:00', is_outward: 0, type_of_transaction: 'Inward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0002', qty: -1, warehouse: 'Stores - AFC', voucher_type: 'Stock Entry', voucher_no: 'MAT-STE-2026-00001', posting_datetime: '2026-12-21 09:00:00', is_outward: 1, type_of_transaction: 'Outward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0002', qty: 1, warehouse: 'Finished Goods - AFC', voucher_type: 'Stock Entry', voucher_no: 'MAT-STE-2026-00001', posting_datetime: '2026-12-21 09:00:00', is_outward: 0, type_of_transaction: 'Inward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0003', qty: 1, warehouse: 'Stores - AFC', voucher_type: 'Purchase Invoice', voucher_no: 'ACC-PINV-2026-00001', posting_datetime: '2026-12-20 10:00:00', is_outward: 0, type_of_transaction: 'Inward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0003', qty: -1, warehouse: 'Stores - AFC', voucher_type: 'Sales Invoice', voucher_no: 'ACC-SINV-2026-00001', posting_datetime: '2026-12-23 14:00:00', is_outward: 1, type_of_transaction: 'Outward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0004', qty: 1, warehouse: 'Stores - AFC', voucher_type: 'Purchase Invoice', voucher_no: 'ACC-PINV-2026-00001', posting_datetime: '2026-12-20 10:00:00', is_outward: 0, type_of_transaction: 'Inward', docstatus: 1, is_cancelled: 0 },
  { serial_no: 'SN-0004', qty: -1, warehouse: 'Stores - AFC', voucher_type: 'Stock Entry', voucher_no: 'MAT-STE-2026-00002', posting_datetime: '2026-12-24 08:00:00', is_outward: 1, type_of_transaction: 'Outward', docstatus: 1, is_cancelled: 0 }
]

const stockEntries = [
  {
    name: 'MAT-STE-2026-00001', modified: '2026-12-21 09:00:00', doctype: 'Stock Entry', docstatus: 1, company,
    purpose: 'Material Transfer', stock_entry_type: 'Material Transfer', posting_date: '2026-12-21', posting_time: '09:00:00',
    from_warehouse: 'Stores - AFC', to_warehouse: 'Finished Goods - AFC', remarks: 'انتقال آزمایشی',
    items: [{ name: 'STE-1-ROW', item_code: 'EQ-001', item_name: 'دستگاه ردیاب', qty: 1, uom: 'Nos', stock_uom: 'Nos', conversion_factor: 1, s_warehouse: 'Stores - AFC', t_warehouse: 'Finished Goods - AFC', serial_no: 'SN-0002', use_serial_batch_fields: 1 }]
  },
  {
    name: 'MAT-STE-2026-00002', modified: '2026-12-24 08:00:00', doctype: 'Stock Entry', docstatus: 1, company,
    purpose: 'Material Issue', stock_entry_type: 'Material Issue', posting_date: '2026-12-24', posting_time: '08:00:00',
    from_warehouse: 'Stores - AFC', to_warehouse: null, remarks: 'مصرف آزمایشی',
    items: [{ name: 'STE-2-ROW', item_code: 'CABLE-01', item_name: 'کابل اتصال', qty: 5, uom: 'Nos', stock_uom: 'Nos', conversion_factor: 1, s_warehouse: 'Stores - AFC', serial_no: null }]
  },
  {
    name: 'MAT-STE-2026-00003', modified: '2026-12-25 09:00:00', doctype: 'Stock Entry', docstatus: 0, company,
    purpose: 'Material Receipt', stock_entry_type: 'Material Receipt', posting_date: '2026-12-25', posting_time: '09:00:00',
    from_warehouse: null, to_warehouse: 'Stores - AFC', remarks: 'پیش‌نویس آزمایشی',
    items: [{ name: 'STE-3-ROW', item_code: 'CABLE-01', item_name: 'کابل اتصال', qty: 2, uom: 'Nos', stock_uom: 'Nos', conversion_factor: 1, t_warehouse: 'Stores - AFC', basic_rate: 10000 }]
  }
]
const reconciliations = [
  {
    name: 'MAT-RECO-2026-00001', modified: '2026-12-22 11:30:00', doctype: 'Stock Reconciliation', docstatus: 1, company,
    purpose: 'Stock Reconciliation', posting_date: '2026-12-22', posting_time: '11:30:00', set_warehouse: 'Stores - AFC',
    expense_account: 'Stock Adjustment - AFC', cost_center: 'Main - AFC', remarks: '',
    items: [{ name: 'RECO-ROW-1', item_code: 'CABLE-01', item_name: 'کابل اتصال', warehouse: 'Stores - AFC', qty: 40, stock_uom: 'Nos', quantity_difference: 40, current_qty: 0 }]
  }
]
const stockLedger = [
  { name: 'SLE-1', company, item_code: 'EQ-001', warehouse: 'Stores - AFC', posting_date: '2026-12-20', posting_time: '10:00:00', posting_datetime: '2026-12-20 10:00:00', voucher_type: 'Purchase Invoice', voucher_no: 'ACC-PINV-2026-00001', voucher_detail_no: 'PI-ROW-1', actual_qty: 2, qty_after_transaction: 2, stock_uom: 'Nos', has_serial_no: 1, is_adjustment_entry: 0, is_cancelled: 0 },
  { name: 'SLE-2', company, item_code: 'EQ-001', warehouse: 'Stores - AFC', posting_date: '2026-12-21', posting_time: '09:00:00', posting_datetime: '2026-12-21 09:00:00', voucher_type: 'Stock Entry', voucher_no: 'MAT-STE-2026-00001', voucher_detail_no: 'STE-1-ROW', actual_qty: -1, qty_after_transaction: 1, stock_uom: 'Nos', has_serial_no: 1, is_adjustment_entry: 0, is_cancelled: 0 },
  { name: 'SLE-3', company, item_code: 'EQ-001', warehouse: 'Finished Goods - AFC', posting_date: '2026-12-21', posting_time: '09:00:00', posting_datetime: '2026-12-21 09:00:00', voucher_type: 'Stock Entry', voucher_no: 'MAT-STE-2026-00001', voucher_detail_no: 'STE-1-ROW', actual_qty: 1, qty_after_transaction: 1, stock_uom: 'Nos', has_serial_no: 1, is_adjustment_entry: 0, is_cancelled: 0 },
  { name: 'SLE-4', company, item_code: 'CABLE-01', warehouse: 'Stores - AFC', posting_date: '2026-12-22', posting_time: '11:30:00', posting_datetime: '2026-12-22 11:30:00', voucher_type: 'Stock Reconciliation', voucher_no: 'MAT-RECO-2026-00001', voucher_detail_no: 'RECO-ROW-1', actual_qty: 0, qty_after_transaction: 40, stock_uom: 'Nos', has_serial_no: 0, is_adjustment_entry: 0, is_cancelled: 0 },
  { name: 'SLE-5', company, item_code: 'EQ-001', warehouse: 'Stores - AFC', posting_date: '2026-12-23', posting_time: '14:00:00', posting_datetime: '2026-12-23 14:00:00', voucher_type: 'Sales Invoice', voucher_no: 'ACC-SINV-2026-00001', voucher_detail_no: 'SI-ROW-1', actual_qty: -1, qty_after_transaction: 0, stock_uom: 'Nos', has_serial_no: 1, is_adjustment_entry: 0, is_cancelled: 0 },
  { name: 'SLE-6', company, item_code: 'CABLE-01', warehouse: 'Stores - AFC', posting_date: '2026-12-24', posting_time: '08:15:00', posting_datetime: '2026-12-24 08:15:00', voucher_type: 'Stock Entry', voucher_no: 'MAT-STE-2026-00002', voucher_detail_no: 'STE-2-ROW', actual_qty: -5, qty_after_transaction: 35, stock_uom: 'Nos', has_serial_no: 0, is_adjustment_entry: 0, is_cancelled: 0 }
]
const purchaseInvoices = [
  { name: 'ACC-PINV-2026-00001', supplier: 'SUP-01', supplier_name: 'تأمین‌کنندهٔ آزمایشی', company, currency: 'IRR', docstatus: 1, posting_date: '2026-12-20', set_warehouse: 'Stores - AFC', update_stock: 1, bill_no: '', remarks: '', taxes_and_charges: '', taxes: [], items: [], net_total: 0, grand_total: 0, outstanding_amount: 0 }
]
const supplier = { name: 'SUP-01', supplier_name: 'تأمین‌کنندهٔ آزمایشی', default_currency: 'IRR', default_price_list: '', disabled: 0 }
const vat = 'ارزش افزوده ۱۰٪ - آزمایشی'
const tax = { description: 'ارزش افزوده ۱۰٪', charge_type: 'On Net Total', rate: 10, add_deduct_tax: 'Add', category: 'Total', account_head: 'VAT - TEST' }

function matchesFilters(row, filters) {
  return filters.every(([field, operator, value]) => {
    const actual = row[field]
    if (operator === 'in') return Array.isArray(value) && value.includes(actual)
    if (operator === 'not in') return Array.isArray(value) && !value.includes(actual)
    if (operator === '!=') return actual !== value
    if (operator === '>') return Number(actual) > Number(value)
    if (operator === '<') return Number(actual) < Number(value)
    if (operator === '>=') return Number(actual) >= Number(value)
    if (operator === '<=') return Number(actual) <= Number(value)
    if (operator === 'like') {
      const needle = String(value).replace(/%/g, '').replace(/\\([\\%_])/g, '$1').toLowerCase()
      return String(actual ?? '').toLowerCase().includes(needle)
    }
    return actual === value || String(actual ?? '') === String(value)
  })
}

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* use the existing browser tooling */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

async function mock(context) {
  const unexpected = []
  const calls = []
  const permissionCalls = []
  const denied = new Set()
  const failures = new Set()
  let stockEntrySeq = 10
  let recoSeq = 10
  let purchaseSeq = 10
  const catalog = {
    'Warehouse': warehouses, 'Bin': bins, 'Item Reorder': reorderLevels, 'Item': items,
    'Serial No': serials, 'Serial and Batch Entry': serialEntries, 'Stock Entry': stockEntries,
    'Stock Reconciliation': reconciliations, 'Stock Reconciliation Item': [{ name: 'RECO-ROW-1', quantity_difference: 40 }],
    'Stock Ledger Entry': stockLedger, 'Purchase Invoice': purchaseInvoices,
    'Supplier': [supplier], 'Item Group': [{ name: 'Products', is_group: 0 }, { name: 'Services', is_group: 0 }],
    'Company': [{ name: company }, { name: 'Ati farzam Co. (Demo)' }],
    'Price List': [{ name: 'Standard Buying', currency: 'IRR', enabled: 1, buying: 1 }],
    'Purchase Taxes and Charges Template': [{ name: vat, company, disabled: 0 }],
    'Fiscal Year': [{ name: 'Active', year_start_date: '2020-01-01', year_end_date: '2040-01-01', disabled: 0 }]
  }
  const single = {
    'Global Defaults': { default_company: company, default_currency: 'IRR' },
    'Stock Settings': { default_warehouse: 'Stores - AFC', allow_negative_stock: 0 },
    'Buying Settings': { buying_price_list: 'Standard Buying' },
    'Company': {
      name: company, default_currency: 'IRR', default_payable_account: 'Creditors - AFC',
      default_expense_account: 'Cost of Goods Sold - AFC', stock_adjustment_account: 'Stock Adjustment - AFC',
      cost_center: 'Main - AFC', enable_perpetual_inventory: 1, default_inventory_account: 'Stock In Hand - AFC',
      stock_received_but_not_billed: 'Received - AFC'
    }
  }
  const find = (type, name) => (catalog[type] ?? []).find(row => row.name === name)
  const saveEntryDoc = (type, body, existing) => {
    const prefix = type === 'Stock Entry' ? 'MAT-STE-2026-' : 'MAT-RECO-2026-'
    const seq = type === 'Stock Entry' ? stockEntrySeq++ : recoSeq++
    const name = existing?.name ?? `${prefix}${String(seq).padStart(5, '0')}`
    const saved = {
      ...(existing ?? {}), ...body, doctype: type, name, modified: '2026-12-25 12:00:00',
      docstatus: existing?.docstatus ?? 0, posting_time: existing?.posting_time ?? '12:00:00',
      items: (body.items ?? []).map((row, index) => {
        const master = find('Item', row.item_code)
        return {
          ...row, name: row.name ?? `${name}-ROW-${index}`, item_name: master?.item_name ?? row.item_code,
          stock_uom: row.stock_uom ?? master?.stock_uom ?? 'Nos', uom: row.uom ?? master?.stock_uom ?? 'Nos',
          conversion_factor: row.conversion_factor ?? 1
        }
      })
    }
    if (existing) Object.assign(existing, saved)
    else (catalog[type] ??= []).unshift(saved)
    return saved
  }

  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    if (url.origin !== new URL(base).origin) {
      unexpected.push(url.href)
      return route.abort()
    }
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token = "inventory-test";</script>' })
    if (!path.startsWith('/api/')) return route.continue()
    const reply = message => route.fulfill({ json: { message } })
    const data = result => route.fulfill({ json: { data: result } })
    if (path.endsWith('.get_logged_user')) return reply('inventory@example.invalid')
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.has_permission')) {
      const params = url.searchParams
      const doctype = params.get('doctype')
      const perm = params.get('perm_type')
      const docname = params.get('docname') || ''
      permissionCalls.push({ doctype, docname, perm })
      const blocked = denied.has(`${doctype}:${perm}`) || denied.has(`${doctype}:${perm}:${docname}`)
      return reply({ has_permission: !blocked })
    }
    if (path.endsWith('.get_count')) {
      const { doctype, filters = [] } = request.postDataJSON()
      if (failures.has(doctype)) return route.fulfill({ status: 417, json: { exc_type: 'ValidationError', message: 'Simulated failure' } })
      return reply((catalog[doctype] ?? []).filter(row => matchesFilters(row, filters)).length)
    }
    if (path.endsWith('.get_list')) {
      const { doctype, filters = [], or_filters: orFilters = [], limit_start = 0, limit_page_length = 20 } = request.postDataJSON()
      if (failures.has(doctype)) return route.fulfill({ status: 417, json: { exc_type: 'ValidationError', message: 'Simulated failure' } })
      if (!catalog[doctype]) {
        unexpected.push(`get_list ${doctype}`)
        return reply([])
      }
      const filtered = catalog[doctype].filter(row => matchesFilters(row, filters))
      const searched = orFilters.length
        ? filtered.filter(row => orFilters.some(([field, op, value]) => matchesFilters(row, [[field, op, value]])))
        : filtered
      return reply(searched.slice(limit_start, limit_start + limit_page_length))
    }
    if (path.endsWith('.get_taxes_and_charges')) {
      const { master_name } = request.postDataJSON()
      return reply(master_name === vat ? [tax] : [])
    }
    if (path.endsWith('.get_item_details')) {
      const { args } = request.postDataJSON()
      const item = find('Item', args.item_code)
      if (!item) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
      const rate = item.name === 'EQ-001' ? 100000 : 0
      return reply({
        item_code: item.name, item_name: item.item_name, description: '', stock_uom: item.stock_uom,
        uom: args.uom || item.stock_uom, conversion_factor: 1, price_list_rate: rate, rate,
        warehouse: item.is_stock_item ? 'Stores - AFC' : null, expense_account: 'Expense - AFC',
        cost_center: '', item_tax_template: ''
      })
    }
    if (path.endsWith('.submit')) {
      const { doc } = request.postDataJSON()
      const list = catalog[doc.doctype] ?? []
      const found = list.find(row => row.name === doc.name)
      if (!found) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
      if ((doc.remarks || '').includes('خطای آزمایشی')) {
        return route.fulfill({ status: 417, json: { exc_type: 'NegativeStockError', message: 'Simulated stock error' } })
      }
      Object.assign(found, doc, { docstatus: 1, modified: '2026-12-25 12:05:00' })
      calls.push({ action: 'submit', doctype: doc.doctype, name: doc.name, doc })
      return reply(found)
    }
    if (path.endsWith('.cancel')) {
      const { doctype, name } = request.postDataJSON()
      const found = find(doctype, name)
      if (!found) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
      found.docstatus = 2
      calls.push({ action: 'cancel', doctype, name })
      return reply(found)
    }
    const match = /^\/api\/resource\/([^/]+)(?:\/(.+))?$/.exec(path)
    if (match) {
      const type = decodeURIComponent(match[1])
      const name = match[2] && decodeURIComponent(match[2])
      if (method === 'GET') {
        if (single[type]) return data(single[type])
        if (type === 'Company' && name && single.Company.name === name) return data(single.Company)
        const rows = catalog[type]
        if (rows) {
          if (name) {
            const found = rows.find(row => row.name === name)
            if (!found) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
            return data(found)
          }
          return data(rows)
        }
      } else if (method === 'POST' && (type === 'Stock Entry' || type === 'Stock Reconciliation')) {
        const body = request.postDataJSON()
        const saved = saveEntryDoc(type, body)
        calls.push({ action: 'create', doctype: type, name: saved.name, body })
        return data(saved)
      } else if (method === 'PUT' && (type === 'Stock Entry' || type === 'Stock Reconciliation') && name) {
        const body = request.postDataJSON()
        const existing = find(type, name)
        if (!existing) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
        const saved = saveEntryDoc(type, body, existing)
        calls.push({ action: 'update', doctype: type, name, body })
        return data(saved)
      } else if (method === 'DELETE' && (type === 'Stock Entry' || type === 'Stock Reconciliation') && name) {
        const rows = catalog[type] ?? []
        const index = rows.findIndex(row => row.name === name)
        if (index < 0) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
        if (rows[index].docstatus !== 0) return route.fulfill({ status: 417, json: { exc_type: 'ValidationError', message: 'Submitted document' } })
        rows.splice(index, 1)
        calls.push({ action: 'delete', doctype: type, name })
        return route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify('ok') })
      } else if (method === 'POST' && type === 'Warehouse') {
        const body = request.postDataJSON()
        const suffix = body.company === company ? 'AFC' : 'AFCD'
        const created = {
          ...body, name: `${body.warehouse_name} - ${suffix}`, is_group: body.is_group ?? 0,
          disabled: body.disabled ?? 0, modified: '2026-12-25 12:00:00', is_rejected_warehouse: 0
        }
        warehouses.push(created)
        calls.push({ action: 'create-warehouse', body, name: created.name })
        return data(created)
      } else if (method === 'PUT' && type === 'Warehouse' && name) {
        const existing = find('Warehouse', name)
        if (!existing) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
        const body = request.postDataJSON()
        Object.assign(existing, body, { name: existing.name, modified: '2026-12-25 12:00:00' })
        calls.push({ action: 'update-warehouse', name, body })
        return data(existing)
      } else if (method === 'DELETE' && type === 'Warehouse' && name) {
        const index = warehouses.findIndex(row => row.name === name)
        if (index < 0) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
        warehouses.splice(index, 1)
        calls.push({ action: 'delete-warehouse', name })
        return route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify('ok') })
      } else if (method === 'POST' && type === 'Purchase Invoice') {
        const body = request.postDataJSON()
        const netTotal = body.items.reduce((sum, row) => sum + Math.round(Number(row.qty) * Number(row.rate)), 0)
        const taxes = (body.taxes || []).map((row, index) => ({ ...row, name: `new-tax-${index}`, tax_amount: Math.round(netTotal * Number(row.rate) / 100) }))
        const grandTotal = netTotal + taxes.reduce((sum, row) => sum + row.tax_amount, 0)
        const saved = {
          ...body, doctype: 'Purchase Invoice', name: `ACC-PINV-2026-${String(purchaseSeq++).padStart(5, '0')}`,
          modified: '2026-12-25 12:00:00', docstatus: 0, status: 'Draft', supplier_name: supplier.supplier_name,
          total: netTotal, net_total: netTotal, grand_total: grandTotal, base_grand_total: grandTotal,
          outstanding_amount: grandTotal, taxes,
          items: body.items.map((row, index) => {
            const master = find('Item', row.item_code)
            return { ...row, name: `PI-ROW-${index}`, item_name: master?.item_name ?? row.item_code, amount: Math.round(Number(row.qty) * Number(row.rate)), is_stock_item: master?.is_stock_item ?? 0 }
          })
        }
        purchaseInvoices.unshift(saved)
        calls.push({ action: 'create', doctype: 'Purchase Invoice', name: saved.name, body })
        return data(saved)
      }
    }
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 501, json: {} })
  })
  return { calls, permissionCalls, unexpected, denied, failures }
}

async function choose(scope, label, option) {
  const name = new RegExp(`^${label}\\*?$`)
  const control = scope.getByRole('combobox', { name }).or(scope.getByRole('button', { name }))
  await control.click()
  const page = typeof scope.page === 'function' ? scope.page() : scope
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function expectText(locator, fragment) {
  await locator.filter({ hasText: fragment }).waitFor()
}

async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'horizontal page overflow')
}

async function verify(browser, width, theme) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' })
  try {
    const { calls, permissionCalls, unexpected, denied, failures } = await mock(context)
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    await page.addInitScript(value => localStorage.setItem('farzam-playground-theme', value), theme)
    const layout = width < 768 ? 'cards' : 'table'
    const heavy = width === 1440 && theme === 'light'

    // 1. Inventory workspace + stock list
    await page.goto(`${base}/app/inventory`)
    await page.getByTestId('inventory-page').waitFor()
    const stockList = () => page.getByTestId(`inventory-stock-${layout}`)
    await stockList().waitFor()
    await stockList().getByText('کابل اتصال').first().waitFor()
    await stockList().getByText('CABLE-01').first().waitFor()
    await stockList().getByText('دستگاه ردیاب').first().waitFor()
    assert.equal(await stockList().getByText('خدمات نصب').count(), 0)
    await stockList().getByText('کم‌موجودی').first().waitFor()
    await stockList().getByText('بدون موجودی').first().waitFor()
    await stockList().getByText('حد سفارش مجدد: ۵۰').first().waitFor()
    await expectText(page.getByTestId('inventory-stock-summary'), '۲۴')
    await expectText(page.getByTestId('inventory-stock-summary'), '۲۲')
    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
    assert.equal(await page.locator('html').evaluate(node => node.classList.contains('dark')), theme === 'dark')
    await noOverflow(page)
    await page.screenshot({ path: join(out, `stock-${width}-${theme}.png`), fullPage: true })

    if (heavy) {
      // Pagination is server-side (20 per page, 24 stock items total).
      const rows = page.getByTestId('inventory-stock-table').locator('tbody tr')
      assert.equal(await rows.count(), 20)
      await page.getByRole('button', { name: 'صفحهٔ بعد' }).click()
      await page.locator('.fz-page').filter({ hasText: '۲' }).waitFor()
      assert.equal(await rows.count(), 4)
      await page.getByRole('button', { name: 'صفحهٔ قبل' }).click()
      await page.locator('.fz-page').filter({ hasText: '۱' }).waitFor()
      // Filters: low stock only shows the item with a real Item Reorder level.
      await choose(page, 'وضعیت موجودی', 'کم‌موجودی')
      await stockList().getByText('کابل اتصال').first().waitFor()
      await stockList().getByText('دستگاه ردیاب').waitFor({ state: 'detached' })
      await choose(page, 'وضعیت موجودی', 'همه')
      await stockList().getByText('دستگاه ردیاب').first().waitFor()
    }
    await page.getByRole('searchbox', { name: 'جستجوی کالا' }).fill('CABLE')
    await stockList().getByText('کابل اتصال').first().waitFor()
    await stockList().getByText('دستگاه ردیاب').waitFor({ state: 'detached' })
    await page.getByRole('searchbox', { name: 'جستجوی کالا' }).fill('')
    await stockList().getByText('دستگاه ردیاب').first().waitFor()

    // 2. Inventory item record
    await stockList().getByRole('link', { name: /دستگاه ردیاب/ }).first().click()
    await page.waitForURL(/\/app\/inventory\/items\/EQ-001$/)
    const itemRecord = page.getByTestId('inventory-item-record')
    await itemRecord.getByRole('heading', { name: 'دستگاه ردیاب' }).waitFor()
    await expectText(itemRecord.getByTestId('inventory-item-total-quantity'), 'عدد')
    await expectText(itemRecord.getByTestId('inventory-item-book-value'), 'تومان')
    const binsBlock = itemRecord.getByTestId('inventory-item-bins')
    await expectText(binsBlock, 'Stores - AFC')
    await expectText(binsBlock, 'Finished Goods - AFC')
    assert.equal(await binsBlock.getByText('Demo WH - AFCD').count(), 0)
    await itemRecord.getByText('دارای شماره سریال / IMEI').waitFor()
    await itemRecord.getByText('تعداد سریال ثبت‌شده').waitFor()
    await itemRecord.getByText('خرید').first().waitFor()
    const masterLink = itemRecord.getByRole('link', { name: 'پروندهٔ کالا' })
    assert.ok((await masterLink.getAttribute('href'))?.includes('/app/items/EQ-001'))
    await noOverflow(page)
    await page.screenshot({ path: join(out, `item-record-${width}-${theme}.png`), fullPage: true })

    // 3. Serials / IMEI tab + detail modal
    await itemRecord.getByRole('link', { name: 'مشاهدهٔ سریال‌های این کالا' }).click()
    await page.waitForURL(/tab=serials/)
    const serialList = () => page.getByTestId(`inventory-serials-${layout}`)
    await serialList().waitFor()
    await serialList().getByText('SN-0001').first().waitFor()
    await serialList().getByText('SN-0003').first().waitFor()
    await serialList().getByText('در انبار').first().waitFor()
    await serialList().getByText('فروخته‌شده').first().waitFor()
    await serialList().getByText('مصرف‌شده').first().waitFor()
    await serialList().getByText('ACC-PINV-2026-00001').first().waitFor()
    await serialList().getByText('تأمین‌کنندهٔ آزمایشی').first().waitFor()
    await noOverflow(page)
    await page.screenshot({ path: join(out, `serials-${width}-${theme}.png`), fullPage: true })

    await serialList().getByRole('button', { name: 'مشاهده سریال SN-0001' }).first().click()
    const serialModal = page.getByRole('dialog', { name: 'جزئیات سریال / IMEI' })
    await serialModal.waitFor()
    await expectText(serialModal, 'در انبار')
    await expectText(serialModal, 'ACC-PINV-2026-00001')
    await expectText(serialModal, 'تأمین‌کنندهٔ آزمایشی')
    await expectText(serialModal, 'Purchase Invoice')
    const docLink = serialModal.getByRole('link', { name: 'ACC-PINV-2026-00001' })
    assert.ok((await docLink.getAttribute('href'))?.includes('/app/purchasing/ACC-PINV-2026-00001'))
    await page.screenshot({ path: join(out, `serial-modal-${width}-${theme}.png`), fullPage: true })
    await page.keyboard.press('Escape')
    await serialModal.waitFor({ state: 'hidden' })

    // 4. Movements tab
    await page.getByTestId('inventory-tab-movements').click()
    const movementsList = () => page.getByTestId(`inventory-movements-${layout}`)
    await movementsList().waitFor()
    // The item filter carried from the item record keeps movements scoped to that item.
    await movementsList().getByText('ACC-PINV-2026-00001').first().waitFor()
    await movementsList().getByText('MAT-STE-2026-00001').first().waitFor()
    assert.equal(await movementsList().getByText('MAT-RECO-2026-00001').count(), 0)
    await page.goto(`${base}/app/inventory?tab=movements`)
    await movementsList().waitFor()
    await movementsList().getByText('ACC-PINV-2026-00001').first().waitFor()
    await movementsList().getByText('MAT-STE-2026-00001').first().waitFor()
    await movementsList().getByText('MAT-RECO-2026-00001').first().waitFor()
    await movementsList().getByText('MAT-STE-2026-00002').first().waitFor()
    await movementsList().getByText('خرید').first().waitFor()
    await movementsList().getByText('اصلاح موجودی').first().waitFor()
    await movementsList().getByText('انتقال کالا').first().waitFor()
    await movementsList().getByText('ACC-SINV-2026-00001').first().waitFor()
    if (heavy) {
      await expectText(movementsList().locator('tr', { hasText: 'MAT-RECO-2026-00001' }).first(), '۴۰')
      await choose(page, 'نوع عملیات', 'خرید')
      await movementsList().getByText('ACC-PINV-2026-00001').first().waitFor()
      await movementsList().getByText('MAT-RECO-2026-00001').waitFor({ state: 'detached' })
      await choose(page, 'نوع عملیات', 'همه عملیات')
    }
    await noOverflow(page)
    await page.screenshot({ path: join(out, `movements-${width}-${theme}.png`), fullPage: true })

    // 5. Operations tab
    await page.getByTestId('inventory-tab-operations').click()
    const operations = page.getByTestId('inventory-operations-panel')
    await operations.getByTestId('operation-card-receipt').waitFor()
    await operations.getByTestId('operation-card-issue').waitFor()
    await operations.getByTestId('operation-card-transfer').waitFor()
    await operations.getByTestId('operation-card-reconciliation').waitFor()
    const operationsList = () => page.getByTestId(`inventory-operations-${layout}`)
    await operationsList().waitFor()
    await operationsList().getByText('MAT-STE-2026-00001').first().waitFor()
    await operationsList().getByText('MAT-RECO-2026-00001').first().waitFor()
    await operationsList().getByText('ثبت‌شده').first().waitFor()
    await noOverflow(page)
    await page.screenshot({ path: join(out, `operations-${width}-${theme}.png`), fullPage: true })

    // Operation form: receipt with serialized item and bulk serial input
    await operations.getByTestId('operation-card-receipt').click()
    await page.waitForURL(/\/app\/inventory\/operations\/receipt\/new$/)
    const operationPage = page.getByTestId('inventory-operation-page')
    await operationPage.getByRole('heading', { name: 'ورود کالا جدید' }).waitFor()
    const opRow = operationPage.getByTestId('operation-item-0')
    await choose(opRow, 'کالا', 'دستگاه ردیاب · EQ-001')
    const qtyInput = opRow.locator('input[inputmode="decimal"]').first()
    await qtyInput.fill('2')
    const serialInput = opRow.getByTestId('operation-serial-0')
    await serialInput.waitFor()
    await serialInput.fill('00SN-1\n00SN-2')
    await expectText(opRow.getByTestId('serial-count'), 'واردشده: ۲ از ۲')
    await opRow.locator('input[inputmode="decimal"]').nth(1).fill('500000')
    await noOverflow(page)
    await page.screenshot({ path: join(out, `operation-form-${width}-${theme}.png`), fullPage: true })

    if (heavy) {
      // Duplicate serial prevention (client validation, no save request).
      await serialInput.fill('00SN-1\n00SN-1')
      await opRow.getByText('شماره سریال تکراری: 00SN-1').first().waitFor()
      await operationPage.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      await opRow.getByText('شماره سریال تکراری: 00SN-1').first().waitFor()
      assert.equal(calls.filter(call => call.action === 'create' && call.doctype === 'Stock Entry').length, 0)

      // Save draft, submit, then cancel through standard ERPNext endpoints.
      await serialInput.fill('00SN-1\n00SN-2')
      await operationPage.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      await page.waitForURL(/\/app\/inventory\/operations\/receipt\/MAT-STE-2026-00010$/)
      await operationPage.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor()
      const create = calls.find(call => call.action === 'create' && call.doctype === 'Stock Entry')
      assert.ok(create, 'stock entry draft create missing')
      assert.equal(create.body.stock_entry_type, 'Material Receipt')
      assert.equal(create.body.purpose, 'Material Receipt')
      assert.equal(create.body.company, company)
      assert.equal(create.body.posting_date, today)
      assert.equal(create.body.to_warehouse, 'Stores - AFC')
      assert.equal(create.body.from_warehouse, null)
      assert.equal(create.body.items[0].item_code, 'EQ-001')
      assert.equal(create.body.items[0].qty, 2)
      assert.equal(create.body.items[0].t_warehouse, 'Stores - AFC')
      assert.equal(create.body.items[0].basic_rate, 5000000)
      assert.equal(create.body.items[0].use_serial_batch_fields, 1)
      assert.equal(create.body.items[0].serial_no, '00SN-1\n00SN-2')
      assert.equal(create.body.items[0].expense_account, 'Stock Adjustment - AFC')
      assert.equal(create.body.items[0].cost_center, 'Main - AFC')

      await operationPage.getByRole('button', { name: 'ثبت نهایی' }).click()
      const submitDialog = page.getByRole('dialog', { name: 'ثبت نهایی ورود کالا' })
      await submitDialog.waitFor()
      await submitDialog.getByRole('button', { name: 'ثبت نهایی' }).click()
      await submitDialog.waitFor({ state: 'hidden' })
      await operationPage.getByText('ثبت‌شده', { exact: true }).first().waitFor()
      await operationPage.getByRole('status').filter({ hasText: 'ثبت نهایی شد' }).waitFor()
      assert.ok(calls.some(call => call.action === 'submit' && call.doctype === 'Stock Entry' && call.name === 'MAT-STE-2026-00010'))
      assert.equal(await operationPage.getByRole('button', { name: 'ثبت نهایی' }).count(), 0)

      await operationPage.getByRole('button', { name: 'لغو سند' }).click()
      const cancelDialog = page.getByRole('dialog', { name: 'لغو ورود کالا' })
      await cancelDialog.waitFor()
      await cancelDialog.getByRole('button', { name: 'لغو سند' }).click()
      await cancelDialog.waitFor({ state: 'hidden' })
      await operationPage.getByText('لغوشده', { exact: true }).first().waitFor()
      assert.ok(calls.some(call => call.action === 'cancel' && call.doctype === 'Stock Entry' && call.name === 'MAT-STE-2026-00010'))

      // Over-issue prevention before any submit request.
      await page.goto(`${base}/app/inventory?tab=operations`)
      await page.getByTestId('operation-card-issue').waitFor()
      await page.getByTestId('operation-card-issue').click()
      await page.waitForURL(/\/app\/inventory\/operations\/issue\/new$/)
      const issuePage = page.getByTestId('inventory-operation-page')
      const issueRow = issuePage.getByTestId('operation-item-0')
      await choose(issueRow, 'کالا', 'کابل اتصال · CABLE-01')
      await issueRow.locator('input[inputmode="decimal"]').first().fill('999')
      await issuePage.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      await page.waitForURL(/\/app\/inventory\/operations\/issue\/MAT-STE-2026-00011$/)
      await issuePage.getByRole('button', { name: 'ثبت نهایی' }).click()
      await issuePage.getByRole('alert').filter({ hasText: 'موجودی «کابل اتصال» در انبار «Stores - AFC» کافی نیست' }).waitFor()
      assert.ok(!calls.some(call => call.action === 'submit' && call.name === 'MAT-STE-2026-00011'))
      // Delete draft through the record menu.
      await issuePage.getByRole('button', { name: 'عملیات سند انبار' }).click()
      await page.getByRole('menuitem', { name: 'حذف پیش‌نویس' }).click()
      const deleteDialog = page.getByRole('dialog', { name: 'حذف پیش‌نویس سند انبار' })
      await deleteDialog.waitFor()
      await deleteDialog.getByRole('button', { name: 'حذف پیش‌نویس' }).click()
      await deleteDialog.waitFor({ state: 'hidden' })
      await page.waitForURL(/\/app\/inventory\?tab=operations/)
      assert.ok(calls.some(call => call.action === 'delete' && call.doctype === 'Stock Entry' && call.name === 'MAT-STE-2026-00011'))

      // Unavailable serial out is blocked by the client pre-check.
      await page.getByTestId('operation-card-issue').waitFor()
      await page.getByTestId('operation-card-issue').click()
      await page.waitForURL(/\/app\/inventory\/operations\/issue\/new$/)
      const serialIssuePage = page.getByTestId('inventory-operation-page')
      const serialIssueRow = serialIssuePage.getByTestId('operation-item-0')
      await choose(serialIssueRow, 'کالا', 'دستگاه ردیاب · EQ-001')
      await serialIssueRow.locator('input[inputmode="decimal"]').first().fill('1')
      await serialIssueRow.getByTestId('operation-serial-0').fill('SN-0003')
      await serialIssuePage.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      await page.waitForURL(/\/app\/inventory\/operations\/issue\/MAT-STE-2026-00012$/)
      await serialIssuePage.getByRole('button', { name: 'ثبت نهایی' }).click()
      await serialIssuePage.getByRole('alert').filter({ hasText: 'SN-0003' }).waitFor()
      assert.ok(!calls.some(call => call.action === 'submit' && call.name === 'MAT-STE-2026-00012'))
    }

    // 6. Warehouses tab
    await page.goto(`${base}/app/inventory?tab=warehouses`)
    const warehousesPanel = page.getByTestId('inventory-warehouses-panel')
    const warehouseList = () => page.getByTestId(`inventory-warehouses-${layout}`)
    await warehouseList().waitFor()
    await warehouseList().getByText('Stores - AFC').first().waitFor()
    await warehouseList().getByText('گروهی').first().waitFor()
    await warehouseList().getByText('غیرفعال').first().waitFor()
    assert.equal(await warehouseList().getByText('Demo WH - AFCD').count(), 0)
    await noOverflow(page)
    await page.screenshot({ path: join(out, `warehouses-${width}-${theme}.png`), fullPage: true })

    if (heavy) {
      // View stock per warehouse switches to the stock tab filtered by warehouse.
      await page.getByRole('button', { name: 'مشاهدهٔ موجودی Stores - AFC' }).click()
      await page.waitForURL(/tab=stock/)
      await stockList().getByText('کابل اتصال').first().waitFor()
      await stockList().getByText('دستگاه ردیاب').first().waitFor()
      await stockList().getByText('کالای بدون موجودی').waitFor({ state: 'detached' })
      await page.goto(`${base}/app/inventory?tab=warehouses`)
      await warehouseList().waitFor()

      // Create and delete a warehouse through mocked standard Warehouse endpoints.
      await warehousesPanel.getByRole('button', { name: 'انبار جدید' }).click()
      const warehouseDialog = page.getByRole('dialog', { name: 'انبار جدید' })
      await warehouseDialog.waitFor()
      await warehouseDialog.getByRole('textbox', { name: /^نام انبار\*?$/ }).fill('انبار آزمایشی جدید')
      await warehouseDialog.getByRole('button', { name: 'ایجاد انبار' }).click()
      await warehouseDialog.waitFor({ state: 'hidden' })
      await warehousesPanel.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor()
      await warehouseList().getByText('انبار آزمایشی جدید - AFC').first().waitFor()
      const createdWarehouse = calls.find(call => call.action === 'create-warehouse')
      assert.ok(createdWarehouse, 'warehouse create missing')
      assert.equal(createdWarehouse.body.warehouse_name, 'انبار آزمایشی جدید')
      assert.equal(createdWarehouse.body.company, company)
      assert.equal(createdWarehouse.body.parent_warehouse, 'All Warehouses - AFC')
      assert.equal(createdWarehouse.body.is_group, 0)
      assert.equal(createdWarehouse.body.disabled, 0)

      await page.getByRole('button', { name: 'حذف انبار آزمایشی جدید - AFC' }).click()
      const deleteWarehouseDialog = page.getByRole('dialog', { name: 'حذف انبار' })
      await deleteWarehouseDialog.waitFor()
      await deleteWarehouseDialog.getByRole('button', { name: 'حذف انبار' }).click()
      await deleteWarehouseDialog.waitFor({ state: 'hidden' })
      await warehouseList().getByText('انبار آزمایشی جدید - AFC').waitFor({ state: 'detached' })
      assert.ok(calls.some(call => call.action === 'delete-warehouse' && call.name === 'انبار آزمایشی جدید - AFC'))

      // Deleting a warehouse with stock is blocked before the server call.
      await page.getByRole('button', { name: 'حذف Stores - AFC' }).click()
      const blockedDialog = page.getByRole('dialog', { name: 'حذف انبار' })
      await blockedDialog.waitFor()
      await blockedDialog.getByRole('button', { name: 'حذف انبار' }).click()
      await blockedDialog.getByText('این انبار دارای موجودی است و قابل حذف نیست.').waitFor()
      await blockedDialog.getByRole('button', { name: 'انصراف' }).click()
      await blockedDialog.waitFor({ state: 'hidden' })
      assert.ok(!calls.some(call => call.action === 'delete-warehouse' && call.name === 'Stores - AFC'))

      // Edit modal exposes disabled state only for existing warehouses.
      await page.getByRole('button', { name: 'ویرایش Finished Goods - AFC' }).click()
      const editDialog = page.getByRole('dialog', { name: 'ویرایش انبار' })
      await editDialog.waitFor()
      await editDialog.getByText('غیرفعال').waitFor()
      await editDialog.getByRole('button', { name: 'انصراف' }).click()
      await editDialog.waitFor({ state: 'hidden' })

      // 7. Purchasing integration: serialized stock row shows bulk serial input.
      await page.goto(`${base}/app/purchasing/new`)
      const purchase = page.getByTestId('purchase-document-page')
      await purchase.getByRole('switch').waitFor()
      await choose(purchase, 'تأمین‌کننده', supplier.supplier_name)
      const purchaseRow = purchase.getByTestId('document-item-0')
      await choose(purchaseRow, 'کالا یا خدمت', 'دستگاه ردیاب · EQ-001')
      const purchaseSerial = purchaseRow.getByTestId('serial-input-0')
      await purchaseSerial.waitFor()
      await purchaseRow.getByRole('textbox', { name: 'تعداد' }).fill('2')
      await purchaseRow.getByRole('textbox', { name: 'قیمت واحد (تومان)' }).fill('1000')
      await purchaseSerial.fill('001')
      await expectText(purchaseRow.getByTestId('serial-count'), 'واردشده: ۱ از ۲')
      await purchaseRow.getByText(/تعداد شماره سریال‌ها \(۱\) با تعداد کالا \(۲\) برابر نیست/).waitFor()
      await purchase.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      assert.equal(calls.filter(call => call.action === 'create' && call.doctype === 'Purchase Invoice').length, 0)
      await purchaseSerial.fill('001\n002')
      await expectText(purchaseRow.getByTestId('serial-count'), 'واردشده: ۲ از ۲')
      await noOverflow(page)
      await page.screenshot({ path: join(out, `purchase-serial-${width}-${theme}.png`), fullPage: true })
      await purchase.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      await page.waitForURL(/\/app\/purchasing\/ACC-PINV-2026-00010$/)
      await purchase.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor()
      const purchaseCreate = calls.find(call => call.action === 'create' && call.doctype === 'Purchase Invoice')
      assert.ok(purchaseCreate, 'purchase create missing')
      assert.equal(purchaseCreate.body.update_stock, 1)
      assert.equal(purchaseCreate.body.set_warehouse, 'Stores - AFC')
      assert.equal(purchaseCreate.body.items[0].item_code, 'EQ-001')
      assert.equal(purchaseCreate.body.items[0].use_serial_batch_fields, 1)
      assert.equal(purchaseCreate.body.items[0].serial_no, '001\n002')
      assert.equal(purchaseCreate.body.items[0].warehouse, 'Stores - AFC')
    }

    // 8. API error state and permission-restricted view (desktop only)
    if (heavy) {
      failures.add('Bin')
      await page.goto(`${base}/app/inventory?tab=stock`)
      await page.getByRole('alert').filter({ hasText: 'خطا در بارگیری موجودی' }).waitFor()
      failures.delete('Bin')
      await page.getByRole('button', { name: 'تلاش دوباره' }).click()
      await stockList().getByText('دستگاه ردیاب').first().waitFor()

      denied.add('Stock Entry:create')
      denied.add('Stock Reconciliation:create')
      denied.add('Serial No:read')
      denied.add('Warehouse:create')
      denied.add('Warehouse:write')
      denied.add('Warehouse:delete')
      await page.goto(`${base}/app/inventory?tab=operations`)
      await page.getByTestId('inventory-operations-panel').waitFor()
      await page.getByText('ثبت عملیات انبار').first().waitFor()
      assert.equal(await page.getByTestId('inventory-tab-serials').count(), 0)
      assert.equal(await page.getByTestId('operation-cards').count(), 0)
      await page.getByTestId('inventory-tab-warehouses').click()
      const restrictedWarehouses = page.getByTestId('inventory-warehouses-panel')
      await page.getByTestId('inventory-warehouses-table').waitFor()
      assert.equal(await restrictedWarehouses.getByRole('button', { name: 'انبار جدید' }).count(), 0)
      assert.equal(await restrictedWarehouses.getByRole('button', { name: /^ویرایش / }).count(), 0)
      assert.equal(await restrictedWarehouses.getByRole('button', { name: /^حذف / }).count(), 0)
      denied.add('Bin:read')
      await page.goto(`${base}/app/inventory?tab=stock`)
      await page.getByTestId('inventory-tab-movements').waitFor()
      assert.equal(await page.getByTestId('inventory-tab-stock').count(), 0)
      assert.equal(await page.getByTestId('inventory-tab-serials').count(), 0)
      denied.clear()
    }

    assert.deepEqual(unexpected, [])
    assert.ok(permissionCalls.some(call => call.doctype === 'Bin' && call.perm === 'read'))
    console.log(`PASS inventory browser ${width}px ${theme}`)
  } finally {
    await context.close()
  }
}

await mkdir(out, { recursive: true })
const browser = await playwright().chromium.launch({ headless: true })
try {
  for (const width of [1440, 390, 320]) {
    for (const theme of ['light', 'dark']) await verify(browser, width, theme)
  }
  console.log(`PASS inventory screenshots: ${out}`)
} finally {
  await browser.close()
}
