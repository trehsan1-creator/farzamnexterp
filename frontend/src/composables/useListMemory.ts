const listMemory = new Map<string, Record<string, unknown>>()
const scrollMemory = new Map<string, number>()

export const LIST_ROUTE_NAMES: ReadonlySet<string> = new Set(['customers', 'suppliers', 'items', 'purchasing', 'contracts'])

/**
 * Keeps list filters, pagination and loaded rows for the lifetime of the tab
 * so list <-> record navigation feels continuous. A full reload resets memory.
 */
export function useListMemory<T extends Record<string, unknown>>(key: string, create: () => T): T {
  const existing = listMemory.get(key) as T | undefined
  if (existing) return existing
  const created = create()
  listMemory.set(key, created)
  return created
}

export function saveListScroll(routeName: unknown, scroller: HTMLElement | null): void {
  if (typeof routeName !== 'string' || !LIST_ROUTE_NAMES.has(routeName) || !scroller) return
  scrollMemory.set(routeName, scroller.scrollTop)
}

export function readListScroll(routeName: unknown): number | undefined {
  if (typeof routeName !== 'string' || !LIST_ROUTE_NAMES.has(routeName)) return undefined
  return scrollMemory.get(routeName)
}
