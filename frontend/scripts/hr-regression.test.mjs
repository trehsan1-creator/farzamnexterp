import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import {
  buildPayrollReadinessIssues,
  computePayslipBreakdown,
  employeeStatusLabel,
  formatHrAmount,
  hasHrPermission,
  jalaliMonthInfo,
  leaveStatusLabel,
  advanceStatusLabel,
  salarySlipDocStatusLabel,
  salarySlipPaymentStatusLabel,
  sumRialStrings,
  validateAdvanceDraft,
  validateAttendanceRow,
  validateEmployeeDraft,
  validateIranianNationalIdDigits,
  validateLeaveDraft
} from '../src/services/hrService.ts'
import { clearCsrfToken } from '../src/services/frappeClient.ts'
import {
  translateDepartmentName,
  translateEmploymentTypeName,
  translateLeaveTypeName,
  translateSalaryComponentName
} from '../src/utils/hrLabels.ts'

globalThis.window = globalThis

afterEach(() => {
  clearCsrfToken()
})

test('jalaliMonthInfo returns exact 31, 30, and 29/30 Esfand days', () => {
  const farvardin = jalaliMonthInfo(1405, 1)
  assert.equal(farvardin.days, 31)
  assert.match(farvardin.label, /فروردین/)

  const mehr = jalaliMonthInfo(1405, 7)
  assert.equal(mehr.days, 30)

  const esfand1404 = jalaliMonthInfo(1404, 12)
  assert.equal(esfand1404.days, 29)

  // 1403 is a Jalali leap year (30 Esfand)
  const esfand1403 = jalaliMonthInfo(1403, 12)
  assert.equal(esfand1403.days, 30)

  // Verify Gregorian dates are ordered and strictly span the month
  assert.ok(farvardin.fromDate < farvardin.toDate)
  assert.ok(esfand1404.fromDate < esfand1404.toDate)
})

test('validateIranianNationalIdDigits and validateEmployeeDraft preserve leading zeros and enforce format', () => {
  assert.equal(validateIranianNationalIdDigits(''), null)
  assert.equal(validateIranianNationalIdDigits('0012345678'), null)
  assert.equal(validateIranianNationalIdDigits('۰۰۱۲۳۴۵۶۷۸'), null)
  assert.ok(validateIranianNationalIdDigits('12345'))
  assert.ok(validateIranianNationalIdDigits('001234567a'))

  const valid = validateEmployeeDraft({
    first_name: 'علی',
    date_of_joining: '2026-03-21',
    farzam_national_id: '0012345678',
    iban: 'IR060170000000100324200001'
  })
  assert.deepEqual(valid, [])

  const badIban = validateEmployeeDraft({
    first_name: 'علی',
    date_of_joining: '2026-03-21',
    farzam_national_id: '00123',
    iban: '1234'
  })
  assert.equal(badIban.length, 2)
  assert.match(badIban[0], /۱۰ رقم/)
  assert.match(badIban[1], /IR/)

  const missingReq = validateEmployeeDraft({ first_name: '  ', date_of_joining: '' })
  assert.equal(missingReq.length, 2)
})

test('validateAttendanceRow rejects negative, non-numeric, and over-month day totals', () => {
  const baseRow = {
    employee: 'EMP-1',
    employee_name: 'کارمند آزمایشی',
    department: 'فنی',
    worked_days: '26',
    overtime_hours: '5',
    absent_days: '1',
    paid_leave_days: '2',
    unpaid_leave_days: '0',
    friday_days: '4',
    holiday_days: '1',
    mission_days: '0',
    existing_attendance_count: 0
  }
  assert.deepEqual(validateAttendanceRow(baseRow, 30), [])
  assert.equal(validateAttendanceRow({ ...baseRow, worked_days: '29' }, 30).length, 1)
  assert.equal(validateAttendanceRow({ ...baseRow, overtime_hours: '-1' }, 30).length, 1)
  assert.equal(validateAttendanceRow({ ...baseRow, absent_days: 'abc' }, 30).length, 1)
})

test('validateAdvanceDraft enforces positive Toman amount and required metadata', () => {
  assert.deepEqual(validateAdvanceDraft({
    employee: 'EMP-1',
    amount_toman: '۱٬۵۰۰٬۰۰۰',
    posting_date: '2026-12-26',
    purpose: 'مساعده مأموریت'
  }), [])
  assert.equal(validateAdvanceDraft({
    employee: '',
    amount_toman: '0',
    posting_date: '',
    purpose: ''
  }).length, 4)
})

test('validateLeaveDraft rejects reversed date ranges and missing fields', () => {
  assert.deepEqual(validateLeaveDraft({
    employee: 'EMP-1',
    leave_type: 'Casual Leave',
    from_date: '2026-12-20',
    to_date: '2026-12-22'
  }), [])
  const err = validateLeaveDraft({
    employee: 'EMP-1',
    leave_type: 'Casual Leave',
    from_date: '2026-12-25',
    to_date: '2026-12-20'
  })
  assert.equal(err.length, 1)
  assert.match(err[0], /پایان/)
})

test('computePayslipBreakdown strictly separates statistical employer contribution from employee net pay', () => {
  const result = computePayslipBreakdown({
    earnings: [
      { salary_component: 'پایه', amount: 100000000 },
      { salary_component: 'بن خواربار', amount: 14000000 },
      { salary_component: 'بیمه سهم کارفرما', amount: 23000000, statistical_component: 1 }
    ],
    deductions: [
      { salary_component: 'بیمه سهم کارمند', amount: 7000000 },
      { salary_component: 'سهم کارفرما آماری', amount: 3000000, do_not_include_in_total: 1 }
    ]
  })
  assert.equal(result.earningsRial, '114000000')
  assert.equal(result.deductionsRial, '7000000')
  assert.equal(result.employerCostRial, '26000000')
  assert.equal(result.netPayRial, '107000000')
})

test('buildPayrollReadinessIssues flags missing company, payable account, structure, and period', () => {
  const issues = buildPayrollReadinessIssues({
    company: '',
    payrollPayableAccount: '',
    salaryStructures: [{ name: 'Draft', company: 'X', currency: 'IRR', is_active: 'Yes', docstatus: 0 }],
    payrollPeriods: []
  })
  assert.equal(issues.length, 4)

  const ready = buildPayrollReadinessIssues({
    company: 'Ati farzam Co.',
    payrollPayableAccount: 'Payroll Payable - AFC',
    salaryStructures: [{ name: 'Active', company: 'Ati farzam Co.', currency: 'IRR', is_active: 'Yes', docstatus: 1 }],
    payrollPeriods: [{ name: '1405', start_date: '2026-03-21', end_date: '2027-03-20' }]
  })
  assert.deepEqual(ready, [])
})

test('Document status and payment status stay strictly separate', () => {
  assert.equal(salarySlipDocStatusLabel(0), 'پیش‌نویس')
  assert.equal(salarySlipPaymentStatusLabel({ docstatus: 0, status: 'Draft' }), 'منتظر تأیید')

  assert.equal(salarySlipDocStatusLabel(1), 'تأییدشده')
  assert.equal(salarySlipPaymentStatusLabel({ docstatus: 1, status: 'Submitted' }), 'پرداخت‌نشده')
  assert.equal(salarySlipPaymentStatusLabel({ docstatus: 1, status: 'Partly Paid' }), 'پرداخت ناقص')
  assert.equal(salarySlipPaymentStatusLabel({ docstatus: 1, status: 'Paid' }), 'پرداخت کامل')

  assert.equal(salarySlipDocStatusLabel(2), 'لغوشده')
  assert.equal(salarySlipPaymentStatusLabel({ docstatus: 2, status: 'Cancelled' }), 'لغوشده')

  assert.equal(employeeStatusLabel('Active'), 'فعال')
  assert.equal(employeeStatusLabel('Left'), 'پایان همکاری')
  assert.equal(advanceStatusLabel({ docstatus: 1, status: 'Paid' }), 'پرداخت‌شده (تسویه‌نشده)')
  assert.equal(leaveStatusLabel('Approved'), 'تأییدشده')
})

test('sumRialStrings and formatHrAmount preserve precision and render Toman for IRR', () => {
  assert.equal(sumRialStrings(['10000000', '2500000.5', '−500000']), '12500000.5')
  assert.equal(sumRialStrings(['10000000', '-500000']), '9500000')
  assert.equal(formatHrAmount('15000000', 'IRR'), '۱٬۵۰۰٬۰۰۰ تومان')
  assert.equal(formatHrAmount(null, 'IRR'), '—')
})

test('hasHrPermission always passes docname parameter including empty string', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(String(url))
    return Response.json({ message: { has_permission: true } })
  })
  const ok = await hasHrPermission('Employee', 'read')
  assert.equal(ok, true)
  assert.equal(calls.length, 1)
  const parsed = new URL(calls[0], 'http://127.0.0.1')
  assert.equal(parsed.pathname, '/api/method/frappe.client.has_permission')
  assert.equal(parsed.searchParams.get('doctype'), 'Employee')
  assert.equal(parsed.searchParams.has('docname'), true)
  assert.equal(parsed.searchParams.get('docname'), '')
  assert.equal(parsed.searchParams.get('perm_type'), 'read')
})

test('hrLabels translates standard HRMS English seed names to Persian without mutating custom names', () => {
  assert.equal(translateSalaryComponentName('Basic'), 'حقوق پایه')
  assert.equal(translateSalaryComponentName('Income Tax'), 'مالیات بر درآمد')
  assert.equal(translateSalaryComponentName('Arrear'), 'معوقات حقوق')
  assert.equal(translateSalaryComponentName('Leave Encashment'), 'بازخرید مرخصی')
  assert.equal(translateSalaryComponentName('حق مسکن'), 'حق مسکن')

  assert.equal(translateLeaveTypeName('Leave Without Pay'), 'مرخصی بدون حقوق')
  assert.equal(translateLeaveTypeName('Privilege Leave'), 'مرخصی استحقاقی')
  assert.equal(translateLeaveTypeName('Sick Leave'), 'مرخصی استعلاجی')
  assert.equal(translateLeaveTypeName('Compensatory Off'), 'مرخصی جبرانی')
  assert.equal(translateLeaveTypeName('Casual Leave'), 'مرخصی موردی')

  assert.equal(translateEmploymentTypeName('Full-time'), 'تمام‌وقت')
  assert.equal(translateEmploymentTypeName('Part-time'), 'پاره‌وقت')
  assert.equal(translateDepartmentName('Accounts - AFC'), 'حسابداری و مالی')
  assert.equal(translateDepartmentName('فروش - AFC'), 'فروش')
})
