<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzDateInput from '../components/farzam/FzDateInput.vue'
import {
  REPORT_CATEGORIES,
  downloadExcelReport,
  getPermittedReports,
  runCatalogReport,
  type ReportCategoryId,
  type ReportColumn,
  type ReportDefinition,
  type ReportRunResult
} from '../services/reportsService'
import { formatAccountingAmount } from '../services/accountingService'
import { todayIso } from '../services/itemService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

const route = useRoute()
const router = useRouter()

const permittedReports = ref<ReportDefinition[]>([])
const selectedCategory = ref<'all' | ReportCategoryId>('all')
const catalogSearch = ref('')

const activeReportId = ref<string>(String(route.query.report ?? ''))
const fromDate = ref<string>(String(route.query.from ?? `${todayIso().slice(0, 4)}-03-21`))
const toDate = ref<string>(String(route.query.to ?? todayIso()))
const groupBy = ref<string>('Invoice')
const tableSearch = ref('')
const sortKey = ref<string>('')
const sortDir = ref<'asc' | 'desc'>('asc')
const page = ref(1)
const PAGE_SIZE = 25

const loadingCatalog = ref(true)
const running = ref(false)
const pdfBusy = ref(false)
const errorText = ref('')
const result = ref<ReportRunResult | null>(null)

const filteredCatalog = computed(() => {
  const q = catalogSearch.value.trim().toLowerCase()
  return permittedReports.value.filter(r => {
    if (selectedCategory.value !== 'all' && r.category !== selectedCategory.value) return false
    if (!q) return true
    return r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
  })
})

const availableCategories = computed(() => {
  const used = new Set(permittedReports.value.map(r => r.category))
  return REPORT_CATEGORIES.filter(c => used.has(c.id))
})

const activeReport = computed(() =>
  permittedReports.value.find(r => r.id === activeReportId.value) ?? null
)

const filteredRows = computed(() => {
  if (!result.value) return []
  const q = tableSearch.value.trim().toLowerCase()
  let rows = result.value.rows
  if (q) {
    rows = rows.filter(r => Object.values(r).some(v => String(v ?? '').toLowerCase().includes(q)))
  }
  if (sortKey.value) {
    const key = sortKey.value
    const dir = sortDir.value === 'asc' ? 1 : -1
    rows = [...rows].sort((a, b) => {
      const av = a[key]
      const bv = b[key]
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
      return String(av ?? '').localeCompare(String(bv ?? ''), 'fa') * dir
    })
  }
  return rows
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / PAGE_SIZE)))
const pagedRows = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE
  return filteredRows.value.slice(start, start + PAGE_SIZE)
})

function toggleSort(col: ReportColumn) {
  if (sortKey.value === col.key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = col.key
    sortDir.value = 'asc'
  }
}

function formatCell(col: ReportColumn, val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === '') return '—'
  if (col.type === 'currency') return formatAccountingAmount(String(val), 'IRR')
  if (col.type === 'date') return formatJalaliDate(String(val))
  if (col.type === 'percent') return `${toPersianDigits(String(val).replace('.', '٫'))}٪`
  if (col.type === 'number') return toPersianDigits(String(val))
  return String(val)
}

async function openReport(id: string) {
  activeReportId.value = id
  const rep = permittedReports.value.find(r => r.id === id)
  if (rep?.filters.groupBy?.length) {
    groupBy.value = rep.filters.groupBy[0]!.value
  }
  page.value = 1
  tableSearch.value = ''
  sortKey.value = ''
  await router.replace({ query: { report: id, from: fromDate.value, to: toDate.value } })
  await executeReport()
}

async function backToCatalog() {
  activeReportId.value = ''
  result.value = null
  errorText.value = ''
  await router.replace({ query: {} })
}

async function executeReport() {
  if (!activeReportId.value) return
  running.value = true
  errorText.value = ''
  page.value = 1
  try {
    result.value = await runCatalogReport(activeReportId.value, {
      fromDate: fromDate.value,
      toDate: toDate.value,
      asOfDate: toDate.value,
      groupBy: groupBy.value
    })
  } catch {
    errorText.value = 'اجرای گزارش انجام نشد. دسترسی یا ارتباط با سرور را بررسی کنید.'
  } finally {
    running.value = false
  }
}

function exportExcel() {
  if (!result.value) return
  downloadExcelReport(result.value, 'toman')
}

async function exportPdf() {
  if (!result.value) return
  pdfBusy.value = true
  errorText.value = ''
  try {
    const resp = await fetch('/__farzam_report_pdf', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportId: result.value.report.id,
        title: result.value.report.title,
        description: result.value.report.description,
        fromDate: result.value.fromDate,
        toDate: result.value.toDate,
        currencyUnit: 'toman',
        columns: result.value.columns,
        rows: filteredRows.value,
        summary: result.value.summary,
        notes: result.value.notes
      })
    })
    if (!resp.ok) {
      const err = await resp.json().catch(() => null)
      errorText.value = err?.error || 'تولید فایل PDF گزارش انجام نشد.'
      return
    }
    const blob = await resp.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Farzam-Report-${result.value.report.id}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } catch {
    errorText.value = 'خطا در دریافت PDF گزارش.'
  } finally {
    pdfBusy.value = false
  }
}

function printPage() {
  window.print()
}

watch(() => route.query.report, (val) => {
  const next = String(val ?? '')
  if (next && next !== activeReportId.value && permittedReports.value.some(r => r.id === next)) {
    activeReportId.value = next
    void executeReport()
  } else if (!next && activeReportId.value) {
    activeReportId.value = ''
    result.value = null
  }
})

onMounted(async () => {
  loadingCatalog.value = true
  try {
    permittedReports.value = await getPermittedReports()
    if (activeReportId.value && permittedReports.value.some(r => r.id === activeReportId.value)) {
      await executeReport()
    }
  } finally {
    loadingCatalog.value = false
  }
})
</script>

<template>
  <section class="min-w-0 space-y-4" data-testid="reports-page">
    <!-- Header -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="h-6 w-1 rounded-full bg-primary" aria-hidden="true" />
          <h1 class="text-xl font-bold text-highlighted sm:text-2xl">
            {{ activeReport ? activeReport.title : 'مرکز گزارش‌ها' }}
          </h1>
        </div>
        <p class="mt-1 text-xs text-muted">
          {{ activeReport ? activeReport.description : 'دسترسی یکپارچه به تمام گزارش‌های معتبر فروش، خرید، انبار، مالی، خزانه‌داری، پرسنل و قراردادها' }}
        </p>
      </div>
      <div v-if="activeReport" class="flex flex-wrap items-center gap-2 print:hidden">
        <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-chevron-right" class="fz-touch-target" @click="backToCatalog">فهرست گزارش‌ها</UButton>
      </div>
    </div>

    <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />

    <!-- Report Viewer -->
    <template v-if="activeReport">
      <div class="flex flex-wrap items-end gap-2.5 rounded-fz-panel border border-default bg-default p-3.5 print:hidden">
        <template v-if="activeReport.filters.dateRange">
          <UFormField label="از تاریخ" class="min-w-36">
            <FzDateInput v-model="fromDate" />
          </UFormField>
          <UFormField label="تا تاریخ" class="min-w-36">
            <FzDateInput v-model="toDate" />
          </UFormField>
        </template>
        <UFormField v-else-if="activeReport.filters.asOfDate" label="تا تاریخ مرجع" class="min-w-36">
          <FzDateInput v-model="toDate" />
        </UFormField>
        <UFormField v-if="activeReport.filters.groupBy" label="گروه‌بندی" class="min-w-36">
          <USelect v-model="groupBy" :items="activeReport.filters.groupBy" class="min-h-10 w-full" />
        </UFormField>
        <UButton color="primary" size="sm" icon="i-lucide-refresh-cw" :loading="running" class="min-h-10" @click="executeReport">اجرای گزارش</UButton>

        <div class="ms-auto flex flex-wrap items-center gap-1.5">
          <UButton v-if="activeReport.supportsExcel" color="neutral" variant="outline" size="sm" icon="i-lucide-file-spreadsheet" :disabled="!result" data-testid="report-export-excel" @click="exportExcel">Excel</UButton>
          <UButton v-if="activeReport.supportsPdf" color="neutral" variant="outline" size="sm" icon="i-lucide-file-down" :loading="pdfBusy" :disabled="!result" data-testid="report-export-pdf" @click="exportPdf">PDF</UButton>
          <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-printer" :disabled="!result" @click="printPage">چاپ</UButton>
        </div>
      </div>

      <div v-if="running" class="h-52 animate-pulse rounded-fz-panel border border-default bg-default/60" />

      <template v-else-if="result">
        <!-- Summary Strip -->
        <div v-if="result.summary.length" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="s in result.summary" :key="s.label" class="rounded-fz-panel border border-default bg-default p-3.5">
            <p class="text-xs text-muted">{{ s.label }}</p>
            <p class="mt-1 text-base font-bold tabular-nums text-highlighted">{{ s.value }}</p>
          </div>
        </div>

        <!-- Search + Count -->
        <div class="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <UInput v-model="tableSearch" icon="i-lucide-search" placeholder="جستجو در نتایج گزارش…" class="min-w-56 sm:max-w-xs" :ui="{ base: 'min-h-10' }" />
          <p class="text-xs text-muted">نمایش {{ toPersianDigits(filteredRows.length) }} ردیف</p>
        </div>

        <!-- Data Table -->
        <div class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="!filteredRows.length" class="p-10 text-center text-sm text-muted">
            داده‌ای برای نمایش در بازه انتخابی ثبت نشده است.
          </div>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th
                    v-for="col in result.columns"
                    :key="col.key"
                    class="cursor-pointer whitespace-nowrap px-3 py-2.5 font-medium select-none hover:text-highlighted"
                    :class="col.align === 'end' ? 'text-end' : col.align === 'center' ? 'text-center' : 'text-start'"
                    @click="toggleSort(col)"
                  >
                    {{ col.label }}
                    <span v-if="sortKey === col.key" class="ms-1 text-[10px]">{{ sortDir === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="(row, rIdx) in pagedRows" :key="rIdx" class="hover:bg-[var(--ui-bg-muted)]/40">
                  <td
                    v-for="col in result.columns"
                    :key="col.key"
                    class="px-3 py-2 text-xs"
                    :class="[
                      col.align === 'end' ? 'text-end tabular-nums whitespace-nowrap' : col.align === 'center' ? 'text-center tabular-nums' : 'text-start'
                    ]"
                  >
                    <bdi v-if="col.type === 'code'" dir="ltr" class="text-muted">{{ formatCell(col, row[col.key]) }}</bdi>
                    <span v-else>{{ formatCell(col, row[col.key]) }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Pagination -->
        <div v-if="totalPages > 1" class="flex items-center justify-center gap-2 print:hidden">
          <UButton color="neutral" variant="outline" size="xs" :disabled="page <= 1" @click="page--">قبلی</UButton>
          <span class="text-xs text-muted">صفحه {{ toPersianDigits(page) }} از {{ toPersianDigits(totalPages) }}</span>
          <UButton color="neutral" variant="outline" size="xs" :disabled="page >= totalPages" @click="page++">بعدی</UButton>
        </div>

        <ul v-if="result.notes.length" class="space-y-1 rounded-fz-control border border-default bg-[var(--ui-bg-muted)]/40 p-3 text-xs text-muted">
          <li v-for="n in result.notes" :key="n">• {{ n }}</li>
        </ul>
      </template>
    </template>

    <!-- Report Catalog Directory -->
    <template v-else>
      <div class="flex flex-wrap items-center gap-2 rounded-fz-panel border border-default bg-default p-3">
        <UInput v-model="catalogSearch" icon="i-lucide-search" placeholder="جستجوی گزارش…" class="min-w-48 flex-1 sm:max-w-xs" :ui="{ base: 'min-h-10' }" />
        <div class="flex flex-wrap items-center gap-1.5">
          <UButton size="xs" :color="selectedCategory === 'all' ? 'primary' : 'neutral'" :variant="selectedCategory === 'all' ? 'solid' : 'ghost'" @click="selectedCategory = 'all'">همه</UButton>
          <UButton
            v-for="cat in availableCategories"
            :key="cat.id"
            size="xs"
            :icon="cat.icon"
            :color="selectedCategory === cat.id ? 'primary' : 'neutral'"
            :variant="selectedCategory === cat.id ? 'solid' : 'ghost'"
            @click="selectedCategory = cat.id"
          >
            {{ cat.label }}
          </UButton>
        </div>
      </div>

      <div v-if="loadingCatalog" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="n in 6" :key="n" class="h-24 animate-pulse rounded-fz-panel border border-default bg-default/60" />
      </div>

      <div v-else-if="filteredCatalog.length" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="report-catalog-grid">
        <button
          v-for="rep in filteredCatalog"
          :key="rep.id"
          type="button"
          class="group flex flex-col justify-between rounded-fz-panel border border-default bg-default p-4 text-start transition-colors hover:border-primary/50"
          :data-testid="`report-card-${rep.id}`"
          @click="openReport(rep.id)"
        >
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <UIcon :name="rep.icon" class="size-4 text-primary" aria-hidden="true" />
                <h3 class="text-sm font-bold text-highlighted group-hover:text-primary">{{ rep.title }}</h3>
              </div>
              <UIcon name="i-lucide-chevron-left" class="size-4 text-muted opacity-60 group-hover:opacity-100" aria-hidden="true" />
            </div>
            <p class="text-xs text-muted">{{ rep.description }}</p>
          </div>
          <div class="mt-3 flex items-center gap-1.5 text-[10px] text-muted">
            <UBadge color="neutral" variant="subtle" size="xs">{{ REPORT_CATEGORIES.find(c => c.id === rep.category)?.label }}</UBadge>
            <UBadge v-if="rep.supportsExcel" color="success" variant="subtle" size="xs">Excel</UBadge>
            <UBadge v-if="rep.supportsPdf" color="info" variant="subtle" size="xs">PDF</UBadge>
          </div>
        </button>
      </div>

      <div v-else class="rounded-fz-panel border border-dashed border-default p-10 text-center text-sm text-muted">
        گزارشی با فیلتر یا دسترسی فعلی شما یافت نشد.
      </div>
    </template>
  </section>
</template>
