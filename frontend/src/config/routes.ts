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
    meta: { title: 'میز کار | Farzam Next ERP', requiresAuth: true }
  },
  {
    path: '/app/customers',
    name: 'customers',
    component: () => import('../pages/customers.vue'),
    meta: { title: 'مشتریان | Farzam Next ERP', requiresAuth: true }
  },
  {
    path: '/app/customers/:id',
    name: 'customer-record',
    component: () => import('../pages/customer-record.vue'),
    meta: { title: 'پروندهٔ مشتری | Farzam Next ERP', requiresAuth: true }
  },
  {
    path: '/app/suppliers',
    name: 'suppliers',
    component: () => import('../pages/suppliers.vue'),
    meta: { title: 'تأمین‌کنندگان | Farzam Next ERP', requiresAuth: true }
  },
  {
    path: '/app/suppliers/:id',
    name: 'supplier-record',
    component: () => import('../pages/supplier-record.vue'),
    meta: { title: 'پروندهٔ تأمین‌کننده | Farzam Next ERP', requiresAuth: true }
  },
  {
    path: '/app/items',
    name: 'items',
    component: () => import('../pages/items.vue'),
    meta: { title: 'کالاها و خدمات | Farzam Next ERP', requiresAuth: true }
  },
  {
    path: '/app/items/:id',
    name: 'item-record',
    component: () => import('../pages/item-record.vue'),
    meta: { title: 'پروندهٔ کالا یا خدمت | Farzam Next ERP', requiresAuth: true }
  }
]
