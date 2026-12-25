<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import FzViewToggle from '../farzam/FzViewToggle.vue'
import {
  inventoryError, listStockOperations, loadInventoryContext, operationKindLabel, STOCK_OPERATION_KINDS,
  type InventoryContext, type OperationListRow, type StockOperationKind
} from '../../services/inventoryService'
import { formatJalaliDate, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ company?: string }>(), { company: '' })

const desktop = useMediaQuery('(min-width: 48rem)')
const view = ref<'table' | 'card'>(desktop.value ? 'table' : 'card')
const viewChosen = ref(false)
watch(desktop, value => { if (!viewChosen.value) view.value = value ? 'table' : 'card' })
watch(view, () => { viewChosen.value = true })

const context = ref<InventoryContext>()
const contextError = ref('')
const rows = ref<OperationListRow[]>([])
const warnings = ref<string[]>([])
const loading = ref(true)
const refresh = ref(0)

const canCreate = (kind: StockOperationKind) => context.value
  ? (kind === 'reconciliation' ? context.value.permissions.reconciliation.create : context.value.permissions.stockEntry.create)
  : false
const canReadList = computed(() => context.value
  ? context.value.permissions.stockEntry.read || context.value.permissions.reconciliation.read
  : false)
const operationCards = computed(() => STOCK_OPERATION_KINDS
  .filter(entry => canCreate(entry.kind))
  .map(entry => ({
    ...entry,
    to: { name: 'inventory-operation', params: { kind: entry.kind, id: 'new' } }
  })))
const financialIssues = computed(() => context.value?.financialIssues ?? [])
const columns = [
  { accessorKey: 'kindLabel', header: 'نوع عملیات' },
  { accessorKey: 'name', header: 'شماره سند' },
  { accessorKey: 'date', header: 'تاریخ' },
  { accessorKey: 'warehouseLabel', header: 'انبار' },
  { accessorKey: 'statusLabel', header: 'وضعیت' },
  { id: 'actions', header: 'عملیات' }
]
const kindIcon = (kind: OperationListRow['kind']) => STOCK_OPERATION_KINDS.find(entry => entry.kind === kind)?.icon ?? 'i-lucide-file-text'
const viewLabel = (row: OperationListRow) => `مشاهده سند ${row.name}`
const dateText = (value: string) => value ? formatJalaliDate(value) : '—'

watch([() => props.company, refresh], async ([, ], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  loading.value = true
  contextError.value = ''
  warnings.value = []
  try {
    const ctx = await loadInventoryContext(props.company)
    if (!current) return
    context.value = ctx
    warnings.value = [...ctx.warnings]
    rows.value = []
    if (ctx.permissions.stockEntry.read || ctx.permissions.reconciliation.read) {
      const result = await listStockOperations(ctx.company)
      if (!current) return
      rows.value = result.rows
      warnings.value = [...new Set([...warnings.value, ...result.warnings])]
    }
  } catch (error) {
    if (current) contextError.value = inventoryError(error, 'تنظیمات و اسناد انبار بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <div class="space-y-4" data-testid="inventory-operations-panel">
    <div v-if="loading" role="status" class="fz-skeleton-delayed grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <span class="sr-only">در حال بارگیری عملیات انبار…</span>
      <USkeleton v-for="line in 4" :key="line" class="h-24 w-full rounded-fz-panel" />
    </div>
    <div v-else-if="contextError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری عملیات انبار" :description="contextError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>
    <template v-else>
      <div v-if="operationCards.length" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="operation-cards">
        <RouterLink v-for="card in operationCards" :key="card.kind" :to="card.to"
          class="group flex min-w-0 items-start gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-elevated)] p-3 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :data-testid="`operation-card-${card.kind}`">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-fz-control bg-[var(--ui-bg-muted)] text-primary">
            <UIcon :name="card.icon" class="size-5" aria-hidden="true" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-semibold text-highlighted">{{ card.label }}</span>
            <span class="mt-0.5 block text-xs text-muted">{{ card.description }}</span>
          </span>
          <UIcon name="i-lucide-chevron-left" class="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
        </RouterLink>
      </div>
      <UAlert v-else color="neutral" variant="subtle" title="ثبت عملیات انبار"
        description="برای ثبت ورود، خروج، انتقال یا اصلاح موجودی مجوز لازم را ندارید؛ اسناد ثبت‌شده در صورت داشتن مجوز مشاهده نمایش داده می‌شوند." />

      <UAlert v-if="financialIssues.length" color="warning" variant="subtle" title="بررسی تنظیمات مالی ERPNext"
        :description="`${financialIssues.join(' ')} تا رفع این موارد، ثبت نهایی عملیات مرتبط مسدود است.`" />

      <UCard :ui="{ body: 'p-0 sm:p-0', header: 'p-3 sm:p-4' }">
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-base font-semibold text-highlighted">اسناد اخیر انبار</h3>
              <p class="text-xs text-muted">ورود، خروج، انتقال و اصلاح موجودی ثبت‌شده در ERPNext (حداکثر ۲۰ سند آخر).</p>
            </div>
            <div class="flex items-center gap-2">
              <UButton icon="i-lucide-refresh-cw" color="neutral" variant="outline" size="sm" class="fz-touch-target"
                :loading="loading" aria-label="به‌روزرسانی فهرست اسناد انبار" @click="refresh++">به‌روزرسانی</UButton>
              <FzViewToggle v-model="view" />
            </div>
          </div>
        </template>

        <div v-if="warnings.length" class="border-b border-default p-3">
          <UAlert color="warning" variant="subtle" title="بررسی دسترسی یا بارگیری اسناد" :description="warnings.join(' ')" />
        </div>
        <div v-if="!canReadList && !rows.length" class="p-5 text-sm text-muted" role="status">
          مجوز مشاهدهٔ اسناد انبار را ندارید.
        </div>
        <div v-else-if="!rows.length" class="p-5 text-sm text-muted" role="status">
          هنوز سند ورود، خروج، انتقال یا اصلاح موجودی ثبت نشده است.
        </div>
        <template v-else>
          <UTable v-if="view === 'table'" :data="rows" :columns="columns" data-testid="inventory-operations-table"
            :ui="{ base: 'w-full min-w-[52rem] table-fixed', th: 'px-4 py-3 text-sm first:w-44 last:w-20', td: 'px-4 py-3 text-sm whitespace-normal' }">
            <template #kindLabel-cell="{ row }">
              <span class="flex items-center gap-2">
                <UIcon :name="kindIcon(row.original.kind)" class="size-4 shrink-0 text-muted" aria-hidden="true" />
                <span class="wrap-anywhere">{{ row.original.kindLabel }}</span>
              </span>
            </template>
            <template #name-cell="{ row }"><bdi dir="ltr" class="wrap-anywhere">{{ row.original.name }}</bdi></template>
            <template #date-cell="{ row }">{{ dateText(row.original.date) }}</template>
            <template #warehouseLabel-cell="{ row }"><span class="wrap-anywhere">{{ row.original.warehouseLabel }}</span></template>
            <template #statusLabel-cell="{ row }">
              <UBadge :color="row.original.statusColor" variant="subtle">{{ row.original.statusLabel }}</UBadge>
            </template>
            <template #actions-cell="{ row }">
              <UTooltip :text="viewLabel(row.original)">
                <UButton :to="row.original.route" icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
                  class="min-h-11 min-w-11 justify-center" :aria-label="viewLabel(row.original)" />
              </UTooltip>
            </template>
          </UTable>
          <div v-else class="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="inventory-operations-cards" role="list" aria-label="اسناد اخیر انبار">
            <article v-for="row in rows" :key="`${row.kind}-${row.name}`" role="listitem"
              class="flex min-w-0 flex-col gap-2 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
              <div class="flex items-start justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2">
                  <UIcon :name="kindIcon(row.kind)" class="size-4 shrink-0 text-muted" aria-hidden="true" />
                  <span class="text-sm font-semibold text-highlighted">{{ row.kindLabel }}</span>
                </div>
                <UBadge :color="row.statusColor" variant="subtle" class="shrink-0">{{ row.statusLabel }}</UBadge>
              </div>
              <dl class="grid grid-cols-2 gap-2 text-xs">
                <div class="col-span-full"><dt class="text-muted">شماره سند</dt><dd class="text-default"><bdi dir="ltr" class="wrap-anywhere">{{ row.name }}</bdi></dd></div>
                <div><dt class="text-muted">تاریخ</dt><dd class="text-default">{{ dateText(row.date) }}</dd></div>
                <div><dt class="text-muted">انبار</dt><dd class="wrap-anywhere text-default">{{ row.warehouseLabel }}</dd></div>
              </dl>
              <div class="mt-auto flex justify-end border-t border-default pt-1.5">
                <UButton :to="row.route" icon="i-lucide-eye" color="neutral" variant="outline" size="sm"
                  class="fz-touch-target" :aria-label="viewLabel(row)">مشاهدهٔ سند</UButton>
              </div>
            </article>
          </div>
          <p class="border-t border-default px-4 py-2 text-xs text-muted tabular-nums">
            نمایش {{ toPersianDigits(rows.length) }} سند اخیر · {{ operationKindLabel('receipt') }}، {{ operationKindLabel('issue') }}، {{ operationKindLabel('transfer') }} و {{ operationKindLabel('reconciliation') }}
          </p>
        </template>
      </UCard>
    </template>
  </div>
</template>
