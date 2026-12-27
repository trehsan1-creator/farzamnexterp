<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute } from 'vue-router'
import { usePreferredReducedMotion } from '@vueuse/core'
import FzSignatureCurve from '../components/farzam/FzSignatureCurve.vue'
import FzFinancialTable from '../components/farzam/FzFinancialTable.vue'
import FzPersianCalendar from '../components/farzam/FzPersianCalendar.vue'
import FzAmountInput from '../components/farzam/FzAmountInput.vue'
import FzDateInput from '../components/farzam/FzDateInput.vue'
import FzControlShelf from '../components/farzam/FzControlShelf.vue'
import FzRecordPatterns from '../components/farzam/FzRecordPatterns.vue'
import FzVisualLab from '../components/farzam/FzVisualLab.vue'
import FarzamBrandLockup from '../components/farzam/FarzamBrandLockup.vue'
import FarzamColorModeButton from '../components/farzam/FarzamColorModeButton.vue'
import FarzamTechId from '../components/farzam/FarzamTechId.vue'
import { useDialogFocusReturn } from '../composables/useDialogFocusReturn'
import { useMobileNavSpace } from '../composables/useMobileViewport'
import { useFarzamTheme } from '../composables/useFarzamTheme'
import { useAuth } from '../composables/useAuth'
import {
  convertIranianAmount, formatIranianAmount, formatIranianMobile, IRANIAN_AMOUNT_UNITS,
  normalizeIranianMobile, type IranianAmountUnit
} from '../utils/localization'
import {
  ACCENT_SWATCHES,
  NEUTRAL_SWATCHES,
  PETROL_SWATCHES,
  PEYDA_WEIGHTS,
  PLAYGROUND_SECTIONS,
  SEMANTIC_SWATCHES,
  type SectionId
} from '../data/playground'

const { isDark, toggleTheme } = useFarzamTheme()
const auth = useAuth()

const initial = useRoute().query.view
const initialSections: string[] = ['overview', 'colors', 'typography', 'components', 'data', 'brand', 'motion', 'lab']
const activeSection = ref<SectionId>(
  typeof initial === 'string' && initialSections.includes(initial) ? initial as SectionId : 'overview'
)
const sections = PLAYGROUND_SECTIONS.filter(s => s.id !== 'lab')
const mobileNav = ref<HTMLElement | null>(null)
useMobileNavSpace(mobileNav)
const mobileNavOpen = ref(false)
let mobileNavTrigger: HTMLElement | null = null

const sampleDateIso = ref('2026-12-23')
const amountInput = ref('۱۲٬۳۴۵')
const amountUnit = ref<IranianAmountUnit>('rial')
const amountUnits = (['rial', 'toman'] as const).map(value => ({ label: IRANIAN_AMOUNT_UNITS[value], value }))
const amountRial = computed(() => convertIranianAmount(amountInput.value, amountUnit.value, 'rial'))
const mobileInput = ref('')
const mobileInternational = computed(() => normalizeIranianMobile(mobileInput.value))
const mobileFormatted = computed(() => formatIranianMobile(mobileInput.value))

function openMobileNav(event: MouseEvent) {
  mobileNavTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  mobileNavOpen.value = true
}

function focusDrawer(event: Event) {
  event.preventDefault()
  if (event.target instanceof HTMLElement) event.target.focus({ preventScroll: true })
}

function restoreMobileNavFocus(event: Event) {
  event.preventDefault()
  mobileNavTrigger?.focus({ preventScroll: true })
  mobileNavTrigger = null
}

const commandOpen = ref(false)
const drawerOpen = ref(false)
const modalOpen = ref(false)
const restoreSampleDrawer = useDialogFocusReturn(drawerOpen)
const restoreSampleModal = useDialogFocusReturn(modalOpen)
const restoreCommand = useDialogFocusReturn(commandOpen)

const currentSection = computed(
  () => PLAYGROUND_SECTIONS.find(s => s.id === activeSection.value) ?? PLAYGROUND_SECTIONS[0]
)

function goToSection(id: SectionId) {
  activeSection.value = id
  window.scrollTo({ top: 0, behavior: 'instant' })
  mobileNavOpen.value = false
  commandOpen.value = false
}

const commandGroups = computed(() => [
  {
    id: 'sections',
    label: 'بخش‌های Design Playground',
    items: PLAYGROUND_SECTIONS.map(s => ({
      label: s.label,
      suffix: s.description,
      icon: s.icon,
      onSelect: () => goToSection(s.id)
    }))
  },
  {
    id: 'actions',
    label: 'اقدامات سریع نمایش',
    items: [
      {
        label: isDark.value ? 'تغییر به حالت روشن (Light Mode)' : 'تغییر به حالت تاریک (Dark Mode)',
        icon: isDark.value ? 'i-lucide-sun' : 'i-lucide-moon',
        onSelect: () => {
          toggleTheme()
          commandOpen.value = false
        }
      },
      {
        label: 'باز کردن کشوی نمونه (Drawer)',
        icon: 'i-lucide-panel-bottom-open',
        onSelect: () => {
          commandOpen.value = false
          drawerOpen.value = true
        }
      }
    ]
  }
])

const dropdownItems = [
  [
    { label: 'عملیات نمونه ۱', icon: 'i-lucide-check', onSelect: () => { lastDropdown.value = 'عملیات نمونه ۱' } },
    { label: 'عملیات نمونه ۲', icon: 'i-lucide-copy', onSelect: () => { lastDropdown.value = 'عملیات نمونه ۲' } }
  ]
]
const lastDropdown = ref('')

const mobilePreviewItems = [
  { id: 'overview' as SectionId, label: 'کلی', icon: 'i-lucide-layers' },
  { id: 'motion' as SectionId, label: 'حرکت', icon: 'i-lucide-activity' },
  { id: 'components' as SectionId, label: 'کامپوننت', icon: 'i-lucide-component' },
  { id: 'data' as SectionId, label: 'داده', icon: 'i-lucide-table-2' },
  { id: 'brand' as SectionId, label: 'برند', icon: 'i-lucide-smartphone' }
]

const MOTION_TOKENS = [
  { name: 'Micro — ریزتعامل', token: '--fz-motion-duration-micro', value: '120ms' },
  { name: 'Control — کنترل‌ها', token: '--fz-motion-duration-control', value: '150ms' },
  { name: 'Page — گذر صفحه', token: '--fz-motion-duration-page', value: '200ms' },
  { name: 'Reveal — ظاهر شدن محتوا', token: '--fz-motion-duration-reveal', value: '240ms' },
  { name: 'Sidebar — سایدبار', token: '--fz-motion-duration-sidebar', value: '240ms' },
  { name: 'Overlay — کشو و پنجره', token: '--fz-motion-duration-overlay', value: '280ms' },
  { name: 'Theme — تغییر تم', token: '--fz-motion-theme', value: '320ms' }
]
const reducedMotion = usePreferredReducedMotion()
const revealKey = ref(0)
const loadingDemo = ref(false)
const loadingDemoKey = ref(0)
const rowDemo = ref([{ id: 1, label: 'ردیف نمونهٔ ۱' }, { id: 2, label: 'ردیف نمونهٔ ۲' }])
let nextRowId = 3
let loadingTimer: ReturnType<typeof setTimeout> | undefined

function replayReveal() {
  revealKey.value++
}

function replayLoadingDemo() {
  if (loadingTimer) clearTimeout(loadingTimer)
  loadingDemo.value = true
  loadingDemoKey.value++
  loadingTimer = setTimeout(() => { loadingDemo.value = false }, 1500)
}

function addMotionRow() {
  rowDemo.value.push({ id: nextRowId, label: `ردیف نمونهٔ ${toPersianDigitsSmall(nextRowId)}` })
  nextRowId++
}

function removeMotionRow() {
  rowDemo.value = rowDemo.value.length > 1 ? rowDemo.value.slice(0, -1) : rowDemo.value
}

function toPersianDigitsSmall(value: number) {
  return String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
}

onBeforeUnmount(() => {
  if (loadingTimer) clearTimeout(loadingTimer)
})
</script>

<template>
  <div class="fz-workspace fz-luxury min-h-screen flex text-highlighted">
    <FzSignatureCurve class="fz-ambient-curve" />
    <aside
      class="fz-inset-sidebar fz-rail hidden lg:flex lg:shrink-0 lg:flex-col self-start"
      aria-label="ناوبری Design Playground"
    >
      <div class="mx-5 border-b border-white/15 py-4">
        <FarzamBrandLockup variant="light" size="lg" />
      </div>
      <div class="mx-5 py-3 flex items-center justify-between border-b border-white/15">
        <span class="text-sm text-petrol-100">Playground</span>
        <button type="button" class="fz-lab-link" :aria-pressed="activeSection === 'lab'" @click="goToSection('lab')">
          <UIcon name="i-lucide-flask-conical" />Visual Lab
        </button>
      </div>
      <nav class="shrink min-h-0 overflow-y-auto p-3">
        <div class="relative">

          <button
            v-for="item in sections"
            :key="item.id"
            type="button"
            class="fz-nav-item w-full min-h-11 px-3 flex items-center gap-2.5 text-sm cursor-pointer text-start"
            :aria-current="activeSection === item.id ? 'location' : undefined"
            @click="goToSection(item.id)"
          >
            <UIcon :name="item.icon" class="size-5 shrink-0" />
            <span class="truncate font-medium">{{ item.label }}</span>
          </button>
        </div>
      </nav>
      <div class="relative flex-1 pointer-events-none"><FzSignatureCurve class="fz-rail-curve" /></div>
      <div class="p-3 mx-2 border-t border-white/15 space-y-1">
        <RouterLink
          :to="auth.isAuthenticated.value ? '/app' : '/login'"
          class="fz-nav-item w-full min-h-11 px-3 flex items-center justify-between text-sm"
        >
          <span class="flex items-center gap-2">
            <UIcon name="i-lucide-log-in" class="size-4 opacity-80" />
            <span>{{ auth.isAuthenticated.value ? 'میز کار' : 'صفحه ورود' }}</span>
          </span>
          <UIcon name="i-lucide-arrow-left" class="size-3.5 opacity-60" />
        </RouterLink>
        <FarzamColorModeButton tone="nav" data-testid="sidebar-theme-toggle" />
      </div>
    </aside>

    <!-- Main Column -->
    <div class="flex-1 min-w-0 flex flex-col">
      <!-- Minimal Sticky Topbar -->
      <header
        class="fz-topbar fz-frost fz-shell-topbar sticky top-(--fz-mobile-inset) lg:top-(--fz-shell-inset) z-20 h-13 lg:h-15 px-2 sm:px-4 flex items-center justify-between gap-2"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <UButton
            data-testid="mobile-nav-trigger"
            class="lg:hidden shrink-0 size-11 justify-center"
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-menu"
            aria-label="باز کردن منوی Playground"
            @click="openMobileNav"
          />
          <FarzamBrandLockup size="sm" class="sm:hidden" />
          <div class="hidden sm:flex min-w-0 items-center gap-2">
            <span class="hidden sm:inline text-sm">Design Playground</span>
            <span class="hidden sm:inline text-[var(--ui-text-dimmed)]">/</span>
            <span class="text-base font-semibold text-highlighted truncate">{{ currentSection.label }}</span>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <UButton
            :to="auth.isAuthenticated.value ? '/app' : '/login'"
            color="primary"
            variant="outline"
            size="sm"
            :icon="auth.isAuthenticated.value ? 'i-lucide-layout-dashboard' : 'i-lucide-log-in'"
            :aria-label="auth.isAuthenticated.value ? 'میز کار' : 'صفحه ورود'"
            class="fz-touch-target max-sm:size-11 max-sm:justify-center"
            data-testid="go-login"
          >
            <span class="hidden sm:inline">{{ auth.isAuthenticated.value ? 'میز کار' : 'صفحه ورود' }}</span>
          </UButton>
          <UButton
            class="fz-touch-target sm:min-w-36 max-sm:size-11 max-sm:justify-center"
            data-testid="open-command"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-search"
            aria-label="جستجو در Playground"
            @click="commandOpen = true"
          >
            <span class="hidden sm:inline">جستجو…</span>
          </UButton>
          <FarzamColorModeButton tone="surface" size="sm" data-testid="theme-toggle" class="max-sm:size-11 max-sm:justify-center" />
          <UButton class="hidden xl:inline-flex" color="neutral" variant="subtle" @click="goToSection('lab')">
            Visual Lab
          </UButton>
        </div>
      </header>

      <!-- Workspace Content -->
      <main class="flex-1 w-full mx-auto min-w-0 px-4 sm:px-6 pt-3 fz-mobile-scroll fz-playground-scroll lg:pb-4 space-y-3">
        <div class="fz-heading">
          <h1 class="text-2xl sm:text-[2rem] leading-tight font-bold text-highlighted">{{ currentSection.label }}</h1>
          <p class="mt-1 text-sm text-muted sm:text-base">{{ currentSection.description }}</p>
        </div>
        <FzVisualLab v-if="activeSection === 'lab'" class="fz-content-in" @open-palette="commandOpen = true" @open-sheet="drawerOpen = true" @open-data="goToSection('data')" />

        <!-- 1. OVERVIEW -->
        <section v-show="activeSection === 'overview'" class="fz-content-in space-y-6">
          <div
            class="fz-card grid overflow-hidden rounded-fz-panel sm:grid-cols-2"
            data-testid="fluid-brand-preview"
          >
            <div class="space-y-4 p-6 sm:p-8">
              <FarzamBrandLockup mode="lockup" />
              <div class="space-y-2">
                <h3 class="text-2xl leading-tight font-bold text-highlighted sm:text-3xl" data-testid="fluid-brand-title">
                  Fluid Luxury
                </h3>
                <p class="text-sm leading-relaxed text-muted" data-testid="fluid-brand-copy">
                  سطوح گرم و آرام، لبه‌های نرم و سرمه‌ای فرزام در فضای کار.
                </p>
              </div>
              <UButton
                class="fz-brand-action"
                trailing-icon="i-lucide-arrow-left"
                data-testid="fluid-brand-action"
                @click="goToSection('components')"
              >
                دیدن کامپوننت‌ها
              </UButton>
            </div>
            <div class="fz-petrol relative min-h-24 overflow-hidden">
              <FzSignatureCurve class="absolute inset-0 size-full" />
            </div>
          </div>
          <div class="grid gap-4 md:grid-cols-3">
            <UCard>
              <div class="space-y-1.5">
                <p class="text-[12px] text-[var(--ui-text-muted)]">ناوبری و دکمه اصلی</p>
                <p class="text-[16px] font-semibold text-[var(--ui-text-highlighted)]">سرمه‌ای Petrol</p>
                <p class="text-[12px] leading-6 text-[var(--ui-text-muted)]">
                  تمایز روشن بین ستون ناوبری و فضای کار؛ دکمه Primary سرمه‌ای با خوانایی بالا در تم روشن و خنثی روشن در Dark Mode.
                </p>
              </div>
            </UCard>

            <UCard>
              <div class="space-y-1.5">
                <p class="text-[12px] text-[var(--ui-text-muted)]">فضای کاری و سطوح</p>
                <p class="text-[16px] font-semibold text-[var(--ui-text-highlighted)]">روشن، خنثی و آرام</p>
                <p class="text-[12px] leading-6 text-[var(--ui-text-muted)]">
                  سطوح مات با خطوط جداکنندهٔ ظریف برای خوانایی فرم و داده در هر دو تم.
                </p>
              </div>
            </UCard>

            <UCard>
              <div class="space-y-1.5">
                <p class="text-[12px] text-[var(--ui-text-muted)]">نارنجی Farzam</p>
                <p class="text-[16px] font-semibold text-[var(--ui-text-highlighted)] flex items-center gap-2">
                  <span class="size-2 rounded-full inline-block" aria-hidden="true" style="background-color: var(--fz-accent);" />
                  <span>صرفاً Brand Accent</span>
                </p>
                <p class="text-[12px] leading-6 text-[var(--ui-text-muted)]">
                  محدود به نشانگر ظریف ردیف فعال و عناصر کوچک برند؛ هرگز رنگ غالب دکمه‌ها، لینک‌ها، آیکون‌ها یا پس‌زمینه نیست.
                </p>
              </div>
            </UCard>
          </div>

        </section>

        <!-- 2. COLORS -->
        <section v-show="activeSection === 'colors'" class="fz-content-in space-y-6">
          <div class="space-y-3">
            <h3 class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">سطوح خنثی، سفید و خاکستری</h3>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="sw in NEUTRAL_SWATCHES" :key="sw.token" class="fz-card rounded-fz-panel overflow-hidden">
                <div class="h-14 border-b border-default" :style="{ backgroundColor: `var(${sw.token})` }" aria-hidden="true" />
                <div class="p-3 space-y-0.5">
                  <p class="text-[13px] font-medium text-[var(--ui-text-highlighted)]">{{ sw.name }}</p>
                  <p class="text-[11px] font-mono text-[var(--ui-text-muted)]" dir="ltr">{{ sw.token }}</p>
                  <p class="text-[12px] text-[var(--ui-text-muted)] pt-0.5">{{ sw.role }}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="space-y-3">
            <h3 class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">مقیاس سرمه‌ای برند (Petrol Navy)</h3>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="sw in PETROL_SWATCHES" :key="sw.token" class="fz-card rounded-fz-panel overflow-hidden">
                <div class="h-14 border-b border-default" :style="{ backgroundColor: `var(${sw.token})` }" aria-hidden="true" />
                <div class="p-3 space-y-0.5">
                  <p class="text-[13px] font-medium text-[var(--ui-text-highlighted)]">{{ sw.name }}</p>
                  <p class="text-[11px] font-mono text-[var(--ui-text-muted)]" dir="ltr">{{ sw.token }}</p>
                  <p class="text-[12px] text-[var(--ui-text-muted)] pt-0.5">{{ sw.role }}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="grid gap-6 lg:grid-cols-2">
            <div class="space-y-3">
              <h3 class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">Brand Accent (بسیار محدود)</h3>
              <div class="grid gap-3 sm:grid-cols-2">
                <div v-for="sw in ACCENT_SWATCHES" :key="sw.token" class="fz-card rounded-fz-panel overflow-hidden">
                  <div class="h-14 border-b border-default" :style="{ backgroundColor: `var(${sw.token})` }" aria-hidden="true" />
                  <div class="p-3 space-y-0.5">
                    <p class="text-[13px] font-medium text-[var(--ui-text-highlighted)]">{{ sw.name }}</p>
                    <p class="text-[12px] text-[var(--ui-text-muted)]">{{ sw.role }}</p>
                  </div>
                </div>
              </div>
            </div>

            <div class="space-y-3">
              <h3 class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">وضعیت‌های مستقل از رنگ برند</h3>
              <div class="grid gap-3 sm:grid-cols-2">
                <div v-for="sw in SEMANTIC_SWATCHES" :key="sw.token" class="fz-card rounded-fz-panel p-3 flex items-center gap-3">
                  <span class="size-9 rounded-md shrink-0" :style="{ backgroundColor: `var(${sw.token})` }" aria-hidden="true" />
                  <div class="min-w-0">
                    <p class="text-[13px] font-medium text-[var(--ui-text-highlighted)]">{{ sw.name }}</p>
                    <p class="text-[11px] text-[var(--ui-text-muted)]">{{ sw.role }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 3. TYPOGRAPHY -->
        <section v-show="activeSection === 'typography'" class="fz-content-in space-y-6">
          <UCard>
            <template #header>
              <span class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">وزن‌های فونت <bdi dir="ltr">Peyda</bdi> (<bdi dir="ltr" class="font-mono text-[12px] font-normal text-[var(--ui-text-muted)]">font-display: swap</bdi>)</span>
            </template>
            <div class="divide-y divide-[var(--ui-border)]">
              <div
                v-for="item in PEYDA_WEIGHTS"
                :key="item.weight"
                class="py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <span class="text-[15px] text-[var(--ui-text-highlighted)]" :style="{ fontWeight: item.weight }">
                  مدیریت یکپارچه مشتریان، قراردادها، تجهیزات ردیابی و اشتراک‌ها
                </span>
                <span class="text-[11px] text-[var(--ui-text-muted)] tabular-nums">{{ item.label }}</span>
              </div>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <span class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">متن ترکیبی، اعداد هم‌عرض و شناسه‌های فنی LTR</span>
            </template>
            <div class="space-y-4 text-[14px] leading-7">
              <p class="text-[var(--ui-text)]">
                نمونهٔ متن دوزبانه: اطلاعات نشست <bdi dir="ltr" class="font-medium">ERPNext</bdi> در فضای کار فرزام.
              </p>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-[12px] tabular-nums">
                <div class="rounded-md p-3 border border-[var(--ui-border)] bg-[var(--ui-bg-muted)]">
                  <div class="text-[var(--ui-text-muted)] mb-1">ارقام فارسی</div>
                  <div class="text-[14px] font-medium text-[var(--ui-text-highlighted)]">۰۱۲۳۴۵۶۷۸۹</div>
                </div>
                <div class="rounded-md p-3 border border-[var(--ui-border)] bg-[var(--ui-bg-muted)]">
                  <div class="text-[var(--ui-text-muted)] mb-1">ارقام لاتین</div>
                  <div class="text-[14px] font-medium text-[var(--ui-text-highlighted)] text-right" dir="ltr">0123456789</div>
                </div>
                <FarzamTechId label="IMEI" value="352093081234567" />
                <FarzamTechId label="ICCID" value="8998432000123456789" />
              </div>
            </div>
          </UCard>
        </section>

        <!-- 4. OFFICIAL NUXT UI COMPONENTS -->
        <section v-show="activeSection === 'components'" class="fz-content-in grid gap-4">
          <FzControlShelf @open-palette="commandOpen = true" @open-sheet="drawerOpen = true" />
          <FzRecordPatterns />
          <UCard>
            <template #header>
              <h2 class="font-semibold text-highlighted">بازخورد و پنجره‌ها</h2>
            </template>
            <div class="space-y-4">
              <UAlert
                color="warning"
                variant="subtle"
                icon="i-lucide-alert-triangle"
                title="هشدار نمونه"
                description="نمونهٔ وضعیت هشدار با پیام و آیکون."
              />
              <div class="flex flex-wrap items-center gap-2">
                <UButton data-testid="open-drawer" class="fz-touch-target" color="neutral" variant="outline" @click="drawerOpen = true">باز کردن کشو</UButton>
                <UButton data-testid="open-modal" class="fz-touch-target" color="neutral" variant="outline" @click="modalOpen = true">باز کردن پنجره</UButton>
                <UDropdownMenu :items="dropdownItems">
                  <UButton data-testid="open-menu" class="fz-touch-target" color="neutral" variant="outline" trailing-icon="i-lucide-chevron-down">منوی نمونه</UButton>
                </UDropdownMenu>
              </div>
              <p v-if="lastDropdown" role="status" class="text-sm text-muted" data-testid="menu-readout">
                آخرین انتخاب منو: {{ lastDropdown }}
              </p>
            </div>
          </UCard>
        </section>

        <!-- 5. DATA TABLE, JALALI & CURRENCY -->
        <section v-if="activeSection === 'data'" class="fz-content-in grid gap-4" data-testid="data-workspace">
          <div class="fz-data-grid">
            <FzFinancialTable />
            <FzPersianCalendar v-model="sampleDateIso" />
          </div>
          <FzControlShelf @open-palette="commandOpen = true" @open-sheet="drawerOpen = true" />
          <section class="fz-panel min-w-0" data-testid="localization-samples">
            <h2 class="fz-panel-title"><UIcon name="i-lucide-calculator" />ورودی مبلغ و موبایل</h2>
            <div class="fz-inner grid gap-4 p-3 sm:grid-cols-2 sm:p-4">
              <div class="min-w-0 space-y-3">
                <UFormField label="تاریخ نمونه">
                  <FzDateInput v-model="sampleDateIso" />
                </UFormField>
                <div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <UFormField label="مبلغ" :error="amountInput.trim() && amountRial === null ? 'مبلغ معتبر وارد کنید.' : undefined">
                    <FzAmountInput v-model="amountInput" />
                  </UFormField>
                  <UFormField label="واحد ورودی">
                    <USelect v-model="amountUnit" :items="amountUnits" class="fz-touch-target" />
                  </UFormField>
                </div>
                <div class="space-y-1 text-sm tabular-nums wrap-anywhere" aria-live="polite">
                  <template v-if="amountRial !== null">
                    <p data-testid="localization-amount-display">
                      {{ formatIranianAmount(amountRial, 'rial') }} · {{ formatIranianAmount(amountRial, 'rial', 'toman') }}
                    </p>
                    <p class="text-muted">مقدار ریالی برای API <bdi dir="ltr" data-testid="localization-api-rial">{{ amountRial }}</bdi></p>
                  </template>
                </div>
              </div>
              <div class="min-w-0 space-y-3">
                <UFormField label="شماره موبایل ایران" :error="mobileInput.trim() && !mobileInternational ? 'شماره موبایل ایران را وارد کنید.' : undefined">
                  <UInput v-model="mobileInput" type="tel" dir="ltr" placeholder="۰۹۱۲•••••••" class="w-full" :ui="{ base: 'min-h-11 tabular-nums' }" />
                </UFormField>
                <div class="space-y-1 text-sm tabular-nums" aria-live="polite">
                  <template v-if="mobileInternational">
                    <p><bdi dir="ltr" data-testid="localization-mobile-display">{{ mobileFormatted }}</bdi></p>
                    <p class="text-muted">قالب بین‌المللی <bdi dir="ltr" data-testid="localization-mobile-international">{{ mobileInternational }}</bdi></p>
                  </template>
                </div>
              </div>
            </div>
          </section>
        </section>

        <!-- 6b. MOTION & TRANSITIONS -->
        <section v-show="activeSection === 'motion'" class="fz-content-in grid gap-4" data-testid="motion-workspace">
          <UCard>
            <template #header>
              <h2 class="font-semibold text-highlighted">توکن‌های Fluid Motion</h2>
              <p class="mt-1 text-sm text-muted">
                همهٔ حرکت‌ها با ترنسفورم و شفافیت انجام می‌شوند و با تنظیم کاهش حرکت مرورگر بی‌درنگ غیرفعال می‌شوند.
              </p>
            </template>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="item in MOTION_TOKENS" :key="item.token" class="rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
                <p class="text-sm font-medium text-highlighted">{{ item.name }}</p>
                <p class="mt-0.5 text-xs font-mono text-muted" dir="ltr">{{ item.token }}</p>
                <p class="mt-1 text-xs text-muted" dir="ltr">{{ item.value }}</p>
              </div>
            </div>
            <p class="mt-4 text-sm text-muted" role="status" data-testid="motion-reduced-status">
              وضعیت کاهش حرکت:
              <strong class="text-highlighted">{{ reducedMotion === 'reduce' ? 'کاهش حرکت فعال است' : 'حالت عادی' }}</strong>
            </p>
          </UCard>

          <div class="grid gap-4 lg:grid-cols-2">
            <UCard>
              <template #header>
                <h2 class="font-semibold text-highlighted">ظاهر شدن محتوا (Reveal)</h2>
                <p class="mt-1 text-sm text-muted">ورود نرم و یک‌بارهٔ سربرگ و بخش‌ها؛ فقط برای گروه‌های کوچک.</p>
              </template>
              <div :key="revealKey" class="space-y-2">
                <div class="fz-reveal rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 text-sm" data-testid="motion-reveal-item">سربرگ صفحه</div>
                <div class="fz-reveal rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 text-sm" style="--fz-reveal-order: 1" data-testid="motion-reveal-item">بخش اطلاعات اصلی</div>
                <div class="fz-reveal rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 text-sm" style="--fz-reveal-order: 2" data-testid="motion-reveal-item">بخش عملیات</div>
              </div>
              <template #footer>
                <UButton data-testid="motion-replay-reveal" class="fz-touch-target" color="neutral" variant="outline" @click="replayReveal">پخش دوبارهٔ Reveal</UButton>
              </template>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="font-semibold text-highlighted">بارگیری با اسکلتون</h2>
                <p class="mt-1 text-sm text-muted">درخواست‌های سریع بدون پرش؛ درخواست‌های کند اسکلتون هم‌اندازه با تأخیر کوتاه.</p>
              </template>
              <div :key="loadingDemoKey" aria-live="polite">
                <div v-if="loadingDemo" class="grid gap-3" data-testid="motion-loading-skeleton">
                  <div class="fz-skeleton-delayed grid gap-3" role="status">
                    <span class="text-sm text-muted">در حال بارگیری نمونه…</span>
                    <USkeleton class="h-5 w-1/2" />
                    <USkeleton class="h-20 w-full rounded-fz-panel" />
                    <USkeleton class="h-20 w-full rounded-fz-panel" />
                  </div>
                </div>
                <div v-else class="grid gap-3" data-testid="motion-loading-content">
                  <p class="text-sm font-medium text-highlighted">محتوای آماده</p>
                  <p class="text-sm text-muted">بخش‌های صفحه با اندازهٔ تقریبی مشابه جایگزین می‌شوند تا چیدمان جابه‌جا نشود.</p>
                  <div class="flex flex-wrap gap-2">
                    <UBadge color="success" variant="subtle">آماده</UBadge>
                    <UBadge color="neutral" variant="subtle">بدون پرش چیدمان</UBadge>
                  </div>
                </div>
              </div>
              <template #footer>
                <UButton data-testid="motion-replay-loading" class="fz-touch-target" color="neutral" variant="outline" @click="replayLoadingDemo">نمایش حالت بارگیری</UButton>
              </template>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="font-semibold text-highlighted">افزودن و حذف ردیف‌ها</h2>
                <p class="mt-1 text-sm text-muted">TransitionGroup برای اقلام خرید؛ بدون کشیدن ارتفاع یا پرش.</p>
              </template>
              <TransitionGroup name="fz-row" tag="ul" class="space-y-2" data-testid="motion-row-list">
                <li v-for="row in rowDemo" :key="row.id"
                  class="flex items-center justify-between gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] px-3 py-2 text-sm">
                  <span>{{ row.label }}</span>
                  <UBadge color="neutral" variant="subtle">قلم</UBadge>
                </li>
              </TransitionGroup>
              <template #footer>
                <div class="flex flex-wrap gap-2">
                  <UButton data-testid="motion-add-row" class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-plus" @click="addMotionRow">افزودن ردیف</UButton>
                  <UButton data-testid="motion-remove-row" class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-minus" @click="removeMotionRow">حذف ردیف</UButton>
                </div>
              </template>
            </UCard>

            <UCard>
              <template #header>
                <h2 class="font-semibold text-highlighted">پنجره‌ها و منوها</h2>
                <p class="mt-1 text-sm text-muted">هماهنگ با Nuxt UI/Reka؛ قفل فوکوس، Escape و بازگشت فوکوس حفظ می‌شود.</p>
              </template>
              <div class="flex flex-wrap gap-2">
                <UButton data-testid="motion-open-modal" class="fz-touch-target" color="neutral" variant="outline" @click="modalOpen = true">پنجرهٔ نمونه</UButton>
                <UButton data-testid="motion-open-drawer" class="fz-touch-target" color="neutral" variant="outline" @click="drawerOpen = true">کشوی نمونه</UButton>
                <UDropdownMenu :items="dropdownItems">
                  <UButton data-testid="motion-open-menu" class="fz-touch-target" color="neutral" variant="outline" trailing-icon="i-lucide-chevron-down">منوی نمونه</UButton>
                </UDropdownMenu>
              </div>
            </UCard>
          </div>
        </section>

        <!-- 6. BRAND ASSETS & MOBILE SHELL -->
        <section v-show="activeSection === 'brand'" class="fz-content-in grid gap-4 sm:grid-cols-2">
          <UCard class="light">
            <div class="grid justify-items-center gap-4 py-4">
              <FarzamBrandLockup variant="dark" size="lg" />
              <p class="text-sm text-muted">لوگوی اصلی روی سطح Pearl</p>
            </div>
          </UCard>
          <UCard class="dark">
            <div class="grid justify-items-center gap-4 py-4">
              <FarzamBrandLockup variant="light" size="lg" />
              <p class="text-sm text-muted">لوگوی روشن روی سطح Obsidian</p>
            </div>
          </UCard>
        </section>
      </main>
    </div>

    <!-- Mobile Bottom Navigation (visible below lg) -->
    <nav
      ref="mobileNav"
      class="fz-mobile-nav fz-frost lg:hidden"
      aria-label="ناوبری پایین موبایل Playground"
    >
      <div class="relative grid grid-cols-5 items-center">

        <button
          v-for="item in mobilePreviewItems"
          :key="item.id"
          type="button"
          class="fz-mobile-nav-item flex flex-col items-center justify-center gap-1 text-xs cursor-pointer"
          :aria-current="activeSection === item.id ? 'location' : undefined"
          :aria-label="PLAYGROUND_SECTIONS.find(section => section.id === item.id)?.label"
          @click="goToSection(item.id)"
        >
          <UIcon :name="item.icon" class="size-4" />
          <span>{{ item.label }}</span>
        </button>
      </div>
    </nav>

    <!-- Mobile Sidebar Drawer -->
    <UDrawer
      v-model:open="mobileNavOpen"
      title="ناوبری Design Playground"
      description="بخش‌های مرجع طراحی فرزام"
      :content="{ onOpenAutoFocus: focusDrawer, onCloseAutoFocus: restoreMobileNavFocus }"
      :ui="{ content: 'fz-petrol-drawer rounded-t-fz-sheet' }"
    >
      <template #title>
        <FzSignatureCurve class="fz-rail-curve" />
        <span class="sr-only">ناوبری Design Playground</span>
        <FarzamBrandLockup variant="light" size="sm" alt="" />
      </template>
      <template #actions>
        <UButton
          class="size-11 justify-center text-white"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          aria-label="بستن منوی Playground"
          @click="mobileNavOpen = false"
        />
      </template>
      <template #body>
        <div class="space-y-1">
          <button
            v-for="item in PLAYGROUND_SECTIONS"
            :key="item.id"
            type="button"
            class="fz-nav-item w-full min-h-11 px-3 flex items-center gap-3 text-sm text-start cursor-pointer"
            :aria-current="activeSection === item.id ? 'location' : undefined"
            @click="goToSection(item.id)"
          >
            <UIcon :name="item.icon" class="size-4 shrink-0" />
            <span>{{ item.label }}</span>
          </button>
        </div>
      </template>
    </UDrawer>

    <!-- Sample Drawer -->
    <UDrawer v-model:open="drawerOpen" :content="{ onOpenAutoFocus: focusDrawer, onCloseAutoFocus: restoreSampleDrawer }"
      title="کشوی نمونه (UDrawer)" close>
      <template #body>
        <p class="text-[13px] leading-6 text-[var(--ui-text)]">
          نمونهٔ کشو برای فیلترها و گزینه‌های مرتبط با صفحه.
        </p>
      </template>
    </UDrawer>

    <!-- Sample Modal -->
    <UModal v-model:open="modalOpen" :content="{ onCloseAutoFocus: restoreSampleModal }"
      title="پنجره نمونه (UModal)" description="نمونهٔ پیام تأیید" :ui="{ content: 'sm:max-w-sm' }">
      <template #body>
        <p class="text-[13px] leading-6 text-[var(--ui-text)]">
          تغییر نمونه را تأیید می‌کنید؟
        </p>
      </template>
      <template #footer>
        <div class="flex flex-wrap items-center gap-2 w-full">
          <UButton class="fz-touch-target" color="primary" @click="modalOpen = false">تأیید نمونه</UButton>
          <UButton class="fz-touch-target" color="neutral" variant="outline" @click="modalOpen = false">انصراف</UButton>
        </div>
      </template>
    </UModal>

    <!-- Command Palette Modal -->
    <UModal v-model:open="commandOpen" :content="{ onCloseAutoFocus: restoreCommand }" title="جستجوی سریع Playground"
      :ui="{ content: 'sm:max-w-lg' }">
      <template #content>
        <UCommandPalette :groups="commandGroups" placeholder="جابجایی بین بخش‌های Playground..."
          :input="{ ui: { base: 'pe-14' } }" class="min-h-0">
          <template #close>
            <UButton color="neutral" variant="ghost" icon="i-lucide-x" class="fz-touch-target justify-center"
              aria-label="بستن جستجوی سریع" @click="commandOpen = false" />
          </template>
        </UCommandPalette>
      </template>
    </UModal>
  </div>
</template>
