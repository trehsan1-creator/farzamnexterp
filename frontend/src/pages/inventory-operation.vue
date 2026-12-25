<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import StockOperationRecord from '../components/inventory/StockOperationRecord.vue'

const route = useRoute()
const kind = computed(() => String(route.params.kind ?? ''))
const operationId = computed(() => String(route.params.id ?? ''))
</script>

<template>
  <div class="space-y-4" data-testid="inventory-operation-record-page">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton :to="{ name: 'inventory', query: { tab: 'operations' } }" icon="i-lucide-chevron-right"
        color="neutral" variant="outline" class="fz-touch-target">
        بازگشت به عملیات انبار
      </UButton>
    </div>
    <StockOperationRecord :kind="kind" :operation-id="operationId" />
  </div>
</template>
