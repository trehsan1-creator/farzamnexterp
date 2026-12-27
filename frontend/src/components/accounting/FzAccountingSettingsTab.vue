<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzAccountTree from './FzAccountTree.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzConfirmDialog from '../farzam/FzConfirmDialog.vue'
import {
  accountingError,
  checkPeriodCloseReadiness,
  createAccountingPeriod,
  createCostCenter,
  createPeriodClosingVoucher,
  createTaxTemplate,
  deleteAccountingPeriod,
  getOpeningEntryStatus,
  listAccountingPeriods,
  listPeriodClosingVouchers,
  saveAccountsSettings,
  saveCompanyAccountingDefaults,
  saveFiscalYear,
  validateFiscalYearDraft,
  type AccountingContext,
  type AccountingPeriodRecord,
  type PeriodCloseReadiness,
  type PeriodClosingVoucherRecord
} from '../../services/accountingService'
import { formatJalaliDate, toPersianDigits } from '../../utils/localization'
import {
  formatFiscalYearRangeFa,
  translateAccountName,
  translateCostCenterName,
  translateFiscalYearName
} from '../../utils/accountingLabels'

const props = defineProps<{
  context: AccountingContext
  initialSection?: 'coa' | 'fiscal' | 'defaults' | 'expenses'
}>()

const emit = defineEmits<{
  refresh: []
  openLedger: [accountName: string]
  openOpeningJournal: []
}>()

const section = ref<'coa' | 'fiscal' | 'defaults' | 'expenses'>(props.initialSection ?? 'coa')

const sectionTabs = [
  { id: 'coa' as const, label: 'سرفصل حساب‌ها', icon: 'i-lucide-folder-tree' },
  { id: 'fiscal' as const, label: 'سال مالی و بستن دوره', icon: 'i-lucide-calendar-range' },
  { id: 'defaults' as const, label: 'حساب‌های پیش‌فرض، مالیات و افتتاحیه', icon: 'i-lucide-sliders-horizontal' },
  { id: 'expenses' as const, label: 'دسته‌های هزینه', icon: 'i-lucide-tags' }
]

// Fiscal Year state
const fyModalOpen = ref(false)
const fyName = ref('')
const fyStart = ref('')
const fyEnd = ref('')
const fyShort = ref(false)
const fySaving = ref(false)
const fyError = ref('')

// Accounting Period lock state
const periods = ref<AccountingPeriodRecord[]>([])
const pName = ref('')
const pStart = ref('')
const pEnd = ref('')
const pFreezeUpto = ref(props.context.settings.acc_frozen_upto || '')
const pSaving = ref(false)
const pNotice = ref('')
const pError = ref('')

// 5-Step Period Closing Wizard
const closings = ref<PeriodClosingVoucherRecord[]>([])
const closeModalOpen = ref(false)
const closeStep = ref(1)
const closeFyName = ref('')
const closeAccountHead = ref('')
const closeRemarks = ref('')
const closeReadiness = ref<PeriodCloseReadiness | null>(null)
const closeLoading = ref(false)
const closeSaving = ref(false)
const closeError = ref('')
const closeConfirmOpen = ref(false)

// Company Defaults & Cost Center & Tax Templates
const defaultsForm = ref({
  default_receivable_account: '',
  default_payable_account: '',
  default_income_account: '',
  default_expense_account: '',
  default_inventory_account: '',
  round_off_account: '',
  cost_center: ''
})
const defaultsSaving = ref(false)
const defaultsNotice = ref('')
const defaultsError = ref('')

const ccName = ref('')
const ccParent = ref('')
const ccSaving = ref(false)

const taxKind = ref<'sales' | 'purchase'>('sales')
const taxTitle = ref('')
const taxRate = ref('')
const taxAccount = ref('')
const taxSaving = ref(false)
const taxError = ref('')

const openingStatus = ref({ openingJournalCount: 0, openingGlCount: 0, stockReconciliationOpeningCount: 0 })

const leafAccounts = computed(() =>
  props.context.accounts
    .filter(a => a.is_group === 0 && a.disabled === 0)
    .map(a => ({
      value: a.name,
      label: a.account_number
        ? `${toPersianDigits(a.account_number)} — ${translateAccountName(a.account_name)}`
        : translateAccountName(a.account_name)
    }))
)

const taxAccounts = computed(() =>
  props.context.accounts
    .filter(a => a.is_group === 0 && (a.account_type === 'Tax' || /vat|tax|مالیات/i.test(a.account_name)))
    .map(a => ({ value: a.name, label: translateAccountName(a.account_name) }))
)

const groupCostCenters = computed(() =>
  props.context.costCenters
    .filter(c => c.is_group === 1)
    .map(c => ({ value: c.name, label: translateCostCenterName(c.cost_center_name) }))
)

const expenseCategories = computed(() =>
  props.context.accounts.filter(a => a.root_type === 'Expense' && a.is_group === 0)
)

const activeCostCenters = computed(() =>
  props.context.costCenters
    .filter(c => c.is_group === 0 && c.disabled === 0)
    .map(c => ({ value: c.name, label: translateCostCenterName(c.cost_center_name) }))
)

watch(() => props.context, async (ctx) => {
  defaultsForm.value = {
    default_receivable_account: ctx.defaults.default_receivable_account || '',
    default_payable_account: ctx.defaults.default_payable_account || '',
    default_income_account: ctx.defaults.default_income_account || '',
    default_expense_account: ctx.defaults.default_expense_account || '',
    default_inventory_account: ctx.defaults.default_inventory_account || '',
    round_off_account: ctx.defaults.round_off_account || '',
    cost_center: ctx.defaults.cost_center || ''
  }
  pFreezeUpto.value = ctx.settings.acc_frozen_upto || ''
  ccParent.value = groupCostCenters.value[0]?.value || ''
  taxAccount.value = taxAccounts.value[0]?.value || ''
  if (ctx.company) {
    const [p, c, o] = await Promise.all([
      listAccountingPeriods(ctx.company),
      listPeriodClosingVouchers(ctx.company),
      getOpeningEntryStatus(ctx.company)
    ])
    periods.value = p
    closings.value = c
    openingStatus.value = o
  }
}, { immediate: true })

async function submitFiscalYear() {
  if (fySaving.value) return
  fyError.value = ''
  const issues = validateFiscalYearDraft({ name: fyName.value, year_start_date: fyStart.value, year_end_date: fyEnd.value }, props.context.fiscalYears)
  if (issues.length) {
    fyError.value = issues.join(' ')
    return
  }
  fySaving.value = true
  try {
    await saveFiscalYear({
      year: fyName.value,
      year_start_date: fyStart.value,
      year_end_date: fyEnd.value,
      company: props.context.company,
      is_short_year: fyShort.value ? 1 : 0
    })
    fyModalOpen.value = false
    fyName.value = ''
    fyStart.value = ''
    fyEnd.value = ''
    emit('refresh')
  } catch (error) {
    fyError.value = accountingError(error, 'ایجاد سال مالی انجام نشد.')
  } finally {
    fySaving.value = false
  }
}

async function addAccountingPeriod() {
  if (pSaving.value || !pName.value.trim() || !pStart.value || !pEnd.value) return
  pError.value = ''
  pNotice.value = ''
  pSaving.value = true
  try {
    await createAccountingPeriod({
      period_name: pName.value,
      start_date: pStart.value,
      end_date: pEnd.value,
      company: props.context.company,
      closed_document_types: ['Sales Invoice', 'Purchase Invoice', 'Payment Entry', 'Journal Entry']
    })
    pName.value = ''
    pStart.value = ''
    pEnd.value = ''
    pNotice.value = 'محدودیت ثبت اسناد در دوره مالی ایجاد شد.'
    periods.value = await listAccountingPeriods(props.context.company)
  } catch (error) {
    pError.value = accountingError(error, 'ایجاد محدودیت دوره مالی انجام نشد.')
  } finally {
    pSaving.value = false
  }
}

async function removePeriod(name: string) {
  try {
    await deleteAccountingPeriod(name)
    periods.value = await listAccountingPeriods(props.context.company)
  } catch (error) {
    pError.value = accountingError(error, 'حذف دوره مالی انجام نشد.')
  }
}

async function saveFreezeDate() {
  pError.value = ''
  pNotice.value = ''
  pSaving.value = true
  try {
    await saveAccountsSettings({ acc_frozen_upto: pFreezeUpto.value || null })
    pNotice.value = 'تاریخ قفل ثبت اسناد در Accounts Settings به‌روزرسانی شد.'
    emit('refresh')
  } catch (error) {
    pError.value = accountingError(error, 'ذخیره تاریخ قفل انجام نشد.')
  } finally {
    pSaving.value = false
  }
}

function openClosingWizard() {
  closeStep.value = 1
  closeFyName.value = props.context.fiscalYears[0]?.name || ''
  closeAccountHead.value = ''
  closeRemarks.value = ''
  closeReadiness.value = null
  closeError.value = ''
  closeModalOpen.value = true
}

async function runReadinessCheck() {
  const fy = props.context.fiscalYears.find(f => f.name === closeFyName.value)
  if (!fy) return
  closeLoading.value = true
  closeError.value = ''
  try {
    closeReadiness.value = await checkPeriodCloseReadiness(props.context.company, fy, props.context.accounts)
    if (!closeAccountHead.value && closeReadiness.value.equityClosingAccounts.length) {
      const retained = closeReadiness.value.equityClosingAccounts.find(a => /retained|سود انباشته/i.test(a.account_name))
      closeAccountHead.value = retained?.name || closeReadiness.value.equityClosingAccounts[0]!.name
    }
    closeStep.value = 2
  } catch (error) {
    closeError.value = accountingError(error, 'بررسی آمادگی بستن سال مالی انجام نشد.')
  } finally {
    closeLoading.value = false
  }
}

async function confirmCreateClosing() {
  if (!closeReadiness.value || !closeAccountHead.value || !closeRemarks.value.trim()) {
    closeError.value = 'حساب بستن دوره و شرح عملیات الزامی هستند.'
    return
  }
  closeSaving.value = true
  closeError.value = ''
  try {
    await createPeriodClosingVoucher({
      company: props.context.company,
      fiscal_year: closeReadiness.value.fiscalYear.name,
      period_start_date: closeReadiness.value.fiscalYear.year_start_date,
      period_end_date: closeReadiness.value.fiscalYear.year_end_date,
      closing_account_head: closeAccountHead.value,
      remarks: closeRemarks.value,
      submit: false
    })
    closeConfirmOpen.value = false
    closeModalOpen.value = false
    closings.value = await listPeriodClosingVouchers(props.context.company)
  } catch (error) {
    closeError.value = accountingError(error, 'ایجاد پیش‌نویس سند بستن دوره انجام نشد.')
  } finally {
    closeSaving.value = false
  }
}

async function saveDefaults() {
  defaultsSaving.value = true
  defaultsNotice.value = ''
  defaultsError.value = ''
  try {
    await saveCompanyAccountingDefaults(props.context.company, defaultsForm.value)
    defaultsNotice.value = 'حساب‌های پیش‌فرض شرکت در ERPNext ذخیره شد.'
    emit('refresh')
  } catch (error) {
    defaultsError.value = accountingError(error, 'ذخیره حساب‌های پیش‌فرض انجام نشد.')
  } finally {
    defaultsSaving.value = false
  }
}

async function addCostCenter() {
  if (ccSaving.value || !ccName.value.trim() || !ccParent.value) return
  ccSaving.value = true
  try {
    await createCostCenter({
      company: props.context.company,
      cost_center_name: ccName.value.trim(),
      parent_cost_center: ccParent.value,
      is_group: 0
    })
    ccName.value = ''
    emit('refresh')
  } catch (error) {
    defaultsError.value = accountingError(error, 'ایجاد مرکز هزینه انجام نشد.')
  } finally {
    ccSaving.value = false
  }
}

async function addTaxTemplate() {
  taxError.value = ''
  const rateNum = Number(taxRate.value)
  if (!taxTitle.value.trim() || !taxAccount.value || !Number.isFinite(rateNum) || rateNum < 0) {
    taxError.value = 'عنوان، حساب مالیاتی و نرخ معتبر وارد کنید.'
    return
  }
  taxSaving.value = true
  try {
    await createTaxTemplate({
      kind: taxKind.value,
      company: props.context.company,
      title: taxTitle.value,
      account_head: taxAccount.value,
      rate: rateNum,
      description: taxTitle.value
    })
    taxTitle.value = ''
    taxRate.value = ''
    emit('refresh')
  } catch (error) {
    taxError.value = accountingError(error, 'ایجاد الگوی مالیات انجام نشد.')
  } finally {
    taxSaving.value = false
  }
}
</script>

<template>
  <div class="space-y-4" data-testid="accounting-settings-tab">
    <div class="flex flex-wrap gap-2">
      <UButton
        v-for="tab in sectionTabs"
        :key="tab.id"
        :icon="tab.icon"
        :color="section === tab.id ? 'primary' : 'neutral'"
        :variant="section === tab.id ? 'soft' : 'outline'"
        size="sm"
        class="fz-touch-target"
        :data-testid="`settings-subtab-${tab.id}`"
        @click="section = tab.id"
      >
        {{ tab.label }}
      </UButton>
    </div>

    <!-- Sub-tab 1: Chart of Accounts -->
    <FzAccountTree
      v-if="section === 'coa'"
      class="fz-content-in"
      :context="context"
      @refresh="emit('refresh')"
      @open-ledger="acc => emit('openLedger', acc)"
    />

    <!-- Sub-tab 2: Fiscal Years, Period Locks & Closing Wizard -->
    <div v-else-if="section === 'fiscal'" class="fz-content-in space-y-4" data-testid="accounting-fiscal-section">
      <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-highlighted">سال‌های مالی (Fiscal Year)</h3>
            <p class="text-xs text-muted">تاریخ شروع و پایان سال مالی کاملاً قابل تنظیم است و هم‌پوشانی بررسی می‌شود.</p>
          </div>
          <UButton v-if="context.permissions.canCreateFy" color="primary" size="sm" icon="i-lucide-plus" class="fz-touch-target" @click="fyModalOpen = true">
            سال مالی جدید
          </UButton>
        </div>

        <ul class="divide-y divide-default text-sm">
          <li v-for="fy in context.fiscalYears" :key="fy.name" class="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div>
              <p class="font-semibold text-highlighted">{{ translateFiscalYearName(fy.name, fy.year_start_date, fy.year_end_date) }}</p>
              <p class="text-xs text-muted">{{ formatFiscalYearRangeFa(fy.year_start_date, fy.year_end_date) }}</p>
            </div>
            <UBadge :color="fy.disabled ? 'neutral' : 'success'" variant="subtle">{{ fy.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
          </li>
        </ul>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <h3 class="text-sm font-bold text-highlighted">قفل کردن تاریخ ثبت اسناد</h3>
          <p class="text-xs text-muted">مستند به <bdi dir="ltr">Accounts Settings.acc_frozen_upto</bdi>؛ ثبت اسناد قبل از این تاریخ محدود می‌شود.</p>
          <UAlert v-if="pError" color="error" variant="subtle" :description="pError" />
          <UAlert v-if="pNotice" color="success" variant="subtle" :description="pNotice" />
          <div class="flex flex-wrap items-end gap-2">
            <UFormField label="قفل تا تاریخ" class="min-w-44 flex-1">
              <FzDateInput v-model="pFreezeUpto" />
            </UFormField>
            <UButton v-if="context.permissions.canWriteSettings" color="primary" class="fz-touch-target" :loading="pSaving" @click="saveFreezeDate">
              ذخیره
            </UButton>
          </div>

          <hr class="border-default" />
          <h4 class="text-xs font-semibold text-highlighted">محدودیت دوره مالی (Accounting Period)</h4>
          <div class="grid gap-2 sm:grid-cols-3">
            <UInput v-model="pName" placeholder="نام دوره (مثلاً پاییز ۱۴۰۵)" :ui="{ base: 'min-h-10' }" />
            <FzDateInput v-model="pStart" />
            <FzDateInput v-model="pEnd" />
          </div>
          <UButton v-if="context.permissions.canWriteSettings" color="neutral" variant="outline" size="sm" icon="i-lucide-lock" :loading="pSaving" @click="addAccountingPeriod">
            ایجاد قفل دوره
          </UButton>
          <ul v-if="periods.length" class="divide-y divide-default text-xs">
            <li v-for="period in periods" :key="period.name" class="flex items-center justify-between gap-2 py-2">
              <span><strong>{{ period.period_name }}</strong> — {{ formatJalaliDate(period.start_date) }} تا {{ formatJalaliDate(period.end_date) }}</span>
              <UButton v-if="context.permissions.canWriteSettings" icon="i-lucide-trash-2" color="error" variant="ghost" size="xs" @click="removePeriod(period.name)" />
            </li>
          </ul>
        </div>

        <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-highlighted">بستن سال مالی (Period Closing Voucher)</h3>
              <p class="text-xs text-muted">فرآیند ۵ مرحله‌ای کنترل آمادگی؛ بدون تأیید مالک هیچ سال مالی واقعی بسته نمی‌شود.</p>
            </div>
            <UButton v-if="context.permissions.canCreatePcv" color="warning" variant="soft" size="sm" icon="i-lucide-shield-check" @click="openClosingWizard">
              شروع بررسی بستن سال
            </UButton>
          </div>
          <ul v-if="closings.length" class="divide-y divide-default text-xs">
            <li v-for="c in closings" :key="c.name" class="flex items-center justify-between gap-2 py-2">
              <div>
                <p class="font-semibold text-highlighted"><bdi dir="ltr">{{ c.name }}</bdi> · {{ translateFiscalYearName(c.fiscal_year) }}</p>
                <p class="text-muted">{{ translateAccountName(c.closing_account_head) }}</p>
              </div>
              <UBadge :color="c.docstatus === 1 ? 'primary' : 'neutral'" variant="subtle">
                {{ c.docstatus === 0 ? 'پیش‌نویس' : c.docstatus === 2 ? 'لغوشده' : 'ثبت‌شده' }}
              </UBadge>
            </li>
          </ul>
          <p v-else class="text-xs text-muted">هنوز سند بستن دوره‌ای ثبت نشده است.</p>
        </div>
      </div>
    </div>

    <!-- Sub-tab 3: Defaults, Cost Centers, Tax Templates & Opening Balance -->
    <div v-else-if="section === 'defaults'" class="fz-content-in space-y-4">
      <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-bold text-highlighted">حساب‌های پیش‌فرض شرکت</h3>
          <UButton v-if="context.permissions.canWriteCompany" color="primary" size="sm" :loading="defaultsSaving" @click="saveDefaults">
            ذخیره تنظیمات
          </UButton>
        </div>
        <UAlert v-if="defaultsError" color="error" variant="subtle" :description="defaultsError" />
        <UAlert v-if="defaultsNotice" color="success" variant="subtle" :description="defaultsNotice" />
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <UFormField label="حساب دریافتنی پیش‌فرض">
            <USelectMenu v-model="defaultsForm.default_receivable_account" :items="leafAccounts" value-key="value" label-key="label" class="min-h-10 w-full" />
          </UFormField>
          <UFormField label="حساب پرداختنی پیش‌فرض">
            <USelectMenu v-model="defaultsForm.default_payable_account" :items="leafAccounts" value-key="value" label-key="label" class="min-h-10 w-full" />
          </UFormField>
          <UFormField label="حساب درآمد پیش‌فرض">
            <USelectMenu v-model="defaultsForm.default_income_account" :items="leafAccounts" value-key="value" label-key="label" class="min-h-10 w-full" />
          </UFormField>
          <UFormField label="حساب هزینه / بهای تمام‌شده پیش‌فرض">
            <USelectMenu v-model="defaultsForm.default_expense_account" :items="leafAccounts" value-key="value" label-key="label" class="min-h-10 w-full" />
          </UFormField>
          <UFormField label="حساب موجودی کالا">
            <USelectMenu v-model="defaultsForm.default_inventory_account" :items="leafAccounts" value-key="value" label-key="label" class="min-h-10 w-full" />
          </UFormField>
          <UFormField label="مرکز هزینه پیش‌فرض">
            <USelect v-model="defaultsForm.cost_center" :items="activeCostCenters" class="min-h-10 w-full" />
          </UFormField>
        </div>
        <p class="text-xs text-muted">
          حساب بانکی، صندوق و روش‌های پرداخت از بخش
          <RouterLink :to="{ name: 'treasury', query: { tab: 'settings' } }" class="text-primary hover:underline">تنظیمات خزانه‌داری</RouterLink>
          مدیریت می‌شوند تا تنها یک مرجع معتبر وجود داشته باشد.
        </p>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <h3 class="text-sm font-bold text-highlighted">مراکز هزینه (Cost Center)</h3>
          <ul class="divide-y divide-default text-sm">
            <li v-for="cc in context.costCenters" :key="cc.name" class="flex items-center justify-between py-2">
              <span :class="cc.is_group ? 'font-semibold' : ''">{{ translateCostCenterName(cc.cost_center_name) }}</span>
              <UBadge color="neutral" variant="subtle" size="xs">{{ cc.is_group ? 'گروه' : 'عملیاتی' }}</UBadge>
            </li>
          </ul>
          <div v-if="context.permissions.canCreateAccount" class="flex flex-wrap gap-2">
            <UInput v-model="ccName" placeholder="نام مرکز هزینه جدید" class="flex-1" :ui="{ base: 'min-h-10' }" />
            <UButton color="neutral" variant="outline" size="sm" :loading="ccSaving" @click="addCostCenter">افزودن</UButton>
          </div>
        </div>

        <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
          <h3 class="text-sm font-bold text-highlighted">وضعیت مانده افتتاحیه</h3>
          <dl class="grid grid-cols-3 gap-2 text-center">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)] p-2.5">
              <dt class="text-[11px] text-muted">سند افتتاحیه</dt>
              <dd class="mt-1 text-base font-bold tabular-nums">{{ toPersianDigits(openingStatus.openingJournalCount) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)] p-2.5">
              <dt class="text-[11px] text-muted">ردیف GL افتتاحیه</dt>
              <dd class="mt-1 text-base font-bold tabular-nums">{{ toPersianDigits(openingStatus.openingGlCount) }}</dd>
            </div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)] p-2.5">
              <dt class="text-[11px] text-muted">افتتاحیه انبار</dt>
              <dd class="mt-1 text-base font-bold tabular-nums">{{ toPersianDigits(openingStatus.stockReconciliationOpeningCount) }}</dd>
            </div>
          </dl>
          <p class="text-xs text-muted">پیش از ثبت مانده افتتاحیه واقعی، مطمئن شوید قبلاً از مسیر انبار یا سند دیگر ثبت نشده باشد.</p>
          <div class="flex flex-wrap gap-2">
            <UButton v-if="context.permissions.canCreateJournal" color="neutral" variant="outline" size="sm" icon="i-lucide-file-plus-2" @click="emit('openOpeningJournal')">
              ثبت سند افتتاحیه (Journal Entry)
            </UButton>
            <UButton :to="{ name: 'inventory', query: { tab: 'operations' } }" color="neutral" variant="ghost" size="sm">
              موجودی اولیه انبار
            </UButton>
          </div>
        </div>
      </div>

      <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
        <h3 class="text-sm font-bold text-highlighted">الگوهای مالیات خرید و فروش (بدون نرخ ثابت در کد)</h3>
        <div class="grid gap-4 md:grid-cols-2">
          <div>
            <p class="mb-2 text-xs font-semibold text-muted">فروش (Sales Tax Templates)</p>
            <ul v-if="context.salesTaxTemplates.length" class="divide-y divide-default text-sm">
              <li v-for="t in context.salesTaxTemplates" :key="t.name" class="flex items-center justify-between py-2">
                <span>{{ t.title }}</span>
                <UBadge :color="t.disabled ? 'neutral' : 'success'" variant="subtle" size="xs">{{ t.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
              </li>
            </ul>
            <p v-else class="text-xs text-muted">الگویی تعریف نشده است.</p>
          </div>
          <div>
            <p class="mb-2 text-xs font-semibold text-muted">خرید (Purchase Tax Templates)</p>
            <ul v-if="context.purchaseTaxTemplates.length" class="divide-y divide-default text-sm">
              <li v-for="t in context.purchaseTaxTemplates" :key="t.name" class="flex items-center justify-between py-2">
                <span>{{ t.title }}</span>
                <UBadge :color="t.disabled ? 'neutral' : 'success'" variant="subtle" size="xs">{{ t.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
              </li>
            </ul>
            <p v-else class="text-xs text-muted">الگویی تعریف نشده است.</p>
          </div>
        </div>
        <UAlert v-if="taxError" color="error" variant="subtle" :description="taxError" />
        <div v-if="context.permissions.canWriteSettings && taxAccounts.length" class="grid gap-2 border-t border-default pt-3 sm:grid-cols-5">
          <USelect v-model="taxKind" :items="[{ value: 'sales', label: 'فروش' }, { value: 'purchase', label: 'خرید' }]" class="min-h-10" />
          <UInput v-model="taxTitle" placeholder="عنوان الگو" :ui="{ base: 'min-h-10' }" />
          <UInput v-model="taxRate" inputmode="decimal" dir="ltr" placeholder="نرخ ٪" :ui="{ base: 'min-h-10' }" />
          <USelect v-model="taxAccount" :items="taxAccounts" class="min-h-10" />
          <UButton color="neutral" variant="outline" :loading="taxSaving" @click="addTaxTemplate">تعریف الگوی مالیات</UButton>
        </div>
      </div>
    </div>

    <!-- Sub-tab 4: Expense Categories -->
    <div v-else class="fz-content-in rounded-fz-panel border border-default bg-default p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-highlighted">دسته‌های هزینه (متصل به حساب‌های هزینه ERPNext)</h3>
          <p class="text-xs text-muted">هر دستهٔ هزینه یک حساب برگ واقعی در شاخهٔ هزینه‌ها است. هیچ دسته‌ای در کد ثابت نشده است.</p>
        </div>
        <UButton color="neutral" variant="outline" size="sm" @click="section = 'coa'">مدیریت در درخت حساب‌ها</UButton>
      </div>
      <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="acc in expenseCategories" :key="acc.name" class="flex items-center justify-between rounded-fz-control border border-default bg-[var(--ui-bg-muted)] px-3 py-2">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-highlighted">{{ translateAccountName(acc.account_name) }}</p>
            <p class="truncate text-[11px] text-muted">{{ translateAccountName(acc.parent_account) }}</p>
          </div>
          <UBadge :color="acc.disabled ? 'neutral' : 'success'" variant="subtle" size="xs">{{ acc.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
        </div>
      </div>
    </div>

    <!-- New Fiscal Year Modal -->
    <UModal v-model:open="fyModalOpen" title="تعریف سال مالی جدید" description="از تعریف سال‌های مالی هم‌پوشان جلوگیری می‌شود." :ui="{ content: 'sm:max-w-md' }">
      <template #body>
        <div class="space-y-3">
          <UAlert v-if="fyError" color="error" variant="subtle" :description="fyError" />
          <UFormField label="نام سال مالی" required>
            <UInput v-model="fyName" placeholder="مثلاً 1406 یا 2027-2028" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="تاریخ شروع" required>
            <FzDateInput v-model="fyStart" />
          </UFormField>
          <UFormField label="تاریخ پایان" required>
            <FzDateInput v-model="fyEnd" />
          </UFormField>
          <USwitch v-model="fyShort" label="سال مالی کوتاه (کمتر از ۱۲ ماه)" />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" @click="fyModalOpen = false">انصراف</UButton>
          <UButton color="primary" :loading="fySaving" @click="submitFiscalYear">ثبت سال مالی</UButton>
        </div>
      </template>
    </UModal>

    <!-- 5-Step Period Closing Wizard Modal -->
    <UModal v-model:open="closeModalOpen" title="فرآیند بستن سال مالی" :ui="{ content: 'sm:max-w-xl' }">
      <template #body>
        <div class="space-y-4">
          <UAlert v-if="closeError" color="error" variant="subtle" :description="closeError" />
          <p class="text-xs text-muted">مرحله {{ toPersianDigits(closeStep) }} از ۵ — ایجاد پیش‌نویس Period Closing Voucher بدون بستن قطعی تا تأیید نهایی حسابدار/مالک.</p>

          <template v-if="closeStep === 1">
            <UFormField label="انتخاب سال مالی">
              <USelect v-model="closeFyName" :items="context.fiscalYears.map(f => ({ value: f.name, label: translateFiscalYearName(f.name, f.year_start_date, f.year_end_date) }))" class="min-h-11 w-full" />
            </UFormField>
            <UButton color="primary" :loading="closeLoading" @click="runReadinessCheck">بررسی وضعیت اسناد و تنظیمات</UButton>
          </template>

          <template v-else-if="closeReadiness">
            <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div class="rounded border border-default p-2">پیش‌نویس فروش: <strong>{{ toPersianDigits(closeReadiness.draftSalesInvoices) }}</strong></div>
              <div class="rounded border border-default p-2">پیش‌نویس خرید: <strong>{{ toPersianDigits(closeReadiness.draftPurchaseInvoices) }}</strong></div>
              <div class="rounded border border-default p-2">پیش‌نویس پرداخت: <strong>{{ toPersianDigits(closeReadiness.draftPayments) }}</strong></div>
              <div class="rounded border border-default p-2">پیش‌نویس سند: <strong>{{ toPersianDigits(closeReadiness.draftJournalEntries) }}</strong></div>
              <div class="rounded border border-default p-2">تراکنش نامغایر: <strong>{{ toPersianDigits(closeReadiness.unreconciledBankTx) }}</strong></div>
              <div class="rounded border border-default p-2">موجودی منفی: <strong>{{ toPersianDigits(closeReadiness.stockNegativeBins) }}</strong></div>
            </div>
            <UAlert v-if="closeReadiness.issues.length" color="error" variant="subtle" :description="closeReadiness.issues.join(' ')" />
            <UAlert v-if="closeReadiness.warnings.length" color="warning" variant="subtle" :description="closeReadiness.warnings.join(' ')" />
            <UFormField label="حساب حقوق مالکانه بستن دوره" required>
              <USelectMenu v-model="closeAccountHead" :items="closeReadiness.equityClosingAccounts.map(a => ({ value: a.name, label: translateAccountName(a.account_name) }))" value-key="value" label-key="label" class="min-h-11 w-full" />
            </UFormField>
            <UFormField label="شرح سند بستن سال" required>
              <UTextarea v-model="closeRemarks" :rows="2" placeholder="تأیید و یادداشت حسابدار برای بستن سال مالی" class="w-full" />
            </UFormField>
          </template>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" @click="closeModalOpen = false">انصراف</UButton>
          <UButton v-if="closeStep > 1 && closeReadiness && !closeReadiness.issues.length" color="warning" @click="closeConfirmOpen = true">
            ایجاد پیش‌نویس سند بستن
          </UButton>
        </div>
      </template>
    </UModal>

    <FzConfirmDialog
      v-model:open="closeConfirmOpen"
      title="تأیید ایجاد پیش‌نویس بستن سال"
      confirm-color="primary"
      description="فقط یک پیش‌نویس Period Closing Voucher ایجاد می‌شود و هیچ سال مالی واقعی به‌صورت خودکار بسته نمی‌شود."
      confirm-label="ایجاد پیش‌نویس"
      :loading="closeSaving"
      :error="closeError"
      @confirm="confirmCreateClosing"
    />
  </div>
</template>
