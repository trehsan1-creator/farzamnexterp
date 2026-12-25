<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzAmountInput from '../farzam/FzAmountInput.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import {
  accountingError,
  formatAccountingAmount,
  formatSignedRialAsToman,
  saveJournalEntry,
  summarizeJournalRows,
  uploadPrivateAccountingFile,
  validateJournalDraft,
  type AccountingContext,
  type JournalEntryRecord,
  type JournalVoucherType
} from '../../services/accountingService'
import { convertIranianAmount, toPersianDigits } from '../../utils/localization'
import { todayIso } from '../../services/itemService'
import { FrappeApiError } from '../../services/frappeClient'
import { listCustomersAndSuppliers } from '../../services/treasuryService'
import { translateAccountName, translateAccountType, translateCostCenterName } from '../../utils/accountingLabels'

interface DraftRow {
  key: number
  account: string
  debit_toman: string
  credit_toman: string
  party_type: string
  party: string
  cost_center: string
  user_remark: string
}

const props = defineProps<{
  context: AccountingContext
  editing?: JournalEntryRecord | null
  initialType?: JournalVoucherType
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  saved: [doc: JournalEntryRecord]
}>()

let nextKey = 1
const postingDate = ref(todayIso())
const voucherType = ref<JournalVoucherType>('Journal Entry')
const userRemark = ref('')
const isOpening = ref(false)
const rows = ref<DraftRow[]>([])
const attachment = ref<File | null>(null)
const saving = ref(false)
const uncertain = ref(false)
const errorText = ref('')

const customers = ref<{ value: string; label: string }[]>([])
const suppliers = ref<{ value: string; label: string }[]>([])

const voucherTypeItems: { value: JournalVoucherType; label: string }[] = [
  { value: 'Journal Entry', label: 'سند عمومی' },
  { value: 'Bank Entry', label: 'سند بانکی' },
  { value: 'Cash Entry', label: 'سند صندوق' },
  { value: 'Opening Entry', label: 'سند افتتاحیه' },
  { value: 'Depreciation Entry', label: 'استهلاک' },
  { value: 'Write Off Entry', label: 'حذف مانده' },
  { value: 'Credit Note', label: 'اعلامیه بستانکار' },
  { value: 'Debit Note', label: 'اعلامیه بدهکار' }
]

const accountItems = computed(() =>
  props.context.accounts
    .filter(a => a.is_group === 0 && a.disabled === 0)
    .map(a => ({
      value: a.name,
      label: a.account_number
        ? `${toPersianDigits(a.account_number)} — ${translateAccountName(a.account_name)}`
        : translateAccountName(a.account_name),
      description: translateAccountType(a.account_type)
    }))
)

const disabledAccountSet = computed(() =>
  new Set(props.context.accounts.filter(a => a.disabled === 1).map(a => a.name))
)

const costCenterItems = computed(() =>
  props.context.costCenters
    .filter(c => c.is_group === 0 && c.disabled === 0)
    .map(c => ({ value: c.name, label: translateCostCenterName(c.cost_center_name) }))
)

const partyTypeItems = [
  { value: 'none', label: 'بدون طرف حساب' },
  { value: 'Customer', label: 'مشتری' },
  { value: 'Supplier', label: 'تأمین‌کننده' }
]

const summary = computed(() => summarizeJournalRows(rows.value))

function blankRow(): DraftRow {
  return {
    key: nextKey++,
    account: '',
    debit_toman: '',
    credit_toman: '',
    party_type: 'none',
    party: '',
    cost_center: props.context.defaults.cost_center || '',
    user_remark: ''
  }
}

watch(open, async (isOpen) => {
  if (!isOpen) return
  errorText.value = ''
  uncertain.value = false
  attachment.value = null
  if (props.editing) {
    postingDate.value = props.editing.posting_date
    voucherType.value = (props.editing.voucher_type as JournalVoucherType) || 'Journal Entry'
    userRemark.value = props.editing.user_remark || ''
    isOpening.value = props.editing.is_opening === 'Yes'
    rows.value = (props.editing.accounts ?? []).map(r => ({
      key: nextKey++,
      account: r.account || '',
      debit_toman: Number(r.debit_in_account_currency ?? 0) > 0
        ? (convertIranianAmount(String(r.debit_in_account_currency), 'rial', 'toman') ?? '')
        : '',
      credit_toman: Number(r.credit_in_account_currency ?? 0) > 0
        ? (convertIranianAmount(String(r.credit_in_account_currency), 'rial', 'toman') ?? '')
        : '',
      party_type: r.party_type || 'none',
      party: r.party || '',
      cost_center: r.cost_center || props.context.defaults.cost_center || '',
      user_remark: r.user_remark || ''
    }))
  } else {
    postingDate.value = todayIso()
    voucherType.value = props.initialType ?? 'Journal Entry'
    userRemark.value = ''
    isOpening.value = voucherType.value === 'Opening Entry'
    rows.value = [blankRow(), blankRow()]
  }

  if (!customers.value.length || !suppliers.value.length) {
    const [cust, supp] = await Promise.all([
      listCustomersAndSuppliers('Customer').catch(() => []),
      listCustomersAndSuppliers('Supplier').catch(() => [])
    ])
    customers.value = cust.map(r => ({ value: r.name, label: r.label }))
    suppliers.value = supp.map(r => ({ value: r.name, label: r.label }))
  }
})

function addRow() {
  rows.value.push(blankRow())
}

function removeRow(index: number) {
  if (rows.value.length <= 2) return
  rows.value.splice(index, 1)
}

function partyItemsFor(partyType: string) {
  if (partyType === 'Customer') return customers.value
  if (partyType === 'Supplier') return suppliers.value
  return []
}

async function handleSave(submit: boolean) {
  if (saving.value || uncertain.value) return
  errorText.value = ''
  const issues = validateJournalDraft(
    {
      posting_date: postingDate.value,
      voucher_type: voucherType.value,
      rows: rows.value.map(r => ({
        ...r,
        party_type: r.party_type === 'none' ? '' : r.party_type
      }))
    },
    { submit, disabledAccounts: disabledAccountSet.value }
  )
  if (issues.length) {
    errorText.value = issues.join(' ')
    return
  }
  saving.value = true
  try {
    const saved = await saveJournalEntry({
      name: props.editing?.name,
      company: props.context.company,
      posting_date: postingDate.value,
      voucher_type: voucherType.value,
      user_remark: userRemark.value,
      is_opening: isOpening.value || voucherType.value === 'Opening Entry' ? 'Yes' : 'No',
      accounts: rows.value.map(r => ({
        account: r.account,
        debit_toman: r.debit_toman,
        credit_toman: r.credit_toman,
        party_type: r.party_type && r.party_type !== 'none' ? r.party_type : undefined,
        party: r.party_type && r.party_type !== 'none' && r.party ? r.party : undefined,
        cost_center: r.cost_center || undefined,
        user_remark: r.user_remark || undefined
      })),
      submit
    })
    if (attachment.value) {
      await uploadPrivateAccountingFile('Journal Entry', saved.name, attachment.value).catch(() => {})
    }
    open.value = false
    emit('saved', saved)
  } catch (error) {
    if (error instanceof FrappeApiError && (error.kind === 'network' || error.kind === 'timeout')) {
      uncertain.value = true
      errorText.value = 'پاسخ ثبت سند از ERPNext دریافت نشد. برای جلوگیری از ثبت تکراری، پیش از تلاش دوباره فهرست اسناد را بررسی کنید.'
    } else {
      errorText.value = accountingError(error, 'ذخیره سند حسابداری انجام نشد.')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="editing ? `ویرایش سند ${editing.name}` : 'ثبت سند حسابداری دستی'"
    description="جمع بدهکار و بستانکار برای ثبت نهایی باید دقیقاً برابر باشد. سیستم هیچ ردیف حدسی اضافه نمی‌کند."
    :ui="{ content: 'sm:max-w-4xl' }"
    data-testid="journal-entry-modal"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />

        <div class="grid gap-3 sm:grid-cols-3">
          <UFormField label="تاریخ سند" required>
            <FzDateInput v-model="postingDate" />
          </UFormField>
          <UFormField label="نوع سند" required>
            <USelect v-model="voucherType" :items="voucherTypeItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
          </UFormField>
          <UFormField label="شرح سند">
            <UInput v-model="userRemark" maxlength="300" placeholder="شرح مختصر سند" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
        </div>

        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold text-highlighted">ردیف‌های سند</h3>
            <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-plus" @click="addRow">افزودن ردیف</UButton>
          </div>

          <TransitionGroup name="fz-row" tag="div" class="space-y-2.5">
            <div
              v-for="(row, idx) in rows"
              :key="row.key"
              class="grid gap-2.5 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3"
              :data-testid="`je-row-${idx}`"
            >
              <div class="grid gap-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem] sm:items-end">
                <UFormField label="حساب" required>
                  <USelectMenu
                    v-model="row.account"
                    :items="accountItems"
                    value-key="value"
                    label-key="label"
                    placeholder="جستجو و انتخاب حساب"
                    class="min-h-11 w-full"
                    :ui="{ content: 'z-70' }"
                  />
                </UFormField>
                <UFormField label="بدهکار (تومان)">
                  <FzAmountInput v-model="row.debit_toman" />
                </UFormField>
                <UFormField label="بستانکار (تومان)">
                  <FzAmountInput v-model="row.credit_toman" />
                </UFormField>
                <div class="flex justify-end">
                  <UButton
                    icon="i-lucide-trash-2"
                    color="error"
                    variant="ghost"
                    class="min-h-10 min-w-10 justify-center"
                    :disabled="rows.length <= 2"
                    aria-label="حذف ردیف"
                    @click="removeRow(idx)"
                  />
                </div>
              </div>

              <div class="grid gap-2.5 sm:grid-cols-3">
                <UFormField label="نوع طرف حساب (اختیاری)">
                  <USelect v-model="row.party_type" :items="partyTypeItems" class="min-h-10 w-full" :ui="{ content: 'z-70' }" @update:model-value="row.party = ''" />
                </UFormField>
                <UFormField v-if="row.party_type && row.party_type !== 'none'" label="طرف حساب">
                  <USelectMenu
                    v-model="row.party"
                    :items="partyItemsFor(row.party_type)"
                    value-key="value"
                    label-key="label"
                    placeholder="انتخاب طرف حساب"
                    class="min-h-10 w-full"
                    :ui="{ content: 'z-70' }"
                  />
                </UFormField>
                <UFormField v-if="costCenterItems.length" label="مرکز هزینه">
                  <USelect v-model="row.cost_center" :items="costCenterItems" class="min-h-10 w-full" :ui="{ content: 'z-70' }" />
                </UFormField>
              </div>
            </div>
          </TransitionGroup>
        </div>

        <div class="grid gap-3 rounded-fz-panel border border-default bg-default p-3 sm:grid-cols-3">
          <div>
            <p class="text-xs text-muted">جمع بدهکار</p>
            <p class="mt-0.5 text-base font-semibold tabular-nums text-highlighted" data-testid="je-total-debit">
              {{ formatAccountingAmount(summary.debitRial, context.currency) }}
            </p>
          </div>
          <div>
            <p class="text-xs text-muted">جمع بستانکار</p>
            <p class="mt-0.5 text-base font-semibold tabular-nums text-highlighted" data-testid="je-total-credit">
              {{ formatAccountingAmount(summary.creditRial, context.currency) }}
            </p>
          </div>
          <div>
            <p class="text-xs text-muted">اختلاف تراز</p>
            <p
              class="mt-0.5 text-base font-semibold tabular-nums"
              :class="summary.balanced && summary.positiveTotal ? 'text-success' : 'text-warning'"
              data-testid="je-diff"
            >
              {{ summary.balanced ? 'تراز (۰ تومان)' : formatSignedRialAsToman(summary.diffRial) }}
            </p>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <USwitch v-model="isOpening" label="سند مانده افتتاحیه" />
          <UFormField label="پیوست خصوصی (اختیاری)">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              class="block w-full text-xs text-muted file:me-3 file:rounded-fz-control file:border file:border-default file:bg-default file:px-3 file:py-1.5 file:text-xs"
              @change="(e: Event) => { attachment = (e.target as HTMLInputElement).files?.[0] ?? null }"
            />
          </UFormField>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="saving" @click="open = false">انصراف</UButton>
        <UButton color="neutral" variant="soft" class="fz-touch-target" :loading="saving" :disabled="uncertain" data-testid="je-save-draft-btn" @click="handleSave(false)">
          ذخیره پیش‌نویس
        </UButton>
        <UButton
          v-if="context.permissions.canSubmitJournal"
          color="primary"
          class="fz-touch-target"
          :loading="saving"
          :disabled="uncertain || !summary.balanced || !summary.positiveTotal"
          data-testid="je-submit-btn"
          @click="handleSave(true)"
        >
          ثبت نهایی سند
        </UButton>
      </div>
    </template>
  </UModal>
</template>
