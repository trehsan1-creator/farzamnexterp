/**
 * Shared Frappe v15 HTTP client for Farzam Next ERP.
 *
 * Security invariants:
 * - Relies strictly on Frappe server-side cookie sessions (`credentials: 'include'`).
 * - Keeps CSRF tokens in module memory only (never localStorage / sessionStorage).
 * - Never logs passwords, session cookies, or CSRF tokens.
 */

import { readonly, shallowRef } from 'vue'

export type FrappeErrorKind =
  | 'auth'
  | 'permission'
  | 'csrf'
  | 'rate_limit'
  | 'server'
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'validation'
  | 'unknown'

export class FrappeApiError extends Error {
  readonly status: number
  readonly kind: FrappeErrorKind
  readonly excType?: string
  readonly userMessage: string

  constructor(params: {
    status: number
    kind: FrappeErrorKind
    userMessage: string
    excType?: string
    technicalMessage?: string
  }) {
    super(params.technicalMessage ?? params.userMessage)
    this.name = 'FrappeApiError'
    this.status = params.status
    this.kind = params.kind
    this.excType = params.excType
    this.userMessage = params.userMessage
  }
}

export interface FrappeRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: Record<string, unknown> | FormData
  headers?: Record<string, string>
  timeoutMs?: number
  /** Skip attaching X-Frappe-CSRF-Token (e.g. unauthenticated login request) */
  skipCsrf?: boolean
  /** Skip session validation and expiry notification for this request */
  suppressSessionExpired?: boolean
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// Held strictly in volatile JS memory — cleared on logout, expiration, or page reload.
const inMemoryCsrfToken = shallowRef<string | null>(null)
let csrfInflight: { controller: AbortController, promise: Promise<string | null> } | null = null
let csrfRevision = 0
let sessionExpiredHandler: (() => void) | null = null
let sessionGeneration = 0
const reachability = shallowRef<boolean | null>(null)
export const backendReachable = readonly(reachability)
let requestSequence = 0
let latestReachabilitySample = 0

export function getSessionGeneration(): number {
  return sessionGeneration
}

export function advanceSessionGeneration(): void {
  sessionGeneration++
  clearCsrfToken()
}

export function setCsrfToken(token: string | null): void {
  clearCsrfToken()
  inMemoryCsrfToken.value = token && token !== 'None' ? token : null
}

export function clearCsrfToken(): void {
  csrfRevision++
  inMemoryCsrfToken.value = null
  const pending = csrfInflight
  csrfInflight = null
  pending?.controller.abort()
}

export function hasCsrfToken(): boolean {
  return Boolean(inMemoryCsrfToken.value)
}

export function onSessionExpired(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

async function fetchCsrfFromHtml(path: string, signal: AbortSignal): Promise<{ status: number, token: string | null }> {
  const response = await fetch(path, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'text/html' },
    signal
  })
  if (!response.ok) {
    return { status: response.status, token: null }
  }
  const html = await response.text()
  const match = html.match(/frappe\.csrf_token\s*=\s*"([^"]+)"/)
  const token = match?.[1]
  return {
    status: response.status,
    token: token && token !== 'None' ? token : null
  }
}

/**
 * Retrieves the active session CSRF token from Frappe's standard /app HTML page
 * (works for Administrator and all non-Admin System Users; also generates/commits
 * the token if missing). Falls back to /__frappe/me on 403 so Website Users can
 * read an existing session token without weakening Frappe CSRF protection.
 */
export async function ensureCsrfToken(forceRefresh = false): Promise<string | null> {
  if (csrfInflight) {
    return csrfInflight.promise
  }
  if (!forceRefresh && inMemoryCsrfToken.value) {
    return inMemoryCsrfToken.value
  }
  if (forceRefresh) clearCsrfToken()
  const revision = csrfRevision
  const controller = new AbortController()
  const isCurrent = () => revision === csrfRevision && !controller.signal.aborted
  const promise = (async () => {
    const timer = window.setTimeout(() => controller.abort(), 12000)
    try {
      let result = await fetchCsrfFromHtml('/__frappe/app', controller.signal)
      if (!isCurrent()) return null
      if (result.status === 403) {
        result = await fetchCsrfFromHtml('/__frappe/me', controller.signal)
        if (!isCurrent()) return null
      }
      inMemoryCsrfToken.value = result.token
      return result.token
    } catch {
      return null
    } finally {
      window.clearTimeout(timer)
      if (revision === csrfRevision) csrfInflight = null
    }
  })()

  csrfInflight = { controller, promise }
  return promise
}

interface FrappeErrorPayload {
  exc_type?: string
  message?: string
  _server_messages?: string
}

function classifyError(status: number, payload: FrappeErrorPayload | null): FrappeApiError {
  const excType = payload?.exc_type

  if (excType === 'CSRFTokenError') {
    return new FrappeApiError({
      status,
      kind: 'csrf',
      excType,
      userMessage: 'نشست امنیتی (CSRF) نامعتبر یا منقضی است. لطفاً صفحه را تازه‌سازی کنید.'
    })
  }

  if (status === 403 || excType === 'PermissionError') {
    return new FrappeApiError({
      status,
      kind: 'permission',
      excType,
      userMessage: 'دسترسی شما به این بخش مجاز نیست.'
    })
  }

  if (status === 401 || excType === 'AuthenticationError' || excType === 'SessionExpired') {
    return new FrappeApiError({
      status,
      kind: 'auth',
      excType,
      userMessage: 'احراز هویت برای این درخواست تأیید نشد.'
    })
  }

  if (status === 429) {
    return new FrappeApiError({
      status,
      kind: 'rate_limit',
      excType,
      userMessage: 'تعداد تلاش‌ها بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.'
    })
  }

  if (status >= 500) {
    return new FrappeApiError({
      status,
      kind: 'server',
      excType,
      userMessage: 'خطای داخلی در سرور ERPNext رخ داد. لطفاً وضعیت سرویس را بررسی کنید.'
    })
  }

  if (status === 400 || status === 417) {
    return new FrappeApiError({
      status,
      kind: 'validation',
      excType,
      userMessage: 'درخواست ارسالی معتبر نیست. لطفاً اطلاعات واردشده را بررسی کنید.'
    })
  }

  return new FrappeApiError({
    status,
    kind: 'unknown',
    excType,
    userMessage: 'در پردازش درخواست خطایی رخ داد. لطفاً دوباره تلاش کنید.'
  })
}

/**
 * Checks Frappe v15's guest-restricted session endpoint.
 * Returns null for a confirmed guest and rejects inconclusive responses.
 */
export async function getLoggedUser(): Promise<string | null> {
  try {
    const result = await frappeRequest<{ message?: unknown }>(
      '/api/method/frappe.auth.get_logged_user',
      { suppressSessionExpired: true }
    )
    const user = typeof result?.message === 'string' ? result.message.trim() : ''
    if (!user) throw new Error('Unrecognized session response')
    return user === 'Guest' ? null : user
  } catch (error) {
    // PermissionError confirms a guest only on this endpoint.
    if (error instanceof FrappeApiError && (
      (error.status === 403 && error.excType === 'PermissionError')
      || (error.status === 401 && error.excType === 'SessionExpired')
    )) return null
    throw error
  }
}

export async function isSessionConfirmedEnded(): Promise<boolean> {
  try {
    return await getLoggedUser() === null
  } catch {
    return false
  }
}

export async function frappeRequest<T>(
  path: string,
  options: FrappeRequestOptions = {}
): Promise<T> {
  const generation = getSessionGeneration()
  const method = options.method ?? 'GET'
  const timeoutMs = options.timeoutMs ?? 15000

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers
  }

  const multipart = options.body instanceof FormData
  if (options.body !== undefined && !multipart) {
    headers['Content-Type'] = 'application/json'
  }

  if (UNSAFE_METHODS.has(method) && !options.skipCsrf) {
    const pendingToken = ensureCsrfToken()
    const revision = csrfRevision
    const token = await pendingToken
    if (!token || revision !== csrfRevision || generation !== getSessionGeneration()) {
      throw new FrappeApiError({
        status: 0,
        kind: 'csrf',
        userMessage: 'توکن CSRF برای نشست فعلی دریافت نشد. لطفاً دوباره تلاش کنید.'
      })
    }
    headers['X-Frappe-CSRF-Token'] = token
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  const sample = ++requestSequence
  const recordReachability = (value: boolean | null) => {
    if (generation !== getSessionGeneration() || sample < latestReachabilitySample) return
    latestReachabilitySample = sample
    reachability.value = value
  }

  let response: Response
  let payload: unknown = null
  try {
    response = await fetch(path, {
      method,
      credentials: 'include',
      headers,
      body: options.body instanceof FormData ? options.body : options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    })
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json()
      } catch (error) {
        // Keep the existing fallback for invalid JSON, but propagate read failures.
        if (!(error instanceof SyntaxError)) throw error
      }
    } else {
      await response.text()
    }
  } catch (err) {
    if (controller.signal.aborted) {
      recordReachability(false)
      throw new FrappeApiError({
        status: 0,
        kind: 'timeout',
        userMessage: 'پاسخ از سرور ERPNext در زمان مقرر دریافت نشد. اتصال را بررسی کنید.'
      })
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new FrappeApiError({
        status: 0,
        kind: 'aborted',
        userMessage: 'درخواست ERPNext لغو شد.'
      })
    }
    recordReachability(false)
    throw new FrappeApiError({
      status: 0,
      kind: 'network',
      userMessage: 'امکان برقراری ارتباط با سرور ERPNext وجود ندارد. از فعال بودن سرویس محلی مطمئن شوید.'
    })
  } finally {
    window.clearTimeout(timer)
  }

  // An HTML proxy or SPA response does not establish that Frappe replied.
  recordReachability(
    response.status === 502 || response.status === 504
      ? false
      : payload !== null && typeof payload === 'object' ? true : null
  )

  if (!response.ok) {
    const apiError = classifyError(response.status, (payload ?? null) as FrappeErrorPayload | null)
    if (
      !options.suppressSessionExpired
      && (apiError.kind === 'auth' || apiError.kind === 'permission')
      && sessionExpiredHandler
      && generation === getSessionGeneration()
    ) {
      try {
        if (await isSessionConfirmedEnded() && generation === getSessionGeneration()) {
          sessionExpiredHandler?.()
        }
      } finally {
        // The rejected request retains its original error during session validation.
        throw apiError
      }
    }
    throw apiError
  }

  return payload as T
}
