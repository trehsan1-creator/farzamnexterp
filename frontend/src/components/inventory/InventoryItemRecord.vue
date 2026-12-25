<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../farzam/FzRecordSkeleton.vue'
import { formatRialAsToman, itemGroupLabel, safeItemImage, uomLabel } from '../../services/itemService'
import {
  getDefaultCompany, getInventoryItemRecord, inventoryError, stockStatusColor, stockStatusLabel,
  type InventoryItemRecord, type StockMovementRow
} from '../../services/inventoryService'
import { formatJalaliDate, formatLocalizedNumber, toPersianDigits } from '../../utils/localization'

const props = defineProps<{ itemCode: string }>()

const record = ref<InventoryItemRecord>()
const company = ref('')
const loading = ref(true)
const loadError = ref('')
const refresh = ref(0)

const item = computed(() => record.value?.item)
const aggregate = computed(() => record.value?.aggregate)
const itemImage = computed(() => safeItemImage(item.value?.image))
const isStockItem = computed(() => Boolean(item.value?.is_stock_item))
const quantityText = computed(() => {
  const rows = aggregate.value?.quantityByUom ?? []
  if (!rows.length) return `۰ ${uomLabel(item.value?.stock_uom ?? '')}`
  return rows.map(entry => `${formatLocalizedNumber(entry.qty) ?? entry.qty} ${uomLabel(entry.uom)}`).join(' · ')
})
const lowHint = computed(() => {
  const value = aggregate.value
  if (!value || value.status !== 'low' || value.lowStockLevel === null) return ''
  return `کم‌موجودی بر اساس حد سفارش مجدد ${formatLocalizedNumber(value.lowStockLevel)}${value.lowStockWarehouse ? ` در ${value.lowStockWarehouse}` : ''}`
})
const warehouseText = (warehouse: string) => warehouse || '—'
const binRateText = (value: unknown) => {
  if (value === null || value === undefined || value === '') return '—'
  const numeric = Number(value)
  return Number.isFinite(numeric) ? formatRialAsToman(numeric) : '—'
}
const quantityByWarehouse = (value: unknown, uom?: string | null) =>
  `${formatLocalizedNumber(value as string | number) ?? value} ${uomLabel(uom || item.value?.stock_uom || '')}`
const serialRoute = computed(() => ({
  name: 'inventory', query: { tab: 'serials', item: props.itemCode }
}))
const movementsRoute = computed(() => ({
  name: 'inventory', query: { tab: 'movements', item: props.itemCode }
}))
const masterRoute = computed(() => ({ name: 'item-record', params: { id: props.itemCode } }))
const movementColor = (kind: StockMovementRow['operationKind']) => {
  if (kind === 'in' || kind === 'purchase') return 'success'
  if (kind === 'out') return 'error'
  if (kind === 'adjust') return 'warning'
  if (kind === 'transfer') return 'info'
  return 'neutral'
}
const dateTimeText = (row: StockMovementRow) => {
  if (!row.postingDatetime) return '—'
  const date = row.postingDatetime.slice(0, 10)
  const time = row.postingTime || row.postingDatetime.slice(11, 16)
  return time ? `${formatJalaliDate(date)} · ${toPersianDigits(time.slice(0, 5))}` : formatJalaliDate(date)
}
const qtyText = (row: StockMovementRow) => {
  const value = formatLocalizedNumber(Math.abs(row.displayQty)) ?? String(Math.abs(row.displayQty))
  const sign = row.displayQty > 0 ? '+' : row.displayQty < 0 ? '−' : ''
  return `${sign}${value} ${uomLabel(row.uom)}`
}

watch([() => props.itemCode, refresh], async ([code], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  loading.value = true
  loadError.value = ''
  record.value = undefined
  try {
    company.value = await getDefaultCompany()
    const data = await getInventoryItemRecord(code, company.value)
    if (current) record.value = data
  } catch (error) {
    if (current) loadError.value = inventoryError(error, 'پروندهٔ موجودی کالا بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4" data-testid="inventory-item-record">
    <FzRecordSkeleton v-if="loading" label="در حال بارگیری پروندهٔ موجودی…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری پروندهٔ موجودی" :description="loadError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
    </div>

    <template v-else-if="record && item && aggregate">
      <FzRecordHeader class="fz-reveal" :title="item.item_name">
        <template #badges>
          <UBadge color="primary" variant="subtle">{{ isStockItem ? 'کالای انبارشونده' : 'غیرانبارشونده' }}</UBadge>
          <UBadge v-if="item.has_serial_no" color="info" variant="subtle">دارای شماره سریال</UBadge>
          <UBadge v-if="isStockItem" :color="stockStatusColor(aggregate.status)" variant="subtle">
            {{ stockStatusLabel(aggregate.status) }}
          </UBadge>
          <UBadge :color="item.disabled ? 'neutral' : 'success'" variant="subtle">{{ item.disabled ? 'غیرفعال' : 'فعال' }}</UBadge>
        </template>
        <template #subtitle>
          کد کالا <bdi dir="ltr" class="wrap-anywhere">{{ item.item_code }}</bdi> · {{ itemGroupLabel(item.item_group) }}
        </template>
        <template #actions>
          <UButton :to="masterRoute" icon="i-lucide-package" color="neutral" variant="outline" class="fz-touch-target">
            پروندهٔ کالا
          </UButton>
        </template>
      </FzRecordHeader>

      <UAlert v-if="!isStockItem" color="neutral" variant="subtle" title="کالای غیرانبارشونده"
        description="این کالا یا خدمت در ERPNext به‌صورت انبارشونده تعریف نشده است و موجودی انبار، ارزش دفتری یا شماره سریال ندارد." />

      <template v-else>
        <UAlert v-if="lowHint" color="warning" variant="subtle" title="کم‌موجودی" :description="lowHint" />

        <div class="grid items-start gap-3 md:grid-cols-2 fz-reveal" style="--fz-reveal-order: 1">
          <FzRecordSection title="خلاصهٔ موجودی" icon="i-lucide-warehouse">
            <div class="flex flex-wrap items-start gap-3">
              <img v-if="itemImage" :src="itemImage" :alt="item.item_name"
                class="size-16 shrink-0 rounded-fz-control border border-default object-contain sm:size-20" />
              <dl class="grid min-w-0 flex-1 grid-cols-2 gap-3">
                <FzInfoItem label="واحد اندازه‌گیری">{{ uomLabel(item.stock_uom) }}</FzInfoItem>
                <FzInfoItem label="وضعیت موجودی">
                  <UBadge :color="stockStatusColor(aggregate.status)" variant="subtle">{{ stockStatusLabel(aggregate.status) }}</UBadge>
                </FzInfoItem>
                <FzInfoItem label="موجودی کل" class="col-span-full" data-testid="inventory-item-total-quantity">{{ quantityText }}</FzInfoItem>
                <FzInfoItem v-if="record.permissions.bin" label="ارزش دفتری" class="col-span-full" data-testid="inventory-item-book-value">
                  {{ formatRialAsToman(aggregate.bookValue) }}
                </FzInfoItem>
              </dl>
            </div>
            <p class="text-xs text-muted">مقادیر از موجودی واقعی ERPNext (Bin) خوانده می‌شوند؛ مقادیر با واحدهای متفاوت با هم جمع نمی‌شوند.</p>
          </FzRecordSection>

          <FzRecordSection title="سریال و دسترسی‌ها" icon="i-lucide-scan-barcode">
            <dl class="grid grid-cols-2 gap-3">
              <FzInfoItem label="شماره سریال">
                {{ item.has_serial_no ? 'دارای شماره سریال / IMEI' : 'بدون شماره سریال' }}
              </FzInfoItem>
              <FzInfoItem v-if="item.has_serial_no && record.permissions.serial" label="تعداد سریال ثبت‌شده">
                {{ record.serialCount === null ? '—' : toPersianDigits(record.serialCount) }}
              </FzInfoItem>
              <FzInfoItem v-if="record.permissions.sle" label="آخرین گردش">
                {{ record.movements.length ? dateTimeText(record.movements[0]!) : 'بدون گردش' }}
              </FzInfoItem>
            </dl>
            <div class="flex flex-wrap gap-2">
              <UButton v-if="item.has_serial_no && record.permissions.serial" :to="serialRoute" icon="i-lucide-scan-barcode"
                color="neutral" variant="outline" size="sm" class="fz-touch-target">
                مشاهدهٔ سریال‌های این کالا
              </UButton>
              <UButton v-if="record.permissions.sle" :to="movementsRoute" icon="i-lucide-history"
                color="neutral" variant="outline" size="sm" class="fz-touch-target">
                گردش کالای این کالا
              </UButton>
            </div>
          </FzRecordSection>
        </div>

        <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 2" title="موجودی به تفکیک انبار" icon="i-lucide-boxes"
          description="موجودی و ارزش دفتری هر انبار از داده‌های واقعی ERPNext.">
          <UAlert v-if="!record.permissions.bin" color="neutral" variant="subtle" title="عدم دسترسی به موجودی انبارها"
            description="برای مشاهدهٔ ریز موجودی و ارزش دفتری انبارها مجوز لازم را ندارید." />
          <p v-else-if="!record.bins.length" class="text-sm text-muted" role="status">
            هنوز موجودی ثبت‌شده‌ای برای این کالا در انبارها وجود ندارد.
          </p>
          <div v-else class="divide-y divide-default rounded-fz-panel border border-default" data-testid="inventory-item-bins">
            <div v-for="bin in record.bins" :key="`${bin.warehouse}-${bin.item_code}`"
              class="grid grid-cols-2 gap-2 p-3 text-sm sm:grid-cols-4">
              <FzInfoItem label="انبار">{{ warehouseText(bin.warehouse) }}</FzInfoItem>
              <FzInfoItem label="موجودی">{{ quantityByWarehouse(bin.actual_qty, bin.stock_uom) }}</FzInfoItem>
              <FzInfoItem label="ارزش واحد">{{ binRateText(bin.valuation_rate) }}</FzInfoItem>
              <FzInfoItem label="ارزش دفتری">{{ binRateText(bin.stock_value) }}</FzInfoItem>
            </div>
          </div>
        </FzRecordSection>

        <FzRecordSection v-if="record.reorderLevels.length" class="fz-reveal" style="--fz-reveal-order: 3"
          title="حد سفارش مجدد (Item Reorder)" icon="i-lucide-bell-ring"
          description="حد کم‌موجودی تعریف‌شده در ERPNext برای این کالا.">
          <div class="divide-y divide-default rounded-fz-panel border border-default">
            <div v-for="(level, index) in record.reorderLevels" :key="`${level.warehouse || level.warehouse_group}-${index}`"
              class="grid grid-cols-2 gap-2 p-3 text-sm sm:grid-cols-4">
              <FzInfoItem label="انبار یا گروه">{{ level.warehouse || level.warehouse_group || '—' }}</FzInfoItem>
              <FzInfoItem label="حد سفارش">{{ formatLocalizedNumber(level.warehouse_reorder_level ?? 0) ?? '۰' }}</FzInfoItem>
              <FzInfoItem label="تعداد سفارش">{{ formatLocalizedNumber(level.warehouse_reorder_qty ?? 0) ?? '۰' }}</FzInfoItem>
            </div>
          </div>
        </FzRecordSection>

        <FzRecordSection v-if="record.permissions.sle" class="fz-reveal" style="--fz-reveal-order: 4"
          title="آخرین گردش‌های کالا" icon="i-lucide-history"
          description="حداکثر ۸ گردش آخر از Stock Ledger Entry؛ گردش‌ها فقط خواندنی هستند.">
          <template #actions>
            <UButton :to="movementsRoute" color="neutral" variant="outline" size="sm" class="fz-touch-target" icon="i-lucide-history">
              همهٔ گردش‌ها
            </UButton>
          </template>
          <p v-if="!record.movements.length" class="text-sm text-muted" role="status">هنوز گردش کالایی برای این کالا ثبت نشده است.</p>
          <div v-else class="divide-y divide-default rounded-fz-panel border border-default">
            <article v-for="row in record.movements" :key="row.name" class="grid gap-2 p-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_9rem_9rem] sm:items-center">
              <span class="text-xs text-muted tabular-nums">{{ dateTimeText(row) }}</span>
              <div class="min-w-0">
                <UBadge :color="movementColor(row.operationKind)" variant="subtle">{{ row.operationLabel }}</UBadge>
                <p class="mt-1 text-xs text-muted"><span class="wrap-anywhere">{{ row.warehouse }}</span></p>
              </div>
              <span class="font-medium tabular-nums" :class="row.displayQty > 0 ? 'text-success' : row.displayQty < 0 ? 'text-error' : 'text-muted'">
                {{ qtyText(row) }}
              </span>
              <div class="min-w-0 text-xs">
                <RouterLink v-if="row.sourceRoute" :to="row.sourceRoute" class="font-medium text-primary hover:underline">
                  <bdi dir="ltr" class="wrap-anywhere">{{ row.voucherNo }}</bdi>
                </RouterLink>
                <bdi v-else dir="ltr" class="wrap-anywhere">{{ row.voucherNo }}</bdi>
              </div>
            </article>
          </div>
        </FzRecordSection>
      </template>
    </template>
  </section>
</template>
