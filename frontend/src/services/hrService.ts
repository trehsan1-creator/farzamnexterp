import { FrappeApiError, ensureCsrfToken, frappeRequest } from './frappeClient.ts'
import { formatCurrencyAmount, todayIso } from './itemService.ts'
import {
  convertIranianAmount,
  formatIranianAmount,
  formatJalaliDate,
  numberToPlainDecimal,
  parseLocalizedNumber,
  persianDateFromIso,
  toGregorianIso,
  toLatinDigits,
  toPersianDigits
} from '../utils/localization.ts'
import { PersianCalendar, CalendarDate } from '@internationalized/date'

export const EMPLOYEE_DOCTYPE = 'Employee' as const
export const DEPARTMENT_DOCTYPE = 'Department' as const
export const DESIGNATION_DOCTYPE = 'Designation' as const
export const EMPLOYMENT_TYPE_DOCTYPE = 'Employment Type' as const
export const SALARY_COMPONENT_DOCTYPE = 'Salary Component' as const
export const SALARY_STRUCTURE_DOCTYPE = 'Salary Structure' as const
export const SALARY_ASSIGNMENT_DOCTYPE = 'Salary Structure Assignment' as const
export const SALARY_SLIP_DOCTYPE = 'Salary Slip' as const
export const PAYROLL_ENTRY_DOCTYPE = 'Payroll Entry' as const
export const PAYROLL_PERIOD_DOCTYPE = 'Payroll Period' as const
export const ATTENDANCE_DOCTYPE = 'Attendance' as const
export const LEAVE_TYPE_DOCTYPE = 'Leave Type' as const
export const LEAVE_ALLOCATION_DOCTYPE = 'Leave Allocation' as const
export const LEAVE_APPLICATION_DOCTYPE = 'Leave Application' as const
export const EMPLOYEE_ADVANCE_DOCTYPE = 'Employee Advance' as const
export const ADDITIONAL_SALARY_DOCTYPE = 'Additional Salary' as const
export const INCOME_TAX_SLAB_DOCTYPE = 'Income Tax Slab' as const
export const HR_PAGE_SIZE = 20

export type HrPermission = 'read' | 'create' | 'write' | 'delete' | 'submit' | 'cancel' | 'print'
export type EmployeeStatus = 'Active' | 'Inactive' | 'Suspended' | 'Left'
export type InsuranceStatus = '' | 'بیمه‌شده' | 'در حال بررسی' | 'معاف' | 'بدون بیمه'

export interface EmployeeRecord {
  name: string
  employee_name: string
  first_name: string
  last_name?: string | null
  gender?: string | null
  date_of_birth?: string | null
  date_of_joining: string
  status: EmployeeStatus
  company: string
  department?: string | null
  designation?: string | null
  employment_type?: string | null
  contract_end_date?: string | null
  image?: string | null
  cell_number?: string | null
  company_email?: string | null
  current_address?: string | null
  permanent_address?: string | null
  ctc?: number | string | null
  salary_currency?: string | null
  salary_mode?: string | null
  bank_name?: string | null
  bank_ac_no?: string | null
  iban?: string | null
  relieving_date?: string | null
  farzam_national_id?: string | null
  farzam_insurance_no?: string | null
  farzam_insurance_status?: InsuranceStatus | null
  modified?: string
}

export interface SalaryComponentRecord {
  name: string
  salary_component: string
  salary_component_abbr: string
  type: 'Earning' | 'Deduction'
  description?: string | null
  statistical_component?: 0 | 1
  do_not_include_in_total?: 0 | 1
  is_tax_applicable?: 0 | 1
  disabled?: 0 | 1
  accounts?: { company: string; account: string }[]
}

export interface SalaryStructureRow {
  salary_component: string
  amount?: number | string
  formula?: string
  amount_based_on_formula?: 0 | 1
  statistical_component?: 0 | 1
  do_not_include_in_total?: 0 | 1
}

export interface SalaryStructureRecord {
  name: string
  company: string
  currency: string
  payroll_frequency?: string
  is_active: 'Yes' | 'No'
  docstatus: 0 | 1 | 2
  earnings?: SalaryStructureRow[]
  deductions?: SalaryStructureRow[]
}

export interface SalaryAssignmentRecord {
  name: string
  employee: string
  employee_name?: string
  salary_structure: string
  from_date: string
  base: number | string
  variable?: number | string
  docstatus: 0 | 1 | 2
}

export interface SalarySlipRow {
  salary_component: string
  abbr?: string
  amount: number | string
  statistical_component?: 0 | 1
  do_not_include_in_total?: 0 | 1
}

export interface SalarySlipRecord {
  name: string
  employee: string
  employee_name: string
  department?: string | null
  designation?: string | null
  company: string
  posting_date: string
  start_date: string
  end_date: string
  docstatus: 0 | 1 | 2
  status?: string | null
  payroll_entry?: string | null
  salary_structure?: string | null
  currency?: string
  total_working_days?: number | string
  payment_days?: number | string
  absent_days?: number | string
  leave_without_pay?: number | string
  gross_pay: number | string
  total_deduction: number | string
  net_pay: number | string
  rounded_total?: number | string
  bank_name?: string | null
  bank_account_no?: string | null
  journal_entry?: string | null
  earnings?: SalarySlipRow[]
  deductions?: SalarySlipRow[]
  modified?: string
}

export interface EmployeeAdvanceRecord {
  name: string
  employee: string
  employee_name?: string
  department?: string | null
  posting_date: string
  company: string
  currency?: string
  purpose: string
  advance_amount: number | string
  paid_amount?: number | string
  claimed_amount?: number | string
  return_amount?: number | string
  status?: string | null
  advance_account?: string | null
  mode_of_payment?: string | null
  repay_unclaimed_amount_from_salary?: 0 | 1
  docstatus: 0 | 1 | 2
}

export interface LeaveApplicationRecord {
  name: string
  employee: string
  employee_name?: string
  leave_type: string
  from_date: string
  to_date: string
  total_leave_days?: number | string
  status: 'Open' | 'Approved' | 'Rejected' | 'Cancelled'
  docstatus: 0 | 1 | 2
  description?: string | null
  posting_date?: string
}

export interface AttendanceRecord {
  name: string
  employee: string
  employee_name?: string
  attendance_date: string
  status: 'Present' | 'Absent' | 'On Leave' | 'Half Day' | 'Work From Home'
  leave_type?: string | null
  docstatus: 0 | 1 | 2
}

export interface MonthlyAttendanceGridRow {
  employee: string
  employee_name: string
  department: string
  worked_days: string
  overtime_hours: string
  absent_days: string
  paid_leave_days: string
  unpaid_leave_days: string
  friday_days: string
  holiday_days: string
  mission_days: string
  existing_attendance_count: number
}

export interface HrContext {
  company: string
  currency: string
  payrollPayableAccount: string
  employeeAdvanceAccount: string
  defaultBankAccount: string
  defaultCashAccount: string
  defaultCostCenter: string
  departments: { name: string; department_name: string; is_group: 0 | 1 }[]
  designations: { name: string }[]
  employmentTypes: { name: string }[]
  leaveTypes: { name: string; is_lwp: 0 | 1 }[]
  salaryComponents: SalaryComponentRecord[]
  salaryStructures: SalaryStructureRecord[]
  payrollPeriods: { name: string; start_date: string; end_date: string }[]
  incomeTaxSlabs: { name: string; effective_from: string; disabled: 0 | 1; docstatus: 0 | 1 | 2 }[]
  permissions: Record<string, boolean>
  issues: string[]
  warnings: string[]
}

export interface HrOverviewData {
  activeEmployees: number
  monthlyGrossRial: string
  monthlyNetRial: string
  unpaidAdvancesRial: string
  unpaidAdvancesCount: number
  unpaidPayrollRial: string
  unpaidSlipsCount: number
  currentPeriodLabel: string
  currentPeriodStatus: string
  draftSlipsCount: number
  submittedSlipsCount: number
}

export interface HrAttachment {
  name: string
  file_name: string
  file_url: string
  is_private: 0 | 1
  creation?: string
}

type Filter = [string, string, unknown]

// ---------- Pure Exact Decimal Math (Zero Binary Float Drift) ----------

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/
const SCALE = 4

function decimalText(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null
  if (typeof val === 'number') return numberToPlainDecimal(val)
  const raw = toLatinDigits(String(val)).trim().replace(/٬/g, ',').replace(/,/g, '').replace('٫', '.')
  return DECIMAL_RE.test(raw) ? raw : null
}

function toScaled(val: unknown): bigint {
  const txt = decimalText(val)
  if (!txt) return 0n
  const neg = txt.startsWith('-')
  const clean = neg ? txt.slice(1) : txt
  const [whole = '0', frac = ''] = clean.split('.')
  const raw = BigInt(`${whole}${frac.padEnd(SCALE, '0').slice(0, SCALE)}`)
  return neg ? -raw : raw
}

function fromScaled(val: bigint): string {
  const neg = val < 0n
  const abs = neg ? -val : val
  const str = abs.toString().padStart(SCALE + 1, '0')
  const whole = str.slice(0, -SCALE)
  const frac = str.slice(-SCALE).replace(/0+$/, '')
  return `${neg ? '-' : ''}${frac ? `${whole}.${frac}` : whole}`
}

export function sumRialStrings(values: unknown[]): string {
  let total = 0n
  for (const v of values) total += toScaled(v)
  return fromScaled(total)
}

export function formatHrAmount(value: unknown, currency = 'IRR'): string {
  const text = decimalText(value)
  if (!text) return '—'
  if (currency.toUpperCase() === 'IRR') {
    const neg = text.startsWith('-')
    const abs = neg ? text.slice(1) : text
    const formatted = formatIranianAmount(abs, 'rial', 'toman') ?? formatCurrencyAmount(abs, 'IRR')
    return neg && abs !== '0' ? `−${formatted}` : formatted
  }
  return formatCurrencyAmount(text, currency)
}

// ---------- Jalali Payroll Month Calculation (Exact 29/30/31 Days) ----------

const persianCal = new PersianCalendar()

export const JALALI_MONTH_ITEMS = [
  { value: 1, label: 'فروردین' }, { value: 2, label: 'اردیبهشت' }, { value: 3, label: 'خرداد' },
  { value: 4, label: 'تیر' }, { value: 5, label: 'مرداد' }, { value: 6, label: 'شهریور' },
  { value: 7, label: 'مهر' }, { value: 8, label: 'آبان' }, { value: 9, label: 'آذر' },
  { value: 10, label: 'دی' }, { value: 11, label: 'بهمن' }, { value: 12, label: 'اسفند' }
]

export function currentJalaliYearMonth(referenceIso = todayIso()): { year: number; month: number } {
  const p = persianDateFromIso(referenceIso)
  return p ? { year: p.year, month: p.month } : { year: 1405, month: 10 }
}

export function jalaliMonthInfo(year: number, month: number): {
  year: number
  month: number
  days: number
  fromDate: string
  toDate: string
  label: string
} {
  const clampedMonth = Math.min(12, Math.max(1, Math.trunc(month)))
  const start = new CalendarDate(persianCal, year, clampedMonth, 1)
  const nextMonthStart = start.add({ months: 1 })
  const end = nextMonthStart.subtract({ days: 1 })
  const monthLabel = JALALI_MONTH_ITEMS.find(m => m.value === clampedMonth)?.label ?? String(clampedMonth)
  return {
    year,
    month: clampedMonth,
    days: end.day,
    fromDate: toGregorianIso(start),
    toDate: toGregorianIso(end),
    label: `${monthLabel} ${toPersianDigits(year)}`
  }
}

// ---------- Pure Validation & Separation Helpers ----------

export function validateIranianNationalIdDigits(input: string | null | undefined): string | null {
  if (!input || !input.trim()) return null
  const clean = toLatinDigits(input.trim())
  if (!/^\d{10}$/.test(clean)) return 'کد ملی باید دقیقاً ۱۰ رقم باشد (صفر ابتدایی حفظ می‌شود).'
  return null
}

export function validateEmployeeDraft(draft: {
  first_name: string
  date_of_joining: string
  farzam_national_id?: string
  cell_number?: string
  iban?: string
}): string[] {
  const errors: string[] = []
  if (!draft.first_name.trim()) errors.push('نام کارمند الزامی است.')
  if (!draft.date_of_joining) errors.push('تاریخ شروع همکاری الزامی است.')
  const nidErr = validateIranianNationalIdDigits(draft.farzam_national_id)
  if (nidErr) errors.push(nidErr)
  if (draft.iban && draft.iban.trim()) {
    const cleanIban = toLatinDigits(draft.iban.trim()).replace(/\s+/g, '').toUpperCase()
    if (!/^IR\d{24}$/.test(cleanIban)) {
      errors.push('شماره شبا باید با IR شروع شود و ۲۶ کاراکتر باشد.')
    }
  }
  return errors
}

export function validateAttendanceRow(row: MonthlyAttendanceGridRow, maxDays: number): string[] {
  const errors: string[] = []
  const num = (v: string) => {
    const p = parseLocalizedNumber(v || '0')
    return p === null ? NaN : Number(p)
  }
  const worked = num(row.worked_days)
  const absent = num(row.absent_days)
  const paidLeave = num(row.paid_leave_days)
  const unpaidLeave = num(row.unpaid_leave_days)
  const ot = num(row.overtime_hours)
  const fri = num(row.friday_days)
  const hol = num(row.holiday_days)
  const mis = num(row.mission_days)
  if ([worked, absent, paidLeave, unpaidLeave, ot, fri, hol, mis].some(v => !Number.isFinite(v) || v < 0)) {
    errors.push(`مقادیر کارکرد «${row.employee_name}» باید عددی و غیرمنفی باشند.`)
    return errors
  }
  if (worked + absent + paidLeave + unpaidLeave > maxDays) {
    errors.push(`جمع روزهای کارکرد، غیبت و مرخصی «${row.employee_name}» از ${toPersianDigits(maxDays)} روز ماه بیشتر است.`)
  }
  return errors
}

export function validateAdvanceDraft(draft: {
  employee: string
  amount_toman: string
  posting_date: string
  purpose: string
}): string[] {
  const errors: string[] = []
  if (!draft.employee) errors.push('انتخاب کارمند الزامی است.')
  if (!draft.posting_date) errors.push('تاریخ مساعده الزامی است.')
  if (!draft.purpose.trim()) errors.push('شرح یا دلیل مساعده الزامی است.')
  const parsed = parseLocalizedNumber(draft.amount_toman)
  const rial = parsed !== null ? convertIranianAmount(parsed, 'toman', 'rial') : null
  if (!rial || toScaled(rial) <= 0n) errors.push('مبلغ مساعده باید بزرگ‌تر از صفر باشد.')
  return errors
}

export function validateLeaveDraft(draft: {
  employee: string
  leave_type: string
  from_date: string
  to_date: string
}): string[] {
  const errors: string[] = []
  if (!draft.employee) errors.push('انتخاب کارمند الزامی است.')
  if (!draft.leave_type) errors.push('نوع مرخصی الزامی است.')
  if (!draft.from_date || !draft.to_date) errors.push('تاریخ شروع و پایان مرخصی الزامی است.')
  if (draft.from_date && draft.to_date && draft.from_date > draft.to_date) {
    errors.push('تاریخ پایان مرخصی نباید قبل از تاریخ شروع باشد.')
  }
  return errors
}

export function computePayslipBreakdown(slip: Pick<SalarySlipRecord, 'earnings' | 'deductions'>): {
  earningsRial: string
  deductionsRial: string
  employerCostRial: string
  netPayRial: string
} {
  let earn = 0n
  let ded = 0n
  let employer = 0n
  for (const r of slip.earnings ?? []) {
    const val = toScaled(r.amount)
    if (r.statistical_component || r.do_not_include_in_total) employer += val
    else earn += val
  }
  for (const r of slip.deductions ?? []) {
    const val = toScaled(r.amount)
    if (r.statistical_component || r.do_not_include_in_total) employer += val
    else ded += val
  }
  return {
    earningsRial: fromScaled(earn),
    deductionsRial: fromScaled(ded),
    employerCostRial: fromScaled(employer),
    netPayRial: fromScaled(earn - ded)
  }
}

export function buildPayrollReadinessIssues(ctx: Pick<HrContext, 'company' | 'payrollPayableAccount' | 'salaryStructures' | 'payrollPeriods'>): string[] {
  const issues: string[] = []
  if (!ctx.company) issues.push('شرکت فعال در ERPNext یافت نشد.')
  if (!ctx.payrollPayableAccount) issues.push('حساب پرداختنی حقوق (Payroll Payable) روی شرکت تنظیم نشده است.')
  if (!ctx.salaryStructures.some(s => s.docstatus === 1 && s.is_active === 'Yes')) {
    issues.push('هنوز ساختار حقوق (Salary Structure) فعال و ثبت‌شده‌ای تعریف نشده است.')
  }
  if (!ctx.payrollPeriods.length) {
    issues.push('دورهٔ حقوق (Payroll Period) هنوز تعریف نشده است؛ قوانین مالیات/بیمه نیازمند دورهٔ اعتبار هستند.')
  }
  return issues
}

// Strict separation between document status and payment status
export function salarySlipDocStatusLabel(docstatus: 0 | 1 | 2): string {
  if (docstatus === 0) return 'پیش‌نویس'
  if (docstatus === 2) return 'لغوشده'
  return 'تأییدشده'
}

export function salarySlipDocStatusColor(docstatus: 0 | 1 | 2): 'neutral' | 'primary' | 'error' {
  if (docstatus === 0) return 'neutral'
  if (docstatus === 2) return 'error'
  return 'primary'
}

export function salarySlipPaymentStatusLabel(slip: Pick<SalarySlipRecord, 'docstatus' | 'status' | 'journal_entry'>): string {
  if (slip.docstatus === 0) return 'منتظر تأیید'
  if (slip.docstatus === 2) return 'لغوشده'
  if (slip.status === 'Paid') return 'پرداخت کامل'
  if (slip.status === 'Partly Paid') return 'پرداخت ناقص'
  if (slip.status === 'Withheld') return 'متوقف‌شده'
  return 'پرداخت‌نشده'
}

export function salarySlipPaymentStatusColor(slip: Pick<SalarySlipRecord, 'docstatus' | 'status'>): 'neutral' | 'success' | 'warning' | 'error' {
  if (slip.docstatus !== 1) return 'neutral'
  if (slip.status === 'Paid') return 'success'
  if (slip.status === 'Partly Paid') return 'warning'
  return 'error'
}

export function employeeStatusLabel(status: string): string {
  if (status === 'Active') return 'فعال'
  if (status === 'Inactive') return 'غیرفعال'
  if (status === 'Suspended') return 'معلق'
  if (status === 'Left') return 'پایان همکاری'
  return status
}

export function employeeStatusColor(status: string): 'success' | 'neutral' | 'warning' | 'error' {
  if (status === 'Active') return 'success'
  if (status === 'Suspended') return 'warning'
  if (status === 'Left') return 'error'
  return 'neutral'
}

export function advanceStatusLabel(adv: Pick<EmployeeAdvanceRecord, 'docstatus' | 'status'>): string {
  if (adv.docstatus === 0) return 'پیش‌نویس'
  if (adv.docstatus === 2) return 'لغوشده'
  const map: Record<string, string> = {
    Unpaid: 'پرداخت‌نشده',
    Paid: 'پرداخت‌شده (تسویه‌نشده)',
    Claimed: 'تسویه‌شده',
    Returned: 'بازگشت‌شده',
    'Partly Claimed and Returned': 'تسویه جزئی'
  }
  return map[adv.status || ''] ?? 'ثبت‌شده'
}

export function leaveStatusLabel(status: string): string {
  const map: Record<string, string> = {
    Open: 'در انتظار بررسی',
    Approved: 'تأییدشده',
    Rejected: 'ردشده',
    Cancelled: 'لغوشده'
  }
  return map[status] ?? status
}

// ---------- Low-Level Frappe API Helpers ----------

function resource(doctype: string, name?: string): string {
  const base = `/api/resource/${encodeURIComponent(doctype)}`
  return name ? `${base}/${encodeURIComponent(name)}` : base
}

async function clientGetList<T>(params: {
  doctype: string
  fields: string[]
  filters?: Filter[]
  or_filters?: Filter[]
  limit?: number
  limit_start?: number
  order?: string
}): Promise<T[]> {
  const res = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body: {
      doctype: params.doctype,
      fields: params.fields,
      ...(params.filters?.length ? { filters: params.filters } : {}),
      ...(params.or_filters?.length ? { or_filters: params.or_filters } : {}),
      limit_page_length: params.limit ?? HR_PAGE_SIZE,
      limit_start: params.limit_start ?? 0,
      ...(params.order ? { order_by: params.order } : {})
    }
  })
  return Array.isArray(res?.message) ? res.message : []
}

async function clientGetCount(doctype: string, filters: Filter[] = []): Promise<number> {
  const res = await frappeRequest<{ message?: number }>('/api/method/frappe.client.get_count', {
    method: 'POST',
    body: { doctype, filters }
  })
  return Number(res?.message ?? 0)
}

/** ALWAYS sends docname (even '') — required positional argument in Frappe v15. */
export async function hasHrPermission(
  doctype: string,
  permType: HrPermission,
  docname = ''
): Promise<boolean> {
  const query = new URLSearchParams({ doctype, docname, perm_type: permType })
  const res = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return res?.message?.has_permission === true || res?.message?.has_permission === 1
}

// ---------- Context Loader ----------

export async function getHrContext(): Promise<HrContext> {
  const issues: string[] = []
  const warnings: string[] = []
  const companies = await clientGetList<{
    name: string
    default_currency: string
    default_payroll_payable_account?: string | null
    default_employee_advance_account?: string | null
    default_bank_account?: string | null
    default_cash_account?: string | null
    cost_center?: string | null
  }>({
    doctype: 'Company',
    fields: [
      'name', 'default_currency', 'default_payroll_payable_account',
      'default_employee_advance_account', 'default_bank_account',
      'default_cash_account', 'cost_center'
    ],
    limit: 5
  }).catch(() => [])

  const comp = companies[0]
  const company = comp?.name ?? ''
  if (!company) issues.push('شرکت فعال در ERPNext یافت نشد یا مجوز مشاهده ندارید.')

  const [
    departments,
    designations,
    employmentTypes,
    leaveTypes,
    salaryComponents,
    salaryStructures,
    payrollPeriods,
    incomeTaxSlabs,
    canCreateEmployee,
    canWriteEmployee,
    canCreateSlip,
    canSubmitSlip,
    canCancelSlip,
    canCreateAdvance,
    canCreateAttendance,
    canCreateLeave,
    canCreateStructure,
    canWritePayroll
  ] = await Promise.all([
    clientGetList<{ name: string; department_name: string; is_group: 0 | 1 }>({
      doctype: DEPARTMENT_DOCTYPE,
      fields: ['name', 'department_name', 'is_group'],
      filters: company ? [['company', '=', company]] : [],
      limit: 100,
      order: 'department_name asc'
    }).catch(() => []),
    clientGetList<{ name: string }>({ doctype: DESIGNATION_DOCTYPE, fields: ['name'], limit: 100, order: 'name asc' }).catch(() => []),
    clientGetList<{ name: string }>({ doctype: EMPLOYMENT_TYPE_DOCTYPE, fields: ['name'], limit: 50, order: 'name asc' }).catch(() => []),
    clientGetList<{ name: string; is_lwp: 0 | 1 }>({ doctype: LEAVE_TYPE_DOCTYPE, fields: ['name', 'is_lwp'], limit: 50, order: 'name asc' }).catch(() => []),
    clientGetList<SalaryComponentRecord>({
      doctype: SALARY_COMPONENT_DOCTYPE,
      fields: ['name', 'salary_component', 'salary_component_abbr', 'type', 'description', 'statistical_component', 'do_not_include_in_total', 'is_tax_applicable', 'disabled'],
      limit: 100,
      order: 'type asc, salary_component asc'
    }).catch(() => []),
    clientGetList<SalaryStructureRecord>({
      doctype: SALARY_STRUCTURE_DOCTYPE,
      fields: ['name', 'company', 'currency', 'payroll_frequency', 'is_active', 'docstatus'],
      filters: company ? [['company', '=', company]] : [],
      limit: 50,
      order: 'modified desc'
    }).catch(() => []),
    clientGetList<{ name: string; start_date: string; end_date: string }>({
      doctype: PAYROLL_PERIOD_DOCTYPE,
      fields: ['name', 'start_date', 'end_date'],
      filters: company ? [['company', '=', company]] : [],
      limit: 50,
      order: 'start_date desc'
    }).catch(() => []),
    clientGetList<{ name: string; effective_from: string; disabled: 0 | 1; docstatus: 0 | 1 | 2 }>({
      doctype: INCOME_TAX_SLAB_DOCTYPE,
      fields: ['name', 'effective_from', 'disabled', 'docstatus'],
      filters: company ? [['company', '=', company]] : [],
      limit: 50,
      order: 'effective_from desc'
    }).catch(() => []),
    hasHrPermission(EMPLOYEE_DOCTYPE, 'create').catch(() => false),
    hasHrPermission(EMPLOYEE_DOCTYPE, 'write').catch(() => false),
    hasHrPermission(SALARY_SLIP_DOCTYPE, 'create').catch(() => false),
    hasHrPermission(SALARY_SLIP_DOCTYPE, 'submit').catch(() => false),
    hasHrPermission(SALARY_SLIP_DOCTYPE, 'cancel').catch(() => false),
    hasHrPermission(EMPLOYEE_ADVANCE_DOCTYPE, 'create').catch(() => false),
    hasHrPermission(ATTENDANCE_DOCTYPE, 'create').catch(() => false),
    hasHrPermission(LEAVE_APPLICATION_DOCTYPE, 'create').catch(() => false),
    hasHrPermission(SALARY_STRUCTURE_DOCTYPE, 'create').catch(() => false),
    hasHrPermission(PAYROLL_ENTRY_DOCTYPE, 'create').catch(() => false)
  ])

  const ctx: HrContext = {
    company,
    currency: comp?.default_currency || 'IRR',
    payrollPayableAccount: comp?.default_payroll_payable_account || '',
    employeeAdvanceAccount: comp?.default_employee_advance_account || '',
    defaultBankAccount: comp?.default_bank_account || '',
    defaultCashAccount: comp?.default_cash_account || '',
    defaultCostCenter: comp?.cost_center || '',
    departments,
    designations,
    employmentTypes,
    leaveTypes,
    salaryComponents,
    salaryStructures,
    payrollPeriods,
    incomeTaxSlabs,
    permissions: {
      canCreateEmployee, canWriteEmployee, canCreateSlip, canSubmitSlip, canCancelSlip,
      canCreateAdvance, canCreateAttendance, canCreateLeave, canCreateStructure, canWritePayroll
    },
    issues,
    warnings
  }

  if (!ctx.payrollPayableAccount) warnings.push('حساب پرداختنی حقوق شرکت تنظیم نشده است.')
  if (!ctx.employeeAdvanceAccount) warnings.push('حساب مساعده کارکنان شرکت تنظیم نشده است.')
  if (!ctx.salaryStructures.some(s => s.docstatus === 1 && s.is_active === 'Yes')) {
    warnings.push('ساختار حقوق فعال هنوز تعریف نشده است؛ ثبت نهایی حقوق تا تنظیم قواعد واقعی مسدود است.')
  }
  return ctx
}

// ---------- Overview KPIs (100% Real HRMS Data) ----------

export async function getHrOverview(company: string, fromDate: string, toDate: string, periodLabel: string): Promise<HrOverviewData> {
  const [activeEmployees, slips, advances] = await Promise.all([
    clientGetCount(EMPLOYEE_DOCTYPE, [...(company ? [['company', '=', company] as Filter] : []), ['status', '=', 'Active']]).catch(() => 0),
    clientGetList<SalarySlipRecord>({
      doctype: SALARY_SLIP_DOCTYPE,
      fields: ['name', 'docstatus', 'status', 'gross_pay', 'net_pay', 'total_deduction', 'start_date', 'end_date'],
      filters: [
        ...(company ? [['company', '=', company] as Filter] : []),
        ['start_date', '>=', fromDate],
        ['end_date', '<=', toDate],
        ['docstatus', '!=', 2]
      ],
      limit: 500
    }).catch(() => []),
    clientGetList<EmployeeAdvanceRecord>({
      doctype: EMPLOYEE_ADVANCE_DOCTYPE,
      fields: ['name', 'advance_amount', 'paid_amount', 'claimed_amount', 'return_amount', 'status', 'docstatus'],
      filters: [
        ...(company ? [['company', '=', company] as Filter] : []),
        ['docstatus', '=', 1],
        ['status', 'in', ['Paid', 'Partly Claimed and Returned']]
      ],
      limit: 500
    }).catch(() => [])
  ])

  const gross = sumRialStrings(slips.map(s => s.gross_pay))
  const net = sumRialStrings(slips.map(s => s.net_pay))
  const unpaidSlips = slips.filter(s => s.docstatus === 1 && s.status !== 'Paid')
  const unpaidPayroll = sumRialStrings(unpaidSlips.map(s => s.net_pay))
  const draftCount = slips.filter(s => s.docstatus === 0).length
  const submittedCount = slips.filter(s => s.docstatus === 1).length

  const advOutstanding = sumRialStrings(advances.map(a => {
    const paid = toScaled(a.paid_amount ?? 0)
    const settled = toScaled(a.claimed_amount ?? 0) + toScaled(a.return_amount ?? 0)
    const rem = paid - settled
    return rem > 0n ? fromScaled(rem) : '0'
  }))

  let currentPeriodStatus = 'پردازش نشده'
  if (submittedCount > 0 && draftCount === 0 && unpaidSlips.length === 0) currentPeriodStatus = 'تسویه کامل'
  else if (submittedCount > 0 && unpaidSlips.length > 0) currentPeriodStatus = 'در انتظار پرداخت'
  else if (draftCount > 0) currentPeriodStatus = 'دارای پیش‌نویس'

  return {
    activeEmployees,
    monthlyGrossRial: gross,
    monthlyNetRial: net,
    unpaidAdvancesRial: advOutstanding,
    unpaidAdvancesCount: advances.length,
    unpaidPayrollRial: unpaidPayroll,
    unpaidSlipsCount: unpaidSlips.length,
    currentPeriodLabel: periodLabel,
    currentPeriodStatus,
    draftSlipsCount: draftCount,
    submittedSlipsCount: submittedCount
  }
}

// ---------- Employees CRUD ----------

export async function listEmployees(params: {
  company?: string
  search?: string
  status?: string
  department?: string
  page?: number
}): Promise<{ rows: EmployeeRecord[]; total: number }> {
  const filters: Filter[] = []
  if (params.company) filters.push(['company', '=', params.company])
  if (params.status && params.status !== 'all') filters.push(['status', '=', params.status])
  if (params.department && params.department !== 'all') filters.push(['department', '=', params.department])
  const q = toLatinDigits((params.search ?? '').trim())
  const orFilters: Filter[] = q ? [
    ['employee_name', 'like', `%${q}%`],
    ['name', 'like', `%${q}%`],
    ['farzam_national_id', 'like', `%${q}%`],
    ['cell_number', 'like', `%${q}%`]
  ] : []

  const start = ((params.page ?? 1) - 1) * HR_PAGE_SIZE
  const [rows, total] = await Promise.all([
    clientGetList<EmployeeRecord>({
      doctype: EMPLOYEE_DOCTYPE,
      fields: [
        'name', 'employee_name', 'first_name', 'last_name', 'status', 'company',
        'department', 'designation', 'employment_type', 'date_of_joining',
        'contract_end_date', 'cell_number', 'image', 'bank_name', 'farzam_national_id',
        'farzam_insurance_no', 'farzam_insurance_status', 'ctc', 'salary_currency'
      ],
      filters,
      or_filters: orFilters,
      limit: HR_PAGE_SIZE,
      limit_start: start,
      order: 'modified desc'
    }),
    orFilters.length
      ? clientGetList<EmployeeRecord>({ doctype: EMPLOYEE_DOCTYPE, fields: ['name'], filters, or_filters: orFilters, limit: 500 }).then(r => r.length)
      : clientGetCount(EMPLOYEE_DOCTYPE, filters)
  ])
  return { rows, total }
}

export async function getEmployee(name: string): Promise<EmployeeRecord> {
  const res = await frappeRequest<{ data: EmployeeRecord }>(resource(EMPLOYEE_DOCTYPE, name))
  return res.data
}

export async function saveEmployee(payload: Partial<EmployeeRecord>, existingName?: string): Promise<EmployeeRecord> {
  const clean: Record<string, unknown> = {
    first_name: payload.first_name?.trim(),
    last_name: payload.last_name?.trim() || '',
    gender: payload.gender || undefined,
    date_of_birth: payload.date_of_birth || null,
    date_of_joining: payload.date_of_joining,
    status: payload.status || 'Active',
    company: payload.company,
    department: payload.department || null,
    designation: payload.designation || null,
    employment_type: payload.employment_type || null,
    contract_end_date: payload.contract_end_date || null,
    cell_number: payload.cell_number ? toLatinDigits(payload.cell_number.trim()) : null,
    company_email: payload.company_email?.trim() || null,
    current_address: payload.current_address?.trim() || null,
    permanent_address: payload.permanent_address?.trim() || null,
    bank_name: payload.bank_name?.trim() || null,
    bank_ac_no: payload.bank_ac_no ? toLatinDigits(payload.bank_ac_no.trim()) : null,
    iban: payload.iban ? toLatinDigits(payload.iban.trim()).replace(/\s+/g, '').toUpperCase() : null,
    farzam_national_id: payload.farzam_national_id ? toLatinDigits(payload.farzam_national_id.trim()) : null,
    farzam_insurance_no: payload.farzam_insurance_no ? toLatinDigits(payload.farzam_insurance_no.trim()) : null,
    farzam_insurance_status: payload.farzam_insurance_status || '',
    relieving_date: payload.relieving_date || null
  }
  if (payload.ctc !== undefined && payload.ctc !== null && String(payload.ctc).trim() !== '') {
    clean.ctc = Number(payload.ctc)
  }
  const res = existingName
    ? await frappeRequest<{ data: EmployeeRecord }>(resource(EMPLOYEE_DOCTYPE, existingName), { method: 'PUT', body: clean })
    : await frappeRequest<{ data: EmployeeRecord }>(resource(EMPLOYEE_DOCTYPE), { method: 'POST', body: clean })
  return res.data
}

export async function listEmployeeAssignments(employee: string): Promise<SalaryAssignmentRecord[]> {
  return clientGetList<SalaryAssignmentRecord>({
    doctype: SALARY_ASSIGNMENT_DOCTYPE,
    fields: ['name', 'employee', 'employee_name', 'salary_structure', 'from_date', 'base', 'variable', 'docstatus'],
    filters: [['employee', '=', employee]],
    limit: 50,
    order: 'from_date desc'
  }).catch(() => [])
}

export async function assignSalaryStructure(payload: {
  employee: string
  company: string
  salary_structure: string
  from_date: string
  base_toman: string
  currency: string
}): Promise<SalaryAssignmentRecord> {
  const baseRial = Number(convertIranianAmount(parseLocalizedNumber(payload.base_toman) ?? '0', 'toman', 'rial') ?? 0)
  if (!Number.isFinite(baseRial) || baseRial < 0) throw new Error('مبلغ حقوق پایه نامعتبر است.')
  const res = await frappeRequest<{ data: SalaryAssignmentRecord }>(resource(SALARY_ASSIGNMENT_DOCTYPE), {
    method: 'POST',
    body: {
      employee: payload.employee,
      company: payload.company,
      salary_structure: payload.salary_structure,
      from_date: payload.from_date,
      base: baseRial,
      currency: payload.currency
    }
  })
  const submitted = await frappeRequest<{ message: SalaryAssignmentRecord }>('/api/method/frappe.client.submit', {
    method: 'POST',
    body: { doc: res.data }
  })
  return submitted.message
}

// ---------- Salary Slips & Payroll ----------

export async function listSalarySlips(params: {
  company?: string
  employee?: string
  fromDate?: string
  toDate?: string
}): Promise<SalarySlipRecord[]> {
  const filters: Filter[] = []
  if (params.company) filters.push(['company', '=', params.company])
  if (params.employee) filters.push(['employee', '=', params.employee])
  if (params.fromDate) filters.push(['start_date', '>=', params.fromDate])
  if (params.toDate) filters.push(['end_date', '<=', params.toDate])
  return clientGetList<SalarySlipRecord>({
    doctype: SALARY_SLIP_DOCTYPE,
    fields: [
      'name', 'employee', 'employee_name', 'department', 'designation', 'company',
      'posting_date', 'start_date', 'end_date', 'docstatus', 'status',
      'salary_structure', 'currency', 'total_working_days', 'payment_days',
      'absent_days', 'leave_without_pay', 'gross_pay', 'total_deduction', 'net_pay', 'journal_entry'
    ],
    filters,
    limit: 200,
    order: 'start_date desc, modified desc'
  })
}

export async function getSalarySlip(name: string): Promise<SalarySlipRecord> {
  const res = await frappeRequest<{ data: SalarySlipRecord }>(resource(SALARY_SLIP_DOCTYPE, name))
  return res.data
}

export async function createSalarySlipDraft(payload: {
  employee: string
  company: string
  start_date: string
  end_date: string
  posting_date: string
}): Promise<SalarySlipRecord> {
  // Prevent duplicate active/draft slip for the same employee and period
  const existing = await clientGetList<SalarySlipRecord>({
    doctype: SALARY_SLIP_DOCTYPE,
    fields: ['name', 'docstatus'],
    filters: [
      ['employee', '=', payload.employee],
      ['start_date', '=', payload.start_date],
      ['end_date', '=', payload.end_date],
      ['docstatus', '!=', 2]
    ],
    limit: 1
  })
  if (existing.length) {
    throw new Error(`برای این کارمند در همین دوره قبلاً فیش حقوقی «${existing[0]!.name}» ثبت شده است.`)
  }
  const res = await frappeRequest<{ data: SalarySlipRecord }>(resource(SALARY_SLIP_DOCTYPE), {
    method: 'POST',
    body: {
      employee: payload.employee,
      company: payload.company,
      start_date: payload.start_date,
      end_date: payload.end_date,
      posting_date: payload.posting_date,
      payroll_frequency: 'Monthly'
    }
  })
  return res.data
}

export async function submitSalarySlip(name: string): Promise<SalarySlipRecord> {
  const doc = await getSalarySlip(name)
  const res = await frappeRequest<{ message: SalarySlipRecord }>('/api/method/frappe.client.submit', {
    method: 'POST',
    body: { doc }
  })
  return res.message
}

export async function cancelSalarySlip(name: string): Promise<void> {
  await frappeRequest('/api/method/frappe.client.cancel', {
    method: 'POST',
    body: { doctype: SALARY_SLIP_DOCTYPE, name }
  })
}

export async function deleteSalarySlip(name: string): Promise<void> {
  await frappeRequest(resource(SALARY_SLIP_DOCTYPE, name), { method: 'DELETE' })
}

// ---------- Employee Advances ----------

export async function listEmployeeAdvances(params: { company?: string; employee?: string } = {}): Promise<EmployeeAdvanceRecord[]> {
  const filters: Filter[] = []
  if (params.company) filters.push(['company', '=', params.company])
  if (params.employee) filters.push(['employee', '=', params.employee])
  return clientGetList<EmployeeAdvanceRecord>({
    doctype: EMPLOYEE_ADVANCE_DOCTYPE,
    fields: [
      'name', 'employee', 'employee_name', 'department', 'posting_date', 'company',
      'currency', 'purpose', 'advance_amount', 'paid_amount', 'claimed_amount',
      'return_amount', 'status', 'advance_account', 'repay_unclaimed_amount_from_salary', 'docstatus'
    ],
    filters,
    limit: 100,
    order: 'posting_date desc, modified desc'
  }).catch(() => [])
}

export async function createEmployeeAdvance(payload: {
  employee: string
  company: string
  currency: string
  posting_date: string
  purpose: string
  amount_toman: string
  advance_account: string
  repay_from_salary: boolean
  submit: boolean
}): Promise<EmployeeAdvanceRecord> {
  const rial = Number(convertIranianAmount(parseLocalizedNumber(payload.amount_toman) ?? '0', 'toman', 'rial') ?? 0)
  const res = await frappeRequest<{ data: EmployeeAdvanceRecord }>(resource(EMPLOYEE_ADVANCE_DOCTYPE), {
    method: 'POST',
    body: {
      employee: payload.employee,
      company: payload.company,
      currency: payload.currency,
      exchange_rate: 1,
      posting_date: payload.posting_date,
      purpose: payload.purpose.trim(),
      advance_amount: rial,
      advance_account: payload.advance_account || undefined,
      repay_unclaimed_amount_from_salary: payload.repay_from_salary ? 1 : 0
    }
  })
  if (payload.submit) {
    const sub = await frappeRequest<{ message: EmployeeAdvanceRecord }>('/api/method/frappe.client.submit', {
      method: 'POST',
      body: { doc: res.data }
    })
    return sub.message
  }
  return res.data
}

// ---------- Attendance & Leave ----------

export async function listAttendanceForRange(fromDate: string, toDate: string, employee?: string): Promise<AttendanceRecord[]> {
  const filters: Filter[] = [
    ['attendance_date', '>=', fromDate],
    ['attendance_date', '<=', toDate],
    ['docstatus', '!=', 2]
  ]
  if (employee) filters.push(['employee', '=', employee])
  return clientGetList<AttendanceRecord>({
    doctype: ATTENDANCE_DOCTYPE,
    fields: ['name', 'employee', 'employee_name', 'attendance_date', 'status', 'leave_type', 'docstatus'],
    filters,
    limit: 1000,
    order: 'attendance_date desc'
  }).catch(() => [])
}

export async function listLeaveApplications(params: { company?: string; employee?: string } = {}): Promise<LeaveApplicationRecord[]> {
  const filters: Filter[] = []
  if (params.company) filters.push(['company', '=', params.company])
  if (params.employee) filters.push(['employee', '=', params.employee])
  return clientGetList<LeaveApplicationRecord>({
    doctype: LEAVE_APPLICATION_DOCTYPE,
    fields: ['name', 'employee', 'employee_name', 'leave_type', 'from_date', 'to_date', 'total_leave_days', 'status', 'docstatus', 'description', 'posting_date'],
    filters,
    limit: 100,
    order: 'from_date desc'
  }).catch(() => [])
}

export async function createLeaveApplication(payload: {
  employee: string
  company: string
  leave_type: string
  from_date: string
  to_date: string
  description?: string
  status?: 'Open' | 'Approved'
}): Promise<LeaveApplicationRecord> {
  const res = await frappeRequest<{ data: LeaveApplicationRecord }>(resource(LEAVE_APPLICATION_DOCTYPE), {
    method: 'POST',
    body: {
      employee: payload.employee,
      company: payload.company,
      leave_type: payload.leave_type,
      from_date: payload.from_date,
      to_date: payload.to_date,
      posting_date: todayIso(),
      description: payload.description?.trim() || '',
      status: payload.status || 'Open'
    }
  })
  return res.data
}

/**
 * Records a monthly absence / overtime summary using standard HRMS Additional Salary
 * and Attendance without creating any custom parallel table.
 */
export async function recordMonthlyAttendanceBatch(params: {
  company: string
  fromDate: string
  toDate: string
  rows: MonthlyAttendanceGridRow[]
  submit: boolean
}): Promise<{ createdAttendance: number; skippedDuplicates: number }> {
  let createdAttendance = 0
  let skippedDuplicates = 0
  const existing = await listAttendanceForRange(params.fromDate, params.toDate)
  const existingByEmp = new Set(existing.map(a => `${a.employee}::${a.attendance_date}`))

  for (const row of params.rows) {
    const absentCount = Math.max(0, Math.round(Number(parseLocalizedNumber(row.absent_days || '0') ?? 0)))
    const dateBase = new Date(`${params.fromDate}T00:00:00Z`)
    for (let i = 0; i < absentCount; i++) {
      const d = new Date(dateBase.getTime() + i * 86_400_000).toISOString().slice(0, 10)
      if (d > params.toDate) break
      if (existingByEmp.has(`${row.employee}::${d}`)) {
        skippedDuplicates++
        continue
      }
      const res = await frappeRequest<{ data: AttendanceRecord }>(resource(ATTENDANCE_DOCTYPE), {
        method: 'POST',
        body: {
          employee: row.employee,
          company: params.company,
          attendance_date: d,
          status: 'Absent'
        }
      })
      if (params.submit) {
        await frappeRequest('/api/method/frappe.client.submit', { method: 'POST', body: { doc: res.data } })
      }
      existingByEmp.add(`${row.employee}::${d}`)
      createdAttendance++
    }
  }
  return { createdAttendance, skippedDuplicates }
}

// ---------- Salary Components & Structures (Settings) ----------

export async function createSalaryComponent(payload: {
  salary_component: string
  salary_component_abbr: string
  type: 'Earning' | 'Deduction'
  company?: string
  account?: string
  statistical_component?: boolean
  do_not_include_in_total?: boolean
}): Promise<SalaryComponentRecord> {
  const res = await frappeRequest<{ data: SalaryComponentRecord }>(resource(SALARY_COMPONENT_DOCTYPE), {
    method: 'POST',
    body: {
      salary_component: payload.salary_component.trim(),
      salary_component_abbr: payload.salary_component_abbr.trim().toUpperCase(),
      type: payload.type,
      statistical_component: payload.statistical_component ? 1 : 0,
      do_not_include_in_total: payload.do_not_include_in_total ? 1 : 0,
      ...(payload.company && payload.account ? { accounts: [{ company: payload.company, account: payload.account }] } : {})
    }
  })
  return res.data
}

export async function createPayrollPeriod(payload: {
  name: string
  company: string
  start_date: string
  end_date: string
}): Promise<void> {
  await frappeRequest(resource(PAYROLL_PERIOD_DOCTYPE), {
    method: 'POST',
    body: payload
  })
}

// ---------- Private Attachments ----------

export async function listHrAttachments(doctype: string, docname: string): Promise<HrAttachment[]> {
  return clientGetList<HrAttachment>({
    doctype: 'File',
    fields: ['name', 'file_name', 'file_url', 'is_private', 'creation'],
    filters: [['attached_to_doctype', '=', doctype], ['attached_to_name', '=', docname]],
    limit: 50,
    order: 'creation desc'
  }).catch(() => [])
}

export async function uploadPrivateHrFile(doctype: string, docname: string, file: File): Promise<HrAttachment> {
  const token = await ensureCsrfToken()
  const fd = new FormData()
  fd.append('file', file)
  fd.append('is_private', '1')
  fd.append('doctype', doctype)
  fd.append('docname', docname)
  const resp = await fetch('/api/method/upload_file', {
    method: 'POST',
    credentials: 'include',
    headers: token ? { 'X-Frappe-CSRF-Token': token } : {},
    body: fd
  })
  const payload = await resp.json().catch(() => null)
  if (!resp.ok || !payload?.message) {
    throw new FrappeApiError({ status: resp.status, kind: 'validation', userMessage: 'بارگذاری فایل خصوصی انجام نشد.' })
  }
  return payload.message as HrAttachment
}

// ---------- Error Localization ----------

export function hrError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return error instanceof Error && error.message ? error.message : fallback
  if (error.excType === 'DuplicateEntryError') return 'این رکورد قبلاً ثبت شده است.'
  if (error.excType === 'LinkExistsError') return 'این رکورد دارای سوابق مرتبط است و قابل حذف نیست؛ می‌توانید آن را غیرفعال کنید.'
  if (error.excType === 'TimestampMismatchError') return 'این رکورد هم‌زمان تغییر کرده است. صفحه را بازخوانی کنید.'
  if (error.kind === 'permission') return 'مجوز انجام این عملیات پرسنل و حقوق را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') {
    return 'پاسخ از ERPNext دریافت نشد. برای جلوگیری از ثبت تکراری، پیش از تلاش دوباره وضعیت را بررسی کنید.'
  }
  return error.userMessage || fallback
}

export { formatJalaliDate, toPersianDigits }
