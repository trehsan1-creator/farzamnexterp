import { CUSTOMER_PAGE_SIZE, deleteParty, documentRequest, getList, type Customer, type CustomerForm, type PartyListOptions } from './customerService.ts'
import { normalizeIdentifier } from '../utils/iranianIdentifiers.ts'

interface Supplier {
  name: string
  modified: string
  supplier_name: string
  supplier_type: Customer['customer_type']
  supplier_group?: string | null
  supplier_details?: string | null
  tax_id?: string | null
  disabled: 0 | 1
}

// Keep the shared party views independent of Supplier's REST field names.
function toPartyRecord(supplier: Supplier): Customer {
  return {
    name: supplier.name,
    modified: supplier.modified,
    customer_name: supplier.supplier_name,
    customer_type: supplier.supplier_type,
    customer_group: supplier.supplier_group,
    customer_details: supplier.supplier_details,
    tax_id: supplier.tax_id,
    disabled: supplier.disabled
  }
}

export async function getSupplier(name: string) {
  return toPartyRecord(await documentRequest<Supplier>('Supplier', name))
}

export const deleteSupplier = (name: string) => deleteParty(name, 'Supplier')

export async function listSuppliers(options: PartyListOptions) {
  const filters: [string, string, string | number][] = []
  if (options.type !== 'all') filters.push(['supplier_type', '=', options.type])
  if (options.status !== 'all') filters.push(['disabled', '=', options.status === 'disabled' ? 1 : 0])
  const search = options.search.trim().replace(/[\\%_]/g, '\\$&')
  const rows = await getList<Supplier>('Supplier', ['name', 'supplier_name', 'supplier_type', 'supplier_group', 'disabled'], {
    start: (options.page - 1) * CUSTOMER_PAGE_SIZE,
    limit: CUSTOMER_PAGE_SIZE + 1,
    order: 'modified desc, name asc',
    filters,
    orFilters: search ? [['supplier_name', 'like', `%${search}%`], ['name', 'like', `%${search}%`]] : []
  })
  return { rows: rows.slice(0, CUSTOMER_PAGE_SIZE).map(toPartyRecord), hasNext: rows.length > CUSTOMER_PAGE_SIZE }
}

export async function saveSupplier(form: CustomerForm, previous?: Customer) {
  const body: Record<string, unknown> = {
    supplier_name: form.customer_name.trim(),
    supplier_type: form.customer_type,
    disabled: Number(form.disabled)
  }
  if (previous) body.modified = previous.modified
  if (form.customer_group || previous?.customer_group) body.supplier_group = form.customer_group || null
  if (form.tax_id !== (previous?.tax_id ?? '')) body.tax_id = normalizeIdentifier(form.tax_id) || null
  if (form.customer_details !== (previous?.customer_details ?? '')) body.supplier_details = form.customer_details.trim() || null
  return toPartyRecord(await documentRequest<Supplier>('Supplier', previous?.name, body))
}
