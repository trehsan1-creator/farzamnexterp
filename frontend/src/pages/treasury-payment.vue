<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzInfoItem from '../components/farzam/FzInfoItem.vue'
import FzRecordHeader from '../components/farzam/FzRecordHeader.vue'
import FzRecordSection from '../components/farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../components/farzam/FzRecordSkeleton.vue'
import FzDocumentGlPanel from '../components/accounting/FzDocumentGlPanel.vue'
import {
  cancelPaymentEntry,
  deletePaymentEntry,
  emptyTreasuryContext,
  formatTreasuryAmount,
  getPaymentEntry,
  hasTreasuryPermission,
  listPaymentAttachments,
  loadTreasuryContext,
  paymentAmountForDisplay,
  paymentDocStatusColor,
  paymentDocStatusLabel,
  paymentTypeColor,
  paymentTypeLabel,
  submitPaymentEntry,
  treasuryError,
  uploadPrivatePaymentReceipt,
  type PaymentDocument,
  type TreasuryAttachment,
  type TreasuryContext
} from '../services/treasuryService'
import { formatJalaliDate } from '../utils/localization'

const route = useRoute()
const router = useRouter()
const paymentId = computed(() => String(route.params.id ?? ''))
const doc = ref<PaymentDocument>()
const context = ref<TreasuryContext>(emptyTreasuryContext())
const attachments = ref<TreasuryAttachment[]>([])
const loading = ref(true)
const error = ref('')
const notice = ref('')
const canSubmit = ref(false)
const canCancel = ref(false)
const canDelete = ref(false)
const submitOpen = ref(false)
const cancelOpen = ref(false)
const deleteOpen = ref(false)
const busy = ref(false)
const actionError = ref('')
const refresh = ref(0)

watch([paymentId, refresh], async ([id]) => {
  loading.value = true
  error.value = ''
  try {
    const [entry, ctx] = await Promise.all([getPaymentEntry(id), loadTreasuryContext()])
    doc.value = entry
    context.value = ctx
    attachments.value = await listPaymentAttachments(id)
    const [sub, can, del] = await Promise.all([
      entry.docstatus === 0 ? hasTreasuryPermission('Payment Entry', 'submit', id).catch(() => false) : Promise.resolve(false),
      entry.docstatus === 1 ? hasTreasuryPermission('Payment Entry', 'cancel', id).catch(() => false) : Promise.resolve(false),
      entry.docstatus === 0 ? hasTreasuryPermission('Payment Entry', 'delete', id).catch(() => false) : Promise.resolve(false)
    ])
    canSubmit.value = sub
    canCancel.value = can
    canDelete.value = del
  } catch (err) {
    error.value = treasuryError(err, 'سند خزانه‌داری بارگیری نشد.')
  } finally {
    loading.value = false
  }
}, { immediate: true })

async function doSubmit() {
  if (!doc.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    doc.value = await submitPaymentEntry(doc.value)
    submitOpen.value = false
    notice.value = 'سند خزانه‌داری ثبت نهایی شد.'
    refresh.value++
  } catch (err) {
    actionError.value = treasuryError(err, 'ثبت نهایی انجام نشد.')
  } finally {
    busy.value = false
  }
}

async function doCancel() {
  if (!doc.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await cancelPaymentEntry(doc.value.name)
    cancelOpen.value = false
    notice.value = 'سند لغو شد و آثار مالی آن برگردانده شدند.'
    refresh.value++
  } catch (err) {
    actionError.value = treasuryError(err, 'لغو سند انجام نشد.')
  } finally {
    busy.value = false
  }
}

async function doDelete() {
  if (!doc.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await deletePaymentEntry(doc.value.name)
    deleteOpen.value = false
    await router.push({ name: 'treasury', query: { tab: 'payments' } })
  } catch (err) {
    actionError.value = treasuryError(err, 'حذف پیش‌نویس انجام نشد.')
  } finally {
    busy.value = false
  }
}

async function onUpload(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file || !doc.value) return
  actionError.value = ''
  try {
    await uploadPrivatePaymentReceipt(doc.value.name, file)
    attachments.value = await listPaymentAttachments(doc.value.name)
    notice.value = 'رسید پیوست خصوصی بارگذاری شد.'
  } catch (err) {
    actionError.value = treasuryError(err, 'بارگذاری رسید انجام نشد.')
  }
}

const bankNameFor = (gl?: string | null) => context.value.bankAccounts.find(b => b.account === gl)?.bank || ''
</script>

<template>
  <section class="space-y-4">
    <FzRecordSkeleton v-if="loading" label="در حال بارگیری سند خزانه‌داری…" />
    <UAlert v-else-if="error" role="alert" color="error" variant="subtle" :description="error" />
    <template v-else-if="doc">
      <p v-if="notice" role="status" class="text-sm font-medium text-success">{{ notice }}</p>
      <UAlert v-if="actionError" role="alert" color="error" variant="subtle" :description="actionError" />

      <FzRecordHeader :title="paymentTypeLabel(doc.payment_type)">
        <template #badges>
          <UBadge :color="paymentTypeColor(doc.payment_type)" variant="subtle">{{ paymentTypeLabel(doc.payment_type) }}</UBadge>
          <UBadge :color="paymentDocStatusColor(doc.docstatus)" variant="subtle">{{ paymentDocStatusLabel(doc.docstatus) }}</UBadge>
        </template>
        <template #subtitle>
          <bdi dir="ltr">{{ doc.name }}</bdi>
          <span v-if="doc.party_name"> · {{ doc.party_name }}</span>
        </template>
        <template #actions>
          <UButton v-if="canSubmit" icon="i-lucide-check" class="fz-touch-target" @click="actionError = ''; submitOpen = true">ثبت نهایی</UButton>
          <UButton v-if="canCancel" icon="i-lucide-undo-2" color="error" variant="outline" class="fz-touch-target" @click="actionError = ''; cancelOpen = true">لغو سند</UButton>
          <UButton v-if="canDelete" icon="i-lucide-trash" color="error" variant="ghost" class="fz-touch-target" @click="actionError = ''; deleteOpen = true">حذف پیش‌نویس</UButton>
          <UButton :to="{ name: 'treasury', query: { tab: 'payments' } }" color="neutral" variant="outline" icon="i-lucide-chevron-right">بازگشت</UButton>
        </template>
      </FzRecordHeader>

      <div class="grid gap-3 lg:grid-cols-2">
        <FzRecordSection title="اطلاعات اصلی" icon="i-lucide-receipt">
          <dl class="grid grid-cols-2 gap-3">
            <FzInfoItem label="مبلغ" class="text-base font-bold">{{ formatTreasuryAmount(paymentAmountForDisplay(doc), context.currency) }}</FzInfoItem>
            <FzInfoItem label="تاریخ">{{ formatJalaliDate(doc.posting_date) }}</FzInfoItem>
            <FzInfoItem v-if="doc.party" label="طرف حساب">{{ doc.party_name || doc.party }}</FzInfoItem>
            <FzInfoItem v-if="doc.mode_of_payment" label="روش">{{ doc.mode_of_payment }}</FzInfoItem>
            <FzInfoItem label="حساب مبدأ">
              <div class="flex items-center gap-1.5">
                <FzBankLogo :bank-name="bankNameFor(doc.paid_from)" size="xs" />
                <span>{{ doc.paid_from || '—' }}</span>
              </div>
            </FzInfoItem>
            <FzInfoItem label="حساب مقصد">
              <div class="flex items-center gap-1.5">
                <FzBankLogo :bank-name="bankNameFor(doc.paid_to)" size="xs" />
                <span>{{ doc.paid_to || '—' }}</span>
              </div>
            </FzInfoItem>
            <FzInfoItem v-if="doc.reference_no" label="شماره پیگیری / چک"><bdi dir="ltr">{{ doc.reference_no }}</bdi></FzInfoItem>
            <FzInfoItem v-if="doc.reference_date" label="تاریخ پیگیری">{{ formatJalaliDate(doc.reference_date) }}</FzInfoItem>
            <FzInfoItem v-if="Number(doc.unallocated_amount ?? 0) > 0" label="تخصیص‌نیافته (پیش‌پرداخت)">{{ formatTreasuryAmount(doc.unallocated_amount, context.currency) }}</FzInfoItem>
            <FzInfoItem v-if="doc.remarks" label="توضیحات" class="col-span-full">{{ doc.remarks }}</FzInfoItem>
          </dl>
        </FzRecordSection>

        <FzRecordSection title="رسیدها و پیوست‌های خصوصی" icon="i-lucide-paperclip">
          <ul v-if="attachments.length" class="mb-3 divide-y divide-default text-sm">
            <li v-for="att in attachments" :key="att.name" class="flex items-center justify-between gap-2 py-2">
              <a :href="att.file_url" target="_blank" rel="noopener noreferrer" class="truncate text-primary hover:underline">{{ att.file_name }}</a>
              <UBadge color="neutral" variant="subtle" size="sm">{{ att.is_private ? 'خصوصی' : 'عمومی' }}</UBadge>
            </li>
          </ul>
          <p v-else class="mb-3 text-sm text-muted">رسیدی پیوست نشده است.</p>
          <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf"
            class="block w-full text-xs text-muted file:me-3 file:rounded-fz-control file:border file:border-default file:bg-default file:px-3 file:py-2 file:text-xs file:font-medium"
            @change="onUpload" />
        </FzRecordSection>
      </div>

      <FzRecordSection v-if="doc.references?.length" title="فاکتورهای مرتبط و تخصیص" icon="i-lucide-list-ordered">
        <ul class="divide-y divide-default text-sm">
          <li v-for="(refRow, idx) in doc.references" :key="refRow.name ?? idx" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <RouterLink
                :to="{ name: refRow.reference_doctype === 'Sales Invoice' ? 'sales-record' : 'purchase-record', params: { id: refRow.reference_name } }"
                class="font-semibold text-primary hover:underline"
              >
                <bdi dir="ltr">{{ refRow.reference_name }}</bdi>
              </RouterLink>
              <span class="ms-2 text-xs text-muted">{{ refRow.reference_doctype === 'Sales Invoice' ? 'فاکتور فروش' : 'فاکتور خرید' }}</span>
            </div>
            <strong class="tabular-nums">{{ formatTreasuryAmount(refRow.allocated_amount, context.currency) }}</strong>
          </li>
        </ul>
      </FzRecordSection>

      <FzDocumentGlPanel
        voucher-type="Payment Entry"
        :voucher-no="doc.name"
        :currency="context.currency"
        :docstatus="doc.docstatus"
      />

      <FzConfirmDialog v-model:open="submitOpen" title="ثبت نهایی سند خزانه‌داری" confirm-color="primary"
        :description="`پس از ثبت نهایی، آثار مالی در ERPNext ثبت می‌شوند. آیا «${doc.name}» را ثبت نهایی می‌کنید؟`"
        confirm-label="ثبت نهایی" :loading="busy" :error="actionError" @confirm="doSubmit" />
      <FzConfirmDialog v-model:open="cancelOpen" title="لغو سند خزانه‌داری" confirm-color="error"
        :description="`آیا «${doc.name}» لغو شود؟ آثار مالی طبق قواعد ERPNext برگردانده می‌شوند.`"
        confirm-label="لغو سند" :loading="busy" :error="actionError" @confirm="doCancel" />
      <FzConfirmDialog v-model:open="deleteOpen" title="حذف پیش‌نویس"
        :description="`فقط این پیش‌نویس حذف می‌شود. آیا «${doc.name}» حذف شود؟`"
        confirm-label="حذف پیش‌نویس" :loading="busy" :error="actionError" @confirm="doDelete" />
    </template>
  </section>
</template>
