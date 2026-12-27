<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import { useAuth } from '../composables/useAuth'
import { useFarzamTheme } from '../composables/useFarzamTheme'
import {
  SETTINGS_SECTIONS,
  SUGGESTED_FARZAM_ROLES,
  checkUserToggleSafety,
  filterSettingsSections,
  getPreferredDisplayCurrency,
  getSettingsPermissions,
  loadCommerceSettings,
  loadFinanceSettings,
  loadGeneralSettings,
  loadHrSettingsSummary,
  loadInventorySettings,
  loadOrganizationSettings,
  loadPrintSettings,
  loadSystemStatus,
  loadTreasurySummary,
  loadUsersSettings,
  saveOrganizationSettings,
  setPreferredDisplayCurrency,
  toggleUserEnabled,
  triggerStandardPasswordReset,
  type OrganizationSettingsData,
  type SettingsSectionId,
  type UserSummaryRow
} from '../services/settingsService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'
import { stripCompanyAbbr } from '../utils/accountingLabels'

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const { isDark, toggleTheme } = useFarzamTheme()

const permissions = ref<Record<SettingsSectionId, boolean>>({
  organization: true, users: false, general: true, finance: false,
  commerce: false, inventory: false, treasury: false, hr: false, print: true, system: true
})
const permsLoaded = ref(false)
const searchQuery = ref('')

const activeSectionId = computed<SettingsSectionId | null>(() => {
  const param = String(route.params.section ?? '') as SettingsSectionId
  return SETTINGS_SECTIONS.some(s => s.id === param) ? param : null
})

const activeSectionMeta = computed(() =>
  SETTINGS_SECTIONS.find(s => s.id === activeSectionId.value) ?? null
)

const permittedSections = computed(() =>
  SETTINGS_SECTIONS.filter(s => permissions.value[s.id])
)

const filteredSections = computed(() =>
  filterSettingsSections(permittedSections.value, searchQuery.value)
)

const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const notice = ref('')

// Section states (lazy-loaded ONLY when active)
const org = ref<OrganizationSettingsData | null>(null)
const orgDraft = reactive({ tax_id: '', registration_details: '', phone_no: '', email: '', website: '' })
const orgDirty = computed(() => {
  if (!org.value) return false
  return orgDraft.tax_id !== org.value.tax_id
    || orgDraft.registration_details !== org.value.registration_details
    || orgDraft.phone_no !== org.value.phone_no
    || orgDraft.email !== org.value.email
    || orgDraft.website !== org.value.website
})

const usersData = ref<{ users: UserSummaryRow[]; roleProfiles: string[]; activeSystemManagers: number; canWrite: boolean } | null>(null)
const generalData = ref<Awaited<ReturnType<typeof loadGeneralSettings>> | null>(null)
const displayCurrency = ref<'toman' | 'rial'>(getPreferredDisplayCurrency())
const financeData = ref<Awaited<ReturnType<typeof loadFinanceSettings>> | null>(null)
const commerceData = ref<Awaited<ReturnType<typeof loadCommerceSettings>> | null>(null)
const inventoryData = ref<Awaited<ReturnType<typeof loadInventorySettings>> | null>(null)
const treasuryData = ref<Awaited<ReturnType<typeof loadTreasurySummary>> | null>(null)
const hrData = ref<Awaited<ReturnType<typeof loadHrSettingsSummary>> | null>(null)
const printData = ref<Awaited<ReturnType<typeof loadPrintSettings>> | null>(null)
const systemData = ref<Awaited<ReturnType<typeof loadSystemStatus>> | null>(null)

// Confirmation dialog for sensitive operations
const confirmState = reactive<{
  open: boolean
  title: string
  description: string
  action: (() => Promise<void>) | null
}>({ open: false, title: '', description: '', action: null })

async function loadActiveSection(sec: SettingsSectionId | null) {
  if (!sec) return
  loading.value = true
  loadError.value = ''
  notice.value = ''
  try {
    if (sec === 'organization') {
      const data = await loadOrganizationSettings()
      org.value = data
      if (data) {
        orgDraft.tax_id = data.tax_id
        orgDraft.registration_details = data.registration_details
        orgDraft.phone_no = data.phone_no
        orgDraft.email = data.email
        orgDraft.website = data.website
      }
    } else if (sec === 'users') {
      usersData.value = await loadUsersSettings()
    } else if (sec === 'general') {
      generalData.value = await loadGeneralSettings()
    } else if (sec === 'finance') {
      financeData.value = await loadFinanceSettings()
    } else if (sec === 'commerce') {
      commerceData.value = await loadCommerceSettings()
    } else if (sec === 'inventory') {
      inventoryData.value = await loadInventorySettings()
    } else if (sec === 'treasury') {
      treasuryData.value = await loadTreasurySummary()
    } else if (sec === 'hr') {
      hrData.value = await loadHrSettingsSummary().catch(() => ({
        installed: false, departmentsCount: 0, designationsCount: 0, componentsCount: 0,
        periodsCount: 0, activeStructuresCount: 0, payrollPayableLabel: '—',
        advanceAccountLabel: '—', hasHolidayList: false
      }))
    } else if (sec === 'print') {
      printData.value = await loadPrintSettings()
    } else if (sec === 'system') {
      systemData.value = await loadSystemStatus()
    }
  } catch {
    loadError.value = 'اطلاعات این بخش در دسترس نیست یا دسترسی شما کافی نیست.'
  } finally {
    loading.value = false
  }
}

function askSaveOrganization() {
  if (!org.value || !orgDirty.value) return
  confirmState.title = 'ذخیره اطلاعات سازمان'
  confirmState.description = 'این اطلاعات روی فاکتورها، فیش‌های حقوقی و گزارش‌های جدید اعمال می‌شود و محتوای اسناد تاریخی تأییدشده را بدون کنترل تغییر نمی‌دهد.'
  confirmState.action = async () => {
    if (!org.value) return
    await saveOrganizationSettings(org.value.name, {
      tax_id: orgDraft.tax_id,
      registration_details: orgDraft.registration_details,
      phone_no: orgDraft.phone_no,
      email: orgDraft.email,
      website: orgDraft.website
    })
    await loadActiveSection('organization')
    notice.value = 'اطلاعات سازمان با موفقیت ذخیره شد.'
  }
  confirmState.open = true
}

function askToggleUser(u: UserSummaryRow) {
  if (!usersData.value) return
  const nextEnabled = u.enabled !== 1
  const err = checkUserToggleSafety({
    targetEmail: u.email,
    currentUserEmail: auth.user.value || '',
    targetIsSystemManager: u.roles.includes('System Manager'),
    activeSystemManagerCount: usersData.value.activeSystemManagers,
    nextEnabled
  })
  if (err) {
    loadError.value = err
    return
  }
  confirmState.title = nextEnabled ? 'فعال‌سازی کاربر' : 'غیرفعال‌سازی کاربر'
  confirmState.description = `آیا از ${nextEnabled ? 'فعال' : 'غیرفعال'} کردن حساب «${u.full_name}» مطمئن هستید؟`
  confirmState.action = async () => {
    await toggleUserEnabled(u.name, nextEnabled)
    await loadActiveSection('users')
    notice.value = `وضعیت کاربر «${u.full_name}» به‌روز شد.`
  }
  confirmState.open = true
}

function askPasswordReset(u: UserSummaryRow) {
  confirmState.title = 'ارسال بازیابی رمز عبور'
  confirmState.description = `فرآیند استاندارد بازیابی رمز عبور Frappe برای «${u.email}» آغاز شود؟`
  confirmState.action = async () => {
    await triggerStandardPasswordReset(u.name)
    notice.value = `درخواست استاندارد بازیابی رمز برای «${u.email}» ارسال شد.`
  }
  confirmState.open = true
}

async function runConfirmed() {
  if (!confirmState.action) return
  saving.value = true
  loadError.value = ''
  try {
    await confirmState.action()
    confirmState.open = false
  } catch {
    loadError.value = 'انجام عملیات انجام نشد. مجوز یا ارتباط با سرور را بررسی کنید.'
  } finally {
    saving.value = false
  }
}

function updateDisplayCurrency(unit: 'toman' | 'rial') {
  displayCurrency.value = unit
  setPreferredDisplayCurrency(unit)
  notice.value = `واحد نمایش ترجیحی روی «${unit === 'toman' ? 'تومان' : 'ریال'}» تنظیم شد (ارز پایه ERPNext تغییری نمی‌کند).`
}

function openSection(id: SettingsSectionId) {
  void router.push({ name: 'settings-section', params: { section: id } })
}

// Unsaved-changes guard
onBeforeRouteLeave(() => {
  if (activeSectionId.value === 'organization' && orgDirty.value) {
    return window.confirm('تغییرات ذخیره‌نشده در اطلاعات سازمان وجود دارد. خارج می‌شوید؟')
  }
  return true
})

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (activeSectionId.value === 'organization' && orgDirty.value) {
    e.preventDefault()
    e.returnValue = ''
  }
}

watch(activeSectionId, (sec) => {
  void loadActiveSection(sec)
})

onMounted(async () => {
  window.addEventListener('beforeunload', onBeforeUnload)
  permissions.value = await getSettingsPermissions()
  permsLoaded.value = true
  if (activeSectionId.value) {
    await loadActiveSection(activeSectionId.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <section class="min-w-0 space-y-4" data-testid="settings-page">
    <!-- Header -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="h-6 w-1 rounded-full bg-primary" aria-hidden="true" />
          <h1 class="text-xl font-bold text-highlighted sm:text-2xl">
            {{ activeSectionMeta ? activeSectionMeta.title : 'مرکز تنظیمات' }}
          </h1>
        </div>
        <p class="mt-1 text-xs text-muted">
          {{ activeSectionMeta ? activeSectionMeta.description : 'یک مرکز تنظیمات یکپارچه و متصل به منابع معتبر ERPNext و HRMS' }}
        </p>
      </div>
      <UButton v-if="activeSectionMeta" :to="{ name: 'settings' }" color="neutral" variant="outline" size="sm" icon="i-lucide-chevron-right" class="fz-touch-target">
        همه دسته‌ها
      </UButton>
    </div>

    <UAlert v-if="notice" color="success" variant="subtle" :description="notice" />
    <UAlert v-if="loadError" role="alert" color="error" variant="subtle" :description="loadError" />

    <!-- HUB INDEX (/app/settings) -->
    <template v-if="!activeSectionId">
      <div class="rounded-fz-panel border border-default bg-default p-3">
        <UInput v-model="searchQuery" icon="i-lucide-search" placeholder="جستجو در تنظیمات (مثلاً مالیات، کاربر، تاریخ، چاپ)…" class="w-full" :ui="{ base: 'min-h-11' }" data-testid="settings-search" />
      </div>

      <div v-if="filteredSections.length" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="settings-hub-grid">
        <button
          v-for="sec in filteredSections"
          :key="sec.id"
          type="button"
          class="group flex flex-col justify-between rounded-fz-panel border border-default bg-default p-4 text-start transition-colors hover:border-primary/50"
          :data-testid="`settings-card-${sec.id}`"
          @click="openSection(sec.id)"
        >
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="flex size-9 shrink-0 items-center justify-center rounded-fz-control bg-[var(--ui-bg-muted)] text-primary">
                  <UIcon :name="sec.icon" class="size-4.5" aria-hidden="true" />
                </span>
                <h2 class="text-sm font-bold text-highlighted group-hover:text-primary">{{ sec.title }}</h2>
              </div>
              <UIcon name="i-lucide-chevron-left" class="size-4 text-muted opacity-60 group-hover:opacity-100" aria-hidden="true" />
            </div>
            <p class="text-xs leading-relaxed text-muted">{{ sec.description }}</p>
          </div>
          <div v-if="sec.sensitive" class="mt-3">
            <UBadge color="warning" variant="subtle" size="xs">حساس · نیازمند مجوز</UBadge>
          </div>
        </button>
      </div>
      <div v-else class="rounded-fz-panel border border-dashed border-default p-10 text-center text-sm text-muted">
        تنظیماتی مطابق جستجوی شما یافت نشد.
      </div>
    </template>

    <!-- SUBPAGE LAYOUT (/app/settings/:section) -->
    <div v-else class="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <!-- Desktop Side Category Rail -->
      <aside class="hidden lg:block">
        <nav class="space-y-1 rounded-fz-panel border border-default bg-default p-2" aria-label="دسته‌های تنظیمات">
          <RouterLink
            v-for="sec in permittedSections"
            :key="sec.id"
            :to="{ name: 'settings-section', params: { section: sec.id } }"
            class="flex items-center gap-2 rounded-fz-control px-3 py-2 text-xs font-medium transition-colors"
            :class="sec.id === activeSectionId ? 'bg-primary/10 text-primary font-semibold' : 'text-muted hover:bg-[var(--ui-bg-muted)] hover:text-highlighted'"
          >
            <UIcon :name="sec.icon" class="size-4 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ sec.title }}</span>
          </RouterLink>
        </nav>
      </aside>

      <!-- Active Category Content -->
      <div class="min-w-0 space-y-4">
        <div v-if="loading" class="h-48 animate-pulse rounded-fz-panel border border-default bg-default/60" />

        <!-- 1. ORGANIZATION -->
        <div v-else-if="activeSectionId === 'organization' && org" class="rounded-fz-panel border border-default bg-default p-4 sm:p-5 space-y-4" data-testid="settings-section-organization">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
            <div>
              <h2 class="text-base font-bold text-highlighted">{{ org.name }}</h2>
              <p class="text-xs text-muted">ارز پایه (تغییرناپذیر): <strong>{{ org.default_currency }}</strong> · کشور: <strong>{{ org.country }}</strong></p>
            </div>
            <UBadge v-if="!org.canWrite" color="neutral" variant="subtle" size="xs">فقط‌خواندنی</UBadge>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="شناسه ملی / مالیاتی">
              <UInput v-model="orgDraft.tax_id" :disabled="!org.canWrite" dir="ltr" placeholder="ثبت نشده" :ui="{ base: 'min-h-10' }" />
            </UFormField>
            <UFormField label="شماره ثبت / جزئیات ثبتی">
              <UInput v-model="orgDraft.registration_details" :disabled="!org.canWrite" placeholder="ثبت نشده" :ui="{ base: 'min-h-10' }" />
            </UFormField>
            <UFormField label="شماره تماس">
              <UInput v-model="orgDraft.phone_no" :disabled="!org.canWrite" dir="ltr" placeholder="ثبت نشده" :ui="{ base: 'min-h-10' }" />
            </UFormField>
            <UFormField label="ایمیل سازمان">
              <UInput v-model="orgDraft.email" :disabled="!org.canWrite" dir="ltr" placeholder="ثبت نشده" :ui="{ base: 'min-h-10' }" />
            </UFormField>
            <UFormField label="وب‌سایت" class="sm:col-span-2">
              <UInput v-model="orgDraft.website" :disabled="!org.canWrite" dir="ltr" placeholder="ثبت نشده" :ui="{ base: 'min-h-10' }" />
            </UFormField>
          </div>

          <UAlert color="neutral" variant="subtle" description="فیلدهای نام تجاری و کد پستی مستقل در DocType استاندارد Company وجود ندارند و بدون تأیید تغییر Schema اضافه نشده‌اند." />

          <div v-if="org.canWrite" class="flex justify-end gap-2">
            <UButton color="primary" :disabled="!orgDirty" :loading="saving" data-testid="org-save-btn" @click="askSaveOrganization">ذخیره اطلاعات سازمان</UButton>
          </div>
        </div>

        <!-- 2. USERS & PERMISSIONS -->
        <div v-else-if="activeSectionId === 'users' && usersData" class="space-y-4" data-testid="settings-section-users">
          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-bold text-highlighted">کاربران فعال و غیرفعال</h2>
              <UBadge color="info" variant="subtle" size="xs">{{ toPersianDigits(usersData.activeSystemManagers) }} مدیر سیستم فعال</UBadge>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[38rem] text-sm">
                <thead>
                  <tr class="border-b border-default bg-[var(--ui-bg-muted)] text-xs text-muted">
                    <th class="px-3 py-2 text-start font-medium">نام / ایمیل</th>
                    <th class="px-3 py-2 text-start font-medium">نقش‌های اصلی</th>
                    <th class="px-3 py-2 text-center font-medium">وضعیت</th>
                    <th class="px-3 py-2 text-center font-medium">عملیات</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-default text-xs">
                  <tr v-for="u in usersData.users" :key="u.name">
                    <td class="px-3 py-2.5">
                      <p class="font-semibold text-highlighted">{{ u.full_name }}</p>
                      <p class="text-muted"><bdi dir="ltr">{{ u.email }}</bdi></p>
                    </td>
                    <td class="px-3 py-2.5">
                      <div class="flex flex-wrap gap-1">
                        <UBadge v-for="r in u.roles.slice(0, 4)" :key="r" color="neutral" variant="subtle" size="xs">{{ r }}</UBadge>
                        <span v-if="u.roles.length > 4" class="text-muted">+{{ toPersianDigits(u.roles.length - 4) }}</span>
                      </div>
                    </td>
                    <td class="px-3 py-2.5 text-center">
                      <UBadge :color="u.enabled === 1 ? 'success' : 'error'" variant="subtle" size="xs">{{ u.enabled === 1 ? 'فعال' : 'غیرفعال' }}</UBadge>
                    </td>
                    <td class="px-3 py-2.5 text-center">
                      <div class="inline-flex items-center gap-1">
                        <UButton v-if="usersData.canWrite" size="xs" color="neutral" variant="ghost" icon="i-lucide-key-round" aria-label="بازنشانی رمز" @click="askPasswordReset(u)" />
                        <UButton v-if="usersData.canWrite" size="xs" :color="u.enabled === 1 ? 'error' : 'success'" variant="ghost" :icon="u.enabled === 1 ? 'i-lucide-user-x' : 'i-lucide-user-check'" :aria-label="u.enabled === 1 ? 'غیرفعال‌سازی' : 'فعال‌سازی'" @click="askToggleUser(u)" />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-2">
            <h3 class="text-sm font-bold text-highlighted">نقش‌های پیشنهادی آینده شرکت (بدون ایجاد خودکار)</h3>
            <div class="flex flex-wrap gap-1.5">
              <UBadge v-for="role in SUGGESTED_FARZAM_ROLES" :key="role" color="neutral" variant="outline" size="xs">{{ role }}</UBadge>
            </div>
            <p class="text-[11px] text-muted">ماتریس دسترسی عملیاتی در فاز بعدی پس از تأیید شما تنظیم می‌شود. غیرفعال‌سازی آخرین مدیر سیستم یا حساب فعلی خودتان مسدود است.</p>
          </div>
        </div>

        <!-- 3. GENERAL (Organization vs Personal Preferences) -->
        <div v-else-if="activeSectionId === 'general' && generalData" class="grid gap-4 lg:grid-cols-2" data-testid="settings-section-general">
          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <h2 class="text-sm font-bold text-highlighted">ترجیحات شخصی کاربر (ظاهری و نمایش)</h2>
            <div class="flex items-center justify-between rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3 text-xs">
              <div>
                <p class="font-semibold text-highlighted">حالت نمایش (تم)</p>
                <p class="text-muted">{{ isDark ? 'تاریک (Obsidian)' : 'روشن (Pearl)' }}</p>
              </div>
              <UButton size="xs" color="neutral" variant="outline" :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" @click="toggleTheme">تغییر تم</UButton>
            </div>
            <div class="flex items-center justify-between rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3 text-xs">
              <div>
                <p class="font-semibold text-highlighted">واحد نمایش مبالغ</p>
                <p class="text-muted">فقط ترجیح ظاهری؛ ارز پایه ERPNext تغییر نمی‌کند.</p>
              </div>
              <div class="inline-flex gap-1">
                <UButton size="xs" :color="displayCurrency === 'toman' ? 'primary' : 'neutral'" :variant="displayCurrency === 'toman' ? 'solid' : 'outline'" @click="updateDisplayCurrency('toman')">تومان</UButton>
                <UButton size="xs" :color="displayCurrency === 'rial' ? 'primary' : 'neutral'" :variant="displayCurrency === 'rial' ? 'solid' : 'outline'" @click="updateDisplayCurrency('rial')">ریال</UButton>
              </div>
            </div>
          </div>

          <div class="rounded-fz-panel border border-default bg-default p-4 space-y-3">
            <h2 class="text-sm font-bold text-highlighted">تنظیمات عمومی سازمان (فقط‌خواندنی)</h2>
            <dl class="grid grid-cols-2 gap-2.5 text-xs">
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5"><dt class="text-muted">زبان سامانه</dt><dd class="mt-1 font-semibold">{{ generalData.language }}</dd></div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5"><dt class="text-muted">منطقه زمانی</dt><dd class="mt-1 font-semibold"><bdi dir="ltr">{{ generalData.time_zone }}</bdi></dd></div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5"><dt class="text-muted">کشور</dt><dd class="mt-1 font-semibold">{{ generalData.country }}</dd></div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5"><dt class="text-muted">تقویم رابط</dt><dd class="mt-1 font-semibold">شمسی (جلالی)</dd></div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5"><dt class="text-muted">دقت اعشار اعداد</dt><dd class="mt-1 font-semibold">{{ toPersianDigits(generalData.float_precision) }}</dd></div>
              <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-2.5"><dt class="text-muted">ارز پایه دیتابیس</dt><dd class="mt-1 font-semibold">IRR (ریال)</dd></div>
            </dl>
          </div>
        </div>

        <!-- 4. FINANCE -->
        <div v-else-if="activeSectionId === 'finance' && financeData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-highlighted">وضعیت تنظیمات حساس مالی و حسابداری</h2>
            <UButton :to="{ name: 'accounting', query: { tab: 'settings' } }" color="primary" size="xs" icon="i-lucide-arrow-left">مدیریت در حسابداری</UButton>
          </div>
          <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">سال‌های مالی فعال</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(financeData.activeFiscalYearsCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">مراکز هزینه</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(financeData.costCentersCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">قفل ثبت اسناد تا</dt><dd class="mt-1 font-bold">{{ financeData.accFrozenUpto ? formatJalaliDate(financeData.accFrozenUpto) : 'فعال نیست' }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">جدا کردن پرداخت با لغو فاکتور</dt><dd class="mt-1 font-bold">{{ financeData.unlinkPaymentOnCancel ? 'فعال' : 'غیرفعال' }}</dd></div>
          </dl>
          <UAlert color="warning" variant="subtle" description="برای جلوگیری از تنظیمات تکراری، مدیریت درخت سرفصل حساب‌ها، الگوهای مالیات، سال مالی و بستن دوره در بخش تنظیمات ماژول حسابداری متمرکز است." />
        </div>

        <!-- 5. COMMERCE -->
        <div v-else-if="activeSectionId === 'commerce' && commerceData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-highlighted">تنظیمات خرید و فروش مستقیم</h2>
            <div class="flex gap-2">
              <UButton :to="{ name: 'sales' }" color="neutral" variant="outline" size="xs">فروش‌ها</UButton>
              <UButton :to="{ name: 'purchasing' }" color="neutral" variant="outline" size="xs">خریدها</UButton>
            </div>
          </div>
          <dl class="grid gap-3 sm:grid-cols-3 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">لیست قیمت فروش پیش‌فرض</dt><dd class="mt-1 font-bold">{{ commerceData.sellingPriceList }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">لیست قیمت خرید پیش‌فرض</dt><dd class="mt-1 font-bold">{{ commerceData.buyingPriceList }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">واحدهای اندازه‌گیری فعال</dt><dd class="mt-1 font-bold">{{ toPersianDigits(commerceData.uomsCount) }}</dd></div>
          </dl>
          <ul class="divide-y divide-default text-xs">
            <li v-for="pl in commerceData.priceLists" :key="pl.name" class="flex items-center justify-between py-2">
              <span class="font-medium">{{ pl.name }}</span>
              <div class="flex items-center gap-1.5">
                <UBadge v-if="pl.selling" color="success" variant="subtle" size="xs">فروش</UBadge>
                <UBadge v-if="pl.buying" color="info" variant="subtle" size="xs">خرید</UBadge>
                <UBadge color="neutral" variant="outline" size="xs">{{ pl.currency }}</UBadge>
              </div>
            </li>
          </ul>
        </div>

        <!-- 6. INVENTORY -->
        <div v-else-if="activeSectionId === 'inventory' && inventoryData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-highlighted">تنظیمات انبار و کالا</h2>
            <UButton :to="{ name: 'inventory' }" color="primary" size="xs">مدیریت انبارها</UButton>
          </div>
          <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">انبار پیش‌فرض</dt><dd class="mt-1 font-bold">{{ stripCompanyAbbr(inventoryData.defaultWarehouse) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">روش ارزش‌گذاری</dt><dd class="mt-1 font-bold">{{ inventoryData.valuationMethod }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">موجودی منفی</dt><dd class="mt-1 font-bold" :class="inventoryData.allowNegativeStock ? 'text-error' : 'text-success'">{{ inventoryData.allowNegativeStock ? 'مجاز (پرخطر)' : 'مسدود (امن)' }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">تعداد انبارهای فعال</dt><dd class="mt-1 font-bold">{{ toPersianDigits(inventoryData.warehousesCount) }}</dd></div>
          </dl>
          <UAlert color="warning" variant="subtle" description="تغییر روش ارزش‌گذاری، قواعد سریال کالاهای دارای تراکنش یا اجازهٔ موجودی منفی نیازمند بررسی تخصصی حسابداری و تأیید مالک است." />
        </div>

        <!-- 7. TREASURY -->
        <div v-else-if="activeSectionId === 'treasury' && treasuryData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-highlighted">تنظیمات خزانه‌داری</h2>
            <UButton :to="{ name: 'treasury', query: { tab: 'settings' } }" color="primary" size="xs">مدیریت در خزانه‌داری</UButton>
          </div>
          <dl class="grid gap-3 sm:grid-cols-3 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">بانک‌های ثبت‌شده</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(treasuryData.banksCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">حساب‌های برگ نقد و بانک</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(treasuryData.cashBankLeavesCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">روش‌های پرداخت فعال</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(treasuryData.modesCount) }}</dd></div>
          </dl>
          <ul v-if="treasuryData.bankAccounts.length" class="divide-y divide-default text-xs">
            <li v-for="b in treasuryData.bankAccounts" :key="b.name" class="flex items-center justify-between py-2">
              <div class="flex items-center gap-2"><FzBankLogo :bank-name="b.bank" size="xs" /><strong>{{ b.name }}</strong></div>
              <span class="text-muted">{{ b.accountLabel }}</span>
            </li>
          </ul>
        </div>

        <!-- 8. HR -->
        <div v-else-if="activeSectionId === 'hr' && hrData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-highlighted">تنظیمات پرسنل و حقوق و دستمزد</h2>
            <UButton :to="{ name: 'hr', query: { tab: 'settings' } }" color="primary" size="xs">مدیریت در پرسنل و حقوق</UButton>
          </div>
          <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">واحدهای سازمانی</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(hrData.departmentsCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">سمت‌ها</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(hrData.designationsCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">اجزای حقوق</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(hrData.componentsCount) }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">دوره‌های حقوقی</dt><dd class="mt-1 text-base font-bold">{{ toPersianDigits(hrData.periodsCount) }}</dd></div>
          </dl>
          <UAlert v-if="!hrData.hasHolidayList" color="warning" variant="subtle" description="تقویم تعطیلات (Holiday List) پیش‌فرض روی شرکت تنظیم نشده است. بدون آن صدور فیش حقوقی متوقف می‌شود." />
        </div>

        <!-- 9. PRINT & DOCUMENTS -->
        <div v-else-if="activeSectionId === 'print' && printData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4">
          <h2 class="text-sm font-bold text-highlighted">مرکز قالب‌های چاپ و اسناد رسمی</h2>
          <dl class="grid gap-3 sm:grid-cols-3 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">چاپ پیش‌نویس</dt><dd class="mt-1 font-bold">{{ printData.allowPrintForDraft ? 'مجاز' : 'غیرمجاز' }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">چاپ سند ابطالی</dt><dd class="mt-1 font-bold">{{ printData.allowPrintForCancelled ? 'مجاز' : 'غیرمجاز' }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">سربرگ‌های ثبت‌شده</dt><dd class="mt-1 font-bold">{{ toPersianDigits(printData.letterHeadsCount) }}</dd></div>
          </dl>
          <div class="grid gap-2.5 sm:grid-cols-3 text-xs">
            <RouterLink :to="{ name: 'sales' }" class="rounded-fz-control border border-default p-3 hover:border-primary/50">
              <strong class="block text-highlighted">فاکتور فروش اختصاصی</strong>
              <span class="text-muted">WeasyPrint 70.0 · فونت Peyda</span>
            </RouterLink>
            <RouterLink :to="{ name: 'hr', query: { tab: 'payroll' } }" class="rounded-fz-control border border-default p-3 hover:border-primary/50">
              <strong class="block text-highlighted">فیش حقوقی اختصاصی</strong>
              <span class="text-muted">WeasyPrint 70.0 · محرمانه و آفلاین</span>
            </RouterLink>
            <RouterLink :to="{ name: 'reports' }" class="rounded-fz-control border border-default p-3 hover:border-primary/50">
              <strong class="block text-highlighted">گزارش‌های مدیریتی PDF</strong>
              <span class="text-muted">A4 عمودی/افقی خودکار</span>
            </RouterLink>
          </div>
        </div>

        <!-- 10. SYSTEM & MAINTENANCE (Read-only, zero shell/docker/secrets) -->
        <div v-else-if="activeSectionId === 'system' && systemData" class="rounded-fz-panel border border-default bg-default p-4 space-y-4" data-testid="settings-section-system">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-highlighted">وضعیت واقعی سیستم (فقط‌خواندنی)</h2>
            <UBadge :color="auth.backendReachable.value === true ? 'success' : 'warning'" variant="subtle" size="xs">
              {{ auth.backendConnectionLabel.value }}
            </UBadge>
          </div>
          <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">نسخه Farzam Next ERP</dt><dd class="mt-1 font-bold">{{ systemData.farzamVersion }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">نسخه Frappe</dt><dd class="mt-1 font-bold"><bdi dir="ltr">{{ systemData.frappeVersion }}</bdi></dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">نسخه ERPNext</dt><dd class="mt-1 font-bold"><bdi dir="ltr">{{ systemData.erpnextVersion }}</bdi></dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">نسخه HRMS</dt><dd class="mt-1 font-bold"><bdi dir="ltr">{{ systemData.hrmsVersion }}</bdi></dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">زمان‌بند (Scheduler)</dt><dd class="mt-1 font-bold">{{ systemData.schedulerEnabled === null ? 'اطلاعات در دسترس نیست' : systemData.schedulerEnabled ? 'فعال' : 'غیرفعال' }}</dd></div>
            <div class="rounded-fz-control bg-[var(--ui-bg-muted)]/60 p-3"><dt class="text-muted">آخرین پشتیبان‌گیری معتبر</dt><dd class="mt-1 font-bold">اطلاعات در دسترس نیست (خارج از پنل)</dd></div>
          </dl>
          <UAlert color="neutral" variant="subtle" description="برای حفظ امنیت، هیچ دسترسی به Docker، Shell، متغیرهای محیطی، حذف دیتابیس یا بازیابی بکاپ از داخل رابط کاربری فراهم نشده است." />
        </div>
      </div>
    </div>

    <FzConfirmDialog
      v-model:open="confirmState.open"
      :title="confirmState.title"
      :description="confirmState.description"
      confirm-label="تأیید و ادامه"
      :loading="saving"
      @confirm="runConfirmed"
    />
  </section>
</template>
