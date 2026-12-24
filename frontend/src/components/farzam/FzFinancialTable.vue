<script setup lang="ts">
import { computed, ref } from 'vue'
import { SAMPLE_ROWS, type SampleRow } from '../../data/playground'

function focusDrawer(event: Event) {
  event.preventDefault()
  if (event.target instanceof HTMLElement) event.target.focus({ preventScroll: true })
}

// Generic table & currency display toggle (display only — base value stored in Rial)
const rows = ref([...SAMPLE_ROWS])
const selected = ref<string[]>([])
const page = ref(1)
const size = ref(10)
const displayUnit = ref<'toman' | 'rial'>('toman')
const unitItems = [{ label: 'تومان', value: 'toman' }, { label: 'ریال', value: 'rial' }]
const filterOpen = ref(false)
const statuses = [
  { label: 'همه', value: 'all' },
  { label: 'فعال', value: 'فعال' },
  { label: 'در انتظار', value: 'در انتظار' },
  { label: 'غیرفعال', value: 'غیرفعال' }
] as const
const statusOptions = statuses.map(item => ({ ...item }))
type StatusFilter = typeof statuses[number]['value']
const draftStatus = ref<StatusFilter>('all')
const filterStatus = ref<StatusFilter>('all')
const filteredRows = computed(() => filterStatus.value === 'all'
  ? rows.value
  : rows.value.filter(row => row.status === filterStatus.value))

function applyStatusFilter(status: StatusFilter) {
  page.value = 1
  selected.value = []
  filterStatus.value = status
  draftStatus.value = status
  filterOpen.value = false
}

const formatCurrency = (rial: number) => {
  const value = displayUnit.value === 'toman' ? Math.round(rial / 10) : rial
  const formatted = new Intl.NumberFormat('fa-IR').format(value)
  return `${formatted} ${displayUnit.value === 'toman' ? 'تومان' : 'ریال'}`
}

const tableColumns = [
  { accessorKey: 'code', header: 'کد نمونه' },
  { accessorKey: 'label', header: 'عنوان' },
  { accessorKey: 'category', header: 'دسته‌بندی' },
  { accessorKey: 'status', header: 'وضعیت' },
  { accessorKey: 'amountRial', header: 'مبلغ نمایشی' }
]

const statusColor = (status: SampleRow['status']) => {
  if (status === 'فعال') return 'success'
  if (status === 'در انتظار') return 'warning'
  return 'neutral'
}

const sort = ref<keyof SampleRow>('code')
const descending = ref(false)
const hidden = ref<string[]>([])
const visibleColumns = computed(() => [
  { id: 'selection' },
  ...tableColumns.filter(col => !hidden.value.includes(col.accessorKey))
])
const columnItems = computed(() => tableColumns.slice(1).map(({ accessorKey: key, header }) => ({
  type: 'checkbox' as const,
  label: header,
  checked: !hidden.value.includes(key),
  onUpdateChecked(checked: boolean) {
    hidden.value = checked ? hidden.value.filter(k => k !== key) : [...hidden.value, key]
  }
})))
const sorted = computed(() => [...filteredRows.value].sort((a, b) => {
  const x = a[sort.value]
  const y = b[sort.value]
  const result = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fa')
  return descending.value ? -result : result
}))
const start = computed(() => (page.value - 1) * size.value)
const records = computed(() => sorted.value.slice(start.value, start.value + size.value))
const checked = computed(() => records.value.filter(r => selected.value.includes(r.code)).length)
function toggle(codes: string[], on: boolean) {
  const keep = selected.value.filter(code => !codes.includes(code))
  selected.value = on ? [...keep, ...codes] : keep
}
function orderBy(key: string) {
  descending.value = sort.value === key && !descending.value
  sort.value = key as keyof SampleRow
  page.value = 1
}
function addRow(source: SampleRow) {
  const n = rows.value.length + 1
  applyStatusFilter('all')
  rows.value.push({ ...source, code: 'SAMPLE-' + String(n).padStart(3, '0'), label: 'نمونه ' + digits(n) })
  sort.value = 'code'
  descending.value = false
  page.value = Math.ceil(n / size.value)
}
function exportRows() {
  const data = sorted.value.filter(row => !selected.value.length || selected.value.includes(row.code))
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.download = 'farzam-samples.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const actions = computed(() => [
  [
    { label: 'نمونه جدید', icon: 'i-lucide-plus', onSelect: () => addRow(SAMPLE_ROWS[0]!) },
    { label: 'تکثیر ردیف انتخابی', icon: 'i-lucide-copy', disabled: selected.value.length !== 1,
      onSelect: () => addRow(rows.value.find(r => r.code === selected.value[0])!) },
    { label: selected.value.length ? 'خروجی انتخاب‌ها' : 'خروجی داده‌ها', icon: 'i-lucide-file-text', onSelect: exportRows }
  ],
  [{ label: 'بازنشانی نمونه‌ها', icon: 'i-lucide-rotate-ccw', color: 'error' as const,
    onSelect() {
      rows.value = [...SAMPLE_ROWS]
      hidden.value = []
      sort.value = 'code'
      descending.value = false
      applyStatusFilter('all')
    } }]
])
const digits = (n: number) => n.toLocaleString('fa-IR')
</script>

<template>
  <section class="fz-panel min-w-0">
    <h2 class="fz-panel-title">
      <UIcon name="i-lucide-layers" />نمونه کامپوننت جدول داده
      <span class="hidden md:inline">(UTable)</span>
    </h2>
    <div class="fz-inner flex flex-col gap-3 p-3 sm:p-4">
      <div class="flex flex-wrap gap-2 items-center">
        <UDropdownMenu :items="actions" :content="{ align: 'start', sideOffset: 3 }" :ui="{ item: 'min-h-9 text-sm font-medium' }">
          <UButton class="fz-touch-target fz-brand-action" data-testid="sample-actions" icon="i-lucide-plus">افزودن نمونه</UButton>
        </UDropdownMenu>
        <UDrawer
          v-model:open="filterOpen"
          title="فیلتر داده‌ها"
          description="وضعیت رکوردهای نمونه را انتخاب کنید."
          :content="{ onOpenAutoFocus: focusDrawer }"
          @update:open="open => { if (open) draftStatus = filterStatus }"
        >
          <UButton
            data-testid="data-filter-trigger"
            color="neutral"
            variant="outline"
            icon="i-lucide-list-filter"
            class="fz-touch-target"
          >
            فیلتر
          </UButton>
          <template #actions>
            <UButton
              class="size-11 justify-center"
              color="neutral"
              variant="ghost"
              icon="i-lucide-x"
              aria-label="بستن فیلتر"
              @click="filterOpen = false"
            />
          </template>
          <template #body>
            <URadioGroup
              v-model="draftStatus"
              legend="وضعیت"
              :items="statusOptions"
              variant="card"
              :ui="{ fieldset: 'grid grid-cols-2 gap-2', item: 'min-h-11 rounded-fz-control' }"
            />
          </template>
          <template #footer>
            <div class="grid grid-cols-2 gap-3">
              <UButton class="fz-brand-action min-h-11 justify-center" @click="applyStatusFilter(draftStatus)">
                اعمال فیلتر
              </UButton>
              <UButton color="neutral" variant="outline" class="min-h-11 justify-center" @click="applyStatusFilter('all')">
                پاک‌سازی
              </UButton>
            </div>
          </template>
        </UDrawer>
        <UDropdownMenu :items="columnItems">
          <UButton color="neutral" class="fz-touch-target hidden md:flex" variant="outline" icon="i-lucide-table-2">ستون‌ها</UButton>
        </UDropdownMenu>
        <UTabs v-model="displayUnit" class="fz-segments ms-auto" :items="unitItems" :content="false" aria-label="واحد مبلغ" />
      </div>
      <p v-if="filterStatus !== 'all'" class="text-sm" role="status">وضعیت انتخابی {{ filterStatus }}</p>
      <ul class="md:hidden divide-y divide-default" data-testid="mobile-records">
        <li v-for="row in records" :key="row.code">
          <details>
            <summary class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-3 text-sm cursor-pointer">
              <span class="grid gap-1">
                <strong>{{ row.label }}</strong>
                <span class="text-xs text-muted"><bdi dir="ltr">{{ row.code }}</bdi> <UIcon name="i-lucide-chevron-down" /></span>
              </span>
              <span class="grid gap-1 justify-items-end">
                <strong class="tabular-nums">{{ formatCurrency(row.amountRial) }}</strong>
                <UBadge :color="statusColor(row.status)" variant="subtle">{{ row.status }}</UBadge>
              </span>
            </summary>
            <div class="flex flex-wrap gap-2 text-sm pb-3">{{ row.category }} · {{ digits(row.amountRial) }} ریال</div>
          </details>
        </li>
      </ul>
      <UTable class="fz-table hidden md:block" :data="records" :columns="visibleColumns">
        <template #selection-header>
          <UCheckbox aria-label="انتخاب همه ردیف‌های صفحه" :model-value="checked === records.length || (checked ? 'indeterminate' : false)"
            @update:model-value="toggle(records.map(r => r.code), $event === true)" />
        </template>
        <template #selection-cell="{ row }">
          <UCheckbox :aria-label="'انتخاب ' + row.original.code" :model-value="selected.includes(row.original.code)"
            @update:model-value="toggle([row.original.code], $event === true)" />
        </template>
        <template v-for="col in tableColumns" :key="col.accessorKey" #[`${col.accessorKey}-header`]>
          <button class="inline-flex items-center gap-1 font-bold cursor-pointer" @click="orderBy(col.accessorKey)">
            {{ col.header }}
            <UIcon :name="sort !== col.accessorKey ? 'i-lucide-chevrons-up-down' : descending ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up'" class="size-3" />
            <span v-if="sort === col.accessorKey" class="sr-only">{{ descending ? 'نزولی' : 'صعودی' }}</span>
          </button>
        </template>
        <template #code-cell="{ row }"><bdi dir="ltr">{{ row.original.code }}</bdi></template>
        <template #status-cell="{ row }">
          <UBadge :color="statusColor(row.original.status)" variant="subtle">
            <span class="size-1.5 rounded-full bg-current" />{{ row.original.status }}
          </UBadge>
        </template>
        <template #amountRial-cell="{ row }"><span class="tabular-nums font-semibold">{{ formatCurrency(row.original.amountRial) }}</span></template>
      </UTable>
      <footer class="flex flex-wrap justify-between items-center gap-2 mt-auto pt-1 text-sm">
        <label class="hidden sm:flex items-center gap-3">نمایش در صفحه
          <USelect v-model="size" aria-label="تعداد در صفحه" class="fz-touch-target min-w-18" :items="[2, 4, 10].map(value => ({ value, label: digits(value) }))" @update:model-value="page = 1" />
        </label>
        <div class="flex gap-2 items-center">
          <UButton class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="صفحه قبل" :disabled="page === 1" @click="page--" />
          <span aria-current="page" class="fz-page">{{ digits(page) }}</span>
          <UButton class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="صفحه بعد" :disabled="start + size >= sorted.length" @click="page++" />
        </div>
        <span aria-live="polite">{{ digits(start + 1) }} تا {{ digits(start + records.length) }} از {{ digits(sorted.length) }} ردیف</span>
      </footer>
    </div>
  </section>
</template>
