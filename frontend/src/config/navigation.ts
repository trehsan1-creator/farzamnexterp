import type { RouteLocationAsRelative } from 'vue-router'

export interface FarzamNavItem {
  id: string
  label: string
  to: RouteLocationAsRelative & { name: string }
  icon: string
  /** Optional server-side permission key (ERPNext Workspace / Role key). Omit only for base shell entries. */
  permissionKey?: string
  /** Quiet short description for Command Palette search */
  description?: string
}

export interface FarzamFutureModuleMeta {
  id: string
  label: string
  erpnextReference: string
  phase: 'planned' | 'future'
}

/**
 * Active, implemented routes displayed in the protected App Shell sidebar.
 * Never add unimplemented modules here as fake operational links.
 */
export const ACTIVE_NAV_ITEMS: FarzamNavItem[] = [
  {
    id: 'workspace',
    label: 'میز کار',
    to: { name: 'app' },
    icon: 'i-lucide-layout-dashboard',
    description: 'وضعیت نشست کاربری و پوسته اصلی سامانه'
  },
  {
    id: 'customers',
    label: 'مشتریان',
    to: { name: 'customers' },
    icon: 'i-lucide-users',
    permissionKey: 'Customer',
    description: 'فهرست و پروندهٔ مشتریان'
  },
  {
    id: 'suppliers',
    label: 'تأمین‌کنندگان',
    to: { name: 'suppliers' },
    icon: 'i-lucide-truck',
    permissionKey: 'Supplier',
    description: 'فهرست و پروندهٔ تأمین‌کنندگان'
  },
  {
    id: 'items',
    label: 'کالاها و خدمات',
    to: { name: 'items' },
    icon: 'i-lucide-package',
    permissionKey: 'Item',
    description: 'فهرست و پروندهٔ کالاها، خدمات و قیمت‌های استاندارد'
  },
  {
    id: 'contracts',
    label: 'قراردادها',
    to: { name: 'contracts' },
    icon: 'i-lucide-file-signature',
    permissionKey: 'Contract',
    description: 'فهرست قراردادها، مدت، وضعیت، پیوست‌ها و اسناد مرتبط'
  },
  {
    id: 'purchasing',
    label: 'خریدها',
    to: { name: 'purchasing' },
    icon: 'i-lucide-shopping-cart',
    permissionKey: 'Purchase Invoice',
    description: 'ثبت و پیگیری خریدها، تأمین‌کننده و ارزش افزوده'
  },
  {
    id: 'inventory',
    label: 'انبار و موجودی',
    to: { name: 'inventory' },
    icon: 'i-lucide-warehouse',
    permissionKey: 'Inventory',
    description: 'موجودی کالاها، سریال و IMEI، عملیات و گردش انبار و مدیریت انبارها'
  },
  {
    id: 'sales',
    label: 'فروش‌ها',
    to: { name: 'sales' },
    icon: 'i-lucide-receipt',
    permissionKey: 'Sales Invoice',
    description: 'فروش مستقیم ردیاب، لایسنس و خدمات، تخفیف، ارزش افزوده و برگشت از فروش'
  },
  {
    id: 'treasury',
    label: 'خزانه‌داری',
    to: { name: 'treasury' },
    icon: 'i-lucide-landmark',
    permissionKey: 'Payment Entry',
    description: 'دریافت، پرداخت، انتقال وجه، حساب‌های بانکی، صندوق‌ها، تنخواه، مطالبات و بدهی‌ها'
  },
  {
    id: 'accounting',
    label: 'حسابداری',
    to: { name: 'accounting' },
    icon: 'i-lucide-calculator',
    permissionKey: 'Account',
    description: 'نمای مالی، هزینه‌ها، اسناد حسابداری، گزارش‌ها و تنظیمات مالی'
  },
  {
    id: 'hr',
    label: 'پرسنل و حقوق',
    to: { name: 'hr' },
    icon: 'i-lucide-id-card',
    permissionKey: 'Employee',
    description: 'مدیریت کارکنان، کارکرد ماهانه، حقوق و دستمزد، مساعده و مرخصی'
  },
  {
    id: 'reports',
    label: 'مرکز گزارش‌ها',
    to: { name: 'reports' },
    icon: 'i-lucide-bar-chart-3',
    permissionKey: 'Reports',
    description: 'گزارش‌های یکپارچه فروش، خرید، انبار، مالی، خزانه‌داری، پرسنل و قراردادها'
  },
  {
    id: 'settings',
    label: 'تنظیمات',
    to: { name: 'settings' },
    icon: 'i-lucide-settings',
    permissionKey: 'Settings',
    description: 'مرکز تنظیمات یکپارچه سازمان، کاربران، عمومی، مالی، چاپ و سیستم'
  }
]

/**
 * Quiet secondary reference links separated from operational navigation.
 */
export const REFERENCE_NAV_ITEMS: FarzamNavItem[] = [
  {
    id: 'playground',
    label: 'Design Playground',
    to: { name: 'playground' },
    icon: 'i-lucide-component',
    description: 'مرجع زنده کامپوننت‌ها و توکن‌های بصری'
  }
]

/**
 * Declarative registry of approved Farzam modules (NOT rendered as active menus).
 * When a module page is approved, implemented, and backed by ERPNext server-side
 * permissions, promote it to ACTIVE_NAV_ITEMS with its exact permissionKey.
 */
export const APPROVED_MODULES_BLUEPRINT: FarzamFutureModuleMeta[] = [
  { id: 'dashboard', label: 'داشبورد', erpnextReference: 'Workspace: Home', phase: 'planned' },
  { id: 'crm', label: 'مشتریان و CRM', erpnextReference: 'Workspace: CRM', phase: 'planned' },
  { id: 'buying', label: 'خرید', erpnextReference: 'Workspace: Buying', phase: 'planned' },
  { id: 'subscriptions', label: 'اشتراک‌ها', erpnextReference: 'Custom DocType (TBD)', phase: 'planned' },
  { id: 'devices', label: 'تجهیزات ردیابی', erpnextReference: 'Serial No + Custom Fields (TBD)', phase: 'planned' },
  { id: 'simcards', label: 'سیم‌کارت‌ها', erpnextReference: 'Custom DocType (TBD)', phase: 'planned' }
]

/**
 * Deny-by-default client UX filter for permission-gated navigation items.
 * Items without `permissionKey` are base shell entries available to any signed-in user.
 * Never replaces Frappe server-side Role / User Permissions.
 */
export function filterNavByServerPermissions(
  items: FarzamNavItem[],
  serverAllowedKeys: ReadonlySet<string> | null
): FarzamNavItem[] {
  return items.filter((item) => {
    if (!item.permissionKey) return true
    if (!serverAllowedKeys) return false
    return serverAllowedKeys.has(item.permissionKey)
  })
}
