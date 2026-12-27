<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import FzBankLogo from '../farzam/FzBankLogo.vue'
import {
  hrError,
  saveEmployee,
  validateEmployeeDraft,
  type EmployeeRecord,
  type EmployeeStatus,
  type HrContext,
  type InsuranceStatus
} from '../../services/hrService'
import { todayIso } from '../../services/itemService'

const props = defineProps<{
  context: HrContext
  editing?: EmployeeRecord | null
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [emp: EmployeeRecord] }>()

const form = ref({
  first_name: '',
  last_name: '',
  farzam_national_id: '',
  date_of_birth: '',
  cell_number: '',
  company_email: '',
  current_address: '',
  date_of_joining: todayIso(),
  status: 'Active' as EmployeeStatus,
  department: 'none',
  designation: 'none',
  employment_type: 'none',
  contract_end_date: '',
  bank_name: '',
  bank_ac_no: '',
  iban: '',
  farzam_insurance_no: '',
  farzam_insurance_status: 'none'
})

const saving = ref(false)
const errorText = ref('')

const statusItems = [
  { value: 'Active', label: 'فعال' },
  { value: 'Inactive', label: 'غیرفعال' },
  { value: 'Suspended', label: 'معلق' },
  { value: 'Left', label: 'پایان همکاری' }
]

const insuranceStatusItems = [
  { value: 'none', label: 'نامشخص' },
  { value: 'بیمه‌شده', label: 'بیمه‌شده' },
  { value: 'در حال بررسی', label: 'در حال بررسی' },
  { value: 'معاف', label: 'معاف' },
  { value: 'بدون بیمه', label: 'بدون بیمه' }
]

import { translateDepartmentName, translateEmploymentTypeName } from '../../utils/hrLabels'

const departmentItems = computed(() => [
  { value: 'none', label: 'بدون واحد' },
  ...props.context.departments.filter(d => !d.is_group).map(d => ({ value: d.name, label: translateDepartmentName(d.department_name) }))
])

const designationItems = computed(() => [
  { value: 'none', label: 'بدون سمت' },
  ...props.context.designations.map(d => ({ value: d.name, label: d.name }))
])

const employmentTypeItems = computed(() => [
  { value: 'none', label: 'انتخاب نشده' },
  ...props.context.employmentTypes.map(t => ({ value: t.name, label: translateEmploymentTypeName(t.name) }))
])

watch(open, (isOpen) => {
  if (!isOpen) return
  errorText.value = ''
  const e = props.editing
  form.value = {
    first_name: e?.first_name ?? '',
    last_name: e?.last_name ?? '',
    farzam_national_id: e?.farzam_national_id ?? '',
    date_of_birth: e?.date_of_birth ?? '',
    cell_number: e?.cell_number ?? '',
    company_email: e?.company_email ?? '',
    current_address: e?.current_address ?? '',
    date_of_joining: e?.date_of_joining ?? todayIso(),
    status: (e?.status ?? 'Active') as EmployeeStatus,
    department: e?.department || 'none',
    designation: e?.designation || 'none',
    employment_type: e?.employment_type || 'none',
    contract_end_date: e?.contract_end_date ?? '',
    bank_name: e?.bank_name ?? '',
    bank_ac_no: e?.bank_ac_no ?? '',
    iban: e?.iban ?? '',
    farzam_insurance_no: e?.farzam_insurance_no ?? '',
    farzam_insurance_status: e?.farzam_insurance_status || 'none'
  }
})

async function handleSave() {
  if (saving.value) return
  errorText.value = ''
  const issues = validateEmployeeDraft(form.value)
  if (issues.length) {
    errorText.value = issues.join(' ')
    return
  }
  saving.value = true
  try {
    const saved = await saveEmployee({
      ...form.value,
      company: props.context.company,
      department: form.value.department === 'none' ? null : form.value.department,
      designation: form.value.designation === 'none' ? null : form.value.designation,
      employment_type: form.value.employment_type === 'none' ? null : form.value.employment_type,
      farzam_insurance_status: (form.value.farzam_insurance_status === 'none' ? '' : form.value.farzam_insurance_status) as InsuranceStatus
    }, props.editing?.name)
    open.value = false
    emit('saved', saved)
  } catch (error) {
    errorText.value = hrError(error, 'ذخیره اطلاعات کارمند انجام نشد.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="editing ? `ویرایش کارمند: ${editing.employee_name}` : 'ثبت کارمند جدید'"
    description="صفر ابتدایی کد ملی، شماره حساب، شبا و شماره بیمه به‌صورت رشته حفظ می‌شود."
    :ui="{ content: 'sm:max-w-2xl' }"
    data-testid="employee-modal"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />

        <fieldset class="fz-form-section">
          <legend class="fz-form-legend">اطلاعات فردی</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="نام" required>
              <UInput v-model="form.first_name" maxlength="80" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="نام خانوادگی">
              <UInput v-model="form.last_name" maxlength="80" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="کد ملی (اختیاری)">
              <UInput v-model="form.farzam_national_id" dir="ltr" inputmode="numeric" maxlength="10" placeholder="0012345678" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="تاریخ تولد (اختیاری)">
              <FzDateInput v-model="form.date_of_birth" />
            </UFormField>
            <UFormField label="شماره تماس (اختیاری)">
              <UInput v-model="form.cell_number" dir="ltr" inputmode="tel" maxlength="20" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="ایمیل سازمانی (اختیاری)">
              <UInput v-model="form.company_email" dir="ltr" type="email" maxlength="120" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="نشانی (اختیاری)" class="sm:col-span-2">
              <UTextarea v-model="form.current_address" :rows="2" maxlength="300" class="w-full" />
            </UFormField>
          </div>
        </fieldset>

        <fieldset class="fz-form-section">
          <legend class="fz-form-legend">اطلاعات شغلی و همکاری</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="تاریخ شروع همکاری" required>
              <FzDateInput v-model="form.date_of_joining" />
            </UFormField>
            <UFormField label="وضعیت همکاری">
              <USelect v-model="form.status" :items="statusItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
            </UFormField>
            <UFormField label="واحد سازمانی">
              <USelectMenu v-model="form.department" :items="departmentItems" value-key="value" label-key="label" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
            </UFormField>
            <UFormField label="سمت">
              <USelectMenu v-model="form.designation" :items="designationItems" value-key="value" label-key="label" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
            </UFormField>
            <UFormField label="نوع همکاری">
              <USelect v-model="form.employment_type" :items="employmentTypeItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
            </UFormField>
            <UFormField label="تاریخ پایان قرارداد (اختیاری)">
              <FzDateInput v-model="form.contract_end_date" />
            </UFormField>
          </div>
        </fieldset>

        <fieldset class="fz-form-section">
          <legend class="fz-form-legend">اطلاعات بانکی و بیمه</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="نام بانک (اختیاری)">
              <div class="flex items-center gap-2">
                <FzBankLogo :bank-name="form.bank_name" size="sm" />
                <UInput v-model="form.bank_name" placeholder="مثلاً بانک ملت" maxlength="80" class="flex-1" :ui="{ base: 'min-h-11' }" />
              </div>
            </UFormField>
            <UFormField label="شماره حساب (اختیاری)">
              <UInput v-model="form.bank_ac_no" dir="ltr" maxlength="40" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="شماره شبا (اختیاری)" class="sm:col-span-2">
              <UInput v-model="form.iban" dir="ltr" maxlength="32" placeholder="IR..." class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="شماره بیمه (اختیاری)">
              <UInput v-model="form.farzam_insurance_no" dir="ltr" maxlength="30" class="w-full" :ui="{ base: 'min-h-11' }" />
            </UFormField>
            <UFormField label="وضعیت بیمه">
              <USelect v-model="form.farzam_insurance_status" :items="insuranceStatusItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
            </UFormField>
          </div>
        </fieldset>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="saving" @click="open = false">انصراف</UButton>
        <UButton color="primary" class="fz-touch-target" :loading="saving" data-testid="employee-save-btn" @click="handleSave">
          {{ editing ? 'ذخیره تغییرات' : 'ثبت کارمند' }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
