import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  convertIranianAmount, formatAmountDraft, formatIranianAmount, formatIranianMobile, formatLocalizedNumber,
  normalizeIranianMobile, numberToPlainDecimal, parseLocalizedNumber, persianDateFromIso, toGregorianIso,
  toPersianDigits
} from '../src/utils/localization.ts'

test('amount entry groups digits without losing an unfinished decimal or pasted precision', () => {
  assert.equal(formatAmountDraft('۱,۲'), '۱,۲')
  assert.equal(formatAmountDraft('1,23'), '1,23')
  assert.equal(formatAmountDraft('1,234'), '۱٬۲۳۴')
  assert.equal(formatAmountDraft('1234567.'), '۱٬۲۳۴٬۵۶۷٫')
  assert.equal(formatAmountDraft('١٬٢٣٤٫٠'), '۱٬۲۳۴٫۰')
  assert.equal(formatAmountDraft('9007199254740993.01'), '۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳٫۰۱')
  assert.equal(formatAmountDraft('1e3'), '1e3')
})

test('parses Persian and Latin decimal numbers and rejects malformed input', () => {
  assert.equal(parseLocalizedNumber(' −۰۰۱٬۲۳۴٫۵۶۰ '), '-1234.56')
  assert.equal(parseLocalizedNumber('1,234.56'), '1234.56')
  assert.equal(parseLocalizedNumber('+٠١٢.٥'), '12.5')
  assert.equal(parseLocalizedNumber('-۰٫۰'), '0')
  assert.equal(toPersianDigits('Month 12 / ٣'), 'Month ۱۲ / ۳')
  for (const raw of ['', 'NaN', '1e3', '۱۲,۳۴', '1,234,56', '1 234', '۱٫۲٫۳', '42 ریال']) {
    assert.equal(parseLocalizedNumber(raw), null, raw)
  }
  assert.equal(parseLocalizedNumber(Number.MAX_SAFE_INTEGER + 1), null)
  assert.equal(parseLocalizedNumber(0.1), null)
})

test('formats Persian numbers with exact grouping and fractional digits', () => {
  const raw = '-9007199254740993123456789.01234567890123456789'
  const formatted = formatLocalizedNumber(raw)
  assert.equal(formatted.replace(/^[\u061c\u200e\u200f]/, ''), '−۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳٬۱۲۳٬۴۵۶٬۷۸۹٫۰۱۲۳۴۵۶۷۸۹۰۱۲۳۴۵۶۷۸۹')
  assert.equal(parseLocalizedNumber(formatted), raw)
  assert.equal(formatLocalizedNumber('-0.05').replace(/^[\u061c\u200e\u200f]/, ''), '−۰٫۰۵')
  assert.equal(formatLocalizedNumber(''), null)
})

test('converts rials and tomans without rounding or changing canonical API units', () => {
  for (const [rial, toman] of [
    ['0', '0'],
    ['1', '0.1'],
    ['-19', '-1.9'],
    ['12345', '1234.5'],
    ['0.0007', '0.00007'],
    ['123.45', '12.345'],
    ['9007199254740993123456789.01', '900719925474099312345678.901']
  ]) {
    assert.equal(convertIranianAmount(rial, 'rial', 'toman'), toman)
    assert.equal(convertIranianAmount(toman, 'toman', 'rial'), rial)
  }
  assert.equal(formatIranianAmount(12345, 'rial', 'toman'), '۱٬۲۳۴٫۵ تومان')
  assert.equal(formatIranianAmount(12345n, 'rial'), '۱۲٬۳۴۵ ریال')
  assert.equal(formatIranianAmount('x', 'rial'), null)
  const amountRial = convertIranianAmount('۱٬۲۳۴٫۵', 'toman', 'rial')
  assert.equal(JSON.stringify({ amountRial }), '{"amountRial":"12345"}')
})

test('expands API numbers including scientific notation without binary rounding', () => {
  for (const [input, expected] of [
    [1e-9, '0.000000001'],
    [1.25e-7, '0.000000125'],
    [1e21, '1000000000000000000000'],
    [-2.5e-7, '-0.00000025'],
    [12.123456789, '12.123456789'],
    ['0012.5000', '12.5'],
    ['1.5E+3', '1500'],
    [0, '0'],
    [-0, '0']
  ]) {
    assert.equal(numberToPlainDecimal(input), expected, String(input))
  }
  for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '', ' ', '1e', '0x10', null, undefined]) {
    assert.equal(numberToPlainDecimal(invalid), null, String(invalid))
  }
  assert.equal(formatIranianAmount(1e-9, 'rial', 'toman'), `۰٫${'۰'.repeat(9)}۱ تومان`)
  assert.equal(formatLocalizedNumber('0.0000000001'), `۰٫${'۰'.repeat(9)}۱`)
})

test('round-trips Gregorian date-only strings through the existing Persian calendar', () => {
  for (const [iso, year, month, day] of [
    ['2024-02-29', 1402, 12, 10],
    ['2025-03-20', 1403, 12, 30],
    ['2025-03-21', 1404, 1, 1],
    ['2026-12-23', 1405, 10, 2],
    ['2027-01-05', 1405, 10, 15]
  ]) {
    const persian = persianDateFromIso(iso)
    assert.ok(persian, iso)
    assert.deepEqual([persian.year, persian.month, persian.day], [year, month, day])
    assert.equal(toGregorianIso(persian), iso)
  }
  for (const raw of ['', '2025-02-29', '2026-04-31', '2026-00-01', '2026-01-00',
    '0000-01-01', '2026-1-01', '۲۰۲۶-۱۲-۲۳', '2026-12-23T00:00:00Z', '2026-12-23\n']) {
    assert.equal(persianDateFromIso(raw), undefined, raw)
  }
})

test('normalizes and formats Iranian mobiles with basic validation', () => {
  for (const input of ['۰۹۱۲۳۴۵۶۷۸۹', '0912 345 6789', '+۹۸ ۹۱۲-۳۴۵-۶۷۸۹', '00989123456789', '989123456789']) {
    assert.equal(normalizeIranianMobile(input), '+989123456789')
    assert.equal(formatIranianMobile(input), '۰۹۱۲ ۳۴۵ ۶۷۸۹')
  }
  for (const input of ['', '02112345678', '0912345678', '091234567899', '+9809123456789', '-09123456789', '0912345x789']) {
    assert.equal(normalizeIranianMobile(input), null, input)
    assert.equal(formatIranianMobile(input), null, input)
  }
})
