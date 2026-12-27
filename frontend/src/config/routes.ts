import type { RouteRecordRaw } from 'vue-router'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'playground',
    component: () => import('../pages/index.vue'),
    meta: { title: 'Farzam Next ERP — Design Playground' }
  },
  {
    path: '/playground',
    redirect: '/'
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('../pages/login.vue'),
    meta: { title: 'ورود | Farzam Next ERP', guestOnly: true }
  },
  {
    path: '/app',
    name: 'app',
    component: () => import('../pages/app.vue'),
    meta: { title: 'میز کار | Farzam Next ERP', shellTitle: 'میز کار', requiresAuth: true }
  },
  {
    path: '/app/customers',
    name: 'customers',
    component: () => import('../pages/customers.vue'),
    meta: { title: 'مشتریان | Farzam Next ERP', shellTitle: 'مشتریان', requiresAuth: true }
  },
  {
    path: '/app/customers/:id',
    name: 'customer-record',
    component: () => import('../pages/customer-record.vue'),
    meta: { title: 'پروندهٔ مشتری | Farzam Next ERP', shellTitle: 'پروندهٔ مشتری', requiresAuth: true }
  },
  {
    path: '/app/suppliers',
    name: 'suppliers',
    component: () => import('../pages/suppliers.vue'),
    meta: { title: 'تأمین‌کنندگان | Farzam Next ERP', shellTitle: 'تأمین‌کنندگان', requiresAuth: true }
  },
  {
    path: '/app/suppliers/:id',
    name: 'supplier-record',
    component: () => import('../pages/supplier-record.vue'),
    meta: { title: 'پروندهٔ تأمین‌کننده | Farzam Next ERP', shellTitle: 'پروندهٔ تأمین‌کننده', requiresAuth: true }
  },
  {
    path: '/app/contracts',
    name: 'contracts',
    component: () => import('../pages/contracts.vue'),
    meta: { title: 'قراردادها | Farzam Next ERP', shellTitle: 'قراردادها', requiresAuth: true }
  },
  {
    path: '/app/contracts/:id',
    name: 'contract-record',
    component: () => import('../pages/contract-record.vue'),
    meta: { title: 'پروندهٔ قرارداد | Farzam Next ERP', shellTitle: 'پروندهٔ قرارداد', requiresAuth: true }
  },
  {
    path: '/app/items',
    name: 'items',
    component: () => import('../pages/items.vue'),
    meta: { title: 'کالاها و خدمات | Farzam Next ERP', shellTitle: 'کالاها و خدمات', requiresAuth: true }
  },
  {
    path: '/app/items/:id',
    name: 'item-record',
    component: () => import('../pages/item-record.vue'),
    meta: { title: 'پروندهٔ کالا یا خدمت | Farzam Next ERP', shellTitle: 'پروندهٔ کالا یا خدمت', requiresAuth: true }
  },
  {
    path: '/app/purchasing',
    name: 'purchasing',
    component: () => import('../pages/purchasing.vue'),
    meta: { title: 'خریدها | Farzam Next ERP', shellTitle: 'خریدها', requiresAuth: true }
  },
  {
    path: '/app/purchasing/orders',
    redirect: '/app/purchasing'
  },
  {
    path: '/app/purchasing/orders/:id',
    redirect: '/app/purchasing'
  },
  {
    path: '/app/purchasing/receipts',
    redirect: '/app/purchasing'
  },
  {
    path: '/app/purchasing/receipts/:id',
    redirect: '/app/purchasing'
  },
  {
    path: '/app/purchasing/invoices',
    redirect: '/app/purchasing'
  },
  {
    path: '/app/purchasing/invoices/:id',
    redirect: to => ({ name: 'purchase-record', params: { id: String(to.params.id) } })
  },
  {
    path: '/app/purchasing/:id',
    name: 'purchase-record',
    component: () => import('../pages/purchase-document.vue'),
    meta: { title: 'خرید | Farzam Next ERP', shellTitle: 'خرید', requiresAuth: true }
  },
  {
    path: '/app/inventory',
    name: 'inventory',
    component: () => import('../pages/inventory.vue'),
    meta: { title: 'انبار و موجودی | Farzam Next ERP', shellTitle: 'انبار و موجودی', requiresAuth: true }
  },
  {
    path: '/app/inventory/items/:id',
    name: 'inventory-item-record',
    component: () => import('../pages/inventory-item-record.vue'),
    meta: { title: 'موجودی کالا | Farzam Next ERP', shellTitle: 'موجودی کالا', requiresAuth: true }
  },
  {
    path: '/app/inventory/operations/:kind/:id',
    name: 'inventory-operation',
    component: () => import('../pages/inventory-operation.vue'),
    meta: { title: 'عملیات انبار | Farzam Next ERP', shellTitle: 'عملیات انبار', requiresAuth: true }
  },
  {
    path: '/app/sales',
    name: 'sales',
    component: () => import('../pages/sales.vue'),
    meta: { title: 'فروش‌ها | Farzam Next ERP', shellTitle: 'فروش‌ها', requiresAuth: true }
  },
  {
    path: '/app/sales/:id',
    name: 'sales-record',
    component: () => import('../pages/sales-document.vue'),
    meta: { title: 'فروش | Farzam Next ERP', shellTitle: 'فروش', requiresAuth: true }
  },
  {
    path: '/app/treasury',
    name: 'treasury',
    component: () => import('../pages/treasury.vue'),
    meta: { title: 'خزانه‌داری | Farzam Next ERP', shellTitle: 'خزانه‌داری', requiresAuth: true }
  },
  {
    path: '/app/treasury/accounts/:id',
    name: 'treasury-account',
    component: () => import('../pages/treasury-account.vue'),
    meta: { title: 'پرونده حساب | Farzam Next ERP', shellTitle: 'پرونده حساب', requiresAuth: true }
  },
  {
    path: '/app/treasury/payments/:id',
    name: 'treasury-payment',
    component: () => import('../pages/treasury-payment.vue'),
    meta: { title: 'سند خزانه‌داری | Farzam Next ERP', shellTitle: 'سند خزانه‌داری', requiresAuth: true }
  },
  {
    path: '/app/accounting',
    name: 'accounting',
    component: () => import('../pages/accounting.vue'),
    meta: { title: 'حسابداری | Farzam Next ERP', shellTitle: 'حسابداری', requiresAuth: true }
  },
  {
    path: '/app/accounting/vouchers/:type/:id',
    name: 'accounting-voucher',
    component: () => import('../pages/accounting-voucher.vue'),
    meta: { title: 'سند حسابداری | Farzam Next ERP', shellTitle: 'سند حسابداری', requiresAuth: true }
  },
  {
    path: '/app/hr',
    name: 'hr',
    component: () => import('../pages/hr.vue'),
    meta: { title: 'پرسنل و حقوق | Farzam Next ERP', shellTitle: 'پرسنل و حقوق', requiresAuth: true }
  },
  {
    path: '/app/hr/employees/:id',
    name: 'hr-employee-record',
    component: () => import('../pages/hr-employee-record.vue'),
    meta: { title: 'پروندهٔ کارمند | Farzam Next ERP', shellTitle: 'پروندهٔ کارمند', requiresAuth: true }
  },
  {
    path: '/app/reports',
    name: 'reports',
    component: () => import('../pages/reports.vue'),
    meta: { title: 'مرکز گزارش‌ها | Farzam Next ERP', shellTitle: 'مرکز گزارش‌ها', requiresAuth: true }
  },
  {
    path: '/app/settings',
    name: 'settings',
    component: () => import('../pages/settings.vue'),
    meta: { title: 'مرکز تنظیمات | Farzam Next ERP', shellTitle: 'تنظیمات', requiresAuth: true }
  },
  {
    path: '/app/settings/:section',
    name: 'settings-section',
    component: () => import('../pages/settings.vue'),
    meta: { title: 'تنظیمات | Farzam Next ERP', shellTitle: 'تنظیمات', requiresAuth: true }
  }
]
