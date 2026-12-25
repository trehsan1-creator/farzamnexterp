import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173'
const out = process.env.FARZAM_PURCHASING_SHOTS || join(tmpdir(), 'farzam-purchasing')
const company = 'Ati farzam Co.'
const supplier = { name: 'TEST-SUPPLIER', supplier_name: 'تأمین‌کننده آزمایشی', default_currency: 'IRR', default_price_list: '' }
const equipment = { name: 'TEST-EQUIPMENT', item_name: 'تجهیزات آزمایشی', is_stock_item: 1, stock_uom: 'Nos',
  is_purchase_item: 1, disabled: 0, uoms: [{ uom: 'Box', conversion_factor: 10 }] }
const license = { name: 'TEST-LICENSE', item_name: 'لایسنس آزمایشی', is_stock_item: 0, stock_uom: 'Nos',
  is_purchase_item: 1, disabled: 0, uoms: [] }
const vat = 'ارزش افزوده ۱۰٪ - آزمایشی'
const tax = { description: 'ارزش افزوده ۱۰٪', charge_type: 'On Net Total', rate: 10,
  add_deduct_tax: 'Add', category: 'Total', account_head: 'VAT - TEST' }
const warehouse = 'انبار آزمایشی'

function localIso(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const date = localIso()

function makeRecord(name, docstatus, overrides = {}) {
  return {
    name, modified: '2026-12-25 10:00:00', doctype: 'Purchase Invoice', docstatus,
    status: docstatus === 0 ? 'Draft' : 'Unpaid',
    supplier: supplier.name, supplier_name: supplier.supplier_name, company, currency: 'IRR',
    conversion_rate: 1, buying_price_list: 'Standard Buying', posting_date: date,
    due_date: date, bill_no: `BILL-${name}`, remarks: 'خرید آزمایشی', set_warehouse: warehouse,
    update_stock: 1, credit_to: 'Payable - TEST', taxes_and_charges: vat,
    taxes: [{ ...tax, name: `${name}-tax`, tax_amount: 15000 }],
    items: [{
      name: `${name}-row`, item_code: equipment.name, item_name: equipment.item_name, uom: 'Nos',
      stock_uom: 'Nos', qty: 1, rate: 150000, amount: 150000, warehouse,
      expense_account: 'Expense - TEST', is_stock_item: 1
    }],
    total: 150000, net_total: 150000, grand_total: 165000, base_grand_total: 165000,
    outstanding_amount: docstatus === 0 ? 165000 : 0,
    ...overrides
  }
}

function matchesFilters(row, filters) {
  return filters.every(([field, operator, value]) => {
    if (operator === 'in') return value.includes(row[field])
    return row[field] === value || String(row[field] ?? '') === String(value)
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
  const permissionCalls = []
  const calls = []
  const documents = [
    makeRecord('TEST-PI-01', 0),
    makeRecord('TEST-PI-02', 0, { bill_no: 'BILL-LINKED' }),
    ...Array.from({ length: 20 }, (_, i) => makeRecord(`TEST-PI-${String(i + 3).padStart(2, '0')}`, 1))
  ]
  const items = [equipment, license]
  const catalog = {
    'Supplier': [supplier], 'Item': items, 'Warehouse': [{ name: warehouse }],
    'Price List': [{ name: 'Standard Buying', currency: 'IRR' }],
    'Purchase Taxes and Charges Template': [{ name: vat }, { name: 'Iran Tax - TEST' }],
    'Fiscal Year': [{ name: 'Active', year_start_date: '2020-01-01', year_end_date: '2040-01-01', disabled: 0 }]
  }
  const single = {
    'Global Defaults': { default_company: company }, 'Stock Settings': { default_warehouse: warehouse },
    'Buying Settings': { buying_price_list: 'Standard Buying' },
    'Company': { default_currency: 'IRR', default_payable_account: 'Payable - TEST', default_expense_account: 'Expense - TEST',
      default_inventory_account: 'Inventory - TEST', stock_received_but_not_billed: 'Received - TEST' }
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
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token = "buying-test";</script>' })
    if (!path.startsWith('/api/')) return route.continue()
    const reply = message => route.fulfill({ json: { message } })
    const data = result => route.fulfill({ json: { data: result } })
    if (path.endsWith('.get_logged_user')) return reply('purchasing@example.invalid')
    if (path.endsWith('.has_permission')) {
      const params = url.searchParams
      permissionCalls.push({
        doctype: params.get('doctype'), docname: params.get('docname') || '', perm: params.get('perm_type')
      })
      return reply({ has_permission: true })
    }
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.get_list')) {
      const { doctype, filters = [], or_filters: searchFields = [], limit_start = 0, limit_page_length = 20 } = request.postDataJSON()
      if (doctype !== 'Purchase Invoice') {
        unexpected.push(`${method} ${path} ${doctype}`)
        return route.fulfill({ status: 501, json: {} })
      }
      const filtered = documents.filter(row => matchesFilters(row, filters))
      const searched = searchFields.length
        ? filtered.filter(row => searchFields.some(([field, , match]) =>
          String(row[field] ?? '').toLowerCase().includes(String(match).replace(/%/g, '').toLowerCase())))
        : filtered
      return reply(searched.slice(limit_start, limit_start + limit_page_length))
    }
    if (path.endsWith('.get_taxes_and_charges')) {
      const { master_name } = request.postDataJSON()
      return reply(master_name === vat ? [tax] : [{ ...tax, rate: 7, description: 'ارزش افزوده ۷٪' }])
    }
    if (path.endsWith('.get_item_details')) {
      const { args } = request.postDataJSON()
      const item = items.find(row => row.name === args.item_code)
      if (!item) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
      const priced = item.name === equipment.name
      return reply({
        item_code: item.name, item_name: item.item_name, description: '', stock_uom: item.stock_uom,
        uom: args.uom || item.stock_uom, conversion_factor: args.uom === 'Box' ? 10 : 1,
        price_list_rate: priced ? 150000 : 0, rate: priced ? 150000 : 0,
        warehouse: item.is_stock_item ? warehouse : null, expense_account: 'Expense - TEST',
        cost_center: '', item_tax_template: ''
      })
    }
    if (path.endsWith('.submit')) {
      const { doc } = request.postDataJSON()
      const index = documents.findIndex(row => row.name === doc.name)
      if (index < 0) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
      const saved = { ...documents[index], ...doc, docstatus: 1, status: 'Unpaid',
        outstanding_amount: documents[index].grand_total, modified: '2026-12-25 12:05:00' }
      documents[index] = saved
      calls.push({ action: 'submit', doc })
      return reply(saved)
    }
    const match = /^\/api\/resource\/([^/]+)(?:\/(.+))?$/.exec(path)
    if (match) {
      const type = decodeURIComponent(match[1])
      const name = match[2] && decodeURIComponent(match[2])
      if (method === 'GET') {
        if (single[type]) return data(single[type])
        if (type === 'Purchase Invoice') {
          if (name) {
            const found = documents.find(row => row.name === name)
            if (!found) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
            return data(found)
          }
          const filters = JSON.parse(url.searchParams.get('filters') || '[]')
          const start = Number(url.searchParams.get('limit_start') || 0)
          const limit = Number(url.searchParams.get('limit_page_length') || 20)
          return data(documents.filter(row => matchesFilters(row, filters)).slice(start, start + limit))
        }
        const rows = catalog[type]
        if (rows) {
          if (name) {
            const found = rows.find(row => row.name === name)
            if (!found) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
            return data(found)
          }
          const start = Number(url.searchParams.get('limit_start') || 0)
          const limit = Number(url.searchParams.get('limit_page_length') || 20)
          return data(rows.slice(start, start + limit))
        }
      } else if (method === 'POST' && type === 'Purchase Invoice') {
        const body = request.postDataJSON()
        calls.push({ action: 'create', body })
        const netTotal = body.items.reduce((sum, item) => sum + Math.round(Number(item.qty) * Number(item.rate)), 0)
        const taxes = (body.taxes || []).map((row, index) => ({
          ...row, name: `new-tax-${index}`, tax_amount: Math.round(netTotal * Number(row.rate) / 100)
        }))
        const grandTotal = netTotal + taxes.reduce((sum, row) => sum + row.tax_amount, 0)
        const saved = {
          ...body, doctype: 'Purchase Invoice', name: 'TEST-PI-SAVED', modified: '2026-12-25 12:00:00',
          docstatus: 0, status: 'Draft', supplier_name: supplier.supplier_name,
          total: netTotal, net_total: netTotal, grand_total: grandTotal, base_grand_total: grandTotal,
          outstanding_amount: grandTotal, taxes,
          items: body.items.map((item, index) => {
            const master = items.find(row => row.name === item.item_code)
            return {
              ...item, name: `TEST-PI-SAVED-row-${index}`, item_name: master?.item_name ?? item.item_code,
              amount: Math.round(Number(item.qty) * Number(item.rate)), is_stock_item: master?.is_stock_item ?? 0
            }
          })
        }
        documents.push(saved)
        return data(saved)
      } else if (method === 'DELETE' && type === 'Purchase Invoice' && name) {
        const index = documents.findIndex(row => row.name === name)
        if (index < 0) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
        if (name === 'TEST-PI-02') {
          calls.push({ action: 'delete', name, rejected: true })
          return route.fulfill({ status: 417, json: { exc_type: 'LinkExistsError', message: 'Linked document exists' } })
        }
        if (documents[index].docstatus !== 0) {
          return route.fulfill({ status: 417, json: { exc_type: 'ValidationError', message: 'Submitted document' } })
        }
        documents.splice(index, 1)
        calls.push({ action: 'delete', name, rejected: false })
        return route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify('ok') })
      }
    }
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 501, json: {} })
  })
  return { calls, permissionCalls, unexpected }
}

async function choose(scope, label, option) {
  const name = new RegExp(`^${label}\\*?$`)
  const control = scope.getByRole('combobox', { name }).or(scope.getByRole('button', { name }))
  await control.click().catch(async error => {
    console.error(await scope.ariaSnapshot())
    throw error
  })
  await scope.page().getByRole('option', { name: option, exact: true }).click()
}

async function expectText(locator, fragment) {
  await locator.filter({ hasText: fragment }).waitFor()
}

async function verify(browser, width, theme) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: theme,
    reducedMotion: 'reduce' })
  try {
    const { calls, permissionCalls, unexpected } = await mock(context)
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    await page.addInitScript(value => localStorage.setItem('farzam-playground-theme', value), theme)
    const layout = width < 768 ? 'cards' : 'table'
    const list = () => page.getByTestId(`purchasing-records-${layout}`)

    await page.goto(`${base}/app/purchasing`)
    await list().waitFor()
    await list().getByText('TEST-PI-01', { exact: true }).waitFor()
    assert.equal(await list().getByText('TEST-PI-22', { exact: true }).count(), 0)
    await page.getByRole('button', { name: 'حذف خرید TEST-PI-01' }).waitFor()
    assert.ok(await page.getByRole('link', { name: 'ویرایش خرید TEST-PI-01' }).isVisible())
    await page.screenshot({ path: join(out, `list-${width}-${theme}.png`) })

    await page.getByRole('button', { name: 'صفحهٔ بعد' }).click()
    await list().getByText('TEST-PI-22', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'ویرایش خرید TEST-PI-22' }).isDisabled(), true)
    assert.equal(await page.getByRole('button', { name: 'حذف خرید TEST-PI-22' }).isDisabled(), true)

    await page.getByRole('searchbox', { name: 'جستجوی خرید' }).fill('TEST-PI-01')
    await list().getByText('TEST-PI-01', { exact: true }).waitFor()
    await list().getByText('TEST-PI-22', { exact: true }).waitFor({ state: 'detached' })

    await page.getByRole('link', { name: 'TEST-PI-01', exact: true }).click()
    await page.waitForURL(/\/app\/purchasing\/TEST-PI-01$/)
    const record = page.getByTestId('purchase-document-page')
    await record.getByRole('heading', { name: 'خرید', exact: true }).waitFor()
    await expectText(record.getByTestId('purchase-net-total'), '۱۵٬۰۰۰ تومان')
    await expectText(record.getByTestId('purchase-tax-0'), '۱٬۵۰۰ تومان')
    await expectText(record.getByTestId('purchase-grand-total'), '۱۶٬۵۰۰ تومان')

    await record.getByRole('button', { name: 'ویرایش خرید' }).click()
    const editDialog = page.getByRole('dialog', { name: 'ویرایش خرید' })
    await editDialog.waitFor()
    assert.equal(await editDialog.getByRole('switch').getAttribute('aria-checked'), 'true')
    await editDialog.getByText(supplier.supplier_name, { exact: true }).waitFor()
    await editDialog.getByRole('button', { name: 'انصراف' }).click()
    await editDialog.waitFor({ state: 'hidden' })

    await page.getByRole('link', { name: 'بازگشت به خریدها' }).click()
    await list().waitFor()
    await page.getByRole('link', { name: 'خرید جدید' }).click()
    await page.waitForURL(/\/app\/purchasing\/new$/)
    const form = page.getByTestId('purchase-document-page')
    const vatSwitch = form.getByRole('switch')
    await vatSwitch.waitFor()
    assert.equal(await vatSwitch.getAttribute('aria-checked'), 'true')
    assert.equal(await vatSwitch.isDisabled(), false)

    await choose(form, 'تأمین‌کننده', supplier.supplier_name)
    const row = form.getByTestId('document-item-0')
    await choose(row, 'کالا یا خدمت', `${equipment.item_name} · ${equipment.name}`)
    await choose(row, 'واحد', 'Box')
    await row.getByRole('textbox', { name: 'تعداد' }).fill('۲')
    await row.getByRole('textbox', { name: 'قیمت واحد (تومان)' }).fill('۱۲٬۵۰۰')
    await expectText(form.getByTestId('row-total-0'), '۲۵٬۰۰۰ تومان')
    await form.getByRole('combobox', { name: /^انبار مقصد\*?$/ }).filter({ hasText: warehouse }).waitFor()

    await form.getByRole('button', { name: 'افزودن قلم' }).click()
    const secondRow = form.getByTestId('document-item-1')
    await choose(secondRow, 'کالا یا خدمت', `${license.item_name} · ${license.name}`)
    await secondRow.getByRole('textbox', { name: 'قیمت واحد (تومان)' }).fill('۲٬۵۰۰')
    await expectText(form.getByTestId('row-total-1'), '۲٬۵۰۰ تومان')

    await form.getByRole('textbox', { name: 'شماره فاکتور تأمین‌کننده (اختیاری)' }).fill('INV-9001')
    await form.getByRole('textbox', { name: 'توضیحات (اختیاری)' }).fill('توضیح آزمایشی')
    await expectText(form.getByTestId('purchase-subtotal-preview'), '۲۷٬۵۰۰ تومان')
    assert.equal(await form.getByRole('button', { name: 'ثبت قلم جدید' }).count(), 0)
    assert.equal(await form.getByText('تخفیف', { exact: false }).count(), 0)
    assert.equal(await form.getByText('تاریخ سررسید', { exact: false }).count(), 0)

    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
    assert.equal(await page.locator('html').evaluate(node => node.classList.contains('dark')), theme === 'dark')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'horizontal page overflow')
    await page.screenshot({ path: join(out, `purchase-form-${width}-${theme}.png`), fullPage: true })

    await form.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
    await page.waitForURL(/\/app\/purchasing\/TEST-PI-SAVED$/)
    const savedRecord = page.getByTestId('purchase-document-page')
    await savedRecord.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor()
    await expectText(savedRecord.getByTestId('purchase-net-total'), '۲۷٬۵۰۰ تومان')
    await expectText(savedRecord.getByTestId('purchase-tax-0'), '۲٬۷۵۰ تومان')
    await expectText(savedRecord.getByTestId('purchase-grand-total'), '۳۰٬۲۵۰ تومان')
    await savedRecord.getByTestId('purchase-destination-warehouse').filter({ hasText: warehouse }).waitFor()
    await savedRecord.getByTestId('purchase-bill-no').filter({ hasText: 'INV-9001' }).waitFor()
    await savedRecord.getByTestId('purchase-remarks').filter({ hasText: 'توضیح آزمایشی' }).waitFor()
    await savedRecord.getByRole('link', { name: equipment.item_name }).waitFor()
    await savedRecord.getByRole('link', { name: license.item_name }).waitFor()
    await page.screenshot({ path: join(out, `purchase-view-${width}-${theme}.png`), fullPage: true })

    await savedRecord.getByRole('button', { name: 'ثبت نهایی' }).click()
    const submitDialog = page.getByRole('dialog', { name: 'ثبت نهایی خرید' })
    await submitDialog.waitFor()
    await submitDialog.getByRole('button', { name: 'ثبت نهایی' }).click()
    await submitDialog.waitFor({ state: 'hidden' })
    await savedRecord.getByText('پرداخت‌نشده', { exact: true }).waitFor()
    await savedRecord.getByRole('status').filter({ hasText: 'ثبت نهایی شد' }).waitFor()
    assert.equal(await savedRecord.getByRole('button', { name: 'ثبت نهایی' }).count(), 0)
    assert.equal(await savedRecord.getByRole('button', { name: 'ویرایش خرید' }).count(), 0)

    const create = calls.find(call => call.action === 'create')
    assert.ok(create, 'draft save request missing')
    const body = create.body
    assert.equal(body.supplier, supplier.name)
    assert.equal(body.company, company)
    assert.equal(body.currency, 'IRR')
    assert.equal(body.conversion_rate, 1)
    assert.equal(body.posting_date, date)
    assert.equal(body.bill_no, 'INV-9001')
    assert.equal(body.remarks, 'توضیح آزمایشی')
    assert.equal(body.update_stock, 1)
    assert.equal(body.set_warehouse, warehouse)
    assert.equal(body.credit_to, 'Payable - TEST')
    assert.equal(body.taxes_and_charges, vat)
    assert.equal(body.taxes.length, 1)
    assert.equal(body.taxes[0].rate, 10)
    assert.equal(body.apply_discount_on, 'Grand Total')
    assert.equal(body.additional_discount_percentage, 0)
    assert.equal(body.discount_amount, 0)
    assert.equal(body.due_date, undefined)
    assert.equal(body.bill_date, undefined)
    assert.equal(body.items.length, 2)
    const [stockRow, serviceRow] = body.items
    assert.equal(stockRow.item_code, equipment.name)
    assert.equal(stockRow.qty, 2)
    assert.equal(stockRow.uom, 'Box')
    assert.equal(stockRow.conversion_factor, 10)
    assert.equal(stockRow.rate, 125000)
    assert.equal(stockRow.price_list_rate, 125000)
    assert.equal(stockRow.discount_percentage, 0)
    assert.equal(stockRow.discount_amount, 0)
    assert.equal(stockRow.warehouse, warehouse)
    assert.equal(stockRow.expense_account, 'Expense - TEST')
    assert.equal(serviceRow.item_code, license.name)
    assert.equal(serviceRow.qty, 1)
    assert.equal(serviceRow.uom, 'Nos')
    assert.equal(serviceRow.rate, 25000)
    assert.equal(serviceRow.warehouse, warehouse)
    assert.equal(serviceRow.purchase_order, undefined)
    const submit = calls.find(call => call.action === 'submit')
    assert.ok(submit, 'submit request missing')
    assert.equal(submit.doc.name, 'TEST-PI-SAVED')
    assert.equal(submit.doc.doctype, 'Purchase Invoice')
    assert.equal(submit.doc.items.length, 2)

    await page.getByRole('link', { name: 'بازگشت به خریدها' }).click()
    await list().waitFor()
    await page.getByRole('button', { name: 'حذف خرید TEST-PI-01' }).click()
    const deleteDialog = page.getByRole('dialog', { name: 'حذف خرید' })
    await deleteDialog.waitFor()
    await deleteDialog.getByRole('button', { name: 'حذف پیش‌نویس' }).click()
    await deleteDialog.waitFor({ state: 'hidden' })
    await page.getByRole('status').filter({ hasText: 'خرید «TEST-PI-01» حذف شد.' }).waitFor()
    await list().getByText('TEST-PI-01', { exact: true }).waitFor({ state: 'detached' })

    if (width === 1440 && theme === 'light') {
      // List memory keeps the previous search; clear it to reach TEST-PI-02.
      await page.getByRole('searchbox', { name: 'جستجوی خرید' }).fill('')
      await list().getByText('TEST-PI-02', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'حذف خرید TEST-PI-02' }).click()
      const linkedDialog = page.getByRole('dialog', { name: 'حذف خرید' })
      await linkedDialog.waitFor()
      await linkedDialog.getByRole('button', { name: 'حذف پیش‌نویس' }).click()
      await linkedDialog.getByText('این خرید با اسناد دیگر ارتباط دارد و قابل حذف نیست.').waitFor()
      await linkedDialog.getByRole('button', { name: 'انصراف' }).click()
      await linkedDialog.waitFor({ state: 'hidden' })
      assert.ok(await list().getByText('TEST-PI-02', { exact: true }).isVisible())
      assert.ok(calls.some(call => call.action === 'delete' && call.name === 'TEST-PI-02' && call.rejected))
    }

    assert.deepEqual(unexpected, [])
    assert.ok(!permissionCalls.some(call => ['Purchase Order', 'Purchase Receipt'].includes(call.doctype)))
    assert.ok(permissionCalls.some(call => call.perm === 'write' && call.docname === 'TEST-PI-01'))
    assert.ok(permissionCalls.some(call => call.perm === 'delete' && call.docname === 'TEST-PI-01'))
    assert.ok(calls.some(call => call.action === 'delete' && call.name === 'TEST-PI-01' && !call.rejected))
    console.log(`PASS purchasing browser ${width}px ${theme}`)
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
  console.log(`PASS purchasing screenshots: ${out}`)
} finally {
  await browser.close()
}
