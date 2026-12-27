<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import InventoryMovementsPanel from '../components/inventory/InventoryMovementsPanel.vue'
import InventoryOperationsPanel from '../components/inventory/InventoryOperationsPanel.vue'
import InventorySerialsPanel from '../components/inventory/InventorySerialsPanel.vue'
import InventoryStockPanel from '../components/inventory/InventoryStockPanel.vue'
import InventoryWarehousesPanel from '../components/inventory/InventoryWarehousesPanel.vue'
import {
  getDefaultCompany, hasInventoryPermission, inventoryError
} from '../services/inventoryService'

type TabId = 'stock' | 'serials' | 'operations' | 'movements' | 'warehouses'
const TAB_DEFS: { id: TabId; label: string; icon: string }[] = [
  { id: 'stock', label: 'موجودی کالاها', icon: 'i-lucide-boxes' },
  { id: 'serials', label: 'سریال و IMEI', icon: 'i-lucide-scan-barcode' },
  { id: 'operations', label: 'عملیات انبار', icon: 'i-lucide-arrow-down-up' },
  { id: 'movements', label: 'گردش کالا', icon: 'i-lucide-history' },
  { id: 'warehouses', label: 'مدیریت انبارها', icon: 'i-lucide-warehouse' }
]

const route = useRoute()
const router = useRouter()
const company = ref('')
const loading = ref(true)
const loadError = ref('')
const permissions = reactive({ stock: false, serials: false, operations: false, movements: false, warehouses: false })
const tab = ref<TabId>(normalizeTab(route.query.tab))

function normalizeTab(value: unknown): TabId {
  const raw = typeof value === 'string' ? value : ''
  return TAB_DEFS.some(entry => entry.id === raw) ? raw as TabId : 'stock'
}

const queryItem = computed(() => typeof route.query.item === 'string' ? route.query.item : '')
const queryWarehouse = computed(() => typeof route.query.warehouse === 'string' ? route.query.warehouse : '')
const visibleTabs = computed(() => TAB_DEFS.filter(entry => permissions[entry.id]))
const activeTab = computed<TabId | null>(() => visibleTabs.value.some(entry => entry.id === tab.value)
  ? tab.value : visibleTabs.value[0]?.id ?? null)
const activeTabLabel = computed(() => TAB_DEFS.find(entry => entry.id === activeTab.value)?.label ?? '')

watch(() => route.query.tab, value => {
  const next = normalizeTab(value)
  if (next !== tab.value) tab.value = next
})

function selectTab(id: TabId, extra: Record<string, string> = {}) {
  tab.value = id
  void router.replace({ query: { ...route.query, tab: id, ...extra } })
}

function viewWarehouseStock(warehouse: string) {
  selectTab('stock', { warehouse })
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [comp, bin, serial, entryRead, entryCreate, recoRead, recoCreate, sle, warehouse] = await Promise.all([
      getDefaultCompany(),
      hasInventoryPermission('Bin', 'read').catch(() => false),
      hasInventoryPermission('Serial No', 'read').catch(() => false),
      hasInventoryPermission('Stock Entry', 'read').catch(() => false),
      hasInventoryPermission('Stock Entry', 'create').catch(() => false),
      hasInventoryPermission('Stock Reconciliation', 'read').catch(() => false),
      hasInventoryPermission('Stock Reconciliation', 'create').catch(() => false),
      hasInventoryPermission('Stock Ledger Entry', 'read').catch(() => false),
      hasInventoryPermission('Warehouse', 'read').catch(() => false)
    ])
    company.value = comp
    permissions.stock = bin
    permissions.serials = serial
    permissions.operations = entryRead || entryCreate || recoRead || recoCreate
    permissions.movements = sle
    permissions.warehouses = warehouse
  } catch (error) {
    loadError.value = inventoryError(error, 'اطلاعات انبار بارگیری نشد.')
  } finally {
    loading.value = false
  }
}
void load()
</script>

<template>
  <section class="min-w-0 space-y-4" data-testid="inventory-page">
    <div class="flex flex-wrap items-end justify-between gap-2">
      <div class="min-w-0">
        <h2 class="text-xl font-bold text-highlighted">انبار و موجودی</h2>
        <p class="mt-1 text-sm text-muted">
          موجودی کالاها، سریال و IMEI، عملیات انبار، گردش کالا و مدیریت انبارها — همه بر پایهٔ اسناد واقعی ERPNext.
        </p>
      </div>
      <p v-if="company" class="text-xs text-muted">شرکت: <span class="font-medium text-default">{{ company }}</span></p>
    </div>

    <div v-if="loading" role="status" class="fz-skeleton-delayed space-y-3">
      <span class="text-sm text-muted">در حال بارگیری بخش‌های انبار…</span>
      <USkeleton class="h-12 w-full rounded-fz-panel" />
      <USkeleton class="h-40 w-full rounded-fz-panel" />
    </div>
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری انبار" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="load">تلاش دوباره</UButton>
    </div>
    <UAlert v-else-if="!visibleTabs.length" color="neutral" variant="subtle" title="عدم دسترسی به بخش‌های انبار"
      description="برای مشاهدهٔ موجودی، سریال‌ها، عملیات یا اسناد انبار مجوز لازم را ندارید. در صورت نیاز با مدیر سامانه هماهنگ کنید." />

    <template v-else>
      <div class="flex min-w-0 gap-1 overflow-x-auto rounded-fz-panel border border-default bg-[var(--ui-bg-elevated)] p-1"
        role="tablist" aria-label="بخش‌های انبار" data-testid="inventory-tabs">
        <UButton v-for="entry in visibleTabs" :key="entry.id" :icon="entry.icon" :label="entry.label"
          :color="activeTab === entry.id ? 'primary' : 'neutral'" :variant="activeTab === entry.id ? 'solid' : 'ghost'"
          role="tab" :aria-selected="activeTab === entry.id" :aria-controls="`inventory-panel-${entry.id}`"
          class="fz-touch-target shrink-0" :data-testid="`inventory-tab-${entry.id}`"
          @click="selectTab(entry.id)" />
      </div>

      <div v-if="activeTab" :key="activeTab" :id="`inventory-panel-${activeTab}`" role="tabpanel" :aria-label="activeTabLabel"
        data-testid="inventory-panel">
        <InventoryStockPanel v-if="activeTab === 'stock'" :company="company" :initial-warehouse="queryWarehouse" />
        <InventorySerialsPanel v-else-if="activeTab === 'serials'" :company="company"
          :initial-item="queryItem" :initial-warehouse="queryWarehouse" />
        <InventoryOperationsPanel v-else-if="activeTab === 'operations'" :company="company" />
        <InventoryMovementsPanel v-else-if="activeTab === 'movements'" :company="company"
          :initial-item="queryItem" :initial-warehouse="queryWarehouse" />
        <InventoryWarehousesPanel v-else-if="activeTab === 'warehouses'" :company="company"
          @view-stock="viewWarehouseStock" />
      </div>
    </template>
  </section>
</template>
