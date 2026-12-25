import { computed, ref } from 'vue'
import { ACTIVE_NAV_ITEMS, filterNavByServerPermissions } from '../config/navigation'

/**
 * Shared persistent shell state.
 * The App Shell is mounted once for all protected routes, so navigation state
 * (visible modules and permission status) is resolved once per session user.
 */
const sessionPermissionKeys = ref<ReadonlySet<string>>(new Set())
const permissionsPending = ref(true)

const visibleNavItems = computed(() =>
  filterNavByServerPermissions(ACTIVE_NAV_ITEMS, sessionPermissionKeys.value)
)
const modules = computed(() => visibleNavItems.value.filter(item => item.permissionKey))

export function useFarzamShell() {
  return { visibleNavItems, modules, permissionsPending, sessionPermissionKeys }
}
