<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'
import { useFarzamShell } from '../composables/useFarzamShell'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzDateInput from '../components/farzam/FzDateInput.vue'
import FzTrendChart, { type TrendSeriesConfig } from '../components/charts/FzTrendChart.vue'
import FzBreakdownBars from '../components/charts/FzBreakdownBars.vue'
import {
  DASHBOARD_PERIOD_ITEMS,
  fetchManagementDashboard,
  formatAccountingAmount,
  formatSignedRialAsToman,
  type DashboardPeriodPreset,
  type DashboardSnapshot
} from '../services/dashboardService'
import { todayIso } from '../services/itemService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

const router = useRouter()
const auth = useAuth()
const { modules, permissionsPending } = useFarzamShell()

const preset = ref<DashboardPeriodPreset>('current_fy')
const customFrom = ref(todayIso().slice(0, 8) + '01')
const customTo = ref(todayIso())
const comparePrevious = ref(true)

const snapshot = ref<DashboardSnapshot | null>(null)
const loading = ref(true)
const loadError = ref('')
let requestSeq = 0

const hasManagementAccess = computed(() => {
  const p = snapshot.value?.permissions
  if (!p) return false
  return p.canAccounting || p.canSales || p.canTreasury || p.canInventory || p.canPurchase
})

const financialTrendSeries: TrendSeriesConfig[] = [
  { key: 'salesRial', label: 'فروش / درآمد', colorClass: 'bg-emerald-500', hex: '#10b981' },
  { key: 'grossProfitRial', label: 'سود ناخالص', colorClass: 'bg-sky-500', hex: '#0ea5e9' },
  { key: 'netProfitRial', label: 'سود خالص', colorClass: 'bg-amber-500', hex: '#f59e0b' }
]

const topKpis = computed(() => {
  const s = snapshot.value
  if (!s) return []
  const c = s.meta.currency
  const refRange = s.meta.range
  return [
    {
      id: 'net-sales',
      title: 'فروش خالص',
      value: s.kpis.netSalesRial !== null ? formatAccountingAmount(s.kpis.netSalesRial, c) : null,
      sub: refRange.label,
      delta: s.kpis.netSalesDelta,
      tone: 'text-highlighted',
      to: { name: 'reports', query: { report: 'sales-register', from: refRange.fromDate, to: refRange.toDate } }
    },
    {
      id: 'gross-profit',
      title: 'سود ناخالص',
      value: s.kpis.grossProfitRial !== null ? formatSignedRialAsToman(s.kpis.grossProfitRial) : null,
      sub: 'درآمد منهای بهای تمام‌شده واقعی',
      delta: s.kpis.grossProfitDelta,
      tone: 'text-success',
      to: { name: 'reports', query: { report: 'profit-loss', from: refRange.fromDate, to: refRange.toDate } }
    },
    {
      id: 'net-profit',
      title: 'سود خالص',
      value: s.kpis.netProfitRial !== null ? formatSignedRialAsToman(s.kpis.netProfitRial) : null,
      sub: 'از صورت سود و زیان رسمی',
      delta: s.kpis.netProfitDelta,
      tone: 'text-highlighted',
      to: { name: 'reports', query: { report: 'profit-loss', from: refRange.fromDate, to: refRange.toDate } }
    },
    {
      id: 'cash-bank',
      title: 'موجودی نقد و بانک',
      value: s.kpis.cashAndBankRial !== null ? formatSignedRialAsToman(s.kpis.cashAndBankRial) : null,
      sub: `مانده دفتری سیستم تا ${formatJalaliDate(refRange.asOfDate)}`,
      delta: null,
      tone: 'text-primary',
      to: { name: 'reports', query: { report: 'bank-cash-ledger', from: refRange.fromDate, to: refRange.toDate } }
    }
  ]
})

const secondaryKpis = computed(() => {
  const s = snapshot.value
  if (!s) return []
  const c = s.meta.currency
  const refRange = s.meta.range
  return [
    {
      id: 'ar',
      title: 'مطالبات مشتریان',
      value: s.kpis.receivablesRial !== null ? formatAccountingAmount(s.kpis.receivablesRial, c) : null,
      sub: `مانده تا ${formatJalaliDate(refRange.asOfDate)}`,
      to: { name: 'reports', query: { report: 'ar-summary' } }
    },
    {
      id: 'ap',
      title: 'بدهی به تأمین‌کنندگان',
      value: s.kpis.payablesRial !== null ? formatAccountingAmount(s.kpis.payablesRial, c) : null,
      sub: `مانده تا ${formatJalaliDate(refRange.asOfDate)}`,
      to: { name: 'reports', query: { report: 'ap-summary' } }
    },
    {
      id: 'inv-val',
      title: 'ارزش موجودی انبار',
      value: s.kpis.inventoryValueRial !== null ? formatAccountingAmount(s.kpis.inventoryValueRial, c) : null,
      sub: `ارزش‌گذاری تا ${formatJalaliDate(refRange.asOfDate)}`,
      to: { name: 'reports', query: { report: 'stock-balance', from: refRange.fromDate, to: refRange.toDate } }
    },
    {
      id: 'opex',
      title: 'هزینه‌های عملیاتی',
      value: s.kpis.operatingExpensesRial !== null ? formatAccountingAmount(s.kpis.operatingExpensesRial, c) : null,
      sub: refRange.label,
      to: { name: 'reports', query: { report: 'expense-report', from: refRange.fromDate, to: refRange.toDate } }
    }
  ]
})

const quickReports = [
  { id: 'profit-loss', label: 'سود و زیان', icon: 'i-lucide-scale' },
  { id: 'sales-register', label: 'گزارش فروش', icon: 'i-lucide-receipt' },
  { id: 'stock-balance', label: 'موجودی انبار', icon: 'i-lucide-boxes' },
  { id: 'ar-summary', label: 'مطالبات مشتریان', icon: 'i-lucide-arrow-down-left' },
  { id: 'cash-flow', label: 'جریان نقدی', icon: 'i-lucide-waves' },
  { id: 'payroll-cost', label: 'هزینه حقوق', icon: 'i-lucide-banknote' }
]

async function loadDashboard() {
  const seq = ++requestSeq
  loading.value = true
  loadError.value = ''
  try {
    const res = await fetchManagementDashboard({
      preset: preset.value,
      customFrom: preset.value === 'custom' ? customFrom.value : undefined,
      customTo: preset.value === 'custom' ? customTo.value : undefined,
      comparePrevious: comparePrevious.value
    })
    if (seq === requestSeq) snapshot.value = res
  } catch {
    if (seq === requestSeq) loadError.value = 'دریافت اطلاعات داشبورد انجام نشد. لطفاً دوباره تلاش کنید.'
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch([preset, comparePrevious], () => {
  if (preset.value !== 'custom') void loadDashboard()
})

onMounted(() => {
  void loadDashboard()
})

async function handleVerify() {
  await auth.verifySession()
}

async function handleLogout() {
  const ok = await auth.logout()
  if (ok) {
    await router.replace({ path: '/login', query: { reason: 'logged_out' } })
  }
}
</script>

<template>
  <div class="min-w-0 space-y-5" data-testid="workspace-page">
    <!-- Header + Shared Period Selector -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="h-6 w-1 rounded-full bg-primary" aria-hidden="true" />
          <h2 class="text-xl font-bold text-highlighted sm:text-2xl">
            {{ hasManagementAccess ? 'داشبورد مدیریتی' : 'خوش آمدید' }}
          </h2>
        </div>
        <p class="mt-1 text-xs text-muted">
          <template v-if="snapshot?.meta.range">
            {{ snapshot.meta.range.label }}
            <span class="hidden sm:inline"> · بروزرسانی {{ toPersianDigits(snapshot.meta.fetchMs) }} میلی‌ثانیه</span>
          </template>
          <template v-else>خلاصه وضعیت کسب‌وکار آتی فرزام ایرانیان</template>
        </p>
      </div>

      <div v-if="hasManagementAccess" class="flex flex-wrap items-center gap-2">
        <UButton :to="{ name: 'reports' }" color="primary" size="sm" icon="i-lucide-bar-chart-3" class="fz-touch-target">
          مرکز گزارش‌ها
        </UButton>
        <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-refresh-cw" :loading="loading" class="fz-touch-target" @click="loadDashboard">
          بروزرسانی
        </UButton>
      </div>
    </div>

    <UAlert
      v-if="auth.authError.value"
      color="error"
      variant="subtle"
      icon="i-lucide-alert-circle"
      title="خطا در بررسی یا خروج از نشست"
      :description="auth.authError.value"
    />

    <UAlert v-if="loadError" color="error" variant="subtle" :description="loadError" />

    <!-- Management Dashboard View -->
    <template v-if="hasManagementAccess && snapshot">
      <!-- Period Filter Bar -->
      <div class="flex flex-wrap items-end gap-2.5 rounded-fz-panel border border-default bg-default p-3.5" data-testid="dashboard-period-bar">
        <UFormField label="بازه زمانی" class="min-w-44 flex-1 sm:max-w-xs">
          <USelect v-model="preset" :items="DASHBOARD_PERIOD_ITEMS" class="min-h-10 w-full" />
        </UFormField>
        <template v-if="preset === 'custom'">
          <UFormField label="از تاریخ" class="min-w-36">
            <FzDateInput v-model="customFrom" />
          </UFormField>
          <UFormField label="تا تاریخ" class="min-w-36">
            <FzDateInput v-model="customTo" />
          </UFormField>
          <UButton color="neutral" variant="outline" size="sm" class="min-h-10" @click="loadDashboard">اعمال بازه</UButton>
        </template>
        <div class="ms-auto flex items-center gap-2 pb-1.5">
          <USwitch v-model="comparePrevious" label="مقایسه با دوره قبل" />
        </div>
      </div>

      <UAlert v-if="snapshot.meta.range.unavailableReason" color="warning" variant="subtle" :description="snapshot.meta.range.unavailableReason" />
      <UAlert v-for="w in snapshot.meta.partialWarnings" :key="w" color="warning" variant="subtle" :description="w" />

      <!-- Top 4 Executive KPIs -->
      <section aria-label="شاخص‌های کلیدی" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="dashboard-top-kpis">
        <RouterLink
          v-for="kpi in topKpis"
          :key="kpi.id"
          :to="kpi.to"
          class="group rounded-fz-panel border border-default bg-default p-4 transition-colors hover:border-primary/50"
        >
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs text-muted">{{ kpi.title }}</p>
            <UIcon name="i-lucide-chevron-left" class="size-3.5 text-muted opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
          </div>
          <p class="mt-2 text-lg font-bold tabular-nums sm:text-xl" :class="kpi.tone">
            {{ kpi.value ?? 'در دسترس نیست' }}
          </p>
          <div class="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted">
            <span class="truncate">{{ kpi.sub }}</span>
            <UBadge
              v-if="kpi.delta"
              :color="kpi.delta.pct === null ? 'neutral' : kpi.delta.direction === 'up' ? 'success' : kpi.delta.direction === 'down' ? 'error' : 'neutral'"
              variant="subtle"
              size="xs"
            >
              {{ kpi.delta.label }}
            </UBadge>
          </div>
        </RouterLink>
      </section>

      <!-- Secondary 4 Operational KPIs -->
      <section aria-label="شاخص‌های عملیاتی" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <RouterLink
          v-for="kpi in secondaryKpis"
          :key="kpi.id"
          :to="kpi.to"
          class="rounded-fz-panel border border-default bg-default px-4 py-3 transition-colors hover:border-primary/40"
        >
          <p class="text-xs text-muted">{{ kpi.title }}</p>
          <p class="mt-1 text-base font-bold tabular-nums text-highlighted">{{ kpi.value ?? '—' }}</p>
          <p class="mt-0.5 truncate text-[11px] text-muted">{{ kpi.sub }}</p>
        </RouterLink>
      </section>

      <!-- Row: Financial & Sales Trend + Revenue by Real Item Groups -->
      <div class="grid gap-4 xl:grid-cols-3">
        <section class="rounded-fz-panel border border-default bg-default p-4 xl:col-span-2">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-highlighted">روند فروش و سود</h3>
            <UButton :to="{ name: 'reports', query: { report: 'profit-loss' } }" color="neutral" variant="ghost" size="xs">جزئیات</UButton>
          </div>
          <FzTrendChart :points="snapshot.trend" :series="financialTrendSeries" :currency="snapshot.meta.currency" />
        </section>

        <section class="rounded-fz-panel border border-default bg-default p-4">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-highlighted">ترکیب درآمد (گروه واقعی کالا/خدمت)</h3>
            <UButton :to="{ name: 'reports', query: { report: 'gross-profit' } }" color="neutral" variant="ghost" size="xs">جزئیات</UButton>
          </div>
          <FzBreakdownBars :items="snapshot.revenueByGroup" variant="donut" :currency="snapshot.meta.currency" empty-text="درآمد ثبت‌شده‌ای در این بازه وجود ندارد." />
        </section>
      </div>

      <!-- Row: Attention Panel + Expenses Breakdown -->
      <div class="grid gap-4 lg:grid-cols-2">
        <section class="rounded-fz-panel border border-default bg-default p-4" data-testid="dashboard-attention">
          <h3 class="mb-3 flex items-center gap-2 text-sm font-bold text-highlighted">
            <UIcon name="i-lucide-bell-ring" class="size-4 text-warning" aria-hidden="true" />
            نیازمند توجه
          </h3>
          <ul v-if="snapshot.attention.length" class="divide-y divide-default">
            <li v-for="item in snapshot.attention" :key="item.id">
              <RouterLink :to="item.to" class="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-primary">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-highlighted">{{ item.title }}</p>
                  <p class="text-xs text-muted">{{ item.detail }}</p>
                </div>
                <UBadge :color="item.severity === 'error' ? 'error' : item.severity === 'warning' ? 'warning' : 'info'" variant="subtle" size="xs">
                  {{ toPersianDigits(item.count) }}
                </UBadge>
              </RouterLink>
            </li>
          </ul>
          <p v-else class="rounded-fz-control bg-[var(--ui-bg-muted)]/40 p-4 text-center text-xs text-muted">
            مورد فوری یا هشدار فعالی بر اساس داده‌های واقعی وجود ندارد.
          </p>
        </section>

        <section class="rounded-fz-panel border border-default bg-default p-4">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-highlighted">ترکیب هزینه‌های عملیاتی</h3>
            <UButton :to="{ name: 'reports', query: { report: 'expense-report' } }" color="neutral" variant="ghost" size="xs">جزئیات</UButton>
          </div>
          <FzBreakdownBars :items="snapshot.expensesByAccount" variant="donut" :currency="snapshot.meta.currency" empty-text="هزینه عملیاتی ثبت‌شده‌ای در این بازه وجود ندارد." />
        </section>
      </div>

      <!-- Row: Treasury & Liquidity -->
      <section v-if="snapshot.treasury" class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-highlighted">وضعیت نقدینگی و خزانه‌داری</h3>
            <p class="text-[11px] text-muted">مانده‌ها بر اساس مانده دفتری سیستم تا {{ formatJalaliDate(snapshot.meta.range.asOfDate) }} است (نه موجودی آنلاین بانک). انتقال داخلی از گردش حذف شده است.</p>
          </div>
          <UButton :to="{ name: 'treasury' }" color="neutral" variant="ghost" size="xs">ورود به خزانه‌داری</UButton>
        </div>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3">
            <p class="text-muted">مجموع دریافت‌ها</p>
            <p class="mt-1 text-sm font-bold tabular-nums text-success">{{ formatAccountingAmount(snapshot.treasury.receiptsRial, snapshot.meta.currency) }}</p>
          </div>
          <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3">
            <p class="text-muted">مجموع پرداخت‌ها</p>
            <p class="mt-1 text-sm font-bold tabular-nums text-error">{{ formatAccountingAmount(snapshot.treasury.paymentsRial, snapshot.meta.currency) }}</p>
          </div>
          <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3">
            <p class="text-muted">مطالبات سررسیدگذشته</p>
            <p class="mt-1 text-sm font-bold tabular-nums text-warning">{{ formatAccountingAmount(snapshot.treasury.overdueReceivablesRial, snapshot.meta.currency) }}</p>
          </div>
          <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3">
            <p class="text-muted">بدهی سررسیدگذشته</p>
            <p class="mt-1 text-sm font-bold tabular-nums text-warning">{{ formatAccountingAmount(snapshot.treasury.overduePayablesRial, snapshot.meta.currency) }}</p>
          </div>
        </div>

        <div v-if="snapshot.treasury.accounts.length" class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="acc in snapshot.treasury.accounts" :key="acc.account" class="flex items-center justify-between gap-2 rounded-fz-control border border-default px-3 py-2 text-xs">
            <div class="flex min-w-0 items-center gap-2">
              <FzBankLogo v-if="acc.bankName" :bank-name="acc.bankName" size="xs" />
              <UIcon v-else :name="acc.accountType === 'Bank' ? 'i-lucide-landmark' : 'i-lucide-wallet'" class="size-4 shrink-0 text-muted" aria-hidden="true" />
              <span class="truncate font-medium text-highlighted">{{ acc.label }}</span>
            </div>
            <strong class="shrink-0 tabular-nums text-highlighted">{{ formatSignedRialAsToman(acc.balanceRial) }}</strong>
          </div>
        </div>
      </section>

      <!-- Operational Grid: Sales, Purchasing, Inventory, Contracts, HR -->
      <div class="grid gap-4 lg:grid-cols-2">
        <!-- Sales Summary -->
        <section v-if="snapshot.sales" class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-highlighted">تحلیل فروش</h3>
            <UButton :to="{ name: 'sales' }" color="neutral" variant="ghost" size="xs">مشاهده فروش‌ها</UButton>
          </div>
          <dl class="grid grid-cols-3 gap-2 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">فاکتورها</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ toPersianDigits(snapshot.sales.invoiceCount) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">میانگین فاکتور</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ formatAccountingAmount(snapshot.sales.avgInvoiceRial, snapshot.meta.currency) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">برگشت از فروش</dt>
              <dd class="mt-1 font-bold tabular-nums text-error">{{ formatAccountingAmount(snapshot.sales.returnsRial, snapshot.meta.currency) }}</dd>
            </div>
          </dl>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <p class="mb-2 text-xs font-semibold text-muted">مشتریان برتر</p>
              <FzBreakdownBars :items="snapshot.sales.topCustomers.slice(0, 4)" :currency="snapshot.meta.currency" bar-color="#0ea5e9" empty-text="ثبت نشده" />
            </div>
            <div>
              <p class="mb-2 text-xs font-semibold text-muted">کالاها و خدمات پرفروش</p>
              <FzBreakdownBars :items="snapshot.sales.topItems.slice(0, 4)" :currency="snapshot.meta.currency" bar-color="#10b981" empty-text="ثبت نشده" />
            </div>
          </div>
        </section>

        <!-- Purchasing Summary -->
        <section v-if="snapshot.purchasing" class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-highlighted">وضعیت خرید</h3>
            <UButton :to="{ name: 'purchasing' }" color="neutral" variant="ghost" size="xs">مشاهده خریدها</UButton>
          </div>
          <dl class="grid grid-cols-3 gap-2 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">جمع خرید خالص</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ formatAccountingAmount(snapshot.purchasing.netPurchaseRial, snapshot.meta.currency) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">تعداد فاکتور</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ toPersianDigits(snapshot.purchasing.invoiceCount) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">برگشت از خرید</dt>
              <dd class="mt-1 font-bold tabular-nums text-warning">{{ formatAccountingAmount(snapshot.purchasing.returnsRial, snapshot.meta.currency) }}</dd>
            </div>
          </dl>
          <div>
            <p class="mb-2 text-xs font-semibold text-muted">تأمین‌کنندگان برتر</p>
            <FzBreakdownBars :items="snapshot.purchasing.topSuppliers" :currency="snapshot.meta.currency" bar-color="#64748b" empty-text="خریدی در این بازه ثبت نشده است." />
          </div>
        </section>

        <!-- Inventory Summary -->
        <section v-if="snapshot.inventory" class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-highlighted">وضعیت انبار و موجودی</h3>
            <UButton :to="{ name: 'inventory' }" color="neutral" variant="ghost" size="xs">مدیریت انبار</UButton>
          </div>
          <dl class="grid grid-cols-3 gap-2 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">اقلام ناموجود</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ toPersianDigits(snapshot.inventory.outOfStockCount) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">کمبود موجودی</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ snapshot.inventory.hasReorderRules ? toPersianDigits(snapshot.inventory.lowStockCount) : 'آستانه تعریف نشده' }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
              <dt class="text-muted">سریال فعال</dt>
              <dd class="mt-1 font-bold tabular-nums">{{ toPersianDigits(snapshot.inventory.activeSerialCount) }}</dd>
            </div>
          </dl>
          <FzBreakdownBars :items="snapshot.inventory.warehouses" :currency="snapshot.meta.currency" bar-color="#0f766e" empty-text="موجودی انباری ثبت نشده است." />
        </section>

        <!-- Contracts + HR Cards -->
        <div class="space-y-4">
          <section v-if="snapshot.contracts" class="rounded-fz-panel border border-default bg-default p-4 space-y-2.5">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-highlighted">قراردادها</h3>
              <UButton :to="{ name: 'contracts' }" color="neutral" variant="ghost" size="xs">مشاهده قراردادها</UButton>
            </div>
            <dl class="grid grid-cols-3 gap-2 text-xs">
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">فعال</dt>
                <dd class="mt-1 font-bold tabular-nums text-success">{{ toPersianDigits(snapshot.contracts.activeCount) }}</dd>
              </div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">نزدیک پایان</dt>
                <dd class="mt-1 font-bold tabular-nums text-warning">{{ toPersianDigits(snapshot.contracts.expiringSoonCount) }}</dd>
              </div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">منقضی‌شده</dt>
                <dd class="mt-1 font-bold tabular-nums">{{ toPersianDigits(snapshot.contracts.expiredCount) }}</dd>
              </div>
            </dl>
            <p class="text-[11px] text-muted">ارزش قراردادها بدون سند مالی معتبر به‌عنوان درآمد قطعی محاسبه نمی‌شود.</p>
          </section>

          <section v-if="snapshot.hr" class="rounded-fz-panel border border-default bg-default p-4 space-y-2.5">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-bold text-highlighted">پرسنل و حقوق</h3>
              <UButton :to="{ name: 'hr' }" color="neutral" variant="ghost" size="xs">ورود به پرسنل</UButton>
            </div>
            <dl class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">کارکنان فعال</dt>
                <dd class="mt-1 font-bold tabular-nums">{{ toPersianDigits(snapshot.hr.activeEmployees) }}</dd>
              </div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">هزینه حقوق</dt>
                <dd class="mt-1 font-bold tabular-nums">{{ formatAccountingAmount(snapshot.hr.monthlyPayrollCostRial, snapshot.meta.currency) }}</dd>
              </div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">پرداخت‌نشده</dt>
                <dd class="mt-1 font-bold tabular-nums text-warning">{{ formatAccountingAmount(snapshot.hr.unpaidPayrollRial, snapshot.meta.currency) }}</dd>
              </div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5">
                <dt class="text-muted">مساعده باز</dt>
                <dd class="mt-1 font-bold tabular-nums">{{ formatAccountingAmount(snapshot.hr.openAdvancesRial, snapshot.meta.currency) }}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      <!-- Quick Access to Reports -->
      <section class="rounded-fz-panel border border-default bg-default p-4">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-bold text-highlighted">دسترسی سریع به گزارش‌ها</h3>
          <UButton :to="{ name: 'reports' }" color="neutral" variant="ghost" size="xs">همه گزارش‌ها</UButton>
        </div>
        <div class="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <RouterLink
            v-for="qr in quickReports"
            :key="qr.id"
            :to="{ name: 'reports', query: { report: qr.id, from: snapshot.meta.range.fromDate, to: snapshot.meta.range.toDate } }"
            class="flex items-center gap-2 rounded-fz-control border border-default px-3 py-2.5 text-xs font-medium text-highlighted transition-colors hover:border-primary/50 hover:text-primary"
          >
            <UIcon :name="qr.icon" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            <span class="truncate">{{ qr.label }}</span>
          </RouterLink>
        </div>
      </section>
    </template>

    <!-- Non-manager / Restricted User Quick Access View -->
    <section v-else-if="!loading" aria-labelledby="workspace-modules" class="fz-reveal">
      <h3 id="workspace-modules" class="mb-3 text-lg font-semibold text-highlighted">دسترسی سریع</h3>
      <p v-if="permissionsPending" role="status" class="text-sm text-muted">در حال بررسی دسترسی ماژول‌ها…</p>
      <ul v-else-if="modules.length" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="item in modules" :key="item.id">
          <UButton :to="item.to" color="neutral" variant="outline" class="h-full w-full justify-start gap-3 bg-default px-4 py-3 text-start">
            <UIcon :name="item.icon" aria-hidden="true" class="size-5 shrink-0" />
            <span class="min-w-0">
              <span class="block font-semibold text-highlighted">{{ item.label }}</span>
              <span class="block text-xs text-muted">{{ item.description }}</span>
            </span>
            <UIcon name="i-lucide-chevron-left" aria-hidden="true" class="ms-auto size-4 shrink-0" />
          </UButton>
        </li>
      </ul>
      <p v-else class="text-sm text-muted">ماژولی در دسترس نیست.</p>
    </section>

    <div v-else class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div v-for="n in 4" :key="n" class="h-28 animate-pulse rounded-fz-panel border border-default bg-default/60" />
    </div>

    <!-- Collapsible Connection Details (kept for session control & Foundation regression) -->
    <details class="max-w-2xl rounded-fz-control border border-default bg-default" data-testid="connection-details">
      <summary class="fz-touch-target flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-medium text-highlighted">
        جزئیات اتصال
        <UIcon name="i-lucide-chevron-down" class="fz-disclosure-icon size-4" aria-hidden="true" />
      </summary>
      <div class="fz-disclosure-body space-y-3 border-t border-default p-4">
        <dl class="space-y-2 text-sm">
          <div class="flex flex-wrap items-center gap-2">
            <dt class="text-muted">اتصال</dt>
            <dd><UBadge :color="auth.backendReachable.value === true ? 'success' : 'neutral'" variant="subtle">{{ auth.backendConnectionLabel.value }}</UBadge></dd>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <dt class="text-muted">نشست کاربری</dt>
            <dd>{{ auth.user.value ? 'فعال' : 'نامشخص' }}</dd>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <dt class="text-muted">محافظت <bdi dir="ltr">CSRF</bdi></dt>
            <dd><UBadge :color="auth.csrfReady.value ? 'success' : 'warning'" variant="subtle">{{ auth.csrfReady.value ? 'فعال (در حافظه فرار)' : 'دریافت در اولین عملیات نوشتنی' }}</UBadge></dd>
          </div>
        </dl>
        <div class="flex flex-wrap items-center gap-2">
          <UButton data-testid="verify-session-btn" class="fz-touch-target" color="primary" size="sm" icon="i-lucide-refresh-cw" :loading="auth.checking.value" @click="handleVerify">بررسی مجدد نشست</UButton>
          <UButton data-testid="logout-btn" class="fz-touch-target" color="neutral" variant="outline" size="sm" icon="i-lucide-log-out" :loading="auth.submitting.value" @click="handleLogout">خروج از حساب کاربری</UButton>
        </div>
      </div>
    </details>
  </div>
</template>
