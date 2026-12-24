<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ title: string, icon?: string, description?: string }>()
const heading = ref<HTMLElement>()

defineExpose({
  focus: () => heading.value?.focus({ preventScroll: true })
})
</script>

<template>
  <section class="fz-record-section min-w-0 space-y-3">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <h3 ref="heading" tabindex="-1" class="flex items-center gap-2 text-base font-semibold text-highlighted">
          <UIcon v-if="icon" :name="icon" class="size-4 shrink-0 text-muted" aria-hidden="true" />
          <span class="wrap-anywhere">{{ title }}</span>
        </h3>
        <p v-if="description" class="mt-0.5 text-xs text-muted">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-1.5">
        <slot name="actions" />
      </div>
    </header>
    <slot />
  </section>
</template>
