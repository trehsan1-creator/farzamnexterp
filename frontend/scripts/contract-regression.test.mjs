import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addDaysToIso,
  composeContractTerms,
  contractDaysRemaining,
  contractDisplayStatus,
  contractFormErrors,
  contractFormFromRecord,
  contractPayload,
  contractStatusLabel,
  contractTitle,
  emptyContractForm,
  formatLinkedDocumentAmount,
  hasContractPermission,
  isContractNearDue,
  linkedDocumentRoute,
  privateAttachmentUrl,
  remainingTimeText,
  splitContractTerms,
  validateContractFile
} from '../src/services/contractService.ts'

const today = '2026-12-25'
const form = {
  ...emptyContractForm(),
  title: 'قرارداد پشتیبانی ردیاب',
  partyType: 'Customer',
  partyName: 'CUST-001',
  startDate: '2026-12-01',
  endDate: '2027-01-10',
  paymentTerms: 'پرداخت در دو مرحله',
  details: 'پشتیبانی سالانهٔ سامانه',
  isSigned: true,
  documentType: 'Sales Invoice',
  documentName: 'ACC-SINV-2026-00001'
}

test('contract terms keep title, payment terms and details in standard readable text', () => {
  const text = composeContractTerms(form)
  assert.equal(text, 'قرارداد پشتیبانی ردیاب\n\nشرایط پرداخت:\nپرداخت در دو مرحله\n\nموضوع و توضیحات:\nپشتیبانی سالانهٔ سامانه')
  assert.deepEqual(splitContractTerms(text), { title: form.title, paymentTerms: form.paymentTerms, details: form.details })
  assert.deepEqual(splitContractTerms('عنوان ساده'), { title: 'عنوان ساده', paymentTerms: '', details: '' })
  assert.deepEqual(splitContractTerms('عنوان\n\nشرح آزاد'), { title: 'عنوان', paymentTerms: '', details: 'شرح آزاد' })
  assert.equal(contractTitle({ name: 'CON-1', party_full_name: 'مشتری', contract_terms: '' }), 'مشتری')
})

test('contract validation requires title, party and start date and rejects reversed dates', () => {
  const errors = contractFormErrors({ ...emptyContractForm(), startDate: '2026-12-30', endDate: '2026-12-01', documentName: 'INV-1' })
  assert.deepEqual(errors.map(error => error.name), ['title', 'partyName', 'endDate', 'documentType'])
  assert.deepEqual(contractFormErrors(form), [])
})

test('contract payload uses only standard fields and never creates financial data', () => {
  const payload = contractPayload(form)
  assert.equal(payload.party_type, 'Customer')
  assert.equal(payload.party_name, 'CUST-001')
  assert.equal(payload.start_date, '2026-12-01')
  assert.equal(payload.is_signed, 1)
  assert.equal(payload.document_type, 'Sales Invoice')
  assert.equal(payload.contract_terms, composeContractTerms(form))
  assert.equal('grand_total' in payload, false)
  assert.equal('amount' in payload, false)
  const openEnded = contractPayload({ ...form, endDate: '', documentType: '', documentName: '' })
  assert.equal(openEnded.end_date, null)
  assert.equal(openEnded.document_name, null)
})

test('editing a draft retains unrelated standard fields and clears a stale party label', () => {
  const payload = contractPayload(form, {
    modified: '2026-12-25 10:00:00', party_type: 'Customer', party_name: 'OLD',
    document_type: 'Sales Order', document_name: 'SO-1', contract_terms: composeContractTerms(form)
  })
  const unchangedReference = contractPayload({ ...form, documentType: '', documentName: '' }, {
    party_type: form.partyType, party_name: form.partyName, document_type: 'Sales Order', document_name: 'SO-1'
  })
  assert.equal(payload.modified, '2026-12-25 10:00:00')
  assert.equal(payload.party_full_name, null)
  assert.equal('requires_fulfilment' in payload, false)
  assert.equal('contract_terms' in payload, false)
  assert.equal('document_type' in unchangedReference, false)
  assert.equal('document_name' in unchangedReference, false)
})

test('contract form roundtrip preserves editable standard data', () => {
  const record = {
    name: 'CON-2026-00001', modified: 'x', docstatus: 0, party_type: 'Customer', party_name: 'CUST-001',
    party_full_name: 'مشتری آزمایشی', status: 'Unsigned', start_date: form.startDate, end_date: form.endDate,
    contract_terms: composeContractTerms(form), is_signed: 1, document_type: 'Sales Invoice', document_name: form.documentName
  }
  assert.deepEqual(contractFormFromRecord(record), form)
})

test('display status distinguishes draft, active, unsigned, expired, inactive and cancelled', () => {
  const base = { end_date: '2027-01-10' }
  assert.equal(contractDisplayStatus({ ...base, docstatus: 0, status: 'Unsigned' }, today), 'draft')
  assert.equal(contractDisplayStatus({ ...base, docstatus: 1, status: 'Active' }, today), 'active')
  assert.equal(contractDisplayStatus({ ...base, docstatus: 1, status: 'Unsigned' }, today), 'unsigned')
  assert.equal(contractDisplayStatus({ ...base, end_date: '2026-12-24', docstatus: 1, status: 'Inactive' }, today), 'expired')
  assert.equal(contractDisplayStatus({ ...base, docstatus: 1, status: 'Inactive' }, today), 'inactive')
  assert.equal(contractDisplayStatus({ ...base, docstatus: 2, status: 'Active' }, today), 'cancelled')
  assert.equal(contractStatusLabel('cancelled'), 'لغوشده')
})

test('near-due and remaining-time calculations use real dates and open-ended contracts', () => {
  assert.equal(addDaysToIso(today, 30), '2027-01-24')
  assert.equal(contractDaysRemaining('2027-01-10', today), 16)
  assert.equal(contractDaysRemaining(null, today), null)
  assert.equal(contractDaysRemaining('2027-02-30', today), null)
  assert.equal(isContractNearDue({ docstatus: 1, status: 'Active', end_date: '2027-01-10' }, today), true)
  assert.equal(isContractNearDue({ docstatus: 1, status: 'Active', end_date: '2027-02-01' }, today), false)
  assert.equal(isContractNearDue({ docstatus: 0, status: 'Active', end_date: '2027-01-10' }, today), false)
  assert.equal(remainingTimeText(null, today), 'بدون تاریخ پایان')
  assert.equal(remainingTimeText('2027-01-10', today), '۱۶ روز باقی‌مانده')
  assert.equal(remainingTimeText(today, today), 'امروز پایان می‌یابد')
})

test('linked document routes and amounts use only explicit valid references', () => {
  assert.deepEqual(linkedDocumentRoute({ document_type: 'Sales Invoice', document_name: 'INV-1' }), { name: 'sales-record', params: { id: 'INV-1' } })
  assert.deepEqual(linkedDocumentRoute({ document_type: 'Purchase Invoice', document_name: 'PINV-1' }), { name: 'purchase-record', params: { id: 'PINV-1' } })
  assert.equal(linkedDocumentRoute({ document_type: '', document_name: '' }), undefined)
  assert.equal(formatLinkedDocumentAmount({ grand_total: '120000', currency: 'IRR' }), '۱۲٬۰۰۰ تومان')
})

test('private attachment paths reject public, external and traversal URLs', () => {
  assert.equal(privateAttachmentUrl('/private/files/contract.pdf'), '/private/files/contract.pdf')
  assert.equal(privateAttachmentUrl('/files/public.pdf'), null)
  assert.equal(privateAttachmentUrl('https://example.com/private/files/a.pdf'), null)
  assert.equal(privateAttachmentUrl('/private/files/../secret.pdf'), null)
  assert.equal(privateAttachmentUrl('/private/files/%2e%2e%2fsecret.pdf'), null)
  assert.equal(privateAttachmentUrl('/private/files/contract%20copy.pdf'), '/private/files/contract%20copy.pdf')
})

test('contract file validation permits common documents and rejects large or unknown files', () => {
  assert.equal(validateContractFile(new File(['pdf'], 'قرارداد.pdf', { type: 'application/pdf' })), null)
  assert.equal(validateContractFile(new File(['x'], 'addendum.docx')), null)
  assert.match(validateContractFile(new File(['x'], 'script.exe')), /PDF/)
  assert.match(validateContractFile(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.pdf')), /۱۰ مگابایت/)
})

test('hasContractPermission always sends docname query param for Frappe v15', async (t) => {
  const previousWindow = globalThis.window
  globalThis.window = globalThis
  t.after(() => { globalThis.window = previousWindow })
  let calledUrl = ''
  t.mock.method(globalThis, 'fetch', async (url) => {
    calledUrl = String(url)
    return Response.json({ message: { has_permission: true } })
  })
  assert.equal(await hasContractPermission('read'), true)
  const parsed = new URL(calledUrl, 'http://localhost')
  assert.equal(parsed.searchParams.get('doctype'), 'Contract')
  assert.equal(parsed.searchParams.has('docname'), true)
  assert.equal(parsed.searchParams.get('docname'), '')
  assert.equal(parsed.searchParams.get('perm_type'), 'read')
})
