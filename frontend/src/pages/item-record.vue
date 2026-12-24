<script setup lang="ts">
import { useRoute } from 'vue-router'
import FarzamAppShell from '../components/farzam/FarzamAppShell.vue'
import ItemRecord from '../components/items/ItemRecord.vue'

const route = useRoute()
</script>

<template>
  <FarzamAppShell title="پروندهٔ کالا یا خدمت">
    <div class="space-y-4" data-testid="item-record-page">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <UButton :to="{ name: 'items' }" icon="i-lucide-chevron-right" color="neutral" variant="outline" class="fz-touch-target">
          فهرست کالاها و خدمات
        </UButton>
      </div>
      <ItemRecord :key="String(route.params.id)" :item-id="String(route.params.id)" />
    </div>
  </FarzamAppShell>
</template>
