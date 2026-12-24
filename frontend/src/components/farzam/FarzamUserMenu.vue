<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useAuth } from '../../composables/useAuth'

export interface FarzamUserMenuProps {
  /** 'bar' for light/dark workspace headers; 'nav' for dark Petrol sidebar; 'nav-icon' for collapsed Petrol rail; 'icon' for compact mobile topbar */
  tone?: 'bar' | 'nav' | 'nav-icon' | 'icon'
  /** Optional custom callback after successful logout */
  redirectOnLogout?: boolean
}

const props = withDefaults(defineProps<FarzamUserMenuProps>(), {
  tone: 'bar',
  redirectOnLogout: true
})

const router = useRouter()
const auth = useAuth()

const displayName = computed(() => auth.fullName.value || auth.user.value || 'کاربر')
const secondaryLabel = computed(() => {
  if (auth.fullName.value && auth.user.value && auth.fullName.value !== auth.user.value) {
    return auth.user.value
  }
  return auth.csrfReady.value ? 'نشست فعال' : 'متصل'
})

const initials = computed(() => {
  const source = (displayName.value || '').trim()
  if (!source) return 'ک'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`
  }
  return source.slice(0, 2).toUpperCase()
})

async function handleVerify() {
  await auth.verifySession()
}

async function handleLogout() {
  const ok = await auth.logout()
  if (ok && props.redirectOnLogout) {
    await router.replace({ path: '/login', query: { reason: 'logged_out' } })
  }
}

const menuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: displayName.value,
      description: secondaryLabel.value,
      type: 'label'
    }
  ],
  [
    {
      label: 'بررسی مجدد نشست',
      icon: 'i-lucide-refresh-cw',
      disabled: auth.checking.value,
      onSelect: handleVerify
    }
  ],
  [
    {
      label: 'خروج از حساب کاربری',
      icon: 'i-lucide-log-out',
      color: 'error',
      disabled: auth.submitting.value,
      onSelect: handleLogout
    }
  ]
])
</script>

<template>
  <UDropdownMenu
    :items="menuItems"
    :content="{ align: 'end', sideOffset: 6 }"
  >
    <button
      v-if="tone === 'nav-icon'"
      type="button"
      data-testid="user-menu-trigger"
      class="size-9 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:bg-white/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
      :aria-label="`منوی حساب کاربری ${displayName}`"
    >
      <UAvatar
        :text="initials"
        size="xs"
        class="!bg-white/15"
        :ui="{ fallback: '!text-white font-medium' }"
      />
    </button>

    <button
      v-else-if="tone === 'icon'"
      type="button"
      data-testid="user-menu-trigger"
      class="fz-touch-target size-9 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-primary)]/40"
      :aria-label="`منوی حساب کاربری ${displayName}`"
    >
      <UAvatar :text="initials" size="xs" />
    </button>

    <button
      v-else-if="tone === 'nav'"
      type="button"
      data-testid="user-menu-trigger"
      class="w-full h-11 px-2.5 rounded-md flex items-center gap-2.5 text-start transition-colors cursor-pointer hover:bg-white/5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
      style="color: var(--fz-nav-text);"
      :aria-label="`منوی حساب کاربری ${displayName}`"
    >
      <UAvatar
        :text="initials"
        size="xs"
        class="shrink-0 !bg-white/15"
        :ui="{ fallback: '!text-white font-medium' }"
      />
      <div class="min-w-0 flex-1 leading-tight text-right">
        <div class="text-[12px] font-medium text-white truncate" dir="auto">{{ displayName }}</div>
        <div class="text-[11px] truncate" style="color: var(--fz-nav-muted);" dir="auto">{{ secondaryLabel }}</div>
      </div>
      <UIcon name="i-lucide-chevrons-up-down" class="size-3.5 shrink-0 opacity-65" />
    </button>

    <button
      v-else
      type="button"
      data-testid="user-menu-trigger"
      class="fz-touch-target h-9 px-2 rounded-md flex items-center gap-2 text-start transition-colors cursor-pointer hover:bg-[var(--ui-bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-primary)]/30"
      :aria-label="`منوی حساب کاربری ${displayName}`"
    >
      <UAvatar :text="initials" size="xs" class="shrink-0" />
      <span class="hidden sm:inline text-[12px] font-medium text-[var(--ui-text-highlighted)] max-w-[140px] truncate">
        {{ displayName }}
      </span>
      <UIcon name="i-lucide-chevron-down" class="hidden sm:inline size-3.5 text-[var(--ui-text-muted)]" />
    </button>
  </UDropdownMenu>
</template>
