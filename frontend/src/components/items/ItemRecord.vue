<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useCollapseMotion } from '../../composables/useCollapseMotion'
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../farzam/FzRecordSkeleton.vue'
import { focusFormError } from '../../composables/focusFormError'
import { computed, reactive, ref, watch } from 'vue'
import type { FormError } from '@nuxt/ui'
import ItemPrices from './ItemPrices.vue'
import {
  formatRialAsToman, hasItemPermission, itemError, itemFormErrors, itemGroupLabel, itemGroupsForType, itemKindLabel,
  itemTypeFromGroup, itemTypeLabel, isItemSaveUncertain, loadItemFormOptions, safeItemImage, saveItem, getItem, uomLabel,
  type Item, type ItemForm, type ItemFormOptions, type ItemType
} from '../../services/itemService'
import {
  getDefaultCompany, getItemStockSummary, hasInventoryPermission, stockStatusColor, stockStatusLabel,
  type ItemStockSummary
} from '../../services/inventoryService'
import { formatSalesAmount, hasSalesPermission, salesDocStatusColor, salesDocStatusLabel } from '../../services/salesService'
import { listItemSalesInvoices, type LinkedSalesInvoiceSummary } from '../../services/signatureInvoiceService'
import { formatJalaliDate, formatLocalizedNumber, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ itemId: string | null, kind?: ItemType }>(), { kind: 'product' })
const emit = defineEmits<{ created: [id: string], cancel: [], verifyList: [name: string], busy: [saving: boolean], dirty: [value: boolean] }>()

const route = useRoute()
const item = ref<Item>()
const editing = ref(false)
const loading = ref(false)
const saving = ref(false)
const pricesSaving = ref(false)
const canEdit = ref(false)
const loadError = ref('')
const saveError = ref('')
const optionsError = ref('')
const savedNotice = ref('')
const showOptional = ref(false)
const uncertainCreate = ref(false)
const refresh = ref(0)
const stockSummary = ref<ItemStockSummary>()
const stockError = ref('')
const stockLoading = ref(false)
const stockCanOpen = ref(false)
const stockCanMovements = ref(false)
let stockRequest = 0
const salesAllowed = ref(false)
const salesRows = ref<LinkedSalesInvoiceSummary[]>([])
let salesRequest = 0

watch(item, async (record, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  const request = ++salesRequest
  salesRows.value = []
  salesAllowed.value = false
  if (!record || !record.is_sales_item) return
  try {
    const allowed = await hasSalesPermission('read').catch(() => false)
    if (!current || request !== salesRequest || !allowed) return
    salesAllowed.value = true
    const rows = await listItemSalesInvoices(record.name, 8).catch(() => [] as LinkedSalesInvoiceSummary[])
    if (current && request === salesRequest) salesRows.value = rows
  } catch {
    if (current && request === salesRequest) salesRows.value = []
  }
}, { immediate: true })

const options = reactive<ItemFormOptions>({ itemGroups: [], uoms: [], warehouses: [], defaultCompany: '' })
const form = reactive<ItemForm>({
  item_code: '', item_name: '', item_group: '', stock_uom: '', description: '', image: '', disabled: false,
  is_stock_item: true, is_purchase_item: true, is_sales_item: true, has_serial_no: false, serial_no_series: '',
  default_warehouse: '', default_company: ''
})
const NO_WAREHOUSE = 'warehouse:none'
let editRequest = 0
const { dirty, markClean } = useUnsavedForm(() => form, () => editing.value, () => saving.value)
watch(dirty, value => emit('dirty', value), { flush: 'sync' })


const effectiveType = computed<ItemType>(() => item.value ? itemTypeFromGroup(item.value.item_group) : props.kind)
const isService = computed(() => effectiveType.value === 'service')
const noun = computed(() => itemTypeLabel(effectiveType.value))

const groupOptions = computed(() => {
  const names = [...itemGroupsForType(effectiveType.value, options.itemGroups)]
  if (form.item_group && !names.includes(form.item_group)) names.unshift(form.item_group)
  return names.map(value => ({ value, label: itemGroupLabel(value) }))
})
const groupHint = computed(() => {
  if (optionsError.value) return optionsError.value
  if (!groupOptions.value.length && !loading.value) {
    return isService.value ? 'گروه خدمت در ERPNext تعریف نشده است.' : 'گروه کالا در ERPNext تعریف نشده است.'
  }
  return undefined
})
const uomOptions = computed(() => {
  const names = [...options.uoms]
  if (form.stock_uom && !names.includes(form.stock_uom)) names.unshift(form.stock_uom)
  return names.map(value => ({ value, label: uomLabel(value) }))
})
const warehouseOptions = computed(() => {
  const names = [...options.warehouses]
  if (form.default_warehouse && !names.includes(form.default_warehouse)) names.unshift(form.default_warehouse)
  return [
    { value: NO_WAREHOUSE, label: 'بدون انبار پیش‌فرض' },
    ...names.map(value => ({ value, label: value }))
  ]
})
const warehouseSelection = computed({
  get: () => form.default_warehouse || NO_WAREHOUSE,
  set: (value: string) => { form.default_warehouse = value === NO_WAREHOUSE ? '' : value }
})

const warehouseRows = computed(() => (item.value?.item_defaults ?? [])
  .filter(row => typeof row.default_warehouse === 'string' && row.default_warehouse.trim())
  .map(row => `${row.company}: ${row.default_warehouse}`))
const { onEnter: onCollapseEnter, onLeave: onCollapseLeave, onCancel: onCollapseCancel } = useCollapseMotion()
const itemImage = computed(() => safeItemImage(item.value?.image))
const plainDescription = computed(() => {
  const raw = item.value?.description
  if (!raw) return ''
  if (typeof DOMParser === 'undefined') return raw.replace(/<[^>]*>/g, '').trim()
  return (new DOMParser().parseFromString(raw, 'text/html').body.textContent ?? '').trim()
})

watch(() => form.is_stock_item, value => {
  if (!value) form.has_serial_no = false
})

watch([item, isService], async ([record, service], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  const request = ++stockRequest
  stockSummary.value = undefined
  stockError.value = ''
  stockCanOpen.value = false
  stockCanMovements.value = false
  if (!record || service || !record.is_stock_item) {
    stockLoading.value = false
    return
  }
  stockLoading.value = true
  try {
    const [company, bin, sle] = await Promise.all([
      getDefaultCompany(),
      hasInventoryPermission('Bin', 'read').catch(() => false),
      hasInventoryPermission('Stock Ledger Entry', 'read').catch(() => false)
    ])
    if (!current || request !== stockRequest) return
    if (!bin) return
    stockCanOpen.value = true
    stockCanMovements.value = sle
    const summary = await getItemStockSummary(record.name, company)
    if (current && request === stockRequest) stockSummary.value = summary
  } catch {
    if (current && request === stockRequest) stockError.value = 'موجودی انبار این کالا در حال حاضر در دسترس نیست.'
  } finally {
    if (current && request === stockRequest) stockLoading.value = false
  }
}, { immediate: true })

const stockQuantityText = computed(() => {
  const rows = stockSummary.value?.quantityByUom ?? []
  if (!rows.length) return `۰ ${uomLabel(item.value?.stock_uom ?? '')}`
  return rows.map(entry => `${formatLocalizedNumber(entry.qty) ?? entry.qty} ${uomLabel(entry.uom)}`).join(' · ')
})
const stockRoute = computed(() => ({ name: 'inventory-item-record', params: { id: item.value?.item_code ?? '' } }))
const stockMovementsRoute = computed(() => ({
  name: 'inventory', query: { tab: 'movements', item: item.value?.item_code ?? '' }
}))

watch([() => props.itemId, refresh], async ([id], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  editRequest++
  item.value = undefined
  editing.value = false
  loadError.value = ''
  savedNotice.value = ''
  canEdit.value = false
  loading.value = true
  try {
    if (!id) {
      await startEdit(undefined, () => current)
      return
    }
    const data = await getItem(id)
    if (!current) return
    item.value = data
    canEdit.value = await hasItemPermission('write', id).catch(() => false)
    if (canEdit.value && route.query.edit === '1') await startEdit(data, () => current)
  } catch (error) {
    if (current) loadError.value = itemError(error, 'پروندهٔ کالا یا خدمت بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

async function startEdit(record = item.value, isCurrent = () => true) {
  const request = ++editRequest
  const type = record ? itemTypeFromGroup(record.item_group) : props.kind
  const service = type === 'service'
  saveError.value = ''
  optionsError.value = ''
  uncertainCreate.value = false
  savedNotice.value = ''
  showOptional.value = Boolean(record)
  Object.assign(form, {
    item_code: record?.item_code ?? '',
    item_name: record?.item_name ?? '',
    item_group: record?.item_group ?? '',
    stock_uom: record?.stock_uom ?? '',
    description: record?.description ?? '',
    image: safeItemImage(record?.image) ?? '',
    disabled: Boolean(record?.disabled),
    is_stock_item: service ? false : record ? Boolean(record.is_stock_item) : true,
    is_purchase_item: record ? Boolean(record.is_purchase_item) : true,
    is_sales_item: record ? Boolean(record.is_sales_item) : true,
    has_serial_no: service ? false : record ? Boolean(record.has_serial_no) : false,
    serial_no_series: service ? '' : record?.serial_no_series ?? '',
    default_warehouse: '',
    default_company: ''
  })
  try {
    const loaded = await loadItemFormOptions()
    if (request !== editRequest || !isCurrent()) return
    Object.assign(options, loaded)
    form.default_company = loaded.defaultCompany
    const row = service ? undefined : record?.item_defaults?.find(entry => entry.company === loaded.defaultCompany)
    form.default_warehouse = row?.default_warehouse ?? ''
  } catch {
    if (request !== editRequest || !isCurrent()) return
    optionsError.value = 'فهرست گروه‌ها، واحدها و انبارها بارگیری نشد.'
  }
  if (request !== editRequest || !isCurrent()) return
  markClean()
  editing.value = true
}

function cancelEdit() {
  emit('cancel')
}

function validate(state: ItemForm): FormError[] {
  return itemFormErrors(state, effectiveType.value)
}

async function submit() {
  if (saving.value || uncertainCreate.value) return
  saving.value = true
  emit('busy', true)
  saveError.value = ''
  const previous = item.value
  const type = effectiveType.value
  const label = itemTypeLabel(type)
  try {
    const result = await saveItem(form, previous, type)
    markClean()
    if (!previous) {
      editing.value = false
      emit('created', result.name)
      return
    }
    item.value = result
    editing.value = false
    savedNotice.value = `تغییرات ${label} ذخیره شد.`
    canEdit.value = await hasItemPermission('write', result.name).catch(() => false)
  } catch (error) {
    saveError.value = itemError(error, `ذخیرهٔ ${label} انجام نشد.`)
    if (!previous && isItemSaveUncertain(error)) {
      uncertainCreate.value = true
      emit('verifyList', form.item_name.trim() || form.item_code.trim())
    }
  } finally {
    saving.value = false
    emit('busy', false)
  }
}
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4">
    <FzRecordSkeleton v-if="loading && !editing" label="در حال بارگیری پرونده…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری پرونده" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>

    <FzRecordModal v-slot="{ cancel }" v-model:open="editing" :inline="!item" :dirty="dirty" :saving="saving" wide
      :title="`ویرایش ${noun}`" :description="item?.item_name ?? ''">
      <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="saving" @submit="submit" @error="focusFormError">
        <div class="fz-form-fields space-y-4">
          <fieldset :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">مشخصات پایه</legend>
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-3">
              <UFormField :label="`نام ${noun}`" name="item_name" required class="sm:col-span-2">
                <UInput v-model="form.item_name" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UFormField :label="`کد ${noun}`" name="item_code" required>
                <UInput v-model="form.item_code" dir="ltr" maxlength="140" :disabled="Boolean(item)" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UFormField :label="`گروه ${noun}`" name="item_group" required class="sm:col-span-2" :help="groupHint">
                <USelect
                  v-model="form.item_group" :items="groupOptions" :placeholder="`انتخاب گروه ${noun}`"
                  :disabled="!groupOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                />
              </UFormField>
              <UFormField label="واحد اندازه‌گیری" name="stock_uom" required>
                <USelect
                  v-model="form.stock_uom" :items="uomOptions" placeholder="انتخاب واحد"
                  :disabled="!uomOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                />
              </UFormField>
            </div>
          </fieldset>

          <fieldset :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">خرید و فروش</legend>
            <div class="flex flex-wrap gap-x-6 gap-y-1">
              <UCheckbox v-model="form.is_purchase_item" name="is_purchase_item" label="قابل خرید" class="min-h-11 items-center" />
              <UCheckbox v-model="form.is_sales_item" name="is_sales_item" label="قابل فروش" class="min-h-11 items-center" />
            </div>
          </fieldset>

          <fieldset v-if="!isService" :disabled="saving" class="fz-form-section" data-testid="item-stock-section">
            <legend class="fz-form-legend">انبار و شماره سریال</legend>
            <div class="grid min-w-0 gap-3">
              <UCheckbox v-model="form.is_stock_item" name="is_stock_item" label="کالای انبارشونده" class="min-h-11 items-center" />
              <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
              <div v-if="form.is_stock_item" class="grid min-w-0 gap-3" data-testid="item-stock-settings">
                <UFormField
                  label="انبار پیش‌فرض" name="default_warehouse"
                  :help="form.default_company ? `برای شرکت ${form.default_company}` : 'انبار پیش‌فرض در دسترس نیست.'"
                  class="min-w-0 sm:max-w-sm"
                >
                  <USelect
                    v-model="warehouseSelection" :items="warehouseOptions" :disabled="!form.default_company"
                    class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                  />
                </UFormField>
                <div class="grid min-w-0 items-start gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-4">
                  <UCheckbox v-model="form.has_serial_no" name="has_serial_no" label="دارای شماره سریال" class="min-h-11 items-center" />
                  <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
                  <UFormField v-if="form.has_serial_no" label="الگوی شماره سریال" name="serial_no_series" class="min-w-0 sm:max-w-sm">
                    <UInput v-model="form.serial_no_series" dir="ltr" maxlength="140" placeholder="SN-.###"
                      class="w-full" :ui="{ base: 'min-h-11' }" />
                    <template #help>
                      برای شماره‌گذاری خودکار، مانند <bdi dir="ltr">SN-.###</bdi>. برای ورود دستی خالی بگذارید.
                    </template>
                  </UFormField>
                  </Transition>
                </div>
              </div>
              </Transition>
            </div>
          </fieldset>

          <UButton
            v-if="!item" type="button" color="neutral" variant="ghost" class="fz-touch-target"
            :aria-expanded="showOptional" aria-controls="item-optional-fields"
            :icon="showOptional ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
            :disabled="saving" @click="showOptional = !showOptional"
          >اطلاعات اختیاری</UButton>

          <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
          <fieldset v-if="showOptional" id="item-optional-fields" :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">توضیحات و وضعیت</legend>
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2">
              <UFormField label="شرح" name="description" class="sm:col-span-2">
                <UTextarea v-model="form.description" :rows="3" class="w-full" />
              </UFormField>
              <UFormField
                label="نشانی تصویر محلی" name="image" class="sm:col-span-2"
                help="فقط مسیر ERPNext مانند /files/... یا /private/files/... پذیرفته می‌شود؛ تصاویر خارجی نمایش داده نمی‌شوند."
              >
                <UInput v-model="form.image" dir="ltr" maxlength="500" placeholder="/files/item.png" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UCheckbox v-model="form.disabled" label="غیرفعال" name="disabled" class="min-h-11 items-center sm:col-span-2" />
            </div>
          </fieldset>
          </Transition>

        </div>
        <FzFormActions :submit-label="item ? 'ذخیرهٔ تغییرات' : `ثبت ${noun}`" :saving="saving" :error="saveError" :error-title="`خطا در ذخیرهٔ ${noun}`"
          :uncertain="uncertainCreate ? `نتیجهٔ ثبت نامشخص است. پیش از ثبت دوباره، ${noun} را در فهرست جستجو کنید.` : ''" @cancel="item ? cancel() : cancelEdit()" />
      </UForm>
    </FzRecordModal>

    <template v-if="item && !loading && !loadError">
      <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>
      <FzRecordHeader class="fz-reveal" :title="item.item_name">
        <template #badges>
          <UBadge color="primary" variant="subtle">{{ noun }}</UBadge>
          <UBadge v-if="!isService" color="neutral" variant="subtle">{{ itemKindLabel(item.is_stock_item) }}</UBadge>
          <UBadge :color="item.disabled ? 'neutral' : 'success'" variant="subtle">{{ item.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
        </template>
        <template #subtitle>
          کد {{ noun }} <bdi dir="ltr" class="wrap-anywhere">{{ item.item_code }}</bdi>
        </template>
        <template #actions>
          <UButton v-if="canEdit" icon="i-lucide-pencil" color="neutral" variant="outline"
            class="fz-touch-target" :disabled="pricesSaving" @click="startEdit()">
            ویرایش {{ noun }}
          </UButton>
        </template>
      </FzRecordHeader>

      <div class="grid items-start gap-3 md:grid-cols-2 fz-reveal" style="--fz-reveal-order: 1">
        <FzRecordSection title="مشخصات پایه" icon="i-lucide-package">
          <div class="flex flex-wrap items-start gap-3">
            <img v-if="itemImage" :src="itemImage" :alt="item.item_name"
              class="size-16 shrink-0 rounded-fz-control border border-default object-contain sm:size-20" />
            <dl class="grid min-w-0 flex-1 grid-cols-2 gap-3">
              <FzInfoItem label="گروه">{{ itemGroupLabel(item.item_group) }}</FzInfoItem>
              <FzInfoItem label="واحد اندازه‌گیری">{{ uomLabel(item.stock_uom) }}</FzInfoItem>
            </dl>
          </div>
          <dl v-if="plainDescription">
            <FzInfoItem label="شرح" class="whitespace-pre-wrap">{{ plainDescription }}</FzInfoItem>
          </dl>
        </FzRecordSection>

        <FzRecordSection :title="isService ? 'خرید و فروش' : 'خرید، فروش و موجودی'"
          :icon="isService ? 'i-lucide-shopping-cart' : 'i-lucide-warehouse'">
          <dl class="grid grid-cols-2 gap-3">
            <FzInfoItem label="قابل خرید">{{ item.is_purchase_item ? 'بله' : 'خیر' }}</FzInfoItem>
            <FzInfoItem label="قابل فروش">{{ item.is_sales_item ? 'بله' : 'خیر' }}</FzInfoItem>
            <FzInfoItem v-if="!isService && item.is_stock_item" label="شماره سریال" class="col-span-full">
              <template v-if="item.has_serial_no">
                دارای شماره سریال<template v-if="item.serial_no_series"> · الگو <bdi dir="ltr">{{ item.serial_no_series }}</bdi></template>
              </template>
              <template v-else>بدون شماره سریال</template>
            </FzInfoItem>
            <FzInfoItem v-if="!isService && item.is_stock_item && warehouseRows.length" label="انبار پیش‌فرض" class="col-span-full">
              <span v-for="row in warehouseRows" :key="row" class="block">{{ row }}</span>
            </FzInfoItem>
          </dl>
        </FzRecordSection>
      </div>

      <FzRecordSection v-if="!isService && item.is_stock_item && (stockLoading || stockCanOpen)" class="fz-reveal"
        style="--fz-reveal-order: 2" title="موجودی انبار" icon="i-lucide-warehouse" data-testid="item-inventory-section">
        <template #actions>
          <UButton v-if="stockCanOpen" :to="stockRoute" color="neutral" variant="outline" size="sm"
            class="fz-touch-target" icon="i-lucide-warehouse">پروندهٔ موجودی</UButton>
          <UButton v-if="stockCanMovements" :to="stockMovementsRoute" color="neutral" variant="outline" size="sm"
            class="fz-touch-target" icon="i-lucide-history">گردش کالا</UButton>
        </template>
        <div v-if="stockLoading" role="status" class="fz-skeleton-delayed flex items-center gap-2 text-sm text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" aria-hidden="true" />
          در حال بارگیری موجودی…
        </div>
        <p v-else-if="stockError" class="text-sm text-warning">{{ stockError }}</p>
        <dl v-else-if="stockSummary" class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <FzInfoItem label="موجودی کل" data-testid="item-inventory-quantity">{{ stockQuantityText }}</FzInfoItem>
          <FzInfoItem label="ارزش دفتری" data-testid="item-inventory-book-value">{{ formatRialAsToman(stockSummary.bookValue) }}</FzInfoItem>
          <FzInfoItem label="انبارهای دارای موجودی">{{ toPersianDigits(stockSummary.warehouseCount) }}</FzInfoItem>
          <FzInfoItem label="وضعیت">
            <UBadge :color="stockStatusColor(stockSummary.status)" variant="subtle">{{ stockStatusLabel(stockSummary.status) }}</UBadge>
          </FzInfoItem>
        </dl>
      </FzRecordSection>

      <ItemPrices class="fz-reveal" style="--fz-reveal-order: 3" :key="item.name" :item="item" :noun="noun" @busy="pricesSaving = $event" />

      <FzRecordSection v-if="item.is_sales_item && salesAllowed && salesRows.length" class="fz-reveal"
        style="--fz-reveal-order: 4" title="فاکتورهای فروش مرتبط" icon="i-lucide-receipt" data-testid="item-sales-section">
        <ul class="divide-y divide-default text-sm">
          <li v-for="inv in salesRows" :key="inv.name" class="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <RouterLink :to="{ name: 'sales-record', params: { id: inv.name } }" class="font-medium text-primary hover:underline">
                  <bdi dir="ltr">{{ inv.name }}</bdi>
                </RouterLink>
                <UBadge :color="salesDocStatusColor(inv)" variant="subtle" size="sm">{{ salesDocStatusLabel(inv) }}</UBadge>
              </div>
              <p class="text-xs text-muted">
                {{ inv.customer_name || inv.customer || '—' }} · {{ inv.posting_date ? formatJalaliDate(inv.posting_date) : '—' }}
              </p>
            </div>
            <span class="font-medium tabular-nums">{{ formatSalesAmount(inv.grand_total, inv.currency) }}</span>
          </li>
        </ul>
      </FzRecordSection>
    </template>
  </section>
</template>
