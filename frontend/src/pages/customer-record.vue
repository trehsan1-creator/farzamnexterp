<script setup lang="ts">
import { useRoute } from 'vue-router'
import FarzamAppShell from '../components/farzam/FarzamAppShell.vue'
import CustomerRecord from '../components/customers/CustomerRecord.vue'
import type { PartyDoctype } from '../services/customerService'

const route = useRoute()
const props = withDefaults(defineProps<{ party?: PartyDoctype }>(), { party: 'Customer' })
const isSupplier = props.party === 'Supplier'
</script>

<template>
  <FarzamAppShell :title="isSupplier ? 'پروندهٔ تأمین‌کننده' : 'پروندهٔ مشتری'">
    <div class="space-y-4" :data-testid="isSupplier ? 'supplier-record-page' : 'customer-record-page'">
      <UButton :to="{ name: isSupplier ? 'suppliers' : 'customers' }" icon="i-lucide-chevron-right" color="neutral" variant="outline" class="fz-touch-target">
        {{ isSupplier ? 'فهرست تأمین‌کنندگان' : 'فهرست مشتریان' }}
      </UButton>
      <CustomerRecord :key="String(route.params.id)" :customer-id="String(route.params.id)" :party="party"
        :start-edit="route.query.edit === '1'" />
    </div>
  </FarzamAppShell>
</template>
