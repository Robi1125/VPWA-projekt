<template>
  <q-btn-dropdown flat no-caps dense class="q-px-sm" :ripple="false">
    <template #label>
      <span class="status-dot q-mr-xs" :class="`bg-${meta.color}`" />
      <span class="gt-xs">{{ meta.label }}</span>
    </template>

    <q-list dense style="min-width: 170px">
      <q-item
        v-for="key in STATUS_ORDER"
        :key="key"
        v-close-popup
        clickable
        :active="key === user.status"
        @click="change(key)"
      >
        <q-item-section avatar>
          <span class="status-dot" :class="`bg-${STATUS_META[key].color}`" />
        </q-item-section>
        <q-item-section>{{ STATUS_META[key].label }}</q-item-section>
      </q-item>
    </q-list>
  </q-btn-dropdown>
</template>

<script setup>
import { computed } from 'vue'
import { useQuasar } from 'quasar'
import { STATUS_META, STATUS_ORDER, useUserStore } from '@/stores/user'

const $q = useQuasar()
const user = useUserStore()
const meta = computed(() => STATUS_META[user.status])

async function change(status) {
  try {
    await user.setStatus(status)
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  }
}
</script>
