<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import FzDateInput from '../farzam/FzDateInput.vue'
import {
  createLeaveApplication,
  hrError,
  validateLeaveDraft,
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
const leaveType = ref('')
const fromDate = ref(todayIso())
const toDate = ref(todayIso())
const description = ref('')
const saving = ref(false)
const errorText = ref('')

import { translateLeaveTypeName } from '../../utils/hrLabels'

const employeeItems = computed(() =>
  props.employees.map(e => ({ value: e.name, label: `${e.employee_name} (${e.name})` }))
)
const leaveTypeItems = computed(() =>
  props.context.leaveTypes.map(lt => {
    const label = translateLeaveTypeName(lt.name)
    return { value: lt.name, label: lt.is_lwp && !label.includes('بدون حقوق') ? `${label} (بدون حقوق)` : label }
  })
)

watch(open, (isOpen) => {
  if (!isOpen) return
  employee.value = props.defaultEmployee || props.employees[0]?.name || ''
  leaveType.value = props.context.leaveTypes[0]?.name || ''
  fromDate.value = todayIso()
  toDate.value = todayIso()
  description.value = ''
  errorText.value = ''
})

async function handleSave() {
  if (saving.value) return
  errorText.value = ''
  const issues = validateLeaveDraft({
    employee: employee.value,
    leave_type: leaveType.value,
    from_date: fromDate.value,
    to_date: toDate.value
  })
  if (issues.length) {
    errorText.value = issues.join(' ')
    return
  }
  saving.value = true
  try {
    const created = await createLeaveApplication({
      employee: employee.value,
      company: props.context.company,
      leave_type: leaveType.value,
      from_date: fromDate.value,
      to_date: toDate.value,
      description: description.value
    })
    open.value = false
    emit('saved', created.name)
  } catch (error) {
    errorText.value = hrError(error, 'ثبت مرخصی انجام نشد.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal v-model:open="open" title="ثبت درخواست مرخصی" :ui="{ content: 'sm:max-w-lg' }" data-testid="leave-modal">
    <template #body>
      <div class="space-y-3.5">
        <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />
        <UFormField label="کارمند" required>
          <USelectMenu v-model="employee" :items="employeeItems" value-key="value" label-key="label" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
        </UFormField>
        <UFormField label="نوع مرخصی" required>
          <USelect v-model="leaveType" :items="leaveTypeItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
        </UFormField>
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="از تاریخ" required><FzDateInput v-model="fromDate" /></UFormField>
          <UFormField label="تا تاریخ" required><FzDateInput v-model="toDate" /></UFormField>
        </div>
        <UFormField label="توضیحات (اختیاری)">
          <UTextarea v-model="description" :rows="2" maxlength="300" class="w-full" />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" @click="open = false">انصراف</UButton>
        <UButton color="primary" :loading="saving" @click="handleSave">ثبت مرخصی</UButton>
      </div>
    </template>
  </UModal>
</template>
