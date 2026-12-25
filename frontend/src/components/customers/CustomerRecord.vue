<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { FormError } from '@nuxt/ui'
import { focusFormError } from '../../composables/focusFormError'
import { useCollapseMotion } from '../../composables/useCollapseMotion'
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import FzConfirmDialog from '../farzam/FzConfirmDialog.vue'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../farzam/FzRecordSkeleton.vue'
import CustomerRelations from './CustomerRelations.vue'
import FzInvoicePreviewModal from '../sales/FzInvoicePreviewModal.vue'
import TreasuryPaymentModal from '../treasury/TreasuryPaymentModal.vue'
import {
  emptyTreasuryContext,
  formatTreasuryAmount,
  hasTreasuryPermission,
  listPartyPayments,
  loadTreasuryContext,
  paymentAmountForDisplay,
  paymentTypeColor,
  paymentTypeLabel,
  type PaymentListRow,
  type TreasuryContext
} from '../../services/treasuryService'
import {
  CUSTOMER_TYPES, customerError, customerGroupLabel, customerIdentityErrors, customerTypeLabel, deleteCustomer,
  deletePartyError, getCustomer, hasCustomerPermission, isCustomerSaveUncertain, listCustomerChoices, saveCustomer,
  type Customer, type CustomerForm, type CustomerType, type PartyDoctype
} from '../../services/customerService'
import { deleteSupplier, getSupplier, saveSupplier } from '../../services/supplierService'
import { formatSalesAmount, hasSalesPermission, salesDocStatusColor, salesDocStatusLabel } from '../../services/salesService'
import { listCustomerSalesInvoices, type LinkedSalesInvoiceSummary } from '../../services/signatureInvoiceService'
import { formatJalaliDate, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ customerId: string | null, party?: PartyDoctype, startEdit?: boolean }>(), {
  party: 'Customer',
  startEdit: false
})
const isSupplier = computed(() => props.party === 'Supplier')
const partyLabel = computed(() => isSupplier.value ? 'تأمین‌کننده' : 'مشتری')
const pluralLabel = computed(() => isSupplier.value ? 'تأمین‌کنندگان' : 'مشتریان')
const listRoute = computed(() => isSupplier.value ? 'suppliers' : 'customers')
const emit = defineEmits<{ created: [id: string], cancel: [], verifyList: [name: string], busy: [saving: boolean], dirty: [value: boolean] }>()
const router = useRouter()
const customer = ref<Customer>()
const editing = ref(false)
const loading = ref(false)
const saving = ref(false)
const relationsSaving = ref(false)
const canEdit = ref(false)
const canDelete = ref(false)
const loadError = ref('')
const saveError = ref('')
const groupNotice = ref('')
const showOptional = ref(false)
const uncertainCreate = ref(false)
const savedNotice = ref('')
const refresh = ref(0)
const groups = ref<string[]>([])
const form = reactive<CustomerForm>({
  customer_name: '', customer_type: 'Individual', customer_group: '', disabled: false, tax_id: '', customer_details: ''
})
const emptyGroup = 'group:none'
const groupOptions = computed(() => [
  { value: emptyGroup, label: 'بدون گروه' },
  ...groups.value.map(group => ({ value: group, label: customerGroupLabel(group) }))
])
const typeOptions = computed<{ value: CustomerType, label: string }[]>(() => {
  const options: { value: CustomerType, label: string }[] = CUSTOMER_TYPES.map(type => ({ ...type }))
  if (!options.some(option => option.value === form.customer_type)) {
    options.unshift({ value: form.customer_type, label: customerTypeLabel(form.customer_type) })
  }
  return options
})
const groupSelection = computed({
  get: () => form.customer_group || emptyGroup,
  set: (value: string) => { form.customer_group = value === emptyGroup ? '' : value }
})
let editRequest = 0
const { dirty, markClean } = useUnsavedForm(() => form, () => editing.value, () => saving.value)
watch(dirty, value => emit('dirty', value), { flush: 'sync' })
const deleteOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')
const salesAllowed = ref(false)
const salesLoading = ref(false)
const salesRows = ref<LinkedSalesInvoiceSummary[]>([])
const previewOpen = ref(false)
const previewInvoice = ref('')
const paymentAllowed = ref(false)
const paymentCreateAllowed = ref(false)
const partyPayments = ref<PaymentListRow[]>([])
const payModalOpen = ref(false)
const treasuryContext = ref<TreasuryContext>(emptyTreasuryContext())

async function openPartyPaymentModal() {
  if (!customer.value) return
  treasuryContext.value = await loadTreasuryContext()
  payModalOpen.value = true
}

function onPartyPaymentSaved() {
  savedNotice.value = isSupplier.value ? 'پرداخت وجه ثبت شد.' : 'دریافت وجه ثبت شد.'
  refresh.value++
}

watch(customer, async (record, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  partyPayments.value = []
  paymentAllowed.value = false
  paymentCreateAllowed.value = false
  if (!record) return
  const [canRead, canCreate] = await Promise.all([
    hasTreasuryPermission('Payment Entry', 'read').catch(() => false),
    hasTreasuryPermission('Payment Entry', 'create').catch(() => false)
  ])
  if (!current) return
  paymentAllowed.value = canRead
  paymentCreateAllowed.value = canCreate
  if (!canRead) return
  const rows = await listPartyPayments(props.party, record.name, 8)
  if (current) partyPayments.value = rows
}, { immediate: true })

function openInvoicePreview(name: string) {
  previewInvoice.value = name
  previewOpen.value = true
}

watch([customer, isSupplier], async ([record, supplier], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  salesRows.value = []
  salesAllowed.value = false
  if (!record || supplier) { salesLoading.value = false; return }
  salesLoading.value = true
  try {
    const allowed = await hasSalesPermission('read').catch(() => false)
    if (!current || !allowed) return
    salesAllowed.value = true
    const list = await listCustomerSalesInvoices(record.name, 10).catch(() => [] as LinkedSalesInvoiceSummary[])
    if (current) salesRows.value = list
  } finally {
    if (current) salesLoading.value = false
  }
}, { immediate: true })

const menuItems = computed(() => [[
  ...(canEdit.value && customer.value
    ? [{ label: `ویرایش ${partyLabel.value}`, icon: 'i-lucide-pencil', onSelect: () => { startEdit() } }]
    : []),
  ...(canDelete.value && customer.value
    ? [{ label: `حذف ${partyLabel.value}`, icon: 'i-lucide-trash', color: 'error' as const, onSelect: openDelete }]
    : []),
  { label: `بازگشت به فهرست ${pluralLabel.value}`, icon: 'i-lucide-chevron-right', onSelect: () => { void router.push({ name: listRoute.value }) } }
]])

watch([() => props.customerId, refresh], async ([id], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  editRequest++
  customer.value = undefined
  editing.value = false
  loadError.value = ''
  savedNotice.value = ''
  canEdit.value = false
  canDelete.value = false
  deleteOpen.value = false
  deleteError.value = ''
  loading.value = true
  try {
    if (!id) {
      await startEdit(undefined, () => current)
      return
    }
    const data = await (isSupplier.value ? getSupplier(id) : getCustomer(id))
    if (!current) return
    customer.value = data
    const [allowedWrite, allowedDelete] = await Promise.all([
      hasCustomerPermission(props.party, 'write', id).catch(() => false),
      hasCustomerPermission(props.party, 'delete', id).catch(() => false)
    ])
    if (!current) return
    canEdit.value = allowedWrite
    canDelete.value = allowedDelete
    if (props.startEdit && allowedWrite) void startEdit(data)
  } catch (error) {
    if (current) loadError.value = customerError(error, `پروندهٔ ${partyLabel.value} بارگیری نشد.`)
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

async function startEdit(record = customer.value, isCurrent = () => true) {
  const request = ++editRequest
  saveError.value = ''
  uncertainCreate.value = false
  showOptional.value = Boolean(record)
  savedNotice.value = ''
  groupNotice.value = ''
  groups.value = record?.customer_group ? [record.customer_group] : []
  Object.assign(form, {
    customer_name: record?.customer_name ?? '',
    customer_type: record?.customer_type ?? 'Individual',
    customer_group: record?.customer_group ?? '',
    disabled: Boolean(record?.disabled),
    tax_id: record?.tax_id ?? '',
    customer_details: record?.customer_details ?? '',
    custom_ir_personal_national_id: record?.custom_ir_personal_national_id ?? '',
    custom_ir_company_national_id: record?.custom_ir_company_national_id ?? '',
    custom_ir_company_registration_number: record?.custom_ir_company_registration_number ?? ''
  })
  markClean()
  editing.value = true
  try {
    const options = await listCustomerChoices(isSupplier.value ? 'Supplier Group' : 'Customer Group')
    if (request === editRequest && isCurrent() && editing.value) {
      groups.value = [...new Set([...(record?.customer_group ? [record.customer_group] : []), ...options])]
    }
  } catch {
    if (request === editRequest && isCurrent() && editing.value) groupNotice.value = 'فهرست گروه‌ها در دسترس نیست.'
  }
}

function cancelEdit() {
  emit('cancel')
}

function openDelete() {
  deleteError.value = ''
  deleteOpen.value = true
}

async function confirmDelete() {
  if (!customer.value || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await (isSupplier.value ? deleteSupplier(customer.value.name) : deleteCustomer(customer.value.name))
    deleteOpen.value = false
    await router.push({ name: listRoute.value })
  } catch (error) {
    deleteError.value = deletePartyError(error, partyLabel.value)
  } finally {
    deleting.value = false
  }
}

function validate(state: CustomerForm): FormError[] {
  const errors: FormError[] = []
  if (!state.customer_name.trim()) errors.push({ name: 'customer_name', message: `نام ${partyLabel.value} را وارد کنید.` })
  const identityErrors = isSupplier.value ? [] : customerIdentityErrors(state)
  if (identityErrors.length) showOptional.value = true
  return [...errors, ...identityErrors]
}

async function submit() {
  if (saving.value || uncertainCreate.value) return
  saving.value = true
  emit('busy', true)
  saveError.value = ''
  const previous = customer.value
  try {
    const result = await (isSupplier.value ? saveSupplier(form, previous) : saveCustomer(form, previous))
    markClean()
    if (!previous) {
      editing.value = false
      emit('created', result.name)
      return
    }
    customer.value = result
    editing.value = false
    savedNotice.value = `تغییرات ${partyLabel.value} ذخیره شد.`
    canEdit.value = await hasCustomerPermission(props.party, 'write', result.name).catch(() => false)
    canDelete.value = await hasCustomerPermission(props.party, 'delete', result.name).catch(() => false)
  } catch (error) {
    saveError.value = customerError(error, `ذخیرهٔ ${partyLabel.value} انجام نشد.`)
    if (!previous && isCustomerSaveUncertain(error)) {
      uncertainCreate.value = true
      emit('verifyList', form.customer_name.trim())
    }
  } finally {
    saving.value = false
    emit('busy', false)
  }
}

const { onEnter: onCollapseEnter, onLeave: onCollapseLeave, onCancel: onCollapseCancel } = useCollapseMotion()

const typeLabel = (value: string) => customerTypeLabel(value)
const nameLabel = computed(() => ({
  Individual: 'نام و نام خانوادگی',
  Company: 'نام شرکت یا شخص حقوقی',
  Partnership: 'نام مشارکت'
})[form.customer_type])
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4">
    <FzRecordSkeleton v-if="loading && !editing" label="در حال بارگیری پرونده…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری پرونده" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>
    <FzRecordModal v-slot="{ cancel }" v-model:open="editing" :inline="!customer" :dirty="dirty" :saving="saving"
      :title="`ویرایش ${partyLabel}`" :description="customer?.customer_name ?? ''">
      <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="saving" @submit="submit" @error="focusFormError">
        <div class="fz-form-fields space-y-4">
          <fieldset :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">مشخصات پایه</legend>
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-3">
              <UFormField :label="`نوع ${partyLabel}`" name="customer_type">
                <USelect v-model="form.customer_type" :items="typeOptions" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
              </UFormField>
              <UFormField :label="nameLabel" name="customer_name" required class="sm:col-span-2">
                <UInput v-model="form.customer_name" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
            </div>
          </fieldset>
          <UButton v-if="!customer" type="button" color="neutral" variant="ghost" class="fz-touch-target"
            :aria-expanded="showOptional" aria-controls="customer-optional-fields customer-optional-notes"
            :icon="showOptional ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
            @click="showOptional = !showOptional">اطلاعات اختیاری</UButton>
          <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
          <fieldset v-if="showOptional" id="customer-optional-fields" :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">طبقه‌بندی و شناسه‌ها</legend>
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2">
              <UFormField :label="`گروه ${partyLabel}`" name="customer_group" :help="groupNotice || undefined">
                <USelect v-model="groupSelection" :items="groupOptions" :disabled="!groups.length || saving" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
              </UFormField>
              <UFormField label="شماره اقتصادی" name="tax_id">
                <UInput v-model="form.tax_id" inputmode="numeric" dir="ltr" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <UFormField v-if="!isSupplier && form.customer_type === 'Individual'" label="کد ملی" name="custom_ir_personal_national_id">
                <UInput v-model="form.custom_ir_personal_national_id" inputmode="numeric" dir="ltr" maxlength="10" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
              <template v-if="!isSupplier && form.customer_type === 'Company'">
                <UFormField label="شناسهٔ ملی" name="custom_ir_company_national_id">
                  <UInput v-model="form.custom_ir_company_national_id" inputmode="numeric" dir="ltr" maxlength="11" class="w-full" :ui="{ base: 'min-h-11' }" />
                </UFormField>
                <UFormField label="شمارهٔ ثبت شرکت" name="custom_ir_company_registration_number">
                  <UInput v-model="form.custom_ir_company_registration_number" inputmode="numeric" dir="ltr" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
                </UFormField>
              </template>
            </div>
          </fieldset>
          </Transition>
          <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
          <fieldset v-if="showOptional" id="customer-optional-notes" :disabled="saving" class="fz-form-section">
            <legend class="fz-form-legend">توضیحات و وضعیت</legend>
            <div class="grid min-w-0 gap-3">
              <UFormField :label="`توضیحات ${partyLabel}`" name="customer_details">
                <UTextarea v-model="form.customer_details" :rows="3" class="w-full" />
              </UFormField>
              <UCheckbox v-model="form.disabled" label="غیرفعال" name="disabled" class="min-h-11 items-center" />
            </div>
          </fieldset>
          </Transition>
        </div>
        <FzFormActions :submit-label="customer ? 'ذخیرهٔ تغییرات' : `ثبت ${partyLabel}`" :saving="saving" :error="saveError" :error-title="`خطا در ذخیرهٔ ${partyLabel}`"
          :uncertain="uncertainCreate ? `نتیجهٔ ثبت نامشخص است. پیش از ثبت دوباره، ${partyLabel} را در فهرست جستجو کنید.` : ''" @cancel="customer ? cancel() : cancelEdit()" />
      </UForm>
    </FzRecordModal>
    <div v-if="customer && !loading && !loadError" class="space-y-4">
      <FzRecordHeader class="fz-reveal" :title="customer.customer_name">
        <template #badges>
          <UBadge color="primary" variant="subtle">{{ typeLabel(customer.customer_type) }}</UBadge>
          <UBadge :color="customer.disabled ? 'neutral' : 'success'" variant="subtle">{{ customer.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
        </template>
        <template #subtitle>
          کد {{ partyLabel }}: <bdi dir="ltr" class="tabular-nums">{{ customer.name }}</bdi>
        </template>
        <template #actions>
          <UTooltip v-if="canEdit" :text="`ویرایش ${partyLabel}`">
            <UButton
              icon="i-lucide-pencil" :aria-label="`ویرایش ${partyLabel}`" color="neutral"
              variant="outline" size="sm" class="fz-touch-target justify-center" :disabled="relationsSaving" @click="startEdit()"
            />
          </UTooltip>
          <UDropdownMenu :items="menuItems">
            <UButton
              icon="i-lucide-ellipsis" :aria-label="`عملیات ${partyLabel}`" color="neutral" variant="ghost" size="sm"
              class="fz-touch-target justify-center" :disabled="relationsSaving || deleting"
            />
          </UDropdownMenu>
        </template>
      </FzRecordHeader>
      <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 1" title="اطلاعات هویتی و ثبتی" icon="i-lucide-id-card">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <FzInfoItem label="کد مشتری"><bdi dir="ltr" class="tabular-nums">{{ customer.name }}</bdi></FzInfoItem>
          <FzInfoItem :label="`نوع ${partyLabel}`">{{ typeLabel(customer.customer_type) }}</FzInfoItem>
          <FzInfoItem :label="`گروه ${partyLabel}`">{{ customer.customer_group ? customerGroupLabel(customer.customer_group) : '—' }}</FzInfoItem>
          <FzInfoItem label="شماره اقتصادی">
            <bdi v-if="customer.tax_id" dir="ltr" class="tabular-nums">{{ toPersianDigits(customer.tax_id) }}</bdi>
            <span v-else class="text-muted">—</span>
          </FzInfoItem>
          <template v-if="customer.customer_type === 'Individual'">
            <FzInfoItem label="کد ملی">
              <bdi v-if="customer.custom_ir_personal_national_id" dir="ltr" class="tabular-nums">{{ toPersianDigits(customer.custom_ir_personal_national_id) }}</bdi>
              <span v-else class="text-muted">—</span>
            </FzInfoItem>
          </template>
          <template v-else-if="customer.customer_type === 'Company'">
            <FzInfoItem label="شناسهٔ ملی">
              <bdi v-if="customer.custom_ir_company_national_id" dir="ltr" class="tabular-nums">{{ toPersianDigits(customer.custom_ir_company_national_id) }}</bdi>
              <span v-else class="text-muted">—</span>
            </FzInfoItem>
            <FzInfoItem label="شمارهٔ ثبت شرکت">
              <bdi v-if="customer.custom_ir_company_registration_number" dir="ltr" class="tabular-nums">{{ toPersianDigits(customer.custom_ir_company_registration_number) }}</bdi>
              <span v-else class="text-muted">—</span>
            </FzInfoItem>
          </template>
        </dl>
      </FzRecordSection>

      <CustomerRelations :key="customer.name" :customer="customer" :party="party" @busy="relationsSaving = $event" />

      <FzRecordSection v-if="!isSupplier && salesAllowed && (salesLoading || salesRows.length)" class="fz-reveal"
        style="--fz-reveal-order: 3" title="فاکتورهای فروش" icon="i-lucide-receipt" data-testid="customer-sales-section">
        <div v-if="salesLoading" role="status" class="fz-skeleton-delayed flex items-center gap-2 text-sm text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" aria-hidden="true" />
          در حال بارگیری فاکتورهای فروش…
        </div>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="inv in salesRows" :key="inv.name" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <RouterLink :to="{ name: 'sales-record', params: { id: inv.name } }" class="font-medium text-primary hover:underline">
                  <bdi dir="ltr">{{ inv.name }}</bdi>
                </RouterLink>
                <UBadge :color="salesDocStatusColor(inv)" variant="subtle" size="sm">{{ salesDocStatusLabel(inv) }}</UBadge>
              </div>
              <p class="text-xs text-muted">{{ inv.posting_date ? formatJalaliDate(inv.posting_date) : '—' }}</p>
            </div>
            <div class="flex items-center gap-2">
              <span class="font-medium tabular-nums">{{ formatSalesAmount(inv.grand_total, inv.currency) }}</span>
              <UTooltip :text="`پیش‌نمایش فاکتور ${inv.name}`">
                <UButton icon="i-lucide-file-text" size="xs" color="neutral" variant="ghost"
                  class="min-h-9 min-w-9 justify-center" :aria-label="`پیش‌نمایش فاکتور ${inv.name}`"
                  @click="openInvoicePreview(inv.name)" />
              </UTooltip>
            </div>
          </li>
        </ul>
      </FzRecordSection>

      <FzRecordSection v-if="paymentAllowed && (partyPayments.length || paymentCreateAllowed)" class="fz-reveal"
        style="--fz-reveal-order: 3.5" :title="isSupplier ? 'سوابق پرداخت به تأمین‌کننده' : 'سوابق دریافت از مشتری'" icon="i-lucide-landmark" data-testid="party-payments-section">
        <template #actions>
          <UButton v-if="paymentCreateAllowed" size="xs" color="primary" variant="soft"
            :icon="isSupplier ? 'i-lucide-arrow-up-right' : 'i-lucide-arrow-down-left'"
            @click="openPartyPaymentModal">
            {{ isSupplier ? 'ثبت پرداخت وجه' : 'ثبت دریافت وجه' }}
          </UButton>
        </template>
        <p v-if="!partyPayments.length" class="text-sm text-muted">هنوز سند دریافت یا پرداختی برای این طرف حساب ثبت نشده است.</p>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="pay in partyPayments" :key="pay.name" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <RouterLink :to="{ name: 'treasury-payment', params: { id: pay.name } }" class="font-medium text-primary hover:underline">
                  <bdi dir="ltr">{{ pay.name }}</bdi>
                </RouterLink>
                <UBadge :color="paymentTypeColor(pay.payment_type)" variant="subtle" size="sm">{{ paymentTypeLabel(pay.payment_type) }}</UBadge>
              </div>
              <p class="text-xs text-muted">{{ formatJalaliDate(pay.posting_date) }}</p>
            </div>
            <strong class="tabular-nums">{{ formatTreasuryAmount(paymentAmountForDisplay(pay)) }}</strong>
          </li>
        </ul>
      </FzRecordSection>

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 4" title="توضیحات" icon="i-lucide-notebook-pen">
        <p v-if="customer.customer_details" class="whitespace-pre-wrap text-sm wrap-anywhere">{{ customer.customer_details }}</p>
        <p v-else class="text-sm text-muted">توضیحی ثبت نشده است.</p>
      </FzRecordSection>

      <FzInvoicePreviewModal v-model:open="previewOpen" :invoice-name="previewInvoice" />
      <TreasuryPaymentModal
        v-if="customer"
        v-model:open="payModalOpen"
        :context="treasuryContext"
        :mode="isSupplier ? 'Pay' : 'Receive'"
        :prefill-party-type="party"
        :prefill-party="customer.name"
        @saved="onPartyPaymentSaved"
      />

      <FzConfirmDialog
        v-model:open="deleteOpen" :title="`حذف ${partyLabel}`"
        :description="`آیا از حذف «${customer.customer_name}» مطمئن هستید؟ این عملیات قابل بازگشت نیست و فقط در صورت نداشتن اسناد و وابستگی‌های ERPNext انجام می‌شود.`"
        :confirm-label="`حذف ${partyLabel}`" :loading="deleting" :error="deleteError" :error-title="`خطا در حذف ${partyLabel}`"
        @confirm="confirmDelete"
      />
    </div>
  </section>
</template>
