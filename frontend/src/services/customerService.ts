import { FrappeApiError, frappeRequest } from './frappeClient.ts'
import { normalizeIranianMobile, toLatinDigits } from '../utils/localization.ts'
import { isIranianCompanyId, isIranianPersonalId, normalizeIdentifier, normalizeIranianLandline } from '../utils/iranianIdentifiers.ts'

export const CUSTOMER_TYPES = [
  { value: 'Individual', label: 'حقیقی' },
  { value: 'Company', label: 'حقوقی' }
] as const
export type CustomerType = typeof CUSTOMER_TYPES[number]['value']
const legacyTypeLabels: Readonly<Record<string, string>> = { Partnership: 'مشارکت' }
export const customerTypeLabel = (value: string) =>
  CUSTOMER_TYPES.find(type => type.value === value)?.label ?? legacyTypeLabels[value] ?? value
export type CustomerStatus = 'all' | 'active' | 'disabled'
export const CUSTOMER_PAGE_SIZE = 20
export const RELATED_PAGE_SIZE = 5

const groupLabels: Readonly<Record<string, string>> = {
  Commercial: 'تجاری',
  Corporate: 'شرکتی',
  Individual: 'اشخاص حقیقی',
  Government: 'دولتی',
  'Non Profit': 'غیرانتفاعی',
  'Demo Customer Group': 'گروه مشتری آزمایشی'
}

export const customerGroupLabel = (name: string) => Object.prototype.hasOwnProperty.call(groupLabels, name) ? groupLabels[name]! : name
export const countryLabel = (name: string) => name === 'Iran' ? 'ایران' : name

const personalId = 'custom_ir_personal_national_id'
const companyId = 'custom_ir_company_national_id'
const registrationNumber = 'custom_ir_company_registration_number'
type IdentityField = typeof personalId | typeof companyId | typeof registrationNumber
type CustomerIdentity = Partial<Record<IdentityField, string | null>>

export interface Customer extends CustomerIdentity {
  name: string
  modified: string
  customer_name: string
  customer_type: CustomerType
  customer_group?: string | null
  tax_id?: string | null
  customer_details?: string | null
  disabled: 0 | 1
}

export interface CustomerForm extends Partial<Record<IdentityField, string>> {
  customer_name: string
  customer_type: CustomerType
  customer_group: string
  disabled: boolean
  tax_id: string
  customer_details: string
}

export function customerIdentityErrors(form: CustomerForm): { name: IdentityField, message: string }[] {
  const person = normalizeIdentifier(form[personalId] ?? '')
  const company = normalizeIdentifier(form[companyId] ?? '')
  const registration = normalizeIdentifier(form[registrationNumber] ?? '')
  const errors: { name: IdentityField, message: string }[] = []
  if (form.customer_type === 'Individual' && person && !isIranianPersonalId(person)) {
    errors.push({ name: personalId, message: 'کد ملی معتبر ۱۰ رقمی وارد کنید.' })
  }
  if (form.customer_type === 'Company') {
    if (company && !isIranianCompanyId(company)) errors.push({ name: companyId, message: 'شناسهٔ ملی معتبر ۱۱ رقمی وارد کنید.' })
    if (registration && !/^\d{1,140}$/.test(registration)) {
      errors.push({ name: registrationNumber, message: 'شمارهٔ ثبت را فقط با رقم وارد کنید.' })
    }
  }
  return errors
}

interface LinkedDocument {
  name: string
  modified: string
}

interface CustomerRelation extends LinkedDocument {
  links?: { link_doctype: string, link_name: string }[]
}

interface ContactEmail {
  name?: string
  email_id: string
  is_primary: 0 | 1
}

interface ContactPhone {
  name?: string
  phone: string
  is_primary_phone?: 0 | 1
  is_primary_mobile_no?: 0 | 1
}

export interface Contact extends CustomerRelation {
  full_name: string
  first_name?: string
  last_name?: string
  company_name?: string
  email_id?: string
  mobile_no?: string
  phone?: string
  is_primary_contact?: 0 | 1
  email_ids?: ContactEmail[]
  phone_nos?: ContactPhone[]
}

export interface ContactForm {
  first_name: string
  last_name: string
  email_id: string
  mobile_no: string
  phone: string
  is_primary_contact: boolean
}

export const ADDRESS_TYPES = [
  { value: 'Billing', label: 'صورتحساب' },
  { value: 'Shipping', label: 'ارسال' },
  { value: 'Office', label: 'دفتر' },
  { value: 'Personal', label: 'شخصی' },
  { value: 'Plant', label: 'کارخانه' },
  { value: 'Postal', label: 'پستی' },
  { value: 'Shop', label: 'فروشگاه' },
  { value: 'Subsidiary', label: 'شرکت تابعه' },
  { value: 'Warehouse', label: 'انبار' },
  { value: 'Current', label: 'فعلی' },
  { value: 'Permanent', label: 'دائمی' },
  { value: 'Other', label: 'سایر' }
] as const

export interface AddressForm {
  address_type: string
  address_line1: string
  city: string
  state: string
  country: string
  pincode: string
  is_primary_address: boolean
}

export interface Address extends CustomerRelation, Omit<AddressForm, 'is_primary_address'> {
  address_line2?: string | null
  is_primary_address?: 0 | 1
  disabled?: 0 | 1
}

type RelatedType = 'Contact' | 'Address'
export type PartyDoctype = 'Customer' | 'Supplier'
type CustomerDoctype = PartyDoctype | RelatedType
export interface PartyListOptions {
  search: string
  type: CustomerType | 'all'
  status: CustomerStatus
  page: number
}
type Filter = [field: string, operator: string, value: string | number]
  | [doctype: 'Dynamic Link', field: string, operator: '=', value: string]

const resource = (doctype: string, name?: string) =>
  `/api/resource/${encodeURIComponent(doctype)}${name ? '/' + encodeURIComponent(name) : ''}`

export async function getList<T>(doctype: string, fields: string[], options: {
  start: number
  limit: number
  order: string
  filters?: Filter[]
  orFilters?: Filter[]
}) {
  const query = new URLSearchParams({
    fields: JSON.stringify(fields),
    limit_start: String(options.start),
    limit_page_length: String(options.limit),
    order_by: options.order
  })
  if (options.filters?.length) query.set('filters', JSON.stringify(options.filters))
  if (options.orFilters?.length) query.set('or_filters', JSON.stringify(options.orFilters))
  const response = await frappeRequest<{ data: T[] }>(`${resource(doctype)}?${query}`)
  if (!Array.isArray(response?.data)) throw new Error('Invalid Frappe list response')
  return response.data
}

export async function documentRequest<T>(doctype: CustomerDoctype, name?: string, body?: Record<string, unknown>) {
  const response = await frappeRequest<{ data: T & LinkedDocument }>(resource(doctype, name), {
    method: body ? (name ? 'PUT' : 'POST') : 'GET',
    body
  })
  if (!response?.data?.name) {
    if (body) throw new FrappeApiError({ status: 200, kind: 'server', userMessage: 'پاسخ ذخیره از ERPNext قابل‌تأیید نیست.' })
    throw new Error('Invalid Frappe document response')
  }
  return response.data
}

export async function listCustomers(options: PartyListOptions) {
  const filters: Filter[] = []
  if (options.type !== 'all') filters.push(['customer_type', '=', options.type])
  if (options.status !== 'all') filters.push(['disabled', '=', options.status === 'disabled' ? 1 : 0])
  const digits = normalizeIdentifier(options.search)
  const search = digits.replace(/[\\%_]/g, '\\$&')
  const orFilters: Filter[] = search ? [
    ['customer_name', 'like', `%${search}%`],
    ['name', 'like', `%${search}%`]
  ] : []
  const fields = ['name', 'customer_name', 'customer_type', 'customer_group', 'disabled']
  const pagination = {
    start: (options.page - 1) * CUSTOMER_PAGE_SIZE,
    limit: CUSTOMER_PAGE_SIZE + 1,
    order: 'modified desc, name asc'
  }
  let rows: Customer[]
  if (search) {
    // Keep search input out of access-log URLs, including partial and malformed ID input.
    // Normalized digits match stored Latin identifiers and keep leading zeros.
    if (/^\d{10}$/.test(digits)) orFilters.push([personalId, '=', digits])
    if (/^\d{11}$/.test(digits)) orFilters.push([companyId, '=', digits])
    if (/^\d+$/.test(digits)) orFilters.push(['tax_id', '=', digits])
    const response = await frappeRequest<{ message: Customer[] }>('/api/method/frappe.client.get_list', {
      method: 'POST',
      body: { doctype: 'Customer', fields, filters, or_filters: orFilters,
        limit_start: pagination.start, limit_page_length: pagination.limit, order_by: pagination.order }
    })
    if (!Array.isArray(response?.message)) throw new Error('Invalid Frappe list response')
    rows = response.message
  } else {
    rows = await getList<Customer>('Customer', fields, { ...pagination, filters, orFilters })
  }
  return { rows: rows.slice(0, CUSTOMER_PAGE_SIZE), hasNext: rows.length > CUSTOMER_PAGE_SIZE }
}

export async function hasCustomerPermission(doctype: CustomerDoctype, permission: 'read' | 'create' | 'write' | 'delete', name = '') {
  const query = new URLSearchParams({ doctype, docname: name, perm_type: permission })
  const result = await frappeRequest<{ message?: { has_permission?: boolean | number } }>(
    `/api/method/frappe.client.has_permission?${query}`
  )
  return result?.message?.has_permission === true || result?.message?.has_permission === 1
}

export const getCustomer = (name: string) => documentRequest<Customer>('Customer', name)
export const getContact = (name: string) => documentRequest<Contact>('Contact', name)
export const getAddress = (name: string) => documentRequest<Address>('Address', name)

export async function deleteParty(name: string, party: PartyDoctype = 'Customer') {
  await frappeRequest(resource(party, name), { method: 'DELETE' })
}

export const deleteCustomer = (name: string) => deleteParty(name, 'Customer')

export function saveCustomer(form: CustomerForm, previous?: Customer) {
  const errors = customerIdentityErrors(form)
  if (errors.length) throw new Error(errors[0]!.message)
  const body: Record<string, unknown> = {
    customer_name: form.customer_name.trim(),
    customer_type: form.customer_type,
    disabled: Number(form.disabled)
  }
  if (previous) body.modified = previous.modified
  if (form.customer_group || previous?.customer_group) body.customer_group = form.customer_group || null
  if (form.tax_id !== (previous?.tax_id ?? '')) {
    body.tax_id = normalizeIdentifier(form.tax_id) || null
  }
  const identityFields: IdentityField[] = form.customer_type === 'Individual' ? [personalId]
    : form.customer_type === 'Company' ? [companyId, registrationNumber] : []
  for (const field of identityFields) {
    if (form[field] === undefined) continue
    const value = normalizeIdentifier(form[field] ?? '')
    if (value !== (previous?.[field] ?? '')) body[field] = value || null
  }
  if (form.customer_details !== (previous?.customer_details ?? '')) {
    body.customer_details = form.customer_details.trim() || null
  }
  return documentRequest<Customer>('Customer', previous?.name, body)
}

export async function listCustomerRelations<T extends Contact | Address>(doctype: RelatedType, customer: string, page: number, party: PartyDoctype = 'Customer') {
  const fields = doctype === 'Contact'
    ? ['name', 'full_name', 'email_id', 'mobile_no', 'phone', 'is_primary_contact']
    : ['name', 'address_type', 'address_line1', 'address_line2', 'city', 'state', 'country', 'pincode', 'disabled', 'is_primary_address']
  const rows = await getList<T>(doctype, fields, {
    start: (page - 1) * RELATED_PAGE_SIZE,
    limit: RELATED_PAGE_SIZE + 1,
    order: `\`tab${doctype}\`.\`creation\` desc, \`tab${doctype}\`.\`name\` asc`,
    filters: [['Dynamic Link', 'link_doctype', '=', party], ['Dynamic Link', 'link_name', '=', customer]]
  })
  return { rows: rows.slice(0, RELATED_PAGE_SIZE), hasNext: rows.length > RELATED_PAGE_SIZE }
}

export async function listCustomerChoices(doctype: 'Country' | 'Customer Group' | 'Supplier Group') {
  const names: string[] = []
  const limit = 100
  for (let start = 0; ; start += limit) {
    const rows = await getList<{ name: string }>(doctype, ['name'], {
      start, limit, order: 'name asc',
      filters: doctype !== 'Country' ? [['is_group', '=', 0]] : []
    })
    names.push(...rows.map(row => row.name))
    if (rows.length < limit) return names
  }
}

const customerLinks = (name: string, party: PartyDoctype) => [{ link_doctype: party, link_name: name }]

function updateContactPhone(
  phones: ContactPhone[], number: string, field: 'is_primary_phone' | 'is_primary_mobile_no',
  normalize: (value: string) => string | null
): ContactPhone[] {
  const normalized = normalize(number)
  if (number && !normalized) throw new Error('Invalid Iranian phone')
  const otherField = field === 'is_primary_phone' ? 'is_primary_mobile_no' : 'is_primary_phone'
  const primary = phones.find(row => row[field])
  const existing = normalized && phones.find(row => normalize(row.phone) === normalized)
  const updated = phones.flatMap<ContactPhone>(row => {
    if (row === existing) return [{ ...row, [field]: 1 }]
    if (row !== primary) return [row]
    if (row[otherField]) return [{ ...row, [field]: 0 }]
    return normalized && !existing ? [{ ...row, phone: normalized }] : []
  })
  if (normalized && !existing && (!primary || primary[otherField])) {
    updated.push({ phone: normalized, [field]: 1 })
  }
  return updated
}

export function saveContact(customer: string, form: ContactForm, previous?: Contact, party: PartyDoctype = 'Customer') {
  const body: Record<string, unknown> = {
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim()
  }
  if (previous) body.modified = previous.modified
  else body.links = customerLinks(customer, party)
  if (form.is_primary_contact !== Boolean(previous?.is_primary_contact)) {
    body.is_primary_contact = Number(form.is_primary_contact)
  }

  const email = form.email_id.trim()
  if (email !== (previous?.email_id ?? '')) {
    const emails = previous?.email_ids ?? []
    const primary = emails.find(row => row.is_primary)
    const existing = email && emails.find(row => row.email_id.toLowerCase() === email.toLowerCase())
    if (existing) {
      body.email_ids = emails.map(row => ({ ...row, is_primary: Number(row === existing) }))
    } else if (primary) {
      body.email_ids = emails.flatMap(row => row !== primary ? [row] : email ? [{ ...row, email_id: email }] : [])
    } else {
      body.email_ids = [...emails, { email_id: email, is_primary: 1 }]
    }
  }

  const originalPhones = previous?.phone_nos ?? []
  let phones = originalPhones
  if (form.mobile_no !== (previous?.mobile_no ?? '')) {
    phones = updateContactPhone(phones, form.mobile_no.trim(), 'is_primary_mobile_no', normalizeIranianMobile)
  }
  if (form.phone !== (previous?.phone ?? '')) {
    phones = updateContactPhone(phones, form.phone.trim(), 'is_primary_phone', normalizeIranianLandline)
  }
  if (phones !== originalPhones) body.phone_nos = phones
  return documentRequest<Contact>('Contact', previous?.name, body)
}

export function saveAddress(customer: Customer, form: AddressForm, previous?: Address, party: PartyDoctype = 'Customer') {
  const body: Record<string, unknown> = {
    address_type: form.address_type,
    address_line1: form.address_line1.trim(),
    city: form.city.trim(),
    state: form.state.trim(),
    country: form.country
  }
  if (form.pincode !== (previous?.pincode ?? '')) body.pincode = toLatinDigits(form.pincode.trim())
  if (previous) body.modified = previous.modified
  else {
    body.address_title = customer.customer_name
    body.links = customerLinks(customer.name, party)
  }
  if (form.is_primary_address !== Boolean(previous?.is_primary_address)) {
    body.is_primary_address = Number(form.is_primary_address)
  }
  return documentRequest<Address>('Address', previous?.name, body)
}

export function isCustomerSaveUncertain(error: unknown): boolean {
  return error instanceof FrappeApiError && ['network', 'timeout', 'aborted', 'server'].includes(error.kind)
}

export function customerError(error: unknown, fallback: string): string {
  if (!(error instanceof FrappeApiError)) return fallback
  if (error.excType === 'TimestampMismatchError') {
    return 'این رکورد هم‌زمان تغییر کرده است. آخرین نسخه را باز کنید و دوباره ویرایش کنید.'
  }
  if (error.status === 404) return 'رکورد موردنظر پیدا نشد.'
  if (error.excType === 'DuplicateEntryError' || error.excType === 'NameError') {
    return 'نام یا شناسهٔ واردشده با رکورد دیگری در ERPNext تداخل دارد.'
  }
  if (error.excType === 'LinkExistsError') {
    return 'این رکورد دارای اسناد یا اطلاعات مرتبط در ERPNext است و قابل حذف نیست. می‌توانید آن را غیرفعال کنید.'
  }
  return error.userMessage
}

export function deletePartyError(error: unknown, partyLabel: string): string {
  if (error instanceof FrappeApiError && (error.kind === 'permission' || error.excType === 'PermissionError')) {
    return `مجوز حذف ${partyLabel} را ندارید.`
  }
  if (error instanceof FrappeApiError && error.excType === 'LinkExistsError') {
    return `${partyLabel} دارای اسناد یا اطلاعات مرتبط در ERPNext است و قابل حذف نیست. می‌توانید آن را غیرفعال کنید.`
  }
  return customerError(error, `حذف ${partyLabel} انجام نشد.`)
}
