<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormError, FormSubmitEvent } from '@nuxt/ui'
import FzSignatureCurve from '../components/farzam/FzSignatureCurve.vue'
import FarzamBrandLockup from '../components/farzam/FarzamBrandLockup.vue'
import { useFarzamTheme } from '../composables/useFarzamTheme'
import { useAuth } from '../composables/useAuth'

type ViewMode = 'login' | 'forgot'

interface LoginState {
  identifier: string
  password: string
}

const route = useRoute()
const router = useRouter()
const auth = useAuth()
const { colorMode, isDark } = useFarzamTheme()

const viewMode = ref<ViewMode>('login')
const showPassword = ref(false)

const loginState = reactive<LoginState>({
  identifier: '',
  password: ''
})

// Only allow safe internal relative redirects (prevents open redirect attacks)
function safeRedirectPath(): string {
  const raw = route.query.redirect
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') && raw !== '/login') {
    return raw
  }
  return '/app'
}

const noticeAlert = computed(() => {
  if (auth.authError.value) {
    return {
      color: 'error' as const,
      icon: 'i-lucide-alert-circle',
      title: 'خطا در ورود',
      description: auth.authError.value
    }
  }
  const reason = route.query.reason ?? auth.sessionNotice.value
  if (reason === 'session_unavailable') {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-wifi-off',
      title: 'وضعیت نشست تأیید نشد',
      description: 'فعلاً نمی‌توانیم وضعیت ورود شما را بررسی کنیم. اتصال به ERPNext را بررسی کنید و دوباره تلاش کنید.'
    }
  }
  if (reason === 'expired') {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-clock-alert',
      title: 'نشست کاربری منقضی شده است',
      description: 'برای ادامه کار، لطفاً دوباره وارد حساب کاربری خود شوید.'
    }
  }
  if (reason === 'logged_out') {
    return {
      color: 'info' as const,
      icon: 'i-lucide-check-circle-2',
      title: 'خروج موفق',
      description: 'با موفقیت از سامانه خارج شدید.'
    }
  }
  if (auth.backendReachable.value === false) {
    return {
      color: 'warning' as const,
      icon: 'i-lucide-wifi-off',
      title: 'ارتباط با ERPNext برقرار نیست',
      description: 'سرویس محلی ERPNext در دسترس نیست. پس از فعال‌سازی دوباره تلاش کنید.'
    }
  }
  return null
})

watch(() => [loginState.identifier, loginState.password], () => {
  if (auth.authError.value) {
    auth.authError.value = null
  }
})

function validateLogin(state: Partial<LoginState>): FormError[] {
  const errors: FormError[] = []
  const id = (state.identifier ?? '').trim()
  const pwd = state.password ?? ''

  if (!id) {
    errors.push({ name: 'identifier', message: 'وارد کردن نام کاربری یا ایمیل الزامی است.' })
  }
  if (!pwd) {
    errors.push({ name: 'password', message: 'وارد کردن رمز عبور الزامی است.' })
  }
  return errors
}

async function onLoginSubmit(event: FormSubmitEvent<LoginState>) {
  const ok = await auth.login(event.data.identifier.trim(), event.data.password)
  if (ok) {
    loginState.password = ''
    await router.replace(safeRedirectPath())
  }
}

// Clear guidance without pretending outgoing email reset is active when unconfigured
function openForgot() {
  auth.clearFeedback()
  viewMode.value = 'forgot'
}

function backToLogin() {
  viewMode.value = 'login'
}
</script>

<template>
  <div class="fz-workspace relative isolate min-h-dvh overflow-clip text-default">
    <FzSignatureCurve entry />
    <main class="grid min-h-dvh place-items-center px-6 py-6 sm:px-8 sm:py-8">
      <UCard
        class="fz-entry-card fz-frost w-full max-w-[33rem] divide-y-0 rounded-fz-sheet"
        :ui="{ header: 'px-2 pt-3 pb-0 sm:px-[13%] sm:pt-8', body: 'px-2 pt-6 pb-3 sm:px-[13%] sm:pt-7', footer: 'px-2 pt-0 pb-2 sm:px-[9%] sm:pb-6' }"
        data-testid="login-card"
      >
        <template #header>
          <div class="flex flex-col items-center text-center">
            <RouterLink to="/" class="fz-touch-target inline-flex items-center rounded-fz-control" aria-label="مرجع طراحی فرزام" title="مرجع طراحی فرزام">
              <FarzamBrandLockup size="lg" class="h-11" />
            </RouterLink>
            <span class="mt-1 text-sm font-medium text-highlighted" dir="ltr">Farzam ERP</span>
            <h1 class="mt-5 border-s-[3px] border-farzam-accent ps-3 text-xl font-bold leading-tight text-highlighted sm:text-2xl">
              {{ viewMode === 'login' ? 'به فرزام خوش آمدید' : 'راهنمای بازیابی رمز عبور' }}
            </h1>
            <p v-if="viewMode === 'login'" class="mt-2 text-sm leading-6 text-muted">
              سامانه یکپارچه مدیریت منابع سازمان
            </p>
            <p v-else class="mt-2 text-sm leading-6 text-muted">
              مدیر سامانه می‌تواند رمز عبور حساب شما را در ERPNext بازنشانی کند.
            </p>
          </div>
        </template>

        <UForm
          v-if="viewMode === 'login'"
          :state="loginState"
          :validate="validateLogin"
          class="space-y-3"
          @submit="onLoginSubmit"
        >
          <UFormField label="نام کاربری یا ایمیل" name="identifier" required :ui="{ labelWrapper: 'sr-only' }">
            <UInput
              v-model="loginState.identifier"
              type="text"
              size="lg"
              icon="i-lucide-user"
              autocomplete="username"
              placeholder="نام کاربری یا ایمیل"
              :disabled="auth.submitting.value"
              class="w-full"
              :ui="{ base: 'fz-entry-input fz-touch-target min-h-11' }"
            />
          </UFormField>

          <UFormField label="رمز عبور" name="password" required :ui="{ labelWrapper: 'sr-only' }">
            <UInput
              id="farzam-login-password"
              v-model="loginState.password"
              :type="showPassword ? 'text' : 'password'"
              size="lg"
              icon="i-lucide-lock"
              autocomplete="current-password"
              placeholder="رمز عبور"
              :disabled="auth.submitting.value"
              class="w-full"
              :ui="{ base: 'fz-entry-input fz-touch-target min-h-11 pe-14' }"
            >
              <template #trailing>
                <UButton
                  color="neutral"
                  variant="link"
                  size="sm"
                  class="fz-touch-target size-11 justify-center"
                  :icon="showPassword ? 'i-lucide-eye' : 'i-lucide-eye-off'"
                  :aria-label="showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'"
                  :aria-pressed="showPassword"
                  aria-controls="farzam-login-password"
                  @click="showPassword = !showPassword"
                />
              </template>
            </UInput>
          </UFormField>

          <UAlert
            v-if="noticeAlert"
            data-testid="login-status-alert"
            :color="noticeAlert.color"
            variant="subtle"
            :icon="noticeAlert.icon"
            :title="noticeAlert.title"
            :description="noticeAlert.description"
          />

          <UButton
            type="submit"
            class="fz-entry-action fz-brand-action fz-touch-target mt-2 min-h-11 rounded-fz-menu"
            color="primary"
            size="lg"
            block
            icon="i-lucide-arrow-right"
            :loading="auth.submitting.value"
          >
            ورود به سامانه
          </UButton>
          <div class="flex justify-center">
            <UButton
              type="button"
              data-testid="forgot-link"
              class="fz-touch-target min-h-11 text-muted"
              color="neutral"
              variant="ghost"
              icon="i-lucide-key-round"
              @click="openForgot"
            >
              راهنمای بازیابی رمز عبور
            </UButton>
          </div>
        </UForm>

        <div v-else class="space-y-4">
          <UAlert
            color="info"
            variant="subtle"
            icon="i-lucide-info"
            title="بازنشانی رمز از این صفحه انجام نمی‌شود"
            description="درخواست بازنشانی را به مدیر سامانه اطلاع دهید."
          />
          <UButton
            type="button"
            class="fz-touch-target"
            color="neutral"
            variant="outline"
            size="lg"
            block
            icon="i-lucide-arrow-right"
            @click="backToLogin"
          >
            بازگشت به صفحه ورود
          </UButton>
        </div>

        <template #footer>
          <footer class="flex flex-col-reverse items-center justify-between gap-3 rounded-fz-panel sm:flex-row sm:border sm:border-default sm:bg-(--ui-bg-elevated)/40 sm:px-3 sm:py-1">
            <p class="flex min-w-0 items-center gap-2 text-xs text-highlighted" data-testid="login-connection">
              <span
                class="size-2 shrink-0 rounded-full bg-current"
                :class="auth.backendReachable.value === true ? 'text-success' : auth.backendReachable.value === false ? 'text-warning' : 'text-muted'"
                aria-hidden="true"
              />
              {{ auth.backendReachable.value === true ? 'اتصال به سامانه برقرار است' : auth.backendConnectionLabel.value }}
            </p>
            <div class="fz-entry-theme inline-flex items-center gap-1 rounded-full border border-default bg-(--ui-bg-elevated)/60 p-0.5" role="group" aria-label="تم نمایش" dir="ltr">
              <UButton
                icon="i-lucide-sun"
                color="neutral"
                variant="ghost"
                class="fz-touch-target size-11 justify-center rounded-full"
                aria-label="حالت روشن"
                :aria-pressed="!isDark"
                @click="colorMode = 'light'"
              />
              <UButton
                icon="i-lucide-moon"
                color="neutral"
                variant="ghost"
                class="fz-touch-target size-11 justify-center rounded-full"
                aria-label="حالت تاریک"
                :aria-pressed="isDark"
                @click="colorMode = 'dark'"
              />
            </div>
          </footer>
        </template>
      </UCard>
    </main>
  </div>
</template>
