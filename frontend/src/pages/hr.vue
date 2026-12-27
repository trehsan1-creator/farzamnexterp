<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzRecordSkeleton from '../components/farzam/FzRecordSkeleton.vue'
import FzEmployeeModal from '../components/hr/FzEmployeeModal.vue'
import FzAdvanceModal from '../components/hr/FzAdvanceModal.vue'
import FzLeaveModal from '../components/hr/FzLeaveModal.vue'
import FzPayslipPreviewModal from '../components/hr/FzPayslipPreviewModal.vue'
import {
  JALALI_MONTH_ITEMS,
  advanceStatusLabel,
  buildPayrollReadinessIssues,
  cancelSalarySlip,
  createPayrollPeriod,
  createSalaryComponent,
  createSalarySlipDraft,
  currentJalaliYearMonth,
  deleteSalarySlip,
  employeeStatusColor,
  employeeStatusLabel,
  formatHrAmount,
  formatJalaliDate,
  getHrContext,
  getHrOverview,
  hrError,
  jalaliMonthInfo,
  leaveStatusLabel,
  listAttendanceForRange,
  listEmployeeAdvances,
  listEmployees,
  listLeaveApplications,
  listSalarySlips,
  recordMonthlyAttendanceBatch,
  salarySlipDocStatusColor,
  salarySlipDocStatusLabel,
  salarySlipPaymentStatusColor,
  salarySlipPaymentStatusLabel,
  submitSalarySlip,
  toPersianDigits,
  validateAttendanceRow,
  type EmployeeAdvanceRecord,
  type EmployeeRecord,
  type HrContext,
  type HrOverviewData,
  type LeaveApplicationRecord,
  type MonthlyAttendanceGridRow,
  type SalarySlipRecord
} from '../services/hrService'
import { todayIso } from '../services/itemService'
import { translateAccountName } from '../utils/accountingLabels'
import { translateDepartmentName, translateLeaveTypeName, translateSalaryComponentName } from '../utils/hrLabels'
import FzDateInput from '../components/farzam/FzDateInput.vue'

type HrTab = 'overview' | 'employees' | 'attendance' | 'payroll' | 'settings'

const route = useRoute()
const router = useRouter()

const tabs: { id: HrTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'نمای کلی', icon: 'i-lucide-layout-dashboard' },
  { id: 'employees', label: 'پرسنل', icon: 'i-lucide-users' },
  { id: 'attendance', label: 'کارکرد ماهانه', icon: 'i-lucide-calendar-check' },
  { id: 'payroll', label: 'حقوق و دستمزد', icon: 'i-lucide-banknote' },
  { id: 'settings', label: 'تنظیمات', icon: 'i-lucide-settings-2' }
]
const validTabs = new Set<HrTab>(tabs.map(t => t.id))
const initialTab = String(route.query.tab ?? 'overview') as HrTab
const activeTab = ref<HrTab>(validTabs.has(initialTab) ? initialTab : 'overview')

const context = ref<HrContext | null>(null)
const loading = ref(true)
const loadError = ref('')
const notice = ref('')
const actionError = ref('')

// Selected Jalali payroll period (view preference only)
const initYm = currentJalaliYearMonth()
const selectedYear = ref(initYm.year)
const selectedMonth = ref(initYm.month)
const periodInfo = computed(() => jalaliMonthInfo(selectedYear.value, selectedMonth.value))
const yearItems = computed(() => [initYm.year - 1, initYm.year, initYm.year + 1].map(y => ({ value: y, label: toPersianDigits(y) })))

// Data
const overview = ref<HrOverviewData | null>(null)
const employees = ref<EmployeeRecord[]>([])
const employeeTotal = ref(0)
const empSearch = ref('')
const empStatus = ref('all')
const empDept = ref('all')
const empPage = ref(1)

const attendanceRows = ref<MonthlyAttendanceGridRow[]>([])
const attendanceSaving = ref(false)

const slips = ref<SalarySlipRecord[]>([])
const advances = ref<EmployeeAdvanceRecord[]>([])
const leaves = ref<LeaveApplicationRecord[]>([])
const payrollSubtab = ref<'slips' | 'advances' | 'leaves'>('slips')
const payrollBusy = ref(false)

// Settings forms
const newCompName = ref('')
const newCompAbbr = ref('')
const newCompType = ref<'Earning' | 'Deduction'>('Earning')
const newCompEmployer = ref(false)
const newPeriodName = ref('')
const newPeriodStart = ref('')
const newPeriodEnd = ref('')
const settingsSaving = ref(false)

// Modals
const empModalOpen = ref(false)
const editingEmployee = ref<EmployeeRecord | null>(null)
const advanceModalOpen = ref(false)
const leaveModalOpen = ref(false)
const previewOpen = ref(false)
const previewSlipName = ref('')
const confirmDialog = ref<{ open: boolean; title: string; description: string; action: (() => Promise<void>) | null }>({
  open: false, title: '', description: '', action: null
})

const payrollReadinessIssues = computed(() => context.value ? buildPayrollReadinessIssues(context.value) : [])

const activeEmployees = computed(() => employees.value.filter(e => e.status === 'Active'))

const empStatusItems = [
  { value: 'all', label: 'همه وضعیت‌ها' },
  { value: 'Active', label: 'فعال' },
  { value: 'Inactive', label: 'غیرفعال' },
  { value: 'Suspended', label: 'معلق' },
  { value: 'Left', label: 'پایان همکاری' }
]

const empDeptItems = computed(() => [
  { value: 'all', label: 'همه واحدها' },
  ...(context.value?.departments.filter(d => !d.is_group).map(d => ({ value: d.name, label: translateDepartmentName(d.department_name) })) ?? [])
])

const processSteps = [
  'ثبت کارکرد',
  'محاسبه حقوق',
  'بررسی و تأیید',
  'صدور فیش',
  'ثبت مالی',
  'پرداخت'
]

function setTab(tab: HrTab) {
  activeTab.value = tab
  void router.replace({ query: { ...route.query, tab } })
}

async function loadAll() {
  loading.value = true
  loadError.value = ''
  try {
    const ctx = await getHrContext()
    context.value = ctx
    await Promise.all([loadEmployees(), loadTabData()])
  } catch (error) {
    loadError.value = hrError(error, 'بارگیری ماژول پرسنل و حقوق انجام نشد.')
  } finally {
    loading.value = false
  }
}

async function loadEmployees() {
  if (!context.value) return
  const res = await listEmployees({
    company: context.value.company,
    search: empSearch.value,
    status: empStatus.value,
    department: empDept.value,
    page: empPage.value
  })
  employees.value = res.rows
  employeeTotal.value = res.total
}

async function loadTabData() {
  if (!context.value) return
  if (activeTab.value === 'overview') {
    overview.value = await getHrOverview(
      context.value.company,
      periodInfo.value.fromDate,
      periodInfo.value.toDate,
      periodInfo.value.label
    )
  } else if (activeTab.value === 'attendance') {
    const [emps, atts] = await Promise.all([
      listEmployees({ company: context.value.company, status: 'Active', page: 1 }),
      listAttendanceForRange(periodInfo.value.fromDate, periodInfo.value.toDate)
    ])
    const countByEmp = new Map<string, number>()
    for (const a of atts) {
      countByEmp.set(a.employee, (countByEmp.get(a.employee) ?? 0) + 1)
    }
    attendanceRows.value = emps.rows.map(e => ({
      employee: e.name,
      employee_name: e.employee_name,
      department: e.department || '—',
      worked_days: String(periodInfo.value.days),
      overtime_hours: '0',
      absent_days: '0',
      paid_leave_days: '0',
      unpaid_leave_days: '0',
      friday_days: '0',
      holiday_days: '0',
      mission_days: '0',
      existing_attendance_count: countByEmp.get(e.name) ?? 0
    }))
  } else if (activeTab.value === 'payroll') {
    const [s, a, l] = await Promise.all([
      listSalarySlips({ company: context.value.company, fromDate: periodInfo.value.fromDate, toDate: periodInfo.value.toDate }),
      listEmployeeAdvances({ company: context.value.company }),
      listLeaveApplications({ company: context.value.company })
    ])
    slips.value = s
    advances.value = a
    leaves.value = l
  }
}

watch([activeTab, () => periodInfo.value.fromDate], () => {
  if (context.value) void loadTabData()
})

watch([empSearch, empStatus, empDept, empPage], () => {
  if (context.value) void loadEmployees()
})

watch(() => route.query.tab, (tab) => {
  const next = String(tab ?? 'overview') as HrTab
  if (validTabs.has(next) && next !== activeTab.value) activeTab.value = next
})

async function saveAttendanceBatch(submit: boolean) {
  if (!context.value || attendanceSaving.value) return
  actionError.value = ''
  notice.value = ''
  for (const row of attendanceRows.value) {
    const errs = validateAttendanceRow(row, periodInfo.value.days)
    if (errs.length) {
      actionError.value = errs.join(' ')
      return
    }
  }
  attendanceSaving.value = true
  try {
    const res = await recordMonthlyAttendanceBatch({
      company: context.value.company,
      fromDate: periodInfo.value.fromDate,
      toDate: periodInfo.value.toDate,
      rows: attendanceRows.value,
      submit
    })
    notice.value = `کارکرد ذخیره شد (${toPersianDigits(res.createdAttendance)} ثبت غیبت جدید در HRMS، ${toPersianDigits(res.skippedDuplicates)} تکراری رد شد).`
    await loadTabData()
  } catch (error) {
    actionError.value = hrError(error, 'ذخیره کارکرد ماهانه انجام نشد.')
  } finally {
    attendanceSaving.value = false
  }
}

async function generatePayrollDrafts() {
  if (!context.value || payrollBusy.value) return
  actionError.value = ''
  notice.value = ''
  if (payrollReadinessIssues.value.length) {
    actionError.value = payrollReadinessIssues.value.join(' ')
    return
  }
  payrollBusy.value = true
  let created = 0
  let skipped = 0
  try {
    for (const emp of activeEmployees.value) {
      try {
        await createSalarySlipDraft({
          employee: emp.name,
          company: context.value.company,
          start_date: periodInfo.value.fromDate,
          end_date: periodInfo.value.toDate,
          posting_date: todayIso()
        })
        created++
      } catch {
        skipped++
      }
    }
    notice.value = `${toPersianDigits(created)} پیش‌نویس فیش حقوقی صادر شد${skipped ? ` (${toPersianDigits(skipped)} مورد تکراری یا فاقد ساختار حقوق رد شد)` : ''}.`
    await loadTabData()
  } catch (error) {
    actionError.value = hrError(error, 'محاسبه گروهی حقوق انجام نشد.')
  } finally {
    payrollBusy.value = false
  }
}

function askSubmitSlip(slip: SalarySlipRecord) {
  if (payrollReadinessIssues.value.length) {
    actionError.value = payrollReadinessIssues.value.join(' ')
    return
  }
  confirmDialog.value = {
    open: true,
    title: 'تأیید و ثبت نهایی فیش حقوقی',
    description: `آیا فیش «${slip.name}» برای ${slip.employee_name} ثبت نهایی شود؟ پس از تأیید، آثار مالی توسط ERPNext/HRMS ثبت می‌شوند.`,
    action: async () => {
      await submitSalarySlip(slip.name)
      notice.value = `فیش ${slip.name} تأیید شد.`
      await loadTabData()
    }
  }
}

function askCancelSlip(slip: SalarySlipRecord) {
  confirmDialog.value = {
    open: true,
    title: 'لغو فیش حقوقی',
    description: `آیا فیش «${slip.name}» لغو شود؟`,
    action: async () => {
      await cancelSalarySlip(slip.name)
      notice.value = `فیش ${slip.name} لغو شد.`
      await loadTabData()
    }
  }
}

function askDeleteSlip(slip: SalarySlipRecord) {
  confirmDialog.value = {
    open: true,
    title: 'حذف پیش‌نویس فیش حقوقی',
    description: `فقط پیش‌نویس «${slip.name}» حذف می‌شود.`,
    action: async () => {
      await deleteSalarySlip(slip.name)
      notice.value = `پیش‌نویس ${slip.name} حذف شد.`
      await loadTabData()
    }
  }
}

async function runConfirmedAction() {
  if (!confirmDialog.value.action) return
  payrollBusy.value = true
  actionError.value = ''
  try {
    await confirmDialog.value.action()
    confirmDialog.value.open = false
  } catch (error) {
    actionError.value = hrError(error, 'انجام عملیات ناموفق بود.')
  } finally {
    payrollBusy.value = false
  }
}

async function addSalaryComponent() {
  if (!context.value || !newCompName.value.trim() || !newCompAbbr.value.trim()) return
  settingsSaving.value = true
  actionError.value = ''
  try {
    await createSalaryComponent({
      salary_component: newCompName.value,
      salary_component_abbr: newCompAbbr.value,
      type: newCompType.value,
      company: context.value.company,
      statistical_component: newCompEmployer.value,
      do_not_include_in_total: newCompEmployer.value
    })
    newCompName.value = ''
    newCompAbbr.value = ''
    newCompEmployer.value = false
    notice.value = 'جزء حقوق جدید با موفقیت اضافه شد.'
    context.value = await getHrContext()
  } catch (error) {
    actionError.value = hrError(error, 'ایجاد جزء حقوق انجام نشد.')
  } finally {
    settingsSaving.value = false
  }
}

async function addPayrollPeriod() {
  if (!context.value || !newPeriodName.value.trim() || !newPeriodStart.value || !newPeriodEnd.value) return
  settingsSaving.value = true
  actionError.value = ''
  try {
    await createPayrollPeriod({
      name: newPeriodName.value.trim(),
      company: context.value.company,
      start_date: newPeriodStart.value,
      end_date: newPeriodEnd.value
    })
    newPeriodName.value = ''
    newPeriodStart.value = ''
    newPeriodEnd.value = ''
    notice.value = 'دورهٔ حقوق جدید تعریف شد.'
    context.value = await getHrContext()
  } catch (error) {
    actionError.value = hrError(error, 'ایجاد دوره حقوق انجام نشد.')
  } finally {
    settingsSaving.value = false
  }
}

function openPayslipPreview(slipName: string) {
  previewSlipName.value = slipName
  previewOpen.value = true
}

function openNewEmployee() {
  editingEmployee.value = null
  empModalOpen.value = true
}

onMounted(loadAll)
</script>

<template>
  <section class="min-w-0 space-y-4" data-testid="hr-page">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="h-6 w-1 rounded-full bg-primary" aria-hidden="true" />
          <h1 class="text-xl font-bold text-highlighted sm:text-2xl">پرسنل و حقوق و دستمزد</h1>
        </div>
        <p class="mt-1 text-xs text-muted">
          مدیریت پرسنل، کارکرد ماهانه، حقوق و دستمزد، مساعده و مرخصی
        </p>
      </div>

      <div v-if="context" class="flex flex-wrap items-center gap-2">
        <UButton
          v-if="context.permissions.canCreateEmployee"
          color="primary"
          size="sm"
          icon="i-lucide-user-plus"
          class="fz-touch-target"
          data-testid="hr-new-employee-btn"
          @click="openNewEmployee"
        >
          ثبت کارمند
        </UButton>
        <UButton
          v-if="context.permissions.canCreateAdvance"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-wallet"
          class="fz-touch-target"
          @click="advanceModalOpen = true"
        >
          ثبت مساعده
        </UButton>
      </div>
    </div>

    <FzRecordSkeleton v-if="loading" label="در حال آماده‌سازی ماژول پرسنل و حقوق…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" color="error" variant="subtle" :description="loadError" />
      <UButton color="neutral" variant="outline" @click="loadAll">تلاش دوباره</UButton>
    </div>

    <template v-else-if="context">
      <UAlert v-if="notice" role="status" color="success" variant="subtle" :description="notice" />
      <UAlert v-if="actionError" role="alert" color="error" variant="subtle" :description="actionError" />
      <UAlert
        v-if="context.warnings.length && activeTab === 'overview'"
        color="warning"
        variant="subtle"
        title="وضعیت تنظیمات حقوق و دستمزد"
        :description="context.warnings.join(' ')"
      />

      <!-- Exactly 5 Main Sections -->
      <nav aria-label="بخش‌های پرسنل و حقوق" class="flex gap-1.5 overflow-x-auto pb-1">
        <UButton
          v-for="tab in tabs"
          :key="tab.id"
          :icon="tab.icon"
          :color="activeTab === tab.id ? 'primary' : 'neutral'"
          :variant="activeTab === tab.id ? 'soft' : 'ghost'"
          size="sm"
          class="fz-touch-target shrink-0"
          :data-testid="`hr-tab-${tab.id}`"
          @click="setTab(tab.id)"
        >
          {{ tab.label }}
        </UButton>
      </nav>

      <!-- 1. OVERVIEW -->
      <div v-if="activeTab === 'overview'" class="space-y-4" data-testid="hr-overview-tab">
        <div class="flex flex-wrap items-end gap-2.5 rounded-fz-panel border border-default bg-default p-3.5">
          <UFormField label="ماه شمسی" class="w-36">
            <USelect v-model="selectedMonth" :items="JALALI_MONTH_ITEMS" class="min-h-11 w-full" />
          </UFormField>
          <UFormField label="سال شمسی" class="w-28">
            <USelect v-model="selectedYear" :items="yearItems" class="min-h-11 w-full" />
          </UFormField>
          <p class="pb-2.5 text-xs text-muted">
            دوره: <strong>{{ periodInfo.label }}</strong> ({{ toPersianDigits(periodInfo.days) }} روز)
          </p>
        </div>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">کارکنان فعال</p>
            <p class="mt-1.5 text-2xl font-bold tabular-nums text-highlighted">{{ toPersianDigits(overview?.activeEmployees ?? 0) }} نفر</p>
          </article>
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">مجموع حقوق ناخالص ماه</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-highlighted">{{ formatHrAmount(overview?.monthlyGrossRial ?? '0', context.currency) }}</p>
          </article>
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">مجموع حقوق خالص ماه</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-success">{{ formatHrAmount(overview?.monthlyNetRial ?? '0', context.currency) }}</p>
          </article>
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">مساعده‌های پرداختی و تسویه‌نشده</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-warning">{{ formatHrAmount(overview?.unpaidAdvancesRial ?? '0', context.currency) }}</p>
            <p class="mt-1 text-[11px] text-muted">{{ toPersianDigits(overview?.unpaidAdvancesCount ?? 0) }} مورد باز</p>
          </article>
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">حقوق پرداخت‌نشده</p>
            <p class="mt-1.5 text-xl font-bold tabular-nums text-error">{{ formatHrAmount(overview?.unpaidPayrollRial ?? '0', context.currency) }}</p>
            <p class="mt-1 text-[11px] text-muted">{{ toPersianDigits(overview?.unpaidSlipsCount ?? 0) }} فیش</p>
          </article>
          <article class="rounded-fz-panel border border-default bg-default p-4">
            <p class="text-xs text-muted">وضعیت پردازش حقوق دوره</p>
            <p class="mt-1.5 text-lg font-bold text-highlighted">{{ overview?.currentPeriodStatus || 'پردازش نشده' }}</p>
            <p class="mt-1 text-[11px] text-muted">
              پیش‌نویس: {{ toPersianDigits(overview?.draftSlipsCount ?? 0) }} · تأییدشده: {{ toPersianDigits(overview?.submittedSlipsCount ?? 0) }}
            </p>
          </article>
        </div>

        <div class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <UButton color="neutral" variant="outline" icon="i-lucide-user-plus" class="fz-touch-target justify-center" @click="openNewEmployee">ثبت کارمند</UButton>
          <UButton color="neutral" variant="outline" icon="i-lucide-calendar-check" class="fz-touch-target justify-center" @click="setTab('attendance')">ثبت کارکرد</UButton>
          <UButton color="neutral" variant="outline" icon="i-lucide-calculator" class="fz-touch-target justify-center" @click="setTab('payroll')">محاسبه حقوق</UButton>
          <UButton color="neutral" variant="outline" icon="i-lucide-wallet" class="fz-touch-target justify-center" @click="advanceModalOpen = true">ثبت مساعده</UButton>
        </div>
      </div>

      <!-- 2. EMPLOYEES -->
      <div v-else-if="activeTab === 'employees'" class="space-y-4" data-testid="hr-employees-tab">
        <div class="flex flex-wrap items-end gap-2.5 rounded-fz-panel border border-default bg-default p-3.5">
          <UFormField label="جستجو" class="min-w-48 flex-1">
            <UInput v-model="empSearch" icon="i-lucide-search" placeholder="نام، کد پرسنلی، کد ملی یا موبایل…" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="وضعیت" class="w-40">
            <USelect v-model="empStatus" :items="empStatusItems" class="min-h-11 w-full" />
          </UFormField>
          <UFormField label="واحد سازمانی" class="w-44">
            <USelect v-model="empDept" :items="empDeptItems" class="min-h-11 w-full" />
          </UFormField>
        </div>

        <div class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="!employees.length" class="py-10 text-center text-sm text-muted">
            هنوز کارمندی ثبت نشده است. با دکمهٔ «ثبت کارمند» اولین پروفایل را بسازید.
          </div>
          <template v-else>
            <!-- Desktop table -->
            <div class="hidden overflow-x-auto md:block">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                    <th class="px-3 py-2.5 text-start font-medium">نام و کد پرسنلی</th>
                    <th class="px-3 py-2.5 text-start font-medium">سمت / واحد</th>
                    <th class="px-3 py-2.5 text-start font-medium">کد ملی</th>
                    <th class="px-3 py-2.5 text-start font-medium">بانک / بیمه</th>
                    <th class="px-3 py-2.5 text-center font-medium">وضعیت</th>
                    <th class="px-3 py-2.5 text-center font-medium">عملیات</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default">
                  <tr v-for="emp in employees" :key="emp.name" class="hover:bg-[var(--ui-bg-muted)]/60">
                    <td class="px-3 py-2.5">
                      <RouterLink :to="{ name: 'hr-employee-record', params: { id: emp.name } }" class="font-semibold text-highlighted hover:text-primary hover:underline">
                        {{ emp.employee_name }}
                      </RouterLink>
                      <p class="text-xs text-muted"><bdi dir="ltr">{{ emp.name }}</bdi></p>
                    </td>
                    <td class="px-3 py-2.5 text-xs text-muted">
                      <p class="text-default">{{ emp.designation || '—' }}</p>
                      <p>{{ emp.department ? translateDepartmentName(emp.department) : '—' }}</p>
                    </td>
                    <td class="px-3 py-2.5 text-start text-xs tabular-nums"><bdi dir="ltr">{{ emp.farzam_national_id || '—' }}</bdi></td>
                    <td class="px-3 py-2.5 text-xs">
                      <div class="flex items-center gap-1.5">
                        <FzBankLogo v-if="emp.bank_name" :bank-name="emp.bank_name" size="xs" />
                        <span>{{ emp.farzam_insurance_status || emp.bank_name || '—' }}</span>
                      </div>
                    </td>
                    <td class="px-3 py-2.5 text-center">
                      <UBadge :color="employeeStatusColor(emp.status)" variant="subtle" size="xs">{{ employeeStatusLabel(emp.status) }}</UBadge>
                    </td>
                    <td class="px-3 py-2.5 text-center">
                      <div class="inline-flex items-center gap-1">
                        <UButton :to="{ name: 'hr-employee-record', params: { id: emp.name } }" icon="i-lucide-eye" color="neutral" variant="ghost" size="xs" aria-label="مشاهده پروفایل" />
                        <UButton v-if="context.permissions.canWriteEmployee" icon="i-lucide-pencil" color="neutral" variant="ghost" size="xs" aria-label="ویرایش" @click="editingEmployee = emp; empModalOpen = true" />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <!-- Mobile cards -->
            <ul class="divide-y divide-default md:hidden">
              <li v-for="emp in employees" :key="emp.name" class="space-y-2 p-3.5">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <RouterLink :to="{ name: 'hr-employee-record', params: { id: emp.name } }" class="font-semibold text-highlighted">{{ emp.employee_name }}</RouterLink>
                    <p class="text-xs text-muted">{{ emp.designation || '—' }} · <span dir="ltr">{{ emp.name }}</span></p>
                  </div>
                  <UBadge :color="employeeStatusColor(emp.status)" variant="subtle" size="xs">{{ employeeStatusLabel(emp.status) }}</UBadge>
                </div>
              </li>
            </ul>
          </template>
        </div>
        <p v-if="employeeTotal > 0" class="text-xs text-muted">مجموع: {{ toPersianDigits(employeeTotal) }} کارمند</p>
      </div>

      <!-- 3. MONTHLY ATTENDANCE -->
      <div v-else-if="activeTab === 'attendance'" class="space-y-4" data-testid="hr-attendance-tab">
        <div class="flex flex-wrap items-end justify-between gap-3 rounded-fz-panel border border-default bg-default p-3.5">
          <div class="flex flex-wrap items-end gap-2.5">
            <UFormField label="ماه شمسی" class="w-36">
              <USelect v-model="selectedMonth" :items="JALALI_MONTH_ITEMS" class="min-h-11 w-full" />
            </UFormField>
            <UFormField label="سال شمسی" class="w-28">
              <USelect v-model="selectedYear" :items="yearItems" class="min-h-11 w-full" />
            </UFormField>
            <p class="pb-2.5 text-xs text-muted">{{ toPersianDigits(periodInfo.days) }} روز · {{ formatJalaliDate(periodInfo.fromDate) }} تا {{ formatJalaliDate(periodInfo.toDate) }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton color="neutral" variant="outline" size="sm" :loading="attendanceSaving" :disabled="!attendanceRows.length" @click="saveAttendanceBatch(false)">ذخیره پیش‌نویس</UButton>
            <UButton color="primary" size="sm" :loading="attendanceSaving" :disabled="!attendanceRows.length" @click="saveAttendanceBatch(true)">تأیید کارکرد</UButton>
          </div>
        </div>

        <UAlert
          color="neutral"
          variant="subtle"
          description="غیبت‌ها به‌صورت رکوردهای استاندارد Attendance در HRMS ثبت می‌شوند و از ثبت تکراری جلوگیری می‌گردد. جمع‌بندی ماهانه اضافه‌کاری، جمعه‌کاری، تعطیل‌کاری و مأموریت پس از تأیید ضرایب قانونی از طریق Additional Salary روی حقوق اعمال می‌شود."
        />

        <div class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="!attendanceRows.length" class="py-10 text-center text-sm text-muted">کارمند فعالی برای ثبت کارکرد وجود ندارد.</div>
          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[54rem] text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th class="px-2.5 py-2.5 text-start font-medium">کارمند</th>
                  <th class="px-2 py-2.5 text-center font-medium">کارکرد</th>
                  <th class="px-2 py-2.5 text-center font-medium">اضافه‌کاری (س)</th>
                  <th class="px-2 py-2.5 text-center font-medium">غیبت</th>
                  <th class="px-2 py-2.5 text-center font-medium">مرخصی باحقوق</th>
                  <th class="px-2 py-2.5 text-center font-medium">بدون حقوق</th>
                  <th class="px-2 py-2.5 text-center font-medium">جمعه‌کاری</th>
                  <th class="px-2 py-2.5 text-center font-medium">تعطیل‌کاری</th>
                  <th class="px-2 py-2.5 text-center font-medium">مأموریت</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="row in attendanceRows" :key="row.employee">
                  <td class="px-2.5 py-2 font-medium text-highlighted">
                    {{ row.employee_name }}
                    <p v-if="row.existing_attendance_count" class="text-[10px] text-muted">{{ toPersianDigits(row.existing_attendance_count) }} رکورد قبلی</p>
                  </td>
                  <td class="p-1.5"><UInput v-model="row.worked_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.overtime_hours" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.absent_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.paid_leave_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.unpaid_leave_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.friday_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.holiday_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                  <td class="p-1.5"><UInput v-model="row.mission_days" dir="ltr" inputmode="decimal" class="w-16" :ui="{ base: 'min-h-9 text-center' }" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- 4. PAYROLL -->
      <div v-else-if="activeTab === 'payroll'" class="space-y-4" data-testid="hr-payroll-tab">
        <!-- Simple linear process strip -->
        <div class="flex flex-wrap items-center gap-1.5 rounded-fz-panel border border-default bg-default px-3.5 py-2.5 text-xs text-muted">
          <template v-for="(step, idx) in processSteps" :key="step">
            <span class="font-medium text-highlighted">{{ toPersianDigits(idx + 1) }}. {{ step }}</span>
            <UIcon v-if="idx < processSteps.length - 1" name="i-lucide-chevron-left" class="size-3.5 opacity-50" />
          </template>
        </div>

        <UAlert
          v-if="payrollReadinessIssues.length"
          color="warning"
          variant="subtle"
          title="ثبت نهایی حقوق تا تکمیل تنظیمات زیر مسدود است"
          :description="payrollReadinessIssues.join(' ')"
        />

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1.5">
            <UButton size="sm" :color="payrollSubtab === 'slips' ? 'primary' : 'neutral'" :variant="payrollSubtab === 'slips' ? 'soft' : 'ghost'" @click="payrollSubtab = 'slips'">فیش‌های حقوقی</UButton>
            <UButton size="sm" :color="payrollSubtab === 'advances' ? 'primary' : 'neutral'" :variant="payrollSubtab === 'advances' ? 'soft' : 'ghost'" @click="payrollSubtab = 'advances'">مساعده‌ها</UButton>
            <UButton size="sm" :color="payrollSubtab === 'leaves' ? 'primary' : 'neutral'" :variant="payrollSubtab === 'leaves' ? 'soft' : 'ghost'" @click="payrollSubtab = 'leaves'">مرخصی‌ها</UButton>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton v-if="payrollSubtab === 'slips'" color="primary" size="sm" icon="i-lucide-calculator" :loading="payrollBusy" :disabled="payrollReadinessIssues.length > 0" @click="generatePayrollDrafts">
              محاسبه گروهی {{ periodInfo.label }}
            </UButton>
            <UButton v-else-if="payrollSubtab === 'advances'" color="primary" size="sm" icon="i-lucide-plus" @click="advanceModalOpen = true">ثبت مساعده</UButton>
            <UButton v-else color="primary" size="sm" icon="i-lucide-plus" @click="leaveModalOpen = true">ثبت مرخصی</UButton>
          </div>
        </div>

        <!-- Salary Slips -->
        <div v-if="payrollSubtab === 'slips'" class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="!slips.length" class="py-10 text-center text-sm text-muted">فیش حقوقی برای {{ periodInfo.label }} ثبت نشده است.</div>
          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[46rem] text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th class="px-3 py-2.5 text-start font-medium">شماره / کارمند</th>
                  <th class="px-3 py-2.5 text-end font-medium">ناخالص</th>
                  <th class="px-3 py-2.5 text-end font-medium">کسورات</th>
                  <th class="px-3 py-2.5 text-end font-medium">خالص قابل پرداخت</th>
                  <th class="px-3 py-2.5 text-center font-medium">وضعیت سند</th>
                  <th class="px-3 py-2.5 text-center font-medium">وضعیت پرداخت</th>
                  <th class="px-3 py-2.5 text-center font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="s in slips" :key="s.name">
                  <td class="px-3 py-2.5">
                    <p class="font-semibold text-highlighted">{{ s.employee_name }}</p>
                    <p class="text-xs text-muted"><bdi dir="ltr">{{ s.name }}</bdi></p>
                  </td>
                  <td class="px-3 py-2.5 text-end tabular-nums">{{ formatHrAmount(s.gross_pay, s.currency) }}</td>
                  <td class="px-3 py-2.5 text-end tabular-nums text-warning">{{ formatHrAmount(s.total_deduction, s.currency) }}</td>
                  <td class="px-3 py-2.5 text-end font-bold tabular-nums text-success">{{ formatHrAmount(s.net_pay, s.currency) }}</td>
                  <td class="px-3 py-2.5 text-center"><UBadge :color="salarySlipDocStatusColor(s.docstatus)" variant="subtle" size="xs">{{ salarySlipDocStatusLabel(s.docstatus) }}</UBadge></td>
                  <td class="px-3 py-2.5 text-center"><UBadge :color="salarySlipPaymentStatusColor(s)" variant="subtle" size="xs">{{ salarySlipPaymentStatusLabel(s) }}</UBadge></td>
                  <td class="px-3 py-2.5 text-center">
                    <div class="inline-flex items-center gap-1">
                      <UButton icon="i-lucide-file-text" color="neutral" variant="ghost" size="xs" aria-label="پیش‌نمایش و PDF فیش" @click="openPayslipPreview(s.name)" />
                      <UButton v-if="s.docstatus === 0 && context.permissions.canSubmitSlip" icon="i-lucide-check" color="primary" variant="ghost" size="xs" aria-label="تأیید فیش" @click="askSubmitSlip(s)" />
                      <UButton v-if="s.docstatus === 1 && context.permissions.canCancelSlip" icon="i-lucide-undo-2" color="error" variant="ghost" size="xs" aria-label="لغو فیش" @click="askCancelSlip(s)" />
                      <UButton v-if="s.docstatus === 0" icon="i-lucide-trash-2" color="error" variant="ghost" size="xs" aria-label="حذف پیش‌نویس" @click="askDeleteSlip(s)" />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Advances -->
        <div v-else-if="payrollSubtab === 'advances'" class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="!advances.length" class="py-10 text-center text-sm text-muted">مساعده‌ای ثبت نشده است.</div>
          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[38rem] text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th class="px-3 py-2.5 text-start font-medium">کارمند / سند</th>
                  <th class="px-3 py-2.5 text-start font-medium">تاریخ</th>
                  <th class="px-3 py-2.5 text-start font-medium">شرح</th>
                  <th class="px-3 py-2.5 text-end font-medium">مبلغ</th>
                  <th class="px-3 py-2.5 text-center font-medium">وضعیت</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="adv in advances" :key="adv.name">
                  <td class="px-3 py-2.5"><p class="font-semibold">{{ adv.employee_name || adv.employee }}</p><p class="text-xs text-muted"><bdi dir="ltr">{{ adv.name }}</bdi></p></td>
                  <td class="px-3 py-2.5 text-xs text-muted">{{ formatJalaliDate(adv.posting_date) }}</td>
                  <td class="px-3 py-2.5 text-xs">{{ adv.purpose }}</td>
                  <td class="px-3 py-2.5 text-end font-semibold tabular-nums">{{ formatHrAmount(adv.advance_amount, adv.currency) }}</td>
                  <td class="px-3 py-2.5 text-center"><UBadge color="neutral" variant="subtle" size="xs">{{ advanceStatusLabel(adv) }}</UBadge></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Leaves -->
        <div v-else class="overflow-hidden rounded-fz-panel border border-default bg-default">
          <div v-if="!leaves.length" class="py-10 text-center text-sm text-muted">درخواست مرخصی ثبت نشده است.</div>
          <div v-else class="overflow-x-auto">
            <table class="w-full min-w-[36rem] text-sm">
              <thead>
                <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                  <th class="px-3 py-2.5 text-start font-medium">کارمند</th>
                  <th class="px-3 py-2.5 text-start font-medium">نوع مرخصی</th>
                  <th class="px-3 py-2.5 text-start font-medium">بازه</th>
                  <th class="px-3 py-2.5 text-center font-medium">روز</th>
                  <th class="px-3 py-2.5 text-center font-medium">وضعیت</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-default">
                <tr v-for="lv in leaves" :key="lv.name">
                  <td class="px-3 py-2.5 font-medium">{{ lv.employee_name || lv.employee }}</td>
                  <td class="px-3 py-2.5 text-xs">{{ translateLeaveTypeName(lv.leave_type) }}</td>
                  <td class="px-3 py-2.5 text-xs text-muted">{{ formatJalaliDate(lv.from_date) }} تا {{ formatJalaliDate(lv.to_date) }}</td>
                  <td class="px-3 py-2.5 text-center tabular-nums">{{ toPersianDigits(lv.total_leave_days ?? 0) }}</td>
                  <td class="px-3 py-2.5 text-center"><UBadge color="neutral" variant="subtle" size="xs">{{ leaveStatusLabel(lv.status) }}</UBadge></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- 5. SETTINGS -->
      <div v-else class="space-y-4" data-testid="hr-settings-tab">
        <UAlert
          color="neutral"
          variant="subtle"
          description="هیچ نرخ قانونی بیمه، مالیات، حداقل حقوق یا ضریب اضافه‌کاری در کد ثابت نشده است. تمام قوانین باید دارای دورهٔ حقوقی معتبر و تأیید حسابدار باشند و تغییر قوانین جدید روی فیش‌های تأییدشده گذشته اثر نمی‌گذارد."
        />

        <div class="grid gap-4 lg:grid-cols-2">
          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <h3 class="text-sm font-bold text-highlighted">اجزای حقوق (دریافتی / کسورات / سهم کارفرما)</h3>
            <ul class="divide-y divide-default text-xs max-h-56 overflow-y-auto">
              <li v-for="c in context.salaryComponents" :key="c.name" class="flex items-center justify-between py-2">
                <span class="font-medium text-highlighted">{{ translateSalaryComponentName(c.salary_component) }}</span>
                <UBadge :color="c.statistical_component ? 'info' : c.type === 'Earning' ? 'success' : 'warning'" variant="subtle" size="xs">
                  {{ c.statistical_component ? 'سهم کارفرما' : c.type === 'Earning' ? 'دریافتی' : 'کسورات' }}
                </UBadge>
              </li>
            </ul>
            <div v-if="context.permissions.canCreateStructure" class="grid gap-2 border-t border-default pt-3 sm:grid-cols-2">
              <UInput v-model="newCompName" placeholder="نام جزء (مثلاً حق مسکن)" :ui="{ base: 'min-h-10' }" />
              <UInput v-model="newCompAbbr" placeholder="کد اختصاری" :ui="{ base: 'min-h-10' }" />
              <USelect v-model="newCompType" :items="[{ value: 'Earning', label: 'دریافتی' }, { value: 'Deduction', label: 'کسورات' }]" class="min-h-10" />
              <USwitch v-model="newCompEmployer" label="هزینه سهم کارفرما" />
              <UButton color="neutral" variant="outline" size="sm" :loading="settingsSaving" class="sm:col-span-2" @click="addSalaryComponent">افزودن جزء حقوق</UButton>
            </div>
          </div>

          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <h3 class="text-sm font-bold text-highlighted">دوره‌های حقوق و پلکان مالیات</h3>
            <ul v-if="context.payrollPeriods.length" class="divide-y divide-default text-xs">
              <li v-for="p in context.payrollPeriods" :key="p.name" class="flex justify-between py-2">
                <strong>{{ p.name }}</strong>
                <span class="text-muted">{{ formatJalaliDate(p.start_date) }} تا {{ formatJalaliDate(p.end_date) }}</span>
              </li>
            </ul>
            <p v-else class="text-xs text-muted">هنوز دورهٔ حقوقی تعریف نشده است.</p>
            <div v-if="context.permissions.canCreateStructure" class="grid gap-2 border-t border-default pt-3">
              <UInput v-model="newPeriodName" placeholder="نام دوره (مثلاً سال حقوقی ۱۴۰۵)" :ui="{ base: 'min-h-10' }" />
              <div class="grid gap-2 sm:grid-cols-2">
                <FzDateInput v-model="newPeriodStart" />
                <FzDateInput v-model="newPeriodEnd" />
              </div>
              <UButton color="neutral" variant="outline" size="sm" :loading="settingsSaving" @click="addPayrollPeriod">ثبت دوره حقوق</UButton>
            </div>
            <div class="border-t border-default pt-3 text-xs text-muted">
              پلکان مالیات حقوق ثبت‌شده: <strong>{{ toPersianDigits(context.incomeTaxSlabs.length) }}</strong> مورد
              · ساختارهای حقوق فعال: <strong>{{ toPersianDigits(context.salaryStructures.filter(s => s.docstatus === 1 && s.is_active === 'Yes').length) }}</strong> مورد
            </div>
          </div>
        </div>

        <div class="rounded-fz-panel border border-default bg-default p-4 space-y-2 text-sm">
          <h3 class="text-sm font-bold text-highlighted">حساب‌های مالی متصل (تأییدشده)</h3>
          <dl class="grid gap-3 sm:grid-cols-3 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)] p-3">
              <dt class="text-muted">حقوق پرداختنی</dt>
              <dd class="mt-1 font-semibold text-highlighted">{{ context.payrollPayableAccount ? translateAccountName(context.payrollPayableAccount) : 'تنظیم‌نشده' }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)] p-3">
              <dt class="text-muted">مساعده کارکنان</dt>
              <dd class="mt-1 font-semibold text-highlighted">{{ context.employeeAdvanceAccount ? translateAccountName(context.employeeAdvanceAccount) : 'تنظیم‌نشده' }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)] p-3">
              <dt class="text-muted">صندوق پیش‌فرض</dt>
              <dd class="mt-1 font-semibold text-highlighted">{{ context.defaultCashAccount ? translateAccountName(context.defaultCashAccount) : 'تنظیم‌نشده' }}</dd>
            </div>
          </dl>
          <p class="text-[11px] text-muted">
            تنظیمات حساب‌های بانکی و پرداخت از
            <RouterLink :to="{ name: 'accounting', query: { tab: 'settings' } }" class="text-primary hover:underline">تنظیمات حسابداری</RouterLink>
            و
            <RouterLink :to="{ name: 'treasury', query: { tab: 'accounts' } }" class="text-primary hover:underline">خزانه‌داری</RouterLink>
            مدیریت می‌شوند.
          </p>
        </div>
      </div>

      <FzEmployeeModal v-model:open="empModalOpen" :context="context" :editing="editingEmployee" @saved="loadAll" />
      <FzAdvanceModal v-model:open="advanceModalOpen" :context="context" :employees="employees" @saved="loadTabData" />
      <FzLeaveModal v-model:open="leaveModalOpen" :context="context" :employees="employees" @saved="loadTabData" />
      <FzPayslipPreviewModal v-model:open="previewOpen" :slip-name="previewSlipName" />
      <FzConfirmDialog
        v-model:open="confirmDialog.open"
        :title="confirmDialog.title"
        :description="confirmDialog.description"
        confirm-label="تأیید"
        :loading="payrollBusy"
        :error="actionError"
        @confirm="runConfirmedAction"
      />
    </template>
  </section>
</template>
