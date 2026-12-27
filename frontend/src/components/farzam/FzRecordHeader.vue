<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ title: string }>()
const heading = ref<HTMLElement>()

defineExpose({
  focus: () => heading.value?.focus({ preventScroll: true })
})
</script>

<template>
  <header class="fz-record-header flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0 space-y-1.5">
      <div class="flex flex-wrap items-center gap-2">
        <h2 ref="heading" tabindex="-1" class="text-xl font-bold text-highlighted wrap-anywhere">{{ title }}</h2>
        <slot name="badges" />
      </div>
      <div v-if="$slots.subtitle" class="text-sm text-muted">
        <slot name="subtitle" />
      </div>
    </div>
    <div v-if="$slots.actions" class="flex max-w-full flex-wrap items-center gap-1.5">
      <slot name="actions" />
    </div>
  </header>
</template>
