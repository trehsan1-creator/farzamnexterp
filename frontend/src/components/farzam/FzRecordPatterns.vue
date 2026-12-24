<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import FzConfirmDialog from './FzConfirmDialog.vue'
import FzInfoItem from './FzInfoItem.vue'
import FzListActions from './FzListActions.vue'
import FzRecordHeader from './FzRecordHeader.vue'
import FzRecordSection from './FzRecordSection.vue'
import FzViewToggle from './FzViewToggle.vue'

const view = ref<'table' | 'card'>('table')
const readout = ref('')
const confirmOpen = ref(false)
const confirmBusy = ref(false)
const confirmError = ref('')
let timer: ReturnType<typeof setTimeout> | undefined

function confirmDelete() {
  confirmBusy.value = true
  confirmError.value = ''
  timer = setTimeout(() => {
    confirmBusy.value = false
    confirmOpen.value = false
    readout.value = 'نمونهٔ تأیید حذف پذیرفته شد.'
  }, 450)
}

onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
</script>

<template>
  <section class="fz-panel" data-testid="record-patterns">
    <div class="flex flex-wrap items-center justify-between gap-3 p-4">
      <h2 class="fz-panel-title"><UIcon name="i-lucide-contact" />الگوهای پرونده و فهرست</h2>
      <FzViewToggle v-model="view" />
    </div>
    <div class="grid gap-4 p-4">
      <FzRecordHeader title="نام نمونهٔ طرف حساب">
        <template #badges>
          <UBadge color="primary" variant="subtle">حقوقی</UBadge>
          <UBadge color="success" variant="subtle">فعال</UBadge>
        </template>
        <template #subtitle>کد نمونه: <bdi dir="ltr">SAMPLE-001</bdi></template>
        <template #actions>
          <UTooltip text="ویرایش نمونه">
            <UButton icon="i-lucide-pencil" aria-label="ویرایش نمونه" color="neutral" variant="outline" size="sm"
              class="fz-touch-target justify-center" @click="readout = 'نمونه: ویرایش'" />
          </UTooltip>
          <UDropdownMenu :items="[[{ label: 'بازگشت نمونه', icon: 'i-lucide-chevron-right', onSelect: () => { readout = 'نمونه: بازگشت' } }]]">
            <UButton icon="i-lucide-ellipsis" aria-label="عملیات نمونه" color="neutral" variant="ghost" size="sm"
              class="fz-touch-target justify-center" />
          </UDropdownMenu>
        </template>
      </FzRecordHeader>

      <FzRecordSection title="اطلاعات هویتی و ثبتی" icon="i-lucide-id-card">
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <FzInfoItem label="کد نمونه"><bdi dir="ltr" class="tabular-nums">SAMPLE-001</bdi></FzInfoItem>
          <FzInfoItem label="نوع">حقوقی</FzInfoItem>
          <FzInfoItem label="شناسهٔ ملی"><bdi dir="ltr" class="tabular-nums">۰۰۱۲۳۴۵۶۷۸۱</bdi></FzInfoItem>
          <FzInfoItem label="شماره اقتصادی"><bdi dir="ltr" class="tabular-nums">۱۰۳۸۰۵۵۷۹۹۳</bdi></FzInfoItem>
        </dl>
      </FzRecordSection>

      <div class="flex flex-wrap items-center justify-between gap-3 rounded-fz-panel border border-default bg-[var(--ui-bg-muted)] p-3">
        <span class="text-sm text-muted">عملیات سریع فهرست با Tooltip و نام دسترس‌پذیر</span>
        <FzListActions view-label="مشاهده نمونه" edit-label="ویرایش نمونه" delete-label="حذف نمونه" can-delete
          @view="readout = 'نمونه: مشاهده'" @edit="readout = 'نمونه: ویرایش'" @delete="confirmOpen = true" />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-muted">نوع نمایش: {{ view === 'table' ? 'جدولی' : 'کارتی' }}</p>
        <UButton color="error" variant="outline" icon="i-lucide-trash" class="fz-touch-target" @click="confirmOpen = true">
          نمونهٔ تأیید حذف
        </UButton>
      </div>
      <p v-if="readout" role="status" class="text-sm text-muted" data-testid="record-pattern-readout">{{ readout }}</p>
    </div>
    <FzConfirmDialog v-model:open="confirmOpen" title="حذف نمونه" description="این پنجره الگوی تأیید صریح عملیات حذف است."
      confirm-label="حذف نمونه" :loading="confirmBusy" :error="confirmError" error-title="خطا در حذف نمونه" @confirm="confirmDelete" />
  </section>
</template>
