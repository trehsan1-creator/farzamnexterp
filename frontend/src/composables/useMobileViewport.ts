import { useEventListener, useResizeObserver } from '@vueuse/core'
import { onScopeDispose, type Ref } from 'vue'

export function useMobileNavSpace(nav: Ref<HTMLElement | null>) {
  const root = document.documentElement
  useResizeObserver(nav, ([entry]) => {
    if (!entry || entry.target !== nav.value) return
    const height = nav.value.getBoundingClientRect().height
    root.style.setProperty('--fz-measured-nav-height', `${height}px`)
    const inset = getComputedStyle(nav.value).getPropertyValue('--fz-mobile-inset')
    root.style.setProperty('--fz-dock-base-inset', inset)
  })
  onScopeDispose(() => {
    root.style.removeProperty('--fz-measured-nav-height')
    root.style.removeProperty('--fz-dock-base-inset')
  })
}

export function useMobileViewport() {
  const root = document.documentElement
  const viewport = window.visualViewport
  const mobile = window.matchMedia('(width < 64rem)')
  let frame = 0

  function update() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const active = document.activeElement
      const editing = active instanceof HTMLElement &&
        active.matches('textarea, [contenteditable="true"], input:not([readonly])') &&
        (!active.matches('input') || /^(text|search|email|password|tel|url|number)$/.test((active as HTMLInputElement).type))
      const keyboardOverlays = !!(mobile.matches && editing && viewport && viewport.scale === 1 &&
        root.clientHeight - viewport.height > 100)
      root.classList.toggle('fz-keyboard-overlay', keyboardOverlays)
      if (keyboardOverlays && viewport) {
        root.style.setProperty('--fz-visible-height', `${viewport.height}px`)
        root.style.setProperty('--fz-visible-top', `${viewport.offsetTop}px`)
      }
      if (!mobile.matches || !(active instanceof HTMLElement)) return

      const nav = active.closest('.fz-mobile-scroll') && document.querySelector<HTMLElement>('.fz-mobile-nav')
      const rect = active.getBoundingClientRect()
      const navTop = nav && getComputedStyle(nav).visibility === 'visible' ? nav.getBoundingClientRect().top : Infinity
      const visibleBottom = viewport ? viewport.offsetTop + viewport.height : root.clientHeight
      if (rect.height && (rect.bottom > Math.min(navTop, visibleBottom) || (keyboardOverlays && rect.top < (viewport?.offsetTop ?? 0)))) {
        active.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      }
    })
  }

  useEventListener(document, ['focusin', 'focusout'], update)
  useEventListener(window, 'resize', update)
  if (viewport) useEventListener(viewport, ['resize', 'scroll'], update)
  onScopeDispose(() => cancelAnimationFrame(frame))
}
