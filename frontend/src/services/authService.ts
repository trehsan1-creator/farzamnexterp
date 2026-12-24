import {
  advanceSessionGeneration,
  clearCsrfToken,
  ensureCsrfToken,
  FrappeApiError,
  frappeRequest,
  getLoggedUser,
  isSessionConfirmedEnded
} from './frappeClient.ts'

export interface FrappeSessionInfo {
  user: string
  fullName: string | null
  csrfReady: boolean
}

interface LoginResponse {
  message: string
  full_name?: string
  home_page?: string
}

/**
 * Reads only the non-sensitive `full_name` display cookie set by Frappe.
 * Never reads `sid` and never treats cookies as authentication proof.
 */
function readDisplayFullName(): string | null {
  try {
    const match = document.cookie
      .split('; ')
      .find(row => row.startsWith('full_name='))
    if (!match) return null
    const raw = match.slice('full_name='.length)
    const decoded = decodeURIComponent(raw)
    if (!decoded || decoded === 'Guest') return null
    return decoded
  } catch {
    return null
  }
}

async function requestLogout(): Promise<void> {
  const result = await frappeRequest<unknown>('/api/method/logout', {
    method: 'POST',
    suppressSessionExpired: true
  })
  // Frappe v15 returns a JSON object, which may be empty.
  if (!result || typeof result !== 'object' || Array.isArray(result) || 'exc_type' in result || 'exc' in result) {
    throw new FrappeApiError({
      status: 0,
      kind: 'unknown',
      userMessage: 'پاسخ خروج از حساب کاربری قابل تأیید نیست.'
    })
  }
}

export const authService = {
  getLoggedUser,

  /**
   * Authenticates directly against Frappe v15 POST /api/method/login,
   * retrieves session CSRF token into memory, and verifies logged user.
   */
  async login(usr: string, pwd: string): Promise<FrappeSessionInfo> {
    clearCsrfToken()

    let loginRes: LoginResponse
    try {
      loginRes = await frappeRequest<LoginResponse>('/api/method/login', {
        method: 'POST',
        body: { usr, pwd },
        skipCsrf: true,
        suppressSessionExpired: true
      })
    } catch (error) {
      if (error instanceof FrappeApiError && error.kind === 'auth' && (
        error.excType === 'AuthenticationError' || (error.status === 401 && !error.excType)
      )) {
        throw new FrappeApiError({
          status: error.status,
          kind: error.kind,
          excType: error.excType,
          userMessage: 'نام کاربری یا رمز عبور نادرست است.'
        })
      }
      throw error
    }

    advanceSessionGeneration()
    const csrfToken = await ensureCsrfToken(true)
    const verifiedUser = await authService.getLoggedUser()
    if (!verifiedUser) {
      clearCsrfToken()
      throw new FrappeApiError({
        status: 401,
        kind: 'auth',
        userMessage: 'نشست کاربری پس از ورود ایجاد نشد. لطفاً تنظیمات پروکسی یا کوکی را بررسی کنید.'
      })
    }

    return {
      user: verifiedUser,
      fullName: loginRes?.full_name?.trim() || readDisplayFullName(),
      csrfReady: Boolean(csrfToken)
    }
  },

  /**
   * Logs out via standard Frappe v15 POST /api/method/logout with CSRF token.
   * Always clears local in-memory CSRF state even if the session already expired.
   */
  async logout(): Promise<void> {
    try {
      try {
        await requestLogout()
      } catch (err) {
        // Retry at most once if the token went stale.
        if (!(err instanceof FrappeApiError) || err.kind !== 'csrf' || err.status === 0 || !await ensureCsrfToken(true)) {
          throw err
        }
        await requestLogout()
      }
    } catch (err) {
      if (err instanceof FrappeApiError && (
        err.kind === 'auth' || err.kind === 'permission' || (err.kind === 'csrf' && err.status === 0)
      )) {
        if (await isSessionConfirmedEnded()) return
      }
      throw err
    } finally {
      clearCsrfToken()
    }
  },

  getDisplayFullName: readDisplayFullName
}
