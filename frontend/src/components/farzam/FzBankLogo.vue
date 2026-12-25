<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { resolveBankLogo } from '../../utils/bankLogos'

const props = withDefaults(defineProps<{
  bankName?: string | null
  kind?: 'bank' | 'cash' | 'petty'
  size?: 'xs' | 'sm' | 'md' | 'lg'
}>(), {
  bankName: '',
  kind: 'bank',
  size: 'md'
})

const imageFailed = ref(false)
const entry = computed(() => props.kind === 'bank' ? resolveBankLogo(props.bankName) : null)

watch(() => props.bankName, () => { imageFailed.value = false })

const boxClass = computed(() => ({
  xs: 'size-6 rounded-md p-0.5',
  sm: 'size-8 rounded-lg p-1',
  md: 'size-10 rounded-lg p-1.5',
  lg: 'size-12 rounded-xl p-2'
})[props.size])

const iconClass = computed(() => ({
  xs: 'size-3.5',
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-6'
})[props.size])

const fallbackIcon = computed(() => {
  if (props.kind === 'cash') return 'i-lucide-wallet'
  if (props.kind === 'petty') return 'i-lucide-coins'
  return 'i-lucide-landmark'
})
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center border border-default"
    :class="[
      boxClass,
      entry && !imageFailed
        ? 'bg-white shadow-xs'
        : kind === 'cash'
          ? 'bg-success/10 text-success'
          : kind === 'petty'
            ? 'bg-warning/10 text-warning'
            : 'bg-primary/10 text-primary'
    ]"
    :title="bankName || (kind === 'cash' ? 'صندوق نقدی' : kind === 'petty' ? 'تنخواه' : 'بانک')"
  >
    <img
      v-if="entry && !imageFailed"
      :src="entry.logoPath"
      :alt="entry.labelFa"
      class="h-full w-full object-contain"
      loading="lazy"
      @error="imageFailed = true"
    />
    <UIcon v-else :name="fallbackIcon" :class="iconClass" aria-hidden="true" />
  </span>
</template>
