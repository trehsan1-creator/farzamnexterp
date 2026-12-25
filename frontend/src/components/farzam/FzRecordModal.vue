<script setup lang="ts">
import { useDialogFocusReturn } from '../../composables/useDialogFocusReturn'
import { confirmDiscard } from '../../composables/useUnsavedForm'

const props = defineProps<{
  title: string
  description: string
  wide?: boolean
  fluid?: boolean
  inline?: boolean
  dirty: boolean
  saving: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const restoreFocus = useDialogFocusReturn(open)

function requestClose() {
  if (!props.saving && (!props.dirty || confirmDiscard())) open.value = false
}
</script>

<template>
  <slot v-if="inline && open" :cancel="requestClose" />
  <UModal v-else-if="!inline" :open="open" :title="title" :description="description"
    :dismissible="!saving && !dirty"
    :content="{ onCloseAutoFocus: restoreFocus }"
    :ui="{
      content: fluid ? 'fz-record-modal fz-viewport-dialog sm:max-w-5xl' : wide ? 'fz-record-modal fz-viewport-dialog sm:max-w-2xl' : 'fz-record-modal fz-viewport-dialog sm:max-w-xl',
      header: 'shrink-0 px-4 py-3 sm:px-5 sm:py-4',
      body: 'flex min-h-0 flex-col overflow-hidden p-0 sm:p-0'
    }"
    @update:open="value => { if (!value) requestClose() }">
    <template #close="{ ui }">
      <UButton icon="i-lucide-x" color="neutral" variant="ghost" aria-label="بستن فرم"
        :class="ui.close({ class: 'fz-touch-target justify-center' })" :disabled="saving" />
    </template>
    <template #body>
      <slot :cancel="requestClose" />
    </template>
  </UModal>
</template>
