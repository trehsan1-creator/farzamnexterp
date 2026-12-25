<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

withDefaults(defineProps<{
  viewTo?: RouteLocationRaw
  editTo?: RouteLocationRaw
  canEdit?: boolean
  canDelete?: boolean
  viewLabel: string
  editLabel: string
  deleteLabel: string
  editHint?: string
  deleteHint?: string
  editDisabled?: boolean
  deleteDisabled?: boolean
  disabled?: boolean
}>(), {
  canEdit: true, canDelete: false, editDisabled: false, deleteDisabled: false, disabled: false
})
defineEmits<{ view: [], edit: [], delete: [] }>()
</script>

<template>
  <div class="flex items-center gap-0.5">
    <UTooltip :text="viewLabel">
      <UButton :to="disabled ? undefined : viewTo" icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
        class="min-h-11 min-w-11 justify-center" :aria-label="viewLabel" :disabled="disabled" @click="$emit('view')" />
    </UTooltip>
    <UTooltip v-if="canEdit" :text="editDisabled && editHint ? editHint : editLabel">
      <UButton :to="editDisabled || disabled ? undefined : editTo" icon="i-lucide-pencil" variant="ghost" color="neutral" size="sm"
        class="min-h-11 min-w-11 justify-center" :aria-label="editLabel" :disabled="disabled || editDisabled" @click="$emit('edit')" />
    </UTooltip>
    <UTooltip v-if="canDelete" :text="deleteDisabled && deleteHint ? deleteHint : deleteLabel">
      <UButton icon="i-lucide-trash" variant="ghost" color="error" size="sm"
        class="min-h-11 min-w-11 justify-center" :aria-label="deleteLabel" :disabled="disabled || deleteDisabled" @click="$emit('delete')" />
    </UTooltip>
  </div>
</template>
