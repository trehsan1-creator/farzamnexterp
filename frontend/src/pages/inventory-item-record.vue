<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import InventoryItemRecord from '../components/inventory/InventoryItemRecord.vue'

const route = useRoute()
const itemCode = computed(() => String(route.params.id ?? ''))
</script>

<template>
  <div class="space-y-4" data-testid="inventory-item-record-page">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton :to="{ name: 'inventory' }" icon="i-lucide-chevron-right" color="neutral" variant="outline" class="fz-touch-target">
        بازگشت به انبار و موجودی
      </UButton>
    </div>
    <InventoryItemRecord :key="itemCode" :item-code="itemCode" />
  </div>
</template>
