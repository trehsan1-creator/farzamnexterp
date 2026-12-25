<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import SalesDocumentRecord from '../components/sales/SalesDocumentRecord.vue'

const route = useRoute()
const documentId = computed(() => String(route.params.id ?? ''))
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton :to="{ name: 'sales' }" icon="i-lucide-chevron-right" color="neutral" variant="outline" class="fz-touch-target">
        بازگشت به فروش‌ها
      </UButton>
    </div>
    <SalesDocumentRecord :document-id="documentId" />
  </div>
</template>
