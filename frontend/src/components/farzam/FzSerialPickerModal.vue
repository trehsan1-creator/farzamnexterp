<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { listAvailableSerials, type AvailableSerialRow } from '../../services/salesService'
import { parseSerialInput } from '../../utils/serialInput'
import { toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{
  itemCode: string
  itemName?: string
  warehouse: string
  selectedText: string
  requiredCount: number | null
  excludedSerials?: string[]
}>(), { itemName: '', excludedSerials: () => [] })

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ apply: [serialText: string] }>()

const search = ref('')
const searchTerm = refDebounced(search, 250)
const loading = ref(false)
const loadError = ref('')
const rows = ref<AvailableSerialRow[]>([])
const chosen = ref<string[]>([])

const excludedSet = computed(() => new Set(props.excludedSerials.map(s => s.toLowerCase())))
const chosenSet = computed(() => new Set(chosen.value.map(s => s.toLowerCase())))
const visibleRows = computed(() => rows.value.filter(row => !excludedSet.value.has((row.serial_no || row.name).toLowerCase())))
const countLabel = computed(() => {
  const picked = toPersianDigits(chosen.value.length)
  return props.requiredCount !== null
    ? `انتخاب‌شده: ${picked} از ${toPersianDigits(props.requiredCount)}`
    : `انتخاب‌شده: ${picked}`
})

watch(open, isOpen => {
  if (isOpen) {
    search.value = ''
    chosen.value = parseSerialInput(props.selectedText).unique
      .filter(s => !excludedSet.value.has(s.toLowerCase()))
  }
})

watch([open, searchTerm, () => props.itemCode, () => props.warehouse], async ([isOpen, query, code, wh], _, onCleanup) => {
  if (!isOpen || !code || !wh) return
  let current = true
  onCleanup(() => { current = false })
  loading.value = true
  loadError.value = ''
  try {
    const result = await listAvailableSerials({ itemCode: code, warehouse: wh, search: query, limit: 150 })
    if (current) rows.value = result
  } catch {
    if (current) {
      rows.value = []
      loadError.value = 'فهرست سریال‌های موجود از ERPNext دریافت نشد.'
    }
  } finally {
    if (current) loading.value = false
  }
})

function toggle(serial: string, checked: boolean) {
  const key = serial.toLowerCase()
  if (checked) {
    if (!chosenSet.value.has(key)) chosen.value = [...chosen.value, serial]
  } else {
    chosen.value = chosen.value.filter(s => s.toLowerCase() !== key)
  }
}

function applySelection() {
  emit('apply', chosen.value.join('\n'))
  open.value = false
}
</script>

<template>
  <UModal v-model:open="open" title="انتخاب سریال / IMEI موجود"
    :description="`${itemName || itemCode} · انبار: ${warehouse || '—'}`"
    :ui="{ content: 'sm:max-w-xl' }" data-testid="serial-picker-modal">
    <template #body>
      <div class="space-y-3">
        <UInput v-model="search" type="search" autocomplete="off" icon="i-lucide-search"
          placeholder="جستجوی شماره سریال یا IMEI" class="w-full" :ui="{ base: 'min-h-11' }" />
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-medium text-highlighted" data-testid="serial-picker-count">{{ countLabel }}</span>
          <UButton v-if="chosen.length" size="xs" color="neutral" variant="ghost" @click="chosen = []">پاک‌کردن انتخاب</UButton>
        </div>

        <div v-if="loading" role="status" class="space-y-2 py-4 text-center text-sm text-muted">
          در حال بارگیری سریال‌های موجود…
        </div>
        <UAlert v-else-if="loadError" role="alert" color="error" variant="subtle" :description="loadError" />
        <p v-else-if="!visibleRows.length" role="status"
          class="rounded-fz-panel border border-dashed border-default p-4 text-sm text-muted">
          سریال موجود و فعالی برای این کالا در انبار انتخاب‌شده پیدا نشد.
        </p>
        <ul v-else class="max-h-72 divide-y divide-default overflow-y-auto rounded-fz-panel border border-default">
          <li v-for="row in visibleRows" :key="row.name" class="flex items-center px-3 py-2">
            <UCheckbox :model-value="chosenSet.has((row.serial_no || row.name).toLowerCase())"
              :label="row.serial_no || row.name" class="min-h-11 w-full items-center font-mono text-sm"
              @update:model-value="toggle(row.serial_no || row.name, Boolean($event))" />
          </li>
        </ul>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" @click="open = false">انصراف</UButton>
        <UButton color="primary" class="fz-touch-target" @click="applySelection">
          اعمال {{ toPersianDigits(chosen.length) }} سریال
        </UButton>
      </div>
    </template>
  </UModal>
</template>
