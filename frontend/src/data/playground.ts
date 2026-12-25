export type SectionId = 'overview' | 'colors' | 'typography' | 'components' | 'data' | 'brand' | 'motion' | 'lab'

export interface PlaygroundSection {
  id: SectionId
  label: string
  description: string
  icon: string
}

export const PLAYGROUND_SECTIONS: PlaygroundSection[] = [
  {
    id: 'overview',
    label: 'نمای کلی',
    description: 'اصول Fluid Luxury و نقش رنگ‌ها در فضای کار',
    icon: 'i-lucide-layers'
  },
  {
    id: 'colors',
    label: 'پالت و تضاد رنگ',
    description: 'خنثی‌ها، سرمه‌ای Petrol، Accent محدود و وضعیت‌های مستقل',
    icon: 'i-lucide-palette'
  },
  {
    id: 'typography',
    label: 'تایپوگرافی Peyda',
    description: 'وزن‌ها، متن ترکیبی فارسی/انگلیسی، اعداد و شناسه‌های LTR',
    icon: 'i-lucide-type'
  },
  {
    id: 'components',
    label: 'کامپوننت‌های Nuxt UI',
    description: 'دکمه‌ها، فرم‌ها، تب‌ها، وضعیت‌ها، منو و پنجره‌های بازشو',
    icon: 'i-lucide-component'
  },
  {
    id: 'data',
    label: 'جدول، تاریخ و مبلغ',
    description: 'جدول، تقویم شمسی و نمونهٔ ورودی مبلغ و موبایل',
    icon: 'i-lucide-table-2'
  },
  {
    id: 'brand',
    label: 'دارایی‌های برند',
    description: 'نسخه‌های اصلی لوگو روی سطح روشن و تاریک',
    icon: 'i-lucide-smartphone'
  },
  {
    id: 'motion',
    label: 'حرکت و انتقال‌ها',
    description: 'توکن‌های Fluid Motion، نمایش زندهٔ ظاهر شدن محتوا، اسکلتون بارگیری و انتقال ردیف‌ها',
    icon: 'i-lucide-activity'
  },
  {
    id: 'lab',
    label: 'آزمایشگاه بصری',
    description: 'مقایسه نور، بافت و شفافیت در پوسته فرزام',
    icon: 'i-lucide-flask-conical'
  }
]

export interface SwatchItem {
  name: string
  token: string
  role: string
}

export const NEUTRAL_SWATCHES: SwatchItem[] = [
  { name: 'Workspace Surface', token: '--fz-surface', role: 'کارت‌ها و سطوح اصلی' },
  { name: 'Workspace Canvas', token: '--fz-canvas', role: 'بوم فضای کار در تم فعال' },
  { name: 'Elevated Surface', token: '--ui-bg-elevated', role: 'پس‌زمینه کنترل‌ها و hover' },
  { name: 'Hairline Border', token: '--ui-border', role: 'خطوط جداکننده ظریف' },
  { name: 'Text Muted', token: '--ui-text-muted', role: 'متن راهنما و برچسب ثانویه' },
  { name: 'Text Body', token: '--ui-text', role: 'متن اصلی بدنه' }
]

export const PETROL_SWATCHES: SwatchItem[] = [
  { name: 'Petrol 950', token: '--color-petrol-950', role: 'بوم Obsidian در تم تاریک' },
  { name: 'Petrol 900', token: '--color-petrol-900', role: 'ناوبری اصلی و دکمه Primary' },
  { name: 'Petrol 800', token: '--color-petrol-800', role: 'نور زمینهٔ ناوبری' },
  { name: 'Petrol 700', token: '--color-petrol-700', role: 'لایهٔ میانی طیف Petrol' },
  { name: 'Petrol 500', token: '--color-petrol-500', role: 'تاکید ملایم ثانویه' },
  { name: 'Petrol 100', token: '--color-petrol-100', role: 'دکمه Primary در Dark Mode' }
]

export const ACCENT_SWATCHES: SwatchItem[] = [
  { name: 'Brand Accent', token: '--color-farzam-accent', role: 'فقط نشانگر ظریف ردیف فعال/برند (<۵٪)' },
  { name: 'Accent Deep', token: '--color-farzam-accent-deep', role: 'اقدام برجستهٔ منتخب با متن سفید' }
]

export const SEMANTIC_SWATCHES: SwatchItem[] = [
  { name: 'Success', token: '--ui-success', role: 'موفقیت (مستقل از برند)' },
  { name: 'Info', token: '--ui-info', role: 'اطلاعات و راهنما' },
  { name: 'Warning', token: '--ui-warning', role: 'هشدار با کنتراست AA (متمایز از نارنجی برند)' },
  { name: 'Error', token: '--ui-error', role: 'خطا / عملیات حساس' }
]

export const PEYDA_WEIGHTS = [
  { weight: 200, label: 'ExtraLight — ۲۰۰' },
  { weight: 300, label: 'Light — ۳۰۰' },
  { weight: 400, label: 'Regular — ۴۰۰' },
  { weight: 500, label: 'Medium — ۵۰۰' },
  { weight: 600, label: 'SemiBold — ۶۰۰' },
  { weight: 700, label: 'Bold — ۷۰۰' },
  { weight: 800, label: 'ExtraBold — ۸۰۰' }
]

export interface SampleRow {
  code: string
  label: string
  category: string
  status: 'فعال' | 'در انتظار' | 'غیرفعال'
  amountRial: number
}

// Generic placeholder rows purely to test UTable styling, RTL alignment and Rial/Toman display.
export const SAMPLE_ROWS: SampleRow[] = [
  { code: 'SAMPLE-001', label: 'رکورد آزمایشی الف', category: 'دسته نمونه ۱', status: 'فعال', amountRial: 148500000 },
  { code: 'SAMPLE-002', label: 'رکورد آزمایشی ب', category: 'دسته نمونه ۲', status: 'در انتظار', amountRial: 32000000 },
  { code: 'SAMPLE-003', label: 'رکورد آزمایشی پ', category: 'دسته نمونه ۱', status: 'فعال', amountRial: 87400000 },
  { code: 'SAMPLE-004', label: 'رکورد آزمایشی ت', category: 'دسته نمونه ۳', status: 'غیرفعال', amountRial: 15000000 }
]
