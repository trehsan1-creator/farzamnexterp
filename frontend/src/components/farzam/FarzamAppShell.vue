<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import {
  REFERENCE_NAV_ITEMS,
  type FarzamNavItem
} from '../../config/navigation'
import { useAuth } from '../../composables/useAuth'
import { useDialogFocusReturn } from '../../composables/useDialogFocusReturn'
import { useFarzamShell } from '../../composables/useFarzamShell'
import { useMobileNavSpace } from '../../composables/useMobileViewport'
import { useFarzamTheme } from '../../composables/useFarzamTheme'
import { hasCustomerPermission } from '../../services/customerService'
import { hasItemPermission } from '../../services/itemService'
import { hasPurchasePermission } from '../../services/purchaseService'
import { hasInventoryPermission } from '../../services/inventoryService'
import { hasSalesPermission } from '../../services/salesService'
import { hasTreasuryPermission } from '../../services/treasuryService'
import { hasAccountingPermission } from '../../services/accountingService'
import { hasContractPermission } from '../../services/contractService'
import { hasHrPermission } from '../../services/hrService'
import FzSignatureCurve from './FzSignatureCurve.vue'
import FarzamBrandLockup from './FarzamBrandLockup.vue'
import FarzamColorModeButton from './FarzamColorModeButton.vue'
import FarzamUserMenu from './FarzamUserMenu.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const { visibleNavItems, permissionsPending, sessionPermissionKeys } = useFarzamShell()
const { isDark, toggleTheme } = useFarzamTheme()

const title = computed(() => {
  if (route.name === 'purchase-record') {
    return String(route.params.id ?? '') === 'new' ? 'خرید جدید' : 'خرید'
  }
  if (route.name === 'sales-record') {
    return String(route.params.id ?? '') === 'new' ? 'فروش جدید' : 'فاکتور فروش'
  }
  if (route.name === 'inventory-operation') {
    const labels: Record<string, string> = {
      receipt: 'ورود کالا', issue: 'خروج کالا', transfer: 'انتقال کالا', reconciliation: 'اصلاح موجودی'
    }
    const label = labels[String(route.params.kind ?? '')] ?? 'عملیات انبار'
    return String(route.params.id ?? '') === 'new' ? `${label} جدید` : label
  }
  return typeof route.meta.shellTitle === 'string' ? route.meta.shellTitle : ''
})

const sidebarOpen = ref(false)
let sidebarTrigger: HTMLElement | null = null

function openMobileSidebar(event: MouseEvent) {
  sidebarTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  sidebarOpen.value = true
}

function focusMobileSidebar(event: Event) {
  // Vaul suppresses initial autofocus. Enter Reka's modal focus scope explicitly.
  event.preventDefault()
  if (event.target instanceof HTMLElement) {
    event.target.focus({ preventScroll: true })
  }
}

function restoreMobileSidebarFocus(event: Event) {
  event.preventDefault()
  sidebarTrigger?.focus({ preventScroll: true })
  sidebarTrigger = null
}

const sidebarCollapsed = ref(false)
const commandOpen = ref(false)

// Permissions are resolved once per session user; the persistent shell never refetches on route changes.
watch(auth.user, async (user, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  sessionPermissionKeys.value = new Set()
  permissionsPending.value = Boolean(user)
  if (!user) return
  const doctypes = ['Customer', 'Supplier', 'Item', 'Contract', 'Purchase Invoice', 'Inventory', 'Sales Invoice', 'Payment Entry', 'Account', 'Employee', 'Reports', 'Settings'] as const
  const allowed = await Promise.all(doctypes.map(doctype => {
    if (doctype === 'Settings') return Promise.resolve(true)
    if (doctype === 'Item') return hasItemPermission('read').catch(() => false)
    if (doctype === 'Customer' || doctype === 'Supplier') return hasCustomerPermission(doctype, 'read').catch(() => false)
    if (doctype === 'Contract') return hasContractPermission('read').catch(() => false)
    if (doctype === 'Sales Invoice') return hasSalesPermission('read').catch(() => false)
    if (doctype === 'Reports') {
      return Promise.all([
        hasAccountingPermission('Account', 'read'),
        hasSalesPermission('read'),
        hasPurchasePermission('read'),
        hasInventoryPermission('Bin', 'read'),
        hasTreasuryPermission('Payment Entry', 'read'),
        hasContractPermission('read'),
        hasHrPermission('Salary Slip', 'read')
      ]).then(results => results.some(Boolean)).catch(() => false)
    }
    if (doctype === 'Employee') {
      return Promise.all([
        hasHrPermission('Employee', 'read'),
        hasHrPermission('Salary Slip', 'read'),
        hasHrPermission('Payroll Entry', 'read')
      ]).then(results => results.some(Boolean)).catch(() => false)
    }
    if (doctype === 'Payment Entry') {
      return Promise.all([
        hasTreasuryPermission('Payment Entry', 'read'),
        hasTreasuryPermission('Bank Account', 'read'),
        hasTreasuryPermission('Account', 'read')
      ]).then(results => results.some(Boolean)).catch(() => false)
    }
    if (doctype === 'Account') {
      return Promise.all([
        hasAccountingPermission('Account', 'read'),
        hasAccountingPermission('GL Entry', 'read'),
        hasAccountingPermission('Journal Entry', 'read')
      ]).then(results => results.some(Boolean)).catch(() => false)
    }
    if (doctype === 'Inventory') {
      return Promise.all([
        hasInventoryPermission('Bin', 'read'),
        hasInventoryPermission('Serial No', 'read'),
        hasInventoryPermission('Stock Entry', 'read'),
        hasInventoryPermission('Stock Reconciliation', 'read'),
        hasInventoryPermission('Stock Ledger Entry', 'read'),
        hasInventoryPermission('Warehouse', 'read')
      ]).then(results => results.some(Boolean)).catch(() => false)
    }
    return hasPurchasePermission('read').catch(() => false)
  }))
  if (current) {
    sessionPermissionKeys.value = new Set(doctypes.filter((_, index) => allowed[index]))
    permissionsPending.value = false
  }
}, { immediate: true })

const isActive = (item: FarzamNavItem) => route.path === router.resolve(item.to).path
  || (item.to.name === 'customers' && route.name === 'customer-record')
  || (item.to.name === 'suppliers' && route.name === 'supplier-record')
  || (item.to.name === 'items' && route.name === 'item-record')
  || (item.to.name === 'contracts' && route.name === 'contract-record')
  || (item.to.name === 'purchasing' && route.name === 'purchase-record')
  || (item.to.name === 'sales' && route.name === 'sales-record')
  || (item.to.name === 'inventory' && ['inventory', 'inventory-item-record', 'inventory-operation'].includes(String(route.name ?? '')))
  || (item.to.name === 'treasury' && ['treasury', 'treasury-account', 'treasury-payment'].includes(String(route.name ?? '')))
  || (item.to.name === 'accounting' && ['accounting', 'accounting-voucher'].includes(String(route.name ?? '')))
  || (item.to.name === 'hr' && ['hr', 'hr-employee-record'].includes(String(route.name ?? '')))
  || (item.to.name === 'settings' && ['settings', 'settings-section'].includes(String(route.name ?? '')))

function closeMobileAndNavigate(to: FarzamNavItem['to']) {
  sidebarOpen.value = false
  commandOpen.value = false
  if (route.path !== router.resolve(to).path) {
    router.push(to)
  }
}

const showSidebarCommand = useMediaQuery('(min-width: 64rem)')
const MOBILE_NAV_ORDER: Readonly<Record<string, number>> = { workspace: 0, items: 1, customers: 2, suppliers: 3 }
const mobileNavItems = computed(() => [...visibleNavItems.value]
  .sort((a, b) => (MOBILE_NAV_ORDER[a.id] ?? 99) - (MOBILE_NAV_ORDER[b.id] ?? 99))
  .slice(0, 3))
const mobileMenuActive = computed(() => visibleNavItems.value.some(isActive) && !mobileNavItems.value.some(isActive))

const commandGroups = computed(() => [
  {
    id: 'nav',
    label: 'صفحات فعال',
    items: [
      ...visibleNavItems.value.map(item => ({
        label: item.label,
        suffix: item.description,
        icon: item.icon,
        onSelect: () => closeMobileAndNavigate(item.to)
      })),
      ...REFERENCE_NAV_ITEMS.map(item => ({
        label: item.label,
        suffix: item.description,
        icon: item.icon,
        onSelect: () => closeMobileAndNavigate(item.to)
      }))
    ]
  },
  {
    id: 'session',
    label: 'حساب و تنظیمات نمایش',
    items: [
      {
        label: isDark.value ? 'تغییر به حالت روشن (Light Mode)' : 'تغییر به حالت تاریک (Dark Mode)',
        icon: isDark.value ? 'i-lucide-sun' : 'i-lucide-moon',
        onSelect: () => {
          toggleTheme()
          commandOpen.value = false
        }
      },
      ...(showSidebarCommand.value ? [{
        label: sidebarCollapsed.value ? 'باز کردن سایدبار' : 'جمع کردن سایدبار',
        icon: sidebarCollapsed.value ? 'i-lucide-panel-right-open' : 'i-lucide-panel-right-close',
        onSelect: () => {
          sidebarCollapsed.value = !sidebarCollapsed.value
          commandOpen.value = false
        }
      }] : []),
      {
        label: 'بررسی مجدد نشست',
        icon: 'i-lucide-refresh-cw',
        onSelect: async () => {
          commandOpen.value = false
          await auth.verifySession()
        }
      },
      {
        label: 'خروج از حساب کاربری',
        icon: 'i-lucide-log-out',
        onSelect: async () => {
          commandOpen.value = false
          const ok = await auth.logout()
          if (ok) {
            await router.replace({ path: '/login', query: { reason: 'logged_out' } })
          }
        }
      }
    ]
  }
])

const restoreCommand = useDialogFocusReturn(commandOpen)
const mobileNav = ref<HTMLElement | null>(null)
useMobileNavSpace(mobileNav)

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    commandOpen.value = !commandOpen.value
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <UDashboardGroup
    storage="local"
    storage-key="farzam-app-shell"
    unit="px"
    class="fz-app-viewport fz-workspace isolate text-default"
  >
    <FzSignatureCurve class="fz-ambient-curve" />
    <UDashboardSidebar
      id="navigation"
      v-model:open="sidebarOpen"
      v-model:collapsed="sidebarCollapsed"
      collapsible
      mode="drawer"
      :default-size="248"
      :collapsed-size="68"
      :min-size="220"
      :max-size="280"
      :resizable="false"
      :toggle="false"
      :menu="{
        title: 'ناوبری Farzam Next ERP',
        description: 'منوی اصلی سامانه',
        content: {
          onOpenAutoFocus: focusMobileSidebar,
          onCloseAutoFocus: restoreMobileSidebarFocus
        }
      }"
      :ui="{
        root: 'fz-inset-sidebar min-h-0 self-stretch',
        overlay: 'lg:hidden',
        content: 'fz-petrol-drawer lg:hidden rounded-t-fz-sheet',
        header: 'h-16 px-4 border-b border-[var(--fz-nav-border)] flex items-center justify-between',
        body: 'px-3 py-3 flex flex-col gap-1',
        footer: 'p-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-[var(--fz-nav-border)] flex flex-col gap-1.5'
      }"
    >
      <template #header="{ collapsed }">
        <FzSignatureCurve class="fz-rail-curve" />
        <RouterLink
          to="/app"
          class="flex items-center min-w-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded"
          :class="collapsed ? 'mx-auto justify-center' : ''"
          aria-label="میز کار Farzam Next ERP"
          @click="sidebarOpen = false"
        >
          <FarzamBrandLockup
            variant="light"
            :mode="collapsed ? 'mark' : 'lockup'"
            :size="collapsed ? 'sm' : 'md'"
          />
        </RouterLink>
        <UButton
          class="size-11 justify-center text-white lg:hidden"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          aria-label="بستن منوی اصلی"
          @click="sidebarOpen = false"
        />
      </template>

      <template #default="{ collapsed }">
        <template v-for="item in visibleNavItems" :key="item.id">
          <UTooltip
            :text="item.label"
            :disabled="!collapsed"
            :content="{ side: 'left', sideOffset: 10 }"
          >
            <RouterLink
              :to="item.to"
              data-testid="shell-nav-link"
              class="fz-nav-item min-h-11 flex items-center gap-2.5 text-sm"
              :aria-label="collapsed ? item.label : undefined"
              :aria-current="isActive(item) ? 'page' : undefined"
              @click="sidebarOpen = false"
            >
              <UIcon :name="item.icon" class="size-4 shrink-0 opacity-90" aria-hidden="true" />
              <span class="fz-nav-label font-medium" :aria-hidden="collapsed ? 'true' : undefined">{{ item.label }}</span>
            </RouterLink>
          </UTooltip>
        </template>

        <div class="mt-auto pt-4 space-y-1 border-t border-white/10">
          <UTooltip
            v-for="item in REFERENCE_NAV_ITEMS"
            :key="item.id"
            :text="item.label"
            :disabled="!collapsed"
            :content="{ side: 'left', sideOffset: 10 }"
          >
            <RouterLink
              :to="item.to"
              class="fz-nav-item min-h-11 flex items-center gap-2.5 text-sm"
              :aria-label="collapsed ? 'مرجع طراحی فرزام' : undefined"
              style="color: var(--fz-nav-text);"
              @click="sidebarOpen = false"
            >
              <UIcon :name="item.icon" class="size-4 shrink-0 opacity-75" aria-hidden="true" />
              <span class="fz-nav-label" :aria-hidden="collapsed ? 'true' : undefined">Design Playground</span>
            </RouterLink>
          </UTooltip>
        </div>
      </template>

      <template #footer="{ collapsed }">
        <FarzamUserMenu :tone="collapsed ? 'nav-icon' : 'nav'" :class="collapsed ? 'mx-auto' : ''" />
      </template>
    </UDashboardSidebar>

    <!-- Main Workspace Panel -->
    <UDashboardPanel
      :ui="{
        root: 'fz-app-panel min-w-0 flex-1 flex flex-col',
        body: 'flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-5 fz-mobile-scroll fz-panel-scroll lg:py-8'
      }"
    >
      <template #header>
        <UDashboardNavbar
          class="fz-topbar fz-frost fz-shell-topbar"
          :toggle="false"
          :ui="{
            root: 'h-13 lg:h-15 px-2 sm:px-4 shrink-0',
            left: 'min-w-0 flex items-center gap-2',
            right: 'shrink-0 flex items-center gap-1 sm:gap-2'
          }"
        >
          <template #leading>
            <!-- Mobile drawer trigger -->
            <UButton
              data-testid="shell-mobile-toggle"
              class="lg:hidden shrink-0 size-11 justify-center"
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-menu"
              aria-label="باز کردن منوی اصلی"
              @click="openMobileSidebar"
            />
            <!-- Desktop collapse/expand toggle -->
            <UButton
              data-testid="shell-collapse-btn"
              class="hidden lg:inline-flex shrink-0"
              color="neutral"
              variant="ghost"
              size="sm"
              :icon="sidebarCollapsed ? 'i-lucide-panel-right-open' : 'i-lucide-panel-right-close'"
              :aria-label="sidebarCollapsed ? 'باز کردن سایدبار' : 'جمع کردن سایدبار'"
              :aria-expanded="!sidebarCollapsed"
              aria-controls="farzam-app-shell-sidebar-navigation"
              @click="sidebarCollapsed = !sidebarCollapsed"
            />
            <FarzamBrandLockup class="sm:hidden" size="sm" />
            <div class="min-w-0 flex items-center gap-2">
              <h1 class="sr-only truncate font-semibold text-highlighted sm:not-sr-only">
                {{ title }}
              </h1>
            </div>
          </template>

          <template #right>
            <UButton
              data-testid="shell-command-btn"
              class="fz-touch-target justify-center"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-search"
              aria-label="جستجوی سریع"
              @click="commandOpen = true"
            >
              <span class="hidden md:inline text-[12px]">جستجو</span>
              <span class="hidden xl:inline text-[10px] font-mono opacity-60 px-1 rounded border border-current/20" dir="ltr">Ctrl K</span>
            </UButton>
            <FarzamColorModeButton tone="surface" size="sm" data-testid="shell-theme-toggle" />
            <div class="hidden sm:block lg:hidden">
              <FarzamUserMenu tone="bar" />
            </div>
            <div class="sm:hidden">
              <FarzamUserMenu tone="icon" />
            </div>
          </template>
        </UDashboardNavbar>
      </template>

      <template #body>
        <div class="w-full max-w-7xl mx-auto">
          <slot />
        </div>
      </template>
    </UDashboardPanel>

    <nav ref="mobileNav" class="fz-mobile-nav fz-frost flex items-stretch justify-evenly gap-1 lg:hidden" aria-label="ناوبری سریع میز کار">
      <RouterLink
        v-for="item in mobileNavItems"
        :key="item.id"
        :to="item.to"
        :aria-current="isActive(item) ? 'page' : undefined"
        class="fz-mobile-nav-item flex flex-1 min-w-0 flex-col items-center justify-center gap-1 px-1 py-1 text-center text-xs"
      >
        <UIcon :name="item.icon" class="size-4 shrink-0" aria-hidden="true" />
        <span class="min-w-0 leading-tight wrap-anywhere">{{ item.label }}</span>
      </RouterLink>
      <button
        type="button"
        data-testid="mobile-nav-menu"
        class="fz-mobile-nav-item flex flex-1 min-w-0 flex-col items-center justify-center gap-1 px-1 py-1 text-center text-xs"
        :aria-current="mobileMenuActive ? 'true' : undefined"
        :aria-expanded="sidebarOpen"
        @click="openMobileSidebar"
      >
        <UIcon name="i-lucide-menu" class="size-4 shrink-0" aria-hidden="true" />
        <span class="min-w-0 leading-tight wrap-anywhere">منو</span>
      </button>
    </nav>

    <!-- Global Quick-Jump Palette (active items & session actions only) -->
    <UModal v-model:open="commandOpen" :content="{ onCloseAutoFocus: restoreCommand }" title="دسترسی سریع"
      :ui="{ content: 'sm:max-w-lg' }">
      <template #content>
        <UCommandPalette
          :groups="commandGroups"
          placeholder="جستجو در منوهای فعال و اقدامات نشست..."
          :input="{ ui: { base: 'pe-14' } }"
          class="min-h-0"
        >
          <template #close>
            <UButton color="neutral" variant="ghost" icon="i-lucide-x" class="fz-touch-target justify-center"
              aria-label="بستن جستجوی سریع" @click="commandOpen = false" />
          </template>
        </UCommandPalette>
      </template>
    </UModal>
  </UDashboardGroup>
</template>
