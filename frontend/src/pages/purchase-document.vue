<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PurchaseDocumentRecord from '../components/purchasing/PurchaseDocumentRecord.vue'

const route = useRoute()
const documentId = computed(() => String(route.params.id ?? ''))
</script>

<template>
  <div class="space-y-4" data-testid="purchase-record-page">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <UButton :to="{ name: 'purchasing' }" icon="i-lucide-chevron-right" color="neutral" variant="outline" class="fz-touch-target">
        بازگشت به خریدها
      </UButton>
    </div>
    <PurchaseDocumentRecord :document-id="documentId" />
  </div>
</template>
