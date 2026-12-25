<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FzBankLogo from '../components/farzam/FzBankLogo.vue'
import FzDateInput from '../components/farzam/FzDateInput.vue'
import FzRecordHeader from '../components/farzam/FzRecordHeader.vue'
import FzRecordSection from '../components/farzam/FzRecordSection.vue'
import FzRecordSkeleton from '../components/farzam/FzRecordSkeleton.vue'
import {
  emptyTreasuryContext,
  formatTreasuryAmount,
  listAccountLedger,
  loadTreasuryContext,
  maskAccountNumber,
  treasuryError,
  type LedgerEntryRow,
  type TreasuryContext
} from '../services/treasuryService'
import { formatJalaliDate, toPersianDigits } from '../utils/localization'

const route = useRoute()
const accountId = computed(() => String(route.params.id ?? ''))
const context = ref<TreasuryContext>(emptyTreasuryContext())
const loading = ref(true)
const ledgerLoading = ref(false)
const error = ref('')
const revealSensitive = ref(false)
const search = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const page = ref(1)
const rows = ref<LedgerEntryRow[]>([])
const hasNext = ref(false)

const glAccount = computed(() => context.value.liquidAccounts.find(a => a.name === accountId.value))
const bankMeta = computed(() => context.value.bankAccounts.find(ba => ba.account === accountId.value))
const isCash = computed(() => glAccount.value?.account_type === 'Cash')

async function loadLedger() {
  if (!context.value.company || !accountId.value) return
  ledgerLoading.value = true
  try {
    const res = await listAccountLedger({
      account: accountId.value,
      company: context.value.company,
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
      search: search.value,
      page: page.value
    })
    rows.value = res.rows
    hasNext.value = res.hasNext
  } finally {
    ledgerLoading.value = false
  }
}

watch(accountId, async () => {
  loading.value = true
  error.value = ''
  try {
    context.value = await loadTreasuryContext()
    await loadLedger()
  } catch (err) {
    error.value = treasuryError(err, 'پرونده حساب بارگیری نشد.')
  } finally {
    loading.value = false
  }
}, { immediate: true })

watch([search, dateFrom, dateTo], () => { page.value = 1; void loadLedger() })
watch(page, () => { void loadLedger() })

function sourceRoute(row: LedgerEntryRow) {
  if (row.voucher_type === 'Payment Entry') return { name: 'treasury-payment', params: { id: row.voucher_no } }
  if (row.voucher_type === 'Sales Invoice') return { name: 'sales-record', params: { id: row.voucher_no } }
  if (row.voucher_type === 'Purchase Invoice') return { name: 'purchase-record', params: { id: row.voucher_no } }
  return null
}
</script>

<template>
  <section class="space-y-4">
    <FzRecordSkeleton v-if="loading" label="در حال بارگیری پرونده حساب…" />
    <UAlert v-else-if="error" role="alert" color="error" variant="subtle" :description="error" />
    <template v-else>
      <FzRecordHeader :title="bankMeta?.account_name || glAccount?.account_name || accountId">
        <template #badges>
          <UBadge :color="glAccount?.disabled || bankMeta?.disabled ? 'neutral' : 'success'" variant="subtle">
            {{ glAccount?.disabled || bankMeta?.disabled ? 'غیرفعال' : 'فعال' }}
          </UBadge>
        </template>
        <template #subtitle>
          <div class="flex flex-wrap items-center gap-2">
            <FzBankLogo :bank-name="bankMeta?.bank" :kind="isCash ? 'cash' : 'bank'" size="sm" />
            <span>{{ isCash ? 'صندوق نقدی' : (bankMeta?.bank || 'حساب بانکی') }}</span>
            <span class="text-muted">·</span>
            <bdi dir="ltr" class="text-xs text-muted">{{ accountId }}</bdi>
          </div>
        </template>
        <template #actions>
          <UButton :to="{ name: 'treasury', query: { tab: 'accounts' } }" color="neutral" variant="outline" icon="i-lucide-chevron-right">
            بازگشت به حساب‌ها
          </UButton>
        </template>
      </FzRecordHeader>

      <div class="grid gap-3 sm:grid-cols-3">
        <UCard class="fz-card">
          <p class="text-xs text-muted">مانده دفتری معتبر (ERPNext)</p>
          <p class="mt-1 text-xl font-bold tabular-nums text-highlighted">
            {{ glAccount?.balance_rial === null ? 'عدم دسترسی' : formatTreasuryAmount(glAccount?.balance_rial, glAccount?.account_currency || context.currency) }}
          </p>
        </UCard>
        <UCard v-if="bankMeta" class="fz-card sm:col-span-2">
          <div class="flex items-start justify-between gap-2">
            <dl class="space-y-1 text-xs">
              <div class="flex gap-2"><dt class="text-muted">شماره حساب:</dt><dd class="font-semibold"><bdi dir="ltr">{{ revealSensitive ? (bankMeta.bank_account_no || '—') : maskAccountNumber(bankMeta.bank_account_no) }}</bdi></dd></div>
              <div class="flex gap-2"><dt class="text-muted">شبا:</dt><dd class="font-semibold"><bdi dir="ltr">{{ revealSensitive ? (bankMeta.iban || '—') : maskAccountNumber(bankMeta.iban) }}</bdi></dd></div>
            </dl>
            <UButton size="xs" color="neutral" variant="ghost" :icon="revealSensitive ? 'i-lucide-eye-off' : 'i-lucide-eye'" @click="revealSensitive = !revealSensitive">
              {{ revealSensitive ? 'ماسک کردن' : 'نمایش کامل' }}
            </UButton>
          </div>
        </UCard>
      </div>

      <FzRecordSection title="گردش حساب (GL Entry)" icon="i-lucide-history">
        <div class="mb-3 grid gap-2 sm:grid-cols-3">
          <UInput v-model="search" type="search" icon="i-lucide-search" placeholder="شماره سند یا توضیحات" />
          <FzDateInput v-model="dateFrom" />
          <FzDateInput v-model="dateTo" />
        </div>
        <p v-if="ledgerLoading && !rows.length" class="text-sm text-muted">در حال بارگیری گردش…</p>
        <p v-else-if="!rows.length" class="text-sm text-muted">گردشی برای این حساب یافت نشد.</p>
        <ul v-else class="divide-y divide-default text-sm">
          <li v-for="row in rows" :key="row.name" class="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div class="min-w-0 space-y-0.5">
              <div class="flex items-center gap-2">
                <RouterLink v-if="sourceRoute(row)" :to="sourceRoute(row)!" class="font-semibold text-primary hover:underline">
                  <bdi dir="ltr">{{ row.voucher_no }}</bdi>
                </RouterLink>
                <span v-else class="font-semibold"><bdi dir="ltr">{{ row.voucher_no }}</bdi></span>
                <span class="text-xs text-muted">{{ row.voucher_type }}</span>
              </div>
              <p class="text-xs text-muted">{{ formatJalaliDate(row.posting_date) }}<span v-if="row.remarks"> · {{ row.remarks }}</span></p>
            </div>
            <div class="flex gap-3 text-xs tabular-nums">
              <span v-if="Number(row.debit) > 0" class="font-semibold text-success">+ {{ formatTreasuryAmount(row.debit, context.currency) }}</span>
              <span v-if="Number(row.credit) > 0" class="font-semibold text-error">− {{ formatTreasuryAmount(row.credit, context.currency) }}</span>
            </div>
          </li>
        </ul>
        <div v-if="rows.length" class="mt-3 flex items-center justify-between border-t border-default pt-2">
          <span class="text-xs text-muted">صفحه {{ toPersianDigits(page) }}</span>
          <div class="flex gap-2">
            <UButton size="xs" color="neutral" variant="outline" :disabled="page <= 1" icon="i-lucide-chevron-right" @click="page--" />
            <UButton size="xs" color="neutral" variant="outline" :disabled="!hasNext" icon="i-lucide-chevron-left" @click="page++" />
          </div>
        </div>
      </FzRecordSection>
    </template>
  </section>
</template>
