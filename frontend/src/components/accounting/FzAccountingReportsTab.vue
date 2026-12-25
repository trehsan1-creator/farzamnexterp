<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzFiscalYearSelector from './FzFiscalYearSelector.vue'
import FarzamBrandLockup from '../farzam/FarzamBrandLockup.vue'
import {
  accountingError,
  buildSpreadsheetCsv,
  downloadCsvFile,
  formatSignedRialAsToman,
  getVoucherSourceRoute,
  listExpenseEntries,
  runErpReport,
  voucherTypeLabel,
  type AccountingContext,
  type AccountingReportId,
  type FinancialReportResult,
  type FiscalYearRecord,
  type PeriodPreset
} from '../../services/accountingService'
import {
  isReportSectionHeader,
  isReportTotalRow,
  translateAccountName,
  translateCostCenterName,
  translateFiscalYearName,
  translatePartyType,
  translateRemarks,
  translateReportColumnLabel,
  translateReportRowLabel,
  translateReportSummaryLabel
} from '../../utils/accountingLabels'
import { formatJalaliDate, toPersianDigits } from '../../utils/localization'
import { todayIso } from '../../services/itemService'

const props = defineProps<{
  context: AccountingContext
  activeFy: FiscalYearRecord | null
  initialReport?: AccountingReportId
  initialAccount?: string
}>()

const preset = defineModel<PeriodPreset>('preset', { default: 'current_fy' })
const selectedFy = defineModel<string>('fiscalYear', { default: '' })
const customFrom = defineModel<string>('customFrom', { default: '' })
const customTo = defineModel<string>('customTo', { default: '' })
const range = defineModel<{ fromDate: string; toDate: string; label: string }>('range', {
  default: () => ({ fromDate: '', toDate: '', label: '' })
})

const reportGroups: {
  label: string
  items: { id: AccountingReportId; title: string; subtitle: string; icon: string }[]
}[] = [
  {
    label: 'صورت‌های مالی اصلی',
    items: [
      { id: 'pnl', title: 'سود و زیان', subtitle: 'درآمد، هزینه‌ها و سود/زیان خالص دوره', icon: 'i-lucide-trending-up' },
      { id: 'balance_sheet', title: 'ترازنامه', subtitle: 'دارایی‌ها، بدهی‌ها و حقوق مالکانه', icon: 'i-lucide-scale' },
      { id: 'trial_balance', title: 'تراز آزمایشی', subtitle: 'مانده افتتاحیه، گردش و مانده پایانی حساب‌ها', icon: 'i-lucide-table-2' },
      { id: 'cash_flow', title: 'جریان وجوه نقد', subtitle: 'عملیاتی، سرمایه‌گذاری و تأمین مالی', icon: 'i-lucide-waves' }
    ]
  },
  {
    label: 'دفاتر و ثبت‌ها',
    items: [
      { id: 'general_ledger', title: 'دفتر کل', subtitle: 'ریز گردش بدهکار و بستانکار حساب‌ها', icon: 'i-lucide-book-open' },
      { id: 'journal_register', title: 'دفتر روزنامه', subtitle: 'نمایش زمانی تمام ثبت‌های معتبر', icon: 'i-lucide-notebook-pen' },
      { id: 'expense_report', title: 'گزارش هزینه‌ها', subtitle: 'تحلیل هزینه‌های ثبت‌شده بر اساس حساب', icon: 'i-lucide-receipt-text' }
    ]
  },
  {
    label: 'سودآوری و مالیات',
    items: [
      { id: 'gross_profit', title: 'سودآوری کالاها و فعالیت‌ها', subtitle: 'فروش، بهای تمام‌شده و سود ناخالص', icon: 'i-lucide-chart-column' },
      { id: 'tax_sales', title: 'گزارش مالیات فروش', subtitle: 'دفتر فروش و مالیات‌های ثبت‌شده', icon: 'i-lucide-file-spreadsheet' },
      { id: 'tax_purchase', title: 'گزارش مالیات خرید', subtitle: 'دفتر خرید و مالیات‌های قابل اعتبار', icon: 'i-lucide-file-check-2' }
    ]
  }
]

// Whitelist compact, meaningful columns for wide registers so desktop stays clean & legible
const PREFERRED_REGISTER_COLS: Partial<Record<AccountingReportId, string[]>> = {
  tax_sales: ['posting_date', 'voucher_no', 'customer_name', 'net_total', 'tax_total', 'grand_total', 'outstanding_amount'],
  tax_purchase: ['posting_date', 'voucher_no', 'supplier_name', 'bill_no', 'net_total', 'total_tax', 'grand_total', 'outstanding_amount'],
  general_ledger: ['posting_date', 'account', 'voucher_type', 'voucher_no', 'party', 'debit', 'credit', 'balance'],
  journal_register: ['posting_date', 'voucher_type', 'voucher_no', 'account', 'party', 'debit', 'credit'],
  gross_profit: ['item_group', 'item_code', 'item_name', 'sales_invoice', 'qty', 'selling_amount', 'buying_amount', 'gross_profit', 'gross_profit_%']
}

const selectedReport = ref<AccountingReportId>(props.initialReport ?? 'pnl')
const accountFilter = ref(props.initialAccount || 'all')
const costCenterFilter = ref('all')
const periodicity = ref<'Yearly' | 'Quarterly' | 'Monthly'>('Yearly')
const gpGroupBy = ref<'Item Group' | 'Item Code' | 'Invoice'>('Item Group')
const exportUnit = ref<'TOMAN' | 'IRR'>('TOMAN')

const result = ref<FinancialReportResult | null>(null)
const loading = ref(false)
const errorText = ref('')
const generatedAt = ref('')

const accountItems = computed(() => [
  { value: 'all', label: 'همه حساب‌ها' },
  ...props.context.accounts
    .filter(a => a.is_group === 0)
    .map(a => ({
      value: a.name,
      label: a.account_number
        ? `${toPersianDigits(a.account_number)} — ${translateAccountName(a.account_name)}`
        : translateAccountName(a.account_name)
    }))
])

const costCenterItems = computed(() => [
  { value: 'all', label: 'همه مراکز هزینه' },
  ...props.context.costCenters.map(c => ({ value: c.name, label: translateCostCenterName(c.cost_center_name) }))
])

const periodicityItems = [
  { value: 'Yearly', label: 'سالانه' },
  { value: 'Quarterly', label: 'فصلی' },
  { value: 'Monthly', label: 'ماهانه' }
]

const gpGroupItems = [
  { value: 'Item Group', label: 'گروه کالا / فعالیت' },
  { value: 'Item Code', label: 'کالا / خدمت' },
  { value: 'Invoice', label: 'فاکتور فروش' }
]

const currentReportMeta = computed(() =>
  reportGroups.flatMap(g => g.items).find(i => i.id === selectedReport.value) ?? reportGroups[0]!.items[0]!
)

const displaySummary = computed(() =>
  (result.value?.summary ?? []).filter(item =>
    item &&
    typeof item === 'object' &&
    item.label &&
    (item as { type?: string }).type !== 'separator'
  )
)

const displayColumns = computed(() => {
  if (!result.value) return []
  const hidden = new Set(['currency', 'gl_entry', 'presentation_currency', 'indent', 'parent_account', 'is_group'])
  const raw = result.value.columns.filter(c => !hidden.has(c.fieldname))
  const preferred = PREFERRED_REGISTER_COLS[selectedReport.value]
  if (preferred) {
    const map = new Map(raw.map(c => [c.fieldname, c]))
    const picked = preferred.map(k => map.get(k)).filter(Boolean) as typeof raw
    if (picked.length) return picked
  }
  return raw.slice(0, 9)
})

const displayRows = computed(() => {
  if (!result.value) return []
  return result.value.rows.filter(row => {
    if (!row || typeof row !== 'object') return false
    // Drop completely blank / separator rows emitted by ERPNext P&L, Balance Sheet, and Cash Flow
    const hasLabel = ['section', 'section_name', 'account', 'account_name', 'item_group', 'item_code', 'voucher_no', 'posting_date']
      .some(k => row[k] !== null && row[k] !== undefined && String(row[k]).replace(/^'+|'+$/g, '').trim() !== '')
    const hasNumber = displayColumns.value.some(col => {
      if (!['Currency', 'Float', 'Percent', 'Int'].includes(col.fieldtype || '')) return false
      const v = row[col.fieldname]
      return v !== null && v !== undefined && v !== ''
    })
    return hasLabel || hasNumber
  })
})

const isComparative = computed(() => ['pnl', 'balance_sheet', 'cash_flow'].includes(selectedReport.value))

watch(() => props.initialAccount, (acc) => {
  if (acc) {
    accountFilter.value = acc
    selectedReport.value = 'general_ledger'
    void loadReport()
  }
})

watch(() => props.initialReport, (rep) => {
  if (rep) {
    selectedReport.value = rep
    void loadReport()
  }
})

watch([selectedReport, () => range.value.fromDate, () => range.value.toDate, accountFilter, costCenterFilter, periodicity, gpGroupBy], () => {
  if (props.context.company && range.value.fromDate && range.value.toDate) {
    void loadReport()
  }
}, { immediate: true })

async function loadReport() {
  if (!props.context.company || !range.value.fromDate || !range.value.toDate) return
  loading.value = true
  errorText.value = ''
  try {
    const activeAcc = accountFilter.value && accountFilter.value !== 'all' ? accountFilter.value : ''
    const activeCc = costCenterFilter.value && costCenterFilter.value !== 'all' ? costCenterFilter.value : ''
    const baseCommon: Record<string, unknown> = {
      company: props.context.company,
      ...(activeCc ? { cost_center: [activeCc] } : {})
    }
    const fyName = props.activeFy?.name

    if (selectedReport.value === 'pnl') {
      result.value = await runErpReport('Profit and Loss Statement', {
        ...baseCommon,
        filter_based_on: 'Date Range',
        period_start_date: range.value.fromDate,
        period_end_date: range.value.toDate,
        periodicity: periodicity.value,
        accumulated_values: 0
      })
    } else if (selectedReport.value === 'balance_sheet') {
      result.value = await runErpReport('Balance Sheet', {
        ...baseCommon,
        filter_based_on: fyName && preset.value.endsWith('_fy') ? 'Fiscal Year' : 'Date Range',
        ...(fyName && preset.value.endsWith('_fy')
          ? { from_fiscal_year: fyName, to_fiscal_year: fyName }
          : { period_start_date: range.value.fromDate, period_end_date: range.value.toDate }),
        periodicity: periodicity.value,
        accumulated_values: 1
      })
    } else if (selectedReport.value === 'trial_balance') {
      result.value = await runErpReport('Trial Balance', {
        company: props.context.company,
        ...(fyName ? { fiscal_year: fyName } : {}),
        from_date: range.value.fromDate,
        to_date: range.value.toDate,
        ...(activeCc ? { cost_center: activeCc } : {})
      })
    } else if (selectedReport.value === 'general_ledger' || selectedReport.value === 'journal_register') {
      result.value = await runErpReport('General Ledger', {
        company: props.context.company,
        from_date: range.value.fromDate,
        to_date: range.value.toDate,
        ...(activeAcc ? { account: [activeAcc] } : {}),
        ...(activeCc ? { cost_center: [activeCc] } : {}),
        group_by: ''
      })
    } else if (selectedReport.value === 'cash_flow') {
      result.value = await runErpReport('Cash Flow', {
        company: props.context.company,
        filter_based_on: fyName && preset.value.endsWith('_fy') ? 'Fiscal Year' : 'Date Range',
        ...(fyName && preset.value.endsWith('_fy')
          ? { from_fiscal_year: fyName, to_fiscal_year: fyName }
          : { period_start_date: range.value.fromDate, period_end_date: range.value.toDate }),
        periodicity: periodicity.value,
        accumulated_values: 0
      })
    } else if (selectedReport.value === 'gross_profit') {
      result.value = await runErpReport('Gross Profit', {
        company: props.context.company,
        from_date: range.value.fromDate,
        to_date: range.value.toDate,
        group_by: gpGroupBy.value
      })
    } else if (selectedReport.value === 'tax_sales') {
      result.value = await runErpReport('Sales Register', {
        company: props.context.company,
        from_date: range.value.fromDate,
        to_date: range.value.toDate
      })
    } else if (selectedReport.value === 'tax_purchase') {
      result.value = await runErpReport('Purchase Register', {
        company: props.context.company,
        from_date: range.value.fromDate,
        to_date: range.value.toDate
      })
    } else if (selectedReport.value === 'expense_report') {
      const items = await listExpenseEntries({
        company: props.context.company,
        accounts: props.context.accounts,
        fromDate: range.value.fromDate,
        toDate: range.value.toDate,
        accountFilter: activeAcc || undefined,
        limit: 500
      })
      result.value = {
        reportName: 'گزارش هزینه‌ها',
        columns: [
          { fieldname: 'posting_date', label: 'تاریخ ثبت', fieldtype: 'Date' },
          { fieldname: 'account_label', label: 'دسته هزینه', fieldtype: 'Data' },
          { fieldname: 'title', label: 'شرح', fieldtype: 'Data' },
          { fieldname: 'source_account', label: 'محل پرداخت', fieldtype: 'Data' },
          { fieldname: 'voucher_no', label: 'شماره سند', fieldtype: 'Link' },
          { fieldname: 'amount_rial', label: 'مبلغ', fieldtype: 'Currency' }
        ],
        rows: items as unknown as Record<string, unknown>[],
        summary: [
          { label: 'تعداد ثبت هزینه', value: items.length, datatype: 'Int' }
        ]
      }
    }
    generatedAt.value = `${formatJalaliDate(todayIso())} — ${toPersianDigits(new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }))}`
  } catch (error) {
    result.value = null
    errorText.value = accountingError(error, 'بارگیری گزارش مالی انجام نشد.')
  } finally {
    loading.value = false
  }
}

function rowPrimaryLabel(row: Record<string, unknown>): string {
  return String(row.section || row.section_name || row.account_name || row.account || '').replace(/^'+|'+$/g, '').trim()
}

function isSectionRow(row: Record<string, unknown>): boolean {
  const lbl = rowPrimaryLabel(row)
  return isReportSectionHeader(lbl) && !displayColumns.value.some(c => c.fieldtype === 'Currency' && row[c.fieldname] !== null && row[c.fieldname] !== undefined && Number(row[c.fieldname]) !== 0)
}

function isTotalRow(row: Record<string, unknown>): boolean {
  return isReportTotalRow(rowPrimaryLabel(row))
}

function isNegativeNumeric(row: Record<string, unknown>, col: { fieldname: string; fieldtype?: string }): boolean {
  if (col.fieldtype !== 'Currency' && col.fieldtype !== 'Float') return false
  const val = row[col.fieldname]
  return val !== null && val !== undefined && val !== '' && Number(val) < 0
}

function formatColumnTitle(col: { fieldname: string; label: string }): string {
  if (props.activeFy && col.label === props.activeFy.name) {
    return translateFiscalYearName(props.activeFy.name, props.activeFy.year_start_date, props.activeFy.year_end_date)
  }
  return translateReportColumnLabel(col.fieldname, col.label)
}

function formatCell(row: Record<string, unknown>, col: { fieldname: string; fieldtype?: string }): string {
  const val = row[col.fieldname]
  if (val === null || val === undefined || val === '') return '—'
  if (col.fieldtype === 'Currency') return formatSignedRialAsToman(val)
  if (col.fieldtype === 'Percent') return `${toPersianDigits(Number(val).toFixed(1)).replace('.', '٫')}٪`
  if (col.fieldtype === 'Date' && typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return formatJalaliDate(val)
  if (col.fieldname === 'voucher_type') return voucherTypeLabel(String(val))
  if (col.fieldname === 'account' || col.fieldname === 'against' || col.fieldname === 'source_account' || col.fieldname === 'account_label') {
    return translateReportRowLabel(String(val)) || translateAccountName(String(val))
  }
  if (col.fieldname === 'section') return translateReportRowLabel(String(val))
  if (col.fieldname === 'party_type') return translatePartyType(String(val))
  if (col.fieldname === 'cost_center') return translateCostCenterName(String(val))
  if (col.fieldname === 'remarks') return translateRemarks(String(val))
  if (col.fieldtype === 'Float') return toPersianDigits(String(val))
  return String(val).replace(/^'+|'+$/g, '')
}

function formatSummaryValue(kpi: { value: unknown; datatype?: string; currency?: string }): string {
  if (kpi.datatype === 'Currency') return formatSignedRialAsToman(kpi.value)
  return toPersianDigits(String(kpi.value ?? '—'))
}

function exportCsv() {
  if (!result.value || !displayRows.value.length) return
  const localizedCols = displayColumns.value.map(c => ({ ...c, label: formatColumnTitle(c) }))
  const localizedRows = displayRows.value.map(row => {
    const out: Record<string, unknown> = { ...row }
    if (out.account) out.account = translateReportRowLabel(String(out.account))
    if (out.section) out.section = translateReportRowLabel(String(out.section))
    if (out.voucher_type) out.voucher_type = voucherTypeLabel(String(out.voucher_type))
    return out
  })
  const csv = buildSpreadsheetCsv(localizedCols, localizedRows, { unit: exportUnit.value })
  downloadCsvFile(`farzam-${selectedReport.value}-${todayIso()}.csv`, csv)
}

function printReport() {
  window.print()
}
</script>

<template>
  <div class="space-y-4" data-testid="accounting-reports-tab">
    <div class="grid gap-3 md:grid-cols-3 print:hidden">
      <div v-for="group in reportGroups" :key="group.label" class="rounded-fz-panel border border-default bg-default p-3 space-y-2">
        <p class="text-xs font-semibold text-muted">{{ group.label }}</p>
        <div class="space-y-1">
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="flex w-full items-center gap-2.5 rounded-fz-control px-2.5 py-2 text-start transition-colors"
            :class="selectedReport === item.id
              ? 'bg-primary/10 text-primary font-semibold'
              : 'text-default hover:bg-[var(--ui-bg-muted)]'"
            :data-testid="`report-btn-${item.id}`"
            @click="selectedReport = item.id"
          >
            <UIcon :name="item.icon" class="size-4 shrink-0" />
            <div class="min-w-0">
              <p class="truncate text-sm">{{ item.title }}</p>
              <p class="truncate text-[11px] font-normal text-muted">{{ item.subtitle }}</p>
            </div>
          </button>
        </div>
      </div>
    </div>

    <div class="rounded-fz-panel border border-default bg-default p-4 space-y-4 print:border-0 print:p-0 print:bg-white print:text-black">
      <!-- Print-only Official Farzam Header -->
      <div class="hidden print:flex items-start justify-between border-b-2 border-black pb-3 mb-4">
        <div class="space-y-1">
          <FarzamBrandLockup variant="dark" class="h-8" />
          <p class="text-base font-bold text-black">{{ currentReportMeta.title }}</p>
          <p class="text-xs text-black/80">شرکت آتی فرزام ایرانیان · بازه: {{ range.label }}</p>
        </div>
        <div class="text-end text-xs text-black/80 space-y-0.5">
          <p>تاریخ و زمان تهیه: {{ generatedAt }}</p>
          <p>واحد نمایش: تومان (مبنای ثبت: ریال)</p>
        </div>
      </div>

      <div class="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h2 class="text-base font-bold text-highlighted">{{ currentReportMeta.title }}</h2>
          <p class="text-xs text-muted">{{ currentReportMeta.subtitle }} · {{ range.label }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <USelect v-model="exportUnit" :items="[{ value: 'TOMAN', label: 'خروجی تومان' }, { value: 'IRR', label: 'خروجی ریال' }]" class="min-h-10 w-32" :ui="{ content: 'z-60' }" />
          <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-download" class="fz-touch-target" :disabled="!displayRows.length" @click="exportCsv">
            خروجی اکسل
          </UButton>
          <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-printer" class="fz-touch-target" :disabled="!result" @click="printReport">
            چاپ / PDF
          </UButton>
        </div>
      </div>

      <div class="flex flex-wrap items-end gap-2.5 border-b border-default pb-3 print:hidden">
        <FzFiscalYearSelector
          v-model:preset="preset"
          v-model:fiscal-year="selectedFy"
          v-model:custom-from="customFrom"
          v-model:custom-to="customTo"
          :fiscal-years="context.fiscalYears"
          compact
        />
        <UFormField v-if="isComparative" label="مقایسه دوره" class="w-32">
          <USelect v-model="periodicity" :items="periodicityItems" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
        </UFormField>
        <UFormField v-if="selectedReport === 'gross_profit'" label="گروه‌بندی" class="w-44">
          <USelect v-model="gpGroupBy" :items="gpGroupItems" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
        </UFormField>
        <UFormField v-if="['general_ledger', 'journal_register', 'expense_report'].includes(selectedReport)" label="حساب" class="min-w-44">
          <USelectMenu v-model="accountFilter" :items="accountItems" value-key="value" label-key="label" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
        </UFormField>
        <UFormField v-if="costCenterItems.length > 1 && ['pnl', 'balance_sheet', 'trial_balance', 'general_ledger'].includes(selectedReport)" label="مرکز هزینه" class="w-40">
          <USelect v-model="costCenterFilter" :items="costCenterItems" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
        </UFormField>
      </div>

      <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />

      <div v-if="displaySummary.length" class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div
          v-for="(kpi, idx) in displaySummary"
          :key="idx"
          class="rounded-fz-control border border-default bg-[var(--ui-bg-muted)] p-3.5 print:border-black/30 print:bg-white"
        >
          <p class="text-xs text-muted print:text-black/70">{{ translateReportSummaryLabel(kpi.label) }}</p>
          <p
            class="mt-1.5 text-base font-bold tabular-nums"
            :class="kpi.datatype === 'Currency' && Number(kpi.value) < 0 ? 'text-error' : 'text-highlighted'"
          >
            <bdi dir="ltr">{{ formatSummaryValue(kpi) }}</bdi>
          </p>
        </div>
      </div>

      <div v-if="loading" class="py-10 text-center text-sm text-muted">در حال دریافت گزارش از سامانه…</div>
      <div v-else-if="!displayRows.length" class="py-10 text-center text-sm text-muted">
        برای این بازه و فیلتر داده‌ای ثبت نشده است.
      </div>
      <div v-else class="overflow-x-auto rounded-fz-control border border-default print:border-black/30">
        <table class="w-full min-w-[32rem] text-sm" data-testid="accounting-report-table">
          <thead>
            <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted print:bg-black/5 print:text-black">
              <th
                v-for="col in displayColumns"
                :key="col.fieldname"
                class="whitespace-nowrap px-3.5 py-2.5 font-semibold"
                :class="['Currency', 'Float', 'Percent'].includes(col.fieldtype || '') ? 'text-end' : 'text-start'"
              >
                {{ formatColumnTitle(col) }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default/80 print:divide-black/15">
            <tr
              v-for="(row, rIdx) in displayRows"
              :key="rIdx"
              :class="[
                isSectionRow(row) ? 'bg-[var(--ui-bg-muted)]/75 font-bold text-highlighted print:bg-black/5' :
                isTotalRow(row) ? 'bg-primary/5 font-bold text-highlighted border-t border-default print:bg-black/5' :
                'hover:bg-[var(--ui-bg-muted)]/50'
              ]"
            >
              <td
                v-for="col in displayColumns"
                :key="col.fieldname"
                class="px-3.5 py-2.5"
                :class="[
                  ['Currency', 'Float', 'Percent'].includes(col.fieldtype || '') ? 'text-end tabular-nums whitespace-nowrap' : 'text-start',
                  isNegativeNumeric(row, col) ? 'text-error' : '',
                  row.is_group || isSectionRow(row) || isTotalRow(row) ? 'font-semibold text-highlighted' : 'text-default'
                ]"
                :style="['account', 'section'].includes(col.fieldname) && Number(row.indent ?? 0) > 0
                  ? { paddingInlineStart: `${Number(row.indent) * 1.25 + 0.875}rem` }
                  : undefined"
              >
                <RouterLink
                  v-if="col.fieldname === 'voucher_no' && row.voucher_no && getVoucherSourceRoute(String(row.voucher_type || ''), String(row.voucher_no))"
                  :to="getVoucherSourceRoute(String(row.voucher_type || ''), String(row.voucher_no))!"
                  class="font-medium text-primary hover:underline print:text-black print:no-underline"
                >
                  <bdi dir="ltr">{{ row.voucher_no }}</bdi>
                </RouterLink>
                <span v-else-if="isSectionRow(row) && col.fieldtype === 'Currency'" class="text-xs text-muted"> </span>
                <bdi v-else-if="['Currency', 'Float', 'Percent'].includes(col.fieldtype || '')" dir="ltr">{{ formatCell(row, col) }}</bdi>
                <span v-else>{{ formatCell(row, col) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="text-[11px] text-muted print:hidden">
        تمامی ارقام مستقیماً از موتور حسابداری ERPNext دریافت می‌شوند (مبنای ثبت: ریال، واحد نمایش: تومان).
      </p>
    </div>
  </div>
</template>
