<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzConfirmDialog from '../farzam/FzConfirmDialog.vue'
import FzInfoItem from '../farzam/FzInfoItem.vue'
import FzRecordHeader from '../farzam/FzRecordHeader.vue'
import FzRecordModal from '../farzam/FzRecordModal.vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../farzam/FzRecordSkeleton.vue'
import ContractForm from './ContractForm.vue'
import {
  cancelContract,
  contractDisplayStatus,
  contractError,
  contractPartyTypeLabel,
  contractStatusColor,
  contractStatusLabel,
  contractTitle,
  deleteContract,
  formatLinkedDocumentAmount,
  getContract,
  getLinkedContractDocument,
  hasContractPermission,
  isContractInvoice,
  linkedDocumentRoute,
  listContractAttachments,
  privateAttachmentUrl,
  remainingTimeText,
  splitContractTerms,
  submitContract,
  uploadPrivateContractAttachment,
  validateContractFile,
  type ContractAttachment,
  type ContractRecord,
  type LinkedContractDocument
} from '../../services/contractService'
import { todayIso } from '../../services/itemService'
import { formatJalaliDate, toPersianDigits } from '../../utils/localization'

const props = withDefaults(defineProps<{ contractId: string, startEdit?: boolean }>(), { startEdit: false })
const route = useRoute()
const router = useRouter()
const record = ref<ContractRecord>()
const loading = ref(true)
const loadError = ref('')
const refresh = ref(0)
const editing = ref(false)
const editBusy = ref(false)
const editDirty = ref(false)
const savedNotice = ref('')
const attachmentWarning = ref('')
const canEdit = ref(false)
const canSubmit = ref(false)
const canCancel = ref(false)
const canDelete = ref(false)
const canAttach = ref(false)
const submitOpen = ref(false)
const cancelOpen = ref(false)
const deleteOpen = ref(false)
const actionBusy = ref(false)
const actionError = ref('')
const attachments = ref<ContractAttachment[]>([])
const attachmentsLoading = ref(false)
const attachmentsError = ref('')
const linkedDocument = ref<LinkedContractDocument | null>(null)
const uploadFile = ref<File | null>(null)
const uploadInput = ref<HTMLInputElement>()
const uploadBusy = ref(false)
const uploadError = ref('')
const today = todayIso()

const title = computed(() => record.value ? contractTitle(record.value) : '')
const terms = computed(() => splitContractTerms(record.value?.contract_terms))
const displayStatus = computed(() => record.value ? contractDisplayStatus(record.value, today) : 'draft')
const linkedRoute = computed(() => record.value && linkedDocument.value ? linkedDocumentRoute(record.value) : undefined)
const referenceLabels: Record<string, string> = {
  'Sales Invoice': 'فاکتور فروش', 'Purchase Invoice': 'فاکتور خرید', Quotation: 'پیش‌فاکتور',
  Project: 'پروژه', 'Sales Order': 'سفارش فروش', 'Purchase Order': 'سفارش خرید'
}
const referenceLabel = computed(() => referenceLabels[record.value?.document_type ?? ''] ?? 'سند مرتبط')
const submitDescription = computed(() => record.value?.is_signed
  ? `قرارداد «${title.value}» ثبت نهایی می‌شود و ERPNext وضعیت آن را از امضا و تاریخ‌ها محاسبه می‌کند.`
  : `قرارداد «${title.value}» ثبت نهایی می‌شود و به‌دلیل تأیید نشدن امضا، وضعیت «امضانشده» خواهد داشت.`)
const menuItems = [[
  { label: 'حذف پیش‌نویس قرارداد', icon: 'i-lucide-trash', color: 'error' as const, onSelect: () => { actionError.value = ''; deleteOpen.value = true } }
]]

async function loadAttachments(name: string) {
  attachmentsLoading.value = true
  attachmentsError.value = ''
  try {
    attachments.value = await listContractAttachments(name)
  } catch (error) {
    attachments.value = []
    attachmentsError.value = contractError(error, 'پیوست‌های قرارداد بارگیری نشدند.')
  } finally {
    attachmentsLoading.value = false
  }
}

watch([() => props.contractId, refresh], async ([id], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  loading.value = true
  loadError.value = ''
  actionError.value = ''
  record.value = undefined
  linkedDocument.value = null
  attachments.value = []
  try {
    const data = await getContract(id)
    if (!current) return
    record.value = data
    const [write, submit, cancel, remove] = await Promise.all([
      hasContractPermission('write', id).catch(() => false),
      hasContractPermission('submit', id).catch(() => false),
      hasContractPermission('cancel', id).catch(() => false),
      hasContractPermission('delete', id).catch(() => false)
    ])
    if (!current) return
    canAttach.value = write && data.docstatus !== 2
    canEdit.value = write && data.docstatus === 0 && data.party_type !== 'Employee'
    canSubmit.value = submit && data.docstatus === 0
    canCancel.value = cancel && data.docstatus === 1
    canDelete.value = remove && data.docstatus === 0
    if (props.startEdit && canEdit.value) editing.value = true
    if (route.query.saved === '1') {
      savedNotice.value = 'قرارداد با موفقیت ثبت شد.'
      if (route.query.attachment === 'error') attachmentWarning.value = 'قرارداد ذخیره شد اما پیوست بارگذاری نشد؛ از بخش مستندات دوباره تلاش کنید.'
      await router.replace({ query: {} })
    }
    void loadAttachments(id)
    if (isContractInvoice(data.document_type) && data.document_name) {
      const invoice = await getLinkedContractDocument(data.document_type, data.document_name).catch(() => null)
      if (current) linkedDocument.value = invoice
    }
  } catch (error) {
    if (current) loadError.value = contractError(error, 'پروندهٔ قرارداد بارگیری نشد.')
  } finally {
    if (current) loading.value = false
  }
}, { immediate: true })

function onSaved(saved: ContractRecord, warning: string) {
  record.value = saved
  editing.value = false
  savedNotice.value = 'تغییرات قرارداد ذخیره شد.'
  attachmentWarning.value = warning
  refresh.value++
}

async function confirmSubmit() {
  if (!record.value || actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    record.value = await submitContract(record.value)
    submitOpen.value = false
    savedNotice.value = 'قرارداد ثبت نهایی شد.'
    refresh.value++
  } catch (error) {
    actionError.value = contractError(error, 'ثبت نهایی قرارداد انجام نشد.')
  } finally {
    actionBusy.value = false
  }
}

async function confirmCancel() {
  if (!record.value || actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await cancelContract(record.value.name)
    cancelOpen.value = false
    savedNotice.value = 'سند قرارداد لغو شد و سابقهٔ آن حفظ شد.'
    refresh.value++
  } catch (error) {
    actionError.value = contractError(error, 'فسخ قرارداد انجام نشد.')
  } finally {
    actionBusy.value = false
  }
}

async function confirmDelete() {
  if (!record.value || actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await deleteContract(record.value.name)
    await router.push({ name: 'contracts' })
  } catch (error) {
    actionError.value = contractError(error, 'حذف پیش‌نویس قرارداد انجام نشد.')
    actionBusy.value = false
  }
}

function onUploadChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  const error = file ? validateContractFile(file) : null
  if (error) {
    uploadFile.value = null
    input.value = ''
    uploadError.value = error
    return
  }
  uploadFile.value = file
  uploadError.value = ''
}

async function uploadAttachment() {
  if (!record.value || !uploadFile.value || uploadBusy.value) return
  uploadBusy.value = true
  uploadError.value = ''
  try {
    await uploadPrivateContractAttachment(record.value.name, uploadFile.value)
    uploadFile.value = null
    if (uploadInput.value) uploadInput.value.value = ''
    savedNotice.value = 'پیوست خصوصی بارگذاری شد.'
    await loadAttachments(record.value.name)
  } catch (error) {
    uploadError.value = contractError(error, 'بارگذاری پیوست انجام نشد.')
  } finally {
    uploadBusy.value = false
  }
}
</script>

<template>
  <section class="fz-record-editor min-w-0 space-y-4" data-testid="contract-record">
    <FzRecordSkeleton v-if="loading" label="در حال بارگیری پروندهٔ قرارداد…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" title="خطا در بارگیری قرارداد" :description="loadError" color="error" variant="subtle" />
      <div class="flex gap-2"><UButton color="neutral" variant="outline" class="fz-touch-target" @click="refresh++">تلاش دوباره</UButton><UButton :to="{ name: 'contracts' }" color="neutral" variant="ghost" class="fz-touch-target">فهرست قراردادها</UButton></div>
    </div>
    <template v-else-if="record">
      <FzRecordHeader class="fz-reveal" :title="title">
        <template #badges>
          <UBadge :color="contractStatusColor(displayStatus)" variant="subtle" data-testid="contract-status">{{ contractStatusLabel(displayStatus) }}</UBadge>
          <UBadge color="neutral" variant="subtle">{{ contractPartyTypeLabel(record.party_type) }}</UBadge>
        </template>
        <template #subtitle>شماره قرارداد: <bdi dir="ltr" class="tabular-nums">{{ toPersianDigits(record.name) }}</bdi></template>
        <template #actions>
          <UButton v-if="canSubmit" icon="i-lucide-check" size="sm" class="fz-touch-target" data-testid="submit-contract" @click="actionError = ''; submitOpen = true">ثبت نهایی</UButton>
          <UButton v-if="canEdit" icon="i-lucide-pencil" aria-label="ویرایش قرارداد" color="neutral" variant="outline" size="sm" class="fz-touch-target justify-center" data-testid="edit-contract" @click="editing = true" />
          <UButton v-if="canCancel" icon="i-lucide-x" color="error" variant="outline" size="sm" class="fz-touch-target" data-testid="cancel-contract" @click="actionError = ''; cancelOpen = true">لغو سند</UButton>
          <UDropdownMenu v-if="canDelete" :items="menuItems">
            <UButton icon="i-lucide-ellipsis" aria-label="عملیات قرارداد" color="neutral" variant="ghost" size="sm" class="fz-touch-target justify-center" :disabled="actionBusy" />
          </UDropdownMenu>
        </template>
      </FzRecordHeader>
      <p v-if="savedNotice" role="status" class="text-sm text-success">{{ savedNotice }}</p>
      <UAlert v-if="attachmentWarning" title="پیوست نیازمند تلاش دوباره" :description="attachmentWarning" color="warning" variant="subtle" />

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 1" title="اطلاعات اصلی" icon="i-lucide-file-text">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <FzInfoItem label="طرف قرارداد">
            <RouterLink v-if="record.party_type !== 'Employee'" :to="{ name: record.party_type === 'Customer' ? 'customer-record' : 'supplier-record', params: { id: record.party_name } }" class="text-primary hover:underline">{{ record.party_full_name || record.party_name }}</RouterLink>
            <span v-else>{{ record.party_full_name || record.party_name }}</span>
          </FzInfoItem>
          <FzInfoItem v-if="record.contract_template" label="الگوی قرارداد">{{ record.contract_template }}</FzInfoItem>
          <FzInfoItem label="امضا">{{ record.is_signed ? 'تأیید شده' : 'تأیید نشده' }}</FzInfoItem>
        </dl>
      </FzRecordSection>

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 2" title="مدت قرارداد" icon="i-lucide-calendar-days">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <FzInfoItem label="تاریخ شروع"><span class="tabular-nums">{{ record.start_date ? formatJalaliDate(record.start_date) : '—' }}</span></FzInfoItem>
          <FzInfoItem label="تاریخ پایان"><span class="tabular-nums">{{ record.end_date ? formatJalaliDate(record.end_date) : 'بدون تاریخ پایان' }}</span></FzInfoItem>
          <FzInfoItem label="مدت باقی‌مانده"><span class="tabular-nums" data-testid="contract-remaining">{{ remainingTimeText(record.end_date, today) }}</span></FzInfoItem>
        </dl>
      </FzRecordSection>

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 3" title="اطلاعات مالی" icon="i-lucide-banknote">
        <dl class="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-3">
          <FzInfoItem label="شرایط پرداخت"><p class="whitespace-pre-wrap">{{ terms.paymentTerms || '—' }}</p></FzInfoItem>
          <FzInfoItem label="مبلغ فاکتور مرتبط"><span class="tabular-nums" data-testid="linked-document-amount">{{ formatLinkedDocumentAmount(linkedDocument) }}</span></FzInfoItem>
          <FzInfoItem v-if="record.document_name" label="سند مالی مرتبط">
            <RouterLink v-if="linkedRoute" :to="linkedRoute" class="text-primary hover:underline"><bdi dir="ltr">{{ toPersianDigits(record.document_name) }}</bdi></RouterLink>
            <span v-else><bdi dir="ltr">{{ toPersianDigits(record.document_name) }}</bdi></span>
            <span class="mt-0.5 block text-xs text-muted">{{ referenceLabel }}</span>
          </FzInfoItem>
        </dl>
      </FzRecordSection>

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 4" title="مستندات، پیوست‌ها و الحاقیه‌ها" icon="i-lucide-paperclip" data-testid="contract-attachments">
        <div v-if="canAttach" class="space-y-2 rounded-fz-control border border-default bg-muted p-3">
          <p class="text-xs font-medium text-default">افزودن فایل خصوصی</p>
          <div class="flex flex-wrap items-center gap-2">
            <input ref="uploadInput" type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
              data-testid="contract-file-input" @change="onUploadChange">
            <UButton class="fz-touch-target" color="neutral" variant="outline" icon="i-lucide-paperclip" :disabled="uploadBusy" @click="uploadInput?.click()">انتخاب فایل</UButton>
            <UButton icon="i-lucide-upload" class="fz-touch-target" :loading="uploadBusy" :disabled="!uploadFile || uploadBusy" data-testid="upload-contract-file" @click="uploadAttachment">بارگذاری</UButton>
            <span v-if="uploadFile" class="text-sm text-muted wrap-anywhere"><bdi>{{ uploadFile.name }}</bdi></span>
          </div>
          <p class="text-xs text-muted">پی‌دی‌اف، تصویر، ورد یا اکسل تا ۱۰ مگابایت. فایل الحاقیه را با نام روشن بارگذاری کنید.</p>
          <UAlert v-if="uploadError" role="alert" title="خطا در بارگذاری پیوست" :description="uploadError" color="error" variant="subtle" />
        </div>
        <div v-if="attachmentsLoading" role="status" class="text-sm text-muted">در حال بارگیری پیوست‌ها…</div>
        <UAlert v-else-if="attachmentsError" role="alert" title="خطا در بارگیری پیوست‌ها" :description="attachmentsError" color="error" variant="subtle" />
        <p v-else-if="!attachments.length" class="text-sm text-muted">فایل خصوصی برای این قرارداد ثبت نشده است.</p>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="file in attachments" :key="file.name" class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
            <div class="flex min-w-0 items-center gap-2"><UIcon name="i-lucide-file-text" class="size-4 shrink-0 text-muted" /><div class="min-w-0"><p class="wrap-anywhere">{{ file.file_name }}</p><p class="text-xs text-muted">خصوصی{{ file.creation ? ` · ${formatJalaliDate(file.creation.slice(0, 10))}` : '' }}</p></div></div>
            <a v-if="privateAttachmentUrl(file.file_url)" :href="privateAttachmentUrl(file.file_url)!" target="_blank" rel="noopener noreferrer"
              class="inline-flex min-h-9 items-center gap-1.5 rounded-fz-control border border-default px-3 text-xs font-medium text-default hover:bg-muted"><UIcon name="i-lucide-download" class="size-3.5" />مشاهده یا دانلود</a>
          </li>
        </ul>
      </FzRecordSection>

      <FzRecordSection class="fz-reveal" style="--fz-reveal-order: 5" title="موضوع و توضیحات" icon="i-lucide-notebook-pen">
        <p v-if="terms.details" class="whitespace-pre-wrap text-sm wrap-anywhere">{{ terms.details }}</p>
        <p v-else class="text-sm text-muted">توضیحی ثبت نشده است.</p>
      </FzRecordSection>

      <FzRecordModal v-slot="{ cancel }" v-model:open="editing" title="ویرایش قرارداد" :description="title" :dirty="editDirty" :saving="editBusy" wide>
        <ContractForm v-if="editing" :contract="record" @saved="onSaved" @cancel="cancel" @busy="editBusy = $event" @dirty="editDirty = $event" />
      </FzRecordModal>
      <FzConfirmDialog v-model:open="submitOpen" title="ثبت نهایی قرارداد" :description="submitDescription" confirm-label="ثبت نهایی" confirm-color="primary"
        :loading="actionBusy" :error="actionError" error-title="خطا در ثبت نهایی قرارداد" @confirm="confirmSubmit" />
      <FzConfirmDialog v-model:open="cancelOpen" title="لغو سند قرارداد" :description="`سند «${title}» در سامانه لغو می‌شود و سابقهٔ آن حفظ خواهد شد. لغو سند به‌خودی‌خود به معنی فسخ حقوقی قرارداد نیست.`"
        confirm-label="لغو سند" :loading="actionBusy" :error="actionError" error-title="خطا در لغو سند قرارداد" @confirm="confirmCancel" />
      <FzConfirmDialog v-model:open="deleteOpen" title="حذف پیش‌نویس قرارداد" :description="`پیش‌نویس «${title}» حذف می‌شود. این عملیات فقط برای پیش‌نویس و با مجوز ERPNext انجام می‌شود.`"
        confirm-label="حذف پیش‌نویس" :loading="actionBusy" :error="actionError" error-title="خطا در حذف قرارداد" @confirm="confirmDelete" />
    </template>
  </section>
</template>
