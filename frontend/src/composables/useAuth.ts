import { computed, ref } from 'vue'
import type { NavigationGuard } from 'vue-router'
import { authService } from '../services/authService.ts'
import {
  advanceSessionGeneration,
  backendReachable,
  ensureCsrfToken,
  FrappeApiError,
  getSessionGeneration,
  hasCsrfToken,
  onSessionExpired
} from '../services/frappeClient.ts'

export type AuthNotice = 'expired' | 'logged_out' | null
type SessionStatus = 'authenticated' | 'guest' | 'unknown'

// Keep navigation responsive while bounding the reuse of a server session result.
const SESSION_FRESHNESS_MS = 60_000

// Module-scoped singleton state — strictly in memory (zero localStorage persistence)
const user = ref<string | null>(null)
const fullName = ref<string | null>(null)
const csrfReady = computed(hasCsrfToken)
const sessionStatus = ref<SessionStatus>('unknown')
const initialized = computed(() => sessionStatus.value !== 'unknown')
const checking = ref(false)
const submitting = ref(false)
const authError = ref<string | null>(null)
const sessionNotice = ref<AuthNotice>(null)
const backendConnectionLabel = computed(() => {
  if (backendReachable.value === true) return 'متصل به ERPNext v15'
  if (backendReachable.value === false) return 'ERPNext آفلاین'
  return 'وضعیت اتصال نامشخص'
})

let pendingSessionCheck: { promise: Promise<boolean>, reportFeedback: boolean } | null = null
let sessionCheckedAt: number | null = null
let checkSequence = 0
let lastSubmission: Promise<boolean> | null = null
let expiredRedirectCallback: (() => void) | null = null

function invalidateSessionChecks(): void {
  advanceSessionGeneration()
  pendingSessionCheck = null
  sessionCheckedAt = null
  checking.value = false
}

function clearLocalSession(): void {
  invalidateSessionChecks()
  user.value = null
  fullName.value = null
  sessionStatus.value = 'guest'
  sessionCheckedAt = Date.now()
}

function submitSessionChange(change: () => Promise<boolean>): Promise<boolean> {
  const previous = lastSubmission
  if (!previous) invalidateSessionChecks()
  submitting.value = true
  // Serialize cookie-changing requests. Discarding a response cannot undo its Set-Cookie.
  const current = (previous ?? Promise.resolve()).then(() => {
    if (previous) invalidateSessionChecks()
    return change()
  }).finally(() => {
    if (lastSubmission === current) {
      lastSubmission = null
      submitting.value = false
    }
  })
  lastSubmission = current
  return current
}

export function registerSessionExpiredRedirect(cb: () => void): void {
  expiredRedirectCallback = cb
}

onSessionExpired(() => {
  if (submitting.value) return
  const wasAuthenticated = Boolean(user.value)
  clearLocalSession()
  if (wasAuthenticated) {
    sessionNotice.value = 'expired'
    authError.value = null
    expiredRedirectCallback?.()
  }
})

export function useAuth() {
  const isAuthenticated = computed(() => sessionStatus.value === 'authenticated')

  async function initSession(force = false): Promise<void> {
    while (lastSubmission) await lastSubmission
    const age = sessionCheckedAt === null ? Infinity : Date.now() - sessionCheckedAt
    if (!pendingSessionCheck && !force && initialized.value && age >= 0 && age < SESSION_FRESHNESS_MS) return
    await checkSession(false)
  }

  function verifySession(): Promise<boolean> {
    if (submitting.value) return Promise.resolve(false)
    authError.value = null
    return checkSession(true)
  }

  function checkSession(reportFeedback: boolean): Promise<boolean> {
    if (pendingSessionCheck) {
      if (reportFeedback) pendingSessionCheck.reportFeedback = true
      return pendingSessionCheck.promise
    }

    const generation = getSessionGeneration()
    const sequence = ++checkSequence
    const isCurrent = () => generation === getSessionGeneration() && sequence === checkSequence
    checking.value = true

    async function runCheck(): Promise<boolean> {
      try {
        const loggedUser = await authService.getLoggedUser()
        const checkedAt = Date.now()
        if (!isCurrent()) return false
        if (!loggedUser) {
          const notifyExpired = pendingSessionCheck?.reportFeedback && Boolean(user.value)
          clearLocalSession()
          if (notifyExpired) {
            sessionNotice.value = 'expired'
            expiredRedirectCallback?.()
          }
          return false
        }

        if (!hasCsrfToken()) await ensureCsrfToken()
        if (!isCurrent()) return false
        user.value = loggedUser
        fullName.value = authService.getDisplayFullName()
        sessionStatus.value = 'authenticated'
        sessionCheckedAt = checkedAt
        return true
      } catch (err) {
        if (!isCurrent()) return false
        sessionStatus.value = 'unknown'
        sessionCheckedAt = null
        if (pendingSessionCheck?.reportFeedback) {
          authError.value = err instanceof FrappeApiError
            ? err.userMessage
            : 'امکان بررسی وضعیت نشست کاربری وجود ندارد.'
        }
        return false
      } finally {
        if (isCurrent()) {
          checking.value = false
          pendingSessionCheck = null
        }
      }
    }

    pendingSessionCheck = { promise: runCheck(), reportFeedback }
    return pendingSessionCheck.promise
  }

  function login(usr: string, pwd: string): Promise<boolean> {
    return submitSessionChange(() => performLogin(usr, pwd))
  }

  async function performLogin(usr: string, pwd: string): Promise<boolean> {
    authError.value = null
    sessionNotice.value = null
    try {
      const session = await authService.login(usr, pwd)
      user.value = session.user
      fullName.value = session.fullName
      sessionStatus.value = 'authenticated'
      sessionCheckedAt = Date.now()
      return true
    } catch (err) {
      if (err instanceof FrappeApiError) {
        if (err.kind === 'network' || err.kind === 'timeout') sessionStatus.value = 'unknown'
        authError.value = err.userMessage
      } else {
        authError.value = 'ورود به سامانه با خطا مواجه شد. لطفاً دوباره تلاش کنید.'
      }
      return false
    }
  }

  function logout(): Promise<boolean> {
    return submitSessionChange(performLogout)
  }

  async function performLogout(): Promise<boolean> {
    authError.value = null
    try {
      await authService.logout()
      clearLocalSession()
      sessionNotice.value = 'logged_out'
      return true
    } catch (err) {
      if (err instanceof FrappeApiError && (err.kind === 'network' || err.kind === 'timeout')) {
        sessionStatus.value = 'unknown'
      }
      authError.value = err instanceof FrappeApiError
        ? err.userMessage
        : 'خروج از حساب کاربری انجام نشد. لطفاً دوباره تلاش کنید.'
      return false
    }
  }

  function clearFeedback() {
    authError.value = null
    sessionNotice.value = null
  }

  return {
    user,
    fullName,
    csrfReady,
    sessionStatus,
    initialized,
    checking,
    submitting,
    authError,
    sessionNotice,
    backendReachable,
    backendConnectionLabel,
    isAuthenticated,
    initSession,
    verifySession,
    login,
    logout,
    clearFeedback
  }
}

// Navigation UX only. Frappe enforces access on the server.
export const sessionRouteGuard: NavigationGuard = async (to) => {
  if (!to.meta.requiresAuth && !to.meta.guestOnly) return true

  const auth = useAuth()
  // The protected navigation already checked the session. A later visit can retry.
  const redirectedDuringOutage = to.meta.guestOnly
    && to.redirectedFrom?.meta.requiresAuth
    && to.query.reason === 'session_unavailable'
  if (!redirectedDuringOutage) await auth.initSession()

  if (to.meta.requiresAuth && !auth.isAuthenticated.value) {
    return {
      path: '/login',
      query: {
        redirect: to.fullPath,
        ...(auth.sessionStatus.value === 'unknown' ? { reason: 'session_unavailable' } : {})
      }
    }
  }

  if (to.meta.guestOnly && auth.isAuthenticated.value) return { path: '/app' }
  return true
}
