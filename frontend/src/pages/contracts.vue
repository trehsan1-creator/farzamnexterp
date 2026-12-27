<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzListActions from '../components/farzam/FzListActions.vue'
import FzListControls from '../components/farzam/FzListControls.vue'
import FzRecordModal from '../components/farzam/FzRecordModal.vue'
import FzViewToggle from '../components/farzam/FzViewToggle.vue'
import ContractForm from '../components/contracts/ContractForm.vue'
import { useAuth } from '../composables/useAuth'
import { useListMemory } from '../composables/useListMemory'
import {
  CONTRACT_PAGE_SIZE,
  contractDisplayStatus,
  contractError,
  contractPartyTypeLabel,
  contractStatusColor,
  contractStatusLabel,
  contractTitle,
  deleteContract,
  formatLinkedDocumentAmount,
  getContractSummary,
  hasContractPermission,
  isContractNearDue,
  listContractParties,
  listContracts,
  type ContractPartyChoice,
  type ContractRecord,
  type ContractStatusFilter,
  type ContractSummary
} from '../services/contractService'
import { todayIso } from '../services/itemService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

const auth = useAuth()
const router = useRouter()
const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })
const {
  search, status, party, page, rows, hasNext, hasLoaded
} = useListMemory('contracts', () => ({
  search: ref(''),
  status: ref<ContractStatusFilter>('all'),
  party: ref(''),
  page: ref(1),
  rows: ref<ContractRecord[]>([]),
  hasNext: ref(false),
  hasLoaded: ref(false)
}))
const searchTerm = refDebounced(search, 300)
const refresh = ref(0)
const loading = ref(true)
const listError = ref('')
const listNotice = ref('')
const summary = ref<ContractSummary>()
const parties = ref<ContractPartyChoice[]>([])
const createAllowed = ref(false)
const editAllowed = ref(false)
const deleteAllowed = ref(false)
const createOpen = ref(false)
const createBusy = ref(false)
const createDirty = ref(false)
const deleteOpen = ref(false)
const deleteTarget = ref<ContractRecord>()
const deleteBusy = ref(false)
const deleteError = ref('')
const today = todayIso()

const statusOptions: { value: ContractStatusFilter, label: string }[] = [
  { value: 'all', label: 'همه وضعیت‌ها' },
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'active', label: 'فعال' },
  { value: 'near_due', label: 'نزدیک سررسید' },
  { value: 'unsigned', label: 'امضانشده' },
  { value: 'inactive', label: 'همهٔ غیرفعال‌ها' },
  { value: 'expired', label: 'پایان‌یافته' },
  { value: 'cancelled', label: 'لغوشده' }
]
const partyOptions = computed(() => [
  { value: 'all', label: 'همه طرف‌ها' },
  ...parties.value.map(choice => ({
    value: `${choice.type}::${choice.name}`,
    label: `${contractPartyTypeLabel(choice.type)} — ${choice.label}`
  }))
])
const partySelection = computed({
  get: () => party.value || 'all',
  set: (value: string) => { party.value = value === 'all' ? '' : value }
})
const filterCount = computed(() => Number(status.value !== 'all') + Number(Boolean(party.value)))
const hasFilters = computed(() => Boolean(search.value.trim()) || status.value !== 'all' || Boolean(party.value))
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const columns = [
  { accessorKey: 'title', header: 'عنوان و شماره' },
  { accessorKey: 'party', header: 'طرف قرارداد' },
  { accessorKey: 'start_date', header: 'شروع' },
  { accessorKey: 'end_date', header: 'پایان' },
  { accessorKey: 'amount', header: 'مبلغ سند مرتبط' },
  { accessorKey: 'status', header: 'وضعیت' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * CONTRACT_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const deleteDescription = computed(() => deleteTarget.value
  ? `پیش‌نویس «${contractTitle(deleteTarget.value)}» حذف می‌شود. قراردادهای ثبت‌نهایی برای حفظ سوابق حذف نمی‌شوند.`
  : '')

watch([searchTerm, status, party], () => { page.value = 1; listNotice.value = '' })
watch([auth.user, refresh], async ([user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  if (!user) return
  const [create, write, remove] = await Promise.all([
    hasContractPermission('create').catch(() => false),
    hasContractPermission('write').catch(() => false),
    hasContractPermission('delete').catch(() => false)
  ])
  if (!current) return
  createAllowed.value = create
  editAllowed.value = write
  deleteAllowed.value = remove
  const [partyRows, summaryRows] = await Promise.all([
    listContractParties().catch(() => [] as ContractPartyChoice[]),
    getContractSummary(today).catch(() => undefined)
  ])
  if (current) {
    parties.value = partyRows
    summary.value = summaryRows
  }
}, { immediate: true })

watch([searchTerm, status, party, page, auth.user, refresh], async ([query, currentStatus, currentParty, currentPage, user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  loading.value = true
  if (!user) { loading.value = false; return }
  try {
    const result = await listContracts({ search: query, status: currentStatus, party: currentParty, page: currentPage, today })
    if (!current) return
    if (!result.rows.length && currentPage > 1) {
      page.value--
      return
    }
    rows.value = result.rows
    hasNext.value = result.hasNext
  } catch (error) {
    if (current) listError.value = contractError(error, 'فهرست قراردادها بارگیری نشد.')
  } finally {
    if (current) {
      loading.value = false
      hasLoaded.value = true
    }
  }
}, { immediate: true })

function resetAdvancedFilters() {
  status.value = 'all'
  party.value = ''
}
function resetFilters() {
  search.value = ''
  resetAdvancedFilters()
}
function onCreated(record: ContractRecord, attachmentWarning: string) {
  createOpen.value = false
  void router.push({
    name: 'contract-record', params: { id: record.name },
    query: { saved: '1', ...(attachmentWarning ? { attachment: 'error' } : {}) }
  })
}
function openDelete(row: ContractRecord) {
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
    await deleteContract(target.name)
    deleteOpen.value = false
    listNotice.value = `پیش‌نویس «${contractTitle(target)}» حذف شد.`
    refresh.value++
  } catch (error) {
    deleteError.value = contractError(error, 'حذف قرارداد انجام نشد.')
  } finally {
    deleteBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-4" data-testid="contracts-page">
    <header class="fz-heading fz-reveal flex flex-wrap items-end justify-between gap-3">
      <div class="space-y-1">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">قراردادها</h2>
        <p class="text-sm text-muted">ثبت و پیگیری قراردادهای مشتریان و تأمین‌کنندگان</p>
      </div>
      <UButton v-if="createAllowed" icon="i-lucide-plus" class="fz-touch-target" data-testid="create-contract" @click="createOpen = true">قرارداد جدید</UButton>
    </header>

    <div v-if="summary" class="fz-reveal grid grid-cols-2 gap-3 sm:max-w-md" style="--fz-reveal-order: 1" data-testid="contract-summary">
      <UCard :ui="{ body: 'p-3' }"><p class="text-xs text-muted">قراردادهای فعال</p><strong class="mt-1 block text-xl tabular-nums">{{ toPersianDigits(summary.active) }}</strong></UCard>
      <UCard :ui="{ body: 'p-3' }"><p class="text-xs text-muted">نزدیک سررسید (۳۰ روز)</p><strong class="mt-1 block text-xl tabular-nums">{{ toPersianDigits(summary.nearDue) }}</strong></UCard>
    </div>

    <UCard class="fz-reveal" style="--fz-reveal-order: 2" :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
      <template #header>
        <FzListControls :count="filterCount" @reset="resetAdvancedFilters">
          <template #search>
            <UFormField label="جستجوی قرارداد" class="min-w-0">
              <UInput v-model="search" type="search" autocomplete="off" maxlength="140" icon="i-lucide-search"
                placeholder="عنوان، شماره یا نام طرف قرارداد" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
          </template>
          <template #filters="{ portal }">
            <UFormField label="وضعیت" class="min-w-0">
              <USelect v-model="status" :items="statusOptions" :portal="portal" class="fz-touch-target w-full lg:min-w-40" :ui="{ content: 'z-60' }" />
            </UFormField>
            <UFormField label="طرف قرارداد" class="min-w-0">
              <USelect v-model="partySelection" :items="partyOptions" :portal="portal" class="fz-touch-target w-full lg:min-w-52" :ui="{ content: 'z-60' }" />
            </UFormField>
          </template>
          <template #tools><FzViewToggle v-model="view" /></template>
        </FzListControls>
      </template>

      <div :aria-busy="isUpdating">
        <p v-if="listNotice" role="status" class="px-3 pt-3 text-sm text-success sm:px-4">{{ listNotice }}</p>
        <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
          <span class="text-sm text-muted">در حال بارگیری قراردادها…</span>
          <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-3 p-4">
          <UAlert role="alert" title="خطا در بارگیری قراردادها" :description="listError" color="error" variant="subtle" />
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
          <p role="status" class="font-medium text-highlighted">{{ hasFilters ? 'قراردادی مطابق جستجو و فیلترها پیدا نشد.' : 'هنوز قراردادی ثبت نشده است.' }}</p>
          <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
          <UButton v-else-if="createAllowed" icon="i-lucide-plus" class="fz-touch-target" @click="createOpen = true">ثبت نخستین قرارداد</UButton>
        </div>
        <template v-else>
          <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="contracts-table"
              :ui="{ base: 'w-full min-w-[61rem] table-fixed', th: 'px-3 py-3 text-sm first:w-52 last:w-36', td: 'px-3 py-3 text-sm whitespace-normal' }">
              <template #title-cell="{ row }">
                <div class="min-w-0 space-y-0.5">
                  <UButton :to="{ name: 'contract-record', params: { id: row.original.name } }" variant="link" color="primary"
                    class="fz-touch-target max-w-full px-0 text-start text-sm font-semibold">
                    <span class="min-w-0 wrap-anywhere">{{ contractTitle(row.original) }}</span>
                  </UButton>
                  <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ toPersianDigits(row.original.name) }}</bdi></p>
                </div>
              </template>
              <template #party-cell="{ row }">
                <div class="space-y-0.5"><p class="wrap-anywhere">{{ row.original.party_full_name || row.original.party_name }}</p><p class="text-xs text-muted">{{ contractPartyTypeLabel(row.original.party_type) }}</p></div>
              </template>
              <template #start_date-cell="{ row }"><span class="tabular-nums">{{ row.original.start_date ? formatJalaliDate(row.original.start_date) : '—' }}</span></template>
              <template #end_date-cell="{ row }"><span class="tabular-nums">{{ row.original.end_date ? formatJalaliDate(row.original.end_date) : 'بدون تاریخ پایان' }}</span></template>
              <template #amount-cell="{ row }"><span class="tabular-nums">{{ formatLinkedDocumentAmount(row.original.linked_document) }}</span></template>
              <template #status-cell="{ row }">
                <div class="flex flex-wrap gap-1">
                  <UBadge :color="contractStatusColor(contractDisplayStatus(row.original, today))" variant="subtle">{{ contractStatusLabel(contractDisplayStatus(row.original, today)) }}</UBadge>
                  <UBadge v-if="isContractNearDue(row.original, today)" color="warning" variant="subtle">نزدیک سررسید</UBadge>
                </div>
              </template>
              <template #actions-cell="{ row }">
                <FzListActions :view-to="{ name: 'contract-record', params: { id: row.original.name } }"
                  :edit-to="{ name: 'contract-record', params: { id: row.original.name }, query: { edit: '1' } }"
                  :can-edit="editAllowed && row.original.docstatus === 0 && row.original.party_type !== 'Employee'" :can-delete="deleteAllowed && row.original.docstatus === 0"
                  :view-label="`مشاهده قرارداد ${contractTitle(row.original)}`" :edit-label="`ویرایش قرارداد ${contractTitle(row.original)}`"
                  :delete-label="`حذف پیش‌نویس ${contractTitle(row.original)}`" @delete="openDelete(row.original)" />
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="contracts-cards" aria-label="فهرست قراردادها" role="list">
              <article v-for="row in rows" :key="row.name" role="listitem" class="flex min-w-0 flex-col gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 space-y-0.5">
                    <RouterLink :to="{ name: 'contract-record', params: { id: row.name } }" class="text-sm font-semibold text-highlighted wrap-anywhere hover:underline">{{ contractTitle(row) }}</RouterLink>
                    <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ toPersianDigits(row.name) }}</bdi></p>
                  </div>
                  <UBadge :color="contractStatusColor(contractDisplayStatus(row, today))" variant="subtle" class="shrink-0">{{ contractStatusLabel(contractDisplayStatus(row, today)) }}</UBadge>
                </div>
                <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  <div class="col-span-2"><dt class="text-muted">طرف قرارداد</dt><dd class="mt-0.5 wrap-anywhere">{{ row.party_full_name || row.party_name }} · {{ contractPartyTypeLabel(row.party_type) }}</dd></div>
                  <div><dt class="text-muted">شروع</dt><dd class="mt-0.5 tabular-nums">{{ row.start_date ? formatJalaliDate(row.start_date) : '—' }}</dd></div>
                  <div><dt class="text-muted">پایان</dt><dd class="mt-0.5 tabular-nums">{{ row.end_date ? formatJalaliDate(row.end_date) : 'بدون تاریخ پایان' }}</dd></div>
                  <div class="col-span-2"><dt class="text-muted">مبلغ سند مرتبط</dt><dd class="mt-0.5 tabular-nums">{{ formatLinkedDocumentAmount(row.linked_document) }}</dd></div>
                </dl>
                <UBadge v-if="isContractNearDue(row, today)" color="warning" variant="subtle" class="self-start">نزدیک سررسید</UBadge>
                <div class="mt-auto flex justify-end border-t border-default pt-1.5">
                  <FzListActions :view-to="{ name: 'contract-record', params: { id: row.name } }"
                    :edit-to="{ name: 'contract-record', params: { id: row.name }, query: { edit: '1' } }"
                    :can-edit="editAllowed && row.docstatus === 0 && row.party_type !== 'Employee'" :can-delete="deleteAllowed && row.docstatus === 0"
                    :view-label="`مشاهده قرارداد ${contractTitle(row)}`" :edit-label="`ویرایش قرارداد ${contractTitle(row)}`"
                    :delete-label="`حذف پیش‌نویس ${contractTitle(row)}`" @delete="openDelete(row)" />
                </div>
              </article>
            </div>
          </div>
        </template>
      </div>
      <template v-if="rows.length" #footer>
        <nav aria-label="صفحه‌بندی قراردادها" class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm text-muted tabular-nums">ردیف {{ range }}</span>
          <div class="flex items-center gap-2">
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="صفحهٔ قبل" :disabled="page === 1" @click="page--" />
            <span class="fz-page" aria-current="page">{{ toPersianDigits(page) }}</span>
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="صفحهٔ بعد" :disabled="!hasNext" @click="page++" />
          </div>
        </nav>
      </template>
    </UCard>

    <FzRecordModal v-slot="{ cancel }" v-model:open="createOpen" title="ثبت قرارداد جدید"
      description="اطلاعات اصلی را وارد کنید؛ جزئیات تکمیلی اختیاری است." :dirty="createDirty" :saving="createBusy" wide>
      <ContractForm v-if="createOpen" @saved="onCreated" @cancel="cancel" @busy="createBusy = $event" @dirty="createDirty = $event" />
    </FzRecordModal>
    <FzConfirmDialog v-model:open="deleteOpen" title="حذف پیش‌نویس قرارداد" :description="deleteDescription"
      confirm-label="حذف پیش‌نویس" :loading="deleteBusy" :error="deleteError" error-title="خطا در حذف قرارداد" @confirm="confirmDelete" />
  </div>
</template>
