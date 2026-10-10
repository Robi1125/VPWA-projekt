<template>
  <q-layout view="hHh lpR fFf">
    <AppHeader title="Nastavenia" back />

    <q-page-container>
      <q-page padding class="settings-page">
        <q-card flat bordered class="q-mb-md">
          <q-card-section class="text-subtitle1">Profil</q-card-section>
          <q-separator />
          <q-list>
            <q-item>
              <q-item-section>
                <q-item-label caption>Meno</q-item-label>
                <q-item-label>{{ auth.fullName }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>Prezývka</q-item-label>
                <q-item-label>@{{ auth.user.nickName }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-item>
              <q-item-section>
                <q-item-label caption>Email</q-item-label>
                <q-item-label>{{ auth.user.email }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card>

        <q-card flat bordered class="q-mb-md">
          <q-card-section class="text-subtitle1">Stav</q-card-section>
          <q-separator />
          <q-card-section>
            <q-option-group
              :model-value="user.status"
              :options="statusOptions"
              type="radio"
              @update:model-value="user.setStatus"
            />
            <div class="text-caption text-grey-7 q-mt-sm">
              DND: správy prichádzajú, ale bez notifikácií. Offline: správy neprichádzajú, po návrate
              na online sa kanály aktualizujú.
            </div>
          </q-card-section>
        </q-card>

        <q-card flat bordered>
          <q-card-section class="text-subtitle1">Notifikácie</q-card-section>
          <q-separator />
          <q-card-section>
            <q-toggle
              :model-value="user.notifyOnlyMentions"
              label="Upozorňovať iba na správy adresované mne (@nickName)"
              @update:model-value="user.setNotifyOnlyMentions"
            />

            <div class="q-mt-md">
              <div class="text-caption text-grey-7 q-mb-xs">
                Systémové notifikácie sa zobrazia iba vtedy, keď aplikácia nie je viditeľná.
              </div>
              <div v-if="permission === 'granted'" class="text-positive">
                <q-icon name="check_circle" /> Systémové notifikácie sú povolené
              </div>
              <div v-else-if="permission === 'denied'" class="text-negative">
                <q-icon name="block" /> Notifikácie sú v prehliadači zablokované (povoľ ich v nastaveniach stránky)
              </div>
              <div v-else-if="permission === 'unsupported'" class="text-grey-7">
                Tento prehliadač nepodporuje systémové notifikácie.
              </div>
              <q-btn v-else color="primary" outline label="Povoliť systémové notifikácie" @click="ask" />
            </div>
          </q-card-section>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { ref } from 'vue'
import AppHeader from '@/components/AppHeader.vue'
import { notificationPermission, requestPermission } from '@/services/notificationService'
import { useAuthStore } from '@/stores/auth'
import { STATUS_META, STATUS_ORDER, useUserStore } from '@/stores/user'

const auth = useAuthStore()
const user = useUserStore()

const statusOptions = STATUS_ORDER.map((value) => ({ value, label: STATUS_META[value].label }))
const permission = ref(notificationPermission())

async function ask() {
  permission.value = await requestPermission()
}
</script>

<style scoped>
.settings-page {
  max-width: 640px;
  margin: 0 auto;
}
</style>
