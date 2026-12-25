<script lang="ts">
type DocumentItem = {
  key: string, item_code: string, item_name: string, qty: string, uom: string, stock_uom: string,
  rate_toman: string, is_stock_item: 0 | 1, server_amount?: string | number | null,
  uom_options: readonly { uom: string }[],
  has_serial_no?: 0 | 1, serial_no?: string, conversion_factor?: string
}
</script>

<script setup lang="ts" generic="Row extends DocumentItem">
import { computed } from 'vue'
import FzAmountInput from './FzAmountInput.vue'
import SerialBulkInput from './SerialBulkInput.vue'
import { uomLabel } from '../../services/itemService'
import { requiredSerialCount } from '../../services/inventoryService'

const props = withDefaults(defineProps<{
  items: Row[]
  choices: { name: string, item_name: string }[]
  linked?: (row: Row) => boolean
  busy?: boolean
  serialEnabled?: boolean
  rowTotal?: (row: Row) => string | null
  formatAmount: (amount: string | null) => string
}>(), { busy: false, serialEnabled: false })
const emit = defineEmits<{
  'update:items': [items: Row[]]
  'select-item': [index: number, itemCode: string]
  'select-uom': [index: number, uom: string]
  add: []
  remove: [index: number]
}>()

const itemOptions = computed(() => {
  const options = props.choices.map(item => ({
    value: item.name, label: `${item.item_name} · ${item.name}`
  }))
  for (const row of props.items) {
    if (row.item_code && !props.choices.some(item => item.name === row.item_code)) {
      options.push({ value: row.item_code, label: `${row.item_name} · ${row.item_code}` })
    }
  }
  return options
})

function update(index: number, key: 'qty' | 'rate_toman', value: string) {
  const items = props.items.map((item, rowIndex) => rowIndex === index ? { ...item, [key]: value } as Row : item)
  emit('update:items', items)
}

function updateSerial(index: number, value: string) {
  const items = props.items.map((item, rowIndex) => rowIndex === index ? { ...item, serial_no: value } as Row : item)
  emit('update:items', items)
}

const rowSerialRequired = (row: Row) => requiredSerialCount(row.qty, row.conversion_factor ?? '1')

function uomOptions(row: Row) {
  const values = [...new Set([
    ...(row.uom_options ?? []).map(option => option.uom),
    row.uom, row.stock_uom
  ].filter(Boolean))]
  return values.map(value => ({ value, label: uomLabel(value) }))
}

const rowAmount = (row: Row) => props.formatAmount(props.rowTotal ? props.rowTotal(row) : null)
</script>

<template>
  <div class="space-y-3" data-testid="document-items">
    <div class="hidden grid-cols-[minmax(0,2fr)_5rem_6.5rem_9rem_8rem_2.75rem] gap-3 px-1 text-xs font-medium text-muted lg:grid" aria-hidden="true">
      <span>کالا یا خدمت</span><span>تعداد</span><span>واحد</span><span>قیمت واحد (تومان)</span><span>جمع ردیف</span><span />
    </div>
    <TransitionGroup name="fz-row" tag="div" class="space-y-3">
    <article v-for="(row, index) in items" :key="row.key"
      class="grid min-w-0 gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3 lg:grid-cols-[minmax(0,2fr)_5rem_6.5rem_9rem_8rem_2.75rem] lg:items-start"
      :data-testid="`document-item-${index}`">
      <UFormField label="کالا یا خدمت" :name="`item_code_${index}`" required class="min-w-0" :ui="{ label: 'lg:sr-only' }">
        <USelectMenu
          :model-value="row.item_code" :items="itemOptions" placeholder="انتخاب کالا یا خدمت"
          class="min-h-11 w-full" :ui="{ content: 'z-60' }"
          value-key="value" :disabled="busy || !itemOptions.length || linked?.(row)"
          @update:model-value="emit('select-item', index, String($event ?? ''))"
        />
      </UFormField>
      <UFormField label="تعداد" :name="`qty_${index}`" required :ui="{ label: 'lg:sr-only' }">
        <UInput :model-value="row.qty" inputmode="decimal" dir="ltr" maxlength="30" :disabled="busy"
          class="w-full" :ui="{ base: 'min-h-11' }" @update:model-value="update(index, 'qty', String($event))" />
      </UFormField>
      <UFormField label="واحد" :name="`uom_${index}`" required :ui="{ label: 'lg:sr-only' }">
        <USelect :model-value="row.uom" :items="uomOptions(row)" placeholder="واحد" :disabled="busy || linked?.(row)"
          class="min-h-11 w-full" :ui="{ content: 'z-60' }" @update:model-value="emit('select-uom', index, String($event ?? ''))" />
      </UFormField>
      <UFormField label="قیمت واحد (تومان)" :name="`rate_${index}`" required :ui="{ label: 'lg:sr-only' }">
        <FzAmountInput :model-value="row.rate_toman" :disabled="busy" @update:model-value="update(index, 'rate_toman', $event)" />
      </UFormField>
      <div class="min-w-0">
        <p class="text-xs text-muted lg:sr-only">جمع ردیف</p>
        <p class="flex min-h-11 items-center text-sm font-semibold tabular-nums text-default" :data-testid="`row-total-${index}`">
          {{ rowAmount(row) }}
        </p>
      </div>
      <div class="flex items-end justify-end lg:items-start">
        <UTooltip :text="`حذف قلم ${index + 1}`">
          <UButton icon="i-lucide-trash" color="error" variant="ghost" class="size-11 justify-center"
            :aria-label="`حذف قلم ${index + 1}`" :disabled="busy" @click="emit('remove', index)" />
        </UTooltip>
      </div>
      <div v-if="serialEnabled && row.is_stock_item === 1 && row.has_serial_no === 1" class="min-w-0 lg:col-span-6">
        <SerialBulkInput :model-value="row.serial_no ?? ''" :required-count="rowSerialRequired(row)" :disabled="busy"
          :name="`serial_${index}`" :test-id="`serial-input-${index}`"
          @update:model-value="updateSerial(index, $event)" />
      </div>
    </article>
    </TransitionGroup>

    <p v-if="!items.length" role="status" class="rounded-fz-panel border border-dashed border-default p-4 text-sm text-muted">
      هنوز قلمی به خرید اضافه نشده است.
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton type="button" icon="i-lucide-plus" color="neutral" variant="outline" class="fz-touch-target" :disabled="busy" @click="emit('add')">
        افزودن قلم
      </UButton>
      <slot name="actions" />
    </div>
  </div>
</template>
