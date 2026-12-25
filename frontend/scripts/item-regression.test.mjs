import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { FrappeApiError, setCsrfToken } from '../src/services/frappeClient.ts'
import {
  deleteItem, formatCurrencyAmount, formatItemPrice, formatRialAsToman, getPriceLists, hasItemPermission,
  hasItemPricePermission, isIsoDate, isItemSaveUncertain, isManageableItemPrice, isServiceItemGroup, itemDeleteError,
  itemError, itemFormErrors, itemGroupLabel, itemGroupsForType, itemKindLabel, itemPriceFormErrors, itemPriceFormFromRecord,
  itemTypeFromGroup, itemTypeLabel, latestPurchasePriceDate, listItemGroupChoices,
  listItemPrices, listItems, loadItemFormOptions, parseIrrRate, priceListLabel, safeItemImage, saveItem,
  saveItemPrice, todayIso, tomanFromRial, tomanToRial, uomLabel
} from '../src/services/itemService.ts'

globalThis.window = globalThis
afterEach(() => setCsrfToken(null))

const respond = data => Response.json({ data })
const asUrl = path => new URL(path, 'http://localhost')
const normalized = value => value.replace(/[\u061c\u200e\u200f]/g, '')
const irrLists = [
  { name: 'Standard Buying', buying: 1, selling: 0, currency: 'IRR' },
  { name: 'Standard Selling', buying: 0, selling: 1, currency: 'IRR' }
]

test('sale date reference asks ERPNext for the latest dated purchase in the same unit', async t => {
  t.mock.method(globalThis, 'fetch', async path => {
    const url = asUrl(path)
    assert.equal(url.pathname, '/api/resource/Item%20Price')
    assert.equal(url.searchParams.get('limit_page_length'), '1')
    assert.equal(url.searchParams.get('order_by'), 'valid_from desc, name asc')
    assert.deepEqual(JSON.parse(url.searchParams.get('filters')), [
      ['item_code', '=', 'TRK-100'],
      ['uom', '=', 'Nos'],
      ['currency', '=', 'IRR'],
      ['price_list', 'in', ['Standard Buying']],
      ['valid_from', 'is', 'set']
    ])
    return respond([{ valid_from: '2026-12-24' }])
  })
  assert.equal(await latestPurchasePriceDate('TRK-100', 'Nos', ['Standard Buying']), '2026-12-24')
})

function itemForm(overrides = {}) {
  return {
    item_code: 'TRK-100', item_name: 'ردیاب', item_group: 'Products', stock_uom: 'Nos', description: '',
    image: '', disabled: false, is_stock_item: true, is_purchase_item: true, is_sales_item: true,
    has_serial_no: false, serial_no_series: '', default_warehouse: '', default_company: '', ...overrides
  }
}

test('item search, filters and server pagination use the Frappe resource and get_list APIs', async t => {
  setCsrfToken('item-test-csrf')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    const url = asUrl(path)
    calls.push([url, request])
    if (url.pathname === '/api/method/frappe.client.get_list') {
      return Response.json({ message: Array.from({ length: 21 }, (_, index) => ({ name: `ITEM-${index}` })) })
    }
    return respond(Array.from({ length: 21 }, (_, index) => ({ name: `ITEM-${index}` })))
  })

  const filtered = await listItems({ search: '', group: 'Products', kind: 'stock', status: 'active', page: 2 })
  assert.equal(filtered.rows.length, 20)
  assert.equal(filtered.hasNext, true)
  const [url, request] = calls[0]
  assert.equal(url.pathname, '/api/resource/Item')
  assert.equal(request.method, 'GET')
  assert.equal(url.searchParams.get('limit_start'), '20')
  assert.equal(url.searchParams.get('limit_page_length'), '21')
  assert.equal(url.searchParams.get('order_by'), 'modified desc, name asc')
  assert.deepEqual(JSON.parse(url.searchParams.get('filters')), [
    ['item_group', '=', 'Products'], ['is_stock_item', '=', 1], ['disabled', '=', 0]
  ])
  assert.deepEqual(JSON.parse(url.searchParams.get('fields')), [
    'name', 'item_code', 'item_name', 'item_group', 'stock_uom', 'is_stock_item', 'disabled', 'has_serial_no'
  ])

  await listItems({ search: ' شرکت_% ', group: 'all', kind: 'non_stock', status: 'disabled', page: 1 })
  const [searchUrl, searchRequest] = calls[1]
  assert.equal(searchUrl.pathname, '/api/method/frappe.client.get_list')
  assert.equal(searchUrl.search, '')
  assert.equal(searchRequest.method, 'POST')
  assert.equal(searchRequest.headers['X-Frappe-CSRF-Token'], 'item-test-csrf')
  const body = JSON.parse(searchRequest.body)
  assert.equal(body.doctype, 'Item')
  assert.equal(body.limit_start, 0)
  assert.equal(body.limit_page_length, 21)
  assert.equal(body.order_by, 'modified desc, name asc')
  assert.deepEqual(body.filters, [['is_stock_item', '=', 0], ['disabled', '=', 1]])
  assert.deepEqual(body.or_filters, [
    ['item_name', 'like', '%شرکت\\_\\%%'], ['item_code', 'like', '%شرکت\\_\\%%'], ['description', 'like', '%شرکت\\_\\%%']
  ])

  const plain = await listItems({ search: '', group: 'all', kind: 'all', status: 'all', page: 1 })
  assert.equal(plain.rows.length, 20)
  assert.equal(calls[2][0].searchParams.has('filters'), false)
})

test('standard permissions and item choice loaders ask ERPNext with explicit filters', async t => {
  setCsrfToken('item-test-csrf')
  const requested = []
  t.mock.method(globalThis, 'fetch', async path => {
    const url = asUrl(path)
    requested.push(url)
    if (url.pathname === '/api/method/frappe.client.has_permission') {
      assert.equal(url.searchParams.get('docname'), 'ITEM-1')
      return Response.json({ message: { has_permission: ['Item', 'Item Price'].includes(url.searchParams.get('doctype')) ? 1 : 0 } })
    }
    if (url.pathname === '/api/resource/Item%20Group') return respond([{ name: 'Products' }, { name: 'Services' }])
    if (url.pathname === '/api/resource/Price%20List') {
      return respond([
        { name: 'Standard Selling', buying: 0, selling: 1, currency: 'IRR', enabled: 1 },
        { name: 'Standard Buying', buying: 1, selling: 0, currency: 'IRR', enabled: 1 },
        { name: 'US Selling', buying: 0, selling: 1, currency: 'USD', enabled: 1 },
        { name: 'Disabled IRR', buying: 0, selling: 1, currency: 'IRR', enabled: 0 }
      ])
    }
    throw new Error(`unexpected ${url.pathname}`)
  })
  assert.equal(await hasItemPermission('write', 'ITEM-1'), true)
  assert.equal(await hasItemPricePermission('write', 'ITEM-1'), true)
  assert.equal(await hasItemPermission('read', 'ITEM-1'), true)
  assert.equal(requested[0].searchParams.get('doctype'), 'Item')
  assert.equal(requested[0].searchParams.get('perm_type'), 'write')
  assert.equal(requested[1].searchParams.get('doctype'), 'Item Price')

  assert.deepEqual(await listItemGroupChoices(), ['Products', 'Services'])
  assert.deepEqual(JSON.parse(requested[3].searchParams.get('filters')), [['is_group', '=', 0]])

  assert.deepEqual(await getPriceLists(), [
    { name: 'Standard Selling', buying: 0, selling: 1, currency: 'IRR' },
    { name: 'Standard Buying', buying: 1, selling: 0, currency: 'IRR' }
  ])
  assert.deepEqual(JSON.parse(requested[4].searchParams.get('filters')), [
    ['enabled', '=', 1], ['currency', '=', 'IRR']
  ])
  assert.equal(priceListLabel('Standard Selling'), 'فروش استاندارد')
  assert.equal(priceListLabel('Custom List'), 'Custom List')
  assert.equal(itemGroupLabel('Services'), 'خدمات')
  assert.equal(itemGroupLabel('Other Group'), 'Other Group')
  assert.equal(itemKindLabel(0), 'غیرانبارشونده')
  assert.equal(itemKindLabel(1), 'انبارشونده')
  assert.equal(isServiceItemGroup('Services'), true)
  assert.equal(isServiceItemGroup('Products'), false)
  assert.equal(itemTypeFromGroup('Services'), 'service')
  assert.equal(itemTypeFromGroup('Products'), 'product')
  assert.equal(itemTypeFromGroup('Demo Item Group'), 'product')
  assert.equal(itemTypeLabel('product'), 'کالا')
  assert.equal(itemTypeLabel('service'), 'خدمت')
  const leafGroups = ['Products', 'Raw Material', 'Services', 'Sub Assemblies', 'Consumable', 'Demo Item Group']
  assert.deepEqual(itemGroupsForType('product', leafGroups), ['Products', 'Raw Material', 'Sub Assemblies', 'Consumable', 'Demo Item Group'])
  assert.deepEqual(itemGroupsForType('service', leafGroups), ['Services'])
  assert.equal(uomLabel('Nos'), 'عدد')
  assert.equal(uomLabel('Hour'), 'ساعت')
  assert.equal(uomLabel('Custom UOM'), 'Custom UOM')
})

test('loadItemFormOptions reads groups, UOMs, default company and its warehouses', async t => {
  const requested = []
  t.mock.method(globalThis, 'fetch', async path => {
    const url = asUrl(path)
    requested.push(url)
    if (url.pathname === '/api/resource/Item%20Group') return respond([{ name: 'Products' }])
    if (url.pathname === '/api/resource/UOM') return respond([{ name: 'Nos' }, { name: 'Hour' }])
    if (url.pathname === '/api/resource/Company') return respond([{ name: 'Other Co.' }, { name: 'Ati farzam Co.' }])
    if (url.pathname === '/api/resource/Global%20Defaults/Global%20Defaults') {
      return respond({ name: 'Global Defaults', default_company: 'Ati farzam Co.' })
    }
    if (url.pathname === '/api/resource/Warehouse') {
      return respond([{ name: 'Stores - AFC' }, { name: 'Finished Goods - AFC' }])
    }
    throw new Error(`unexpected ${url.pathname}`)
  })
  assert.deepEqual(await loadItemFormOptions(), {
    itemGroups: ['Products'], uoms: ['Nos', 'Hour'],
    warehouses: ['Stores - AFC', 'Finished Goods - AFC'], defaultCompany: 'Ati farzam Co.'
  })
  const warehouseQuery = requested.find(url => url.pathname === '/api/resource/Warehouse')
  assert.deepEqual(JSON.parse(warehouseQuery.searchParams.get('filters')), [
    ['company', '=', 'Ati farzam Co.'], ['is_group', '=', 0], ['disabled', '=', 0]
  ])
})

test('loadItemFormOptions falls back to the first company when Global Defaults is unavailable', async t => {
  t.mock.method(globalThis, 'fetch', async path => {
    const url = asUrl(path)
    if (url.pathname === '/api/resource/Global%20Defaults/Global%20Defaults') {
      return Response.json({ exc_type: 'DoesNotExistError' }, { status: 404 })
    }
    if (url.pathname === '/api/resource/Item%20Group') return respond([])
    if (url.pathname === '/api/resource/UOM') return respond([])
    if (url.pathname === '/api/resource/Company') return respond([{ name: 'Ati farzam Co.' }])
    if (url.pathname === '/api/resource/Warehouse') return respond([{ name: 'Stores - AFC' }])
    throw new Error(`unexpected ${url.pathname}`)
  })
  const options = await loadItemFormOptions()
  assert.equal(options.defaultCompany, 'Ati farzam Co.')
  assert.deepEqual(options.warehouses, ['Stores - AFC'])
})

test('Company permission failure does not block Item Group and UOM loading for quick item creation', async t => {
  const requested = []
  t.mock.method(globalThis, 'fetch', async path => {
    const url = asUrl(path)
    requested.push(url.pathname)
    if (url.pathname === '/api/resource/Item%20Group') return respond([{ name: 'Services' }])
    if (url.pathname === '/api/resource/UOM') return respond([{ name: 'Hour' }, { name: 'Nos' }])
    if (url.pathname === '/api/resource/Company') return Response.json({ exc_type: 'PermissionError' }, { status: 403 })
    if (url.pathname === '/api/resource/Global%20Defaults/Global%20Defaults') {
      return respond({ name: 'Global Defaults', default_company: 'Ati farzam Co.' })
    }
    if (url.pathname === '/api/resource/Warehouse') return Response.json({ exc_type: 'PermissionError' }, { status: 403 })
    throw new Error(`unexpected ${url.pathname}`)
  })
  assert.deepEqual(await loadItemFormOptions(), {
    itemGroups: ['Services'], uoms: ['Hour', 'Nos'],
    warehouses: [], defaultCompany: 'Ati farzam Co.'
  })
  assert.ok(requested.includes('/api/resource/Item%20Group'))
  assert.ok(requested.includes('/api/resource/UOM'))
  assert.ok(requested.includes('/api/resource/Company'))
})

test('item form validation, Persian labels and ERPNext file image sanitisation', () => {
  const errors = itemFormErrors({ ...itemForm(), item_code: ' ', item_name: '', item_group: '', stock_uom: '', image: 'https://evil.example/x.png' })
  assert.deepEqual(errors.map(error => error.name), ['item_code', 'item_name', 'item_group', 'stock_uom', 'image'])
  assert.deepEqual(itemFormErrors(itemForm({ image: '/files/tracker.png' })), [])
  assert.deepEqual(itemFormErrors(itemForm({ image: '/private/files/synthetic-private-fixture.svg' })), [])
  assert.equal(itemFormErrors(itemForm({ image: '/products/gps.webp' })).length, 1)
  assert.equal(itemFormErrors(itemForm({ image: '/brand/elements/brand-wedge-orange.png' })).length, 1)
  assert.equal(itemFormErrors(itemForm({ image: '//cdn.example/x.png' })).length, 1)
  assert.equal(itemFormErrors(itemForm({ image: '/files\\x.png' })).length, 1)
  assert.equal(itemFormErrors(itemForm({ image: 'files/x.png' })).length, 1)
  const serviceErrors = itemFormErrors(itemForm({ item_code: ' ', item_name: '', item_group: '', stock_uom: '' }), 'service')
  assert.deepEqual(serviceErrors.map(error => error.message), [
    'کد خدمت را وارد کنید.', 'نام خدمت را وارد کنید.', 'گروه خدمت را انتخاب کنید.', 'واحد اندازه‌گیری را انتخاب کنید.'
  ])
  assert.match(itemFormErrors(itemForm({ item_group: 'Products' }), 'service')[0].message, /گروه‌های خدمات/)
  assert.match(itemFormErrors(itemForm({ item_group: 'Services' }), 'product')[0].message, /گروه‌های خدمات/)

  assert.equal(safeItemImage(' /files/item.png '), '/files/item.png')
  assert.equal(safeItemImage('/files/sub/item.png'), '/files/sub/item.png')
  assert.equal(safeItemImage('/private/files/synthetic-private-fixture.svg'), '/private/files/synthetic-private-fixture.svg')
  for (const unsafe of [
    '', 'https://evil.example/x.png', 'http://127.0.0.1/x.png', '//evil.example/x.png', 'javascript:alert(1)',
    '/files\\x.png', '/files/\u0000.png', 'data:image/png;base64,AAAA', null, undefined,
    '/brand/elements/brand-wedge-orange.png', '/products/gps.webp', '/files/', '/files//x.png', '/files/./x.png',
    '/files/../x.png', '/private/files/..%2fsecret.png', '/files/%2e%2e/x.png', '/files/%2fetc%2fpasswd',
    '/files/%5cserver%5cshare', '/files/x%00.png', '/files/x.png?download=1', '/files/x.png#preview',
    `/files/${'a'.repeat(500)}.png`
  ]) {
    assert.equal(safeItemImage(unsafe), null, `unsafe image ${String(unsafe)}`)
  }
  assert.equal(itemGroupLabel('Demo Item Group'), 'گروه کالای آزمایشی')
  assert.equal(itemKindLabel(0), 'غیرانبارشونده')
  assert.equal(uomLabel('Nos'), 'عدد')
  assert.equal(uomLabel('Hour'), 'ساعت')
})

test('toman and rial conversions are exact for fractional rates and respect DECIMAL(21,9) capacity', () => {
  assert.equal(tomanToRial('۱۲۳۴۵'), '123450')
  assert.equal(tomanToRial('1,250,000'), '12500000')
  assert.equal(tomanToRial('0.5'), '5')
  assert.equal(tomanToRial('0.1'), '1')
  assert.equal(tomanToRial('0'), '0')
  assert.equal(tomanToRial('10.00'), null)
  assert.equal(tomanToRial('۹۹۹٬۹۹۹٬۹۹۹٫۹'), '9999999999')
  assert.equal(tomanToRial('123.45'), null)
  assert.equal(tomanToRial('12.3456789012'), null)
  assert.equal(tomanToRial('0.0000000001'), null)
  assert.equal(tomanToRial('0.00000000001'), null)
  assert.equal(tomanToRial('1,000,000,000'), '10000000000')
  assert.equal(tomanToRial('1,000,000,000.1'), null)
  assert.equal(tomanToRial('100,000,000,000'), null)
  assert.equal(tomanToRial('999999999999'), null)
  assert.equal(tomanToRial('-5'), null)
  assert.equal(tomanToRial(''), null)
  assert.equal(tomanToRial('abc'), null)
  assert.equal(tomanToRial('۹٬۰۰۰'), '90000')
  assert.equal(tomanFromRial(12345), '1234.5')
  assert.equal(tomanFromRial('12500000'), '1250000')
  assert.equal(tomanFromRial('1'), '0.1')
  assert.equal(tomanFromRial(1e-9), '0.0000000001')
  assert.equal(tomanFromRial('12500000.123456789'), '1250000.0123456789')
  assert.equal(parseIrrRate('00012.5000'), null)
  assert.equal(parseIrrRate(12.123456789), null)
  assert.equal(parseIrrRate(1e-9), null)
  assert.equal(parseIrrRate('999999999999.999999999'), null)
  assert.equal(parseIrrRate('999999999.123456789'), null)
  assert.equal(parseIrrRate('10000000000'), '10000000000')
  assert.equal(parseIrrRate('10000000001'), null)
  assert.equal(parseIrrRate('1000000000000'), null)
  assert.equal(parseIrrRate('1.0000000001'), null)
  assert.equal(parseIrrRate('-1'), null)
  assert.equal(parseIrrRate(Number.NaN), null)
  assert.equal(formatRialAsToman(12500000).replace(/[\u061c\u200e\u200f]/g, ''), '۱٬۲۵۰٬۰۰۰ تومان')
  assert.equal(formatRialAsToman(12345).replace(/[\u061c\u200e\u200f]/g, ''), '۱٬۲۳۴٫۵ تومان')
  assert.equal(formatRialAsToman('12500000.123456789').replace(/[\u061c\u200e\u200f]/g, ''), '۱٬۲۵۰٬۰۰۰٫۰۱۲۳۴۵۶۷۸۹ تومان')
  assert.equal(normalized(formatRialAsToman(1e-9)), `۰٫${'۰'.repeat(9)}۱ تومان`)
  assert.equal(formatRialAsToman('invalid'), '—')
  assert.equal(formatCurrencyAmount(12.5, 'USD').replace(/[\u061c\u200e\u200f]/g, ''), '۱۲٫۵ USD')
  assert.equal(formatItemPrice({ price_list_rate: 12.5, currency: 'USD' }).replace(/[\u061c\u200e\u200f]/g, ''), '۱۲٫۵ USD')
  assert.equal(formatItemPrice({ price_list_rate: 12.5, currency: null }).replace(/[\u061c\u200e\u200f]/g, ''), '۱۲٫۵')
  assert.equal(formatItemPrice({ price_list_rate: 1e-9, currency: 'IRR' }), formatRialAsToman(1e-9))
})

test('dates are Gregorian date-only strings and todayIso uses local calendar fields', () => {
  assert.equal(todayIso(new Date(2026, 11, 24, 23, 59)), '2026-12-24')
  assert.equal(todayIso(new Date(2026, 0, 5)), '2026-01-05')
  assert.equal(isIsoDate('2026-12-24'), true)
  assert.equal(isIsoDate('2026-12-24T00:00:00'), false)
  assert.equal(isIsoDate('2026-02-30'), false)
  assert.equal(isIsoDate(''), false)
})

test('creating an item sends only provider fields, local image and one default warehouse row', async t => {
  setCsrfToken('item-test-csrf')
  const requests = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    assert.equal(request.credentials, 'include')
    assert.equal(request.headers['X-Frappe-CSRF-Token'], 'item-test-csrf')
    requests.push([path, request.method, JSON.parse(request.body)])
    return respond({ name: 'TRK-100', modified: '2026-12-24 10:00:00.000000', item_name: 'ردیاب' })
  })
  const created = await saveItem(itemForm({
    item_code: ' TRK-100 ', item_name: ' ردیاب ', description: ' ', image: '/files/tracker.png',
    has_serial_no: true, serial_no_series: 'SN-.###',
    default_company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC'
  }))
  assert.equal(created.name, 'TRK-100')
  assert.deepEqual(requests[0], ['/api/resource/Item', 'POST', {
    item_code: 'TRK-100', item_name: 'ردیاب', item_group: 'Products', stock_uom: 'Nos', disabled: 0,
    is_stock_item: 1, is_purchase_item: 1, is_sales_item: 1, has_serial_no: 1, serial_no_series: 'SN-.###',
    description: '', image: '/files/tracker.png',
    item_defaults: [{ company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC' }]
  }])

  await saveItem(itemForm({
    item_code: 'SRV-INSTALL', item_name: 'نصب و راه‌اندازی', item_group: 'Services', stock_uom: 'Hour',
    is_stock_item: false, is_purchase_item: false, is_sales_item: true, has_serial_no: true, serial_no_series: 'SN-.###',
    description: 'نصب حضوری', default_company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC'
  }), undefined, 'service')
  assert.deepEqual(requests[1][2], {
    item_code: 'SRV-INSTALL', item_name: 'نصب و راه‌اندازی', item_group: 'Services', stock_uom: 'Hour',
    disabled: 0, is_stock_item: 0, is_purchase_item: 0, is_sales_item: 1, has_serial_no: 0,
    serial_no_series: null, description: 'نصب حضوری'
  })

  // Service forms always force non-stock, no serial and no default warehouse even if stale values remain.
  await saveItem(itemForm({
    item_code: 'SRV-FORCED', item_name: 'خدمت اجباری', item_group: 'Services', stock_uom: 'Hour',
    is_stock_item: true, has_serial_no: true, serial_no_series: 'SN-.###',
    default_company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC'
  }), undefined, 'service')
  assert.deepEqual(requests[2][2], {
    item_code: 'SRV-FORCED', item_name: 'خدمت اجباری', item_group: 'Services', stock_uom: 'Hour',
    disabled: 0, is_stock_item: 0, is_purchase_item: 1, is_sales_item: 1, has_serial_no: 0,
    serial_no_series: null, description: ''
  })

  // A non-stock product in a product group stays a product.
  await saveItem(itemForm({
    item_code: 'LIC-PROD', item_name: 'لایسنس کالایی', item_group: 'Products', stock_uom: 'Nos',
    is_stock_item: false, has_serial_no: true, serial_no_series: 'SN-.###'
  }), undefined, 'product')
  assert.deepEqual(requests[3][2], {
    item_code: 'LIC-PROD', item_name: 'لایسنس کالایی', item_group: 'Products', stock_uom: 'Nos',
    disabled: 0, is_stock_item: 0, is_purchase_item: 1, is_sales_item: 1, has_serial_no: 0,
    serial_no_series: null, description: ''
  })
})

test('editing a service clears any existing item-default warehouse and never sends stock or serial fields as active', async t => {
  setCsrfToken('item-test-csrf')
  const requests = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    requests.push([path, request.method, JSON.parse(request.body)])
    return respond({ name: 'SRV-1', modified: '2026-12-24 11:00:00.000000' })
  })
  const previous = {
    name: 'SRV-1', modified: '2026-12-24 10:00:00.000000', item_code: 'SRV-1', item_name: 'خدمت', item_group: 'Services',
    stock_uom: 'Hour', description: '', image: null, disabled: 0, is_stock_item: 0, has_serial_no: 0,
    is_purchase_item: 1, is_sales_item: 1, serial_no_series: null,
    item_defaults: [
      { name: 'row-1', idx: 1, company: 'Other Co.', default_warehouse: 'Other WH', default_price_list: 'Standard Selling' },
      { name: 'row-2', idx: 2, company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC' }
    ]
  }
  await saveItem(itemForm({
    item_code: 'SRV-1', item_name: 'خدمت', item_group: 'Services', stock_uom: 'Hour',
    is_stock_item: true, has_serial_no: true, serial_no_series: 'SN-.###',
    default_company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC'
  }), previous, 'service')
  const [, method, body] = requests[0]
  assert.equal(method, 'PUT')
  assert.deepEqual(body, {
    item_name: 'خدمت', item_group: 'Services', stock_uom: 'Hour', disabled: 0, is_stock_item: 0,
    is_purchase_item: 1, is_sales_item: 1, has_serial_no: 0, serial_no_series: null,
    modified: '2026-12-24 10:00:00.000000',
    item_defaults: [
      { company: 'Other Co.', default_warehouse: null, default_price_list: 'Standard Selling' },
      { company: 'Ati farzam Co.', default_warehouse: null }
    ]
  })
})

test('editing an item omits unchanged fields and preserves other-company defaults and existing external image', async t => {
  setCsrfToken('item-test-csrf')
  const requests = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    requests.push([path, request.method, JSON.parse(request.body)])
    return respond({ name: 'TRK-100', modified: '2026-12-24 11:00:00.000000' })
  })
  const metadata = {
    owner: 'Administrator', creation: '2026-12-24 09:00:00.000000', modified: '2026-12-24 10:00:00.000000',
    modified_by: 'Administrator', docstatus: 0, parent: 'TRK-100', parentfield: 'item_defaults', parenttype: 'Item', doctype: 'Item Default'
  }
  const previous = {
    name: 'TRK-100', modified: '2026-12-24 10:00:00.000000', item_code: 'TRK-100', item_name: 'ردیاب', item_group: 'Products',
    stock_uom: 'Nos', description: 'قدیم', image: '/files/old.png', disabled: 0, is_stock_item: 1, has_serial_no: 1,
    is_purchase_item: 1, is_sales_item: 1, serial_no_series: 'SN-.###',
    item_defaults: [
      { name: 'row-1', idx: 1, ...metadata, company: 'Other Co.', default_warehouse: 'Old WH - OC', default_price_list: 'Standard Selling' },
      { name: 'row-2', idx: 2, ...metadata, company: 'Ati farzam Co.', default_warehouse: 'Finished Goods - AFC', default_cost_center: 'Main - AFC' }
    ]
  }

  await saveItem(itemForm({
    item_code: 'HACKED-CODE', item_name: 'ردیاب', description: 'قدیم', image: '/files/old.png',
    disabled: true, has_serial_no: false, serial_no_series: 'LEFT-OVER',
    default_company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC'
  }), previous)
  const [, method, body] = requests[0]
  assert.equal(method, 'PUT')
  assert.equal(requests[0][0], '/api/resource/Item/TRK-100')
  assert.deepEqual(body, {
    item_name: 'ردیاب', item_group: 'Products', stock_uom: 'Nos', disabled: 1, is_stock_item: 1,
    is_purchase_item: 1, is_sales_item: 1, has_serial_no: 0, serial_no_series: null,
    modified: '2026-12-24 10:00:00.000000',
    item_defaults: [
      { company: 'Other Co.', default_warehouse: 'Old WH - OC', default_price_list: 'Standard Selling' },
      { company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC', default_cost_center: 'Main - AFC' }
    ]
  })

  // External image in the database is never compared with a local path until the owner replaces it.
  await saveItem(itemForm({ item_code: 'TRK-100', item_name: 'ردیاب', description: 'قدیم', image: '', default_company: 'Ati farzam Co.', default_warehouse: 'Finished Goods - AFC' }), {
    ...previous, image: 'https://evil.example/tracker.png'
  })
  const externalBody = requests[1][2]
  assert.ok(!('image' in externalBody))
  assert.ok(!('description' in externalBody))
  assert.ok(!('item_defaults' in externalBody))

  await saveItem(itemForm({
    item_code: 'TRK-100', item_name: 'ردیاب', description: 'تازه', image: '/files/new.png',
    is_purchase_item: false, is_sales_item: false,
    default_company: 'Ati farzam Co.', default_warehouse: 'Finished Goods - AFC'
  }), previous)
  const changedBody = requests[2][2]
  assert.equal(changedBody.image, '/files/new.png')
  assert.equal(changedBody.description, 'تازه')
  assert.equal(changedBody.is_purchase_item, 0)
  assert.equal(changedBody.is_sales_item, 0)
  assert.ok(!('item_defaults' in changedBody))

  await saveItem(itemForm({ item_code: 'TRK-100', item_name: 'ردیاب', description: 'قدیم', image: '', default_company: 'Ati farzam Co.', default_warehouse: 'Finished Goods - AFC' }), {
    ...previous, disabled: 0
  })
  assert.equal(requests[3][2].image, null)
})

test('saving invalid item form data is rejected before any request is sent', t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('fetch should not be called') })
  assert.throws(() => saveItem(itemForm({ item_name: '' })), /نام کالا/)
  assert.throws(() => saveItem(itemForm({ image: 'https://evil.example/x.png' })), /مسیر محلی امن/)
  assert.throws(() => saveItem(itemForm({ image: '/brand/elements/brand-wedge-orange.png' })), /مسیر محلی امن/)
})

test('item prices list, map to toman and save rial amounts with revision checks', async t => {
  setCsrfToken('item-test-csrf')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    calls.push([path, request.method, request.body ? JSON.parse(request.body) : undefined])
    if (!request.body) return respond(Array.from({ length: 6 }, (_, index) => ({ name: `PRICE-${index}` })))
    return respond({
      name: 'PRICE-1', modified: '2026-12-24 10:00:00.000000', item_code: 'TRK-100',
      price_list: 'Standard Selling', uom: 'Nos', price_list_rate: 120050
    })
  })

  const list = await listItemPrices('TRK-100', 2)
  assert.equal(list.rows.length, 5)
  assert.equal(list.hasNext, true)
  const [listPath, listMethod] = calls[0]
  const listUrl = asUrl(listPath)
  assert.equal(listUrl.pathname, '/api/resource/Item%20Price')
  assert.equal(listMethod, 'GET')
  assert.equal(listUrl.searchParams.get('limit_start'), '5')
  assert.equal(listUrl.searchParams.get('limit_page_length'), '6')
  assert.equal(listUrl.searchParams.get('order_by'), 'price_list asc, valid_from desc, name asc')
  assert.deepEqual(JSON.parse(listUrl.searchParams.get('filters')), [['item_code', '=', 'TRK-100']])
  const fields = JSON.parse(listUrl.searchParams.get('fields'))
  assert.ok(fields.includes('price_list_rate') && fields.includes('currency') && fields.includes('valid_from'))

  assert.deepEqual(itemPriceFormFromRecord({
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate: 120050, currency: 'IRR',
    valid_from: '2026-12-24', note: null
  }), {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '12005', valid_from: '2026-12-24', note: ''
  })
  assert.deepEqual(itemPriceFormFromRecord({
    price_list: 'US Selling', uom: 'Nos', price_list_rate: 12.5, currency: 'USD',
    valid_from: '2026-12-24', note: 'دلاری'
  }), {
    price_list: 'US Selling', uom: 'Nos', price_list_rate_toman: '', valid_from: '2026-12-24', note: 'دلاری'
  })

  await saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '۱۲٬۰۰۵', valid_from: '2026-12-24', note: ' قیمت فروش '
  }, undefined, irrLists)
  assert.deepEqual(calls[1], ['/api/resource/Item%20Price', 'POST', {
    item_code: 'TRK-100', price_list: 'Standard Selling', uom: 'Nos', price_list_rate: '120050',
    valid_from: '2026-12-24', note: 'قیمت فروش'
  }])
  assert.equal(calls[1][1], 'POST')

  const previous = {
    name: 'PRICE-1', modified: '2026-12-24 09:00:00.000000', item_code: 'TRK-100', price_list: 'Standard Selling',
    uom: 'Nos', price_list_rate: 120050, currency: 'IRR', note: 'قدیمی'
  }
  await saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '13000', valid_from: '', note: ''
  }, previous, irrLists)
  const [updatePath, updateMethod, updateBody] = calls[2]
  assert.equal(updatePath, '/api/resource/Item%20Price/PRICE-1')
  assert.equal(updateMethod, 'PUT')
  assert.deepEqual(updateBody, {
    item_code: 'TRK-100', price_list: 'Standard Selling', uom: 'Nos', price_list_rate: '130000',
    modified: '2026-12-24 09:00:00.000000', note: null
  })
})

test('item prices preserve exact fractional rates and reject non-IRR or over-capacity management', async t => {
  setCsrfToken('item-test-csrf')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    calls.push([path, request.body ? JSON.parse(request.body) : undefined])
    return respond({ name: 'PRICE-FRAC', modified: '2026-12-24 10:00:00.000000', item_code: 'TRK-100' })
  })
  await saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '0.1', valid_from: '', note: ''
  }, undefined, irrLists)
  assert.equal(calls[0][1].price_list_rate, '1')
  await saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '1,000,000,000', valid_from: '', note: ''
  }, undefined, irrLists)
  assert.equal(calls[1][1].price_list_rate, '10000000000')

  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '100,000,000,000', valid_from: '', note: ''
  }, undefined, irrLists), /مبلغ تومان را معتبر/)
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '10.00000000001', valid_from: '', note: ''
  }, undefined, irrLists), /مبلغ تومان را معتبر/)

  const usdLists = [...irrLists, { name: 'US Selling', buying: 0, selling: 1, currency: 'USD' }]
  assert.equal(isManageableItemPrice({ price_list: 'Standard Selling', currency: 'IRR' }, irrLists), true)
  assert.equal(isManageableItemPrice({ price_list: 'Standard Selling', currency: 'USD' }, irrLists), false)
  assert.equal(isManageableItemPrice({ price_list: 'Disabled IRR', currency: 'IRR' }, irrLists), false)
  assert.equal(isManageableItemPrice({ price_list: 'US Selling', currency: 'USD' }, usdLists), false)
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'US Selling', uom: 'Nos', price_list_rate_toman: '10', valid_from: '', note: ''
  }, undefined, irrLists), /فقط فهرست‌های قیمت فعال/)
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '10', valid_from: '', note: ''
  }, { name: 'P-USD', modified: 'm', item_code: 'TRK-100', price_list: 'Standard Selling', price_list_rate: 12.5, currency: 'USD', uom: 'Nos' }, irrLists), /فقط فهرست‌های قیمت فعال/)
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '10', valid_from: '', note: ''
  }, { name: 'P-OLD', modified: 'm', item_code: 'TRK-100', price_list: 'Disabled IRR', price_list_rate: 10, currency: 'IRR', uom: 'Nos' }, irrLists), /فقط فهرست‌های قیمت فعال/)
  assert.equal(calls.length, 2)
})

test('item price validation rejects missing fields, malformed dates and over-capacity amounts', t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('fetch should not be called') })
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '۱,۲', valid_from: '', note: ''
  }, undefined, irrLists), /مبلغ تومان را معتبر/)
  assert.deepEqual(itemPriceFormErrors({
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '12000', valid_from: '2026-12-24', note: ''
  }, irrLists), [])
  assert.deepEqual(itemPriceFormErrors({
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '10.2', valid_from: '2026-12-24', note: ''
  }, irrLists), [])
  assert.deepEqual(itemPriceFormErrors({
    price_list: '', uom: '', price_list_rate_toman: '', valid_from: '2026/12/24', note: ''
  }).map(error => error.name), ['price_list', 'uom', 'price_list_rate_toman', 'valid_from'])
  assert.equal(itemPriceFormErrors({
    price_list: 'US Selling', uom: 'Nos', price_list_rate_toman: '10', valid_from: '', note: ''
  }, irrLists)[0].name, 'price_list')
  assert.equal(itemPriceFormErrors({
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '10.00000000001', valid_from: '', note: ''
  }, irrLists)[0].name, 'price_list_rate_toman')
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '10.00000000001', valid_from: '', note: ''
  }, undefined, irrLists), /مبلغ تومان را معتبر/)
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '900719925474099312345678', valid_from: '', note: ''
  }, undefined, irrLists), /مبلغ تومان را معتبر/)
  assert.throws(() => saveItemPrice({ name: 'TRK-100' }, {
    price_list: 'Standard Selling', uom: 'Nos', price_list_rate_toman: '-5', valid_from: '', note: ''
  }, undefined, irrLists), /مبلغ تومان را معتبر/)
})

test('item errors map conflict, duplicate price, stale revision and uncertain failures', () => {
  const apiError = (status, kind, excType) => new FrappeApiError({ status, kind, userMessage: 'پیام پایه', excType })
  assert.match(itemError(apiError(417, 'validation', 'TimestampMismatchError'), 'fallback'), /هم‌زمان تغییر/)
  assert.match(itemError(apiError(417, 'validation', 'ItemPriceDuplicateItem'), 'fallback'), /قیمتی ثبت شده/)
  assert.match(itemError(apiError(417, 'validation', 'DuplicateEntryError'), 'fallback'), /تداخل دارد/)
  assert.match(itemError(apiError(417, 'validation', 'NameError'), 'fallback'), /کد کالای واردشده/)
  assert.equal(itemError(apiError(404, 'unknown'), 'fallback'), 'رکورد موردنظر پیدا نشد.')
  assert.equal(itemError(apiError(403, 'permission', 'PermissionError'), 'fallback'), 'پیام پایه')
  assert.equal(itemError(new Error('boom'), 'fallback'), 'fallback')

  for (const kind of ['network', 'timeout', 'aborted', 'server']) {
    assert.equal(isItemSaveUncertain(apiError(kind === 'server' ? 500 : 0, kind)), true)
  }
  for (const kind of ['validation', 'permission', 'auth']) {
    assert.equal(isItemSaveUncertain(apiError(kind === 'validation' ? 417 : 403, kind)), false)
  }
  assert.equal(isItemSaveUncertain(new Error('boom')), false)
})

test('deleting an item uses standard REST with CSRF and maps dependency or permission errors', async t => {
  setCsrfToken('item-test-csrf')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    calls.push([path, request.method, request.headers['X-Frappe-CSRF-Token']])
    if (calls.length === 1) {
      return new Response(JSON.stringify('ok'), { status: 202, headers: { 'content-type': 'application/json' } })
    }
    if (calls.length === 2) return Response.json({ exc_type: 'LinkExistsError', message: 'linked' }, { status: 417 })
    return Response.json({ exc_type: 'PermissionError', message: 'denied' }, { status: 403 })
  })
  await deleteItem('TRK-100')
  assert.deepEqual(calls[0], ['/api/resource/Item/TRK-100', 'DELETE', 'item-test-csrf'])
  await assert.rejects(deleteItem('TRK-100'), error => /اسناد یا اطلاعات مرتبط/.test(itemDeleteError(error)))
  await assert.rejects(deleteItem('TRK-100'), error => /مجوز حذف/.test(itemDeleteError(error)))
  assert.equal(calls.length, 3)
  assert.ok(calls.every(call => call[2] === 'item-test-csrf'))
})
