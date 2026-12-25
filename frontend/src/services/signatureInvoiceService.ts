import { frappeRequest } from './frappeClient.ts'

export type InvoiceSerialMode = 'auto' | 'inline' | 'appendix' | 'none'
export type InvoiceUnit = 'تومان' | 'ریال'

export interface SignatureInvoiceOptions {
  serials: InvoiceSerialMode
  unit: InvoiceUnit
  payment: boolean
  words: boolean
  remarks: boolean
  settlement: boolean
  signatures: boolean
  terms: boolean
}

export function defaultSignatureInvoiceOptions(): SignatureInvoiceOptions {
  return {
    serials: 'auto',
    unit: 'تومان',
    payment: true,
    words: true,
    remarks: true,
    settlement: true,
    signatures: true,
    terms: true
  }
}

export function buildSignatureInvoiceUrl(
  name: string,
  format: 'html' | 'pdf',
  options: Partial<SignatureInvoiceOptions> = {}
): string {
  const params = new URLSearchParams({ format })
  const merged = { ...defaultSignatureInvoiceOptions(), ...options }
  params.set('serials', merged.serials)
  params.set('unit', merged.unit)
  params.set('payment', merged.payment ? '1' : '0')
  params.set('words', merged.words ? '1' : '0')
  params.set('remarks', merged.remarks ? '1' : '0')
  params.set('settlement', merged.settlement ? '1' : '0')
  params.set('signatures', merged.signatures ? '1' : '0')
  params.set('terms', merged.terms ? '1' : '0')
  return `/__farzam_invoice/${encodeURIComponent(name)}?${params.toString()}`
}

export function invoicePdfFilename(name: string): string {
  const cleaned = String(name || 'invoice').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return `Farzam-Invoice-${cleaned || 'invoice'}.pdf`
}

export async function downloadSignatureInvoicePdf(
  name: string,
  options: Partial<SignatureInvoiceOptions> = {}
): Promise<string> {
  const url = buildSignatureInvoiceUrl(name, 'pdf', options)
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/pdf, application/json' }
  })
  if (!response.ok) {
    let message = 'دریافت فایل PDF انجام نشد.'
    try {
      const data = await response.json() as { error?: string }
      if (data?.error) message = data.error
    } catch {
      if (response.status === 401) message = 'نشست شما منقضی شده است. دوباره وارد شوید.'
      else if (response.status === 403) message = 'مجوز دریافت فایل PDF این فاکتور را ندارید.'
    }
    throw new Error(message)
  }
  const blob = await response.blob()
  const filename = invoicePdfFilename(name)
  const objectUrl = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }
  return filename
}

export interface LinkedSalesInvoiceSummary {
  name: string
  posting_date: string
  grand_total: number | string
  outstanding_amount?: number | string
  currency: string
  docstatus: 0 | 1 | 2
  is_return?: 0 | 1
  status?: string
  customer?: string
  customer_name?: string
}

export async function listCustomerSalesInvoices(customer: string, limit = 10): Promise<LinkedSalesInvoiceSummary[]> {
  const result = await frappeRequest<{ message?: LinkedSalesInvoiceSummary[] }>(
    '/api/method/frappe.client.get_list',
    {
      method: 'POST',
      body: {
        doctype: 'Sales Invoice',
        fields: ['name', 'posting_date', 'grand_total', 'outstanding_amount', 'currency', 'docstatus', 'is_return', 'status'],
        filters: [['customer', '=', customer]],
        order_by: 'posting_date desc, modified desc',
        limit_page_length: limit
      }
    }
  )
  return Array.isArray(result.message) ? result.message : []
}

export async function listItemSalesInvoices(itemCode: string, limit = 8): Promise<LinkedSalesInvoiceSummary[]> {
  const result = await frappeRequest<{ message?: LinkedSalesInvoiceSummary[] }>(
    '/api/method/frappe.client.get_list',
    {
      method: 'POST',
      body: {
        doctype: 'Sales Invoice',
        fields: ['name', 'posting_date', 'grand_total', 'outstanding_amount', 'currency', 'docstatus', 'is_return', 'status', 'customer', 'customer_name'],
        filters: [['Sales Invoice Item', 'item_code', '=', itemCode]],
        order_by: 'posting_date desc, modified desc',
        limit_page_length: limit,
        distinct: 1
      }
    }
  )
  return Array.isArray(result.message) ? result.message : []
}
