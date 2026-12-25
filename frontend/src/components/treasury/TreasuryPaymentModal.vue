<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzAmountInput from '../farzam/FzAmountInput.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzAccountSelector from './FzAccountSelector.vue'
import { todayIso } from '../../services/itemService'
import {
  addExact,
  formatTreasuryAmount,
  formatTreasuryToman,
  getOutstandingReferenceDocs,
  getPartyDetailsForPayment,
  listCustomersAndSuppliers,
  paymentTypeLabel,
  rialToTomanInput,
  savePaymentEntry,
  submitPaymentEntry,
  tomanToRial,
  treasuryError,
  uploadPrivatePaymentReceipt,
  validatePaymentAllocation,
  validateTransferAccounts,
  type OutstandingDocument,
  type PaymentDocument,
  type PaymentType,
  type TreasuryContext,
  type TreasuryPartyType
} from '../../services/treasuryService'
import { FrappeApiError } from '../../services/frappeClient'
import { formatJalaliDate } from '../../utils/localization'

const props = withDefaults(defineProps<{
  context: TreasuryContext
  mode?: PaymentType
  prefillPartyType?: TreasuryPartyType
  prefillParty?: string
  prefillInvoice?: string
  prefillAccount?: string
  prefillTargetAccount?: string
}>(), {
  mode: 'Receive',
  prefillPartyType: undefined,
  prefillParty: '',
  prefillInvoice: '',
  prefillAccount: '',
  prefillTargetAccount: ''
})

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [doc: PaymentDocument] }>()

const paymentType = ref<PaymentType>(props.mode)
const partyType = computed<TreasuryPartyType>(() => paymentType.value === 'Receive' ? 'Customer' : 'Supplier')
const partyOptions = ref<{ name: string; label: string }[]>([])
const selectedParty = ref('')
const partyAccount = ref('')
const postingDate = ref(todayIso())
const modeOfPayment = ref('')
const paidFrom = ref('')
const paidTo = ref('')
const amountToman = ref('')
const referenceNo = ref('')
const referenceDate = ref(todayIso())
const remarks = ref('')
const receiptFile = ref<File | null>(null)
const openInvoices = ref<(OutstandingDocument & { selected: boolean; allocatedToman: string })[]>([])
const loadingParty = ref(false)
const loadingInvoices = ref(false)
const saving = ref(false)
const saveError = ref('')
const uncertainSubmit = ref(false)
const createdDraft = ref<PaymentDocument | null>(null)

const isTransfer = computed(() => paymentType.value === 'Internal Transfer')
const modalTitle = computed(() => paymentTypeLabel(paymentType.value))

const mopOptions = computed(() => props.context.modesOfPayment
  .filter(m => m.enabled === 1)
  .map(m => ({ value: m.name, label: m.name })))

const partySelectItems = computed(() => partyOptions.value.map(p => ({ value: p.name, label: p.label })))

const totalAllocatedToman = computed(() => {
  let sum = '0'
  for (const row of openInvoices.value) {
    if (row.selected && row.allocatedToman) sum = addExact(sum, row.allocatedToman)
  }
  return sum
})

const unallocatedPreviewToman = computed(() => {
  const amt = Number(amountToman.value || 0)
  const alloc = Number(totalAllocatedToman.value || 0)
  if (!Number.isFinite(amt) || amt <= alloc) return '0'
  return String(amt - alloc)
})

const requiresReferenceNo = computed(() => /cheque|wire|bank|card|چک|کارت|حواله/i.test(modeOfPayment.value))

function resolveDefaultAccount(mopName: string): string {
  const mop = props.context.modesOfPayment.find(m => m.name === mopName)
  if (mop?.default_account) return mop.default_account
  if (mop?.type === 'Cash' && props.context.defaultCashAccount) return props.context.defaultCashAccount
  if (props.context.defaultBankAccount) return props.context.defaultBankAccount
  return props.context.defaultCashAccount || ''
}

function resetState() {
  paymentType.value = props.mode
  postingDate.value = todayIso()
  referenceDate.value = todayIso()
  referenceNo.value = ''
  remarks.value = ''
  receiptFile.value = null
  saveError.value = ''
  uncertainSubmit.value = false
  createdDraft.value = null
  openInvoices.value = []
  partyAccount.value = ''
  amountToman.value = ''

  const defaultMop = mopOptions.value[0]?.value ?? ''
  modeOfPayment.value = defaultMop
  const defaultLiquid = resolveDefaultAccount(defaultMop)
  if (props.mode === 'Receive') {
    paidTo.value = props.prefillTargetAccount || defaultLiquid
    paidFrom.value = ''
  } else if (props.mode === 'Pay') {
    paidFrom.value = props.prefillAccount || defaultLiquid
    paidTo.value = ''
  } else {
    paidFrom.value = props.prefillAccount || props.context.defaultCashAccount || ''
    paidTo.value = props.prefillTargetAccount || ''
  }
}

async function loadParties() {
  if (isTransfer.value) { partyOptions.value = []; return }
  loadingParty.value = true
  try {
    partyOptions.value = await listCustomersAndSuppliers(partyType.value)
  } catch {
    partyOptions.value = []
  } finally {
    loadingParty.value = false
  }
}

async function loadPartyInvoices(party: string) {
  openInvoices.value = []
  partyAccount.value = ''
  if (!party || isTransfer.value || !props.context.company) return
  loadingInvoices.value = true
  saveError.value = ''
  try {
    const details = await getPartyDetailsForPayment(props.context.company, partyType.value, party, postingDate.value)
    partyAccount.value = details.party_account || (partyType.value === 'Customer' ? props.context.defaultReceivableAccount : props.context.defaultPayableAccount)
    const docs = await getOutstandingReferenceDocs({
      company: props.context.company,
      partyType: partyType.value,
      party,
      partyAccount: partyAccount.value,
      postingDate: postingDate.value
    })
    openInvoices.value = docs.map(doc => {
      const preselect = Boolean(props.prefillInvoice && doc.voucher_no === props.prefillInvoice)
      return {
        ...doc,
        selected: preselect,
        allocatedToman: preselect ? rialToTomanInput(doc.outstanding_amount) : ''
      }
    })
    if (props.prefillInvoice) {
      const match = openInvoices.value.find(r => r.voucher_no === props.prefillInvoice)
      if (match) amountToman.value = match.allocatedToman
    }
  } catch (error) {
    saveError.value = treasuryError(error, 'فاکتورهای باز طرف حساب بارگیری نشدند.')
  } finally {
    loadingInvoices.value = false
  }
}

function toggleInvoice(index: number, checked: boolean) {
  const row = openInvoices.value[index]
  if (!row) return
  row.selected = checked
  if (checked && !row.allocatedToman) {
    row.allocatedToman = rialToTomanInput(row.outstanding_amount)
  } else if (!checked) {
    row.allocatedToman = ''
  }
  const sum = totalAllocatedToman.value
  if (Number(sum) > 0) amountToman.value = sum
}

function onMopChange(mopName: string) {
  modeOfPayment.value = mopName
  const suggested = resolveDefaultAccount(mopName)
  if (!suggested) return
  if (paymentType.value === 'Receive') paidTo.value = suggested
  else if (paymentType.value === 'Pay') paidFrom.value = suggested
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  receiptFile.value = input.files?.[0] ?? null
}

watch(open, async (isOpen) => {
  if (!isOpen) return
  resetState()
  if (!isTransfer.value) {
    await loadParties()
    if (props.prefillParty) {
      selectedParty.value = props.prefillParty
      await loadPartyInvoices(props.prefillParty)
    } else {
      selectedParty.value = ''
    }
  }
})

watch(selectedParty, (party) => {
  if (open.value && party && !isTransfer.value && party !== props.prefillParty) {
    void loadPartyInvoices(party)
  } else if (open.value && !party) {
    openInvoices.value = []
    partyAccount.value = ''
  }
})

async function handleSave(doSubmit: boolean) {
  if (saving.value || uncertainSubmit.value) return
  saveError.value = ''

  const amountRial = tomanToRial(amountToman.value)
  if (!amountRial || Number(amountRial) <= 0) {
    saveError.value = 'مبلغ معتبر و بزرگ‌تر از صفر (به تومان) وارد کنید.'
    return
  }

  if (isTransfer.value) {
    const transferErrs = validateTransferAccounts(paidFrom.value, paidTo.value)
    if (transferErrs.length) { saveError.value = transferErrs.join(' '); return }
  } else {
    if (!selectedParty.value) {
      saveError.value = paymentType.value === 'Receive' ? 'مشتری را انتخاب کنید.' : 'تأمین‌کننده را انتخاب کنید.'
      return
    }
    const targetAcc = paymentType.value === 'Receive' ? paidTo.value : paidFrom.value
    if (!targetAcc) {
      saveError.value = paymentType.value === 'Receive' ? 'حساب مقصد را انتخاب کنید.' : 'حساب مبدأ را انتخاب کنید.'
      return
    }
    const allocRows = openInvoices.value
      .filter(r => r.selected)
      .map(r => ({
        voucherNo: r.voucher_no,
        allocatedRial: tomanToRial(r.allocatedToman || '0') ?? '0',
        outstandingRial: String(r.outstanding_amount)
      }))
    const allocErrs = validatePaymentAllocation(amountRial, allocRows)
    if (allocErrs.length) { saveError.value = allocErrs.join(' '); return }
  }

  const references = isTransfer.value
    ? []
    : openInvoices.value
      .filter(r => r.selected && Number(tomanToRial(r.allocatedToman || '0') ?? 0) > 0)
      .map(r => ({
        reference_doctype: r.voucher_type,
        reference_name: r.voucher_no,
        allocated_amount: Number(tomanToRial(r.allocatedToman) ?? 0)
      }))

  const payload: Record<string, unknown> = {
    doctype: 'Payment Entry',
    company: props.context.company,
    payment_type: paymentType.value,
    posting_date: postingDate.value,
    mode_of_payment: modeOfPayment.value || undefined,
    paid_amount: Number(amountRial),
    received_amount: Number(amountRial),
    reference_no: referenceNo.value.trim() || (isTransfer.value ? `TR-${postingDate.value}` : undefined),
    reference_date: referenceNo.value.trim() || isTransfer.value ? referenceDate.value : undefined,
    remarks: remarks.value.trim() || undefined,
    cost_center: props.context.defaultCostCenter || undefined
  }

  if (isTransfer.value) {
    payload.paid_from = paidFrom.value
    payload.paid_to = paidTo.value
  } else if (paymentType.value === 'Receive') {
    payload.party_type = 'Customer'
    payload.party = selectedParty.value
    payload.paid_from = partyAccount.value || props.context.defaultReceivableAccount
    payload.paid_to = paidTo.value
    payload.references = references
  } else {
    payload.party_type = 'Supplier'
    payload.party = selectedParty.value
    payload.paid_from = paidFrom.value
    payload.paid_to = partyAccount.value || props.context.defaultPayableAccount
    payload.references = references
  }

  saving.value = true
  try {
    const saved = createdDraft.value
      ? await savePaymentEntry(payload, createdDraft.value.name)
      : await savePaymentEntry(payload)
    createdDraft.value = saved

    if (receiptFile.value) {
      await uploadPrivatePaymentReceipt(saved.name, receiptFile.value).catch(() => {
        saveError.value = 'سند ذخیره شد اما بارگذاری رسید پیوست انجام نشد؛ می‌توانید از پروندهٔ سند دوباره بارگذاری کنید.'
      })
    }

    const finalDoc = doSubmit ? await submitPaymentEntry(saved) : saved
    emit('saved', finalDoc)
    open.value = false
  } catch (error) {
    if (error instanceof FrappeApiError && (error.kind === 'network' || error.kind === 'timeout')) {
      uncertainSubmit.value = true
      saveError.value = 'نتیجهٔ ثبت در ERPNext نامشخص است. برای جلوگیری از ثبت تکراری، پیش از تلاش دوباره فهرست دریافت‌ها و پرداخت‌ها را بررسی کنید.'
    } else {
      saveError.value = treasuryError(error, 'ثبت سند خزانه‌داری انجام نشد.')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="modalTitle"
    :description="isTransfer ? 'انتقال وجه میان حساب‌های نقدی و بانکی شرکت (بدون ثبت درآمد یا هزینه)' : 'ثبت بر پایهٔ Payment Entry استاندارد ERPNext'"
    :ui="{ content: 'sm:max-w-2xl max-h-[92dvh] flex flex-col', body: 'overflow-y-auto space-y-4', footer: 'p-3 sm:px-4' }"
    data-testid="treasury-payment-modal"
  >
    <template #body>
      <UAlert v-if="saveError" role="alert" color="error" variant="subtle" :description="saveError" />

      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField label="تاریخ سند" required>
          <FzDateInput v-model="postingDate" />
        </UFormField>

        <UFormField v-if="!isTransfer" label="روش دریافت / پرداخت">
          <USelect :model-value="modeOfPayment" :items="mopOptions" class="min-h-11 w-full" :ui="{ content: 'z-70' }"
            @update:model-value="onMopChange(String($event ?? ''))" />
        </UFormField>

        <template v-if="isTransfer">
          <FzAccountSelector
            v-model="paidFrom"
            label="حساب مبدأ"
            :accounts="context.liquidAccounts"
            :bank-accounts="context.bankAccounts"
            :exclude-account="paidTo"
            required
          />
          <FzAccountSelector
            v-model="paidTo"
            label="حساب مقصد"
            :accounts="context.liquidAccounts"
            :bank-accounts="context.bankAccounts"
            :exclude-account="paidFrom"
            required
          />
        </template>

        <template v-else>
          <UFormField :label="paymentType === 'Receive' ? 'مشتری' : 'تأمین‌کننده'" required class="sm:col-span-2">
            <USelectMenu
              v-model="selectedParty"
              :items="partySelectItems"
              value-key="value"
              :loading="loadingParty"
              :disabled="Boolean(prefillParty)"
              :placeholder="paymentType === 'Receive' ? 'انتخاب مشتری' : 'انتخاب تأمین‌کننده'"
              class="min-h-11 w-full"
              :ui="{ content: 'z-70' }"
            />
          </UFormField>

          <FzAccountSelector
            v-if="paymentType === 'Receive'"
            v-model="paidTo"
            label="حساب مقصد (بانک یا صندوق)"
            :accounts="context.liquidAccounts"
            :bank-accounts="context.bankAccounts"
            required
            class="sm:col-span-2"
          />
          <FzAccountSelector
            v-else
            v-model="paidFrom"
            label="حساب مبدأ (بانک یا صندوق)"
            :accounts="context.liquidAccounts"
            :bank-accounts="context.bankAccounts"
            required
            class="sm:col-span-2"
          />
        </template>

        <UFormField label="مبلغ (تومان)" required class="sm:col-span-2">
          <FzAmountInput v-model="amountToman" :disabled="saving" />
          <template v-if="!isTransfer && Number(unallocatedPreviewToman) > 0" #help>
            <span class="text-xs text-muted">
              مبلغ تخصیص‌نیافته (پیش‌پرداخت): <strong class="tabular-nums text-warning">{{ formatTreasuryToman(unallocatedPreviewToman) }}</strong>
            </span>
          </template>
        </UFormField>

        <UFormField label="شماره پیگیری / چک" :required="requiresReferenceNo">
          <UInput v-model="referenceNo" dir="ltr" maxlength="100" placeholder="مثلاً شماره پیگیری یا چک" class="w-full" :ui="{ base: 'min-h-11' }" />
        </UFormField>
        <UFormField label="تاریخ پیگیری / سررسید">
          <FzDateInput v-model="referenceDate" />
        </UFormField>

        <UFormField label="توضیحات (اختیاری)" class="sm:col-span-2">
          <UTextarea v-model="remarks" :rows="2" maxlength="500" class="w-full" />
        </UFormField>

        <UFormField label="پیوست رسید (خصوصی — حداکثر ۵ مگابایت)" class="sm:col-span-2">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            class="block w-full text-xs text-muted file:me-3 file:rounded-fz-control file:border file:border-default file:bg-default file:px-3 file:py-2 file:text-xs file:font-medium file:text-highlighted"
            @change="onFileChange"
          />
        </UFormField>
      </div>

      <!-- Open Invoices Allocation -->
      <div v-if="!isTransfer && selectedParty" class="space-y-2 rounded-fz-panel border border-default p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-sm font-semibold text-highlighted">فاکتورهای باز و تخصیص مبلغ</h4>
          <span v-if="Number(totalAllocatedToman) > 0" class="text-xs font-medium tabular-nums text-primary">
            مجموع تخصیص: {{ formatTreasuryToman(totalAllocatedToman) }}
          </span>
        </div>

        <p v-if="loadingInvoices" class="text-xs text-muted">در حال دریافت فاکتورهای باز…</p>
        <p v-else-if="!openInvoices.length" class="text-xs text-muted">
          فاکتور بازی یافت نشد؛ این مبلغ به‌عنوان پیش‌پرداخت تخصیص‌نیافته در ERPNext ثبت می‌شود.
        </p>
        <div v-else class="divide-y divide-default">
          <div v-for="(inv, index) in openInvoices" :key="inv.voucher_no" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1">
            <div class="flex min-w-0 items-center gap-2">
              <UCheckbox :model-value="inv.selected" @update:model-value="toggleInvoice(index, Boolean($event))" />
              <div class="min-w-0">
                <p class="text-xs font-semibold text-highlighted"><bdi dir="ltr">{{ inv.voucher_no }}</bdi></p>
                <p class="text-[11px] text-muted">
                  مانده: <span class="tabular-nums">{{ formatTreasuryAmount(inv.outstanding_amount, inv.currency) }}</span>
                  <span v-if="inv.due_date"> · سررسید: {{ formatJalaliDate(inv.due_date) }}</span>
                </p>
              </div>
            </div>
            <div v-if="inv.selected" class="w-40">
              <FzAmountInput v-model="inv.allocatedToman" placeholder="مبلغ تخصیص" />
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-end gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="saving" @click="open = false">انصراف</UButton>
        <UButton color="neutral" variant="soft" class="fz-touch-target" :loading="saving" :disabled="saving || uncertainSubmit"
          @click="handleSave(false)">
          ذخیره پیش‌نویس
        </UButton>
        <UButton color="primary" class="fz-touch-target" :loading="saving" :disabled="saving || uncertainSubmit"
          data-testid="treasury-payment-submit" @click="handleSave(true)">
          ثبت نهایی
        </UButton>
      </div>
    </template>
  </UModal>
</template>
