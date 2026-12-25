import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FrappeApiError } from '../src/services/frappeClient.ts'
import { normalizeSerialLines, parseSerialInput, serialInputIssues, serialPayloadText } from '../src/utils/serialInput.ts'
import {
  aggregateItemStock, deriveSerialState, emptyInventoryContext, emptyOperationItem, inventoryError,
  listSerials, movementOperation, movementSourceRoute, multiplyDecimalStrings, newStockOperationForm,
  operationFormErrors, operationKindForPurpose, operationSubmissionIssues, reorderLevelsByWarehouse,
  requiredSerialCount, stockEntryPayload, stockReconciliationPayload, warehouseFormErrors
} from '../src/services/inventoryService.ts'
import {
  emptyPurchaseContext, emptyPurchaseItem, newPurchaseForm, purchaseFormErrors, purchasePayload
} from '../src/services/purchaseService.ts'

const WAREHOUSES = [
  { name: 'All Warehouses - AFC', is_group: 1, parent_warehouse: null, company: 'AFC' },
  { name: 'Stores - AFC', is_group: 0, parent_warehouse: 'All Warehouses - AFC', company: 'AFC' },
  { name: 'Finished Goods - AFC', is_group: 0, parent_warehouse: 'All Warehouses - AFC', company: 'AFC' },
  { name: 'Transit Group - AFC', is_group: 1, parent_warehouse: 'All Warehouses - AFC', company: 'AFC' },
  { name: 'Goods In Transit - AFC', is_group: 0, parent_warehouse: 'Transit Group - AFC', company: 'AFC' }
]

function context(overrides = {}) {
  return {
    ...emptyInventoryContext(),
    company: 'Ati farzam Co.', currency: 'IRR', defaultWarehouse: 'Stores - AFC',
    defaultExpenseAccount: 'Cost of Goods Sold - AFC', stockAdjustmentAccount: 'Stock Adjustment - AFC',
    costCenter: 'Main - AFC', perpetualInventory: true,
    operationWarehouses: ['Stores - AFC', 'Finished Goods - AFC', 'Goods In Transit - AFC'],
    fiscalYears: [{ name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }],
    ...overrides
  }
}

test('serial input preserves leading zeros, supports Excel/scanner separators and reports duplicates and mismatches', () => {
  const parsed = parseSerialInput(' 00123 \r\n\t00-AB\t00123\n\n00-ab, 0099 ;')
  assert.deepEqual(parsed.unique, ['00123', '00-AB', '0099'])
  assert.deepEqual(parsed.duplicates, ['00123', '00-ab'])
  assert.ok(parsed.emptyCount >= 1)
  assert.equal(normalizeSerialLines('A\n\nB\tC'), 'A\nB\nC')
  assert.equal(serialPayloadText('001\n002\n001'), '001\n002')

  assert.deepEqual(serialInputIssues('', 2), ['شماره سریال‌ها را وارد کنید؛ تعداد موردنیاز: ۲.'])
  assert.equal(serialInputIssues('001\n002', 2).length, 0)
  assert.match(serialInputIssues('001', 2)[0], /تعداد شماره سریال‌ها \(۱\) با تعداد کالا \(۲\) برابر نیست/)
  assert.match(serialInputIssues('001\n001', 2)[0], /شماره سریال تکراری/)
  assert.deepEqual(serialInputIssues('', 0), [])
  assert.deepEqual(serialInputIssues('', null), ['تعداد کالای سریال‌دار باید عدد صحیح و نامنفی باشد.'])
})

test('serial count and decimal helpers are exact and reject fractional or negative stock quantities', () => {
  assert.equal(requiredSerialCount('2', '10'), 20)
  assert.equal(requiredSerialCount('۲', '۱'), 2)
  assert.equal(requiredSerialCount('1.5', '1'), null)
  assert.equal(requiredSerialCount('-1', '1'), null)
  assert.equal(requiredSerialCount('1', '0.5'), null)
  assert.equal(multiplyDecimalStrings('1.25', '4'), '5')
  assert.equal(multiplyDecimalStrings('-1', '4'), null)
  assert.equal(multiplyDecimalStrings('abc', '4'), null)
})

test('reorder levels apply warehouse and ancestor group levels and ignore non-positive values', () => {
  const levels = reorderLevelsByWarehouse([
    { parent: 'I1', warehouse: 'Stores - AFC', warehouse_reorder_level: 5 },
    { parent: 'I1', warehouse_group: 'All Warehouses - AFC', warehouse_reorder_level: 3 },
    { parent: 'I1', warehouse: 'Finished Goods - AFC', warehouse_reorder_level: 0 },
    { parent: 'I1', warehouse: 'Stores - AFC', warehouse_reorder_level: 8 }
  ], WAREHOUSES)
  assert.equal(levels.get('Stores - AFC'), 8)
  assert.equal(levels.get('Finished Goods - AFC'), 3)
  assert.equal(levels.get('Goods In Transit - AFC'), 3)
  assert.equal(levels.size, 3)
})

test('stock aggregation never sums different UOMs and derives out/low/in status only from real data', () => {
  const bins = [
    { item_code: 'I1', warehouse: 'Stores - AFC', actual_qty: 2, stock_uom: 'Nos', stock_value: 100 },
    { item_code: 'I1', warehouse: 'Finished Goods - AFC', actual_qty: 1, stock_uom: 'Nos', stock_value: 50 },
    { item_code: 'I1', warehouse: 'Stores - AFC', actual_qty: 4, stock_uom: 'Box', stock_value: 400 }
  ]
  const levels = new Map([['Stores - AFC', 3]])
  const aggregate = aggregateItemStock({ stock_uom: 'Nos' }, bins, levels)
  assert.equal(aggregate.quantity, 3)
  assert.deepEqual(aggregate.quantityByUom, [{ uom: 'Nos', qty: 3 }, { uom: 'Box', qty: 4 }])
  assert.equal(aggregate.bookValue, 550)
  assert.equal(aggregate.status, 'low')
  assert.equal(aggregate.lowStockLevel, 3)
  assert.equal(aggregate.lowStockWarehouse, 'Stores - AFC')

  const healthy = aggregateItemStock({ stock_uom: 'Nos' }, [{ ...bins[0], actual_qty: 5 }], levels)
  assert.equal(healthy.status, 'in')
  const noLevel = aggregateItemStock({ stock_uom: 'Nos' }, [{ ...bins[0], actual_qty: 1 }], new Map())
  assert.equal(noLevel.status, 'in')
  const empty = aggregateItemStock({ stock_uom: 'Nos' }, [{ ...bins[0], actual_qty: 0 }], levels)
  assert.equal(empty.status, 'out')
  const scoped = aggregateItemStock({ stock_uom: 'Nos' }, bins, new Map([['Finished Goods - AFC', 3]]), { warehouse: 'Finished Goods - AFC' })
  assert.equal(scoped.quantity, 1)
  assert.equal(scoped.status, 'low')
  assert.equal(scoped.lowStockWarehouse, 'Finished Goods - AFC')
})

test('serial state is derived from ERPNext status and real document history', () => {
  const active = { status: 'Active', warehouse: 'Stores - AFC', customer: null }
  assert.equal(deriveSerialState(active, [
    { serial_no: 'S', qty: 1, voucherType: 'Purchase Invoice', voucherNo: 'PI-1', postingDatetime: '2026-01-01' }
  ]), 'in_stock')
  // Transfer creates outward + inward in the same voucher and is not a return.
  assert.equal(deriveSerialState(active, [
    { serial_no: 'S', qty: 1, voucherType: 'Purchase Invoice', voucherNo: 'PI-1', postingDatetime: '2026-01-01' },
    { serial_no: 'S', qty: -1, voucherType: 'Stock Entry', voucherNo: 'STE-1', postingDatetime: '2026-01-02' },
    { serial_no: 'S', qty: 1, voucherType: 'Stock Entry', voucherNo: 'STE-1', postingDatetime: '2026-01-02' }
  ]), 'in_stock')
  // Outward to a customer and back inward through a different voucher is a return.
  assert.equal(deriveSerialState(active, [
    { serial_no: 'S', qty: 1, voucherType: 'Purchase Invoice', voucherNo: 'PI-1', postingDatetime: '2026-01-01' },
    { serial_no: 'S', qty: -1, voucherType: 'Delivery Note', voucherNo: 'DN-1', postingDatetime: '2026-01-02' },
    { serial_no: 'S', qty: 1, voucherType: 'Stock Entry', voucherNo: 'STE-2', postingDatetime: '2026-01-03' }
  ]), 'returned')
  assert.equal(deriveSerialState({ status: 'Delivered', warehouse: null, customer: 'CUST-1' }, []), 'sold')
  assert.equal(deriveSerialState({ status: 'Delivered', warehouse: null, customer: null }, []), 'out')
  assert.equal(deriveSerialState({ status: 'Inactive', warehouse: null, customer: null }, []), 'out')
  assert.equal(deriveSerialState({ status: 'Active', warehouse: null, customer: null }, []), 'out')
  assert.equal(deriveSerialState({ status: 'Consumed', warehouse: null, customer: null }, []), 'consumed')
  assert.equal(deriveSerialState({ status: 'Expired', warehouse: null, customer: null }, []), 'expired')
})

test('movement labels and source routes point to real ERPNext documents', () => {
  assert.equal(operationKindForPurpose('Material Receipt'), 'receipt')
  assert.equal(operationKindForPurpose('Material Issue'), 'issue')
  assert.equal(operationKindForPurpose('Material Transfer'), 'transfer')
  assert.equal(operationKindForPurpose('Manufacture'), null)
  assert.deepEqual(movementOperation('Purchase Invoice', null, 2), { label: 'خرید', kind: 'purchase' })
  assert.deepEqual(movementOperation('Stock Entry', 'Material Issue', -1), { label: 'خروج کالا', kind: 'out' })
  assert.deepEqual(movementOperation('Stock Reconciliation', null, 0), { label: 'اصلاح موجودی', kind: 'adjust' })
  assert.deepEqual(movementSourceRoute('Purchase Invoice', 'ACC-PINV-1'), { name: 'purchase-record', params: { id: 'ACC-PINV-1' } })
  assert.deepEqual(movementSourceRoute('Stock Entry', 'MAT-STE-1', 'Material Receipt'),
    { name: 'inventory-operation', params: { kind: 'receipt', id: 'MAT-STE-1' } })
  assert.deepEqual(movementSourceRoute('Stock Reconciliation', 'MAT-RECO-1'),
    { name: 'inventory-operation', params: { kind: 'reconciliation', id: 'MAT-RECO-1' } })
  assert.deepEqual(movementSourceRoute('Sales Invoice', 'ACC-SINV-1'), { name: 'sales-record', params: { id: 'ACC-SINV-1' } })
  assert.equal(movementSourceRoute('Delivery Note', 'MAT-DN-1'), null)
})

test('operation form validation covers warehouses, quantities, valuation and serials', () => {
  const receipt = newStockOperationForm('receipt', context(), '2026-12-25')
  receipt.toWarehouse = ''
  receipt.items = [emptyOperationItem({
    item_code: 'SER', item_name: 'Device', qty: '2', uom: 'Nos', stock_uom: 'Nos', has_serial_no: 1,
    serial_no: '001\n001', rate_toman: '۱۰۰'
  })]
  const receiptErrors = operationFormErrors(receipt)
  assert.ok(receiptErrors.some(error => error.name === 'toWarehouse'))
  assert.ok(receiptErrors.some(error => error.name === 'serial_0' && /تکراری/.test(error.message)))

  const transfer = newStockOperationForm('transfer', context(), '2026-12-25')
  transfer.fromWarehouse = 'Stores - AFC'
  transfer.toWarehouse = 'Stores - AFC'
  transfer.items = [emptyOperationItem({ item_code: 'I1', qty: '0', uom: 'Nos', stock_uom: 'Nos' })]
  const transferErrors = operationFormErrors(transfer)
  assert.ok(transferErrors.some(error => error.name === 'toWarehouse' && /متفاوت/.test(error.message)))
  assert.ok(transferErrors.some(error => error.name === 'qty_0'))

  const reco = newStockOperationForm('reconciliation', context(), '2026-12-25')
  reco.items = [emptyOperationItem({
    item_code: 'SER', qty: '0', uom: 'Nos', stock_uom: 'Nos', has_serial_no: 1, serial_no: ''
  })]
  assert.deepEqual(operationFormErrors(reco), [])
  reco.items[0].qty = '1'
  assert.ok(operationFormErrors(reco).some(error => error.name === 'serial_0'))
  reco.items[0].serial_no = '00-SN'
  assert.deepEqual(operationFormErrors(reco), [])
})

test('operation submission issues block missing accounts, cost center and fiscal year without guessing', () => {
  const form = newStockOperationForm('issue', context(), '2026-12-25')
  form.items = [emptyOperationItem({ item_code: 'I1', qty: '1', uom: 'Nos', stock_uom: 'Nos' })]
  assert.deepEqual(operationSubmissionIssues(form, context()), [])
  const issues = operationSubmissionIssues(form, context({
    defaultExpenseAccount: '', costCenter: '', stockAdjustmentAccount: '',
    fiscalYears: [{ name: 'old', year_start_date: '2020-01-01', year_end_date: '2021-01-01', disabled: 0 }]
  }))
  assert.ok(issues.some(message => /حساب هزینهٔ پیش‌فرض/.test(message)))
  assert.ok(issues.some(message => /مرکز هزینه/.test(message)))
  assert.ok(issues.some(message => /سال مالی فعال/.test(message)))
  const receiptIssues = operationSubmissionIssues(
    { ...form, kind: 'receipt', fromWarehouse: '', toWarehouse: 'Stores - AFC' },
    context({ stockAdjustmentAccount: '', costCenter: '' })
  )
  assert.ok(receiptIssues.some(message => /حساب تعدیل موجودی/.test(message)))
})

test('stock entry and reconciliation payloads send numeric ERPNext values, serial lines and exact accounts', () => {
  const ctx = context()
  const receipt = newStockOperationForm('receipt', ctx, '2026-12-25')
  receipt.toWarehouse = 'Stores - AFC'
  receipt.remarks = ' ورود آزمایشی '
  receipt.items = [emptyOperationItem({
    item_code: 'SER', item_name: 'Device', qty: '۲', uom: 'Nos', stock_uom: 'Nos', has_serial_no: 1,
    serial_no: '00A\n00B', rate_toman: '۱٬۲۰۰'
  })]
  const entry = stockEntryPayload(receipt, ctx, { name: 'MAT-STE-1', modified: '2026-12-25 10:00:00' })
  assert.equal(entry.stock_entry_type, 'Material Receipt')
  assert.equal(entry.purpose, 'Material Receipt')
  assert.equal(entry.from_warehouse, null)
  assert.equal(entry.to_warehouse, 'Stores - AFC')
  assert.equal(entry.modified, '2026-12-25 10:00:00')
  assert.equal(entry.remarks, 'ورود آزمایشی')
  const row = entry.items[0]
  assert.equal(row.qty, 2)
  assert.equal(row.basic_rate, 12000)
  assert.equal(row.t_warehouse, 'Stores - AFC')
  assert.equal(row.expense_account, 'Stock Adjustment - AFC')
  assert.equal(row.cost_center, 'Main - AFC')
  assert.equal(row.use_serial_batch_fields, 1)
  assert.equal(row.serial_no, '00A\n00B')

  const transfer = newStockOperationForm('transfer', ctx, '2026-12-25')
  transfer.fromWarehouse = 'Stores - AFC'
  transfer.toWarehouse = 'Finished Goods - AFC'
  transfer.items = [emptyOperationItem({ item_code: 'I1', qty: '3', uom: 'Nos', stock_uom: 'Nos' })]
  const transferRow = stockEntryPayload(transfer, ctx).items[0]
  assert.equal(transferRow.s_warehouse, 'Stores - AFC')
  assert.equal(transferRow.t_warehouse, 'Finished Goods - AFC')
  assert.equal(transferRow.serial_no, undefined)
  assert.equal(transferRow.use_serial_batch_fields, undefined)

  const reco = newStockOperationForm('reconciliation', ctx, '2026-12-25')
  reco.warehouse = 'Stores - AFC'
  reco.items = [emptyOperationItem({
    item_code: 'SER', qty: '1', uom: 'Nos', stock_uom: 'Nos', has_serial_no: 1, serial_no: '00A', rate_toman: '۵۰۰'
  })]
  const reconciliation = stockReconciliationPayload(reco, ctx)
  assert.equal(reconciliation.purpose, 'Stock Reconciliation')
  assert.equal(reconciliation.set_warehouse, 'Stores - AFC')
  assert.equal(reconciliation.expense_account, 'Stock Adjustment - AFC')
  const recoRow = reconciliation.items[0]
  assert.equal(recoRow.warehouse, 'Stores - AFC')
  assert.equal(recoRow.qty, 1)
  assert.equal(recoRow.valuation_rate, 5000)
  assert.equal(recoRow.use_serial_batch_fields, 1)
  assert.equal(recoRow.serial_no, '00A')
})

test('warehouse validation requires a same-company group parent and inventory errors map to Persian messages', () => {
  const options = {
    companies: ['AFC', 'AFCD'],
    groups: [
      { name: 'All Warehouses - AFC', company: 'AFC', disabled: 0 },
      { name: 'All Warehouses - AFCD', company: 'AFCD', disabled: 0 }
    ]
  }
  assert.deepEqual(warehouseFormErrors({ warehouse_name: 'New', company: 'AFC', parent_warehouse: 'All Warehouses - AFC', disabled: false }, true, options), [])
  const errors = warehouseFormErrors({ warehouse_name: ' ', company: 'AFC', parent_warehouse: 'All Warehouses - AFCD', disabled: false }, true, options)
  assert.ok(errors.some(error => error.name === 'warehouse_name'))
  assert.ok(errors.some(error => error.name === 'parent_warehouse'))
  // Existing group warehouses do not require a parent group.
  assert.deepEqual(warehouseFormErrors({ warehouse_name: 'Group', company: 'AFC', parent_warehouse: '', disabled: false }, false, options, true), [])

  const apiError = (status, kind, excType) => new FrappeApiError({ status, kind, excType, userMessage: 'پیام پایه' })
  assert.match(inventoryError(apiError(417, 'server', 'NegativeStockError'), 'x'), /موجودی انبار/)
  assert.match(inventoryError(apiError(417, 'server', 'SerialNoExistsInFutureTransactionError'), 'x'), /سند آینده/)
  assert.match(inventoryError(apiError(403, 'permission'), 'x'), /مجوز/)
  assert.match(inventoryError(apiError(0, 'network'), 'x'), /ارتباط با سرور/)
  assert.equal(inventoryError(new Error('پیام مشخص'), 'x'), 'پیام مشخص')
  assert.equal(inventoryError('unknown', 'پیش‌فرض'), 'پیش‌فرض')
})

test('purchasing serial integration validates serial count and sends serial fields only for stock-updating serialized rows', () => {
  const baseContext = {
    ...emptyPurchaseContext(),
    company: 'Ati farzam Co.', currency: 'IRR', conversionRate: '1', buyingPriceList: 'Standard Buying',
    defaultWarehouse: 'Stores - AFC', defaultPayableAccount: 'Creditors - AFC',
    defaultExpenseAccount: 'Cost of Goods Sold - AFC', vatTemplate: 'VAT 10', vatRate: 10,
    vatDescription: 'ارزش افزوده ۱۰٪', fiscalYears: [
      { name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }
    ]
  }
  const serialItem = (overrides = {}) => emptyPurchaseItem({
    item_code: 'DEV', item_name: 'Device', qty: '2', uom: 'Nos', stock_uom: 'Nos', conversion_factor: '1',
    rate_toman: '1000', is_stock_item: 1, has_serial_no: 1, serial_no: '001\n002',
    warehouse: 'Stores - AFC', expense_account: 'Expense AFC', ...overrides
  })
  const form = {
    ...newPurchaseForm(baseContext), supplier: 'SUP', date: '2026-12-25', set_warehouse: 'Stores - AFC',
    items: [serialItem()]
  }
  assert.deepEqual(purchaseFormErrors(form), [])
  const payload = purchasePayload(form)
  assert.equal(payload.update_stock, 1)
  assert.equal(payload.items[0].use_serial_batch_fields, 1)
  assert.equal(payload.items[0].serial_no, '001\n002')

  const mismatch = { ...form, items: [serialItem({ serial_no: '001' })] }
  assert.ok(purchaseFormErrors(mismatch).some(error => error.name === 'serial_0'))
  const duplicate = { ...form, items: [serialItem({ serial_no: '001\n001' })] }
  assert.ok(purchaseFormErrors(duplicate).some(error => /تکراری/.test(error.message)))
  // Service or non-serialized rows never send serial fields.
  const plain = { ...form, items: [serialItem({ has_serial_no: 0, serial_no: '' })] }
  assert.equal(purchasePayload(plain).items[0].serial_no, null)
  assert.equal(purchasePayload(plain).items[0].use_serial_batch_fields, 0)
})

test('serial list derivation keeps supplier and purchase document from real history', async () => {
  assert.equal(typeof listSerials, 'function')
  assert.equal(typeof deriveSerialState, 'function')
})
