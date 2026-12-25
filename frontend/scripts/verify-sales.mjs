import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173'
const out = process.env.FARZAM_SALES_SHOTS || join(tmpdir(), 'farzam-sales')
const company = 'Ati farzam Co.'

function localIso(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const today = localIso()

const customers = [
  { name: 'CUST-01', customer_name: 'شرکت آسا صنعت', customer_type: 'Company', tax_id: '10100123456', default_currency: 'IRR', default_price_list: 'Standard Selling', disabled: 0 }
]
const contacts = [
  { name: 'CONT-01', full_name: 'علی رضایی', mobile_no: '09120001122', email_id: 'ali@example.invalid', is_primary_contact: 1, link_doctype: 'Customer', link_name: 'CUST-01' }
]
const addresses = [
  { name: 'ADDR-01', address_title: 'دفتر مرکزی', address_line1: 'خیابان ولیعصر', city: 'تهران', state: 'تهران', is_primary_address: 1, link_doctype: 'Customer', link_name: 'CUST-01' }
]
const warehouses = [
  { name: 'Stores - AFC', company, is_group: 0, disabled: 0 },
  { name: 'Finished Goods - AFC', company, is_group: 0, disabled: 0 }
]
const items = [
  { name: 'GPS-01', item_code: 'GPS-01', item_name: 'ردیاب تلتونیکا', item_group: 'Products', stock_uom: 'Nos', is_stock_item: 1, has_serial_no: 1, is_sales_item: 1, disabled: 0, uoms: [{ uom: 'Nos', conversion_factor: 1 }] },
  { name: 'CABLE-01', item_code: 'CABLE-01', item_name: 'کابل نصب', item_group: 'Products', stock_uom: 'Nos', is_stock_item: 1, has_serial_no: 0, is_sales_item: 1, disabled: 0, uoms: [{ uom: 'Nos', conversion_factor: 1 }] },
  { name: 'LIC-01', item_code: 'LIC-01', item_name: 'لایسنس سالانه پلتفرم', item_group: 'Products', stock_uom: 'Nos', is_stock_item: 0, has_serial_no: 0, is_sales_item: 1, disabled: 0, uoms: [{ uom: 'Nos', conversion_factor: 1 }] },
  { name: 'SVC-01', item_code: 'SVC-01', item_name: 'خدمت نصب ردیاب', item_group: 'Services', stock_uom: 'Hour', is_stock_item: 0, has_serial_no: 0, is_sales_item: 1, disabled: 0, uoms: [{ uom: 'Hour', conversion_factor: 1 }] }
]
const bins = [
  { item_code: 'GPS-01', warehouse: 'Stores - AFC', actual_qty: 3 },
  { item_code: 'CABLE-01', warehouse: 'Stores - AFC', actual_qty: 10 },
  { item_code: 'GPS-01', warehouse: 'Finished Goods - AFC', actual_qty: 1 }
]
const serials = [
  { name: '00SN-1001', serial_no: '00SN-1001', item_code: 'GPS-01', warehouse: 'Stores - AFC', status: 'Active', company },
  { name: '00SN-1002', serial_no: '00SN-1002', item_code: 'GPS-01', warehouse: 'Stores - AFC', status: 'Active', company },
  { name: '00SN-1003', serial_no: '00SN-1003', item_code: 'GPS-01', warehouse: 'Stores - AFC', status: 'Active', company },
  { name: '00SN-9999', serial_no: '00SN-9999', item_code: 'GPS-01', warehouse: 'Finished Goods - AFC', status: 'Active', company }
]

const initialInvoices = [
  {
    name: 'ACC-SINV-2026-00001', modified: '2026-12-20 10:00:00', doctype: 'Sales Invoice', docstatus: 1, is_return: 0,
    status: 'Partly Paid', customer: 'CUST-01', customer_name: 'شرکت آسا صنعت', tax_id: '10100123456',
    company, currency: 'IRR', conversion_rate: 1, selling_price_list: 'Standard Selling',
    set_warehouse: 'Stores - AFC', update_stock: 1, posting_date: '2026-12-20', due_date: '2026-12-30',
    contact_display: 'علی رضایی', contact_mobile: '09120001122', address_display: 'تهران، خیابان ولیعصر',
    debit_to: 'Debtors - AFC', taxes_and_charges: null, taxes: [], discount_amount: 0, additional_discount_percentage: 0,
    apply_discount_on: 'Net Total', total: 2500000, net_total: 2500000, total_taxes_and_charges: 0, grand_total: 2500000, outstanding_amount: 1000000,
    items: [
      { name: 'SII-1', item_code: 'GPS-01', item_name: 'ردیاب تلتونیکا', qty: 1, uom: 'Nos', stock_uom: 'Nos', conversion_factor: 1, rate: 2000000, price_list_rate: 2000000, amount: 2000000, warehouse: 'Stores - AFC', has_serial_no: 1, serial_no: '00SN-0500', income_account: 'Sales - AFC', expense_account: 'COGS - AFC', cost_center: 'Main - AFC' },
      { name: 'SII-2', item_code: 'LIC-01', item_name: 'لایسنس سالانه پلتفرم', qty: 1, uom: 'Nos', stock_uom: 'Nos', conversion_factor: 1, rate: 500000, price_list_rate: 500000, amount: 500000, income_account: 'Sales - AFC', cost_center: 'Main - AFC' }
    ]
  },
  {
    name: 'ACC-SINV-2026-00002', modified: '2026-12-22 10:00:00', doctype: 'Sales Invoice', docstatus: 1, is_return: 0,
    status: 'Paid', customer: 'CUST-01', customer_name: 'شرکت آسا صنعت', company, currency: 'IRR',
    posting_date: '2026-12-22', due_date: '2026-12-22', grand_total: 500000, outstanding_amount: 0, net_total: 500000,
    items: []
  },
  {
    name: 'ACC-SINV-2026-00003', modified: '2026-12-10 10:00:00', doctype: 'Sales Invoice', docstatus: 1, is_return: 0,
    status: 'Overdue', customer: 'CUST-01', customer_name: 'شرکت آسا صنعت', company, currency: 'IRR',
    posting_date: '2026-12-10', due_date: '2026-12-15', grand_total: 300000, outstanding_amount: 300000, net_total: 300000,
    items: []
  },
  {
    name: 'ACC-SINV-2026-00004', modified: '2026-12-24 10:00:00', doctype: 'Sales Invoice', docstatus: 0, is_return: 0,
    status: 'Draft', customer: 'CUST-01', customer_name: 'شرکت آسا صنعت', company, currency: 'IRR',
    posting_date: '2026-12-24', due_date: '2026-12-24', grand_total: 400000, outstanding_amount: 400000, net_total: 400000,
    debit_to: 'Debtors - AFC', selling_price_list: 'Standard Selling', update_stock: 0, items: []
  }
]

function matchesFilters(row, filters) {
  return filters.every(filter => {
    const [field, operator, value] = filter.length === 4 ? filter.slice(1) : filter
    const actual = row[field]
    if (operator === 'in') return Array.isArray(value) && value.includes(actual)
    if (operator === '>=') return String(actual ?? '') >= String(value)
    if (operator === '<=') return String(actual ?? '') <= String(value)
    if (operator === 'like') {
      const needle = String(value).replace(/%/g, '').toLowerCase()
      return String(actual ?? '').toLowerCase().includes(needle)
    }
    return actual === value || String(actual ?? '') === String(value)
  })
}

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* next */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

async function mock(context) {
  const unexpected = []
  const calls = []
  const denied = new Set()
  const failures = new Set()
  const invoices = structuredClone(initialInvoices)
  let seq = 10
  const catalog = {
    'Sales Invoice': invoices,
    'Customer': customers,
    'Contact': contacts,
    'Address': addresses,
    'Warehouse': warehouses,
    'Item': items,
    'Bin': bins,
    'Serial No': serials,
    'Price List': [{ name: 'Standard Selling', currency: 'IRR', enabled: 1, selling: 1 }],
    'Sales Taxes and Charges Template': [{ name: 'Iran Tax - AFC', company, disabled: 0 }],
    'Fiscal Year': [{ name: '2026-2027', year_start_date: '2020-01-01', year_end_date: '2040-01-01', disabled: 0 }],
    'Payment Entry Reference': [{ parent: 'ACC-PAY-2026-00001', reference_doctype: 'Sales Invoice', reference_name: 'ACC-SINV-2026-00001', allocated_amount: 1500000, docstatus: 1 }],
    'Payment Entry': [{ name: 'ACC-PAY-2026-00001', posting_date: '2026-12-21', mode_of_payment: 'بانک' }],
    'Stock Ledger Entry': [{ name: 'SLE-1', voucher_type: 'Sales Invoice', voucher_no: 'ACC-SINV-2026-00001', item_code: 'GPS-01', warehouse: 'Stores - AFC', actual_qty: -1, qty_after_transaction: 3, stock_uom: 'Nos', is_cancelled: 0, posting_date: '2026-12-20', posting_time: '10:00:00' }],
    'Serial and Batch Entry': [{ parent: 'SBB-1', serial_no: '00SN-0500', voucher_type: 'Sales Invoice', voucher_no: 'ACC-SINV-2026-00001', docstatus: 1, is_cancelled: 0 }],
    'Serial and Batch Bundle': [{ name: 'SBB-1', item_code: 'GPS-01', voucher_detail_no: 'SII-1' }]
  }
  const single = {
    'Global Defaults': { default_company: company, default_currency: 'IRR' },
    'Selling Settings': { selling_price_list: 'Standard Selling' },
    'Stock Settings': { default_warehouse: 'Stores - AFC', allow_negative_stock: 0 },
    'Company': {
      name: company, default_currency: 'IRR', default_receivable_account: 'Debtors - AFC',
      default_income_account: 'Sales - AFC', default_expense_account: 'Cost of Goods Sold - AFC',
      cost_center: 'Main - AFC', enable_perpetual_inventory: 1
    }
  }
  const find = (type, name) => (catalog[type] ?? []).find(r => r.name === name)

  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    if (url.origin !== new URL(base).origin) {
      unexpected.push(url.href)
      return route.abort()
    }
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token = "sales-test";</script>' })
    if (!path.startsWith('/api/')) return route.continue()
    const reply = message => route.fulfill({ json: { message } })
    const data = result => route.fulfill({ json: { data: result } })

    if (path.endsWith('.get_logged_user')) return reply('sales@example.invalid')
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.has_permission')) {
      const doctype = url.searchParams.get('doctype')
      const perm = url.searchParams.get('perm_type')
      return reply({ has_permission: !denied.has(`${doctype}:${perm}`) })
    }
    if (path.endsWith('.get_taxes_and_charges')) {
      return reply([{ charge_type: 'On Net Total', rate: 7, description: 'VAT @ 7.0', account_head: 'VAT - AFC', included_in_print_rate: 0 }])
    }
    if (path.endsWith('.get_item_details')) {
      const { args } = request.postDataJSON()
      const item = find('Item', args.item_code)
      if (!item) return route.fulfill({ status: 404, json: {} })
      const rates = { 'GPS-01': 2000000, 'CABLE-01': 100000, 'LIC-01': 500000, 'SVC-01': 300000 }
      const rate = rates[item.name] ?? 0
      return reply({
        item_code: item.name, item_name: item.item_name, description: '', stock_uom: item.stock_uom,
        uom: args.uom || item.stock_uom, conversion_factor: 1, price_list_rate: rate, rate,
        warehouse: item.is_stock_item ? (args.set_warehouse || 'Stores - AFC') : null,
        income_account: 'Sales - AFC', expense_account: 'COGS - AFC', cost_center: 'Main - AFC'
      })
    }
    if (path.endsWith('.get_list')) {
      const { doctype, filters = [], or_filters: orFilters = [], limit_start = 0, limit_page_length = 20 } = request.postDataJSON()
      if (failures.has(doctype)) return route.fulfill({ status: 417, json: { exc_type: 'ValidationError' } })
      const filtered = (catalog[doctype] ?? []).filter(r => matchesFilters(r, filters))
      const searched = orFilters.length ? filtered.filter(r => orFilters.some(f => matchesFilters(r, [f]))) : filtered
      return reply(searched.slice(limit_start, limit_start + limit_page_length))
    }
    if (path.endsWith('.submit')) {
      const { doc } = request.postDataJSON()
      const found = find('Sales Invoice', doc.name)
      if (!found) return route.fulfill({ status: 404, json: {} })
      Object.assign(found, doc, { docstatus: 1, status: found.is_return ? 'Return' : 'Unpaid' })
      calls.push({ action: 'submit', name: doc.name })
      return reply(found)
    }
    if (path.endsWith('.cancel')) {
      const { name } = request.postDataJSON()
      const found = find('Sales Invoice', name)
      if (!found) return route.fulfill({ status: 404, json: {} })
      found.docstatus = 2
      found.status = 'Cancelled'
      calls.push({ action: 'cancel', name })
      return reply(found)
    }
    const match = /^\/api\/resource\/([^/]+)(?:\/(.+))?$/.exec(path)
    if (match) {
      const type = decodeURIComponent(match[1])
      const name = match[2] && decodeURIComponent(match[2])
      if (method === 'GET') {
        if (single[type]) return data(single[type])
        if (type === 'Company' && name === company) return data(single.Company)
        const rows = catalog[type]
        if (rows) return name ? (find(type, name) ? data(find(type, name)) : route.fulfill({ status: 404, json: {} })) : data(rows)
      } else if (method === 'POST' && type === 'Sales Invoice') {
        const body = request.postDataJSON()
        const calcItems = (body.items || []).map((row, index) => {
          const base = Number(row.price_list_rate ?? row.rate ?? 0)
          const disc = Number(row.discount_percentage ?? 0) > 0 ? base * Number(row.discount_percentage) / 100 : Number(row.discount_amount ?? 0)
          const netRate = Math.max(0, base - disc)
          return { ...row, name: `NEW-ROW-${index}`, rate: netRate, amount: Math.round(netRate * Number(row.qty)) }
        })
        const netTotal = calcItems.reduce((sum, r) => sum + r.amount, 0)
        const discTotal = Number(body.additional_discount_percentage ?? 0) > 0
          ? Math.round(netTotal * Number(body.additional_discount_percentage) / 100)
          : Number(body.discount_amount ?? 0)
        const grand = netTotal - discTotal
        const saved = {
          ...body, doctype: 'Sales Invoice', name: `ACC-SINV-2026-${String(seq++).padStart(5, '0')}`,
          modified: '2026-12-25 12:00:00', docstatus: 0, status: body.is_return ? 'Draft' : 'Draft',
          customer_name: 'شرکت آسا صنعت', net_total: netTotal - discTotal, discount_amount: discTotal,
          grand_total: grand, outstanding_amount: grand, items: calcItems
        }
        invoices.unshift(saved)
        calls.push({ action: 'create', name: saved.name, body })
        return data(saved)
      } else if (method === 'DELETE' && type === 'Sales Invoice' && name) {
        const idx = invoices.findIndex(r => r.name === name)
        if (idx >= 0) invoices.splice(idx, 1)
        calls.push({ action: 'delete', name })
        return route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify('ok') })
      }
    }
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 501, json: {} })
  })
  return { calls, unexpected, denied, failures }
}

async function choose(scope, label, option) {
  const re = new RegExp(`^${label}\\*?$`)
  await scope.getByRole('combobox', { name: re }).or(scope.getByRole('button', { name: re })).click()
  const page = typeof scope.page === 'function' ? scope.page() : scope
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'horizontal overflow')
}

async function verify(browser, width, theme) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: theme, reducedMotion: 'reduce' })
  try {
    const { calls, unexpected, denied, failures } = await mock(context)
    const page = await context.newPage()
    page.on('console', msg => { if (msg.type() === 'error') console.error('CONSOLE:', msg.text()) })
    page.on('pageerror', err => console.error('PAGEERROR:', err.message))
    page.setDefaultTimeout(12000)
    await page.addInitScript(v => localStorage.setItem('farzam-playground-theme', v), theme)
    const layout = width < 768 ? 'cards' : 'table'
    const heavy = width === 1440 && theme === 'light'

    // 1. Sales list
    await page.goto(`${base}/app/sales`)
    await page.getByTestId('sales-page').waitFor()
    const list = () => page.getByTestId(`sales-records-${layout}`)
    await list().waitFor()
    await list().getByText('ACC-SINV-2026-00001').first().waitFor()
    await list().getByText('تسویه جزئی').first().waitFor()
    await list().getByText('تسویه‌شده').first().waitFor()
    await list().getByText('سررسید گذشته').first().waitFor()
    await list().getByText('پیش‌نویس').first().waitFor()
    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
    assert.equal(await page.locator('html').evaluate(n => n.classList.contains('dark')), theme === 'dark')
    await noOverflow(page)
    if (width >= 1280) {
      const tableFits = await list().evaluate(el => el.scrollWidth <= el.clientWidth + 1)
      assert.ok(tableFits, 'sales table has horizontal scrollbar on desktop')
    }
    await page.screenshot({ path: join(out, `sales-list-${width}-${theme}.png`), fullPage: true })

    // 2. Sales record view (submitted, partly paid, payments + stock + serials)
    await page.goto(`${base}/app/sales/ACC-SINV-2026-00001`)
    const record = page.getByTestId('sales-document-page')
    await record.getByText('ACC-SINV-2026-00001').first().waitFor()
    await record.getByText('تسویه جزئی').first().waitFor()
    await record.getByText('ACC-PAY-2026-00001').waitFor()
    await record.getByText('00SN-0500').first().waitFor()
    await noOverflow(page)
    await page.screenshot({ path: join(out, `sales-record-${width}-${theme}.png`), fullPage: true })

    // 3. New mixed sales form (tracker + license + service)
    await page.goto(`${base}/app/sales/new`)
    const formPage = page.getByTestId('sales-document-page')
    await formPage.getByRole('heading', { name: 'فروش جدید' }).waitFor()
    // Historical 7% tax template must keep VAT switch disabled with clear warning!
    assert.equal(await formPage.getByTestId('sales-vat-switch').isDisabled(), true)
    await formPage.getByText(/Iran Tax - AFC/).waitFor()
    await choose(formPage, 'مشتری', 'شرکت آسا صنعت')

    // Row 0: serialized GPS tracker
    const row0 = formPage.getByTestId('sales-item-0')
    await choose(row0, 'کالا یا خدمت', 'ردیاب تلتونیکا · GPS-01')
    await row0.getByTestId('sales-stock-qty-0').waitFor()
    await row0.getByRole('textbox', { name: 'تعداد' }).fill('2')
    await row0.getByTestId('open-serial-picker-0').click()
    const picker = page.getByRole('dialog', { name: 'انتخاب سریال / IMEI موجود' })
    await picker.waitFor()
    await picker.getByRole('checkbox', { name: '00SN-1001' }).click()
    await picker.getByRole('checkbox', { name: '00SN-1002' }).click()
    await picker.getByRole('button', { name: /اعمال ۲ سریال/ }).click()
    await picker.waitFor({ state: 'hidden' })
    assert.equal(await row0.getByTestId('sales-serial-0').inputValue(), '00SN-1001\n00SN-1002')

    // Row 1: license (non-stock, NO warehouse/serial)
    await formPage.getByRole('button', { name: 'افزودن قلم' }).click()
    const row1 = formPage.getByTestId('sales-item-1')
    await choose(row1, 'کالا یا خدمت', 'لایسنس سالانه پلتفرم · LIC-01')
    assert.equal(await row1.getByTestId('sales-stock-qty-1').count(), 0)
    assert.equal(await row1.getByTestId('sales-serial-1').count(), 0)

    // Row 2: service (non-stock, NO warehouse/serial)
    await formPage.getByRole('button', { name: 'افزودن قلم' }).click()
    const row2 = formPage.getByTestId('sales-item-2')
    await choose(row2, 'کالا یا خدمت', 'خدمت نصب ردیاب · SVC-01')
    assert.equal(await row2.getByTestId('sales-stock-qty-2').count(), 0)

    await noOverflow(page)
    await page.screenshot({ path: join(out, `sales-form-${width}-${theme}.png`), fullPage: true })

    if (heavy) {
      // Save draft, submit, and open return modal
      await formPage.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }).click()
      await page.waitForURL(/\/app\/sales\/ACC-SINV-2026-00010$/)
      await formPage.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor()
      const created = calls.find(c => c.action === 'create')
      assert.ok(created, 'create call missing')
      assert.equal(created.body.update_stock, 1)
      assert.equal(created.body.items[0].serial_no, '00SN-1001\n00SN-1002')
      assert.equal(created.body.items[1].warehouse, null)
      assert.equal(created.body.items[2].warehouse, null)
      assert.equal(created.body.contact_person, 'CONT-01')
      assert.equal(created.body.customer_address, 'ADDR-01')

      await formPage.getByRole('button', { name: 'ثبت نهایی فروش' }).click()
      const submitDialog = page.getByRole('dialog', { name: 'ثبت نهایی فاکتور فروش' })
      await submitDialog.waitFor()
      await submitDialog.getByRole('button', { name: 'ثبت نهایی فروش' }).click()
      await submitDialog.waitFor({ state: 'hidden' })
      await formPage.getByText('ثبت نهایی شد').waitFor()
      assert.ok(calls.some(c => c.action === 'submit' && c.name === 'ACC-SINV-2026-00010'))

      // Return modal creates a linked return draft
      await formPage.getByRole('button', { name: 'برگشت از فروش' }).click()
      const returnModal = page.getByRole('dialog', { name: 'ایجاد برگشت از فروش' })
      await returnModal.waitFor()
      await returnModal.getByRole('button', { name: 'ساخت پیش‌نویس برگشت' }).click()
      await page.waitForURL(/\/app\/sales\/ACC-SINV-2026-00011$/)
      await formPage.getByRole('heading', { name: 'برگشت از فروش' }).waitFor()

      // API error state
      failures.add('Sales Invoice')
      await page.goto(`${base}/app/sales`)
      await page.getByRole('alert').filter({ hasText: 'خطا در بارگیری فروش‌ها' }).waitFor()
      failures.delete('Sales Invoice')
      await page.getByRole('button', { name: 'تلاش دوباره' }).click()
      await list().getByText('ACC-SINV-2026-00001').first().waitFor()

      // Read-only permissions hide create button
      denied.add('Sales Invoice:create')
      await page.goto(`${base}/app/sales`)
      await list().waitFor()
      assert.equal(await page.getByRole('link', { name: 'فروش جدید' }).count(), 0)
      denied.clear()
    }

    assert.deepEqual(unexpected, [])
    console.log(`PASS sales browser ${width}px ${theme}`)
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
  console.log(`PASS sales screenshots: ${out}`)
} finally {
  await browser.close()
}
