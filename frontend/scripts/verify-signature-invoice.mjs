import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'

const BASE_URL = process.env.FARZAM_URL || 'http://127.0.0.1:5173'
const OUT_DIR = path.join(os.tmpdir(), 'farzam-signature-invoice-ui')
fs.mkdirSync(OUT_DIR, { recursive: true })

const VIEWPORTS = [
  { name: '320', width: 320, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 960 },
  { name: '1440', width: 1440, height: 900 }
]

const PEYDA_REG_B64 = fs.readFileSync(path.resolve(process.cwd(), 'frontend/public/brand/fonts/Peyda-Regular.woff2')).toString('base64')
const PEYDA_BOLD_B64 = fs.readFileSync(path.resolve(process.cwd(), 'frontend/public/brand/fonts/Peyda-Bold.woff2')).toString('base64')

const SAMPLE_HTML = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
  @font-face{font-family:'Peyda';src:url('data:font/woff2;base64,${PEYDA_REG_B64}') format('woff2');font-weight:400;font-style:normal}
  @font-face{font-family:'Peyda';src:url('data:font/woff2;base64,${PEYDA_BOLD_B64}') format('woff2');font-weight:700;font-style:normal}
  html,body{margin:0;padding:18mm 14mm;background:#FFFFFF;color:#102333;font-family:'Peyda',sans-serif;direction:rtl}
  .hdr{display:flex;justify-content:space-between;border-bottom:2px solid #102333;padding-bottom:10px;margin-bottom:14px}
  .tbl{width:100%;border-collapse:collapse}
  .tbl th{background:#102333;color:#fff;padding:8px;text-align:right}
  .tbl td{padding:8px;border-bottom:1px solid #ddd}
  .grand{background:#102333;color:#fff;padding:10px 14px;display:inline-block;margin-top:14px;border-radius:4px;font-weight:700}
</style></head><body>
  <div class="hdr"><strong>شرکت آتی فرزام ایرانیان</strong><span>فاکتور فروش — ACC-SINV-TEST-001</span></div>
  <table class="tbl"><thead><tr><th>ردیف</th><th>کالا</th><th>تعداد</th><th>مبلغ</th></tr></thead>
  <tbody><tr><td>۱</td><td>ردیاب خودرو FZ-900</td><td>۲</td><td>۶٬۰۰۰٬۰۰۰ تومان</td></tr></tbody></table>
  <div class="grand">مبلغ نهایی: ۶٬۶۰۰٬۰۰۰ تومان</div>
</body></html>`

const MOCK_INVOICE = {
  name: 'ACC-SINV-TEST-001',
  docstatus: 0,
  is_return: 0,
  status: 'Draft',
  customer: 'CUST-1',
  customer_name: 'شرکت آزمایشی فرزام',
  company: 'Ati farzam Co.',
  currency: 'IRR',
  conversion_rate: 1,
  selling_price_list: 'Standard Selling',
  debit_to: 'Debtors - AFC',
  posting_date: '2026-12-25',
  due_date: '2027-01-10',
  net_total: 60000000,
  total: 60000000,
  discount_amount: 0,
  total_taxes_and_charges: 0,
  grand_total: 60000000,
  outstanding_amount: 60000000,
  update_stock: 0,
  items: [
    {
      name: 'ROW-1',
      item_code: 'LIC-TEST',
      item_name: 'لایسنس سامانه ردیابی',
      qty: 2,
      uom: 'Unit',
      stock_uom: 'Unit',
      conversion_factor: 1,
      rate: 30000000,
      amount: 60000000,
      income_account: 'Sales - AFC',
      cost_center: 'Main - AFC',
      is_stock_item: 0,
      has_serial_no: 0
    }
  ],
  taxes: []
}

async function setupMocks(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const p = url.pathname
    if (p.includes('get_logged_user')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'tester@farzam.localhost' }) })
    }
    if (p.includes('has_permission')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { has_permission: state.allowSales } }) })
    }
    if (p.includes('frappe.client.get_value')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: {
            default_company: 'Ati farzam Co.',
            default_currency: 'IRR',
            default_selling_price_list: 'Standard Selling',
            default_income_account: 'Sales - AFC',
            default_expense_account: 'COGS - AFC',
            cost_center: 'Main - AFC'
          }
        })
      })
    }
    if (p.includes('frappe.client.get_list')) {
      const body = route.request().postDataJSON?.() || {}
      const doctype = body.doctype
      if (doctype === 'Sales Invoice') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: state.doc.docstatus === 0 ? [state.doc] : [state.doc] }) })
      }
      if (doctype === 'Customer') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: 'CUST-1', customer_name: 'شرکت آزمایشی فرزام' }] }) })
      }
      if (doctype === 'Company') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: 'Ati farzam Co.', default_currency: 'IRR' }] }) })
      }
      if (doctype === 'Sales Taxes and Charges Template') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [] }) })
      }
      if (doctype === 'Warehouse') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [] }) })
      }
      if (doctype === 'Item') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: 'LIC-TEST', item_name: 'لایسنس سامانه ردیابی', stock_uom: 'Unit', is_stock_item: 0, has_serial_no: 0, is_sales_item: 1 }] }) })
      }
      if (doctype === 'Price List') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: 'Standard Selling', currency: 'IRR', enabled: 1 }] }) })
      }
      if (doctype === 'Fiscal Year') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: '2026-2027', year_start_date: '2026-01-01', year_end_date: '2027-12-31', disabled: 0 }] }) })
      }
      if (doctype === 'Account') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: 'Debtors - AFC', account_type: 'Receivable' }, { name: 'Sales - AFC', account_type: 'Income Account' }] }) })
      }
      if (doctype === 'Cost Center') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [{ name: 'Main - AFC' }] }) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [] }) })
    }
    if (p.includes('frappe.client.get_single_value')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Ati farzam Co.' }) })
    }
    if (p.includes('frappe.client.get')) {
      const body = route.request().postDataJSON?.() || {}
      if (body.doctype === 'Company') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { name: 'Ati farzam Co.', default_currency: 'IRR', default_income_account: 'Sales - AFC', default_expense_account: 'COGS - AFC', cost_center: 'Main - AFC' } }) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: state.doc }) })
    }
    if (p.startsWith('/api/resource/Stock%20Settings/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { name: 'Stock Settings', default_warehouse: '' } }) })
    }
    if (p.includes('frappe.client.submit')) {
      state.submitCalls++
      state.doc = { ...state.doc, docstatus: 1, status: 'Unpaid' }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: state.doc }) })
    }
    if (p.startsWith('/api/resource/Sales%20Invoice/')) {
      if (!state.allowSales) {
        return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ exc_type: 'PermissionError' }) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: state.doc }) })
    }
    if (p.startsWith('/api/resource/Company/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            name: 'Ati farzam Co.',
            default_currency: 'IRR',
            default_receivable_account: 'Debtors - AFC',
            default_income_account: 'Sales - AFC',
            default_expense_account: 'COGS - AFC',
            cost_center: 'Main - AFC'
          }
        })
      })
    }
    if (p.startsWith('/api/resource/Global%20Defaults/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { name: 'Global Defaults', default_company: 'Ati farzam Co.', default_currency: 'IRR' } }) })
    }
    if (p.startsWith('/api/resource/Selling%20Settings/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { name: 'Selling Settings', selling_price_list: 'Standard Selling' } }) })
    }
    if (p.startsWith('/api/resource/Fiscal%20Year')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ name: '2026-2027', year_start_date: '2026-01-01', year_end_date: '2027-12-31', disabled: 0 }] }) })
    }
    if (p.startsWith('/api/resource/Sales%20Taxes%20and%20Charges%20Template')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) })
    }
    if (p.startsWith('/api/resource/Price%20List')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ name: 'Standard Selling', currency: 'IRR', enabled: 1 }] }) })
    }
    if (p.startsWith('/api/resource/Warehouse')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) })
    }
    if (p.startsWith('/api/resource/Customer')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ name: 'CUST-1', customer_name: 'شرکت آزمایشی فرزام' }] }) })
    }
    if (p.startsWith('/api/resource/Item')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ name: 'LIC-TEST', item_name: 'لایسنس سامانه ردیابی', stock_uom: 'Unit', is_stock_item: 0, has_serial_no: 0, is_sales_item: 1 }] }) })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: {} }) })
  })

  await page.route('**/__frappe/**', async (route) => {
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<html><script>frappe.csrf_token = "test-csrf";</script></html>' })
  })

  await page.route('**/__farzam_invoice/**', async (route) => {
    const url = new URL(route.request().url())
    state.invoiceRequests.push(url.search)
    const fmt = url.searchParams.get('format')
    if (fmt === 'pdf') {
      if (state.failPdf) {
        return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'خطای آزمایشی در تولید PDF' }) })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        headers: { 'Content-Disposition': 'attachment; filename="Farzam-Invoice-ACC-SINV-TEST-001.pdf"' },
        body: Buffer.from('%PDF-1.4\n%test\n%%EOF')
      })
    }
    if (!state.allowSales) {
      return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'مجوز مشاهده یا چاپ این فاکتور فروش را ندارید.' }) })
    }
    return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SAMPLE_HTML })
  })
}

async function run() {
  const browser = await chromium.launch()
  const errors = []

  // 1. Visual + responsive + light/dark matrix on Preview Modal & Output Settings
  for (const theme of ['light', 'dark']) {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      page.on('pageerror', (e) => errors.push(`PAGEERROR ${theme} ${vp.name}: ${e.message}`))
      const state = { doc: { ...MOCK_INVOICE }, allowSales: true, failPdf: false, submitCalls: 0, invoiceRequests: [] }
      await setupMocks(page, state)

      await page.addInitScript((t) => {
        localStorage.setItem('nuxt-color-mode', t)
      }, theme)
      await page.goto(`${BASE_URL}/app/sales/ACC-SINV-TEST-001`, { waitUntil: 'networkidle' })
      await page.evaluate((t) => {
        document.documentElement.classList.toggle('dark', t === 'dark')
      }, theme)
      await page.getByTestId('sales-invoice-preview-btn').waitFor({ state: 'visible', timeout: 15000 })
      await page.getByTestId('sales-invoice-preview-btn').click()
      await page.getByTestId('invoice-preview-iframe').waitFor({ state: 'visible', timeout: 10000 })

      // Confirm white paper canvas inside iframe even in dark mode
      const iframeBg = await page.getByTestId('invoice-preview-iframe').evaluate((el) => getComputedStyle(el).backgroundColor)
      assert.equal(iframeBg, 'rgb(255, 255, 255)', `Expected white canvas in ${theme} ${vp.name}, got ${iframeBg}`)

      // Check RTL & zero horizontal page overflow
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      assert.equal(overflow, false, `Horizontal overflow detected at ${theme} ${vp.name}`)

      if (vp.name === '1440' || vp.name === '390') {
        await page.screenshot({ path: path.join(OUT_DIR, `preview-${theme}-${vp.name}.png`), fullPage: false })
      }

      // Open settings panel & toggle unit -> verify live re-fetch with new option
      await page.getByTestId('invoice-settings-toggle').click()
      await page.getByTestId('invoice-settings-panel').waitFor({ state: 'visible' })
      if (vp.name === '1440' && theme === 'light') {
        await page.screenshot({ path: path.join(OUT_DIR, 'preview-settings-light-1440.png'), fullPage: false })
      }
      if (vp.name === '390' && theme === 'dark') {
        await page.screenshot({ path: path.join(OUT_DIR, 'preview-settings-dark-390.png'), fullPage: false })
      }
      await page.getByTestId('invoice-opt-words').click()
      await page.waitForTimeout(300)
      assert.ok(state.invoiceRequests.some((q) => q.includes('words=0')), 'Expected words=0 toggle request')

      await ctx.close()
      console.log(`PASS preview ${theme} ${vp.name}`)
    }
  }

  // 2. Submit & issue flow where PDF fails -> submitted sale is PRESERVED and retry NEVER re-submits!
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`PAGEERROR flow: ${e.message}`))
    const state = { doc: { ...MOCK_INVOICE }, allowSales: true, failPdf: true, submitCalls: 0, invoiceRequests: [] }
    await setupMocks(page, state)

    await page.goto(`${BASE_URL}/app/sales/ACC-SINV-TEST-001`, { waitUntil: 'networkidle' })
    await page.getByTestId('sales-submit-more-btn').waitFor({ state: 'visible', timeout: 15000 })
    await page.getByTestId('sales-submit-more-btn').click()
    await page.getByRole('menuitem', { name: 'ثبت فروش و صدور فاکتور' }).click()
    try {
      await page.getByRole('button', { name: 'ثبت فروش و صدور فاکتور' }).waitFor({ state: 'visible', timeout: 8000 })
    } catch (e) {
      const alerts = await page.locator('[role="alert"]').allTextContents()
      console.error('ALERTS ON SCREEN:', alerts)
      throw e
    }
    await page.getByRole('button', { name: 'ثبت فروش و صدور فاکتور' }).click()

    await page.getByTestId('invoice-pdf-error').waitFor({ state: 'visible', timeout: 10000 })
    assert.equal(state.submitCalls, 1, 'Expected exactly 1 submit call')
    assert.equal(state.doc.docstatus, 1, 'Expected sale to stay submitted even when PDF failed')

    // Now let PDF succeed and retry ONLY the PDF (no extra submit!)
    state.failPdf = false
    await page.getByRole('button', { name: 'بستن' }).last().click()
    await page.getByTestId('sales-pdf-retry-alert').waitFor({ state: 'visible' })
    await page.getByTestId('sales-pdf-retry-btn').click()
    await page.waitForTimeout(500)
    assert.equal(state.submitCalls, 1, 'PDF retry must NEVER re-submit the sale!')
    console.log('PASS submit+issue PDF-fail preserves sale & retry never re-submits')
    await ctx.close()
  }

  // 3. Real middleware auth/permission gate smoke check (unauthenticated must get 401!)
  {
    const resp = await fetch(`${BASE_URL}/__farzam_invoice/ACC-SINV-2026-00001?format=html`)
    assert.equal(resp.status, 401, `Expected 401 unauthenticated from middleware, got ${resp.status}`)
    const badResp = await fetch(`${BASE_URL}/__farzam_invoice/..%2Fetc%2Fpasswd?format=html`)
    assert.equal(badResp.status, 400, `Expected 400 for invalid invoice name, got ${badResp.status}`)
    console.log('PASS middleware rejects unauthenticated (401) and path traversal (400)')
  }

  await browser.close()
  assert.equal(errors.length, 0, `Unexpected page errors:\n${errors.join('\n')}`)
  console.log(`ALL PASS — screenshots in ${OUT_DIR}`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
