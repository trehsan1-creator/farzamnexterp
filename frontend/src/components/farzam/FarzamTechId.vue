<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

export interface FarzamTechIdProps {
  /** Short technical label (e.g. IMEI, ICCID, Serial No) */
  label: string
  /** Raw LTR identifier value */
  value: string
  /** Allow one-click clipboard copy */
  copyable?: boolean
  /** Compact inline layout without boxed card background */
  inline?: boolean
}

const props = withDefaults(defineProps<FarzamTechIdProps>(), {
  copyable: true,
  inline: false
})

const copied = ref(false)
let resetTimer: number | null = null

async function copyValue() {
  if (!props.copyable || !props.value) return
  try {
    await navigator.clipboard.writeText(props.value)
    copied.value = true
    if (resetTimer) window.clearTimeout(resetTimer)
    resetTimer = window.setTimeout(() => {
      copied.value = false
    }, 1500)
  } catch {
    copied.value = false
  }
}

onBeforeUnmount(() => {
  if (resetTimer) window.clearTimeout(resetTimer)
})
</script>

<template>
  <span
    v-if="inline"
    class="inline-flex items-center gap-1.5 text-[12px] tabular-nums"
  >
    <bdi dir="ltr" class="text-[var(--ui-text-muted)]">{{ label }}</bdi>
    <bdi dir="ltr" class="font-mono text-[var(--ui-text-highlighted)] select-all">{{ value }}</bdi>
    <button
      v-if="copyable"
      type="button"
      class="inline-flex items-center justify-center size-5 rounded text-[var(--ui-text-muted)] hover:text-[var(--ui-text-highlighted)] hover:bg-[var(--ui-bg-elevated)] transition-colors cursor-pointer"
      :aria-label="`کپی ${label}`"
      @click="copyValue"
    >
      <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-3.5" />
    </button>
  </span>

  <div
    v-else
    class="rounded-md p-3 border border-[var(--ui-border)] bg-[var(--ui-bg-muted)] min-w-0"
  >
    <div class="flex items-center justify-between gap-2 mb-1">
      <bdi dir="ltr" class="text-[12px] text-[var(--ui-text-muted)]">{{ label }}</bdi>
      <button
        v-if="copyable"
        type="button"
        class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-[var(--ui-text-muted)] hover:text-[var(--ui-text-highlighted)] hover:bg-[var(--ui-bg-elevated)] transition-colors cursor-pointer"
        :aria-label="`کپی ${label}`"
        @click="copyValue"
      >
        <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-3" />
        <span>{{ copied ? 'کپی شد' : 'کپی' }}</span>
      </button>
    </div>
    <div
      class="text-[13px] font-mono tabular-nums text-[var(--ui-text-highlighted)] text-right overflow-x-auto whitespace-nowrap select-all"
      dir="ltr"
    >
      {{ value }}
    </div>
  </div>
</template>
