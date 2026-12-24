<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import FzListControls from '../components/farzam/FzListControls.vue'
import FarzamAppShell from '../components/farzam/FarzamAppShell.vue'
import ItemRecord from '../components/items/ItemRecord.vue'
import { useAuth } from '../composables/useAuth'
import FzRecordModal from '../components/farzam/FzRecordModal.vue'
import {
  ITEM_KINDS, ITEM_PAGE_SIZE, hasItemPermission, itemError, itemGroupLabel, itemKindLabel, listItemGroupChoices,
  listItems, uomLabel, type Item, type ItemKindFilter, type ItemStatus
} from '../services/itemService'
import { toPersianDigits } from '../utils/localization'

const router = useRouter()
const auth = useAuth()
const search = ref('')
const searchTerm = refDebounced(search, 300)
const group = ref('all')
const kind = ref<ItemKindFilter>('all')
const status = ref<ItemStatus>('all')
const page = ref(1)
const refresh = ref(0)
const rows = ref<Item[]>([])
const hasNext = ref(false)
const loading = ref(true)
const listError = ref('')
const canCreate = ref(false)
const groups = ref<string[]>([])
const groupsError = ref('')
const dialogOpen = ref(false)
const dialogPreset = ref<'stock' | 'non_stock'>('stock')
const createBusy = ref(false)
const createDirty = ref(false)
watch(dialogOpen, open => { if (!open) createDirty.value = false })
const filterCount = computed(() => [group.value, kind.value, status.value].filter(value => value !== 'all').length)
const hasFilters = computed(() => Boolean(search.value.trim()) || group.value !== 'all' || kind.value !== 'all' || status.value !== 'all')
const isUpdating = computed(() => loading.value || search.value !== searchTerm.value)
const groupOptions = computed(() => [
  { value: 'all', label: 'همه' },
  ...groups.value.map(value => ({ value, label: itemGroupLabel(value) }))
])
const statusOptions = [
  { value: 'all', label: 'همه' },
  { value: 'active', label: 'فعال' },
  { value: 'disabled', label: 'غیرفعال' }
]
const columns = [
  { accessorKey: 'item_name', header: 'نام کالا یا خدمت' },
  { accessorKey: 'item_group', header: 'گروه' },
  { accessorKey: 'stock_uom', header: 'واحد' },
  { accessorKey: 'is_stock_item', header: 'نوع' },
  { accessorKey: 'disabled', header: 'وضعیت' }
]
const range = computed(() => {
  const start = (page.value - 1) * ITEM_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + rows.value.length - 1)}`
})
const dialogTitle = computed(() => dialogPreset.value === 'stock' ? 'ثبت کالای جدید' : 'ثبت خدمت جدید')

watch([searchTerm, group, kind, status], () => { page.value = 1 })

watch([auth.user, refresh], async ([user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  groupsError.value = ''
  if (!user) {
    canCreate.value = false
    return
  }
  const [allowed, choices] = await Promise.all([
    hasItemPermission('create').catch(() => false),
    listItemGroupChoices().catch(() => null)
  ])
  if (!current) return
  canCreate.value = allowed
  if (choices) groups.value = choices
  else groupsError.value = 'فهرست گروه‌های کالا بارگیری نشد.'
}, { immediate: true })

watch([searchTerm, group, kind, status, page, auth.user, refresh], async ([query, itemGroup, itemKind, itemStatus, currentPage, user], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  rows.value = []
  hasNext.value = false
  listError.value = ''
  loading.value = true
  if (!user) return
  try {
    const result = await listItems({ search: query, group: itemGroup, kind: itemKind, status: itemStatus, page: currentPage })
    if (!current) return
    if (result.rows.length === 0 && currentPage > 1) {
      page.value--
      return
    }
    rows.value = result.rows
    hasNext.value = result.hasNext
  } catch (error) {
    if (current) listError.value = itemError(error, 'فهرست کالاها و خدمات بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

function resetFilters() {
  search.value = ''
  resetAdvancedFilters()
}

function resetAdvancedFilters() {
  group.value = 'all'
  kind.value = 'all'
  status.value = 'all'
}

function openCreate(preset: 'stock' | 'non_stock') {
  dialogPreset.value = preset
  dialogOpen.value = true
}

function onCreated(id: string) {
  dialogOpen.value = false
  void router.push({ name: 'item-record', params: { id } })
}

function verifyList(name: string) {
  resetFilters()
  search.value = name
  page.value = 1
  refresh.value++
}
</script>

<template>
  <FarzamAppShell title="کالاها و خدمات">
    <div class="space-y-4" data-testid="items-page">
      <header class="fz-heading flex flex-wrap items-end justify-between gap-3">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">مدیریت کالاها و خدمات</h2>
        <div v-if="canCreate" class="flex flex-wrap gap-2">
          <UButton icon="i-lucide-package" class="fz-touch-target" @click="openCreate('stock')">کالای جدید</UButton>
          <UButton icon="i-lucide-plus" color="neutral" variant="outline" class="fz-touch-target" @click="openCreate('non_stock')">خدمت جدید</UButton>
        </div>
      </header>

      <p v-if="groupsError" role="status" class="text-sm text-muted">{{ groupsError }}</p>

      <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4', footer: 'p-3 sm:px-4' }">
        <template #header>
          <FzListControls :count="filterCount" @reset="resetAdvancedFilters">
            <template #search>
              <UFormField label="جستجوی کالا یا خدمت" class="min-w-0">
                <UInput
                  v-model="search" type="search" autocomplete="off" maxlength="100" icon="i-lucide-search"
                  placeholder="نام، کد یا شرح کالا و خدمت"
                  class="w-full" :ui="{ base: 'min-h-11' }"
                />
              </UFormField>
            </template>
            <template #filters="{ portal }">
              <UFormField label="گروه" class="min-w-0">
                <USelect :portal="portal" :ui="{ content: 'z-60' }" v-model="group" :items="groupOptions" class="fz-touch-target w-full lg:min-w-40" />
              </UFormField>
              <UFormField label="نوع" class="min-w-0">
                <USelect :portal="portal" :ui="{ content: 'z-60' }" v-model="kind" :items="[...ITEM_KINDS]" class="fz-touch-target w-full lg:min-w-32" />
              </UFormField>
              <UFormField label="وضعیت" class="min-w-0">
                <USelect :portal="portal" :ui="{ content: 'z-60' }" v-model="status" :items="statusOptions" class="fz-touch-target w-full lg:min-w-32" />
              </UFormField>
            </template>
          </FzListControls>
        </template>

        <div :aria-busy="isUpdating">
          <div v-if="isUpdating" role="status" class="grid gap-3 p-4">
            <span class="text-sm text-muted">در حال بارگیری کالاها و خدمات…</span>
            <USkeleton v-for="line in 3" :key="line" class="h-10 w-full rounded-fz-control" />
          </div>
          <div v-else-if="listError" class="space-y-3 p-4">
            <UAlert role="alert" title="خطا در بارگیری کالاها و خدمات" :description="listError" color="error" variant="subtle" />
            <UButton type="button" class="fz-touch-target" color="neutral" variant="outline" @click="refresh++">تلاش دوباره</UButton>
          </div>
          <div v-else-if="!rows.length" class="space-y-3 p-5 text-sm">
            <p role="status" class="font-medium text-highlighted">{{ hasFilters ? 'کالا یا خدمتی مطابق جستجو پیدا نشد.' : 'هنوز کالا یا خدمت قابل‌مشاهده‌ای وجود ندارد.' }}</p>
            <UButton v-if="hasFilters" color="neutral" variant="outline" class="fz-touch-target" @click="resetFilters">پاک‌کردن فیلترها</UButton>
          </div>
          <template v-else>
            <UTable :data="rows" :columns="columns" class="hidden md:block" :ui="{ base: 'w-full table-fixed', th: 'px-5 py-3 text-sm first:w-2/5', td: 'px-5 py-3 text-sm' }">
              <template #item_name-cell="{ row }">
                <UButton
                  :to="{ name: 'item-record', params: { id: row.original.name } }"
                  variant="link" color="primary" class="fz-touch-target max-w-full px-0 text-start text-sm font-semibold"
                >
                  <span class="grid min-w-0 gap-0.5">
                    <span class="wrap-anywhere">{{ row.original.item_name }}</span>
                    <span class="text-xs font-normal text-muted"><bdi dir="ltr" class="wrap-anywhere">{{ row.original.item_code }}</bdi></span>
                  </span>
                </UButton>
              </template>
              <template #item_group-cell="{ row }"><span class="wrap-anywhere">{{ itemGroupLabel(row.original.item_group) }}</span></template>
              <template #stock_uom-cell="{ row }">{{ uomLabel(row.original.stock_uom) }}</template>
              <template #is_stock_item-cell="{ row }">{{ itemKindLabel(row.original.is_stock_item) }}</template>
              <template #disabled-cell="{ row }">
                <UBadge :color="row.original.disabled ? 'neutral' : 'success'" variant="subtle">{{ row.original.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
              </template>
            </UTable>
            <ul class="divide-y divide-default md:hidden" data-testid="items-records-mobile" aria-label="فهرست کالاها و خدمات">
              <li v-for="row in rows" :key="row.name">
                <RouterLink :to="{ name: 'item-record', params: { id: row.name } }" class="flex min-h-16 w-full items-center justify-between gap-2 px-3 py-2 text-start hover:bg-elevated">
                  <span class="grid min-w-0 gap-1">
                    <span class="text-sm font-semibold text-highlighted wrap-anywhere">{{ row.item_name }}</span>
                    <span class="text-xs text-muted wrap-anywhere"><bdi dir="ltr" class="font-medium">{{ row.item_code }}</bdi></span>
                    <span class="text-xs text-muted wrap-anywhere">{{ itemKindLabel(row.is_stock_item) }} · {{ itemGroupLabel(row.item_group) }} · {{ uomLabel(row.stock_uom) }}</span>
                  </span>
                  <UBadge :color="row.disabled ? 'neutral' : 'success'" variant="subtle" class="shrink-0">{{ row.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
                </RouterLink>
              </li>
            </ul>
          </template>
        </div>

        <template v-if="!isUpdating && rows.length" #footer>
          <nav aria-label="صفحه‌بندی کالاها و خدمات" class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-sm text-muted tabular-nums">ردیف {{ range }}</span>
            <div class="flex items-center gap-2">
              <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="صفحهٔ قبل" :disabled="page === 1" @click="page--" />
              <span class="fz-page" aria-current="page">{{ toPersianDigits(page) }}</span>
              <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="صفحهٔ بعد" :disabled="!hasNext" @click="page++" />
            </div>
          </nav>
        </template>
      </UCard>
    </div>
    <FzRecordModal v-slot="{ cancel }" v-model:open="dialogOpen" :title="dialogTitle" wide
      description="فیلدهای ستاره‌دار را برای ثبت کامل کنید." :dirty="createDirty" :saving="createBusy">
      <ItemRecord v-if="dialogOpen" :item-id="null" :preset="dialogPreset" @created="onCreated" @cancel="cancel"
        @busy="createBusy = $event" @dirty="createDirty = $event" @verify-list="verifyList" />
    </FzRecordModal>
  </FarzamAppShell>
</template>
