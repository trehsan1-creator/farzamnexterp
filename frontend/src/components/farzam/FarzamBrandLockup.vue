<script setup lang="ts">
import { computed } from 'vue'
import { useFarzamTheme } from '../../composables/useFarzamTheme'

export interface FarzamBrandLockupProps {
  /** 'auto' switches between dark/light SVG automatically with color mode */
  variant?: 'dark' | 'light' | 'auto'
  /** Full RTL lockup (emblem + Persian wordmark) or standalone emblem mark */
  mode?: 'lockup' | 'mark' | 'wordmark-fa' | 'wordmark-en'
  /** Visual height preset */
  size?: 'sm' | 'md' | 'lg'
  /** Accessible alternative text */
  alt?: string
}

const props = withDefaults(defineProps<FarzamBrandLockupProps>(), {
  variant: 'auto',
  mode: 'lockup',
  size: 'md',
  alt: 'آتی فرزام'
})

const { isDark } = useFarzamTheme()

const resolvedVariant = computed<'dark' | 'light'>(() => {
  if (props.variant === 'auto') {
    return isDark.value ? 'light' : 'dark'
  }
  return props.variant
})

const src = computed(() => {
  const light = resolvedVariant.value === 'light'
  switch (props.mode) {
    case 'mark':
      return light ? '/brand/logo/brand-mark-light.svg' : '/brand/logo/brand-mark.svg'
    case 'wordmark-fa':
      return light ? '/brand/logo/wordmark-fa-light.svg' : '/brand/logo/wordmark-fa.svg'
    case 'wordmark-en':
      return light ? '/brand/logo/wordmark-en-light.svg' : '/brand/logo/wordmark-en.svg'
    default:
      return light ? '/brand/logo/lockup-light.svg' : '/brand/logo/lockup-dark.svg'
  }
})

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'h-6 w-auto'
  if (props.size === 'lg') return 'h-9 w-auto'
  return 'h-7 w-auto'
})
</script>

<template>
  <img
    :src="src"
    :alt="alt"
    :class="sizeClass"
    class="select-none shrink-0"
    draggable="false"
  >
</template>
