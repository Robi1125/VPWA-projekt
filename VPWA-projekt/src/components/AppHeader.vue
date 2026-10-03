<template>
  <q-header elevated class="bg-primary text-white">
    <q-toolbar>
      <q-btn v-if="back" flat round dense icon="arrow_back" to="/" />
      <q-btn v-else-if="showToggles" flat round dense icon="menu" @click="$emit('toggle-left')">
        <q-tooltip>Kanály</q-tooltip>
      </q-btn>

      <q-toolbar-title>{{ title }}</q-toolbar-title>

      <span class="gt-sm text-caption q-mr-sm">@{{ auth.user?.nickName }}</span>
      <UserStatus />

      <q-btn v-if="!back" flat round dense icon="settings" to="/settings">
        <q-tooltip>Nastavenia</q-tooltip>
      </q-btn>
      <q-btn flat round dense icon="logout" @click="logout">
        <q-tooltip>Odhlásiť sa</q-tooltip>
      </q-btn>
      <q-btn v-if="showToggles" flat round dense icon="group" @click="$emit('toggle-right')">
        <q-tooltip>Členovia</q-tooltip>
      </q-btn>
    </q-toolbar>
  </q-header>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import UserStatus from './UserStatus.vue'

defineProps({
  title: { type: String, default: 'IRC Chat' },
  back: { type: Boolean, default: false },
  showToggles: { type: Boolean, default: false }
})
defineEmits(['toggle-left', 'toggle-right'])

const auth = useAuthStore()
const router = useRouter()

async function logout() {
  await auth.logout()
  router.push({ name: 'login' })
}
</script>
