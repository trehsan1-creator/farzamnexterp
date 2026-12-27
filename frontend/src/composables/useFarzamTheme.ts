import { createSharedComposable, useColorMode } from '@vueuse/core'
import { computed, nextTick } from 'vue'

type Theme = 'light' | 'dark'

export const useFarzamTheme = createSharedComposable(() => {
  const colorMode = useColorMode({
    initialValue: 'light',
    storageKey: 'farzam-playground-theme',
    disableTransition: false
  })
  const isDark = computed(() => colorMode.value === 'dark')
  let transition: ViewTransition | undefined
  let requested: Theme | undefined
  let fallbackTimer: number | undefined
  let revision = 0

  function setTheme(theme: Theme) {
    if (theme === (requested ?? colorMode.value)) return
    requested = theme
    const change = ++revision
    const root = document.documentElement
    transition?.skipTransition()
    transition = undefined
    window.clearTimeout(fallbackTimer)
    delete root.dataset.fzThemeMotion

    function apply() {
      if (change !== revision) return
      colorMode.value = theme
      requested = undefined
    }

    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || theme === colorMode.value) {
      apply()
      return
    }

    if (typeof document.startViewTransition === 'function') {
      root.dataset.fzThemeMotion = 'snapshot'
      transition = document.startViewTransition(async () => {
        apply()
        await nextTick()
      })
      // Skipping a snapshot can reject ready; its update callback remains guarded.
      void transition.ready.catch(() => {})
      const finish = () => {
        if (change !== revision) return
        transition = undefined
        delete root.dataset.fzThemeMotion
      }
      void transition.finished.then(finish, finish)
      return
    }

    root.dataset.fzThemeMotion = 'fallback'
    // Resolve the previous palette before VueUse updates the class.
    const duration = Number.parseFloat(getComputedStyle(root).getPropertyValue('--fz-motion-theme'))
    apply()
    fallbackTimer = window.setTimeout(() => { delete root.dataset.fzThemeMotion }, duration)
  }

  function toggleTheme() {
    setTheme((requested ?? colorMode.value) === 'dark' ? 'light' : 'dark')
  }

  return { isDark, setTheme, toggleTheme }
})
