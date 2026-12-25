<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzListActions from '../components/farzam/FzListActions.vue'
import FzListControls from '../components/farzam/FzListControls.vue'
import FzViewToggle from '../components/farzam/FzViewToggle.vue'
import { useAuth } from '../composables/useAuth'
import { useListMemory } from '../composables/useListMemory'
import {
  deletePurchaseDocument, formatPurchaseAmount, hasPurchasePermission, listPurchaseInvoices, listPurchaseSuppliers,
  PURCHASE_PAGE_SIZE, PURCHASE_STATUSES, purchaseError, purchaseStatusColor, purchaseStatusLabel,
  type PurchaseListRow, type PurchaseStatusFilter, type PurchaseSupplierChoice
} from '../services/purchaseService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

const auth = useAuth()
const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })
const {
  search, supplier, status, page, rows, suppliers, rowPermissions, hasNext, hasLoaded
} = useListMemory('purchasing', () => ({
  search: ref(''),
  supplier: ref('all'),
  status: ref<PurchaseStatusFilter>('all'),
  page: ref(1),
  rows: ref<PurchaseListRow[]>([]),
  suppliers: ref<PurchaseSupplierChoice[]>([]),
  rowPermissions: ref<Record<string, { write: boolean, delete: boolean }>>({}),
  hasNext: ref(false),
  hasLoaded: ref(false)
}))
const searchTerm = refDebounced(search, 300)
const refresh = ref(0)
const loading = ref(true)
const listError = ref('')
const listNotice = ref('')
const createAllowed = ref(false)
const writeAllowed = ref(false)
const deleteAllowed = ref(false)
const deleteOpen = ref(false)
const deleteTarget = ref<PurchaseListRow>()
const deleteBusy = ref(false)
const deleteError = ref('')

const filterCount = computed(() => [supplier.value, status.value].filter(value => value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || supplier.value !== 'all' || status.value !== 'all')
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const supplierOptions = computed(() => [
  { value: 'all', label: 'همه' },
  ...suppliers.value.map(row => ({ value: row.name, label: row.supplier_name }))
])
const statusOptions = PURCHASE_STATUSES.map(row => ({ value: row.value, label: row.label }))
const columns = [
  { accessorKey: 'name', header: 'شناسهٔ خرید' },
  { accessorKey: 'supplier_name', header: 'تأمین‌کننده' },
  { accessorKey: 'posting_date', header: 'تاریخ خرید' },
  { accessorKey: 'grand_total', header: 'جمع نهایی' },
  { accessorKey: 'status', header: 'وضعیت' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * PURCHASE_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const recordTo = (row: PurchaseListRow) => ({ name: 'purchase-record', params: { id: row.name } })
const editTo = (row: PurchaseListRow) => ({ name: 'purchase-record', params: { id: row.name }, query: { edit: '1' } })
const viewLabel = (row: PurchaseListRow) => `مشاهده خرید ${row.name}`
const editLabel = (row: PurchaseListRow) => `ویرایش خرید ${row.name}`
const deleteLabel = (row: PurchaseListRow) => `حذف خرید ${row.name}`
const canEditRow = (row: PurchaseListRow) => row.docstatus === 0 && rowPermissions.value[row.name]?.write === true
const canDeleteRow = (row: PurchaseListRow) => row.docstatus === 0 && rowPermissions.value[row.name]?.delete === true

async function loadRowPermissions(list: PurchaseListRow[], isCurrent: () => boolean) {
  const drafts = list.filter(row => row.docstatus === 0)
  if (!drafts.length) {
    if (isCurrent()) rowPermissions.value = {}
    return
  }
  const entries = await Promise.all(drafts.map(async row => {
    const [write, remove] = await Promise.all([
      hasPurchasePermission('write', row.name).catch(() => false),
      hasPurchasePermission('delete', row.name).catch(() => false)
    ])
    return [row.name, { write, delete: remove }] as const
  }))
  if (isCurrent()) rowPermissions.value = Object.fromEntries(entries)
}

watch([searchTerm, supplier, status], () => { page.value = 1; listNotice.value = '' })
watch([auth.user, refresh], async ([user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  if (!user) return
  const [create, write, remove, choices] = await Promise.all([
    hasPurchasePermission('create').catch(() => false),
    hasPurchasePermission('write').catch(() => false),
    hasPurchasePermission('delete').catch(() => false),
    listPurchaseSuppliers().catch(() => [] as PurchaseSupplierChoice[])
  ])
  if (!current) return
  createAllowed.value = create
  writeAllowed.value = write
  deleteAllowed.value = remove
  suppliers.value = choices
}, { immediate: true })

watch([searchTerm, supplier, status, page, auth.user, refresh], async ([query, selectedSupplier, selectedStatus, currentPage, user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  loading.value = true
  if (!user) { loading.value = false; return }
  try {
    const result = await listPurchaseInvoices({
      search: query, supplier: selectedSupplier, status: selectedStatus, page: currentPage
    })
    if (!current) return
    if (!result.rows.length && currentPage > 1) {
      page.value--
      return
    }
    rows.value = result.rows
    hasNext.value = result.hasNext
    void loadRowPermissions(result.rows, () => current)
  } catch (error) {
    if (current) listError.value = purchaseError(error, 'خریدها بارگیری نشد.')
  } finally {
    if (current) {
      loading.value = false
      hasLoaded.value = true
    }
  }
}, { immediate: true })

function resetFilters() {
  search.value = ''
  resetAdvancedFilters()
}
function resetAdvancedFilters() {
  supplier.value = 'all'
  status.value = 'all'
}
function openDelete(row: PurchaseListRow) {
  deleteTarget.value = row
  deleteError.value = ''
  deleteOpen.value = true
}
async function confirmDelete() {
  if (!deleteTarget.value || deleteBusy.value) return
  deleteBusy.value = true
  deleteError.value = ''
  const target = deleteTarget.value
  try {
    await deletePurchaseDocument(target)
    deleteOpen.value = false
    listNotice.value = `خرید «${target.name}» حذف شد.`
    refresh.value++
  } catch (error) {
    deleteError.value = purchaseError(error, 'حذف خرید انجام نشد.')
  } finally {
    deleteBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-4" data-testid="purchasing-page">
      <header class="fz-heading fz-reveal flex flex-wrap items-end justify-between gap-3">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">خریدها</h2>
        <UButton v-if="createAllowed" :to="{ name: 'purchase-record', params: { id: 'new' } }" icon="i-lucide-plus" class="fz-touch-target">
          خرید جدید
        </UButton>
      </header>

      <UCard class="fz-reveal" style="--fz-reveal-order: 1" :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
        <template #header>
          <FzListControls :count="filterCount" @reset="resetAdvancedFilters">
            <template #search>
              <UFormField label="جستجوی خرید" class="min-w-0">
                <UInput v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                  placeholder="شناسهٔ خرید، نام تأمین‌کننده یا شماره فاکتور" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
            </template>
            <template #filters="{ portal }">
              <UFormField label="تأمین‌کننده" class="min-w-0">
                <USelect v-model="supplier" :items="supplierOptions" :portal="portal" :ui="{ content: 'z-60' }"
                  class="fz-touch-target w-full lg:min-w-48" />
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
          <p v-if="listNotice" role="status" class="px-3 pt-3 text-sm text-success sm:px-4">{{ listNotice }}</p>
          <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
            <span class="text-sm text-muted">در حال بارگیری خریدها…</span>
            <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
          </div>
          <div v-else-if="listError" class="space-y-3 p-4">
            <UAlert role="alert" title="خطا در بارگیری خریدها" :description="listError" color="error" variant="subtle" />
            <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
          </div>
          <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
            <p role="status" class="font-medium text-highlighted">{{ hasFilters ? 'خریدی مطابق جستجو پیدا نشد.' : 'هنوز خرید قابل‌مشاهده‌ای وجود ندارد.' }}</p>
            <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
          </div>
          <template v-else>
            <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="purchasing-records-table"
              :ui="{ base: 'w-full min-w-[58rem] table-fixed', th: 'px-4 py-3 text-sm first:w-52 last:w-44', td: 'px-4 py-3 text-sm' }">
              <template #name-cell="{ row }">
                <UButton :to="recordTo(row.original)" variant="link" color="primary" class="fz-touch-target max-w-full px-0 text-start text-sm font-semibold">
                  <bdi dir="ltr" class="wrap-anywhere">{{ row.original.name }}</bdi>
                </UButton>
              </template>
              <template #supplier_name-cell="{ row }"><span class="wrap-anywhere">{{ row.original.supplier_name || row.original.supplier }}</span></template>
              <template #posting_date-cell="{ row }">{{ row.original.posting_date ? formatJalaliDate(row.original.posting_date) : '—' }}</template>
              <template #grand_total-cell="{ row }"><span class="tabular-nums">{{ formatPurchaseAmount(row.original.grand_total, row.original.currency) }}</span></template>
              <template #status-cell="{ row }">
                <UBadge :color="purchaseStatusColor(row.original.status)" variant="subtle">{{ purchaseStatusLabel(row.original.status) }}</UBadge>
              </template>
              <template #actions-cell="{ row }">
                <FzListActions :view-to="recordTo(row.original)" :edit-to="editTo(row.original)"
                  :can-edit="writeAllowed" :can-delete="deleteAllowed"
                  :edit-disabled="!canEditRow(row.original)" :delete-disabled="!canDeleteRow(row.original)"
                  edit-hint="فقط پیش‌نویس خرید قابل ویرایش است" delete-hint="فقط پیش‌نویس خرید قابل حذف است"
                  :view-label="viewLabel(row.original)" :edit-label="editLabel(row.original)" :delete-label="deleteLabel(row.original)"
                  @delete="openDelete(row.original)" />
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="purchasing-records-cards" role="list" aria-label="خریدها">
              <article v-for="row in rows" :key="row.name" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 space-y-0.5">
                    <RouterLink :to="recordTo(row)" class="text-sm font-semibold text-highlighted hover:underline">
                      <bdi dir="ltr" class="wrap-anywhere">{{ row.name }}</bdi>
                    </RouterLink>
                    <p class="text-xs text-muted wrap-anywhere">{{ row.supplier_name || row.supplier }}</p>
                  </div>
                  <UBadge :color="purchaseStatusColor(row.status)" variant="subtle" class="shrink-0">{{ purchaseStatusLabel(row.status) }}</UBadge>
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs text-muted">
                  <span>تاریخ خرید: {{ row.posting_date ? formatJalaliDate(row.posting_date) : '—' }}</span>
                  <strong class="text-end text-sm text-default tabular-nums">{{ formatPurchaseAmount(row.grand_total, row.currency) }}</strong>
                </div>
                <div class="mt-auto flex justify-end border-t border-default pt-1.5">
                  <FzListActions :view-to="recordTo(row)" :edit-to="editTo(row)"
                    :can-edit="writeAllowed" :can-delete="deleteAllowed"
                    :edit-disabled="!canEditRow(row)" :delete-disabled="!canDeleteRow(row)"
                    edit-hint="فقط پیش‌نویس خرید قابل ویرایش است" delete-hint="فقط پیش‌نویس خرید قابل حذف است"
                    :view-label="viewLabel(row)" :edit-label="editLabel(row)" :delete-label="deleteLabel(row)"
                    @delete="openDelete(row)" />
                </div>
              </article>
            </div>
            </div>
          </template>
        </div>

        <template v-if="rows.length" #footer>
          <nav aria-label="صفحه‌بندی خریدها" class="flex flex-wrap items-center justify-between gap-2">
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
    <FzConfirmDialog v-model:open="deleteOpen" title="حذف خرید"
      :description="`فقط پیش‌نویس «${deleteTarget?.name ?? ''}» حذف می‌شود. اگر سند مرتبطی وجود داشته باشد، ERPNext حذف را متوقف می‌کند.`"
      confirm-label="حذف پیش‌نویس" :loading="deleteBusy" :error="deleteError" error-title="خطا در حذف خرید" @confirm="confirmDelete" />
</template>
