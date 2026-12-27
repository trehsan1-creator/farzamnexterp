<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormError } from '@nuxt/ui'
import { focusFormError } from '../../composables/focusFormError'
import { useCollapseMotion } from '../../composables/useCollapseMotion'
import { useUnsavedForm } from '../../composables/useUnsavedForm'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzFormActions from '../farzam/FzFormActions.vue'
import {
  contractError,
  contractFormErrors,
  contractFormFromRecord,
  contractPartyTypeLabel,
  emptyContractForm,
  formatLinkedDocumentAmount,
  listLinkedContractDocuments,
  loadContractFormOptions,
  saveContract,
  uploadPrivateContractAttachment,
  validateContractFile,
  type ContractFormOptions,
  type ContractFormState,
  type ContractRecord,
  type LinkedContractDocument
} from '../../services/contractService'
import { todayIso } from '../../services/itemService'
import { toPersianDigits } from '../../utils/localization'

const props = defineProps<{ contract?: ContractRecord | null }>()
const emit = defineEmits<{
  saved: [record: ContractRecord, attachmentWarning: string]
  cancel: []
  busy: [value: boolean]
  dirty: [value: boolean]
}>()

const form = reactive<ContractFormState>(emptyContractForm())
const options = ref<ContractFormOptions>({ parties: [], templates: [], warnings: [] })
const optionsLoading = ref(true)
const optionsError = ref('')
const saving = ref(false)
const saveError = ref('')
const showOptional = ref(false)
const selectedFile = ref<File | null>(null)
const fileInput = ref<HTMLInputElement>()
const linkedDocuments = ref<LinkedContractDocument[]>([])
const linkedLoading = ref(false)
let formInitialization = false
let optionsRequest = 0
let linkedRequest = 0

const { dirty, markClean } = useUnsavedForm(() => ({ ...form, attachment: selectedFile.value?.name }), () => true, () => saving.value)
watch(dirty, value => emit('dirty', value), { flush: 'sync' })
watch(saving, value => emit('busy', value), { flush: 'sync' })
const { onEnter: onCollapseEnter, onLeave: onCollapseLeave, onCancel: onCollapseCancel } = useCollapseMotion()

const partyOptions = computed(() => {
  const rows = options.value.parties.filter(party => party.type === form.partyType)
    .map(party => ({ value: party.name, label: party.label }))
  if (form.partyName && !rows.some(row => row.value === form.partyName)) {
    rows.unshift({ value: form.partyName, label: props.contract?.party_full_name || form.partyName })
  }
  return rows
})
const templateOptions = computed(() => [
  { value: 'none', label: 'بدون الگو' },
  ...options.value.templates.map(template => ({ value: template.name, label: template.title || template.name }))
])
const templateSelection = computed({
  get: () => form.template || 'none',
  set: (value: string) => { form.template = value === 'none' ? '' : value }
})
const documentTypeOptions = computed(() => [
  { value: 'none', label: 'بدون سند مرتبط' },
  { value: form.partyType === 'Customer' ? 'Sales Invoice' : 'Purchase Invoice', label: form.partyType === 'Customer' ? 'فاکتور فروش' : 'فاکتور خرید' }
])
const documentTypeSelection = computed({
  get: () => form.documentType || 'none',
  set: (value: string) => {
    form.documentType = value === 'none' ? '' : value as ContractFormState['documentType']
    form.documentName = ''
  }
})
const linkedDocumentOptions = computed(() => [
  { value: 'none', label: form.documentType ? 'انتخاب فاکتور' : 'ابتدا نوع سند را انتخاب کنید' },
  ...(form.documentName && !linkedDocuments.value.some(document => document.name === form.documentName)
    ? [{ value: form.documentName, label: toPersianDigits(form.documentName) }]
    : []),
  ...linkedDocuments.value.map(document => ({
    value: document.name,
    label: `${toPersianDigits(document.name)} · ${formatLinkedDocumentAmount(document)}`
  }))
])
const documentNameSelection = computed({
  get: () => form.documentName || 'none',
  set: (value: string) => { form.documentName = value === 'none' ? '' : value }
})
const noParties = computed(() => !optionsLoading.value && !partyOptions.value.length)

function resetForm() {
  formInitialization = true
  Object.assign(form, props.contract ? contractFormFromRecord(props.contract) : { ...emptyContractForm(), startDate: todayIso() })
  selectedFile.value = null
  if (fileInput.value) fileInput.value.value = ''
  saveError.value = ''
  showOptional.value = Boolean(props.contract?.contract_template || props.contract?.document_name || props.contract?.is_signed)
  markClean()
  formInitialization = false
}

watch(() => props.contract, resetForm, { immediate: true })
watch(() => form.partyType, () => {
  if (formInitialization) return
  form.partyName = ''
  form.documentType = ''
  form.documentName = ''
}, { flush: 'sync' })

watch([() => form.partyType, () => form.partyName, () => form.documentType], async ([, partyName, documentType], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  const request = ++linkedRequest
  linkedDocuments.value = []
  if (!partyName || !documentType) { linkedLoading.value = false; return }
  linkedLoading.value = true
  try {
    const rows = await listLinkedContractDocuments(documentType, partyName)
    if (current && request === linkedRequest) linkedDocuments.value = rows
  } catch {
    if (current && request === linkedRequest) linkedDocuments.value = []
  } finally {
    if (current && request === linkedRequest) linkedLoading.value = false
  }
}, { immediate: true })

async function loadOptions() {
  const request = ++optionsRequest
  optionsLoading.value = true
  optionsError.value = ''
  try {
    const result = await loadContractFormOptions()
    if (request === optionsRequest) options.value = result
  } catch (error) {
    if (request === optionsRequest) optionsError.value = contractError(error, 'اطلاعات فرم قرارداد بارگیری نشد.')
  } finally {
    if (request === optionsRequest) optionsLoading.value = false
  }
}
void loadOptions()

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  const error = file ? validateContractFile(file) : null
  if (error) {
    selectedFile.value = null
    input.value = ''
    saveError.value = error
    return
  }
  selectedFile.value = file
  saveError.value = ''
}

function validate(state: ContractFormState): FormError[] {
  return contractFormErrors(state)
}

async function submit() {
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    const record = await saveContract(form, props.contract ?? undefined)
    let attachmentWarning = ''
    if (selectedFile.value) {
      try {
        await uploadPrivateContractAttachment(record.name, selectedFile.value)
      } catch (error) {
        attachmentWarning = contractError(error, 'قرارداد ذخیره شد اما بارگذاری پیوست انجام نشد؛ از پروندهٔ قرارداد دوباره تلاش کنید.')
      }
    }
    markClean()
    emit('saved', record, attachmentWarning)
  } catch (error) {
    saveError.value = contractError(error, 'ذخیرهٔ قرارداد انجام نشد.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UForm :state="form" :validate="validate" class="fz-record-form space-y-4" :aria-busy="saving" @submit="submit" @error="focusFormError">
    <div class="fz-form-fields space-y-4">
      <UAlert v-if="optionsError" role="alert" title="خطا در بارگیری اطلاعات فرم" :description="optionsError" color="error" variant="subtle" />
      <UAlert v-for="warning in options.warnings" :key="warning" :title="warning" color="warning" variant="subtle" />
      <fieldset :disabled="saving" class="fz-form-section">
        <legend class="fz-form-legend">مشخصات قرارداد</legend>
        <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2">
          <UFormField label="عنوان قرارداد" name="title" required class="sm:col-span-2">
            <UInput v-model="form.title" maxlength="180" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField v-if="contract" label="شماره قرارداد">
            <p class="flex min-h-11 items-center rounded-fz-control border border-default bg-muted px-3 text-sm"><bdi dir="ltr">{{ toPersianDigits(contract.name) }}</bdi></p>
          </UFormField>
          <UFormField label="نوع طرف قرارداد" name="partyType" required>
            <USelect v-model="form.partyType" :items="[
              { value: 'Customer', label: 'مشتری' }, { value: 'Supplier', label: 'تأمین‌کننده' }
            ]" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
          </UFormField>
          <UFormField :label="contractPartyTypeLabel(form.partyType)" name="partyName" required :help="noParties ? `ابتدا ${contractPartyTypeLabel(form.partyType)} را در ماژول مربوط ثبت کنید.` : undefined">
            <USelect :model-value="form.partyName" :items="partyOptions" :loading="optionsLoading" :disabled="!partyOptions.length" placeholder="انتخاب طرف قرارداد"
              @update:model-value="form.partyName = $event; form.documentName = ''"
              class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
          </UFormField>
          <UFormField label="تاریخ شروع" name="startDate" required>
            <FzDateInput v-model="form.startDate" />
          </UFormField>
          <UFormField label="تاریخ پایان (اختیاری)" name="endDate" help="برای قرارداد بدون تاریخ پایان، این فیلد را خالی بگذارید.">
            <FzDateInput v-model="form.endDate" :reference-date="form.startDate" reference-label="شروع قرارداد" />
          </UFormField>
        </div>
      </fieldset>

      <UButton type="button" color="neutral" variant="ghost" class="fz-touch-target"
        :aria-expanded="showOptional" aria-controls="contract-optional-fields"
        :icon="showOptional ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        @click="showOptional = !showOptional">اطلاعات تکمیلی</UButton>
      <Transition :css="false" @enter="onCollapseEnter" @leave="onCollapseLeave" @enter-cancelled="onCollapseCancel" @leave-cancelled="onCollapseCancel">
        <fieldset v-if="showOptional" id="contract-optional-fields" :disabled="saving" class="fz-form-section">
          <legend class="fz-form-legend">الگو، شرایط و سند مرتبط</legend>
          <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2">
            <UFormField label="نوع یا الگوی قرارداد" name="template" help="فقط الگوهای واقعی ثبت‌شده در ERPNext نمایش داده می‌شوند.">
              <USelect v-model="templateSelection" :items="templateOptions" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
            </UFormField>
            <UFormField label="نوع سند مالی مرتبط" name="documentType">
              <USelect v-model="documentTypeSelection" :items="documentTypeOptions" class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
            </UFormField>
            <UFormField v-if="form.documentType" label="فاکتور مرتبط" name="documentName" class="sm:col-span-2"
              help="فقط فاکتورهای همین طرف قرارداد پیشنهاد می‌شوند؛ مبلغ از خود فاکتور خوانده می‌شود.">
              <USelect v-model="documentNameSelection" :items="linkedDocumentOptions" :loading="linkedLoading"
                class="min-h-11 w-full" :ui="{ content: 'z-60' }" />
            </UFormField>
            <UFormField label="شرایط پرداخت (اختیاری)" name="paymentTerms" class="sm:col-span-2">
              <UTextarea v-model="form.paymentTerms" :rows="2" maxlength="1500" class="w-full" />
            </UFormField>
            <UCheckbox v-model="form.isSigned" name="isSigned" label="قرارداد امضا شده است"
              description="پس از ثبت نهایی، وضعیت قرارداد بر اساس امضا و تاریخ‌ها مشخص می‌شود." class="min-h-11 items-center sm:col-span-2" />
          </div>
        </fieldset>
      </Transition>

      <fieldset :disabled="saving" class="fz-form-section">
        <legend class="fz-form-legend">شرح و مستندات</legend>
        <div class="grid min-w-0 gap-3">
          <UFormField label="موضوع و توضیحات قرارداد" name="details">
            <UTextarea v-model="form.details" :rows="4" maxlength="6000" class="w-full" />
          </UFormField>
          <UFormField label="فایل قرارداد یا پیوست (خصوصی — حداکثر ۱۰ مگابایت)" name="attachment"
            help="پی‌دی‌اف، تصویر، ورد یا اکسل. فایل پس از ذخیرهٔ قرارداد بارگذاری می‌شود.">
            <input ref="fileInput" type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
              data-testid="contract-form-file" @change="onFileChange">
            <div class="flex flex-wrap items-center gap-2">
              <UButton type="button" class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-paperclip" @click="fileInput?.click()">انتخاب فایل</UButton>
              <span v-if="selectedFile" class="text-sm text-muted wrap-anywhere"><bdi>{{ selectedFile.name }}</bdi></span>
            </div>
          </UFormField>
        </div>
      </fieldset>
    </div>
    <FzFormActions :submit-label="contract ? 'ذخیرهٔ تغییرات' : 'ثبت قرارداد'" :saving="saving"
      :error="saveError" error-title="خطا در ذخیرهٔ قرارداد" @cancel="emit('cancel')" />
  </UForm>
</template>
