<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzDateInput from '../components/farzam/FzDateInput.vue'
import FzListActions from '../components/farzam/FzListActions.vue'
import FzListControls from '../components/farzam/FzListControls.vue'
import FzViewToggle from '../components/farzam/FzViewToggle.vue'
import FzInvoicePreviewModal from '../components/sales/FzInvoicePreviewModal.vue'
import { useAuth } from '../composables/useAuth'
import { useListMemory } from '../composables/useListMemory'
import { downloadSignatureInvoicePdf } from '../services/signatureInvoiceService'
import {
  deleteSalesDocument, formatSalesAmount, hasSalesPermission, listSalesCustomers, listSalesInvoices,
  SALES_DOC_STATUSES, SALES_PAGE_SIZE, SALES_SETTLEMENT_STATUSES, salesDocStatusColor, salesDocStatusLabel,
  salesError, salesSettledAmount, salesSettlementInfo,
  type SalesCustomerChoice, type SalesDocStatusFilter, type SalesListRow, type SalesSettlementFilter
} from '../services/salesService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

const auth = useAuth()
const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })

const {
  search, customer, docStatus, settlement, dateFrom, dateTo, page, rows, customers, rowPermissions, hasNext, hasLoaded
} = useListMemory('sales', () => ({
  search: ref(''),
  customer: ref('all'),
  docStatus: ref<SalesDocStatusFilter>('all'),
  settlement: ref<SalesSettlementFilter>('all'),
  dateFrom: ref(''),
  dateTo: ref(''),
  page: ref(1),
  rows: ref<SalesListRow[]>([]),
  customers: ref<SalesCustomerChoice[]>([]),
  rowPermissions: ref<Record<string, { write: boolean; delete: boolean }>>({}),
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
const deleteTarget = ref<SalesListRow>()
const deleteBusy = ref(false)
const deleteError = ref('')
const previewOpen = ref(false)
const previewInvoice = ref('')
const pdfBusyFor = ref('')
const pdfError = ref('')

function openInvoicePreview(name: string) {
  previewInvoice.value = name
  previewOpen.value = true
}

async function downloadRowPdf(name: string) {
  if (pdfBusyFor.value) return
  pdfBusyFor.value = name
  pdfError.value = ''
  listNotice.value = ''
  try {
    const filename = await downloadSignatureInvoicePdf(name)
    listNotice.value = `فایل ${filename} دریافت شد.`
  } catch (error) {
    pdfError.value = error instanceof Error ? error.message : 'دریافت فایل PDF انجام نشد.'
  } finally {
    pdfBusyFor.value = ''
  }
}

const dateError = computed(() => Boolean(dateFrom.value && dateTo.value && dateFrom.value > dateTo.value))
const filterCount = computed(() => [customer.value, docStatus.value, settlement.value, dateFrom.value, dateTo.value]
  .filter(value => value && value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || filterCount.value > 0)
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const customerOptions = computed(() => [
  { value: 'all', label: 'همه' },
  ...customers.value.map(row => ({ value: row.name, label: row.customer_name }))
])
const docStatusOptions = SALES_DOC_STATUSES.map(row => ({ value: row.value, label: row.label }))
const settlementOptions = SALES_SETTLEMENT_STATUSES.map(row => ({ value: row.value, label: row.label }))
const columns = [
  { accessorKey: 'name', header: 'شماره فاکتور' },
  { accessorKey: 'customer_name', header: 'مشتری' },
  { accessorKey: 'posting_date', header: 'تاریخ فروش' },
  { accessorKey: 'grand_total', header: 'مبلغ نهایی' },
  { id: 'settled_amount', header: 'تسویه‌شده' },
  { accessorKey: 'outstanding_amount', header: 'مانده' },
  { id: 'doc_status', header: 'وضعیت سند' },
  { id: 'settlement', header: 'وضعیت تسویه' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * SALES_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const recordTo = (row: SalesListRow) => ({ name: 'sales-record', params: { id: row.name } })
const editTo = (row: SalesListRow) => ({ name: 'sales-record', params: { id: row.name }, query: { edit: '1' } })
const viewLabel = (row: SalesListRow) => `مشاهده فروش ${row.name}`
const editLabel = (row: SalesListRow) => `ویرایش فروش ${row.name}`
const deleteLabel = (row: SalesListRow) => `حذف فروش ${row.name}`
const canEditRow = (row: SalesListRow) => row.docstatus === 0 && rowPermissions.value[row.name]?.write === true
const canDeleteRow = (row: SalesListRow) => row.docstatus === 0 && rowPermissions.value[row.name]?.delete === true
const settledText = (row: SalesListRow) => {
  const settled = salesSettledAmount(row)
  return settled === null ? '—' : formatSalesAmount(settled, row.currency)
}
const outstandingText = (row: SalesListRow) => row.docstatus === 1 && !row.is_return
  ? formatSalesAmount(row.outstanding_amount, row.currency) : '—'

async function loadRowPermissions(list: SalesListRow[], isCurrent: () => boolean) {
  const drafts = list.filter(row => row.docstatus === 0)
  if (!drafts.length) {
    if (isCurrent()) rowPermissions.value = {}
    return
  }
  const entries = await Promise.all(drafts.map(async row => {
    const [write, remove] = await Promise.all([
      hasSalesPermission('write', row.name).catch(() => false),
      hasSalesPermission('delete', row.name).catch(() => false)
    ])
    return [row.name, { write, delete: remove }] as const
  }))
  if (isCurrent()) rowPermissions.value = Object.fromEntries(entries)
}

watch([searchTerm, customer, docStatus, settlement, dateFrom, dateTo], () => { page.value = 1; listNotice.value = '' })
watch([auth.user, refresh], async ([user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  if (!user) return
  const [create, write, remove, choices] = await Promise.all([
    hasSalesPermission('create').catch(() => false),
    hasSalesPermission('write').catch(() => false),
    hasSalesPermission('delete').catch(() => false),
    listSalesCustomers().catch(() => [] as SalesCustomerChoice[])
  ])
  if (!current) return
  createAllowed.value = create
  writeAllowed.value = write
  deleteAllowed.value = remove
  customers.value = choices
}, { immediate: true })

watch([searchTerm, customer, docStatus, settlement, dateFrom, dateTo, page, auth.user, refresh], async ([query, selectedCustomer, selectedDocStatus, selectedSettlement, from, to, currentPage, user], _, onCleanup) => {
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
  if (!user) { loading.value = false; return }
  try {
    const result = await listSalesInvoices({
      search: query, customer: selectedCustomer, docStatus: selectedDocStatus,
      settlement: selectedSettlement, dateFrom: from, dateTo: to, page: currentPage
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
    if (current) listError.value = salesError(error, 'فهرست فروش‌ها بارگیری نشد.')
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
  customer.value = 'all'
  docStatus.value = 'all'
  settlement.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
}
function openDelete(row: SalesListRow) {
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
    await deleteSalesDocument(target)
    deleteOpen.value = false
    listNotice.value = `فروش «${target.name}» حذف شد.`
    refresh.value++
  } catch (error) {
    deleteError.value = salesError(error, 'حذف فروش انجام نشد.')
  } finally {
    deleteBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-4" data-testid="sales-page">
    <header class="fz-heading fz-reveal flex flex-wrap items-end justify-between gap-3">
      <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">فروش‌ها</h2>
      <UButton v-if="createAllowed" :to="{ name: 'sales-record', params: { id: 'new' } }" icon="i-lucide-plus" class="fz-touch-target">
        فروش جدید
      </UButton>
    </header>

    <UCard class="fz-reveal" style="--fz-reveal-order: 1" :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
      <template #header>
        <FzListControls :count="filterCount" @reset="resetAdvancedFilters">
          <template #search>
            <UFormField label="جستجوی فروش" class="min-w-0">
              <UInput v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                placeholder="شماره فاکتور یا نام مشتری" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
          </template>
          <template #filters="{ portal }">
            <UFormField label="مشتری" class="min-w-0">
              <USelect v-model="customer" :items="customerOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-44" />
            </UFormField>
            <UFormField label="وضعیت سند" class="min-w-0">
              <USelect v-model="docStatus" :items="docStatusOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-36" />
            </UFormField>
            <UFormField label="وضعیت تسویه" class="min-w-0">
              <USelect v-model="settlement" :items="settlementOptions" :portal="portal" :ui="{ content: 'z-60' }"
                class="fz-touch-target w-full lg:min-w-36" />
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
        <p v-if="listNotice" role="status" class="px-3 pt-3 text-sm text-success sm:px-4">{{ listNotice }}</p>
        <div v-if="pdfError" class="px-3 pt-3 sm:px-4">
          <UAlert role="alert" color="error" variant="subtle" :description="pdfError" />
        </div>
        <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
          <span class="text-sm text-muted">در حال بارگیری فروش‌ها…</span>
          <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-3 p-4">
          <UAlert role="alert" title="خطا در بارگیری فروش‌ها" :description="listError" color="error" variant="subtle" />
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
          <p role="status" class="font-medium text-highlighted">
            {{ hasFilters ? 'فروشی مطابق جستجو یا فیلترها پیدا نشد.' : 'هنوز فاکتور فروش قابل‌مشاهده‌ای ثبت نشده است.' }}
          </p>
          <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
        </div>
        <template v-else>
          <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="sales-records-table"
              :ui="{ base: 'w-full min-w-0', th: 'px-2 py-2.5 text-xs font-semibold whitespace-nowrap xl:px-2.5 xl:text-sm', td: 'px-2 py-2.5 text-xs whitespace-nowrap xl:px-2.5 xl:text-sm' }">
              <template #name-cell="{ row }">
                <UButton :to="recordTo(row.original)" variant="link" color="primary" class="fz-touch-target max-w-full px-0 text-start text-xs font-semibold xl:text-sm">
                  <bdi dir="ltr" class="whitespace-nowrap">{{ row.original.name }}</bdi>
                </UButton>
              </template>
              <template #customer_name-cell="{ row }">
                <span class="block max-w-36 whitespace-normal wrap-anywhere"><bdi dir="auto">{{ row.original.customer_name || row.original.customer }}</bdi></span>
              </template>
              <template #posting_date-cell="{ row }">{{ row.original.posting_date ? formatJalaliDate(row.original.posting_date) : '—' }}</template>
              <template #grand_total-cell="{ row }"><span class="tabular-nums font-medium">{{ formatSalesAmount(row.original.grand_total, row.original.currency) }}</span></template>
              <template #settled_amount-cell="{ row }"><span class="tabular-nums">{{ settledText(row.original) }}</span></template>
              <template #outstanding_amount-cell="{ row }"><span class="tabular-nums">{{ outstandingText(row.original) }}</span></template>
              <template #doc_status-cell="{ row }">
                <UBadge :color="salesDocStatusColor(row.original)" variant="subtle">{{ salesDocStatusLabel(row.original) }}</UBadge>
              </template>
              <template #settlement-cell="{ row }">
                <UBadge v-if="salesSettlementInfo(row.original).key !== 'na'" :color="salesSettlementInfo(row.original).color" variant="subtle">
                  {{ salesSettlementInfo(row.original).label }}
                </UBadge>
                <span v-else class="text-muted">—</span>
              </template>
              <template #actions-cell="{ row }">
                <div class="flex items-center">
                  <UTooltip :text="`پیش‌نمایش و چاپ فاکتور ${row.original.name}`">
                    <UButton icon="i-lucide-file-text" variant="ghost" color="primary" size="xs"
                      class="min-h-9 min-w-9 justify-center" :aria-label="`پیش‌نمایش فاکتور ${row.original.name}`"
                      :data-testid="`sales-row-preview-${row.original.name}`"
                      @click="openInvoicePreview(row.original.name)" />
                  </UTooltip>
                  <UTooltip :text="`دریافت PDF فاکتور ${row.original.name}`">
                    <UButton icon="i-lucide-file-down" variant="ghost" color="neutral" size="xs"
                      class="min-h-9 min-w-9 justify-center" :aria-label="`دریافت PDF ${row.original.name}`"
                      :loading="pdfBusyFor === row.original.name" :disabled="Boolean(pdfBusyFor)"
                      @click="downloadRowPdf(row.original.name)" />
                  </UTooltip>
                  <FzListActions :view-to="recordTo(row.original)" :edit-to="editTo(row.original)"
                    :can-edit="writeAllowed" :can-delete="deleteAllowed"
                    :edit-disabled="!canEditRow(row.original)" :delete-disabled="!canDeleteRow(row.original)"
                    edit-hint="فقط پیش‌نویس فروش قابل ویرایش است" delete-hint="فقط پیش‌نویس فروش قابل حذف است"
                    :view-label="viewLabel(row.original)" :edit-label="editLabel(row.original)" :delete-label="deleteLabel(row.original)"
                    @delete="openDelete(row.original)" />
                </div>
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="sales-records-cards" role="list" aria-label="فروش‌ها">
              <article v-for="row in rows" :key="row.name" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 space-y-0.5">
                    <RouterLink :to="recordTo(row)" class="text-sm font-semibold text-highlighted hover:underline">
                      <bdi dir="ltr" class="wrap-anywhere">{{ row.name }}</bdi>
                    </RouterLink>
                    <p class="text-xs text-muted wrap-anywhere">{{ row.customer_name || row.customer }}</p>
                  </div>
                  <div class="flex shrink-0 flex-wrap justify-end gap-1">
                    <UBadge :color="salesDocStatusColor(row)" variant="subtle">{{ salesDocStatusLabel(row) }}</UBadge>
                    <UBadge v-if="salesSettlementInfo(row).key !== 'na'" :color="salesSettlementInfo(row).color" variant="subtle">
                      {{ salesSettlementInfo(row).label }}
                    </UBadge>
                  </div>
                </div>
                <dl class="grid grid-cols-2 gap-2 text-xs">
                  <div><dt class="text-muted">تاریخ فروش</dt><dd class="text-default">{{ row.posting_date ? formatJalaliDate(row.posting_date) : '—' }}</dd></div>
                  <div><dt class="text-muted">مبلغ نهایی</dt><dd class="font-medium tabular-nums text-default">{{ formatSalesAmount(row.grand_total, row.currency) }}</dd></div>
                  <div><dt class="text-muted">تسویه‌شده</dt><dd class="tabular-nums text-default">{{ settledText(row) }}</dd></div>
                  <div><dt class="text-muted">مانده</dt><dd class="tabular-nums text-default">{{ outstandingText(row) }}</dd></div>
                </dl>
                <div class="mt-auto flex items-center justify-end gap-0.5 border-t border-default pt-1.5">
                  <UTooltip :text="`پیش‌نمایش فاکتور ${row.name}`">
                    <UButton icon="i-lucide-file-text" variant="ghost" color="primary" size="sm"
                      class="min-h-11 min-w-11 justify-center" :aria-label="`پیش‌نمایش فاکتور ${row.name}`"
                      @click="openInvoicePreview(row.name)" />
                  </UTooltip>
                  <UTooltip :text="`دریافت PDF فاکتور ${row.name}`">
                    <UButton icon="i-lucide-file-down" variant="ghost" color="neutral" size="sm"
                      class="min-h-11 min-w-11 justify-center" :aria-label="`دریافت PDF ${row.name}`"
                      :loading="pdfBusyFor === row.name" :disabled="Boolean(pdfBusyFor)"
                      @click="downloadRowPdf(row.name)" />
                  </UTooltip>
                  <FzListActions :view-to="recordTo(row)" :edit-to="editTo(row)"
                    :can-edit="writeAllowed" :can-delete="deleteAllowed"
                    :edit-disabled="!canEditRow(row)" :delete-disabled="!canDeleteRow(row)"
                    edit-hint="فقط پیش‌نویس فروش قابل ویرایش است" delete-hint="فقط پیش‌نویس فروش قابل حذف است"
                    :view-label="viewLabel(row)" :edit-label="editLabel(row)" :delete-label="deleteLabel(row)"
                    @delete="openDelete(row)" />
                </div>
              </article>
            </div>
          </div>
        </template>
      </div>

      <template v-if="rows.length" #footer>
        <nav aria-label="صفحه‌بندی فروش‌ها" class="flex flex-wrap items-center justify-between gap-2">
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

    <FzConfirmDialog v-model:open="deleteOpen" title="حذف فروش"
      :description="`فقط پیش‌نویس «${deleteTarget?.name ?? ''}» حذف می‌شود و هیچ سند ثبت‌شده‌ای حذف نخواهد شد.`"
      confirm-label="حذف پیش‌نویس" :loading="deleteBusy" :error="deleteError" error-title="خطا در حذف فروش" @confirm="confirmDelete" />
    <FzInvoicePreviewModal v-model:open="previewOpen" :invoice-name="previewInvoice" />
  </div>
</template>
