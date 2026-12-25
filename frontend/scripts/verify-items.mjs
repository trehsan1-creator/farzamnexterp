import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173'
const mockOnly = process.argv.includes('--mock-only')
const ROUTE = '/app/items'
const OUT = process.env.FARZAM_ITEM_SHOTS || join(tmpdir(), 'farzam-items')
const require = createRequire(import.meta.url)
const csrf = 'item-preview-csrf'
const widths = [[320, 740], [390, 844], [1440, 900]]
const originalModified = '2026-12-24 10:00:00.000000'
const suffix = randomUUID().slice(0, 8)
const publicImage = `/files/farzam-items-${suffix}.png`
const privateImage = '/private/files/synthetic-private-fixture.svg'
const PRIVATE_IMAGE_URL = privateImage
const PUBLIC_FILE_NAME = `farzam-items-${suffix}.png`
const PUBLIC_FILE_PATH = `/home/frappe/frappe-bench/sites/farzam.localhost/public/files/${PUBLIC_FILE_NAME}`
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const PRIVATE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" fill="#0e7490"/></svg>'
const groupChoices = ['Products', 'Raw Material', 'Services', 'Sub Assemblies', 'Consumable', 'Demo Item Group']
const uomChoices = ['Nos', 'Hour', 'Unit', 'Kg']
const allPriceLists = [
  { name: 'Standard Buying', buying: 1, selling: 0, currency: 'IRR', enabled: 1 },
  { name: 'Standard Selling', buying: 0, selling: 1, currency: 'IRR', enabled: 1 },
  { name: 'US Selling', buying: 0, selling: 1, currency: 'USD', enabled: 1 },
  { name: 'Disabled IRR', buying: 0, selling: 1, currency: 'IRR', enabled: 0 }
]
const warehousesByCompany = {
  'Ati farzam Co.': ['Stores - AFC', 'Finished Goods - AFC'],
  'Other Co.': ['Other WH']
}

const fixtures = [
  {
    name: 'ITEM-SAMPLE-01', item_code: 'GPS-100', item_name: 'ردیاب GPS مدل آفتاب', item_group: 'Products',
    stock_uom: 'Nos', is_stock_item: 1, is_purchase_item: 1, is_sales_item: 1, disabled: 0,
    has_serial_no: 1, serial_no_series: 'SN-.###',
    description: '<p>ردیاب <b>آزمایشی</b> برای تست</p>', image: publicImage, modified: originalModified,
    uoms: [{ uom: 'Nos' }],
    item_defaults: [
      { company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC' },
      { company: 'Other Co.', default_warehouse: 'Other WH' }
    ]
  },
  {
    name: 'ITEM-SAMPLE-02', item_code: 'SRV-200', item_name: 'خدمت نصب و پیکربندی', item_group: 'Services',
    stock_uom: 'Hour', is_stock_item: 0, is_purchase_item: 1, is_sales_item: 1, disabled: 0,
    has_serial_no: 0, modified: originalModified,
    uoms: [{ uom: 'Hour' }], item_defaults: []
  },
  {
    name: 'ITEM-SAMPLE-03', item_code: 'LIC-300', item_name: 'لایسنس نرم‌افزار ردیابی سالانه', item_group: 'Services',
    stock_uom: 'Nos', is_stock_item: 0, is_purchase_item: 0, is_sales_item: 1, disabled: 1,
    has_serial_no: 0, image: privateImage, modified: originalModified,
    uoms: [{ uom: 'Nos' }], item_defaults: []
  },
  {
    name: 'ITEM-SAMPLE-04', item_code: 'SUB-400', item_name: 'اشتراک سالانه پلتفرم', item_group: 'Services',
    stock_uom: 'Nos', is_stock_item: 0, is_purchase_item: 1, is_sales_item: 1, disabled: 0,
    has_serial_no: 0, modified: originalModified,
    uoms: [{ uom: 'Nos' }], item_defaults: []
  },
  {
    name: 'ITEM-SAMPLE-05', item_code: 'ACC-500', item_name: 'تجهیزات جانبی با تصویر خارجی', item_group: 'Products',
    stock_uom: 'Nos', is_stock_item: 1, is_purchase_item: 1, is_sales_item: 1, disabled: 0,
    has_serial_no: 0, modified: originalModified,
    image: 'https://evil.example/tracker.png', uoms: [{ uom: 'Nos' }], item_defaults: []
  }
]

const initialPrices = [
  {
    name: 'IP-SAMPLE-01', modified: originalModified, item_code: 'ITEM-SAMPLE-01', price_list: 'Standard Selling',
    price_list_rate: 12500000, currency: 'IRR', uom: 'Nos', valid_from: '2026-12-01', note: 'قیمت فروش نمونه',
    buying: 0, selling: 1
  },
  {
    name: 'IP-SAMPLE-02', modified: originalModified, item_code: 'ITEM-SAMPLE-01', price_list: 'Standard Buying',
    price_list_rate: 11000000, currency: 'IRR', uom: 'Nos', valid_from: '2026-12-01', note: '',
    buying: 1, selling: 0
  },
  {
    name: 'IP-SAMPLE-03', modified: originalModified, item_code: 'ITEM-SAMPLE-01', price_list: 'Standard Selling',
    price_list_rate: 0.000000001, currency: 'IRR', uom: 'Nos', valid_from: '2026-12-02', note: 'نرخ اعشاری دقیق',
    buying: 0, selling: 1
  },
  {
    name: 'IP-SAMPLE-04', modified: originalModified, item_code: 'ITEM-SAMPLE-01', price_list: 'US Selling',
    price_list_rate: 12.5, currency: 'USD', uom: 'Nos', valid_from: '2026-12-03', note: 'قیمت دلاری',
    buying: 0, selling: 1
  }
]

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* try existing local installation */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

function matchesFilters(record, filters = []) {
  return filters.every(([key, op, value]) => {
    if (op === 'in') return value.includes(record[key])
    if (op === 'is' && value === 'set') return Boolean(record[key])
    assert.equal(op, '=')
    return record[key] === value
  })
}

const cleanText = value => (value ?? '').replace(/[\u061c\u200e\u200f]/g, '').trim()
const amountText = async locator => cleanText(await locator.textContent())
const fractionalToman = digit => `۰٫${'۰'.repeat(9)}${digit} تومان`

async function mockApi(context, options = {}) {
  const items = [
    ...fixtures.map(row => ({ ...row, uoms: row.uoms?.map(uom => ({ ...uom })), item_defaults: row.item_defaults?.map(entry => ({ ...entry })) })),
    ...Array.from({ length: options.extra ?? 0 }, (_, index) => ({
      name: `ITEM-EXTRA-${index}`, item_code: `EXTRA-${index}`, item_name: `کالای صفحه‌بندی ${index + 1}`,
      item_group: 'Consumable', stock_uom: 'Nos', is_stock_item: 1, is_purchase_item: 1, is_sales_item: 1,
      disabled: 0, has_serial_no: 0, modified: originalModified, uoms: [{ uom: 'Nos' }], item_defaults: []
    }))
  ]
  const prices = initialPrices.map(row => ({ ...row }))
  const writes = []
  const queries = []
  const reads = []
  const mediaRequests = []
  const unexpected = []
  let listFailure = options.listFailure ?? 0
  let failWrite = false
  let deleteFailure = ''
  let serial = 0

  const fail = (route, status, excType) => route.fulfill({ status, json: { exc_type: excType } })

  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    if (url.origin !== BASE) {
      unexpected.push(url.href)
      return route.abort()
    }
    if (url.pathname === PRIVATE_IMAGE_URL) {
      mediaRequests.push(url.pathname)
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PRIVATE_SVG })
    }
    if (url.pathname.startsWith('/files/') || url.pathname.startsWith('/private/files/')) {
      mediaRequests.push(url.pathname)
      if (mockOnly && url.pathname === publicImage) {
        return route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG_BASE64, 'base64') })
      }
      return route.continue()
    }
    if (url.pathname === '/__frappe/app') {
      return route.fulfill({ contentType: 'text/html', body: `<script>frappe.csrf_token = "${csrf}";</script>` })
    }
    if (url.pathname === '/api/method/frappe.auth.get_logged_user') {
      return route.fulfill({ json: { message: 'preview@example.invalid' } })
    }
    if (url.pathname === '/api/method/frappe.client.has_permission') {
      const { perm_type: permission, doctype } = Object.fromEntries(url.searchParams)
      if (permission === 'read' && options.deniedModules?.includes(doctype)) {
        return route.fulfill({ json: { message: { has_permission: false } } })
      }
      return route.fulfill({ json: { message: { has_permission: options.readOnly ? permission === 'read' : true } } })
    }
    if (url.pathname === '/api/method/frappe.client.get_list' && method === 'POST' && !url.search) {
      assert.equal(request.headers()['x-frappe-csrf-token'], csrf)
      const body = request.postDataJSON()
      const { fields, filters = [], or_filters: orFilters = [], limit_start: start, limit_page_length: limit } = body
      if (body.doctype === 'Bin') {
        const bins = [
          { item_code: 'ITEM-SAMPLE-01', warehouse: 'Stores - AFC', actual_qty: 2, stock_uom: 'Nos', stock_value: 20000000 }
        ]
        const data = bins.filter(record => matchesFilters(record, filters))
        return route.fulfill({ json: { message: data } })
      }
      if (body.doctype === 'Warehouse') {
        const company = filters.find(filter => filter[0] === 'company')?.[2]
        const rows = (company ? warehousesByCompany[company] ?? [] : Object.values(warehousesByCompany).flat())
          .map(name => ({ name, company: company || 'Ati farzam Co.' }))
        return route.fulfill({ json: { message: rows } })
      }
      if (body.doctype === 'Company') {
        if (options.companyFailure) return fail(route, 403, 'PermissionError')
        return route.fulfill({ json: { message: Object.keys(warehousesByCompany).map(name => ({ name })) } })
      }
      if (body.doctype === 'Sales Invoice') {
        return route.fulfill({ json: { message: [] } })
      }
      assert.equal(body.doctype, 'Item')
      queries.push({ doctype: 'Item', filters, orFilters, start, limit })
      const data = items
        .filter(record => matchesFilters(record, filters) && (!orFilters.length || orFilters.some(([key, op, term]) => {
          assert.equal(op, 'like')
          const needle = term.slice(1, -1).replace(/\\(.)/g, '$1')
          return String(record[key] ?? '').includes(needle)
        })))
        .slice(start, start + limit)
        .map(row => Object.fromEntries(fields.map(field => [field, row[field]])))
      return route.fulfill({ json: { message: data } })
    }
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const match = /^\/api\/resource\/([^/]+)(?:\/(.+))?$/.exec(url.pathname)
    if (!match) {
      unexpected.push(url.pathname)
      return route.abort()
    }
    const doctype = decodeURIComponent(match[1])
    const name = match[2] ? decodeURIComponent(match[2]) : undefined
    if (method === 'GET') {
      reads.push(doctype)
      if (doctype === 'Global Defaults' && name === 'Global Defaults') {
        if (options.companyFailure) return fail(route, 403, 'PermissionError')
        return route.fulfill({ json: { data: { name: 'Global Defaults', default_company: 'Ati farzam Co.' } } })
      }
      if (doctype === 'Item Group') return route.fulfill({ json: { data: groupChoices.map(name => ({ name })) } })
      if (doctype === 'UOM') return route.fulfill({ json: { data: uomChoices.map(name => ({ name })) } })
      if (doctype === 'Company') {
        if (options.companyFailure) return fail(route, 403, 'PermissionError')
        return route.fulfill({ json: { data: Object.keys(warehousesByCompany).map(name => ({ name })) } })
      }
      if (doctype === 'Price List') {
        const fields = JSON.parse(url.searchParams.get('fields') || '[]')
        assert.ok(fields.includes('enabled') && fields.includes('currency'), 'Price List request must fetch enabled and currency')
        assert.deepEqual(JSON.parse(url.searchParams.get('filters') || '[]'), [
          ['enabled', '=', 1], ['currency', '=', 'IRR']
        ])
        // Deliberately return non-IRR and disabled rows too; the UI/service must filter them.
        return route.fulfill({ json: { data: allPriceLists.map(row => ({ ...row })) } })
      }
      if (doctype === 'Warehouse') {
        if (options.companyFailure) return fail(route, 403, 'PermissionError')
        const filters = JSON.parse(url.searchParams.get('filters') || '[]')
        const company = filters.find(filter => filter[0] === 'company')?.[2]
        assert.deepEqual(filters.filter(filter => filter[0] !== 'company'), [['is_group', '=', 0], ['disabled', '=', 0]])
        return route.fulfill({ json: { data: (warehousesByCompany[company] ?? []).map(name => ({ name })) } })
      }
      if (doctype === 'Item') {
        if (name) {
          const doc = items.find(row => row.name === name)
          return doc ? route.fulfill({ json: { data: doc } }) : fail(route, 404, 'DoesNotExistError')
        }
        if (listFailure) {
          const status = listFailure
          listFailure = 0
          return fail(route, status, status === 403 ? 'PermissionError' : 'InternalError')
        }
        const fields = JSON.parse(url.searchParams.get('fields') || '[]')
        const filters = JSON.parse(url.searchParams.get('filters') || '[]')
        const start = Number(url.searchParams.get('limit_start') || 0)
        const limit = Number(url.searchParams.get('limit_page_length') || 20)
        queries.push({ doctype: 'Item', filters, start, limit })
        const data = items
          .filter(record => matchesFilters(record, filters))
          .slice(start, start + limit)
          .map(row => Object.fromEntries(fields.map(field => [field, row[field]])))
        return route.fulfill({ json: { data } })
      }
      if (doctype === 'Item Price') {
        if (name) {
          const doc = prices.find(row => row.name === name)
          return doc ? route.fulfill({ json: { data: doc } }) : fail(route, 404, 'DoesNotExistError')
        }
        const filters = JSON.parse(url.searchParams.get('filters') || '[]')
        const start = Number(url.searchParams.get('limit_start') || 0)
        const limit = Number(url.searchParams.get('limit_page_length') || 5)
        const rows = prices
          .filter(record => matchesFilters(record, filters))
          .sort((a, b) => {
            const byDate = String(b.valid_from).localeCompare(String(a.valid_from))
            const byList = url.searchParams.get('order_by')?.startsWith('price_list') ? a.price_list.localeCompare(b.price_list) : 0
            return byList || byDate || a.name.localeCompare(b.name)
          })
        return route.fulfill({ json: { data: rows.slice(start, start + limit) } })
      }
      unexpected.push(`${doctype} ${name ?? 'list'}`)
      return route.abort()
    }
    if (!['POST', 'PUT', 'DELETE'].includes(method) || request.headers()['x-frappe-csrf-token'] !== csrf) {
      unexpected.push(`${method} ${url.pathname}`)
      return route.abort()
    }
    const body = method === 'DELETE' ? undefined : request.postDataJSON()
    writes.push({ doctype, method, name, body, csrf: request.headers()['x-frappe-csrf-token'] })
    if (method === 'DELETE') {
      if (doctype === 'Item' && name) {
        if (deleteFailure) {
          const excType = deleteFailure
          deleteFailure = ''
          return fail(route, excType === 'PermissionError' ? 403 : 417, excType)
        }
        const index = items.findIndex(row => row.name === name)
        if (index < 0) return fail(route, 404, 'DoesNotExistError')
        items.splice(index, 1)
        return route.fulfill({ status: 202, json: 'ok' })
      }
      unexpected.push(`${method} ${doctype} ${name ?? ''}`)
      return route.abort()
    }
    if (failWrite) {
      const status = failWrite
      failWrite = false
      return fail(route, status, status === 417 ? 'ValidationError' : 'InternalError')
    }
    if (doctype === 'Item') {
      if (method === 'POST') {
        if (items.some(row => row.name === body.item_code)) return fail(route, 417, 'DuplicateEntryError')
        const doc = {
          name: body.item_code, modified: originalModified, item_code: body.item_code, item_name: body.item_name,
          item_group: body.item_group, stock_uom: body.stock_uom, is_stock_item: body.is_stock_item,
          is_purchase_item: body.is_purchase_item, is_sales_item: body.is_sales_item,
          disabled: body.disabled, has_serial_no: body.has_serial_no, serial_no_series: body.serial_no_series ?? null,
          description: body.description || body.item_name, image: body.image ?? '', uoms: [{ uom: body.stock_uom }],
          item_defaults: body.item_defaults?.map(row => ({ ...row })) ?? []
        }
        items.push(doc)
        return route.fulfill({ json: { data: doc } })
      }
      const index = items.findIndex(row => row.name === name)
      if (index < 0) return fail(route, 404, 'DoesNotExistError')
      const doc = { ...items[index], modified: originalModified }
      for (const [key, value] of Object.entries(body)) {
        if (key === 'item_defaults') doc.item_defaults = value.map(row => ({ ...row }))
        else if (key === 'image' && value === null) delete doc.image
        else doc[key] = value
      }
      if (!doc.is_stock_item) doc.has_serial_no = 0
      items[index] = doc
      return route.fulfill({ json: { data: doc } })
    }
    if (doctype === 'Item Price') {
      if (method === 'POST') {
        const validFrom = body.valid_from || '2026-12-24'
        if (prices.some(row => row.item_code === body.item_code && row.price_list === body.price_list &&
          row.uom === body.uom && (row.valid_from ?? '') === validFrom)) {
          return fail(route, 417, 'ItemPriceDuplicateItem')
        }
        const item = items.find(row => row.name === body.item_code)
        if (!item) return fail(route, 417, 'LinkValidationError')
        if (!(item.uoms ?? []).some(row => row.uom === body.uom)) return fail(route, 417, 'ValidationError')
        const list = allPriceLists.find(row => row.name === body.price_list)
        const doc = {
          name: `IP-NEW-${++serial}`, modified: originalModified, item_code: body.item_code, item_name: item.item_name,
          price_list: body.price_list, price_list_rate: body.price_list_rate, currency: list.currency, uom: body.uom,
          valid_from: validFrom, note: body.note ?? null, buying: list.buying, selling: list.selling
        }
        prices.push(doc)
        return route.fulfill({ json: { data: doc } })
      }
      const index = prices.findIndex(row => row.name === name)
      if (index < 0) return fail(route, 404, 'DoesNotExistError')
      const doc = { ...prices[index] }
      for (const [key, value] of Object.entries(body)) {
        if (key === 'note' && value === null) delete doc.note
        else doc[key] = value
      }
      prices[index] = doc
      return route.fulfill({ json: { data: doc } })
    }
    unexpected.push(`${method} ${doctype}`)
    return route.abort()
  })
  return {
    writes, queries, reads, mediaRequests, unexpected,
    failNextWrite: (status = 417) => { failWrite = status },
    failNextDelete: (excType = 'LinkExistsError') => { deleteFailure = excType }
  }
}

function observeErrors(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  return errors
}

async function imageLoaded(locator) {
  return locator.evaluate(async img => {
    await img.decode?.().catch(() => {})
    return img.complete && img.naturalWidth > 0
  })
}

async function fits(page, width, locator) {
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
  const size = await locator.evaluate(el => ({
    screen: innerWidth, right: el.getBoundingClientRect().right, left: el.getBoundingClientRect().left,
    documentFits: document.documentElement.scrollWidth <= innerWidth,
    contentFits: el.scrollWidth <= el.clientWidth + 1
  }))
  assert.equal(size.screen, width)
  assert.ok(size.left >= -1 && size.right <= width + 1 && size.documentFits && size.contentFits, JSON.stringify(size))
}

async function shot(page, name, width, theme) {
  await page.screenshot({ path: join(OUT, `${name}-${width}-${theme}.png`), animations: 'disabled' })
}

async function waitForAmount(page, expected, index = 0) {
  await page.waitForFunction(({ expected, index }) => {
    const els = document.querySelectorAll('[data-testid="item-price-row"] [data-testid="item-price-amount"]')
    const el = els[index]
    return Boolean(el) && el.textContent.replace(/[\u061c\u200e\u200f]/g, '').trim() === expected
  }, { expected, index })
}

async function expectedAmounts(page) {
  return page.getByTestId('item-price-amount').evaluateAll(els =>
    els.map(el => el.textContent.replace(/[\u061c\u200e\u200f]/g, '').trim())
  )
}

async function verifyWrites(page, api, width, theme) {
  const editor = page.getByRole('dialog')
  const recordPage = () => page.getByTestId('item-record-page')

  // Product create: product-only title/labels/groups, validation, conditional stock fields, image and error recovery.
  await page.getByRole('button', { name: 'کالای جدید', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: 'ثبت کالای جدید' })
  await dialog.getByRole('textbox', { name: 'کد کالا' }).waitFor()
  assert.equal(await dialog.getByRole('textbox', { name: 'نام کالا' }).count(), 1)
  assert.equal(await dialog.getByRole('combobox', { name: 'گروه کالا' }).count(), 1)
  await dialog.getByRole('button', { name: 'ثبت کالا', exact: true }).click()
  await dialog.getByText('کد کالا را وارد کنید.', { exact: true }).waitFor()
  assert.equal(api.writes.length, 0)
  assert.equal(await dialog.getByRole('checkbox', { name: 'کالای انبارشونده' }).isChecked(), true)
  assert.equal(await dialog.getByRole('checkbox', { name: 'قابل خرید' }).isChecked(), true)
  assert.equal(await dialog.getByRole('checkbox', { name: 'قابل فروش' }).isChecked(), true)

  await dialog.getByRole('textbox', { name: 'کد کالا' }).fill('GPS-NEW-100')
  await dialog.getByRole('textbox', { name: 'نام کالا' }).fill('ردیاب GPS جدید')
  await dialog.getByRole('combobox', { name: 'گروه کالا' }).click()
  assert.equal(await page.getByRole('option', { name: 'خدمات', exact: true }).count(), 0)
  await page.getByRole('option', { name: 'محصولات', exact: true }).click()
  await dialog.getByRole('combobox', { name: 'واحد اندازه‌گیری' }).click()
  await page.getByRole('option', { name: 'عدد', exact: true }).click()
  await dialog.getByRole('combobox', { name: 'انبار پیش‌فرض' }).click()
  await page.getByRole('option', { name: 'Stores - AFC', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'دارای شماره سریال' }).check()
  await dialog.getByRole('textbox', { name: 'الگوی شماره سریال' }).fill('GPS-.####')
  await dialog.getByRole('button', { name: 'اطلاعات اختیاری' }).click()
  await dialog.getByRole('textbox', { name: 'نشانی تصویر محلی' }).fill('https://evil.example/x.png')
  await dialog.getByRole('textbox', { name: 'شرح', exact: true }).fill('ردیاب آزمایشی با گارانتی')
  await dialog.getByRole('button', { name: 'ثبت کالا', exact: true }).click()
  await dialog.getByText('نشانی تصویر باید یک مسیر محلی امن با /files/ یا /private/files/ باشد.', { exact: true }).waitFor()
  assert.equal(api.writes.length, 0)
  await dialog.getByRole('textbox', { name: 'نشانی تصویر محلی' }).fill(publicImage)
  api.failNextWrite(417)
  await dialog.getByRole('button', { name: 'ثبت کالا', exact: true }).click()
  await dialog.getByText('خطا در ذخیرهٔ کالا', { exact: true }).waitFor()
  assert.equal(await dialog.getByRole('textbox', { name: 'نام کالا' }).inputValue(), 'ردیاب GPS جدید')
  await dialog.getByRole('button', { name: 'ثبت کالا', exact: true }).click()
  await page.waitForURL(BASE + ROUTE + '/GPS-NEW-100')
  await recordPage().getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
  const createWrite = api.writes.at(-1)
  assert.equal(createWrite.doctype, 'Item')
  assert.equal(createWrite.method, 'POST')
  assert.deepEqual(createWrite.body, {
    item_code: 'GPS-NEW-100', item_name: 'ردیاب GPS جدید', item_group: 'Products', stock_uom: 'Nos',
    disabled: 0, is_stock_item: 1, is_purchase_item: 1, is_sales_item: 1, has_serial_no: 1,
    serial_no_series: 'GPS-.####', description: 'ردیاب آزمایشی با گارانتی', image: publicImage,
    item_defaults: [{ company: 'Ati farzam Co.', default_warehouse: 'Stores - AFC' }]
  })
  const createdImage = recordPage().locator('img[alt="ردیاب GPS جدید"]')
  await createdImage.waitFor()
  assert.equal(await imageLoaded(createdImage), true)

  // Edit conditional stock fields and purchase/sales flags, save revision and item defaults.
  await recordPage().getByRole('button', { name: 'ویرایش کالا', exact: true }).click()
  const nameInput = editor.getByRole('textbox', { name: 'نام کالا' })
  await nameInput.waitFor()
  const codeInput = editor.getByRole('textbox', { name: 'کد کالا' })
  assert.equal(await codeInput.isDisabled(), true)
  assert.equal(await codeInput.inputValue(), 'GPS-NEW-100')
  await editor.getByRole('textbox', { name: 'شرح', exact: true }).waitFor()
  await editor.getByRole('checkbox', { name: 'کالای انبارشونده' }).uncheck()
  assert.equal(await editor.getByRole('combobox', { name: 'انبار پیش‌فرض' }).count(), 0)
  assert.equal(await editor.getByRole('checkbox', { name: 'دارای شماره سریال' }).count(), 0)
  assert.equal(await editor.getByRole('checkbox', { name: 'قابل فروش' }).isChecked(), true)
  await editor.getByRole('checkbox', { name: 'قابل خرید' }).uncheck()
  await nameInput.fill('ردیاب GPS ویرایش‌شده')
  await editor.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click()
  await recordPage().getByText('تغییرات کالا ذخیره شد.', { exact: true }).waitFor()
  const serviceEdit = api.writes.at(-1)
  assert.equal(serviceEdit.method, 'PUT')
  assert.equal(serviceEdit.name, 'GPS-NEW-100')
  assert.equal(serviceEdit.body.item_name, 'ردیاب GPS ویرایش‌شده')
  assert.equal(serviceEdit.body.is_stock_item, 0)
  assert.equal(serviceEdit.body.is_purchase_item, 0)
  assert.equal(serviceEdit.body.is_sales_item, 1)
  assert.equal(serviceEdit.body.has_serial_no, 0)
  assert.equal(serviceEdit.body.serial_no_series, null)
  assert.ok(!('item_code' in serviceEdit.body))
  assert.ok(!('image' in serviceEdit.body))
  assert.ok(!('description' in serviceEdit.body))
  assert.ok(!('item_defaults' in serviceEdit.body))
  await recordPage().getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
  await recordPage().getByText('کالا', { exact: true }).first().waitFor()
  await recordPage().getByText('غیرانبارشونده', { exact: true }).first().waitFor()
  await recordPage().locator('dl div').filter({ hasText: 'قابل خرید' }).getByText('خیر', { exact: true }).waitFor()
  await recordPage().locator('dl div').filter({ hasText: 'قابل فروش' }).getByText('بله', { exact: true }).waitFor()
  await shot(page, 'product-nonstock-record', width, theme)

  await recordPage().getByRole('button', { name: 'ویرایش کالا', exact: true }).click()
  await nameInput.waitFor()
  assert.equal(await editor.getByRole('checkbox', { name: 'کالای انبارشونده' }).isChecked(), false)
  assert.equal(await editor.getByRole('checkbox', { name: 'قابل خرید' }).isChecked(), false)
  assert.equal(await editor.getByRole('checkbox', { name: 'قابل فروش' }).isChecked(), true)
  await editor.getByRole('checkbox', { name: 'کالای انبارشونده' }).check()
  await editor.getByRole('combobox', { name: 'انبار پیش‌فرض' }).click()
  await page.getByRole('option', { name: 'Finished Goods - AFC', exact: true }).click()
  await editor.getByRole('checkbox', { name: 'دارای شماره سریال' }).check()
  await editor.getByRole('textbox', { name: 'الگوی شماره سریال' }).fill('GPS2-.####')
  await editor.getByRole('checkbox', { name: 'قابل خرید' }).check()
  await editor.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click()
  await recordPage().getByText('تغییرات کالا ذخیره شد.', { exact: true }).waitFor()
  const stockAgain = api.writes.at(-1)
  assert.equal(stockAgain.body.is_stock_item, 1)
  assert.equal(stockAgain.body.is_purchase_item, 1)
  assert.equal(stockAgain.body.is_sales_item, 1)
  assert.equal(stockAgain.body.has_serial_no, 1)
  assert.equal(stockAgain.body.serial_no_series, 'GPS2-.####')
  assert.deepEqual(stockAgain.body.item_defaults, [{ company: 'Ati farzam Co.', default_warehouse: 'Finished Goods - AFC' }])
  await recordPage().getByText('Ati farzam Co.: Finished Goods - AFC', { exact: true }).waitFor()

  // Service create: dedicated title/labels/group choices, no stock/warehouse/serial fields, always non-stock payload.
  await recordPage().getByRole('link', { name: 'فهرست کالاها و خدمات', exact: true }).click()
  await page.getByTestId('items-page').getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
  await page.getByRole('button', { name: 'خدمت جدید', exact: true }).click()
  dialog = page.getByRole('dialog', { name: 'ثبت خدمت جدید' })
  await dialog.getByRole('textbox', { name: 'کد خدمت' }).waitFor()
  assert.equal(await dialog.getByRole('textbox', { name: 'نام خدمت' }).count(), 1)
  assert.equal(await dialog.getByRole('combobox', { name: 'گروه خدمت' }).count(), 1)
  assert.equal(await dialog.getByRole('checkbox', { name: 'کالای انبارشونده' }).count(), 0)
  assert.equal(await dialog.getByTestId('item-stock-section').count(), 0)
  assert.equal(await dialog.getByRole('combobox', { name: 'انبار پیش‌فرض' }).count(), 0)
  assert.equal(await dialog.getByRole('checkbox', { name: 'دارای شماره سریال' }).count(), 0)
  assert.equal(await dialog.getByRole('checkbox', { name: 'قابل خرید' }).isChecked(), true)
  assert.equal(await dialog.getByRole('checkbox', { name: 'قابل فروش' }).isChecked(), true)
  await dialog.getByRole('combobox', { name: 'گروه خدمت' }).click()
  assert.equal(await page.getByRole('option', { name: 'محصولات', exact: true }).count(), 0)
  assert.equal(await page.getByRole('option', { name: 'خدمات', exact: true }).count(), 1)
  await page.getByRole('option', { name: 'خدمات', exact: true }).click()
  await dialog.getByRole('textbox', { name: 'کد خدمت' }).fill('SRV-NEW-10')
  await dialog.getByRole('textbox', { name: 'نام خدمت' }).fill('خدمت پشتیبانی جدید')
  await dialog.getByRole('combobox', { name: 'واحد اندازه‌گیری' }).click()
  await page.getByRole('option', { name: 'ساعت', exact: true }).click()
  await shot(page, 'service-form', width, theme)
  await dialog.getByRole('button', { name: 'ثبت خدمت', exact: true }).click()
  await page.waitForURL(BASE + ROUTE + '/SRV-NEW-10')
  await recordPage().getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
  const serviceCreate = api.writes.at(-1)
  assert.deepEqual(serviceCreate.body, {
    item_code: 'SRV-NEW-10', item_name: 'خدمت پشتیبانی جدید', item_group: 'Services', stock_uom: 'Hour',
    disabled: 0, is_stock_item: 0, is_purchase_item: 1, is_sales_item: 1, has_serial_no: 0,
    serial_no_series: null, description: ''
  })
  await recordPage().getByText('خدمت', { exact: true }).first().waitFor()
  assert.equal(await recordPage().getByText('غیرانبارشونده', { exact: true }).count(), 0)
  await recordPage().getByRole('heading', { name: 'خرید و فروش', exact: true }).waitFor()
  assert.equal(await recordPage().getByText('شماره سریال', { exact: true }).count(), 0)
  assert.equal(await recordPage().getByText('انبار پیش‌فرض', { exact: true }).count(), 0)
  await recordPage().getByRole('button', { name: 'ویرایش خدمت', exact: true }).waitFor()
  await shot(page, 'service-record', width, theme)

  // Service edit keeps service labels and never exposes or sends stock, serial or warehouse fields.
  await recordPage().getByRole('button', { name: 'ویرایش خدمت', exact: true }).click()
  const serviceEditor = page.getByRole('dialog', { name: 'ویرایش خدمت' })
  const serviceName = serviceEditor.getByRole('textbox', { name: 'نام خدمت' })
  await serviceName.waitFor()
  assert.equal(await serviceEditor.getByRole('textbox', { name: 'کد خدمت' }).isDisabled(), true)
  assert.equal(await serviceEditor.getByRole('checkbox', { name: 'کالای انبارشونده' }).count(), 0)
  assert.equal(await serviceEditor.getByTestId('item-stock-section').count(), 0)
  await serviceName.fill('خدمت پشتیبانی ویرایش‌شده')
  await serviceEditor.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click()
  await recordPage().getByText('تغییرات خدمت ذخیره شد.', { exact: true }).waitFor()
  const serviceUpdate = api.writes.at(-1)
  assert.equal(serviceUpdate.method, 'PUT')
  assert.equal(serviceUpdate.name, 'SRV-NEW-10')
  assert.equal(serviceUpdate.body.item_name, 'خدمت پشتیبانی ویرایش‌شده')
  assert.equal(serviceUpdate.body.item_group, 'Services')
  assert.equal(serviceUpdate.body.is_stock_item, 0)
  assert.equal(serviceUpdate.body.has_serial_no, 0)
  assert.equal(serviceUpdate.body.serial_no_series, null)
  assert.ok(!('item_code' in serviceUpdate.body))
  assert.ok(!('item_defaults' in serviceUpdate.body))

  // Item Price management: IRR-only options, exact fractional toman-to-rial conversion, duplicate error and edit.
  await recordPage().getByText('هنوز قیمتی برای این خدمت ثبت نشده است.', { exact: true }).waitFor()
  await recordPage().getByRole('button', { name: 'افزودن قیمت', exact: true }).click()
  await editor.getByRole('heading', { name: 'افزودن قیمت', exact: true }).waitFor()
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await editor.getByText('فهرست قیمت را انتخاب کنید.', { exact: true }).waitFor()
  await editor.getByText('مبلغ را به تومان وارد کنید.', { exact: true }).waitFor()
  assert.equal(api.writes.filter(write => write.doctype === 'Item Price').length, 0)
  await editor.getByRole('combobox', { name: 'فهرست قیمت' }).click()
  await page.getByRole('option', { name: 'فروش استاندارد', exact: true }).waitFor()
  await page.getByRole('option', { name: 'خرید استاندارد', exact: true }).waitFor()
  assert.equal(await page.getByRole('option', { name: 'US Selling', exact: true }).count(), 0)
  assert.equal(await page.getByRole('option', { name: 'Disabled IRR', exact: true }).count(), 0)
  assert.equal(await page.getByRole('option').count(), 2)
  await page.getByRole('option', { name: 'فروش استاندارد', exact: true }).click()
  const amountInput = editor.getByRole('textbox', { name: 'مبلغ (تومان)' })
  await amountInput.pressSequentially('1234567.8')
  assert.equal(await amountInput.inputValue(), '۱٬۲۳۴٬۵۶۷٫۸')
  await amountInput.fill('100,000,000,000')
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await editor.getByText('مبلغ تومان را معتبر و غیرمنفی وارد کنید؛ حداکثر یک رقم اعشار و سقف ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان مجاز است.', { exact: true }).waitFor()
  assert.equal(api.writes.filter(write => write.doctype === 'Item Price').length, 0)
  await amountInput.fill('0.1')
  await editor.getByRole('textbox', { name: 'یادداشت' }).fill('قیمت پایه پشتیبانی')
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await recordPage().getByText('قیمت جدید ثبت شد.', { exact: true }).waitFor()
  let priceRow = recordPage().getByTestId('item-price-row').first()
  await priceRow.getByTestId('item-price-amount').waitFor()
  await waitForAmount(page, '۰٫۱ تومان', 0)
  assert.ok(await priceRow.getByText('فروش استاندارد', { exact: true }).isVisible())
  assert.ok(await priceRow.getByText('فروش', { exact: true }).isVisible())
  assert.ok(await priceRow.getByText('ریال ایران (IRR)', { exact: true }).isVisible())
  assert.ok(await priceRow.getByText('ساعت', { exact: true }).isVisible())
  let priceWrite = api.writes.at(-1)
  assert.equal(priceWrite.doctype, 'Item Price')
  assert.equal(priceWrite.method, 'POST')
  assert.equal(priceWrite.body.item_code, 'SRV-NEW-10')
  assert.equal(priceWrite.body.price_list, 'Standard Selling')
  assert.equal(priceWrite.body.uom, 'Hour')
  assert.equal(priceWrite.body.price_list_rate, '1')
  assert.equal(typeof priceWrite.body.price_list_rate, 'string')
  assert.equal(priceWrite.body.note, 'قیمت پایه پشتیبانی')
  assert.match(priceWrite.body.valid_from, /^\d{4}-\d{2}-\d{2}$/)

  await recordPage().getByRole('button', { name: 'افزودن قیمت', exact: true }).click()
  await editor.getByRole('heading', { name: 'افزودن قیمت', exact: true }).waitFor()
  await editor.getByRole('combobox', { name: 'فهرست قیمت' }).click()
  await page.getByRole('option', { name: 'فروش استاندارد', exact: true }).click()
  await editor.getByRole('textbox', { name: 'مبلغ (تومان)' }).fill('۱۱۱٬۰۰۰')
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await editor.getByText('برای این کالا با همین فهرست قیمت، واحد و تاریخ شروع قبلاً قیمتی ثبت شده است.', { exact: true }).waitFor()
  assert.equal(await recordPage().getByTestId('item-price-row').count(), 1)
  page.once('dialog', dialog => dialog.accept())
  await editor.getByRole('button', { name: 'انصراف', exact: true }).click()
  await editor.getByRole('heading', { name: 'افزودن قیمت', exact: true }).waitFor({ state: 'hidden' })

  priceRow = recordPage().getByTestId('item-price-row').first()
  await priceRow.getByRole('button', { name: 'ویرایش قیمت', exact: true }).click()
  const editAmount = editor.getByRole('textbox', { name: 'مبلغ (تومان)' })
  assert.equal(await editAmount.inputValue(), '۰٫۱')
  await editAmount.fill('0.2')
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await recordPage().getByText('قیمت ویرایش شد.', { exact: true }).waitFor()
  await waitForAmount(page, '۰٫۲ تومان', 0)
  priceWrite = api.writes.at(-1)
  assert.equal(priceWrite.method, 'PUT')
  assert.equal(priceWrite.body.price_list_rate, '2')
  assert.equal(typeof priceWrite.body.price_list_rate, 'string')
  assert.equal(priceWrite.body.modified, originalModified)

  // Stock item record: fractional/non-IRR actual currency display, real public image, preserve other-company defaults.
  await recordPage().getByRole('link', { name: 'فهرست کالاها و خدمات', exact: true }).click()
  await page.getByTestId('items-page').getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
  await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).click()
  await recordPage().getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
  await recordPage().getByText('GPS-100', { exact: true }).waitFor()
  await recordPage().getByText('Ati farzam Co.: Stores - AFC', { exact: true }).waitFor()
  await recordPage().getByText('Other Co.: Other WH', { exact: true }).waitFor()
  await recordPage().getByTestId('item-price-row').first().waitFor()
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="item-price-row"]').length === 4)
  const recordAmounts = await expectedAmounts(page)
  for (const expected of ['۱٬۱۰۰٬۰۰۰ تومان', fractionalToman('۱'), '۱٬۲۵۰٬۰۰۰ تومان', '۱۲٫۵ USD']) {
    assert.ok(recordAmounts.includes(expected), `missing ${expected}: ${recordAmounts.join(' | ')}`)
  }
  const usdRow = recordPage().getByTestId('item-price-row').filter({ hasText: 'US Selling' })
  await usdRow.getByText('فقط خواندنی', { exact: true }).waitFor()
  assert.ok(await usdRow.getByText('USD', { exact: true }).isVisible())
  assert.equal(await usdRow.getByRole('button', { name: 'ویرایش قیمت', exact: true }).count(), 0)
  assert.equal(await recordPage().getByRole('button', { name: 'ویرایش قیمت', exact: true }).count(), 3)
  const buyRow = recordPage().getByTestId('item-price-row').filter({ hasText: 'خرید استاندارد' })
  const sellRow = recordPage().getByTestId('item-price-row').filter({ hasText: 'قیمت فروش نمونه' })
  await buyRow.getByRole('button', { name: 'ویرایش قیمت', exact: true }).click()
  await editor.getByRole('button', { name: 'تاریخ شروع اعتبار', exact: true }).click()
  const differentDay = page.locator('.fz-calendar-trigger:has(.fz-calendar-day):not([data-outside-view]):not([data-selected])').first()
  await differentDay.click()
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await recordPage().getByText('قیمت ویرایش شد.', { exact: true }).waitFor()
  const newBuyDate = api.writes.at(-1).body.valid_from
  const previousSaleWrites = api.writes.length
  await sellRow.getByRole('button', { name: 'ویرایش قیمت', exact: true }).click()
  const applyDate = editor.getByRole('button', { name: 'استفاده از تاریخ خرید' })
  await applyDate.waitFor()
  await editor.getByRole('button', { name: 'تاریخ شروع اعتبار', exact: true }).click()
  await page.locator('[data-reference-day]').first().waitFor()
  await page.keyboard.press('Escape')
  await applyDate.click()
  assert.equal(api.writes.length, previousSaleWrites)
  await editor.getByRole('button', { name: 'ذخیرهٔ قیمت', exact: true }).click()
  await sellRow.getByText(/هم‌زمان با فروش/).waitFor()
  assert.equal(api.writes.at(-1).body.valid_from, newBuyDate)

  const detailImage = recordPage().locator('img[alt="ردیاب GPS مدل آفتاب"]')
  await detailImage.waitFor()
  assert.equal(await imageLoaded(detailImage), true)
  await recordPage().getByRole('button', { name: 'ویرایش کالا', exact: true }).click()
  await editor.getByRole('textbox', { name: 'نام کالا' }).waitFor()
  assert.equal(await editor.getByRole('textbox', { name: 'نشانی تصویر محلی' }).inputValue(), publicImage)
  assert.equal(await editor.getByRole('checkbox', { name: 'قابل خرید' }).isChecked(), true)
  assert.equal(await editor.getByRole('checkbox', { name: 'قابل فروش' }).isChecked(), true)
  await editor.getByRole('combobox', { name: 'انبار پیش‌فرض' }).click()
  await page.getByRole('option', { name: 'Finished Goods - AFC', exact: true }).click()
  await editor.getByRole('checkbox', { name: 'قابل فروش' }).uncheck()
  await editor.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click()
  await recordPage().getByText('تغییرات کالا ذخیره شد.', { exact: true }).waitFor()
  const preserved = api.writes.at(-1)
  assert.equal(preserved.method, 'PUT')
  assert.equal(preserved.name, 'ITEM-SAMPLE-01')
  assert.equal(preserved.body.modified, originalModified)
  assert.equal(preserved.body.is_purchase_item, 1)
  assert.equal(preserved.body.is_sales_item, 0)
  assert.ok(!('item_code' in preserved.body))
  assert.ok(!('image' in preserved.body))
  assert.ok(!('description' in preserved.body))
  assert.deepEqual(preserved.body.item_defaults, [
    { company: 'Ati farzam Co.', default_warehouse: 'Finished Goods - AFC' },
    { company: 'Other Co.', default_warehouse: 'Other WH' }
  ])
  await recordPage().getByText('Ati farzam Co.: Finished Goods - AFC', { exact: true }).waitFor()
  await recordPage().getByText('Other Co.: Other WH', { exact: true }).waitFor()
  await recordPage().locator('dl div').filter({ hasText: 'قابل فروش' }).getByText('خیر', { exact: true }).waitFor()

  // External image paths are never rendered or requested.
  await recordPage().getByRole('link', { name: 'فهرست کالاها و خدمات', exact: true }).click()
  await page.getByTestId('items-page').getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
  await page.getByText('تجهیزات جانبی با تصویر خارجی', { exact: true }).filter({ visible: true }).click()
  await recordPage().getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
  await recordPage().getByText('ACC-500', { exact: true }).waitFor()
  assert.equal(await recordPage().locator('img').count(), 0)
  assert.deepEqual(api.unexpected, [])
  assert.ok(api.mediaRequests.includes(publicImage), 'real public file must be requested through the Vite proxy')
  assert.ok(api.mediaRequests.every(path => path === publicImage || path === PRIVATE_IMAGE_URL))
}

async function verifyReadStates(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  try {
    const api = await mockApi(context, { listFailure: 403, extra: 22, readOnly: true })
    const page = await context.newPage()
    const errors = observeErrors(page)
    await page.goto(BASE + ROUTE)
    await page.getByText('دسترسی شما به این بخش مجاز نیست.', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'کالای جدید', exact: true }).count(), 0)
    assert.equal(await page.getByRole('button', { name: 'خدمت جدید', exact: true }).count(), 0)
    await page.getByRole('button', { name: 'تلاش دوباره', exact: true }).click()
    await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'کالای جدید', exact: true }).count(), 0)
    assert.ok(await page.locator('table').getByRole('link', { name: /^مشاهده (کالا|خدمت)/ }).count() >= 1)
    assert.equal(await page.locator('table').getByRole('link', { name: /^ویرایش (کالا|خدمت)/ }).count(), 0)
    assert.equal(await page.locator('table').getByRole('button', { name: /^حذف (کالا|خدمت)/ }).count(), 0)

    await page.getByRole('button', { name: 'صفحهٔ بعد', exact: true }).click()
    await page.getByText('ردیف ۲۱ تا ۲۷', { exact: true }).waitFor()
    assert.ok(api.queries.some(query => query.doctype === 'Item' && query.start === 20))

    const search = page.getByRole('searchbox', { name: 'جستجوی کالا یا خدمت' })
    await search.fill('ناموجود')
    await page.getByText('کالا یا خدمتی مطابق جستجو پیدا نشد.', { exact: true }).waitFor()
    assert.ok(api.queries.some(query => query.orFilters?.length === 3 && query.orFilters[0][2] === '%ناموجود%'))
    await page.getByRole('button', { name: 'پاک‌کردن فیلترها', exact: true }).click()
    await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()

    const kindFilter = page.getByRole('combobox', { name: 'نوع', exact: true })
    await kindFilter.click()
    await page.getByRole('option', { name: 'غیرانبارشونده', exact: true }).click()
    await page.getByText('خدمت نصب و پیکربندی', { exact: true }).filter({ visible: true }).waitFor()
    await page.getByText('لایسنس نرم‌افزار ردیابی سالانه', { exact: true }).filter({ visible: true }).waitFor()
    assert.ok(api.queries.some(query => query.filters?.some(filter => filter[0] === 'is_stock_item' && filter[2] === 0)))
    await kindFilter.click()
    await page.getByRole('option', { name: 'همه', exact: true }).click()
    await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()

    const statusFilter = page.getByRole('combobox', { name: 'وضعیت', exact: true })
    await statusFilter.click()
    await page.getByRole('option', { name: 'غیرفعال', exact: true }).click()
    await page.getByText('لایسنس نرم‌افزار ردیابی سالانه', { exact: true }).filter({ visible: true }).waitFor()
    assert.ok(api.queries.some(query => query.filters?.some(filter => filter[0] === 'disabled' && filter[2] === 1)))
    await statusFilter.click()
    await page.getByRole('option', { name: 'همه', exact: true }).click()
    await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()

    const groupFilter = page.getByRole('combobox', { name: 'گروه', exact: true })
    await groupFilter.click()
    await page.getByRole('option', { name: 'خدمات', exact: true }).click()
    await page.getByText('خدمت نصب و پیکربندی', { exact: true }).filter({ visible: true }).waitFor()
    assert.ok(api.queries.some(query => query.filters?.some(filter => filter[0] === 'item_group' && filter[2] === 'Services')))

    await page.goto(BASE + ROUTE + '/ITEM-SAMPLE-03')
    const record = page.getByTestId('item-record-page')
    await record.getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
    const privateImg = record.locator('img[alt="لایسنس نرم‌افزار ردیابی سالانه"]')
    await privateImg.waitFor()
    assert.equal(await imageLoaded(privateImg), true)
    await record.getByText('خدمت', { exact: true }).waitFor()
    assert.equal(await record.getByText('غیرانبارشونده', { exact: true }).count(), 0)
    await record.getByRole('heading', { name: 'خرید و فروش', exact: true }).waitFor()
    await record.locator('dl div').filter({ hasText: 'واحد اندازه‌گیری' }).getByText('عدد', { exact: true }).waitFor()
    await record.locator('dl div').filter({ hasText: 'قابل خرید' }).getByText('خیر', { exact: true }).waitFor()
    await record.locator('dl div').filter({ hasText: 'قابل فروش' }).getByText('بله', { exact: true }).waitFor()

    await page.goto(BASE + ROUTE + '/ITEM-SAMPLE-05')
    await record.getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
    assert.equal(await record.locator('img').count(), 0)

    await record.getByRole('link', { name: 'فهرست کالاها و خدمات', exact: true }).click()
    await page.getByTestId('items-page').getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
    await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).click()
    await record.getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
    await record.getByTestId('item-price-row').first().waitFor()
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="item-price-row"]').length === 4)
    const readAmounts = await expectedAmounts(page)
    assert.ok(readAmounts.includes(fractionalToman('۱')), readAmounts.join(' | '))
    assert.ok(readAmounts.includes('۱۲٫۵ USD'), readAmounts.join(' | '))
    assert.equal(await record.getByRole('button', { name: 'ویرایش کالا', exact: true }).count(), 0)
    assert.equal(await record.getByRole('button', { name: 'افزودن قیمت', exact: true }).count(), 0)
    assert.equal(await record.getByRole('button', { name: 'ویرایش قیمت', exact: true }).count(), 0)
    assert.equal(await record.getByTestId('item-price-row').count(), 4)
    const publicRecordImage = record.locator('img[alt="ردیاب GPS مدل آفتاب"]')
    await publicRecordImage.waitFor()
    assert.equal(await imageLoaded(publicRecordImage), true)
    assert.ok(api.mediaRequests.includes(publicImage))
    assert.ok(api.mediaRequests.includes(PRIVATE_IMAGE_URL))
    assert.ok(api.mediaRequests.every(path => path === publicImage || path === PRIVATE_IMAGE_URL))
    assert.deepEqual(api.unexpected, [])
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}

async function verifyCompanyPermissionFailure(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' })
  try {
    const api = await mockApi(context, { companyFailure: true })
    const page = await context.newPage()
    const errors = observeErrors(page)
    await page.goto(BASE + ROUTE)
    await page.getByTestId('items-page').getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
    await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()
    await page.getByRole('button', { name: 'کالای جدید', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox', { name: 'کد کالا' }).waitFor()
    assert.ok(api.reads.includes('Company'))
    assert.ok(api.reads.includes('Global Defaults'))
    assert.ok(api.reads.includes('Item Group'))
    assert.ok(api.reads.includes('UOM'))
    assert.equal(await dialog.getByText('فهرست گروه‌ها، واحدها و انبارها بارگیری نشد.', { exact: true }).count(), 0)
    await dialog.getByRole('combobox', { name: 'گروه کالا' }).click()
    await page.getByRole('option', { name: 'محصولات', exact: true }).click()
    await dialog.getByRole('combobox', { name: 'واحد اندازه‌گیری' }).click()
    await page.getByRole('option', { name: 'عدد', exact: true }).click()
    await dialog.getByRole('textbox', { name: 'کد کالا' }).fill('GPS-NOPERM-1')
    await dialog.getByRole('textbox', { name: 'نام کالا' }).fill('ردیاب بدون مجوز شرکت')
    assert.equal(await dialog.getByRole('combobox', { name: 'انبار پیش‌فرض' }).isDisabled(), true)
    await dialog.getByRole('button', { name: 'ثبت کالا', exact: true }).click()
    await page.waitForURL(BASE + ROUTE + '/GPS-NOPERM-1')
    const record = page.getByTestId('item-record-page')
    await record.getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
    await record.getByText('انبارشونده', { exact: true }).first().waitFor()
    const create = api.writes.at(-1)
    assert.equal(create.doctype, 'Item')
    assert.equal(create.method, 'POST')
    assert.equal(create.body.item_code, 'GPS-NOPERM-1')
    assert.equal(create.body.item_group, 'Products')
    assert.equal(create.body.stock_uom, 'Nos')
    assert.equal(create.body.is_stock_item, 1)
    assert.equal(create.body.is_purchase_item, 1)
    assert.equal(create.body.is_sales_item, 1)
    assert.ok(!('item_defaults' in create.body))
    assert.deepEqual(api.unexpected, [])
    assert.deepEqual(errors, [])
    console.log('PASS item quick create and choice loading when Company/Global Defaults return 403')
  } finally {
    await context.close()
  }
}

async function verifyWorkspacePermissions(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    await mockApi(context, {
      deniedModules: [
        'Supplier', 'Customer', 'Purchase Invoice', 'Sales Invoice',
        'Bin', 'Serial No', 'Stock Entry', 'Stock Reconciliation', 'Stock Ledger Entry', 'Warehouse',
        'Payment Entry', 'Bank Account', 'Account'
      ]
    })
    const page = await context.newPage()
    await page.goto(BASE + '/app')
    const workspace = page.getByTestId('workspace-page')
    const quickLink = workspace.getByRole('link', { name: /کالاها و خدمات/ })
    await quickLink.waitFor()
    assert.equal(await workspace.getByRole('link').count(), 1)
    const connection = workspace.getByTestId('connection-details')
    assert.equal(await connection.evaluate(el => el.open), false)
    assert.ok(!(await connection.textContent()).includes('preview@example.invalid'))
    const dock = page.getByRole('navigation', { name: 'ناوبری سریع میز کار' })
    const destinations = await dock.getByRole('link').allTextContents()
    await quickLink.click()
    await page.getByTestId('items-page').waitFor()
    await dock.getByRole('link', { name: 'کالاها و خدمات' }).waitFor()
    assert.deepEqual(await dock.getByRole('link').allTextContents(), destinations)
    assert.equal(await dock.getByRole('link', { name: 'کالاها و خدمات' }).getAttribute('aria-current'), 'page')
  } finally {
    await context.close()
  }
}

async function verifyListActions(browser) {
  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: 'fa-IR', reducedMotion: 'reduce', hasTouch: width < 768 })
    try {
      const api = await mockApi(context)
      const page = await context.newPage()
      const errors = observeErrors(page)
      page.setDefaultTimeout(7500)
      await page.goto(BASE + ROUTE)
      const list = page.getByTestId('items-page')
      await list.getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
      const itemName = 'ردیاب GPS مدل آفتاب'
      await page.getByText(itemName, { exact: true }).filter({ visible: true }).waitFor()
      const scope = width < 768 ? page.getByTestId('items-records-mobile') : list.locator('table')
      const view = scope.getByRole('link', { name: `مشاهده کالا ${itemName}` })
      const edit = scope.getByRole('link', { name: `ویرایش کالا ${itemName}` })
      const remove = scope.getByRole('button', { name: `حذف کالا ${itemName}` })
      await view.waitFor()
      await edit.waitFor()
      await remove.waitFor()
      assert.equal(await view.getAttribute('href'), `${ROUTE}/ITEM-SAMPLE-01`)
      assert.equal(await edit.getAttribute('href'), `${ROUTE}/ITEM-SAMPLE-01?edit=1`)
      for (const action of [view, edit, remove]) {
        const box = await action.boundingBox()
        assert.ok(box && box.width >= 44 && box.height >= 44, `action target too small at ${width}px: ${JSON.stringify(box)}`)
      }
      await fits(page, width, list)

      // Edit action opens the item record with its edit dialog already open.
      await edit.click()
      await page.waitForURL(`${BASE}${ROUTE}/ITEM-SAMPLE-01?edit=1`)
      const dialog = page.getByRole('dialog')
      const nameInput = dialog.getByRole('textbox', { name: 'نام کالا' })
      await nameInput.waitFor()
      assert.equal(await nameInput.inputValue(), itemName)
      await dialog.getByRole('button', { name: 'انصراف', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
      await page.goto(BASE + ROUTE)
      await page.getByText(itemName, { exact: true }).filter({ visible: true }).waitFor()
      const listScope = width < 768 ? page.getByTestId('items-records-mobile') : list.locator('table')

      // Deletion blocked by ERPNext links stays in the dialog with a clear Persian error.
      const targetName = 'اشتراک سالانه پلتفرم'
      api.failNextDelete('LinkExistsError')
      await listScope.getByRole('button', { name: `حذف خدمت ${targetName}` }).click()
      const confirm = page.getByRole('dialog', { name: 'حذف خدمت' })
      await confirm.waitFor()
      await confirm.getByText(`آیا از حذف «${targetName}» مطمئن هستید؟`, { exact: false }).waitFor()
      await confirm.getByRole('button', { name: 'حذف خدمت', exact: true }).click()
      await confirm.getByText(/دارای اسناد یا اطلاعات مرتبط در ERPNext است و قابل حذف نیست/).waitFor()
      assert.ok(await confirm.getByText('خطا در حذف خدمت', { exact: true }).isVisible())
      let deleteWrite = api.writes.at(-1)
      assert.deepEqual(
        { doctype: deleteWrite.doctype, method: deleteWrite.method, name: deleteWrite.name, csrf: deleteWrite.csrf },
        { doctype: 'Item', method: 'DELETE', name: 'ITEM-SAMPLE-04', csrf }
      )
      assert.ok(await listScope.getByText(targetName, { exact: true }).count() > 0)

      // Retrying succeeds, removes the row and shows the confirmation notice.
      await confirm.getByRole('button', { name: 'حذف خدمت', exact: true }).click()
      await confirm.waitFor({ state: 'hidden' })
      await list.getByText(`خدمت «${targetName}» حذف شد.`, { exact: true }).waitFor()
      await listScope.getByText(targetName, { exact: true }).waitFor({ state: 'detached' })
      deleteWrite = api.writes.at(-1)
      assert.equal(deleteWrite.method, 'DELETE')
      assert.equal(deleteWrite.doctype, 'Item')
      assert.equal(deleteWrite.name, 'ITEM-SAMPLE-04')
      assert.equal(await listScope.getByText(targetName, { exact: true }).count(), 0)
      assert.deepEqual(api.unexpected, [])
      assert.deepEqual(errors, [])
      await fits(page, width, list)
      console.log(`PASS item list actions ${width}px`)
    } finally {
      await context.close()
    }
  }
}

async function verifySerialEditor(page, width, theme) {
  const trigger = page.getByRole('button', { name: 'کالای جدید', exact: true })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'ثبت کالای جدید' })
  const serial = dialog.getByRole('checkbox', { name: 'دارای شماره سریال', exact: true })
  const series = dialog.getByRole('textbox', { name: 'الگوی شماره سریال' })
  await serial.waitFor()
  assert.equal(await series.count(), 0)
  await serial.check()
  await series.fill('SN-.###')
  await series.scrollIntoViewIfNeeded()
  await fits(page, width, dialog)
  const actions = dialog.getByRole('button', { name: 'ثبت کالا', exact: true })
  const close = dialog.getByRole('button', { name: 'بستن فرم', exact: true })
  assert.ok(await actions.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
  assert.ok(await close.evaluate(el => el.getBoundingClientRect().top >= 0))
  if (width < 640) {
    const scrollLayout = await dialog.evaluate(el => {
      const body = el.querySelector('.fz-form-fields')
      return body.scrollHeight > body.clientHeight && el.scrollHeight <= el.clientHeight + 1
    })
    assert.ok(scrollLayout, 'Long create forms scroll their fields and keep the header and actions visible')
  }
  await shot(page, 'serial', width, theme)

  await page.keyboard.press('Escape')
  assert.equal(await series.inputValue(), 'SN-.###')
  const cancel = dialog.getByRole('button', { name: 'انصراف', exact: true })
  page.once('dialog', prompt => prompt.dismiss())
  await cancel.click()
  assert.equal(await series.inputValue(), 'SN-.###')

  const stock = dialog.getByRole('checkbox', { name: 'کالای انبارشونده', exact: true })
  await stock.uncheck()
  await page.getByTestId('item-stock-settings').waitFor({ state: 'detached' })
  await stock.check()
  await serial.waitFor()
  assert.equal(await series.count(), 0)
  page.once('dialog', prompt => prompt.accept())
  await close.click()
  await dialog.waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate(el => el === document.activeElement))
}

async function verifyVisuals(browser) {
  await mkdir(OUT, { recursive: true })
  for (const [width, height] of widths) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height }, locale: 'fa-IR', reducedMotion: 'reduce', hasTouch: width < 768 })
      const page = await context.newPage()
      const errors = observeErrors(page)
      try {
        const api = await mockApi(context, { extra: 17 })
        page.setDefaultTimeout(7500)
        await page.addInitScript(value => localStorage.setItem('farzam-playground-theme', value), theme)
        await page.goto(BASE + '/app')
        await page.locator(`html.${theme}`).waitFor({ state: 'attached' })
        await page.getByRole('link', { name: 'کالاها و خدمات', exact: true }).filter({ visible: true }).click()
        await page.waitForURL(BASE + ROUTE)
        await page.evaluate(() => document.fonts.ready)
        const list = page.getByTestId('items-page')
        await list.getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
        await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()
        await list.getByText('GPS-100', { exact: true }).filter({ visible: true }).waitFor()
        assert.equal(await list.getByText('Nos', { exact: true }).count(), 0)
        assert.equal(await list.getByText('Hour', { exact: true }).count(), 0)
        assert.ok(await page.evaluate(() => Array.from(document.fonts).some(font => font.family.includes('Peyda') && font.status === 'loaded')))
        await fits(page, width, list)
        if (width < 1024) {
          const dock = page.locator('.fz-mobile-nav')
          await dock.waitFor({ state: 'visible' })
          const dockState = await dock.evaluate(el => {
            const controls = [...el.querySelectorAll('a, button')]
            return {
              fits: el.scrollWidth <= el.clientWidth + 1,
              left: el.getBoundingClientRect().left,
              right: el.getBoundingClientRect().right,
              screen: innerWidth,
              controls: controls.map(control => {
                const label = control.querySelector('span:last-child')
                return {
                  text: control.textContent.trim(),
                  labelClass: label?.className ?? '',
                  labelClipped: label ? label.scrollWidth > label.clientWidth + 1 : false,
                  labelOverflow: label ? getComputedStyle(label).textOverflow : '',
                  height: control.getBoundingClientRect().height,
                  current: control.getAttribute('aria-current')
                }
              })
            }
          })
          assert.ok(dockState.fits && dockState.left >= -1 && dockState.right <= dockState.screen + 1, JSON.stringify(dockState))
          assert.equal(dockState.controls.length, 4, `mobile nav destinations plus menu: ${JSON.stringify(dockState)}`)
          assert.ok(dockState.controls.some(item => item.text.includes('کالاها و خدمات') && item.current === 'page'))
          assert.deepEqual(dockState.controls.map(item => item.text), ['میز کار', 'کالاها و خدمات', 'مشتریان', 'منو'])
          for (const item of dockState.controls) {
            assert.ok(item.height >= 44, `mobile nav target under 44px: ${JSON.stringify(item)}`)
            assert.ok(!item.labelClass.includes('truncate'), `mobile nav label still truncated: ${JSON.stringify(item)}`)
            assert.notEqual(item.labelOverflow, 'ellipsis', `mobile nav label uses ellipsis: ${JSON.stringify(item)}`)
            assert.equal(item.labelClipped, false, `mobile nav label clipped: ${JSON.stringify(item)}`)
          }
          if (width === 390 && theme === 'light') {
            await page.getByTestId('mobile-nav-menu').click()
            await page.getByTestId('shell-nav-link').filter({ hasText: 'تأمین‌کنندگان' }).filter({ visible: true }).first().waitFor()
            await page.getByRole('link', { name: 'Design Playground', exact: true }).filter({ visible: true }).first().waitFor()
            await page.getByRole('button', { name: 'بستن منوی اصلی', exact: true }).click()
            await page.waitForFunction(() => document.querySelector('[data-testid="mobile-nav-menu"]')?.getAttribute('aria-expanded') === 'false')
          }
        }
        if (width < 1024) {
          await page.getByTestId('list-filter-trigger').click()
          const drawer = page.getByRole('dialog', { name: 'فیلتر داده‌ها' })
          for (const [label, option] of [['گروه', 'خدمات'], ['نوع', 'غیرانبارشونده'], ['وضعیت', 'غیرفعال']]) {
            const filter = drawer.getByRole('combobox', { name: label, exact: true })
            await filter.click()
            await page.getByRole('option', { name: option, exact: true }).click()
            const value = filter.getByText(option, { exact: true }).filter({ visible: true }).first()
            assert.ok(await value.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Filter text clipped on mobile: ${label}`)
            await filter.click()
            await page.getByRole('option', { name: 'همه', exact: true }).click()
            await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).waitFor()
          }
          await drawer.getByRole('button', { name: 'دیدن نتایج', exact: true }).click()
          if (width === 390) {
            const search = list.getByRole('searchbox')
            await search.fill('GPS-100')
            const trigger = page.getByTestId('list-filter-trigger')
            await trigger.click()
            await drawer.getByRole('combobox', { name: 'وضعیت', exact: true }).click()
            await page.getByRole('option', { name: 'فعال', exact: true }).click()
            await drawer.getByRole('button', { name: 'دیدن نتایج' }).click()
            assert.match(await trigger.innerText(), /۱/)
            await trigger.click()
            await drawer.getByRole('button', { name: 'پاک‌کردن فیلترها' }).click()
            await drawer.getByRole('button', { name: 'دیدن نتایج' }).click()
            assert.equal(await search.inputValue(), 'GPS-100')
            assert.equal((await trigger.innerText()).trim(), 'فیلتر')
            await search.clear()
          }
        }
        await shot(page, 'items', width, theme)
        await verifySerialEditor(page, width, theme)

        await page.getByText('ردیاب GPS مدل آفتاب', { exact: true }).filter({ visible: true }).click()
        const record = page.getByTestId('item-record-page')
        await record.getByRole('heading', { name: 'مشخصات پایه' }).waitFor()
        await record.getByTestId('item-price-row').first().waitFor()
        await page.waitForFunction(() => document.querySelectorAll('[data-testid="item-price-row"]').length === 4)
        await fits(page, width, record)
        await record.getByText('GPS-100', { exact: true }).waitFor()
        await record.locator('dl div').filter({ hasText: 'واحد اندازه‌گیری' }).getByText('عدد', { exact: true }).waitFor()
        const dlColumns = await record.locator('dl').first().evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length)
        assert.equal(dlColumns, 2)
        const visualAmounts = await expectedAmounts(page)
        for (const expected of ['۱٬۱۰۰٬۰۰۰ تومان', fractionalToman('۱'), '۱٬۲۵۰٬۰۰۰ تومان', '۱۲٫۵ USD']) {
          assert.ok(visualAmounts.includes(expected), `missing ${expected}: ${visualAmounts.join(' | ')}`)
        }
        const visualUsdRow = record.getByTestId('item-price-row').filter({ hasText: 'US Selling' })
        await visualUsdRow.getByText('فقط خواندنی', { exact: true }).waitFor()
        assert.equal(await visualUsdRow.getByRole('button', { name: 'ویرایش قیمت', exact: true }).count(), 0)
        assert.equal(await record.getByRole('button', { name: 'ویرایش قیمت', exact: true }).count(), 3)
        const visualImage = record.locator('img[alt="ردیاب GPS مدل آفتاب"]')
        await visualImage.waitFor()
        assert.equal(await imageLoaded(visualImage), true)
        await shot(page, 'item-detail', width, theme)

        await record.getByRole('button', { name: 'ویرایش کالا', exact: true }).click()
        const editDialog = page.getByRole('dialog')
        const itemName = editDialog.getByRole('textbox', { name: 'نام کالا' })
        const previousName = await itemName.inputValue()
        await itemName.fill('')
        await editDialog.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click()
        const error = editDialog.getByText('نام کالا را وارد کنید.', { exact: true })
        await error.waitFor()
        await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'item_name')
        assert.ok(await error.evaluate(el => {
          const field = el.getBoundingClientRect()
          const scroller = el.closest('.fz-form-fields').getBoundingClientRect()
          return field.top >= scroller.top - 1 && field.bottom <= scroller.bottom + 1
        }))
        await itemName.fill(previousName)
        await error.waitFor({ state: 'hidden' })
        await fits(page, width, editDialog)
        await shot(page, 'item-form', width, theme)
        await editDialog.getByRole('button', { name: 'انصراف', exact: true }).click()
        await editDialog.waitFor({ state: 'hidden' })

        const visualSaleRow = record.getByTestId('item-price-row').filter({ hasText: 'قیمت فروش نمونه' })
        await visualSaleRow.getByRole('button', { name: 'ویرایش قیمت', exact: true }).click()
        await editDialog.getByText(/تاریخ مرجع خرید/).waitFor()
        await editDialog.getByRole('button', { name: 'تاریخ شروع اعتبار', exact: true }).click()
        await page.locator('[data-reference-day]').first().waitFor()
        await shot(page, 'item-sale-calendar', width, theme)
        await page.keyboard.press('Escape')
        await editDialog.getByRole('button', { name: 'انصراف', exact: true }).click()
        await editDialog.waitFor({ state: 'hidden' })
        await record.getByRole('link', { name: 'فهرست کالاها و خدمات', exact: true }).click()
        await page.getByTestId('items-page').getByRole('heading', { name: 'مدیریت کالاها و خدمات' }).waitFor()
        if (width === 390 && theme === 'dark') await verifyWrites(page, api, width, theme)
        assert.deepEqual(api.unexpected, [])
        assert.deepEqual(errors, [])
        assert.ok(api.mediaRequests.includes(publicImage))
        assert.ok(api.mediaRequests.every(path => path === publicImage || path === PRIVATE_IMAGE_URL))
        console.log(`PASS items browser ${width}px ${theme}`)
      } catch (error) {
        console.error(`FAIL items browser ${width}px ${theme}`, errors.length)
        throw error
      } finally {
        await context.close()
      }
    }
  }
  await verifyReadStates(browser)
  await verifyCompanyPermissionFailure(browser)
  await verifyWorkspacePermissions(browser)
  await verifyListActions(browser)
  console.log(`PASS items API error, validation, permissions, search, pagination and media. Screenshots: ${OUT}`)
}

function writePublicTestFile() {
  execFileSync('docker', ['exec', '-i', 'farzam-local-backend-1', 'sh', '-c', `cat > '${PUBLIC_FILE_PATH}'`], {
    input: Buffer.from(PNG_BASE64, 'base64')
  })
}

function removePublicTestFile() {
  execFileSync('docker', ['exec', 'farzam-local-backend-1', 'rm', '-f', PUBLIC_FILE_PATH])
}

async function verifyRealMediaProxy() {
  const expected = Buffer.from(PNG_BASE64, 'base64')
  const publicResponse = await fetch(BASE + publicImage)
  assert.equal(publicResponse.status, 200)
  assert.match(publicResponse.headers.get('content-type') ?? '', /image\/png/)
  assert.deepEqual(Buffer.from(await publicResponse.arrayBuffer()), expected)

  const missingPublic = await fetch(`${BASE}/files/missing-${suffix}.png`)
  assert.equal(missingPublic.status, 404)
  assert.ok(!(await missingPublic.text()).includes('id="app"'), 'missing public file must not return the SPA shell')

  const privateGuest = await fetch(BASE + PRIVATE_IMAGE_URL)
  assert.equal(privateGuest.status, 403)
  const privateBody = await privateGuest.text()
  assert.ok(!privateBody.includes('<svg'), 'guest must not receive private SVG bytes')
  assert.ok(!privateBody.includes('synthetic-private-fixture'), 'guest response must not disclose the private file')

  const missingPrivate = await fetch(`${BASE}/private/files/missing-${suffix}.svg`)
  assert.equal(missingPrivate.status, 403)

  const traversal = await fetch(`${BASE}/files/..%2f..%2fetc%2fpasswd`)
  assert.ok([400, 403, 404].includes(traversal.status), `traversal status ${traversal.status}`)
  assert.ok(!(await traversal.text()).includes('root:x:'), 'file proxy must not expose host files')
  console.log('PASS real ERPNext /files and /private/files proxy access control')
}

if (!mockOnly) writePublicTestFile()
let browser
try {
  if (!mockOnly) await verifyRealMediaProxy()
  browser = await playwright().chromium.launch({ headless: true })
  await verifyVisuals(browser)
} finally {
  await browser?.close()
  if (!mockOnly) removePublicTestFile()
}
if (!mockOnly) {
  const removed = await fetch(BASE + publicImage)
  assert.equal(removed.status, 404)
  console.log(`PASS temporary public ERPNext file removed (${publicImage})`)
}
