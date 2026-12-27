<script setup lang="ts">
import { useRoute } from 'vue-router'
import ContractRecord from '../components/contracts/ContractRecord.vue'

const route = useRoute()
</script>

<template>
  <div class="space-y-4" data-testid="contract-record-page">
    <UButton :to="{ name: 'contracts' }" icon="i-lucide-chevron-right" color="neutral" variant="outline" class="fz-touch-target">فهرست قراردادها</UButton>
    <ContractRecord :key="String(route.params.id)" :contract-id="String(route.params.id)" :start-edit="route.query.edit === '1'" />
  </div>
</template>
