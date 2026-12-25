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
import FzSerialPickerModal from '../farzam/FzSerialPickerModal.vue'
import SerialBulkInput from '../farzam/SerialBulkInput.vue'
import FzInvoicePreviewModal from './FzInvoicePreviewModal.vue'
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
import { requiredSerialCount } from '../../services/inventoryService'
import { todayIso, uomLabel } from '../../services/itemService'
import { FrappeApiError } from '../../services/frappeClient'
import { downloadSignatureInvoicePdf } from '../../services/signatureInvoiceService'
import {
  amountToToman, cancelSalesDocument, checkSalesAvailability, createSalesReturnDraft,
  deleteSalesDocument, emptySalesContext, emptySalesItem, formatSalesAmount, formatSalesToman,
  getSalesDocument, getSalesItem, getSalesItemDetails, getSalesItemStock, hasSalesPermission,
  listInvoiceSerials, listLinkedPayments, listLinkedReturns, listLinkedStockLedger,
  loadCustomerContactsAndAddresses, loadSalesContext, loadSalesTaxes, needsStockUpdate, newSalesForm,
  salesDocStatusColor, salesDocStatusLabel, salesError, salesFinancialPreview, salesFormErrors,
  salesRowTotal, salesSettledAmount, salesSettlementInfo, salesSubmissionIssues,
  saveSalesDocument, submitSalesDocument, toSalesForm,
  type LinkedPaymentRow, type LinkedReturnRow, type LinkedStockRow, type SalesAddressChoice,
  type SalesApplyDiscountOn, type SalesContactChoice, type SalesContext, type SalesDiscountMode,
  type SalesDocument, type SalesForm, type SalesItemForm, type SalesReturnLineInput
} from '../../services/salesService'
import { formatJalaliDate, formatLocalizedNumber, toPersianDigits } from '../../utils/localization'
import { parseSerialInput } from '../../utils/serialInput'

const props = defineProps<{ documentId: string }>()
const router = useRouter()
const route = useRoute()

const documentRecord = ref<SalesDocument>()
const context = ref<SalesContext>(emptySalesContext())
const form = ref<SalesForm>(newSalesForm(context.value))
const contacts = ref<SalesContactChoice[]>([])
const addresses = ref<SalesAddressChoice[]>([])
const linkedPayments = ref<LinkedPaymentRow[]>([])
const linkedReturns = ref<LinkedReturnRow[]>([])
const linkedStock = ref<LinkedStockRow[]>([])
const invoiceSerials = ref<Record<string, string[]>>({})
const editing = ref(false)
const loading = ref(true)
const saving = ref(false)
const submitting = ref(false)
const cancelling = ref(false)
const deleting = ref(false)
const editLoading = ref(false)
const contextLoading = ref(false)
const contextLoaded = ref(false)
const itemLoading = ref<number | null>(null)
const taxLoading = ref(false)
const loadError = ref('')
const saveError = ref('')
const submitError = ref('')
const cancelError = ref('')
const deleteError = ref('')
const savedNotice = ref('')
const canCreate = ref(false)
const canEdit = ref(false)
const canSubmit = ref(false)
const canDelete = ref(false)
const canCancel = ref(false)
const refresh = ref(0)
const submitOpen = ref(false)
const cancelOpen = ref(false)
const deleteOpen = ref(false)
const pickerOpen = ref(false)
const pickerIndex = ref(0)
const returnOpen = ref(false)
const returnDate = ref(todayIso())
const returnRemarks = ref('')
const returnError = ref('')
const returnSaving = ref(false)
const returnLines = ref<SalesReturnLineInput[]>([])
const invoicePreviewOpen = ref(false)
const issueAfterSubmit = ref(false)
const pdfBusy = ref(false)
const pdfError = ref('')
const pdfNotice = ref('')
const uncertainSubmit = ref(false)
const submitThenIssuePending = ref(false)
const receiveOpen = ref(false)
const canReceivePayment = ref(false)
const treasuryContext = ref<TreasuryContext>(emptyTreasuryContext())

async function openReceiveModal() {
  if (!documentRecord.value) return
  treasuryContext.value = await loadTreasuryContext(documentRecord.value.company)
  receiveOpen.value = true
}

function onPaymentReceived() {
  savedNotice.value = 'دریافت وجه ثبت شد و مانده فاکتور از ERPNext به‌روزرسانی می‌شود.'
  refresh.value++
}

let contextPromise: Promise<boolean> | null = null
let contextGeneration = 0
let skipNextLoadFor = ''
const { dirty, markClean } = useUnsavedForm(() => form.value, () => editing.value, () => saving.value || submitting.value)
const { onEnter: onCollapseEnter, onLeave: onCollapseLeave, onCancel: onCollapseCancel } = useCollapseMotion()

const customerOptions = computed(() => {
  const values = context.value.customers.map(row => ({ value: row.name, label: row.customer_name }))
  if (form.value.customer && !values.some(row => row.value === form.value.customer)) {
    values.unshift({ value: form.value.customer, label: documentRecord.value?.customer_name || form.value.customer })
  }
  return values
})
const NONE_VALUE = '__none__'
const contactOptions = computed(() => [
  { value: NONE_VALUE, label: 'بدون انتخاب' },
  ...contacts.value.map(c => ({ value: c.name, label: `${c.full_name}${c.mobile_no ? ` · ${c.mobile_no}` : ''}` }))
])
const addressOptions = computed(() => [
  { value: NONE_VALUE, label: 'بدون انتخاب' },
  ...addresses.value.map(a => ({ value: a.name, label: [a.address_title, a.city, a.address_line1].filter(Boolean).join(' — ') || a.name }))
])
const contactSelection = computed({
  get: () => form.value.contact_person || NONE_VALUE,
  set: (value: string) => { form.value.contact_person = value === NONE_VALUE ? '' : value }
})
const addressSelection = computed({
  get: () => form.value.customer_address || NONE_VALUE,
  set: (value: string) => { form.value.customer_address = value === NONE_VALUE ? '' : value }
})
const warehouseOptions = computed(() => context.value.warehouses.map(value => ({ value, label: value })))
const itemOptions = computed(() => {
  const options = context.value.items.map(item => ({ value: item.name, label: `${item.item_name} · ${item.name}` }))
  for (const row of form.value.items) {
    if (row.item_code && !context.value.items.some(item => item.name === row.item_code)) {
      options.push({ value: row.item_code, label: `${row.item_name || row.item_code} · ${row.item_code}` })
    }
  }
  return options
})
const discountModeItems: { value: SalesDiscountMode; label: string }[] = [
  { value: 'amount', label: 'تومان' },
  { value: 'percent', label: 'درصد' }
]
const applyDiscountItems: { value: SalesApplyDiscountOn; label: string }[] = [
  { value: 'Net Total', label: 'بر مبنای جمع اقلام (پیش از مالیات)' },
  { value: 'Grand Total', label: 'بر مبنای جمع کل (پس از مالیات)' }
]
const stockUpdate = computed(() => needsStockUpdate(form.value))
const vatEnabled = computed(() => Boolean(context.value.vatTemplate) && form.value.taxes_and_charges === context.value.vatTemplate)
const otherTaxTemplate = computed(() => Boolean(form.value.taxes_and_charges) && form.value.taxes_and_charges !== context.value.vatTemplate)
const vatLabel = computed(() => context.value.vatDescription || 'ارزش افزوده')
const vatHelp = computed(() => {
  if (!context.value.vatTemplate) {
    return 'الگوی تأییدشدهٔ ارزش افزودهٔ ۱۰٪ فروش در ERPNext فعال نیست؛ تا تعریف و تأیید آن، این کلید غیرفعال است.'
  }
  return `نرخ ${formatLocalizedNumber(context.value.vatRate) ?? context.value.vatRate}٪ بر مبنای مبلغ خالص؛ مبلغ مالیات و نهایی فقط توسط ERPNext محاسبه می‌شوند.`
})
const preview = computed(() => salesFinancialPreview(form.value))
const formBusy = computed(() => saving.value || itemLoading.value !== null || taxLoading.value || contextLoading.value)
const submissionIssues = computed(() => documentRecord.value && contextLoaded.value
  ? salesSubmissionIssues(formFor(documentRecord.value), context.value) : [])
const pickerRow = computed(() => form.value.items[pickerIndex.value])
const pickerExcluded = computed(() => {
  const result: string[] = []
  form.value.items.forEach((row, index) => {
    if (index !== pickerIndex.value && row.has_serial_no && row.is_stock_item) {
      result.push(...parseSerialInput(row.serial_no).unique)
    }
  })
  return result
})
const settlement = computed(() => documentRecord.value ? salesSettlementInfo(documentRecord.value) : null)
const settledText = computed(() => {
  if (!documentRecord.value) return '—'
  const settled = salesSettledAmount(documentRecord.value)
  return settled === null ? '—' : formatSalesAmount(settled, documentRecord.value.currency)
})
const canReturn = computed(() => Boolean(documentRecord.value && documentRecord.value.docstatus === 1 && !documentRecord.value.is_return && canCreate.value))
const submitMenuItems = computed(() => [[
  {
    label: 'ثبت فروش و صدور فاکتور',
    icon: 'i-lucide-file-down',
    onSelect: () => { void requestSubmit(true) }
  }
]])
const formSecondaryMenuItems = computed(() => [[
  {
    label: 'ذخیره و ثبت نهایی فروش',
    icon: 'i-lucide-check',
    onSelect: () => { void saveAndRequestSubmit(false) }
  },
  {
    label: 'ثبت فروش و صدور فاکتور',
    icon: 'i-lucide-file-down',
    onSelect: () => { void saveAndRequestSubmit(true) }
  }
]])
const menuItems = computed(() => [
  [{ label: 'بازگشت به فروش‌ها', icon: 'i-lucide-list', onSelect: () => { void router.push({ name: 'sales' }) } }],
  ...(documentRecord.value ? [[
    {
      label: 'پیش‌نمایش فاکتور فرزام', icon: 'i-lucide-eye',
      onSelect: () => { invoicePreviewOpen.value = true }
    },
    {
      label: 'دریافت PDF فاکتور', icon: 'i-lucide-file-down',
      onSelect: () => { void triggerPdfDownload(documentRecord.value!.name) }
    }
  ]] : []),
  ...(canDelete.value ? [[{
    label: 'حذف پیش‌نویس', icon: 'i-lucide-trash', color: 'error' as const,
    onSelect: () => { deleteError.value = ''; deleteOpen.value = true }
  }]] : [])
])

const linkedItem = (item: SalesItemForm) => Boolean(item.delivery_note || item.sales_order)
const rowUomOptions = (row: SalesItemForm) => {
  const values = [...new Set([...(row.uom_options ?? []).map(o => o.uom), row.uom, row.stock_uom].filter(Boolean))]
  return values.map(value => ({ value, label: uomLabel(value) }))
}
const rowAmountText = (row: SalesItemForm) => formatSalesToman(salesRowTotal(row))
const rowSerialRequired = (row: SalesItemForm) => requiredSerialCount(row.qty, row.conversion_factor || '1')
const numberText = (value: unknown) => typeof value === 'string' || typeof value === 'number'
  ? formatLocalizedNumber(value) ?? String(value) : '—'
const rowSerialList = (item: { name?: string; item_code: string; serial_no?: string | null }) => {
  if (item.name && invoiceSerials.value[item.name]?.length) return invoiceSerials.value[item.name]!
  if (invoiceSerials.value[item.item_code]?.length) return invoiceSerials.value[item.item_code]!
  return parseSerialInput(item.serial_no ?? '').unique
}

function formFor(document: SalesDocument): SalesForm {
  const data = toSalesForm(document)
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
        const data = await loadSalesContext(documentRecord.value?.company)
        if (generation !== contextGeneration) return false
        context.value = data
        contextLoaded.value = true
        return true
      } catch (error) {
        if (generation === contextGeneration) {
          saveError.value = salesError(error, 'تنظیمات و گزینه‌های فروش بارگیری نشد.')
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

async function loadCustomerRelations(customer: string, autoSelect = false) {
  if (!customer) {
    contacts.value = []
    addresses.value = []
    return
  }
  const result = await loadCustomerContactsAndAddresses(customer)
  if (form.value.customer !== customer) return
  contacts.value = result.contacts
  addresses.value = result.addresses
  if (autoSelect) {
    if (!form.value.contact_person) {
      const primary = result.contacts.find(c => c.is_primary_contact) ?? result.contacts[0]
      if (primary) form.value.contact_person = primary.name
    }
    if (!form.value.customer_address) {
      const primary = result.addresses.find(a => a.is_primary_address) ?? result.addresses[0]
      if (primary) form.value.customer_address = primary.name
    }
  }
}

async function loadLinkedData(doc: SalesDocument) {
  if (doc.docstatus === 0) {
    linkedPayments.value = []
    linkedReturns.value = []
    linkedStock.value = []
    invoiceSerials.value = {}
    return
  }
  const [payments, returns, stock, serials] = await Promise.all([
    listLinkedPayments(doc.name),
    doc.is_return ? Promise.resolve([] as LinkedReturnRow[]) : listLinkedReturns(doc.name),
    listLinkedStockLedger(doc.name),
    listInvoiceSerials(doc.name)
  ])
  if (documentRecord.value?.name !== doc.name) return
  linkedPayments.value = payments
  linkedReturns.value = returns
  linkedStock.value = stock
  invoiceSerials.value = serials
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
  cancelError.value = ''
  savedNotice.value = ''
  pdfError.value = ''
  pdfNotice.value = ''
  uncertainSubmit.value = false
  issueAfterSubmit.value = false
  documentRecord.value = undefined
  linkedPayments.value = []
  linkedReturns.value = []
  linkedStock.value = []
  invoiceSerials.value = {}
  canEdit.value = false
  canSubmit.value = false
  canDelete.value = false
  canCancel.value = false
  contextLoaded.value = false
  context.value = emptySalesContext()
  form.value = newSalesForm(context.value)
  try {
    canCreate.value = await hasSalesPermission('create').catch(() => false)
    if (!current) return
    if (id === 'new') {
      if (!canCreate.value) throw new Error('مجوز ثبت فروش جدید را ندارید.')
      const loaded = await ensureContext()
      if (!current) return
      if (!loaded) throw new Error(saveError.value || 'تنظیمات فروش بارگیری نشد.')
      form.value = newSalesForm(context.value)
      if (context.value.vatTemplate) await setVat(true)
      if (!current) return
      editing.value = true
      markClean()
    } else {
      const data = await getSalesDocument(id)
      if (!current) return
      documentRecord.value = data
      form.value = formFor(data)
      const [write, submit, remove, cancel] = await Promise.all([
        hasSalesPermission('write', id).catch(() => false),
        hasSalesPermission('submit', id).catch(() => false),
        hasSalesPermission('delete', id).catch(() => false),
        hasSalesPermission('cancel', id).catch(() => false)
      ])
      if (!current) return
      const editable = data.docstatus === 0 && data.currency === 'IRR' && !data.is_return
      canEdit.value = write && editable
      canSubmit.value = submit && data.docstatus === 0 && data.currency === 'IRR'
      canDelete.value = remove && data.docstatus === 0
      canCancel.value = cancel && data.docstatus === 1
      if (data.docstatus === 1 && !data.is_return && Number(data.outstanding_amount ?? 0) > 0) {
        canReceivePayment.value = await hasTreasuryPermission('Payment Entry', 'create').catch(() => false)
      } else {
        canReceivePayment.value = false
      }
      void loadLinkedData(data)
      if (route.query.edit === '1' && canEdit.value) await startEdit()
    }
  } catch (error) {
    if (current) loadError.value = salesError(error, id === 'new' ? 'فرم فروش جدید بارگیری نشد.' : 'فاکتور فروش بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

async function onCustomerChange(customer: string) {
  form.value.customer = customer
  form.value.contact_person = ''
  form.value.customer_address = ''
  const priceList = context.value.customers.find(row => row.name === customer)?.default_price_list
  if (!form.value.items.some(item => item.item_code) && priceList && context.value.priceLists.includes(priceList)) {
    form.value.selling_price_list = priceList
  }
  await loadCustomerRelations(customer, true)
}

async function startEdit() {
  if (!documentRecord.value || !canEdit.value || saving.value || editLoading.value) return
  const record = documentRecord.value
  saveError.value = ''
  editLoading.value = true
  try {
    const loaded = await ensureContext()
    if (documentRecord.value !== record || !loaded) return
    form.value = formFor(record)
    await Promise.all([
      loadCustomerRelations(form.value.customer, false),
      ...form.value.items.map(async item => {
        if (!item.item_code) return
        const master = await getSalesItem(item.item_code).catch(() => null)
        if (master) {
          item.uom_options = master.uoms ?? []
          item.is_stock_item = master.is_stock_item ? 1 : 0
          item.has_serial_no = master.has_serial_no ? 1 : 0
        }
        if (item.is_stock_item && item.warehouse) {
          item.available_qty = await getSalesItemStock(item.item_code, item.warehouse)
        }
      })
    ])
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
  if (!dirty.value || confirmDiscard()) void router.push({ name: 'sales' })
}

function addItem() {
  form.value.items.push(emptySalesItem({
    income_account: context.value.defaultIncomeAccount,
    expense_account: context.value.defaultExpenseAccount,
    cost_center: context.value.defaultCostCenter
  }))
}

function removeItem(index: number) {
  form.value.items.splice(index, 1)
}

function updateRow(index: number, patch: Partial<SalesItemForm>) {
  const row = form.value.items[index]
  if (!row) return
  form.value.items[index] = { ...row, ...patch }
}

function changeWarehouse(index: number, warehouse: string) {
  const row = form.value.items[index]
  if (!row) return
  // Revalidate/clear selected serials whenever source warehouse changes so stale serials cannot leak.
  const changed = row.warehouse !== warehouse
  form.value.items[index] = {
    ...row,
    warehouse,
    serial_no: changed ? '' : row.serial_no,
    available_qty: null
  }
  if (row.item_code && warehouse && row.is_stock_item) {
    void getSalesItemStock(row.item_code, warehouse).then(qty => {
      const target = form.value.items[index]
      if (target && target.item_code === row.item_code && target.warehouse === warehouse) {
        target.available_qty = qty
      }
    })
  }
}

function changeUom(index: number, uom: string) {
  const row = form.value.items[index]
  if (row?.item_code) void selectItem(index, row.item_code, uom)
}

async function selectItem(index: number, itemCode: string, uom?: string) {
  const row = form.value.items[index]
  if (!row || !itemCode || linkedItem(row)) return
  if (!form.value.customer) {
    saveError.value = 'ابتدا مشتری را انتخاب کنید.'
    return
  }
  const previousItemCode = row.item_code
  // Set item_code immediately so UForm validation clears without waiting for get_item_details.
  row.item_code = itemCode
  const activeForm = form.value
  itemLoading.value = index
  saveError.value = ''
  try {
    const [details, master] = await Promise.all([
      getSalesItemDetails(activeForm, row, itemCode, uom),
      getSalesItem(itemCode)
    ])
    if (form.value !== activeForm) return
    const currentRow = form.value.items[index]
    if (!currentRow) return
    const sameItem = previousItemCode === itemCode
    const isStock: 0 | 1 = master.is_stock_item ? 1 : 0
    const warehouse = isStock
      ? String((sameItem ? row.warehouse : '') || details.warehouse || form.value.set_warehouse || context.value.defaultWarehouse)
      : ''
    const numericVal = (value: unknown) => {
      const text = typeof value === 'string' || typeof value === 'number' ? String(value) : ''
      return text && Number(text) > 0 ? value as string | number : null
    }
    const priceListRate = details.price_list_rate as string | number | null | undefined
    const rate = numericVal(details.rate) ?? numericVal(priceListRate)
    const available = isStock && warehouse ? await getSalesItemStock(itemCode, warehouse) : null
    if (form.value !== activeForm) return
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
      warehouse,
      available_qty: available,
      item_tax_template: String(details.item_tax_template || (sameItem ? row.item_tax_template : '') || ''),
      income_account: String(details.income_account || (sameItem ? row.income_account : '') || context.value.defaultIncomeAccount),
      expense_account: String(details.expense_account || (sameItem ? row.expense_account : '') || context.value.defaultExpenseAccount),
      cost_center: String(details.cost_center || (sameItem ? row.cost_center : '') || context.value.defaultCostCenter),
      is_stock_item: isStock,
      has_serial_no: master.has_serial_no ? 1 : 0,
      serial_no: sameItem ? row.serial_no : '',
      server_amount: undefined
    }
  } catch (error) {
    if (form.value === activeForm) {
      if (form.value.items[index]) form.value.items[index]!.item_code = previousItemCode
      saveError.value = salesError(error, 'قیمت و جزئیات قلم از ERPNext دریافت نشد.')
    }
  } finally {
    if (itemLoading.value === index) itemLoading.value = null
  }
}

function openSerialPicker(index: number) {
  pickerIndex.value = index
  pickerOpen.value = true
}

function applyPickedSerials(serialText: string) {
  const row = form.value.items[pickerIndex.value]
  if (row) updateRow(pickerIndex.value, { serial_no: serialText })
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
    saveError.value = 'الگوی تأییدشدهٔ ارزش افزودهٔ ۱۰٪ فروش در ERPNext فعال نیست.'
    return
  }
  const activeForm = form.value
  taxLoading.value = true
  try {
    const taxes = await loadSalesTaxes(template)
    if (form.value !== activeForm) return
    if (!taxes.length || taxes.some(row => !row.account_head)) {
      throw new Error('ردیف‌های مالیات فروش از ERPNext دریافت نشد.')
    }
    activeForm.taxes_and_charges = template
    activeForm.taxes = taxes
  } catch (error) {
    if (form.value === activeForm) saveError.value = salesError(error, 'ردیف‌های مالیات فروش از ERPNext دریافت نشد.')
  } finally {
    taxLoading.value = false
  }
}

function validate(state: SalesForm) {
  return salesFormErrors(state)
}

async function triggerPdfDownload(name: string) {
  if (pdfBusy.value || !name) return
  pdfBusy.value = true
  pdfError.value = ''
  pdfNotice.value = ''
  try {
    const filename = await downloadSignatureInvoicePdf(name)
    pdfNotice.value = `فایل ${filename} دریافت شد.`
  } catch (error) {
    pdfError.value = error instanceof Error ? error.message : 'دریافت فایل PDF انجام نشد.'
  } finally {
    pdfBusy.value = false
  }
}

async function saveAndRequestSubmit(issuePdf: boolean) {
  if (saving.value || formBusy.value) return
  const errors = salesFormErrors(form.value)
  if (errors.length) {
    saveError.value = errors.map(e => e.message).join(' ')
    return
  }
  submitThenIssuePending.value = issuePdf
  const saved = await save()
  if (saved && canSubmit.value) {
    await requestSubmit(issuePdf)
  }
}

async function save(): Promise<boolean> {
  if (saving.value || formBusy.value) return false
  saving.value = true
  saveError.value = ''
  const previous = documentRecord.value
  try {
    const result = await saveSalesDocument(form.value, previous)
    const isNew = !previous
    documentRecord.value = result
    form.value = formFor(result)
    editing.value = false
    const editable = result.docstatus === 0 && result.currency === 'IRR' && !result.is_return
    const [write, submit, remove, cancel] = await Promise.all([
      editable ? hasSalesPermission('write', result.name).catch(() => false) : Promise.resolve(false),
      result.docstatus === 0 && result.currency === 'IRR' ? hasSalesPermission('submit', result.name).catch(() => false) : Promise.resolve(false),
      result.docstatus === 0 ? hasSalesPermission('delete', result.name).catch(() => false) : Promise.resolve(false),
      result.docstatus === 1 ? hasSalesPermission('cancel', result.name).catch(() => false) : Promise.resolve(false)
    ])
    canEdit.value = write
    canSubmit.value = submit
    canDelete.value = remove
    canCancel.value = cancel
    markClean()
    savedNotice.value = `فاکتور فروش «${result.name}» ذخیره شد و مبالغ توسط ERPNext محاسبه شدند.`
    if (isNew) {
      skipNextLoadFor = result.name
      await router.replace({ name: 'sales-record', params: { id: result.name } })
    }
    return true
  } catch (error) {
    saveError.value = salesError(error, 'ذخیرهٔ فاکتور فروش انجام نشد.')
    return false
  } finally {
    saving.value = false
  }
}

async function requestSubmit(issuePdf = false) {
  if (!documentRecord.value || dirty.value || editing.value || submitting.value || uncertainSubmit.value) return
  submitError.value = ''
  saveError.value = ''
  issueAfterSubmit.value = issuePdf
  const loaded = await ensureContext()
  if (!loaded || !contextLoaded.value) {
    submitError.value = 'برای ثبت نهایی، تنظیمات شرکت و فروش باید از ERPNext بارگیری شود.'
    return
  }
  const currentForm = formFor(documentRecord.value)
  const issues = salesSubmissionIssues(currentForm, context.value)
  if (issues.length) {
    submitError.value = issues.join(' ')
    return
  }
  const stockIssues = await checkSalesAvailability(currentForm)
  if (stockIssues.length) {
    submitError.value = stockIssues.join(' ')
    return
  }
  submitOpen.value = true
}

async function confirmSubmit() {
  if (!documentRecord.value || submitting.value || uncertainSubmit.value) return
  submitting.value = true
  submitError.value = ''
  pdfError.value = ''
  pdfNotice.value = ''
  const shouldIssue = issueAfterSubmit.value
  try {
    const result = await submitSalesDocument(documentRecord.value)
    documentRecord.value = result
    form.value = formFor(result)
    canEdit.value = false
    canSubmit.value = false
    canDelete.value = false
    canCancel.value = await hasSalesPermission('cancel', result.name).catch(() => false)
    submitOpen.value = false
    savedNotice.value = `فاکتور فروش «${result.name}» با موفقیت ثبت نهایی شد.`
    void loadLinkedData(result)
    if (shouldIssue) {
      invoicePreviewOpen.value = true
      void triggerPdfDownload(result.name)
    }
  } catch (error) {
    if (error instanceof FrappeApiError && (error.kind === 'network' || error.kind === 'timeout')) {
      uncertainSubmit.value = true
      submitError.value = 'پاسخ ثبت نهایی از ERPNext دریافت نشد. برای جلوگیری از ثبت تکراری، پیش از تلاش دوباره صفحه را بازخوانی کنید و وضعیت فاکتور را بررسی کنید.'
    } else {
      submitError.value = salesError(error, 'ثبت نهایی فاکتور فروش انجام نشد.')
    }
  } finally {
    submitting.value = false
  }
}

async function confirmCancel() {
  if (!documentRecord.value || cancelling.value) return
  cancelling.value = true
  cancelError.value = ''
  try {
    await cancelSalesDocument(documentRecord.value.name)
    cancelOpen.value = false
    savedNotice.value = `فاکتور فروش «${documentRecord.value.name}» لغو شد و آثار انبار و مالی مطابق ERPNext برگردانده شدند.`
    refresh.value++
  } catch (error) {
    cancelError.value = salesError(error, 'لغو فاکتور فروش انجام نشد.')
  } finally {
    cancelling.value = false
  }
}

async function confirmDelete() {
  if (!documentRecord.value || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteSalesDocument(documentRecord.value)
    deleteOpen.value = false
    await router.push({ name: 'sales' })
  } catch (error) {
    deleteError.value = salesError(error, 'حذف پیش‌نویس فروش انجام نشد.')
  } finally {
    deleting.value = false
  }
}

function openReturnModal() {
  if (!documentRecord.value) return
  returnDate.value = todayIso()
  returnRemarks.value = ''
  returnError.value = ''
  returnLines.value = (documentRecord.value.items ?? []).map(item => {
    const qty = Math.abs(Number(item.qty ?? 0))
    const serials = rowSerialList(item)
    return {
      item,
      maxQty: qty,
      returnQty: String(qty),
      serialNo: serials.join('\n')
    }
  })
  returnOpen.value = true
}

async function submitReturnDraft() {
  if (!documentRecord.value || returnSaving.value) return
  returnSaving.value = true
  returnError.value = ''
  try {
    const created = await createSalesReturnDraft(documentRecord.value, returnLines.value, returnDate.value, returnRemarks.value)
    returnOpen.value = false
    await router.push({ name: 'sales-record', params: { id: created.name } })
  } catch (error) {
    returnError.value = salesError(error, 'ایجاد پیش‌نویس برگشت از فروش انجام نشد.')
  } finally {
    returnSaving.value = false
  }
}
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4" data-testid="sales-document-page">
    <FzRecordSkeleton v-if="loading" :label="documentId === 'new' ? 'در حال آماده‌سازی فروش جدید…' : 'در حال بارگیری فاکتور فروش…'" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری فاکتور فروش" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>

    <template v-else>
      <FzRecordModal v-slot="{ cancel }" v-model:open="editing" :inline="!documentRecord" :dirty="dirty" :saving="formBusy" fluid
        :title="documentRecord ? 'ویرایش فاکتور فروش' : 'فروش جدید'"
        :description="documentRecord?.name ?? 'پیش‌نویس؛ محاسبهٔ مالیات، تخفیف، موجودی و اعتبارسنجی نهایی توسط ERPNext انجام می‌شود.'">
        <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="formBusy" @submit="save" @error="focusFormError">
          <div class="fz-form-fields space-y-4">
            <FzRecordHeader v-if="!documentRecord" title="فروش جدید">
              <template #badges><UBadge color="neutral" variant="subtle">پیش‌نویس</UBadge></template>
            </FzRecordHeader>
            <UAlert v-if="context.warnings.length || context.financialIssues.length" color="warning" variant="subtle"
              title="بررسی تنظیمات فروش"
              :description="[...new Set([...context.warnings, ...context.financialIssues])].join(' ')" />
            <UAlert v-if="saveError" role="alert" title="خطا در آماده‌سازی یا ذخیرهٔ فروش" :description="saveError" color="error" variant="subtle" />

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">اطلاعات فروش</legend>
              <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <UFormField label="مشتری" name="customer" required class="sm:col-span-2 lg:col-span-1">
                  <USelectMenu :model-value="form.customer" value-key="value" :items="customerOptions" placeholder="انتخاب مشتری"
                    :disabled="!customerOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                    @update:model-value="onCustomerChange(String($event ?? ''))" />
                </UFormField>
                <UFormField label="تاریخ فروش" name="date" required>
                  <FzDateInput v-model="form.date" />
                </UFormField>
                <UFormField label="تاریخ سررسید پرداخت" name="due_date">
                  <FzDateInput v-model="form.due_date" />
                </UFormField>
                <UFormField v-if="contacts.length" label="شخص رابط (اختیاری)" name="contact_person">
                  <USelect v-model="contactSelection" :items="contactOptions" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <UFormField v-if="addresses.length" label="نشانی مرتبط (اختیاری)" name="customer_address" class="sm:col-span-2">
                  <USelect v-model="addressSelection" :items="addressOptions" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <UFormField label="توضیحات (اختیاری)" name="remarks" class="sm:col-span-2 lg:col-span-3">
                  <UTextarea v-model="form.remarks" :rows="2" maxlength="500" autoresize class="w-full" />
                </UFormField>
              </div>
            </fieldset>

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">اقلام فروش</legend>
              <div class="space-y-3" data-testid="sales-items">
                <TransitionGroup name="fz-row" tag="div" class="space-y-3">
                  <article v-for="(row, index) in form.items" :key="row.key"
                    class="grid min-w-0 gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3"
                    :data-testid="`sales-item-${index}`">
                    <div class="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_5rem_6.5rem_8.5rem_11rem_7rem_2.75rem] lg:items-start">
                      <UFormField label="کالا یا خدمت" :name="`item_code_${index}`" required class="min-w-0">
                        <USelectMenu :model-value="row.item_code" :items="itemOptions" value-key="value"
                          placeholder="انتخاب کالا، لایسنس یا خدمت" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                          :disabled="formBusy || !itemOptions.length || linkedItem(row)"
                          @update:model-value="selectItem(index, String($event ?? ''))" />
                        <p v-if="row.item_code" class="mt-1 text-xs text-muted">
                          <bdi dir="ltr">{{ row.item_code }}</bdi>
                          <span v-if="row.is_stock_item === 0" class="ms-2">· غیرانبارشونده</span>
                        </p>
                      </UFormField>
                      <UFormField label="تعداد" :name="`qty_${index}`" required>
                        <UInput :model-value="row.qty" inputmode="decimal" dir="ltr" maxlength="30" :disabled="formBusy"
                          class="w-full" :ui="{ base: 'min-h-11' }" @update:model-value="updateRow(index, { qty: String($event ?? '') })" />
                      </UFormField>
                      <UFormField label="واحد" :name="`uom_${index}`" required>
                        <USelect :model-value="row.uom" :items="rowUomOptions(row)" placeholder="واحد" :disabled="formBusy || linkedItem(row)"
                          class="min-h-11 w-full" :ui="{ content: 'z-60' }" @update:model-value="changeUom(index, String($event ?? ''))" />
                      </UFormField>
                      <UFormField label="قیمت واحد (تومان)" :name="`rate_${index}`" required>
                        <FzAmountInput :model-value="row.rate_toman" :disabled="formBusy"
                          @update:model-value="updateRow(index, { rate_toman: $event })" />
                      </UFormField>
                      <UFormField label="تخفیف ردیف" :name="`discount_${index}`">
                        <div class="flex gap-1.5">
                          <USelect :model-value="row.discount_mode" :items="discountModeItems" class="min-h-11 w-24 shrink-0"
                            :ui="{ content: 'z-60' }" @update:model-value="updateRow(index, { discount_mode: $event as SalesDiscountMode })" />
                          <UInput v-if="row.discount_mode === 'percent'" :model-value="row.discount_percentage"
                            inputmode="decimal" dir="ltr" maxlength="8" placeholder="۰" class="min-w-0 flex-1"
                            :ui="{ base: 'min-h-11' }" @update:model-value="updateRow(index, { discount_percentage: String($event ?? '') })" />
                          <FzAmountInput v-else :model-value="row.discount_amount_toman" class="min-w-0 flex-1"
                            @update:model-value="updateRow(index, { discount_amount_toman: $event })" />
                        </div>
                      </UFormField>
                      <div class="min-w-0">
                        <p class="mb-1 text-xs font-medium text-default">جمع ردیف</p>
                        <p class="flex min-h-11 items-center text-sm font-semibold tabular-nums text-highlighted"
                          :data-testid="`sales-row-total-${index}`">{{ rowAmountText(row) }}</p>
                      </div>
                      <div class="flex items-end justify-end lg:pt-6">
                        <UTooltip :text="`حذف قلم ${index + 1}`">
                          <UButton icon="i-lucide-trash" color="error" variant="ghost" class="size-11 justify-center"
                            :aria-label="`حذف قلم ${index + 1}`" :disabled="formBusy" @click="removeItem(index)" />
                        </UTooltip>
                      </div>
                    </div>

                    <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
                      <div v-if="stockUpdate && row.is_stock_item === 1 && row.item_code" class="grid gap-3 border-t border-default pt-3 sm:grid-cols-2 lg:grid-cols-3">
                        <UFormField label="انبار مبدأ" :name="`warehouse_${index}`" required>
                          <USelect :model-value="row.warehouse" :items="warehouseOptions" placeholder="انتخاب انبار مبدأ"
                            :disabled="!warehouseOptions.length" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
                            @update:model-value="changeWarehouse(index, String($event ?? ''))" />
                        </UFormField>
                        <div class="min-w-0">
                          <p class="mb-1 text-xs font-medium text-default">موجودی واقعی انبار</p>
                          <p class="flex min-h-11 items-center text-sm font-medium tabular-nums"
                            :class="row.available_qty !== null && row.available_qty <= 0 ? 'text-error' : 'text-highlighted'"
                            :data-testid="`sales-stock-qty-${index}`">
                            {{ row.available_qty === null ? '—' : `${formatLocalizedNumber(row.available_qty) ?? row.available_qty} ${uomLabel(row.stock_uom || row.uom)}` }}
                          </p>
                        </div>
                        <div v-if="row.has_serial_no === 1" class="min-w-0 sm:col-span-2 lg:col-span-3">
                          <SerialBulkInput :model-value="row.serial_no" :required-count="rowSerialRequired(row)"
                            :disabled="formBusy" :name="`serial_${index}`" :test-id="`sales-serial-${index}`"
                            label="شماره سریال / IMEI دستگاه‌های فروخته‌شده"
                            @update:model-value="updateRow(index, { serial_no: $event })">
                            <template #actions>
                              <UButton type="button" size="xs" color="neutral" variant="outline" icon="i-lucide-list-checks"
                                :disabled="formBusy || !row.warehouse" :data-testid="`open-serial-picker-${index}`"
                                @click="openSerialPicker(index)">
                                انتخاب از سریال‌های موجود
                              </UButton>
                            </template>
                          </SerialBulkInput>
                        </div>
                      </div>
                    </Transition>
                  </article>
                </TransitionGroup>

                <p v-if="!form.items.length" role="status" class="rounded-fz-panel border border-dashed border-default p-4 text-sm text-muted">
                  هنوز قلمی به فاکتور فروش اضافه نشده است.
                </p>
                <UButton type="button" icon="i-lucide-plus" color="neutral" variant="outline" class="fz-touch-target"
                  :disabled="formBusy" @click="addItem">
                  افزودن قلم
                </UButton>
              </div>
            </fieldset>

            <fieldset :disabled="formBusy" class="fz-form-section">
              <legend class="fz-form-legend">تخفیف کل فاکتور، ارزش افزوده و خلاصه مالی</legend>
              <div class="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <UFormField label="تخفیف کل فاکتور" :name="form.discount_mode === 'percent' ? 'additional_discount_percentage' : 'discount_amount_toman'">
                  <div class="flex gap-1.5">
                    <USelect v-model="form.discount_mode" :items="discountModeItems" class="min-h-11 w-24 shrink-0" :ui="{ content: 'z-60' }" />
                    <UInput v-if="form.discount_mode === 'percent'" v-model="form.additional_discount_percentage"
                      inputmode="decimal" dir="ltr" maxlength="8" placeholder="۰" class="min-w-0 flex-1" :ui="{ base: 'min-h-11' }" />
                    <FzAmountInput v-else v-model="form.discount_amount_toman" class="min-w-0 flex-1" />
                  </div>
                </UFormField>
                <UFormField label="مبنای تخفیف کل" name="apply_discount_on" class="sm:col-span-2 lg:col-span-2">
                  <USelect v-model="form.apply_discount_on" :items="applyDiscountItems" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
                </UFormField>
                <div class="sm:col-span-2 lg:col-span-3">
                  <USwitch :model-value="vatEnabled" :loading="taxLoading" :disabled="formBusy || !context.vatTemplate"
                    :label="vatLabel" :description="vatHelp" name="vat_enabled"
                    data-testid="sales-vat-switch" @update:model-value="setVat" />
                  <UAlert v-if="otherTaxTemplate" class="mt-2" color="warning" variant="subtle" title="الگوی مالیاتی غیرتأییدشده"
                    :description="`این فاکتور از الگوی «${form.taxes_and_charges}» استفاده می‌کند که با الگوی تأییدشدهٔ ۱۰٪ هم‌خوان نیست و ثبت نهایی آن مسدود است.`" />
                </div>
              </div>

              <div class="mt-3 grid grid-cols-2 gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 sm:grid-cols-4">
                <div>
                  <p class="text-xs text-muted">جمع اقلام (پیش‌نمایش)</p>
                  <p class="mt-0.5 text-sm font-semibold tabular-nums text-highlighted" data-testid="sales-subtotal-preview">
                    {{ formatSalesToman(preview.subtotal) }}
                  </p>
                </div>
                <div>
                  <p class="text-xs text-muted">تخفیف (پیش‌نمایش)</p>
                  <p class="mt-0.5 text-sm font-semibold tabular-nums text-default" data-testid="sales-discount-preview">
                    {{ formatSalesToman(preview.totalDiscount) }}
                  </p>
                </div>
                <div>
                  <p class="text-xs text-muted">مبلغ پس از تخفیف</p>
                  <p class="mt-0.5 text-sm font-semibold tabular-nums text-highlighted" data-testid="sales-after-discount-preview">
                    {{ formatSalesToman(preview.afterDiscount) }}
                  </p>
                </div>
                <p class="self-center text-xs text-muted">
                  ارزش افزوده و مبلغ نهایی فقط پس از ذخیره توسط ERPNext محاسبه می‌شوند.
                </p>
              </div>
            </fieldset>
          </div>
          <FzFormActions submit-label="ذخیرهٔ پیش‌نویس" :saving="formBusy" :error="saveError"
            error-title="خطا در ذخیرهٔ فروش" @cancel="cancelEdit(cancel)">
            <template #secondary>
              <UDropdownMenu v-if="canCreate || canSubmit" :items="formSecondaryMenuItems">
                <UButton type="button" color="neutral" variant="outline" icon="i-lucide-chevron-down"
                  class="fz-touch-target" :disabled="formBusy" data-testid="sales-form-more-submit">
                  ثبت و صدور فاکتور
                </UButton>
              </UDropdownMenu>
            </template>
          </FzFormActions>
        </UForm>
      </FzRecordModal>

      <template v-if="documentRecord">
        <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>
        <FzRecordHeader class="fz-reveal" :title="documentRecord.is_return ? 'برگشت از فروش' : 'فاکتور فروش'">
          <template #badges>
            <UBadge :color="salesDocStatusColor(documentRecord)" variant="subtle">{{ salesDocStatusLabel(documentRecord) }}</UBadge>
            <UBadge v-if="settlement && settlement.key !== 'na'" :color="settlement.color" variant="subtle">{{ settlement.label }}</UBadge>
          </template>
          <template #subtitle>
            <bdi dir="ltr" class="wrap-anywhere">{{ documentRecord.name }}</bdi> ·
            <RouterLink :to="{ name: 'customer-record', params: { id: documentRecord.customer } }" class="hover:underline">
              {{ documentRecord.customer_name || documentRecord.customer }}
            </RouterLink>
          </template>
          <template #actions>
            <UButton icon="i-lucide-eye" color="neutral" variant="outline" class="fz-touch-target"
              data-testid="sales-invoice-preview-btn" @click="invoicePreviewOpen = true">
              پیش‌نمایش فاکتور
            </UButton>
            <UTooltip v-if="canEdit" text="ویرایش فاکتور">
              <UButton icon="i-lucide-pencil" color="neutral" variant="outline" class="fz-touch-target justify-center"
                aria-label="ویرایش فاکتور" :loading="editLoading" :disabled="dirty || editing || saving || submitting || editLoading"
                @click="startEdit" />
            </UTooltip>
            <div v-if="canSubmit" class="flex items-center">
              <UButton icon="i-lucide-check" class="fz-touch-target rounded-e-none"
                :disabled="dirty || editing || submitting || saving || editLoading || uncertainSubmit"
                data-testid="sales-submit-btn" @click="requestSubmit(false)">
                ثبت نهایی فروش
              </UButton>
              <UDropdownMenu :items="submitMenuItems">
                <UButton icon="i-lucide-chevron-down" class="fz-touch-target rounded-s-none border-s border-white/25 px-2"
                  aria-label="گزینه‌های ثبت نهایی و صدور فاکتور"
                  :disabled="dirty || editing || submitting || saving || editLoading || uncertainSubmit"
                  data-testid="sales-submit-more-btn" />
              </UDropdownMenu>
            </div>
            <UButton v-if="canReceivePayment && documentRecord.docstatus === 1 && !documentRecord.is_return && Number(documentRecord.outstanding_amount ?? 0) > 0"
              icon="i-lucide-arrow-down-left" color="success" variant="soft" class="fz-touch-target"
              data-testid="sales-receive-payment-btn" @click="openReceiveModal">
              ثبت دریافت وجه
            </UButton>
            <UButton v-if="canReturn" icon="i-lucide-rotate-ccw" color="warning" variant="outline" class="fz-touch-target"
              @click="openReturnModal">
              برگشت از فروش
            </UButton>
            <UButton v-if="canCancel" icon="i-lucide-undo-2" color="error" variant="outline" class="fz-touch-target"
              :disabled="cancelling" @click="cancelError = ''; cancelOpen = true">
              لغو سند
            </UButton>
            <UDropdownMenu :items="menuItems">
              <UButton icon="i-lucide-ellipsis" color="neutral" variant="ghost" class="fz-touch-target justify-center"
                aria-label="عملیات فاکتور فروش" />
            </UDropdownMenu>
          </template>
        </FzRecordHeader>

        <UAlert v-if="pdfError" role="alert" color="warning" variant="subtle"
          title="فروش ثبت شده است، اما صدور فایل PDF انجام نشد"
          :description="`${pdfError} فروش، موجودی و حسابداری دست‌نخورده باقی مانده‌اند و نیازی به ثبت دوباره نیست.`"
          data-testid="sales-pdf-retry-alert">
          <template #actions>
            <UButton size="xs" color="warning" variant="outline" icon="i-lucide-file-down" :loading="pdfBusy"
              data-testid="sales-pdf-retry-btn" @click="triggerPdfDownload(documentRecord.name)">
              دریافت دوباره PDF
            </UButton>
          </template>
        </UAlert>
        <p v-else-if="pdfNotice" role="status" class="text-sm text-success">{{ pdfNotice }}</p>
        <UAlert v-if="saveError || submitError || cancelError" role="alert" title="عملیات فروش انجام نشد"
          :description="submitError || cancelError || saveError" color="error" variant="subtle">
          <template v-if="uncertainSubmit" #actions>
            <UButton size="xs" color="error" variant="outline" @click="refresh++">بازخوانی وضعیت فاکتور</UButton>
          </template>
        </UAlert>
        <UAlert v-else-if="canSubmit && contextLoaded && submissionIssues.length" color="warning" variant="subtle"
          title="ثبت نهایی تا رفع نواقص زیر مسدود است" :description="submissionIssues.join(' ')" />

        <div class="grid items-start gap-3 lg:grid-cols-2 fz-reveal" style="--fz-reveal-order: 1">
          <FzRecordSection title="اطلاعات فاکتور" icon="i-lucide-receipt">
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
              <FzInfoItem label="مشتری">
                <RouterLink :to="{ name: 'customer-record', params: { id: documentRecord.customer } }" class="hover:underline">
                  {{ documentRecord.customer_name || documentRecord.customer }}
                </RouterLink>
              </FzInfoItem>
              <FzInfoItem label="تاریخ فروش">{{ documentRecord.posting_date ? formatJalaliDate(documentRecord.posting_date) : '—' }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.due_date" label="سررسید پرداخت">{{ formatJalaliDate(documentRecord.due_date) }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.tax_id" label="شناسه اقتصادی">{{ documentRecord.tax_id }}</FzInfoItem>
              <FzInfoItem v-if="documentRecord.return_against" label="فاکتور اصلی">
                <RouterLink :to="{ name: 'sales-record', params: { id: documentRecord.return_against } }" class="text-primary hover:underline">
                  <bdi dir="ltr">{{ documentRecord.return_against }}</bdi>
                </RouterLink>
              </FzInfoItem>
              <FzInfoItem v-if="documentRecord.contact_display || documentRecord.contact_mobile" label="تماس مرتبط">
                <span>{{ [documentRecord.contact_display, documentRecord.contact_mobile].filter(Boolean).join(' · ') }}</span>
              </FzInfoItem>
              <FzInfoItem v-if="documentRecord.address_display" label="نشانی" class="col-span-full">
                <span class="whitespace-pre-line">{{ documentRecord.address_display.replace(/<br\s*\/?>/gi, '\n') }}</span>
              </FzInfoItem>
              <FzInfoItem v-if="documentRecord.remarks" label="توضیحات" class="col-span-full">
                <span class="whitespace-pre-line">{{ documentRecord.remarks }}</span>
              </FzInfoItem>
            </dl>
          </FzRecordSection>

          <FzRecordSection title="خلاصه مالی" icon="i-lucide-calculator">
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
              <FzInfoItem label="جمع اقلام" data-testid="sales-net-total">{{ formatSalesAmount(documentRecord.net_total, documentRecord.currency) }}</FzInfoItem>
              <FzInfoItem v-if="Number(documentRecord.discount_amount ?? 0) > 0" label="تخفیف کل" data-testid="sales-discount-total">
                {{ formatSalesAmount(documentRecord.discount_amount, documentRecord.currency) }}
              </FzInfoItem>
              <FzInfoItem v-for="(tax, index) in documentRecord.taxes ?? []" :key="tax.name ?? index"
                :label="tax.description || 'ارزش افزوده'" :data-testid="`sales-tax-${index}`">
                {{ formatSalesAmount(tax.tax_amount, documentRecord.currency) }}
              </FzInfoItem>
              <FzInfoItem label="مبلغ نهایی" class="text-base font-semibold" data-testid="sales-grand-total">
                {{ formatSalesAmount(documentRecord.grand_total, documentRecord.currency) }}
              </FzInfoItem>
              <FzInfoItem v-if="documentRecord.docstatus === 1 && !documentRecord.is_return" label="تسویه‌شده" data-testid="sales-settled-amount">
                {{ settledText }}
              </FzInfoItem>
              <FzInfoItem v-if="documentRecord.docstatus === 1 && !documentRecord.is_return" label="مانده قابل دریافت" data-testid="sales-outstanding">
                {{ formatSalesAmount(documentRecord.outstanding_amount, documentRecord.currency) }}
              </FzInfoItem>
            </dl>
            <p class="mt-3 text-xs text-muted">همهٔ مبالغ از پاسخ معتبر ERPNext خوانده می‌شوند.</p>
          </FzRecordSection>
        </div>

        <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 2" title="اقلام فروش" icon="i-lucide-list-ordered">
          <div class="divide-y divide-default">
            <article v-for="(item, index) in documentRecord.items" :key="item.name ?? index" class="grid gap-2 py-3 first:pt-0 last:pb-0">
              <div class="min-w-0">
                <RouterLink :to="{ name: 'item-record', params: { id: item.item_code } }" class="font-medium text-highlighted hover:underline">
                  {{ item.item_name }}
                </RouterLink>
                <p class="text-xs text-muted"><bdi dir="ltr">{{ item.item_code }}</bdi><span v-if="item.warehouse"> · {{ item.warehouse }}</span></p>
              </div>
              <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <FzInfoItem label="تعداد">{{ numberText(item.qty) }} {{ uomLabel(item.uom) }}</FzInfoItem>
                <FzInfoItem label="قیمت واحد">{{ formatSalesAmount(item.rate, documentRecord.currency) }}</FzInfoItem>
                <FzInfoItem v-if="Number(item.discount_percentage ?? 0) > 0" label="تخفیف">{{ numberText(item.discount_percentage) }}٪</FzInfoItem>
                <FzInfoItem v-else-if="Number(item.discount_amount ?? 0) > 0" label="تخفیف">{{ formatSalesAmount(item.discount_amount, documentRecord.currency) }}</FzInfoItem>
                <FzInfoItem label="جمع ردیف">{{ formatSalesAmount(item.amount, documentRecord.currency) }}</FzInfoItem>
              </dl>
              <div v-if="rowSerialList(item).length" class="min-w-0">
                <p class="text-xs text-muted">شماره سریال‌ها ({{ toPersianDigits(rowSerialList(item).length) }})</p>
                <p class="mt-1 max-h-36 overflow-y-auto whitespace-pre-line rounded-fz-control border border-default bg-[var(--ui-bg-muted)] p-2 font-mono text-xs text-default">
                  <bdi dir="ltr">{{ rowSerialList(item).join('\n') }}</bdi>
                </p>
              </div>
            </article>
          </div>
        </FzRecordSection>

        <div v-if="documentRecord.docstatus !== 0 && (linkedStock.length || linkedPayments.length || linkedReturns.length)"
          class="grid items-start gap-3 lg:grid-cols-2 fz-reveal" style="--fz-reveal-order: 3">
          <FzRecordSection v-if="linkedStock.length" title="اسناد انباری مرتبط" icon="i-lucide-warehouse">
            <ul class="divide-y divide-default text-sm">
              <li v-for="entry in linkedStock" :key="entry.name" class="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <div class="min-w-0">
                  <RouterLink :to="{ name: 'inventory-item-record', params: { id: entry.item_code } }" class="font-medium text-primary hover:underline">
                    <bdi dir="ltr">{{ entry.item_code }}</bdi>
                  </RouterLink>
                  <p class="text-xs text-muted">{{ entry.warehouse }}</p>
                </div>
                <span class="font-medium tabular-nums" :class="Number(entry.actual_qty) < 0 ? 'text-error' : 'text-success'">
                  {{ Number(entry.actual_qty) > 0 ? '+' : '' }}{{ numberText(entry.actual_qty) }} {{ uomLabel(entry.stock_uom || '') }}
                </span>
              </li>
            </ul>
          </FzRecordSection>

          <FzRecordSection v-if="linkedPayments.length" title="سوابق پرداخت" icon="i-lucide-banknote">
            <ul class="divide-y divide-default text-sm">
              <li v-for="pay in linkedPayments" :key="pay.name" class="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <div class="min-w-0">
                  <p class="font-medium"><bdi dir="ltr">{{ pay.name }}</bdi></p>
                  <p class="text-xs text-muted">{{ pay.posting_date ? formatJalaliDate(pay.posting_date) : '—' }}<span v-if="pay.mode_of_payment"> · {{ pay.mode_of_payment }}</span></p>
                </div>
                <span class="font-medium tabular-nums text-success">{{ formatSalesAmount(pay.allocated_amount, documentRecord.currency) }}</span>
              </li>
            </ul>
          </FzRecordSection>

          <FzRecordSection v-if="linkedReturns.length" title="اسناد برگشت از فروش" icon="i-lucide-rotate-ccw">
            <ul class="divide-y divide-default text-sm">
              <li v-for="ret in linkedReturns" :key="ret.name" class="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <RouterLink :to="{ name: 'sales-record', params: { id: ret.name } }" class="font-medium text-primary hover:underline">
                  <bdi dir="ltr">{{ ret.name }}</bdi>
                </RouterLink>
                <div class="flex items-center gap-2">
                  <UBadge :color="salesDocStatusColor({ docstatus: ret.docstatus, is_return: 1 })" variant="subtle">
                    {{ salesDocStatusLabel({ docstatus: ret.docstatus, is_return: 1 }) }}
                  </UBadge>
                  <span class="tabular-nums">{{ formatSalesAmount(ret.grand_total, ret.currency || documentRecord.currency) }}</span>
                </div>
              </li>
            </ul>
          </FzRecordSection>
        </div>

        <FzDocumentGlPanel
          voucher-type="Sales Invoice"
          :voucher-no="documentRecord.name"
          :currency="documentRecord.currency"
          :docstatus="documentRecord.docstatus"
        />
      </template>
    </template>

    <FzSerialPickerModal v-if="pickerRow" v-model:open="pickerOpen"
      :item-code="pickerRow.item_code" :item-name="pickerRow.item_name" :warehouse="pickerRow.warehouse"
      :selected-text="pickerRow.serial_no" :required-count="rowSerialRequired(pickerRow)"
      :excluded-serials="pickerExcluded" @apply="applyPickedSerials" />

    <UModal v-model:open="returnOpen" title="ایجاد برگشت از فروش"
      :description="`سند برگشت استاندارد متصل به فاکتور ${documentRecord?.name ?? ''} به‌صورت پیش‌نویس ایجاد می‌شود.`"
      :ui="{ content: 'sm:max-w-2xl' }" data-testid="sales-return-modal">
      <template #body>
        <div class="space-y-4">
          <UAlert v-if="returnError" role="alert" color="error" variant="subtle" :description="returnError" />
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="تاریخ برگشت" required>
              <FzDateInput v-model="returnDate" />
            </UFormField>
            <UFormField label="توضیحات (اختیاری)">
              <UInput v-model="returnRemarks" maxlength="300" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
          </div>
          <div class="divide-y divide-default rounded-fz-panel border border-default">
            <div v-for="(line, index) in returnLines" :key="line.item.name ?? index" class="space-y-2 p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="font-medium text-highlighted">{{ line.item.item_name }}</p>
                  <p class="text-xs text-muted"><bdi dir="ltr">{{ line.item.item_code }}</bdi> · حداکثر: {{ numberText(line.maxQty) }}</p>
                </div>
                <UFormField label="تعداد برگشت" class="w-32">
                  <UInput v-model="line.returnQty" inputmode="decimal" dir="ltr" :ui="{ base: 'min-h-11' }" />
                </UFormField>
              </div>
              <SerialBulkInput v-if="documentRecord?.update_stock && line.item.has_serial_no && Number(line.returnQty) > 0"
                v-model="line.serialNo" :required-count="requiredSerialCount(line.returnQty, line.item.conversion_factor || 1)"
                label="سریال‌های برگشتی" />
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="returnSaving" @click="returnOpen = false">انصراف</UButton>
          <UButton color="warning" class="fz-touch-target" :loading="returnSaving" @click="submitReturnDraft">
            ساخت پیش‌نویس برگشت
          </UButton>
        </div>
      </template>
    </UModal>

    <FzConfirmDialog v-model:open="submitOpen" :title="issueAfterSubmit ? 'ثبت نهایی فروش و صدور فاکتور' : 'ثبت نهایی فاکتور فروش'" confirm-color="primary"
      :description="issueAfterSubmit
        ? `پس از ثبت نهایی، موجودی و آثار مالی توسط ERPNext ثبت می‌شوند و سپس فاکتور فرزام نمایش و دانلود می‌شود. آیا «${documentRecord?.name ?? ''}» را ثبت نهایی می‌کنید؟`
        : `پس از ثبت نهایی، موجودی اقلام انبارشونده و آثار مالی توسط ERPNext ثبت می‌شوند. آیا «${documentRecord?.name ?? ''}» را ثبت نهایی می‌کنید؟`"
      :confirm-label="issueAfterSubmit ? 'ثبت فروش و صدور فاکتور' : 'ثبت نهایی فروش'" :loading="submitting" :error="submitError" error-title="خطا در ثبت نهایی فروش" @confirm="confirmSubmit" />
    <FzInvoicePreviewModal
      v-if="documentRecord"
      v-model:open="invoicePreviewOpen"
      :invoice-name="documentRecord.name"
      :external-error="pdfError"
      @retry-pdf="triggerPdfDownload(documentRecord.name)"
    />
    <TreasuryPaymentModal
      v-if="documentRecord"
      v-model:open="receiveOpen"
      :context="treasuryContext"
      mode="Receive"
      prefill-party-type="Customer"
      :prefill-party="documentRecord.customer"
      :prefill-invoice="documentRecord.name"
      @saved="onPaymentReceived"
    />
    <FzConfirmDialog v-model:open="cancelOpen" title="لغو فاکتور فروش" confirm-color="error"
      :description="`با لغو «${documentRecord?.name ?? ''}»، آثار انباری و مالی آن طبق قوانین ERPNext برگردانده می‌شوند. آیا ادامه می‌دهید؟`"
      confirm-label="لغو سند" :loading="cancelling" :error="cancelError" error-title="خطا در لغو فروش" @confirm="confirmCancel" />
    <FzConfirmDialog v-model:open="deleteOpen" title="حذف پیش‌نویس فروش"
      :description="`فقط این پیش‌نویس حذف می‌شود و هیچ سند ثبت‌شده‌ای حذف نخواهد شد. آیا «${documentRecord?.name ?? ''}» را حذف می‌کنید؟`"
      confirm-label="حذف پیش‌نویس" :loading="deleting" :error="deleteError" error-title="خطا در حذف پیش‌نویس" @confirm="confirmDelete" />
  </section>
</template>
