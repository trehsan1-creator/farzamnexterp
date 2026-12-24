import { toLatinDigits } from './localization.ts'

export function normalizeIdentifier(value: string): string {
  return toLatinDigits(value.trim())
}

export function isIranianPersonalId(input: string): boolean {
  const value = normalizeIdentifier(input)
  if (!/^\d{10}$/.test(value) || /^(\d)\1+$/.test(value) || value.slice(3, 9) === '000000') return false
  const remainder = [...value.slice(0, 9)]
    .reduce((sum, digit, index) => sum + Number(digit) * (10 - index), 0) % 11
  return Number(value[9]) === (remainder < 2 ? remainder : 11 - remainder)
}

export function isIranianCompanyId(input: string): boolean {
  const value = normalizeIdentifier(input)
  if (!/^\d{11}$/.test(value) || /^(\d)\1+$/.test(value) || value.slice(3, 9) === '000000') return false
  const weights = [29, 27, 23, 19, 17]
  const offset = Number(value[9]) + 2
  const remainder = [...value.slice(0, 10)]
    .reduce((sum, digit, index) => sum + (Number(digit) + offset) * weights[index % weights.length]!, 0) % 11
  return Number(value[10]) === remainder % 10
}

export function normalizeIranianLandline(input: string): string | null {
  const value = normalizeIdentifier(input).replace(/(?<=\d)[\s-]+(?=\d)/g, '')
  const match = /^(?:0|\+98|0098|98)([1-8]\d{9})$/.exec(value)
  return match ? `+98${match[1]}` : null
}
