<script setup lang="ts">
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import { focusFormError } from '../../composables/focusFormError'
import { computed, reactive, ref, watch } from 'vue'
import type { FormError } from '@nuxt/ui'
import ItemPrices from './ItemPrices.vue'
import {
  hasItemPermission, itemError, itemFormErrors, itemGroupLabel, itemKindLabel, isItemSaveUncertain,
  loadItemFormOptions, safeItemImage, saveItem, getItem, uomLabel,
  type Item, type ItemForm, type ItemFormOptions
} from '../../services/itemService'

const props = withDefaults(defineProps<{ itemId: string | null, preset?: 'stock' | 'non_stock' }>(), { preset: 'stock' })
const emit = defineEmits<{ created: [id: string], cancel: [], verifyList: [name: string], busy: [saving: boolean], dirty: [value: boolean] }>()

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


const groupOptions = computed(() => {
  const names = [...options.itemGroups]
  if (form.item_group && !names.includes(form.item_group)) names.unshift(form.item_group)
  return names.map(value => ({ value, label: itemGroupLabel(value) }))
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
  } catch (error) {
    if (current) loadError.value = itemError(error, 'پروندهٔ کالا یا خدمت بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

async function startEdit(record = item.value, isCurrent = () => true) {
  const request = ++editRequest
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
    is_stock_item: record ? Boolean(record.is_stock_item) : props.preset !== 'non_stock',
    is_purchase_item: record ? Boolean(record.is_purchase_item) : true,
    is_sales_item: record ? Boolean(record.is_sales_item) : true,
    has_serial_no: record ? Boolean(record.has_serial_no) : false,
    serial_no_series: record?.serial_no_series ?? '',
    default_warehouse: '',
    default_company: ''
  })
  try {
    const loaded = await loadItemFormOptions()
    if (request !== editRequest || !isCurrent()) return
    Object.assign(options, loaded)
    form.default_company = loaded.defaultCompany
    const row = record?.item_defaults?.find(entry => entry.company === loaded.defaultCompany)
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
  return itemFormErrors(state)
}

async function submit() {
  if (saving.value || uncertainCreate.value) return
  saving.value = true
  emit('busy', true)
  saveError.value = ''
  const previous = item.value
  try {
    const result = await saveItem(form, previous)
    markClean()
    if (!previous) {
      editing.value = false
      emit('created', result.name)
      return
    }
    item.value = result
    editing.value = false
    savedNotice.value = 'تغییرات کالا یا خدمت ذخیره شد.'
    canEdit.value = await hasItemPermission('write', result.name).catch(() => false)
  } catch (error) {
    saveError.value = itemError(error, 'ذخیرهٔ کالا یا خدمت انجام نشد.')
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
    <p v-if="loading && !editing" role="status" class="text-sm text-muted">در حال بارگیری پرونده…</p>
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری پرونده" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>

    <FzRecordModal v-slot="{ cancel }" v-model:open="editing" :inline="!item" :dirty="dirty" :saving="saving" wide
      title="ویرایش کالا یا خدمت" :description="item?.item_name ?? ''">
      <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="saving" @submit="submit" @error="focusFormError">
        <div class="fz-form-fields space-y-4">
          <fieldset :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">مشخصات پایه</legend>
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-3">
              <UFormField label="نام کالا یا خدمت" name="item_name" required class="sm:col-span-2">
                <UInput v-model="form.item_name" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UFormField label="کد کالا یا خدمت" name="item_code" required>
                <UInput v-model="form.item_code" dir="ltr" maxlength="140" :disabled="Boolean(item)" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UFormField label="گروه کالا یا خدمت" name="item_group" required class="sm:col-span-2" :help="optionsError || undefined">
                <USelect
                  v-model="form.item_group" :items="groupOptions" placeholder="انتخاب گروه"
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

          <fieldset :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">انبار و شماره سریال</legend>
            <div class="grid min-w-0 gap-3">
              <UCheckbox v-model="form.is_stock_item" name="is_stock_item" label="کالای انبارشونده" class="min-h-11 items-center" />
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
                  <UFormField v-if="form.has_serial_no" label="الگوی شماره سریال" name="serial_no_series" class="min-w-0 sm:max-w-sm">
                    <UInput v-model="form.serial_no_series" dir="ltr" maxlength="140" placeholder="SN-.###"
                      class="w-full" :ui="{ base: 'min-h-11' }" />
                    <template #help>
                      برای شماره‌گذاری خودکار، مانند <bdi dir="ltr">SN-.###</bdi>. برای ورود دستی خالی بگذارید.
                    </template>
                  </UFormField>
                </div>
              </div>
            </div>
          </fieldset>

          <UButton
            v-if="!item" type="button" color="neutral" variant="ghost" class="fz-touch-target"
            :aria-expanded="showOptional" aria-controls="item-optional-fields"
            :icon="showOptional ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
            :disabled="saving" @click="showOptional = !showOptional"
          >اطلاعات اختیاری</UButton>

          <fieldset v-show="showOptional" id="item-optional-fields" :disabled="saving" class="fz-form-section">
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

        </div>
        <FzFormActions :submit-label="item ? 'ذخیرهٔ تغییرات' : 'ثبت کالا یا خدمت'" :saving="saving" :error="saveError" error-title="خطا در ذخیرهٔ کالا یا خدمت"
          :uncertain="uncertainCreate ? 'نتیجهٔ ثبت نامشخص است. پیش از ثبت دوباره، کالا یا خدمت را در فهرست جستجو کنید.' : ''" @cancel="item ? cancel() : cancelEdit()" />
      </UForm>
    </FzRecordModal>

    <template v-if="item && !loading && !loadError">
      <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>
      <FzRecordHeader :title="item.item_name">
        <template #badges>
          <UBadge color="primary" variant="subtle">{{ itemKindLabel(item.is_stock_item) }}</UBadge>
          <UBadge :color="item.disabled ? 'neutral' : 'success'" variant="subtle">{{ item.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
        </template>
        <template #subtitle>
          کد کالا یا خدمت <bdi dir="ltr" class="wrap-anywhere">{{ item.item_code }}</bdi>
        </template>
        <template #actions>
          <UButton v-if="canEdit" icon="i-lucide-pencil" color="neutral" variant="outline"
            class="fz-touch-target" :disabled="pricesSaving" @click="startEdit()">
            ویرایش کالا یا خدمت
          </UButton>
        </template>
      </FzRecordHeader>

      <div class="grid items-start gap-3 md:grid-cols-2">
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

        <FzRecordSection title="خرید، فروش و موجودی" icon="i-lucide-warehouse">
          <dl class="grid grid-cols-2 gap-3">
            <FzInfoItem label="قابل خرید">{{ item.is_purchase_item ? 'بله' : 'خیر' }}</FzInfoItem>
            <FzInfoItem label="قابل فروش">{{ item.is_sales_item ? 'بله' : 'خیر' }}</FzInfoItem>
            <FzInfoItem v-if="item.is_stock_item" label="شماره سریال" class="col-span-full">
              <template v-if="item.has_serial_no">
                دارای شماره سریال<template v-if="item.serial_no_series"> · الگو <bdi dir="ltr">{{ item.serial_no_series }}</bdi></template>
              </template>
              <template v-else>بدون شماره سریال</template>
            </FzInfoItem>
            <FzInfoItem v-if="item.is_stock_item && warehouseRows.length" label="انبار پیش‌فرض" class="col-span-full">
              <span v-for="row in warehouseRows" :key="row" class="block">{{ row }}</span>
            </FzInfoItem>
          </dl>
        </FzRecordSection>
      </div>

      <ItemPrices :key="item.name" :item="item" @busy="pricesSaving = $event" />
    </template>
  </section>
</template>
