<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TrendSeriesPoint } from '../../services/dashboardService'
import { formatAccountingAmount } from '../../services/accountingService'
import { toPersianDigits } from '../../utils/localization'

export interface TrendSeriesConfig {
  key: 'salesRial' | 'grossProfitRial' | 'netProfitRial' | 'receiptsRial' | 'paymentsRial' | 'expensesRial'
  label: string
  colorClass: string
  hex: string
}

type ChartMode = 'combo' | 'area' | 'bars'

const props = withDefaults(defineProps<{
  points: TrendSeriesPoint[]
  series: TrendSeriesConfig[]
  emptyText?: string
  currency?: string
  defaultMode?: ChartMode
}>(), {
  emptyText: 'داده‌ای برای نمایش روند در این بازه ثبت نشده است.',
  currency: 'IRR',
  defaultMode: 'combo'
})

const mode = ref<ChartMode>(props.defaultMode)
const hoveredIndex = ref<number | null>(null)

const uid = `fztc-${Math.random().toString(36).slice(2, 8)}`

const hasData = computed(() =>
  props.points.length > 0 && props.points.some(p => props.series.some(s => Math.abs(p[s.key]) > 0))
)

const VIEW_W = 680
const VIEW_H = 220
const PAD_TOP = 18
const PAD_BOTTOM = 16
const PAD_X = 28
const PLOT_W = VIEW_W - PAD_X * 2
const PLOT_H = VIEW_H - PAD_TOP - PAD_BOTTOM

const maxVal = computed(() => {
  let max = 0
  for (const p of props.points) {
    for (const s of props.series) {
      max = Math.max(max, Math.abs(p[s.key]))
    }
  }
  return max > 0 ? max * 1.12 : 1
})

const minVal = computed(() => {
  let min = 0
  for (const p of props.points) {
    for (const s of props.series) {
      if (p[s.key] < min) min = p[s.key]
    }
  }
  return min < 0 ? min * 1.1 : 0
})

const span = computed(() => Math.max(1, maxVal.value - minVal.value))

function yPos(val: number): number {
  return PAD_TOP + ((maxVal.value - val) / span.value) * PLOT_H
}

const zeroY = computed(() => yPos(0))

function xCenter(idx: number): number {
  const n = props.points.length
  if (n <= 1) return PAD_X + PLOT_W / 2
  const step = PLOT_W / n
  // Right-to-left visual progression: index 0 on the right, latest on the left
  return PAD_X + PLOT_W - step * (idx + 0.5)
}

const slotWidth = computed(() => {
  const n = Math.max(1, props.points.length)
  return PLOT_W / n
})

const gridTicks = computed(() => {
  const steps = 4
  return Array.from({ length: steps + 1 }, (_, i) => {
    const val = minVal.value + (span.value * i) / steps
    return { val, y: yPos(val) }
  })
})

/** Smooth cubic Bezier path through points (gentle executive curve, never overshoots wildly) */
function smoothLinePath(coords: { x: number; y: number }[]): string {
  if (!coords.length) return ''
  if (coords.length === 1) return `M ${coords[0]!.x} ${coords[0]!.y}`
  let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i]!
    const p1 = coords[i + 1]!
    const cx = (p0.x + p1.x) / 2
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
  }
  return d
}

function areaPath(coords: { x: number; y: number }[]): string {
  if (coords.length < 2) return ''
  const line = smoothLinePath(coords)
  const last = coords[coords.length - 1]!
  const first = coords[0]!
  return `${line} L ${last.x.toFixed(1)} ${zeroY.value.toFixed(1)} L ${first.x.toFixed(1)} ${zeroY.value.toFixed(1)} Z`
}

const seriesCoords = computed(() =>
  props.series.map(s => ({
    ...s,
    coords: props.points.map((p, idx) => ({
      x: xCenter(idx),
      y: yPos(p[s.key]),
      val: p[s.key],
      label: p.label
    }))
  }))
)

const hoveredPoint = computed(() =>
  hoveredIndex.value !== null ? props.points[hoveredIndex.value] ?? null : null
)

const hoveredMarginPct = computed(() => {
  const p = hoveredPoint.value
  if (!p || p.salesRial <= 0) return null
  const pct = Math.round((p.netProfitRial / p.salesRial) * 1000) / 10
  return toPersianDigits(pct.toString().replace('.', '٫'))
})

function barRect(val: number, sIdx: number, totalSeries: number, pIdx: number) {
  const maxBarW = totalSeries === 1 ? Math.min(46, slotWidth.value * 0.45) : Math.min(22, (slotWidth.value * 0.68) / totalSeries)
  const gap = totalSeries > 1 ? 4 : 0
  const groupW = totalSeries * maxBarW + (totalSeries - 1) * gap
  const cx = xCenter(pIdx)
  // Arrange bars RTL within the slot
  const x = cx + groupW / 2 - (sIdx + 1) * maxBarW - sIdx * gap
  const yVal = yPos(val)
  const y0 = zeroY.value
  const y = Math.min(yVal, y0)
  const height = Math.max(val === 0 ? 0 : 4, Math.abs(yVal - y0))
  return { x, y, width: maxBarW, height }
}

function formatCompactToman(rialVal: number): string {
  const toman = Math.round(rialVal / 10)
  const abs = Math.abs(toman)
  const sign = toman < 0 ? '−' : ''
  if (abs >= 1_000_000_000) return `${sign}${toPersianDigits((abs / 1_000_000_000).toFixed(1).replace('.', '٫'))} م‌د`
  if (abs >= 1_000_000) return `${sign}${toPersianDigits((abs / 1_000_000).toFixed(1).replace('.', '٫'))} م`
  if (abs >= 1_000) return `${sign}${toPersianDigits(Math.round(abs / 1_000))} ه`
  return toPersianDigits(toman)
}
</script>

<template>
  <div class="space-y-3" data-testid="fz-trend-chart">
    <!-- Top Bar: Legend + Creative Mode Switcher -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-3 text-xs">
        <span v-for="s in series" :key="s.key" class="inline-flex items-center gap-1.5 text-muted">
          <span
            class="size-2.5 rounded-full shadow-sm"
            :style="{ backgroundColor: s.hex, boxShadow: `0 0 8px ${s.hex}66` }"
            aria-hidden="true"
          />
          <span class="font-medium">{{ s.label }}</span>
        </span>
      </div>

      <div v-if="hasData" class="inline-flex items-center rounded-fz-control border border-default bg-[var(--ui-bg-muted)]/60 p-0.5 text-[11px]">
        <button
          v-for="opt in ([{ id: 'combo', label: 'ترکیبی' }, { id: 'area', label: 'منحنی' }, { id: 'bars', label: 'ستونی' }] as const)"
          :key="opt.id"
          type="button"
          class="rounded-[calc(var(--radius-fz-control)-2px)] px-2.5 py-1 font-medium transition-all"
          :class="mode === opt.id ? 'bg-default text-highlighted shadow-xs' : 'text-muted hover:text-highlighted'"
          @click="mode = opt.id"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <div v-if="!hasData" class="flex min-h-48 items-center justify-center rounded-fz-control border border-dashed border-default bg-[var(--ui-bg-muted)]/35 p-6 text-center text-sm text-muted">
      {{ emptyText }}
    </div>

    <div v-else class="space-y-2">
      <!-- Floating Glass Tooltip Bar -->
      <div
        class="flex min-h-10 flex-wrap items-center justify-between gap-2 rounded-fz-control border px-3 py-1.5 text-xs transition-all"
        :class="hoveredPoint ? 'border-primary/40 bg-[var(--ui-bg-elevated)] shadow-xs' : 'border-transparent bg-[var(--ui-bg-muted)]/30'"
        role="status"
      >
        <template v-if="hoveredPoint">
          <div class="flex items-center gap-2">
            <strong class="text-highlighted">{{ hoveredPoint.label }}</strong>
            <UBadge v-if="hoveredMarginPct !== null" color="info" variant="subtle" size="xs">
              حاشیه سود: {{ hoveredMarginPct }}٪
            </UBadge>
          </div>
          <div class="flex flex-wrap items-center gap-3 tabular-nums">
            <span v-for="s in series" :key="s.key" class="inline-flex items-center gap-1.5">
              <span class="size-2 rounded-full" :style="{ backgroundColor: s.hex }" aria-hidden="true" />
              <span class="text-muted">{{ s.label }}:</span>
              <strong class="text-highlighted">{{ formatAccountingAmount(String(hoveredPoint[s.key]), currency) }}</strong>
            </span>
          </div>
        </template>
        <template v-else>
          <span class="text-[11px] text-muted">برای نمایش دقیق مبلغ و حاشیه سود، روی هر دوره حرکت کنید</span>
          <span class="text-[11px] text-muted tabular-nums">واحد محور: میلیون تومان</span>
        </template>
      </div>

      <!-- Bespoke Responsive SVG Chart -->
      <div class="relative overflow-x-auto pb-1">
        <div class="min-w-[22rem]">
          <svg
            :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
            class="h-56 w-full select-none overflow-visible"
            role="img"
            aria-label="نمودار روند فروش و سود"
          >
            <defs>
              <linearGradient
                v-for="s in series"
                :id="`${uid}-area-${s.key}`"
                :key="s.key"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" :stop-color="s.hex" stop-opacity="0.34" />
                <stop offset="100%" :stop-color="s.hex" stop-opacity="0.01" />
              </linearGradient>

              <linearGradient
                v-for="s in series"
                :id="`${uid}-bar-${s.key}`"
                :key="`b-${s.key}`"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" :stop-color="s.hex" stop-opacity="0.98" />
                <stop offset="100%" :stop-color="s.hex" stop-opacity="0.45" />
              </linearGradient>
            </defs>

            <!-- Dashed Horizontal Gridlines + Y-axis Ticks -->
            <g v-for="t in gridTicks" :key="t.y">
              <line
                :x1="PAD_X"
                :x2="VIEW_W - PAD_X"
                :y1="t.y"
                :y2="t.y"
                stroke="currentColor"
                stroke-opacity="0.1"
                :stroke-dasharray="t.val === 0 ? undefined : '4 5'"
                stroke-width="1"
              />
              <text
                :x="VIEW_W - PAD_X + 6"
                :y="t.y + 3"
                text-anchor="start"
                class="fill-slate-400 text-[9.5px] dark:fill-slate-500"
                style="font-family: inherit;"
              >
                {{ formatCompactToman(t.val) }}
              </text>
            </g>

            <!-- Hover Column Crosshair Band -->
            <rect
              v-if="hoveredIndex !== null"
              :x="xCenter(hoveredIndex) - slotWidth * 0.42"
              :y="PAD_TOP - 4"
              :width="slotWidth * 0.84"
              :height="PLOT_H + 8"
              rx="10"
              fill="currentColor"
              fill-opacity="0.045"
              class="transition-all duration-150"
            />

            <!-- MODE: COMBO (Gradient bar for primary series[0], sleek curves + nodes for rest) -->
            <template v-if="mode === 'combo'">
              <g v-if="series[0]">
                <rect
                  v-for="(p, pIdx) in points"
                  :key="`cb-${pIdx}`"
                  v-bind="barRect(p[series[0].key], 0, 1, pIdx)"
                  rx="7"
                  :fill="`url(#${uid}-bar-${series[0].key})`"
                  class="transition-opacity duration-200"
                  :opacity="hoveredIndex === null || hoveredIndex === pIdx ? 1 : 0.45"
                />
              </g>
              <template v-for="(sc, scIdx) in seriesCoords.slice(1)" :key="`cl-${sc.key}`">
                <path
                  v-if="scIdx === 0 && sc.coords.length >= 2"
                  :d="areaPath(sc.coords)"
                  :fill="`url(#${uid}-area-${sc.key})`"
                />
                <path
                  v-if="sc.coords.length >= 2"
                  :d="smoothLinePath(sc.coords)"
                  fill="none"
                  :stroke="sc.hex"
                  stroke-width="2.6"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <g v-for="(c, cIdx) in sc.coords" :key="`cn-${cIdx}`">
                  <circle
                    v-if="hoveredIndex === cIdx"
                    :cx="c.x"
                    :cy="c.y"
                    r="9"
                    :fill="sc.hex"
                    fill-opacity="0.22"
                  />
                  <circle
                    :cx="c.x"
                    :cy="c.y"
                    :r="hoveredIndex === cIdx ? 5 : 3.5"
                    :fill="sc.hex"
                    stroke="#ffffff"
                    stroke-width="1.8"
                    class="transition-all duration-150 dark:stroke-slate-900"
                  />
                </g>
              </template>
            </template>

            <!-- MODE: AREA (Layered Smooth Area Curves) -->
            <template v-else-if="mode === 'area'">
              <g v-for="sc in seriesCoords" :key="`ar-${sc.key}`">
                <path
                  v-if="sc.coords.length >= 2"
                  :d="areaPath(sc.coords)"
                  :fill="`url(#${uid}-area-${sc.key})`"
                />
                <path
                  v-if="sc.coords.length >= 2"
                  :d="smoothLinePath(sc.coords)"
                  fill="none"
                  :stroke="sc.hex"
                  stroke-width="2.4"
                  stroke-linecap="round"
                />
                <g v-for="(c, cIdx) in sc.coords" :key="`an-${cIdx}`">
                  <circle
                    v-if="hoveredIndex === cIdx"
                    :cx="c.x"
                    :cy="c.y"
                    r="9"
                    :fill="sc.hex"
                    fill-opacity="0.22"
                  />
                  <circle
                    :cx="c.x"
                    :cy="c.y"
                    :r="hoveredIndex === cIdx ? 5 : 3.2"
                    :fill="sc.hex"
                    stroke="#ffffff"
                    stroke-width="1.6"
                    class="dark:stroke-slate-900"
                  />
                </g>
              </g>
            </template>

            <!-- MODE: BARS (Grouped Gradient Bars) -->
            <template v-else>
              <g v-for="(s, sIdx) in series" :key="`gb-${s.key}`">
                <rect
                  v-for="(p, pIdx) in points"
                  :key="`gbr-${s.key}-${pIdx}`"
                  v-bind="barRect(p[s.key], sIdx, series.length, pIdx)"
                  rx="6"
                  :fill="`url(#${uid}-bar-${s.key})`"
                  class="transition-opacity duration-200"
                  :opacity="hoveredIndex === null || hoveredIndex === pIdx ? 1 : 0.42"
                />
              </g>
            </template>

            <!-- Invisible Hit Targets for Crisp Hover / Tap / Keyboard Focus -->
            <rect
              v-for="(p, pIdx) in points"
              :key="`hit-${p.key}`"
              :x="xCenter(pIdx) - slotWidth / 2"
              :y="0"
              :width="slotWidth"
              :height="VIEW_H"
              fill="transparent"
              class="cursor-pointer focus:outline-none"
              tabindex="0"
              :aria-label="`${p.label}: ${series.map(s => `${s.label} ${formatAccountingAmount(String(p[s.key]), currency)}`).join('، ')}`"
              @mouseenter="hoveredIndex = pIdx"
              @focus="hoveredIndex = pIdx"
              @click="hoveredIndex = hoveredIndex === pIdx ? null : pIdx"
              @mouseleave="hoveredIndex = null"
              @blur="hoveredIndex = null"
            />
          </svg>

          <!-- Jalali X-Axis Labels Aligned RTL -->
          <div class="mt-1 flex" :style="{ paddingInline: `${(PAD_X / VIEW_W) * 100}%` }">
            <span
              v-for="(p, pIdx) in points"
              :key="`xl-${p.key}`"
              class="flex-1 truncate text-center text-[11px] transition-colors"
              :class="hoveredIndex === pIdx ? 'font-bold text-primary' : 'text-muted'"
              :title="p.label"
            >
              {{ p.label }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
