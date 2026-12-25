<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormError } from '@nuxt/ui'
import { focusFormError } from '../../composables/focusFormError'
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import FzFormActions from '../farzam/FzFormActions.vue'
import FzAddressLocation from '../farzam/FzAddressLocation.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import {
  ADDRESS_TYPES, countryLabel, customerError, getAddress, getContact, hasCustomerPermission, isCustomerSaveUncertain,
  listCustomerChoices, listCustomerRelations, saveAddress, saveContact,
  type Address, type AddressForm, type Contact, type ContactForm, type Customer, type PartyDoctype
} from '../../services/customerService'
import { formatIranianMobile, normalizeIranianMobile, toPersianDigits } from '../../utils/localization'
import { normalizeIdentifier, normalizeIranianLandline } from '../../utils/iranianIdentifiers'

const props = withDefaults(defineProps<{ customer: Customer, party?: PartyDoctype }>(), { party: 'Customer' })
const emit = defineEmits<{ busy: [saving: boolean] }>()
type Kind = 'Contact' | 'Address'

function relatedList<T>() {
  return reactive({ rows: [] as T[], page: 1, hasNext: false, loading: true, error: '', create: false })
}
const contacts = relatedList<Contact>()
const addresses = relatedList<Address>()
const sections = [
  { kind: 'Contact', title: 'اطلاعات تماس', add: 'افزودن اطلاعات تماس', icon: 'i-lucide-contact', empty: 'اطلاعات تماسی ثبت نشده است.', list: contacts },
  { kind: 'Address', title: 'نشانی‌ها', add: 'افزودن نشانی', icon: 'i-lucide-map-pin', empty: 'نشانی ثبت نشده است.', list: addresses }
] as const
const reload = reactive({ Contact: 0, Address: 0 })
const sortedContacts = computed(() => [...contacts.rows].sort((a, b) => Number(Boolean(b.is_primary_contact)) - Number(Boolean(a.is_primary_contact))))
const sortedAddresses = computed(() => [...addresses.rows].sort((a, b) => Number(Boolean(b.is_primary_address)) - Number(Boolean(a.is_primary_address))))

for (const { kind, list } of sections) {
  void hasCustomerPermission(kind, 'create').then(allowed => { list.create = allowed }).catch(() => {})
  watch([() => list.page, () => reload[kind]], async ([page], _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    list.loading = true
    list.error = ''
    try {
      if (kind === 'Contact') {
        const result = await listCustomerRelations<Contact>(kind, props.customer.name, page, props.party)
        if (!current) return
        contacts.rows = result.rows
        contacts.hasNext = result.hasNext
      } else {
        const result = await listCustomerRelations<Address>(kind, props.customer.name, page, props.party)
        if (!current) return
        addresses.rows = result.rows
        addresses.hasNext = result.hasNext
      }
    } catch (error) {
      if (current) list.error = customerError(error, 'اطلاعات مرتبط بارگیری نشد.')
    } finally {
      if (current) list.loading = false
    }
  }, { immediate: true })
}

const editor = ref<Kind | null>(null)
const priorContact = ref<Contact>()
const priorAddress = ref<Address>()
const contact = reactive<ContactForm>({
  first_name: '', last_name: '', mobile_no: '', phone: '', email_id: '', is_primary_contact: false
})
const address = reactive<AddressForm>({
  address_type: 'Billing', country: '', address_line1: '',
  city: '', state: '', pincode: '', is_primary_address: false
})
const countries = ref<{value: string, label: string}[]>([])
const loadingEditor = ref(false)
const formIsReady = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const notice = ref('')
const uncertainCreate = ref(false)
let editorRequest = 0
const { dirty, markClean } = useUnsavedForm(
  () => editor.value === 'Contact' ? contact : address,
  () => Boolean(editor.value && formIsReady.value),
  () => saving.value
)
watch([editor, saving], () => emit('busy', Boolean(editor.value) || saving.value))

const editorOpen = computed({
  get: () => editor.value !== null,
  set: (open) => { if (!open) closeEditor() }
})

const addressTypes: { value: string, label: string }[] = ADDRESS_TYPES.map(type => ({ ...type }))
const addressLabel = (value: string) => ADDRESS_TYPES.find(type => type.value === value)?.label ?? value
const displayPhone = (value: string) => formatIranianMobile(value) ?? value

async function openEditor(kind: Kind, name?: string) {
  const request = ++editorRequest
  editor.value = kind
  errorMessage.value = ''
  uncertainCreate.value = false
  notice.value = ''
  loadingEditor.value = true
  formIsReady.value = false
  priorContact.value = undefined
  priorAddress.value = undefined
  try {
    if (name && !await hasCustomerPermission(kind, 'write', name)) {
      if (request === editorRequest) errorMessage.value = 'مجوز ویرایش این رکورد را ندارید.'
      return
    }
    if (kind === 'Contact') {
      const record = name ? await getContact(name) : undefined
      if (request !== editorRequest) return
      if (record && !record.links?.some(link => link.link_doctype === props.party && link.link_name === props.customer.name)) {
        errorMessage.value = 'این تماس دیگر به پرونده مرتبط نیست.'
        return
      }
      priorContact.value = record
      Object.assign(contact, {
        first_name: record?.first_name ?? '', last_name: record?.last_name ?? '',
        mobile_no: record?.mobile_no ?? '', phone: record?.phone ?? '', email_id: record?.email_id ?? '',
        is_primary_contact: Boolean(record?.is_primary_contact)
      })
    } else {
      const [record, options] = await Promise.all([name ? getAddress(name) : undefined, listCustomerChoices('Country')])
      if (request !== editorRequest) return
      if (record && !record.links?.some(link => link.link_doctype === props.party && link.link_name === props.customer.name)) {
        errorMessage.value = 'این نشانی دیگر به پرونده مرتبط نیست.'
        return
      }
      priorAddress.value = record
      countries.value = [...new Set([...(record?.country ? [record.country] : []), ...options])]
        .map(value => ({ value, label: countryLabel(value) }))
      Object.assign(address, {
        address_type: record?.address_type ?? 'Billing',
        country: record?.country ?? (options.includes('Iran') ? 'Iran' : ''),
        address_line1: record?.address_line1 ?? '',
        city: record?.city ?? '', state: record?.state ?? '', pincode: record?.pincode ?? '',
        is_primary_address: Boolean(record?.is_primary_address)
      })
    }
    markClean()
    formIsReady.value = true
  } catch (error) {
    if (request === editorRequest) errorMessage.value = customerError(error, 'فرم اطلاعات مرتبط باز نشد.')
  } finally {
    if (request === editorRequest) loadingEditor.value = false
  }
}

function closeEditor() {
  editorRequest++
  editor.value = null
}

function validateContact(state: ContactForm): FormError[] {
  const errors: FormError[] = []
  if (!state.first_name.trim() && !priorContact.value?.company_name) errors.push({ name: 'first_name', message: 'نام را وارد کنید.' })
  const email = state.email_id.trim()
  if (email && email !== priorContact.value?.email_id && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push({ name: 'email_id', message: 'ایمیل معتبر وارد کنید.' })
  }
  const mobile = state.mobile_no.trim()
  if (mobile && mobile !== priorContact.value?.mobile_no && !normalizeIranianMobile(mobile)) {
    errors.push({ name: 'mobile_no', message: 'شماره موبایل ایران را وارد کنید.' })
  }
  const phone = state.phone.trim()
  if (phone && phone !== priorContact.value?.phone && !normalizeIranianLandline(phone)) {
    errors.push({ name: 'phone', message: 'شماره تلفن ثابت را با پیش‌شمارهٔ شهر وارد کنید.' })
  }
  return errors
}

function validateAddress(state: AddressForm): FormError[] {
  const errors: FormError[] = []
  if (!state.country) errors.push({ name: 'country', message: 'کشور را انتخاب کنید.' })
  if (state.country === 'Iran' && !state.state && !state.city) errors.push({ name: 'state', message: 'استان را انتخاب کنید.' })
  if (!state.city.trim()) errors.push({ name: 'city', message: 'شهر را وارد کنید.' })
  if (!state.address_type) errors.push({ name: 'address_type', message: 'نوع نشانی را انتخاب کنید.' })
  if (!state.address_line1.trim()) errors.push({ name: 'address_line1', message: 'نشانی را وارد کنید.' })
  const postalCode = normalizeIdentifier(state.pincode)
  if (state.country === 'Iran' && postalCode &&
    (state.pincode !== priorAddress.value?.pincode || state.country !== priorAddress.value?.country) &&
    !/^\d{10}$/.test(postalCode)) {
    errors.push({ name: 'pincode', message: 'کدپستی ایران باید ۱۰ رقم داشته باشد.' })
  }
  return errors
}

async function submit(kind: Kind) {
  if (saving.value || uncertainCreate.value) return
  const creating = !(kind === 'Contact' ? priorContact.value : priorAddress.value)
  saving.value = true
  errorMessage.value = ''
  try {
    if (kind === 'Contact') await saveContact(props.customer.name, contact, priorContact.value, props.party)
    else await saveAddress(props.customer, address, priorAddress.value, props.party)
    const list = kind === 'Contact' ? contacts : addresses
    if (creating) list.page = 1
    reload[kind]++
    notice.value = kind === 'Contact' ? 'اطلاعات تماس ذخیره شد.' : 'نشانی ذخیره شد.'
    closeEditor()
  } catch (error) {
    errorMessage.value = customerError(error, 'ذخیرهٔ اطلاعات مرتبط انجام نشد.')
    if (creating && isCustomerSaveUncertain(error)) {
      uncertainCreate.value = true
      const list = kind === 'Contact' ? contacts : addresses
      list.page = 1
      reload[kind]++
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-2">
    <p v-if="notice" role="status" class="text-sm text-success sm:col-span-2">{{ notice }}</p>
    <FzRecordSection
      v-for="(section, index) in sections" :id="`customer-related-${section.kind}`" :key="section.kind"
      :title="section.title" :icon="section.icon" tabindex="-1" class="fz-reveal flex flex-col"
      :style="{ '--fz-reveal-order': index + 2 }"
    >
      <template #actions>
        <UButton
          v-if="section.list.create" icon="i-lucide-plus" variant="outline" color="neutral" size="sm"
          class="fz-touch-target" :disabled="saving || editor !== null"
          @click="openEditor(section.kind)"
        >{{ section.add }}</UButton>
      </template>
      <div v-if="section.list.loading" role="status" class="fz-skeleton-delayed grid gap-2">
        <span class="text-sm text-muted">در حال بارگیری…</span>
        <USkeleton class="h-4 w-2/3" />
        <USkeleton class="h-4 w-1/2" />
      </div>
      <div v-else-if="section.list.error" class="space-y-2">
        <p role="alert" class="text-sm text-error">{{ section.list.error }}</p>
        <UButton color="neutral" variant="outline" class="fz-touch-target" @click="reload[section.kind]++">تلاش دوباره</UButton>
      </div>
      <p v-else-if="!section.list.rows.length" class="text-sm text-muted">{{ section.empty }}</p>
      <ul v-else-if="section.kind === 'Contact'" class="divide-y divide-default text-sm">
        <li v-for="row in sortedContacts" :key="row.name" class="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
          <div class="min-w-0 space-y-1">
            <p class="font-medium text-highlighted wrap-anywhere">
              <span>{{ row.full_name || row.name }}</span>
              <UBadge v-if="row.is_primary_contact" variant="subtle" class="ms-1">رابط اصلی</UBadge>
            </p>
            <p v-if="row.mobile_no" class="text-muted"><bdi dir="ltr">{{ displayPhone(row.mobile_no) }}</bdi></p>
            <p v-if="row.phone" class="text-muted">تلفن <bdi dir="ltr">{{ toPersianDigits(row.phone) }}</bdi></p>
            <p v-if="row.email_id" class="text-muted wrap-anywhere"><bdi dir="ltr">{{ row.email_id }}</bdi></p>
          </div>
          <UTooltip :text="`ویرایش تماس ${row.full_name || row.name}`">
            <UButton icon="i-lucide-pencil" :aria-label="`ویرایش تماس ${row.full_name || row.name}`" variant="ghost" color="neutral" class="fz-touch-target shrink-0 justify-center" :disabled="editor !== null" @click="openEditor('Contact', row.name)" />
          </UTooltip>
        </li>
      </ul>
      <ul v-else class="divide-y divide-default text-sm">
        <li v-for="row in sortedAddresses" :key="row.name" class="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
          <div class="min-w-0 space-y-1">
            <p class="font-medium text-highlighted">
              {{ addressLabel(row.address_type) }}
              <UBadge v-if="row.disabled" color="neutral" variant="subtle">غیرفعال</UBadge>
              <UBadge v-else-if="row.is_primary_address" variant="subtle">نشانی اصلی</UBadge>
            </p>
            <p class="wrap-anywhere">{{ [row.address_line1, row.address_line2].filter(Boolean).join('، ') }}</p>
            <p class="text-muted wrap-anywhere">{{ [countryLabel(row.country), row.state, row.city].filter(Boolean).join('، ') }}</p>
            <p v-if="row.pincode" class="text-muted">کدپستی <bdi dir="ltr">{{ toPersianDigits(row.pincode) }}</bdi></p>
          </div>
          <UTooltip :text="`ویرایش نشانی ${row.address_line1}`">
            <UButton icon="i-lucide-pencil" :aria-label="`ویرایش نشانی ${row.address_line1}`" variant="ghost" color="neutral" class="fz-touch-target shrink-0 justify-center" :disabled="editor !== null" @click="openEditor('Address', row.name)" />
          </UTooltip>
        </li>
      </ul>
      <nav v-if="!section.list.loading && !section.list.error && (section.list.page > 1 || section.list.hasNext)"
        :aria-label="`صفحه‌بندی ${section.title}`" class="mt-auto flex items-center gap-2 pt-2">
        <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-right" aria-label="صفحهٔ قبل" :disabled="section.list.page === 1" @click="section.list.page--" />
        <span class="fz-page" aria-current="page">{{ toPersianDigits(section.list.page) }}</span>
        <UButton class="fz-touch-target justify-center" color="neutral" variant="outline" icon="i-lucide-chevron-left" aria-label="صفحهٔ بعد" :disabled="!section.list.hasNext" @click="section.list.page++" />
      </nav>
    </FzRecordSection>

    <FzRecordModal v-slot="{ cancel }" v-model:open="editorOpen" :dirty="dirty" :saving="saving"
      :title="editor === 'Contact' ? 'فرم اطلاعات تماس' : 'فرم نشانی'"
      description="اطلاعات مرتبط با این پرونده را ثبت یا ویرایش کنید.">
      <div v-if="!formIsReady" class="fz-form-fields">
        <p v-if="loadingEditor" role="status" class="text-sm text-muted">در حال بارگیری فرم…</p>
        <UAlert v-else-if="errorMessage" role="alert" title="خطا در اطلاعات مرتبط" :description="errorMessage" color="error" variant="subtle" />
      </div>
      <UForm v-else-if="editor === 'Contact'" :state="contact" :validate="validateContact" class="fz-record-form" @submit="submit('Contact')" @error="focusFormError">
        <div class="fz-form-fields">
          <fieldset :disabled="saving" class="grid min-w-0 gap-3 sm:grid-cols-2">
            <UFormField label="نام" name="first_name"><UInput v-model="contact.first_name" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UFormField label="نام خانوادگی" name="last_name"><UInput v-model="contact.last_name" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UFormField label="موبایل ایران" name="mobile_no"><UInput v-model="contact.mobile_no" type="tel" dir="ltr" maxlength="30" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UFormField label="تلفن ثابت" name="phone"><UInput v-model="contact.phone" type="tel" dir="ltr" maxlength="30" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UFormField label="ایمیل" name="email_id" class="sm:col-span-2"><UInput v-model="contact.email_id" inputmode="email" dir="ltr" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UCheckbox v-model="contact.is_primary_contact" label="شخص رابط اصلی" name="is_primary_contact" class="min-h-11 items-center sm:col-span-2" />
          </fieldset>
        </div>
        <FzFormActions submit-label="ذخیرهٔ تماس" :saving="saving" :error="errorMessage"
          error-title="خطا در اطلاعات مرتبط" :uncertain="uncertainCreate ? 'نتیجهٔ ثبت نامشخص است. پس از بستن فرم، فهرست تماس‌ها را بازبینی کنید.' : ''"
          @cancel="cancel" />
      </UForm>
      <UForm v-else-if="editor === 'Address'" :state="address" :validate="validateAddress" class="fz-record-form" @submit="submit('Address')" @error="focusFormError">
        <div class="fz-form-fields">
          <fieldset :disabled="saving" class="grid min-w-0 gap-3 sm:grid-cols-2">
            <FzAddressLocation v-model:country="address.country" v-model:province="address.state" v-model:city="address.city" :countries="countries" />
            <UFormField label="نوع نشانی" name="address_type" required><USelect v-model="address.address_type" :items="addressTypes" class="min-h-11 w-full" :ui="{ content: 'z-60' }" /></UFormField>
            <UFormField label="نشانی" name="address_line1" required class="sm:col-span-2"><UInput v-model="address.address_line1" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UFormField label="کدپستی" name="pincode" class="sm:max-w-64"><UInput v-model="address.pincode" :inputmode="address.country === 'Iran' ? 'numeric' : 'text'" dir="ltr" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" /></UFormField>
            <UCheckbox v-model="address.is_primary_address" label="نشانی اصلی" name="is_primary_address" class="min-h-11 items-center sm:col-span-2" />
          </fieldset>
        </div>
        <FzFormActions submit-label="ذخیرهٔ نشانی" :saving="saving" :error="errorMessage"
          error-title="خطا در اطلاعات مرتبط" :uncertain="uncertainCreate ? 'نتیجهٔ ثبت نامشخص است. پس از بستن فرم، فهرست نشانی‌ها را بازبینی کنید.' : ''"
          @cancel="cancel" />
      </UForm>
    </FzRecordModal>
  </div>
</template>
