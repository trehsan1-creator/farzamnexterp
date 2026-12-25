import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveBankLogo, IRANIAN_BANK_LOGOS } from '../src/utils/bankLogos.ts'
import {
  addExact,
  filterDueDatesByBucket,
  maskAccountNumber,
  subtractExact,
  sumLeafBalances,
  validatePaymentAllocation,
  validateTransferAccounts
} from '../src/services/treasuryService.ts'

test('bank logo resolver maps Persian, English, and Arabic-norm names accurately', () => {
  assert.equal(resolveBankLogo('بانک ملت')?.slug, 'mellat')
  assert.equal(resolveBankLogo('Bank Melli Iran')?.slug, 'melli')
  assert.equal(resolveBankLogo('بانك ملي')?.slug, 'melli')
  assert.equal(resolveBankLogo('پاسارگاد')?.slug, 'pasargad')
  assert.equal(resolveBankLogo('Saman Bank')?.slug, 'saman')
  assert.equal(resolveBankLogo('اقتصادنوین')?.slug, 'eghtesad-novin')
  assert.equal(resolveBankLogo('مهر ایران')?.slug, 'mehr-iran')
  assert.equal(resolveBankLogo('پست بانک')?.slug, 'post-bank')
  assert.equal(resolveBankLogo('بانک دی')?.slug, 'day')
  // Unknown bank gracefully falls back to null (renders landmark icon)
  assert.equal(resolveBankLogo('بانک بین‌المللی ناشناخته'), null)
  assert.equal(resolveBankLogo(''), null)
  // Avoid false positive for short alias inside unrelated name
  assert.equal(resolveBankLogo('صندوق اداری تهران'), null)
  assert.ok(IRANIAN_BANK_LOGOS.length >= 20)
})

test('maskAccountNumber keeps last 4 digits and never drops leading zeros', () => {
  assert.equal(maskAccountNumber('001234567890'), '••••••••7890')
  assert.equal(maskAccountNumber('0004'), '0004')
  assert.equal(maskAccountNumber(''), '—')
  assert.equal(maskAccountNumber(null), '—')
})

test('sumLeafBalances skips group accounts to avoid parent/child double counting', () => {
  const accounts = [
    { is_group: 1, account_type: 'Cash', balance_rial: '9999999' },
    { is_group: 0, account_type: 'Cash', balance_rial: '1500000' },
    { is_group: 0, account_type: 'Bank', balance_rial: '8500000' },
    { is_group: 0, account_type: 'Bank', balance_rial: null }
  ]
  assert.equal(sumLeafBalances(accounts), '10000000')
  assert.equal(sumLeafBalances(accounts, 'Cash'), '1500000')
  assert.equal(sumLeafBalances(accounts, 'Bank'), '8500000')
})

test('exact decimal arithmetic avoids floating-point drift', () => {
  assert.equal(addExact('0.1', '0.2'), '0.3')
  assert.equal(subtractExact('122500000', '22500000'), '100000000')
})

test('validatePaymentAllocation blocks over-allocation and negative values', () => {
  assert.deepEqual(validatePaymentAllocation('100000', [{ voucherNo: 'SINV-1', allocatedRial: '60000', outstandingRial: '100000' }]), [])
  assert.ok(validatePaymentAllocation('0', []).length > 0)
  assert.ok(validatePaymentAllocation('50000', [{ voucherNo: 'SINV-1', allocatedRial: '60000', outstandingRial: '100000' }]).length > 0)
  assert.ok(validatePaymentAllocation('200000', [{ voucherNo: 'SINV-1', allocatedRial: '150000', outstandingRial: '100000' }]).length > 0)
})

test('validateTransferAccounts blocks identical source and destination', () => {
  assert.deepEqual(validateTransferAccounts('Cash - AFC', 'Bank - AFC'), [])
  assert.ok(validateTransferAccounts('Cash - AFC', 'Cash - AFC').length > 0)
  assert.ok(validateTransferAccounts('', 'Cash - AFC').length > 0)
})

test('filterDueDatesByBucket groups overdue, today, tomorrow, week, month accurately', () => {
  const entries = [
    { voucher_type: 'Sales Invoice', voucher_no: '1', party: 'C', party_name: 'C', posting_date: '2026-12-01', due_date: '2026-12-20', outstanding_amount: 100, currency: 'IRR', is_overdue: true },
    { voucher_type: 'Sales Invoice', voucher_no: '2', party: 'C', party_name: 'C', posting_date: '2026-12-01', due_date: '2026-12-25', outstanding_amount: 100, currency: 'IRR', is_overdue: false },
    { voucher_type: 'Purchase Invoice', voucher_no: '3', party: 'S', party_name: 'S', posting_date: '2026-12-01', due_date: '2026-12-26', outstanding_amount: 100, currency: 'IRR', is_overdue: false },
    { voucher_type: 'Purchase Invoice', voucher_no: '4', party: 'S', party_name: 'S', posting_date: '2026-12-01', due_date: '2027-01-10', outstanding_amount: 100, currency: 'IRR', is_overdue: false }
  ]
  assert.equal(filterDueDatesByBucket(entries, 'overdue', '2026-12-25').length, 1)
  assert.equal(filterDueDatesByBucket(entries, 'today', '2026-12-25').length, 1)
  assert.equal(filterDueDatesByBucket(entries, 'tomorrow', '2026-12-25').length, 1)
  assert.equal(filterDueDatesByBucket(entries, 'week', '2026-12-25').length, 2)
  assert.equal(filterDueDatesByBucket(entries, 'month', '2026-12-25').length, 3)
})
