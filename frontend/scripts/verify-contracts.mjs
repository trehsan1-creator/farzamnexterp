import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = new URL(process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173').origin
const out = process.env.FARZAM_CONTRACT_SHOTS || join(tmpdir(), 'farzam-contracts')
const customer = { name: 'TEST-CUSTOMER', customer_name: 'مشتری آزمایشی' }
const supplier = { name: 'TEST-SUPPLIER', supplier_name: 'تأمین‌کننده آزمایشی' }
const invoice = { name: 'TEST-INV-01', customer: customer.name, currency: 'IRR', grand_total: 25000000, docstatus: 1 }
const activeName = 'CON-TEST-00001'
const draftName = 'CON-TEST-00002'
const activeTitle = 'قرارداد پشتیبانی آزمایشی'
const draftTitle = 'قرارداد نصب آزمایشی'
const privateFile = {
  name: 'FILE-TEST-1', file_name: 'قرارداد پشتیبانی.pdf', file_url: '/private/files/contract-test.pdf', is_private: 1,
  attached_to_doctype: 'Contract', attached_to_name: activeName
}
const now = new Date()
const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran', dateStyle: 'short' }).format(now)
const due = new Date(Date.parse(iso) + 10 * 86_400_000).toISOString().slice(0, 10)
const jalali = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
const digit = value => String(value).replace(/[0-9]/g, number => '۰۱۲۳۴۵۶۷۸۹'[number])

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* use the existing browser tooling */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

function matches(row, [field, operator, value]) {
  if (operator === 'like') return String(row[field] ?? '').includes(value.slice(1, -1))
  if (operator === '!=') return row[field] !== value
  if (operator === '<') return row[field] < value
  if (operator === '<=') return row[field] <= value
  if (operator === '>=') return row[field] >= value
  return row[field] === value
}

async function mock(context, readOnly = false) {
  const unexpected = []
  const writes = []
  const fixtures = {
    Customer: [customer], Supplier: [supplier], 'Contract Template': [], File: [{ ...privateFile }],
    'Sales Invoice': [invoice], 'Purchase Invoice': [],
    Contract: [
      { name: activeName, docstatus: 1, status: 'Active', is_signed: 1, modified: '2026-12-25 10:00:00',
        start_date: iso, end_date: due, party_type: 'Customer', party_name: customer.name,
        party_full_name: customer.customer_name, document_type: 'Sales Invoice', document_name: invoice.name,
        contract_terms: `<div><p>${activeTitle}</p><p>پشتیبانی و نگهداری تجهیزات شرکت</p></div>` },
      { name: draftName, docstatus: 0, status: 'Unsigned', is_signed: 0, modified: '2026-12-25 10:00:00',
        start_date: iso, party_type: 'Supplier', party_name: supplier.name, party_full_name: supplier.supplier_name,
        contract_terms: draftTitle }
    ]
  }
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    const reply = message => route.fulfill({ json: { message } })
    const data = result => route.fulfill({ json: { data: result } })
    const denied = () => route.fulfill({ status: 403, json: { exc_type: 'PermissionError' } })
    if (url.origin !== base) {
      unexpected.push(url.href)
      return route.abort()
    }
    if (path === '/__frappe/app') return route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token = "contracts-test";</script>' })
    if (path.startsWith('/private/files/')) return route.fulfill({ status: 200, body: 'Synthetic private attachment' })
    if (!path.startsWith('/api/')) return route.continue()
    if (path.endsWith('.get_logged_user')) return reply('contracts@example.invalid')
    if (path.endsWith('.ping')) return reply('pong')
    if (path.endsWith('.has_permission')) {
      const { searchParams } = url
      return reply({ has_permission: searchParams.get('doctype') === 'Contract' && searchParams.has('docname')
        && (!readOnly || searchParams.get('perm_type') === 'read') })
    }
    if (path.endsWith('.get_list') || path.endsWith('.get_count')) {
      const { doctype, filters = [], or_filters: query = [], limit_start = 0, limit_page_length = 20 } = request.postDataJSON()
      if (Object.hasOwn(fixtures, doctype)) {
        const found = fixtures[doctype].filter(row => filters.every(filter => matches(row, filter))
          && (!query.length || query.some(filter => matches(row, filter))))
        return reply(path.endsWith('.get_count') ? found.length : found.slice(limit_start, limit_start + limit_page_length))
      }
    }
    if (path === '/api/method/upload_file') {
      if (readOnly) return denied()
      const body = request.postData()
      assert.equal(request.headers()['x-frappe-csrf-token'], 'contracts-test')
      assert.match(body, /name="is_private"\r\n\r\n1\r\n/)
      assert.match(body, /name="doctype"\r\n\r\nContract\r\n/)
      const docname = /name="docname"\r\n\r\n([^\r\n]+)/.exec(body)?.[1]
      assert.ok(fixtures.Contract.some(row => row.name === docname))
      writes.push({ method: 'UPLOAD', docname })
      const file = { ...privateFile, name: 'FILE-TEST-2', file_name: 'پیوست آزمایشی.pdf', attached_to_name: docname }
      fixtures.File.push(file)
      return reply(file)
    }
    const resource = /^\/api\/resource\/([^/]+)(?:\/([^/]+))?$/.exec(path)
    if (resource) {
      const type = decodeURIComponent(resource[1])
      const name = decodeURIComponent(resource[2] ?? '')
      const record = fixtures[type]?.find(row => row.name === name)
      if (method === 'GET' && record) return data(record)
      if (type === 'Contract' && ['POST', 'PUT'].includes(method)) {
        if (readOnly) return denied()
        assert.equal(request.headers()['x-frappe-csrf-token'], 'contracts-test')
        const body = request.postDataJSON()
        const saved = { ...record, ...body, name: record?.name ?? 'CON-TEST-00003', docstatus: 0,
          status: 'Unsigned', modified: '2026-12-25 11:00:00',
          party_full_name: body.party_type === 'Customer' ? customer.customer_name : supplier.supplier_name }
        if (record) Object.assign(record, saved)
        else fixtures.Contract.unshift(saved)
        writes.push({ method, body })
        return data(saved)
      }
    }
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 501, json: {} })
  })
  return { writes, unexpected }
}

async function choose(page, scope, label, option) {
  await scope.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function shot(page, width, theme, name) {
  await page.evaluate(() => document.fonts.ready)
  const state = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    rtl: document.documentElement.dir === 'rtl',
    dark: document.documentElement.classList.contains('dark'),
    font: getComputedStyle(document.body).fontFamily.includes('Peyda'),
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches
  }))
  assert.deepEqual(state, { overflow: 0, rtl: true, dark: theme === 'dark', font: true, reduced: true }, name)
  await page.screenshot({ path: join(out, `${name}-${width}-${theme}.png`), fullPage: name !== 'form' })
}

async function verify(browser, width, theme) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' })
  const errors = []
  let page
  let unexpected = []
  try {
    const mockSession = await mock(context)
    const { writes } = mockSession
    unexpected = mockSession.unexpected
    page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(10000)
    await page.addInitScript(value => localStorage.setItem('farzam-playground-theme', value), theme)
    await page.goto(`${base}/app/contracts`)
    const list = page.getByTestId(width < 768 ? 'contracts-cards' : 'contracts-table')
    await list.getByRole('link', { name: activeTitle, exact: true }).waitFor()
    await list.getByText(digit(activeName), { exact: true }).waitFor()
    await list.getByText(jalali.format(Date.parse(iso))).first().waitFor()
    await list.getByText('۲٬۵۰۰٬۰۰۰ تومان').waitFor()
    if (width === 1440) {
      const tableFit = await list.evaluate(element => element.scrollWidth <= element.clientWidth + 1)
      assert.ok(tableFit, 'desktop table should fit without horizontal scrolling')
      await page.getByRole('link', { name: 'قراردادها', exact: true }).first().waitFor()
    }
    await shot(page, width, theme, 'list')

    if (width === 1440 && theme === 'light') {
      const search = page.getByRole('searchbox', { name: 'جستجوی قرارداد' })
      await search.fill(digit(draftName))
      await list.getByText(digit(activeName), { exact: true }).waitFor({ state: 'hidden' })
      await list.getByText(digit(draftName), { exact: true }).waitFor()
      await search.fill('')
      await choose(page, page, 'وضعیت', 'فعال')
      await list.getByText(digit(draftName), { exact: true }).waitFor({ state: 'hidden' })
      await choose(page, page, 'طرف قرارداد', `تأمین‌کننده — ${supplier.supplier_name}`)
      await page.getByText('قراردادی مطابق جستجو و فیلترها پیدا نشد.').waitFor()
      await page.getByRole('button', { name: 'پاک‌کردن فیلترها' }).click()
    }

    await list.getByRole('link', { name: activeTitle, exact: true }).click()
    const record = page.getByTestId('contract-record')
    await record.getByTestId('contract-status').getByText('فعال', { exact: true }).waitFor()
    await record.getByText('پشتیبانی و نگهداری تجهیزات شرکت').waitFor()
    await record.getByTestId('linked-document-amount').getByText('۲٬۵۰۰٬۰۰۰ تومان').waitFor()
    await record.getByRole('link', { name: 'مشاهده یا دانلود' }).waitFor()
    assert.equal(await record.getByRole('link', { name: 'مشاهده یا دانلود' }).getAttribute('href'), privateFile.file_url)
    await shot(page, width, theme, 'record')

    await page.getByRole('link', { name: 'فهرست قراردادها', exact: true }).first().click()
    await page.getByTestId('create-contract').click()
    const create = page.getByRole('dialog', { name: 'ثبت قرارداد جدید' })
    await create.getByRole('textbox', { name: 'عنوان قرارداد' }).fill('قرارداد سرویس آزمایشی')
    await choose(page, create, /^مشتری\s*\*?$/, customer.customer_name)
    await create.getByRole('textbox', { name: 'موضوع و توضیحات قرارداد' }).fill('بازدید دوره‌ای و بررسی تجهیزات')
    await shot(page, width, theme, 'form')
    if (width === 390 && theme === 'light') {
      await create.getByTestId('contract-form-file').setInputFiles({ name: 'fixture.pdf', mimeType: 'application/pdf', buffer: Buffer.from('synthetic') })
      await create.getByRole('button', { name: 'ثبت قرارداد', exact: true }).click()
      await page.waitForURL(/\/app\/contracts\/CON-TEST-00003$/)
      await record.getByText('پیوست آزمایشی.pdf').waitFor()
      await record.getByTestId('edit-contract').click()
      const edit = page.getByRole('dialog', { name: 'ویرایش قرارداد' })
      await edit.getByRole('textbox', { name: 'عنوان قرارداد' }).fill('قرارداد سرویس ویرایش‌شده')
      await edit.getByRole('button', { name: 'ذخیرهٔ تغییرات' }).click()
      await record.getByRole('heading', { name: 'قرارداد سرویس ویرایش‌شده' }).waitFor()
      assert.deepEqual(writes.map(write => write.method), ['POST', 'UPLOAD', 'PUT'])
      assert.equal(writes[0].body.party_name, customer.name)
      assert.equal(writes[0].body.start_date, iso)
      assert.equal(writes[0].body.end_date, null)
    } else {
      assert.deepEqual(writes, [])
    }
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log(`PASS contracts ${width}px ${theme} — RTL, font, reduced motion, no overflow or external requests`)
  } catch (error) {
    const body = await page?.locator('body').innerText({ timeout: 1000 }).catch(() => '')
    console.error(`Context ${width}px ${theme}`, { url: page?.url(), errors, unexpected, body: body?.slice(0, 1000) })
    throw error
  } finally {
    await context.close()
  }
}

async function verifyReadOnly(browser) {
  const context = await browser.newContext()
  try {
    const { writes, unexpected } = await mock(context, true)
    const page = await context.newPage()
    await page.goto(`${base}/app/contracts/${draftName}?edit=1`)
    await page.getByRole('heading', { name: draftTitle }).waitFor()
    for (const id of ['edit-contract', 'submit-contract', 'contract-file-input']) {
      assert.equal(await page.getByTestId(id).count(), 0)
    }
    await page.getByRole('link', { name: 'فهرست قراردادها', exact: true }).first().click()
    await page.getByRole('link', { name: draftTitle, exact: true }).waitFor()
    assert.equal(await page.getByTestId('create-contract').count(), 0)
    assert.deepEqual(writes, [])
    assert.deepEqual(unexpected, [])
    console.log('PASS read-only contract controls')
  } finally {
    await context.close()
  }
}

let browser
try {
  const health = await fetch(`${base}/login`, { signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (!health?.ok) throw new Error('BLOCKED local Vite server unavailable')
  browser = await playwright().chromium.launch({ headless: true }).catch(error => {
    throw new Error(`BLOCKED Chromium unavailable: ${error.message.split('\n')[0]}`)
  })
  await mkdir(out, { recursive: true })
  for (const width of [1440, 390, 320]) {
    for (const theme of ['light', 'dark']) await verify(browser, width, theme)
  }
  await verifyReadOnly(browser)
  console.log(`PASS overall — screenshots in ${out}`)
} catch (error) {
  console.error(error.message.startsWith('BLOCKED') ? error.message : `FAIL ${error.stack}`)
  process.exitCode = error.message.startsWith('BLOCKED') ? 2 : 1
} finally {
  await browser?.close()
}
