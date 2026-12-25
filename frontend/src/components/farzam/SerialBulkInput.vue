<script setup lang="ts">
import { computed } from 'vue'
import { normalizeSerialLines, parseSerialInput, serialInputIssues } from '../../utils/serialInput'
import { toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{
  modelValue: string
  requiredCount: number | null
  label?: string
  name?: string
  disabled?: boolean
  testId?: string
}>(), { label: 'شماره سریال‌ها', disabled: false })

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const parsed = computed(() => parseSerialInput(props.modelValue))
const issues = computed(() => serialInputIssues(props.modelValue, props.requiredCount))
const countText = computed(() => {
  const entered = toPersianDigits(parsed.value.unique.length)
  const required = props.requiredCount === null ? '—' : toPersianDigits(props.requiredCount)
  return `واردشده: ${entered} از ${required}`
})
const matched = computed(() => props.requiredCount !== null && parsed.value.unique.length === props.requiredCount
  && parsed.value.duplicates.length === 0)

function onInput(value: string) {
  emit('update:modelValue', value)
}

function onBlur() {
  const normalized = normalizeSerialLines(props.modelValue)
  if (normalized !== props.modelValue) emit('update:modelValue', normalized)
}
</script>

<template>
  <UFormField :label="label" :name="name" class="min-w-0"
    help="هر سریال در یک خط؛ چسباندن از اکسل و اسکنر بارکد پشتیبانی می‌شود. صفرهای ابتدایی حفظ می‌شوند.">
    <div class="min-w-0 space-y-2">
      <UTextarea
        :model-value="modelValue"
        :rows="3"
        :disabled="disabled"
        dir="ltr"
        spellcheck="false"
        autocomplete="off"
        maxlength="20000"
        :placeholder="'SN-0001\nSN-0002'"
        class="w-full font-mono text-sm"
        :data-testid="testId"
        @update:model-value="onInput(String($event ?? ''))"
        @blur="onBlur"
      />
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span :class="matched ? 'font-medium text-success' : parsed.unique.length ? 'text-warning' : 'text-muted'"
          data-testid="serial-count">
          {{ countText }}
        </span>
        <span v-if="parsed.emptyCount > 0" class="text-muted">
          {{ toPersianDigits(parsed.emptyCount) }} خط خالی نادیده گرفته شد
        </span>
        <UButton v-if="modelValue && !disabled" type="button" size="xs" color="neutral" variant="ghost"
          @click="emit('update:modelValue', '')">
          پاک کردن
        </UButton>
        <slot name="actions" />
      </div>
      <ul v-if="issues.length" class="space-y-1 text-xs text-error" role="alert">
        <li v-for="issue in issues" :key="issue">{{ issue }}</li>
      </ul>
    </div>
  </UFormField>
</template>
