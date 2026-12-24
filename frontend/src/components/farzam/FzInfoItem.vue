<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <div class="min-w-0">
    <dt class="text-xs text-muted">{{ label }}</dt>
    <dd class="mt-0.5 text-sm text-default wrap-anywhere"><slot /></dd>
  </div>
</template>
