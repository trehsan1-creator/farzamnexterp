<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <div class="fz-skeleton-delayed grid gap-3" role="status">
    <span class="text-sm text-muted">{{ label }}</span>
    <div class="flex items-center gap-3">
      <USkeleton class="size-10 shrink-0 rounded-fz-control" />
      <div class="grid min-w-0 flex-1 gap-2">
        <USkeleton class="h-5 w-1/3" />
        <USkeleton class="h-3.5 w-1/2" />
      </div>
    </div>
    <div class="grid gap-3 md:grid-cols-2">
      <USkeleton class="h-28 w-full rounded-fz-panel" />
      <USkeleton class="h-28 w-full rounded-fz-panel" />
    </div>
    <USkeleton class="h-24 w-full rounded-fz-panel" />
  </div>
</template>
