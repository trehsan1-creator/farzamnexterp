<script setup lang="ts">
import { fa_ir } from '@nuxt/ui/locale'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useFarzamTheme } from './composables/useFarzamTheme'
import { useHead } from '@unhead/vue'
import { useMobileViewport } from './composables/useMobileViewport'
import { readListScroll } from './composables/useListMemory'
import FarzamAppShell from './components/farzam/FarzamAppShell.vue'

useMobileViewport()

const router = useRouter()
const { isDark } = useFarzamTheme()
const browserColor = ref('')
watch(isDark, () => {
  browserColor.value = getComputedStyle(document.documentElement).getPropertyValue('--fz-nav-bg').trim()
}, { immediate: true, flush: 'post' })

useHead({
  meta: [{ name: 'theme-color', content: browserColor }]
})

const RECORD_PAGES = new Set(['customer-record', 'supplier-record', 'item-record'])

function pageKey(name: unknown, id: unknown, path: string): string {
  const routeName = typeof name === 'string' ? name : ''
  // Purchase create and edit share one instance so saving /new → /:id never remounts the unsaved form.
  if (routeName === 'purchase-record') return 'purchase-record'
  if (RECORD_PAGES.has(routeName)) return `${routeName}:${String(id ?? '')}`
  return `page:${routeName || path}`
}

function restorePageScroll(el: Element) {
  const scroller = el.querySelector('.fz-panel-scroll') ?? document.querySelector('.fz-panel-scroll')
  if (!(scroller instanceof HTMLElement)) return
  scroller.scrollTop = readListScroll(router.currentRoute.value.name) ?? 0
}

const currentKey = computed(() => pageKey(router.currentRoute.value.name, router.currentRoute.value.params.id, router.currentRoute.value.path))
</script>

<template>
  <UApp :locale="fa_ir">
    <RouterView v-slot="{ Component, route: currentRoute }">
      <Transition name="fz-fade" mode="out-in">
        <FarzamAppShell v-if="currentRoute.meta.requiresAuth" key="shell">
          <Transition name="fz-page" mode="out-in" @enter="restorePageScroll">
            <div :key="currentKey" class="fz-page-stage">
              <component :is="Component" />
            </div>
          </Transition>
        </FarzamAppShell>
        <div v-else :key="`public:${currentRoute.path}`" class="fz-page-stage">
          <component :is="Component" />
        </div>
      </Transition>
    </RouterView>
  </UApp>
</template>
