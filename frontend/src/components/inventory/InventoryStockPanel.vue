<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzListControls from '../farzam/FzListControls.vue'
import FzViewToggle from '../farzam/FzViewToggle.vue'
import { formatRialAsToman, itemGroupLabel, safeItemImage, uomLabel } from '../../services/itemService'
import {
  inventoryError, listStockItems, loadStockFilterOptions, stockStatusColor, stockStatusLabel,
  type StockListResult, type StockListRow, type StockStatusFilter
} from '../../services/inventoryService'
import { formatLocalizedNumber, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ company?: string; initialWarehouse?: string }>(), {
  company: '', initialWarehouse: ''
})
const emit = defineEmits<{ openItem: [itemCode: string] }>()

const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })

const search = ref('')
const searchTerm = refDebounced(search, 300)
const group = ref('all')
const warehouse = ref(props.initialWarehouse || 'all')
const status = ref<StockStatusFilter>('all')
const page = ref(1)
const loading = ref(true)
const loaded = ref(false)
const listError = ref('')
const result = ref<StockListResult>({ rows: [], hasNext: false, summary: { itemCount: 0, outOfStockCount: 0, lowStockCount: 0 } })
const options = ref<{ groups: string[]; warehouses: string[] }>({ groups: [], warehouses: [] })
const refresh = ref(0)

watch(() => props.initialWarehouse, value => {
  const next = value || 'all'
  if (warehouse.value !== next) warehouse.value = next
})

const groupOptions = computed(() => [
  { value: 'all', label: 'همه گروه‌ها' },
  ...options.value.groups.map(value => ({ value, label: itemGroupLabel(value) }))
])
const warehouseOptions = computed(() => [
  { value: 'all', label: 'همه انبارها' },
  ...options.value.warehouses.map(value => ({ value, label: value }))
])
const statusOptions: { value: StockStatusFilter; label: string }[] = [
  { value: 'all', label: 'همه' }, { value: 'in', label: 'موجود' },
  { value: 'out', label: 'بدون موجودی' }, { value: 'low', label: 'کم‌موجودی' }
]
const filterCount = computed(() => [group.value, warehouse.value, status.value].filter(value => value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || filterCount.value > 0)
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const columns = [
  { accessorKey: 'item_name', header: 'کالا' },
  { accessorKey: 'item_group', header: 'گروه' },
  { accessorKey: 'quantity', header: 'موجودی' },
  { accessorKey: 'warehouses', header: 'انبار' },
  { accessorKey: 'status', header: 'وضعیت' },
  { accessorKey: 'bookValue', header: 'ارزش دفتری' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * 20 + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + result.value.rows.length - 1)}`
})
const summary = computed(() => result.value.summary)
const hasSummary = computed(() => loaded.value && !listError.value && summary.value.itemCount > 0)
const rowImage = (row: StockListRow) => safeItemImage(row.image)
const quantityText = (row: StockListRow) => {
  const formatted = formatLocalizedNumber(row.quantity) ?? String(row.quantity)
  return row.quantityByUom.length > 1
    ? row.quantityByUom.map(entry => `${formatLocalizedNumber(entry.qty) ?? entry.qty} ${uomLabel(entry.uom)}`).join(' · ')
    : `${formatted} ${uomLabel(row.stock_uom)}`
}
const warehouseText = (row: StockListRow) => {
  if (!row.warehouses.length) return '—'
  if (row.warehouses.length === 1) return row.warehouses[0]!.name
  return `${row.warehouses[0]!.name} +${toPersianDigits(row.warehouses.length - 1)}`
}
const lowHint = (row: StockListRow) => row.status === 'low' && row.lowStockLevel !== null
  ? `حد سفارش مجدد: ${formatLocalizedNumber(row.lowStockLevel)}${row.lowStockWarehouse ? ` در ${row.lowStockWarehouse}` : ''}`
  : ''
const recordRoute = (row: StockListRow) => ({ name: 'inventory-item-record', params: { id: row.item_code } })
const viewLabel = (row: StockListRow) => `مشاهده موجودی ${row.item_name}`

watch([searchTerm, group, warehouse, status], () => { page.value = 1 })
watch(refresh, async () => {
  options.value = await loadStockFilterOptions(props.company).catch(() => options.value)
}, { immediate: true })
watch(() => props.company, async company => {
  const loaded = await loadStockFilterOptions(company).catch(() => null)
  if (loaded) options.value = loaded
})
watch([searchTerm, group, warehouse, status, page, refresh, () => props.company], async ([query, selectedGroup, selectedWarehouse, selectedStatus, currentPage], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  loading.value = true
  try {
    const data = await listStockItems({
      company: props.company, search: query, group: selectedGroup, warehouse: selectedWarehouse,
      status: selectedStatus, page: currentPage
    })
    if (!current) return
    if (!data.rows.length && currentPage > 1) {
      page.value--
      return
    }
    result.value = data
    loaded.value = true
  } catch (error) {
    if (current) {
      listError.value = inventoryError(error, 'فهرست موجودی کالاها بارگیری نشد.')
      loaded.value = true
    }
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

function resetFilters() {
  search.value = ''
  group.value = 'all'
  warehouse.value = 'all'
  status.value = 'all'
}
</script>

<template>
  <div class="space-y-3" data-testid="inventory-stock-panel">
    <div v-if="hasSummary" class="grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="inventory-stock-summary">
      <div class="rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] px-3 py-2">
        <p class="text-xs text-muted">کالاهای انبارشونده</p>
        <p class="text-lg font-semibold tabular-nums text-highlighted">{{ toPersianDigits(summary.itemCount) }}</p>
      </div>
      <div class="rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] px-3 py-2">
        <p class="text-xs text-muted">بدون موجودی</p>
        <p class="text-lg font-semibold tabular-nums text-highlighted">{{ toPersianDigits(summary.outOfStockCount) }}</p>
      </div>
      <div class="rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] px-3 py-2">
        <p class="text-xs text-muted">کم‌موجودی (بر اساس حد سفارش مجدد ERPNext)</p>
        <p class="text-lg font-semibold tabular-nums text-highlighted">{{ toPersianDigits(summary.lowStockCount) }}</p>
      </div>
    </div>

    <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
      <template #header>
        <FzListControls :count="filterCount" @reset="resetFilters">
          <template #search>
            <UFormField label="جستجوی کالا" class="min-w-0">
              <UInput v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                placeholder="نام یا کد کالا" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
          </template>
          <template #filters="{ portal }">
            <UFormField label="گروه کالا" class="min-w-0">
              <USelect v-model="group" :items="groupOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-40" />
            </UFormField>
            <UFormField label="انبار" class="min-w-0">
              <USelect v-model="warehouse" :items="warehouseOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-48" />
            </UFormField>
            <UFormField label="وضعیت موجودی" class="min-w-0">
              <USelect v-model="status" :items="statusOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-36" />
            </UFormField>
          </template>
          <template #tools><FzViewToggle v-model="view" /></template>
        </FzListControls>
      </template>

      <div :aria-busy="isUpdating">
        <div v-if="loading && !result.rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
          <span class="text-sm text-muted">در حال بارگیری موجودی کالاها…</span>
          <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-3 p-4">
          <UAlert role="alert" title="خطا در بارگیری موجودی" :description="listError" color="error" variant="subtle" />
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <div v-else-if="!result.rows.length" class="space-y-3 p-5 text-sm">
          <p role="status" class="font-medium text-highlighted">
            {{ hasFilters ? 'کالایی مطابق جستجو یا فیلترها پیدا نشد.' : 'هنوز کالای انبارشونده‌ای قابل‌مشاهده وجود ندارد.' }}
          </p>
          <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
        </div>
        <template v-else>
          <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!result.rows.length }">
            <UTable v-if="view === 'table'" :data="result.rows" :columns="columns" data-testid="inventory-stock-table"
              :ui="{ base: 'w-full min-w-[64rem] table-fixed', th: 'px-4 py-3 text-sm first:w-64 last:w-24', td: 'px-4 py-3 text-sm whitespace-normal' }">
              <template #item_name-cell="{ row }">
                <div class="flex min-w-0 items-center gap-2.5">
                  <img v-if="rowImage(row.original)" :src="rowImage(row.original)!" :alt="row.original.item_name"
                    class="size-10 shrink-0 rounded-fz-control border border-default object-contain" />
                  <div class="min-w-0">
                    <UButton :to="recordRoute(row.original)" variant="link" color="primary"
                      class="fz-touch-target max-w-full px-0 text-start text-sm font-semibold">
                      <span class="wrap-anywhere">{{ row.original.item_name }}</span>
                    </UButton>
                    <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.original.item_code }}</bdi></p>
                  </div>
                </div>
              </template>
              <template #item_group-cell="{ row }"><span class="wrap-anywhere">{{ itemGroupLabel(row.original.item_group) }}</span></template>
              <template #quantity-cell="{ row }">
                <div class="space-y-0.5">
                  <p class="font-medium tabular-nums text-highlighted">{{ quantityText(row.original) }}</p>
                  <p v-if="lowHint(row.original)" class="text-xs text-warning">{{ lowHint(row.original) }}</p>
                </div>
              </template>
              <template #warehouses-cell="{ row }"><span class="wrap-anywhere">{{ warehouseText(row.original) }}</span></template>
              <template #status-cell="{ row }">
                <UBadge :color="stockStatusColor(row.original.status)" variant="subtle">{{ stockStatusLabel(row.original.status) }}</UBadge>
              </template>
              <template #bookValue-cell="{ row }">
                <span class="tabular-nums">{{ formatRialAsToman(row.original.bookValue) }}</span>
              </template>
              <template #actions-cell="{ row }">
                <UTooltip :text="viewLabel(row.original)">
                  <UButton :to="recordRoute(row.original)" icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
                    class="min-h-11 min-w-11 justify-center" :aria-label="viewLabel(row.original)" />
                </UTooltip>
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="inventory-stock-cards" role="list" aria-label="موجودی کالاها">
              <article v-for="row in result.rows" :key="row.item_code" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <img v-if="rowImage(row)" :src="rowImage(row)!" :alt="row.item_name"
                      class="size-10 shrink-0 rounded-fz-control border border-default object-contain" />
                    <div class="min-w-0">
                      <RouterLink :to="recordRoute(row)" class="text-sm font-semibold text-highlighted hover:underline">
                        <span class="wrap-anywhere">{{ row.item_name }}</span>
                      </RouterLink>
                      <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.item_code }}</bdi></p>
                    </div>
                  </div>
                  <UBadge :color="stockStatusColor(row.status)" variant="subtle" class="shrink-0">{{ stockStatusLabel(row.status) }}</UBadge>
                </div>
                <dl class="grid grid-cols-2 gap-2 text-xs">
                  <div><dt class="text-muted">موجودی</dt><dd class="font-medium tabular-nums text-default">{{ quantityText(row) }}</dd></div>
                  <div><dt class="text-muted">گروه</dt><dd class="text-default">{{ itemGroupLabel(row.item_group) }}</dd></div>
                  <div><dt class="text-muted">انبار</dt><dd class="wrap-anywhere text-default">{{ warehouseText(row) }}</dd></div>
                  <div><dt class="text-muted">ارزش دفتری</dt><dd class="tabular-nums text-default">{{ formatRialAsToman(row.bookValue) }}</dd></div>
                </dl>
                <p v-if="lowHint(row)" class="text-xs text-warning">{{ lowHint(row) }}</p>
                <div class="mt-auto flex justify-end border-t border-default pt-1.5">
                  <UButton :to="recordRoute(row)" icon="i-lucide-eye" color="neutral" variant="outline" size="sm"
                    class="fz-touch-target" :aria-label="viewLabel(row)">مشاهدهٔ موجودی</UButton>
                </div>
              </article>
            </div>
          </div>
        </template>
      </div>

      <template v-if="result.rows.length" #footer>
        <nav aria-label="صفحه‌بندی موجودی کالاها" class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-muted tabular-nums">ردیف {{ range }}</span>
          <div class="flex items-center gap-2">
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right"
              aria-label="صفحهٔ قبل" :disabled="page === 1" @click="page--" />
            <span class="fz-page" aria-current="page">{{ toPersianDigits(page) }}</span>
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left"
              aria-label="صفحهٔ بعد" :disabled="!result.hasNext" @click="page++" />
          </div>
        </nav>
      </template>
    </UCard>
  </div>
</template>
