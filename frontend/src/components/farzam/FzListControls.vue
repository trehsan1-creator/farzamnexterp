<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import FzFilterDrawer from './FzFilterDrawer.vue'

defineProps<{ count: number }>()
defineEmits<{ reset: [] }>()
const desktop = useMediaQuery('(min-width: 64rem)')
</script>

<template>
  <div class="flex min-w-0 flex-wrap items-end gap-2">
    <div class="min-w-0 basis-44 grow"><slot name="search" /></div>
    <template v-if="desktop"><slot name="filters" :portal="true" /></template>
    <FzFilterDrawer v-else :count="count" description="نتایج با تغییر فیلتر به‌روز می‌شوند."
      trigger-test-id="list-filter-trigger" @reset="$emit('reset')">
      <div class="grid gap-3"><slot name="filters" :portal="false" /></div>
    </FzFilterDrawer>
    <div v-if="$slots.tools" class="ms-auto flex items-center gap-2"><slot name="tools" /></div>
  </div>
</template>
