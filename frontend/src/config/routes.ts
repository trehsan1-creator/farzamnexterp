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
  }
]
