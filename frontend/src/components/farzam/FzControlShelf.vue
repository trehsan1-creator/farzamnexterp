<script setup lang="ts">
import { ref } from 'vue'

const tabs = ['دکمه‌ها', 'ورودی‌ها', 'انتخاب‌ها', 'برچسب‌ها', 'سوئیچ', 'تب‌ها'].map(label => ({ label, value: label }))
const selected = ref('دکمه‌ها')
const entry = ref('')
const choices = ['گزینه نمونه ۱', 'گزینه نمونه ۲', 'گزینه نمونه ۳']
const choice = ref(choices[0])
const enabled = ref(true)
const extra = ref(false)
const checked = ref(true)
const badges = [
  ['neutral', 'پیش‌نویس'], ['success', 'موفق / فعال'], ['info', 'اطلاع‌رسانی'],
  ['warning', 'نیازمند بررسی'], ['error', 'خطا / لغو']
] as const
const emit = defineEmits(['openPalette', 'openSheet'])
</script>

<template>
  <section class="fz-panel fz-shelf">
    <div class="flex items-center justify-between flex-wrap gap-3 p-4">
      <h2 class="fz-panel-title"><UIcon name="i-lucide-layers" />کامپوننت‌های منتخب</h2>
      <UTabs v-model="selected" class="fz-segments min-w-0 hidden sm:flex" :items="tabs" :content="false" aria-label="نمونه کنترل" />
      <USelect v-model="selected" class="fz-touch-target w-full sm:hidden" :items="tabs" aria-label="نمونه کنترل" />
    </div>
    <div class="fz-specimens">
      <div v-if="selected === 'دکمه‌ها'" class="flex flex-wrap gap-3">
        <UButton class="fz-brand-action fz-touch-target" icon="i-lucide-plus" @click="emit('openSheet')">دکمه اصلی</UButton>
        <UButton class="fz-touch-target" color="neutral" variant="outline" @click="emit('openPalette')">دکمه ثانویه</UButton>
      </div>
      <UCheckbox v-else-if="selected === 'انتخاب‌ها'" v-model="checked" label="انتخاب نمونه" />
      <UInput v-else-if="selected === 'ورودی‌ها'" aria-label="ورودی غیرفعال" placeholder="غیرفعال" disabled />
      <UBadge v-else-if="selected === 'برچسب‌ها'" variant="subtle" color="success">تأیید شده</UBadge>
      <USwitch v-else-if="selected === 'سوئیچ'" v-model="extra" label="گزینه تکمیلی" />
      <UTabs v-else class="fz-segments" :content="false" :items="[{label:'اول'}, {label:'دوم'}]" aria-label="تب نمونه" />
      <fieldset class="fz-form-section">
        <legend class="fz-form-legend">ورودی‌های مرتبط</legend>
        <div class="grid min-w-0 items-start gap-3 sm:grid-cols-3">
          <UFormField label="ورودی متن" class="sm:col-span-2">
            <UInput v-model="entry" class="w-full" :ui="{ base: 'min-h-11' }"
              trailing-icon="i-lucide-search" placeholder="عبارت نمونه…" />
          </UFormField>
          <UFormField label="انتخاب نمونه">
            <USelect v-model="choice" class="min-h-11 w-full" :items="choices" />
          </UFormField>
        </div>
      </fieldset>
      <div class="grid gap-2">
        <USwitch v-model="enabled" :label="enabled ? 'سوئیچ فعال' : 'سوئیچ خاموش'" />
        <USwitch disabled label="سوئیچ غیرفعال" />
      </div>
    </div>
    <div class="flex flex-wrap gap-3 md:gap-5 items-center justify-center p-3">
      <UBadge v-for="[color, text] in badges" :key="color" :color="color" variant="subtle">{{ text }}</UBadge>
    </div>
  </section>
</template>
