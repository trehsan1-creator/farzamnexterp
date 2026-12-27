import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildBreakdown,
  computePeriodDelta,
  extractPlMetrics,
  resolveDashboardRange
} from '../src/services/dashboardService.ts'
import {
  REPORT_CATALOG,
  REPORT_CATEGORIES,
  buildExcelSpreadsheetXml
} from '../src/services/reportsService.ts'

const fys = [
  { name: '2026-2027', year_start_date: '2026-06-23', year_end_date: '2027-06-22', disabled: 0 }
]

test('resolveDashboardRange handles all 8 Jalali presets and reports missing previous FY honestly', () => {
  const ref = '2026-12-26' // Saturday 5 Dey 1405
  const today = resolveDashboardRange('today', fys, ref)
  assert.equal(today.fromDate, ref)
  assert.equal(today.toDate, ref)
  assert.equal(today.prevFromDate, '2026-12-25')

  const week = resolveDashboardRange('this_week', fys, ref)
  assert.equal(week.fromDate, ref) // Saturday is start of Iranian week

  const month = resolveDashboardRange('this_month', fys, ref)
  assert.equal(month.fromDate, '2026-12-22') // 1 Dey 1405
  assert.equal(month.toDate, ref)

  const lastMonth = resolveDashboardRange('last_month', fys, ref)
  assert.equal(lastMonth.toDate, '2026-12-21') // 30 Azar 1405

  const quarter = resolveDashboardRange('this_quarter', fys, ref)
  assert.equal(quarter.fromDate, '2026-12-22') // Winter quarter starts 1 Dey 1405

  const curFy = resolveDashboardRange('current_fy', fys, ref)
  assert.equal(curFy.fromDate, '2026-06-23')
  assert.equal(curFy.toDate, ref)
  assert.equal(curFy.fiscalYear, '2026-2027')

  const prevFy = resolveDashboardRange('previous_fy', fys, ref)
  assert.ok(prevFy.unavailableReason)

  const custom = resolveDashboardRange('custom', fys, ref, '2026-12-20', '2026-12-01')
  assert.equal(custom.fromDate, '2026-12-01')
  assert.equal(custom.toDate, '2026-12-20')
})

test('computePeriodDelta never outputs misleading percentage when previous period is zero', () => {
  const fromZero = computePeriodDelta('1000000', '0')
  assert.ok(fromZero)
  assert.equal(fromZero.pct, null)
  assert.equal(fromZero.direction, 'up')
  assert.match(fromZero.label, /صفر/)

  const growth = computePeriodDelta('1500000', '1000000')
  assert.ok(growth)
  assert.equal(growth.pct, 50)
  assert.equal(growth.direction, 'up')

  const decline = computePeriodDelta('750000', '1000000')
  assert.ok(decline)
  assert.equal(decline.pct, -25)
  assert.equal(decline.direction, 'down')

  assert.equal(computePeriodDelta(null, '100'), null)
})

test('extractPlMetrics prioritizes Cost of Goods Sold over broader Stock Expenses', () => {
  const metrics = extractPlMetrics({
    rows: [
      { account_name: 'Total Income (Credit)', total: 12250000 },
      { account_name: 'Stock Expenses - AFC', total: -988000000 },
      { account_name: 'Cost of Goods Sold - AFC', total: 2250000 },
      { account_name: 'Indirect Expenses - AFC', total: 1000000 },
      { account_name: 'Total Expense (Debit)', total: 3250000 },
      { account_name: 'Profit for the year', total: 9000000 }
    ]
  })
  assert.ok(metrics)
  assert.equal(metrics.incomeRial, '12250000')
  assert.equal(metrics.cogsRial, '2250000')
  assert.equal(metrics.grossProfitRial, '10000000')
  assert.equal(metrics.operatingExpensesRial, '1000000')
  assert.equal(metrics.netProfitRial, '9000000')
})

test('buildBreakdown computes shares accurately and excludes zero items', () => {
  const items = buildBreakdown([
    { key: 'a', label: 'A', amountRial: '750' },
    { key: 'b', label: 'B', amountRial: '250' },
    { key: 'c', label: 'C', amountRial: '0' }
  ])
  assert.equal(items.length, 2)
  assert.equal(items[0].sharePct, 75)
  assert.equal(items[1].sharePct, 25)
})

test('buildExcelSpreadsheetXml produces RTL XML with numeric Toman cells, leading zeros, and formula neutralization', () => {
  const xml = buildExcelSpreadsheetXml({
    report: REPORT_CATALOG[0],
    columns: [
      { key: 'code', label: 'کد', type: 'code' },
      { key: 'note', label: 'شرح', type: 'text' },
      { key: 'amount', label: 'مبلغ', type: 'currency', align: 'end' },
      { key: 'date', label: 'تاریخ', type: 'date' }
    ],
    rows: [
      { code: '001234', note: '=SUM(A1:A5)', amount: 15000000, date: '2026-12-26' }
    ],
    summary: [],
    totalCount: 1,
    fromDate: '2026-06-23',
    toDate: '2026-12-26',
    generatedAt: '2026-12-26T10:00:00Z',
    notes: []
  }, 'toman')

  assert.match(xml, /<DisplayRightToLeft\/>/)
  assert.match(xml, /<Data ss:Type="String">001234<\/Data>/)
  assert.match(xml, /<Data ss:Type="Number">1500000<\/Data>/)
  assert.doesNotMatch(xml, /<Data ss:Type="String">=SUM\(A1:A5\)<\/Data>/)
  assert.match(xml, /دی ۱۴۰۵/)
})

test('REPORT_CATALOG covers all 7 categories with valid unique IDs and ERPNext refDoctypes', () => {
  const ids = new Set()
  const cats = new Set(REPORT_CATEGORIES.map(c => c.id))
  for (const r of REPORT_CATALOG) {
    assert.equal(ids.has(r.id), false, `Duplicate report id: ${r.id}`)
    ids.add(r.id)
    assert.equal(cats.has(r.category), true, `Unknown category: ${r.category}`)
    assert.ok(r.refDoctype.length > 0)
  }
  assert.equal(cats.size, 7)
  assert.ok(REPORT_CATALOG.length >= 25)
})
