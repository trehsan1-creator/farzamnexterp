<script setup lang="ts">
import FzSignatureCurve from './FzSignatureCurve.vue'

const emit = defineEmits(['openPalette', 'openSheet', 'openData'])
</script>

<template>
  <div class="grid gap-5" data-testid="visual-lab">
    <div class="fz-petrol relative isolate overflow-hidden rounded-fz-sheet p-4 sm:p-6">
      <FzSignatureCurve class="pointer-events-none absolute inset-0 -z-10 size-full" />
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="fz-card rounded-fz-panel p-4 text-highlighted" data-testid="lab-matte">
          <h2 class="font-semibold">سطح مات</h2>
          <p class="mt-1 text-sm text-muted">فرم، جدول و تقویم</p>
        </div>
        <div class="fz-card fz-frost rounded-fz-panel p-4 text-highlighted" data-testid="lab-frost">
          <h2 class="font-semibold">شیشه مات</h2>
          <p class="mt-1 text-sm text-muted">نوار بالا و ناوبری شناور</p>
        </div>
      </div>
      <div class="mt-4 grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
        <span class="light rounded-fz-control border border-default bg-(--fz-canvas) p-2 text-highlighted">Pearl</span>
        <span class="rounded-fz-control border border-white/15 bg-petrol-900 p-2">Petrol</span>
        <span class="dark rounded-fz-control border border-default bg-(--fz-canvas) p-2 text-highlighted">Obsidian</span>
      </div>
    </div>
    <div class="flex flex-wrap gap-3">
      <UButton class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-search" @click="emit('openPalette')">جستجوی سریع</UButton>
      <UButton class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-panel-bottom-open" @click="emit('openSheet')">کشوی پایین</UButton>
      <UButton class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-table-2" @click="emit('openData')">جدول و تقویم</UButton>
    </div>
  </div>
</template>
