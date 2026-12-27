<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { refDebounced, useMediaQuery } from '@vueuse/core'
import FzAmountInput from '../components/farzam/FzAmountInput.vue'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzDateInput from '../components/farzam/FzDateInput.vue'
import FzRecordSection from '../components/farzam/FzRecordSection.vue'
import TreasuryAccountModal from '../components/treasury/TreasuryAccountModal.vue'
import TreasuryPaymentModal from '../components/treasury/TreasuryPaymentModal.vue'
import { useAuth } from '../composables/useAuth'
import { todayIso } from '../services/itemService'
import {
  createBankTransaction,
  createModeOfPayment,
  emptyTreasuryContext,
  filterDueDatesByBucket,
  formatTreasuryAmount,
  getReconMatchSuggestions,
  hasTreasuryPermission,
  listChequeEntries,
  listDueDates,
  listPayments,
  loadBankReconciliationSummary,
  loadTreasuryContext,
  loadTreasuryOverview,
  maskAccountNumber,
  paymentAmountForDisplay,
  paymentDocStatusColor,
  paymentDocStatusLabel,
  paymentTypeColor,
  paymentTypeLabel,
  reconcileBankTransaction,
  runPartySummaryReport,
  saveCompanyTreasuryDefaults,
  saveModeOfPaymentDefault,
  tomanToRial,
  treasuryError,
  type BankTransactionRow,
  type DueDateBucket,
  type DueDateEntry,
  type LinkedReconVoucher,
  type PaymentListRow,
  type PaymentStatusFilter,
  type PaymentType,
  type PartySummaryRow,
  type TreasuryBankAccount,
  type TreasuryContext,
  type TreasuryOverviewData,
  type TreasuryPartyType
} from '../services/treasuryService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

type TreasuryTab = 'overview' | 'payments' | 'accounts' | 'petty-cash' | 'receivables' | 'dues' | 'cheques' | 'reconciliation' | 'settings'

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const desktop = useMediaQuery('(min-width: 64rem)')

const tabs: { value: TreasuryTab; label: string; icon: string }[] = [
  { value: 'overview', label: 'نمای کلی', icon: 'i-lucide-layout-dashboard' },
  { value: 'payments', label: 'دریافت و پرداخت', icon: 'i-lucide-arrow-down-up' },
  { value: 'accounts', label: 'حساب‌ها و صندوق', icon: 'i-lucide-landmark' },
  { value: 'petty-cash', label: 'تنخواه', icon: 'i-lucide-coins' },
  { value: 'receivables', label: 'مطالبات و بدهی', icon: 'i-lucide-scale' },
  { value: 'dues', label: 'تقویم سررسید', icon: 'i-lucide-calendar-clock' },
  { value: 'cheques', label: 'چک‌ها', icon: 'i-lucide-credit-card' },
  { value: 'reconciliation', label: 'مغایرت بانکی', icon: 'i-lucide-file-spreadsheet' },
  { value: 'settings', label: 'تنظیمات', icon: 'i-lucide-settings' }
]

const validTabSet = new Set(tabs.map(t => t.value))
const activeTab = ref<TreasuryTab>(
  validTabSet.has(String(route.query.tab) as TreasuryTab) ? (String(route.query.tab) as TreasuryTab) : 'overview'
)
watch(activeTab, (tab) => {
  if (route.query.tab !== tab) void router.replace({ query: { ...route.query, tab } })
})

const context = ref<TreasuryContext>(emptyTreasuryContext())
const overview = ref<TreasuryOverviewData | null>(null)
const loading = ref(true)
const loadError = ref('')
const notice = ref('')
const refresh = ref(0)

// Permissions
const canCreatePayment = ref(false)
const canCreateAccount = ref(false)
const canCreateBankAccount = ref(false)
const canManageSettings = ref(false)

// Payment modal state
const paymentModalOpen = ref(false)
const paymentModalMode = ref<PaymentType>('Receive')
const prefillPartyType = ref<TreasuryPartyType | undefined>(undefined)
const prefillParty = ref('')
const prefillAccount = ref('')
const prefillTargetAccount = ref('')

// Account modal state
const accountModalOpen = ref(false)
const accountModalKind = ref<'bank-account' | 'cash-account' | 'bank'>('bank-account')
const editingBankAccount = ref<TreasuryBankAccount | null>(null)

// Payments tab filters
const paySearch = ref('')
const paySearchTerm = refDebounced(paySearch, 300)
const payType = ref<PaymentType | 'all'>('all')
const payStatus = ref<PaymentStatusFilter>('all')
const payAccount = ref('all')
const payDateFrom = ref('')
const payDateTo = ref('')
const payPage = ref(1)
const payRows = ref<PaymentListRow[]>([])
const payHasNext = ref(false)
const payLoading = ref(false)

// Receivables / Payables
const partySide = ref<TreasuryPartyType>('Customer')
const arRows = ref<PartySummaryRow[]>([])
const apRows = ref<PartySummaryRow[]>([])
const partyLoading = ref(false)
const partyError = ref('')

// Due dates
const dueEntries = ref<DueDateEntry[]>([])
const dueBucket = ref<DueDateBucket>('all')
const duesLoading = ref(false)

// Cheques & reconciliation (100% in-panel — zero external Frappe Desk redirect)
const chequeRows = ref<PaymentListRow[]>([])
const reconData = ref<{ bankTransactionCount: number; unreconciledCount: number; bankTransactions: BankTransactionRow[]; unclearedPayments: PaymentListRow[] }>({
  bankTransactionCount: 0, unreconciledCount: 0, bankTransactions: [], unclearedPayments: []
})
const reconModalOpen = ref(false)
const reconBankAccount = ref('')
const reconDate = ref(todayIso())
const reconKind = ref<'deposit' | 'withdrawal'>('deposit')
const reconAmountToman = ref('')
const reconRefNo = ref('')
const reconDesc = ref('')
const reconBusy = ref(false)
const reconError = ref('')
const selectedReconTx = ref<BankTransactionRow | null>(null)
const reconSuggestions = ref<LinkedReconVoucher[]>([])
const reconMatchLoading = ref(false)

async function submitBankTx() {
  if (reconBusy.value || !context.value.company) return
  reconError.value = ''
  const rial = Number(tomanToRial(reconAmountToman.value) ?? 0)
  if (!rial || rial <= 0) { reconError.value = 'مبلغ معتبر وارد کنید.'; return }
  reconBusy.value = true
  try {
    await createBankTransaction({
      company: context.value.company,
      bank_account: reconBankAccount.value,
      date: reconDate.value,
      depositRial: reconKind.value === 'deposit' ? rial : 0,
      withdrawalRial: reconKind.value === 'withdrawal' ? rial : 0,
      reference_number: reconRefNo.value,
      description: reconDesc.value
    })
    reconModalOpen.value = false
    reconAmountToman.value = ''
    reconRefNo.value = ''
    reconDesc.value = ''
    notice.value = 'تراکنش صورتحساب بانکی ثبت شد.'
    await fetchTabData('reconciliation')
  } catch (err) {
    reconError.value = treasuryError(err, 'ثبت تراکنش بانکی انجام نشد.')
  } finally {
    reconBusy.value = false
  }
}

async function openMatchTx(tx: BankTransactionRow) {
  selectedReconTx.value = tx
  reconMatchLoading.value = true
  reconSuggestions.value = []
  reconError.value = ''
  try {
    reconSuggestions.value = await getReconMatchSuggestions(tx.name)
  } catch (err) {
    reconError.value = treasuryError(err, 'دریافت پیشنهادهای تطبیق انجام نشد.')
  } finally {
    reconMatchLoading.value = false
  }
}

async function confirmReconcile(voucher: LinkedReconVoucher) {
  if (!selectedReconTx.value || reconBusy.value) return
  reconBusy.value = true
  reconError.value = ''
  try {
    const txAmt = Math.min(Number(selectedReconTx.value.unallocated_amount || 0), Number(voucher.paid_amount || 0))
    await reconcileBankTransaction(selectedReconTx.value.name, [{
      payment_doctype: voucher.doctype,
      payment_name: voucher.name,
      amount: txAmt
    }])
    notice.value = `تطبیق ${selectedReconTx.value.name} با ${voucher.name} ثبت شد.`
    selectedReconTx.value = null
    reconSuggestions.value = []
    await fetchTabData('reconciliation')
  } catch (err) {
    reconError.value = treasuryError(err, 'تطبیق بانکی انجام نشد.')
  } finally {
    reconBusy.value = false
  }
}

// Settings form
const defaultBankGl = ref('')
const defaultCashGl = ref('')
const newMopName = ref('')
const newMopType = ref<'Bank' | 'Cash'>('Bank')
const newMopAccount = ref('')
const settingsSaving = ref(false)
const settingsError = ref('')

const bankByGl = computed(() => {
  const m = new Map<string, TreasuryBankAccount>()
  for (const ba of context.value.bankAccounts) if (ba.account) m.set(ba.account, ba)
  return m
})
const leafCashAccounts = computed(() => context.value.liquidAccounts.filter(a => a.is_group === 0 && a.account_type === 'Cash'))
const leafBankAccounts = computed(() => context.value.liquidAccounts.filter(a => a.is_group === 0 && a.account_type === 'Bank'))
const allLeafOptions = computed(() => [
  { value: 'all', label: 'همه حساب‌ها' },
  ...context.value.liquidAccounts.filter(a => a.is_group === 0).map(a => ({ value: a.name, label: a.account_name || a.name }))
])
const filteredDues = computed(() => filterDueDatesByBucket(dueEntries.value, dueBucket.value))
const activePartyRows = computed(() => partySide.value === 'Customer' ? arRows.value : apRows.value)

function accountBankName(glName?: string | null): string {
  if (!glName) return ''
  return bankByGl.value.get(glName)?.bank || ''
}
function accountDisplay(glName?: string | null): string {
  if (!glName) return '—'
  return bankByGl.value.get(glName)?.account_name
    || context.value.liquidAccounts.find(a => a.name === glName)?.account_name
    || glName
}

function openPayment(mode: PaymentType, opts: { partyType?: TreasuryPartyType; party?: string; from?: string; to?: string } = {}) {
  paymentModalMode.value = mode
  prefillPartyType.value = opts.partyType
  prefillParty.value = opts.party ?? ''
  prefillAccount.value = opts.from ?? ''
  prefillTargetAccount.value = opts.to ?? ''
  paymentModalOpen.value = true
}

function openAccountModal(kind: 'bank-account' | 'cash-account' | 'bank', editing: TreasuryBankAccount | null = null) {
  accountModalKind.value = kind
  editingBankAccount.value = editing
  accountModalOpen.value = true
}

function onPaymentSaved() {
  notice.value = 'سند خزانه‌داری با موفقیت ذخیره شد.'
  refresh.value++
}
function onAccountSaved() {
  notice.value = 'اطلاعات حساب یا بانک با موفقیت در ERPNext ذخیره شد.'
  refresh.value++
}

async function loadAll() {
  loading.value = true
  loadError.value = ''
  try {
    const [peCreate, accCreate, baCreate, companyWrite] = await Promise.all([
      hasTreasuryPermission('Payment Entry', 'create').catch(() => false),
      hasTreasuryPermission('Account', 'create').catch(() => false),
      hasTreasuryPermission('Bank Account', 'create').catch(() => false),
      hasTreasuryPermission('Company', 'write').catch(() => false)
    ])
    canCreatePayment.value = peCreate
    canCreateAccount.value = accCreate
    canCreateBankAccount.value = baCreate
    canManageSettings.value = companyWrite

    const ctx = await loadTreasuryContext()
    context.value = ctx
    defaultBankGl.value = ctx.defaultBankAccount || '__none__'
    defaultCashGl.value = ctx.defaultCashAccount || '__none__'

    if (ctx.company) {
      overview.value = await loadTreasuryOverview(ctx)
    }
  } catch (error) {
    loadError.value = treasuryError(error, 'اطلاعات خزانه‌داری بارگیری نشد.')
  } finally {
    loading.value = false
  }
}

async function fetchPayments() {
  if (!context.value.company) return
  payLoading.value = true
  try {
    const res = await listPayments({
      company: context.value.company,
      paymentType: payType.value,
      status: payStatus.value,
      account: payAccount.value,
      dateFrom: payDateFrom.value,
      dateTo: payDateTo.value,
      search: paySearchTerm.value,
      page: payPage.value
    })
    payRows.value = res.rows
    payHasNext.value = res.hasNext
  } finally {
    payLoading.value = false
  }
}

async function fetchTabData(tab: TreasuryTab) {
  if (!context.value.company) return
  if (tab === 'payments') await fetchPayments()
  if (tab === 'receivables') {
    partyLoading.value = true
    partyError.value = ''
    try {
      const [ar, ap] = await Promise.all([
        runPartySummaryReport('Accounts Receivable Summary', context.value.company),
        runPartySummaryReport('Accounts Payable Summary', context.value.company)
      ])
      arRows.value = ar
      apRows.value = ap
    } catch (error) {
      partyError.value = treasuryError(error, 'گزارش مطالبات و بدهی‌ها در دسترس نیست.')
    } finally {
      partyLoading.value = false
    }
  }
  if (tab === 'dues') {
    duesLoading.value = true
    try { dueEntries.value = await listDueDates(context.value.company) } finally { duesLoading.value = false }
  }
  if (tab === 'cheques') chequeRows.value = await listChequeEntries(context.value.company)
  if (tab === 'reconciliation') {
    reconData.value = await loadBankReconciliationSummary(context.value.company, leafBankAccounts.value.map(a => a.name))
  }
}

watch([auth.user, refresh], async ([user]) => {
  if (!user) return
  await loadAll()
  await fetchTabData(activeTab.value)
}, { immediate: true })

watch(activeTab, (tab) => { void fetchTabData(tab) })
watch([paySearchTerm, payType, payStatus, payAccount, payDateFrom, payDateTo], () => {
  payPage.value = 1
  if (activeTab.value === 'payments') void fetchPayments()
})
watch(payPage, () => { if (activeTab.value === 'payments') void fetchPayments() })

async function saveCompanyDefaults() {
  if (settingsSaving.value || !context.value.company) return
  settingsSaving.value = true
  settingsError.value = ''
  try {
    await saveCompanyTreasuryDefaults(context.value.company, {
      default_bank_account: defaultBankGl.value === '__none__' ? '' : defaultBankGl.value,
      default_cash_account: defaultCashGl.value === '__none__' ? '' : defaultCashGl.value
    })
    notice.value = 'حساب‌های پیش‌فرض خزانه‌داری ذخیره شدند.'
    refresh.value++
  } catch (error) {
    settingsError.value = treasuryError(error, 'ذخیرهٔ تنظیمات شرکت انجام نشد.')
  } finally {
    settingsSaving.value = false
  }
}

async function saveMopMapping(mopName: string, account: string) {
  settingsError.value = ''
  try {
    await saveModeOfPaymentDefault(mopName, context.value.company, account === '__none__' ? '' : account)
    notice.value = `حساب پیش‌فرض روش «${mopName}» به‌روزرسانی شد.`
    refresh.value++
  } catch (error) {
    settingsError.value = treasuryError(error, 'تغییر حساب روش پرداخت انجام نشد.')
  }
}

async function addModeOfPayment() {
  if (!newMopName.value.trim()) return
  settingsError.value = ''
  settingsSaving.value = true
  try {
    await createModeOfPayment(newMopName.value, newMopType.value, context.value.company, newMopAccount.value === '__none__' ? '' : newMopAccount.value)
    newMopName.value = ''
    newMopAccount.value = ''
    notice.value = 'روش دریافت/پرداخت جدید ایجاد شد.'
    refresh.value++
  } catch (error) {
    settingsError.value = treasuryError(error, 'ایجاد روش پرداخت انجام نشد.')
  } finally {
    settingsSaving.value = false
  }
}

const dueBucketOptions: { value: DueDateBucket; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'overdue', label: 'سررسید گذشته' },
  { value: 'today', label: 'امروز' },
  { value: 'tomorrow', label: 'فردا' },
  { value: 'week', label: '۷ روز آینده' },
  { value: 'month', label: '۳۰ روز آینده' }
]
const payTypeOptions = [
  { value: 'all', label: 'همه انواع' },
  { value: 'Receive', label: 'دریافت وجه' },
  { value: 'Pay', label: 'پرداخت وجه' },
  { value: 'Internal Transfer', label: 'انتقال داخلی' }
]
const payStatusOptions = [
  { value: 'all', label: 'همه وضعیت‌ها' },
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'submitted', label: 'ثبت‌شده' },
  { value: 'cancelled', label: 'لغوشده' }
]
const defaultBankOptions = computed(() => [
  { value: '__none__', label: 'بدون انتخاب' },
  ...leafBankAccounts.value.map(a => ({ value: a.name, label: a.account_name || a.name }))
])
const defaultCashOptions = computed(() => [
  { value: '__none__', label: 'بدون انتخاب' },
  ...leafCashAccounts.value.map(a => ({ value: a.name, label: a.account_name || a.name }))
])
const defaultAnyOptions = computed(() => [
  { value: '__none__', label: 'بدون انتخاب' },
  ...context.value.liquidAccounts.filter(a => a.is_group === 0).map(a => ({ value: a.name, label: a.account_name || a.name }))
])
</script>

<template>
  <div class="space-y-4" data-testid="treasury-page">
    <!-- Header + Quick Actions -->
    <header class="fz-heading fz-reveal flex flex-wrap items-end justify-between gap-3">
      <div class="space-y-0.5">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">خزانه‌داری</h2>
        <p class="text-xs text-muted sm:text-sm">مدیریت دریافت، پرداخت، حساب‌های بانکی، صندوق‌ها، تنخواه و تعهدات بر پایهٔ ERPNext</p>
      </div>
      <div v-if="canCreatePayment" class="flex flex-wrap gap-2">
        <UButton icon="i-lucide-arrow-down-left" color="primary" class="fz-touch-target"
          data-testid="treasury-quick-receive" @click="openPayment('Receive')">
          دریافت وجه
        </UButton>
        <UButton icon="i-lucide-arrow-up-right" color="neutral" variant="outline" class="fz-touch-target"
          data-testid="treasury-quick-pay" @click="openPayment('Pay')">
          پرداخت وجه
        </UButton>
        <UButton icon="i-lucide-arrow-left-right" color="neutral" variant="ghost" class="fz-touch-target"
          data-testid="treasury-quick-transfer" @click="openPayment('Internal Transfer')">
          انتقال وجه
        </UButton>
      </div>
    </header>

    <p v-if="notice" role="status" class="text-sm font-medium text-success">{{ notice }}</p>
    <UAlert v-if="loadError" role="alert" color="error" variant="subtle" title="خطا در بارگیری خزانه‌داری" :description="loadError" />
    <UAlert v-if="context.financialIssues.length" color="warning" variant="subtle" title="نقص در تنظیمات پایه مالی"
      :description="context.financialIssues.join(' ')" />

    <!-- Horizontal Scrollable Tabs -->
    <div class="overflow-x-auto pb-1">
      <div class="inline-flex min-w-max gap-1 rounded-fz-menu border border-default bg-[var(--ui-bg-muted)] p-1" role="tablist">
        <UButton
          v-for="tab in tabs"
          :key="tab.value"
          role="tab"
          :id="`treasury-tab-${tab.value}`"
          :aria-selected="activeTab === tab.value"
          size="sm"
          :color="activeTab === tab.value ? 'primary' : 'neutral'"
          :variant="activeTab === tab.value ? 'solid' : 'ghost'"
          :icon="tab.icon"
          class="fz-touch-target whitespace-nowrap"
          :data-testid="`treasury-tab-${tab.value}`"
          @click="activeTab = tab.value"
        >
          {{ tab.label }}
        </UButton>
      </div>
    </div>

    <div v-if="loading" role="status" class="fz-skeleton-delayed grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <USkeleton v-for="i in 4" :key="i" class="h-24 rounded-fz-panel" />
    </div>

    <!-- ==================== OVERVIEW ==================== -->
    <div v-else-if="activeTab === 'overview'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-overview">
      <UAlert v-if="context.warnings.length" color="neutral" variant="subtle" :description="context.warnings.join(' ')" />
      <UAlert v-if="overview?.accessErrors?.length" color="warning" variant="subtle"
        :description="`بخشی از شاخص‌ها به دلیل محدودیت دسترسی در دسترس نیستند: ${overview.accessErrors.join('، ')}`" />

      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <UCard class="fz-card">
          <p class="text-xs text-muted">مجموع موجودی دفتری بانک و صندوق</p>
          <p class="mt-1.5 text-xl font-bold tabular-nums text-highlighted" data-testid="kpi-liquid">
            {{ overview?.totalLiquidRial === null ? 'عدم دسترسی' : formatTreasuryAmount(overview?.totalLiquidRial, context.currency) }}
          </p>
          <p class="mt-1 text-[11px] text-muted">
            بانک: {{ overview?.totalBankRial === null ? '—' : formatTreasuryAmount(overview?.totalBankRial, context.currency) }} ·
            صندوق: {{ overview?.totalCashRial === null ? '—' : formatTreasuryAmount(overview?.totalCashRial, context.currency) }}
          </p>
        </UCard>

        <UCard class="fz-card">
          <p class="text-xs text-muted">گردش نقدی امروز</p>
          <div class="mt-1.5 space-y-1">
            <p class="flex items-center justify-between text-sm">
              <span class="text-muted">دریافت:</span>
              <strong class="tabular-nums text-success">{{ overview?.todayReceivedRial === null ? 'عدم دسترسی' : formatTreasuryAmount(overview?.todayReceivedRial, context.currency) }}</strong>
            </p>
            <p class="flex items-center justify-between text-sm">
              <span class="text-muted">پرداخت:</span>
              <strong class="tabular-nums text-error">{{ overview?.todayPaidRial === null ? 'عدم دسترسی' : formatTreasuryAmount(overview?.todayPaidRial, context.currency) }}</strong>
            </p>
          </div>
        </UCard>

        <UCard class="fz-card">
          <p class="text-xs text-muted">مطالبات و بدهی‌ها</p>
          <div class="mt-1.5 space-y-1">
            <p class="flex items-center justify-between text-sm">
              <span class="text-muted">مطالبات مشتریان:</span>
              <strong class="tabular-nums text-highlighted">{{ overview?.totalReceivablesRial === null ? 'عدم دسترسی' : formatTreasuryAmount(overview?.totalReceivablesRial, context.currency) }}</strong>
            </p>
            <p class="flex items-center justify-between text-sm">
              <span class="text-muted">بدهی تأمین‌کنندگان:</span>
              <strong class="tabular-nums text-warning">{{ overview?.totalPayablesRial === null ? 'عدم دسترسی' : formatTreasuryAmount(overview?.totalPayablesRial, context.currency) }}</strong>
            </p>
          </div>
        </UCard>

        <UCard class="fz-card">
          <p class="text-xs text-muted">چک‌های در جریان (خارج از موجودی نقد)</p>
          <div class="mt-1.5 space-y-1">
            <p class="flex items-center justify-between text-sm">
              <span class="text-muted">دریافتی ({{ toPersianDigits(overview?.pendingReceiveChequesCount ?? 0) }}):</span>
              <strong class="tabular-nums text-highlighted">{{ overview?.pendingReceiveChequesRial === null ? '—' : formatTreasuryAmount(overview?.pendingReceiveChequesRial, context.currency) }}</strong>
            </p>
            <p class="flex items-center justify-between text-sm">
              <span class="text-muted">پرداختنی ({{ toPersianDigits(overview?.pendingPayChequesCount ?? 0) }}):</span>
              <strong class="tabular-nums text-highlighted">{{ overview?.pendingPayChequesRial === null ? '—' : formatTreasuryAmount(overview?.pendingPayChequesRial, context.currency) }}</strong>
            </p>
          </div>
        </UCard>
      </div>

      <p class="text-xs text-muted">
        موجودی‌های بالا <strong>مانده دفتری ERPNext</strong> هستند (نه موجودی آنلاین بانک) و چک‌های وصول‌نشده در موجودی نقد قابل‌استفاده لحاظ نمی‌شوند.
      </p>

      <div class="grid items-start gap-4 lg:grid-cols-2">
        <FzRecordSection title="حساب‌های بانکی و صندوق‌ها" icon="i-lucide-landmark">
          <template #actions>
            <UButton size="xs" color="neutral" variant="ghost" @click="activeTab = 'accounts'">مدیریت همه</UButton>
          </template>
          <p v-if="!context.bankAccounts.length && !leafCashAccounts.length" class="text-sm text-muted">
            هنوز حساب بانکی یا صندوقی تعریف نشده است.
          </p>
          <ul v-else class="divide-y divide-default text-sm">
            <li v-for="ba in context.bankAccounts" :key="ba.name" class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div class="flex min-w-0 items-center gap-2.5">
                <FzBankLogo :bank-name="ba.bank" size="sm" />
                <div class="min-w-0">
                  <RouterLink v-if="ba.account" :to="{ name: 'treasury-account', params: { id: ba.account } }" class="block truncate font-semibold text-highlighted hover:underline">
                    {{ ba.account_name }}
                  </RouterLink>
                  <p class="truncate text-xs text-muted">{{ ba.bank }} · <bdi dir="ltr">{{ maskAccountNumber(ba.bank_account_no) }}</bdi></p>
                </div>
              </div>
              <span class="shrink-0 font-semibold tabular-nums">{{ ba.balance_rial === null ? '—' : formatTreasuryAmount(ba.balance_rial, context.currency) }}</span>
            </li>
            <li v-for="cash in leafCashAccounts" :key="cash.name" class="flex items-center justify-between gap-3 py-2.5 last:pb-0">
              <div class="flex min-w-0 items-center gap-2.5">
                <FzBankLogo kind="cash" size="sm" />
                <div class="min-w-0">
                  <RouterLink :to="{ name: 'treasury-account', params: { id: cash.name } }" class="block truncate font-semibold text-highlighted hover:underline">
                    {{ cash.account_name || cash.name }}
                  </RouterLink>
                  <p class="text-xs text-muted">صندوق نقدی</p>
                </div>
              </div>
              <span class="shrink-0 font-semibold tabular-nums">{{ cash.balance_rial === null ? '—' : formatTreasuryAmount(cash.balance_rial, cash.account_currency || context.currency) }}</span>
            </li>
          </ul>
        </FzRecordSection>

        <FzRecordSection title="آخرین گردش‌های مالی" icon="i-lucide-history">
          <template #actions>
            <UButton size="xs" color="neutral" variant="ghost" @click="activeTab = 'payments'">مشاهده همه</UButton>
          </template>
          <p v-if="!overview?.recentPayments?.length" class="text-sm text-muted">هنوز گردش مالی ثبت نشده است.</p>
          <ul v-else class="divide-y divide-default text-sm">
            <li v-for="row in overview.recentPayments" :key="row.name" class="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <RouterLink :to="{ name: 'treasury-payment', params: { id: row.name } }" class="font-medium text-primary hover:underline">
                    <bdi dir="ltr">{{ row.name }}</bdi>
                  </RouterLink>
                  <UBadge :color="paymentTypeColor(row.payment_type)" variant="subtle" size="sm">{{ paymentTypeLabel(row.payment_type) }}</UBadge>
                </div>
                <p class="truncate text-xs text-muted">
                  {{ row.party_name || accountDisplay(row.paid_to || row.paid_from) }} · {{ formatJalaliDate(row.posting_date) }}
                </p>
              </div>
              <span class="shrink-0 font-semibold tabular-nums">{{ formatTreasuryAmount(paymentAmountForDisplay(row), context.currency) }}</span>
            </li>
          </ul>
        </FzRecordSection>
      </div>
    </div>

    <!-- ==================== PAYMENTS & TRANSFERS ==================== -->
    <div v-else-if="activeTab === 'payments'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-payments">
      <UCard :ui="{ header: 'p-3 sm:p-4', body: 'p-0 sm:p-0', footer: 'p-3 sm:px-4' }">
        <template #header>
          <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <UInput v-model="paySearch" type="search" icon="i-lucide-search" placeholder="شماره سند، طرف حساب یا پیگیری" class="lg:col-span-2" :ui="{ base: 'min-h-11' }" />
            <USelect v-model="payType" :items="payTypeOptions" class="min-h-11 w-full" />
            <USelect v-model="payStatus" :items="payStatusOptions" class="min-h-11 w-full" />
            <USelect v-model="payAccount" :items="allLeafOptions" class="min-h-11 w-full" />
            <div class="flex gap-1.5">
              <FzDateInput v-model="payDateFrom" class="flex-1" />
              <FzDateInput v-model="payDateTo" class="flex-1" />
            </div>
          </div>
        </template>

        <div v-if="payLoading && !payRows.length" class="p-4"><USkeleton v-for="i in 3" :key="i" class="mb-2 h-10 w-full rounded-fz-control" /></div>
        <p v-else-if="!payRows.length" class="p-6 text-sm text-muted">سندی مطابق فیلترهای فعلی یافت نشد.</p>
        <div v-else-if="desktop" class="overflow-x-auto">
          <table class="w-full min-w-0 text-sm">
            <thead>
              <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs font-semibold text-muted">
                <th class="p-2.5 text-start">شماره سند</th>
                <th class="p-2.5 text-start">نوع</th>
                <th class="p-2.5 text-start">طرف حساب / مسیر</th>
                <th class="p-2.5 text-start">تاریخ</th>
                <th class="p-2.5 text-start">روش</th>
                <th class="p-2.5 text-start">مبلغ</th>
                <th class="p-2.5 text-start">وضعیت</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default">
              <tr v-for="row in payRows" :key="row.name" class="hover:bg-[var(--ui-bg-muted)]/60">
                <td class="p-2.5"><RouterLink :to="{ name: 'treasury-payment', params: { id: row.name } }" class="font-semibold text-primary hover:underline"><bdi dir="ltr">{{ row.name }}</bdi></RouterLink></td>
                <td class="p-2.5"><UBadge :color="paymentTypeColor(row.payment_type)" variant="subtle" size="sm">{{ paymentTypeLabel(row.payment_type) }}</UBadge></td>
                <td class="p-2.5 max-w-52 truncate">
                  <template v-if="row.payment_type === 'Internal Transfer'">
                    {{ accountDisplay(row.paid_from) }} ← {{ accountDisplay(row.paid_to) }}
                  </template>
                  <template v-else>{{ row.party_name || row.party || '—' }}</template>
                </td>
                <td class="p-2.5 whitespace-nowrap">{{ formatJalaliDate(row.posting_date) }}</td>
                <td class="p-2.5 text-xs text-muted">{{ row.mode_of_payment || '—' }}</td>
                <td class="p-2.5 font-semibold tabular-nums whitespace-nowrap">{{ formatTreasuryAmount(paymentAmountForDisplay(row), context.currency) }}</td>
                <td class="p-2.5"><UBadge :color="paymentDocStatusColor(row.docstatus)" variant="subtle" size="sm">{{ paymentDocStatusLabel(row.docstatus) }}</UBadge></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="divide-y divide-default">
          <RouterLink v-for="row in payRows" :key="row.name" :to="{ name: 'treasury-payment', params: { id: row.name } }" class="block space-y-1.5 p-3 hover:bg-[var(--ui-bg-muted)]/60">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-primary"><bdi dir="ltr">{{ row.name }}</bdi></span>
              <UBadge :color="paymentTypeColor(row.payment_type)" variant="subtle" size="sm">{{ paymentTypeLabel(row.payment_type) }}</UBadge>
            </div>
            <p class="text-xs text-muted">{{ row.party_name || `${accountDisplay(row.paid_from)} ← ${accountDisplay(row.paid_to)}` }}</p>
            <div class="flex items-center justify-between text-xs">
              <span>{{ formatJalaliDate(row.posting_date) }}</span>
              <strong class="tabular-nums text-highlighted">{{ formatTreasuryAmount(paymentAmountForDisplay(row), context.currency) }}</strong>
            </div>
          </RouterLink>
        </div>

        <template v-if="payRows.length" #footer>
          <div class="flex items-center justify-between">
            <span class="text-xs text-muted">صفحه {{ toPersianDigits(payPage) }}</span>
            <div class="flex gap-2">
              <UButton size="sm" color="neutral" variant="outline" :disabled="payPage <= 1" icon="i-lucide-chevron-right" @click="payPage--" />
              <UButton size="sm" color="neutral" variant="outline" :disabled="!payHasNext" icon="i-lucide-chevron-left" @click="payPage++" />
            </div>
          </div>
        </template>
      </UCard>
    </div>

    <!-- ==================== BANK ACCOUNTS & CASH ==================== -->
    <div v-else-if="activeTab === 'accounts'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-accounts">
      <div class="flex flex-wrap gap-2">
        <UButton v-if="canCreateBankAccount" icon="i-lucide-plus" color="primary" class="fz-touch-target"
          data-testid="treasury-add-bank-account" @click="openAccountModal('bank-account')">
          حساب بانکی جدید
        </UButton>
        <UButton v-if="canCreateAccount" icon="i-lucide-wallet" color="neutral" variant="outline" class="fz-touch-target"
          data-testid="treasury-add-cash-account" @click="openAccountModal('cash-account')">
          صندوق جدید
        </UButton>
        <UButton v-if="canCreateBankAccount" icon="i-lucide-building-2" color="neutral" variant="ghost" class="fz-touch-target"
          @click="openAccountModal('bank')">
          بانک جدید
        </UButton>
      </div>

      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <UCard v-for="ba in context.bankAccounts" :key="ba.name" class="fz-card" :class="{ 'opacity-65': ba.disabled }">
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2.5">
              <FzBankLogo :bank-name="ba.bank" size="md" />
              <div class="min-w-0">
                <p class="truncate font-bold text-highlighted">{{ ba.account_name }}</p>
                <p class="truncate text-xs text-muted">{{ ba.bank || 'بانک نامشخص' }}</p>
              </div>
            </div>
            <UBadge :color="ba.disabled ? 'neutral' : 'success'" variant="subtle" size="sm">{{ ba.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
          </div>
          <dl class="mt-3 space-y-1 text-xs">
            <div class="flex justify-between"><dt class="text-muted">شماره حساب:</dt><dd class="font-medium"><bdi dir="ltr">{{ maskAccountNumber(ba.bank_account_no) }}</bdi></dd></div>
            <div v-if="ba.iban" class="flex justify-between"><dt class="text-muted">شبا:</dt><dd class="font-medium"><bdi dir="ltr">{{ maskAccountNumber(ba.iban) }}</bdi></dd></div>
            <div class="flex justify-between pt-1 text-sm"><dt class="text-muted">مانده دفتری:</dt><dd class="font-bold tabular-nums text-highlighted">{{ ba.balance_rial === null ? '—' : formatTreasuryAmount(ba.balance_rial, context.currency) }}</dd></div>
          </dl>
          <div class="mt-3 flex justify-between border-t border-default pt-2">
            <UButton v-if="ba.account" :to="{ name: 'treasury-account', params: { id: ba.account } }" size="xs" color="primary" variant="ghost">گردش حساب</UButton>
            <UButton v-if="canCreateBankAccount" size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil" @click="openAccountModal('bank-account', ba)">ویرایش</UButton>
          </div>
        </UCard>

        <UCard v-for="cash in leafCashAccounts" :key="cash.name" class="fz-card" :class="{ 'opacity-65': cash.disabled }">
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2.5">
              <FzBankLogo kind="cash" size="md" />
              <div class="min-w-0">
                <p class="truncate font-bold text-highlighted">{{ cash.account_name || cash.name }}</p>
                <p class="text-xs text-muted">صندوق نقدی</p>
              </div>
            </div>
            <UBadge :color="cash.disabled ? 'neutral' : 'success'" variant="subtle" size="sm">{{ cash.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
          </div>
          <p class="mt-3 flex justify-between text-sm">
            <span class="text-muted">مانده دفتری:</span>
            <strong class="tabular-nums text-highlighted">{{ cash.balance_rial === null ? '—' : formatTreasuryAmount(cash.balance_rial, cash.account_currency || context.currency) }}</strong>
          </p>
          <div class="mt-3 flex justify-between border-t border-default pt-2">
            <UButton :to="{ name: 'treasury-account', params: { id: cash.name } }" size="xs" color="primary" variant="ghost">گردش صندوق</UButton>
            <UButton v-if="canCreatePayment" size="xs" color="neutral" variant="ghost" @click="openPayment('Internal Transfer', { to: cash.name })">انتقال وجه</UButton>
          </div>
        </UCard>
      </div>
    </div>

    <!-- ==================== PETTY CASH ==================== -->
    <div v-else-if="activeTab === 'petty-cash'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-petty-cash">
      <UAlert color="info" variant="subtle" title="مدل مالی فعلی تنخواه در ERPNext محلی"
        description="در محیط فعلی ماژول HRMS نصب نیست (Employee Advance و Expense Claim در دسترس نیستند). تنخواه‌های نقدی به‌صورت حساب نقدی تحت کنترل شرکت (مدل ۱ — زیر گروه Cash In Hand) با انتقال داخلی قابل شارژ و بازگشت وجه هستند. ثبت مستقیم هزینهٔ تنخواه، تعیین مسئول، سقف مجاز و حداقل مانده هشدار تا تأیید مدل مالی و ساختار فیلدها توسط مالک غیرفعال نگه داشته شده است." />

      <div class="flex flex-wrap gap-2">
        <UButton v-if="canCreateAccount" icon="i-lucide-plus" class="fz-touch-target" @click="openAccountModal('cash-account')">
          ایجاد صندوق / تنخواه نقدی
        </UButton>
      </div>

      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <UCard v-for="acc in leafCashAccounts" :key="acc.name" class="fz-card">
          <div class="flex items-center gap-2.5">
            <FzBankLogo kind="petty" size="md" />
            <div class="min-w-0">
              <p class="truncate font-bold text-highlighted">{{ acc.account_name || acc.name }}</p>
              <p class="text-xs text-muted">مدل ۱: صندوق نقدی شرکت</p>
            </div>
          </div>
          <p class="mt-3 flex items-center justify-between text-sm">
            <span class="text-muted">مانده دفتری:</span>
            <strong class="tabular-nums text-highlighted">{{ acc.balance_rial === null ? '—' : formatTreasuryAmount(acc.balance_rial, acc.account_currency || context.currency) }}</strong>
          </p>
          <div class="mt-3 flex flex-wrap gap-1.5 border-t border-default pt-2">
            <UButton v-if="canCreatePayment" size="xs" color="primary" variant="soft" @click="openPayment('Internal Transfer', { to: acc.name })">شارژ</UButton>
            <UButton v-if="canCreatePayment" size="xs" color="neutral" variant="outline" @click="openPayment('Internal Transfer', { from: acc.name })">بازگشت وجه</UButton>
            <UButton :to="{ name: 'treasury-account', params: { id: acc.name } }" size="xs" color="neutral" variant="ghost">گردش</UButton>
          </div>
        </UCard>
      </div>
    </div>

    <!-- ==================== RECEIVABLES & PAYABLES ==================== -->
    <div v-else-if="activeTab === 'receivables'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-receivables">
      <div class="flex flex-wrap items-center gap-2">
        <UButton :color="partySide === 'Customer' ? 'primary' : 'neutral'" :variant="partySide === 'Customer' ? 'solid' : 'outline'" class="fz-touch-target" @click="partySide = 'Customer'">
          مطالبات مشتریان ({{ toPersianDigits(arRows.length) }})
        </UButton>
        <UButton :color="partySide === 'Supplier' ? 'primary' : 'neutral'" :variant="partySide === 'Supplier' ? 'solid' : 'outline'" class="fz-touch-target" @click="partySide = 'Supplier'">
          بدهی تأمین‌کنندگان ({{ toPersianDigits(apRows.length) }})
        </UButton>
      </div>

      <UAlert v-if="partyError" role="alert" color="error" variant="subtle" :description="partyError" />
      <p v-else-if="partyLoading" class="text-sm text-muted">در حال دریافت گزارش رسمی ERPNext…</p>
      <p v-else-if="!activePartyRows.length" class="text-sm text-muted">مورد بازی در این بخش وجود ندارد.</p>
      <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <UCard v-for="row in activePartyRows" :key="row.party" class="fz-card">
          <div class="flex items-start justify-between gap-2">
            <RouterLink :to="{ name: partySide === 'Customer' ? 'customer-record' : 'supplier-record', params: { id: row.party } }" class="font-bold text-highlighted hover:underline">
              {{ row.party_name }}
            </RouterLink>
            <UBadge v-if="row.overdue_amount > 0" color="error" variant="subtle" size="sm">سررسید گذشته</UBadge>
          </div>
          <dl class="mt-3 space-y-1 text-xs">
            <div class="flex justify-between"><dt class="text-muted">مجموع فاکتور:</dt><dd class="tabular-nums">{{ formatTreasuryAmount(row.invoiced, row.currency) }}</dd></div>
            <div class="flex justify-between"><dt class="text-muted">دریافت/پرداخت:</dt><dd class="tabular-nums">{{ formatTreasuryAmount(row.paid, row.currency) }}</dd></div>
            <div v-if="row.advance" class="flex justify-between"><dt class="text-muted">پیش‌پرداخت:</dt><dd class="tabular-nums text-info">{{ formatTreasuryAmount(row.advance, row.currency) }}</dd></div>
            <div class="flex justify-between pt-1 text-sm"><dt class="text-muted">مانده واقعی:</dt><dd class="font-bold tabular-nums text-highlighted">{{ formatTreasuryAmount(row.outstanding, row.currency) }}</dd></div>
          </dl>
          <div class="mt-3 flex justify-end border-t border-default pt-2">
            <UButton v-if="canCreatePayment" size="xs" color="primary" variant="soft"
              @click="openPayment(partySide === 'Customer' ? 'Receive' : 'Pay', { partyType: partySide, party: row.party })">
              {{ partySide === 'Customer' ? 'ثبت دریافت' : 'ثبت پرداخت' }}
            </UButton>
          </div>
        </UCard>
      </div>
    </div>

    <!-- ==================== DUE DATES ==================== -->
    <div v-else-if="activeTab === 'dues'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-dues">
      <div class="flex flex-wrap gap-1.5">
        <UButton v-for="opt in dueBucketOptions" :key="opt.value" size="sm"
          :color="dueBucket === opt.value ? 'primary' : 'neutral'"
          :variant="dueBucket === opt.value ? 'solid' : 'outline'"
          @click="dueBucket = opt.value">
          {{ opt.label }}
        </UButton>
      </div>

      <p v-if="duesLoading" class="text-sm text-muted">در حال دریافت سررسیدها…</p>
      <p v-else-if="!filteredDues.length" class="text-sm text-muted">موردی در این بازه سررسید ندارد.</p>
      <ul v-else class="divide-y divide-default rounded-fz-panel border border-default bg-default">
        <li v-for="entry in filteredDues" :key="`${entry.voucher_type}-${entry.voucher_no}`" class="flex flex-wrap items-center justify-between gap-3 p-3">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                :to="{ name: entry.voucher_type === 'Sales Invoice' ? 'sales-record' : 'purchase-record', params: { id: entry.voucher_no } }"
                class="font-semibold text-primary hover:underline"
              >
                <bdi dir="ltr">{{ entry.voucher_no }}</bdi>
              </RouterLink>
              <UBadge :color="entry.voucher_type === 'Sales Invoice' ? 'success' : 'warning'" variant="subtle" size="sm">
                {{ entry.voucher_type === 'Sales Invoice' ? 'مطالبه فروش' : 'بدهی خرید' }}
              </UBadge>
              <UBadge v-if="entry.is_overdue" color="error" variant="subtle" size="sm">معوق</UBadge>
            </div>
            <p class="text-xs text-muted">{{ entry.party_name }} · سررسید: {{ formatJalaliDate(entry.due_date) }}</p>
          </div>
          <span class="font-bold tabular-nums">{{ formatTreasuryAmount(entry.outstanding_amount, entry.currency) }}</span>
        </li>
      </ul>
    </div>

    <!-- ==================== CHEQUES (HONEST BASE + PROPOSAL) ==================== -->
    <div v-else-if="activeTab === 'cheques'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-cheques">
      <UAlert color="warning" variant="subtle" title="وضعیت چرخه کامل چک ایرانی (نیازمند تأیید مالک)"
        description="ERPNext v15 به‌صورت بومی فقط ثبت چک در Payment Entry (فیلدهای شماره، تاریخ سررسید و clearance_date) را دارد و چرخه کامل صیادی (دریافت‌شده ← در جریان وصول ← وصول‌شده ← برگشتی / واگذارشده / عودت‌شده) را پشتیبانی نمی‌کند. برای جلوگیری از ثبت مالی تکراری، هیچ دکمه تغییر وضعیت ظاهری اضافه نشده است. طرح حداقلی DocType چک + حساب‌های واسط پس از تأیید مالک و حسابدار فعال خواهد شد." />

      <FzRecordSection title="اسناد چک ثبت‌شده در ERPNext" icon="i-lucide-credit-card">
        <template #actions>
          <UButton v-if="canCreatePayment" size="xs" color="primary" icon="i-lucide-plus" @click="openPayment('Receive')">
            ثبت چک / دریافت
          </UButton>
        </template>
        <p v-if="!chequeRows.length" class="text-sm text-muted">هنوز سند پرداخت یا دریافت با روش چک ثبت نشده است.</p>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="ch in chequeRows" :key="ch.name" class="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <div class="flex min-w-0 items-center gap-2.5">
              <FzBankLogo :bank-name="accountBankName(ch.paid_to || ch.paid_from)" size="sm" />
              <div class="min-w-0">
                <RouterLink :to="{ name: 'treasury-payment', params: { id: ch.name } }" class="font-semibold text-primary hover:underline">
                  <bdi dir="ltr">{{ ch.name }}</bdi>
                </RouterLink>
                <p class="text-xs text-muted">
                  {{ ch.party_name || '—' }} · شماره: <bdi dir="ltr">{{ ch.reference_no || '—' }}</bdi>
                  <span v-if="ch.reference_date"> · سررسید: {{ formatJalaliDate(ch.reference_date) }}</span>
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UBadge :color="ch.clearance_date ? 'success' : 'warning'" variant="subtle" size="sm">
                {{ ch.clearance_date ? 'وصول‌شده' : 'در جریان' }}
              </UBadge>
              <strong class="tabular-nums">{{ formatTreasuryAmount(paymentAmountForDisplay(ch), context.currency) }}</strong>
            </div>
          </li>
        </ul>
      </FzRecordSection>
    </div>

    <!-- ==================== BANK RECONCILIATION (100% IN-PANEL) ==================== -->
    <div v-else-if="activeTab === 'reconciliation'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-reconciliation">
      <UAlert v-if="reconError" role="alert" color="error" variant="subtle" :description="reconError" />
      <div class="grid gap-3 sm:grid-cols-2">
        <UCard class="fz-card">
          <p class="text-xs text-muted">تراکنش‌های صورتحساب بانکی (Bank Transaction)</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-highlighted">{{ toPersianDigits(reconData.bankTransactionCount) }}</p>
          <p class="mt-1 text-xs text-muted">تطبیق‌نیافته: {{ toPersianDigits(reconData.unreconciledCount) }}</p>
        </UCard>
        <UCard class="fz-card flex flex-col justify-between gap-2">
          <p class="text-sm text-muted">ثبت سطرهای صورتحساب بانکی و تطبیق هوشمند با اسناد دریافت/پرداخت مستقیماً داخل همین پنل و بر پایهٔ موتور مغایرت بانکی ERPNext انجام می‌شود.</p>
          <div>
            <UButton v-if="context.bankAccounts.length" icon="i-lucide-plus" color="primary" size="sm"
              @click="reconBankAccount = context.bankAccounts[0]?.name || ''; reconError = ''; reconModalOpen = true">
              ثبت سطر صورتحساب بانکی
            </UButton>
            <span v-else class="text-xs text-warning">برای ثبت صورتحساب، ابتدا در بخش «حساب‌ها و صندوق» یک حساب بانکی تعریف کنید.</span>
          </div>
        </UCard>
      </div>

      <FzRecordSection v-if="reconData.bankTransactions.length" title="تراکنش‌های صورتحساب بانکی" icon="i-lucide-list-checks">
        <ul class="divide-y divide-default text-sm">
          <li v-for="tx in reconData.bankTransactions" :key="tx.name" class="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold"><bdi dir="ltr">{{ tx.name }}</bdi></span>
                <UBadge :color="tx.status === 'Reconciled' ? 'success' : 'warning'" variant="subtle" size="sm">
                  {{ tx.status === 'Reconciled' ? 'تطبیق‌شده' : 'تطبیق‌نیافته' }}
                </UBadge>
              </div>
              <p class="text-xs text-muted">
                {{ formatJalaliDate(tx.date) }} · {{ tx.bank_account }}
                <span v-if="tx.reference_number"> · پیگیری: <bdi dir="ltr">{{ tx.reference_number }}</bdi></span>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <strong class="tabular-nums" :class="Number(tx.deposit) > 0 ? 'text-success' : 'text-error'">
                {{ Number(tx.deposit) > 0 ? '+' : '−' }} {{ formatTreasuryAmount(Number(tx.deposit) > 0 ? tx.deposit : tx.withdrawal, context.currency) }}
              </strong>
              <UButton v-if="tx.docstatus === 1 && tx.status !== 'Reconciled'" size="xs" color="primary" variant="soft" @click="openMatchTx(tx)">
                یافتن سند منطبق
              </UButton>
            </div>
          </li>
        </ul>
      </FzRecordSection>

      <FzRecordSection v-if="selectedReconTx" :title="`پیشنهادهای تطبیق برای ${selectedReconTx.name}`" icon="i-lucide-scale">
        <template #actions>
          <UButton size="xs" color="neutral" variant="ghost" @click="selectedReconTx = null">بستن</UButton>
        </template>
        <p v-if="reconMatchLoading" class="text-sm text-muted">در حال جستجوی اسناد منطبق در ERPNext…</p>
        <p v-else-if="!reconSuggestions.length" class="text-sm text-muted">سند منطبقی بر اساس مبلغ، تاریخ و شماره پیگیری پیدا نشد.</p>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="v in reconSuggestions" :key="`${v.doctype}-${v.name}`" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p class="font-semibold"><bdi dir="ltr">{{ v.name }}</bdi> <span class="text-xs font-normal text-muted">({{ v.doctype }})</span></p>
              <p class="text-xs text-muted">{{ v.party || '—' }} · {{ formatJalaliDate(v.posting_date) }}</p>
            </div>
            <div class="flex items-center gap-2">
              <strong class="tabular-nums">{{ formatTreasuryAmount(v.paid_amount, v.currency || context.currency) }}</strong>
              <UButton size="xs" color="success" :loading="reconBusy" @click="confirmReconcile(v)">تأیید تطبیق</UButton>
            </div>
          </li>
        </ul>
      </FzRecordSection>

      <FzRecordSection title="اسناد بانکی بدون تاریخ وصول (clearance_date)" icon="i-lucide-file-spreadsheet">
        <p v-if="!reconData.unclearedPayments.length" class="text-sm text-muted">موردی برای تطبیق وجود ندارد (یا هنوز حساب بانکی فعالی ثبت نشده است).</p>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="row in reconData.unclearedPayments" :key="row.name" class="flex items-center justify-between gap-2 py-2">
            <div>
              <RouterLink :to="{ name: 'treasury-payment', params: { id: row.name } }" class="font-medium text-primary hover:underline"><bdi dir="ltr">{{ row.name }}</bdi></RouterLink>
              <p class="text-xs text-muted">{{ row.party_name || '—' }} · {{ formatJalaliDate(row.posting_date) }}</p>
            </div>
            <strong class="tabular-nums">{{ formatTreasuryAmount(paymentAmountForDisplay(row), context.currency) }}</strong>
          </li>
        </ul>
      </FzRecordSection>

      <UModal v-model:open="reconModalOpen" title="ثبت سطر صورتحساب بانکی" :ui="{ content: 'sm:max-w-md', footer: 'p-3 sm:px-4' }">
        <template #body>
          <div class="space-y-3">
            <UFormField label="حساب بانکی" required>
              <USelect v-model="reconBankAccount" :items="context.bankAccounts.map(b => ({ value: b.name, label: b.account_name }))" class="min-h-11 w-full" />
            </UFormField>
            <div class="grid gap-3 sm:grid-cols-2">
              <UFormField label="تاریخ" required><FzDateInput v-model="reconDate" /></UFormField>
              <UFormField label="نوع گردش" required>
                <USelect v-model="reconKind" :items="[{ value: 'deposit', label: 'واریز' }, { value: 'withdrawal', label: 'برداشت' }]" class="min-h-11 w-full" />
              </UFormField>
            </div>
            <UFormField label="مبلغ (تومان)" required><FzAmountInput v-model="reconAmountToman" /></UFormField>
            <UFormField label="شماره پیگیری"><UInput v-model="reconRefNo" dir="ltr" class="w-full" /></UFormField>
            <UFormField label="شرح"><UInput v-model="reconDesc" class="w-full" /></UFormField>
          </div>
        </template>
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton color="neutral" variant="outline" @click="reconModalOpen = false">انصراف</UButton>
            <UButton color="primary" :loading="reconBusy" @click="submitBankTx">ثبت تراکنش</UButton>
          </div>
        </template>
      </UModal>
    </div>

    <!-- ==================== SETTINGS ==================== -->
    <div v-else-if="activeTab === 'settings'" class="space-y-4" role="tabpanel" aria-labelledby="treasury-tab-settings">
      <UAlert v-if="settingsError" role="alert" color="error" variant="subtle" :description="settingsError" />

      <div class="grid items-start gap-4 lg:grid-cols-2">
        <FzRecordSection title="حساب‌های پیش‌فرض شرکت" icon="i-lucide-settings">
          <div class="space-y-3">
            <UFormField label="حساب بانکی پیش‌فرض">
              <USelect v-model="defaultBankGl" :items="defaultBankOptions" :disabled="!canManageSettings" class="min-h-11 w-full" />
            </UFormField>
            <UFormField label="حساب صندوق پیش‌فرض">
              <USelect v-model="defaultCashGl" :items="defaultCashOptions" :disabled="!canManageSettings" class="min-h-11 w-full" />
            </UFormField>
            <UButton v-if="canManageSettings" :loading="settingsSaving" @click="saveCompanyDefaults">ذخیره پیش‌فرض‌ها</UButton>
          </div>
        </FzRecordSection>

        <FzRecordSection title="روش‌های دریافت و پرداخت (Mode of Payment)" icon="i-lucide-wallet">
          <ul class="divide-y divide-default text-sm">
            <li v-for="mop in context.modesOfPayment" :key="mop.name" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0">
              <div>
                <p class="font-medium text-highlighted">{{ mop.name }}</p>
                <p class="text-xs text-muted">{{ mop.type }}</p>
              </div>
              <USelect
                :model-value="mop.default_account || '__none__'"
                :items="defaultAnyOptions"
                :disabled="!canManageSettings"
                class="min-h-10 w-52"
                @update:model-value="saveMopMapping(mop.name, String($event ?? '__none__'))"
              />
            </li>
          </ul>
          <div v-if="canManageSettings" class="mt-4 grid gap-2 border-t border-default pt-3 sm:grid-cols-[1fr_7rem_auto]">
            <UInput v-model="newMopName" placeholder="روش جدید (مثلاً کارت‌خوان)" class="w-full" />
            <USelect v-model="newMopType" :items="[{ value: 'Bank', label: 'بانکی' }, { value: 'Cash', label: 'نقدی' }]" />
            <UButton :loading="settingsSaving" @click="addModeOfPayment">افزودن</UButton>
          </div>
        </FzRecordSection>
      </div>
    </div>

    <TreasuryPaymentModal
      v-model:open="paymentModalOpen"
      :context="context"
      :mode="paymentModalMode"
      :prefill-party-type="prefillPartyType"
      :prefill-party="prefillParty"
      :prefill-account="prefillAccount"
      :prefill-target-account="prefillTargetAccount"
      @saved="onPaymentSaved"
    />

    <TreasuryAccountModal
      v-model:open="accountModalOpen"
      :context="context"
      :kind="accountModalKind"
      :editing-account="editingBankAccount"
      @saved="onAccountSaved"
    />
  </div>
</template>
