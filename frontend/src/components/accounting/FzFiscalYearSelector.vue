<script setup lang="ts">
import { computed } from 'vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import {
  formatFiscalYearDisplay,
  type FiscalYearRecord,
  type PeriodPreset
} from '../../services/accountingService'
import { translateFiscalYearName } from '../../utils/accountingLabels'

const props = withDefaults(defineProps<{
  fiscalYears: FiscalYearRecord[]
  compact?: boolean
}>(), {
  compact: false
})

const preset = defineModel<PeriodPreset>('preset', { default: 'current_fy' })
const selectedFy = defineModel<string>('fiscalYear', { default: '' })
const customFrom = defineModel<string>('customFrom', { default: '' })
const customTo = defineModel<string>('customTo', { default: '' })

const presetItems: { value: PeriodPreset; label: string }[] = [
  { value: 'current_month', label: 'ماه جاری' },
  { value: 'last_month', label: 'ماه گذشته' },
  { value: 'current_quarter', label: 'فصل جاری' },
  { value: 'current_fy', label: 'سال مالی جاری' },
  { value: 'selected_fy', label: 'سال مالی انتخابی' },
  { value: 'custom', label: 'بازه سفارشی' }
]

const fyItems = computed(() => props.fiscalYears.map(fy => ({
  value: fy.name,
  label: props.compact
    ? translateFiscalYearName(fy.name, fy.year_start_date, fy.year_end_date)
    : formatFiscalYearDisplay(fy)
})))
</script>

<template>
  <div class="flex flex-wrap items-end gap-2.5" data-testid="accounting-period-selector">
    <UFormField label="بازه مشاهده" class="min-w-36 flex-1 sm:flex-none">
      <USelect
        v-model="preset"
        :items="presetItems"
        class="min-h-11 w-full sm:w-44"
        :ui="{ content: 'z-60' }"
      />
    </UFormField>

    <UFormField
      v-if="preset === 'selected_fy' || (preset === 'current_fy' && fyItems.length > 1)"
      label="سال مالی"
      class="min-w-36 flex-1 sm:flex-none"
    >
      <USelect
        v-model="selectedFy"
        :items="fyItems"
        placeholder="انتخاب سال مالی"
        class="min-h-11 w-full sm:w-52"
        :ui="{ content: 'z-60' }"
      />
    </UFormField>

    <template v-if="preset === 'custom'">
      <UFormField label="از تاریخ" class="min-w-36 flex-1 sm:flex-none">
        <FzDateInput v-model="customFrom" />
      </UFormField>
      <UFormField label="تا تاریخ" class="min-w-36 flex-1 sm:flex-none">
        <FzDateInput v-model="customTo" />
      </UFormField>
    </template>
  </div>
</template>
