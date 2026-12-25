import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatFiscalYearRangeFa,
  isReportSectionHeader,
  isReportTotalRow,
  translateAccountName,
  translateAccountType,
  translateCostCenterName,
  translateFiscalYearName,
  translateReportColumnLabel,
  translateReportRowLabel,
  translateReportSummaryLabel
} from '../src/utils/accountingLabels.ts'
import {
  buildAccountTree,
  buildSpreadsheetCsv,
  findActiveFiscalYear,
  flattenAccountTree,
  formatAccountingAmount,
  formatSignedRialAsToman,
  getVoucherSourceRoute,
  hasAccountingPermission,
  isFiscalYearOverlapping,
  isoDatesOverlap,
  resolveDatePresetRange,
  sanitizeCsvCell,
  subtractDecimalStrings,
  summarizeJournalRows,
  sumDecimalStrings,
  validateAccountDraft,
  validateExpenseDraft,
  validateFiscalYearDraft,
  validateJournalDraft,
  voucherModuleLabel,
  voucherTypeLabel
} from '../src/services/accountingService.ts'

test('exact decimal summation and subtraction avoid float drift', () => {
  assert.equal(sumDecimalStrings(['125000.25', '0.75', '99999999999']), '100000125000')
  assert.equal(subtractDecimalStrings('100.3', '0.1'), '100.2')
  assert.equal(subtractDecimalStrings('50000', '75000'), '-25000')
  assert.equal(formatAccountingAmount('1250000', 'IRR'), '۱۲۵٬۰۰۰ تومان')
  assert.equal(formatSignedRialAsToman('-250000'), '−۲۵٬۰۰۰ تومان')
})

test('fiscal year overlap and date range presets work accurately', () => {
  assert.equal(isoDatesOverlap('2026-01-01', '2026-12-31', '2026-06-01', '2027-05-31'), true)
  assert.equal(isoDatesOverlap('2026-01-01', '2026-06-22', '2026-06-23', '2027-06-22'), false)

  const existing = [
    { name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 },
    { name: 'old-disabled', year_start_date: '2025-01-01', year_end_date: '2025-12-31', disabled: 1 }
  ]
  assert.equal(isFiscalYearOverlapping({ year_start_date: '2027-06-23', year_end_date: '2028-06-22' }, existing), null)
  assert.equal(isFiscalYearOverlapping({ year_start_date: '2027-01-01', year_end_date: '2027-12-31' }, existing)?.name, '2026-2027')
  // Disabled FY should not block new FY
  assert.equal(isFiscalYearOverlapping({ year_start_date: '2025-03-21', year_end_date: '2026-03-20' }, existing), null)

  assert.equal(findActiveFiscalYear(existing, '2026-12-25')?.name, '2026-2027')

  const fyErrors = validateFiscalYearDraft({ name: '1405', year_start_date: '2026-07-01', year_end_date: '2027-06-30' }, existing)
  assert.ok(fyErrors.some(e => e.includes('هم‌پوشانی')))

  const reversed = validateFiscalYearDraft({ name: '1405', year_start_date: '2027-06-30', year_end_date: '2026-07-01' }, [])
  assert.ok(reversed.some(e => e.includes('بعد از تاریخ شروع')))

  const currentFy = resolveDatePresetRange('current_fy', existing[0], '', '', '2026-12-25')
  assert.equal(currentFy.fromDate, '2026-06-23')
  assert.equal(currentFy.toDate, '2027-06-22')

  const custom = resolveDatePresetRange('custom', existing[0], '2026-12-20', '2026-12-01', '2026-12-25')
  assert.equal(custom.fromDate, '2026-12-01')
  assert.equal(custom.toDate, '2026-12-20')

  const currentMonth = resolveDatePresetRange('current_month', existing[0], '', '', '2026-12-25')
  assert.ok(currentMonth.fromDate <= '2026-12-25' && currentMonth.toDate >= '2026-12-25')
})

test('journal entry balance and disabled account validation prevent invalid submits', () => {
  const balanced = summarizeJournalRows([
    { debit_toman: '125000.5', credit_toman: '' },
    { debit_toman: '', credit_toman: '100000' },
    { debit_toman: '', credit_toman: '25000.5' }
  ])
  assert.equal(balanced.balanced, true)
  assert.equal(balanced.positiveTotal, true)
  assert.equal(balanced.debitRial, '1250005')

  const unbalanced = summarizeJournalRows([
    { debit_toman: '100000', credit_toman: '' },
    { debit_toman: '', credit_toman: '99999' }
  ])
  assert.equal(unbalanced.balanced, false)
  assert.equal(unbalanced.diffRial, '10')

  const submitErrors = validateJournalDraft({
    posting_date: '2026-12-25',
    voucher_type: 'Journal Entry',
    rows: [
      { account: 'Rent - AFC', debit_toman: '100000', credit_toman: '' },
      { account: 'Cash - AFC', debit_toman: '', credit_toman: '99999' }
    ]
  }, { submit: true })
  assert.ok(submitErrors.some(e => e.includes('نامتوازن')))

  const disabledErrors = validateJournalDraft({
    posting_date: '2026-12-25',
    voucher_type: 'Journal Entry',
    rows: [
      { account: 'Old - AFC', debit_toman: '1000', credit_toman: '' },
      { account: 'Cash - AFC', debit_toman: '', credit_toman: '1000' }
    ]
  }, { submit: true, disabledAccounts: new Set(['Old - AFC']) })
  assert.ok(disabledErrors.some(e => e.includes('غیرفعال')))
})

test('expense and account validations enforce required fields and uniqueness', () => {
  const liquidErr = validateExpenseDraft({
    title: 'اینترنت',
    expense_account: 'Telecom - AFC',
    amount_toman: '0',
    posting_date: '2026-12-25',
    payment_mode: 'liquid',
    paid_from_account: ''
  })
  assert.ok(liquidErr.length >= 2)

  const unpaidErr = validateExpenseDraft({
    title: 'اجاره',
    expense_account: 'Rent - AFC',
    amount_toman: '5000000',
    posting_date: '2026-12-25',
    payment_mode: 'unpaid',
    supplier: ''
  })
  assert.ok(unpaidErr.some(e => e.includes('تأمین‌کننده')))

  const dupAcc = validateAccountDraft(
    { account_name: 'حساب جدید', parent_account: 'Expenses - AFC', account_number: '6101' },
    [{ name: 'Rent - AFC', account_name: 'Rent', account_number: '6101', root_type: 'Expense', is_group: 0, disabled: 0 }]
  )
  assert.ok(dupAcc.some(e => e.includes('6101')))
})

test('account tree rolls up leaf balances without double counting groups', () => {
  const accounts = [
    { name: 'Assets', account_name: 'Assets', parent_account: null, root_type: 'Asset', is_group: 1, disabled: 0 },
    { name: 'Current', account_name: 'Current', parent_account: 'Assets', root_type: 'Asset', is_group: 1, disabled: 0 },
    { name: 'Cash', account_name: 'Cash', parent_account: 'Current', root_type: 'Asset', is_group: 0, disabled: 0 },
    { name: 'Bank', account_name: 'Bank', parent_account: 'Current', root_type: 'Asset', is_group: 0, disabled: 0 }
  ]
  const roots = buildAccountTree(accounts, {
    Assets: '999999', // must be ignored on group node
    Cash: '100000',
    Bank: '250000'
  })
  assert.equal(roots.length, 1)
  assert.equal(roots[0].totalBalanceRial, 3500000000n) // scaled by 10^4
  const expanded = new Set(['Assets', 'Current'])
  assert.equal(flattenAccountTree(roots, expanded).length, 4)
  assert.equal(flattenAccountTree(roots, new Set(), 'Bank').map(n => n.name).join(','), 'Assets,Current,Bank')
})

test('voucher routing and Persian labels stay strictly in-panel', () => {
  assert.deepEqual(getVoucherSourceRoute('Sales Invoice', 'ACC-SINV-1'), { name: 'sales-record', params: { id: 'ACC-SINV-1' } })
  assert.deepEqual(getVoucherSourceRoute('Purchase Invoice', 'ACC-PINV-1'), { name: 'purchase-record', params: { id: 'ACC-PINV-1' } })
  assert.deepEqual(getVoucherSourceRoute('Payment Entry', 'ACC-PAY-1'), { name: 'treasury-payment', params: { id: 'ACC-PAY-1' } })
  assert.deepEqual(getVoucherSourceRoute('Journal Entry', 'ACC-JV-1'), { name: 'accounting-voucher', params: { type: 'Journal Entry', id: 'ACC-JV-1' } })
  assert.equal(voucherTypeLabel('Journal Entry'), 'سند حسابداری')
  assert.equal(voucherModuleLabel('Stock Entry'), 'انبار')
})

test('spreadsheet CSV keeps real numeric amounts and neutralizes formula injection', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)")
  assert.equal(sanitizeCsvCell('-5000'), '-5000')
  const csv = buildSpreadsheetCsv(
    [
      { fieldname: 'title', label: 'عنوان', fieldtype: 'Data' },
      { fieldname: 'amount', label: 'مبلغ', fieldtype: 'Currency' },
      { fieldname: 'date', label: 'تاریخ', fieldtype: 'Date' }
    ],
    [{ title: 'اینترنت', amount: '1250000', date: '2026-12-25' }],
    { unit: 'TOMAN' }
  )
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes('مبلغ (تومان)'))
  assert.ok(csv.includes(',125000,'))
})

test('hasAccountingPermission always sends docname query param for Frappe v15', async (t) => {
  const prevWindow = globalThis.window
  globalThis.window = globalThis
  t.after(() => { globalThis.window = prevWindow })
  let calledUrl = ''
  t.mock.method(globalThis, 'fetch', async (url) => {
    calledUrl = String(url)
    return Response.json({ message: { has_permission: true } })
  })
  const allowed = await hasAccountingPermission('Account', 'read')
  assert.equal(allowed, true)
  const parsed = new URL(calledUrl, 'http://localhost')
  assert.equal(parsed.searchParams.get('doctype'), 'Account')
  assert.equal(parsed.searchParams.has('docname'), true)
  assert.equal(parsed.searchParams.get('docname'), '')
  assert.equal(parsed.searchParams.get('perm_type'), 'read')
})

test('accountingLabels translates live ERPNext English names, KPIs, columns, and fiscal years', () => {
  assert.equal(translateAccountName('Cash - AFC'), 'صندوق')
  assert.equal(translateAccountName('Telephone Expenses - AFC'), 'اینترنت، تلفن و ارتباطات')
  assert.equal(translateAccountType('Payable'), 'پرداختنی')
  assert.equal(translateCostCenterName('Main - AFC'), 'مرکزی')
  assert.equal(translateReportSummaryLabel('Net Cash from Operations'), 'خالص نقد عملیاتی')
  assert.equal(translateReportRowLabel('Net Change in Accounts Receivable'), 'تغییر خالص حساب‌های دریافتنی')
  assert.equal(translateReportColumnLabel('section', 'Section'), 'بخش')
  assert.equal(translateReportColumnLabel('dec_2026', 'Dec 2026'), 'آذر ۱۴۰۵')
  assert.equal(translateFiscalYearName('2026-2027', '2026-06-23', '2027-06-22'), 'سال مالی ۱۴۰۵–۱۴۰۶')
  assert.equal(formatFiscalYearRangeFa('2026-06-23', '2027-06-22'), '۲ تیر ۱۴۰۵ تا ۱ تیر ۱۴۰۶')
  assert.equal(isReportSectionHeader('Cash Flow from Operations'), true)
  assert.equal(isReportTotalRow('Net Cash from Operations'), true)
})
