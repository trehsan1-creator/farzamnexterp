import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setCsrfToken } from '../src/services/frappeClient.ts'
import {
  CUSTOMER_TYPES, customerIdentityErrors, customerTypeLabel, deleteCustomer, deletePartyError, hasCustomerPermission,
  listCustomerRelations, listCustomers, saveAddress, saveContact, saveCustomer
} from '../src/services/customerService.ts'
import { deleteSupplier } from '../src/services/supplierService.ts'
import { isIranianCompanyId, isIranianPersonalId } from '../src/utils/iranianIdentifiers.ts'
import iranCities from '../src/data/iran-cities.json' with { type: 'json' }

globalThis.window = globalThis
afterEach(() => setCsrfToken(null))

const respond = data => Response.json({ data })
const asUrl = path => new URL(path, 'http://localhost')

test('Iran address choices cover the pinned provinces and distinct city labels', () => {
  const provinces = Object.values(iranCities)
  assert.equal(provinces.length, 31)
  assert.equal(provinces.flat().length, 1479)
  assert.ok(provinces.every(cities => cities.length > 0 && cities.length === new Set(cities).size))
  assert.ok(iranCities['البرز'].includes('کرج'))
  assert.ok(!iranCities['تهران'].includes('کرج'))
})

test('customers search, filter and page through the Frappe resource', async t => {
  setCsrfToken('customer-test-csrf')
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    const url = asUrl(path)
    assert.equal(url.pathname, '/api/method/frappe.client.get_list')
    assert.equal(url.search, '')
    assert.equal(request.method, 'POST')
    const body = JSON.parse(request.body)
    assert.equal(body.limit_start, 20)
    assert.equal(body.limit_page_length, 21)
    assert.equal(body.order_by, 'modified desc, name asc')
    assert.deepEqual(body.filters, [
      ['customer_type', '=', 'Individual'], ['disabled', '=', 1]
    ])
    assert.deepEqual(body.or_filters, [
      ['customer_name', 'like', '%شرکت\\_\\%%'], ['name', 'like', '%شرکت\\_\\%%']
    ])
    return Response.json({ message: Array.from({ length: 21 }, (_, index) => ({ name: `C-${index}` })) })
  })
  const result = await listCustomers({ search: ' شرکت_% ', type: 'Individual', status: 'disabled', page: 2 })
  assert.equal(result.rows.length, 20)
  assert.equal(result.hasNext, true)
})

test('standard permissions and Dynamic Link filters are evaluated server-side', async t => {
  t.mock.method(globalThis, 'fetch', async path => {
    const url = asUrl(path)
    if (url.pathname === '/api/method/frappe.client.has_permission') {
      assert.equal(url.searchParams.get('doctype'), 'Customer')
      assert.equal(url.searchParams.get('perm_type'), 'create')
      assert.equal(url.searchParams.get('docname'), '')
      return Response.json({ message: { has_permission: 0 } })
    }
    assert.equal(url.pathname, '/api/resource/Contact')
    assert.equal(url.searchParams.get('order_by'), '`tabContact`.`creation` desc, `tabContact`.`name` asc')
    assert.deepEqual(JSON.parse(url.searchParams.get('filters')), [
      ['Dynamic Link', 'link_doctype', '=', 'Customer'], ['Dynamic Link', 'link_name', '=', 'C/100']
    ])
    return respond([{ name: 'CONTACT-1' }])
  })
  assert.equal(await hasCustomerPermission('Customer', 'create'), false)
  assert.deepEqual(await listCustomerRelations('Contact', 'C/100', 1), { rows: [{ name: 'CONTACT-1' }], hasNext: false })
})

test('creates and updates only customer form fields, with CSRF and a revision check', async t => {
  const requests = []
  setCsrfToken('customer-test-csrf')
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    assert.equal(request.credentials, 'include')
    assert.equal(request.headers['X-Frappe-CSRF-Token'], 'customer-test-csrf')
    requests.push([path, request.method, JSON.parse(request.body)])
    return respond({ name: 'C/100', modified: '2026-12-24 10:00:00.000000' })
  })
  const draft = { customer_name: ' مشتری تست ', customer_type: 'Company', customer_group: 'Corporate', disabled: false,
    tax_id: '', customer_details: '' }
  const created = await saveCustomer(draft)
  await saveCustomer({ ...draft, customer_group: '', disabled: true }, { ...created, customer_group: 'Corporate' })
  assert.deepEqual(requests, [
    ['/api/resource/Customer', 'POST', { customer_name: 'مشتری تست', customer_type: 'Company', disabled: 0, customer_group: 'Corporate' }],
    ['/api/resource/Customer/C%2F100', 'PUT', {
      customer_name: 'مشتری تست', customer_type: 'Company', disabled: 1, modified: created.modified, customer_group: null
    }]
  ])
})

test('contact edits preserve secondary entries and independent phones, and address links are explicit', async t => {
  setCsrfToken('customer-test-csrf')
  const patches = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    patches.push([path, JSON.parse(request.body)])
    return respond({ name: 'synthetic' })
  })
  await saveContact('C-1', {
    first_name: 'آوا', last_name: '', mobile_no: '۰۹۱۲۳۴۵۶۷۸۹', phone: '۰۲۱-۲۳۴۵۶۷۸۹',
    email_id: 'other@example.invalid', is_primary_contact: true
  }, {
    name: 'CONTACT-1', modified: 'revision', full_name: 'آوا', email_id: 'old@example.invalid', mobile_no: '09120000000', phone: '09120000000',
    email_ids: [
      { name: 'E1', email_id: 'old@example.invalid', is_primary: 1 },
      { name: 'E2', email_id: 'other@example.invalid', is_primary: 0 }
    ],
    phone_nos: [{ name: 'P1', phone: '09120000000', is_primary_phone: 1, is_primary_mobile_no: 1 }]
  })
  await saveAddress({ name: 'C-1', customer_name: 'مشتری تست' }, {
    address_type: 'Billing', country: 'Iran', city: 'تهران', state: '', pincode: '۰۰۱۲۳۴۵۶۷۸',
    address_line1: 'نشانی تست', is_primary_address: true
  })
  await saveAddress({ name: 'C-1', customer_name: 'مشتری تست' }, {
    address_type: 'Billing', country: 'Iran', city: 'تهران', state: 'تهران', pincode: '0012345678',
    address_line1: 'نشانی اصلاح‌شده', is_primary_address: true
  }, {
    name: 'ADDRESS-1', modified: 'revision', address_type: 'Billing', address_line1: 'نشانی تست',
    address_line2: 'ادامهٔ نشانی قدیمی', country: 'Iran', state: 'تهران', city: 'تهران',
    pincode: '0012345678', is_primary_address: 1
  })
  assert.deepEqual(patches[0], ['/api/resource/Contact/CONTACT-1', {
    first_name: 'آوا', last_name: '', modified: 'revision', is_primary_contact: 1,
    email_ids: [
      { name: 'E1', email_id: 'old@example.invalid', is_primary: 0 },
      { name: 'E2', email_id: 'other@example.invalid', is_primary: 1 }
    ],
    phone_nos: [
      { name: 'P1', phone: '+982123456789', is_primary_phone: 1, is_primary_mobile_no: 0 },
      { phone: '+989123456789', is_primary_mobile_no: 1 }
    ]
  }])
  assert.deepEqual(patches[1][1].links, [{ link_doctype: 'Customer', link_name: 'C-1' }])
  assert.equal(patches[1][1].pincode, '0012345678')
  assert.equal(patches[1][1].is_primary_address, 1)
  assert.ok(!('address_line2' in patches[1][1]))
  assert.ok(!('address_line2' in patches[2][1]))
})

test('Iranian identifier checks preserve leading zero, check digits and the distinction between customer types', () => {
  assert.ok(isIranianPersonalId('۰۱۲۳۴۵۶۷۸۹'))
  assert.ok(isIranianCompanyId('۰۰۱۲۳۴۵۶۷۸۱'))
  assert.equal(isIranianPersonalId('123456789'), false)
  assert.equal(isIranianPersonalId('1111111111'), false)
  assert.equal(isIranianPersonalId('0123456788'), false)
  assert.equal(isIranianCompanyId('00123456780'), false)
  assert.equal(isIranianCompanyId('00000000000'), false)
  assert.equal(customerIdentityErrors({ customer_type: 'Individual', custom_ir_personal_national_id: '0123456788' }).length, 1)
  assert.deepEqual(customerIdentityErrors({ customer_type: 'Company', custom_ir_company_national_id: '۰۰۱۲۳۴۵۶۷۸۱' }), [])
})

test('identity fields and the standard tax number are independent strings', async t => {
  setCsrfToken('customer-test-csrf')
  const patches = []
  t.mock.method(globalThis, 'fetch', async (_path, request) => {
    patches.push(JSON.parse(request.body))
    return respond({ name: 'C-1' })
  })
  const form = {
    customer_name: 'نمونه', customer_type: 'Company', customer_group: '',
    disabled: false, tax_id: '۰۰۱۲۳', customer_details: 'توضیح آزمایشی',
    custom_ir_company_national_id: '۰۰۱۲۳۴۵۶۷۸۱', custom_ir_company_registration_number: '۰۰۱۲',
    custom_ir_personal_national_id: '0123456789'
  }
  await saveCustomer(form)
  assert.equal(patches[0].tax_id, '00123')
  assert.equal(patches[0].custom_ir_company_national_id, '00123456781')
  assert.equal(patches[0].custom_ir_company_registration_number, '0012')
  assert.equal(patches[0].customer_details, 'توضیح آزمایشی')
  assert.ok(!('custom_ir_personal_national_id' in patches[0]))
  const previous = { name: 'C-1', modified: 'revision', customer_type: 'Company', tax_id: 'EXISTING-12' }
  await saveCustomer({ ...form, tax_id: previous.tax_id }, previous)
  assert.ok(!('tax_id' in patches[1]))
  assert.throws(() => saveCustomer({ ...form, custom_ir_company_national_id: '00123456780' }, previous))
})

test('identity searches use exact normalized filters and omit identity columns', async t => {
  setCsrfToken('customer-test-csrf')
  const filters = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    assert.equal(path, '/api/method/frappe.client.get_list')
    const body = JSON.parse(request.body)
    assert.ok(!body.fields.some(field => field.startsWith('custom_ir_')))
    filters.push(body.or_filters.find(([field]) => field.startsWith('custom_ir_')))
    return Response.json({ message: [] })
  })
  for (const search of ['۰۱۲۳۴۵۶۷۸۹', '۰۰۱۲۳۴۵۶۷۸۱']) {
    await listCustomers({ search, type: 'all', status: 'all', page: 1 })
  }
  assert.deepEqual(filters, [
    ['custom_ir_personal_national_id', '=', '0123456789'],
    ['custom_ir_company_national_id', '=', '00123456781']
  ])
})

test('customer search covers tax id, codes and normalized digits while keeping leading zeros', async t => {
  setCsrfToken('customer-test-csrf')
  const requests = []
  t.mock.method(globalThis, 'fetch', async (_path, request) => {
    requests.push(JSON.parse(request.body))
    return Response.json({ message: [] })
  })
  await listCustomers({ search: '۰۰۱۲۳۴۵۶۷۸۹۰', type: 'Company', status: 'active', page: 3 })
  await listCustomers({ search: '۰۰۱۲۳', type: 'all', status: 'all', page: 1 })
  await listCustomers({ search: 'CUST-۰۰۰۱۲', type: 'all', status: 'all', page: 1 })
  assert.deepEqual(requests[0].or_filters, [
    ['customer_name', 'like', '%001234567890%'],
    ['name', 'like', '%001234567890%'],
    ['tax_id', '=', '001234567890']
  ])
  assert.deepEqual(requests[0].filters, [['customer_type', '=', 'Company'], ['disabled', '=', 0]])
  assert.equal(requests[0].limit_start, 40)
  assert.deepEqual(requests[1].or_filters, [
    ['customer_name', 'like', '%00123%'],
    ['name', 'like', '%00123%'],
    ['tax_id', '=', '00123']
  ])
  assert.deepEqual(requests[2].or_filters, [
    ['customer_name', 'like', '%CUST-00012%'],
    ['name', 'like', '%CUST-00012%']
  ])
})

test('only individual and company types are offered while legacy labels stay readable', () => {
  assert.deepEqual(CUSTOMER_TYPES.map(type => type.value), ['Individual', 'Company'])
  assert.equal(customerTypeLabel('Individual'), 'حقیقی')
  assert.equal(customerTypeLabel('Company'), 'حقوقی')
  assert.equal(customerTypeLabel('Partnership'), 'مشارکت')
})

test('deleting a party uses standard REST with CSRF and maps dependency or permission errors', async t => {
  setCsrfToken('customer-test-csrf')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    calls.push([path, request.method, request.headers['X-Frappe-CSRF-Token'], request.credentials])
    return Response.json({ message: 'ok' })
  })
  await deleteCustomer('C/100')
  await deleteSupplier('S/200')
  assert.deepEqual(calls, [
    ['/api/resource/Customer/C%2F100', 'DELETE', 'customer-test-csrf', 'include'],
    ['/api/resource/Supplier/S%2F200', 'DELETE', 'customer-test-csrf', 'include']
  ])

  setCsrfToken('customer-test-csrf')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ exc_type: 'LinkExistsError' }, { status: 417 }))
  await assert.rejects(() => deleteCustomer('C-1'), error => {
    assert.match(deletePartyError(error, 'مشتری'), /اسناد یا اطلاعات مرتبط/)
    return true
  })
  setCsrfToken('customer-test-csrf')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ exc_type: 'PermissionError' }, { status: 403 }))
  await assert.rejects(() => deleteCustomer('C-1'), error => {
    assert.equal(deletePartyError(error, 'مشتری'), 'مجوز حذف مشتری را ندارید.')
    return true
  })
})
