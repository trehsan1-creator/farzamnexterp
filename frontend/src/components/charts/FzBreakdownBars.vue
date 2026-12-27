<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BreakdownItem } from '../../services/dashboardService'
import { formatAccountingAmount } from '../../services/accountingService'
import { toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{
  items: BreakdownItem[]
  emptyText?: string
  currency?: string
  barColor?: string
  variant?: 'bars' | 'donut'
}>(), {
  emptyText: 'داده‌ای برای نمایش در این بخش وجود ندارد.',
  currency: 'IRR',
  barColor: 'var(--ui-primary)',
  variant: 'bars'
})

const PALETTE = ['#10b981', '#0ea5e9', '#f26422', '#f59e0b', '#6366f1', '#14b8a6']
const activeIdx = ref<number | null>(null)

const colorFor = (idx: number) => PALETTE[idx % PALETTE.length]!

const totalRial = computed(() =>
  props.items.reduce((sum, i) => sum + (Number(i.numericValue) || 0), 0)
)

const activeItem = computed(() =>
  activeIdx.value !== null ? props.items[activeIdx.value] ?? null : null
)

// Donut ring math (r=54, circumference=2*pi*r)
const RADIUS = 54
const CIRC = 2 * Math.PI * RADIUS

const donutSegments = computed(() => {
  let offset = 0
  return props.items.map((item, idx) => {
    const pct = Math.max(0, Math.min(100, item.sharePct))
    const segLen = (pct / 100) * CIRC
    const gap = props.items.length > 1 ? Math.min(3.5, segLen * 0.25) : 0
    const seg = {
      item,
      idx,
      color: colorFor(idx),
      dasharray: `${Math.max(0.5, segLen - gap).toFixed(2)} ${CIRC.toFixed(2)}`,
      dashoffset: (-offset).toFixed(2)
    }
    offset += segLen
    return seg
  })
})

function formatShortPct(pct: number): string {
  return `${toPersianDigits(pct.toString().replace('.', '٫'))}٪`
}
</script>

<template>
  <div data-testid="fz-breakdown-bars">
    <div v-if="!items.length" class="flex min-h-32 items-center justify-center rounded-fz-control border border-dashed border-default bg-[var(--ui-bg-muted)]/35 p-4 text-center text-xs text-muted">
      {{ emptyText }}
    </div>

    <!-- CREATIVE RADIAL DONUT VARIANT -->
    <div v-else-if="variant === 'donut'" class="space-y-4">
      <div class="relative mx-auto flex size-44 items-center justify-center">
        <svg viewBox="0 0 140 140" class="size-full -rotate-90 overflow-visible" role="img" aria-label="نمودار حلقه‌ای ترکیب">
          <circle cx="70" cy="70" :r="RADIUS" fill="none" stroke="currentColor" stroke-opacity="0.08" stroke-width="14" />
          <circle
            v-for="seg in donutSegments"
            :key="seg.item.key"
            cx="70"
            cy="70"
            :r="RADIUS"
            fill="none"
            :stroke="seg.color"
            :stroke-width="activeIdx === seg.idx ? 19 : 14"
            :stroke-dasharray="seg.dasharray"
            :stroke-dashoffset="seg.dashoffset"
            stroke-linecap="round"
            class="cursor-pointer transition-all duration-200"
            :opacity="activeIdx === null || activeIdx === seg.idx ? 1 : 0.35"
            @mouseenter="activeIdx = seg.idx"
            @mouseleave="activeIdx = null"
            @click="activeIdx = activeIdx === seg.idx ? null : seg.idx"
          />
        </svg>

        <!-- Dynamic Live Center Readout -->
        <div class="pointer-events-none absolute inset-5 flex flex-col items-center justify-center text-center">
          <template v-if="activeItem">
            <span class="max-w-24 truncate text-[10px] font-medium text-muted">{{ activeItem.label }}</span>
            <strong class="mt-0.5 text-sm font-bold tabular-nums text-highlighted">{{ formatShortPct(activeItem.sharePct) }}</strong>
            <span class="mt-0.5 text-[10px] tabular-nums text-muted">{{ formatAccountingAmount(activeItem.amountRial, currency) }}</span>
          </template>
          <template v-else>
            <span class="text-[10px] text-muted">مجموع کل</span>
            <strong class="mt-0.5 text-xs font-bold tabular-nums text-highlighted">
              {{ formatAccountingAmount(String(totalRial), currency) }}
            </strong>
            <span class="mt-0.5 text-[10px] text-muted">{{ toPersianDigits(items.length) }} گروه</span>
          </template>
        </div>
      </div>

      <!-- Interactive Legend List -->
      <ul class="space-y-1.5">
        <li
          v-for="(item, idx) in items"
          :key="item.key"
          @mouseenter="activeIdx = idx"
          @mouseleave="activeIdx = null"
        >
          <component
            :is="item.to ? 'RouterLink' : 'div'"
            v-bind="item.to ? { to: item.to } : {}"
            class="flex items-center justify-between gap-2 rounded-fz-control px-2 py-1.5 text-xs transition-colors"
            :class="activeIdx === idx ? 'bg-[var(--ui-bg-muted)]/80' : 'hover:bg-[var(--ui-bg-muted)]/50'"
          >
            <span class="flex min-w-0 items-center gap-2">
              <span
                class="size-2.5 shrink-0 rounded-full"
                :style="{ backgroundColor: colorFor(idx), boxShadow: `0 0 8px ${colorFor(idx)}55` }"
                aria-hidden="true"
              />
              <span class="truncate font-medium text-highlighted">{{ item.label }}</span>
            </span>
            <span class="flex shrink-0 items-center gap-2 tabular-nums">
              <UBadge color="neutral" variant="subtle" size="xs">{{ formatShortPct(item.sharePct) }}</UBadge>
              <strong class="text-highlighted">{{ formatAccountingAmount(item.amountRial, currency) }}</strong>
            </span>
          </component>
        </li>
      </ul>
    </div>

    <!-- RANKED GRADIENT BARS VARIANT -->
    <ul v-else class="space-y-2.5">
      <li v-for="(item, idx) in items" :key="item.key">
        <component
          :is="item.to ? 'RouterLink' : 'div'"
          v-bind="item.to ? { to: item.to } : {}"
          class="group block rounded-fz-control p-1.5 -m-1.5 transition-colors"
          :class="item.to ? 'hover:bg-[var(--ui-bg-muted)]/50' : ''"
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex min-w-0 items-center gap-2">
              <span
                class="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums"
                :style="idx === 0 ? { backgroundColor: `${barColor}22`, color: barColor } : {}"
                :class="idx === 0 ? '' : 'bg-[var(--ui-bg-muted)] text-muted'"
              >
                {{ toPersianDigits(idx + 1) }}
              </span>
              <span class="truncate font-medium text-highlighted group-hover:text-primary">{{ item.label }}</span>
            </div>
            <div class="flex shrink-0 items-center gap-2 tabular-nums">
              <span class="text-[11px] text-muted">{{ formatShortPct(item.sharePct) }}</span>
              <strong class="text-highlighted">{{ formatAccountingAmount(item.amountRial, currency) }}</strong>
            </div>
          </div>
          <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--ui-bg-muted)]/80">
            <div
              class="h-full rounded-full transition-all duration-500"
              :style="{
                width: `${Math.max(3, Math.min(100, item.sharePct))}%`,
                background: `linear-gradient(270deg, ${barColor}, ${barColor}99)`
              }"
            />
          </div>
        </component>
      </li>
    </ul>
  </div>
</template>
