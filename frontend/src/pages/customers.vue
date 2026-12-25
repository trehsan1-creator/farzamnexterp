<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzListActions from '../components/farzam/FzListActions.vue'
import FzListControls from '../components/farzam/FzListControls.vue'
import FzViewToggle from '../components/farzam/FzViewToggle.vue'
import CustomerRecord from '../components/customers/CustomerRecord.vue'
import { useAuth } from '../composables/useAuth'
import { useListMemory } from '../composables/useListMemory'
import FzRecordModal from '../components/farzam/FzRecordModal.vue'
import {
  CUSTOMER_PAGE_SIZE, CUSTOMER_TYPES, customerError, customerGroupLabel, customerTypeLabel, deleteCustomer,
  deletePartyError, hasCustomerPermission, listCustomers,
  type Customer, type CustomerStatus, type CustomerType, type PartyDoctype
} from '../services/customerService'
import { deleteSupplier, listSuppliers } from '../services/supplierService'
import { toPersianDigits } from '../utils/localization'

const props = withDefaults(defineProps<{ party?: PartyDoctype }>(), { party: 'Customer' })
const isSupplier = props.party === 'Supplier'
const partyLabel = isSupplier ? 'تأمین‌کننده' : 'مشتری'
const pluralLabel = isSupplier ? 'تأمین‌کنندگان' : 'مشتریان'
const listRoute = isSupplier ? 'suppliers' : 'customers'
const recordRoute = isSupplier ? 'supplier-record' : 'customer-record'
const auth = useAuth()
const router = useRouter()
const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })
const {
  search, type, status, page, rows, hasNext, hasLoaded
} = useListMemory(listRoute, () => ({
  search: ref(''),
  type: ref<CustomerType | 'all'>('all'),
  status: ref<CustomerStatus>('all'),
  page: ref(1),
  rows: ref<Customer[]>([]),
  hasNext: ref(false),
  hasLoaded: ref(false)
}))
const searchTerm = refDebounced(search, 300)
const refresh = ref(0)
const loading = ref(true)
const listError = ref('')
const listNotice = ref('')
const createAllowed = ref(false)
const editAllowed = ref(false)
const deleteAllowed = ref(false)
const dialogOpen = ref(false)
const createBusy = ref(false)
const createDirty = ref(false)
const deleteOpen = ref(false)
const deleteTarget = ref<Customer>()
const deleteBusy = ref(false)
const deleteError = ref('')
watch(dialogOpen, open => { if (!open) createDirty.value = false })
const filterCount = computed(() => [type.value, status.value].filter(value => value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || type.value !== 'all' || status.value !== 'all')
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const typeOptions = [{ value: 'all', label: 'همه' }, ...CUSTOMER_TYPES]
const statusOptions = [
  { value: 'all', label: 'همه' },
  { value: 'active', label: 'فعال' },
  { value: 'disabled', label: 'غیرفعال' }
]
const columns = [
  { accessorKey: 'customer_name', header: `نام ${partyLabel}` },
  { accessorKey: 'customer_type', header: `نوع ${partyLabel}` },
  { accessorKey: 'customer_group', header: `گروه ${partyLabel}` },
  { accessorKey: 'disabled', header: 'وضعیت' },
  { id: 'actions', header: 'عملیات' }
]
const searchPlaceholder = isSupplier ? 'نام یا شناسهٔ تأمین‌کننده' : 'نام، کد، کد ملی، شناسه ملی یا شماره اقتصادی'
const deleteDescription = computed(() =>
  `آیا از حذف «${deleteTarget.value?.customer_name ?? ''}» مطمئن هستید؟ این عملیات قابل بازگشت نیست و فقط در صورت نداشتن اسناد و وابستگی‌های ERPNext انجام می‌شود.`
)
const typeLabel = (value: string) => customerTypeLabel(value)
const viewLabel = (row: Customer) => `مشاهده ${partyLabel} ${row.customer_name}`
const editLabel = (row: Customer) => `ویرایش ${partyLabel} ${row.customer_name}`
const deleteLabel = (row: Customer) => `حذف ${partyLabel} ${row.customer_name}`
const range = computed(() => {
  const start = (page.value - 1) * CUSTOMER_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})

watch([searchTerm, type, status], () => { page.value = 1; listNotice.value = '' })
watch([auth.user, refresh], async ([user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  if (!user) {
    createAllowed.value = false
    editAllowed.value = false
    deleteAllowed.value = false
    return
  }
  const [allowedCreate, allowedEdit, allowedDelete] = await Promise.all([
    hasCustomerPermission(props.party, 'create').catch(() => false),
    hasCustomerPermission(props.party, 'write').catch(() => false),
    hasCustomerPermission(props.party, 'delete').catch(() => false)
  ])
  if (current) {
    createAllowed.value = allowedCreate
    editAllowed.value = allowedEdit
    deleteAllowed.value = allowedDelete
  }
}, { immediate: true })

watch([searchTerm, type, status, page, auth.user, refresh], async ([query, customerType, customerStatus, currentPage, user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  loading.value = true
  if (!user) { loading.value = false; return }
  try {
    const list = isSupplier ? listSuppliers : listCustomers
    const result = await list({ search: query, type: customerType, status: customerStatus, page: currentPage })
    if (!current) return
    if (result.rows.length === 0 && currentPage > 1) {
      page.value--
      return
    }
    rows.value = result.rows
    hasNext.value = result.hasNext
  } catch (error) {
    if (current) listError.value = customerError(error, `فهرست ${pluralLabel} بارگیری نشد.`)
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
  type.value = 'all'
  status.value = 'all'
}

function onCreated(id: string) {
  dialogOpen.value = false
  void router.push({ name: recordRoute, params: { id } })
}

function verifyList(name: string) {
  resetFilters()
  search.value = name
  page.value = 1
  refresh.value++
}

function openDelete(row: Customer) {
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
    await (isSupplier ? deleteSupplier(target.name) : deleteCustomer(target.name))
    deleteOpen.value = false
    listNotice.value = `${partyLabel} «${target.customer_name}» حذف شد.`
    refresh.value++
  } catch (error) {
    deleteError.value = deletePartyError(error, partyLabel)
  } finally {
    deleteBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-4" :data-testid="`${listRoute}-page`">
      <header class="fz-heading fz-reveal flex flex-wrap items-end justify-between gap-3">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">مدیریت {{ pluralLabel }}</h2>
        <UButton
          v-if="createAllowed"
          icon="i-lucide-plus"
          class="fz-touch-target"
          @click="dialogOpen = true"
        >{{ partyLabel }} جدید</UButton>
      </header>

      <UCard class="fz-reveal" style="--fz-reveal-order: 1" :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
        <template #header>
          <FzListControls :count="filterCount" @reset="resetAdvancedFilters">
            <template #search>
              <UFormField :label="`جستجوی ${partyLabel}`" class="min-w-0">
                <UInput
                  v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                  :placeholder="searchPlaceholder"
                  class="w-full" :ui="{ base: 'min-h-11' }"
                />
              </UFormField>
            </template>
            <template #filters="{ portal }">
              <UFormField :label="`نوع ${partyLabel}`" class="min-w-0">
                <USelect :portal="portal" :ui="{ content: 'z-60' }" v-model="type" :items="typeOptions" class="fz-touch-target w-full lg:min-w-36" />
              </UFormField>
              <UFormField label="وضعیت" class="min-w-0">
                <USelect :portal="portal" :ui="{ content: 'z-60' }" v-model="status" :items="statusOptions" class="fz-touch-target w-full lg:min-w-36" />
              </UFormField>
            </template>
            <template #tools>
              <FzViewToggle v-model="view" />
            </template>
          </FzListControls>
        </template>

        <div :aria-busy="isUpdating">
          <p v-if="listNotice" role="status" class="px-3 pt-3 text-sm text-success sm:px-4">{{ listNotice }}</p>
          <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
            <span class="text-sm text-muted">در حال بارگیری {{ pluralLabel }}…</span>
            <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
          </div>
          <div v-else-if="listError" class="space-y-3 p-4">
            <UAlert role="alert" :title="`خطا در بارگیری ${pluralLabel}`" :description="listError" color="error" variant="subtle" />
            <UButton type="button" class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
          </div>
          <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
            <p role="status" class="font-medium text-highlighted">{{ hasFilters ? `${partyLabel} مطابق جستجو پیدا نشد.` : `هنوز ${partyLabel} قابل‌مشاهده‌ای وجود ندارد.` }}</p>
            <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
          </div>
          <template v-else>
            <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable
              v-if="view === 'table'" :data="rows" :columns="columns" :data-testid="`${isSupplier ? 'supplier' : 'customer'}-records-table`"
              :ui="{ base: 'w-full min-w-[42rem] table-fixed', th: 'px-4 py-3 text-sm first:w-1/3 last:w-44', td: 'px-4 py-3 text-sm' }"
            >
              <template #customer_name-cell="{ row }">
                <div class="min-w-0 space-y-0.5">
                  <UButton
                    :to="{ name: recordRoute, params: { id: row.original.name } }"
                    variant="link" color="primary" class="fz-touch-target max-w-full px-0 text-start text-sm font-semibold"
                  >
                    <span class="min-w-0 wrap-anywhere">{{ row.original.customer_name }}</span>
                  </UButton>
                  <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.original.name }}</bdi></p>
                </div>
              </template>
              <template #customer_type-cell="{ row }">{{ typeLabel(row.original.customer_type) }}</template>
              <template #customer_group-cell="{ row }"><span class="wrap-anywhere">{{ row.original.customer_group ? customerGroupLabel(row.original.customer_group) : '—' }}</span></template>
              <template #disabled-cell="{ row }">
                <UBadge :color="row.original.disabled ? 'neutral' : 'success'" variant="subtle">{{ row.original.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
              </template>
              <template #actions-cell="{ row }">
                <FzListActions
                  :view-to="{ name: recordRoute, params: { id: row.original.name } }"
                  :edit-to="{ name: recordRoute, params: { id: row.original.name }, query: { edit: '1' } }"
                  :can-edit="editAllowed" :can-delete="deleteAllowed"
                  :view-label="viewLabel(row.original)" :edit-label="editLabel(row.original)" :delete-label="deleteLabel(row.original)"
                  @delete="openDelete(row.original)"
                />
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3"
              :data-testid="`${isSupplier ? 'supplier' : 'customer'}-records-cards`" :aria-label="`فهرست ${pluralLabel}`" role="list">
              <article v-for="row in rows" :key="row.name" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 space-y-0.5">
                    <RouterLink :to="{ name: recordRoute, params: { id: row.name } }"
                      class="text-sm font-semibold text-highlighted wrap-anywhere hover:underline">{{ row.customer_name }}</RouterLink>
                    <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.name }}</bdi></p>
                  </div>
                  <UBadge :color="row.disabled ? 'neutral' : 'success'" variant="subtle" class="shrink-0">{{ row.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
                </div>
                <p class="text-xs text-muted wrap-anywhere">{{ typeLabel(row.customer_type) }}{{ row.customer_group ? ' · ' + customerGroupLabel(row.customer_group) : '' }}</p>
                <div class="mt-auto flex justify-end border-t border-default pt-1.5">
                  <FzListActions
                    :view-to="{ name: recordRoute, params: { id: row.name } }"
                    :edit-to="{ name: recordRoute, params: { id: row.name }, query: { edit: '1' } }"
                    :can-edit="editAllowed" :can-delete="deleteAllowed"
                    :view-label="viewLabel(row)" :edit-label="editLabel(row)" :delete-label="deleteLabel(row)"
                    @delete="openDelete(row)"
                  />
                </div>
              </article>
            </div>
            </div>
          </template>
        </div>

        <template v-if="rows.length" #footer>
          <nav :aria-label="`صفحه‌بندی ${pluralLabel}`" class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-sm text-muted tabular-nums">ردیف {{ range }}</span>
            <div class="flex items-center gap-2">
              <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="صفحهٔ قبل" :disabled="page === 1" @click="page--" />
              <span class="fz-page" aria-current="page">{{ toPersianDigits(page) }}</span>
              <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="صفحهٔ بعد" :disabled="!hasNext" @click="page++" />
            </div>
          </nav>
        </template>
      </UCard>
    </div>
    <FzRecordModal v-slot="{ cancel }" v-model:open="dialogOpen" :title="`ثبت ${partyLabel} جدید`"
      description="فیلدهای ستاره‌دار را برای ثبت کامل کنید." :dirty="createDirty" :saving="createBusy">
      <CustomerRecord v-if="dialogOpen" :customer-id="null" :party="party" @created="onCreated" @cancel="cancel"
        @busy="createBusy = $event" @dirty="createDirty = $event" @verify-list="verifyList" />
    </FzRecordModal>
    <FzConfirmDialog
      v-model:open="deleteOpen" :title="`حذف ${partyLabel}`" :description="deleteDescription"
      :confirm-label="`حذف ${partyLabel}`" :loading="deleteBusy" :error="deleteError" :error-title="`خطا در حذف ${partyLabel}`"
      @confirm="confirmDelete"
    />
</template>
