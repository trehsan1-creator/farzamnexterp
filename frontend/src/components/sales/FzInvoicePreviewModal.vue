<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  buildSignatureInvoiceUrl,
  defaultSignatureInvoiceOptions,
  downloadSignatureInvoicePdf,
  type InvoiceSerialMode,
  type InvoiceUnit,
  type SignatureInvoiceOptions
} from '../../services/signatureInvoiceService'

const props = defineProps<{
  invoiceName: string
  externalError?: string
}>()
const emit = defineEmits<{ retryPdf: [] }>()
const open = defineModel<boolean>('open', { default: false })

const options = ref<SignatureInvoiceOptions>(defaultSignatureInvoiceOptions())
const settingsOpen = ref(false)
const htmlContent = ref('')
const loading = ref(false)
const loadError = ref('')
const downloading = ref(false)
const downloadError = ref('')
const downloadSuccess = ref('')
const zoom = ref(100)
let fetchToken = 0

const activeDownloadError = computed(() => downloadError.value || props.externalError || '')

const serialModeOptions: { value: InvoiceSerialMode; label: string }[] = [
  { value: 'auto', label: 'خودکار (توصیه‌شده)' },
  { value: 'inline', label: 'درون جدول اقلام' },
  { value: 'appendix', label: 'در صفحهٔ پیوست' },
  { value: 'none', label: 'بدون نمایش سریال' }
]
const unitOptions: { value: InvoiceUnit; label: string }[] = [
  { value: 'تومان', label: 'تومان' },
  { value: 'ریال', label: 'ریال' }
]

const toggleItems: { key: keyof Pick<SignatureInvoiceOptions, 'payment' | 'words' | 'remarks' | 'settlement' | 'signatures' | 'terms'>; label: string }[] = [
  { key: 'words', label: 'مبلغ نهایی به حروف' },
  { key: 'settlement', label: 'وضعیت تسویه و مانده' },
  { key: 'payment', label: 'اطلاعات بانکی (در صورت وجود)' },
  { key: 'remarks', label: 'توضیحات فاکتور' },
  { key: 'terms', label: 'شرایط پرداخت و فروش' },
  { key: 'signatures', label: 'کادر مهر و امضا' }
]

const iframeStyle = computed(() => ({
  transform: `scale(${zoom.value / 100})`,
  transformOrigin: 'top center',
  width: '210mm',
  minHeight: '297mm'
}))

async function loadPreview() {
  if (!open.value || !props.invoiceName) return
  const token = ++fetchToken
  loading.value = true
  loadError.value = ''
  downloadError.value = ''
  downloadSuccess.value = ''
  try {
    const url = buildSignatureInvoiceUrl(props.invoiceName, 'html', options.value)
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'text/html, application/json' }
    })
    if (token !== fetchToken) return
    if (!response.ok) {
      let message = 'بارگیری پیش‌نمایش فاکتور انجام نشد.'
      try {
        const data = await response.json() as { error?: string }
        if (data?.error) message = data.error
      } catch {
        if (response.status === 401) message = 'نشست شما منقضی شده است. دوباره وارد شوید.'
        else if (response.status === 403) message = 'مجوز مشاهده یا چاپ این فاکتور فروش را ندارید.'
      }
      htmlContent.value = ''
      loadError.value = message
      return
    }
    htmlContent.value = await response.text()
  } catch {
    if (token === fetchToken) {
      htmlContent.value = ''
      loadError.value = 'ارتباط با سرویس صدور فاکتور برقرار نشد.'
    }
  } finally {
    if (token === fetchToken) loading.value = false
  }
}

watch([open, () => props.invoiceName], ([isOpen]) => {
  if (isOpen) {
    zoom.value = typeof window !== 'undefined' && window.innerWidth < 768 ? 44 : 90
    void loadPreview()
  } else {
    settingsOpen.value = false
  }
})

watch(options, () => {
  if (open.value) void loadPreview()
}, { deep: true })

async function handleDownloadPdf() {
  if (downloading.value || !props.invoiceName) return
  downloading.value = true
  downloadError.value = ''
  downloadSuccess.value = ''
  try {
    const filename = await downloadSignatureInvoicePdf(props.invoiceName, options.value)
    downloadSuccess.value = `فایل ${filename} دریافت شد.`
  } catch (error) {
    downloadError.value = error instanceof Error ? error.message : 'دریافت فایل PDF انجام نشد.'
  } finally {
    downloading.value = false
  }
}

function handlePrint() {
  if (!htmlContent.value) return
  // Open print inside a clean blank window using the exact rendered HTML to avoid dark-mode app CSS interference.
  const win = window.open('', '_blank', 'noopener,noreferrer,width=900,height=1100')
  if (!win) {
    downloadError.value = 'مرورگر پنجرهٔ چاپ را مسدود کرد. لطفاً از دکمهٔ «دریافت PDF» استفاده کنید.'
    return
  }
  win.document.open()
  win.document.write(htmlContent.value)
  win.document.close()
  win.addEventListener('load', () => {
    win.focus()
    win.print()
  })
}

function changeZoom(delta: number) {
  zoom.value = Math.min(130, Math.max(35, zoom.value + delta))
}

function resetOptions() {
  options.value = defaultSignatureInvoiceOptions()
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="`پیش‌نمایش فاکتور فروش`"
    :description="invoiceName"
    :ui="{ content: 'w-[calc(100vw-1rem)] sm:max-w-5xl max-h-[94dvh] flex flex-col', body: 'p-0 sm:p-0 flex-1 min-h-0 flex flex-col', footer: 'p-3 sm:px-4' }"
    data-testid="invoice-preview-modal"
  >
    <template #body>
      <!-- Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-[var(--ui-bg-muted)] px-3 py-2 sm:px-4">
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            size="sm"
            color="primary"
            icon="i-lucide-file-down"
            class="fz-touch-target"
            :loading="downloading"
            :disabled="loading || Boolean(loadError)"
            data-testid="invoice-download-pdf"
            @click="handleDownloadPdf"
          >
            دریافت PDF
          </UButton>
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-printer"
            class="fz-touch-target"
            :disabled="loading || !htmlContent"
            data-testid="invoice-print-btn"
            @click="handlePrint"
          >
            چاپ
          </UButton>
          <UButton
            size="sm"
            color="neutral"
            :variant="settingsOpen ? 'soft' : 'ghost'"
            icon="i-lucide-sliders-horizontal"
            class="fz-touch-target"
            :aria-expanded="settingsOpen"
            data-testid="invoice-settings-toggle"
            @click="settingsOpen = !settingsOpen"
          >
            تنظیمات خروجی
          </UButton>
        </div>

        <div class="flex items-center gap-1" dir="ltr">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-zoom-out"
            class="size-9 justify-center"
            aria-label="کوچک‌نمایی"
            @click="changeZoom(-10)"
          />
          <span class="min-w-10 text-center text-xs font-medium tabular-nums text-muted">{{ zoom }}%</span>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-zoom-in"
            class="size-9 justify-center"
            aria-label="بزرگ‌نمایی"
            @click="changeZoom(10)"
          />
        </div>
      </div>

      <!-- Alerts -->
      <div v-if="activeDownloadError || downloadSuccess" class="border-b border-default px-3 py-2 sm:px-4">
        <UAlert v-if="activeDownloadError" role="alert" color="error" variant="subtle" :description="activeDownloadError" data-testid="invoice-pdf-error">
          <template #actions>
            <UButton size="xs" color="error" variant="outline" @click="externalError && !downloadError ? emit('retryPdf') : handleDownloadPdf()">تلاش دوباره</UButton>
          </template>
        </UAlert>
        <p v-else-if="downloadSuccess" role="status" class="text-xs font-medium text-success">{{ downloadSuccess }}</p>
      </div>

      <!-- Output Settings Panel (visual-only; never hides legal fields or watermarks) -->
      <div
        v-if="settingsOpen"
        class="border-b border-default bg-[var(--ui-bg-elevated)] px-3 py-3 sm:px-4"
        data-testid="invoice-settings-panel"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2">
          <p class="text-xs font-semibold text-highlighted">تنظیمات نمایشی خروجی (بدون تغییر در مبالغ، مالیات و مهر وضعیت)</p>
          <UButton size="xs" color="neutral" variant="ghost" @click="resetOptions">بازگردانی پیش‌فرض</UButton>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <UFormField label="نمایش سریال / IMEI">
            <USelect
              v-model="options.serials"
              :items="serialModeOptions"
              class="min-h-10 w-full"
              :ui="{ content: 'z-70' }"
              data-testid="invoice-opt-serials"
            />
          </UFormField>
          <UFormField label="واحد نمایش مبالغ">
            <USelect
              v-model="options.unit"
              :items="unitOptions"
              class="min-h-10 w-full"
              :ui="{ content: 'z-70' }"
              data-testid="invoice-opt-unit"
            />
          </UFormField>
          <div class="grid grid-cols-2 gap-x-4 gap-y-2 sm:col-span-2">
            <USwitch
              v-for="item in toggleItems"
              :key="item.key"
              v-model="options[item.key]"
              :label="item.label"
              size="sm"
              :data-testid="`invoice-opt-${item.key}`"
            />
          </div>
        </div>
      </div>

      <!-- Canvas (always white paper inside sandboxed iframe regardless of dark/light app theme) -->
      <div class="min-h-0 flex-1 overflow-auto bg-slate-200/80 p-3 dark:bg-slate-900/80 sm:p-5">
        <div v-if="loading" role="status" class="flex min-h-72 flex-col items-center justify-center gap-3 text-sm text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-primary" aria-hidden="true" />
          <span>در حال آماده‌سازی پیش‌نمایش فاکتور…</span>
        </div>

        <div v-else-if="loadError" class="mx-auto max-w-md space-y-3 py-8">
          <UAlert role="alert" title="خطا در نمایش فاکتور" :description="loadError" color="error" variant="subtle" />
          <UButton color="neutral" variant="outline" class="fz-touch-target" @click="loadPreview">تلاش دوباره</UButton>
        </div>

        <div v-else-if="htmlContent" class="flex justify-center overflow-x-hidden" :style="{ minHeight: `calc(297mm * ${zoom / 100})` }">
          <iframe
            title="پیش‌نمایش فاکتور فروش فرزام"
            sandbox="allow-same-origin"
            :srcdoc="htmlContent"
            class="block shrink-0 border-0 bg-white shadow-xl ring-1 ring-black/10"
            :style="iframeStyle"
            data-testid="invoice-preview-iframe"
          />
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-between gap-2 text-xs text-muted">
        <span class="hidden sm:inline">پیش‌نمایش و PDF از یک قالب واحد و کاملاً آفلاین تولید می‌شوند.</span>
        <UButton color="neutral" variant="outline" class="ms-auto fz-touch-target" @click="open = false">بستن</UButton>
      </div>
    </template>
  </UModal>
</template>
