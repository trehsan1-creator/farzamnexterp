<script setup lang="ts">
import { ref } from 'vue'
import { useFormField } from '@nuxt/ui/composables'
import { formatJalaliDate } from '../../utils/localization'
import FzPersianCalendar from './FzPersianCalendar.vue'

defineProps<{ referenceDate?: string, referenceLabel?: string }>()
const value = defineModel<string>({ required: true })
const open = ref(false)
const { id, name, disabled, color, ariaAttrs, emitFormChange } = useFormField()

function select(date: string) {
  value.value = date
  open.value = false
  emitFormChange()
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ align: 'start', collisionPadding: 8 }"
    :ui="{ content: 'z-60 w-80 max-w-[calc(100vw-1rem)]' }">
    <UButton :id="id" :name="name" v-bind="ariaAttrs" :disabled="disabled"
      type="button" :color="color || 'neutral'" variant="outline" icon="i-lucide-calendar-days"
      class="min-h-11 w-full justify-start bg-default text-start">
      {{ value ? formatJalaliDate(value) : 'انتخاب تاریخ' }}
    </UButton>
    <template #content>
      <FzPersianCalendar :model-value="value" :reference-date="referenceDate" :reference-label="referenceLabel"
        compact @update:model-value="select" />
      <div v-if="value" class="border-t border-default p-2">
        <UButton type="button" variant="ghost" color="neutral" class="fz-touch-target" @click="select('')">
          پاک کردن تاریخ
        </UButton>
      </div>
    </template>
  </UPopover>
</template>
