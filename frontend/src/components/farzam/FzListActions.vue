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
  disabled?: boolean
}>(), { canEdit: true, canDelete: false, disabled: false })
defineEmits<{ view: [], edit: [], delete: [] }>()
</script>

<template>
  <div class="flex items-center gap-0.5">
    <UTooltip :text="viewLabel">
      <UButton :to="viewTo" icon="i-lucide-eye" variant="ghost" color="neutral" size="sm"
        class="min-h-11 min-w-11 justify-center" :aria-label="viewLabel" :disabled="disabled" @click="$emit('view')" />
    </UTooltip>
    <UTooltip v-if="canEdit" :text="editLabel">
      <UButton :to="editTo" icon="i-lucide-pencil" variant="ghost" color="neutral" size="sm"
        class="min-h-11 min-w-11 justify-center" :aria-label="editLabel" :disabled="disabled" @click="$emit('edit')" />
    </UTooltip>
    <UTooltip v-if="canDelete" :text="deleteLabel">
      <UButton icon="i-lucide-trash" variant="ghost" color="error" size="sm"
        class="min-h-11 min-w-11 justify-center" :aria-label="deleteLabel" :disabled="disabled" @click="$emit('delete')" />
    </UTooltip>
  </div>
</template>
