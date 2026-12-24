<script setup lang="ts">
import { computed } from 'vue'
import { PersianCalendar, toCalendar, today, type CalendarDate } from '@internationalized/date'
import { formatJalaliDate, persianDateFromIso, toGregorianIso, toPersianDigits } from '../../utils/localization'

const props = defineProps<{ compact?: boolean, referenceDate?: string, referenceLabel?: string }>()
const gregorianIso = defineModel<string>({ required: true })
const todayPersian = toCalendar(today('Asia/Tehran'), new PersianCalendar())
const persianDate = computed<CalendarDate | undefined>({
  get: () => persianDateFromIso(gregorianIso.value),
  set: (value) => {
    gregorianIso.value = value ? toGregorianIso(value) : ''
  }
})
const referenceDay = computed(() => persianDateFromIso(props.referenceDate ?? ''))
const persianNumeric = computed(() => {
  const p = persianDate.value
  return p ? toPersianDigits(`${p.year}/${String(p.month).padStart(2, '0')}/${String(p.day).padStart(2, '0')}`) : '—'
})
const persianFormatted = computed(() => persianDate.value ? formatJalaliDate(gregorianIso.value) : '—')
</script>

<template>
  <section class="fz-calendar" :class="{ 'fz-panel': !compact }" aria-label="تقویم شمسی">
    <h2 v-if="!compact" class="fz-panel-title"><UIcon name="i-lucide-calendar" />تقویم شمسی <bdi dir="ltr">(PersianCalendar)</bdi></h2>
    <div class="flex flex-col justify-between gap-2" :class="compact ? 'p-2' : 'fz-inner px-4 py-3'">
      <div>
        <UCalendar
          v-model="persianDate"
          :placeholder="referenceDay ?? persianDate ?? todayPersian"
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
            <span class="fz-calendar-day" :class="{ 'fz-calendar-reference': referenceDay?.compare(day) === 0 }"
              :data-reference-day="referenceDay?.compare(day) === 0 ? '' : undefined">{{ toPersianDigits(day.day) }}<span v-if="referenceDay?.compare(day) === 0 && referenceLabel" class="sr-only">{{ referenceLabel }}</span></span>
          </template>
          <template #year-cell="{ year }">
            {{ toPersianDigits(year.year) }}
          </template>
        </UCalendar>
      </div>
      <div v-if="!compact" class="fz-date-summary text-sm tabular-nums">
        <div data-testid="jalali-formatted" class="flex items-center justify-between gap-2">
          <span class="text-[var(--ui-text-muted)]"><UIcon name="i-lucide-calendar-days" class="align-middle me-2" />نمایش شمسی</span>
          <span class="font-medium text-[var(--ui-text-highlighted)]">{{ persianFormatted }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-[var(--ui-text-muted)]"><UIcon name="i-lucide-hash" class="align-middle me-2" />کد شمسی</span>
          <span dir="ltr" class="tabular-nums text-[var(--ui-text)]">{{ persianNumeric }}</span>
        </div>
        <div data-testid="gregorian-iso" class="flex items-center justify-between gap-2">
          <span class="text-[var(--ui-text-muted)]"><UIcon name="i-lucide-calendar" class="align-middle me-2" />ذخیره میلادی (ISO)</span>
          <span dir="ltr" class="font-medium text-[var(--ui-text)]">{{ persianDate ? gregorianIso : '—' }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
