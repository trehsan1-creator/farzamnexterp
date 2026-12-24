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
    v-slot="{ modules, permissionsPending }"
    title="میز کار"
  >
    <div class="space-y-5" data-testid="workspace-page">
      <div class="fz-heading">
        <h2 class="text-2xl font-bold text-highlighted sm:text-3xl">
          خوش آمدید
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

      <section aria-labelledby="workspace-modules">
        <h3 id="workspace-modules" class="mb-3 text-lg font-semibold text-highlighted">دسترسی سریع</h3>
        <p v-if="permissionsPending" role="status" class="text-sm text-muted">در حال بررسی دسترسی ماژول‌ها…</p>
        <ul v-else-if="modules.length" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <li v-for="item in modules" :key="item.id">
            <UButton :to="item.to" color="neutral" variant="outline"
              class="h-full w-full justify-start gap-3 bg-default px-4 py-3 text-start">
              <UIcon :name="item.icon" aria-hidden="true" class="size-5 shrink-0" />
              <span class="min-w-0">
                <span class="block font-semibold text-highlighted">{{ item.label }}</span>
                <span class="block text-xs text-muted">{{ item.description }}</span>
              </span>
              <UIcon name="i-lucide-chevron-left" aria-hidden="true" class="ms-auto size-4 shrink-0" />
            </UButton>
          </li>
        </ul>
        <p v-else class="text-sm text-muted">ماژولی در دسترس نیست.</p>
      </section>

      <details class="max-w-2xl rounded-fz-control border border-default bg-default" data-testid="connection-details">
        <summary class="fz-touch-target cursor-pointer px-4 py-3 font-medium text-highlighted">جزئیات اتصال</summary>
        <div class="space-y-3 border-t border-default p-4">
          <dl class="space-y-2 text-sm">
            <div class="flex flex-wrap items-center gap-2">
              <dt class="text-muted">اتصال</dt>
              <dd><UBadge :color="auth.backendReachable.value === true ? 'success' : 'neutral'" variant="subtle">
                {{ auth.backendConnectionLabel.value }}
              </UBadge></dd>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <dt class="text-muted">نشست کاربری</dt>
              <dd>{{ auth.user.value ? 'فعال' : 'نامشخص' }}</dd>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <dt class="text-muted">محافظت <bdi dir="ltr">CSRF</bdi></dt>
              <dd><UBadge :color="auth.csrfReady.value ? 'success' : 'warning'" variant="subtle">
                {{ auth.csrfReady.value ? 'فعال (در حافظه فرار)' : 'دریافت در اولین عملیات نوشتنی' }}
              </UBadge></dd>
            </div>
          </dl>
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
        </div>
      </details>
    </div>
  </FarzamAppShell>
</template>
