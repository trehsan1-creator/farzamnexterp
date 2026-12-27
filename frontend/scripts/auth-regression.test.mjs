import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { authService } from '../src/services/authService.ts'
import {
  ACTIVE_NAV_ITEMS,
  APPROVED_MODULES_BLUEPRINT,
  filterNavByServerPermissions,
  REFERENCE_NAV_ITEMS
} from '../src/config/navigation.ts'
import { routes } from '../src/config/routes.ts'
import {
  advanceSessionGeneration,
  backendReachable,
  clearCsrfToken,
  ensureCsrfToken,
  frappeRequest,
  hasCsrfToken,
  onSessionExpired,
  setCsrfToken
} from '../src/services/frappeClient.ts'

globalThis.window = globalThis

const sessionPath = '/api/method/frappe.auth.get_logged_user'
const resourcePath = '/api/resource/User'
const logoutPath = '/api/method/logout'
const permissionDenied = () => Response.json({ exc_type: 'PermissionError' }, { status: 403 })
const activeSession = () => Response.json({ message: 'user@example.test' })
const offline = () => { throw new TypeError('Mock network failure') }
const invalidCsrf = () => Response.json({ exc_type: 'CSRFTokenError' }, { status: 400 })

afterEach(() => {
  clearCsrfToken()
})

test('Frappe reachability is unknown before the first request', () => {
  assert.equal(backendReachable.value, null)
})

test('Foundation prerequisite check resolves a Playwright override and blocks missing Chromium', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'farzam-playwright-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const fixture = join(temp, 'playwright.cjs')
  const script = fileURLToPath(new URL('./verify-foundation.mjs', import.meta.url))
  const check = () => spawnSync(process.execPath, [script, '--check-prerequisites'], {
    env: { ...process.env, PLAYWRIGHT_PATH: fixture },
    cwd: temp,
    encoding: 'utf8',
    timeout: 5000
  })

  writeFileSync(fixture, 'exports.chromium = { executablePath: () => process.execPath }')
  assert.equal(check().status, 0)
  writeFileSync(fixture, 'exports.chromium = { executablePath: () => __filename + ".missing" }')
  const blocked = check()
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /^BLOCKED Chromium not installed/)
})

function mockRequests(t, requests) {
  let next = 0
  const fetch = t.mock.method(globalThis, 'fetch', async (path, options) => {
    const request = requests[next++]
    assert.ok(request, 'Unexpected request')
    const [expectedPath, respond, method = 'GET'] = request
    assert.equal(path, expectedPath)
    assert.equal(options.method, method)
    assert.equal(options.credentials, 'include')
    return respond(options)
  })
  t.after(() => assert.equal(fetch.mock.callCount(), requests.length))
}

// Use the client clock and explicit body completion to avoid real-time sleeps.
function mockPendingBody(t, contentType = 'application/json') {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const reading = Promise.withResolvers()
  const body = Promise.withResolvers()
  mockRequests(t, [[resourcePath, ({ signal }) => {
    const read = () => {
      signal.addEventListener('abort', () => body.reject(signal.reason), { once: true })
      reading.resolve(signal)
      return body.promise
    }
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': contentType }),
      json: read,
      text: read
    }
  }]])
  const request = frappeRequest(resourcePath, { timeoutMs: 100 })
  return { request, reading: reading.promise, body }
}

test('A slow JSON body can finish before the deadline and clears the timer', async (t) => {
  const { request, reading, body } = mockPendingBody(t)
  const signal = await reading
  t.mock.timers.tick(80)
  assert.equal(signal.aborted, false)
  body.resolve({ data: [] })
  assert.deepEqual(await request, { data: [] })
  t.mock.timers.tick(100)
  assert.equal(signal.aborted, false)
})

for (const contentType of ['application/json', 'text/html']) {
  test(`An unfinished ${contentType} body times out after headers arrive`, async (t) => {
    const { request, reading } = mockPendingBody(t, contentType)
    const rejected = assert.rejects(request, { status: 0, kind: 'timeout' })
    const signal = await reading
    t.mock.timers.tick(100)
    assert.equal(signal.aborted, true)
    await rejected
  })
}

test('Waiting for response headers also times out', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  mockRequests(t, [[resourcePath, ({ signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })]])
  const rejected = assert.rejects(frappeRequest(resourcePath, { timeoutMs: 100 }), {
    status: 0, kind: 'timeout'
  })
  t.mock.timers.tick(100)
  await rejected
})

for (const [label, failure, kind] of [
  ['connection failure', new TypeError('Mock body transport failure'), 'network'],
  ['abort before the deadline', new DOMException('Mock cancellation', 'AbortError'), 'aborted']
]) {
  test(`Body ${label} is distinct from a timeout`, async (t) => {
    const { request, reading, body } = mockPendingBody(t)
    const rejected = assert.rejects(request, { status: 0, kind })
    const signal = await reading
    body.reject(failure)
    await rejected
    t.mock.timers.tick(100)
    assert.equal(signal.aborted, false)
  })
}

test('A complete response keeps normal JSON and HTTP error handling', async (t) => {
  mockRequests(t, [
    [resourcePath, () => Response.json({ data: [] })],
    [resourcePath, () => new Response('{', {
      status: 503,
      headers: { 'content-type': 'application/json' }
    })]
  ])
  assert.deepEqual(await frappeRequest(resourcePath), { data: [] })
  await assert.rejects(frappeRequest(resourcePath), { status: 503, kind: 'server' })
})

for (const [label, probe, expected] of [
  ['Permission error preserves an active session', activeSession, 0],
  ['Confirmed expiry invalidates the session once', permissionDenied, 1],
  ['Probe network failure preserves the session', offline, 0],
  ['Ambiguous probe 403 preserves the session', () => Response.json({}, { status: 403 }), 0],
  ['Guest response confirms expiry', () => Response.json({ message: 'Guest' }), 1]
]) {
  test(label, async (t) => {
    let invalidations = 0
    onSessionExpired(() => invalidations++)
    mockRequests(t, [[resourcePath, permissionDenied], [sessionPath, probe]])
    await assert.rejects(frappeRequest(resourcePath), {
      status: 403, kind: 'permission', excType: 'PermissionError'
    })
    assert.equal(invalidations, expected)
  })
}

for (const operation of ['login', 'logout']) {
  test(`${operation} can suppress automatic session probing`, async (t) => {
    let invalidations = 0
    onSessionExpired(() => invalidations++)
    const path = '/api/method/' + operation
    const unauthorized = () => Response.json({ exc_type: 'AuthenticationError' }, { status: 401 })
    mockRequests(t, [[path, unauthorized, 'POST']])
    await assert.rejects(frappeRequest(path, {
      method: 'POST', skipCsrf: true, suppressSessionExpired: true
    }), { status: 401, kind: 'auth' })
    assert.equal(invalidations, 0)
  })
}

for (const [label, response, expected] of [
  ['an active user', activeSession, 'user@example.test'],
  ['a confirmed guest', permissionDenied, null],
  ['a confirmed expired session', () => Response.json({ exc_type: 'SessionExpired' }, { status: 401 }), null],
  ['an ambiguous 401', () => Response.json({ exc_type: 'AuthenticationError' }, { status: 401 }), { status: 401 }],
  ['an ambiguous 403', () => Response.json({}, { status: 403 }), { status: 403 }],
  ['a malformed success', () => Response.json({ message: 42 }), { message: 'Unrecognized session response' }]
]) {
  test(`Session lookup distinguishes ${label} with one request`, async (t) => {
    mockRequests(t, [[sessionPath, response]])
    if (expected !== null && typeof expected === 'object') {
      await assert.rejects(authService.getLoggedUser(), expected)
    } else {
      assert.equal(await authService.getLoggedUser(), expected)
    }
  })
}

test('Logout accepts a valid Frappe JSON response', async (t) => {
  setCsrfToken('mock-token')
  mockRequests(t, [[logoutPath, options => {
    assert.equal(options.headers['X-Frappe-CSRF-Token'], 'mock-token')
    return Response.json({})
  }, 'POST']])
  await authService.logout()
})

test('Logout rejects when the CSRF retry cannot get a new token', async (t) => {
  setCsrfToken('mock-token')
  mockRequests(t, [
    [logoutPath, invalidCsrf, 'POST'],
    ['/__frappe/app', offline]
  ])
  await assert.rejects(authService.logout(), { kind: 'csrf' })
})

test('Logout retries once after a successful CSRF refresh', async (t) => {
  setCsrfToken('mock-token')
  mockRequests(t, [
    [logoutPath, invalidCsrf, 'POST'],
    ['/__frappe/app', () => new Response('frappe.csrf_token = "refreshed-token"')],
    [logoutPath, options => {
      assert.equal(options.headers['X-Frappe-CSRF-Token'], 'refreshed-token')
      return Response.json({})
    }, 'POST']
  ])
  await authService.logout()
})

for (const [label, probe, confirmed] of [
  ['permission denied with an active session', activeSession, false],
  ['permission denied with an ambiguous probe', () => Response.json({}, { status: 403 }), false],
  ['permission denied with an offline probe', offline, false],
  ['server confirms an expired session', permissionDenied, true]
]) {
  test(`Logout when ${label}`, async (t) => {
    setCsrfToken('mock-token')
    mockRequests(t, [[logoutPath, permissionDenied, 'POST'], [sessionPath, probe]])
    if (confirmed) {
      await authService.logout()
    } else {
      await assert.rejects(authService.logout(), { status: 403, kind: 'permission' })
    }
  })
}

test('Logout rejects a network failure', async (t) => {
  setCsrfToken('mock-token')
  mockRequests(t, [[logoutPath, offline, 'POST']])
  await assert.rejects(authService.logout(), { kind: 'network' })
})

test('Logout rejects an unexpected HTML success response', async (t) => {
  setCsrfToken('mock-token')
  mockRequests(t, [[logoutPath, () => new Response('<html></html>'), 'POST']])
  await assert.rejects(authService.logout(), { kind: 'unknown' })
})

const loginPath = '/api/method/login'
const newUser = () => Response.json({ message: 'new@example.test' })
const csrfPage = () => new Response('frappe.csrf_token = "mock-token"')

test('Login maps rejected credentials without including server details', async (t) => {
  mockRequests(t, [[loginPath, () => Response.json({
    exc_type: 'AuthenticationError', message: 'private server detail'
  }, { status: 401 }), 'POST']])
  await assert.rejects(authService.login('mock-user', 'mock-password'), {
    status: 401, kind: 'auth', excType: 'AuthenticationError',
    userMessage: 'نام کاربری یا رمز عبور نادرست است.'
  })
})

test('Login keeps network errors distinct from rejected credentials', async (t) => {
  mockRequests(t, [[loginPath, offline, 'POST']])
  await assert.rejects(authService.login('mock-user', 'mock-password'), {
    status: 0, kind: 'network', userMessage: /ارتباط با سرور ERPNext/
  })
})

for (const [label, respond, expected] of [
  ['unauthenticated', () => Response.json({
    exc_type: 'AuthenticationError', message: 'private server detail'
  }, { status: 401 }), {
    status: 401, kind: 'auth', excType: 'AuthenticationError',
    userMessage: 'احراز هویت برای این درخواست تأیید نشد.'
  }],
  ['permission', permissionDenied, {
    status: 403, kind: 'permission', excType: 'PermissionError',
    userMessage: 'دسترسی شما به این بخش مجاز نیست.'
  }],
  ['network', offline, {
    status: 0, kind: 'network', userMessage: /ارتباط با سرور ERPNext/
  }],
  ['server', () => Response.json({
    exc_type: 'InternalError', message: 'private server detail'
  }, { status: 500 }), {
    status: 500, kind: 'server', excType: 'InternalError',
    userMessage: /خطای داخلی در سرور ERPNext/
  }]
]) {
  test(`General API shows a safe Persian ${label} message`, async (t) => {
    mockRequests(t, [[resourcePath, respond]])
    await assert.rejects(frappeRequest(resourcePath, { suppressSessionExpired: true }), error => {
      for (const [field, value] of Object.entries(expected)) {
        if (value instanceof RegExp) assert.match(error[field], value)
        else assert.equal(error[field], value)
      }
      assert.doesNotMatch(error.message, /private server detail|نام کاربری/)
      return true
    })
  })
}

test('A delayed session check cannot restore the user after logout', async (t) => {
  const { useAuth } = await import('../src/composables/useAuth.ts')
  const delayed = Promise.withResolvers()
  setCsrfToken('mock-token')
  mockRequests(t, [
    [sessionPath, activeSession],
    [sessionPath, () => delayed.promise],
    ['/__frappe/app', csrfPage],
    [logoutPath, () => Response.json({}), 'POST']
  ])
  const auth = useAuth()
  await auth.initSession(true)
  const check = auth.verifySession()
  assert.equal(await auth.logout(), true)
  delayed.resolve(activeSession())
  assert.equal(await check, false)
  assert.equal(auth.user.value, null)
  assert.equal(auth.sessionNotice.value, 'logged_out')
  assert.equal(auth.checking.value, false)
})

test('A delayed initialization error cannot alter a newly logged-in session', async (t) => {
  const { useAuth } = await import('../src/composables/useAuth.ts')
  const delayed = Promise.withResolvers()
  mockRequests(t, [
    [sessionPath, () => delayed.promise],
    [loginPath, () => Response.json({}), 'POST'],
    ['/__frappe/app', csrfPage],
    [sessionPath, newUser]
  ])
  const auth = useAuth()
  const init = auth.initSession(true)
  assert.equal(await auth.login('new@example.test', 'mock-password'), true)
  delayed.reject(new TypeError('Mock network failure'))
  await init
  assert.equal(auth.user.value, 'new@example.test')
  assert.equal(auth.backendReachable.value, true)
  assert.equal(auth.initialized.value, true)
})

test('Concurrent login and failed logout are serialized and preserve the signed-in user', async (t) => {
  const { useAuth } = await import('../src/composables/useAuth.ts')
  const delayed = Promise.withResolvers()
  const started = Promise.withResolvers()
  mockRequests(t, [
    [loginPath, () => { started.resolve(); return delayed.promise }, 'POST'],
    ['/__frappe/app', csrfPage],
    [sessionPath, newUser],
    ['/__frappe/app', csrfPage],
    [logoutPath, offline, 'POST']
  ])
  const auth = useAuth()
  const login = auth.login('new@example.test', 'mock-password')
  const logout = auth.logout()
  await started.promise
  assert.equal(auth.submitting.value, true)
  assert.equal(await auth.verifySession(), false)
  delayed.resolve(Response.json({}))
  assert.equal(await login, true)
  assert.equal(await logout, false)
  assert.equal(auth.user.value, 'new@example.test')
  assert.equal(auth.sessionNotice.value, null)
  assert.ok(auth.authError.value)
  assert.equal(auth.submitting.value, false)
})

test('An expiry probe from the old session cannot invalidate a new login', async (t) => {
  const { useAuth, registerSessionExpiredRedirect } = await import('../src/composables/useAuth.ts')
  const delayed = Promise.withResolvers()
  const started = Promise.withResolvers()
  let redirects = 0
  registerSessionExpiredRedirect(() => redirects++)
  setCsrfToken('mock-token')
  mockRequests(t, [
    [sessionPath, activeSession],
    [resourcePath, permissionDenied],
    [sessionPath, () => { started.resolve(); return delayed.promise }],
    [loginPath, () => Response.json({}), 'POST'],
    ['/__frappe/app', csrfPage],
    [sessionPath, newUser]
  ])
  const auth = useAuth()
  await auth.initSession(true)
  const request = assert.rejects(frappeRequest(resourcePath), { status: 403 })
  await started.promise
  assert.equal(await auth.login('new@example.test', 'mock-password'), true)
  delayed.resolve(permissionDenied())
  await request
  assert.equal(auth.user.value, 'new@example.test')
  assert.equal(redirects, 0)
})

test('Concurrent CSRF reads and refreshes share one request', async (t) => {
  const delayed = Promise.withResolvers()
  setCsrfToken('stale-token')
  mockRequests(t, [['/__frappe/app', () => delayed.promise]])
  const refresh = ensureCsrfToken(true)
  const read = ensureCsrfToken()
  const secondRefresh = ensureCsrfToken(true)
  delayed.resolve(csrfPage())
  assert.deepEqual(await Promise.all([refresh, read, secondRefresh]), Array(3).fill('mock-token'))
  assert.equal(await ensureCsrfToken(), 'mock-token')
})

test('Clearing a pending token aborts it and a late response cannot replace the new token', async (t) => {
  const old = Promise.withResolvers()
  const fresh = Promise.withResolvers()
  let oldSignal
  mockRequests(t, [
    ['/__frappe/app', options => {
      oldSignal = options.signal
      return old.promise
    }],
    ['/__frappe/app', () => fresh.promise]
  ])
  const before = ensureCsrfToken()
  clearCsrfToken()
  assert.equal(oldSignal.aborted, true)
  assert.equal(hasCsrfToken(), false)
  const after = ensureCsrfToken()
  old.resolve(new Response('frappe.csrf_token = "old-token"'))
  assert.equal(await before, null)
  const joined = ensureCsrfToken()
  fresh.resolve(csrfPage())
  assert.deepEqual(await Promise.all([after, joined]), ['mock-token', 'mock-token'])
})

test('A session generation change invalidates both cached tokens and late Website User tokens', async (t) => {
  const fallbackStarted = Promise.withResolvers()
  const fallback = Promise.withResolvers()
  setCsrfToken('previous-session')
  advanceSessionGeneration()
  assert.equal(hasCsrfToken(), false)
  mockRequests(t, [
    ['/__frappe/app', permissionDenied],
    ['/__frappe/me', options => {
      fallbackStarted.resolve(options.signal)
      return fallback.promise
    }],
    ['/__frappe/app', csrfPage]
  ])
  const obsolete = ensureCsrfToken()
  const signal = await fallbackStarted.promise
  advanceSessionGeneration()
  assert.equal(signal.aborted, true)
  assert.equal(await ensureCsrfToken(), 'mock-token')
  fallback.resolve(new Response('frappe.csrf_token = "obsolete-me-token"'))
  assert.equal(await obsolete, null)
  assert.equal(await ensureCsrfToken(), 'mock-token')
})

test('Unsafe request is never sent when token acquisition fails', async (t) => {
  mockRequests(t, [['/__frappe/app', offline]])
  await assert.rejects(frappeRequest(resourcePath, { method: 'POST' }), { kind: 'csrf', status: 0 })
  assert.equal(hasCsrfToken(), false)
})

test('A Website User can log out with the token from the fallback page', async (t) => {
  mockRequests(t, [
    ['/__frappe/app', permissionDenied],
    ['/__frappe/me', csrfPage],
    [logoutPath, options => {
      assert.equal(options.headers['X-Frappe-CSRF-Token'], 'mock-token')
      return Response.json({})
    }, 'POST']
  ])
  await authService.logout()
  assert.equal(hasCsrfToken(), false)
})

test('A write waiting on an old generation never reaches the server', async (t) => {
  const delayed = Promise.withResolvers()
  mockRequests(t, [['/__frappe/app', () => delayed.promise]])
  const failure = assert.rejects(frappeRequest(resourcePath, { method: 'PATCH' }), { kind: 'csrf' })
  advanceSessionGeneration()
  delayed.resolve(csrfPage())
  await failure
  assert.equal(hasCsrfToken(), false)
})

test('An expired session without a CSRF token can confirm logout without sending a write', async (t) => {
  mockRequests(t, [
    ['/__frappe/app', permissionDenied],
    ['/__frappe/me', permissionDenied],
    [sessionPath, permissionDenied]
  ])
  await authService.logout()
})

test('An active session with no CSRF token remains a failed logout', async (t) => {
  mockRequests(t, [
    ['/__frappe/app', offline],
    [sessionPath, activeSession]
  ])
  await assert.rejects(authService.logout(), { kind: 'csrf', status: 0 })
})

function createSessionTestRouter(guard) {
  const component = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component },
      { path: '/login', component, meta: { guestOnly: true } },
      { path: '/app', component, meta: { requiresAuth: true } }
    ]
  })
  router.beforeEach(guard)
  return router
}

test('Protected navigation reuses a fresh result and rejects a confirmed guest at the deadline', async (t) => {
  const { sessionRouteGuard, useAuth } = await import('../src/composables/useAuth.ts')
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const router = createSessionTestRouter(sessionRouteGuard)
  const auth = useAuth()
  setCsrfToken('mock-token')
  mockRequests(t, [[sessionPath, activeSession], [sessionPath, permissionDenied]])

  await auth.initSession(true)
  now += 59_999
  await router.push('/app')
  assert.equal(router.currentRoute.value.path, '/app')
  now += 1
  await router.push('/app?view=recent')
  assert.equal(router.currentRoute.value.path, '/login')
  assert.equal(auth.sessionStatus.value, 'guest')
})

test('An expired cache stays unknown during a network failure and recovers on retry', async (t) => {
  const { sessionRouteGuard, useAuth } = await import('../src/composables/useAuth.ts')
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const router = createSessionTestRouter(sessionRouteGuard)
  const auth = useAuth()
  setCsrfToken('mock-token')
  mockRequests(t, [[sessionPath, activeSession], [sessionPath, offline], [sessionPath, activeSession]])

  await auth.initSession(true)
  now += 60_000
  await router.push('/app')
  assert.equal(router.currentRoute.value.query.reason, 'session_unavailable')
  assert.equal(auth.sessionStatus.value, 'unknown')
  assert.equal(auth.user.value, 'user@example.test')
  await router.push('/app')
  assert.equal(router.currentRoute.value.path, '/app')
  assert.equal(auth.sessionStatus.value, 'authenticated')
})

test('Concurrent guarded navigations and a manual check share one stale-session probe', async (t) => {
  const { sessionRouteGuard, useAuth } = await import('../src/composables/useAuth.ts')
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const router = createSessionTestRouter(sessionRouteGuard)
  const otherRouter = createSessionTestRouter(sessionRouteGuard)
  const auth = useAuth()
  const started = Promise.withResolvers()
  const response = Promise.withResolvers()
  setCsrfToken('mock-token')
  mockRequests(t, [
    [sessionPath, activeSession],
    [sessionPath, () => { started.resolve(); return response.promise }]
  ])

  await auth.initSession(true)
  now += 60_000
  const guarded = router.push('/app')
  await started.promise
  const otherGuarded = otherRouter.push('/app')
  const manual = auth.verifySession()
  response.resolve(activeSession())
  await Promise.all([guarded, otherGuarded])
  assert.equal(await manual, true)
  assert.equal(router.currentRoute.value.path, '/app')
  assert.equal(otherRouter.currentRoute.value.path, '/app')
})

test('Public navigation skips the session probe during an outage and protected navigation retries after recovery', async (t) => {
  const { sessionRouteGuard, useAuth } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  mockRequests(t, [
    [sessionPath, offline],
    [sessionPath, offline],
    [sessionPath, newUser],
    ['/__frappe/app', csrfPage]
  ])
  await auth.initSession(true)
  assert.equal(auth.sessionStatus.value, 'unknown')
  const router = createSessionTestRouter(sessionRouteGuard)
  await router.push('/')
  assert.equal(router.currentRoute.value.path, '/')
  await router.push('/app?view=recent')
  assert.equal(router.currentRoute.value.path, '/login')
  assert.equal(router.currentRoute.value.query.redirect, '/app?view=recent')
  assert.equal(router.currentRoute.value.query.reason, 'session_unavailable')
  assert.equal(auth.sessionStatus.value, 'unknown')
  await router.push('/app?view=recent')
  assert.equal(router.currentRoute.value.fullPath, '/app?view=recent')
  assert.equal(auth.sessionStatus.value, 'authenticated')
})

test('An offline recheck retains the user without granting access to a protected route', async (t) => {
  const { sessionRouteGuard, useAuth, registerSessionExpiredRedirect } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  const router = createSessionTestRouter(sessionRouteGuard)
  let expirations = 0
  registerSessionExpiredRedirect(() => expirations++)
  mockRequests(t, [
    [sessionPath, activeSession],
    ['/__frappe/app', csrfPage],
    [sessionPath, offline],
    [sessionPath, offline],
    [sessionPath, activeSession]
  ])
  await auth.initSession(true)
  assert.equal(await auth.verifySession(), false)
  assert.equal(auth.user.value, 'user@example.test')
  assert.equal(auth.sessionStatus.value, 'unknown')
  assert.equal(auth.isAuthenticated.value, false)
  assert.equal(expirations, 0)
  await router.push('/app')
  assert.equal(router.currentRoute.value.path, '/login')
  assert.equal(await auth.verifySession(), true)
  assert.equal(auth.sessionStatus.value, 'authenticated')
  await router.push('/app')
  assert.equal(router.currentRoute.value.path, '/app')
})

test('Confirmed guest access redirects without labeling it an outage', async (t) => {
  const { sessionRouteGuard, useAuth } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  mockRequests(t, [[sessionPath, permissionDenied]])
  await auth.initSession(true)
  assert.equal(auth.sessionStatus.value, 'guest')
  assert.equal(auth.user.value, null)
  const router = createSessionTestRouter(sessionRouteGuard)
  await router.push('/app')
  assert.equal(router.currentRoute.value.path, '/login')
  assert.equal(router.currentRoute.value.query.reason, undefined)
})

test('An ambiguous 403 or malformed success does not confirm a guest session', async (t) => {
  const { useAuth } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  mockRequests(t, [
    [sessionPath, () => Response.json({}, { status: 403 })],
    [sessionPath, () => Response.json({})]
  ])
  await auth.initSession(true)
  assert.equal(auth.sessionStatus.value, 'unknown')
  await auth.initSession()
  assert.equal(auth.sessionStatus.value, 'unknown')
  assert.equal(auth.initialized.value, false)
})

test('CSRF readiness follows on-demand acquisition, refresh and cache clearing', async (t) => {
  const { useAuth } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  const delayedRefresh = Promise.withResolvers()
  mockRequests(t, [
    [sessionPath, activeSession],
    ['/__frappe/app', offline],
    ['/__frappe/app', csrfPage],
    [resourcePath, options => {
      assert.equal(options.headers['X-Frappe-CSRF-Token'], 'mock-token')
      return Response.json({})
    }, 'POST'],
    ['/__frappe/app', () => delayedRefresh.promise]
  ])
  await auth.initSession(true)
  assert.equal(auth.csrfReady.value, false)
  await frappeRequest(resourcePath, { method: 'POST' })
  assert.equal(auth.csrfReady.value, true)
  const refresh = ensureCsrfToken(true)
  assert.equal(auth.csrfReady.value, false)
  delayedRefresh.resolve(csrfPage())
  await refresh
  assert.equal(auth.csrfReady.value, true)
  clearCsrfToken()
  assert.equal(auth.csrfReady.value, false)
})

for (const [label, requests, endSession, notice, redirect] of [
  ['initialization', [[sessionPath, permissionDenied]], auth => auth.initSession(true), null, 0],
  ['manual check', [[sessionPath, permissionDenied]], auth => auth.verifySession(), 'expired', 1],
  ['confirmed API expiry', [[resourcePath, permissionDenied], [sessionPath, permissionDenied]],
    () => assert.rejects(frappeRequest(resourcePath), { status: 403 }), 'expired', 1],
  ['logout', [['/__frappe/app', csrfPage], [logoutPath, () => Response.json({}), 'POST']],
    auth => auth.logout(), 'logged_out', 0]
]) {
  test(`Session cleanup clears identity and CSRF after ${label}`, async (t) => {
    const { useAuth, registerSessionExpiredRedirect } = await import('../src/composables/useAuth.ts')
    const auth = useAuth()
    let redirects = 0
    registerSessionExpiredRedirect(() => redirects++)
    t.after(() => registerSessionExpiredRedirect(() => {}))
    auth.clearFeedback()
    setCsrfToken('mock-token')
    mockRequests(t, [[sessionPath, activeSession], ...requests])
    await auth.initSession(true)
    assert.equal(auth.user.value, 'user@example.test')
    assert.equal(auth.csrfReady.value, true)
    await endSession(auth)
    assert.equal(auth.sessionStatus.value, 'guest')
    assert.equal(auth.user.value, null)
    assert.equal(auth.fullName.value, null)
    assert.equal(auth.csrfReady.value, false)
    assert.equal(hasCsrfToken(), false)
    assert.equal(auth.sessionNotice.value, notice)
    assert.equal(auth.checking.value, false)
    assert.equal(redirects, redirect)
  })
}

test('The shared connection label tracks Frappe responses independently of authentication', async (t) => {
  const { useAuth } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  mockRequests(t, [
    [sessionPath, permissionDenied],
    [resourcePath, offline],
    [resourcePath, () => new Response('<html></html>')],
    [resourcePath, () => Response.json({}, { status: 502 })],
    [resourcePath, () => Response.json({ data: [] })]
  ])
  await auth.initSession(true)
  assert.equal(auth.sessionStatus.value, 'guest')
  assert.match(auth.backendConnectionLabel.value, /^متصل/)
  await assert.rejects(frappeRequest(resourcePath), { kind: 'network' })
  assert.equal(auth.backendConnectionLabel.value, 'ERPNext آفلاین')
  await frappeRequest(resourcePath)
  assert.equal(auth.backendConnectionLabel.value, 'وضعیت اتصال نامشخص')
  await assert.rejects(frappeRequest(resourcePath), { status: 502 })
  assert.equal(auth.backendConnectionLabel.value, 'ERPNext آفلاین')
  await frappeRequest(resourcePath)
  assert.match(auth.backendConnectionLabel.value, /^متصل/)
  assert.equal(auth.sessionStatus.value, 'guest')
})

test('An older response cannot overwrite newer evidence of connectivity', async (t) => {
  const delayed = Promise.withResolvers()
  mockRequests(t, [
    [resourcePath, () => delayed.promise],
    [resourcePath, () => Response.json({})]
  ])
  const older = assert.rejects(frappeRequest(resourcePath), { kind: 'network' })
  await frappeRequest(resourcePath)
  delayed.reject(new TypeError('Mock network failure'))
  await older
  assert.equal(backendReachable.value, true)
})

test('Named navigation destinations resolve against the application routes', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes })
  for (const item of [...ACTIVE_NAV_ITEMS, ...REFERENCE_NAV_ITEMS]) {
    assert.ok(router.hasRoute(item.to.name))
    assert.equal(router.resolve(item.to).matched.length, 1)
  }
  assert.deepEqual(ACTIVE_NAV_ITEMS.map(item => router.resolve(item.to).path), [
    '/app', '/app/customers', '/app/suppliers', '/app/items', '/app/contracts', '/app/purchasing', '/app/inventory', '/app/sales', '/app/treasury', '/app/accounting', '/app/hr', '/app/reports', '/app/settings'
  ])
  assert.equal(router.resolve({ name: 'settings-section', params: { section: 'organization' } }).path, '/app/settings/organization')
  assert.equal(router.resolve({ name: 'hr-employee-record', params: { id: 'HR-EMP-00001' } }).path, '/app/hr/employees/HR-EMP-00001')
  assert.equal(router.resolve({ name: 'sales-record', params: { id: 'new' } }).path, '/app/sales/new')
  assert.equal(router.resolve({ name: 'inventory-item-record', params: { id: 'ITEM-1' } }).path, '/app/inventory/items/ITEM-1')
  assert.equal(
    router.resolve({ name: 'inventory-operation', params: { kind: 'receipt', id: 'new' } }).path,
    '/app/inventory/operations/receipt/new'
  )
  assert.equal(router.resolve({ name: 'purchase-record', params: { id: 'new' } }).path, '/app/purchasing/new')
  assert.equal(router.resolve('/app/purchasing/orders').matched[0].redirect, '/app/purchasing')
  assert.equal(router.resolve('/app/purchasing/orders/TEST-PO').matched[0].redirect, '/app/purchasing')
  assert.equal(router.resolve('/app/purchasing/receipts').matched[0].redirect, '/app/purchasing')
  assert.equal(router.resolve('/app/purchasing/receipts/TEST-PR').matched[0].redirect, '/app/purchasing')
  assert.equal(router.resolve('/app/purchasing/invoices').matched[0].redirect, '/app/purchasing')
  const invoiceRedirect = router.resolve('/app/purchasing/invoices/TEST-PI').matched[0].redirect
  assert.equal(typeof invoiceRedirect, 'function')
  assert.deepEqual(invoiceRedirect({ params: { id: 'TEST-PI' } }), { name: 'purchase-record', params: { id: 'TEST-PI' } })
  assert.deepEqual(REFERENCE_NAV_ITEMS.map(item => router.resolve(item.to).path), ['/'])
  assert.equal(router.resolve({ name: 'login' }).path, '/login')
  assert.equal(router.resolve('/playground').matched[0].redirect, '/')
  const activeIds = new Set(ACTIVE_NAV_ITEMS.map(item => item.id))
  assert.ok(APPROVED_MODULES_BLUEPRINT.every(module => !activeIds.has(module.id)))

  const protectedItem = { ...ACTIVE_NAV_ITEMS[0], id: 'restricted', permissionKey: 'example' }
  assert.deepEqual(filterNavByServerPermissions([...ACTIVE_NAV_ITEMS, protectedItem], null), [ACTIVE_NAV_ITEMS[0]])
  assert.deepEqual(filterNavByServerPermissions(ACTIVE_NAV_ITEMS, new Set(['Customer'])), ACTIVE_NAV_ITEMS.slice(0, 2))
  assert.deepEqual(filterNavByServerPermissions(ACTIVE_NAV_ITEMS, new Set(['Supplier'])), [ACTIVE_NAV_ITEMS[0], ACTIVE_NAV_ITEMS[2]])
  assert.deepEqual(filterNavByServerPermissions(ACTIVE_NAV_ITEMS, new Set(['Item'])), [ACTIVE_NAV_ITEMS[0], ACTIVE_NAV_ITEMS[3]])
  assert.deepEqual(filterNavByServerPermissions(ACTIVE_NAV_ITEMS, new Set(['Purchase Invoice'])).map(item => item.id),
    ['workspace', 'purchasing'])
  assert.deepEqual(filterNavByServerPermissions(ACTIVE_NAV_ITEMS, new Set(['Purchase Order', 'Purchase Receipt'])).map(item => item.id),
    ['workspace'])
  assert.deepEqual(filterNavByServerPermissions([protectedItem], new Set(['example'])), [protectedItem])
})

test('Named navigation respects the guard and resolves the active URL with a query', async (t) => {
  const { sessionRouteGuard, useAuth } = await import('../src/composables/useAuth.ts')
  const auth = useAuth()
  mockRequests(t, [[sessionPath, permissionDenied], [sessionPath, activeSession], ['/__frappe/app', csrfPage]])
  // Keep the real route names, URLs and guard metadata without loading Vue SFCs in Node.
  const router = createRouter({
    history: createMemoryHistory(),
    routes: routes.map(route => 'component' in route ? { ...route, component: { render: () => null } } : route)
  })
  router.beforeEach(sessionRouteGuard)
  await auth.initSession(true)
  await router.push(ACTIVE_NAV_ITEMS[0].to)
  assert.equal(router.currentRoute.value.name, 'login')
  assert.equal(router.currentRoute.value.query.redirect, '/app')
  await auth.initSession(true)
  await router.push({ ...ACTIVE_NAV_ITEMS[0].to, query: { view: 'recent' } })
  assert.equal(router.currentRoute.value.path, router.resolve(ACTIVE_NAV_ITEMS[0].to).path)
  assert.equal(router.currentRoute.value.fullPath, '/app?view=recent')
  await router.push(REFERENCE_NAV_ITEMS[0].to)
  assert.equal(router.currentRoute.value.fullPath, '/')
})
