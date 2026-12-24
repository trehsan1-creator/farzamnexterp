<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { CalendarDate, GregorianCalendar, PersianCalendar, toCalendar } from '@internationalized/date'

const toPersianDigits = (value: number | string) =>
  String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!)

// PersianCalendar with shallowRef (avoids Proxy breaking #private fields)
const gregorianDate = shallowRef<CalendarDate>(new CalendarDate(2026, 12, 23))
const persianDate = computed<CalendarDate>({
  get: () => toCalendar(gregorianDate.value, new PersianCalendar()),
  set: (value) => {
    gregorianDate.value = toCalendar(value, new GregorianCalendar())
  }
})
const persianNumeric = computed(() => {
  const p = persianDate.value
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
})
const persianFormatted = computed(() =>
  new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric' })
    .format(gregorianDate.value.toDate('Asia/Tehran'))
)
</script>

<template>
  <section class="fz-panel fz-calendar">
    <h2 class="fz-panel-title"><UIcon name="i-lucide-calendar" />تقویم شمسی <bdi dir="ltr">(PersianCalendar)</bdi></h2>
    <div class="fz-inner flex flex-col justify-between gap-2 px-4 py-3">
      <div>
        <UCalendar
          v-model="persianDate"
          color="primary"
          :prev-year="{ class: 'fz-touch-target justify-center' }"
          :prev-month="{ class: 'fz-touch-target justify-center' }"
          :next-month="{ class: 'fz-touch-target justify-center' }"
          :next-year="{ class: 'fz-touch-target justify-center' }"
          :week-starts-on="6" :fixed-weeks="false" class="w-full"
          :ui="{
            grid: 'w-full table-fixed border-collapse select-none',
            gridWeekDaysRow: 'mb-1.5',
            headCell: 'text-center font-medium text-sm',
            cell: 'w-full p-0',
            cellTrigger: 'fz-calendar-trigger tabular-nums mx-auto'
          }"
        >
          <template #heading="{ value, setView, view }">
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              block
              class="fz-touch-target tabular-nums font-bold text-base"
              @click="setView(view === 'day' ? 'month' : view === 'month' ? 'year' : 'day')"
            >
              {{ toPersianDigits(value) }}
            </UButton>
          </template>
          <template #day="{ day }">
            <span class="fz-calendar-day">{{ toPersianDigits(day.day) }}</span>
          </template>
          <template #year-cell="{ year }">
            {{ toPersianDigits(year.year) }}
          </template>
        </UCalendar>
      </div>
      <div class="fz-date-summary text-sm tabular-nums">
        <div data-testid="jalali-formatted" class="flex items-center justify-between gap-2">
          <span class="text-[var(--ui-text-muted)]"><UIcon name="i-lucide-calendar-days" class="align-middle me-2" />نمایش شمسی</span>
          <span class="font-medium text-[var(--ui-text-highlighted)]">{{ persianFormatted }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-[var(--ui-text-muted)]"><UIcon name="i-lucide-hash" class="align-middle me-2" />کد شمسی</span>
          <span dir="ltr" class="tabular-nums text-[var(--ui-text)]">{{ toPersianDigits(persianNumeric.replace(/-/g, '/')) }}</span>
        </div>
        <div data-testid="gregorian-iso" class="flex items-center justify-between gap-2">
          <span class="text-[var(--ui-text-muted)]"><UIcon name="i-lucide-calendar" class="align-middle me-2" />ذخیره میلادی (ISO)</span>
          <span dir="ltr" class="font-medium text-[var(--ui-text)]">{{ gregorianDate.toString() }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
