<script setup lang="ts">
import { computed } from 'vue'
import iranCities from '../../data/iran-cities.json'

defineProps<{ countries: { value: string, label: string }[] }>()
const country = defineModel<string>('country', { required: true })
const province = defineModel<string>('province', { required: true })
const city = defineModel<string>('city', { required: true })

const cityIndex = new Map<string, string[]>(Object.entries(iranCities))
const provinces = [...cityIndex.keys()]
const isIran = computed(() => country.value === 'Iran')
const provinceOptions = computed(() => withCurrent(provinces, province.value))
const cityOptions = computed(() => withCurrent(cityIndex.get(province.value) ?? [], city.value))

function withCurrent(options: string[], current: string) {
  return current && !options.includes(current) ? [current, ...options] : options
}

function changeCountry(value: string) {
  if (value === country.value) return
  country.value = value
  province.value = ''
  city.value = ''
}

function changeProvince(value: string) {
  if (value === province.value) return
  province.value = value
  city.value = ''
}
</script>

<template>
  <UFormField label="کشور" name="country" required>
    <USelectMenu :model-value="country" :items="countries" value-key="value"
      aria-label="کشور" placeholder="انتخاب کشور" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
      @update:model-value="changeCountry" />
  </UFormField>
  <UFormField label="استان" name="state" :required="isIran && !city">
    <USelectMenu v-if="isIran" :model-value="province" :items="provinceOptions"
      aria-label="استان" placeholder="انتخاب استان" class="min-h-11 w-full" :ui="{ content: 'z-60' }"
      @update:model-value="changeProvince" />
    <UInput v-else v-model="province" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
  </UFormField>
  <UFormField label="شهر" name="city" required>
    <USelectMenu v-if="isIran && (!province || cityIndex.has(province))" v-model="city"
      :items="cityOptions" :disabled="!province && !city" aria-label="شهر"
      :placeholder="province ? 'انتخاب شهر' : 'ابتدا استان را انتخاب کنید'"
      class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
    <UInput v-else v-model="city" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
  </UFormField>
</template>
