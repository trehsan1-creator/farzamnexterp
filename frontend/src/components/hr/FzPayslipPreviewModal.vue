<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  slipName: string
}>()

const open = defineModel<boolean>('open', { default: false })

const zoom = ref(90)
const loading = ref(false)
const errorText = ref('')

const previewUrl = computed(() =>
  props.slipName ? `/__farzam_payslip/${encodeURIComponent(props.slipName)}?format=html` : ''
)
const pdfUrl = computed(() =>
  props.slipName ? `/__farzam_payslip/${encodeURIComponent(props.slipName)}?format=pdf` : ''
)

watch(open, (isOpen) => {
  if (isOpen) {
    errorText.value = ''
    loading.value = true
  }
})

async function downloadPdf() {
  if (!pdfUrl.value) return
  errorText.value = ''
  try {
    const resp = await fetch(pdfUrl.value, { credentials: 'include' })
    if (!resp.ok) {
      const data = await resp.json().catch(() => null)
      errorText.value = data?.error || 'دریافت فایل PDF فیش حقوقی انجام نشد.'
      return
    }
    const blob = await resp.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Farzam-Payslip-${props.slipName.replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } catch {
    errorText.value = 'خطا در برقراری ارتباط برای دریافت PDF.'
  }
}

function printPreview() {
  const frame = document.getElementById('fz-payslip-iframe') as HTMLIFrameElement | null
  frame?.contentWindow?.print()
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="پیش‌نمایش فیش حقوقی فرزام"
    :description="slipName"
    :ui="{ content: 'sm:max-w-4xl' }"
    data-testid="payslip-preview-modal"
  >
    <template #body>
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <UButton icon="i-lucide-zoom-out" color="neutral" variant="outline" size="xs" @click="zoom = Math.max(50, zoom - 10)" />
            <span class="min-w-10 text-center text-xs tabular-nums">{{ zoom }}%</span>
            <UButton icon="i-lucide-zoom-in" color="neutral" variant="outline" size="xs" @click="zoom = Math.min(130, zoom + 10)" />
          </div>
          <div class="flex items-center gap-2">
            <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-printer" @click="printPreview">چاپ</UButton>
            <UButton color="primary" size="sm" icon="i-lucide-file-down" @click="downloadPdf">دریافت PDF</UButton>
          </div>
        </div>

        <UAlert v-if="errorText" role="alert" color="error" variant="subtle" :description="errorText" />

        <div class="flex justify-center overflow-x-hidden rounded-fz-panel border border-default bg-slate-100 p-3 dark:bg-slate-900">
          <div :style="{ width: `${zoom}%`, minWidth: 'min(100%, 42rem)' }" class="shrink-0 overflow-hidden rounded bg-white shadow">
            <iframe
              v-if="open && previewUrl"
              id="fz-payslip-iframe"
              :src="previewUrl"
              title="پیش‌نمایش فیش حقوقی"
              class="h-[70vh] w-full border-0 bg-white"
              @load="loading = false"
            />
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full items-center justify-between">
        <p class="text-xs text-muted">فیش محرمانه با فونت اصلی Peyda و قالب آفلاین واحد تولید می‌شود.</p>
        <UButton color="neutral" variant="outline" @click="open = false">بستن</UButton>
      </div>
    </template>
  </UModal>
</template>
