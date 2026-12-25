<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzAmountInput from '../farzam/FzAmountInput.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzAccountSelector from '../treasury/FzAccountSelector.vue'
import {
  accountingError,
  createSimpleExpense,
  uploadPrivateAccountingFile,
  validateExpenseDraft,
  type AccountingContext
} from '../../services/accountingService'
import { listCustomersAndSuppliers } from '../../services/treasuryService'
import { todayIso } from '../../services/itemService'
import { FrappeApiError } from '../../services/frappeClient'
import { translateAccountName } from '../../utils/accountingLabels'
import { toPersianDigits } from '../../utils/localization'

const props = defineProps<{
  context: AccountingContext
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  saved: [result: { doctype: string; name: string }]
}>()

const title = ref('')
const expenseAccount = ref('')
const amountToman = ref('')
const postingDate = ref(todayIso())
const paymentMode = ref<'liquid' | 'unpaid'>('liquid')
const paidFromAccount = ref('')
const supplier = ref('')
const remarks = ref('')
const receiptFile = ref<File | null>(null)
const submitNow = ref(true)
const suppliers = ref<{ value: string; label: string }[]>([])

const saving = ref(false)
const uncertain = ref(false)
const errorText = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

const expenseCategoryItems = computed(() =>
  props.context.accounts
    .filter(a => a.root_type === 'Expense' && a.is_group === 0 && a.disabled === 0)
    .map(a => ({
      value: a.name,
      label: translateAccountName(a.account_name),
      description: a.account_number
        ? `کد ${toPersianDigits(a.account_number)}`
        : translateAccountName(a.parent_account)
    }))
)

const paymentModeItems = [
  { value: 'liquid' as const, label: 'پرداخت‌شده (بانک، صندوق یا تنخواه)' },
  { value: 'unpaid' as const, label: 'پرداخت‌نشده (بدهی به تأمین‌کننده)' }
]

watch(open, async (isOpen) => {
  if (!isOpen) return
  title.value = ''
  amountToman.value = ''
  postingDate.value = todayIso()
  paymentMode.value = 'liquid'
  paidFromAccount.value = props.context.liquidAccounts[0]?.name ?? ''
  expenseAccount.value = ''
  supplier.value = ''
  remarks.value = ''
  receiptFile.value = null
  submitNow.value = props.context.permissions.canSubmitJournal ?? false
  errorText.value = ''
  uncertain.value = false
  if (fileInput.value) fileInput.value.value = ''
  if (!suppliers.value.length) {
    const rows = await listCustomersAndSuppliers('Supplier').catch(() => [])
    suppliers.value = rows.map(r => ({ value: r.name, label: r.label }))
  }
})

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  receiptFile.value = input.files?.[0] ?? null
}

async function handleSave() {
  if (saving.value || uncertain.value) return
  errorText.value = ''
  const issues = validateExpenseDraft({
    title: title.value,
    expense_account: expenseAccount.value,
    amount_toman: amountToman.value,
    posting_date: postingDate.value,
    payment_mode: paymentMode.value,
    paid_from_account: paidFromAccount.value,
    supplier: supplier.value
  })
  if (issues.length) {
    errorText.value = issues.join(' ')
    return
  }
  saving.value = true
  try {
    const created = await createSimpleExpense({
      company: props.context.company,
      costCenter: props.context.defaults.cost_center || '',
      title: title.value,
      expenseAccount: expenseAccount.value,
      amountToman: amountToman.value,
      postingDate: postingDate.value,
      paymentMode: paymentMode.value,
      paidFromAccount: paymentMode.value === 'liquid' ? paidFromAccount.value : undefined,
      supplier: paymentMode.value === 'unpaid' ? supplier.value : undefined,
      payableAccount: props.context.defaults.default_payable_account || undefined,
      remarks: remarks.value,
      submit: submitNow.value && Boolean(props.context.permissions.canSubmitJournal)
    })
    if (receiptFile.value) {
      await uploadPrivateAccountingFile(created.doctype, created.name, receiptFile.value).catch(() => {
        // Expense is already safely recorded; never duplicate it due to receipt upload failure.
      })
    }
    open.value = false
    emit('saved', created)
  } catch (error) {
    if (error instanceof FrappeApiError && (error.kind === 'network' || error.kind === 'timeout')) {
      uncertain.value = true
      errorText.value = 'پاسخ ثبت هزینه دریافت نشد. برای جلوگیری از ثبت تکراری، پیش از تلاش دوباره فهرست هزینه‌ها و اسناد را بررسی کنید.'
    } else {
      errorText.value = accountingError(error, 'ثبت هزینه انجام نشد.')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="ثبت ساده هزینه"
    description="بدون نیاز به انتخاب بدهکار و بستانکار؛ سند استاندارد به‌صورت خودکار در ERPNext ثبت می‌شود."
    :ui="{ content: 'sm:max-w-xl' }"
    data-testid="expense-modal"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />

        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="عنوان هزینه" required class="sm:col-span-2">
            <UInput v-model="title" placeholder="مثلاً قبض اینترنت دفتر یا پیک ارسال ردیاب" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>

          <UFormField label="دسته هزینه" required class="sm:col-span-2">
            <USelectMenu
              v-model="expenseAccount"
              :items="expenseCategoryItems"
              value-key="value"
              label-key="label"
              placeholder="انتخاب دسته هزینه"
              class="min-h-11 w-full"
              :ui="{ content: 'z-70' }"
            />
          </UFormField>

          <UFormField label="مبلغ (تومان)" required>
            <FzAmountInput v-model="amountToman" />
          </UFormField>

          <UFormField label="تاریخ هزینه" required>
            <FzDateInput v-model="postingDate" />
          </UFormField>

          <UFormField label="وضعیت پرداخت" class="sm:col-span-2">
            <USelect v-model="paymentMode" :items="paymentModeItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
          </UFormField>

          <div v-if="paymentMode === 'liquid'" class="sm:col-span-2">
            <FzAccountSelector
              v-model="paidFromAccount"
              :accounts="context.liquidAccounts"
              :bank-accounts="context.bankAccounts"
              label="محل پرداخت"
              placeholder="انتخاب حساب بانکی، صندوق یا تنخواه"
              required
            />
          </div>

          <UFormField v-else label="تأمین‌کننده (طرف حساب بدهی)" required class="sm:col-span-2"
            help="برای خرید دارای فاکتور رسمی یا اقلام انبارشونده از بخش خریدها استفاده کنید.">
            <USelectMenu
              v-model="supplier"
              :items="suppliers"
              value-key="value"
              label-key="label"
              placeholder="انتخاب تأمین‌کننده"
              class="min-h-11 w-full"
              :ui="{ content: 'z-70' }"
            />
          </UFormField>

          <UFormField label="توضیحات (اختیاری)" class="sm:col-span-2">
            <UTextarea v-model="remarks" :rows="2" maxlength="500" autoresize class="w-full" />
          </UFormField>

          <UFormField label="تصویر رسید یا فاکتور (پیوست خصوصی)" class="sm:col-span-2">
            <input
              ref="fileInput"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              class="block w-full text-xs text-muted file:me-3 file:rounded-fz-control file:border file:border-default file:bg-default file:px-3 file:py-2 file:text-xs file:font-medium"
              @change="onFileChange"
            />
          </UFormField>

          <USwitch
            v-if="context.permissions.canSubmitJournal"
            v-model="submitNow"
            label="ثبت نهایی فوری در دفاتر"
            description="اگر خاموش باشد به‌صورت پیش‌نویس ذخیره می‌شود."
            class="sm:col-span-2"
          />
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="saving" @click="open = false">انصراف</UButton>
        <UButton color="primary" class="fz-touch-target" :loading="saving" :disabled="uncertain" data-testid="expense-submit-btn" @click="handleSave">
          {{ submitNow && context.permissions.canSubmitJournal ? 'ثبت هزینه' : 'ذخیره پیش‌نویس' }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
