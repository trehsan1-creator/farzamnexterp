/**
 * Repeatable Foundation Verification Script for Farzam Next ERP (UI Prototype)
 *
 * Checks:
 *  - Zero external network requests (proves offline @iconify-json/lucide + local Peyda font)
 *  - Real live ERPNext v15 proxy auth probes (ping, 403 guest, /app redirect, 401 invalid login, storage audit)
 *  - Simulated edge cases (offline abort, session expiration, Website User /__frappe/me CSRF fallback)
 *  - Design Playground RTL, Peyda font loading, brand SVGs, FarzamTechId (IMEI/ICCID), PersianCalendar round-trip and localized inputs
 *  - App Shell across 8 responsive widths (320..1920), sidebar geometry, mobile drawer Light/Dark, Ctrl+K, logout
 *
 * Requires dev server running at http://127.0.0.1:5173 (or BASE_URL env).
 * Stores screenshots inside ./test-artifacts/ (gitignored).
 * Does NOT use real user credentials, modify DB, or store secrets.
 */

import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'test-artifacts')
const CALENDAR_ONLY = process.argv.includes('--calendar-only')
const MOBILE_ONLY = process.argv.includes('--mobile-only')
const DATA_ONLY = process.argv.includes('--data-only')
const READ_ONLY = MOBILE_ONLY || CALENDAR_ONLY || DATA_ONLY || process.argv.includes('--read-only')
const PREREQUISITES_ONLY = process.argv.includes('--check-prerequisites')
const BASE = READ_ONLY ? 'http://127.0.0.1:5173' : process.env.BASE_URL || 'http://127.0.0.1:5173'
const SAVE_SHOTS = !READ_ONLY && !PREREQUISITES_ONLY && process.env.SAVE_SHOTS !== '0'

const require = createRequire(import.meta.url)
function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    'playwright',
    path.join(homedir(), 'node_modules', 'playwright')
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      return require(candidate)
    } catch {
      // try next candidate
    }
  }
  throw new Error('Playwright not found. Set PLAYWRIGHT_PATH or install locally.')
}

let chromium
try {
  chromium = loadPlaywright().chromium
  if (!fs.existsSync(chromium.executablePath())) throw new Error('Chromium not installed')
} catch (error) {
  console.error(`BLOCKED ${error.message}`)
  process.exit(2)
}
if (PREREQUISITES_ONLY) process.exit(0)

if (SAVE_SHOTS) {
  fs.mkdirSync(OUT_DIR, { recursive: true })
}

const VIEWPORTS = [
  { name: '320x700', width: 320, height: 700 },
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '430x932', width: 430, height: 932 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 }
]

const FORBIDDEN_STORAGE_KEYS = /pass|pwd|secret|token|csrf|sid|auth|session/i

function isExternalUrl(url) {
  if (url.startsWith('data:') || url.startsWith('blob:')) return false
  return !url.startsWith(BASE)
}

function waitForTheme(page, mode) {
  // Sample the settled palette and control timings after the page blend.
  return page.locator(`html.${mode}:not([data-fz-theme-motion])`).waitFor({ state: 'attached' })
}

async function measureContrast(locator, { placeholder = false, focus = false } = {}) {
  return locator.evaluate((element, { placeholder, focus }) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')
    const rgb = () => Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3)
    const paint = color => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
    }
    const ancestors = []
    for (let node = focus ? element.parentElement : element; node; node = node.parentElement) ancestors.unshift(node)
    paint('white')
    for (const node of ancestors) paint(getComputedStyle(node).backgroundColor)
    const background = rgb()
    const style = getComputedStyle(element, placeholder ? '::placeholder' : null)
    paint(focus ? style.outlineColor : style.color)
    const foreground = rgb()
    const luminance = channels => channels.map(value => value / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0)
    const colors = [luminance(background), luminance(foreground)].sort((a, b) => b - a)
    return { ratio: (colors[0] + 0.05) / (colors[1] + 0.05), fontSize: parseFloat(style.fontSize) }
  }, { placeholder, focus })
}

async function checkContrast(report, label, locator, { placeholder = false, focus = false, minFontSize = 0 } = {}) {
  const { ratio, fontSize } = await measureContrast(locator, { placeholder, focus })
  const minimum = focus ? 3 : 4.5
  report.contrast ??= {}
  report.contrast[label] = { ratio: Number(ratio.toFixed(2)), fontSize }
  if (ratio < minimum) report.failures.push(`${label}: contrast ${ratio.toFixed(2)}:1 is below ${minimum}:1`)
  if (fontSize < minFontSize) report.failures.push(`${label}: font size ${fontSize}px is below ${minFontSize}px`)
}

async function verifyCalendar(page) {
  const calendar = page.locator('.fz-calendar')
  const heading = calendar.locator('[data-slot="heading"] button')
  const cells = calendar.locator('[data-slot="cellTrigger"]')
  const iso = calendar.getByTestId('gregorian-iso').locator('span[dir=ltr]')
  const initialIso = '2026-12-23'
  const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
  const firstDayIso = ['2026-03-21', '2026-04-21', '2026-05-22', '2026-06-22',
    '2026-07-23', '2026-08-23', '2026-09-23', '2026-10-23',
    '2026-11-22', '2026-12-22', '2027-01-21', '2027-02-20']

  async function click(locator) {
    await locator.evaluate(element => element.scrollIntoView({ block: 'center' }))
    await locator.click()
  }

  async function verifyGrid(columns, labels) {
    const rows = await calendar.locator('[data-slot="gridRow"]').evaluateAll(elements => elements.map(row => {
      const rowStyle = getComputedStyle(row)
      const rowCells = [...row.querySelectorAll('[data-slot="cellTrigger"]')]
      return {
        direction: rowStyle.direction,
        tracks: rowStyle.gridTemplateColumns.split(' ').length,
        count: rowCells.length,
        rightToLeft: rowCells.every((cell, index) =>
          !index || cell.getBoundingClientRect().right <= rowCells[index - 1].getBoundingClientRect().left + 1
        ),
        labelsFit: rowCells.every(cell => cell.scrollWidth <= cell.clientWidth + 1 && cell.scrollHeight <= cell.clientHeight + 1)
      }
    }))
    assert.ok(rows.length, 'Calendar grid missing')
    for (const row of rows) {
      assert.deepEqual(row, {
        direction: 'rtl', tracks: columns, count: columns, rightToLeft: true, labelsFit: true
      })
    }
    const texts = await cells.allTextContents()
    if (labels) assert.deepEqual(texts.map(text => text.trim()), labels)
    else assert.ok(texts.every(text => /^[۰-۹]+$/.test(text.trim())), 'Expected Persian digits')
  }

  assert.equal(await heading.innerText(), '۱۴۰۵ دی')
  assert.equal(await iso.innerText(), initialIso)
  await verifyGrid(7)
  const weekdays = calendar.locator('[data-slot="headCell"]')
  assert.deepEqual(await weekdays.allTextContents(), ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'])
  await click(heading)
  await verifyGrid(4, months)

  for (const [index, month] of months.entries()) {
    const previousIso = await iso.innerText()
    await click(cells.filter({ hasText: new RegExp('^' + month + '$') }))
    assert.equal(await heading.innerText(), '۱۴۰۵ ' + month)
    assert.equal(await iso.innerText(), previousIso, 'Month navigation changed the selected date')
    await click(calendar.locator('[data-slot="cellTrigger"]:not([data-outside-view])', { hasText: /^۱$/ }))
    assert.equal(await iso.innerText(), firstDayIso[index], month)
    await click(heading)
  }

  await click(heading)
  await verifyGrid(4)
  await click(cells.filter({ hasText: /^۱۴۰۶$/ }))
  await verifyGrid(4, months)
  await click(cells.filter({ hasText: /^فروردین$/ }))
  await verifyGrid(7)
  assert.equal(await heading.innerText(), '۱۴۰۶ فروردین')
  await click(calendar.getByRole('button', { name: 'ماه گذشته', exact: true }))
  assert.equal(await heading.innerText(), '۱۴۰۵ اسفند')
  await click(calendar.getByRole('button', { name: 'ماه آینده', exact: true }))
  assert.equal(await heading.innerText(), '۱۴۰۶ فروردین')
  assert.equal(await iso.innerText(), firstDayIso.at(-1), 'Year and month navigation changed the selected date')
  await click(calendar.locator('[data-slot="cellTrigger"]:not([data-outside-view])', { hasText: /^۱$/ }))
  assert.equal(await iso.innerText(), '2027-03-21')
}

async function verifyLocalization(report, page, width, theme) {
  const samples = page.getByTestId('localization-samples')
  const amount = samples.getByRole('textbox', { name: 'مبلغ', exact: true })
  const mobile = samples.getByRole('textbox', { name: 'شماره موبایل ایران', exact: true })
  assert.equal(await samples.evaluate(el => getComputedStyle(el).direction), 'rtl')
  for (const control of [amount, mobile]) {
    assert.ok((await control.boundingBox()).height >= 44, 'Localization input needs a 44px touch target')
  }
  assert.match(await samples.getByTestId('localization-amount-display').innerText(), /۱۲٬۳۴۵ ریال · ۱٬۲۳۴٫۵ تومان/)
  await checkContrast(report, `${theme} ${width}px localization preview`, samples.getByTestId('localization-amount-display'))
  await amount.fill('12.35')
  await samples.getByRole('combobox', { name: 'واحد ورودی' }).click()
  await page.getByRole('option', { name: 'تومان', exact: true }).click()
  assert.equal(await samples.getByTestId('localization-api-rial').innerText(), '123.5')
  await amount.fill('۹۰۰۷۱۹۹۲۵۴۷۴۰۹۹۳۱۲۳۴۵۶۷۸۹٫۰۱')
  assert.equal(await samples.getByTestId('localization-api-rial').innerText(), '90071992547409931234567890.1')
  assert.ok(await samples.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
    document.documentElement.scrollWidth <= innerWidth), 'Localization preview overflowed')
  await amount.fill('۱,۲')
  await samples.getByText('مبلغ معتبر وارد کنید.').waitFor()
  assert.equal(await amount.inputValue(), '۱,۲')
  assert.equal(await samples.getByTestId('localization-api-rial').count(), 0)
  for (const sequence of ['1٬2', '1,2', '۱٬۲', '۱,۲']) {
    await amount.fill('')
    await amount.focus()
    for (const character of sequence) await page.keyboard.insertText(character)
    await samples.getByText('مبلغ معتبر وارد کنید.').waitFor()
    const normalizeDigits = value => value.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    assert.equal(normalizeDigits(await amount.inputValue()), normalizeDigits(sequence))
    assert.equal(await samples.getByTestId('localization-api-rial').count(), 0)
  }
  await amount.fill('')
  await amount.pressSequentially('1234567')
  assert.equal(await amount.inputValue(), '۱٬۲۳۴٬۵۶۷')
  await amount.evaluate(el => el.setSelectionRange(3, 3))
  await amount.press('Backspace')
  assert.equal(await amount.inputValue(), '۱۳۴٬۵۶۷')
  assert.equal(await amount.evaluate(el => el.selectionStart), 1)
  await amount.fill('1,234.5')
  assert.equal(await amount.inputValue(), '۱٬۲۳۴٫۵')
  await mobile.fill('+۹۸ ۹۱۲-۳۴۵-۶۷۸۹')
  assert.equal(await samples.getByTestId('localization-mobile-display').innerText(), '۰۹۱۲ ۳۴۵ ۶۷۸۹')
  assert.equal(await samples.getByTestId('localization-mobile-international').innerText(), '+989123456789')
  await mobile.fill('02112345678')
  await samples.getByText('شماره موبایل ایران را وارد کنید.').waitFor()
  assert.equal(await samples.getByTestId('localization-mobile-international').count(), 0)
}

async function verifyMobile(page, width, theme) {
  const shotDir = process.env.FARZAM_MOBILE_SHOTS
  const desktop = width === 1440
  async function capture(name) {
    if (shotDir && [390, 1440].includes(width)) {
      fs.mkdirSync(shotDir, { recursive: true })
      await page.screenshot({ path: path.join(shotDir, `${name}-${width}-${theme}.png`), animations: 'disabled' })
    }
  }
  async function open(pathname, name) {
    await page.goto(BASE + pathname)
    await page.locator(`html.${theme}`).waitFor({ state: 'attached' })
    await page.evaluate(() => document.fonts.ready)
    if (name === 'app') await page.getByTestId('workspace-page').waitFor()
    if (name === 'login') await page.locator('#farzam-login-password').waitFor()
    if (name === 'playground') await page.locator('.fz-calendar').waitFor()
    if (name === 'visual-lab') await page.getByTestId('visual-lab').waitFor()
    if (name !== 'login') {
      await page.locator('.fz-mobile-nav').waitFor({ state: desktop ? 'attached' : 'visible' })
      assert.equal(await page.locator('.fz-mobile-nav').isVisible(), !desktop, name + ' dock visibility')
    }
    await capture(name)
  }
  async function noHorizontalScroll() {
    assert.ok(await page.evaluate(() => {
      const root = document.documentElement
      const panel = document.querySelector('.fz-panel-scroll')
      return root.scrollWidth === root.clientWidth && (!panel || panel.scrollWidth === panel.clientWidth)
    }), 'Unexpected horizontal page or panel scroll at ' + page.url())
  }
  async function visibleAboveDock(target) {
    await target.evaluate(element => element.scrollIntoView({ block: 'end' }))
    const fits = await target.evaluate(element => {
      const { bottom, top } = element.getBoundingClientRect()
      const dock = document.querySelector('.fz-mobile-nav')
      const limit = dock?.getClientRects().length ? dock.getBoundingClientRect().top : innerHeight
      return top >= -1 && bottom <= limit + 1
    })
    assert.ok(fits, 'End of content is outside the visible scroll area')
  }
  async function checkTargets(locator) {
    const targets = await locator.evaluateAll(elements => elements.filter(el => el.getClientRects().length).map(el => {
      const { width, height } = el.getBoundingClientRect()
      return { label: el.ariaLabel || el.textContent.trim(), width, height }
    }))
    assert.ok(targets.length, 'Touch targets missing at ' + page.url())
    for (const target of targets) assert.ok(target.width >= 44 && target.height >= 44, JSON.stringify(target))
  }
  async function dialog(trigger) {
    await trigger.click()
    const modal = page.getByRole('dialog')
    await modal.waitFor()
    await page.waitForFunction(() => document.activeElement?.closest('[role=dialog]')).catch(error => {
      throw new Error('Dialog did not receive focus: ' + error.message)
    })
    for (const key of ['Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      assert.ok(await modal.evaluate(el => el.contains(document.activeElement)), 'Focus escaped dialog')
    }
    await page.keyboard.press('Escape')
    await modal.waitFor({ state: 'hidden' })
    await page.waitForFunction(() => !document.activeElement?.closest('[role=dialog]'))
    assert.ok(await trigger.evaluate(el => el === document.activeElement), 'Dialog did not restore trigger focus')
  }

  await open('/?view=data', 'playground')
  const workspace = await page.locator('.fz-workspace').evaluate(root => {
    const panel = root.querySelector('.fz-panel')
    const style = getComputedStyle(panel)
    const probe = document.createElement('span')
    probe.style.color = 'var(--ui-bg)'
    panel.append(probe)
    const surface = getComputedStyle(probe).color
    probe.remove()
    return {
      canvas: getComputedStyle(root).backgroundImage !== 'none' && !!root.querySelector('svg.fz-ambient-curve[aria-hidden=true]'),
      mattePanel: style.backdropFilter === 'none' && style.backgroundColor === surface
    }
  })
  assert.deepEqual(workspace, { canvas: true, mattePanel: true })
  await noHorizontalScroll()
  await visibleAboveDock(page.locator('.fz-shelf').last())
  if (width === 390) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } })
    await page.waitForFunction(() => {
      const nav = document.querySelector('.fz-mobile-nav').getBoundingClientRect()
      const clearance = parseFloat(getComputedStyle(document.querySelector('.fz-playground-scroll')).paddingBottom)
      return innerHeight - nav.bottom >= 34 && clearance >= innerHeight - nav.top + 7
    })
    await visibleAboveDock(page.locator('.fz-shelf').last())
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} })
    await cdp.detach()
  }
  if (!desktop) {
    await checkTargets(page.locator('.fz-mobile-nav button, .fz-calendar [data-slot=header] button, .fz-topbar .fz-touch-target'))
    const summary = page.getByTestId('mobile-records').locator('summary').nth(3)
    if (await summary.isVisible()) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await summary.focus()
      for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
      await page.waitForFunction(() => {
        const active = document.activeElement
        return active?.matches('.fz-calendar [data-slot=cellTrigger]') &&
          active.getBoundingClientRect().bottom <= document.querySelector('.fz-mobile-nav').getBoundingClientRect().top
      })
    }
    await dialog(page.getByTestId('mobile-nav-trigger'))
  }
  await dialog(page.getByTestId('data-filter-trigger'))
  await dialog(page.getByTestId('open-command'))
  await open('/?view=lab', 'visual-lab')
  await noHorizontalScroll()
  await visibleAboveDock(page.locator('[data-testid=visual-lab] > div').last())
  await dialog(page.getByRole('button', { name: 'کشوی پایین', exact: true }))
  const components = desktop ? page.locator('aside').getByRole('button', { name: 'کامپوننت‌های Nuxt UI', exact: true }) : page.locator('.fz-mobile-nav').getByRole('button', { name: 'کامپوننت‌های Nuxt UI', exact: true })
  await components.click()
  await dialog(page.getByTestId('open-modal'))

  await open('/login', 'login')
  await noHorizontalScroll()
  const loginCard = page.getByTestId('login-card')
  const cardLayout = await loginCard.evaluate((card, centerRatio) => {
    const rect = card.getBoundingClientRect()
    const canvas = card.closest('.fz-workspace')
    return {
      centered: Math.abs(rect.left + rect.width / 2 - document.documentElement.clientWidth * centerRatio) <= 1,
      hasLogo: !!card.querySelector('img[src*="/brand/logo/lockup-"]'),
      hasCanvasCurve: !!canvas?.querySelector('svg.fz-entry-curve[aria-hidden=true]'),
      hasBrandAction: !!card.querySelector('button[type=submit].fz-brand-action'),
      hasThemeSelection: card.querySelectorAll('footer button[aria-pressed]').length === 2
    }
  }, 0.5)
  assert.deepEqual(cardLayout, { centered: true, hasLogo: true, hasCanvasCurve: true, hasBrandAction: true, hasThemeSelection: true })
  if (width === 390) {
    await loginCard.getByRole('button', { name: 'راهنمای بازیابی رمز عبور', exact: true }).click()
    await loginCard.getByRole('heading', { name: 'راهنمای بازیابی رمز عبور' }).waitFor()
    await loginCard.getByText('بازنشانی رمز از این صفحه انجام نمی‌شود', { exact: true }).waitFor()
    assert.equal(await loginCard.locator('form').count(), 0)
    await loginCard.getByRole('button', { name: 'بازگشت به صفحه ورود' }).click()
    await loginCard.getByRole('heading', { name: 'به فرزام خوش آمدید' }).waitFor()
    await loginCard.getByRole('button', { name: 'نمایش رمز عبور' }).click()
    assert.equal(await page.locator('#farzam-login-password').getAttribute('type'), 'text')
    await loginCard.getByRole('button', { name: 'مخفی کردن رمز عبور' }).click()
    assert.equal(await page.locator('#farzam-login-password').getAttribute('type'), 'password')
  }
  if (!desktop) {
    await checkTargets(loginCard.locator('.fz-touch-target'))
    await visibleAboveDock(page.locator('footer').last())
    if (width === 390) {
      const password = page.locator('#farzam-login-password')
      await password.focus()
      await page.setViewportSize({ width, height: 340 })
      await page.waitForFunction(() => document.activeElement?.getBoundingClientRect().bottom <= innerHeight)
      await visibleAboveDock(page.getByRole('button', { name: 'ورود به سامانه', exact: true }))
      await page.setViewportSize({ width, height: 844 })
    }
  }

  await open('/app', 'app')
  await noHorizontalScroll()
  await visibleAboveDock(page.getByTestId('connection-details'))
  await page.getByText('جزئیات اتصال', { exact: true }).click()
  if (!desktop) {
    await checkTargets(page.locator('.fz-mobile-nav a, .fz-topbar .fz-touch-target, [data-testid=verify-session-btn], [data-testid=logout-btn]'))
    await dialog(page.getByTestId('shell-mobile-toggle'))
  }
  await dialog(page.getByTestId('shell-command-btn'))
  if (!desktop) {
    const panel = page.locator('.fz-panel-scroll')
    await panel.evaluate(el => {
      const spacer = document.createElement('div')
      spacer.style.cssText = 'height: 120vh; flex-shrink: 0'
      el.prepend(spacer)
      el.scrollTop = 0
    })
    await page.getByTestId('logout-btn').focus()
    await page.waitForFunction(() => {
      const dock = document.querySelector('.fz-mobile-nav').getBoundingClientRect()
      return document.activeElement.getBoundingClientRect().bottom <= dock.top &&
        document.querySelector('.fz-panel-scroll').scrollTop > 0
    })
  }
}

async function run() {
  const browser = await chromium.launch({ headless: true })
  async function newContext(options) {
    if (!READ_ONLY) return browser.newContext(options)
    const ctx = await browser.newContext({ ...options, serviceWorkers: 'block' })
    await ctx.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      const readOnlyApi = ['/api/method/ping', '/api/method/frappe.auth.get_logged_user']
      const backendPath = /^\/(?:api|__frappe)(?:\/|$)/.test(url.pathname)
      if (url.origin !== BASE || !['GET', 'HEAD'].includes(request.method())
        || (backendPath && !readOnlyApi.includes(url.pathname))) return route.abort()
      return route.continue()
    })
    return ctx
  }
  const externalRequests = new Set()
  const pageErrors = []
  const report = {
    baseUrl: BASE,
    externalRequests: [],
    liveAuthProbes: {},
    simulatedAuthEdgeCases: {},
    playgroundChecks: {},
    appShellChecks: { viewports: [], sidebar: {}, drawer: {}, interactions: {} },
    pageErrors: [],
    failures: []
  }

  function trackPage(page) {
    page.on('pageerror', err => pageErrors.push(err.message))
    page.on('request', req => {
      if (isExternalUrl(req.url())) {
        externalRequests.add(req.url())
      }
    })
  }

  const mobileCases = []
  if (!CALENDAR_ONLY && !DATA_ONLY) {
    for (const { width, height } of VIEWPORTS.filter(({ width }) => [320, 360, 390, 430, 768, 1440].includes(width))) {
      for (const theme of ['light', 'dark']) {
        const ctx = await newContext({ viewport: { width, height }, locale: 'fa-IR', reducedMotion: 'reduce', hasTouch: width < 1024 })
        try {
          await ctx.route(/\/api\/method\//, route => {
            const url = route.request().url()
            if (url.includes('get_logged_user')) return route.fulfill({ json: { message: 'preview-user@example.invalid' } })
            if (url.includes('has_permission')) return route.fulfill({ json: { message: { has_permission: 0 } } })
            if (url.includes('get_list')) return route.fulfill({ json: { message: [] } })
            if (url.includes('get_count')) return route.fulfill({ json: { message: 0 } })
            if (url.includes('query_report.run')) return route.fulfill({ json: { message: { columns: [], result: [] } } })
            return route.fulfill({ json: { message: 'pong' } })
          })
          await ctx.route('**/__frappe/app', route => route.fulfill({
            contentType: 'text/html', body: '<script>frappe.csrf_token = "preview_csrf_probe";</script>'
          }))
          const page = await ctx.newPage()
          page.setDefaultTimeout(5000)
          trackPage(page)
          await page.addInitScript(mode => localStorage.setItem('farzam-playground-theme', mode), theme)
          // Login and Playground are reviewed as a guest. App receives a synthetic session.
          await page.route(/get_logged_user/, route => route.request().frame().url().includes('/app')
            ? route.fallback() : route.fulfill({ json: { message: 'Guest' } }))
          await verifyMobile(page, width, theme)
          mobileCases.push({ width, theme, result: 'PASS' })
        } catch (error) {
          console.error(`FAIL Mobile ${width}px ${theme}: ${error.message}`)
          report.failures.push(`Mobile ${width}px ${theme}: ${error.message}`)
        } finally {
          await ctx.close()
        }
      }
    }
  }
  report.playgroundChecks.mobileStabilization = mobileCases

  const calendarCases = []
  const localizationCases = []
  for (const { width, height } of VIEWPORTS.filter(({ width }) => [320, 390, 1440].includes(width))) {
    for (const theme of ['light', 'dark']) {
      const ctx = await newContext({ viewport: { width, height }, locale: 'fa-IR' })
      try {
        const page = await ctx.newPage()
        page.setDefaultTimeout(5000)
        trackPage(page)
        await page.addInitScript(mode => localStorage.setItem('farzam-playground-theme', mode), theme)
        await page.goto(`${BASE}/?view=data`)
        await page.locator(`html.${theme}`).waitFor({ state: 'attached' })
        await page.evaluate(() => document.fonts.ready)
        await verifyCalendar(page)
        calendarCases.push({ width, theme, result: 'PASS' })
        if (!CALENDAR_ONLY) {
          await verifyLocalization(report, page, width, theme)
          localizationCases.push({ width, theme, result: 'PASS' })
        }
      } catch (error) {
        console.error(`FAIL Data Playground ${width}px ${theme}: ${error.message}`)
        report.failures.push(`Data Playground ${width}px ${theme}: ${error.message}`)
      } finally {
        await ctx.close()
      }
    }
  }
  report.playgroundChecks.calendarViews = calendarCases
  report.playgroundChecks.localization = localizationCases

  if (CALENDAR_ONLY || MOBILE_ONLY || DATA_ONLY) {
    await browser.close()
    console.log(JSON.stringify({ mobileCases, calendarCases, localizationCases, pageErrors, failures: report.failures }, null, 2))
    if (report.failures.length || pageErrors.length) process.exitCode = 1
    return
  }

  // ── 1) Live ERPNext v15 auth probes (non-destructive, zero real credentials) ──
  {
    const ctx = await newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' })
    const page = await ctx.newPage()
    trackPage(page)

    const pingRes = await page.request.get(`${BASE}/api/method/ping`, { maxRedirects: 0 })
    report.liveAuthProbes.pingStatus = pingRes.status()
    if (pingRes.status() !== 200) report.failures.push(`ping returned ${pingRes.status()}`)

    const guestRes = await page.request.get(`${BASE}/api/method/frappe.auth.get_logged_user`, { maxRedirects: 0 })
    report.liveAuthProbes.guestGetLoggedUserStatus = guestRes.status()
    if (guestRes.status() !== 403) report.failures.push(`guest get_logged_user returned ${guestRes.status()} (expected 403)`)

    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(250)
    report.liveAuthProbes.unauthAppRedirect = page.url()
    if (!page.url().includes('/login?redirect=/app')) {
      report.failures.push(`unauth /app did not redirect to /login?redirect=/app (got ${page.url()})`)
    }

    await page.locator('button[type="submit"]').click()
    const validationError = page.getByText('وارد کردن رمز عبور الزامی است.', { exact: true })
    await validationError.waitFor()
    for (const mode of ['light', 'dark']) {
      if (mode === 'dark') await page.getByRole('button', { name: 'حالت تاریک', exact: true }).click()
      await waitForTheme(page, mode)
      for (const field of ['username', 'current-password']) {
        await checkContrast(report, `${mode} login ${field} placeholder`,
          page.locator(`input[autocomplete="${field}"]`), { placeholder: true })
      }
      await checkContrast(report, `${mode} login help`, page.getByTestId('forgot-link'))
      await checkContrast(report, `${mode} login validation`, validationError)
      await checkContrast(report, `${mode} login connection`,
        page.getByTestId('login-connection'), { minFontSize: 12 })
      await checkContrast(report, `${mode} login action`, page.locator('button[type=submit]'))
      if (mode === 'dark') await page.getByRole('button', { name: 'حالت روشن', exact: true }).click()
    }

    // Keep the frontend assertion while avoiding failed-login records in read-only mode.
    if (READ_ONLY) {
      await page.route('**/api/method/login', route => route.fulfill({
        status: 401,
        json: { exc_type: 'AuthenticationError' }
      }))
    }
    await page.locator('input[autocomplete="username"]').fill('__nonexistent_probe__')
    await page.locator('input[autocomplete="current-password"]').fill('invalid-probe-value')
    await page.locator('button[type="submit"]').click()
    await page.waitForTimeout(450)
    const bodyText = await page.locator('body').innerText()
    report.liveAuthProbes.wrongLoginPersianError = bodyText.includes('نام کاربری یا رمز عبور نادرست است')
    if (!report.liveAuthProbes.wrongLoginPersianError) {
      report.failures.push('wrong login did not show Persian invalid credentials message')
    }

    const storageCheck = await page.evaluate(() => {
      const localKeys = Object.keys(localStorage)
      const sessionKeys = Object.keys(sessionStorage)
      return { localKeys, sessionKeys }
    })
    report.liveAuthProbes.storageKeys = storageCheck
    for (const k of [...storageCheck.localKeys, ...storageCheck.sessionKeys]) {
      if (FORBIDDEN_STORAGE_KEYS.test(k)) {
        report.failures.push(`forbidden storage key found: ${k}`)
      }
    }

    await ctx.close()
  }

  // ── 2) Simulated Auth Edge Cases (offline abort, expired session, Website User /__frappe/me CSRF fallback) ──
  {
    // Offline ERPNext abort check
    const offCtx = await newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' })
    const offPage = await offCtx.newPage()
    trackPage(offPage)
    await offPage.route('**/api/method/**', route => route.abort('failed'))
    await offPage.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
    await offPage.waitForTimeout(300)
    const offText = await offPage.locator('body').innerText()
    report.simulatedAuthEdgeCases.offlineBannerShown = offText.includes('ارتباط با') && offText.includes('ERPNext')
    if (!report.simulatedAuthEdgeCases.offlineBannerShown) {
      report.failures.push('offline ERPNext banner did not render on aborted API')
    }
    await offPage.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
    const sessionNotice = offPage.getByText('وضعیت نشست تأیید نشد', { exact: true })
    await sessionNotice.waitFor({ timeout: 5000 }).catch(() => {
      report.failures.push('session_unavailable warning did not render on protected navigation')
    })
    await offCtx.close()

    // Website User CSRF fallback (/__frappe/app -> 403, /__frappe/me -> token) + Session expiry redirect
    const wuCtx = await newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' })
    const wuPage = await wuCtx.newPage()
    trackPage(wuPage)
    let loggedUserCalls = 0
    let logoutCsrfHeader = null

    await wuPage.route('**/api/method/frappe.auth.get_logged_user', route => {
      loggedUserCalls += 1
      if (loggedUserCalls <= 1) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'website-probe@example.invalid' })
        })
      }
      return route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ exc_type: 'PermissionError' })
      })
    })
    // This synthetic Website User can start a session, but cannot open Desk modules.
    // Keep permission checks in the fixture so a real Guest response cannot end the test session.
    await wuPage.route(url => url.pathname === '/api/method/frappe.client.has_permission', route =>
      route.fulfill({ json: { message: { has_permission: false } } })
    )
    await wuPage.route('**/__frappe/app', route =>
      route.fulfill({ status: 403, contentType: 'text/html', body: 'Forbidden' })
    )
    await wuPage.route('**/__frappe/me', route =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<script>frappe.csrf_token = "synthetic_me_fallback_csrf";</script>'
      })
    )
    await wuPage.route('**/api/method/logout', route => {
      logoutCsrfHeader = route.request().headers()['x-frappe-csrf-token'] ?? null
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'ok' }) })
    })

    await wuPage.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
    await wuPage.waitForTimeout(300)
    await wuPage.getByText('جزئیات اتصال', { exact: true }).click()
    await wuPage.getByTestId('logout-btn').click()
    await wuPage.waitForTimeout(300)
    report.simulatedAuthEdgeCases.websiteUserMeFallbackCsrf = logoutCsrfHeader === 'synthetic_me_fallback_csrf'
    if (!report.simulatedAuthEdgeCases.websiteUserMeFallbackCsrf) {
      report.failures.push(`/__frappe/me CSRF fallback failed (header=${logoutCsrfHeader})`)
    }

    // Fresh context for session expiry redirect
    loggedUserCalls = 0
    await wuPage.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
    await wuPage.waitForTimeout(250)
    await wuPage.getByText('جزئیات اتصال', { exact: true }).click()
    await wuPage.getByTestId('verify-session-btn').click()
    await wuPage.waitForTimeout(300)
    report.simulatedAuthEdgeCases.expiredRedirectUrl = wuPage.url()
    if (!wuPage.url().includes('/login?reason=expired')) {
      report.failures.push(`expired session did not redirect to /login?reason=expired (got ${wuPage.url()})`)
    }
    await wuCtx.close()
  }

  // ── 3) Design Playground: RTL, Peyda fonts, Brand SVGs, FarzamTechId (IMEI/ICCID), PersianCalendar ──
  {
    const pgCtx = await newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' })
    const pg = await pgCtx.newPage()
    trackPage(pg)
    await pg.goto(`${BASE}/`, { waitUntil: 'networkidle' })
    const playgroundViewport = pg.viewportSize()
    await pg.setViewportSize({ width: 390, height: 844 })
    for (const [testId, role, name] of [
      ['go-login', 'link', 'صفحه ورود'],
      ['open-command', 'button', 'جستجو در Playground']
    ]) {
      if (!await pg.getByTestId(testId).and(pg.getByRole(role, { name, exact: true })).isVisible()) {
        report.failures.push(`Mobile Playground ${testId} missing accessible name`)
      }
    }
    await pg.setViewportSize(playgroundViewport ?? { width: 1440, height: 900 })
    await pg.evaluate(() => document.fonts.ready)
    await pg.waitForTimeout(450)

    const baseChecks = await pg.evaluate(() => {
      const fontsLoaded = [...document.fonts]
        .filter(f => f.family.includes('Peyda') && f.status === 'loaded')
        .map(f => `${f.family}:${f.weight}`)
      const imgs = [...document.querySelectorAll('img')]
      const brokenImgs = imgs.filter(img => !img.complete || img.naturalWidth === 0).map(i => i.getAttribute('src'))
      return {
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        fontsLoaded: [...new Set(fontsLoaded)],
        brokenImgs,
        totalImgs: imgs.length
      }
    })
    report.playgroundChecks.base = baseChecks
    if (baseChecks.lang !== 'fa' || baseChecks.dir !== 'rtl') report.failures.push('HTML lang/dir not fa/rtl')
    if (baseChecks.fontsLoaded.length < 4) report.failures.push(`Expected >=4 Peyda weights loaded, got ${baseChecks.fontsLoaded.join(',')}`)
    if (baseChecks.brokenImgs.length > 0) report.failures.push(`Broken brand images: ${baseChecks.brokenImgs.join(',')}`)

    const preview = pg.getByTestId('fluid-brand-preview')
    const brandAction = pg.getByTestId('fluid-brand-action')
    const themeToggle = pg.getByTestId('theme-toggle')
    report.playgroundChecks.fluidLayout = []
    for (const mode of ['light', 'dark']) {
      if (mode === 'dark') await themeToggle.click()
      await waitForTheme(pg, mode)
      for (const { width, height } of VIEWPORTS) {
        await pg.setViewportSize({ width, height })
        const fits = await preview.evaluate(el => {
          const bounds = el.getBoundingClientRect()
          return document.documentElement.scrollWidth <= document.documentElement.clientWidth
            && bounds.width > 0 && bounds.left >= 0 && bounds.right <= document.documentElement.clientWidth
        })
        report.playgroundChecks.fluidLayout.push({ mode, width, fits })
        if (!fits) report.failures.push(`Fluid Luxury overflow at ${width}px in ${mode}`)
      }
      await checkContrast(report, `${mode} Fluid Luxury title`, pg.getByTestId('fluid-brand-title'))
      await checkContrast(report, `${mode} Fluid Luxury help`, pg.getByTestId('fluid-brand-copy'))
      await pg.mouse.move(1, 1)
      await pg.keyboard.press('Tab')
      await brandAction.focus()
      await checkContrast(report, `${mode} Fluid Luxury action`, brandAction)
      if (!await brandAction.evaluate(el => el.matches(':focus-visible') && parseFloat(getComputedStyle(el).outlineWidth) >= 2)) {
        report.failures.push(`${mode} Fluid Luxury action missing keyboard focus outline`)
      }
      await checkContrast(report, `${mode} Fluid Luxury focus`, brandAction, { focus: true })
      await brandAction.hover()
      await brandAction.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
      await checkContrast(report, `${mode} Fluid Luxury action hover`, brandAction)
      if (mode === 'dark') await themeToggle.click()
    }
    await waitForTheme(pg, 'light')
    await pg.setViewportSize({ width: 390, height: 844 })
    report.playgroundChecks.fluidMotion = []
    for (const [preference, expected] of [['no-preference', ['0.15s', '0.2s', '0.28s']], ['reduce', ['0s', '0s', '0s']]]) {
      await pg.emulateMedia({ reducedMotion: preference })
      const feedback = await brandAction.evaluate(el => getComputedStyle(el).transitionDuration)
      await pg.getByTestId('open-command').click()
      const palette = pg.getByRole('dialog', { name: 'جستجوی سریع Playground' })
      await palette.waitFor()
      const menu = await palette.evaluate(el => getComputedStyle(el).animationDuration)
      await pg.keyboard.press('Escape')
      await palette.waitFor({ state: 'hidden' })
      await brandAction.click()
      await pg.getByTestId('open-drawer').click()
      const drawer = pg.getByRole('dialog', { name: 'کشوی نمونه (UDrawer)' })
      await drawer.waitFor()
      const sheet = await drawer.evaluate(el => getComputedStyle(el).animationDuration)
      report.playgroundChecks.fluidMotion.push({ preference, feedback, menu, sheet })
      if ([feedback, menu, sheet].some((value, i) => value !== expected[i])) {
        report.failures.push(`Fluid Luxury motion durations for ${preference} are ${feedback}, ${menu}, ${sheet}`)
      }
      await pg.keyboard.press('Escape')
      await drawer.waitFor({ state: 'hidden' })
      await pg.getByRole('button', { name: 'نمای کلی', exact: true }).filter({ visible: true }).click()
    }
    await pg.emulateMedia({ reducedMotion: 'no-preference' })
    await pg.setViewportSize(playgroundViewport ?? { width: 1440, height: 900 })

    const shellGeometry = await pg.locator('aside.fz-inset-sidebar').evaluate(sidebar => {
      const rect = sidebar.getBoundingClientRect()
      const style = getComputedStyle(sidebar)
      return { top: rect.top, end: innerWidth - rect.right, radius: parseFloat(style.borderRadius) }
    })
    report.playgroundChecks.luxurySidebar = shellGeometry
    if (shellGeometry.top <= 0 || shellGeometry.end <= 0 || shellGeometry.radius < 16) {
      report.failures.push('Playground sidebar must be inset and rounded')
    }

    await pg.setViewportSize({ width: 390, height: 844 })
    const mobileNav = pg.getByRole('navigation', { name: 'ناوبری پایین موبایل Playground' })
    const navGeometry = await mobileNav.evaluate(nav => {
      const bounds = nav.getBoundingClientRect()
      const minHeight = Math.min(...Array.from(nav.querySelectorAll('button'), button => button.getBoundingClientRect().height))
      return { start: bounds.left, end: innerWidth - bounds.right, bottom: innerHeight - bounds.bottom, minHeight }
    })
    report.playgroundChecks.luxuryMobileNav = navGeometry
    if (navGeometry.start <= 0 || navGeometry.end <= 0 || navGeometry.bottom <= 0 || navGeometry.minHeight < 44) {
      report.failures.push('Playground mobile nav lacks inset or a 44px touch target')
    }

    await pg.getByTestId('mobile-nav-trigger').click()
    const mobileMenu = pg.getByRole('dialog', { name: 'ناوبری Design Playground' })
    await mobileMenu.waitFor()
    await pg.keyboard.press('Shift+Tab')
    if (!await mobileMenu.evaluate(el => el.contains(document.activeElement))) {
      report.failures.push('Playground mobile menu lost keyboard focus')
    }
    await pg.keyboard.press('Escape')
    await mobileMenu.waitFor({ state: 'hidden' })
    if (!await pg.locator('[data-testid="mobile-nav-trigger"]:focus').isVisible()) {
      report.failures.push('Playground mobile menu did not restore trigger focus')
    }

    await mobileNav.getByRole('button', { name: 'جدول، تاریخ و مبلغ', exact: true }).click()
    const records = pg.getByTestId('mobile-records').getByRole('listitem')
    await pg.getByTestId('data-filter-trigger').click()
    const filter = pg.getByRole('dialog', { name: 'فیلتر داده‌ها' })
    await filter.waitFor()
    await filter.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
    if (!await filter.evaluate(el => el.contains(document.elementFromPoint(innerWidth / 4, innerHeight - 30)))) {
      report.failures.push('Mobile bottom navigation covers the filter sheet')
    }
    await filter.getByRole('radio', { name: 'در انتظار', exact: true }).check()
    await filter.getByRole('button', { name: 'اعمال فیلتر' }).click()
    await filter.waitFor({ state: 'hidden' })
    if (await records.count() !== 1 || !(await records.first().textContent())?.includes('SAMPLE-002')) {
      report.failures.push('Mobile filter did not keep the matching record and identifier')
    }
    await pg.getByTestId('data-filter-trigger').click()
    await filter.getByRole('button', { name: 'پاک‌سازی' }).click()
    await filter.waitFor({ state: 'hidden' })
    if (await records.count() !== 4) report.failures.push('Mobile filter reset did not restore all records')
    await pg.setViewportSize(playgroundViewport ?? { width: 1440, height: 900 })

    await pg.locator('aside button', { hasText: 'کامپوننت‌های Nuxt UI' }).click()
    for (const mode of ['light', 'dark']) {
      if (mode === 'dark') await themeToggle.click()
      await waitForTheme(pg, mode)
      for (const label of ['پیش‌نویس', 'موفق / فعال', 'اطلاع‌رسانی', 'نیازمند بررسی', 'خطا / لغو']) {
        await checkContrast(report, `${mode} Playground badge ${label}`, pg.getByText(label, { exact: true }), { minFontSize: 12 })
      }
      if (mode === 'dark') await themeToggle.click()
    }
    await waitForTheme(pg, 'light')

    // Navigate to Typography section to verify IMEI / ICCID RTL alignment
    await pg.locator('aside button', { hasText: 'تایپوگرافی Peyda' }).click()
    await pg.waitForTimeout(250)
    const techIds = await pg.evaluate(() => {
      const findBox = val => {
        const el = [...document.querySelectorAll('div')].find(d => d.textContent?.trim() === val)
        if (!el) return null
        const cs = getComputedStyle(el)
        return { value: val, dir: el.getAttribute('dir'), textAlign: cs.textAlign, fontFamily: cs.fontFamily.slice(0, 32) }
      }
      return {
        imei: findBox('352093081234567'),
        iccid: findBox('8998432000123456789')
      }
    })
    report.playgroundChecks.techIds = techIds
    if (techIds.imei?.dir !== 'ltr' || techIds.iccid?.dir !== 'ltr') {
      report.failures.push('IMEI/ICCID missing dir="ltr"')
    }
    if (SAVE_SHOTS) {
      await pg.screenshot({ path: path.join(OUT_DIR, 'foundation-typography-1440.png') })
    }

    // Navigate to Data section to verify PersianCalendar digits & round-trip
    await pg.locator('aside button', { hasText: 'جدول، تاریخ و مبلغ' }).click()
    await pg.waitForTimeout(250)
    const beforeCal = {
      jalali: await pg.getByTestId('jalali-formatted').innerText(),
      iso: await pg.getByTestId('gregorian-iso').innerText()
    }
    // Click day ۱۵
    await pg.locator('[data-slot="cellTrigger"]', { hasText: /^۱۵$/ }).first().click()
    await pg.waitForTimeout(200)
    const afterCal = {
      jalali: await pg.getByTestId('jalali-formatted').innerText(),
      iso: await pg.getByTestId('gregorian-iso').innerText()
    }
    // Ensure Latin digits don't leak into day triggers
    const dayTexts = await pg.locator('[data-slot="cellTrigger"]').allInnerTexts()
    const hasLatinDayDigits = dayTexts.some(t => /[0-9]/.test(t))
    report.playgroundChecks.calendar = { beforeCal, afterCal, hasLatinDayDigits }
    if (hasLatinDayDigits) report.failures.push('UCalendar day grid leaked Latin digits')
    if (!afterCal.jalali.includes('۱۵ دی ۱۴۰۵') || !afterCal.iso.includes('2027-01-05')) {
      report.failures.push(`PersianCalendar round-trip mismatch: ${JSON.stringify(afterCal)}`)
    }
    if (SAVE_SHOTS) {
      await pg.screenshot({ path: path.join(OUT_DIR, 'foundation-data-1440.png') })
    }

    // Real controls and materials on the approved light data reference.
    const action = pg.getByTestId('sample-actions')
    const geometry = await pg.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect()
      const table = box('.fz-data-grid > section')
      const calendar = box('.fz-calendar')
      const rail = box('.fz-rail')
      const row = box('.fz-table tbody tr')
      const viewport = document.querySelector('.fz-table')
      return {
        ratio: table.width / calendar.width,
        aligned: Math.abs(table.top - calendar.top) < 1 && calendar.right < table.left,
        sidebar: rail.width,
        row: row.height,
        overflow: viewport.scrollWidth - viewport.clientWidth,
        shelfBottom: box('[data-testid=data-workspace] .fz-shelf').bottom
      }
    })
    report.playgroundChecks.dataGeometry = geometry
    if (!geometry.aligned || geometry.ratio < 1.9 || geometry.ratio > 2.2 || geometry.sidebar < 240 ||
        geometry.sidebar > 260 || geometry.row < 44 || geometry.row > 52 || geometry.overflow > 1 || geometry.shelfBottom > 900) {
      report.failures.push('Data reference geometry or table overflow outside desktop targets')
    }
    await action.focus()
    await pg.keyboard.press('Enter')
    const actions = pg.getByRole('menu')
    await actions.waitFor()
    await pg.keyboard.press('Escape')
    await actions.waitFor({ state: 'hidden' })
    if (!await action.evaluate(el => document.activeElement === el && getComputedStyle(el).outlineStyle !== 'none')) {
      report.failures.push('Sample actions did not restore visible focus')
    }
    const tableRows = pg.locator('.fz-table tbody tr')
    await action.click()
    await pg.getByRole('menuitem', { name: 'نمونه جدید' }).click()
    if (await tableRows.count() !== 5) report.failures.push('Sample insertion failed')
    await action.click()
    await pg.getByRole('menuitem', { name: 'بازنشانی نمونه‌ها' }).click()
    if (await tableRows.count() !== 4) report.failures.push('Sample reset failed')
    for (const { width, height } of VIEWPORTS) {
      await pg.setViewportSize({ width, height })
      const fits = await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('.fz-data-grid, .fz-panel, .fz-segments, .fz-table')].every(el => el.scrollWidth <= el.clientWidth + 1))
      if (!fits) report.failures.push(`Financial sample overflow at ${width}px`)
    }
    await pg.setViewportSize(playgroundViewport)
    await pg.locator('.fz-lab-link').click()
    const samples = pg.locator('[data-testid=lab-matte], [data-testid=lab-frost]')
    const glass = await samples.evaluateAll(els => els.map(el => getComputedStyle(el).backdropFilter))
    report.playgroundChecks.glass = glass
    const canBlur = await pg.evaluate(() => CSS.supports('backdrop-filter', 'blur(1px)') &&
      !matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches)
    if (glass.length !== 2 || glass[0] !== 'none' || (canBlur ? !glass[1].includes('blur(') : glass[1] !== 'none')) {
      report.failures.push('Visual lab missing solid or soft glass material')
    }
    await pgCtx.close()
  }

  // ── 4) App Shell: 8 viewports, sidebar geometry, mobile drawer Light/Dark, Ctrl+K, logout ──
  {
    const ctx = await newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' })
    const page = await ctx.newPage()
    trackPage(page)

    await page.route('**/api/method/frappe.auth.get_logged_user', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'preview-user@example.invalid' }) })
    )
    await page.route('**/__frappe/app', route =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<script>frappe.csrf_token = "preview_csrf_probe";</script>' })
    )
    await page.route('**/api/method/logout', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'ok' }) })
    )
    await page.route(url => url.pathname === '/api/method/frappe.client.has_permission', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { has_permission: 1 } }) })
    )
    await page.route(url => url.pathname === '/api/method/frappe.client.get_list', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: [] }) })
    )
    await page.route(url => url.pathname === '/api/method/frappe.client.get_count', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 0 }) })
    )
    await page.route(url => url.pathname === '/api/method/frappe.desk.query_report.run', route =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: { columns: [], result: [] } }) })
    )

    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(400)

    report.appShellChecks.sidebar.expanded = await page.evaluate(() => {
      const navLink = document.querySelector('[data-testid="shell-nav-link"]')
      const sidebar = navLink?.closest('[data-slot="root"]')
      const rect = sidebar?.getBoundingClientRect()
      return rect ? { x: rect.x, right: rect.right, width: rect.width } : null
    })

    if (SAVE_SHOTS) {
      await page.screenshot({ path: path.join(OUT_DIR, 'foundation-shell-light-1440.png') })
    }

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.waitForTimeout(160)
      const m = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
      }))
      report.appShellChecks.viewports.push({ ...vp, ...m })
      if (m.overflow) report.failures.push(`Horizontal overflow at ${vp.name}: ${m.scrollWidth}/${m.clientWidth}`)
    }

    async function checkDrawerKeyboard(theme) {
      const drawer = page.getByRole('dialog', { name: 'ناوبری Farzam Next ERP' })
      await drawer.waitFor({ state: 'visible' })
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let step = 0; step < 6; step++) {
          await page.keyboard.press(key)
          if (!await drawer.evaluate(el => el.contains(document.activeElement))) {
            report.failures.push(`${theme} drawer focus escaped with ${key}`)
            break
          }
        }
      }
      await page.keyboard.press('Escape')
      await drawer.waitFor({ state: 'hidden' })
      try {
        await page.locator('[data-testid="shell-mobile-toggle"]:focus').waitFor({ timeout: 1000 })
      } catch {
        report.failures.push(`${theme} drawer did not restore trigger focus`)
      }
    }

    await page.getByText('جزئیات اتصال', { exact: true }).click()
    for (const mode of ['light', 'dark']) {
      const modeToggle = page.getByTestId('shell-theme-toggle')
      if (mode === 'dark') await modeToggle.click()
      await waitForTheme(page, mode)
      for (const [label, name] of [
        ['connection', 'متصل به ERPNext v15'],
        ['csrf', 'فعال (در حافظه فرار)']
      ]) {
        await checkContrast(report, `${mode} shell ${label}`,
          page.getByText(name, { exact: true }), { minFontSize: 12 })
      }
      await page.getByTestId('shell-command-btn').click()
      const palette = page.getByRole('dialog', { name: 'دسترسی سریع' })
      await palette.waitFor()
      await checkContrast(report, `${mode} palette placeholder`,
        palette.getByRole('textbox'), { placeholder: true })
      for (const [label, suffix] of [
        ['active', 'وضعیت نشست کاربری و پوسته اصلی سامانه'],
        ['inactive', 'فهرست و پروندهٔ مشتریان']
      ]) {
        await checkContrast(report, `${mode} palette ${label} description`,
          palette.getByText(suffix, { exact: true }))
      }
      await page.keyboard.press('Escape')
      await palette.waitFor({ state: 'hidden' })
      if (mode === 'dark') await modeToggle.click()
    }

    // Mobile drawer Light & Dark
    await page.setViewportSize({ width: 390, height: 844 })
    await waitForTheme(page, 'light')
    await page.getByTestId('shell-mobile-toggle').click()
    await page.waitForTimeout(300)
    report.appShellChecks.drawer.light = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]')
      if (!dlg) return null
      const cs = getComputedStyle(dlg)
      const img = dlg.querySelector('[data-slot="header"] img')
      return { bg: cs.backgroundColor, color: cs.color, hasHeaderLogo: Boolean(img) }
    })
    if (report.appShellChecks.drawer.light?.bg !== 'rgb(16, 35, 51)') {
      report.failures.push(`Light drawer bg mismatch: ${report.appShellChecks.drawer.light?.bg}`)
    }
    if (SAVE_SHOTS) {
      await page.screenshot({ path: path.join(OUT_DIR, 'foundation-drawer-light-390.png') })
    }
    await checkDrawerKeyboard('Light')

    await page.getByTestId('shell-theme-toggle').click()
    await waitForTheme(page, 'dark')
    await page.getByTestId('shell-mobile-toggle').click()
    await page.waitForTimeout(300)
    report.appShellChecks.drawer.dark = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]')
      if (!dlg) return null
      const cs = getComputedStyle(dlg)
      return { bg: cs.backgroundColor, color: cs.color }
    })
    if (report.appShellChecks.drawer.dark?.bg !== 'rgb(7, 16, 24)') {
      report.failures.push(`Dark drawer bg mismatch: ${report.appShellChecks.drawer.dark?.bg}`)
    }
    if (SAVE_SHOTS) {
      await page.screenshot({ path: path.join(OUT_DIR, 'foundation-drawer-dark-390.png') })
    }
    await checkDrawerKeyboard('Dark')

    // Switch back to Light, verify desktop collapse, Dark, Ctrl+K, logout
    await page.getByTestId('shell-theme-toggle').click()
    await page.setViewportSize({ width: 1440, height: 900 })
    await waitForTheme(page, 'light')
    await page.getByTestId('shell-collapse-btn').click()
    await page.waitForTimeout(200)
    report.appShellChecks.sidebar.collapsed = await page.evaluate(() => {
      const navLink = document.querySelector('[data-testid="shell-nav-link"]')
      const sidebar = navLink?.closest('[data-slot="root"]')
      const rect = sidebar?.getBoundingClientRect()
      return rect ? { x: rect.x, right: rect.right, width: rect.width, collapsed: sidebar?.getAttribute('data-collapsed') } : null
    })
    for (const name of ['میز کار', 'مرجع طراحی فرزام']) {
      if (!await page.getByRole('link', { name, exact: true }).isVisible()) {
        report.failures.push(`Collapsed sidebar link missing accessible name: ${name}`)
      }
    }
    await page.getByTestId('shell-collapse-btn').click()
    await page.waitForTimeout(150)
    await page.keyboard.press('Control+k')
    await page.waitForTimeout(200)
    report.appShellChecks.interactions.commandPaletteOpen = await page.locator('input[placeholder*="جستجو در منوهای فعال"]').isVisible()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
    await page.getByTestId('logout-btn').click()
    await page.waitForTimeout(250)
    report.appShellChecks.interactions.logoutRedirectUrl = page.url()
    if (!page.url().includes('/login?reason=logged_out')) {
      report.failures.push(`logout redirect mismatch: ${page.url()}`)
    }

    await ctx.close()
  }

  await browser.close()

  report.externalRequests = [...externalRequests]
  report.pageErrors = pageErrors
  if (report.externalRequests.length > 0) {
    report.failures.push(`Unexpected external requests detected: ${report.externalRequests.join(', ')}`)
  }
  if (report.pageErrors.length > 0) {
    report.failures.push(`Console pageErrors detected: ${report.pageErrors.join(' | ')}`)
  }

  console.log(JSON.stringify(report, null, 2))
  if (report.failures.length > 0) {
    process.exitCode = 1
  }
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
