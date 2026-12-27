<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzAmountInput from '../farzam/FzAmountInput.vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import {
  createEmployeeAdvance,
  hrError,
  validateAdvanceDraft,
  type EmployeeRecord,
  type HrContext
} from '../../services/hrService'
import { todayIso } from '../../services/itemService'

const props = defineProps<{
  context: HrContext
  employees: EmployeeRecord[]
  defaultEmployee?: string
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [name: string] }>()

const employee = ref('')
const postingDate = ref(todayIso())
const amountToman = ref('')
const purpose = ref('')
const repayFromSalary = ref(true)
const submitNow = ref(false)
const saving = ref(false)
const errorText = ref('')

const employeeItems = computed(() =>
  props.employees.map(e => ({ value: e.name, label: `${e.employee_name} (${e.name})` }))
)

watch(open, (isOpen) => {
  if (!isOpen) return
  employee.value = props.defaultEmployee || props.employees[0]?.name || ''
  postingDate.value = todayIso()
  amountToman.value = ''
  purpose.value = ''
  repayFromSalary.value = true
  submitNow.value = false
  errorText.value = ''
})

async function handleSave() {
  if (saving.value) return
  errorText.value = ''
  const issues = validateAdvanceDraft({
    employee: employee.value,
    amount_toman: amountToman.value,
    posting_date: postingDate.value,
    purpose: purpose.value
  })
  if (issues.length) {
    errorText.value = issues.join(' ')
    return
  }
  saving.value = true
  try {
    const created = await createEmployeeAdvance({
      employee: employee.value,
      company: props.context.company,
      currency: props.context.currency,
      posting_date: postingDate.value,
      purpose: purpose.value,
      amount_toman: amountToman.value,
      advance_account: props.context.employeeAdvanceAccount,
      repay_from_salary: repayFromSalary.value,
      submit: submitNow.value
    })
    open.value = false
    emit('saved', created.name)
  } catch (error) {
    errorText.value = hrError(error, 'ثبت مساعده انجام نشد.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="ثبت مساعده کارمند"
    description="مساعده در حساب دارایی (Employee Advances) ثبت می‌شود و هزینه حقوق محسوب نمی‌گردد."
    :ui="{ content: 'sm:max-w-lg' }"
    data-testid="advance-modal"
  >
    <template #body>
      <div class="space-y-3.5">
        <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />
        <UAlert
          v-if="!context.employeeAdvanceAccount"
          color="warning"
          variant="subtle"
          description="حساب مساعده کارکنان روی شرکت تنظیم نشده است."
        />
        <UFormField label="کارمند" required>
          <USelectMenu v-model="employee" :items="employeeItems" value-key="value" label-key="label" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
        </UFormField>
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="مبلغ مساعده (تومان)" required>
            <FzAmountInput v-model="amountToman" />
          </UFormField>
          <UFormField label="تاریخ" required>
            <FzDateInput v-model="postingDate" />
          </UFormField>
        </div>
        <UFormField label="شرح / دلیل" required>
          <UInput v-model="purpose" maxlength="200" placeholder="مثلاً مساعده دی ۱۴۰۵" class="w-full" :ui="{ base: 'min-h-11' }" />
        </UFormField>
        <USwitch v-model="repayFromSalary" label="کسر از حقوق در دوره تسویه" description="پرداخت و تسویه از مسیر خزانه‌داری انجام می‌شود." />
        <USwitch v-model="submitNow" label="ثبت نهایی فوری سند مساعده" />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" @click="open = false">انصراف</UButton>
        <UButton color="primary" :loading="saving" data-testid="advance-save-btn" @click="handleSave">ثبت مساعده</UButton>
      </div>
    </template>
  </UModal>
</template>
