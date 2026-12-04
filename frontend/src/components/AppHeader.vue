<template>
  <!-- elevated - tieň; bg-primary + text-white - primárne pozadie a biely text -->
  <q-header elevated class="bg-primary text-white">
    <!-- q-toolbar - vodorovný panel, prvky v ňom sú vedľa seba v jednom riadku -->
    <q-toolbar>
      <!-- v-if / v-else-if - zobrazí sa len jedno tlačidlo: šípka späť (back) alebo menu (showToggles)
      to="/" - návrat na hlavnú stránku; flat + round + dense - bez pozadia, okrúhle, kompaktné
      $emit('toggle-left') - oznámi rodičovi, aby otvoril/zavrel ľavý panel s kanálmi -->
      <q-btn v-if="back" flat round dense icon="arrow_back" to="/" />
      <q-btn v-else-if="showToggles" flat round dense icon="menu" @click="$emit('toggle-left')">
        <!-- q-tooltip - bublina s textom, ktorá sa zobrazí pri nabehnutí myšou na tlačidlo -->
        <q-tooltip>Kanály</q-tooltip>
      </q-btn>

      <q-toolbar-title>{{ title }}</q-toolbar-title>
      <!-- gt-xs - skryje sa iba na najmenších obrazovkách (mobil), aby bolo v každom okne jasné, kto je prihlásený;
      text-caption - menšie písmo; q-mr-sm - odsadenie 8px sprava; auth.user?.nickName - prezývka prihláseného používateľa -->
      <span class="gt-xs text-caption q-mr-sm">@{{ auth.user?.nickName }}</span>
      <UserStatus />
      <!-- v-if="!back" - tlačidlo sa zobrazí, len ak nie je zobrazená šípka späť
      to="/settings" - presmeruje na stránku s nastaveniami; q-tooltip - bublina "Nastavenia" po nabehnutí myšou -->
      <q-btn v-if="!back" flat round dense icon="settings" to="/settings">
        <q-tooltip>Nastavenia</q-tooltip>
      </q-btn>
      <!-- @click="logout" - po kliknutí zavolá funkciu logout (odhlásenie používateľa)
      q-tooltip - bublina "Odhlásiť sa" po nabehnutí myšou na tlačidlo -->
      <q-btn flat round dense icon="logout" @click="logout">
        <q-tooltip>Odhlásiť sa</q-tooltip>
      </q-btn>
      <!-- v-if="showToggles" - tlačidlo sa zobrazí len ak sú povolené bočné panely
      $emit('toggle-right') - oznámi rodičovi, aby otvoril/zavrel pravý panel s členmi
      q-tooltip - bublina "Členovia" po nabehnutí myšou na tlačidlo -->
      <q-btn v-if="showToggles" flat round dense icon="group" @click="$emit('toggle-right')">
        <q-tooltip>Členovia</q-tooltip>
      </q-btn>
    </q-toolbar>
  </q-header>
</template>

<script setup>
// Importy: router (navigácia), auth store (prihlásenie) a komponent so stavom používateľa
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import UserStatus from './UserStatus.vue'

// props - hodnoty, ktoré odovzdáva rodič:
// title - nadpis hlavičky; back - zobrazí šípku späť; showToggles - zobrazí tlačidlá bočných panelov
defineProps({
  title: { type: String, default: 'IRC Chat' },
  back: { type: Boolean, default: false },
  showToggles: { type: Boolean, default: false }
})

// emits - udalosti, ktoré komponent posiela rodičovi (otvorenie/zatvorenie ľavého a pravého panela)
defineEmits(['toggle-left', 'toggle-right'])

// auth - store s prihláseným používateľom, router - navigácia medzi stránkami
const auth = useAuthStore()
const router = useRouter()

// Odhlásenie: najprv počkáme na odhlásenie v store, potom presmerujeme na prihlasovaciu stránku
async function logout() {
  await auth.logout()
  router.push('/login')
}
</script>
