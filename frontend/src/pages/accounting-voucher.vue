<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FarzamBrandLockup from '../components/farzam/FarzamBrandLockup.vue'
import FzRecordHeader from '../components/farzam/FzRecordHeader.vue'
import FzRecordSection from '../components/farzam/FzRecordSection.vue'
import FzInfoItem from '../components/farzam/FzInfoItem.vue'
import FzRecordSkeleton from '../components/farzam/FzRecordSkeleton.vue'
import FzConfirmDialog from '../components/farzam/FzConfirmDialog.vue'
import FzJournalEntryModal from '../components/accounting/FzJournalEntryModal.vue'
import {
  accountingError,
  cancelJournalEntry,
  deleteJournalEntry,
  formatAccountingAmount,
  getAccountingContext,
  getDocumentGlEntries,
  getJournalEntry,
  getVoucherSourceRoute,
  hasAccountingPermission,
  listDocumentAttachments,
  submitJournalEntry,
  sumDecimalStrings,
  uploadPrivateAccountingFile,
  voucherModuleLabel,
  voucherTypeLabel,
  type AccountingContext,
  type GlEntryRecord,
  type JournalEntryRecord
} from '../services/accountingService'
import {
  translateAccountName,
  translateCostCenterName,
  translateRemarks
} from '../utils/accountingLabels'
import type { TreasuryAttachment } from '../services/treasuryService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'
import { todayIso } from '../services/itemService'

const route = useRoute()
const router = useRouter()

const voucherType = computed(() => decodeURIComponent(String(route.params.type ?? '')))
const voucherNo = computed(() => decodeURIComponent(String(route.params.id ?? '')))
const isManual = computed(() => voucherType.value === 'Journal Entry')

const context = ref<AccountingContext | null>(null)
const journal = ref<JournalEntryRecord | null>(null)
const glEntries = ref<GlEntryRecord[]>([])
const attachments = ref<TreasuryAttachment[]>([])

const loading = ref(true)
const loadError = ref('')
const actionError = ref('')
const notice = ref('')
const busy = ref(false)
const printedAt = ref('')

const canEdit = ref(false)
const canSubmit = ref(false)
const canCancel = ref(false)
const canDelete = ref(false)

const editOpen = ref(false)
const submitOpen = ref(false)
const cancelOpen = ref(false)
const deleteOpen = ref(false)

const displayRows = computed(() => {
  if (isManual.value && journal.value && journal.value.docstatus === 0) {
    return journal.value.accounts.map((r, i) => ({
      key: String(i),
      account: r.account,
      debit: r.debit_in_account_currency,
      credit: r.credit_in_account_currency,
      party: r.party || '',
      cost_center: r.cost_center || '',
      remarks: r.user_remark || ''
    }))
  }
  return glEntries.value.map(e => ({
    key: e.name,
    account: e.account,
    debit: e.debit,
    credit: e.credit,
    party: e.party || '',
    cost_center: e.cost_center || '',
    remarks: e.remarks || ''
  }))
})

const sourceLink = computed(() => {
  if (isManual.value) return null
  return getVoucherSourceRoute(voucherType.value, voucherNo.value)
})

const totalDebit = computed(() => sumDecimalStrings(displayRows.value.map(r => r.debit)))
const totalCredit = computed(() => sumDecimalStrings(displayRows.value.map(r => r.credit)))

const voucherDateText = computed(() => {
  const iso = journal.value?.posting_date || glEntries.value[0]?.posting_date
  return iso ? formatJalaliDate(iso) : '—'
})

async function load() {
  if (!voucherType.value || !voucherNo.value) return
  loading.value = true
  loadError.value = ''
  try {
    const [ctx, gl, atts] = await Promise.all([
      getAccountingContext(),
      getDocumentGlEntries(voucherType.value, voucherNo.value).catch(() => []),
      listDocumentAttachments(voucherType.value, voucherNo.value)
    ])
    context.value = ctx
    glEntries.value = gl
    attachments.value = atts
    printedAt.value = `${formatJalaliDate(todayIso())} — ${toPersianDigits(new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }))}`

    if (isManual.value) {
      const je = await getJournalEntry(voucherNo.value)
      journal.value = je
      if (je.docstatus === 0) {
        const [w, s, d] = await Promise.all([
          hasAccountingPermission('Journal Entry', 'write', je.name).catch(() => false),
          hasAccountingPermission('Journal Entry', 'submit', je.name).catch(() => false),
          hasAccountingPermission('Journal Entry', 'delete', je.name).catch(() => false)
        ])
        canEdit.value = w
        canSubmit.value = s
        canDelete.value = d
        canCancel.value = false
      } else if (je.docstatus === 1) {
        canEdit.value = false
        canSubmit.value = false
        canDelete.value = false
        canCancel.value = await hasAccountingPermission('Journal Entry', 'cancel', je.name).catch(() => false)
      } else {
        canEdit.value = false
        canSubmit.value = false
        canDelete.value = false
        canCancel.value = false
      }
    } else {
      journal.value = null
      canEdit.value = false
      canSubmit.value = false
      canCancel.value = false
      canDelete.value = false
    }

    if (route.query.print === '1') {
      await nextTick()
      window.print()
    }
  } catch (error) {
    loadError.value = accountingError(error, 'بارگیری پرونده سند حسابداری انجام نشد.')
  } finally {
    loading.value = false
  }
}

watch(() => [voucherType.value, voucherNo.value], load, { immediate: true })

function printVoucher() {
  printedAt.value = `${formatJalaliDate(todayIso())} — ${toPersianDigits(new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }))}`
  window.print()
}

async function doSubmit() {
  if (!journal.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await submitJournalEntry(journal.value.name)
    submitOpen.value = false
    notice.value = 'سند حسابداری با موفقیت ثبت نهایی شد.'
    await load()
  } catch (error) {
    actionError.value = accountingError(error, 'ثبت نهایی سند انجام نشد.')
  } finally {
    busy.value = false
  }
}

async function doCancel() {
  if (!journal.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await cancelJournalEntry(journal.value.name)
    cancelOpen.value = false
    notice.value = 'سند لغو شد و آثار مالی مطابق ERPNext برگشت خوردند.'
    await load()
  } catch (error) {
    actionError.value = accountingError(error, 'لغو سند انجام نشد.')
  } finally {
    busy.value = false
  }
}

async function doDelete() {
  if (!journal.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await deleteJournalEntry(journal.value.name)
    deleteOpen.value = false
    await router.push({ name: 'accounting', query: { tab: 'vouchers' } })
  } catch (error) {
    actionError.value = accountingError(error, 'حذف پیش‌نویس انجام نشد.')
  } finally {
    busy.value = false
  }
}

async function onUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    await uploadPrivateAccountingFile(voucherType.value, voucherNo.value, file)
    attachments.value = await listDocumentAttachments(voucherType.value, voucherNo.value)
  } catch (error) {
    actionError.value = accountingError(error, 'بارگذاری پیوست خصوصی انجام نشد.')
  } finally {
    input.value = ''
  }
}
</script>

<template>
  <section class="min-w-0 space-y-4 print:bg-white print:text-black" data-testid="accounting-voucher-page">
    <!-- Print-only Official Farzam Accounting Voucher Header -->
    <div v-if="context" class="hidden print:flex items-start justify-between border-b-2 border-black pb-3 mb-4">
      <div class="space-y-1">
        <FarzamBrandLockup variant="dark" class="h-8" />
        <p class="text-base font-bold text-black">سند حسابداری — {{ voucherTypeLabel(voucherType) }}</p>
        <p class="text-xs text-black/80">شرکت آتی فرزام ایرانیان</p>
      </div>
      <div class="text-end text-xs text-black/80 space-y-0.5">
        <p>شماره سند: <strong dir="ltr">{{ voucherNo }}</strong></p>
        <p>تاریخ سند: <strong>{{ voucherDateText }}</strong></p>
        <p>زمان چاپ: {{ printedAt }}</p>
        <p>واحد نمایش: تومان (مبنای ثبت: ریال)</p>
      </div>
    </div>

    <FzRecordSkeleton v-if="loading" label="در حال بارگیری پروندهٔ سند حسابداری…" />
    <div v-else-if="loadError" class="space-y-3">
      <UAlert role="alert" color="error" variant="subtle" :description="loadError" />
      <UButton :to="{ name: 'accounting', query: { tab: 'vouchers' } }" color="neutral" variant="outline">بازگشت به اسناد</UButton>
    </div>

    <template v-else-if="context">
      <p v-if="notice" role="status" class="text-sm text-success print:hidden">{{ notice }}</p>
      <UAlert v-if="actionError" role="alert" color="error" variant="subtle" :description="actionError" class="print:hidden" />

      <FzRecordHeader :title="voucherTypeLabel(voucherType)" class="print:hidden">
        <template #badges>
          <UBadge :color="isManual ? 'primary' : 'neutral'" variant="subtle">
            {{ isManual ? 'سند دستی' : `ثبت خودکار · ${voucherModuleLabel(voucherType)}` }}
          </UBadge>
          <UBadge v-if="journal" :color="journal.docstatus === 0 ? 'neutral' : journal.docstatus === 2 ? 'error' : 'success'" variant="subtle">
            {{ journal.docstatus === 0 ? 'پیش‌نویس' : journal.docstatus === 2 ? 'لغوشده' : 'ثبت‌شده' }}
          </UBadge>
        </template>
        <template #subtitle><bdi dir="ltr">{{ voucherNo }}</bdi></template>
        <template #actions>
          <UButton
            icon="i-lucide-printer"
            color="neutral"
            variant="outline"
            class="fz-touch-target"
            data-testid="voucher-print-btn"
            @click="printVoucher"
          >
            چاپ سند
          </UButton>
          <UButton v-if="sourceLink" :to="sourceLink" color="primary" variant="soft" icon="i-lucide-arrow-up-left" class="fz-touch-target">
            مشاهده سند مبدأ
          </UButton>
          <UButton v-if="canEdit" icon="i-lucide-pencil" color="neutral" variant="outline" class="fz-touch-target" @click="editOpen = true">ویرایش</UButton>
          <UButton v-if="canSubmit" icon="i-lucide-check" class="fz-touch-target" @click="actionError = ''; submitOpen = true">ثبت نهایی</UButton>
          <UButton v-if="canCancel" icon="i-lucide-undo-2" color="error" variant="outline" class="fz-touch-target" @click="actionError = ''; cancelOpen = true">لغو سند</UButton>
          <UButton v-if="canDelete" icon="i-lucide-trash-2" color="error" variant="ghost" class="fz-touch-target" @click="actionError = ''; deleteOpen = true">حذف پیش‌نویس</UButton>
          <UButton :to="{ name: 'accounting', query: { tab: 'vouchers' } }" color="neutral" variant="outline" icon="i-lucide-chevron-right">بازگشت</UButton>
        </template>
      </FzRecordHeader>

      <div class="grid gap-3 lg:grid-cols-2 print:grid-cols-1">
        <FzRecordSection title="اطلاعات سند" icon="i-lucide-file-text">
          <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 print:grid-cols-4">
            <FzInfoItem label="شماره سند"><bdi dir="ltr">{{ voucherNo }}</bdi></FzInfoItem>
            <FzInfoItem label="تاریخ ثبت">{{ voucherDateText }}</FzInfoItem>
            <FzInfoItem label="جمع بدهکار">{{ formatAccountingAmount(totalDebit, context.currency) }}</FzInfoItem>
            <FzInfoItem label="جمع بستانکار">{{ formatAccountingAmount(totalCredit, context.currency) }}</FzInfoItem>
            <FzInfoItem v-if="translateRemarks(journal?.user_remark || glEntries[0]?.remarks) !== '—'" label="شرح" class="col-span-full">
              {{ translateRemarks(journal?.user_remark || glEntries[0]?.remarks) }}
            </FzInfoItem>
          </dl>
        </FzRecordSection>

        <FzRecordSection title="پیوست‌های خصوصی" icon="i-lucide-paperclip" class="print:hidden">
          <ul v-if="attachments.length" class="mb-3 divide-y divide-default text-sm">
            <li v-for="att in attachments" :key="att.name" class="flex items-center justify-between gap-2 py-2">
              <a :href="att.file_url" target="_blank" rel="noopener noreferrer" class="truncate text-primary hover:underline">{{ att.file_name }}</a>
              <UBadge color="neutral" variant="subtle" size="xs">{{ att.is_private ? 'خصوصی' : 'عمومی' }}</UBadge>
            </li>
          </ul>
          <p v-else class="mb-3 text-xs text-muted">پیوستی ثبت نشده است.</p>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            class="block w-full text-xs text-muted file:me-3 file:rounded-fz-control file:border file:border-default file:bg-default file:px-3 file:py-2 file:text-xs"
            @change="onUpload"
          />
        </FzRecordSection>
      </div>

      <FzRecordSection title="ردیف‌های حسابداری" icon="i-lucide-list-ordered">
        <div v-if="!displayRows.length" class="py-4 text-sm text-muted">ردیفی در دفتر کل یافت نشد.</div>
        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[38rem] text-sm">
            <thead>
              <tr class="border-b border-default text-xs text-muted print:border-black/40 print:text-black">
                <th class="py-2 pe-2 text-start font-medium">ردیف</th>
                <th class="py-2 px-2 text-start font-medium">حساب</th>
                <th class="py-2 px-2 text-start font-medium">طرف حساب</th>
                <th class="py-2 px-2 text-start font-medium">مرکز هزینه</th>
                <th class="py-2 px-2 text-end font-medium">بدهکار</th>
                <th class="py-2 ps-2 text-end font-medium">بستانکار</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default print:divide-black/15">
              <tr v-for="(row, idx) in displayRows" :key="row.key">
                <td class="py-2 pe-2 text-xs tabular-nums text-muted">{{ toPersianDigits(idx + 1) }}</td>
                <td class="py-2 px-2">
                  <p class="font-medium text-highlighted print:text-black">{{ translateAccountName(row.account) }}</p>
                  <p v-if="translateRemarks(row.remarks) !== '—'" class="text-xs text-muted print:text-black/70">{{ translateRemarks(row.remarks) }}</p>
                </td>
                <td class="py-2 px-2 text-xs text-muted print:text-black">{{ row.party || '—' }}</td>
                <td class="py-2 px-2 text-xs text-muted print:text-black">{{ translateCostCenterName(row.cost_center) }}</td>
                <td class="py-2 px-2 text-end tabular-nums">{{ Number(row.debit) > 0 ? formatAccountingAmount(row.debit, context.currency) : '—' }}</td>
                <td class="py-2 ps-2 text-end tabular-nums">{{ Number(row.credit) > 0 ? formatAccountingAmount(row.credit, context.currency) : '—' }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="border-t-2 border-default font-bold print:border-black/50">
                <td colspan="4" class="py-2.5 pe-2 text-xs text-muted print:text-black">جمع کل سند</td>
                <td class="py-2.5 px-2 text-end tabular-nums">{{ formatAccountingAmount(totalDebit, context.currency) }}</td>
                <td class="py-2.5 ps-2 text-end tabular-nums">{{ formatAccountingAmount(totalCredit, context.currency) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </FzRecordSection>

      <!-- Print-only Official 3-column Signature Block -->
      <div class="hidden print:grid grid-cols-3 gap-8 pt-10 text-center text-xs text-black">
        <div class="border-t border-black/60 pt-2">تنظیم‌کننده</div>
        <div class="border-t border-black/60 pt-2">حسابدار / کنترل داخلی</div>
        <div class="border-t border-black/60 pt-2">مدیریت مالی / مدیرعامل</div>
      </div>

      <FzJournalEntryModal v-if="isManual && journal" v-model:open="editOpen" :context="context" :editing="journal" @saved="load" />
      <FzConfirmDialog v-model:open="submitOpen" title="ثبت نهایی سند حسابداری" confirm-color="primary"
        :description="`پس از ثبت نهایی «${voucherNo}»، آثار مالی در دفتر کل ERPNext ثبت می‌شوند.`"
        confirm-label="ثبت نهایی" :loading="busy" :error="actionError" @confirm="doSubmit" />
      <FzConfirmDialog v-model:open="cancelOpen" title="لغو سند حسابداری" confirm-color="error"
        :description="`آیا «${voucherNo}» لغو شود؟ آثار مالی طبق قوانین ERPNext برگردانده می‌شوند.`"
        confirm-label="لغو سند" :loading="busy" :error="actionError" @confirm="doCancel" />
      <FzConfirmDialog v-model:open="deleteOpen" title="حذف پیش‌نویس"
        :description="`فقط این پیش‌نویس حذف می‌شود. آیا «${voucherNo}» حذف شود؟`"
        confirm-label="حذف پیش‌نویس" :loading="busy" :error="actionError" @confirm="doDelete" />
    </template>
  </section>
</template>
