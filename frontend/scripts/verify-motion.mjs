import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const base = new URL(process.env.FARZAM_VERIFY_URL || 'http://127.0.0.1:5173').origin

function playwright() {
  for (const candidate of [process.env.PLAYWRIGHT_PATH, 'playwright', join(homedir(), 'node_modules', 'playwright')]) {
    if (!candidate) continue
    try { return require(candidate) } catch { /* use the existing browser tooling */ }
  }
  throw new Error('BLOCKED Playwright unavailable')
}

async function settledTheme(page, theme) {
  await page.waitForFunction(mode => document.documentElement.classList.contains(mode)
    && !document.documentElement.hasAttribute('data-fz-theme-motion')
    && localStorage.getItem('farzam-playground-theme') === mode, theme)
}

async function testTheme(browser, preference, fallback = false) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: preference })
  try {
    await context.addInitScript(disableNative => {
      localStorage.setItem('farzam-playground-theme', 'light')
      if (disableNative) Object.defineProperty(document, 'startViewTransition', { value: undefined })
      window.motionEvidence = { starts: 0, ready: [], modes: [] }
      const start = document.startViewTransition?.bind(document)
      if (start) {
        document.startViewTransition = update => {
          window.motionEvidence.starts++
          const transition = start(update)
          transition.ready.then(() => {
            const duration = getComputedStyle(document.documentElement, '::view-transition-group(root)').animationDuration
            const textDuration = getComputedStyle(document.querySelector('[data-testid="forgot-link"]')).transitionDuration
            window.motionEvidence.ready.push({ duration, textDuration })
          }, () => {})
          return transition
        }
      }
      new MutationObserver(records => {
        for (const record of records) {
          const kind = record.target.dataset?.fzThemeMotion
          if (kind) window.motionEvidence.modes.push(kind)
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-fz-theme-motion'] })
    }, fallback)
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${base}/login`)
    const light = page.getByRole('button', { name: 'حالت روشن', exact: true })
    const dark = page.getByRole('button', { name: 'حالت تاریک', exact: true })
    const input = page.getByRole('textbox', { name: /نام کاربری یا ایمیل/ })
    await input.fill('motion@example.invalid')
    await settledTheme(page, 'light')
    await dark.click()
    if (fallback) {
      const colorTransitions = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="login-card"]')).transitionDuration)
      assert.equal(colorTransitions, '0.32s')
    }
    await settledTheme(page, 'dark')
    assert.equal(await dark.getAttribute('aria-pressed'), 'true')
    assert.equal(await dark.evaluate(element => element === document.activeElement), true)
    await light.click()
    await settledTheme(page, 'light')
    assert.equal(await input.inputValue(), 'motion@example.invalid')
    const evidence = await page.evaluate(() => window.motionEvidence)
    if (preference === 'reduce') {
      assert.equal(evidence.starts, 0)
      assert.deepEqual(evidence.modes, [])
    } else if (fallback) {
      assert.equal(evidence.starts, 0)
      assert.ok(evidence.modes.includes('fallback'))
    } else {
      assert.equal(evidence.starts, 2)
      assert.deepEqual(evidence.ready, [
        { duration: '0.32s', textDuration: '0s' },
        { duration: '0.32s', textDuration: '0s' }
      ])
      await dark.evaluate(element => {
        element.click()
        document.querySelector('[aria-label="حالت روشن"]').click()
        element.click()
      })
      await settledTheme(page, 'dark')
    }
    assert.deepEqual(errors, [])
    console.log(`PASS theme switching ${fallback ? 'CSS fallback' : preference}`)
  } finally {
    await context.close()
  }
}

async function expectAnimation(locator, name, duration) {
  await locator.waitFor()
  const style = await locator.evaluate(element => {
    const { animationName, animationDuration } = getComputedStyle(element)
    return { animationName, animationDuration }
  })
  if (name) assert.equal(style.animationName, name)
  assert.equal(style.animationDuration, duration)
}

async function testControls(browser, width, preference) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: preference })
  const reduced = preference === 'reduce'
  try {
    await context.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('.get_logged_user')) return route.fulfill({ json: { message: 'motion@example.invalid' } })
      if (path.endsWith('.has_permission')) return route.fulfill({ json: { message: { has_permission: true } } })
      if (path.startsWith('/api/resource/Global%20Defaults')) return route.fulfill({ json: { data: { default_company: 'شرکت آزمایشی' } } })
      if (path.startsWith('/api/resource/Company/')) return route.fulfill({ json: { data: { name: 'شرکت آزمایشی', default_currency: 'IRR' } } })
      if (path.endsWith('.get_list')) return route.fulfill({ json: { message: [] } })
      if (path.endsWith('.get_count')) return route.fulfill({ json: { message: 0 } })
      return route.fulfill({ json: { message: 'pong' } })
    })
    await context.route('**/__frappe/app', route => route.fulfill({ contentType: 'text/html', body: '<script>frappe.csrf_token = "motion-test";</script>' }))
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    if (width < 768) {
      await page.goto(`${base}/app/contracts`)
      const menu = page.getByTestId('mobile-nav-menu')
      await menu.click()
      const drawer = page.getByRole('dialog', { name: 'ناوبری Farzam Next ERP' })
      await expectAnimation(drawer, null, reduced ? '0s' : '0.28s')
      await page.keyboard.press('Escape')
      await drawer.waitFor({ state: 'hidden' })
      await page.waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'mobile-nav-menu')
      await page.getByTestId('create-contract').click()
      const form = page.getByRole('dialog', { name: 'ثبت قرارداد جدید' })
      await expectAnimation(form, 'fz-popup-in', reduced ? '0s' : '0.2s')
      await form.getByRole('button', { name: 'اطلاعات تکمیلی' }).click()
      const section = form.getByRole('group', { name: 'الگو، شرایط و سند مرتبط' })
      await section.waitFor()
      if (reduced) assert.equal(await section.evaluate(el => el.getAnimations().length), 0)
      await form.getByRole('button', { name: /تاریخ شروع/ }).click()
      const calendar = page.getByRole('region', { name: 'تقویم شمسی' })
      await expectAnimation(calendar.locator('..'), 'fz-popup-in', reduced ? '0s' : '0.2s')
    } else {
      await page.goto(`${base}/app`)
      await page.getByTestId('shell-theme-toggle').click()
      await settledTheme(page, 'dark')
      const nav = page.getByTestId('shell-nav-link').filter({ hasText: 'قراردادها' })
      await nav.click()
      await page.getByTestId('contracts-page').waitFor()
      assert.equal(await nav.getAttribute('aria-current'), 'page')
      await page.getByTestId('shell-command-btn').click()
      const palette = page.getByRole('dialog', { name: 'دسترسی سریع' })
      await expectAnimation(palette, 'fz-popup-in', '0.2s')
      await page.keyboard.press('Escape')
      await palette.waitFor({ state: 'hidden' })

      await page.getByTestId('shell-nav-link').filter({ hasText: 'خزانه‌داری' }).click()
      await page.getByTestId('treasury-tab-accounts').click()
      await expectAnimation(page.getByRole('tabpanel', { name: 'حساب‌ها و صندوق' }), 'fz-reveal-in', '0.2s')
      await page.getByTestId('treasury-tab-payments').click()
      await expectAnimation(page.getByRole('tabpanel', { name: 'دریافت و پرداخت' }), 'fz-reveal-in', '0.2s')
    }
    assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    assert.deepEqual(errors, [])
    console.log(`PASS workspace motion at ${width}px ${preference}`)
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
  await testTheme(browser, 'no-preference')
  await testTheme(browser, 'no-preference', true)
  await testTheme(browser, 'reduce')
  await testControls(browser, 1440, 'no-preference')
  await testControls(browser, 390, 'no-preference')
  await testControls(browser, 320, 'reduce')
  console.log('PASS overall')
} catch (error) {
  console.error(error.message.startsWith('BLOCKED') ? error.message : `FAIL ${error.stack}`)
  process.exitCode = error.message.startsWith('BLOCKED') ? 2 : 1
} finally {
  await browser?.close()
}
