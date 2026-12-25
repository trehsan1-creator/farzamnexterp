<script setup lang="ts">
defineProps<{
  submitLabel: string
  saving: boolean
  error?: string
  errorTitle?: string
  uncertain?: string
}>()
defineEmits<{ cancel: [] }>()
</script>

<template>
  <div class="fz-form-actions space-y-3 border-t border-default pt-3">
    <UAlert v-if="error" role="alert" :title="errorTitle" :description="error" color="error" variant="subtle" />
    <p v-if="uncertain" role="status" class="text-sm text-muted">{{ uncertain }}</p>
    <div class="flex flex-wrap gap-2">
      <UButton type="submit" class="fz-touch-target" :loading="saving" :disabled="saving || Boolean(uncertain)">
        {{ submitLabel }}
      </UButton>
      <slot name="secondary" />
      <UButton type="button" class="fz-touch-target" variant="outline" color="neutral" :disabled="saving" @click="$emit('cancel')">
        انصراف
      </UButton>
      <span v-if="saving" role="status" class="self-center text-sm text-muted">در حال ذخیره…</span>
    </div>
  </div>
</template>
