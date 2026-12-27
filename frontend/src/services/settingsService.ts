import { ensureCsrfToken, frappeRequest } from './frappeClient.ts'
import { hasAccountingPermission } from './accountingService.ts'
import { translateAccountName } from '../utils/accountingLabels.ts'

export type SettingsSectionId =
  | 'organization'
  | 'users'
  | 'general'
  | 'finance'
  | 'commerce'
  | 'inventory'
  | 'treasury'
  | 'hr'
  | 'print'
  | 'system'

export interface SettingsSectionMeta {
  id: SettingsSectionId
  title: string
  description: string
  icon: string
  permissionDoctype: string
  keywords: string[]
  sensitive?: boolean
}

export const FARZAM_DISPLAY_VERSION = '01.08.00'

/**
 * Single extensible registry of ALL active Unified Settings categories.
 * Future categories (automation, messaging, MCP, AI) can register here ONLY when implemented.
 */
export const SETTINGS_SECTIONS: SettingsSectionMeta[] = [
  {
    id: 'organization',
    title: 'اطلاعات سازمان',
    description: 'نام شرکت، شناسه ملی و اقتصادی، شماره ثبت، تماس، وب‌سایت و لوگو',
    icon: 'i-lucide-building-2',
    permissionDoctype: 'Company',
    keywords: ['شرکت', 'سازمان', 'شناسه ملی', 'شماره ثبت', 'اقتصادی', 'لوگو', 'تلفن', 'ایمیل', 'وب‌سایت', 'آدرس']
  },
  {
    id: 'users',
    title: 'کاربران و دسترسی‌ها',
    description: 'مدیریت کاربران، فعال‌سازی، تخصیص نقش‌ها، محدودیت دسترسی و بازنشانی رمز',
    icon: 'i-lucide-shield-check',
    permissionDoctype: 'User',
    sensitive: true,
    keywords: ['کاربر', 'نقش', 'دسترسی', 'مجوز', 'رمز', 'مدیر', 'مشاهده‌گر']
  },
  {
    id: 'general',
    title: 'تنظیمات عمومی',
    description: 'زبان، منطقه زمانی، کشور، نمایش تاریخ شمسی، واحد تومان/ریال و تم ظاهری',
    icon: 'i-lucide-sliders-horizontal',
    permissionDoctype: 'System Settings',
    keywords: ['زبان', 'منطقه زمانی', 'تاریخ', 'شمسی', 'تومان', 'ریال', 'تم', 'روشن', 'تاریک', 'اعشار']
  },
  {
    id: 'finance',
    title: 'مالی و حسابداری',
    description: 'سال مالی، دوره‌ها، سرفصل حساب‌ها، حساب‌های پیش‌فرض، مراکز هزینه و قفل دوره',
    icon: 'i-lucide-calculator',
    permissionDoctype: 'Accounts Settings',
    sensitive: true,
    keywords: ['مالی', 'حسابداری', 'سال مالی', 'سرفصل', 'مالیات', 'مرکز هزینه', 'بستن دوره']
  },
  {
    id: 'commerce',
    title: 'خرید و فروش',
    description: 'لیست قیمت‌های خرید و فروش، الگوهای مالیات، گروه‌ها و واحدهای اندازه‌گیری',
    icon: 'i-lucide-shopping-cart',
    permissionDoctype: 'Selling Settings',
    keywords: ['خرید', 'فروش', 'قیمت', 'تخفیف', 'ارزش افزوده', 'واحد']
  },
  {
    id: 'inventory',
    title: 'انبار و کالا',
    description: 'انبار پیش‌فرض، روش ارزش‌گذاری، موجودی منفی، سریال و آستانه سفارش مجدد',
    icon: 'i-lucide-warehouse',
    permissionDoctype: 'Stock Settings',
    sensitive: true,
    keywords: ['انبار', 'کالا', 'سریال', 'موجودی منفی', 'ارزش‌گذاری', 'سفارش مجدد']
  },
  {
    id: 'treasury',
    title: 'خزانه‌داری',
    description: 'بانک‌ها، لوگوها، حساب‌های بانکی، صندوق‌ها، تنخواه و روش‌های پرداخت',
    icon: 'i-lucide-landmark',
    permissionDoctype: 'Payment Entry',
    keywords: ['بانک', 'صندوق', 'تنخواه', 'چک', 'روش پرداخت', 'خزانه‌داری']
  },
  {
    id: 'hr',
    title: 'پرسنل و حقوق',
    description: 'واحدها، سمت‌ها، اجزا و دوره‌های حقوق، بیمه، مالیات، مرخصی و وضعیت HRMS',
    icon: 'i-lucide-id-card',
    permissionDoctype: 'Employee',
    keywords: ['پرسنل', 'حقوق', 'بیمه', 'مالیات حقوق', 'مرخصی', 'مساعده', 'واحد سازمانی', 'سمت']
  },
  {
    id: 'print',
    title: 'چاپ و اسناد',
    description: 'قالب‌های آفلاین فاکتور فروش، فیش حقوقی، گزارش‌های PDF، سربرگ و تنظیمات چاپ',
    icon: 'i-lucide-printer',
    permissionDoctype: 'Print Settings',
    keywords: ['چاپ', 'فاکتور', 'فیش حقوقی', 'سربرگ', 'PDF', 'لوگو']
  },
  {
    id: 'system',
    title: 'سیستم و نگهداری',
    description: 'نسخه‌های نصب‌شده، وضعیت اتصال، Scheduler و شاخص‌های فقط‌خواندنی سلامت',
    icon: 'i-lucide-server',
    permissionDoctype: 'Company',
    keywords: ['سیستم', 'نسخه', 'اتصال', 'پشتیبان', 'بکاپ', 'سلامت', 'سرور']
  }
]

/** Proposed future Farzam organizational roles (informational only — NEVER auto-created!). */
export const SUGGESTED_FARZAM_ROLES = [
  'مدیرعامل',
  'مدیر سیستم',
  'حسابدار',
  'فروشنده',
  'مسئول خرید',
  'انباردار',
  'مسئول خزانه‌داری',
  'مسئول پرسنل',
  'کاربر مشاهده‌گر'
]

export function filterSettingsSections(sections: SettingsSectionMeta[], query: string): SettingsSectionMeta[] {
  const q = query.trim().toLowerCase()
  if (!q) return sections
  return sections.filter(s =>
    s.title.toLowerCase().includes(q)
    || s.description.toLowerCase().includes(q)
    || s.keywords.some(k => k.toLowerCase().includes(q))
  )
}

/**
 * Security guard: prevents disabling self or the last active System Manager.
 */
export function checkUserToggleSafety(params: {
  targetEmail: string
  currentUserEmail: string
  targetIsSystemManager: boolean
  activeSystemManagerCount: number
  nextEnabled: boolean
}): string | null {
  if (!params.nextEnabled) {
    if (params.targetEmail === params.currentUserEmail) {
      return 'امکان غیرفعال‌کردن حساب کاربری فعلی خودتان وجود ندارد.'
    }
    if (params.targetIsSystemManager && params.activeSystemManagerCount <= 1) {
      return 'امکان غیرفعال‌کردن آخرین مدیر سیستم فعال وجود ندارد.'
    }
  }
  return null
}

/** Strict allowlist validator for Company profile writes (never alters currency/country/abbr). */
export function pickAllowedCompanyPatch(input: {
  tax_id?: string
  registration_details?: string
  phone_no?: string
  email?: string
  website?: string
}): Record<string, string> {
  const out: Record<string, string> = {}
  const keys = ['tax_id', 'registration_details', 'phone_no', 'email', 'website'] as const
  for (const k of keys) {
    if (input[k] !== undefined) out[k] = String(input[k]).trim()
  }
  return out
}

async function safeGetList<T>(doctype: string, fields: string[], filters: unknown[] = [], limit = 100): Promise<T[]> {
  const res = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body: { doctype, fields, ...(filters.length ? { filters } : {}), limit_page_length: limit }
  })
  return res?.message ?? []
}

async function safeGetDoc<T>(doctype: string, name?: string): Promise<T | null> {
  const target = name ? `/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}` : `/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(doctype)}`
  try {
    const res = await frappeRequest<{ data?: T }>(target)
    return res?.data ?? null
  } catch {
    return null
  }
}

export async function getSettingsPermissions(): Promise<Record<SettingsSectionId, boolean>> {
  const doctypes = [...new Set(SETTINGS_SECTIONS.map(s => s.permissionDoctype))]
  const results = await Promise.all(doctypes.map(dt => hasAccountingPermission(dt, 'read').catch(() => false)))
  const map = new Map(doctypes.map((dt, i) => [dt, results[i] ?? false]))
  const out = {} as Record<SettingsSectionId, boolean>
  for (const s of SETTINGS_SECTIONS) {
    out[s.id] = map.get(s.permissionDoctype) ?? (s.id === 'general' || s.id === 'print')
  }
  return out
}

export interface OrganizationSettingsData {
  name: string
  abbr: string
  default_currency: string
  country: string
  tax_id: string
  registration_details: string
  phone_no: string
  email: string
  website: string
  company_logo: string
  canWrite: boolean
}

export async function loadOrganizationSettings(): Promise<OrganizationSettingsData | null> {
  const [list, canWrite] = await Promise.all([
    safeGetList<{ name: string }>('Company', ['name'], [], 5),
    hasAccountingPermission('Company', 'write').catch(() => false)
  ])
  const compName = list[0]?.name
  if (!compName) return null
  const doc = await safeGetDoc<Record<string, unknown>>('Company', compName)
  if (!doc) return null
  return {
    name: String(doc.name ?? compName),
    abbr: String(doc.abbr ?? ''),
    default_currency: String(doc.default_currency ?? 'IRR'),
    country: String(doc.country ?? ''),
    tax_id: String(doc.tax_id ?? ''),
    registration_details: String(doc.registration_details ?? ''),
    phone_no: String(doc.phone_no ?? ''),
    email: String(doc.email ?? ''),
    website: String(doc.website ?? ''),
    company_logo: String(doc.company_logo ?? ''),
    canWrite
  }
}

export async function saveOrganizationSettings(name: string, patch: {
  tax_id?: string
  registration_details?: string
  phone_no?: string
  email?: string
  website?: string
}): Promise<void> {
  await ensureCsrfToken()
  const safePatch = pickAllowedCompanyPatch(patch)
  await frappeRequest(`/api/resource/Company/${encodeURIComponent(name)}`, {
    method: 'PUT',
    body: safePatch
  })
}

export interface UserSummaryRow {
  name: string
  full_name: string
  email: string
  enabled: 0 | 1
  user_type: string
  last_login?: string
  roles: string[]
}

export async function loadUsersSettings(): Promise<{
  users: UserSummaryRow[]
  roleProfiles: string[]
  activeSystemManagers: number
  canWrite: boolean
}> {
  const [usersRaw, profilesRaw, canWrite] = await Promise.all([
    safeGetList<{ name: string; full_name?: string; email?: string; enabled: 0 | 1; user_type: string; last_login?: string }>(
      'User', ['name', 'full_name', 'email', 'enabled', 'user_type', 'last_login'],
      [['name', 'not in', ['Guest']]], 100
    ).catch(() => []),
    safeGetList<{ name: string }>('Role Profile', ['name'], [], 50).catch(() => []),
    hasAccountingPermission('User', 'write').catch(() => false)
  ])

  const users: UserSummaryRow[] = await Promise.all(usersRaw.slice(0, 50).map(async u => {
    const doc = await safeGetDoc<{ roles?: { role: string }[] }>('User', u.name)
    return {
      name: u.name,
      full_name: u.full_name || u.name,
      email: u.email || u.name,
      enabled: u.enabled,
      user_type: u.user_type,
      last_login: u.last_login,
      roles: (doc?.roles ?? []).map(r => r.role)
    }
  }))

  const activeSystemManagers = users.filter(u => u.enabled === 1 && u.roles.includes('System Manager')).length
  return {
    users,
    roleProfiles: profilesRaw.map(p => p.name),
    activeSystemManagers,
    canWrite
  }
}

export async function toggleUserEnabled(userName: string, nextEnabled: boolean): Promise<void> {
  await ensureCsrfToken()
  await frappeRequest(`/api/resource/User/${encodeURIComponent(userName)}`, {
    method: 'PUT',
    body: { enabled: nextEnabled ? 1 : 0 }
  })
}

export async function triggerStandardPasswordReset(userName: string): Promise<void> {
  await ensureCsrfToken()
  await frappeRequest('/api/method/frappe.core.doctype.user.user.reset_password', {
    method: 'POST',
    body: { user: userName }
  })
}

export async function loadGeneralSettings() {
  const doc = await safeGetDoc<Record<string, unknown>>('System Settings')
  return {
    language: String(doc?.language ?? 'نامشخص'),
    time_zone: String(doc?.time_zone ?? 'Asia/Tehran'),
    country: String(doc?.country ?? 'Iran'),
    date_format: String(doc?.date_format ?? 'dd-mm-yyyy'),
    float_precision: String(doc?.float_precision ?? '3'),
    currency_precision: String(doc?.currency_precision ?? 'پیش‌فرض')
  }
}

export async function loadFinanceSettings() {
  const [accDoc, fys, costCenters] = await Promise.all([
    safeGetDoc<Record<string, unknown>>('Accounts Settings'),
    safeGetList<{ name: string }>('Fiscal Year', ['name'], [['disabled', '=', 0]], 20).catch(() => []),
    safeGetList<{ name: string }>('Cost Center', ['name'], [['is_group', '=', 0]], 50).catch(() => [])
  ])
  return {
    accFrozenUpto: String(accDoc?.acc_frozen_upto ?? ''),
    overBillingAllowance: Number(accDoc?.over_billing_allowance ?? 0),
    unlinkPaymentOnCancel: Number(accDoc?.unlink_payment_on_cancellation_of_invoice ?? 0) === 1,
    activeFiscalYearsCount: fys.length,
    costCentersCount: costCenters.length
  }
}

export async function loadCommerceSettings() {
  const [sellDoc, buyDoc, priceLists, uoms] = await Promise.all([
    safeGetDoc<Record<string, unknown>>('Selling Settings'),
    safeGetDoc<Record<string, unknown>>('Buying Settings'),
    safeGetList<{ name: string; selling: 0 | 1; buying: 0 | 1; currency: string; enabled: 0 | 1 }>('Price List', ['name', 'selling', 'buying', 'currency', 'enabled'], [], 20).catch(() => []),
    safeGetList<{ name: string }>('UOM', ['name'], [['enabled', '=', 1]], 100).catch(() => [])
  ])
  return {
    sellingPriceList: String(sellDoc?.selling_price_list ?? 'تنظیم‌نشده'),
    buyingPriceList: String(buyDoc?.buying_price_list ?? 'تنظیم‌نشده'),
    allowMultipleItems: Number(sellDoc?.allow_multiple_items ?? 0) === 1,
    priceLists,
    uomsCount: uoms.length
  }
}

export async function loadInventorySettings() {
  const [stkDoc, warehouses, itemGroups] = await Promise.all([
    safeGetDoc<Record<string, unknown>>('Stock Settings'),
    safeGetList<{ name: string }>('Warehouse', ['name'], [['is_group', '=', 0], ['disabled', '=', 0]], 50).catch(() => []),
    safeGetList<{ name: string }>('Item Group', ['name'], [['is_group', '=', 0]], 50).catch(() => [])
  ])
  return {
    defaultWarehouse: String(stkDoc?.default_warehouse ?? 'تنظیم‌نشده'),
    valuationMethod: String(stkDoc?.valuation_method ?? 'FIFO'),
    allowNegativeStock: Number(stkDoc?.allow_negative_stock ?? 0) === 1,
    warehousesCount: warehouses.length,
    itemGroupsCount: itemGroups.length
  }
}

export async function loadTreasurySummary() {
  const [banks, bankAccts, modes, leafCash] = await Promise.all([
    safeGetList<{ name: string }>('Bank', ['name'], [], 50).catch(() => []),
    safeGetList<{ name: string; bank: string; account?: string }>('Bank Account', ['name', 'bank', 'account'], [['disabled', '=', 0]], 50).catch(() => []),
    safeGetList<{ name: string }>('Mode of Payment', ['name'], [['enabled', '=', 1]], 50).catch(() => []),
    safeGetList<{ name: string }>('Account', ['name'], [['is_group', '=', 0], ['disabled', '=', 0], ['account_type', 'in', ['Bank', 'Cash']]], 50).catch(() => [])
  ])
  return {
    banksCount: banks.length,
    bankAccounts: bankAccts.map(b => ({ name: b.name, bank: b.bank, accountLabel: b.account ? translateAccountName(b.account) : '—' })),
    modesCount: modes.length,
    cashBankLeavesCount: leafCash.length
  }
}

export async function loadHrSettingsSummary() {
  const [depts, desigs, comps, periods, structures, compList] = await Promise.all([
    safeGetList<{ name: string }>('Department', ['name'], [['is_group', '=', 0]], 100).catch(() => []),
    safeGetList<{ name: string }>('Designation', ['name'], [], 100).catch(() => []),
    safeGetList<{ name: string }>('Salary Component', ['name'], [], 100).catch(() => []),
    safeGetList<{ name: string }>('Payroll Period', ['name'], [], 20).catch(() => []),
    safeGetList<{ name: string }>('Salary Structure', ['name'], [['docstatus', '=', 1], ['is_active', '=', 'Yes']], 20).catch(() => []),
    safeGetList<{ name: string; default_employee_advance_account?: string; default_payroll_payable_account?: string; default_holiday_list?: string }>('Company', ['name', 'default_employee_advance_account', 'default_payroll_payable_account', 'default_holiday_list'], [], 5).catch(() => [])
  ])
  const comp = compList[0]
  return {
    installed: true,
    departmentsCount: depts.length,
    designationsCount: desigs.length,
    componentsCount: comps.length,
    periodsCount: periods.length,
    activeStructuresCount: structures.length,
    payrollPayableLabel: comp?.default_payroll_payable_account ? translateAccountName(comp.default_payroll_payable_account) : 'تنظیم‌نشده',
    advanceAccountLabel: comp?.default_employee_advance_account ? translateAccountName(comp.default_employee_advance_account) : 'تنظیم‌نشده',
    hasHolidayList: Boolean(comp?.default_holiday_list)
  }
}

export async function loadPrintSettings() {
  const [doc, letterHeads] = await Promise.all([
    safeGetDoc<Record<string, unknown>>('Print Settings'),
    safeGetList<{ name: string }>('Letter Head', ['name'], [], 20).catch(() => [])
  ])
  return {
    allowPrintForDraft: Number(doc?.allow_print_for_draft ?? 0) === 1,
    allowPrintForCancelled: Number(doc?.allow_print_for_cancelled ?? 0) === 1,
    letterHeadsCount: letterHeads.length
  }
}

export async function loadSystemStatus() {
  let versions: Record<string, string> = {}
  let versionsAvailable = false
  try {
    const res = await frappeRequest<{ message?: Record<string, { version?: string }> }>('/api/method/frappe.utils.change_log.get_versions')
    if (res?.message) {
      versionsAvailable = true
      for (const [k, v] of Object.entries(res.message)) {
        if (v?.version) versions[k] = v.version
      }
    }
  } catch {
    versionsAvailable = false
  }
  const sysDoc = await safeGetDoc<Record<string, unknown>>('System Settings')
  return {
    farzamVersion: FARZAM_DISPLAY_VERSION,
    versionsAvailable,
    frappeVersion: versions.frappe ?? 'اطلاعات در دسترس نیست',
    erpnextVersion: versions.erpnext ?? 'اطلاعات در دسترس نیست',
    hrmsVersion: versions.hrms ?? 'نصب نشده / اطلاعات در دسترس نیست',
    schedulerEnabled: sysDoc?.enable_scheduler !== undefined ? Number(sysDoc.enable_scheduler) === 1 : null,
    checkedAt: new Date().toISOString()
  }
}

const DISPLAY_CURRENCY_KEY = 'farzam_display_currency'
export function getPreferredDisplayCurrency(): 'toman' | 'rial' {
  try {
    return localStorage.getItem(DISPLAY_CURRENCY_KEY) === 'rial' ? 'rial' : 'toman'
  } catch {
    return 'toman'
  }
}
export function setPreferredDisplayCurrency(unit: 'toman' | 'rial'): void {
  try {
    localStorage.setItem(DISPLAY_CURRENCY_KEY, unit)
  } catch {
    // ignore storage errors
  }
}
