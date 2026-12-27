import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = new URL(process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173').origin
const out = process.env.FARZAM_HR_SHOTS || join(tmpdir(), 'farzam-hr')

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* continue */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

const fixtures = {
  Company: [{
    name: 'Ati farzam Co.',
    default_currency: 'IRR',
    default_payroll_payable_account: 'Payroll Payable - AFC',
    default_employee_advance_account: 'Employee Advances - AFC',
    default_bank_account: '',
    default_cash_account: '',
    cost_center: 'Main - AFC'
  }],
  Department: [
    { name: 'فنی و پشتیبانی - AFC', department_name: 'فنی و پشتیبانی', is_group: 0 },
    { name: 'فروش - AFC', department_name: 'فروش', is_group: 0 }
  ],
  Designation: [{ name: 'کارشناس نصب GPS' }, { name: 'حسابدار' }],
  'Employment Type': [{ name: 'تمام‌وقت' }],
  'Leave Type': [{ name: 'مرخصی استحقاقی', is_lwp: 0 }, { name: 'مرخصی بدون حقوق', is_lwp: 1 }],
  'Salary Component': [
    { name: 'حقوق پایه', salary_component: 'حقوق پایه', salary_component_abbr: 'BP', type: 'Earning', statistical_component: 0, do_not_include_in_total: 0, disabled: 0 },
    { name: 'بیمه سهم کارمند', salary_component: 'بیمه سهم کارمند', salary_component_abbr: 'INS', type: 'Deduction', statistical_component: 0, do_not_include_in_total: 0, disabled: 0 },
    { name: 'بیمه سهم کارفرما', salary_component: 'بیمه سهم کارفرما', salary_component_abbr: 'INSE', type: 'Earning', statistical_component: 1, do_not_include_in_total: 1, disabled: 0 }
  ],
  'Salary Structure': [{
    name: 'ساختار حقوق پایه فرزام', company: 'Ati farzam Co.', currency: 'IRR', payroll_frequency: 'Monthly',
    is_active: 'Yes', docstatus: 1
  }],
  'Payroll Period': [{ name: 'سال مالی ۱۴۰۵', start_date: '2026-03-21', end_date: '2027-03-20' }],
  'Income Tax Slab': [],
  Employee: [
    {
      name: 'HR-EMP-00001', employee_name: 'مهدی رضایی', first_name: 'مهدی', last_name: 'رضایی',
      gender: 'Male', date_of_joining: '2025-04-01', status: 'Active', company: 'Ati farzam Co.',
      department: 'فنی و پشتیبانی - AFC', designation: 'کارشناس نصب GPS', employment_type: 'تمام‌وقت',
      cell_number: '09121112233', farzam_national_id: '0012345678', farzam_insurance_no: '00887766',
      farzam_insurance_status: 'بیمه‌شده', salary_currency: 'IRR', bank_name: 'ملت',
      bank_ac_no: '0011223344', iban: 'IR060170000000100324200001', ctc: 240000000
    },
    {
      name: 'HR-EMP-00002', employee_name: 'سارا محمدی', first_name: 'سارا', last_name: 'محمدی',
      gender: 'Female', date_of_joining: '2025-09-10', status: 'Active', company: 'Ati farzam Co.',
      department: 'فروش - AFC', designation: 'حسابدار', employment_type: 'تمام‌وقت',
      cell_number: '09124445566', farzam_national_id: '0098765432', farzam_insurance_no: '00554433',
      farzam_insurance_status: 'بیمه‌شده', salary_currency: 'IRR', bank_name: 'سامان',
      bank_ac_no: '0099887766', iban: 'IR120560000000200324200002', ctc: 280000000
    }
  ],
  'Salary Structure Assignment': [{
    name: 'HR-SSA-00001', employee: 'HR-EMP-00001', employee_name: 'مهدی رضایی',
    salary_structure: 'ساختار حقوق پایه فرزام', from_date: '2026-03-21', base: 200000000, docstatus: 1
  }],
  'Salary Slip': [
    {
      name: 'Sal Slip/HR-EMP-00001/00001', employee: 'HR-EMP-00001', employee_name: 'مهدی رضایی',
      department: 'فنی و پشتیبانی - AFC', designation: 'کارشناس نصب GPS', company: 'Ati farzam Co.',
      posting_date: '2026-12-26', start_date: '2026-12-22', end_date: '2027-01-20',
      docstatus: 1, status: 'Submitted', currency: 'IRR', total_working_days: 30, payment_days: 29,
      gross_pay: 220000000, total_deduction: 15400000, net_pay: 204600000,
      earnings: [
        { salary_component: 'حقوق پایه', amount: 200000000 },
        { salary_component: 'بن خواربار', amount: 20000000 },
        { salary_component: 'بیمه سهم کارفرما', amount: 46000000, statistical_component: 1 }
      ],
      deductions: [{ salary_component: 'بیمه سهم کارمند', amount: 15400000 }]
    },
    {
      name: 'Sal Slip/HR-EMP-00002/00001', employee: 'HR-EMP-00002', employee_name: 'سارا محمدی',
      department: 'فروش - AFC', designation: 'حسابدار', company: 'Ati farzam Co.',
      posting_date: '2026-12-26', start_date: '2026-12-22', end_date: '2027-01-20',
      docstatus: 0, status: 'Draft', currency: 'IRR', total_working_days: 30, payment_days: 30,
      gross_pay: 240000000, total_deduction: 16800000, net_pay: 223200000
    }
  ],
  'Employee Advance': [{
    name: 'HR-EAD-2026-00001', employee: 'HR-EMP-00001', employee_name: 'مهدی رضایی',
    posting_date: '2026-12-20', company: 'Ati farzam Co.', currency: 'IRR',
    purpose: 'مساعده مأموریت نصب', advance_amount: 30000000, paid_amount: 30000000,
    claimed_amount: 0, status: 'Paid', advance_account: 'Employee Advances - AFC', docstatus: 1
  }],
  'Leave Application': [{
    name: 'HR-LAP-2026-00001', employee: 'HR-EMP-00002', employee_name: 'سارا محمدی',
    leave_type: 'مرخصی استحقاقی', from_date: '2026-12-28', to_date: '2026-12-29',
    total_leave_days: 2, status: 'Approved', docstatus: 1
  }],
  Attendance: [],
  File: []
}

async function setupMock(context) {
  await context.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (url.origin !== base) return route.abort()
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token="hr-test";</script>' })
    if (path.startsWith('/__farzam_payslip/')) {
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<html dir="rtl" lang="fa"><body style="font-family:sans-serif;padding:24px"><h1>فیش حقوقی فرزام (نمونه)</h1><p>مهدی رضایی — خالص پرداختی: ۲۰٬۴۶۰٬۰۰۰ تومان</p></body></html>'
      })
    }
    if (!path.startsWith('/api/')) return route.continue()

    const reply = message => route.fulfill({ json: { message } })
    if (path.endsWith('.get_logged_user')) return reply('hr-verify@example.invalid')
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.has_permission')) {
      assert.equal(url.searchParams.has('docname'), true, 'has_permission must include docname')
      return reply({ has_permission: true })
    }
    if (path.endsWith('.get_list') || path.endsWith('.get_count')) {
      const body = req.postDataJSON() || {}
      const rows = fixtures[body.doctype] ?? []
      return reply(path.endsWith('.get_count') ? rows.length : rows)
    }
    const m = /^\/api\/resource\/([^/]+)(?:\/(.+))?$/.exec(path)
    if (m) {
      const dt = decodeURIComponent(m[1])
      const name = m[2] ? decodeURIComponent(m[2]) : ''
      const rows = fixtures[dt] ?? []
      if (req.method() === 'GET' && name) {
        const hit = rows.find(r => r.name === name)
        return hit ? route.fulfill({ json: { data: hit } }) : route.fulfill({ status: 404, json: {} })
      }
      if (req.method() === 'GET') return route.fulfill({ json: { data: rows } })
    }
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
  assert.equal(stats.extLinks, 0, `${label}: zero /__frappe/ links allowed`)
  assert.ok(stats.scrollW <= stats.innerW + 1, `${label}: horizontal overflow ${stats.scrollW} > ${stats.innerW}`)
}

async function main() {
  await mkdir(out, { recursive: true })
  const { chromium } = playwright()
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    await setupMock(context)
    const page = await context.newPage()
    page.setDefaultTimeout(15000)

    await page.goto(`${base}/app/hr`, { waitUntil: 'networkidle' })
    await page.getByTestId('hr-page').waitFor()

    // Sidebar entry visible
    const navTexts = await page.getByTestId('shell-nav-link').allInnerTexts()
    assert.ok(navTexts.some(t => t.includes('پرسنل و حقوق')), `Sidebar missing HR item: ${navTexts.join(', ')}`)

    // Desktop dark & light overview
    await checkLayout(page, '1440-overview-default')
    await page.screenshot({ path: join(out, 'hr-1440-overview-dark.png'), fullPage: true })
    await page.getByTestId('shell-theme-toggle').click()
    await page.waitForTimeout(250)
    await checkLayout(page, '1440-overview-light')
    await page.screenshot({ path: join(out, 'hr-1440-overview-light.png'), fullPage: true })

    // Switch through all 5 tabs
    for (const tab of ['employees', 'attendance', 'payroll', 'settings']) {
      await page.getByTestId(`hr-tab-${tab}`).click()
      await page.waitForTimeout(250)
      await checkLayout(page, `1440-${tab}-light`)
      await page.screenshot({ path: join(out, `hr-1440-${tab}.png`), fullPage: true })
    }

    // Open Payslip preview modal from payroll tab
    await page.getByTestId('hr-tab-payroll').click()
    await page.waitForTimeout(200)
    const viewBtn = page.locator('button[aria-label*="پیش‌نمایش"]').first()
    if (await viewBtn.count()) {
      await viewBtn.click()
      await page.getByRole('dialog', { name: /پیش‌نمایش فیش حقوقی/ }).waitFor()
      await page.waitForTimeout(450)
      await page.screenshot({ path: join(out, 'hr-1440-payslip-modal.png') })
      await page.keyboard.press('Escape')
      await page.waitForTimeout(200)
    }

    // Open Employee modal
    await page.getByTestId('hr-new-employee-btn').click()
    await page.getByRole('dialog', { name: /کارمند/ }).waitFor()
    await page.screenshot({ path: join(out, 'hr-1440-employee-modal.png') })
    await page.keyboard.press('Escape')

    // Employee profile page
    await page.goto(`${base}/app/hr/employees/HR-EMP-00001`, { waitUntil: 'networkidle' })
    await page.getByTestId('hr-employee-record').waitFor()
    await checkLayout(page, '1440-employee-record')
    await page.screenshot({ path: join(out, 'hr-1440-employee-record.png'), fullPage: true })

    // Responsive viewports across 320 / 390 / 768
    for (const width of [768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(`${base}/app/hr?tab=payroll`, { waitUntil: 'networkidle' })
      await page.getByTestId('hr-page').waitFor()
      await checkLayout(page, `${width}-payroll`)
      await page.screenshot({ path: join(out, `hr-${width}-payroll.png`), fullPage: true })
      await page.goto(`${base}/app/hr/employees/HR-EMP-00001`, { waitUntil: 'networkidle' })
      await page.getByTestId('hr-employee-record').waitFor()
      await checkLayout(page, `${width}-employee-record`)
      await page.screenshot({ path: join(out, `hr-${width}-employee-record.png`), fullPage: true })
    }

    console.log(`PASS verify-hr screenshots=${out}`)
  } finally {
    await browser.close()
  }
}

main().catch(err => {
  console.error(err?.stack || String(err))
  process.exit(err?.message?.startsWith('BLOCKED') ? 2 : 1)
})
