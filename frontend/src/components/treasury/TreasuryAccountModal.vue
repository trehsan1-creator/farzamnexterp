<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzBankLogo from '../farzam/FzBankLogo.vue'
import { IRANIAN_BANK_LOGOS } from '../../utils/bankLogos'
import {
  createLiquidGlAccount,
  saveBank,
  saveBankAccount,
  treasuryError,
  type TreasuryBankAccount,
  type TreasuryContext
} from '../../services/treasuryService'

const props = defineProps<{
  context: TreasuryContext
  kind: 'bank-account' | 'cash-account' | 'bank'
  editingAccount?: TreasuryBankAccount | null
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()

const saving = ref(false)
const errorMsg = ref('')

// Bank fields
const bankName = ref('')
const bankWebsite = ref('')
const bankSwift = ref('')

// Cash / GL account fields
const glTitle = ref('')

// Bank Account fields
const displayName = ref('')
const selectedBank = ref('')
const linkedGl = ref('')
const accountNo = ref('')
const iban = ref('')
const branchCode = ref('')
const accountSubtype = ref('')
const isDefault = ref(false)
const disabled = ref(false)

const modalTitle = computed(() => {
  if (props.kind === 'bank') return 'تعریف بانک جدید'
  if (props.kind === 'cash-account') return 'تعریف صندوق / تنخواه نقدی جدید'
  return props.editingAccount ? 'ویرایش حساب بانکی' : 'تعریف حساب بانکی جدید'
})

const bankSuggestions = computed(() => {
  const existing = new Set(props.context.banks.map(b => b.name))
  return [
    ...props.context.banks.map(b => ({ value: b.name, label: b.name })),
    ...IRANIAN_BANK_LOGOS
      .filter(entry => !existing.has(entry.labelFa))
      .map(entry => ({ value: entry.labelFa, label: entry.labelFa }))
  ]
})

const glBankOptions = computed(() => [
  { value: '__auto__', label: 'ایجاد خودکار حساب حسابداری هم‌نام' },
  ...props.context.liquidAccounts
    .filter(a => a.is_group === 0 && a.account_type === 'Bank')
    .map(a => ({ value: a.name, label: a.account_name || a.name }))
])

watch(open, (isOpen) => {
  if (!isOpen) return
  errorMsg.value = ''
  const ba = props.editingAccount
  bankName.value = ''
  bankWebsite.value = ''
  bankSwift.value = ''
  glTitle.value = ''
  displayName.value = ba?.account_name ?? ''
  selectedBank.value = ba?.bank ?? ''
  linkedGl.value = ba?.account ?? '__auto__'
  accountNo.value = ba?.bank_account_no ?? ''
  iban.value = ba?.iban ?? ''
  branchCode.value = ba?.branch_code ?? ''
  accountSubtype.value = ba?.account_type ?? ''
  isDefault.value = Boolean(ba?.is_default)
  disabled.value = Boolean(ba?.disabled)
})

async function submit() {
  if (saving.value) return
  errorMsg.value = ''
  saving.value = true
  try {
    if (props.kind === 'bank') {
      await saveBank({ name: bankName.value, website: bankWebsite.value, swift_number: bankSwift.value })
    } else if (props.kind === 'cash-account') {
      await createLiquidGlAccount({
        account_name: glTitle.value,
        account_type: 'Cash',
        parent_account: props.context.cashGroupAccount,
        company: props.context.company,
        currency: props.context.currency || 'IRR'
      })
    } else {
      const bankClean = selectedBank.value.trim()
      if (!bankClean) throw new Error('نام بانک را انتخاب یا وارد کنید.')
      // Ensure the Bank master record exists in ERPNext without duplicating
      if (!props.context.banks.some(b => b.name === bankClean)) {
        await saveBank({ name: bankClean })
      }
      let targetGl = linkedGl.value
      if (targetGl === '__auto__' || !targetGl) {
        const created = await createLiquidGlAccount({
          account_name: `${displayName.value.trim()} - ${bankClean}`.slice(0, 130),
          account_type: 'Bank',
          parent_account: props.context.bankGroupAccount,
          company: props.context.company,
          currency: props.context.currency || 'IRR'
        })
        targetGl = created.name
      }
      await saveBankAccount({
        account_name: displayName.value,
        bank: bankClean,
        account: targetGl,
        company: props.context.company,
        account_type: accountSubtype.value,
        bank_account_no: accountNo.value,
        iban: iban.value,
        branch_code: branchCode.value,
        is_default: isDefault.value,
        disabled: disabled.value
      }, props.editingAccount?.name)
    }
    emit('saved')
    open.value = false
  } catch (error) {
    errorMsg.value = treasuryError(error, 'ذخیرهٔ اطلاعات انجام نشد.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="modalTitle"
    :ui="{ content: 'sm:max-w-lg', footer: 'p-3 sm:px-4' }"
    data-testid="treasury-account-modal"
  >
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="errorMsg" role="alert" color="error" variant="subtle" :description="errorMsg" />

        <template v-if="kind === 'bank'">
          <div class="flex items-center gap-3 pb-1">
            <FzBankLogo :bank-name="bankName" size="lg" />
            <p class="text-xs text-muted">لوگوی بانک‌های متداول ایرانی به‌صورت خودکار و آفلاین نمایش داده می‌شود.</p>
          </div>
          <UFormField label="نام بانک" required>
            <UInput v-model="bankName" placeholder="مثلاً بانک ملت" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="وب‌سایت (اختیاری)">
            <UInput v-model="bankWebsite" dir="ltr" placeholder="https://example.ir" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="کد سوئیفت (اختیاری)">
            <UInput v-model="bankSwift" dir="ltr" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
        </template>

        <template v-else-if="kind === 'cash-account'">
          <UFormField label="نام صندوق یا تنخواه نقدی" required help="به‌عنوان حساب برگ نقدی زیر گروه Cash In Hand در ERPNext ساخته می‌شود.">
            <UInput v-model="glTitle" placeholder="مثلاً صندوق دفتر مرکزی یا تنخواه عملیاتی" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
        </template>

        <template v-else>
          <div class="flex items-center gap-3 pb-1">
            <FzBankLogo :bank-name="selectedBank" size="lg" />
            <p class="text-xs text-muted">می‌توانید چند حساب مستقل در یک بانک تعریف کنید (مثلاً حساب فروش و حساب عملیاتی).</p>
          </div>
          <UFormField label="نام نمایشی حساب" required>
            <UInput v-model="displayName" placeholder="مثلاً حساب فروش ملت" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="بانک" required>
            <USelectMenu v-model="selectedBank" :items="bankSuggestions" value-key="value" placeholder="انتخاب بانک"
              class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
          </UFormField>
          <UFormField label="حساب حسابداری مرتبط">
            <USelect v-model="linkedGl" :items="glBankOptions" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
          </UFormField>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="شماره حساب (اختیاری)">
              <UInput v-model="accountNo" dir="ltr" placeholder="001234567890" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="کد شعبه (اختیاری)">
              <UInput v-model="branchCode" dir="ltr" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
          </div>
          <UFormField label="شماره شبا (اختیاری)">
            <UInput v-model="iban" dir="ltr" maxlength="34" placeholder="IR..." class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <div class="flex flex-wrap gap-4 pt-1">
            <UCheckbox v-model="isDefault" label="حساب پیش‌فرض شرکت" />
            <UCheckbox v-model="disabled" label="غیرفعال" />
          </div>
        </template>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="saving" @click="open = false">انصراف</UButton>
        <UButton color="primary" class="fz-touch-target" :loading="saving" @click="submit">ذخیره</UButton>
      </div>
    </template>
  </UModal>
</template>
