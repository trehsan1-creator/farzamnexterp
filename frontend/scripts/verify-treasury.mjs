import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'

const BASE_URL = process.env.FARZAM_URL || 'http://127.0.0.1:5173'
const OUT_DIR = path.join(os.tmpdir(), 'farzam-treasury')
fs.mkdirSync(OUT_DIR, { recursive: true })

const VIEWPORTS = [
  { name: '320', width: 320, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 960 },
  { name: '1440', width: 1440, height: 900 }
]

const MOCK_ACCOUNTS = [
  { name: 'Bank Accounts - AFC', account_name: 'Bank Accounts', account_type: 'Bank', parent_account: 'Current Assets - AFC', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Cash In Hand - AFC', account_name: 'Cash In Hand', account_type: 'Cash', parent_account: 'Current Assets - AFC', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Mellat Sales - AFC', account_name: 'حساب فروش ملت', account_type: 'Bank', parent_account: 'Bank Accounts - AFC', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Pasargad Ops - AFC', account_name: 'حساب عملیاتی پاسارگاد', account_type: 'Bank', parent_account: 'Bank Accounts - AFC', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Cash - AFC', account_name: 'صندوق مرکزی', account_type: 'Cash', parent_account: 'Cash In Hand - AFC', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Petty Ops - AFC', account_name: 'تنخواه عملیاتی', account_type: 'Cash', parent_account: 'Cash In Hand - AFC', is_group: 0, disabled: 0, account_currency: 'IRR' }
]

const MOCK_BANK_ACCOUNTS = [
  { name: 'BA-1', account_name: 'حساب فروش ملت', bank: 'بانک ملت', account: 'Mellat Sales - AFC', company: 'Ati farzam Co.', account_type: 'جاری', bank_account_no: '001234567890', iban: 'IR820540102680020817909002', is_company_account: 1, is_default: 1, disabled: 0 },
  { name: 'BA-2', account_name: 'حساب عملیاتی پاسارگاد', bank: 'بانک پاسارگاد', account: 'Pasargad Ops - AFC', company: 'Ati farzam Co.', account_type: 'جاری', bank_account_no: '009876543210', iban: '', is_company_account: 1, is_default: 0, disabled: 0 },
  { name: 'BA-3', account_name: 'حساب بین‌المللی نمونه', bank: 'بانک ناشناخته تست', account: 'Mellat Sales - AFC', company: 'Ati farzam Co.', account_type: 'جاری', bank_account_no: '00004455', iban: '', is_company_account: 1, is_default: 0, disabled: 1 }
]

const MOCK_PAYMENTS = [
  { name: 'ACC-PAY-2026-00001', modified: '2026-12-25 10:00:00', docstatus: 1, payment_type: 'Receive', party_type: 'Customer', party: 'CUST-1', party_name: 'شرکت آسا صنعت', posting_date: '2026-12-25', mode_of_payment: 'Wire Transfer', paid_from: 'Debtors - AFC', paid_to: 'Mellat Sales - AFC', paid_amount: 150000000, received_amount: 150000000, reference_no: '00112233', status: 'Submitted' },
  { name: 'ACC-PAY-2026-00002', modified: '2026-12-25 09:00:00', docstatus: 1, payment_type: 'Pay', party_type: 'Supplier', party: 'SUPP-1', party_name: 'تأمین‌کننده پارس', posting_date: '2026-12-25', mode_of_payment: 'Cheque', paid_from: 'Pasargad Ops - AFC', paid_to: 'Creditors - AFC', paid_amount: 45000000, received_amount: 45000000, reference_no: '0044556677', reference_date: '2027-01-15', clearance_date: null, status: 'Submitted' },
  { name: 'ACC-PAY-2026-00003', modified: '2026-12-24 14:00:00', docstatus: 1, payment_type: 'Internal Transfer', posting_date: '2026-12-24', paid_from: 'Mellat Sales - AFC', paid_to: 'Petty Ops - AFC', paid_amount: 20000000, received_amount: 20000000, status: 'Submitted' }
]

async function mockApi(page) {
  await page.route('**/__frappe/**', async route => {
    await route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token = "treasury-csrf";</script>' })
  })
  await page.route('**/api/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const p = url.pathname
    if (p.includes('get_logged_user')) return route.fulfill({ json: { message: 'treasury@example.invalid' } })
    if (p.includes('has_permission')) return route.fulfill({ json: { message: { has_permission: true } } })
    if (p.startsWith('/api/resource/Global%20Defaults/')) {
      return route.fulfill({ json: { data: { name: 'Global Defaults', default_company: 'Ati farzam Co.' } } })
    }
    if (p.startsWith('/api/resource/Company/')) {
      return route.fulfill({
        json: {
          data: {
            name: 'Ati farzam Co.',
            default_currency: 'IRR',
            default_bank_account: 'Mellat Sales - AFC',
            default_cash_account: 'Cash - AFC',
            default_receivable_account: 'Debtors - AFC',
            default_payable_account: 'Creditors - AFC',
            cost_center: 'Main - AFC'
          }
        }
      })
    }
    if (p.includes('frappe.desk.query_report.run')) {
      const body = req.postDataJSON() || {}
      if (body.report_name === 'Accounts Receivable Summary') {
        return route.fulfill({ json: { message: { result: [{ party: 'CUST-1', invoiced: 250000000, paid: 150000000, credit_note: 0, advance: 0, outstanding: 100000000, total_due: 100000000, range1: 100000000, currency: 'IRR' }] } } })
      }
      return route.fulfill({ json: { message: { result: [{ party: 'SUPP-1', invoiced: 132000000, paid: 45000000, credit_note: 0, advance: 0, outstanding: 87000000, total_due: 87000000, range1: 0, currency: 'IRR' }] } } })
    }
    if (p.includes('frappe.client.get_list')) {
      const body = req.postDataJSON() || {}
      const dt = body.doctype
      if (dt === 'Account') return route.fulfill({ json: { message: MOCK_ACCOUNTS } })
      if (dt === 'Bank') return route.fulfill({ json: { message: [{ name: 'بانک ملت' }, { name: 'بانک پاسارگاد' }] } })
      if (dt === 'Bank Account') return route.fulfill({ json: { message: MOCK_BANK_ACCOUNTS } })
      if (dt === 'Mode of Payment') return route.fulfill({ json: { message: [{ name: 'Cash', type: 'Cash', enabled: 1 }, { name: 'Wire Transfer', type: 'Bank', enabled: 1 }, { name: 'Cheque', type: 'Bank', enabled: 1 }] } })
      if (dt === 'Mode of Payment Account') return route.fulfill({ json: { message: [{ parent: 'Cash', company: 'Ati farzam Co.', default_account: 'Cash - AFC' }] } })
      if (dt === 'Fiscal Year') return route.fulfill({ json: { message: [{ name: '2026-2027', year_start_date: '2026-01-01', year_end_date: '2027-12-31', disabled: 0 }] } })
      if (dt === 'GL Entry') {
        if (body.group_by === 'account') {
          return route.fulfill({
            json: {
              message: [
                { account: 'Mellat Sales - AFC', total_debit: 250000000, total_credit: 20000000 },
                { account: 'Pasargad Ops - AFC', total_debit: 100000000, total_credit: 45000000 },
                { account: 'Cash - AFC', total_debit: 15000000, total_credit: 0 },
                { account: 'Petty Ops - AFC', total_debit: 20000000, total_credit: 0 }
              ]
            }
          })
        }
        return route.fulfill({ json: { message: [{ name: 'GL-1', posting_date: '2026-12-25', account: 'Mellat Sales - AFC', voucher_type: 'Payment Entry', voucher_no: 'ACC-PAY-2026-00001', debit: 150000000, credit: 0, remarks: 'دریافت از مشتری' }] } })
      }
      if (dt === 'Payment Entry') return route.fulfill({ json: { message: MOCK_PAYMENTS } })
      if (dt === 'Sales Invoice') return route.fulfill({ json: { message: [{ name: 'ACC-SINV-2026-00001', customer: 'CUST-1', customer_name: 'شرکت آسا صنعت', posting_date: '2026-12-10', due_date: '2026-12-28', outstanding_amount: 100000000, currency: 'IRR' }] } })
      if (dt === 'Purchase Invoice') return route.fulfill({ json: { message: [{ name: 'ACC-PINV-2026-00001', supplier: 'SUPP-1', supplier_name: 'تأمین‌کننده پارس', posting_date: '2026-12-15', due_date: '2027-01-05', outstanding_amount: 87000000, currency: 'IRR' }] } })
      if (dt === 'Customer') return route.fulfill({ json: { message: [{ name: 'CUST-1', customer_name: 'شرکت آسا صنعت' }] } })
      if (dt === 'Bank Transaction') return route.fulfill({ json: { message: [] } })
      return route.fulfill({ json: { message: [] } })
    }
    if (p.includes('get_party_details')) {
      return route.fulfill({ json: { message: { party_account: 'Debtors - AFC', party_name: 'شرکت آسا صنعت', party_account_currency: 'IRR' } } })
    }
    if (p.includes('get_outstanding_reference_documents')) {
      return route.fulfill({ json: { message: [{ voucher_type: 'Sales Invoice', voucher_no: 'ACC-SINV-2026-00001', posting_date: '2026-12-10', due_date: '2026-12-28', invoice_amount: 250000000, outstanding_amount: 100000000, currency: 'IRR', account: 'Debtors - AFC' }] } })
    }
    return route.fulfill({ json: { message: {} } })
  })
}

async function run() {
  const browser = await chromium.launch()
  const errors = []

  for (const theme of ['light', 'dark']) {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, reducedMotion: 'reduce' })
      const page = await ctx.newPage()
      page.on('pageerror', e => errors.push(`PAGEERROR ${theme} ${vp.name}: ${e.message}`))
      await mockApi(page)
      await page.addInitScript(t => localStorage.setItem('nuxt-color-mode', t), theme)
      await page.goto(`${BASE_URL}/app/treasury`, { waitUntil: 'networkidle' })
      await page.evaluate(t => document.documentElement.classList.toggle('dark', t === 'dark'), theme)
      await page.getByTestId('kpi-liquid').waitFor({ state: 'visible', timeout: 15000 })

      // Confirm zero horizontal overflow
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      assert.equal(overflow, false, `Horizontal overflow at ${theme} ${vp.name}`)

      // Confirm real Iranian bank SVG logos loaded cleanly (naturalWidth > 0)
      const imgStatuses = await page.evaluate(() =>
        [...document.querySelectorAll('img[src*="/brand/banks/"]')].map(img => ({
          src: img.getAttribute('src'),
          complete: img.complete,
          naturalWidth: img.naturalWidth
        }))
      )
      assert.ok(imgStatuses.length >= 2, `Expected real bank logos on overview, got ${imgStatuses.length}`)
      for (const s of imgStatuses) {
        assert.ok(s.complete && s.naturalWidth > 0, `Bank logo failed to load: ${s.src}`)
      }

      if (vp.name === '1440' || vp.name === '390') {
        await page.screenshot({ path: path.join(OUT_DIR, `overview-${theme}-${vp.name}.png`), fullPage: false })
      }

      // Check Accounts tab + Receive modal + Petty Cash tab on desktop light/dark
      if (vp.name === '1440' && theme === 'light') {
        await page.getByTestId('treasury-tab-accounts').click()
        await page.getByTestId('treasury-add-bank-account').waitFor({ state: 'visible' })
        await page.screenshot({ path: path.join(OUT_DIR, 'accounts-light-1440.png'), fullPage: false })

        await page.getByTestId('treasury-tab-petty-cash').click()
        await page.waitForTimeout(200)
        await page.screenshot({ path: path.join(OUT_DIR, 'petty-cash-light-1440.png'), fullPage: false })

        await page.getByTestId('treasury-tab-payments').click()
        await page.waitForTimeout(300)
        await page.screenshot({ path: path.join(OUT_DIR, 'payments-light-1440.png'), fullPage: false })

        await page.getByTestId('treasury-tab-cheques').click()
        await page.waitForTimeout(200)
        await page.screenshot({ path: path.join(OUT_DIR, 'cheques-light-1440.png'), fullPage: false })

        await page.getByTestId('treasury-tab-reconciliation').click()
        await page.waitForTimeout(250)
        assert.equal(await page.locator('a[href*="/__frappe/"]').count(), 0, 'Must have zero external Frappe Desk links!')
        await page.screenshot({ path: path.join(OUT_DIR, 'reconciliation-light-1440.png'), fullPage: false })

        await page.getByTestId('treasury-quick-receive').click()
        await page.getByRole('dialog').waitFor({ state: 'visible' })
        await page.screenshot({ path: path.join(OUT_DIR, 'receive-modal-light-1440.png'), fullPage: false })
      }
      if (vp.name === '1440' && theme === 'dark') {
        await page.getByTestId('treasury-tab-accounts').click()
        await page.getByTestId('treasury-add-bank-account').waitFor({ state: 'visible' })
        await page.screenshot({ path: path.join(OUT_DIR, 'accounts-dark-1440.png'), fullPage: false })

        await page.getByTestId('treasury-tab-receivables').click()
        await page.waitForTimeout(300)
        await page.screenshot({ path: path.join(OUT_DIR, 'receivables-dark-1440.png'), fullPage: false })
      }

      await ctx.close()
      console.log(`PASS treasury ${theme} ${vp.name}`)
    }
  }

  await browser.close()
  assert.equal(errors.length, 0, `Unexpected page errors:\n${errors.join('\n')}`)
  console.log(`ALL PASS — screenshots in ${OUT_DIR}`)
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
