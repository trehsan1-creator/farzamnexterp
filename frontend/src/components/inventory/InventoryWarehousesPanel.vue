<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzConfirmDialog from '../farzam/FzConfirmDialog.vue'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzListControls from '../farzam/FzListControls.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzViewToggle from '../farzam/FzViewToggle.vue'
import { focusFormError } from '../../composables/focusFormError'
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import {
  deleteWarehouse, hasInventoryPermission, inventoryError, listWarehouses, loadWarehouseFormOptions,
  saveWarehouse, WAREHOUSE_PAGE_SIZE, warehouseFormErrors,
  type WarehouseForm, type WarehouseFormOptions, type WarehouseInfo
} from '../../services/inventoryService'
import { toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ company?: string }>(), { company: '' })
const emit = defineEmits<{ viewStock: [warehouse: string] }>()

const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })

const search = ref('')
const searchTerm = refDebounced(search, 300)
const page = ref(1)
const loading = ref(true)
const listError = ref('')
const notice = ref('')
const rows = ref<WarehouseInfo[]>([])
const hasNext = ref(false)
const refresh = ref(0)
const permissions = reactive({ read: false, create: false, write: false, delete: false })

const formOpen = ref(false)
const editing = ref<WarehouseInfo>()
const form = reactive<WarehouseForm>({ warehouse_name: '', company: '', parent_warehouse: '', disabled: false })
const formOptions = ref<WarehouseFormOptions>({ companies: [], groups: [] })
const formLoading = ref(false)
const formError = ref('')
const saving = ref(false)
const { dirty, markClean } = useUnsavedForm(() => form, () => formOpen.value, () => saving.value)

const deleteOpen = ref(false)
const deleteTarget = ref<WarehouseInfo>()
const deleting = ref(false)
const deleteError = ref('')

const columns = [
  { accessorKey: 'warehouse_name', header: 'نام انبار' },
  { accessorKey: 'company', header: 'شرکت' },
  { accessorKey: 'is_group', header: 'نوع' },
  { accessorKey: 'parent_warehouse', header: 'گروه والد' },
  { accessorKey: 'disabled', header: 'وضعیت' },
  { id: 'actions', header: 'عملیات' }
]
const range = computed(() => {
  const start = (page.value - 1) * WAREHOUSE_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const hasFilters = computed(() => Boolean(search.value.trim()))
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const isEditingGroup = computed(() => Boolean(editing.value?.is_group))
const companyOptions = computed(() => formOptions.value.companies.map(value => ({ value, label: value })))
const parentOptions = computed(() => formOptions.value.groups
  .filter(group => !form.company || group.company === form.company)
  .map(group => ({ value: group.name, label: group.name })))
const canSubmitForm = computed(() => Boolean(editing.value ? permissions.write : permissions.create))

watch([() => props.company, refresh], async ([, ], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  const [read, create, write, remove] = await Promise.all([
    hasInventoryPermission('Warehouse', 'read').catch(() => false),
    hasInventoryPermission('Warehouse', 'create').catch(() => false),
    hasInventoryPermission('Warehouse', 'write').catch(() => false),
    hasInventoryPermission('Warehouse', 'delete').catch(() => false)
  ])
  if (!current) return
  permissions.read = read
  permissions.create = create
  permissions.write = write
  permissions.delete = remove
}, { immediate: true })

watch(searchTerm, () => { page.value = 1 })
watch([searchTerm, page, refresh, () => props.company], async ([query, currentPage], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  listError.value = ''
  loading.value = true
  try {
    const data = await listWarehouses({ search: query, company: props.company || 'all', page: currentPage })
    if (!current) return
    if (!data.rows.length && currentPage > 1) {
      page.value--
      return
    }
    rows.value = data.rows
    hasNext.value = data.hasNext
  } catch (error) {
    if (current) {
      listError.value = inventoryError(error, 'فهرست انبارها بارگیری نشد.')
      rows.value = []
      hasNext.value = false
    }
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

async function openForm(warehouse?: WarehouseInfo) {
  if (warehouse ? !permissions.write : !permissions.create) return
  notice.value = ''
  formError.value = ''
  editing.value = warehouse
  formLoading.value = true
  formOpen.value = true
  Object.assign(form, warehouse
    ? {
      warehouse_name: warehouse.warehouse_name || warehouse.name, company: warehouse.company || '',
      parent_warehouse: warehouse.parent_warehouse || '', disabled: Boolean(warehouse.disabled)
    }
    : { warehouse_name: '', company: props.company || '', parent_warehouse: '', disabled: false })
  markClean()
  try {
    const loaded = await loadWarehouseFormOptions()
    if (!formOpen.value) return
    formOptions.value = loaded
    if (!warehouse) {
      if (!form.company && loaded.companies.length === 1) form.company = loaded.companies[0]!
      if (!form.parent_warehouse) {
        const group = loaded.groups.find(entry => entry.company === form.company && !entry.disabled)
        if (group) form.parent_warehouse = group.name
      }
    }
    markClean()
  } catch (error) {
    if (formOpen.value) formError.value = inventoryError(error, 'گزینه‌های فرم انبار بارگیری نشد.')
  } finally {
    formLoading.value = false
  }
}

function validate(state: WarehouseForm) {
  return warehouseFormErrors(state, !editing.value, formOptions.value, isEditingGroup.value)
}

async function save() {
  if (saving.value || formLoading.value || !canSubmitForm.value) return
  saving.value = true
  formError.value = ''
  try {
    const result = await saveWarehouse({ ...form }, formOptions.value, editing.value)
    markClean()
    formOpen.value = false
    notice.value = `انبار «${result.name}» ذخیره شد.`
    refresh.value++
  } catch (error) {
    formError.value = inventoryError(error, 'ذخیرهٔ انبار انجام نشد.')
  } finally {
    saving.value = false
  }
}

function requestDelete(warehouse: WarehouseInfo) {
  if (!permissions.delete) return
  notice.value = ''
  deleteError.value = ''
  deleteTarget.value = warehouse
  deleteOpen.value = true
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteWarehouse(target)
    deleteOpen.value = false
    notice.value = `انبار «${target.name}» حذف شد.`
    refresh.value++
  } catch (error) {
    deleteError.value = inventoryError(error, 'حذف انبار انجام نشد.')
  } finally {
    deleting.value = false
  }
}

function resetFilters() {
  search.value = ''
}
</script>

<template>
  <div class="space-y-3" data-testid="inventory-warehouses-panel">
    <p v-if="notice" role="status" class="text-sm text-success">{{ notice }}</p>
    <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
      <template #header>
        <div class="space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-base font-semibold text-highlighted">مدیریت انبارها</h3>
              <p class="text-xs text-muted">انبارهای واقعی ERPNext؛ انبارهای گروهی و غیرفعال در عملیات انبار قابل انتخاب نیستند.</p>
            </div>
            <UButton v-if="permissions.create" icon="i-lucide-plus" class="fz-touch-target" @click="openForm()">
              انبار جدید
            </UButton>
          </div>
          <FzListControls :count="hasFilters ? 1 : 0" @reset="resetFilters">
            <template #search>
              <UFormField label="جستجوی انبار" class="min-w-0">
                <UInput v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                  placeholder="نام، کد یا شرکت انبار" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
            </template>
            <template #filters />
            <template #tools><FzViewToggle v-model="view" /></template>
          </FzListControls>
        </div>
      </template>

      <div :aria-busy="isUpdating">
        <div v-if="loading && !rows.length && !listError" role="status" class="fz-skeleton-delayed grid gap-3 p-4">
          <span class="text-sm text-muted">در حال بارگیری انبارها…</span>
          <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-3 p-4">
          <UAlert role="alert" title="خطا در بارگیری انبارها" :description="listError" color="error" variant="subtle" />
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
          <p role="status" class="font-medium text-highlighted">
            {{ hasFilters ? 'انباری مطابق جستجو پیدا نشد.' : 'انباری برای این شرکت ثبت نشده است.' }}
          </p>
          <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
        </div>
        <template v-else>
          <div class="fz-list-refreshing" :class="{ 'is-refreshing': isUpdating && !!rows.length }">
            <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="inventory-warehouses-table"
              :ui="{ base: 'w-full min-w-[62rem] table-fixed', th: 'px-4 py-3 text-sm first:w-52 last:w-44', td: 'px-4 py-3 text-sm whitespace-normal' }">
              <template #warehouse_name-cell="{ row }">
                <p class="font-medium text-highlighted"><span class="wrap-anywhere">{{ row.original.warehouse_name || row.original.name }}</span></p>
                <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.original.name }}</bdi></p>
              </template>
              <template #company-cell="{ row }"><span class="wrap-anywhere">{{ row.original.company || '—' }}</span></template>
              <template #is_group-cell="{ row }">
                <UBadge :color="row.original.is_group ? 'primary' : 'neutral'" variant="subtle">
                  {{ row.original.is_group ? 'گروهی' : 'انبار' }}
                </UBadge>
              </template>
              <template #parent_warehouse-cell="{ row }"><span class="wrap-anywhere">{{ row.original.parent_warehouse || '—' }}</span></template>
              <template #disabled-cell="{ row }">
                <UBadge :color="row.original.disabled ? 'neutral' : 'success'" variant="subtle">
                  {{ row.original.disabled ? 'غیرفعال' : 'فعال' }}
                </UBadge>
              </template>
              <template #actions-cell="{ row }">
                <div class="flex items-center gap-0.5">
                  <UTooltip v-if="!row.original.is_group" :text="`مشاهدهٔ موجودی ${row.original.name}`">
                    <UButton icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
                      class="min-h-11 min-w-11 justify-center" :aria-label="`مشاهدهٔ موجودی ${row.original.name}`"
                      @click="emit('viewStock', row.original.name)" />
                  </UTooltip>
                  <UTooltip v-if="permissions.write" :text="`ویرایش ${row.original.name}`">
                    <UButton icon="i-lucide-pencil" variant="ghost" color="neutral" size="sm"
                      class="min-h-11 min-w-11 justify-center" :aria-label="`ویرایش ${row.original.name}`"
                      @click="openForm(row.original)" />
                  </UTooltip>
                  <UTooltip v-if="permissions.delete" :text="`حذف ${row.original.name}`">
                    <UButton icon="i-lucide-trash" variant="ghost" color="error" size="sm"
                      class="min-h-11 min-w-11 justify-center" :aria-label="`حذف ${row.original.name}`"
                      @click="requestDelete(row.original)" />
                  </UTooltip>
                </div>
              </template>
            </UTable>
            <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="inventory-warehouses-cards" role="list" aria-label="انبارها">
              <article v-for="row in rows" :key="row.name" role="listitem"
                class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="text-sm font-semibold text-highlighted"><span class="wrap-anywhere">{{ row.warehouse_name || row.name }}</span></p>
                    <p class="text-xs text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.name }}</bdi></p>
                  </div>
                  <div class="flex shrink-0 flex-wrap justify-end gap-1">
                    <UBadge :color="row.is_group ? 'primary' : 'neutral'" variant="subtle">{{ row.is_group ? 'گروهی' : 'انبار' }}</UBadge>
                    <UBadge :color="row.disabled ? 'neutral' : 'success'" variant="subtle">{{ row.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
                  </div>
                </div>
                <dl class="grid grid-cols-2 gap-2 text-xs">
                  <div class="col-span-full"><dt class="text-muted">شرکت</dt><dd class="wrap-anywhere text-default">{{ row.company || '—' }}</dd></div>
                  <div class="col-span-full"><dt class="text-muted">گروه والد</dt><dd class="wrap-anywhere text-default">{{ row.parent_warehouse || '—' }}</dd></div>
                </dl>
                <div class="mt-auto flex flex-wrap justify-end gap-1.5 border-t border-default pt-1.5">
                  <UButton v-if="!row.is_group" icon="i-lucide-eye" color="neutral" variant="outline" size="sm"
                    class="fz-touch-target" :aria-label="`مشاهدهٔ موجودی ${row.name}`" @click="emit('viewStock', row.name)">موجودی</UButton>
                  <UButton v-if="permissions.write" icon="i-lucide-pencil" color="neutral" variant="outline" size="sm"
                    class="fz-touch-target" :aria-label="`ویرایش ${row.name}`" @click="openForm(row)">ویرایش</UButton>
                  <UButton v-if="permissions.delete" icon="i-lucide-trash" color="error" variant="outline" size="sm"
                    class="fz-touch-target" :aria-label="`حذف ${row.name}`" @click="requestDelete(row)">حذف</UButton>
                </div>
              </article>
            </div>
          </div>
        </template>
      </div>

      <template v-if="rows.length" #footer>
        <nav aria-label="صفحه‌بندی انبارها" class="flex flex-wrap items-center justify-between gap-2">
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

    <FzRecordModal v-slot="{ cancel }" v-model:open="formOpen" :dirty="dirty" :saving="saving || formLoading"
      :title="editing ? 'ویرایش انبار' : 'انبار جدید'"
      :description="editing?.name ?? 'انبار جدید در ERPNext ساخته می‌شود؛ نام، شرکت و گروه انبار والد را دقیق بررسی کنید.'">
      <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="saving || formLoading"
        @submit="save" @error="focusFormError">
        <div class="fz-form-fields space-y-4">
          <UAlert v-if="formError" role="alert" title="خطا در ذخیرهٔ انبار" :description="formError" color="error" variant="subtle" />
          <fieldset :disabled="saving || formLoading || !canSubmitForm" class="fz-form-section">
            <legend class="fz-form-legend">مشخصات انبار</legend>
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2">
              <UFormField label="نام انبار" name="warehouse_name" required class="sm:col-span-2"
                help="کد کامل انبار در ERPNext از نام و اختصار شرکت ساخته می‌شود.">
                <UInput v-model="form.warehouse_name" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UFormField label="شرکت" name="company" required :help="editing ? 'شرکت انبار پس از ایجاد قابل تغییر نیست.' : undefined">
                <USelect v-model="form.company" :items="companyOptions" :disabled="Boolean(editing) || !companyOptions.length"
                  placeholder="انتخاب شرکت" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
              </UFormField>
              <UFormField v-if="!isEditingGroup" label="گروه انبار والد" name="parent_warehouse" required
                help="انبار باید زیر یک انبار گروهی همان شرکت ساخته شود.">
                <USelect v-model="form.parent_warehouse" :items="parentOptions" :disabled="!parentOptions.length"
                  placeholder="انتخاب گروه انبار" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
              </UFormField>
              <UCheckbox v-if="editing" v-model="form.disabled" name="disabled" label="غیرفعال" class="min-h-11 items-center" />
            </div>
          </fieldset>
          <p v-if="!canSubmitForm" class="text-sm text-muted">مجوز ایجاد یا ویرایش انبار را ندارید.</p>
        </div>
        <FzFormActions :submit-label="editing ? 'ذخیرهٔ تغییرات' : 'ایجاد انبار'" :saving="saving || formLoading"
          :error="formError" error-title="خطا در ذخیرهٔ انبار" @cancel="cancel()" />
      </UForm>
    </FzRecordModal>

    <FzConfirmDialog v-model:open="deleteOpen" title="حذف انبار"
      :description="`انبار «${deleteTarget?.name ?? ''}» فقط وقتی در ERPNext حذف می‌شود که موجودی، گردش کالا یا انبار زیرمجموعه نداشته باشد. آیا ادامه می‌دهید؟`"
      confirm-label="حذف انبار" :loading="deleting" :error="deleteError" error-title="خطا در حذف انبار" @confirm="confirmDelete" />
  </div>
</template>
