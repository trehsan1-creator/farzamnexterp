<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  accountingError,
  buildAccountTree,
  createAccount,
  flattenAccountTree,
  formatScaledRialAsToman,
  getAccountGlCount,
  getLeafAccountBalances,
  rootTypeColor,
  rootTypeLabel,
  updateAccount,
  validateAccountDraft,
  type AccountingContext,
  type AccountRecord,
  type AccountTreeNode
} from '../../services/accountingService'
import { toPersianDigits } from '../../utils/localization'
import { translateAccountName, translateAccountType } from '../../utils/accountingLabels'

const props = defineProps<{
  context: AccountingContext
}>()

const emit = defineEmits<{
  refresh: []
  openLedger: [accountName: string]
}>()

const search = ref('')
const rootFilter = ref<string>('all')
const expanded = ref<Set<string>>(new Set())
const balances = ref<Record<string, string>>({})
const loadingBalances = ref(false)

const modalOpen = ref(false)
const editingAccount = ref<AccountRecord | null>(null)
const draftName = ref('')
const draftNumber = ref('')
const draftParent = ref('')
const draftIsGroup = ref(false)
const draftType = ref('general')
const draftDisabled = ref(false)
const draftGlCount = ref(0)
const saving = ref(false)
const modalError = ref('')

const rootFilterItems = [
  { value: 'all', label: 'همه گروه‌ها' },
  { value: 'Asset', label: 'دارایی‌ها' },
  { value: 'Liability', label: 'بدهی‌ها' },
  { value: 'Equity', label: 'حقوق مالکانه' },
  { value: 'Income', label: 'درآمدها' },
  { value: 'Expense', label: 'هزینه‌ها' }
]

const accountTypeItems = [
  { value: 'general', label: 'عمومی' },
  { value: 'Expense Account', label: 'حساب هزینه' },
  { value: 'Income Account', label: 'حساب درآمد' },
  { value: 'Cost of Goods Sold', label: 'بهای تمام‌شده' },
  { value: 'Receivable', label: 'دریافتنی' },
  { value: 'Payable', label: 'پرداختنی' },
  { value: 'Tax', label: 'مالیات' },
  { value: 'Equity', label: 'حقوق مالکانه' },
  { value: 'Chargeable', label: 'قابل شارژ / هزینه' },
  { value: 'Current Asset', label: 'دارایی جاری' },
  { value: 'Current Liability', label: 'بدهی جاری' }
]

const groupParentItems = computed(() =>
  props.context.accounts
    .filter(a => a.is_group === 1)
    .map(a => ({
      value: a.name,
      label: a.account_number
        ? `${toPersianDigits(a.account_number)} — ${translateAccountName(a.account_name)}`
        : translateAccountName(a.account_name),
      description: rootTypeLabel(a.root_type)
    }))
)

const filteredAccounts = computed(() => {
  if (rootFilter.value === 'all') return props.context.accounts
  return props.context.accounts.filter(a => a.root_type === rootFilter.value)
})

const treeRoots = computed(() => buildAccountTree(filteredAccounts.value, balances.value))
const visibleNodes = computed(() => flattenAccountTree(treeRoots.value, expanded.value, search.value))

async function loadBalances() {
  if (!props.context.company) return
  loadingBalances.value = true
  try {
    balances.value = await getLeafAccountBalances(props.context.company)
  } finally {
    loadingBalances.value = false
  }
}

watch(() => props.context.company, () => {
  const roots = props.context.accounts.filter(a => !a.parent_account).map(a => a.name)
  expanded.value = new Set(roots)
  void loadBalances()
}, { immediate: true })

function toggleNode(name: string) {
  const next = new Set(expanded.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  expanded.value = next
}

function expandAll() {
  expanded.value = new Set(props.context.accounts.filter(a => a.is_group === 1).map(a => a.name))
}

function collapseAll() {
  expanded.value = new Set(props.context.accounts.filter(a => !a.parent_account).map(a => a.name))
}

function openCreate(parentAccount?: string) {
  editingAccount.value = null
  draftName.value = ''
  draftNumber.value = ''
  draftParent.value = parentAccount || groupParentItems.value[0]?.value || ''
  draftIsGroup.value = false
  draftType.value = 'general'
  draftDisabled.value = false
  draftGlCount.value = 0
  modalError.value = ''
  modalOpen.value = true
}

async function openEdit(node: AccountTreeNode) {
  editingAccount.value = node
  draftName.value = node.account_name
  draftNumber.value = node.account_number || ''
  draftParent.value = node.parent_account || ''
  draftIsGroup.value = node.is_group === 1
  draftType.value = node.account_type || 'general'
  draftDisabled.value = node.disabled === 1
  draftGlCount.value = 0
  modalError.value = ''
  modalOpen.value = true
  if (node.is_group === 0) {
    draftGlCount.value = await getAccountGlCount(node.name).catch(() => 0)
  }
}

async function saveDraft() {
  if (saving.value) return
  modalError.value = ''
  const issues = validateAccountDraft(
    {
      account_name: draftName.value,
      parent_account: draftParent.value,
      account_number: draftNumber.value
    },
    props.context.accounts,
    editingAccount.value?.name
  )
  if (issues.length) {
    modalError.value = issues.join(' ')
    return
  }
  saving.value = true
  try {
    if (editingAccount.value) {
      await updateAccount(editingAccount.value.name, {
        account_name: draftName.value.trim(),
        account_number: draftNumber.value.trim() || null,
        account_type: draftType.value === 'general' ? null : (draftType.value || null),
        disabled: draftDisabled.value ? 1 : 0
      })
    } else {
      await createAccount({
        company: props.context.company,
        account_name: draftName.value,
        account_number: draftNumber.value,
        parent_account: draftParent.value,
        is_group: draftIsGroup.value ? 1 : 0,
        account_type: draftType.value === 'general' ? undefined : (draftType.value || undefined),
        account_currency: props.context.currency
      })
    }
    modalOpen.value = false
    emit('refresh')
    void loadBalances()
  } catch (error) {
    modalError.value = accountingError(error, 'ذخیره حساب انجام نشد.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-3" data-testid="accounting-coa-tree">
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="جستجوی نام یا کد حساب…"
          class="w-full sm:w-64"
          :ui="{ base: 'min-h-10' }"
        />
        <USelect v-model="rootFilter" :items="rootFilterItems" class="min-h-10 w-40" :ui="{ content: 'z-60' }" />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton color="neutral" variant="ghost" size="xs" @click="expandAll">باز کردن همه</UButton>
        <UButton color="neutral" variant="ghost" size="xs" @click="collapseAll">بستن همه</UButton>
        <UButton
          v-if="context.permissions.canCreateAccount"
          color="primary"
          size="sm"
          icon="i-lucide-plus"
          class="fz-touch-target"
          data-testid="coa-new-btn"
          @click="openCreate()"
        >
          حساب جدید
        </UButton>
      </div>
    </div>

    <p class="text-xs text-muted">
      برای ایجاد حساب بانکی، صندوق یا تنخواه جدید از بخش
      <RouterLink :to="{ name: 'treasury', query: { tab: 'accounts' } }" class="text-primary hover:underline">خزانه‌داری</RouterLink>
      استفاده کنید تا حساب تکراری ایجاد نشود.
    </p>

    <div class="overflow-hidden rounded-fz-panel border border-default bg-default">
      <div v-if="!visibleNodes.length" class="p-6 text-center text-sm text-muted">
        حسابی با این فیلتر یافت نشد.
      </div>
      <ul v-else class="divide-y divide-default">
        <li
          v-for="node in visibleNodes"
          :key="node.name"
          class="flex flex-wrap items-center gap-2 px-3 py-2.5 transition-colors hover:bg-[var(--ui-bg-muted)]"
          :style="{ paddingInlineStart: `${Math.min(node.depth, 5) * 1.15 + 0.75}rem` }"
        >
          <button
            v-if="node.is_group === 1"
            type="button"
            class="flex size-7 shrink-0 items-center justify-center rounded-fz-control text-muted hover:bg-[var(--ui-bg-elevated)] hover:text-highlighted"
            :aria-label="expanded.has(node.name) ? 'بستن گروه' : 'باز کردن گروه'"
            @click="toggleNode(node.name)"
          >
            <UIcon :name="expanded.has(node.name) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-left'" class="size-4" />
          </button>
          <span v-else class="inline-flex size-7 shrink-0 items-center justify-center text-muted">
            <UIcon name="i-lucide-minus" class="size-3.5 opacity-45" />
          </span>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span v-if="node.account_number" class="rounded bg-[var(--ui-bg-muted)] px-1.5 py-0.5 text-xs tabular-nums text-muted">
                {{ toPersianDigits(node.account_number) }}
              </span>
              <span class="truncate text-sm" :class="node.is_group === 1 ? 'font-semibold text-highlighted' : 'text-default'">
                {{ translateAccountName(node.account_name) }}
              </span>
              <UBadge :color="rootTypeColor(node.root_type)" variant="subtle" size="xs">{{ rootTypeLabel(node.root_type) }}</UBadge>
              <UBadge v-if="node.account_type" color="neutral" variant="soft" size="xs">{{ translateAccountType(node.account_type) }}</UBadge>
              <UBadge v-if="node.disabled === 1" color="neutral" variant="outline" size="xs">غیرفعال</UBadge>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <span class="text-xs font-medium tabular-nums" :class="node.totalBalanceRial < 0n ? 'text-error' : node.hasBalance ? 'text-highlighted' : 'text-muted'">
              <bdi dir="ltr">{{ loadingBalances ? '…' : formatScaledRialAsToman(node.totalBalanceRial) }}</bdi>
            </span>

            <UButton
              v-if="node.is_group === 0"
              icon="i-lucide-book-open"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="مشاهده گردش حساب"
              @click="emit('openLedger', node.name)"
            />
            <UButton
              v-if="node.is_group === 1 && context.permissions.canCreateAccount"
              icon="i-lucide-plus"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="افزودن زیرحساب"
              @click="openCreate(node.name)"
            />
            <UButton
              v-if="context.permissions.canWriteAccount"
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="ویرایش حساب"
              @click="openEdit(node)"
            />
          </div>
        </li>
      </ul>
    </div>

    <UModal
      v-model:open="modalOpen"
      :title="editingAccount ? `ویرایش حساب: ${editingAccount.account_name}` : 'تعریف حساب جدید'"
      description="ساختار حساب‌ها در Chart of Accounts استاندارد ERPNext ذخیره می‌شود."
      :ui="{ content: 'sm:max-w-lg' }"
    >
      <template #body>
        <div class="space-y-3.5">
          <UAlert v-if="modalError" role="alert" color="error" variant="subtle" :description="modalError" />
          <UAlert
            v-if="editingAccount && draftGlCount > 0"
            color="warning"
            variant="subtle"
            :description="`این حساب دارای ${toPersianDigits(draftGlCount)} ثبت در دفتر کل است؛ حذف یا تغییر غیرمجاز آن در ERPNext مسدود می‌شود.`"
          />

          <UFormField label="نام حساب" required>
            <UInput v-model="draftName" maxlength="140" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField label="کد حساب (اختیاری)">
            <UInput v-model="draftNumber" dir="ltr" maxlength="40" placeholder="مثلاً 6101" class="w-full" :ui="{ base: 'min-h-11' }" />
          </UFormField>
          <UFormField v-if="!editingAccount" label="حساب والد (گروه)" required>
            <USelectMenu
              v-model="draftParent"
              :items="groupParentItems"
              value-key="value"
              label-key="label"
              class="min-h-11 w-full"
              :ui="{ content: 'z-70' }"
            />
          </UFormField>
          <UFormField label="نوع حساب">
            <USelect v-model="draftType" :items="accountTypeItems" class="min-h-11 w-full" :ui="{ content: 'z-70' }" />
          </UFormField>
          <USwitch v-if="!editingAccount" v-model="draftIsGroup" label="حساب گروهی (سرفصل دارای زیرمجموعه)" />
          <USwitch v-if="editingAccount" v-model="draftDisabled" label="غیرفعال کردن حساب" :disabled="draftGlCount > 0" />
        </div>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="outline" class="fz-touch-target" :disabled="saving" @click="modalOpen = false">انصراف</UButton>
          <UButton color="primary" class="fz-touch-target" :loading="saving" @click="saveDraft">ذخیره حساب</UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
