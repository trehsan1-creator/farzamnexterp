import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = new URL(process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173').origin
const out = process.env.FARZAM_SETTINGS_SHOTS || join(tmpdir(), 'farzam-settings')

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* continue */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

async function setupMock(context) {
  await context.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (url.origin !== base) return route.abort()
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token="settings-test";</script>' })
    if (!path.startsWith('/api/')) return route.continue()

    const reply = message => route.fulfill({ json: { message } })
    const data = d => route.fulfill({ json: { data: d } })
    if (path.endsWith('.get_logged_user')) return reply('admin@example.invalid')
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.has_permission')) return reply({ has_permission: true })
    if (path.endsWith('get_versions')) return reply({
      frappe: { version: '15.132.1' },
      erpnext: { version: '15.129.3' },
      hrms: { version: '15.64.14' }
    })
    if (path.endsWith('.get_list')) {
      const { doctype } = req.postDataJSON() || {}
      if (doctype === 'Company') return reply([{ name: 'Ati farzam Co.', default_currency: 'IRR' }])
      if (doctype === 'User') return reply([
        { name: 'admin@example.invalid', full_name: 'مدیر سیستم', email: 'admin@example.invalid', enabled: 1, user_type: 'System User' },
        { name: 'viewer@example.invalid', full_name: 'کاربر مشاهده‌گر', email: 'viewer@example.invalid', enabled: 1, user_type: 'System User' }
      ])
      if (doctype === 'Fiscal Year') return reply([{ name: '2026-2027' }])
      if (doctype === 'Cost Center') return reply([{ name: 'Main - AFC' }])
      if (doctype === 'Price List') return reply([
        { name: 'Standard Selling', selling: 1, buying: 0, currency: 'IRR', enabled: 1 },
        { name: 'Standard Buying', selling: 0, buying: 1, currency: 'IRR', enabled: 1 }
      ])
      if (doctype === 'Warehouse') return reply([{ name: 'Stores - AFC' }])
      if (doctype === 'Bank Account') return reply([{ name: 'حساب اصلی', bank: 'بانک مسکن', account: 'حساب اصلی - بانک مسکن - AFC' }])
      return reply([])
    }
    if (path.includes('/api/resource/Company/')) return data({
      name: 'Ati farzam Co.', abbr: 'AFC', default_currency: 'IRR', country: 'Iran',
      tax_id: '14001234567', registration_details: 'ثبت ۵۴۳۲۱', phone_no: '021-88001122',
      email: 'info@farzam.ir', website: 'https://farzam.ir', company_logo: ''
    })
    if (path.includes('/api/resource/User/')) return data({ roles: [{ role: 'System Manager' }] })
    if (path.includes('/api/resource/System%20Settings/')) return data({ language: 'en', time_zone: 'Asia/Tehran', country: 'Iran', float_precision: '3', enable_scheduler: 1 })
    if (path.includes('/api/resource/Accounts%20Settings/')) return data({ acc_frozen_upto: '', over_billing_allowance: 0, unlink_payment_on_cancellation_of_invoice: 1 })
    if (path.includes('/api/resource/Selling%20Settings/')) return data({ selling_price_list: 'Standard Selling', allow_multiple_items: 1 })
    if (path.includes('/api/resource/Buying%20Settings/')) return data({ buying_price_list: 'Standard Buying' })
    if (path.includes('/api/resource/Stock%20Settings/')) return data({ default_warehouse: 'Stores - AFC', valuation_method: 'FIFO', allow_negative_stock: 0 })
    if (path.includes('/api/resource/Print%20Settings/')) return data({ allow_print_for_draft: 1, allow_print_for_cancelled: 0 })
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
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await setupMock(ctx)
    const page = await ctx.newPage()
    page.setDefaultTimeout(15000)

    await page.goto(`${base}/app/settings`, { waitUntil: 'networkidle' })
    await page.getByTestId('settings-hub-grid').waitFor()
    await checkLayout(page, '1440-settings-hub-light')
    await page.screenshot({ path: join(out, 'settings-1440-hub-light.png'), fullPage: true })

    await page.getByTestId('shell-theme-toggle').click()
    await page.waitForTimeout(250)
    await checkLayout(page, '1440-settings-hub-dark')
    await page.screenshot({ path: join(out, 'settings-1440-hub-dark.png'), fullPage: true })

    // Persian search filter
    await page.getByTestId('settings-search').fill('چاپ')
    await page.waitForTimeout(150)
    assert.equal(await page.getByTestId('settings-card-print').count(), 1)
    await page.getByTestId('settings-search').fill('')

    // Open key subpages
    await page.getByTestId('settings-card-organization').click()
    await page.getByTestId('settings-section-organization').waitFor()
    await checkLayout(page, '1440-settings-org')
    await page.screenshot({ path: join(out, 'settings-1440-org.png'), fullPage: true })

    await page.goto(`${base}/app/settings/users`, { waitUntil: 'networkidle' })
    await page.getByTestId('settings-section-users').waitFor()
    await checkLayout(page, '1440-settings-users')
    await page.screenshot({ path: join(out, 'settings-1440-users.png'), fullPage: true })

    await page.goto(`${base}/app/settings/system`, { waitUntil: 'networkidle' })
    await page.getByTestId('settings-section-system').waitFor()
    await checkLayout(page, '1440-settings-system')
    await page.screenshot({ path: join(out, 'settings-1440-system.png'), fullPage: true })

    // Responsive check across 768, 390, 320
    for (const width of [768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`${base}/app/settings`, { waitUntil: 'networkidle' })
      await page.getByTestId('settings-hub-grid').waitFor()
      await checkLayout(page, `${width}-settings-hub`)
      await page.screenshot({ path: join(out, `settings-${width}-hub.png`), fullPage: true })
    }

    console.log(`PASS verify-settings screenshots=${out}`)
  } finally {
    await browser.close()
  }
}

main().catch(err => {
  console.error(err?.stack || String(err))
  process.exit(err?.message?.startsWith('BLOCKED') ? 2 : 1)
})
