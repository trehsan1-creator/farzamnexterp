<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzFiscalYearSelector from '../components/accounting/FzFiscalYearSelector.vue'
import FzExpenseModal from '../components/accounting/FzExpenseModal.vue'
import FzJournalEntryModal from '../components/accounting/FzJournalEntryModal.vue'
import FzAccountingReportsTab from '../components/accounting/FzAccountingReportsTab.vue'
import FzAccountingSettingsTab from '../components/accounting/FzAccountingSettingsTab.vue'
import FzRecordSkeleton from '../components/farzam/FzRecordSkeleton.vue'
import {
  accountingError,
  buildSpreadsheetCsv,
  downloadCsvFile,
  findActiveFiscalYear,
  formatAccountingAmount,
  formatPercentFa,
  formatSignedRialAsToman,
  getAccountingContext,
  getAccountingOverview,
  getVoucherSourceRoute,
  listExpenseEntries,
  listUnifiedVouchers,
  resolveDatePresetRange,
  voucherTypeLabel,
  type AccountingContext,
  type AccountingOverviewData,
  type AccountingReportId,
  type ExpenseListRow,
  type GroupedVoucherRow,
  type JournalVoucherType,
  type PeriodPreset
} from '../services/accountingService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'
import { translateAccountName, translateRemarks } from '../utils/accountingLabels'
import { todayIso } from '../services/itemService'

type AccountingTab = 'overview' | 'expenses' | 'vouchers' | 'reports' | 'settings'

const route = useRoute()
const router = useRouter()

const tabs: { id: AccountingTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'نمای مالی', icon: 'i-lucide-layout-dashboard' },
  { id: 'expenses', label: 'هزینه‌ها', icon: 'i-lucide-receipt-text' },
  { id: 'vouchers', label: 'اسناد حسابداری', icon: 'i-lucide-notebook-pen' },
  { id: 'reports', label: 'گزارش‌ها', icon: 'i-lucide-chart-column' },
  { id: 'settings', label: 'تنظیمات مالی', icon: 'i-lucide-settings-2' }
]

const validTabs = new Set<AccountingTab>(tabs.map(t => t.id))
const initialTab = String(route.query.tab ?? 'overview') as AccountingTab
const activeTab = ref<AccountingTab>(validTabs.has(initialTab) ? initialTab : 'overview')

const context = ref<AccountingContext | null>(null)
const loading = ref(true)
const loadError = ref('')
const notice = ref('')

// Global view-only period preference (never alters ERPNext posting dates or company defaults)
const preset = ref<PeriodPreset>('current_fy')
const selectedFyName = ref('')
const customFrom = ref('')
const customTo = ref('')

// Tab-specific state
const overview = ref<AccountingOverviewData | null>(null)
const overviewLoading = ref(false)

const expenses = ref<ExpenseListRow[]>([])
const expenseSearch = ref('')
const expenseAccountFilter = ref('all')
const expensesLoading = ref(false)

const vouchers = ref<GroupedVoucherRow[]>([])
const voucherSearch = ref('')
const voucherSource = ref<'all' | 'auto' | 'manual'>('all')
const voucherTypeFilter = ref('all')
const vouchersLoading = ref(false)

// Cross-tab jumps
const reportTarget = ref<AccountingReportId>('pnl')
const reportAccountTarget = ref('')
const settingsSectionTarget = ref<'coa' | 'fiscal' | 'defaults' | 'expenses'>('coa')

// Modals
const expenseModalOpen = ref(false)
const journalModalOpen = ref(false)
const journalInitialType = ref<JournalVoucherType>('Journal Entry')

const activeFiscalYear = computed(() => {
  if (!context.value) return null
  if (selectedFyName.value) {
    return context.value.fiscalYears.find(f => f.name === selectedFyName.value) ?? findActiveFiscalYear(context.value.fiscalYears)
  }
  return findActiveFiscalYear(context.value.fiscalYears)
})

const periodRange = computed(() =>
  resolveDatePresetRange(preset.value, activeFiscalYear.value, customFrom.value, customTo.value)
)

const chartMax = computed(() => {
  const series = overview.value?.monthlySeries ?? []
  let max = 1
  for (const s of series) {
    if (s.incomeRial > max) max = s.incomeRial
    if (s.expenseRial > max) max = s.expenseRial
  }
  return max
})

const expenseCategoryFilterItems = computed(() => [
  { value: 'all', label: 'همه دسته‌ها' },
  ...(context.value?.accounts ?? [])
    .filter(a => a.root_type === 'Expense' && a.is_group === 0)
    .map(a => ({ value: a.name, label: translateAccountName(a.account_name) }))
])

const voucherTypeItems = [
  { value: 'all', label: 'همه انواع سند' },
  { value: 'Sales Invoice', label: 'فاکتور فروش' },
  { value: 'Purchase Invoice', label: 'فاکتور خرید' },
  { value: 'Payment Entry', label: 'سند خزانه‌داری' },
  { value: 'Journal Entry', label: 'سند دستی حسابداری' },
  { value: 'Stock Entry', label: 'عملیات انبار' },
  { value: 'Stock Reconciliation', label: 'اصلاح موجودی' }
]

const voucherSourceItems = [
  { value: 'all', label: 'همه (خودکار و دستی)' },
  { value: 'auto', label: 'فقط ثبت‌های خودکار' },
  { value: 'manual', label: 'فقط اسناد دستی' }
]

function setTab(tab: AccountingTab) {
  activeTab.value = tab
  void router.replace({ query: { ...route.query, tab } })
}

async function loadContext() {
  loading.value = true
  loadError.value = ''
  try {
    const ctx = await getAccountingContext()
    context.value = ctx
    if (!selectedFyName.value && ctx.fiscalYears.length) {
      selectedFyName.value = findActiveFiscalYear(ctx.fiscalYears)?.name ?? ctx.fiscalYears[0]!.name
    }
    await loadActiveTabData()
  } catch (error) {
    loadError.value = accountingError(error, 'بارگیری ماژول حسابداری انجام نشد.')
  } finally {
    loading.value = false
  }
}

async function loadOverview() {
  if (!context.value?.company) return
  overviewLoading.value = true
  try {
    overview.value = await getAccountingOverview(
      context.value.company,
      periodRange.value.fromDate,
      periodRange.value.toDate,
      activeFiscalYear.value?.name ?? null,
      periodRange.value.label,
      context.value.currency
    )
  } finally {
    overviewLoading.value = false
  }
}

async function loadExpenses() {
  if (!context.value?.company) return
  expensesLoading.value = true
  try {
    expenses.value = await listExpenseEntries({
      company: context.value.company,
      accounts: context.value.accounts,
      fromDate: periodRange.value.fromDate,
      toDate: periodRange.value.toDate,
      accountFilter: expenseAccountFilter.value && expenseAccountFilter.value !== 'all' ? expenseAccountFilter.value : undefined,
      search: expenseSearch.value
    })
  } finally {
    expensesLoading.value = false
  }
}

async function loadVouchers() {
  if (!context.value?.company) return
  vouchersLoading.value = true
  try {
    vouchers.value = await listUnifiedVouchers({
      company: context.value.company,
      fromDate: periodRange.value.fromDate,
      toDate: periodRange.value.toDate,
      source: voucherSource.value,
      voucherType: voucherTypeFilter.value === 'all' ? undefined : voucherTypeFilter.value,
      search: voucherSearch.value
    })
  } finally {
    vouchersLoading.value = false
  }
}

async function loadActiveTabData() {
  if (!context.value) return
  if (activeTab.value === 'overview') await loadOverview()
  else if (activeTab.value === 'expenses') await loadExpenses()
  else if (activeTab.value === 'vouchers') await loadVouchers()
}

watch([activeTab, () => periodRange.value.fromDate, () => periodRange.value.toDate], () => {
  if (context.value) void loadActiveTabData()
})

watch([expenseSearch, expenseAccountFilter], () => {
  if (context.value && activeTab.value === 'expenses') void loadExpenses()
})

watch([voucherSearch, voucherSource, voucherTypeFilter], () => {
  if (context.value && activeTab.value === 'vouchers') void loadVouchers()
})

watch(() => route.query.tab, (tab) => {
  const next = String(tab ?? 'overview') as AccountingTab
  if (validTabs.has(next) && next !== activeTab.value) activeTab.value = next
})

function openLedgerFor(accountName: string) {
  reportAccountTarget.value = accountName
  reportTarget.value = 'general_ledger'
  setTab('reports')
}

function openOpeningJournal() {
  journalInitialType.value = 'Opening Entry'
  journalModalOpen.value = true
}

function openNewJournal() {
  journalInitialType.value = 'Journal Entry'
  journalModalOpen.value = true
}

function onExpenseSaved(result: { doctype: string; name: string }) {
  notice.value = `هزینه با سند «${result.name}» در ERPNext ثبت شد.`
  void loadActiveTabData()
}

function onJournalSaved(doc: { name: string }) {
  notice.value = `سند حسابداری «${doc.name}» ذخیره شد.`
  void loadActiveTabData()
}

function exportExpensesCsv() {
  const csv = buildSpreadsheetCsv([
    { fieldname: 'posting_date', label: 'تاریخ', fieldtype: 'Date' },
    { fieldname: 'account_label', label: 'دسته', fieldtype: 'Data' },
    { fieldname: 'title', label: 'عنوان', fieldtype: 'Data' },
    { fieldname: 'source_account', label: 'محل پرداخت', fieldtype: 'Data' },
    { fieldname: 'voucher_no', label: 'سند مبدأ', fieldtype: 'Data' },
    { fieldname: 'amount_rial', label: 'مبلغ', fieldtype: 'Currency' }
  ], expenses.value as unknown as Record<string, unknown>[], { unit: 'TOMAN' })
  downloadCsvFile(`farzam-expenses-${todayIso()}.csv`, csv)
}

onMounted(loadContext)
</script>

<template>
  <section class="min-w-0 space-y-4" data-testid="accounting-page">
    <div class="flex flex-wrap items-end justify-between gap-3 print:hidden">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="h-6 w-1 rounded-full bg-primary" aria-hidden="true" />
          <h1 class="text-xl font-bold text-highlighted sm:text-2xl">حسابداری</h1>
        </div>
        <p class="mt-1 text-xs text-muted">
          {{ context?.company || 'آتی فرزام ایرانیان' }} · ساده برای کاربران، دقیق و استاندارد برای حسابدار
        </p>
      </div>

      <div v-if="context" class="flex flex-wrap items-center gap-2">
        <UButton
          v-if="context.permissions.canCreateJournal"
          color="primary"
          size="sm"
          icon="i-lucide-plus"
          class="fz-touch-target"
          data-testid="accounting-new-expense-btn"
          @click="expenseModalOpen = true"
        >
          ثبت هزینه
        </UButton>
        <UButton
          v-if="context.permissions.canCreateJournal"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-notebook-pen"
          class="fz-touch-target"
          data-testid="accounting-new-journal-btn"
          @click="openNewJournal"
        >
          سند دستی
        </UButton>
      </div>
    </div>

    <FzRecordSkeleton v-if="loading" label="در حال آماده‌سازی حسابداری فرزام…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" color="error" variant="subtle" title="خطا در بارگیری حسابداری" :description="loadError" />
      <UButton color="neutral" variant="outline" @click="loadContext">تلاش دوباره</UButton>
    </div>

    <template v-else-if="context">
      <UAlert v-if="notice" role="status" color="success" variant="subtle" :description="notice" class="print:hidden" />
      <UAlert
        v-if="context.issues.length"
        color="error"
        variant="subtle"
        title="نقص تنظیمات مالی"
        :description="context.issues.join(' ')"
        class="print:hidden"
      />
      <UAlert
        v-else-if="context.warnings.length && activeTab === 'overview'"
        color="warning"
        variant="subtle"
        title="یادآوری تنظیمات مالی"
        :description="context.warnings.join(' ')"
        class="print:hidden"
      />

      <!-- Exactly 5 Main Tabs -->
      <nav aria-label="بخش‌های حسابداری" class="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        <UButton
          v-for="tab in tabs"
          :key="tab.id"
          :icon="tab.icon"
          :color="activeTab === tab.id ? 'primary' : 'neutral'"
          :variant="activeTab === tab.id ? 'soft' : 'ghost'"
          size="sm"
          class="fz-touch-target shrink-0"
          :data-testid="`accounting-tab-${tab.id}`"
          @click="setTab(tab.id)"
        >
          {{ tab.label }}
        </UButton>
      </nav>

      <!-- TAB 1: Overview -->
      <div v-if="activeTab === 'overview'" class="fz-content-in space-y-4" data-testid="accounting-overview-tab">
        <div class="rounded-fz-panel border border-default bg-default p-3.5">
          <FzFiscalYearSelector
            v-model:preset="preset"
            v-model:fiscal-year="selectedFyName"
            v-model:custom-from="customFrom"
            v-model:custom-to="customTo"
            :fiscal-years="context.fiscalYears"
          />
        </div>

        <UAlert v-if="overview?.warnings.length" color="warning" variant="subtle" :description="overview.warnings.join(' ')" />

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">درآمد دوره</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-success" data-testid="kpi-income">
              <bdi dir="ltr">{{ overviewLoading ? '…' : formatAccountingAmount(overview?.incomeRial, context.currency) }}</bdi>
            </p>
            <p class="mt-1 text-[11px] text-muted">{{ periodRange.label }}</p>
          </article>

          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">بهای تمام‌شده فروش</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-highlighted" data-testid="kpi-cogs">
              <bdi dir="ltr">{{ overviewLoading ? '…' : formatSignedRialAsToman(overview?.cogsRial) }}</bdi>
            </p>
            <p class="mt-1 text-[11px] text-muted">مبتنی بر ارزش‌گذاری انبار ERPNext</p>
          </article>

          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">سود ناخالص</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums" :class="Number(overview?.grossProfitRial ?? 0) < 0 ? 'text-error' : 'text-highlighted'" data-testid="kpi-gross-profit">
              <bdi dir="ltr">{{ overviewLoading ? '…' : formatSignedRialAsToman(overview?.grossProfitRial) }}</bdi>
            </p>
            <p class="mt-1 text-[11px] text-muted">درآمد منهای بهای تمام‌شده</p>
          </article>

          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">هزینه‌های عملیاتی</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-warning" data-testid="kpi-opex">
              <bdi dir="ltr">{{ overviewLoading ? '…' : formatSignedRialAsToman(overview?.operatingExpenseRial) }}</bdi>
            </p>
            <p class="mt-1 text-[11px] text-muted">مجزا از پرداخت بدهی یا انتقال داخلی</p>
          </article>

          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">سود / زیان خالص</p>
            <p
              class="mt-1.5 text-xl font-bold tabular-nums"
              :class="Number(overview?.netProfitRial ?? 0) < 0 ? 'text-error' : 'text-highlighted'"
              data-testid="kpi-net-profit"
            >
              <bdi dir="ltr">{{ overviewLoading ? '…' : formatSignedRialAsToman(overview?.netProfitRial) }}</bdi>
            </p>
            <p class="mt-1 text-[11px] text-muted">حاشیه سود: {{ formatPercentFa(overview?.profitMarginPct) }}</p>
          </article>

          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">تراز وضعیت (دارایی / بدهی / حقوق)</p>
            <dl class="mt-1.5 space-y-1 text-xs">
              <div class="flex justify-between gap-2">
                <dt class="text-muted">مجموع دارایی‌ها</dt>
                <dd class="font-semibold tabular-nums">{{ overviewLoading ? '…' : formatAccountingAmount(overview?.totalAssetsRial, context.currency) }}</dd>
              </div>
              <div class="flex justify-between gap-2">
                <dt class="text-muted">مجموع بدهی‌ها</dt>
                <dd class="font-semibold tabular-nums">{{ overviewLoading ? '…' : formatAccountingAmount(overview?.totalLiabilitiesRial, context.currency) }}</dd>
              </div>
              <div class="flex justify-between gap-2">
                <dt class="text-muted">حقوق مالکانه</dt>
                <dd class="font-semibold tabular-nums">{{ overviewLoading ? '…' : formatAccountingAmount(overview?.totalEquityRial, context.currency) }}</dd>
              </div>
            </dl>
          </article>
        </div>

        <div class="grid gap-4 lg:grid-cols-2">
          <!-- Monthly Income vs Expense Trend (Pure CSS Bars, Zero Heavy Libraries) -->
          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-highlighted">روند درآمد و هزینه</h2>
              <div class="flex items-center gap-3 text-[11px] text-muted">
                <span class="flex items-center gap-1"><span class="size-2 rounded-full bg-success" />درآمد</span>
                <span class="flex items-center gap-1"><span class="size-2 rounded-full bg-warning" />هزینه</span>
              </div>
            </div>
            <div v-if="!overview?.monthlySeries.length" class="py-8 text-center text-xs text-muted">
              دادهٔ ماهانه برای این بازه در دسترس نیست.
            </div>
            <div v-else class="grid gap-1 overflow-x-auto pb-1" :style="{ gridTemplateColumns: `repeat(${overview.monthlySeries.length}, minmax(2.5rem, 1fr))` }">
              <div v-for="point in overview.monthlySeries" :key="point.key" class="flex flex-col items-center gap-1.5">
                <div class="flex h-28 w-full items-end justify-center gap-1">
                  <div
                    class="w-2.5 rounded-t bg-success/85 transition-all"
                    :style="{ height: `${Math.max(point.incomeRial > 0 ? 6 : 0, Math.round((point.incomeRial / chartMax) * 100))}%` }"
                    :title="`درآمد ${point.label}: ${formatAccountingAmount(point.incomeRial, context.currency)}`"
                  />
                  <div
                    class="w-2.5 rounded-t bg-warning/85 transition-all"
                    :style="{ height: `${Math.max(point.expenseRial > 0 ? 6 : 0, Math.round((point.expenseRial / chartMax) * 100))}%` }"
                    :title="`هزینه ${point.label}: ${formatAccountingAmount(point.expenseRial, context.currency)}`"
                  />
                </div>
                <span class="truncate text-center text-[10px] leading-tight text-muted" :title="point.label">{{ point.label.split(' ')[0] }}</span>
              </div>
            </div>
          </div>

          <!-- Profitability by Item Group -->
          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-highlighted">خلاصه سودآوری فعالیت‌ها</h2>
              <UButton size="xs" color="neutral" variant="ghost" @click="reportTarget = 'gross_profit'; setTab('reports')">گزارش کامل</UButton>
            </div>
            <div v-if="!overview?.profitabilityByGroup.length" class="py-8 text-center text-xs text-muted">
              برای تفکیک دقیق سودآوری (ردیاب، لایسنس، خدمات)، دادهٔ کافی در این بازه ثبت نشده است.
            </div>
            <ul v-else class="divide-y divide-default text-sm">
              <li v-for="grp in overview.profitabilityByGroup" :key="grp.itemGroup" class="flex items-center justify-between gap-2 py-2.5">
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">{{ grp.itemGroup }}</p>
                  <p class="text-[11px] text-muted">فروش: {{ formatAccountingAmount(grp.sellingRial, context.currency) }}</p>
                </div>
                <div class="text-end">
                  <p class="font-semibold tabular-nums" :class="grp.grossProfitRial < 0 ? 'text-error' : 'text-success'">
                    {{ formatSignedRialAsToman(grp.grossProfitRial) }}
                  </p>
                  <p class="text-[11px] text-muted">حاشیه {{ formatPercentFa(grp.marginPct) }}</p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- TAB 2: Expenses -->
      <div v-else-if="activeTab === 'expenses'" class="fz-content-in space-y-4" data-testid="accounting-expenses-tab">
        <div class="flex flex-wrap items-end justify-between gap-3 rounded-fz-panel border border-default bg-default p-3.5">
          <div class="flex flex-wrap items-end gap-2.5">
            <UFormField label="جستجو" class="min-w-44">
              <UInput v-model="expenseSearch" icon="i-lucide-search" placeholder="عنوان، سند یا طرف حساب…" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="دسته هزینه" class="min-w-44">
              <USelect v-model="expenseAccountFilter" :items="expenseCategoryFilterItems" class="min-h-11 w-full" />
            </UFormField>
            <FzFiscalYearSelector
              v-model:preset="preset"
              v-model:fiscal-year="selectedFyName"
              v-model:custom-from="customFrom"
              v-model:custom-to="customTo"
              :fiscal-years="context.fiscalYears"
              compact
            />
          </div>
          <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-download" :disabled="!expenses.length" @click="exportExpensesCsv">
            خروجی Excel
          </UButton>
        </div>

        <div class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="expensesLoading" class="py-10 text-center text-sm text-muted">در حال دریافت هزینه‌ها…</div>
          <div v-else-if="!expenses.length" class="py-10 text-center text-sm text-muted">
            هزینه‌ای در این بازه ثبت نشده است.
          </div>
          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[44rem] text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th class="px-3 py-2.5 text-start font-medium">عنوان / شرح</th>
                  <th class="px-3 py-2.5 text-start font-medium">دسته هزینه</th>
                  <th class="px-3 py-2.5 text-start font-medium">تاریخ</th>
                  <th class="px-3 py-2.5 text-start font-medium">محل پرداخت</th>
                  <th class="px-3 py-2.5 text-start font-medium">سند مبدأ</th>
                  <th class="px-3 py-2.5 text-end font-medium">مبلغ</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="exp in expenses" :key="exp.id" class="hover:bg-[var(--ui-bg-muted)]/60">
                  <td class="px-3 py-2.5 font-medium text-highlighted">{{ translateRemarks(exp.title) !== '—' ? exp.title : translateAccountName(exp.account) }}</td>
                  <td class="px-3 py-2.5 text-xs text-muted">{{ translateAccountName(exp.account) }}</td>
                  <td class="px-3 py-2.5 text-xs tabular-nums text-muted">{{ formatJalaliDate(exp.posting_date) }}</td>
                  <td class="px-3 py-2.5 text-xs text-muted">{{ translateAccountName(exp.source_account) }}</td>
                  <td class="px-3 py-2.5">
                    <RouterLink
                      v-if="getVoucherSourceRoute(exp.voucher_type, exp.voucher_no)"
                      :to="getVoucherSourceRoute(exp.voucher_type, exp.voucher_no)!"
                      class="text-xs font-medium text-primary hover:underline"
                    >
                      <bdi dir="ltr">{{ exp.voucher_no }}</bdi>
                    </RouterLink>
                  </td>
                  <td class="px-3 py-2.5 text-end font-semibold tabular-nums"><bdi dir="ltr">{{ formatSignedRialAsToman(exp.amount_rial) }}</bdi></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- TAB 3: Accounting Vouchers (Auto GL + Manual Journal Entries) -->
      <div v-else-if="activeTab === 'vouchers'" class="fz-content-in space-y-4" data-testid="accounting-vouchers-tab">
        <div class="flex flex-wrap items-end gap-2.5 rounded-fz-panel border border-default bg-default p-3.5">
          <UFormField label="جستجو" class="min-w-44">
            <UInput v-model="voucherSearch" icon="i-lucide-search" placeholder="شماره سند یا شرح…" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="منبع ثبت" class="w-44">
            <USelect v-model="voucherSource" :items="voucherSourceItems" class="min-h-11 w-full" />
          </UFormField>
          <UFormField label="نوع سند" class="w-44">
            <USelect v-model="voucherTypeFilter" :items="voucherTypeItems" class="min-h-11 w-full" />
          </UFormField>
          <FzFiscalYearSelector
            v-model:preset="preset"
            v-model:fiscal-year="selectedFyName"
            v-model:custom-from="customFrom"
            v-model:custom-to="customTo"
            :fiscal-years="context.fiscalYears"
            compact
          />
        </div>

        <div class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="vouchersLoading" class="py-10 text-center text-sm text-muted">در حال دریافت اسناد حسابداری…</div>
          <div v-else-if="!vouchers.length" class="py-10 text-center text-sm text-muted">
            سند حسابداری در این بازه ثبت نشده است.
          </div>
          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[46rem] text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th class="px-3 py-2.5 text-start font-medium">شماره سند</th>
                  <th class="px-3 py-2.5 text-start font-medium">تاریخ</th>
                  <th class="px-3 py-2.5 text-start font-medium">نوع / ماژول</th>
                  <th class="px-3 py-2.5 text-start font-medium">شرح</th>
                  <th class="px-3 py-2.5 text-end font-medium">بدهکار</th>
                  <th class="px-3 py-2.5 text-end font-medium">بستانکار</th>
                  <th class="px-3 py-2.5 text-center font-medium">وضعیت</th>
                  <th class="px-3 py-2.5 text-center font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="v in vouchers" :key="`${v.voucher_type}::${v.voucher_no}`" class="hover:bg-[var(--ui-bg-muted)]/60">
                  <td class="px-3 py-2.5">
                    <RouterLink
                      :to="{ name: 'accounting-voucher', params: { type: v.voucher_type, id: v.voucher_no } }"
                      class="font-semibold text-primary hover:underline"
                    >
                      <bdi dir="ltr">{{ v.voucher_no }}</bdi>
                    </RouterLink>
                  </td>
                  <td class="px-3 py-2.5 text-xs tabular-nums text-muted">{{ formatJalaliDate(v.posting_date) }}</td>
                  <td class="px-3 py-2.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-xs font-medium text-highlighted">{{ voucherTypeLabel(v.voucher_type) }}</span>
                      <UBadge :color="v.is_manual ? 'primary' : 'neutral'" variant="subtle" size="xs">
                        {{ v.is_manual ? 'دستی' : `خودکار · ${v.module_label}` }}
                      </UBadge>
                    </div>
                  </td>
                  <td class="max-w-52 truncate px-3 py-2.5 text-xs text-muted">{{ translateRemarks(v.remarks) }}</td>
                  <td class="px-3 py-2.5 text-end tabular-nums">{{ formatAccountingAmount(v.total_debit, context.currency) }}</td>
                  <td class="px-3 py-2.5 text-end tabular-nums">{{ formatAccountingAmount(v.total_credit, context.currency) }}</td>
                  <td class="px-3 py-2.5 text-center">
                    <UBadge :color="v.docstatus === 0 ? 'neutral' : v.docstatus === 2 ? 'error' : 'success'" variant="subtle" size="xs">
                      {{ v.status_label }}
                    </UBadge>
                  </td>
                  <td class="px-3 py-2.5 text-center">
                    <div class="inline-flex items-center gap-1">
                      <UButton
                        :to="{ name: 'accounting-voucher', params: { type: v.voucher_type, id: v.voucher_no } }"
                        icon="i-lucide-eye"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        aria-label="مشاهده سند"
                      />
                      <UButton
                        :to="{ name: 'accounting-voucher', params: { type: v.voucher_type, id: v.voucher_no }, query: { print: '1' } }"
                        icon="i-lucide-printer"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        aria-label="چاپ سند"
                      />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p class="text-[11px] text-muted">
          ثبت‌های خودکار از <bdi dir="ltr">GL Entry</bdi> واقعی ماژول‌های فروش، خرید، خزانه‌داری و انبار خوانده می‌شوند و هیچ سند حسابداری مصنوعی ساخته نمی‌شود.
          <span v-if="vouchers.length">{{ toPersianDigits(vouchers.length) }} سند نمایش داده شده است.</span>
        </p>
      </div>

      <!-- TAB 4: Reports -->
      <FzAccountingReportsTab
        v-else-if="activeTab === 'reports'"
        class="fz-content-in"
        v-model:preset="preset"
        v-model:fiscal-year="selectedFyName"
        v-model:custom-from="customFrom"
        v-model:custom-to="customTo"
        :range="periodRange"
        :context="context"
        :active-fy="activeFiscalYear"
        :initial-report="reportTarget"
        :initial-account="reportAccountTarget"
      />

      <!-- TAB 5: Financial Settings -->
      <FzAccountingSettingsTab
        v-else
        class="fz-content-in"
        :context="context"
        :initial-section="settingsSectionTarget"
        @refresh="loadContext"
        @open-ledger="openLedgerFor"
        @open-opening-journal="openOpeningJournal"
      />

      <FzExpenseModal v-model:open="expenseModalOpen" :context="context" @saved="onExpenseSaved" />
      <FzJournalEntryModal
        v-model:open="journalModalOpen"
        :context="context"
        :initial-type="journalInitialType"
        @saved="onJournalSaved"
      />
    </template>
  </section>
</template>
