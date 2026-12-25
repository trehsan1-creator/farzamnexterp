<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzAmountInput from '../farzam/FzAmountInput.vue'
import FzConfirmDialog from '../farzam/FzConfirmDialog.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../farzam/FzRecordSkeleton.vue'
import SerialBulkInput from '../farzam/SerialBulkInput.vue'
import { focusFormError } from '../../composables/focusFormError'
import { confirmDiscard, useUnsavedForm } from '../../composables/useUnsavedForm'
import { formatRialAsToman, todayIso, uomLabel } from '../../services/itemService'
import {
  cancelStockOperation, checkOperationAvailability, deleteStockOperation, emptyInventoryContext, emptyOperationItem,
  getStockOperation, hasInventoryPermission, inventoryError, loadInventoryContext, newStockOperationForm,
  operationFormErrors, operationStatusColor, operationStatusLabel, operationSubmissionIssues,
  requiredSerialCount, saveStockOperation, STOCK_OPERATION_KINDS, stockOperationDoctype, stockOperationFromDocument,
  submitStockOperation,
  type InventoryContext, type OperationItemForm, type StockOperationDocument, type StockOperationForm,
  type StockOperationKind
} from '../../services/inventoryService'
import { formatJalaliDate, formatLocalizedNumber, parseLocalizedNumber, toPersianDigits } from '../../utils/localization'

const props = defineProps<{ kind: string; operationId: string }>()
const router = useRouter()
const route = useRoute()

const operationKind = computed<StockOperationKind | null>(() =>
  STOCK_OPERATION_KINDS.find(entry => entry.kind === props.kind)?.kind ?? null)
const context = ref<InventoryContext>(emptyInventoryContext())
const contextLoaded = ref(false)
const contextLoading = ref(false)
const contextError = ref('')
const documentRecord = ref<StockOperationDocument>()
const form = ref<StockOperationForm>(newStockOperationForm(operationKind.value ?? 'receipt', context.value, todayIso()))
const editing = ref(false)
const loading = ref(true)
const saving = ref(false)
const submitting = ref(false)
const deleting = ref(false)
const cancelling = ref(false)
const loadError = ref('')
const saveError = ref('')
const submitError = ref('')
const cancelError = ref('')
const savedNotice = ref('')
const canEdit = ref(false)
const canSubmit = ref(false)
const canDelete = ref(false)
const canCancel = ref(false)
const refresh = ref(0)
const submitOpen = ref(false)
const deleteOpen = ref(false)
const cancelOpen = ref(false)
const deleteError = ref('')
let contextPromise: Promise<boolean> | null = null
let contextGeneration = 0
let skipNextLoadFor = ''
const { dirty, markClean } = useUnsavedForm(() => form.value, () => editing.value, () => saving.value || submitting.value)

const kindMeta = computed(() => STOCK_OPERATION_KINDS.find(entry => entry.kind === operationKind.value))
const title = computed(() => kindMeta.value?.label ?? 'سند انبار')
const formBusy = computed(() => saving.value || contextLoading.value)
const isReconciliation = computed(() => operationKind.value === 'reconciliation')

function withCurrent(options: string[], current: string) {
  const values = options.map(value => ({ value, label: value }))
  if (current && !options.includes(current)) values.unshift({ value: current, label: current })
  return values
}
const fromOptions = computed(() => withCurrent(context.value.operationWarehouses, form.value.fromWarehouse))
const toOptions = computed(() => withCurrent(context.value.operationWarehouses, form.value.toWarehouse))
const singleOptions = computed(() => withCurrent(context.value.operationWarehouses, form.value.warehouse))
const itemOptions = computed(() => {
  const options = context.value.items.map(item => ({ value: item.name, label: `${item.item_name} · ${item.name}` }))
  for (const row of form.value.items) {
    if (row.item_code && !context.value.items.some(item => item.name === row.item_code)) {
      options.push({ value: row.item_code, label: `${row.item_name || row.item_code} · ${row.item_code}` })
    }
  }
  return options
})
const contextIssues = computed(() => contextLoaded.value
  ? [...new Set([...context.value.warnings, ...context.value.financialIssues])] : [])
const submissionIssues = computed(() => documentRecord.value && contextLoaded.value && operationKind.value
  ? operationSubmissionIssues(formFor(documentRecord.value), context.value) : [])
const menuItems = computed(() => [
  [{
    label: 'بازگشت به عملیات انبار', icon: 'i-lucide-list',
    onSelect: () => { void router.push({ name: 'inventory', query: { tab: 'operations' } }) }
  }],
  ...(canDelete.value ? [[{
    label: 'حذف پیش‌نویس', icon: 'i-lucide-trash', color: 'error' as const,
    onSelect: () => { deleteError.value = ''; deleteOpen.value = true }
  }]] : [])
])

function formFor(document: StockOperationDocument): StockOperationForm {
  const data = stockOperationFromDocument(operationKind.value ?? 'receipt', document, context.value)
  for (const item of data.items) {
    const choice = context.value.items.find(entry => entry.name === item.item_code)
    if (choice?.has_serial_no) item.has_serial_no = 1
  }
  return data
}

async function ensureContext(): Promise<boolean> {
  if (contextLoaded.value) return true
  if (!contextPromise) {
    const generation = contextGeneration
    contextLoading.value = true
    contextPromise = (async () => {
      try {
        const data = await loadInventoryContext()
        if (generation !== contextGeneration) return false
        context.value = data
        contextLoaded.value = true
        contextError.value = ''
        return true
      } catch (error) {
        if (generation === contextGeneration) {
          contextError.value = inventoryError(error, 'تنظیمات و گزینه‌های انبار بارگیری نشد.')
        }
        return false
      } finally {
        if (generation === contextGeneration) {
          contextLoading.value = false
          contextPromise = null
        }
      }
    })()
  }
  return contextPromise
}

watch([() => props.kind, () => props.operationId, refresh], async ([, id], _, onCleanup) => {
  if (skipNextLoadFor && skipNextLoadFor === id) {
    skipNextLoadFor = ''
    return
  }
  let current = true
  onCleanup(() => { current = false })
  contextGeneration++
  contextPromise = null
  loading.value = true
  editing.value = false
  loadError.value = ''
  saveError.value = ''
  submitError.value = ''
  cancelError.value = ''
  savedNotice.value = ''
  documentRecord.value = undefined
  canEdit.value = false
  canSubmit.value = false
  canDelete.value = false
  canCancel.value = false
  contextLoaded.value = false
  context.value = emptyInventoryContext()
  const kind = operationKind.value
  if (!kind) {
    loadError.value = 'نوع عملیات انبار نامعتبر است.'
    loading.value = false
    return
  }
  form.value = newStockOperationForm(kind, context.value, todayIso())
  try {
    if (id === 'new') {
      const allowed = await hasInventoryPermission(stockOperationDoctype(kind), 'create').catch(() => false)
      if (!current) return
      if (!allowed) throw new Error('مجوز ثبت این عملیات انبار را ندارید.')
      const loaded = await ensureContext()
      if (!current) return
      if (!loaded) throw new Error(contextError.value || 'تنظیمات انبار بارگیری نشد.')
      form.value = newStockOperationForm(kind, context.value, todayIso())
      editing.value = true
      markClean()
    } else {
      const data = await getStockOperation(kind, id)
      if (!current) return
      documentRecord.value = data
      await ensureContext()
      if (!current) return
      form.value = formFor(data)
      const [write, submit, remove, cancel] = await Promise.all([
        hasInventoryPermission(stockOperationDoctype(kind), 'write', id).catch(() => false),
        hasInventoryPermission(stockOperationDoctype(kind), 'submit', id).catch(() => false),
        hasInventoryPermission(stockOperationDoctype(kind), 'delete', id).catch(() => false),
        hasInventoryPermission(stockOperationDoctype(kind), 'cancel', id).catch(() => false)
      ])
      if (!current) return
      const editable = data.docstatus === 0
      canEdit.value = write && editable
      canSubmit.value = submit && editable
      canDelete.value = remove && editable
      canCancel.value = cancel && data.docstatus === 1
      if (route.query.edit === '1' && canEdit.value) await startEdit()
    }
  } catch (error) {
    if (current) loadError.value = inventoryError(error, id === 'new' ? 'فرم عملیات انبار بارگیری نشد.' : 'سند انبار بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

watch(editing, value => {
  if (!value && documentRecord.value && !saving.value) {
    form.value = formFor(documentRecord.value)
    saveError.value = ''
    markClean()
  }
})

async function startEdit() {
  if (!documentRecord.value || !canEdit.value || saving.value || editing.value) return
  saveError.value = ''
  const loaded = await ensureContext()
  if (!loaded) {
    saveError.value = contextError.value || 'تنظیمات انبار بارگیری نشد.'
    return
  }
  form.value = formFor(documentRecord.value)
  editing.value = true
  markClean()
}

function cancelEdit(closeModal: () => void) {
  if (documentRecord.value) {
    closeModal()
    return
  }
  if (!dirty.value || confirmDiscard()) void router.push({ name: 'inventory', query: { tab: 'operations' } })
}

function addItem() {
  form.value.items.push(emptyOperationItem({
    qty: isReconciliation.value ? '0' : '1',
    expense_account: operationKind.value === 'issue' ? context.value.defaultExpenseAccount : context.value.stockAdjustmentAccount,
    cost_center: context.value.costCenter
  }))
}

function removeItem(index: number) {
  form.value.items.splice(index, 1)
}

function updateRow(index: number, patch: Partial<OperationItemForm>) {
  const row = form.value.items[index]
  if (row) form.value.items[index] = { ...row, ...patch }
}

function selectItem(index: number, itemCode: string) {
  const row = form.value.items[index]
  if (!row || !itemCode) return
  const choice = context.value.items.find(entry => entry.name === itemCode)
  const same = row.item_code === itemCode
  const stockUom = choice?.stock_uom ?? ''
  updateRow(index, {
    item_code: itemCode,
    item_name: choice?.item_name ?? itemCode,
    stock_uom: stockUom,
    uom: stockUom,
    conversion_factor: '1',
    has_serial_no: choice?.has_serial_no ? 1 : 0,
    serial_no: same ? row.serial_no : '',
    rate_toman: same ? row.rate_toman : '',
    uom_options: stockUom ? [{ uom: stockUom, conversion_factor: 1 }] : []
  })
}

function serialRequired(row: OperationItemForm): number | null {
  if (isReconciliation.value) {
    const qty = parseLocalizedNumber(row.qty)
    if (qty === null || qty.startsWith('-')) return null
    const value = Number(qty)
    return Number.isInteger(value) && value >= 0 ? value : null
  }
  return requiredSerialCount(row.qty, row.conversion_factor || '1')
}

function validate(state: StockOperationForm) {
  return operationFormErrors(state)
}

async function save() {
  if (saving.value || formBusy.value || !editing.value || !operationKind.value) return
  saving.value = true
  saveError.value = ''
  const previous = documentRecord.value
  const kind = operationKind.value
  try {
    const result = await saveStockOperation(form.value, context.value, previous)
    const isNew = !previous
    documentRecord.value = result
    form.value = formFor(result)
    editing.value = false
    const editable = result.docstatus === 0
    const [write, submit, remove] = await Promise.all([
      editable ? hasInventoryPermission(stockOperationDoctype(kind), 'write', result.name).catch(() => false) : Promise.resolve(false),
      editable ? hasInventoryPermission(stockOperationDoctype(kind), 'submit', result.name).catch(() => false) : Promise.resolve(false),
      editable ? hasInventoryPermission(stockOperationDoctype(kind), 'delete', result.name).catch(() => false) : Promise.resolve(false)
    ])
    canEdit.value = write
    canSubmit.value = submit
    canDelete.value = remove
    canCancel.value = false
    markClean()
    savedNotice.value = `سند «${result.name}» ذخیره شد.`
    if (isNew) {
      skipNextLoadFor = result.name
      await router.replace({ name: 'inventory-operation', params: { kind, id: result.name } })
    }
  } catch (error) {
    saveError.value = inventoryError(error, 'ذخیرهٔ سند انبار انجام نشد.')
  } finally {
    saving.value = false
  }
}

async function requestSubmit() {
  if (!documentRecord.value || !operationKind.value || dirty.value || editing.value || submitting.value) return
  submitError.value = ''
  saveError.value = ''
  const loaded = await ensureContext()
  if (!loaded) {
    submitError.value = contextError.value || 'برای ثبت نهایی، تنظیمات انبار باید از ERPNext بارگیری شود.'
    return
  }
  const state = formFor(documentRecord.value)
  const issues = operationSubmissionIssues(state, context.value)
  if (issues.length) {
    submitError.value = issues.join(' ')
    return
  }
  try {
    const availability = await checkOperationAvailability(state, context.value)
    if (availability.length) {
      submitError.value = availability.join(' ')
      return
    }
  } catch (error) {
    submitError.value = inventoryError(error, 'بررسی موجودی و سریال‌های انبار انجام نشد.')
    return
  }
  submitOpen.value = true
}

async function confirmSubmit() {
  if (!documentRecord.value || !operationKind.value || submitting.value) return
  submitting.value = true
  submitError.value = ''
  try {
    const result = await submitStockOperation(operationKind.value, documentRecord.value)
    documentRecord.value = result
    form.value = formFor(result)
    canEdit.value = false
    canSubmit.value = false
    canDelete.value = false
    canCancel.value = result.docstatus === 1 && await hasInventoryPermission(
      stockOperationDoctype(operationKind.value), 'cancel', result.name
    ).catch(() => false)
    submitOpen.value = false
    savedNotice.value = `سند با وضعیت «${operationStatusLabel(result.docstatus)}» ثبت نهایی شد و موجودی توسط ERPNext به‌روزرسانی شد.`
  } catch (error) {
    submitError.value = inventoryError(error, 'ثبت نهایی سند انبار انجام نشد.')
  } finally {
    submitting.value = false
  }
}

function requestCancel() {
  cancelError.value = ''
  cancelOpen.value = true
}

async function confirmCancel() {
  if (!documentRecord.value || !operationKind.value || cancelling.value) return
  cancelling.value = true
  cancelError.value = ''
  try {
    const kind = operationKind.value
    const name = documentRecord.value.name
    await cancelStockOperation(kind, name)
    const fresh = await getStockOperation(kind, name).catch(() => null)
    if (fresh) {
      documentRecord.value = fresh
      form.value = formFor(fresh)
    }
    canEdit.value = false
    canSubmit.value = false
    canDelete.value = false
    canCancel.value = false
    cancelOpen.value = false
    savedNotice.value = 'سند لغو شد و اثر انبار آن توسط ERPNext برگردانده شد.'
  } catch (error) {
    cancelError.value = inventoryError(error, 'لغو سند انبار انجام نشد.')
  } finally {
    cancelling.value = false
  }
}

async function confirmDelete() {
  if (!documentRecord.value || !operationKind.value || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteStockOperation(operationKind.value, documentRecord.value)
    deleteOpen.value = false
    await router.push({ name: 'inventory', query: { tab: 'operations' } })
  } catch (error) {
    deleteError.value = inventoryError(error, 'حذف پیش‌نویس سند انبار انجام نشد.')
  } finally {
    deleting.value = false
  }
}

const numberText = (value: unknown) => typeof value === 'string' || typeof value === 'number'
  ? formatLocalizedNumber(value) ?? String(value) : '—'
const rateText = (value: unknown) => {
  if (value === null || value === undefined || value === '') return '—'
  const numeric = Number(value)
  return Number.isFinite(numeric) ? formatRialAsToman(numeric) : '—'
}
const serialLines = (value?: string | null) => (value ?? '').split(/[\r\n,;]+/).map(line => line.trim()).filter(Boolean)
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4" data-testid="inventory-operation-page">
    <FzRecordSkeleton v-if="loading" :label="operationId === 'new' ? 'در حال آماده‌سازی فرم عملیات انبار…' : 'در حال بارگیری سند انبار…'" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری سند انبار" :description="loadError" color="error" variant="subtle" />
      <div class="flex flex-wrap gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
        <UButton :to="{ name: 'inventory', query: { tab: 'operations' } }" color="neutral" variant="ghost" class="fz-touch-target">
          بازگشت به عملیات انبار
        </UButton>
      </div>
    </div>

    <template v-else>
      <FzRecordModal v-slot="{ cancel }" v-model:open="editing" :inline="!documentRecord" :dirty="dirty" :saving="formBusy" fluid
        :title="documentRecord ? `ویرایش ${title}` : `${title} جدید`"
        :description="documentRecord?.name ?? 'پیش‌نویس؛ موجودی فقط پس از ثبت نهایی توسط ERPNext تغییر می‌کند.'">
        <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="formBusy" @submit="save" @error="focusFormError">
          <div class="fz-form-fields space-y-4">
            <FzRecordHeader v-if="!documentRecord" :title="`${title} جدید`">
              <template #badges><UBadge color="neutral" variant="subtle">پیش‌نویس</UBadge></template>
            </FzRecordHeader>
            <UAlert v-if="contextIssues.length" color="warning" variant="subtle" title="بررسی تنظیمات انبار"
              :description="`${contextIssues.join(' ')} ذخیرهٔ پیش‌نویس تا حد امکان فعال است؛ ثبت نهایی نیازمند رفع نواقص مرتبط است.`" />
            <UAlert v-if="saveError" role="alert" title="خطا در ذخیرهٔ سند انبار" :description="saveError" color="error" variant="subtle" />

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">اطلاعات سند</legend>
              <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <UFormField label="تاریخ عملیات" name="date" required>
                  <FzDateInput v-model="form.date" />
                </UFormField>
                <UFormField v-if="operationKind === 'receipt'" label="انبار مقصد" name="toWarehouse" required>
                  <USelect v-model="form.toWarehouse" :items="toOptions" placeholder="انتخاب انبار مقصد"
                    :disabled="!toOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <UFormField v-if="operationKind === 'issue'" label="انبار مبدأ" name="fromWarehouse" required>
                  <USelect v-model="form.fromWarehouse" :items="fromOptions" placeholder="انتخاب انبار مبدأ"
                    :disabled="!fromOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <template v-if="operationKind === 'transfer'">
                  <UFormField label="از انبار (مبدأ)" name="fromWarehouse" required>
                    <USelect v-model="form.fromWarehouse" :items="fromOptions" placeholder="انتخاب انبار مبدأ"
                      :disabled="!fromOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                  </UFormField>
                  <UFormField label="به انبار (مقصد)" name="toWarehouse" required>
                    <USelect v-model="form.toWarehouse" :items="toOptions" placeholder="انتخاب انبار مقصد"
                      :disabled="!toOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                  </UFormField>
                </template>
                <UFormField v-if="operationKind === 'reconciliation'" label="انبار اصلاح موجودی" name="warehouse" required>
                  <USelect v-model="form.warehouse" :items="singleOptions" placeholder="انتخاب انبار"
                    :disabled="!singleOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <UFormField label="توضیحات یا دلیل (اختیاری)" name="remarks" class="sm:col-span-2 lg:col-span-3">
                  <UTextarea v-model="form.remarks" :rows="2" maxlength="500" autoresize class="w-full" />
                </UFormField>
              </div>
              <p v-if="operationKind === 'receipt'" class="mt-2 text-xs text-muted">
                با ثبت نهایی، موجودی انبار مقصد افزایش می‌یابد و ارزش واحد واردشده مبنای ارزش‌گذاری ERPNext است.
              </p>
              <p v-else-if="operationKind === 'issue'" class="mt-2 text-xs text-muted">
                با ثبت نهایی، موجودی از انبار مبدأ کسر می‌شود؛ ERPNext اجازهٔ خروج بیش از موجودی یا سریال ناموجود را نمی‌دهد.
              </p>
              <p v-else-if="operationKind === 'transfer'" class="mt-2 text-xs text-muted">
                با ثبت نهایی، همان مقدار از انبار مبدأ کسر و به انبار مقصد منتقل می‌شود.
              </p>
              <p v-else class="mt-2 text-xs text-muted">
                مقدار واردشده موجودی واقعی شمارش‌شده است؛ ERPNext اختلاف با موجودی سیستم را محاسبه و ثبت می‌کند.
              </p>
            </fieldset>

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">اقلام</legend>
              <div class="space-y-3" data-testid="operation-items">
                <article v-for="(row, index) in form.items" :key="row.key"
                  class="grid min-w-0 gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_7rem_7rem_minmax(0,1fr)_2.75rem] lg:items-start"
                  :data-testid="`operation-item-${index}`">
                  <UFormField label="کالا" :name="`item_code_${index}`" required class="min-w-0">
                    <USelectMenu :model-value="row.item_code" :items="itemOptions" value-key="value"
                      placeholder="انتخاب کالای انبارشونده" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                      :disabled="formBusy || !itemOptions.length"
                      @update:model-value="selectItem(index, String($event ?? ''))" />
                  </UFormField>
                  <UFormField :label="isReconciliation ? 'موجودی شمارش‌شده' : 'مقدار'" :name="`qty_${index}`" required>
                    <UInput :model-value="row.qty" inputmode="decimal" dir="ltr" maxlength="30" :disabled="formBusy"
                      class="w-full" :ui="{ base: 'min-h-11' }" @update:model-value="updateRow(index, { qty: String($event ?? '') })" />
                  </UFormField>
                  <div class="min-w-0">
                    <p class="mb-1 text-xs font-medium text-default">واحد</p>
                    <p class="flex min-h-11 items-center text-sm text-default">{{ row.uom || row.stock_uom ? uomLabel(row.uom || row.stock_uom) : '—' }}</p>
                  </div>
                  <UFormField v-if="operationKind === 'receipt'" label="ارزش واحد (تومان)" :name="`rate_${index}`" required>
                    <FzAmountInput :model-value="row.rate_toman" :disabled="formBusy"
                      @update:model-value="updateRow(index, { rate_toman: $event })" />
                  </UFormField>
                  <UFormField v-else-if="isReconciliation" label="ارزش واحد (تومان، اختیاری)" :name="`rate_${index}`"
                    help="اگر خالی باشد، ERPNext ارزش‌گذاری را بر اساس داده‌های موجود تعیین می‌کند.">
                    <FzAmountInput :model-value="row.rate_toman" :disabled="formBusy"
                      @update:model-value="updateRow(index, { rate_toman: $event })" />
                  </UFormField>
                  <div v-else class="hidden lg:block" aria-hidden="true" />
                  <div class="flex items-end justify-end lg:items-start">
                    <UTooltip :text="`حذف قلم ${index + 1}`">
                      <UButton icon="i-lucide-trash" color="error" variant="ghost" class="size-11 justify-center"
                        :aria-label="`حذف قلم ${index + 1}`" :disabled="formBusy" @click="removeItem(index)" />
                    </UTooltip>
                  </div>
                  <div v-if="row.item_code && row.has_serial_no === 1" class="min-w-0 sm:col-span-2 lg:col-span-5">
                    <SerialBulkInput :model-value="row.serial_no" :required-count="serialRequired(row)" :disabled="formBusy"
                      :label="isReconciliation ? 'شماره سریال‌های موجودی شمارش‌شده' : 'شماره سریال‌ها'"
                      :name="`serial_${index}`" :test-id="`operation-serial-${index}`"
                      @update:model-value="updateRow(index, { serial_no: $event })" />
                  </div>
                </article>
                <p v-if="!form.items.length" role="status" class="rounded-fz-panel border border-dashed border-default p-4 text-sm text-muted">
                  هنوز قلمی به این سند اضافه نشده است.
                </p>
                <div class="flex flex-wrap gap-2">
                  <UButton type="button" icon="i-lucide-plus" color="neutral" variant="outline" class="fz-touch-target"
                    :disabled="formBusy" @click="addItem">
                    افزودن قلم
                  </UButton>
                </div>
              </div>
            </fieldset>
          </div>
          <FzFormActions :submit-label="documentRecord ? 'ذخیرهٔ تغییرات' : 'ذخیرهٔ پیش‌نویس'" :saving="formBusy"
            :error="saveError" error-title="خطا در ذخیرهٔ سند انبار" @cancel="cancelEdit(cancel)" />
        </UForm>
      </FzRecordModal>

      <template v-if="documentRecord">
        <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>
        <FzRecordHeader class="fz-reveal" :title="title">
          <template #badges>
            <UBadge :color="operationStatusColor(documentRecord.docstatus)" variant="subtle">
              {{ operationStatusLabel(documentRecord.docstatus) }}
            </UBadge>
          </template>
          <template #subtitle>
            <bdi dir="ltr" class="wrap-anywhere">{{ documentRecord.name }}</bdi> ·
            {{ documentRecord.posting_date ? formatJalaliDate(documentRecord.posting_date) : '—' }}
          </template>
          <template #actions>
            <UTooltip v-if="canEdit" text="ویرایش سند">
              <UButton icon="i-lucide-pencil" color="neutral" variant="outline" class="fz-touch-target justify-center"
                aria-label="ویرایش سند" :disabled="dirty || editing || saving || submitting || cancelling || deleting"
                @click="startEdit" />
            </UTooltip>
            <UButton v-if="canSubmit" icon="i-lucide-check" class="fz-touch-target"
              :disabled="dirty || editing || submitting || saving || cancelling || deleting" @click="requestSubmit">
              ثبت نهایی
            </UButton>
            <UButton v-if="canCancel" icon="i-lucide-undo-2" color="error" variant="outline" class="fz-touch-target"
              :disabled="dirty || editing || submitting || saving || cancelling || deleting" @click="requestCancel">
              لغو سند
            </UButton>
            <UDropdownMenu :items="menuItems">
              <UButton icon="i-lucide-ellipsis" color="neutral" variant="ghost" class="fz-touch-target justify-center"
                aria-label="عملیات سند انبار" />
            </UDropdownMenu>
          </template>
        </FzRecordHeader>

        <UAlert v-if="saveError || submitError || cancelError" role="alert" title="عملیات سند انبار انجام نشد"
          :description="submitError || cancelError || saveError" color="error" variant="subtle" />
        <UAlert v-else-if="canSubmit && contextLoaded && submissionIssues.length" color="warning" variant="subtle"
          title="ثبت نهایی تا رفع تنظیمات یا خطاهای زیر مسدود است" :description="submissionIssues.join(' ')" />

        <div class="grid items-start gap-3 lg:grid-cols-2 fz-reveal" style="--fz-reveal-order: 1">
          <FzRecordSection title="اطلاعات سند" :icon="kindMeta?.icon || 'i-lucide-file-text'">
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
              <FzInfoItem label="تاریخ عملیات">{{ documentRecord.posting_date ? formatJalaliDate(documentRecord.posting_date) : '—' }}</FzInfoItem>
              <FzInfoItem label="وضعیت">{{ operationStatusLabel(documentRecord.docstatus) }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.from_warehouse" label="انبار مبدأ">{{ documentRecord.from_warehouse }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.to_warehouse" label="انبار مقصد">{{ documentRecord.to_warehouse }}</FzInfoItem>
              <FzInfoItem v-if="isReconciliation && (documentRecord.set_warehouse || form.warehouse)" label="انبار">
                {{ documentRecord.set_warehouse || form.warehouse }}
              </FzInfoItem>
              <FzInfoItem v-if="documentRecord.remarks" label="توضیحات" class="col-span-full">
                <span class="whitespace-pre-line">{{ documentRecord.remarks }}</span>
              </FzInfoItem>
            </dl>
          </FzRecordSection>

          <FzRecordSection title="خلاصهٔ اقلام" icon="i-lucide-list-ordered"
            :description="isReconciliation ? 'مقادیر از سند ثبت‌شده در ERPNext خوانده می‌شوند.' : 'موجودی فقط از طریق ثبت نهایی این سند تغییر می‌کند.'">
            <p class="text-sm text-muted">
              {{ toPersianDigits(documentRecord.items?.length ?? 0) }} قلم در این سند ثبت شده است.
              برای مشاهدهٔ اثر انبار پس از ثبت نهایی، به بخش «گردش کالا» مراجعه کنید.
            </p>
            <UButton :to="{ name: 'inventory', query: { tab: 'movements' } }" color="neutral" variant="outline"
              size="sm" class="fz-touch-target" icon="i-lucide-history">
              مشاهدهٔ گردش کالا
            </UButton>
          </FzRecordSection>
        </div>

        <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 2" title="اقلام سند" icon="i-lucide-list-ordered">
          <div class="divide-y divide-default">
            <article v-for="(item, index) in documentRecord.items" :key="item.name ?? index" class="grid gap-2 py-3 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <RouterLink :to="{ name: 'inventory-item-record', params: { id: item.item_code } }"
                  class="font-medium text-highlighted hover:underline">
                  {{ item.item_name || item.item_code }}
                </RouterLink>
                <p class="text-xs text-muted"><bdi dir="ltr">{{ item.item_code }}</bdi></p>
              </div>
              <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                <FzInfoItem :label="isReconciliation ? 'موجودی شمارش‌شده' : 'مقدار'">
                  {{ numberText(item.qty) }} {{ uomLabel(item.uom || item.stock_uom || '') }}
                </FzInfoItem>
                <FzInfoItem v-if="operationKind === 'receipt'" label="ارزش واحد">{{ rateText(item.basic_rate) }}</FzInfoItem>
                <FzInfoItem v-if="isReconciliation" label="ارزش واحد">{{ rateText(item.valuation_rate) }}</FzInfoItem>
                <FzInfoItem v-if="item.expense_account" label="حساب هزینه">{{ item.expense_account }}</FzInfoItem>
              </dl>
              <div v-if="serialLines(item.serial_no).length" class="min-w-0">
                <p class="text-xs text-muted">شماره سریال‌ها ({{ toPersianDigits(serialLines(item.serial_no).length) }})</p>
                <p class="mt-1 max-h-40 overflow-y-auto whitespace-pre-line rounded-fz-control border border-default bg-[var(--ui-bg-muted)] p-2 font-mono text-xs text-default">
                  <bdi dir="ltr">{{ serialLines(item.serial_no).join('\n') }}</bdi>
                </p>
              </div>
            </article>
          </div>
        </FzRecordSection>
      </template>
    </template>

    <FzConfirmDialog v-model:open="submitOpen" :title="`ثبت نهایی ${title}`" confirm-color="primary"
      :description="`پس از ثبت نهایی، این سند قابل ویرایش معمول نیست و موجودی انبار توسط ERPNext تغییر می‌کند. آیا سند «${documentRecord?.name ?? ''}» را ثبت می‌کنید؟`"
      confirm-label="ثبت نهایی" :loading="submitting" :error="submitError" error-title="خطا در ثبت نهایی سند انبار" @confirm="confirmSubmit" />
    <FzConfirmDialog v-model:open="cancelOpen" :title="`لغو ${title}`" confirm-color="error"
      :description="`با لغو سند «${documentRecord?.name ?? ''}»، اثر انبار آن طبق قوانین ERPNext برگردانده می‌شود. آیا ادامه می‌دهید؟`"
      confirm-label="لغو سند" :loading="cancelling" :error="cancelError" error-title="خطا در لغو سند انبار" @confirm="confirmCancel" />
    <FzConfirmDialog v-model:open="deleteOpen" title="حذف پیش‌نویس سند انبار"
      :description="`فقط این پیش‌نویس حذف می‌شود و هیچ سند ثبت‌شده‌ای حذف نخواهد شد. آیا «${documentRecord?.name ?? ''}» را حذف می‌کنید؟`"
      confirm-label="حذف پیش‌نویس" :loading="deleting" :error="deleteError" error-title="خطا در حذف پیش‌نویس" @confirm="confirmDelete" />
  </section>
</template>
