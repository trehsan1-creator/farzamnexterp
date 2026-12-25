<script setup lang="ts">
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import { focusFormError } from '../../composables/focusFormError'
import FzAmountInput from '../farzam/FzAmountInput.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import { computed, reactive, ref, watch } from 'vue'
import type { FormError } from '@nuxt/ui'
import {
  ITEM_PRICE_PAGE_SIZE, formatItemPrice, getPriceLists, hasItemPricePermission, isItemSaveUncertain,
  isManageableItemPrice, itemError, itemPriceFormErrors, itemPriceFormFromRecord, latestPurchasePriceDate, listItemPrices,
  priceListLabel, saveItemPrice, todayIso, uomLabel,
  type Item, type ItemPrice, type ItemPriceForm, type PriceListOption
} from '../../services/itemService'
import { formatJalaliDate, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ item: Item, noun?: string }>(), { noun: 'کالا یا خدمت' })
const emit = defineEmits<{ busy: [saving: boolean] }>()

const permissions = reactive({ read: false, create: false, write: false, loaded: false })
const permissionError = ref('')
const prices = ref<ItemPrice[]>([])
const page = ref(1)
const hasNext = ref(false)
const loading = ref(true)
const listError = ref('')
const priceLists = ref<PriceListOption[]>([])
const optionsError = ref('')
const refresh = ref(0)
const retry = ref(0)
const purchaseDates = ref(new Map<string, string>())

const editorOpen = ref(false)
const prior = ref<ItemPrice>()
const form = reactive<ItemPriceForm>({
  price_list: '', uom: '', price_list_rate_toman: '', valid_from: '', note: ''
})
const saving = ref(false)
const errorMessage = ref('')
const notice = ref('')
const uncertainCreate = ref(false)
const { dirty, markClean } = useUnsavedForm(() => form, () => editorOpen.value, () => saving.value)
watch([editorOpen, saving], () => emit('busy', editorOpen.value || saving.value))


const uomOptions = computed(() => {
  const names = [props.item.stock_uom, ...(props.item.uoms ?? []).map(row => row.uom)].filter(Boolean)
  return [...new Set(names)].map(value => ({ value, label: uomLabel(value) }))
})
const priceListOptions = computed(() =>
  priceLists.value.filter(list => list.currency === 'IRR').map(list => ({ value: list.name, label: priceListLabel(list.name) }))
)
const canManagePrice = (price: ItemPrice) => isManageableItemPrice(price, priceLists.value)
const range = computed(() => {
  const start = (page.value - 1) * ITEM_PRICE_PAGE_SIZE + 1
  return `${toPersianDigits(start)} تا ${toPersianDigits(start + prices.value.length - 1)}`
})

const formatPrice = (price: ItemPrice) => formatItemPrice(price)
const priceKindLabel = (price: ItemPrice) => {
  const list = priceLists.value.find(entry => entry.name === price.price_list)
  if (price.buying ?? list?.buying) return 'خرید'
  if (price.selling ?? list?.selling) return 'فروش'
  return ''
}

const isSalePrice = (price: ItemPrice) => price.currency === 'IRR' && priceKindLabel(price) === 'فروش'
const isSaleEditor = computed(() => priceLists.value.some(list =>
  list.name === form.price_list && list.currency === 'IRR' && list.selling && !list.buying
))
const purchaseDateForEditor = computed(() => isSaleEditor.value ? purchaseDates.value.get(form.uom) : undefined)

watch([() => props.item.name, () => permissions.read, prices, priceLists, editorOpen, isSaleEditor, () => form.uom],
  async ([itemCode, read, rows, lists, open, sale, editorUom], _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    purchaseDates.value = new Map()
    if (!read) return
    const purchaseLists = lists.filter(list => list.buying && list.currency === 'IRR').map(list => list.name)
    if (!purchaseLists.length) return
    const units = new Set(rows.filter(isSalePrice).map(row => row.uom).filter(Boolean))
    if (open && sale && editorUom) units.add(editorUom)
    const dates = await Promise.all([...units].map(async (uom) => {
      const date = await latestPurchasePriceDate(itemCode, uom, purchaseLists).catch(() => '')
      return [uom, date] as const
    }))
    if (current) purchaseDates.value = new Map(dates.filter(([, date]) => date))
  }
)

async function loadPrices(itemCode: string, targetPage: number, isCurrent: () => boolean) {
  loading.value = true
  listError.value = ''
  try {
    const result = await listItemPrices(itemCode, targetPage)
    if (!isCurrent()) return
    if (result.rows.length === 0 && targetPage > 1) {
      page.value = targetPage - 1
      return
    }
    prices.value = result.rows
    hasNext.value = result.hasNext
  } catch (error) {
    if (isCurrent()) listError.value = itemError(error, 'قیمت‌های استاندارد بارگیری نشد.')
  } finally {
    if (isCurrent()) loading.value = false
  }
}

watch([() => props.item.name, retry], async ([itemCode], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  permissions.loaded = false
  permissions.read = false
  permissions.create = false
  permissions.write = false
  permissionError.value = ''
  optionsError.value = ''
  prices.value = []
  hasNext.value = false
  page.value = 1
  loading.value = true
  listError.value = ''
  notice.value = ''
  closeEditor()
  try {
    const [read, create, write, lists] = await Promise.all([
      hasItemPricePermission('read'),
      hasItemPricePermission('create').catch(() => false),
      hasItemPricePermission('write').catch(() => false),
      getPriceLists().catch(() => null)
    ])
    if (!current) return
    permissions.read = read
    permissions.create = create
    permissions.write = write
    if (lists) priceLists.value = lists
    else optionsError.value = 'فهرست‌های قیمت در دسترس نیست.'
    if (!read) {
      permissions.loaded = true
      loading.value = false
      return
    }
    await loadPrices(itemCode, 1, () => current)
    if (current) permissions.loaded = true
  } catch (error) {
    if (!current) return
    permissionError.value = itemError(error, 'دسترسی به قیمت‌های استاندارد بررسی نشد.')
    permissions.loaded = true
    loading.value = false
  }
}, { immediate: true })

watch([page, refresh], async ([newPage], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  if (!permissions.loaded || !permissions.read) return
  await loadPrices(props.item.name, newPage, () => current)
})

async function reloadPrices(reset = false) {
  if (!permissions.read) return
  const target = reset ? 1 : page.value
  if (page.value !== target) {
    page.value = target
    return
  }
  await loadPrices(props.item.name, target, () => true)
}

function openEditor(price?: ItemPrice) {
  if (editorOpen.value) return
  if (price && !canManagePrice(price)) return
  if (!priceLists.value.some(list => list.currency === 'IRR')) return
  errorMessage.value = ''
  notice.value = ''
  uncertainCreate.value = false
  prior.value = price
  if (price) {
    Object.assign(form, itemPriceFormFromRecord(price))
  } else {
    Object.assign(form, {
      price_list: '', uom: props.item.stock_uom,
      price_list_rate_toman: '', valid_from: todayIso(), note: ''
    })
  }
  markClean()
  editorOpen.value = true
}

function closeEditor() {
  editorOpen.value = false
  errorMessage.value = ''
  uncertainCreate.value = false
  prior.value = undefined
}

function validate(state: ItemPriceForm): FormError[] {
  return itemPriceFormErrors(state, priceLists.value)
}

async function submit() {
  if (saving.value || uncertainCreate.value) return
  saving.value = true
  errorMessage.value = ''
  notice.value = ''
  const previous = prior.value
  try {
    await saveItemPrice(props.item, form, previous, priceLists.value)
    notice.value = previous ? 'قیمت ویرایش شد.' : 'قیمت جدید ثبت شد.'
    closeEditor()
    await reloadPrices(!previous)
  } catch (error) {
    errorMessage.value = itemError(error, 'ذخیرهٔ قیمت انجام نشد.')
    if (!previous && isItemSaveUncertain(error)) {
      uncertainCreate.value = true
      await reloadPrices(true)
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FzRecordSection title="قیمت‌های استاندارد" icon="i-lucide-tags">
    <template #actions>
      <UButton
        v-if="permissions.read && permissions.create"
        icon="i-lucide-plus" color="neutral" variant="outline" class="fz-touch-target"
        :disabled="saving || editorOpen || !priceListOptions.length" @click="openEditor()"
      >افزودن قیمت</UButton>
    </template>

    <p v-if="!permissions.loaded" role="status" class="text-sm text-muted">در حال بارگیری قیمت‌ها…</p>
    <div v-else-if="permissionError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری قیمت‌ها" :description="permissionError" color="error" variant="subtle" />
      <UButton color="neutral" variant="outline" class="fz-touch-target" @click="retry++">تلاش دوباره</UButton>
    </div>
    <p v-else-if="!permissions.read" class="text-sm text-muted">دسترسی به قیمت‌های استاندارد برای شما مجاز نیست.</p>
    <template v-else>
      <div class="min-w-0 space-y-3">
        <p v-if="notice" role="status" class="text-sm text-success">{{ notice }}</p>
        <div v-if="loading" role="status" class="space-y-2">
          <span class="text-sm text-muted">در حال بارگیری قیمت‌ها…</span>
          <USkeleton v-for="line in 2" :key="line" class="h-10 w-full rounded-fz-control" />
        </div>
        <div v-else-if="listError" class="space-y-2">
          <UAlert role="alert" title="خطا در بارگیری قیمت‌ها" :description="listError" color="error" variant="subtle" />
          <UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton>
        </div>
        <p v-else-if="!prices.length" role="status" class="text-sm text-muted">هنوز قیمتی برای این {{ props.noun }} ثبت نشده است.</p>
        <ul v-else class="grid gap-3 xl:grid-cols-2" aria-label="فهرست قیمت‌های استاندارد">
          <li
            v-for="price in prices" :key="price.name" data-testid="item-price-row"
            class="grid min-w-0 gap-3 rounded-fz-control border border-default p-3 sm:p-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-semibold text-highlighted wrap-anywhere">{{ priceListLabel(price.price_list) }}</span>
                  <UBadge v-if="priceKindLabel(price)" color="neutral" variant="subtle">{{ priceKindLabel(price) }}</UBadge>
                  <UBadge v-if="!canManagePrice(price)" color="neutral" variant="subtle">فقط خواندنی</UBadge>
                </div>
                <p class="text-lg font-semibold tabular-nums text-highlighted wrap-anywhere" data-testid="item-price-amount">{{ formatPrice(price) }}</p>
              </div>
              <UButton
                v-if="permissions.write && canManagePrice(price)" icon="i-lucide-pencil" color="neutral" variant="outline" size="sm"
                class="fz-touch-target" :disabled="saving || editorOpen" @click="openEditor(price)"
              >ویرایش قیمت</UButton>
            </div>
            <dl class="grid grid-cols-2 gap-3 border-t border-default pt-3">
              <FzInfoItem label="ارز">{{ price.currency === 'IRR' ? 'ریال ایران (IRR)' : (price.currency || 'نامشخص') }}</FzInfoItem>
              <FzInfoItem label="واحد">{{ uomLabel(price.uom) }}</FzInfoItem>
              <FzInfoItem v-if="price.valid_from" label="شروع اعتبار">{{ formatJalaliDate(price.valid_from) }}</FzInfoItem>
              <FzInfoItem v-if="price.valid_upto" label="پایان اعتبار">{{ formatJalaliDate(price.valid_upto) }}</FzInfoItem>
              <FzInfoItem v-if="isSalePrice(price) && purchaseDates.get(price.uom)" label="تاریخ مرجع خرید" class="col-span-full">
                <UBadge :color="price.valid_from === purchaseDates.get(price.uom) ? 'success' : 'primary'"
                  variant="subtle" icon="i-lucide-calendar-days">
                  {{ formatJalaliDate(purchaseDates.get(price.uom)!) }}
                  <template v-if="price.valid_from === purchaseDates.get(price.uom)"> · هم‌زمان با فروش</template>
                </UBadge>
              </FzInfoItem>
              <FzInfoItem v-if="price.note" label="یادداشت" class="col-span-full">{{ price.note }}</FzInfoItem>
            </dl>
          </li>
        </ul>
        <nav
          v-if="!loading && prices.length" aria-label="صفحه‌بندی قیمت‌ها"
          class="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-3"
        >
          <span class="text-sm text-muted tabular-nums">ردیف {{ range }}</span>
          <div class="flex items-center gap-2">
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="صفحهٔ قبل قیمت‌ها" :disabled="page === 1 || loading" @click="page--" />
            <span class="fz-page" aria-current="page">{{ toPersianDigits(page) }}</span>
            <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="صفحهٔ بعد قیمت‌ها" :disabled="!hasNext || loading" @click="page++" />
          </div>
        </nav>
      </div>

      <FzRecordModal v-slot="{ cancel }" v-model:open="editorOpen" :dirty="dirty" :saving="saving"
        :title="prior ? 'ویرایش قیمت' : 'افزودن قیمت'" :description="`قیمت استاندارد این ${props.noun} را ثبت کنید.`">
        <UForm :state="form" :validate="validate" class="fz-record-form" @submit="submit" @error="focusFormError">
          <div class="fz-form-fields">
            <fieldset :disabled="saving" class="grid min-w-0 gap-3 sm:grid-cols-2">
              <p v-if="optionsError && !prior" class="text-sm text-muted sm:col-span-2">{{ optionsError }}</p>
              <UFormField label="فهرست قیمت" name="price_list" required>
                <USelect v-model="form.price_list" :items="priceListOptions" placeholder="انتخاب فهرست قیمت" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
              </UFormField>
              <UFormField label="واحد" name="uom" required>
                <USelect v-model="form.uom" :items="uomOptions" placeholder="انتخاب واحد" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
              </UFormField>
              <UFormField label="مبلغ (تومان)" name="price_list_rate_toman" required help="تا یک میلیارد تومان، با حداکثر یک رقم اعشار. مبلغ به ریال ذخیره می‌شود.">
                <FzAmountInput v-model="form.price_list_rate_toman" />
              </UFormField>
              <UFormField label="تاریخ شروع اعتبار" name="valid_from">
                <FzDateInput v-model="form.valid_from" :reference-date="purchaseDateForEditor" reference-label="تاریخ مرجع خرید" />
                <div v-if="purchaseDateForEditor" class="mt-2 flex flex-wrap items-center gap-2">
                  <UBadge :color="form.valid_from === purchaseDateForEditor ? 'success' : 'primary'" variant="subtle"
                    icon="i-lucide-calendar-days">
                    تاریخ مرجع خرید · {{ formatJalaliDate(purchaseDateForEditor) }}
                  </UBadge>
                  <UButton v-if="form.valid_from !== purchaseDateForEditor" type="button" color="neutral" variant="outline"
                    class="fz-touch-target" @click="form.valid_from = purchaseDateForEditor">
                    استفاده از تاریخ خرید
                  </UButton>
                </div>
              </UFormField>
              <UFormField label="یادداشت" name="note" class="sm:col-span-2">
                <UInput v-model="form.note" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
              </UFormField>
            </fieldset>
          </div>
          <FzFormActions submit-label="ذخیرهٔ قیمت" :saving="saving" :error="errorMessage" error-title="خطا در ذخیرهٔ قیمت"
            :uncertain="uncertainCreate ? 'نتیجهٔ ثبت نامشخص است. پیش از ثبت دوباره، فهرست قیمت‌ها را بازبینی کنید.' : ''" @cancel="cancel" />
        </UForm>
      </FzRecordModal>
    </template>
  </FzRecordSection>
</template>
