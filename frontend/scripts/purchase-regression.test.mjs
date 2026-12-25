import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FrappeApiError } from '../src/services/frappeClient.ts'
import {
  emptyPurchaseContext, emptyPurchaseItem, needsStockUpdate, newPurchaseForm, purchaseError, purchaseFormErrors,
  purchasePayload, purchaseRowTotal, purchaseSubmissionIssues, purchaseSubtotalPreview, toPurchaseForm
} from '../src/services/purchaseService.ts'

function context() {
  return {
    ...emptyPurchaseContext(),
    company: 'Ati farzam Co.', currency: 'IRR', conversionRate: '1', buyingPriceList: 'Standard Buying',
    defaultWarehouse: 'Stores - AFC', defaultPayableAccount: 'Creditors - AFC',
    defaultExpenseAccount: 'Cost of Goods Sold - AFC', vatTemplate: 'VAT 10', vatRate: 10,
    vatDescription: 'ارزش افزوده ۱۰٪', fiscalYears: [
      { name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }
    ]
  }
}

function stockItem(overrides = {}) {
  return emptyPurchaseItem({
    item_code: 'EQ', item_name: 'Equip', qty: '۲', uom: 'Box', stock_uom: 'Nos', conversion_factor: '10',
    rate_toman: '۱۲٬۵۰۰', is_stock_item: 1, warehouse: 'Stores - AFC', expense_account: 'Expense AFC', ...overrides
  })
}

function serviceItem(overrides = {}) {
  return emptyPurchaseItem({
    item_code: 'LIC', item_name: 'License', qty: '1', uom: 'Nos', stock_uom: 'Nos', conversion_factor: '1',
    rate_toman: '۲٬۵۰۰', is_stock_item: 0, expense_account: 'Expense AFC', ...overrides
  })
}

function formWith(items, overrides = {}) {
  return {
    ...newPurchaseForm(context()), supplier: 'SUP', date: '2026-12-25', bill_no: ' INV-9001 ',
    remarks: ' توضیح آزمایشی ', items, ...overrides
  }
}

test('purchase payload sends numeric ERPNext floats and mirrors destination warehouse for every row', () => {
  const form = formWith([stockItem(), serviceItem()], {
    taxes_and_charges: 'VAT 10',
    taxes: [{ charge_type: 'On Net Total', account_head: 'VAT - AFC', description: 'ارزش افزوده ۱۰٪', rate: 10 }]
  })
  const payload = purchasePayload(form)
  assert.equal(payload.update_stock, 1)
  assert.equal(payload.set_warehouse, 'Stores - AFC')
  assert.equal(payload.conversion_rate, 1)
  assert.equal(payload.bill_no, 'INV-9001')
  assert.equal(payload.remarks, 'توضیح آزمایشی')
  assert.equal(payload.credit_to, 'Creditors - AFC')
  assert.equal(payload.taxes_and_charges, 'VAT 10')
  assert.equal(payload.due_date, undefined)
  assert.equal(payload.bill_date, undefined)
  assert.equal(payload.taxes.length, 1)
  const [stock, service] = payload.items
  assert.equal(stock.qty, 2)
  assert.equal(stock.conversion_factor, 10)
  assert.equal(stock.rate, 125000)
  assert.equal(stock.price_list_rate, 125000)
  assert.equal(stock.warehouse, 'Stores - AFC')
  assert.equal(service.qty, 1)
  assert.equal(service.conversion_factor, 1)
  assert.equal(service.rate, 25000)
  assert.equal(service.warehouse, 'Stores - AFC')
  assert.equal(service.discount_amount, 0)
})

test('non-stock purchases disable Update Stock and omit warehouses', () => {
  const form = formWith([serviceItem()])
  assert.equal(needsStockUpdate(form), false)
  const payload = purchasePayload(form)
  assert.equal(payload.update_stock, 0)
  assert.equal(payload.set_warehouse, null)
  assert.equal(payload.items[0].warehouse, null)
})

test('purchase rows linked to a receipt disable Update Stock and keep their saved warehouse', () => {
  const previous = {
    name: 'PI-OLD', modified: '2026-12-25 09:00:00', docstatus: 0, supplier: 'SUP',
    company: 'Ati farzam Co.', currency: 'IRR', conversion_rate: 1, buying_price_list: 'Standard Buying',
    set_warehouse: 'Stores - AFC', posting_date: '2026-12-25', credit_to: 'Creditors - AFC',
    update_stock: 0, taxes_and_charges: '',
    items: [{
      name: 'PI-OLD-row', item_code: 'EQ', item_name: 'Equip', qty: 1, uom: 'Nos', stock_uom: 'Nos',
      conversion_factor: 1, rate: 100000, amount: 100000, warehouse: 'Stores - AFC', is_stock_item: 1,
      purchase_receipt: 'PR-OLD', pr_detail: 'PR-OLD-row', expense_account: 'Expense AFC'
    }]
  }
  const form = toPurchaseForm(previous)
  form.set_warehouse = ''
  assert.equal(needsStockUpdate(form), false)
  assert.deepEqual(purchaseFormErrors(form), [])
  const payload = purchasePayload(form, previous)
  assert.equal(payload.update_stock, 0)
  assert.equal(payload.set_warehouse, 'Stores - AFC')
  assert.equal(payload.items[0].warehouse, 'Stores - AFC')
  assert.equal(payload.items[0].purchase_receipt, 'PR-OLD')
  assert.equal(payload.items[0].pr_detail, 'PR-OLD-row')
  assert.equal(payload.modified, previous.modified)
})

test('stocked purchases require a destination warehouse and submission blocks incomplete financial settings', () => {
  const form = formWith([stockItem()], { set_warehouse: '' })
  assert.ok(purchaseFormErrors(form).some(error => error.name === 'set_warehouse'))
  const issues = purchaseSubmissionIssues(
    formWith([stockItem()], {
      set_warehouse: 'Stores - AFC',
      taxes: [{ charge_type: 'On Net Total', account_head: 'VAT - AFC', description: 'VAT @ 7.0', rate: 7 }]
    }),
    { ...context(), financialIssues: ['حساب پرداختنی پیش‌فرض شرکت مشخص نیست.'] }
  )
  assert.ok(issues.some(issue => issue.includes('حساب پرداختنی')))
  assert.ok(issues.some(issue => issue.includes('نرخ یا نوع ردیف ارزش افزوده')))
})

test('row totals and subtotal preview are exact decimal arithmetic', () => {
  assert.equal(purchaseRowTotal({ qty: '۲', rate_toman: '۱۲٬۵۰۰' }), '25000')
  assert.equal(purchaseSubtotalPreview([stockItem(), serviceItem()]), '27500')
  assert.equal(purchaseRowTotal({ qty: '1.5', rate_toman: '10.2' }), '15.3')
  assert.equal(purchaseRowTotal({ qty: '-1', rate_toman: '10' }), null)
  assert.equal(purchaseSubtotalPreview([]), null)
})

test('purchase errors map dependency, permission, timestamp and network failures in Persian', () => {
  const apiError = (status, kind, excType) => new FrappeApiError({ status, kind, excType, userMessage: 'پیام پایه' })
  assert.match(purchaseError(apiError(417, 'validation', 'LinkExistsError'), 'fallback'), /ارتباط دارد و قابل حذف نیست/)
  assert.match(purchaseError(apiError(417, 'validation', 'TimestampMismatchError'), 'fallback'), /هم‌زمان تغییر کرده/)
  assert.match(purchaseError(apiError(403, 'permission', 'PermissionError'), 'fallback'), /مجوز انجام این عملیات/)
  assert.match(purchaseError(apiError(0, 'network'), 'fallback'), /ارتباط با سرور/)
  assert.match(purchaseError(apiError(404, 'unknown'), 'fallback'), /پیدا نشد/)
  assert.match(purchaseError(apiError(417, 'validation'), 'fallback'), /اطلاعات خرید در ERPNext/)
  assert.equal(purchaseError(new Error('boom'), 'fallback'), 'boom')
})
