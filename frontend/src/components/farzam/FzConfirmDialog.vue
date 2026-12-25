<script setup lang="ts">
import { useDialogFocusReturn } from '../../composables/useDialogFocusReturn'

const props = withDefaults(defineProps<{
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
  error?: string
  errorTitle?: string
  confirmColor?: 'error' | 'primary'
}>(), {
  confirmLabel: 'حذف',
  cancelLabel: 'انصراف',
  loading: false,
  error: '',
  errorTitle: 'خطا در انجام عملیات',
  confirmColor: 'error'
})
const open = defineModel<boolean>('open', { required: true })
defineEmits<{ confirm: [] }>()
const restoreFocus = useDialogFocusReturn(open)

function requestClose() {
  if (!props.loading) open.value = false
}
</script>

<template>
  <UModal :open="open" :title="title" :description="description" :dismissible="!loading"
    :content="{ onCloseAutoFocus: restoreFocus }"
    :ui="{
      content: 'sm:max-w-md',
      header: 'px-4 py-3 sm:px-5 sm:py-4',
      body: 'px-4 py-4 sm:px-5',
      footer: 'px-4 py-3 sm:px-5'
    }"
    @update:open="value => { if (!value) requestClose() }">
    <template #close="{ ui }">
      <UButton icon="i-lucide-x" color="neutral" variant="ghost" aria-label="بستن پنجره"
        :class="ui.close({ class: 'fz-touch-target justify-center' })" :disabled="loading" />
    </template>
    <template #body>
      <div class="space-y-3">
        <UAlert v-if="error" role="alert" :title="errorTitle" :description="error" color="error" variant="subtle" />
        <slot />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-end gap-2">
        <UButton :color="confirmColor" class="fz-touch-target" :loading="loading" :disabled="loading" @click="$emit('confirm')">
          {{ confirmLabel }}
        </UButton>
        <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="loading" @click="requestClose">
          {{ cancelLabel }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
