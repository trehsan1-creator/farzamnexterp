import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const baseUrl = process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173'
const outDir = join(tmpdir(), 'farzam-accounting')
mkdirSync(outDir, { recursive: true })

const viewports = [
  { width: 320, height: 740, tag: '320' },
  { width: 390, height: 844, tag: '390' },
  { width: 768, height: 1024, tag: '768' },
  { width: 1440, height: 900, tag: '1440' }
]

const MOCK_COMPANY = {
  name: 'Ati farzam Co.',
  abbr: 'AFC',
  default_currency: 'IRR',
  country: 'Iran',
  default_receivable_account: 'Debtors - AFC',
  default_payable_account: 'Creditors - AFC',
  default_income_account: 'Sales - AFC',
  default_expense_account: 'Cost of Goods Sold - AFC',
  default_inventory_account: 'Stock In Hand - AFC',
  cost_center: 'Main - AFC',
  round_off_account: 'Round Off - AFC',
  default_cash_account: 'Cash - AFC',
  enable_perpetual_inventory: 1
}

const MOCK_FY = [
  { name: '2026-2027', year: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }
]

const MOCK_ACCOUNTS = [
  { name: 'Application of Funds (Assets) - AFC', account_name: 'دارایی‌ها', parent_account: null, root_type: 'Asset', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Cash - AFC', account_name: 'صندوق مرکزی', account_number: '1101', parent_account: 'Application of Funds (Assets) - AFC', root_type: 'Asset', account_type: 'Cash', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Debtors - AFC', account_name: 'حساب‌های دریافتنی', account_number: '1201', parent_account: 'Application of Funds (Assets) - AFC', root_type: 'Asset', account_type: 'Receivable', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Source of Funds (Liabilities) - AFC', account_name: 'بدهی‌ها', parent_account: null, root_type: 'Liability', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Creditors - AFC', account_name: 'حساب‌های پرداختنی', account_number: '2101', parent_account: 'Source of Funds (Liabilities) - AFC', root_type: 'Liability', account_type: 'Payable', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'VAT - AFC', account_name: 'مالیات ارزش افزوده', account_number: '2201', parent_account: 'Source of Funds (Liabilities) - AFC', root_type: 'Liability', account_type: 'Tax', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Equity - AFC', account_name: 'حقوق مالکانه', parent_account: null, root_type: 'Equity', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Retained Earnings - AFC', account_name: 'سود انباشته', account_number: '3101', parent_account: 'Equity - AFC', root_type: 'Equity', account_type: 'Equity', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Income - AFC', account_name: 'درآمدها', parent_account: null, root_type: 'Income', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Sales - AFC', account_name: 'فروش ردیاب و تجهیزات', account_number: '4101', parent_account: 'Income - AFC', root_type: 'Income', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Expenses - AFC', account_name: 'هزینه‌ها', parent_account: null, root_type: 'Expense', is_group: 1, disabled: 0, account_currency: 'IRR' },
  { name: 'Cost of Goods Sold - AFC', account_name: 'بهای تمام‌شده کالا', account_number: '5101', parent_account: 'Expenses - AFC', root_type: 'Expense', account_type: 'Cost of Goods Sold', is_group: 0, disabled: 0, account_currency: 'IRR' },
  { name: 'Telephone Expenses - AFC', account_name: 'اینترنت و ارتباطات', account_number: '6101', parent_account: 'Expenses - AFC', root_type: 'Expense', is_group: 0, disabled: 0, account_currency: 'IRR' }
]

async function installMocks(page) {
  await page.route('**/__frappe/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<script>frappe.csrf_token = "accounting-csrf";</script>' }))
  await page.route('**/api/method/frappe.auth.get_logged_user', r => r.fulfill({ json: { message: 'accountant@farzam.local' } }))
  await page.route('**/api/method/frappe.client.has_permission*', r => r.fulfill({ json: { message: { has_permission: true } } }))
  await page.route('**/api/resource/Accounts%20Settings/Accounts%20Settings', r => r.fulfill({ json: { data: { acc_frozen_upto: null } } }))
  await page.route('**/api/method/frappe.client.get_count', r => r.fulfill({ json: { message: 0 } }))
  await page.route('**/api/method/frappe.client.get_list', async route => {
    const body = route.request().postDataJSON() || {}
    const dt = body.doctype
    if (dt === 'Company') return route.fulfill({ json: { message: [MOCK_COMPANY] } })
    if (dt === 'Fiscal Year') return route.fulfill({ json: { message: MOCK_FY } })
    if (dt === 'Cost Center') return route.fulfill({ json: { message: [{ name: 'Ati farzam Co. - AFC', cost_center_name: 'آتی فرزام', is_group: 1, disabled: 0 }, { name: 'Main - AFC', cost_center_name: 'دفتر مرکزی', parent_cost_center: 'Ati farzam Co. - AFC', is_group: 0, disabled: 0 }] } })
    if (dt === 'Account') return route.fulfill({ json: { message: MOCK_ACCOUNTS } })
    if (dt === 'GL Entry') {
      if (body.group_by === 'account') {
        return route.fulfill({ json: { message: [
          { account: 'Cash - AFC', total_debit: 70000000, total_credit: 0 },
          { account: 'Sales - AFC', total_debit: 0, total_credit: 122500000 },
          { account: 'Telephone Expenses - AFC', total_debit: 15000000, total_credit: 0 }
        ] } })
      }
      return route.fulfill({ json: { message: [
        { name: 'GL-1', posting_date: '2026-12-25', account: 'Telephone Expenses - AFC', debit: 15000000, credit: 0, voucher_type: 'Journal Entry', voucher_no: 'ACC-JV-2026-00001', against: 'Cash - AFC', remarks: 'قبض اینترنت دفتر' },
        { name: 'GL-2', posting_date: '2026-12-24', account: 'Debtors - AFC', debit: 122500000, credit: 0, voucher_type: 'Sales Invoice', voucher_no: 'ACC-SINV-2026-00006', against: 'Sales - AFC', party: 'مشتری نمونه', remarks: 'فروش ردیاب GPS' }
      ] } })
    }
    if (dt === 'Journal Entry') {
      return route.fulfill({ json: { message: [
        { name: 'ACC-JV-2026-00001', posting_date: '2026-12-25', voucher_type: 'Cash Entry', docstatus: 1, total_debit: 15000000, total_credit: 15000000, user_remark: 'قبض اینترنت دفتر' }
      ] } })
    }
    if (dt === 'Supplier') return route.fulfill({ json: { message: [{ name: 'SUP-1', supplier_name: 'تأمین‌کننده نمونه' }] } })
    if (dt === 'Customer') return route.fulfill({ json: { message: [{ name: 'CUS-1', customer_name: 'مشتری نمونه' }] } })
    return route.fulfill({ json: { message: [] } })
  })
  await page.route('**/api/method/frappe.desk.query_report.run', async route => {
    const body = route.request().postDataJSON() || {}
    const report = body.report_name
    if (report === 'Profit and Loss Statement') {
      return route.fulfill({ json: { message: {
        columns: [
          { fieldname: 'account', label: 'حساب', fieldtype: 'Link' },
          { fieldname: 'dec_2026', label: 'آذر ۱۴۰۵', fieldtype: 'Currency' },
          { fieldname: 'total', label: 'جمع', fieldtype: 'Currency' }
        ],
        result: [
          { account: 'Income - AFC', account_name: 'Income', indent: 0, is_group: 1, dec_2026: 122500000, total: 122500000 },
          { account: 'Cost of Goods Sold - AFC', account_name: 'Cost of Goods Sold', indent: 1, is_group: 0, dec_2026: 65000000, total: 65000000 },
          { account: 'Expenses - AFC', account_name: 'Expenses', indent: 0, is_group: 1, dec_2026: 80000000, total: 80000000 }
        ],
        report_summary: [
          { label: 'Total Income', value: 122500000, datatype: 'Currency', currency: 'IRR' },
          { label: 'Total Expense', value: 80000000, datatype: 'Currency', currency: 'IRR' },
          { label: 'Net Profit', value: 42500000, datatype: 'Currency', currency: 'IRR' }
        ]
      } } })
    }
    if (report === 'Balance Sheet') {
      return route.fulfill({ json: { message: {
        columns: [{ fieldname: 'account', label: 'حساب', fieldtype: 'Link' }, { fieldname: 'total', label: 'جمع', fieldtype: 'Currency' }],
        result: [{ account: 'Assets - AFC', account_name: 'Assets', indent: 0, is_group: 1, total: 192500000 }],
        report_summary: [
          { label: 'Total Asset', value: 192500000, datatype: 'Currency', currency: 'IRR' },
          { label: 'Total Liability', value: 120000000, datatype: 'Currency', currency: 'IRR' },
          { label: 'Total Equity', value: 30000000, datatype: 'Currency', currency: 'IRR' },
          { label: 'Provisional Profit / Loss', value: 42500000, datatype: 'Currency', currency: 'IRR' }
        ]
      } } })
    }
    if (report === 'Gross Profit') {
      return route.fulfill({ json: { message: {
        columns: [{ fieldname: 'item_group', label: 'گروه', fieldtype: 'Data' }, { fieldname: 'selling_amount', label: 'فروش', fieldtype: 'Currency' }, { fieldname: 'gross_profit', label: 'سود ناخالص', fieldtype: 'Currency' }],
        result: [{ item_group: 'ردیاب GPS', selling_amount: 122500000, buying_amount: 65000000, gross_profit: 57500000, 'gross_profit_%': 46.9 }]
      } } })
    }
    if (report === 'Cash Flow') {
      return route.fulfill({ json: { message: {
        columns: [
          { fieldname: 'section', label: 'Section', fieldtype: 'Data' },
          { fieldname: 'jun_2027', label: '2026-2027', fieldtype: 'Currency' }
        ],
        result: [
          { section: 'Cash Flow from Operations', indent: 0 },
          { section: 'Profit for the year', indent: 1, jun_2027: 10002500000 },
          { section: 'Net Change in Accounts Receivable', indent: 1, jun_2027: -52500000 },
          { section: '', jun_2027: null },
          { section: 'Net Cash from Operations', indent: 0, jun_2027: 70000000 }
        ],
        report_summary: [
          { label: 'Net Cash from Operations', value: 70000000, datatype: 'Currency', currency: 'IRR' },
          { label: 'Net Cash from Investing', value: 0, datatype: 'Currency', currency: 'IRR' },
          { label: 'Net Cash from Financing', value: 0, datatype: 'Currency', currency: 'IRR' },
          { label: 'Net Change in Cash', value: 70000000, datatype: 'Currency', currency: 'IRR' }
        ]
      } } })
    }
    return route.fulfill({ json: { message: { columns: [{ fieldname: 'account', label: 'Account', fieldtype: 'Data' }], result: [{ account: 'Cash - AFC' }], report_summary: [] } } })
  })
}

const browser = await chromium.launch()
let failures = 0
try {
  for (const theme of ['light', 'dark']) {
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, colorScheme: theme })
      const page = await ctx.newPage()
      await installMocks(page)
      await page.addInitScript(t => { localStorage.setItem('farzam-color-mode', t) }, theme)
      await page.goto(`${baseUrl}/app/accounting`, { waitUntil: 'networkidle' })
      await page.locator('[data-testid="accounting-overview-tab"]').waitFor({ timeout: 15000 })

      const check = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
        const dir = document.documentElement.dir
        const externalLinks = [...document.querySelectorAll('a[href]')].filter(a => a.getAttribute('href')?.includes('/__frappe/')).length
        return { overflow, dir, externalLinks }
      })

      if (check.overflow > 2 || check.dir !== 'rtl' || check.externalLinks > 0) {
        console.error(`FAIL ${theme}-${vp.tag}:`, check)
        failures++
      } else {
        console.log(`PASS overview ${theme}-${vp.tag} (overflow=${check.overflow}, rtl=true, external=0)`)
      }

      if (vp.tag === '1440' || vp.tag === '390') {
        await page.screenshot({ path: join(outDir, `overview-${theme}-${vp.tag}.png`), fullPage: true })
      }

      if (theme === 'light' && vp.tag === '1440') {
        const sidebarLinks = await page.locator('a[href="/app/accounting"], a[href="/app/treasury"]').count()
        if (sidebarLinks < 2) {
          console.error('FAIL sidebar missing accounting or treasury links:', sidebarLinks)
          failures++
        } else {
          console.log('PASS sidebar shows both خزانه‌داری and حسابداری')
        }
        await page.getByTestId('accounting-tab-expenses').click()
        await page.getByTestId('accounting-expenses-tab').waitFor()
        await page.screenshot({ path: join(outDir, 'expenses-light-1440.png'), fullPage: true })

        await page.getByTestId('accounting-new-expense-btn').click()
        const expenseDialog = page.getByRole('dialog')
        await expenseDialog.waitFor()
        await page.waitForTimeout(260)
        await page.screenshot({ path: join(outDir, 'expense-modal-light-1440.png') })
        await expenseDialog.getByRole('button', { name: 'انصراف' }).click()
        await expenseDialog.waitFor({ state: 'hidden' })

        await page.getByTestId('accounting-tab-vouchers').click()
        await page.getByTestId('accounting-vouchers-tab').waitFor()
        await page.screenshot({ path: join(outDir, 'vouchers-light-1440.png'), fullPage: true })

        await page.getByTestId('accounting-new-journal-btn').click()
        const jeDialog = page.getByRole('dialog')
        await jeDialog.waitFor()
        await page.waitForTimeout(260)
        await page.screenshot({ path: join(outDir, 'journal-modal-light-1440.png') })
        await jeDialog.getByRole('button', { name: 'انصراف' }).click()
        await jeDialog.waitFor({ state: 'hidden' })

        await page.getByTestId('accounting-tab-reports').click()
        await page.getByTestId('accounting-reports-tab').waitFor()
        await page.waitForTimeout(400)
        await page.screenshot({ path: join(outDir, 'reports-pnl-light-1440.png'), fullPage: true })

        await page.getByTestId('report-btn-cash_flow').click()
        await page.waitForTimeout(400)
        await page.screenshot({ path: join(outDir, 'reports-cashflow-light-1440.png'), fullPage: true })

        await page.getByTestId('accounting-tab-settings').click()
        await page.getByTestId('accounting-coa-tree').waitFor()
        await page.screenshot({ path: join(outDir, 'settings-coa-light-1440.png'), fullPage: true })

        await page.getByTestId('settings-subtab-fiscal').click()
        await page.getByTestId('accounting-fiscal-section').waitFor()
        await page.screenshot({ path: join(outDir, 'settings-fiscal-light-1440.png'), fullPage: true })
      }
      await ctx.close()
    }
  }
  console.log(`Screenshots saved in ${outDir}`)
  if (failures > 0) process.exit(1)
  console.log('ALL ACCOUNTING UI CHECKS PASS')
} finally {
  await browser.close()
}
