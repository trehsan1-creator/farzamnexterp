import { useColorMode } from '@vueuse/core'
import { computed } from 'vue'

/**
 * Shared color-mode composable so App.vue, theme toggle button, and auto-variant
 * brand assets stay synchronized across Playground and product pages.
 */
export function useFarzamTheme() {
  const colorMode = useColorMode({
    attribute: 'class',
    modes: {
      light: 'light',
      dark: 'dark'
    },
    initialValue: 'light',
    storageKey: 'farzam-playground-theme'
  })

  const isDark = computed(() => colorMode.value === 'dark')

  function toggleTheme() {
    colorMode.value = isDark.value ? 'light' : 'dark'
  }

  return {
    colorMode,
    isDark,
    toggleTheme
  }
}
