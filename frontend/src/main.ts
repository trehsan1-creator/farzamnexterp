import './assets/css/main.css'

import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { createHead } from '@unhead/vue/client'
import ui from '@nuxt/ui/vue-plugin'

import App from './App.vue'
import { routes } from './config/routes'
import { registerSessionExpiredRedirect, sessionRouteGuard } from './composables/useAuth'
import { saveListScroll } from './composables/useListMemory'

const router = createRouter({
  history: createWebHistory(),
  routes
})

registerSessionExpiredRedirect(() => {
  if (router.currentRoute.value.meta.requiresAuth) {
    router.replace({
      path: '/login',
      query: { reason: 'expired', redirect: router.currentRoute.value.fullPath }
    })
  }
})

router.beforeEach((_to, from) => {
  saveListScroll(from.name, document.querySelector<HTMLElement>('.fz-panel-scroll'))
})

router.beforeEach(sessionRouteGuard)

router.afterEach((to) => {
  if (typeof to.meta.title === 'string') {
    document.title = to.meta.title
  }
})

const head = createHead()
const app = createApp(App)

app.use(router)
app.use(head)
app.use(ui)

app.mount('#app')
