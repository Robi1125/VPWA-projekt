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
              @update:model-value="changeStatus"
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
              @update:model-value="changeNotifyOnlyMentions"
            />

            <div class="q-mt-md">
              <div v-if="permission === 'granted'" class="text-positive">
                Systémové notifikácie sú povolené. Zobrazia sa, keď aplikácia nie je viditeľná.
              </div>
              <div v-else-if="permission === 'denied'" class="text-negative">
                Notifikácie sú v prehliadači zablokované. Povoľ ich v nastaveniach stránky
                (ikona zámku pri adrese).
              </div>
              <div v-else-if="permission === 'unsupported'" class="text-grey-7">
                Tento prehliadač systémové notifikácie nepodporuje.
              </div>
              <div v-else>
                <div class="text-grey-7 q-mb-sm">Systémové notifikácie ešte nie sú povolené.</div>
                <q-btn color="primary" no-caps label="Povoliť notifikácie" @click="enableNotifications" />
              </div>
            </div>
          </q-card-section>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { ref } from 'vue'
import { useQuasar } from 'quasar'
import AppHeader from '@/components/AppHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { STATUS_META, STATUS_ORDER, useUserStore } from '@/stores/user'
import { notificationPermission, requestNotificationPermission } from '@/services/notification'

const $q = useQuasar()
const auth = useAuthStore()
const user = useUserStore()

const statusOptions = STATUS_ORDER.map((value) => ({ value, label: STATUS_META[value].label }))

// zmena stavu / nastavenia sa ukladá na server; pri chybe (server nedostupný) ostane pôvodná hodnota a zobrazí sa chyba
async function changeStatus(status) {
  try {
    await user.setStatus(status)
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  }
}

async function changeNotifyOnlyMentions(value) {
  try {
    await user.setNotifyOnlyMentions(value)
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  }
}

// stav povolenia systémových notifikácií v prehliadači
const permission = ref(notificationPermission())

async function enableNotifications() {
  permission.value = await requestNotificationPermission() // prehliadač ukáže okno s povolením
}
</script>

<style scoped>
.settings-page {
  max-width: 640px;
  margin: 0 auto;
}
</style>