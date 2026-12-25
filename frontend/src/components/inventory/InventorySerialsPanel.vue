<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzListControls from '../farzam/FzListControls.vue'
import FzViewToggle from '../farzam/FzViewToggle.vue'
import {
  getSerialDetail, inventoryError, listSerialItemChoices, listSerials, loadStockFilterOptions,
  movementSourceRoute, type SerialDetail, type SerialListRow, type SerialStatusFilter
} from '../../services/inventoryService'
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
const status = ref<SerialStatusFilter>('all')
const page = ref(1)
const loading = ref(true)
const listError = ref('')
const rows = ref<SerialListRow[]>([])
const hasNext = ref(false)
const items = ref<{ name: string; item_name: string }[]>([])
const warehouses = ref<string[]>([])
const refresh = ref(0)

const detailOpen = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const detail = ref<SerialDetail>()
const detailRefresh = ref(0)
const detailTarget = ref('')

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
const statusOptions: { value: SerialStatusFilter; label: string }[] = [
  { value: 'all', label: 'همه' }, { value: 'active', label: 'در انبار (فعال)' },
  { value: 'inactive', label: 'خارج از انبار' }, { value: 'delivered', label: 'تحویل‌شده' },
  { value: 'consumed', label: 'مصرف‌شده' }
]
const filterCount = computed(() => [item.value, warehouse.value, status.value].filter(value => value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || filterCount.value > 0)
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const columns = [
  { accessorKey: 'serial_no', header: 'سریال / IMEI' },
  { accessorKey: 'item_name', header: 'کالا' },
  { accessorKey: 'stateLabel', header: 'وضعیت' },
  { accessorKey: 'warehouse', header: 'انبار' },
  { accessorKey: 'entryDate', header: 'تاریخ ورود' },
  { accessorKey: 'purchaseDocNo', header: 'سند خرید' },
  { accessorKey: 'supplierName', header: 'تأمین‌کننده' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * 20 + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const serialLabel = (row: SerialListRow) => row.serial_no || row.name
const itemRoute = (row: Pick<SerialListRow, 'item_code'>) => ({ name: 'inventory-item-record', params: { id: row.item_code } })
const detailLabel = (row: SerialListRow) => `مشاهده سریال ${serialLabel(row)}`
const dateText = (value?: string | null) => value ? formatJalaliDate(value) : '—'
const dateTimeText = (value: string) => {
  if (!value) return '—'
  const date = value.slice(0, 10)
  const time = value.slice(11, 16)
  return time ? `${formatJalaliDate(date)} · ${toPersianDigits(time)}` : formatJalaliDate(date)
}

watch([() => props.company, refresh], async () => {
  const [itemChoices, filterOptions] = await Promise.all([
    listSerialItemChoices().catch(() => []),
    loadStockFilterOptions(props.company).catch(() => ({ groups: [], warehouses: [] }))
  ])
  items.value = itemChoices
  warehouses.value = filterOptions.warehouses
}, { immediate: true })

watch([searchTerm, item, warehouse, status], () => { page.value = 1 })
watch([searchTerm, item, warehouse, status, page, refresh, () => props.company], async ([query, selectedItem, selectedWarehouse, selectedStatus, currentPage], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  loading.value = true
  try {
    const data = await listSerials({
      company: props.company, search: query, item: selectedItem, warehouse: selectedWarehouse,
      status: selectedStatus, page: currentPage
    })
    if (!current) return
    if (!data.rows.length && currentPage > 1) {
      page.value--
      return
    }
    rows.value = data.rows
    hasNext.value = data.hasNext
  } catch (error) {
    if (current) listError.value = inventoryError(error, 'فهرست سریال‌ها بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

watch([detailOpen, detailRefresh], async ([open], _, onCleanup) => {
  if (!open) return
  const target = detailTarget.value
  if (!target) return
  let current = true
  onCleanup(() => { current = false })
  detailLoading.value = true
  detailError.value = ''
  detail.value = undefined
  try {
    const data = await getSerialDetail(target)
    if (current) detail.value = data
  } catch (error) {
    if (current) detailError.value = inventoryError(error, 'جزئیات سریال بارگیری نشد.')
  } finally {
    if (current) detailLoading.value = false
  }
})

function openDetail(row: SerialListRow) {
  detailTarget.value = serialLabel(row)
  detailRefresh.value = 0
  detailOpen.value = true
}
function resetFilters() {
  search.value = ''
  item.value = 'all'
  warehouse.value = 'all'
  status.value = 'all'
}
</script>

<template>
  <div class="space-y-3" data-testid="inventory-serials-panel">
    <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
      <template #header>
        <FzListControls :count="filterCount" @reset="resetFilters">
          <template #search>
            <UFormField label="جستجوی سریال یا IMEI" class="min-w-0">
              <UInput v-model="search" type="search" autocomplete="off" maxlength="140" icon="i-lucide-search"
                placeholder="شماره سریال، کد یا نام کالا، شماره سند خرید" class="w-full" :ui="{ base: 'min-h-11' }" />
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
            <UFormField label="وضعیت" class="min-w-0">
              <USelect v-model="status" :items="statusOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-40" />
            </UFormField>
          </template>
          <template #tools><FzViewToggle v-model="view" /></template>
        </FzListControls>
      </template>

      <div :aria-busy="isUpdating">
        <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
          <span class="text-sm text-muted">در حال بارگیری سریال‌ها…</span>
          <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-3 p-4">
          <UAlert role="alert" title="خطا در بارگیری سریال‌ها" :description="listError" color="error" variant="subtle" />
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
          <p role="status" class="font-medium text-highlighted">
            {{ hasFilters ? 'سریالی مطابق جستجو یا فیلترها پیدا نشد.' : 'هنوز شماره سریالی ثبت نشده است. سریال‌ها با خرید یا ورود کالای سریال‌دار ایجاد می‌شوند.' }}
          </p>
          <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
        </div>
        <template v-else>
          <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="inventory-serials-table"
              :ui="{ base: 'w-full min-w-[74rem] table-fixed', th: 'px-4 py-3 text-sm first:w-44 last:w-20', td: 'px-4 py-3 text-sm whitespace-normal' }">
              <template #serial_no-cell="{ row }">
                <UButton variant="link" color="primary" class="fz-touch-target max-w-full px-0 text-start text-sm font-semibold"
                  :aria-label="detailLabel(row.original)" @click="openDetail(row.original)">
                  <bdi dir="ltr" class="wrap-anywhere">{{ serialLabel(row.original) }}</bdi>
                </UButton>
              </template>
              <template #item_name-cell="{ row }">
                <RouterLink :to="itemRoute(row.original)" class="text-sm text-highlighted hover:underline">
                  <span class="wrap-anywhere">{{ row.original.item_name || row.original.item_code }}</span>
                </RouterLink>
                <p class="text-xs text-muted"><bdi dir="ltr">{{ row.original.item_code }}</bdi></p>
              </template>
              <template #stateLabel-cell="{ row }">
                <UBadge :color="row.original.stateColor" variant="subtle">{{ row.original.stateLabel }}</UBadge>
              </template>
              <template #warehouse-cell="{ row }"><span class="wrap-anywhere">{{ row.original.warehouse || '—' }}</span></template>
              <template #entryDate-cell="{ row }">{{ dateText(row.original.entryDate) }}</template>
              <template #purchaseDocNo-cell="{ row }">
                <bdi v-if="row.original.purchaseDocNo" dir="ltr" class="wrap-anywhere">{{ row.original.purchaseDocNo }}</bdi>
                <span v-else>—</span>
              </template>
              <template #supplierName-cell="{ row }"><span class="wrap-anywhere">{{ row.original.supplierName || row.original.supplier || '—' }}</span></template>
              <template #actions-cell="{ row }">
                <UTooltip :text="detailLabel(row.original)">
                  <UButton icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
                    class="min-h-11 min-w-11 justify-center" :aria-label="detailLabel(row.original)" @click="openDetail(row.original)" />
                </UTooltip>
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="inventory-serials-cards" role="list" aria-label="سریال‌ها">
              <article v-for="row in rows" :key="row.name" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <button type="button" class="text-start text-sm font-semibold text-highlighted hover:underline"
                      :aria-label="detailLabel(row)" @click="openDetail(row)">
                      <bdi dir="ltr" class="wrap-anywhere">{{ serialLabel(row) }}</bdi>
                    </button>
                    <p class="text-xs text-muted wrap-anywhere">{{ row.item_name || row.item_code }}</p>
                  </div>
                  <UBadge :color="row.stateColor" variant="subtle" class="shrink-0">{{ row.stateLabel }}</UBadge>
                </div>
                <dl class="grid grid-cols-2 gap-2 text-xs">
                  <div><dt class="text-muted">انبار</dt><dd class="wrap-anywhere text-default">{{ row.warehouse || '—' }}</dd></div>
                  <div><dt class="text-muted">تاریخ ورود</dt><dd class="text-default">{{ dateText(row.entryDate) }}</dd></div>
                  <div class="col-span-full"><dt class="text-muted">سند خرید</dt><dd class="wrap-anywhere text-default"><bdi dir="ltr">{{ row.purchaseDocNo || '—' }}</bdi></dd></div>
                  <div v-if="row.supplierName || row.supplier" class="col-span-full"><dt class="text-muted">تأمین‌کننده</dt><dd class="wrap-anywhere text-default">{{ row.supplierName || row.supplier }}</dd></div>
                  <div v-if="row.salesDocNo" class="col-span-full">
                    <dt class="text-muted">سند فروش</dt>
                    <dd class="wrap-anywhere text-default">
                      <RouterLink :to="{ name: 'sales-record', params: { id: row.salesDocNo } }" class="text-primary hover:underline">
                        <bdi dir="ltr">{{ row.salesDocNo }}</bdi>
                      </RouterLink>
                    </dd>
                  </div>
                  <div v-if="row.customer" class="col-span-full"><dt class="text-muted">مشتری</dt><dd class="wrap-anywhere text-default">{{ row.customer }}</dd></div>
                </dl>
                <div class="mt-auto flex justify-end border-t border-default pt-1.5">
                  <UButton icon="i-lucide-eye" color="neutral" variant="outline" size="sm" class="fz-touch-target"
                    :aria-label="detailLabel(row)" @click="openDetail(row)">جزئیات</UButton>
                </div>
              </article>
            </div>
          </div>
        </template>
      </div>

      <template v-if="rows.length" #footer>
        <nav aria-label="صفحه‌بندی سریال‌ها" class="flex flex-wrap items-center justify-between gap-2">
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

    <UModal v-model:open="detailOpen" title="جزئیات سریال / IMEI" :description="detailTarget"
      :ui="{ content: 'sm:max-w-2xl' }" data-testid="serial-detail-modal">
      <template #body>
        <div class="max-h-[70vh] space-y-4 overflow-y-auto pe-1">
          <div v-if="detailLoading" role="status" class="fz-skeleton-delayed space-y-2">
            <span class="text-sm text-muted">در حال بارگیری جزئیات سریال…</span>
            <USkeleton class="h-20 w-full rounded-fz-control" />
          </div>
          <div v-else-if="detailError" class="space-y-3">
            <UAlert role="alert" title="خطا در بارگیری سریال" :description="detailError" color="error" variant="subtle" />
            <UButton color="neutral" variant="outline" class="fz-touch-target" @click="detailRefresh++">تلاش دوباره</UButton>
          </div>
          <template v-else-if="detail">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge :color="detail.stateColor" variant="subtle">{{ detail.stateLabel }}</UBadge>
              <span class="text-sm text-muted">وضعیت ثبت‌شده در ERPNext: {{ detail.serial.status || '—' }}</span>
            </div>
            <dl class="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt class="text-xs text-muted">شماره سریال / IMEI</dt><dd class="font-medium text-highlighted"><bdi dir="ltr" class="wrap-anywhere">{{ detail.serial.serial_no || detail.serial.name }}</bdi></dd></div>
              <div><dt class="text-xs text-muted">کالا</dt><dd class="text-default"><span class="wrap-anywhere">{{ detail.serial.item_name || detail.serial.item_code }}</span> <bdi dir="ltr" class="text-xs text-muted">({{ detail.serial.item_code }})</bdi></dd></div>
              <div><dt class="text-xs text-muted">انبار فعلی</dt><dd class="wrap-anywhere text-default">{{ detail.serial.warehouse || '—' }}</dd></div>
              <div><dt class="text-xs text-muted">تاریخ ورود</dt><dd class="text-default">{{ dateText(detail.entryDate) }}</dd></div>
              <div><dt class="text-xs text-muted">سند خرید مرتبط</dt><dd class="text-default"><bdi dir="ltr" class="wrap-anywhere">{{ detail.purchaseDocNo || '—' }}</bdi></dd></div>
              <div><dt class="text-xs text-muted">تأمین‌کننده</dt><dd class="wrap-anywhere text-default">{{ detail.supplierName || detail.supplier || '—' }}</dd></div>
              <div v-if="detail.salesDocNo">
                <dt class="text-xs text-muted">سند فروش مرتبط</dt>
                <dd class="text-default">
                  <RouterLink :to="{ name: 'sales-record', params: { id: detail.salesDocNo } }"
                    class="font-medium text-primary hover:underline" @click="detailOpen = false">
                    <bdi dir="ltr" class="wrap-anywhere">{{ detail.salesDocNo }}</bdi>
                  </RouterLink>
                </dd>
              </div>
              <div v-if="detail.serial.customer">
                <dt class="text-xs text-muted">مشتری</dt>
                <dd class="wrap-anywhere text-default">
                  <RouterLink :to="{ name: 'customer-record', params: { id: detail.serial.customer } }"
                    class="font-medium text-primary hover:underline" @click="detailOpen = false">
                    {{ detail.serial.customer }}
                  </RouterLink>
                </dd>
              </div>
            </dl>
            <div class="space-y-2">
              <h4 class="text-sm font-semibold text-highlighted">تاریخچهٔ گردش</h4>
              <p v-if="!detail.movements.length" class="text-sm text-muted">هنوز گردش ثبت‌شده‌ای برای این سریال وجود ندارد.</p>
              <ol v-else class="space-y-2">
                <li v-for="(entry, index) in detail.movements" :key="`${entry.voucherNo}-${entry.postingDatetime}-${index}`"
                  class="rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-2.5 text-sm">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-medium" :class="entry.qty > 0 ? 'text-success' : 'text-error'">
                      {{ entry.qty > 0 ? 'ورود' : 'خروج' }} {{ formatLocalizedNumber(Math.abs(entry.qty)) ?? Math.abs(entry.qty) }}
                    </span>
                    <span class="text-xs text-muted">{{ dateTimeText(entry.postingDatetime) }}</span>
                  </div>
                  <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span>{{ entry.voucherType }}</span>
                    <span aria-hidden="true">·</span>
                    <RouterLink v-if="movementSourceRoute(entry.voucherType, entry.voucherNo)"
                      :to="movementSourceRoute(entry.voucherType, entry.voucherNo)!" class="font-medium text-primary hover:underline"
                      @click="detailOpen = false">
                      <bdi dir="ltr" class="wrap-anywhere">{{ entry.voucherNo }}</bdi>
                    </RouterLink>
                    <bdi v-else dir="ltr" class="wrap-anywhere">{{ entry.voucherNo }}</bdi>
                    <template v-if="entry.warehouse"><span aria-hidden="true">·</span><span class="wrap-anywhere">{{ entry.warehouse }}</span></template>
                  </div>
                </li>
              </ol>
            </div>
          </template>
        </div>
      </template>
    </UModal>
  </div>
</template>
