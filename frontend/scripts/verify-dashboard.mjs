import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = new URL(process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173').origin
const out = process.env.FARZAM_DASHBOARD_SHOTS || join(tmpdir(), 'farzam-dashboard')

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* continue */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

async function setupMock(context, { restricted = false } = {}) {
  await context.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (url.origin !== base) return route.abort()
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token="dash-test";</script>' })
    if (!path.startsWith('/api/')) return route.continue()

    const reply = message => route.fulfill({ json: { message } })
    if (path.endsWith('.get_logged_user')) return reply(restricted ? 'viewer@example.invalid' : 'manager@example.invalid')
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.has_permission')) {
      const dt = url.searchParams.get('doctype')
      if (restricted) return reply({ has_permission: dt === 'Customer' })
      return reply({ has_permission: true })
    }
    if (path.endsWith('query_report.run')) {
      const body = req.postDataJSON() || {}
      const rep = body.report_name
      if (rep === 'Profit and Loss Statement') {
        return reply({
          columns: [
            { fieldname: 'account', label: 'Account' },
            { fieldname: 'oct_2026', label: 'Oct 2026' },
            { fieldname: 'nov_2026', label: 'Nov 2026' },
            { fieldname: 'dec_2026', label: 'Dec 2026' },
            { fieldname: 'total', label: 'Total' }
          ],
          result: [
            { account_name: 'Total Income (Credit)', oct_2026: 120000000, nov_2026: 180000000, dec_2026: 220000000, total: 520000000 },
            { account_name: 'Cost of Goods Sold - AFC', oct_2026: 60000000, nov_2026: 85000000, dec_2026: 95000000, total: 240000000 },
            { account_name: 'Indirect Expenses - AFC', oct_2026: 25000000, nov_2026: 30000000, dec_2026: 35000000, total: 90000000 },
            { account: 'Salary - AFC', account_name: 'Salary', is_group: 0, indent: 2, total: 60000000 },
            { account: 'Office Rent - AFC', account_name: 'Office Rent', is_group: 0, indent: 2, total: 30000000 },
            { account_name: 'Total Expense (Debit)', oct_2026: 85000000, nov_2026: 115000000, dec_2026: 130000000, total: 330000000 },
            { account_name: 'Profit for the year', oct_2026: 35000000, nov_2026: 65000000, dec_2026: 90000000, total: 190000000 }
          ]
        })
      }
      if (rep === 'Gross Profit') {
        const g = body.filters?.group_by || 'Invoice'
        if (g === 'Item Group') {
          return reply({
            columns: [{ fieldname: 'item_group', label: 'Item Group' }, { fieldname: 'selling_amount', label: 'Selling Amount' }],
            result: [
              { item_group: 'ردیاب GPS', selling_amount: 320000000 },
              { item_group: 'لایسنس نرم‌افزار', selling_amount: 120000000 },
              { item_group: 'خدمات نصب', selling_amount: 80000000 }
            ]
          })
        }
        if (g === 'Customer') {
          return reply({
            columns: [{ fieldname: 'customer', label: 'Customer' }, { fieldname: 'selling_amount', label: 'Selling Amount' }],
            result: [
              { customer: 'C1', customer_name: 'شرکت حمل‌ونقل آریانا', selling_amount: 280000000 },
              { customer: 'C2', customer_name: 'باربری تهران', selling_amount: 240000000 }
            ]
          })
        }
        return reply({
          columns: [{ fieldname: 'item_code', label: 'Item' }, { fieldname: 'selling_amount', label: 'Selling Amount' }],
          result: [
            { item_code: 'GPS-01', item_name: 'ردیاب FMB920', selling_amount: 320000000 },
            { item_code: 'LIC-1Y', item_name: 'لایسنس سالانه', selling_amount: 120000000 }
          ]
        })
      }
      if (rep === 'Stock Balance') {
        return reply({
          columns: [{ fieldname: 'item_code', label: 'Item' }, { fieldname: 'warehouse', label: 'Warehouse' }, { fieldname: 'bal_qty', label: 'Qty' }, { fieldname: 'bal_val', label: 'Value' }],
          result: [
            { item_code: 'GPS-01', warehouse: 'انبار مرکزی - AFC', bal_qty: 24, bal_val: 480000000 },
            { item_code: 'SIM-01', warehouse: 'انبار مرکزی - AFC', bal_qty: 0, bal_val: 0 }
          ]
        })
      }
      if (rep === 'Accounts Receivable Summary') {
        return reply({ columns: [], result: [{ party: 'C1', outstanding: 85000000 }] })
      }
      if (rep === 'Accounts Payable Summary') {
        return reply({ columns: [], result: [{ party: 'S1', outstanding: 42000000 }] })
      }
      if (rep === 'Sales Register') {
        return reply({
          columns: [
            { fieldname: 'invoice', label: 'شماره فاکتور', fieldtype: 'Data' },
            { fieldname: 'posting_date', label: 'تاریخ', fieldtype: 'Date' },
            { fieldname: 'customer_name', label: 'مشتری', fieldtype: 'Data' },
            { fieldname: 'net_total', label: 'جمع خالص', fieldtype: 'Currency' },
            { fieldname: 'grand_total', label: 'مبلغ نهایی', fieldtype: 'Currency' }
          ],
          result: [
            { invoice: 'ACC-SINV-2026-00001', posting_date: '2026-12-20', customer_name: 'شرکت آریانا', net_total: 220000000, grand_total: 220000000 },
            { invoice: 'ACC-SINV-2026-00002', posting_date: '2026-12-24', customer_name: 'باربری تهران', net_total: 300000000, grand_total: 300000000 }
          ],
          report_summary: [{ label: 'Total Income', value: 520000000 }]
        })
      }
      return reply({ columns: [], result: [] })
    }
    if (path.endsWith('.get_list')) {
      const { doctype } = req.postDataJSON() || {}
      if (doctype === 'Company') return reply([{ name: 'Ati farzam Co.', default_currency: 'IRR' }])
      if (doctype === 'Fiscal Year') return reply([{ name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }])
      if (doctype === 'Sales Invoice') return reply([
        { name: 'SINV-1', is_return: 0, net_total: 520000000, grand_total: 520000000, outstanding_amount: 85000000, posting_date: '2026-12-20' }
      ])
      if (doctype === 'Purchase Invoice') return reply([
        { name: 'PINV-1', supplier: 'S1', supplier_name: 'تأمین‌کننده آریا', is_return: 0, net_total: 260000000, grand_total: 260000000 }
      ])
      if (doctype === 'Account') return reply([
        { name: 'Cash - AFC', account_name: 'Cash', account_type: 'Cash' }
      ])
      if (doctype === 'Payment Entry') return reply([
        { name: 'PE-1', payment_type: 'Receive', paid_amount: 435000000, received_amount: 435000000, posting_date: '2026-12-22' }
      ])
      if (doctype === 'Contract') return reply([
        { name: 'CON-1', status: 'Active', docstatus: 1, end_date: '2027-01-10' }
      ])
      return reply([])
    }
    if (path.endsWith('.get_count')) return reply(2)
    return reply({})
  })
}

async function checkLayout(page, label) {
  const stats = await page.evaluate(() => ({
    dir: document.documentElement.dir,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    extLinks: [...document.querySelectorAll('a[href]')].filter(a => a.getAttribute('href')?.includes('/__frappe/')).length
  }))
  assert.equal(stats.dir, 'rtl', `${label}: must be RTL`)
  assert.equal(stats.extLinks, 0, `${label}: zero /__frappe/ links`)
  assert.ok(stats.scrollW <= stats.innerW + 1, `${label}: overflow ${stats.scrollW} > ${stats.innerW}`)
}

async function main() {
  await mkdir(out, { recursive: true })
  const { chromium } = playwright()
  const browser = await chromium.launch()
  try {
    // 1. Manager view
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await setupMock(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(15000)

    await page.goto(`${base}/app`, { waitUntil: 'networkidle' })
    await page.getByTestId('dashboard-top-kpis').waitFor()
    await checkLayout(page, '1440-dashboard-light')
    await page.screenshot({ path: join(out, 'dashboard-1440-light.png'), fullPage: true })

    await page.getByTestId('shell-theme-toggle').click()
    await page.waitForTimeout(250)
    await checkLayout(page, '1440-dashboard-dark')
    await page.screenshot({ path: join(out, 'dashboard-1440-dark.png'), fullPage: true })

    // Report Center + Viewer
    await page.goto(`${base}/app/reports`, { waitUntil: 'networkidle' })
    await page.getByTestId('report-catalog-grid').waitFor()
    await checkLayout(page, '1440-reports-catalog')
    await page.screenshot({ path: join(out, 'reports-1440-catalog.png'), fullPage: true })

    await page.getByTestId('report-card-sales-register').click()
    await page.getByTestId('report-export-excel').waitFor()
    await checkLayout(page, '1440-report-viewer')
    await page.screenshot({ path: join(out, 'reports-1440-viewer.png'), fullPage: true })

    // Responsive check across 768, 390, 320
    for (const width of [768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`${base}/app`, { waitUntil: 'networkidle' })
      await page.getByTestId('dashboard-top-kpis').waitFor()
      await checkLayout(page, `${width}-dashboard`)
      await page.screenshot({ path: join(out, `dashboard-${width}.png`), fullPage: true })
    }
    await ctx.close()

    // 2. Restricted non-manager user check (must NOT show management KPIs!)
    const rCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await setupMock(rCtx, { restricted: true })
    const rPage = await rCtx.newPage()
    await rPage.goto(`${base}/app`, { waitUntil: 'networkidle' })
    await rPage.getByTestId('workspace-page').waitFor()
    assert.equal(await rPage.getByTestId('dashboard-top-kpis').count(), 0, 'Restricted user must NOT see financial KPIs')
    await rCtx.close()

    console.log(`PASS verify-dashboard screenshots=${out}`)
  } finally {
    await browser.close()
  }
}

main().catch(err => {
  console.error(err?.stack || String(err))
  process.exit(err?.message?.startsWith('BLOCKED') ? 2 : 1)
})
