import { GregorianCalendar, PersianCalendar, parseDate, toCalendar, type CalendarDate } from '@internationalized/date'

const persianDigits = '۰۱۲۳۴۵۶۷۸۹'
const localizedDigits = persianDigits + '٠١٢٣٤٥٦٧٨٩'
const numberFormatter = new Intl.NumberFormat('fa-IR-u-nu-arabext')
const decimalSeparator = numberFormatter.formatToParts(0.1).find(part => part.type === 'decimal')!.value
const gregorianCalendar = new GregorianCalendar()
const persianCalendar = new PersianCalendar()

export function toLatinDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, digit => String(localizedDigits.indexOf(digit) % 10))
}

export function toPersianDigits(value: string | number): string {
  return toLatinDigits(String(value)).replace(/\d/g, digit => persianDigits[Number(digit)]!)
}

function canonicalDecimal(sign: string, whole: string, fraction: string): string {
  whole = whole.replace(/^0+(?=\d)/, '')
  fraction = fraction.replace(/0+$/, '')
  const magnitude = fraction ? `${whole}.${fraction}` : whole
  return sign === '-' && magnitude !== '0' ? `-${magnitude}` : magnitude
}

function expandPlainDecimal(raw: string): string | null {
  const match = /^([+-]?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(raw.trim())
  if (!match) return null
  const exponent = match[4] ? Number(match[4]) : 0
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 400) return null
  const whole = match[2]!
  const fraction = match[3] ?? ''
  const digits = whole + fraction
  const point = whole.length + exponent
  if (point <= 0) return canonicalDecimal(match[1]!, '0', '0'.repeat(-point) + digits)
  if (point >= digits.length) return canonicalDecimal(match[1]!, digits + '0'.repeat(point - digits.length), '')
  return canonicalDecimal(match[1]!, digits.slice(0, point), digits.slice(point))
}

// Expand finite API numeric values (including scientific notation) to an exact decimal string.
// JSON numbers are parsed as doubles; String(input) preserves their shortest decimal representation.
export function numberToPlainDecimal(input: string | number | bigint): string | null {
  if (typeof input === 'bigint') return input.toString()
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null
    return expandPlainDecimal(String(input))
  }
  if (typeof input === 'string') {
    if (!input.trim()) return null
    return expandPlainDecimal(input)
  }
  return null
}

// Keep decimal input as text so large amounts and fractional digits survive JSON serialization.
// For pre-existing numeric values, only accept safe integers. Use strings for exact fractions.
export function parseLocalizedNumber(input: string | number | bigint): string | null {
  if (typeof input === 'number' && !Number.isSafeInteger(input)) return null
  const value = toLatinDigits(String(input).trim())
    .replace(/^[\u061c\u200e\u200f]/, '').replace(/^−/, '-').replace(/٬/g, ',').replace('٫', '.')
  const match = /^([+-]?)(\d+|\d{1,3}(?:,\d{3})*)(?:\.(\d+))?$/.exec(value)
  if (!match) return null
  return canonicalDecimal(match[1]!, match[2]!.replace(/,/g, ''), match[3] ?? '')
}

export function formatLocalizedNumber(input: string | number | bigint): string | null {
  const value = parseLocalizedNumber(input)
  if (value === null) return null
  const [whole, fraction] = value.split('.')
  const formattedWhole = numberFormatter.format(whole === '-0' ? -0 : BigInt(whole!))
  return fraction ? formattedWhole + decimalSeparator + toPersianDigits(fraction) : formattedWhole
}

export function formatAmountDraft(input: string): string {
  const normalized = toLatinDigits(input).replace(/٬/g, ',').replace('٫', '.')
  if (normalized.includes(',') && !/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(normalized)) return input
  const draft = normalized.replace(/,/g, '')
  if (!/^[+-]?\d*(?:\.\d*)?$/.test(draft)) return input
  const [whole, fraction] = draft.split('.')
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
  return toPersianDigits(grouped + (fraction === undefined ? '' : decimalSeparator + fraction))
}

export const IRANIAN_AMOUNT_UNITS = { rial: 'ریال', toman: 'تومان' } as const
export type IranianAmountUnit = keyof typeof IRANIAN_AMOUNT_UNITS

// One toman equals ten rials. Move the decimal point without binary floating-point arithmetic.
export function convertIranianAmount(
  input: string | number | bigint, from: IranianAmountUnit, to: IranianAmountUnit
): string | null {
  const value = typeof input === 'number' ? numberToPlainDecimal(input) : parseLocalizedNumber(input)
  if (value === null || from === to) return value

  const sign = value.startsWith('-') ? '-' : ''
  const [whole, fraction = ''] = value.slice(sign.length).split('.') as [string, string?]
  return to === 'rial'
    ? canonicalDecimal(sign, whole + (fraction[0] ?? '0'), fraction.slice(1))
    : canonicalDecimal(sign, whole.slice(0, -1) || '0', whole.slice(-1) + fraction)
}

export function formatIranianAmount(
  input: string | number | bigint, from: IranianAmountUnit, display: IranianAmountUnit = from
): string | null {
  const converted = convertIranianAmount(input, from, display)
  return converted === null ? null : `${formatLocalizedNumber(converted)} ${IRANIAN_AMOUNT_UNITS[display]}`
}

// API dates are Gregorian date-only strings. Reject timestamps, localized digits and invalid days.
export function persianDateFromIso(iso: string): CalendarDate | undefined {
  if (iso.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000')) return undefined
  try {
    return toCalendar(parseDate(iso), persianCalendar)
  } catch {
    return undefined
  }
}

export function toGregorianIso(date: CalendarDate): string {
  return toCalendar(date, gregorianCalendar).toString()
}

const jalaliDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-arabext', {
  timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric'
})

export function formatJalaliDate(iso: string): string {
  const date = persianDateFromIso(iso)
  return date ? jalaliDateFormatter.format(date.toDate('UTC')) : iso
}

// Basic shape check only. Return an ASCII international number for valid Iranian mobile input.
export function normalizeIranianMobile(input: string): string | null {
  const value = toLatinDigits(input.trim()).replace(/(?<=\d)[\s-]+(?=\d)/g, '')
  const match = /^(?:0|\+98|0098|98)(9\d{9})$/.exec(value)
  return match ? `+98${match[1]}` : null
}

export function formatIranianMobile(input: string): string | null {
  const international = normalizeIranianMobile(input)
  if (!international) return null
  const local = `0${international.slice(3)}`
  return toPersianDigits(`${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`)
}
