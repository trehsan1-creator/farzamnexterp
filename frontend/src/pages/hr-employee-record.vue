<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzInfoItem from '../components/farzam/FzInfoItem.vue'
import FzRecordHeader from '../components/farzam/FzRecordHeader.vue'
import FzRecordSection from '../components/farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../components/farzam/FzRecordSkeleton.vue'
import FzEmployeeModal from '../components/hr/FzEmployeeModal.vue'
import FzAdvanceModal from '../components/hr/FzAdvanceModal.vue'
import FzLeaveModal from '../components/hr/FzLeaveModal.vue'
import FzPayslipPreviewModal from '../components/hr/FzPayslipPreviewModal.vue'
import { translateDepartmentName, translateEmploymentTypeName, translateLeaveTypeName } from '../utils/hrLabels'
import {
  advanceStatusLabel,
  employeeStatusColor,
  employeeStatusLabel,
  formatHrAmount,
  formatJalaliDate,
  getEmployee,
  getHrContext,
  hrError,
  leaveStatusLabel,
  listEmployeeAdvances,
  listEmployeeAssignments,
  listHrAttachments,
  listLeaveApplications,
  listSalarySlips,
  salarySlipDocStatusColor,
  salarySlipDocStatusLabel,
  salarySlipPaymentStatusColor,
  salarySlipPaymentStatusLabel,
  toPersianDigits,
  uploadPrivateHrFile,
  type EmployeeAdvanceRecord,
  type EmployeeRecord,
  type HrAttachment,
  type HrContext,
  type LeaveApplicationRecord,
  type SalaryAssignmentRecord,
  type SalarySlipRecord
} from '../services/hrService'

const route = useRoute()
const employeeId = computed(() => decodeURIComponent(String(route.params.id ?? '')))

const context = ref<HrContext | null>(null)
const employee = ref<EmployeeRecord | null>(null)
const assignments = ref<SalaryAssignmentRecord[]>([])
const slips = ref<SalarySlipRecord[]>([])
const advances = ref<EmployeeAdvanceRecord[]>([])
const leaves = ref<LeaveApplicationRecord[]>([])
const attachments = ref<HrAttachment[]>([])

const loading = ref(true)
const loadError = ref('')
const uploadError = ref('')

const editOpen = ref(false)
const advanceOpen = ref(false)
const leaveOpen = ref(false)
const previewOpen = ref(false)
const previewSlipName = ref('')

async function load() {
  if (!employeeId.value) return
  loading.value = true
  loadError.value = ''
  try {
    const [ctx, emp, asg, sl, adv, lv, att] = await Promise.all([
      getHrContext(),
      getEmployee(employeeId.value),
      listEmployeeAssignments(employeeId.value),
      listSalarySlips({ employee: employeeId.value }),
      listEmployeeAdvances({ employee: employeeId.value }),
      listLeaveApplications({ employee: employeeId.value }),
      listHrAttachments('Employee', employeeId.value)
    ])
    context.value = ctx
    employee.value = emp
    assignments.value = asg
    slips.value = sl
    advances.value = adv
    leaves.value = lv
    attachments.value = att
  } catch (error) {
    loadError.value = hrError(error, 'بارگیری پروفایل کارمند انجام نشد.')
  } finally {
    loading.value = false
  }
}

watch(employeeId, load, { immediate: true })

async function onUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !employee.value) return
  uploadError.value = ''
  try {
    await uploadPrivateHrFile('Employee', employee.value.name, file)
    attachments.value = await listHrAttachments('Employee', employee.value.name)
  } catch (error) {
    uploadError.value = hrError(error, 'بارگذاری مدرک خصوصی انجام نشد.')
  } finally {
    input.value = ''
  }
}

function openSlip(name: string) {
  previewSlipName.value = name
  previewOpen.value = true
}
</script>

<template>
  <section class="min-w-0 space-y-4" data-testid="hr-employee-record">
    <FzRecordSkeleton v-if="loading" label="در حال بارگیری پروفایل کارمند…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" color="error" variant="subtle" :description="loadError" />
      <UButton :to="{ name: 'hr', query: { tab: 'employees' } }" color="neutral" variant="outline">بازگشت به پرسنل</UButton>
    </div>

    <template v-else-if="context && employee">
      <FzRecordHeader :title="employee.employee_name">
        <template #badges>
          <UBadge :color="employeeStatusColor(employee.status)" variant="subtle">{{ employeeStatusLabel(employee.status) }}</UBadge>
        </template>
        <template #subtitle>
          <span dir="ltr">{{ employee.name }}</span>
          <span v-if="employee.designation"> · {{ employee.designation }}</span>
          <span v-if="employee.department"> · {{ employee.department }}</span>
        </template>
        <template #actions>
          <div class="flex flex-wrap items-center gap-2">
            <UButton v-if="context.permissions.canWriteEmployee" icon="i-lucide-pencil" color="neutral" variant="outline" class="fz-touch-target" @click="editOpen = true">ویرایش</UButton>
            <UButton v-if="context.permissions.canCreateAdvance" icon="i-lucide-wallet" color="neutral" variant="outline" class="fz-touch-target" @click="advanceOpen = true">ثبت مساعده</UButton>
            <UButton v-if="context.permissions.canCreateLeave" icon="i-lucide-calendar-plus" color="neutral" variant="outline" class="fz-touch-target" @click="leaveOpen = true">ثبت مرخصی</UButton>
            <UButton :to="{ name: 'hr', query: { tab: 'employees' } }" icon="i-lucide-chevron-right" color="neutral" variant="ghost">بازگشت</UButton>
          </div>
        </template>
      </FzRecordHeader>

      <div class="grid gap-3 lg:grid-cols-2">
        <FzRecordSection title="اطلاعات فردی" icon="i-lucide-user">
          <dl class="grid grid-cols-2 gap-3">
            <FzInfoItem label="نام و نام خانوادگی">{{ employee.employee_name }}</FzInfoItem>
            <FzInfoItem label="کد ملی"><bdi dir="ltr">{{ employee.farzam_national_id || '—' }}</bdi></FzInfoItem>
            <FzInfoItem label="تاریخ تولد">{{ employee.date_of_birth ? formatJalaliDate(employee.date_of_birth) : '—' }}</FzInfoItem>
            <FzInfoItem label="شماره تماس"><bdi dir="ltr">{{ employee.cell_number || '—' }}</bdi></FzInfoItem>
            <FzInfoItem v-if="employee.current_address" label="نشانی" class="col-span-full">{{ employee.current_address }}</FzInfoItem>
          </dl>
        </FzRecordSection>

        <FzRecordSection title="اطلاعات شغلی و استخدامی" icon="i-lucide-briefcase">
          <dl class="grid grid-cols-2 gap-3">
            <FzInfoItem label="کد پرسنلی"><bdi dir="ltr">{{ employee.name }}</bdi></FzInfoItem>
            <FzInfoItem label="تاریخ شروع همکاری">{{ formatJalaliDate(employee.date_of_joining) }}</FzInfoItem>
            <FzInfoItem label="واحد سازمانی">{{ employee.department ? translateDepartmentName(employee.department) : '—' }}</FzInfoItem>
            <FzInfoItem label="سمت">{{ employee.designation || '—' }}</FzInfoItem>
            <FzInfoItem label="نوع همکاری">{{ employee.employment_type ? translateEmploymentTypeName(employee.employment_type) : '—' }}</FzInfoItem>
            <FzInfoItem label="پایان قرارداد">{{ employee.contract_end_date ? formatJalaliDate(employee.contract_end_date) : 'نامحدود / ثبت‌نشده' }}</FzInfoItem>
            <FzInfoItem v-if="assignments.length" label="ساختار حقوق فعال" class="col-span-full">
              {{ assignments[0]!.salary_structure }} — حقوق پایه: {{ formatHrAmount(assignments[0]!.base, context.currency) }}
            </FzInfoItem>
          </dl>
        </FzRecordSection>

        <FzRecordSection title="اطلاعات بانکی و بیمه" icon="i-lucide-landmark">
          <dl class="grid grid-cols-2 gap-3">
            <FzInfoItem label="بانک">
              <div class="flex items-center gap-1.5">
                <FzBankLogo v-if="employee.bank_name" :bank-name="employee.bank_name" size="xs" />
                <span>{{ employee.bank_name || '—' }}</span>
              </div>
            </FzInfoItem>
            <FzInfoItem label="شماره حساب"><bdi dir="ltr">{{ employee.bank_ac_no || '—' }}</bdi></FzInfoItem>
            <FzInfoItem label="شماره شبا" class="col-span-full"><bdi dir="ltr">{{ employee.iban || '—' }}</bdi></FzInfoItem>
            <FzInfoItem label="شماره بیمه"><bdi dir="ltr">{{ employee.farzam_insurance_no || '—' }}</bdi></FzInfoItem>
            <FzInfoItem label="وضعیت بیمه">{{ employee.farzam_insurance_status || 'نامشخص' }}</FzInfoItem>
          </dl>
        </FzRecordSection>

        <FzRecordSection title="قرارداد استخدام و مدارک خصوصی" icon="i-lucide-paperclip">
          <UAlert v-if="uploadError" color="error" variant="subtle" :description="uploadError" class="mb-2" />
          <ul v-if="attachments.length" class="mb-3 divide-y divide-default text-sm">
            <li v-for="att in attachments" :key="att.name" class="flex items-center justify-between gap-2 py-2">
              <a :href="att.file_url" target="_blank" rel="noopener noreferrer" class="truncate text-primary hover:underline">{{ att.file_name }}</a>
              <UBadge color="neutral" variant="subtle" size="xs">{{ att.is_private ? 'خصوصی' : 'عمومی' }}</UBadge>
            </li>
          </ul>
          <p v-else class="mb-3 text-xs text-muted">مدرک یا قرارداد استخدامی بارگذاری نشده است.</p>
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            class="block w-full text-xs text-muted file:me-3 file:rounded-fz-control file:border file:border-default file:bg-default file:px-3 file:py-2 file:text-xs"
            @change="onUpload"
          />
        </FzRecordSection>
      </div>

      <div class="grid gap-3 lg:grid-cols-2">
        <FzRecordSection title="فیش‌های حقوقی" icon="i-lucide-receipt">
          <div v-if="!slips.length" class="text-xs text-muted">فیش حقوقی ثبت نشده است.</div>
          <ul v-else class="divide-y divide-default text-sm">
            <li v-for="s in slips" :key="s.name" class="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p class="font-medium">{{ formatJalaliDate(s.start_date) }} تا {{ formatJalaliDate(s.end_date) }}</p>
                <div class="mt-0.5 flex gap-1.5">
                  <UBadge :color="salarySlipDocStatusColor(s.docstatus)" variant="subtle" size="xs">{{ salarySlipDocStatusLabel(s.docstatus) }}</UBadge>
                  <UBadge :color="salarySlipPaymentStatusColor(s)" variant="subtle" size="xs">{{ salarySlipPaymentStatusLabel(s) }}</UBadge>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <strong class="tabular-nums text-success">{{ formatHrAmount(s.net_pay, s.currency) }}</strong>
                <UButton icon="i-lucide-file-down" color="neutral" variant="ghost" size="xs" @click="openSlip(s.name)" />
              </div>
            </li>
          </ul>
        </FzRecordSection>

        <FzRecordSection title="مساعده‌ها و مرخصی‌ها" icon="i-lucide-wallet">
          <p class="mb-1 text-xs font-semibold text-muted">مساعده‌ها ({{ toPersianDigits(advances.length) }})</p>
          <ul v-if="advances.length" class="mb-3 divide-y divide-default text-xs">
            <li v-for="adv in advances" :key="adv.name" class="flex items-center justify-between py-1.5">
              <span>{{ formatJalaliDate(adv.posting_date) }} · {{ adv.purpose }}</span>
              <span class="font-semibold">{{ formatHrAmount(adv.advance_amount, adv.currency) }} ({{ advanceStatusLabel(adv) }})</span>
            </li>
          </ul>
          <p v-else class="mb-3 text-xs text-muted">مساعده‌ای ثبت نشده است.</p>

          <p class="mb-1 text-xs font-semibold text-muted">مرخصی‌ها ({{ toPersianDigits(leaves.length) }})</p>
          <ul v-if="leaves.length" class="divide-y divide-default text-xs">
            <li v-for="lv in leaves" :key="lv.name" class="flex items-center justify-between py-1.5">
              <span>{{ translateLeaveTypeName(lv.leave_type) }} · {{ formatJalaliDate(lv.from_date) }}</span>
              <UBadge color="neutral" variant="subtle" size="xs">{{ leaveStatusLabel(lv.status) }}</UBadge>
            </li>
          </ul>
          <p v-else class="text-xs text-muted">مرخصی ثبت نشده است.</p>
        </FzRecordSection>
      </div>

      <FzEmployeeModal v-model:open="editOpen" :context="context" :editing="employee" @saved="load" />
      <FzAdvanceModal v-model:open="advanceOpen" :context="context" :employees="[employee]" :default-employee="employee.name" @saved="load" />
      <FzLeaveModal v-model:open="leaveOpen" :context="context" :employees="[employee]" :default-employee="employee.name" @saved="load" />
      <FzPayslipPreviewModal v-model:open="previewOpen" :slip-name="previewSlipName" />
    </template>
  </section>
</template>
