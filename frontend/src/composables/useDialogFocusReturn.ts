import { watch, type Ref } from 'vue'

// Dialogs opened through a model have no Nuxt UI trigger to restore.
export function useDialogFocusReturn(open: Ref<boolean>) {
  let trigger: HTMLElement | null = null
  watch(open, (value) => {
    if (value && document.activeElement instanceof HTMLElement) {
      trigger = document.activeElement.closest('[role="dialog"]') ? null : document.activeElement
    }
  }, { flush: 'sync' })

  return (event: Event) => {
    if (!trigger?.isConnected || !trigger.getClientRects().length) return
    event.preventDefault()
    trigger.focus({ preventScroll: true })
    trigger = null
  }
}
