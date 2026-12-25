<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzConfirmDialog from '../farzam/FzConfirmDialog.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzDocumentItems from '../farzam/FzDocumentItems.vue'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../farzam/FzRecordSkeleton.vue'
import TreasuryPaymentModal from '../treasury/TreasuryPaymentModal.vue'
import FzDocumentGlPanel from '../accounting/FzDocumentGlPanel.vue'
import {
  emptyTreasuryContext,
  hasTreasuryPermission,
  loadTreasuryContext,
  type TreasuryContext
} from '../../services/treasuryService'
import { focusFormError } from '../../composables/focusFormError'
import { useCollapseMotion } from '../../composables/useCollapseMotion'
import { confirmDiscard, useUnsavedForm } from '../../composables/useUnsavedForm'
import { uomLabel } from '../../services/itemService'
import {
  amountToToman, deletePurchaseDocument, emptyPurchaseContext, emptyPurchaseItem, formatPurchaseAmount,
  formatPurchaseToman, getPurchaseDocument, getPurchaseItem, getPurchaseItemDetails, hasPurchasePermission,
  loadPurchaseContext, loadPurchaseTaxes, needsStockUpdate, newPurchaseForm, purchaseError, purchaseFormErrors,
  purchaseRowTotal, purchaseStatusColor, purchaseStatusLabel, purchaseSubmissionIssues, purchaseSubtotalPreview,
  savePurchaseDocument, submitPurchaseDocument, toPurchaseForm,
  type PurchaseContext, type PurchaseDocument, type PurchaseForm, type PurchaseItemForm
} from '../../services/purchaseService'
import { formatJalaliDate, formatLocalizedNumber } from '../../utils/localization'

const props = defineProps<{ documentId: string }>()
const router = useRouter()
const route = useRoute()
const documentRecord = ref<PurchaseDocument>()
const context = ref<PurchaseContext>(emptyPurchaseContext())
const form = ref<PurchaseForm>(newPurchaseForm(context.value))
const editing = ref(false)
const loading = ref(true)
const saving = ref(false)
const submitting = ref(false)
const deleting = ref(false)
const editLoading = ref(false)
const contextLoading = ref(false)
const contextLoaded = ref(false)
const itemLoading = ref<number | null>(null)
const taxLoading = ref(false)
const loadError = ref('')
const saveError = ref('')
const submitError = ref('')
const savedNotice = ref('')
const canEdit = ref(false)
const canSubmit = ref(false)
const canDelete = ref(false)
const refresh = ref(0)
const submitOpen = ref(false)
const deleteOpen = ref(false)
const deleteError = ref('')
const payModalOpen = ref(false)
const canPayPurchase = ref(false)
const treasuryContext = ref<TreasuryContext>(emptyTreasuryContext())

async function openPayModal() {
  if (!documentRecord.value) return
  treasuryContext.value = await loadTreasuryContext(documentRecord.value.company)
  payModalOpen.value = true
}

function onPurchasePaid() {
  savedNotice.value = 'پرداخت وجه ثبت شد و مانده خرید از ERPNext به‌روزرسانی می‌شود.'
  refresh.value++
}
let contextPromise: Promise<boolean> | null = null
let contextGeneration = 0
let skipNextLoadFor = ''
const { dirty, markClean } = useUnsavedForm(() => form.value, () => editing.value, () => saving.value || submitting.value)
const { onEnter: onCollapseEnter, onLeave: onCollapseLeave, onCancel: onCollapseCancel } = useCollapseMotion()

const supplierOptions = computed(() => {
  const values = context.value.suppliers.map(row => ({ value: row.name, label: row.supplier_name }))
  if (form.value.supplier && !values.some(row => row.value === form.value.supplier)) {
    const label = documentRecord.value?.supplier_name || form.value.supplier
    values.unshift({ value: form.value.supplier, label })
  }
  return values
})
const supplierSelection = computed({
  get: () => form.value.supplier,
  set: (supplier: string) => {
    form.value.supplier = supplier
    const priceList = context.value.suppliers.find(row => row.name === supplier)?.default_price_list
    if (!form.value.items.some(item => item.item_code) && priceList && context.value.priceLists.includes(priceList)) {
      form.value.buying_price_list = priceList
    }
  }
})
const warehouseOptions = computed(() => {
  const values = context.value.warehouses.map(value => ({ value, label: value }))
  if (form.value.set_warehouse && !values.some(row => row.value === form.value.set_warehouse)) {
    values.unshift({ value: form.value.set_warehouse, label: form.value.set_warehouse })
  }
  return values
})
const stockUpdate = computed(() => needsStockUpdate(form.value))
const vatEnabled = computed(() => Boolean(context.value.vatTemplate) && form.value.taxes_and_charges === context.value.vatTemplate)
const otherTaxTemplate = computed(() => Boolean(form.value.taxes_and_charges) && form.value.taxes_and_charges !== context.value.vatTemplate)
const vatLabel = computed(() => context.value.vatDescription || 'ارزش افزوده')
const vatHelp = computed(() => {
  if (!context.value.vatTemplate) {
    return 'الگوی تأییدشدهٔ ارزش افزوده در ERPNext فعال نیست؛ خرید بدون ارزش افزوده ثبت می‌شود.'
  }
  const rate = formatLocalizedNumber(context.value.vatRate) ?? String(context.value.vatRate)
  return `نرخ ${rate}٪ بر مبنای جمع اقلام؛ مبلغ ارزش افزوده و جمع نهایی پس از ذخیره توسط ERPNext محاسبه می‌شود.`
})
const subtotalPreview = computed(() => purchaseSubtotalPreview(form.value.items))
const formBusy = computed(() => saving.value || itemLoading.value !== null || taxLoading.value || contextLoading.value)
const submissionIssues = computed(() => documentRecord.value && contextLoaded.value
  ? purchaseSubmissionIssues(formFor(documentRecord.value), context.value) : [])
const menuItems = computed(() => [
  [{ label: 'بازگشت به خریدها', icon: 'i-lucide-list', onSelect: () => { void router.push({ name: 'purchasing' }) } }],
  ...(canDelete.value ? [[{
    label: 'حذف پیش‌نویس', icon: 'i-lucide-trash', color: 'error' as const,
    onSelect: () => { deleteError.value = ''; deleteOpen.value = true }
  }]] : [])
])

const rowTotal = (row: PurchaseItemForm) => purchaseRowTotal(row)
const formatRowPreview = (amount: string | null) => formatPurchaseToman(amount)
const linkedItem = (item: PurchaseItemForm) => Boolean(
  item.purchase_order || item.purchase_receipt || item.purchase_order_item || item.po_detail || item.pr_detail
)
const numberText = (value: unknown) => typeof value === 'string' || typeof value === 'number'
  ? formatLocalizedNumber(value) ?? String(value) : '—'

function formFor(document: PurchaseDocument): PurchaseForm {
  const data = toPurchaseForm(document)
  for (const item of data.items) {
    const choice = context.value.items.find(entry => entry.name === item.item_code)
    if (choice) {
      item.is_stock_item = choice.is_stock_item
      item.has_serial_no = choice.has_serial_no ? 1 : 0
    }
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
        const data = await loadPurchaseContext(documentRecord.value?.company)
        if (generation !== contextGeneration) return false
        context.value = data
        contextLoaded.value = true
        return true
      } catch (error) {
        if (generation === contextGeneration) {
          saveError.value = purchaseError(error, 'تنظیمات و گزینه‌های خرید بارگیری نشد.')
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

watch([() => props.documentId, refresh], async ([id], _, onCleanup) => {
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
  savedNotice.value = ''
  documentRecord.value = undefined
  canEdit.value = false
  canSubmit.value = false
  canDelete.value = false
  contextLoaded.value = false
  context.value = emptyPurchaseContext()
  form.value = newPurchaseForm(context.value)
  try {
    if (id === 'new') {
      const allowed = await hasPurchasePermission('create').catch(() => false)
      if (!current) return
      if (!allowed) throw new Error('مجوز ثبت خرید جدید را ندارید.')
      const loaded = await ensureContext()
      if (!current) return
      if (!loaded) throw new Error(saveError.value || 'تنظیمات خرید بارگیری نشد.')
      form.value = newPurchaseForm(context.value)
      if (context.value.vatTemplate) await setVat(true)
      if (!current) return
      editing.value = true
      markClean()
    } else {
      const data = await getPurchaseDocument(id)
      if (!current) return
      documentRecord.value = data
      form.value = formFor(data)
      const [write, submit, remove] = await Promise.all([
        hasPurchasePermission('write', id).catch(() => false),
        hasPurchasePermission('submit', id).catch(() => false),
        hasPurchasePermission('delete', id).catch(() => false)
      ])
      if (!current) return
      const editable = data.docstatus === 0 && data.currency === 'IRR'
      canEdit.value = write && editable
      canSubmit.value = submit && editable
      canDelete.value = remove && data.docstatus === 0
      canPayPurchase.value = data.docstatus === 1 && Number(data.outstanding_amount ?? 0) > 0
        ? await hasTreasuryPermission('Payment Entry', 'create').catch(() => false)
        : false
      if (route.query.edit === '1' && canEdit.value) await startEdit()
    }
  } catch (error) {
    if (current) loadError.value = purchaseError(error, id === 'new' ? 'خرید جدید بارگیری نشد.' : 'خرید بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

async function startEdit() {
  if (!documentRecord.value || !canEdit.value || saving.value || editLoading.value) return
  const record = documentRecord.value
  saveError.value = ''
  editLoading.value = true
  try {
    const loaded = await ensureContext()
    if (documentRecord.value !== record) return
    if (!loaded) return
    form.value = formFor(record)
    await Promise.all(form.value.items.map(async item => {
      if (!item.item_code) return
      const master = await getPurchaseItem(item.item_code).catch(() => null)
      item.uom_options = master?.uoms ?? []
    }))
    if (documentRecord.value !== record) return
    editing.value = true
    markClean()
  } finally {
    editLoading.value = false
  }
}

function cancelEdit(closeModal: () => void) {
  if (documentRecord.value) {
    closeModal()
    if (!editing.value) {
      form.value = formFor(documentRecord.value)
      saveError.value = ''
      markClean()
    }
    return
  }
  if (!dirty.value || confirmDiscard()) void router.push({ name: 'purchasing' })
}

function addItem() {
  form.value.items.push(emptyPurchaseItem({ expense_account: context.value.defaultExpenseAccount }))
}

function removeItem(index: number) {
  form.value.items.splice(index, 1)
}

function changeUom(index: number, uom: string) {
  const row = form.value.items[index]
  if (row?.item_code) void selectItem(index, row.item_code, uom)
}

async function selectItem(index: number, itemCode: string, uom?: string) {
  const row = form.value.items[index]
  if (!row || !itemCode || linkedItem(row)) return
  if (!form.value.supplier) {
    saveError.value = 'ابتدا تأمین‌کننده را انتخاب کنید.'
    return
  }
  const activeForm = form.value
  itemLoading.value = index
  saveError.value = ''
  try {
    const [details, master] = await Promise.all([
      getPurchaseItemDetails(activeForm, row, itemCode, uom),
      getPurchaseItem(itemCode)
    ])
    if (form.value !== activeForm) return
    const currentRow = form.value.items[index]
    if (!currentRow) return
    const sameItem = row.item_code === itemCode
    const numeric = (value: unknown) => {
      const text = typeof value === 'string' || typeof value === 'number' ? String(value) : ''
      return text && Number(text) > 0 ? value as string | number : null
    }
    const priceListRate = details.price_list_rate as string | number | null | undefined
    const rate = numeric(details.rate) ?? numeric(priceListRate)
    const isStock: 0 | 1 = master.is_stock_item ? 1 : 0
    form.value.items[index] = {
      ...currentRow,
      name: sameItem ? row.name : undefined,
      item_code: itemCode,
      item_name: String(details.item_name ?? master.item_name),
      description: String(details.description ?? (sameItem ? row.description : '')),
      stock_uom: String(details.stock_uom || master.stock_uom),
      uom: String(details.uom || uom || master.stock_uom),
      uom_options: master.uoms ?? [],
      conversion_factor: String(details.conversion_factor ?? (sameItem ? row.conversion_factor : '1') ?? '1'),
      price_list_rate_toman: amountToToman(priceListRate),
      rate_toman: amountToToman(rate),
      warehouse: isStock
        ? String(details.warehouse || (sameItem ? row.warehouse : '') || form.value.set_warehouse || context.value.defaultWarehouse)
        : '',
      item_tax_template: String(details.item_tax_template || (sameItem ? row.item_tax_template : '') || ''),
      expense_account: String(details.expense_account || (sameItem ? row.expense_account : '') || context.value.defaultExpenseAccount),
      cost_center: String(details.cost_center || (sameItem ? row.cost_center : '') || ''),
      is_stock_item: isStock,
      has_serial_no: master.has_serial_no ? 1 : 0,
      serial_no: sameItem ? row.serial_no : '',
      purchase_order: sameItem ? row.purchase_order : '',
      purchase_order_item: sameItem ? row.purchase_order_item : '',
      po_detail: sameItem ? row.po_detail : '',
      purchase_receipt: sameItem ? row.purchase_receipt : '',
      pr_detail: sameItem ? row.pr_detail : '',
      server_amount: undefined
    }
  } catch (error) {
    if (form.value === activeForm) saveError.value = purchaseError(error, 'قیمت و جزئیات قلم از ERPNext دریافت نشد.')
  } finally {
    if (itemLoading.value === index) itemLoading.value = null
  }
}

async function setVat(enabled: boolean) {
  if (taxLoading.value) return
  saveError.value = ''
  if (!enabled) {
    form.value.taxes_and_charges = ''
    form.value.taxes = []
    return
  }
  const template = context.value.vatTemplate
  if (!template) {
    saveError.value = 'الگوی تأییدشدهٔ ارزش افزوده در ERPNext فعال نیست.'
    return
  }
  const activeForm = form.value
  taxLoading.value = true
  try {
    const taxes = await loadPurchaseTaxes(template)
    if (form.value !== activeForm) return
    if (!taxes.length || taxes.some(row => !row.account_head)) {
      throw new Error('ردیف‌های ارزش افزوده از الگوی خرید ERPNext دریافت نشد.')
    }
    activeForm.taxes_and_charges = template
    activeForm.taxes = taxes
  } catch (error) {
    if (form.value === activeForm) saveError.value = purchaseError(error, 'ردیف‌های ارزش افزوده از ERPNext دریافت نشد.')
  } finally {
    taxLoading.value = false
  }
}

function validate(state: PurchaseForm) {
  return purchaseFormErrors(state)
}

async function save() {
  if (saving.value || formBusy.value) return
  saving.value = true
  saveError.value = ''
  const previous = documentRecord.value
  try {
    const result = await savePurchaseDocument(form.value, previous)
    const isNew = !previous
    documentRecord.value = result
    form.value = formFor(result)
    editing.value = false
    const editable = result.docstatus === 0 && result.currency === 'IRR'
    const [write, submit, remove] = await Promise.all([
      editable ? hasPurchasePermission('write', result.name).catch(() => false) : Promise.resolve(false),
      editable ? hasPurchasePermission('submit', result.name).catch(() => false) : Promise.resolve(false),
      result.docstatus === 0 ? hasPurchasePermission('delete', result.name).catch(() => false) : Promise.resolve(false)
    ])
    canEdit.value = write
    canSubmit.value = submit
    canDelete.value = remove
    markClean()
    savedNotice.value = `خرید «${result.name}» ذخیره شد و مبالغ توسط ERPNext محاسبه شدند.`
    if (isNew) {
      skipNextLoadFor = result.name
      await router.replace({ name: 'purchase-record', params: { id: result.name } })
    }
  } catch (error) {
    saveError.value = purchaseError(error, 'ذخیرهٔ خرید انجام نشد.')
  } finally {
    saving.value = false
  }
}

async function requestSubmit() {
  if (!documentRecord.value || dirty.value || editing.value || submitting.value) return
  submitError.value = ''
  saveError.value = ''
  const loaded = await ensureContext()
  if (!loaded || !contextLoaded.value) {
    submitError.value = 'برای ثبت نهایی، تنظیمات شرکت و خرید باید از ERPNext بارگیری شود.'
    return
  }
  const issues = purchaseSubmissionIssues(formFor(documentRecord.value), context.value)
  if (issues.length) {
    submitError.value = issues.join(' ')
    return
  }
  submitOpen.value = true
}

async function confirmSubmit() {
  if (!documentRecord.value || submitting.value) return
  submitting.value = true
  submitError.value = ''
  try {
    const result = await submitPurchaseDocument(documentRecord.value)
    documentRecord.value = result
    form.value = formFor(result)
    canEdit.value = false
    canSubmit.value = false
    canDelete.value = false
    submitOpen.value = false
    savedNotice.value = `خرید با وضعیت «${purchaseStatusLabel(result.status)}» ثبت نهایی شد.`
  } catch (error) {
    submitError.value = purchaseError(error, 'ثبت نهایی خرید انجام نشد.')
  } finally {
    submitting.value = false
  }
}

async function confirmDelete() {
  if (!documentRecord.value || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deletePurchaseDocument(documentRecord.value)
    deleteOpen.value = false
    await router.push({ name: 'purchasing' })
  } catch (error) {
    deleteError.value = purchaseError(error, 'حذف خرید انجام نشد.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4" data-testid="purchase-document-page">
    <FzRecordSkeleton v-if="loading" :label="documentId === 'new' ? 'در حال آماده‌سازی خرید جدید…' : 'در حال بارگیری خرید…'" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری خرید" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>

    <template v-else>
      <FzRecordModal v-slot="{ cancel }" v-model:open="editing" :inline="!documentRecord" :dirty="dirty" :saving="formBusy" fluid
        :title="documentRecord ? 'ویرایش خرید' : 'خرید جدید'"
        :description="documentRecord?.name ?? 'پیش‌نویس؛ محاسبهٔ مبالغ و اعتبارسنجی نهایی توسط ERPNext انجام می‌شود.'">
        <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="formBusy" @submit="save" @error="focusFormError">
          <div class="fz-form-fields space-y-4">
            <FzRecordHeader v-if="!documentRecord" title="خرید جدید">
              <template #badges><UBadge color="neutral" variant="subtle">پیش‌نویس</UBadge></template>
            </FzRecordHeader>
            <UAlert v-if="context.warnings.length || context.financialIssues.length" color="warning" variant="subtle"
              title="بررسی تنظیمات خرید"
              :description="[...new Set([...context.warnings, ...context.financialIssues])].join(' ') + ' ذخیرهٔ پیش‌نویس تا حد امکان فعال است؛ ثبت نهایی نیازمند رفع نواقص مرتبط است.'" />
            <UAlert v-if="saveError" role="alert" title="خطا در آماده‌سازی یا ذخیرهٔ خرید" :description="saveError" color="error" variant="subtle" />

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">اطلاعات خرید</legend>
              <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <UFormField label="تأمین‌کننده" name="supplier" required class="sm:col-span-2">
                  <USelectMenu v-model="supplierSelection" value-key="value" :items="supplierOptions" placeholder="انتخاب تأمین‌کننده"
                    :disabled="!supplierOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <UFormField label="تاریخ خرید" name="date" required>
                  <FzDateInput v-model="form.date" />
                </UFormField>
                <UFormField label="شماره فاکتور تأمین‌کننده (اختیاری)" name="bill_no">
                  <UInput v-model="form.bill_no" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
                </UFormField>
                <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
                <UFormField v-if="stockUpdate" label="انبار مقصد" name="set_warehouse" required
                  help="ERPNext موجودی و اسناد انبار را با این انبار به‌روزرسانی می‌کند.">
                  <USelect v-model="form.set_warehouse" :items="warehouseOptions" placeholder="انتخاب انبار"
                    :disabled="!warehouseOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                </Transition>
                <UFormField label="توضیحات (اختیاری)" name="remarks" class="sm:col-span-2 lg:col-span-3">
                  <UTextarea v-model="form.remarks" :rows="2" maxlength="500" autoresize class="w-full" />
                </UFormField>
              </div>
            </fieldset>

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">اقلام خرید</legend>
              <FzDocumentItems v-model:items="form.items" :choices="context.items" :busy="formBusy"
                :serial-enabled="stockUpdate"
                :linked="linkedItem" :row-total="rowTotal" :format-amount="formatRowPreview"
                @select-item="selectItem" @select-uom="changeUom" @add="addItem" @remove="removeItem" />
            </fieldset>

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">ارزش افزوده و جمع خرید</legend>
              <div class="grid min-w-0 gap-3">
                <USwitch :model-value="vatEnabled" :loading="taxLoading"
                  :disabled="formBusy || !context.vatTemplate"
                  :label="vatLabel" :description="vatHelp" name="vat_enabled"
                  data-testid="purchase-vat-switch" @update:model-value="setVat" />
                <UAlert v-if="otherTaxTemplate" color="warning" variant="subtle" title="الگوی مالیاتی این خرید"
                  :description="`این خرید از الگوی مالیاتی «${form.taxes_and_charges}» استفاده می‌کند که با الگوی تأییدشدهٔ ارزش افزوده هم‌خوان نیست. با روشن‌کردن ارزش افزوده، الگوی تأییدشده جایگزین می‌شود و ثبت نهایی تا هم‌خوان‌سازی مسدود است.`" />
              </div>
              <div class="mt-3 grid gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 sm:grid-cols-2">
                <div>
                  <p class="text-xs text-muted">جمع اقلام (پیش‌نمایش)</p>
                  <p class="mt-0.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="purchase-subtotal-preview">
                    {{ formatPurchaseToman(subtotalPreview) }}
                  </p>
                </div>
                <p class="self-center text-xs text-muted">
                  مبلغ ارزش افزوده و جمع نهایی فقط پس از ذخیره توسط ERPNext محاسبه و در صفحهٔ خرید نمایش داده می‌شوند.
                </p>
              </div>
            </fieldset>
          </div>
          <FzFormActions submit-label="ذخیرهٔ پیش‌نویس" :saving="formBusy" :error="saveError"
            error-title="خطا در ذخیرهٔ خرید" @cancel="cancelEdit(cancel)" />
        </UForm>
      </FzRecordModal>

      <template v-if="documentRecord">
        <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>
        <FzRecordHeader class="fz-reveal" title="خرید">
          <template #badges>
            <UBadge :color="purchaseStatusColor(documentRecord.status)" variant="subtle">{{ purchaseStatusLabel(documentRecord.status) }}</UBadge>
          </template>
          <template #subtitle>
            <bdi dir="ltr" class="wrap-anywhere">{{ documentRecord.name }}</bdi> ·
            <RouterLink :to="{ name: 'supplier-record', params: { id: documentRecord.supplier } }" class="hover:underline">
              {{ documentRecord.supplier_name || documentRecord.supplier }}
            </RouterLink>
          </template>
          <template #actions>
            <UTooltip v-if="canEdit" text="ویرایش خرید">
              <UButton icon="i-lucide-pencil" color="neutral" variant="outline" class="fz-touch-target justify-center"
                aria-label="ویرایش خرید" :loading="editLoading" :disabled="dirty || editing || saving || submitting || editLoading"
                @click="startEdit" />
            </UTooltip>
            <UButton v-if="canPayPurchase && documentRecord.docstatus === 1 && Number(documentRecord.outstanding_amount ?? 0) > 0"
              icon="i-lucide-arrow-up-right" color="primary" variant="soft" class="fz-touch-target"
              data-testid="purchase-pay-btn" @click="openPayModal">
              ثبت پرداخت وجه
            </UButton>
            <UButton v-if="canSubmit" icon="i-lucide-check" class="fz-touch-target"
              :disabled="dirty || editing || submitting || saving || editLoading" @click="requestSubmit">
              ثبت نهایی
            </UButton>
            <UDropdownMenu :items="menuItems">
              <UButton icon="i-lucide-ellipsis" color="neutral" variant="ghost" class="fz-touch-target justify-center"
                aria-label="عملیات خرید" />
            </UDropdownMenu>
          </template>
        </FzRecordHeader>

        <UAlert v-if="saveError || submitError" role="alert" title="عملیات خرید انجام نشد"
          :description="submitError || saveError" color="error" variant="subtle" />
        <UAlert v-else-if="canSubmit && contextLoaded && submissionIssues.length" color="warning" variant="subtle"
          title="ثبت نهایی تا رفع تنظیمات یا خطاهای زیر مسدود است" :description="submissionIssues.join(' ')" />

        <div class="grid items-start gap-3 lg:grid-cols-2 fz-reveal" style="--fz-reveal-order: 1">
          <FzRecordSection title="اطلاعات خرید" icon="i-lucide-shopping-cart">
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
              <FzInfoItem label="تأمین‌کننده">
                <RouterLink :to="{ name: 'supplier-record', params: { id: documentRecord.supplier } }" class="hover:underline">
                  {{ documentRecord.supplier_name || documentRecord.supplier }}
                </RouterLink>
              </FzInfoItem>
              <FzInfoItem label="تاریخ خرید">{{ documentRecord.posting_date ? formatJalaliDate(documentRecord.posting_date) : '—' }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.bill_no" label="شماره فاکتور تأمین‌کننده" data-testid="purchase-bill-no">{{ documentRecord.bill_no }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.set_warehouse" label="انبار مقصد" data-testid="purchase-destination-warehouse">{{ documentRecord.set_warehouse }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.remarks" label="توضیحات" class="col-span-full" data-testid="purchase-remarks">
                <span class="whitespace-pre-line">{{ documentRecord.remarks }}</span>
              </FzInfoItem>
            </dl>
          </FzRecordSection>

          <FzRecordSection title="جمع مبالغ" icon="i-lucide-calculator">
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
              <FzInfoItem label="جمع اقلام" data-testid="purchase-net-total">{{ formatPurchaseAmount(documentRecord.net_total, documentRecord.currency) }}</FzInfoItem>
              <FzInfoItem v-for="(tax, index) in documentRecord.taxes ?? []" :key="tax.name ?? index"
                :label="tax.description || 'ارزش افزوده'" :data-testid="`purchase-tax-${index}`">
                {{ formatPurchaseAmount(tax.tax_amount, documentRecord.currency) }}
              </FzInfoItem>
              <FzInfoItem label="جمع نهایی" class="text-base font-semibold" data-testid="purchase-grand-total">{{ formatPurchaseAmount(documentRecord.grand_total, documentRecord.currency) }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.outstanding_amount !== undefined && documentRecord.outstanding_amount !== null" label="مانده" data-testid="purchase-outstanding">
                {{ formatPurchaseAmount(documentRecord.outstanding_amount, documentRecord.currency) }}
              </FzInfoItem>
            </dl>
            <p class="mt-3 text-xs text-muted">همهٔ مبالغ از پاسخ محاسبه‌شدهٔ ERPNext خوانده می‌شوند.</p>
          </FzRecordSection>
        </div>

        <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 2" title="اقلام خرید" icon="i-lucide-list-ordered">
          <div class="divide-y divide-default">
            <article v-for="(item, index) in documentRecord.items" :key="item.name ?? index" class="grid gap-2 py-3 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <RouterLink :to="{ name: 'item-record', params: { id: item.item_code } }" class="font-medium text-highlighted hover:underline">{{ item.item_name }}</RouterLink>
                <p class="text-xs text-muted"><bdi dir="ltr">{{ item.item_code }}</bdi></p>
              </div>
              <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                <FzInfoItem label="تعداد">{{ numberText(item.qty) }} {{ uomLabel(item.uom) }}</FzInfoItem>
                <FzInfoItem label="قیمت واحد">{{ formatPurchaseAmount(item.rate, documentRecord.currency) }}</FzInfoItem>
                <FzInfoItem label="جمع ردیف">{{ formatPurchaseAmount(item.amount, documentRecord.currency) }}</FzInfoItem>
              </dl>
            </article>
          </div>
        </FzRecordSection>

        <FzDocumentGlPanel
          voucher-type="Purchase Invoice"
          :voucher-no="documentRecord.name"
          :currency="documentRecord.currency"
          :docstatus="documentRecord.docstatus"
        />
      </template>
    </template>

    <FzConfirmDialog v-model:open="submitOpen" title="ثبت نهایی خرید" confirm-color="primary"
      :description="`پس از ثبت نهایی، این خرید دیگر پیش‌نویس نیست و ویرایش معمول آن بسته می‌شود. آیا خرید «${documentRecord?.name ?? ''}» را ثبت می‌کنید؟`"
      confirm-label="ثبت نهایی" :loading="submitting" :error="submitError" error-title="خطا در ثبت نهایی خرید" @confirm="confirmSubmit" />
    <FzConfirmDialog v-model:open="deleteOpen" title="حذف خرید"
      :description="`فقط این پیش‌نویس حذف می‌شود و هیچ سند ثبت‌شده‌ای حذف نخواهد شد. آیا «${documentRecord?.name ?? ''}» را حذف می‌کنید؟`"
      confirm-label="حذف پیش‌نویس" :loading="deleting" :error="deleteError" error-title="خطا در حذف پیش‌نویس" @confirm="confirmDelete" />
    <TreasuryPaymentModal
      v-if="documentRecord"
      v-model:open="payModalOpen"
      :context="treasuryContext"
      mode="Pay"
      prefill-party-type="Supplier"
      :prefill-party="documentRecord.supplier"
      :prefill-invoice="documentRecord.name"
      @saved="onPurchasePaid"
    />
  </section>
</template>
