<script setup lang="ts">
const model = defineModel<'table' | 'card'>({ required: true })
const options = [
  { value: 'table' as const, label: 'نمایش جدولی', icon: 'i-lucide-table-2' },
  { value: 'card' as const, label: 'نمایش کارتی', icon: 'i-lucide-layout-grid' }
]
</script>

<template>
  <div class="inline-flex items-center rounded-fz-control border border-default bg-[var(--ui-bg-elevated)] p-0.5"
    role="group" aria-label="نوع نمایش فهرست">
    <UTooltip v-for="option in options" :key="option.value" :text="option.label">
      <UButton
        :icon="option.icon" :aria-label="option.label" :aria-pressed="model === option.value"
        :color="model === option.value ? 'primary' : 'neutral'" :variant="model === option.value ? 'solid' : 'ghost'"
        size="sm" class="fz-touch-target justify-center" :data-testid="`view-${option.value}`"
        @click="model = option.value"
      />
    </UTooltip>
  </div>
</template>
