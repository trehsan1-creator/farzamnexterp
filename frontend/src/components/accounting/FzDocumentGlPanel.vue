<script setup lang="ts">
import { ref, watch } from 'vue'
import FzRecordSection from '../farzam/FzRecordSection.vue'
import {
  formatAccountingAmount,
  getDocumentGlEntries,
  hasAccountingPermission,
  sumDecimalStrings,
  type GlEntryRecord
} from '../../services/accountingService'
import { formatJalaliDate } from '../../utils/localization'
import { translateAccountName } from '../../utils/accountingLabels'

const props = withDefaults(defineProps<{
  voucherType: string
  voucherNo: string
  currency?: string
  docstatus?: number
}>(), {
  currency: 'IRR',
  docstatus: 1
})

const entries = ref<GlEntryRecord[]>([])
const loading = ref(false)
const allowed = ref(false)

async function load() {
  if (!props.voucherType || !props.voucherNo || props.docstatus === 0) {
    entries.value = []
    allowed.value = false
    return
  }
  loading.value = true
  try {
    const canRead = await hasAccountingPermission('GL Entry', 'read').catch(() => false)
    allowed.value = canRead
    if (!canRead) {
      entries.value = []
      return
    }
    const rows = await getDocumentGlEntries(props.voucherType, props.voucherNo).catch(() => [])
    entries.value = rows.filter(r => !r.is_cancelled)
  } finally {
    loading.value = false
  }
}

watch(() => [props.voucherType, props.voucherNo, props.docstatus], load, { immediate: true })
</script>

<template>
  <FzRecordSection
    v-if="allowed && docstatus !== 0 && (loading || entries.length)"
    title="آثار حسابداری (دفتر کل)"
    icon="i-lucide-book-open-check"
    data-testid="document-gl-panel"
  >
    <template #actions>
      <UButton
        :to="{ name: 'accounting-voucher', params: { type: voucherType, id: voucherNo } }"
        color="neutral"
        variant="ghost"
        size="xs"
        icon="i-lucide-arrow-up-left"
      >
        پروندهٔ سند حسابداری
      </UButton>
    </template>

    <div v-if="loading" class="py-2 text-xs text-muted">در حال دریافت آثار حسابداری…</div>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[28rem] text-sm">
        <thead>
          <tr class="border-b border-default text-xs text-muted">
            <th class="py-2 pe-2 text-start font-medium">حساب</th>
            <th class="py-2 px-2 text-start font-medium">تاریخ</th>
            <th class="py-2 px-2 text-end font-medium">بدهکار</th>
            <th class="py-2 ps-2 text-end font-medium">بستانکار</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr v-for="row in entries" :key="row.name">
            <td class="py-2 pe-2">
              <p class="font-medium text-highlighted">{{ translateAccountName(row.account) }}</p>
              <p v-if="row.party" class="text-xs text-muted">{{ row.party }}</p>
            </td>
            <td class="py-2 px-2 text-xs text-muted tabular-nums">{{ formatJalaliDate(row.posting_date) }}</td>
            <td class="py-2 px-2 text-end tabular-nums">
              {{ Number(row.debit) > 0 ? formatAccountingAmount(row.debit, currency) : '—' }}
            </td>
            <td class="py-2 ps-2 text-end tabular-nums">
              {{ Number(row.credit) > 0 ? formatAccountingAmount(row.credit, currency) : '—' }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="border-t border-default font-semibold">
            <td colspan="2" class="py-2 pe-2 text-xs text-muted">جمع</td>
            <td class="py-2 px-2 text-end tabular-nums">{{ formatAccountingAmount(sumDecimalStrings(entries.map(e => e.debit)), currency) }}</td>
            <td class="py-2 ps-2 text-end tabular-nums">{{ formatAccountingAmount(sumDecimalStrings(entries.map(e => e.credit)), currency) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </FzRecordSection>
</template>
