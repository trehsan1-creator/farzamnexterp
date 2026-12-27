import { FrappeApiError, frappeRequest } from './frappeClient.ts'
import { formatCurrencyAmount, formatRialAsToman, todayIso } from './itemService.ts'
import { toLatinDigits, toPersianDigits } from '../utils/localization.ts'

export const CONTRACT_PAGE_SIZE = 20
export const CONTRACT_DOCTYPE = 'Contract' as const
export type ContractPartyType = 'Customer' | 'Supplier'
export type ContractDocumentType = 'Sales Invoice' | 'Purchase Invoice'
export type ContractPermission = 'read' | 'create' | 'write' | 'delete' | 'submit' | 'cancel'
export type ContractStatusFilter = 'all' | 'draft' | 'active' | 'inactive' | 'unsigned' | 'expired' | 'cancelled' | 'near_due'

type Filter = [string, string, unknown]

export interface ContractRecord {
  name: string
  modified: string
  docstatus: 0 | 1 | 2
  party_type: ContractPartyType | 'Employee'
  party_name: string
  party_full_name?: string | null
  status?: 'Unsigned' | 'Active' | 'Inactive' | null
  start_date?: string | null
  end_date?: string | null
  contract_template?: string | null
  contract_terms: string
  is_signed: 0 | 1
  document_type?: string | null
  document_name?: string | null
  linked_document?: LinkedContractDocument | null
}

export interface ContractFormState {
  title: string
  partyType: ContractPartyType
  partyName: string
  startDate: string
  endDate: string
  template: string
  paymentTerms: string
  details: string
  isSigned: boolean
  documentType: '' | ContractDocumentType
  documentName: string
}

export interface ContractPartyChoice {
  type: ContractPartyType
  name: string
  label: string
}

export interface ContractTemplateChoice {
  name: string
  title?: string | null
}

export interface ContractFormOptions {
  parties: ContractPartyChoice[]
  templates: ContractTemplateChoice[]
  warnings: string[]
}

export interface ContractListOptions {
  search: string
  status: ContractStatusFilter
  party: string
  page: number
  today?: string
}

export interface ContractSummary {
  active: number
  nearDue: number
}

export interface ContractAttachment {
  name: string
  file_name: string
  file_url: string
  is_private: 0 | 1
  creation?: string
  file_size?: number
}

export interface LinkedContractDocument {
  name: string
  posting_date?: string | null
  grand_total?: string | number | null
  currency?: string | null
  docstatus?: 0 | 1 | 2
  customer?: string
  supplier?: string
}

const resource = (doctype: string, name?: string) =>
  `/api/resource/${encodeURIComponent(doctype)}${name ? '/' + encodeURIComponent(name) : ''}`

async function clientList<T>(doctype: string, fields: string[], options: {
  filters?: Filter[]
  orFilters?: Filter[]
  start?: number
  limit?: number
  order?: string
} = {}): Promise<T[]> {
  const response = await frappeRequest<{ message?: T[] }>('/api/method/frappe.client.get_list', {
    method: 'POST',
    body: {
      doctype,
      fields,
      filters: options.filters ?? [],
      or_filters: options.orFilters ?? [],
      limit_start: options.start ?? 0,
      limit_page_length: options.limit ?? 20,
      order_by: options.order ?? 'modified desc'
    }
  })
  if (!Array.isArray(response?.message)) throw new Error('پاسخ فهرست ERPNext قابل‌تأیید نیست.')
  return response.message
}

async function clientCount(filters: Filter[]): Promise<number> {
  const response = await frappeRequest<{ message?: number }>('/api/method/frappe.client.get_count', {
    method: 'POST',
    body: { doctype: CONTRACT_DOCTYPE, filters }
  })
  if (typeof response?.message !== 'number') throw new Error('آمار قراردادها در دسترس نیست.')
  return response.message
}

export async function hasContractPermission(permission: ContractPermission, name = ''): Promise<boolean> {
  const query = new URLSearchParams({ doctype: CONTRACT_DOCTYPE, docname: name, perm_type: permission })
  const response = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return response?.message?.has_permission === true || response?.message?.has_permission === 1
}

function isoDay(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const value = Date.parse(`${date}T00:00:00Z`)
  return Number.isFinite(value) && new Date(value).toISOString().slice(0, 10) === date ? value : null
}

export function addDaysToIso(date: string, days: number): string {
  const value = isoDay(date)
  if (value === null) return ''
  return new Date(value + days * 86_400_000).toISOString().slice(0, 10)
}

export function contractDaysRemaining(endDate?: string | null, today = todayIso()): number | null {
  if (!endDate) return null
  const end = isoDay(endDate)
  const current = isoDay(today)
  return end === null || current === null ? null : Math.round((end - current) / 86_400_000)
}

export function isContractNearDue(contract: Pick<ContractRecord, 'docstatus' | 'status' | 'end_date'>, today: string, days = 30): boolean {
  if (contract.docstatus !== 1 || contract.status !== 'Active') return false
  const remaining = contractDaysRemaining(contract.end_date, today)
  return remaining !== null && remaining >= 0 && remaining <= days
}

export type ContractDisplayStatus = 'draft' | 'active' | 'expired' | 'inactive' | 'unsigned' | 'cancelled'

export function contractDisplayStatus(contract: Pick<ContractRecord, 'docstatus' | 'status' | 'end_date'>, today: string): ContractDisplayStatus {
  if (contract.docstatus === 0) return 'draft'
  if (contract.docstatus === 2) return 'cancelled'
  if (contract.status === 'Active') return 'active'
  if (contract.status === 'Unsigned') return 'unsigned'
  if ((contractDaysRemaining(contract.end_date, today) ?? 1) < 0) return 'expired'
  return 'inactive'
}

export function contractStatusLabel(status: ContractDisplayStatus): string {
  return ({
    draft: 'پیش‌نویس', active: 'فعال', expired: 'پایان‌یافته', inactive: 'غیرفعال',
    unsigned: 'امضانشده', cancelled: 'لغوشده'
  } as const)[status]
}

export function contractStatusColor(status: ContractDisplayStatus): 'neutral' | 'success' | 'warning' | 'error' | 'primary' {
  return ({ draft: 'neutral', active: 'success', expired: 'warning', inactive: 'neutral', unsigned: 'primary', cancelled: 'error' } as const)[status]
}

export function contractPartyTypeLabel(type: ContractRecord['party_type']): string {
  return ({ Customer: 'مشتری', Supplier: 'تأمین‌کننده', Employee: 'کارمند' })[type]
}

export function remainingTimeText(endDate?: string | null, today = todayIso()): string {
  if (!endDate) return 'بدون تاریخ پایان'
  const days = contractDaysRemaining(endDate, today)
  if (days === null) return '—'
  if (days < 0) return `${toPersianDigits(Math.abs(days))} روز از پایان گذشته است`
  if (days === 0) return 'امروز پایان می‌یابد'
  return `${toPersianDigits(days)} روز باقی‌مانده`
}

const paymentHeading = 'شرایط پرداخت:'
const detailsHeading = 'موضوع و توضیحات:'

/**
 * Contract has no standalone title/payment-terms fields in ERPNext v15.
 * Keep them as readable, plain-text sections in its standard contract_terms field.
 */
export function composeContractTerms(form: Pick<ContractFormState, 'title' | 'paymentTerms' | 'details'>): string {
  const sections = [form.title.trim()]
  if (form.paymentTerms.trim()) sections.push(`${paymentHeading}\n${form.paymentTerms.trim()}`)
  if (form.details.trim()) sections.push(`${detailsHeading}\n${form.details.trim()}`)
  return sections.join('\n\n')
}

export function splitContractTerms(terms?: string | null): { title: string, paymentTerms: string, details: string } {
  const text = contractTermsText(terms ?? '').replace(/\r\n?/g, '\n').trim()
  if (!text) return { title: '', paymentTerms: '', details: '' }
  const firstBreak = text.indexOf('\n')
  const title = (firstBreak < 0 ? text : text.slice(0, firstBreak)).trim()
  let body = firstBreak < 0 ? '' : text.slice(firstBreak + 1).trim()
  let paymentTerms = ''
  let details = ''
  if (body.startsWith(paymentHeading)) {
    body = body.slice(paymentHeading.length).trim()
    const detailsIndex = body.indexOf(`\n\n${detailsHeading}`)
    if (detailsIndex >= 0) {
      paymentTerms = body.slice(0, detailsIndex).trim()
      details = body.slice(detailsIndex + detailsHeading.length + 2).trim()
    } else {
      paymentTerms = body
    }
  } else if (body.startsWith(detailsHeading)) {
    details = body.slice(detailsHeading.length).trim()
  } else {
    details = body
  }
  return { title, paymentTerms, details }
}

function contractTermsText(terms: string): string {
  if (!/^\s*<(?:div|p|h[1-6]|section|ul|ol|table)\b/i.test(terms) || typeof document === 'undefined') return terms
  const template = document.createElement('template')
  template.innerHTML = terms.replace(/<br\s*\/?>|<\/(?:div|p|h[1-6]|li|tr)>/gi, '\n')
  for (const element of template.content.querySelectorAll('script, style')) element.remove()
  return template.content.textContent ?? ''
}

export function isContractInvoice(type: string | null | undefined): type is ContractDocumentType {
  return type === 'Sales Invoice' || type === 'Purchase Invoice'
}

export function emptyContractForm(): ContractFormState {
  return {
    title: '', partyType: 'Customer', partyName: '', startDate: '', endDate: '', template: '',
    paymentTerms: '', details: '', isSigned: false, documentType: '', documentName: ''
  }
}

export function contractFormFromRecord(record: ContractRecord): ContractFormState {
  const terms = splitContractTerms(record.contract_terms)
  return {
    ...terms,
    partyType: record.party_type === 'Supplier' ? 'Supplier' : 'Customer',
    partyName: record.party_name,
    startDate: record.start_date ?? '',
    endDate: record.end_date ?? '',
    template: record.contract_template ?? '',
    isSigned: record.is_signed === 1,
    documentType: isContractInvoice(record.document_type) ? record.document_type : '',
    documentName: isContractInvoice(record.document_type) ? record.document_name ?? '' : ''
  }
}

export function contractTitle(record: Pick<ContractRecord, 'name' | 'party_full_name' | 'contract_terms'>): string {
  return splitContractTerms(record.contract_terms).title || record.party_full_name?.trim() || record.name
}

export function contractFormErrors(form: ContractFormState): { name: string, message: string }[] {
  const errors: { name: string, message: string }[] = []
  if (!form.title.trim()) errors.push({ name: 'title', message: 'عنوان قرارداد را وارد کنید.' })
  if (!form.partyName) errors.push({ name: 'partyName', message: 'طرف قرارداد را انتخاب کنید.' })
  if (!form.startDate) errors.push({ name: 'startDate', message: 'تاریخ شروع قرارداد را انتخاب کنید.' })
  else if (isoDay(form.startDate) === null) errors.push({ name: 'startDate', message: 'تاریخ شروع معتبر نیست.' })
  if (form.endDate && isoDay(form.endDate) === null) errors.push({ name: 'endDate', message: 'تاریخ پایان معتبر نیست.' })
  else if (form.endDate && form.startDate && form.endDate < form.startDate) {
    errors.push({ name: 'endDate', message: 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.' })
  }
  if (form.documentName && !form.documentType) errors.push({ name: 'documentType', message: 'نوع سند مرتبط را مشخص کنید.' })
  return errors
}

export function contractPayload(form: ContractFormState, previous?: ContractRecord): Record<string, unknown> {
  const existingTerms = previous ? splitContractTerms(previous.contract_terms) : null
  const sameTerms = existingTerms && existingTerms.title === form.title.trim()
    && existingTerms.details === form.details.trim() && existingTerms.paymentTerms === form.paymentTerms.trim()
  const payload: Record<string, unknown> = {
    party_type: form.partyType,
    party_name: form.partyName,
    start_date: form.startDate || null,
    end_date: form.endDate || null,
    contract_template: form.template || null,
    is_signed: form.isSigned ? 1 : 0
  }
  if (!sameTerms) payload.contract_terms = composeContractTerms(form)
  if (!previous?.document_type || isContractInvoice(previous.document_type) || form.documentType) {
    payload.document_type = form.documentType || null
    payload.document_name = form.documentType ? form.documentName || null : null
  }
  if (previous && (form.partyType !== previous.party_type || form.partyName !== previous.party_name)) {
    payload.party_full_name = null
  }
  if (previous) payload.modified = previous.modified
  return payload
}

export async function listContracts(options: ContractListOptions): Promise<{ rows: ContractRecord[], hasNext: boolean }> {
  const today = options.today ?? todayIso()
  const filters: Filter[] = []
  if (options.status === 'draft') filters.push(['docstatus', '=', 0])
  if (options.status === 'cancelled') filters.push(['docstatus', '=', 2])
  if (options.status === 'active' || options.status === 'near_due') filters.push(['docstatus', '=', 1], ['status', '=', 'Active'])
  if (options.status === 'unsigned') filters.push(['docstatus', '=', 1], ['status', '=', 'Unsigned'])
  if (options.status === 'inactive' || options.status === 'expired') filters.push(['docstatus', '=', 1], ['status', '=', 'Inactive'])
  if (options.status === 'expired') filters.push(['end_date', '<', today])
  if (options.status === 'near_due') {
    filters.push(['end_date', '>=', today], ['end_date', '<=', addDaysToIso(today, 30)])
  }
  if (options.party) {
    const [type, ...parts] = options.party.split('::')
    const name = parts.join('::')
    if ((type === 'Customer' || type === 'Supplier') && name) filters.push(['party_type', '=', type], ['party_name', '=', name])
  }
  const search = options.search.trim().replace(/[\\%_]/g, '\\$&')
  const orFilters: Filter[] = search ? [
    ['name', 'like', `%${toLatinDigits(search)}%`], ['party_full_name', 'like', `%${search}%`], ['contract_terms', 'like', `%${search}%`]
  ] : []
  const rows = await clientList<ContractRecord>(CONTRACT_DOCTYPE, [
    'name', 'modified', 'docstatus', 'party_type', 'party_name', 'party_full_name', 'status',
    'start_date', 'end_date', 'contract_template', 'contract_terms', 'is_signed', 'document_type', 'document_name'
  ], {
    filters, orFilters, start: (options.page - 1) * CONTRACT_PAGE_SIZE,
    limit: CONTRACT_PAGE_SIZE + 1, order: 'modified desc'
  })
  const pageRows = rows.slice(0, CONTRACT_PAGE_SIZE)
  const enriched = await Promise.all(pageRows.map(async row => {
    if (!isContractInvoice(row.document_type) || !row.document_name) return { ...row, linked_document: null }
    const linked = await getLinkedContractDocument(row.document_type, row.document_name).catch(() => null)
    return { ...row, linked_document: linked }
  }))
  return { rows: enriched, hasNext: rows.length > CONTRACT_PAGE_SIZE }
}

export async function getContractSummary(today = todayIso()): Promise<ContractSummary> {
  const [active, nearDue] = await Promise.all([
    clientCount([['docstatus', '=', 1], ['status', '=', 'Active']]),
    clientCount([
      ['docstatus', '=', 1], ['status', '=', 'Active'], ['end_date', '>=', today], ['end_date', '<=', addDaysToIso(today, 30)]
    ])
  ])
  return { active, nearDue }
}

export async function listContractParties(): Promise<ContractPartyChoice[]> {
  const [customers, suppliers] = await Promise.allSettled([
    clientList<{ name: string, customer_name?: string }>('Customer', ['name', 'customer_name'], { limit: 500, order: 'customer_name asc' }),
    clientList<{ name: string, supplier_name?: string }>('Supplier', ['name', 'supplier_name'], { limit: 500, order: 'supplier_name asc' })
  ])
  const rows: ContractPartyChoice[] = []
  if (customers.status === 'fulfilled') {
    rows.push(...customers.value.map(row => ({ type: 'Customer' as const, name: row.name, label: row.customer_name?.trim() || row.name })))
  }
  if (suppliers.status === 'fulfilled') {
    rows.push(...suppliers.value.map(row => ({ type: 'Supplier' as const, name: row.name, label: row.supplier_name?.trim() || row.name })))
  }
  if (!rows.length && customers.status === 'rejected' && suppliers.status === 'rejected') throw customers.reason
  return rows
}

export async function loadContractFormOptions(): Promise<ContractFormOptions> {
  const warnings: string[] = []
  const [parties, templates] = await Promise.all([
    listContractParties().catch(error => { warnings.push('فهرست مشتریان و تأمین‌کنندگان کامل بارگیری نشد.'); throw error }),
    clientList<ContractTemplateChoice>('Contract Template', ['name', 'title'], { limit: 200, order: 'title asc' })
      .catch(() => { warnings.push('فهرست الگوهای قرارداد در دسترس نیست.'); return [] as ContractTemplateChoice[] })
  ])
  return { parties, templates, warnings }
}

export async function listLinkedContractDocuments(type: ContractDocumentType, party: string): Promise<LinkedContractDocument[]> {
  if (!party) return []
  const filters: Filter[] = [[type === 'Sales Invoice' ? 'customer' : 'supplier', '=', party], ['docstatus', '!=', 2]]
  return clientList<LinkedContractDocument>(type, ['name', 'posting_date', 'grand_total', 'currency', 'docstatus'], {
    filters, limit: 100, order: 'posting_date desc'
  })
}

export async function getContract(name: string): Promise<ContractRecord> {
  const response = await frappeRequest<{ data?: ContractRecord }>(resource(CONTRACT_DOCTYPE, name))
  if (!response?.data?.name) throw new Error('قرارداد موردنظر پیدا نشد.')
  return response.data
}

export async function saveContract(form: ContractFormState, previous?: ContractRecord): Promise<ContractRecord> {
  const errors = contractFormErrors(form)
  if (errors.length) throw new Error(errors[0]!.message)
  const response = await frappeRequest<{ data?: ContractRecord }>(resource(CONTRACT_DOCTYPE, previous?.name), {
    method: previous ? 'PUT' : 'POST', body: contractPayload(form, previous)
  })
  if (!response?.data?.name) throw new Error('پاسخ ذخیرهٔ قرارداد قابل‌تأیید نیست.')
  return response.data
}

export async function submitContract(record: ContractRecord): Promise<ContractRecord> {
  const response = await frappeRequest<{ message?: ContractRecord }>('/api/method/frappe.client.submit', {
    method: 'POST', body: { doc: record }
  })
  if (!response?.message?.name) throw new Error('پاسخ ثبت نهایی قرارداد قابل‌تأیید نیست.')
  return response.message
}

export async function cancelContract(name: string): Promise<void> {
  await frappeRequest('/api/method/frappe.client.cancel', {
    method: 'POST', body: { doctype: CONTRACT_DOCTYPE, name }
  })
}

export async function deleteContract(name: string): Promise<void> {
  await frappeRequest(resource(CONTRACT_DOCTYPE, name), { method: 'DELETE' })
}

export async function getLinkedContractDocument(type: ContractDocumentType, name: string): Promise<LinkedContractDocument> {
  const response = await frappeRequest<{ data?: LinkedContractDocument }>(resource(type, name))
  if (!response?.data?.name) throw new Error('سند مرتبط پیدا نشد.')
  return response.data
}

export function formatLinkedDocumentAmount(document?: LinkedContractDocument | null): string {
  if (!document || document.grand_total === null || document.grand_total === undefined) return '—'
  return document.currency === 'IRR'
    ? formatRialAsToman(document.grand_total)
    : formatCurrencyAmount(document.grand_total, document.currency)
}

export function linkedDocumentRoute(document: Pick<ContractRecord, 'document_type' | 'document_name'>) {
  if (!document.document_name) return undefined
  if (document.document_type === 'Sales Invoice') return { name: 'sales-record', params: { id: document.document_name } }
  if (document.document_type === 'Purchase Invoice') return { name: 'purchase-record', params: { id: document.document_name } }
  return undefined
}

export async function listContractAttachments(contractName: string): Promise<ContractAttachment[]> {
  return clientList<ContractAttachment>('File', ['name', 'file_name', 'file_url', 'is_private', 'creation', 'file_size'], {
    filters: [['attached_to_doctype', '=', CONTRACT_DOCTYPE], ['attached_to_name', '=', contractName], ['is_private', '=', 1]],
    limit: 100, order: 'creation desc'
  })
}

export function privateAttachmentUrl(value: string): string | null {
  const prefix = '/private/files/'
  if (!value.startsWith(prefix)) return null
  try {
    const name = decodeURIComponent(value.slice(prefix.length))
    if (!name || name === '.' || name === '..' || /[/\\\p{Cc}]/u.test(name)) return null
    return prefix + encodeURIComponent(name)
  } catch {
    return null
  }
}

export function validateContractFile(file: File): string | null {
  if (file.size > 10 * 1024 * 1024) return 'حجم فایل نباید بیشتر از ۱۰ مگابایت باشد.'
  const extension = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''
  if (!['pdf', 'png', 'jpg', 'jpeg', 'webp', 'doc', 'docx', 'xls', 'xlsx'].includes(extension)) {
    return 'فایل قرارداد باید PDF، تصویر یا سند Word و Excel باشد.'
  }
  return null
}

export async function uploadPrivateContractAttachment(contractName: string, file: File): Promise<ContractAttachment> {
  const invalid = validateContractFile(file)
  if (invalid) throw new Error(invalid)
  const body = new FormData()
  body.append('file', file)
  body.append('is_private', '1')
  body.append('doctype', CONTRACT_DOCTYPE)
  body.append('docname', contractName)
  const payload = await frappeRequest<{ message?: ContractAttachment }>('/api/method/upload_file', { method: 'POST', body })
  if (!payload?.message?.name || payload.message.is_private !== 1 || !privateAttachmentUrl(payload.message.file_url)) {
    throw new Error('پاسخ بارگذاری پیوست خصوصی قابل‌تأیید نیست.')
  }
  return payload.message
}

export function contractError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return error instanceof Error && error.message ? error.message : fallback
  if (error.excType === 'TimestampMismatchError') return 'این قرارداد هم‌زمان تغییر کرده است. آخرین نسخه را باز کنید و دوباره تلاش کنید.'
  if (error.excType === 'LinkExistsError') return 'قرارداد دارای ارتباط یا وابستگی در ERPNext است و قابل حذف نیست.'
  if (error.excType === 'UpdateAfterSubmitError') return 'این بخش پس از ثبت نهایی قابل ویرایش نیست.'
  if (error.kind === 'permission') return 'مجوز انجام این عملیات روی قرارداد را ندارید.'
  if (error.kind === 'network' || error.kind === 'timeout') return 'ارتباط با ERPNext برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.'
  if (error.kind === 'auth') return 'نشست شما منقضی شده است؛ دوباره وارد شوید.'
  if (error.status === 404) return 'قرارداد موردنظر پیدا نشد.'
  return error.userMessage || fallback
}
