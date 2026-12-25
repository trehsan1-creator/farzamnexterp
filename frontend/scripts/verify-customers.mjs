import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173'
const suppliers = process.argv.includes('--suppliers')
const doctypeName = suppliers ? 'Supplier' : 'Customer'
const moduleName = suppliers ? 'suppliers' : 'customers'
const recordName = suppliers ? 'supplier' : 'customer'
const singular = suppliers ? 'تأمین‌کننده' : 'مشتری'
const plural = suppliers ? 'تأمین‌کنندگان' : 'مشتریان'
const ROUTE = '/app/' + moduleName
const OUT = process.env.FARZAM_CUSTOMER_SHOTS || join(tmpdir(), 'farzam-' + moduleName)
const require = createRequire(import.meta.url)
const csrf = 'customer-preview-csrf'
const sidebarOnly = process.argv.includes('--sidebar-only')
const ux04Only = process.argv.includes('--ux04-only')
const widths = sidebarOnly ? [[1440, 900]] : [[320, 740], [390, 844], [1440, 900]]
const customerName = 'شرکت آفتاب نمونه'
const fixtures = [
  { name: 'CUST-SAMPLE-01', customer_name: customerName, customer_type: 'Company', customer_group: 'Corporate', disabled: 0,
    tax_id: '00123456789', custom_ir_company_national_id: '00123456781', custom_ir_company_registration_number: '0012' },
  { name: 'CUST-SAMPLE-02', customer_name: 'آوا رضایی نمونه', customer_type: 'Individual', customer_group: 'Individual', disabled: 0,
    custom_ir_personal_national_id: '0123456789', tax_id: '01234567890000' },
  { name: 'CUST-SAMPLE-03', customer_name: 'گروه سپهر نمونه', customer_type: 'Partnership', customer_group: 'Commercial', disabled: 0 },
  { name: 'CUST-SAMPLE-04', customer_name: 'کیان احمدی نمونه', customer_type: 'Individual', customer_group: 'Individual', disabled: 1 },
  { name: 'CUST-SAMPLE-05', customer_name: 'شرکت نارون نمونه', customer_type: 'Company', customer_group: 'Corporate', disabled: 0 }
]
const originalModified = '2026-12-24 10:00:00.000000'
const fixtureId = name => suppliers ? name.replace(/^CUST-/, 'SUPP-') : name
const exampleLink = [{ link_doctype: doctypeName, link_name: fixtureId(fixtures[0].name) }]

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* try existing local installation */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

async function mockApi(context, options = {}) {
  const customers = [...fixtures, ...Array.from({ length: options.extra ?? 0 }, (_, i) => ({
    name: `CUST-EXTRA-${i}`, customer_name: `مشتری صفحه‌بندی ${i}`, customer_type: 'Individual', disabled: 0
  }))].map(row => suppliers ? {
    name: fixtureId(row.name), modified: originalModified, disabled: row.disabled,
    supplier_name: row.customer_name, supplier_type: row.customer_type, supplier_group: row.customer_group
  } : { ...row, modified: originalModified })
  const contacts = [{
    name: 'CONTACT-SAMPLE-01', full_name: 'رها فرهمند نمونه', first_name: 'رها', last_name: 'فرهمند نمونه',
    email_id: 'contact@example.invalid', mobile_no: '+989123456789', modified: originalModified, links: exampleLink
  }]
  const addresses = [{
    name: 'ADDRESS-SAMPLE-01', address_type: 'Office', address_line1: 'خیابان نمونه، ساختمان آفتاب',
    city: 'تهران', state: 'تهران', country: 'Iran', pincode: '0012345678', modified: originalModified, links: exampleLink
  }]
  const writes = []
  const queries = []
  const unexpected = []
  let listFailure = options.listFailure ?? 0
  let failWrite = false
  let serial = 0

  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    if (url.origin !== BASE) {
      unexpected.push(url.href)
      return route.abort()
    }
    if (url.pathname === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: `<script>frappe.csrf_token = "${csrf}";</script>` })
    if (url.pathname === '/api/method/frappe.auth.get_logged_user') return route.fulfill({ json: { message: 'preview@example.invalid' } })
    if (url.pathname === '/api/method/frappe.client.has_permission') {
      const { perm_type: permission } = Object.fromEntries(url.searchParams)
      const allowed = options.readOnly
        ? permission === 'read'
        : !(options.noDelete && permission === 'delete')
      return route.fulfill({ json: { message: { has_permission: allowed } } })
    }
    if (url.pathname === '/api/method/frappe.client.get_list' && method === 'POST' && !url.search) {
      const { doctype: listDoctype, fields, filters, or_filters: orFilters, limit_start: start, limit_page_length: limit } = request.postDataJSON()
      assert.equal(request.headers()['x-frappe-csrf-token'], csrf)
      if (listDoctype === 'Sales Invoice' || listDoctype === 'Payment Entry') return route.fulfill({ json: { message: [] } })
      queries.push({ doctype: 'Customer', filters, orFilters, start, limit })
      const data = customers.filter(record => filters.every(([key, , term]) => record[key] === term)
        && (!orFilters.length || orFilters.some(([key, op, term]) => op === '='
          ? record[key] === term
          : String(record[key] ?? '').includes(term.slice(1, -1)))))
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
    const records = { [doctypeName]: customers, Contact: contacts, Address: addresses }[doctype]
    if (method === 'GET') {
      if (doctype === doctypeName + ' Group') return route.fulfill({ json: { data: ['Corporate', 'Individual', 'Commercial'].map(name => ({ name })) } })
      if (doctype === 'Country') return route.fulfill({ json: { data: [{ name: 'Iran' }] } })
      if (!records) {
        unexpected.push(doctype)
        return route.abort()
      }
      if (name) {
        const doc = records.find(row => row.name === name)
        return route.fulfill({ status: doc ? 200 : 404, json: { data: doc } })
      }
      if (doctype === doctypeName && listFailure) {
        const status = listFailure
        listFailure = 0
        return route.fulfill({ status, json: { exc_type: status === 403 ? 'PermissionError' : 'InternalError' } })
      }
      const filters = JSON.parse(url.searchParams.get('filters') || '[]')
      const orFilters = JSON.parse(url.searchParams.get('or_filters') || '[]')
      const start = Number(url.searchParams.get('limit_start'))
      const limit = Number(url.searchParams.get('limit_page_length'))
      queries.push({ doctype, filters, orFilters, start, limit })
      const data = records.filter(record => filters.every(filter => filter[0] === 'Dynamic Link'
        ? record.links.some(link => link[filter[1]] === filter[3])
        : record[filter[0]] === filter[2])
        && (!orFilters.length || orFilters.some(([key, , term]) => record[key].includes(term.slice(1, -1)))))
      return route.fulfill({ json: { data: data.slice(start, start + limit) } })
    }
    if (!records || !['POST', 'PUT', 'DELETE'].includes(method) || request.headers()['x-frappe-csrf-token'] !== csrf) {
      unexpected.push(`${method} ${url.pathname}`)
      return route.abort()
    }
    if (method === 'DELETE') {
      const index = records.findIndex(row => row.name === name)
      if (index < 0) return route.fulfill({ status: 404, json: { exc_type: 'DoesNotExistError' } })
      if (options.deleteBlocked?.includes(name)) return route.fulfill({ status: 417, json: { exc_type: 'LinkExistsError' } })
      records.splice(index, 1)
      writes.push({ doctype, method, name })
      return route.fulfill({ json: { message: 'ok' } })
    }
    const body = request.postDataJSON()
    writes.push({ doctype, method, name, body })
    if (failWrite) {
      const status = failWrite
      failWrite = false
      return route.fulfill({ status, json: { exc_type: status === 417 ? 'ValidationError' : 'InternalError' } })
    }
    const index = records.findIndex(row => row.name === name)
    const doc = { ...records[index], ...body, name: name ?? `SAMPLE-NEW-${++serial}`, modified: originalModified }
    if (doctype === 'Contact') {
      doc.full_name = [doc.first_name, doc.last_name].filter(Boolean).join(' ')
      doc.email_id = doc.email_ids?.find(row => row.is_primary)?.email_id
      doc.mobile_no = doc.phone_nos?.find(row => row.is_primary_mobile_no)?.phone
      doc.phone = doc.phone_nos?.find(row => row.is_primary_phone)?.phone
    }
    if (index < 0) records.unshift(doc)
    else records[index] = doc
    return route.fulfill({ json: { data: doc } })
  })
  return { queries, writes, unexpected, failNextWrite: (status = 417) => { failWrite = status } }
}

function observeErrors(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  return errors
}

async function fits(page, width, locator) {
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
  const size = await locator.evaluate(el => {
    const overflowing = Array.from(el.querySelectorAll('*')).filter(node => node.scrollWidth > node.clientWidth + 1)
    const overflow = overflowing.slice(0, 6).map(node => `${node.tagName}.${String(node.className).slice(0, 80)} ${node.clientWidth}/${node.scrollWidth}`)
    if (overflowing.length) {
      const node = overflowing.at(-1)
      const style = getComputedStyle(node)
      const rect = node.getBoundingClientRect()
      overflow.push(`${node.outerHTML.slice(0, 120)} computed left=${style.left} top=${style.top} margin=${style.margin} pos=${style.position} rect=${Math.round(rect.left)}..${Math.round(rect.right)}`)
    }
    return {
      screen: innerWidth, right: el.getBoundingClientRect().right, left: el.getBoundingClientRect().left,
      documentFits: document.documentElement.scrollWidth <= innerWidth,
      contentFits: el.scrollWidth <= el.clientWidth + 1, overflow
    }
  })
  assert.equal(size.screen, width)
  assert.ok(size.left >= -1 && size.right <= width + 1 && size.documentFits && size.contentFits, JSON.stringify(size))
}

async function shot(page, name, width, theme) {
  await page.screenshot({ path: join(OUT, `${name}-${width}-${theme}.png`), animations: 'disabled' })
}

async function openExisting(page) {
  await page.getByText(customerName, { exact: true }).filter({ visible: true }).click()
  const dialog = page.getByTestId(recordName + '-record-page')
  await dialog.getByText('رها فرهمند نمونه', { exact: true }).waitFor()
  await dialog.getByText('خیابان نمونه، ساختمان آفتاب', { exact: true }).waitFor()
  return dialog
}

async function selectIranCity(page, form, province, city = province) {
  for (const [label, value] of [['استان', province], ['شهر', city]]) {
    const trigger = form.getByRole('button', { name: label, exact: true })
    await trigger.click()
    const listbox = await trigger.getAttribute('aria-controls')
    const menu = listbox ? page.locator(`[id="${listbox}"]`) : page.getByRole('listbox', { name: label, exact: true })
    await menu.getByRole('option', { name: value, exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
  }
}

async function assertInvalidFocus(page, form, submit, field, error) {
  await form.getByRole('button', { name: submit, exact: true }).click()
  const message = form.getByText(error, { exact: true })
  await message.waitFor()
  await page.waitForFunction(name => document.activeElement?.getAttribute('name') === name ||
    document.activeElement?.matches('[aria-invalid="true"]') &&
    document.activeElement.closest('[data-slot="root"]')?.querySelector('[id$="-error"]')?.textContent === name,
    field === 'state' ? error : field)
  assert.ok(await message.evaluate(el => {
    const rect = el.getBoundingClientRect()
    const scroller = el.closest('.fz-form-fields').getBoundingClientRect()
    return rect.top >= scroller.top - 1 && rect.bottom <= scroller.bottom + 1
  }), 'Validation message is visible within the form scroller')
}

async function verifyWrites(page, api) {
  await page.getByRole('button', { name: 'مشتری جدید', exact: true }).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'ثبت مشتری', exact: true }).click()
  await dialog.getByText('نام مشتری را وارد کنید.', { exact: true }).waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'customer_name')
  const visible = await dialog.getByRole('textbox', { name: /نام و نام خانوادگی/ }).evaluate(el => {
    const rect = el.getBoundingClientRect()
    const scroller = el.closest('.fz-form-fields')?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight }
    return rect.top >= scroller.top - 1 && rect.bottom <= scroller.bottom + 1 && rect.bottom <= innerHeight
  })
  assert.ok(visible, 'First invalid field should be visible inside the modal')
  assert.equal(api.writes.length, 0)
  assert.equal(await dialog.getByRole('textbox', { name: 'شماره اقتصادی' }).count(), 0)
  await dialog.getByRole('textbox', { name: /نام و نام خانوادگی/ }).fill('مشتری جدید نمونه')
  await dialog.getByRole('combobox', { name: 'نوع مشتری' }).click()
  await page.getByRole('option', { name: 'حقوقی', exact: true }).click()
  await dialog.getByRole('button', { name: 'اطلاعات اختیاری' }).click()
  await dialog.getByRole('textbox', { name: 'شناسهٔ ملی', exact: true }).fill('۰۰۱۲۳۴۵۶۷۸۰')
  await dialog.getByRole('button', { name: 'ثبت مشتری', exact: true }).click()
  await dialog.getByText('شناسهٔ ملی معتبر ۱۱ رقمی وارد کنید.', { exact: true }).waitFor()
  assert.equal(api.writes.length, 0)
  await dialog.getByRole('textbox', { name: 'شناسهٔ ملی', exact: true }).fill('۰۰۱۲۳۴۵۶۷۸۱')
  await dialog.getByRole('textbox', { name: 'شماره اقتصادی' }).fill('۰۰۱۲۳')
  await dialog.getByRole('textbox', { name: 'شمارهٔ ثبت شرکت' }).fill('۰۰۱۲')
  await dialog.getByRole('textbox', { name: 'توضیحات مشتری' }).fill('توضیح آزمایشی پرونده')
  await dialog.getByRole('combobox', { name: 'گروه مشتری' }).click()
  await page.getByRole('option', { name: 'شرکتی', exact: true }).click()
  api.failNextWrite()
  await dialog.getByRole('button', { name: 'ثبت مشتری', exact: true }).click()
  await dialog.getByText('خطا در ذخیرهٔ مشتری', { exact: true }).waitFor()
  assert.equal(await dialog.getByRole('textbox', { name: /نام شرکت یا شخص حقوقی/ }).inputValue(), 'مشتری جدید نمونه')
  await dialog.getByRole('button', { name: 'ثبت مشتری', exact: true }).click()
  dialog = page.getByTestId(recordName + '-record-page')
  await dialog.getByRole('heading', { name: 'مشتری جدید نمونه', exact: true }).waitFor()
  assert.equal(api.writes.at(-1).body.customer_type, 'Company')
  assert.equal(api.writes.at(-1).body.customer_group, 'Corporate')
  assert.equal(api.writes.at(-1).body.tax_id, '00123')
  assert.equal(api.writes.at(-1).body.custom_ir_company_national_id, '00123456781')
  assert.equal(api.writes.at(-1).body.custom_ir_company_registration_number, '0012')
  await page.reload()
  await dialog.getByText('۰۰۱۲۳۴۵۶۷۸۱', { exact: true }).waitFor()
  await dialog.getByText('توضیح آزمایشی پرونده', { exact: true }).waitFor()

  await dialog.getByRole('button', { name: `ویرایش ${singular}`, exact: true }).click()
  const editor = page.getByRole('dialog')
  await editor.getByRole('textbox', { name: /نام شرکت یا شخص حقوقی/ }).fill('مشتری ویرایش‌شده')
  await editor.getByRole('combobox', { name: 'گروه مشتری' }).click()
  await page.getByRole('option', { name: 'بدون گروه', exact: true }).click()
  await editor.getByRole('checkbox', { name: 'غیرفعال' }).check()
  await editor.getByRole('button', { name: 'ذخیرهٔ تغییرات', exact: true }).click()
  await dialog.getByText('غیرفعال', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).method, 'PUT')
  assert.equal(api.writes.at(-1).body.modified, originalModified)
  assert.equal(api.writes.at(-1).body.disabled, 1)
  assert.equal(api.writes.at(-1).body.customer_group, null)

  await dialog.getByRole('button', { name: 'افزودن اطلاعات تماس', exact: true }).click()
  await editor.getByRole('textbox', { name: 'نام', exact: true }).waitFor()
  await editor.getByRole('button', { name: 'ذخیرهٔ تماس' }).click()
  await editor.getByText('نام را وارد کنید.', { exact: true }).waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'first_name')
  await editor.getByRole('textbox', { name: 'نام', exact: true }).fill('رها')
  await editor.getByRole('textbox', { name: 'موبایل ایران' }).fill('۰۲۱۰۰۰۰۰۰۰۰')
  await editor.getByRole('button', { name: 'ذخیرهٔ تماس' }).click()
  await editor.getByText('شماره موبایل ایران را وارد کنید.', { exact: true }).waitFor()
  await editor.getByRole('textbox', { name: 'موبایل ایران' }).fill('۰۹۱۲۳۴۵۶۷۸۹')
  await editor.getByRole('textbox', { name: 'تلفن ثابت' }).fill('۰۲۱۲۳۴۵۶۷۸۹')
  await editor.getByRole('checkbox', { name: 'شخص رابط اصلی' }).check()
  await editor.getByText('شماره موبایل ایران را وارد کنید.', { exact: true }).waitFor({ state: 'hidden' })
  await editor.getByRole('button', { name: 'ذخیرهٔ تماس' }).click()
  await dialog.getByText('۰۹۱۲ ۳۴۵ ۶۷۸۹', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).body.phone_nos[0].phone, '+989123456789')
  assert.equal(api.writes.at(-1).body.phone_nos[1].phone, '+982123456789')
  assert.equal(api.writes.at(-1).body.is_primary_contact, 1)
  await dialog.getByRole('button', { name: 'ویرایش تماس رها' }).click()
  await editor.getByRole('textbox', { name: 'نام خانوادگی' }).fill('نمونه')
  await editor.getByRole('button', { name: 'ذخیرهٔ تماس' }).click()
  await dialog.getByText('رها نمونه', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).method, 'PUT')

  await dialog.getByRole('button', { name: 'افزودن نشانی', exact: true }).click()
  await assertInvalidFocus(page, editor, 'ذخیرهٔ نشانی', 'state', 'استان را انتخاب کنید.')
  await selectIranCity(page, editor, 'تهران')
  assert.equal(await editor.getByRole('textbox', { name: 'ادامهٔ نشانی' }).count(), 0)
  await editor.getByRole('textbox', { name: /^نشانی/ }).fill('خیابان نمونه')
  await editor.getByRole('textbox', { name: 'کدپستی', exact: true }).fill('۰۰۱۲۳')
  await editor.getByText('شهر را وارد کنید.', { exact: true }).waitFor({ state: 'hidden' })
  await editor.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await editor.getByText('کدپستی ایران باید ۱۰ رقم داشته باشد.', { exact: true }).waitFor()
  await editor.getByRole('textbox', { name: 'کدپستی', exact: true }).fill('۰۰۱۲۳۴۵۶۷۸')
  await editor.getByText('کدپستی ایران باید ۱۰ رقم داشته باشد.', { exact: true }).waitFor({ state: 'hidden' })
  const primaryAddress = editor.getByRole('checkbox', { name: 'نشانی اصلی' })
  await primaryAddress.click()
  await editor.getByRole('checkbox', { name: 'نشانی اصلی', checked: true }).waitFor()
  await editor.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await dialog.getByText('خیابان نمونه', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).body.pincode, '0012345678')
  assert.equal(api.writes.at(-1).body.state, 'تهران')
  assert.equal(api.writes.at(-1).body.city, 'تهران')
  assert.equal(api.writes.at(-1).body.is_primary_address, 1)
  assert.ok(!('address_line2' in api.writes.at(-1).body))
  await dialog.getByRole('button', { name: 'ویرایش نشانی خیابان نمونه' }).click()
  await selectIranCity(page, editor, 'البرز', 'کرج')
  await editor.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await dialog.getByText('ایران، البرز، کرج', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).method, 'PUT')

  await dialog.getByRole('button', { name: 'افزودن نشانی', exact: true }).click()
  await selectIranCity(page, editor, 'قم', 'قم')
  await editor.getByRole('textbox', { name: /^نشانی/ }).fill('نشانی دوم')
  api.failNextWrite(503)
  await editor.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await editor.getByText(/نتیجهٔ ثبت نامشخص است/).waitFor()
  assert.ok(await editor.getByRole('button', { name: 'ذخیرهٔ نشانی' }).isDisabled())
  assert.equal(await editor.getByRole('textbox', { name: /^نشانی/ }).inputValue(), 'نشانی دوم')
  assert.equal(api.writes.at(-1).doctype, 'Address')
  const backToList = dialog.getByRole('link', { name: `فهرست ${plural}` })
  page.once('dialog', prompt => prompt.dismiss())
  await editor.getByRole('button', { name: 'انصراف', exact: true }).click()
  assert.equal(await editor.getByRole('textbox', { name: /^نشانی/ }).inputValue(), 'نشانی دوم')
  page.once('dialog', prompt => prompt.accept())
  await editor.getByRole('button', { name: 'انصراف', exact: true }).click()
  await editor.waitFor({ state: 'hidden' })
  await backToList.click()
  await dialog.waitFor({ state: 'hidden' })
  const search = page.getByRole('searchbox', { name: `جستجوی ${singular}` })
  await search.fill('۰۰۱۲۳۴۵۶۷۸۱')
  await page.getByText('مشتری ویرایش‌شده', { exact: true }).filter({ visible: true }).waitFor()
  assert.equal(page.url(), BASE + ROUTE)
  assert.equal(await page.getByText('۰۰۱۲۳۴۵۶۷۸۱', { exact: true }).count(), 0)

  await page.getByRole('button', { name: 'مشتری جدید', exact: true }).click()
  dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: /نام و نام خانوادگی/ }).fill('ثبت سریع نمونه')
  await dialog.getByRole('button', { name: 'ثبت مشتری', exact: true }).click()
  dialog = page.getByTestId(recordName + '-record-page')
  await dialog.getByRole('heading', { name: 'ثبت سریع نمونه', exact: true }).waitFor()
  assert.deepEqual(api.writes.at(-1).body, { customer_name: 'ثبت سریع نمونه', customer_type: 'Individual', disabled: 0 })
}

async function verifySupplierWrites(page, api) {
  await page.getByRole('button', { name: 'تأمین‌کننده جدید', exact: true }).click()
  const form = page.getByRole('dialog')
  await form.getByRole('button', { name: 'ثبت تأمین‌کننده', exact: true }).click()
  await form.getByText('نام تأمین‌کننده را وارد کنید.', { exact: true }).waitFor()
  assert.equal(api.writes.length, 0)
  await form.getByRole('textbox', { name: /نام و نام خانوادگی/ }).fill('تأمین‌کننده آزمایشی')
  await form.getByRole('button', { name: 'ثبت تأمین‌کننده', exact: true }).click()
  const record = page.getByTestId('supplier-record-page')
  await record.getByRole('heading', { name: 'تأمین‌کننده آزمایشی', exact: true }).waitFor()
  assert.deepEqual(api.writes[0].body, { supplier_name: 'تأمین‌کننده آزمایشی', supplier_type: 'Individual', disabled: 0 })
  await record.getByRole('button', { name: 'ویرایش تأمین‌کننده' }).click()
  await form.getByRole('combobox', { name: 'نوع تأمین‌کننده' }).click()
  await page.getByRole('option', { name: 'حقوقی', exact: true }).click()
  await form.getByRole('textbox', { name: /نام شرکت یا شخص حقوقی/ }).fill('شرکت تأمین‌کننده آزمایشی')
  await form.getByRole('textbox', { name: 'شماره اقتصادی' }).fill('۰۰۱۲۳')
  await form.getByRole('combobox', { name: 'گروه تأمین‌کننده' }).click()
  await page.getByRole('option', { name: 'تجاری', exact: true }).click()
  await form.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click()
  await record.getByText('تغییرات تأمین‌کننده ذخیره شد.').waitFor()
  await record.getByRole('heading', { name: 'شرکت تأمین‌کننده آزمایشی', exact: true }).waitFor()
  assert.equal(api.writes.at(-1).method, 'PUT')
  assert.equal(api.writes.at(-1).body.supplier_type, 'Company')
  assert.equal(api.writes.at(-1).body.tax_id, '00123')
  await record.getByRole('button', { name: 'افزودن اطلاعات تماس' }).click()
  await form.getByRole('textbox', { name: 'نام', exact: true }).fill('رابط آزمایشی')
  await form.getByRole('textbox', { name: 'موبایل ایران' }).fill('۰۹۱۲۳۴۵۶۷۸۹')
  await form.getByRole('button', { name: 'ذخیرهٔ تماس' }).click()
  await record.getByText('رابط آزمایشی', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).body.links[0].link_doctype, 'Supplier')
  await record.getByRole('button', { name: 'افزودن نشانی' }).click()
  await selectIranCity(page, form, 'تهران')
  await form.getByRole('textbox', { name: /^نشانی/ }).fill('خیابان تأمین‌کننده آزمایشی')
  await form.getByRole('button', { name: 'ذخیرهٔ نشانی' }).click()
  await record.getByText('خیابان تأمین‌کننده آزمایشی', { exact: true }).waitFor()
  assert.equal(api.writes.at(-1).body.links[0].link_doctype, 'Supplier')
  await record.getByRole('link', { name: 'فهرست تأمین‌کنندگان' }).click()
  const search = page.getByRole('searchbox', { name: 'جستجوی تأمین‌کننده' })
  await search.fill('شرکت تأمین‌کننده آزمایشی')
  await page.getByText('شرکت تأمین‌کننده آزمایشی', { exact: true }).filter({ visible: true }).waitFor()
}

async function verifyReadStates(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  try {
    const api = await mockApi(context, { listFailure: 403, extra: 22, readOnly: true })
    const page = await context.newPage()
    await page.goto(BASE + ROUTE)
    await page.getByText('دسترسی شما به این بخش مجاز نیست.', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: `${singular} جدید` }).count(), 0)
    await page.getByRole('button', { name: 'تلاش دوباره', exact: true }).click()
    await openExisting(page)
    assert.equal(await page.getByRole('button', { name: `ویرایش ${singular}` }).count(), 0)
    await page.getByRole('button', { name: `عملیات ${singular}` }).click()
    assert.equal(await page.getByRole('menuitem', { name: `ویرایش ${singular}` }).count(), 0)
    assert.equal(await page.getByRole('menuitem', { name: `حذف ${singular}` }).count(), 0)
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: `فهرست ${plural}` }).click()
    await page.getByTestId(recordName + '-record-page').waitFor({ state: 'hidden' })
    assert.equal(await page.getByRole('button', { name: new RegExp(`^حذف ${singular}`) }).count(), 0)
    assert.equal(await page.getByRole('link', { name: new RegExp(`^ویرایش ${singular}`) }).count(), 0)
    await page.getByRole('button', { name: 'صفحهٔ بعد', exact: true }).click()
    await page.getByText('ردیف ۲۱ تا ۲۷', { exact: true }).waitFor()
    const search = page.getByRole('searchbox', { name: `جستجوی ${singular}` })
    await search.fill('موردی پیدا نمی‌شود')
    await page.getByText(`${singular} مطابق جستجو پیدا نشد.`, { exact: true }).waitFor()
    await page.getByRole('button', { name: 'پاک‌کردن فیلترها', exact: true }).click()
    await page.getByRole('combobox', { name: 'وضعیت', exact: true }).click()
    await page.getByRole('option', { name: 'غیرفعال', exact: true }).click()
    await page.getByRole('link', { name: 'کیان احمدی نمونه', exact: true }).waitFor()
    assert.ok(api.queries.some(query => query.start === 20))
    assert.ok(api.queries.some(query => query.orFilters.length === 2))
    assert.ok(api.queries.some(query => query.filters.some(filter => filter[0] === 'disabled' && filter[2] === 1)))
    assert.deepEqual(api.unexpected, [])
  } finally {
    await context.close()
  }
}

async function verifyVisuals(browser) {
  await mkdir(OUT, { recursive: true })
  for (const [width, height] of widths) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height }, locale: 'fa-IR', reducedMotion: 'reduce', hasTouch: width < 768 })
      const page = await context.newPage()
      const errors = observeErrors(page)
      try {
        const api = await mockApi(context)
        page.setDefaultTimeout(7500)
        await page.addInitScript(value => localStorage.setItem('farzam-playground-theme', value), theme)
        await page.goto(BASE + '/app')
        await page.locator(`html.${theme}`).waitFor({ state: 'attached' })
        const sidebar = page.locator('#farzam-app-shell-sidebar-navigation')
        const sidebarToggle = page.getByTestId('shell-collapse-btn')
        const checkSidebar = async collapsed => {
          await page.waitForFunction(value => {
            const rail = document.getElementById('farzam-app-shell-sidebar-navigation')
            const toggle = document.querySelector('[data-testid="shell-collapse-btn"]')
            return rail?.dataset.collapsed === String(value)
              && toggle?.getAttribute('aria-expanded') === String(!value)
              && Math.abs(rail.getBoundingClientRect().width - (value ? 68 : 248)) < 1
          }, collapsed)
        }
        if (width >= 1024) {
          await sidebarToggle.press('Enter')
          await checkSidebar(true)
        }
        const navLink = page.getByRole('link', { name: plural, exact: true }).filter({ visible: true }).first()
        if (width < 1024) {
          try {
            await navLink.waitFor({ state: 'visible', timeout: 1500 })
          } catch {
            await page.getByTestId('mobile-nav-menu').click()
            await navLink.waitFor()
          }
        }
        if (width >= 1024) await sidebar.getByRole('link', { name: plural, exact: true }).click()
        else await navLink.click()
        await page.waitForURL(BASE + ROUTE)
        await page.evaluate(() => document.fonts.ready)
        await page.getByText(customerName, { exact: true }).filter({ visible: true }).waitFor()
        if (width >= 1024) {
          await checkSidebar(true)
          await page.reload()
          await checkSidebar(true)
          await page.getByText(customerName, { exact: true }).filter({ visible: true }).waitFor()
          await page.evaluate(() => document.fonts.ready)
          await shot(page, 'sidebar-collapsed', width, theme)
        }
        assert.ok(await page.evaluate(() => Array.from(document.fonts).some(font => font.family.includes('Peyda') && font.status === 'loaded')))
        const list = page.getByTestId(moduleName + '-page')
        await fits(page, width, list)
        const recordsId = suppliers ? 'supplier' : 'customer'
        const defaultView = width < 768 ? 'card' : 'table'
        const otherView = defaultView === 'table' ? 'card' : 'table'
        const containerId = view => view === 'table' ? 'table' : 'cards'
        await page.getByTestId(`${recordsId}-records-${containerId(defaultView)}`).waitFor()
        assert.equal(await page.getByTestId(`${recordsId}-records-${containerId(otherView)}`).count(), 0)
        assert.equal(await page.getByTestId(`view-${defaultView}`).getAttribute('aria-pressed'), 'true')
        if (width < 1024) {
          await page.getByTestId('list-filter-trigger').click()
          const drawer = page.getByRole('dialog', { name: 'فیلتر داده‌ها' })
          for (const [label, option] of [[`نوع ${singular}`, 'حقوقی'], ['وضعیت', 'غیرفعال']]) {
            const filter = drawer.getByRole('combobox', { name: label, exact: true })
            await filter.click()
            await page.getByRole('option', { name: option, exact: true }).click()
            const value = filter.getByText(option, { exact: true }).filter({ visible: true }).first()
            assert.ok(await value.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `Filter text clipped on mobile: ${label}`)
            await filter.click()
            await page.getByRole('option', { name: 'همه', exact: true }).click()
          }
          await page.getByText(customerName, { exact: true }).filter({ visible: true }).waitFor()
          await drawer.getByRole('button', { name: 'دیدن نتایج', exact: true }).click()
        }
        await shot(page, moduleName, width, theme)
        await page.getByTestId(`view-${otherView}`).click()
        await page.getByTestId(`${recordsId}-records-${containerId(otherView)}`).waitFor()
        await fits(page, width, list)
        await shot(page, `${moduleName}-${otherView}`, width, theme)
        await page.getByTestId(`view-${defaultView}`).click()
        await page.getByTestId(`${recordsId}-records-${containerId(defaultView)}`).waitFor()

        const dialog = await openExisting(page)
        if (width >= 1024) {
          await checkSidebar(true)
          await sidebarToggle.click()
          await checkSidebar(false)
        }
        await fits(page, width, dialog)
        await shot(page, recordName + '-detail', width, theme)
        await dialog.getByRole('button', { name: `ویرایش ${singular}`, exact: true }).click()
        const editDialog = page.getByRole('dialog')
        const input = editDialog.getByRole('textbox', { name: /نام شرکت یا شخص حقوقی/ })
        const originalName = await input.inputValue()
        await input.fill('')
        await assertInvalidFocus(page, editDialog, 'ذخیرهٔ تغییرات', 'customer_name', 'نام ' + singular + ' را وارد کنید.')
        await input.fill(originalName)
        await editDialog.getByText('نام ' + singular + ' را وارد کنید.', { exact: true }).waitFor({ state: 'hidden' })
        await fits(page, width, editDialog)
        await shot(page, recordName + '-form', width, theme)
        await editDialog.getByRole('button', { name: 'انصراف', exact: true }).click()
        await editDialog.waitFor({ state: 'hidden' })
        if (!sidebarOnly) {
          await dialog.getByRole('button', { name: 'افزودن نشانی', exact: true }).click()
          await assertInvalidFocus(page, editDialog, 'ذخیرهٔ نشانی', 'state', 'استان را انتخاب کنید.')
          await fits(page, width, editDialog)
          await shot(page, recordName + '-address-form', width, theme)
          await editDialog.getByRole('button', { name: 'انصراف', exact: true }).click()
          await editDialog.waitFor({ state: 'hidden' })
        }
        await dialog.getByRole('link', { name: `فهرست ${plural}` }).click()
        await dialog.waitFor({ state: 'hidden' })
        if (width === 390 && theme === 'dark') await (suppliers ? verifySupplierWrites(page, api) : verifyWrites(page, api))
        assert.deepEqual(api.unexpected, [])
        assert.deepEqual(errors, [])
        console.log(`PASS ${moduleName} browser ${width}px ${theme}`)
      } catch (error) {
        console.error(`FAIL ${moduleName} browser ${width}px ${theme}`, errors.length)
        throw error
      } finally {
        await context.close()
      }
    }
  }
  await verifyReadStates(browser)
  console.log(`PASS ${moduleName} API error, validation, permissions, search and pagination. Screenshots: ${OUT}`)
}

async function ux04Context(browser, width, options = {}, theme = 'light') {
  const context = await browser.newContext({
    viewport: { width, height: width < 768 ? 844 : 900 }, locale: 'fa-IR', reducedMotion: 'reduce', hasTouch: width < 768
  })
  const api = await mockApi(context, options)
  const page = await context.newPage()
  const errors = observeErrors(page)
  page.setDefaultTimeout(7500)
  await page.addInitScript(value => localStorage.setItem('farzam-playground-theme', value), theme)
  return { context, api, page, errors }
}

async function verifyUx04(browser) {
  const { context, api, page, errors } = await ux04Context(browser, 1440, { deleteBlocked: ['CUST-SAMPLE-01'] })
  try {
    await page.goto(BASE + ROUTE)
    const table = page.getByTestId('customer-records-table')
    await table.waitFor()
    assert.equal(await page.getByTestId('customer-records-cards').count(), 0)
    assert.equal(await page.getByTestId('view-table').getAttribute('aria-pressed'), 'true')

    const row = table.getByRole('row').filter({ hasText: customerName })
    const viewLink = row.getByRole('link', { name: `مشاهده مشتری ${customerName}`, exact: true })
    const editLink = row.getByRole('link', { name: `ویرایش مشتری ${customerName}`, exact: true })
    const deleteButton = row.getByRole('button', { name: `حذف مشتری ${customerName}`, exact: true })
    await viewLink.waitFor()
    await editLink.waitFor()
    await deleteButton.waitFor()
    assert.ok((await viewLink.getAttribute('href')).endsWith('/app/customers/CUST-SAMPLE-01'))
    assert.ok((await editLink.getAttribute('href')).includes('edit=1'))
    for (const action of [viewLink, editLink, deleteButton]) {
      const box = await action.boundingBox()
      assert.ok(box && box.width >= 44 && box.height >= 44, `Quick action target below 44px: ${JSON.stringify(box)}`)
    }
    await page.getByTestId('view-card').hover()
    const viewTooltip = page.getByRole('tooltip', { name: 'نمایش کارتی', exact: true })
    await viewTooltip.waitFor()
    await page.getByRole('heading', { name: 'مدیریت مشتریان', exact: true }).hover()
    await viewTooltip.waitFor({ state: 'hidden' })
    await deleteButton.hover()
    await page.getByRole('tooltip', { name: `حذف مشتری ${customerName}`, exact: true }).waitFor()

    const search = page.getByRole('searchbox', { name: 'جستجوی مشتری' })
    const searchQuery = field => api.queries
      .filter(query => query.doctype === 'Customer' && query.orFilters.some(filter => filter[0] === field && filter[1] === '='))
      .at(-1)
    await search.fill('۰۰۱۲۳۴۵۶۷۸۱')
    await table.getByRole('link', { name: 'آوا رضایی نمونه', exact: true }).waitFor({ state: 'hidden' })
    await table.getByRole('link', { name: customerName, exact: true }).waitFor()
    assert.ok(searchQuery('custom_ir_company_national_id')?.orFilters.some(filter => filter[2] === '00123456781'))
    await search.fill('۰۱۲۳۴۵۶۷۸۹')
    await table.getByRole('link', { name: customerName, exact: true }).waitFor({ state: 'hidden' })
    await table.getByRole('link', { name: 'آوا رضایی نمونه', exact: true }).waitFor()
    assert.ok(searchQuery('custom_ir_personal_national_id')?.orFilters.some(filter => filter[2] === '0123456789'))
    await search.fill('۰۱۲۳۴۵۶۷۸۹۰۰۰۰')
    await page.waitForResponse(res => res.url().includes('/api/method/frappe.client.get_list') && res.request().postData()?.includes('01234567890000'))
    await table.getByRole('link', { name: 'آوا رضایی نمونه', exact: true }).waitFor()
    assert.ok(searchQuery('tax_id')?.orFilters.some(filter => filter[2] === '01234567890000'))
    await search.fill('CUST-SAMPLE-05')
    await table.getByRole('link', { name: 'آوا رضایی نمونه', exact: true }).waitFor({ state: 'hidden' })
    await table.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).waitFor()

    await search.fill('نمونه')
    await table.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).waitFor()
    const typeSelect = page.getByRole('combobox', { name: 'نوع مشتری' })
    await typeSelect.click()
    await page.getByRole('option', { name: 'حقوقی', exact: true }).click()
    await page.waitForResponse(res => res.url().includes('/api/method/frappe.client.get_list') && res.request().postData()?.includes('"Company"'))
    await table.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).waitFor()
    assert.equal(await table.getByRole('link', { name: 'آوا رضایی نمونه', exact: true }).count(), 0)
    await page.getByTestId('view-card').click()
    const cards = page.getByTestId('customer-records-cards')
    await cards.waitFor()
    assert.equal(await cards.getByRole('listitem').count(), 2)
    assert.equal(await search.inputValue(), 'نمونه')
    assert.ok((await typeSelect.textContent()).includes('حقوقی'))
    assert.ok(api.queries.at(-1).filters.some(filter => filter[0] === 'customer_type' && filter[2] === 'Company'))
    await page.getByTestId('view-table').click()
    await table.waitFor()
    assert.equal(await search.inputValue(), 'نمونه')
    assert.equal(await table.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).count(), 1)
    await search.fill('')
    await typeSelect.click()
    await page.getByRole('option', { name: 'همه', exact: true }).click()
    await table.getByRole('link', { name: customerName, exact: true }).waitFor()

    await row.getByRole('link', { name: `ویرایش مشتری ${customerName}`, exact: true }).click()
    await page.waitForURL(BASE + '/app/customers/CUST-SAMPLE-01?edit=1')
    const record = page.getByTestId('customer-record-page')
    const nameInput = page.getByRole('dialog').getByRole('textbox', { name: /نام شرکت یا شخص حقوقی/ })
    await nameInput.waitFor()
    assert.equal(await nameInput.inputValue(), customerName)
    await page.getByRole('dialog').getByRole('button', { name: 'انصراف', exact: true }).click()
    await record.getByRole('heading', { name: customerName, exact: true }).waitFor()
    assert.ok(await record.getByText('حقوقی', { exact: true }).first().isVisible())
    await record.getByText('فعال', { exact: true }).waitFor()
    await record.getByText('۰۰۱۲۳۴۵۶۷۸۱', { exact: true }).waitFor()
    await record.getByText('۰۰۱۲', { exact: true }).waitFor()
    await record.getByText('شمارهٔ ثبت شرکت', { exact: true }).waitFor()
    await record.getByText('اطلاعات هویتی و ثبتی', { exact: true }).waitFor()
    await record.getByText('توضیحی ثبت نشده است.', { exact: true }).waitFor()
    assert.equal(await record.getByText('کد ملی', { exact: true }).count(), 0)

    await page.goto(BASE + '/app/customers/CUST-SAMPLE-02')
    await record.getByRole('button', { name: 'عملیات مشتری' }).waitFor()
    await record.getByRole('heading', { name: 'آوا رضایی نمونه', exact: true }).waitFor()
    assert.ok(await record.getByText('حقیقی', { exact: true }).first().isVisible())
    await record.getByText('کد ملی', { exact: true }).waitFor()
    await record.getByText('۰۱۲۳۴۵۶۷۸۹', { exact: true }).waitFor()
    assert.equal(await record.getByText('شناسهٔ ملی', { exact: true }).count(), 0)
    assert.equal(await record.getByText('شمارهٔ ثبت شرکت', { exact: true }).count(), 0)

    await page.goto(BASE + '/app/customers/CUST-SAMPLE-03')
    await record.getByRole('button', { name: 'عملیات مشتری' }).waitFor()
    assert.ok(await record.getByText('مشارکت', { exact: true }).first().isVisible())
    await record.getByRole('button', { name: 'ویرایش مشتری', exact: true }).click()
    const typeCombo = page.getByRole('dialog').getByRole('combobox', { name: 'نوع مشتری' })
    await typeCombo.waitFor()
    assert.ok((await typeCombo.textContent()).includes('مشارکت'))
    await page.getByRole('dialog').getByRole('button', { name: 'انصراف', exact: true }).click()

    await page.goto(BASE + ROUTE)
    await table.waitFor()
    const targetRow = () => table.getByRole('row').filter({ hasText: customerName })
    const deleteBtn = targetRow().getByRole('button', { name: `حذف مشتری ${customerName}`, exact: true })
    await deleteBtn.click()
    let dialog = page.getByRole('dialog')
    await dialog.getByRole('heading', { name: 'حذف مشتری', exact: true }).waitFor()
    assert.ok((await dialog.textContent()).includes(customerName))
    await dialog.getByRole('button', { name: 'انصراف', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await targetRow().count(), 1)
    assert.equal(api.writes.filter(write => write.method === 'DELETE').length, 0)
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), `حذف مشتری ${customerName}`)

    await deleteBtn.click()
    dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'حذف مشتری', exact: true }).click()
    await dialog.getByText('خطا در حذف مشتری', { exact: true }).waitFor()
    await dialog.getByText(/دارای اسناد یا اطلاعات مرتبط در ERPNext است/).waitFor()
    assert.equal(api.writes.filter(write => write.method === 'DELETE').length, 0)
    await dialog.getByRole('button', { name: 'انصراف', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
    await targetRow().waitFor()

    const otherRow = table.getByRole('row').filter({ hasText: 'شرکت نارون نمونه' })
    await otherRow.getByRole('button', { name: 'حذف مشتری شرکت نارون نمونه', exact: true }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'حذف مشتری', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.getByText('مشتری «شرکت نارون نمونه» حذف شد.', { exact: true }).waitFor()
    await table.getByRole('link', { name: customerName, exact: true }).waitFor()
    assert.equal(await table.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).count(), 0)
    assert.deepEqual(api.writes.filter(write => write.method === 'DELETE').map(write => write.name), ['CUST-SAMPLE-05'])

    await page.goto(BASE + '/app/customers/CUST-SAMPLE-04')
    await record.getByRole('button', { name: 'عملیات مشتری' }).waitFor()
    await record.getByRole('button', { name: 'عملیات مشتری' }).click()
    await page.getByRole('menuitem', { name: 'حذف مشتری', exact: true }).click()
    dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'حذف مشتری', exact: true }).click()
    await page.waitForURL(BASE + ROUTE)
    await table.getByRole('link', { name: customerName, exact: true }).waitFor()
    assert.equal(await table.getByRole('link', { name: 'کیان احمدی نمونه', exact: true }).count(), 0)
    assert.ok(api.writes.some(write => write.method === 'DELETE' && write.name === 'CUST-SAMPLE-04'))
    assert.deepEqual(errors, [])
    console.log('PASS customers UX.04 search, quick actions, view toggle, record display and delete flows')
  } finally {
    await context.close()
  }

  const permissions = await ux04Context(browser, 1440, { noDelete: true })
  try {
    const { page, errors } = permissions
    await page.goto(BASE + ROUTE)
    const table = page.getByTestId('customer-records-table')
    await table.waitFor()
    assert.equal(await table.getByRole('button', { name: /^حذف مشتری/ }).count(), 0)
    assert.ok(await table.getByRole('link', { name: /^ویرایش مشتری/ }).count() > 0)
    await page.goto(BASE + '/app/customers/CUST-SAMPLE-01')
    const record = page.getByTestId('customer-record-page')
    await record.getByRole('button', { name: 'عملیات مشتری' }).waitFor()
    assert.equal(await record.getByRole('button', { name: 'ویرایش مشتری', exact: true }).count(), 1)
    await record.getByRole('button', { name: 'عملیات مشتری' }).click()
    await page.getByRole('menuitem', { name: 'ویرایش مشتری', exact: true }).waitFor()
    assert.equal(await page.getByRole('menuitem', { name: 'حذف مشتری', exact: true }).count(), 0)
    await page.keyboard.press('Escape')
    assert.deepEqual(errors, [])
    console.log('PASS customers UX.04 delete action respects server permission')
  } finally {
    await permissions.context.close()
  }

  const mobile = await ux04Context(browser, 390)
  try {
    const { page, api, errors } = mobile
    await page.goto(BASE + ROUTE)
    const cards = page.getByTestId('customer-records-cards')
    await cards.waitFor()
    assert.equal(await page.getByTestId('customer-records-table').count(), 0)
    assert.equal(await page.getByTestId('view-card').getAttribute('aria-pressed'), 'true')
    const search = page.getByRole('searchbox', { name: 'جستجوی مشتری' })
    await search.fill('نمونه')
    await cards.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).waitFor()
    await page.getByTestId('list-filter-trigger').click()
    const drawer = page.getByRole('dialog', { name: 'فیلتر داده‌ها' })
    await drawer.getByRole('combobox', { name: 'نوع مشتری', exact: true }).click()
    await page.getByRole('option', { name: 'حقوقی', exact: true }).click()
    await drawer.getByRole('button', { name: 'دیدن نتایج', exact: true }).click()
    await drawer.waitFor({ state: 'hidden' })
    await cards.getByRole('link', { name: 'شرکت نارون نمونه', exact: true }).waitFor()
    assert.equal(await cards.getByRole('listitem').count(), 2)
    await page.getByTestId('view-table').click()
    const table = page.getByTestId('customer-records-table')
    await table.waitFor()
    assert.equal(await search.inputValue(), 'نمونه')
    assert.ok(api.queries.at(-1).filters.some(filter => filter[0] === 'customer_type' && filter[2] === 'Company'))
    assert.equal(await table.getByRole('link', { name: 'آوا رضایی نمونه', exact: true }).count(), 0)
    await fits(page, 390, page.getByTestId('customers-page'))
    await page.getByTestId('view-card').click()
    await cards.waitFor()
    assert.equal(await search.inputValue(), 'نمونه')
    assert.deepEqual(errors, [])
    console.log('PASS customers UX.04 mobile default cards and filter preservation across view toggle')
  } finally {
    await mobile.context.close()
  }
}

async function verifyUx04Shots(browser) {
  await mkdir(OUT, { recursive: true })
  for (const [width, height] of widths) {
    for (const theme of ['light', 'dark']) {
      const { context, page, errors } = await ux04Context(browser, width, { deleteBlocked: ['CUST-SAMPLE-01'] }, theme)
      try {
        await page.goto(BASE + '/app/customers/CUST-SAMPLE-02')
        const record = page.getByTestId('customer-record-page')
        await record.getByRole('button', { name: 'عملیات مشتری' }).waitFor()
        await record.getByRole('heading', { name: 'آوا رضایی نمونه', exact: true }).waitFor()
        await fits(page, width, record)
        await shot(page, 'customer-record-individual', width, theme)

        await page.goto(BASE + '/app/customers/CUST-SAMPLE-01?edit=1')
        const editor = page.getByRole('dialog')
        await editor.getByRole('textbox', { name: /نام شرکت یا شخص حقوقی/ }).waitFor()
        await fits(page, width, editor)
        await shot(page, 'customer-edit', width, theme)

        await page.goto(BASE + ROUTE)
        const table = page.getByTestId('customer-records-table')
        const cards = page.getByTestId('customer-records-cards')
        await (width < 768 ? cards : table).waitFor()
        const list = page.getByTestId('customers-page')
        const deleteBtn = page.getByRole('button', { name: `حذف مشتری ${customerName}`, exact: true })
        await deleteBtn.click()
        const dialog = page.getByRole('dialog')
        await dialog.getByRole('button', { name: 'حذف مشتری', exact: true }).click()
        await dialog.getByText(/دارای اسناد یا اطلاعات مرتبط در ERPNext است/).waitFor()
        await fits(page, width, list)
        await shot(page, 'customer-delete-blocked', width, theme)
        await dialog.getByRole('button', { name: 'انصراف', exact: true }).click()
        await dialog.waitFor({ state: 'hidden' })

        await page.goto(BASE + '/')
        await page.getByRole('button', { name: /کامپوننت/ }).filter({ visible: true }).first().click()
        const patterns = page.getByTestId('record-patterns')
        await patterns.waitFor()
        await patterns.getByRole('button', { name: 'نمایش کارتی' }).click()
        await patterns.getByText('نوع نمایش: کارتی', { exact: true }).waitFor()
        await patterns.getByRole('button', { name: 'حذف نمونه', exact: true }).click()
        const confirm = page.getByRole('dialog')
        await confirm.getByRole('button', { name: 'حذف نمونه', exact: true }).click()
        await patterns.getByTestId('record-pattern-readout').getByText('نمونهٔ تأیید حذف پذیرفته شد.', { exact: true }).waitFor()
        await fits(page, width, patterns)
        await shot(page, 'record-patterns', width, theme)
        assert.deepEqual(errors, [])
        console.log(`PASS customers UX.04 screenshots ${width}px ${theme}`)
      } finally {
        await context.close()
      }
    }
  }
}

async function verifyLiveRead(browser) {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const password = Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '')
  assert.ok(password.length, 'BLOCKED existing local credentials required on stdin')
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  try {
    const login = await context.request.post(BASE + '/api/method/login', { form: { usr: 'Administrator', pwd: password } })
    assert.equal(login.status(), 200, 'Local test session could not be opened')
    const permitted = new Set([
      '/api/method/frappe.auth.get_logged_user',
      '/api/method/frappe.client.has_permission',
      '/__frappe/app', '/__frappe/me'
    ])
    await context.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin === BASE && url.pathname === '/api/method/frappe.client.get_list' &&
        request.method() === 'POST' && !url.search) return route.continue()
      if (url.origin !== BASE || request.method() !== 'GET') return route.abort()
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/__frappe/')) {
        if (!permitted.has(url.pathname) && !/^\/api\/resource\/(Customer|Supplier|Contact|Address)(\/|$)/.test(url.pathname)) {
          return route.abort()
        }
      }
      return route.continue()
    })
    const page = await context.newPage()
    const errors = observeErrors(page)
    const listResponse = page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === '/api/resource/' + doctypeName && response.status() === 200
    })
    await page.goto(BASE + ROUTE)
    const payload = await (await listResponse).json()
    assert.ok(Array.isArray(payload.data) && payload.data.length > 0, 'No accessible customers on the installed site')
    const first = page.getByRole('table').getByRole('link').first()
    const related = ['Contact', 'Address'].map(doctype => page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === `/api/resource/${doctype}`
    }))
    await first.click()
    await page.getByRole('button', { name: `عملیات ${singular}` }).waitFor()
    for (const response of await Promise.all(related)) assert.equal(response.status(), 200, 'Related resource read failed')
    await page.getByRole('link', { name: `فهرست ${plural}` }).click()
    const searchResponse = page.waitForResponse(response => suppliers
      ? response.url().startsWith(BASE + '/api/resource/Supplier?') && new URL(response.url()).searchParams.has('or_filters')
      : response.url() === BASE + '/api/method/frappe.client.get_list')
    await page.getByRole('searchbox', { name: `جستجوی ${singular}` }).fill('۰۰۰۰۰۰۰۰۰۰۰')
    const search = await searchResponse
    assert.equal(search.status(), 200, 'Standard search RPC failed')
    const result = await search.json()
    assert.ok(Array.isArray(suppliers ? result.data : result.message))
    assert.deepEqual(errors, [])
    console.log(`PASS live browser: ${payload.data.length} ${doctypeName} rows, related resources and search`)
  } finally {
    await context.request.get(BASE + '/api/method/logout').catch(() => {})
    await context.close()
  }
}

const browser = await playwright().chromium.launch({ headless: true })
try {
  if (process.argv.includes('--live-read')) {
    try {
      await verifyLiveRead(browser)
    } catch (error) {
      console.error('FAIL live customer read:', error.operator ? error.message : error.name)
      process.exitCode = 1
    }
  } else {
    if (!ux04Only) await verifyVisuals(browser)
    if (!suppliers && !sidebarOnly) {
      await verifyUx04(browser)
      await verifyUx04Shots(browser)
    }
  }
} finally {
  await browser.close()
}
