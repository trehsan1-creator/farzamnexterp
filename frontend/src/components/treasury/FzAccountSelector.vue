<script setup lang="ts">
import { computed } from 'vue'
import FzBankLogo from '../farzam/FzBankLogo.vue'
import {
  formatTreasuryAmount,
  type LiquidAccount,
  type TreasuryBankAccount
} from '../../services/treasuryService'

const props = withDefaults(defineProps<{
  accounts: LiquidAccount[]
  bankAccounts?: TreasuryBankAccount[]
  label?: string
  placeholder?: string
  excludeAccount?: string
  disabled?: boolean
  required?: boolean
  showBalance?: boolean
}>(), {
  bankAccounts: () => [],
  label: 'حساب',
  placeholder: 'انتخاب حساب بانکی یا صندوق',
  excludeAccount: '',
  disabled: false,
  required: false,
  showBalance: true
})

const modelValue = defineModel<string>({ default: '' })

const bankByGl = computed(() => {
  const map = new Map<string, TreasuryBankAccount>()
  for (const ba of props.bankAccounts) {
    if (ba.account) map.set(ba.account, ba)
  }
  return map
})

const items = computed(() => props.accounts
  .filter(acc => acc.is_group === 0 && acc.disabled === 0 && acc.name !== props.excludeAccount)
  .map(acc => {
    const linked = bankByGl.value.get(acc.name)
    const displayName = linked?.account_name || acc.account_name || acc.name
    const typeLabel = acc.account_type === 'Bank' ? 'بانک' : 'صندوق'
    return {
      value: acc.name,
      label: displayName,
      description: `${linked?.bank ? `${linked.bank} · ` : ''}${typeLabel}`,
      bankName: linked?.bank || (acc.account_type === 'Bank' ? displayName : ''),
      kind: (acc.account_type === 'Bank' ? 'bank' : 'cash') as 'bank' | 'cash',
      balance: props.showBalance ? formatTreasuryAmount(acc.balance_rial, acc.account_currency || 'IRR') : ''
    }
  }))

const selectedItem = computed(() => items.value.find(item => item.value === modelValue.value))
</script>

<template>
  <UFormField :label="label" :required="required" class="min-w-0">
    <USelectMenu
      v-model="modelValue"
      :items="items"
      value-key="value"
      label-key="label"
      :placeholder="placeholder"
      :disabled="disabled || !items.length"
      class="min-h-11 w-full"
      :ui="{ content: 'z-70' }"
    >
      <template #leading>
        <FzBankLogo
          v-if="selectedItem"
          :bank-name="selectedItem.bankName"
          :kind="selectedItem.kind"
          size="xs"
        />
        <UIcon v-else name="i-lucide-landmark" class="size-4 text-muted" aria-hidden="true" />
      </template>

      <template #item="{ item }">
        <div class="flex w-full min-w-0 items-center gap-2.5 py-0.5">
          <FzBankLogo :bank-name="item.bankName" :kind="item.kind" size="sm" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium text-highlighted">{{ item.label }}</p>
            <p class="truncate text-xs text-muted">{{ item.description }}</p>
          </div>
          <span v-if="item.balance" class="shrink-0 text-xs font-medium tabular-nums text-muted">{{ item.balance }}</span>
        </div>
      </template>
    </USelectMenu>
    <template v-if="selectedItem && showBalance" #help>
      <span class="text-xs text-muted">مانده دفتری فعلی: <strong class="tabular-nums text-highlighted">{{ selectedItem.balance }}</strong></span>
    </template>
  </UFormField>
</template>
