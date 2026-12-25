<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzListControls from '../farzam/FzListControls.vue'
import FzViewToggle from '../farzam/FzViewToggle.vue'
import {
  inventoryError, listStockItemChoices, listStockMovements, loadStockFilterOptions, MOVEMENT_PAGE_SIZE,
  type MovementTypeFilter, type StockMovementRow
} from '../../services/inventoryService'
import { uomLabel } from '../../services/itemService'
import { formatJalaliDate, formatLocalizedNumber, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ company?: string; initialItem?: string; initialWarehouse?: string }>(), {
  company: '', initialItem: '', initialWarehouse: ''
})

const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })

const search = ref('')
const searchTerm = refDebounced(search, 300)
const item = ref(props.initialItem || 'all')
const warehouse = ref(props.initialWarehouse || 'all')
const type = ref<MovementTypeFilter>('all')
const dateFrom = ref('')
const dateTo = ref('')
const page = ref(1)
const loading = ref(true)
const listError = ref('')
const rows = ref<StockMovementRow[]>([])
const hasNext = ref(false)
const items = ref<{ name: string; item_name: string }[]>([])
const warehouses = ref<string[]>([])
const refresh = ref(0)

watch([() => props.initialItem, () => props.initialWarehouse], ([nextItem, nextWarehouse]) => {
  if (nextItem && item.value !== nextItem) item.value = nextItem
  if (nextWarehouse && warehouse.value !== nextWarehouse) warehouse.value = nextWarehouse
})

const itemOptions = computed(() => [
  { value: 'all', label: 'همه کالاها' },
  ...items.value.map(row => ({ value: row.name, label: `${row.item_name} · ${row.name}` }))
])
const warehouseOptions = computed(() => [
  { value: 'all', label: 'همه انبارها' },
  ...warehouses.value.map(value => ({ value, label: value }))
])
const typeOptions: { value: MovementTypeFilter; label: string }[] = [
  { value: 'all', label: 'همه عملیات' }, { value: 'in', label: 'ورود' }, { value: 'out', label: 'خروج' },
  { value: 'purchase', label: 'خرید' }, { value: 'reconciliation', label: 'اصلاح موجودی' }, { value: 'transfer', label: 'انتقال' }
]
const dateError = computed(() => Boolean(dateFrom.value && dateTo.value && dateFrom.value > dateTo.value))
const filterCount = computed(() => [item.value, warehouse.value, type.value, dateFrom.value, dateTo.value]
  .filter(value => value && value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || filterCount.value > 0)
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const columns = [
  { accessorKey: 'postingDate', header: 'تاریخ و زمان' },
  { accessorKey: 'item_name', header: 'کالا' },
  { accessorKey: 'operationLabel', header: 'نوع عملیات' },
  { accessorKey: 'warehouse', header: 'انبار' },
  { accessorKey: 'displayQty', header: 'مقدار' },
  { accessorKey: 'qtyAfter', header: 'مانده پس از عملیات' },
  { accessorKey: 'voucherNo', header: 'سند مبنا' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * MOVEMENT_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const voucherTypeLabels: Record<string, string> = {
  'Purchase Invoice': 'فاکتور خرید', 'Stock Entry': 'سند انبار', 'Stock Reconciliation': 'اصلاح موجودی',
  'Sales Invoice': 'فاکتور فروش', 'Delivery Note': 'رسید تحویل'
}
const voucherTypeLabel = (value: string) => voucherTypeLabels[value] ?? value
const operationColor = (kind: StockMovementRow['operationKind']) => {
  if (kind === 'in' || kind === 'purchase') return 'success'
  if (kind === 'out') return 'error'
  if (kind === 'adjust') return 'warning'
  if (kind === 'transfer') return 'info'
  return 'neutral'
}
const dateTimeText = (row: StockMovementRow) => {
  if (!row.postingDatetime) return '—'
  const date = row.postingDatetime.slice(0, 10)
  const time = row.postingTime || row.postingDatetime.slice(11, 16)
  return time ? `${formatJalaliDate(date)} · ${toPersianDigits(time.slice(0, 5))}` : formatJalaliDate(date)
}
const qtyText = (row: StockMovementRow) => {
  const value = formatLocalizedNumber(Math.abs(row.displayQty)) ?? String(Math.abs(row.displayQty))
  const sign = row.displayQty > 0 ? '+' : row.displayQty < 0 ? '−' : ''
  return `${sign}${value} ${uomLabel(row.uom)}`
}
const qtyClass = (row: StockMovementRow) => row.displayQty > 0 ? 'text-success' : row.displayQty < 0 ? 'text-error' : 'text-muted'
const balanceText = (row: StockMovementRow) => `${formatLocalizedNumber(row.qtyAfter) ?? row.qtyAfter} ${uomLabel(row.uom)}`
const sourceLabel = (row: StockMovementRow) => `مشاهده سند ${row.voucherNo}`

watch([() => props.company, refresh], async () => {
  const [itemChoices, filterOptions] = await Promise.all([
    listStockItemChoices().catch(() => []),
    loadStockFilterOptions(props.company).catch(() => ({ groups: [], warehouses: [] }))
  ])
  items.value = itemChoices
  warehouses.value = filterOptions.warehouses
}, { immediate: true })

watch([searchTerm, item, warehouse, type, dateFrom, dateTo], () => { page.value = 1 })
watch([searchTerm, item, warehouse, type, dateFrom, dateTo, page, refresh, () => props.company], async ([query, selectedItem, selectedWarehouse, selectedType, from, to, currentPage], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  if (dateError.value) {
    rows.value = []
    hasNext.value = false
    loading.value = false
    listError.value = 'تاریخ شروع نباید بعد از تاریخ پایان باشد.'
    return
  }
  loading.value = true
  try {
    const data = await listStockMovements({
      company: props.company, search: query, item: selectedItem, warehouse: selectedWarehouse,
      type: selectedType, dateFrom: from, dateTo: to, page: currentPage
    })
    if (!current) return
    if (!data.rows.length && currentPage > 1) {
      page.value--
      return
    }
    rows.value = data.rows
    hasNext.value = data.hasNext
  } catch (error) {
    if (current) {
      listError.value = inventoryError(error, 'گردش کالا بارگیری نشد.')
      rows.value = []
      hasNext.value = false
    }
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

function resetFilters() {
  search.value = ''
  item.value = 'all'
  warehouse.value = 'all'
  type.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
}
</script>

<template>
  <div class="space-y-3" data-testid="inventory-movements-panel">
    <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
      <template #header>
        <FzListControls :count="filterCount" @reset="resetFilters">
          <template #search>
            <UFormField label="جستجوی گردش کالا" class="min-w-0">
              <UInput v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                placeholder="نام یا کد کالا، شماره سند" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
          </template>
          <template #filters="{ portal }">
            <UFormField label="کالا" class="min-w-0">
              <USelect v-model="item" :items="itemOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-48" />
            </UFormField>
            <UFormField label="انبار" class="min-w-0">
              <USelect v-model="warehouse" :items="warehouseOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-44" />
            </UFormField>
            <UFormField label="نوع عملیات" class="min-w-0">
              <USelect v-model="type" :items="typeOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-40" />
            </UFormField>
            <UFormField label="از تاریخ" class="min-w-0">
              <FzDateInput v-model="dateFrom" />
            </UFormField>
            <UFormField label="تا تاریخ" class="min-w-0">
              <FzDateInput v-model="dateTo" />
            </UFormField>
          </template>
          <template #tools><FzViewToggle v-model="view" /></template>
        </FzListControls>
      </template>

      <div :aria-busy="isUpdating">
        <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
          <span class="text-sm text-muted">در حال بارگیری گردش کالا…</span>
          <USkeleton v-for="line in 4" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-3 p-4">
          <UAlert role="alert" title="خطا در بارگیری گردش کالا" :description="listError" color="error" variant="subtle" />
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
          <p role="status" class="font-medium text-highlighted">
            {{ hasFilters ? 'گردشی مطابق جستجو یا فیلترها پیدا نشد.' : 'هنوز گردش کالایی ثبت نشده است.' }}
          </p>
          <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
        </div>
        <template v-else>
          <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="inventory-movements-table"
              :ui="{ base: 'w-full min-w-[76rem] table-fixed', th: 'px-4 py-3 text-sm first:w-40 last:w-20', td: 'px-4 py-3 text-sm whitespace-normal' }">
              <template #postingDate-cell="{ row }"><span class="tabular-nums">{{ dateTimeText(row.original) }}</span></template>
              <template #item_name-cell="{ row }">
                <RouterLink :to="{ name: 'inventory-item-record', params: { id: row.original.item_code } }"
                  class="text-sm font-medium text-highlighted hover:underline">
                  <span class="wrap-anywhere">{{ row.original.item_name }}</span>
                </RouterLink>
                <p class="text-xs text-muted"><bdi dir="ltr">{{ row.original.item_code }}</bdi></p>
              </template>
              <template #operationLabel-cell="{ row }">
                <UBadge :color="operationColor(row.original.operationKind)" variant="subtle">{{ row.original.operationLabel }}</UBadge>
              </template>
              <template #warehouse-cell="{ row }"><span class="wrap-anywhere">{{ row.original.warehouse }}</span></template>
              <template #displayQty-cell="{ row }">
                <span class="font-medium tabular-nums" :class="qtyClass(row.original)">{{ qtyText(row.original) }}</span>
              </template>
              <template #qtyAfter-cell="{ row }"><span class="tabular-nums">{{ balanceText(row.original) }}</span></template>
              <template #voucherNo-cell="{ row }">
                <div class="min-w-0">
                  <p class="text-xs text-muted">{{ voucherTypeLabel(row.original.voucherType) }}</p>
                  <RouterLink v-if="row.original.sourceRoute" :to="row.original.sourceRoute"
                    class="text-sm font-medium text-primary hover:underline" :aria-label="sourceLabel(row.original)">
                    <bdi dir="ltr" class="wrap-anywhere">{{ row.original.voucherNo }}</bdi>
                  </RouterLink>
                  <bdi v-else dir="ltr" class="wrap-anywhere text-sm">{{ row.original.voucherNo }}</bdi>
                </div>
              </template>
              <template #actions-cell="{ row }">
                <UTooltip v-if="row.original.sourceRoute" :text="sourceLabel(row.original)">
                  <UButton :to="row.original.sourceRoute" icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
                    class="min-h-11 min-w-11 justify-center" :aria-label="sourceLabel(row.original)" />
                </UTooltip>
                <span v-else class="text-muted">—</span>
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="inventory-movements-cards" role="list" aria-label="گردش کالا">
              <article v-for="row in rows" :key="row.name" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <RouterLink :to="{ name: 'inventory-item-record', params: { id: row.item_code } }"
                      class="text-sm font-semibold text-highlighted hover:underline">
                      <span class="wrap-anywhere">{{ row.item_name }}</span>
                    </RouterLink>
                    <p class="text-xs text-muted"><bdi dir="ltr">{{ row.item_code }}</bdi></p>
                  </div>
                  <UBadge :color="operationColor(row.operationKind)" variant="subtle" class="shrink-0">{{ row.operationLabel }}</UBadge>
                </div>
                <dl class="grid grid-cols-2 gap-2 text-xs">
                  <div><dt class="text-muted">تاریخ و زمان</dt><dd class="tabular-nums text-default">{{ dateTimeText(row) }}</dd></div>
                  <div><dt class="text-muted">انبار</dt><dd class="wrap-anywhere text-default">{{ row.warehouse }}</dd></div>
                  <div><dt class="text-muted">مقدار</dt><dd class="font-medium tabular-nums" :class="qtyClass(row)">{{ qtyText(row) }}</dd></div>
                  <div><dt class="text-muted">مانده پس از عملیات</dt><dd class="tabular-nums text-default">{{ balanceText(row) }}</dd></div>
                  <div class="col-span-full">
                    <dt class="text-muted">{{ voucherTypeLabel(row.voucherType) }}</dt>
                    <dd class="text-default"><bdi dir="ltr" class="wrap-anywhere">{{ row.voucherNo }}</bdi></dd>
                  </div>
                </dl>
                <div v-if="row.sourceRoute" class="mt-auto flex justify-end border-t border-default pt-1.5">
                  <UButton :to="row.sourceRoute" icon="i-lucide-eye" color="neutral" variant="outline" size="sm"
                    class="fz-touch-target" :aria-label="sourceLabel(row)">مشاهدهٔ سند</UButton>
                </div>
              </article>
            </div>
          </div>
        </template>
      </div>

      <template v-if="rows.length" #footer>
        <nav aria-label="صفحه‌بندی گردش کالا" class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-muted tabular-nums">ردیف {{ range }}</span>
          <div class="flex items-center gap-2">
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right"
              aria-label="صفحهٔ قبل" :disabled="page === 1" @click="page--" />
            <span class="fz-page" aria-current="page">{{ toPersianDigits(page) }}</span>
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left"
              aria-label="صفحهٔ بعد" :disabled="!hasNext" @click="page++" />
          </div>
        </nav>
      </template>
    </UCard>
  </div>
</template>
