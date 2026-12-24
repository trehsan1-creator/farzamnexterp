import { nextTick } from 'vue'
import type { FormErrorEvent } from '@nuxt/ui'

const focusableSelector = 'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])'

function resolveField(error: FormErrorEvent['errors'][number], activeForm: Element | null): HTMLElement | null {
  const candidate = (error.id ? document.getElementById(error.id) : null)
    ?? (error.name && activeForm ? activeForm.querySelector<HTMLElement>(`[name="${CSS.escape(error.name)}"]`) : null)
  if (!candidate) return null
  if (candidate.matches(focusableSelector)) return candidate
  return candidate.querySelector<HTMLElement>(focusableSelector)
}

export async function focusFormError(event: FormErrorEvent) {
  const activeForm = document.activeElement?.closest('form') ?? null
  // Nuxt UI emits the error before clearing its automatic disabled state.
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  await nextTick()
  const fields = event.errors
    .map(error => resolveField(error, activeForm))
    .filter((field): field is HTMLElement => Boolean(field?.getClientRects().length && !field.matches(':disabled')))
    .sort((a, b) => a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1)
  for (const field of fields) {
    field.focus({ preventScroll: true })
    if (document.activeElement === field) {
      const fieldGroup = field.closest('[data-slot="root"]') ?? field
      fieldGroup.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      return
    }
  }
}
