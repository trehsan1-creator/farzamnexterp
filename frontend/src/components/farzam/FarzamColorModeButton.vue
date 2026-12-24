<script setup lang="ts">
import { useFarzamTheme } from '../../composables/useFarzamTheme'

export interface FarzamColorModeButtonProps {
  /** 'surface' matches light/dark workspace headers; 'nav' matches dark Petrol sidebar */
  tone?: 'surface' | 'nav'
  /** Show text label alongside icon */
  showLabel?: boolean
  size?: 'xs' | 'sm' | 'md'
}

withDefaults(defineProps<FarzamColorModeButtonProps>(), {
  tone: 'surface',
  showLabel: false,
  size: 'sm'
})

const { isDark, toggleTheme } = useFarzamTheme()
</script>

<template>
  <button
    v-if="tone === 'nav'"
    type="button"
    class="fz-touch-target w-full h-9 px-3 rounded-md flex items-center justify-between text-[12px] transition-colors cursor-pointer hover:bg-white/5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
    style="color: var(--fz-nav-text);"
    :aria-label="isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'"
    @click="toggleTheme"
  >
    <span class="flex items-center gap-2">
      <UIcon :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" class="size-4 opacity-80" />
      <span>{{ isDark ? 'حالت روشن' : 'حالت تاریک' }}</span>
    </span>
    <span class="text-[11px] opacity-60">{{ isDark ? 'Dark' : 'Light' }}</span>
  </button>

  <UButton
    v-else
    class="fz-touch-target justify-center"
    color="neutral"
    variant="ghost"
    :size="size"
    :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
    :aria-label="isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'"
    @click="toggleTheme"
  >
    <span v-if="showLabel">{{ isDark ? 'حالت روشن' : 'حالت تاریک' }}</span>
  </UButton>
</template>
