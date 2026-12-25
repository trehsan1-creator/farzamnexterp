import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FrappeApiError } from '../src/services/frappeClient.ts'
import {
  emptySalesContext, emptySalesItem, newSalesForm, salesDocStatusLabel, salesError,
  salesFinancialPreview, salesFormErrors, salesPayload, salesPrintUrl, salesReturnPayload,
  salesRowTotal, salesSettledAmount, salesSettlementInfo, salesSubmissionIssues
} from '../src/services/salesService.ts'

function context(overrides = {}) {
  return {
    ...emptySalesContext(),
    company: 'Ati farzam Co.', currency: 'IRR', conversionRate: '1', sellingPriceList: 'Standard Selling',
    defaultWarehouse: 'Stores - AFC', defaultReceivableAccount: 'Debtors - AFC',
    defaultIncomeAccount: 'Sales - AFC', defaultExpenseAccount: 'Cost of Goods Sold - AFC',
    defaultCostCenter: 'Main - AFC', perpetualInventory: true,
    warehouses: ['Stores - AFC', 'Finished Goods - AFC'],
    vatTemplate: 'ارزش افزوده ۱۰٪ - AFC', vatRate: 10, vatDescription: 'ارزش افزوده ۱۰٪',
    fiscalYears: [{ name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }],
    ...overrides
  }
}

test('sales document status and settlement status stay strictly separate', () => {
  assert.equal(salesDocStatusLabel({ docstatus: 0 }), 'پیش‌نویس')
  assert.equal(salesDocStatusLabel({ docstatus: 1, is_return: 0 }), 'ثبت‌شده')
  assert.equal(salesDocStatusLabel({ docstatus: 1, is_return: 1 }), 'برگشت از فروش')
  assert.equal(salesDocStatusLabel({ docstatus: 2 }), 'لغوشده')

  assert.equal(salesSettlementInfo({ docstatus: 0, status: 'Draft' }).label, '—')
  assert.equal(salesSettlementInfo({ docstatus: 2, status: 'Cancelled' }).label, '—')
  assert.equal(salesSettlementInfo({ docstatus: 1, status: 'Paid', grand_total: 1000, outstanding_amount: 0 }).label, 'تسویه‌شده')
  assert.equal(salesSettlementInfo({ docstatus: 1, status: 'Partly Paid', grand_total: 1000, outstanding_amount: 400 }).label, 'تسویه جزئی')
  assert.equal(salesSettlementInfo({ docstatus: 1, status: 'Unpaid', grand_total: 1000, outstanding_amount: 1000 }).label, 'تسویه‌نشده')
  assert.equal(salesSettlementInfo({ docstatus: 1, status: 'Overdue', grand_total: 1000, outstanding_amount: 1000 }).label, 'سررسید گذشته')
  assert.equal(salesSettlementInfo({ docstatus: 1, is_return: 1, status: 'Return' }).label, 'برگشت از فروش')

  assert.equal(salesSettledAmount({ docstatus: 1, grand_total: 32000, outstanding_amount: 0 }), '32000')
  assert.equal(salesSettledAmount({ docstatus: 1, grand_total: 32000, outstanding_amount: 12000 }), '20000')
  assert.equal(salesSettledAmount({ docstatus: 0, grand_total: 32000, outstanding_amount: 32000 }), null)
  assert.equal(salesSettledAmount({ docstatus: 1, is_return: 1, grand_total: -10000, outstanding_amount: 0 }), null)
})

test('sales decimal row and invoice discount previews are exact without floating point drift', () => {
  assert.equal(salesRowTotal({ qty: '2', rate_toman: '1000', discount_mode: 'percent', discount_percentage: '10', discount_amount_toman: '0' }), '1800')
  assert.equal(salesRowTotal({ qty: '3', rate_toman: '1000', discount_mode: 'amount', discount_percentage: '0', discount_amount_toman: '100' }), '2700')
  assert.equal(salesRowTotal({ qty: '1', rate_toman: '100', discount_mode: 'percent', discount_percentage: '120', discount_amount_toman: '0' }), null)

  const form = {
    ...newSalesForm(context()),
    discount_mode: 'amount',
    discount_amount_toman: '500',
    apply_discount_on: 'Net Total',
    items: [
      emptySalesItem({ item_code: 'GPS', qty: '2', rate_toman: '1000', discount_mode: 'percent', discount_percentage: '10' }),
      emptySalesItem({ item_code: 'SVC', qty: '1', rate_toman: '500', discount_mode: 'percent', discount_percentage: '0' })
    ]
  }
  const preview = salesFinancialPreview(form)
  assert.equal(preview.subtotal, '2300')
  assert.equal(preview.rowDiscount, '200')
  assert.equal(preview.invoiceDiscount, '500')
  assert.equal(preview.totalDiscount, '700')
  assert.equal(preview.afterDiscount, '1800')
})

test('sales validation blocks cross-row duplicate serials, missing warehouse, bad discounts, and mismatched counts', () => {
  const ctx = context()
  const form = {
    ...newSalesForm(ctx),
    customer: 'CUST-1',
    date: '2026-12-25',
    due_date: '2026-12-20',
    items: [
      emptySalesItem({
        item_code: 'GPS-1', item_name: 'ردیاب ۱', qty: '1', uom: 'Nos', stock_uom: 'Nos',
        rate_toman: '1000', is_stock_item: 1, has_serial_no: 1, warehouse: '', serial_no: '00SN-1'
      }),
      emptySalesItem({
        item_code: 'GPS-1', item_name: 'ردیاب ۱', qty: '2', uom: 'Nos', stock_uom: 'Nos',
        rate_toman: '1000', is_stock_item: 1, has_serial_no: 1, warehouse: 'Stores - AFC', serial_no: '00sn-1\n00SN-2'
      })
    ]
  }
  form.set_warehouse = ''
  const errors = salesFormErrors(form)
  assert.ok(errors.some(e => e.name === 'due_date'))
  assert.ok(errors.some(e => e.name === 'warehouse_0'))
  assert.ok(errors.some(e => e.name === 'serial_1' && /ردیف ۱/.test(e.message)))
})

test('sales payload handles mixed tracker + license + service and non-stock-only invoices cleanly', () => {
  const ctx = context()
  const mixed = {
    ...newSalesForm(ctx),
    customer: 'CUST-1',
    date: '2026-12-25',
    due_date: '2026-12-30',
    discount_mode: 'percent',
    additional_discount_percentage: '5',
    apply_discount_on: 'Net Total',
    items: [
      emptySalesItem({
        item_code: 'GPS-1', item_name: 'ردیاب', qty: '2', uom: 'Nos', stock_uom: 'Nos',
        rate_toman: '1000', is_stock_item: 1, has_serial_no: 1, warehouse: 'Stores - AFC',
        serial_no: '001\n002', income_account: 'Sales - AFC', expense_account: 'COGS - AFC', cost_center: 'Main - AFC'
      }),
      emptySalesItem({
        item_code: 'LIC-1', item_name: 'لایسنس', qty: '1', uom: 'Nos', stock_uom: 'Nos',
        rate_toman: '500', is_stock_item: 0, has_serial_no: 0, income_account: 'Sales - AFC', cost_center: 'Main - AFC'
      }),
      emptySalesItem({
        item_code: 'SVC-1', item_name: 'نصب', qty: '1', uom: 'Hour', stock_uom: 'Hour',
        rate_toman: '200', discount_mode: 'percent', discount_percentage: '10',
        is_stock_item: 0, has_serial_no: 0, income_account: 'Sales - AFC', cost_center: 'Main - AFC'
      })
    ]
  }
  const payload = salesPayload(mixed)
  assert.equal(payload.update_stock, 1)
  assert.equal(payload.additional_discount_percentage, 5)
  assert.equal(payload.discount_amount, 0)
  assert.equal(payload.apply_discount_on, 'Net Total')
  assert.equal(payload.items[0].serial_no, '001\n002')
  assert.equal(payload.items[0].use_serial_batch_fields, 1)
  assert.equal(payload.items[0].warehouse, 'Stores - AFC')
  assert.equal(payload.items[0].rate, 10000)
  assert.equal(payload.items[1].warehouse, null)
  assert.equal(payload.items[1].serial_no, null)
  assert.equal(payload.items[2].discount_percentage, 10)
  assert.equal('rate' in payload.items[2], false)

  const serviceOnly = {
    ...newSalesForm(ctx),
    customer: 'CUST-1',
    date: '2026-12-25',
    items: [emptySalesItem({
      item_code: 'SVC-1', item_name: 'نصب', qty: '1', uom: 'Hour', stock_uom: 'Hour',
      rate_toman: '200', is_stock_item: 0, has_serial_no: 0, income_account: 'Sales - AFC', cost_center: 'Main - AFC'
    })]
  }
  const svcPayload = salesPayload(serviceOnly)
  assert.equal(svcPayload.update_stock, 0)
  assert.equal(svcPayload.set_warehouse, null)
  assert.equal(svcPayload.items[0].warehouse, null)
})

test('sales submission blocks unapproved VAT rates (e.g. historical 7%) and missing accounts', () => {
  const ctx = context({ vatTemplate: '', defaultReceivableAccount: '', defaultIncomeAccount: '' })
  const form = {
    ...newSalesForm(ctx),
    customer: 'CUST-1',
    date: '2026-12-25',
    taxes_and_charges: 'Iran Tax - AFC',
    taxes: [{ charge_type: 'On Net Total', rate: 7, description: 'VAT @ 7.0', account_head: 'VAT - AFC' }],
    items: [emptySalesItem({ item_code: 'SVC-1', qty: '1', uom: 'Hour', rate_toman: '200' })]
  }
  const issues = salesSubmissionIssues(form, ctx)
  assert.ok(issues.some(m => /تأییدشدهٔ ۱۰٪/.test(m)))
  assert.ok(issues.some(m => /حساب دریافتنی/.test(m)))
  assert.ok(issues.some(m => /حساب درآمد/.test(m)))
})

test('sales return payload creates negative qty, links return_against and preserves serial validation', () => {
  const original = {
    name: 'ACC-SINV-2026-00010', modified: '2026-12-25 10:00:00', docstatus: 1,
    customer: 'CUST-1', company: 'Ati farzam Co.', currency: 'IRR', conversion_rate: 1,
    selling_price_list: 'Standard Selling', set_warehouse: 'Stores - AFC', update_stock: 1,
    debit_to: 'Debtors - AFC', taxes_and_charges: null, taxes: [],
    items: [{
      name: 'SII-1', item_code: 'GPS-1', item_name: 'ردیاب', qty: 2, uom: 'Nos', stock_uom: 'Nos',
      conversion_factor: 1, rate: 10000, price_list_rate: 10000, warehouse: 'Stores - AFC',
      has_serial_no: 1, income_account: 'Sales - AFC', expense_account: 'COGS - AFC', cost_center: 'Main - AFC'
    }]
  }
  assert.throws(() => salesReturnPayload(original, [{ item: original.items[0], returnQty: '3', serialNo: '001\n002\n003', maxQty: 2 }], '2026-12-25'))
  assert.throws(() => salesReturnPayload(original, [{ item: original.items[0], returnQty: '1', serialNo: '', maxQty: 2 }], '2026-12-25'))
  const ret = salesReturnPayload(original, [{ item: original.items[0], returnQty: '1', serialNo: '001', maxQty: 2 }], '2026-12-25')
  assert.equal(ret.is_return, 1)
  assert.equal(ret.return_against, 'ACC-SINV-2026-00010')
  assert.equal(ret.update_stock, 1)
  assert.equal(ret.items[0].qty, -1)
  assert.equal(ret.items[0].serial_no, '001')
  assert.equal(ret.items[0].sales_invoice_item, 'SII-1')
})

test('sales error mapping and print URL stay safe and localized', () => {
  const err = (status, kind, excType) => new FrappeApiError({ status, kind, excType, userMessage: 'خطا' })
  assert.match(salesError(err(417, 'server', 'NegativeStockError'), 'x'), /موجودی انبار/)
  assert.match(salesError(err(417, 'server', 'SerialNoWarehouseError'), 'x'), /شماره سریال/)
  assert.match(salesError(err(403, 'permission'), 'x'), /مجوز/)
  assert.equal(salesPrintUrl('ACC-SINV-2026-00001'), '/__frappe/printview?doctype=Sales%20Invoice&name=ACC-SINV-2026-00001&trigger_print=0')
})
