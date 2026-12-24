<script setup lang="ts">
import { useRouter } from 'vue-router'
import FarzamAppShell from '../components/farzam/FarzamAppShell.vue'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const auth = useAuth()

async function handleVerify() {
  await auth.verifySession()
}

async function handleLogout() {
  const ok = await auth.logout()
  if (ok) {
    await router.replace({ path: '/login', query: { reason: 'logged_out' } })
  }
}
</script>

<template>
  <FarzamAppShell
    title="میز کار"
  >
    <div class="max-w-3xl space-y-5">
      <div class="fz-heading">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">
          خوش آمدید{{ auth.fullName.value ? `، ${auth.fullName.value}` : '' }}
        </h2>
      </div>

      <UAlert
        v-if="auth.authError.value"
        color="error"
        variant="subtle"
        icon="i-lucide-alert-circle"
        title="خطا در بررسی یا خروج از نشست"
        :description="auth.authError.value"
      />

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[14px] font-semibold text-[var(--ui-text-highlighted)]">اطلاعات نشست جاری</span>
            <UBadge :color="auth.backendReachable.value === true ? 'success' : auth.backendReachable.value === false ? 'warning' : 'neutral'" variant="subtle" size="md">
              {{ auth.backendConnectionLabel.value }}
            </UBadge>
          </div>
        </template>

        <dl class="divide-y divide-[var(--ui-border)] text-[13px]">
          <div class="py-3 flex flex-wrap items-center justify-between gap-2">
            <dt class="text-[var(--ui-text-muted)]">شناسه کاربر</dt>
            <dd data-testid="session-user" class="font-mono text-[var(--ui-text-highlighted)] break-all" dir="ltr">
              {{ auth.user.value }}
            </dd>
          </div>
          <div v-if="auth.fullName.value" class="py-3 flex flex-wrap items-center justify-between gap-2">
            <dt class="text-[var(--ui-text-muted)]">نام نمایشی</dt>
            <dd class="text-[var(--ui-text-highlighted)]">
              {{ auth.fullName.value }}
            </dd>
          </div>
          <div class="py-3 flex flex-wrap items-center justify-between gap-2">
            <dt class="text-[var(--ui-text-muted)]">محافظت <bdi dir="ltr">CSRF</bdi></dt>
            <dd>
              <UBadge :color="auth.csrfReady.value ? 'success' : 'warning'" variant="subtle" size="md">
                {{ auth.csrfReady.value ? 'فعال (در حافظه فرار)' : 'دریافت در اولین عملیات نوشتنی' }}
              </UBadge>
            </dd>
          </div>
          <div class="py-3 flex flex-wrap items-center justify-between gap-2">
            <dt class="text-[var(--ui-text-muted)]">ذخیره‌سازی رمز یا توکن در مرورگر</dt>
            <dd class="text-[var(--ui-text)]">غیرفعال (فقط Cookie امن نشست)</dd>
          </div>
        </dl>

        <template #footer>
          <div class="flex flex-wrap items-center gap-2">
            <UButton
              data-testid="verify-session-btn"
              class="fz-touch-target"
              color="primary"
              size="sm"
              icon="i-lucide-refresh-cw"
              :loading="auth.checking.value"
              @click="handleVerify"
            >
              بررسی مجدد نشست
            </UButton>
            <UButton
              data-testid="logout-btn"
              class="fz-touch-target"
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-log-out"
              :loading="auth.submitting.value"
              @click="handleLogout"
            >
              خروج از حساب کاربری
            </UButton>
          </div>
        </template>
      </UCard>
    </div>
  </FarzamAppShell>
</template>
