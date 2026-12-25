export interface BankVisualEntry {
  slug: string
  labelFa: string
  labelEn: string
  logoPath: string
  aliases: string[]
}

/**
 * Decoupled visual registry mapping Iranian bank names/aliases to local offline SVG logos.
 * This list never defines active company accounts — real accounts always come from ERPNext.
 */
export const IRANIAN_BANK_LOGOS: readonly BankVisualEntry[] = [
  { slug: 'melli', labelFa: 'بانک ملی ایران', labelEn: 'Bank Melli Iran', logoPath: '/brand/banks/melli.svg', aliases: ['ملی', 'بانک ملی', 'بانك ملي', 'melli', 'bmi', 'meli'] },
  { slug: 'mellat', labelFa: 'بانک ملت', labelEn: 'Bank Mellat', logoPath: '/brand/banks/mellat.svg', aliases: ['ملت', 'بانک ملت', 'mellat'] },
  { slug: 'tejarat', labelFa: 'بانک تجارت', labelEn: 'Bank Tejarat', logoPath: '/brand/banks/tejarat.svg', aliases: ['تجارت', 'بانک تجارت', 'tejarat'] },
  { slug: 'saderat', labelFa: 'بانک صادرات ایران', labelEn: 'Bank Saderat Iran', logoPath: '/brand/banks/saderat.svg', aliases: ['صادرات', 'بانک صادرات', 'saderat', 'bsi'] },
  { slug: 'sepah', labelFa: 'بانک سپه', labelEn: 'Bank Sepah', logoPath: '/brand/banks/sepah.svg', aliases: ['سپه', 'بانک سپه', 'sepah'] },
  { slug: 'keshavarzi', labelFa: 'بانک کشاورزی', labelEn: 'Bank Keshavarzi', logoPath: '/brand/banks/keshavarzi.svg', aliases: ['کشاورزی', 'بانک کشاورزی', 'keshavarzi', 'bki', 'agri'] },
  { slug: 'maskan', labelFa: 'بانک مسکن', labelEn: 'Bank Maskan', logoPath: '/brand/banks/maskan.svg', aliases: ['مسکن', 'بانک مسکن', 'maskan'] },
  { slug: 'refah', labelFa: 'بانک رفاه کارگران', labelEn: 'Refah Bank', logoPath: '/brand/banks/refah.svg', aliases: ['رفاه', 'رفاه کارگران', 'بانک رفاه', 'refah'] },
  { slug: 'pasargad', labelFa: 'بانک پاسارگاد', labelEn: 'Bank Pasargad', logoPath: '/brand/banks/pasargad.svg', aliases: ['پاسارگاد', 'بانک پاسارگاد', 'pasargad', 'bpi'] },
  { slug: 'saman', labelFa: 'بانک سامان', labelEn: 'Saman Bank', logoPath: '/brand/banks/saman.svg', aliases: ['سامان', 'بانک سامان', 'saman', 'sb24'] },
  { slug: 'parsian', labelFa: 'بانک پارسیان', labelEn: 'Parsian Bank', logoPath: '/brand/banks/parsian.svg', aliases: ['پارسیان', 'بانک پارسیان', 'parsian'] },
  { slug: 'eghtesad-novin', labelFa: 'بانک اقتصاد نوین', labelEn: 'Eghtesad Novin Bank', logoPath: '/brand/banks/eghtesad-novin.svg', aliases: ['اقتصاد نوین', 'اقتصادنوین', 'enbank', 'en bank', 'eghtesad novin', 'eghtesad-novin'] },
  { slug: 'karafarin', labelFa: 'بانک کارآفرین', labelEn: 'Karafarin Bank', logoPath: '/brand/banks/karafarin.svg', aliases: ['کارآفرین', 'کارافرین', 'karafarin'] },
  { slug: 'shahr', labelFa: 'بانک شهر', labelEn: 'Shahr Bank', logoPath: '/brand/banks/shahr.svg', aliases: ['شهر', 'بانک شهر', 'shahr'] },
  { slug: 'gardeshgari', labelFa: 'بانک گردشگری', labelEn: 'Tourism Bank', logoPath: '/brand/banks/gardeshgari.svg', aliases: ['گردشگری', 'بانک گردشگری', 'gardeshgari', 'tourism'] },
  { slug: 'sina', labelFa: 'بانک سینا', labelEn: 'Sina Bank', logoPath: '/brand/banks/sina.svg', aliases: ['سینا', 'بانک سینا', 'sina'] },
  { slug: 'day', labelFa: 'بانک دی', labelEn: 'Day Bank', logoPath: '/brand/banks/day.svg', aliases: ['بانک دی', 'دی', 'day', 'dey'] },
  { slug: 'mehr-iran', labelFa: 'بانک قرض‌الحسنه مهر ایران', labelEn: 'Mehr Iran Bank', logoPath: '/brand/banks/mehr-iran.svg', aliases: ['مهر ایران', 'مهرایران', 'قرض‌الحسنه مهر', 'mehr iran', 'mehr-iran', 'mehriran', 'qmb'] },
  { slug: 'resalat', labelFa: 'بانک قرض‌الحسنه رسالت', labelEn: 'Resalat Bank', logoPath: '/brand/banks/resalat.svg', aliases: ['رسالت', 'بانک رسالت', 'قرض‌الحسنه رسالت', 'resalat', 'rqb'] },
  { slug: 'post-bank', labelFa: 'پست بانک ایران', labelEn: 'Post Bank Iran', logoPath: '/brand/banks/post-bank.svg', aliases: ['پست بانک', 'پست‌بانک', 'post bank', 'postbank', 'post-bank'] },
  { slug: 'ayandeh', labelFa: 'بانک آینده', labelEn: 'Ayandeh Bank', logoPath: '/brand/banks/ayandeh.svg', aliases: ['آینده', 'اینده', 'ayandeh'] },
  { slug: 'blu', labelFa: 'بلوبانک', labelEn: 'BluBank', logoPath: '/brand/banks/blu.svg', aliases: ['بلوبانک', 'بلو بانک', 'بلو', 'blubank', 'blu'] },
  { slug: 'iran-zamin', labelFa: 'بانک ایران زمین', labelEn: 'Iran Zamin Bank', logoPath: '/brand/banks/iran-zamin.svg', aliases: ['ایران زمین', 'ایران‌زمین', 'iran zamin', 'iranzamin', 'iran-zamin'] },
  { slug: 'khavar-mianeh', labelFa: 'بانک خاورمیانه', labelEn: 'Middle East Bank', logoPath: '/brand/banks/khavar-mianeh.svg', aliases: ['خاورمیانه', 'خاور میانه', 'middle east', 'khavar mianeh', 'khavar-mianeh'] },
  { slug: 'sarmayeh', labelFa: 'بانک سرمایه', labelEn: 'Sarmayeh Bank', logoPath: '/brand/banks/sarmayeh.svg', aliases: ['سرمایه', 'بانک سرمایه', 'sarmayeh'] },
  { slug: 'tosee-taavon', labelFa: 'بانک توسعه تعاون', labelEn: 'Tosee Taavon Bank', logoPath: '/brand/banks/tosee-taavon.svg', aliases: ['توسعه تعاون', 'tosee taavon', 'tosee-taavon'] },
  { slug: 'sanat-madan', labelFa: 'بانک صنعت و معدن', labelEn: 'Bank of Industry and Mine', logoPath: '/brand/banks/sanat-madan.svg', aliases: ['صنعت و معدن', 'sanat madan', 'sanat-madan', 'bim'] },
  { slug: 'tosee-saderat', labelFa: 'بانک توسعه صادرات', labelEn: 'Export Development Bank', logoPath: '/brand/banks/tosee-saderat.svg', aliases: ['توسعه صادرات', 'tosee saderat', 'tosee-saderat', 'edbi'] }
]

function normalizeBankToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
}

export function resolveBankLogo(bankName?: string | null): BankVisualEntry | null {
  if (!bankName) return null
  const normalized = normalizeBankToken(bankName)
  if (!normalized) return null

  // Exact slug / English / Persian match first
  for (const entry of IRANIAN_BANK_LOGOS) {
    if (
      normalized === normalizeBankToken(entry.slug)
      || normalized === normalizeBankToken(entry.labelFa)
      || normalized === normalizeBankToken(entry.labelEn)
    ) {
      return entry
    }
  }
  // Exact alias match next (avoids short token false positives like 'دی' inside unrelated words)
  for (const entry of IRANIAN_BANK_LOGOS) {
    if (entry.aliases.some(alias => normalized === normalizeBankToken(alias))) {
      return entry
    }
  }
  // Safe word-boundary substring match for longer tokens (>= 3 chars)
  for (const entry of IRANIAN_BANK_LOGOS) {
    for (const alias of entry.aliases) {
      const token = normalizeBankToken(alias)
      if (token.length >= 3 && (normalized.includes(token))) {
        return entry
      }
    }
  }
  return null
}

export function getBankLogoUrl(bankName?: string | null): string | null {
  return resolveBankLogo(bankName)?.logoPath ?? null
}
