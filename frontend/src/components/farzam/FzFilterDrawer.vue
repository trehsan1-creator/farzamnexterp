<script setup lang="ts">
import { toPersianDigits } from '../../utils/localization'

defineProps<{ count: number, description: string, triggerTestId?: string }>()
defineEmits<{ reset: [] }>()
const open = defineModel<boolean>('open', { default: false })

function focusDrawer(event: Event) {
  event.preventDefault()
  if (event.target instanceof HTMLElement) event.target.focus({ preventScroll: true })
}
</script>

<template>
  <UDrawer v-model:open="open" title="فیلتر داده‌ها" :description="description"
    :content="{ onOpenAutoFocus: focusDrawer }"
    :ui="{ content: 'max-h-[calc(100dvh-0.75rem)]', container: 'min-h-0', body: 'min-h-0 overflow-y-auto overscroll-contain' }">
    <UButton :data-testid="triggerTestId" color="neutral" variant="outline" icon="i-lucide-list-filter" class="fz-touch-target">
      فیلتر <template v-if="count">({{ toPersianDigits(count) }})</template>
    </UButton>
    <template #actions>
      <UButton class="size-11 justify-center" color="neutral" variant="ghost" icon="i-lucide-x"
        aria-label="بستن فیلتر" @click="open = false" />
    </template>
    <template #body>
      <slot />
    </template>
    <template #footer>
      <slot name="footer">
        <div class="grid grid-cols-2 gap-3">
          <UButton class="fz-touch-target justify-center" @click="open = false">دیدن نتایج</UButton>
          <UButton color="neutral" variant="outline" class="fz-touch-target justify-center"
            :disabled="!count" @click="$emit('reset')">پاک‌کردن فیلترها</UButton>
        </div>
      </slot>
    </template>
  </UDrawer>
</template>
