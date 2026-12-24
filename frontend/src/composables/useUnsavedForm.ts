import { computed, onScopeDispose, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useAuth } from './useAuth'

export function confirmDiscard() {
  return window.confirm('تغییرات ذخیره نشده‌اند. بدون ذخیره خارج می‌شوید؟')
}

export function useUnsavedForm(readForm: () => object, isOpen: () => boolean, isSaving: () => boolean) {
  const { user } = useAuth()
  const baseline = ref('')
  const dirty = computed(() => isOpen() && JSON.stringify(readForm()) !== baseline.value)
  const blocked = computed(() => isOpen() && (isSaving() || dirty.value))

  function canLeave() {
    return !blocked.value || (!isSaving() && confirmDiscard())
  }

  function beforeUnload(event: BeforeUnloadEvent) {
    event.preventDefault()
    event.returnValue = true
  }

  watch(blocked, value => {
    if (value) window.addEventListener('beforeunload', beforeUnload)
    else window.removeEventListener('beforeunload', beforeUnload)
  }, { flush: 'sync' })
  onScopeDispose(() => window.removeEventListener('beforeunload', beforeUnload))
  onBeforeRouteLeave(to => (to.name === 'login' && !user.value) || canLeave())
  onBeforeRouteUpdate(canLeave)

  return {
    dirty,
    canLeave,
    markClean: () => { baseline.value = JSON.stringify(readForm()) }
  }
}
