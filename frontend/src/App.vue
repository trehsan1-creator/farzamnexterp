<script setup lang="ts">
import { fa_ir } from '@nuxt/ui/locale'
import { ref, watch } from 'vue'
import { useFarzamTheme } from './composables/useFarzamTheme'
import { useHead } from '@unhead/vue'
import { useMobileViewport } from './composables/useMobileViewport'

useMobileViewport()

const { isDark } = useFarzamTheme()
const browserColor = ref('')
watch(isDark, () => {
  browserColor.value = getComputedStyle(document.documentElement).getPropertyValue('--fz-nav-bg').trim()
}, { immediate: true, flush: 'post' })

useHead({
  meta: [{ name: 'theme-color', content: browserColor }]
})
</script>

<template>
  <UApp :locale="fa_ir">
    <RouterView />
  </UApp>
</template>
