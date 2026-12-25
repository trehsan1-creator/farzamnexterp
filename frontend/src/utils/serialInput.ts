import { toPersianDigits } from './localization.ts'

export interface ParsedSerialInput {
  /** Every non-empty token in entry order, including duplicates. */
  serials: string[]
  /** Unique tokens in entry order (first occurrence kept). */
  unique: string[]
  /** Tokens that appeared more than once (as entered, unique list). */
  duplicates: string[]
  /** Number of empty fragments removed while splitting. */
  emptyCount: number
}

const SERIAL_SEPARATORS = /[\r\n\t,;]+/

/**
 * Parses manual entry, multiline paste, Excel paste (tab/newline) and keyboard-wedge scanner input.
 * Values stay exact strings so leading zeros are always preserved.
 */
export function parseSerialInput(text: string): ParsedSerialInput {
  if (typeof text !== 'string' || !text) {
    return { serials: [], unique: [], duplicates: [], emptyCount: 0 }
  }
  const fragments = text.split(SERIAL_SEPARATORS)
  const serials: string[] = []
  let emptyCount = 0
  for (const fragment of fragments) {
    const value = fragment.trim()
    if (!value) {
      emptyCount++
      continue
    }
    serials.push(value)
  }
  const seen = new Set<string>()
  const unique: string[] = []
  const duplicateKeys = new Set<string>()
  const duplicates: string[] = []
  for (const serial of serials) {
    // ERPNext lookups are case-insensitive on common collations; treat case variants as duplicates.
    const key = serial.toLowerCase()
    if (seen.has(key)) {
      if (!duplicateKeys.has(key)) {
        duplicateKeys.add(key)
        duplicates.push(serial)
      }
      continue
    }
    seen.add(key)
    unique.push(serial)
  }
  return { serials, unique, duplicates, emptyCount }
}

/** Removes empty fragments and converts Excel/comma separators to one serial per line. */
export function normalizeSerialLines(text: string): string {
  return parseSerialInput(text).serials.join('\n')
}

/** Payload form: unique serials in entry order, one per line. Only call after validation passes. */
export function serialPayloadText(text: string): string {
  return parseSerialInput(text).unique.join('\n')
}

export function serialInputIssues(text: string, requiredCount: number | null): string[] {
  const parsed = parseSerialInput(text)
  const issues: string[] = []
  if (requiredCount === null || !Number.isInteger(requiredCount) || requiredCount < 0) {
    issues.push('تعداد کالای سریال‌دار باید عدد صحیح و نامنفی باشد.')
    return issues
  }
  if (parsed.duplicates.length) {
    issues.push(`شماره سریال تکراری: ${parsed.duplicates.join('، ')}`)
  }
  if (requiredCount > 0 && parsed.unique.length === 0) {
    issues.push(`شماره سریال‌ها را وارد کنید؛ تعداد موردنیاز: ${toPersianDigits(requiredCount)}.`)
  } else if (parsed.unique.length !== requiredCount) {
    issues.push(`تعداد شماره سریال‌ها (${toPersianDigits(parsed.unique.length)}) با تعداد کالا (${toPersianDigits(requiredCount)}) برابر نیست.`)
  }
  return issues
}
