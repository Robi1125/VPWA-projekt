<template>
  <!-- Celý panel členov: zvislý stĺpec, vyplní celú dostupnú plochu -->
  <div class="column no-wrap fit">
    <!-- Hlavička panela -->
    <div class="row items-center q-pa-sm">
      <div class="col text-subtitle1 q-pl-xs">
        Členovia
        <!-- Počet členov sa zobrazí iba vtedy, keď je vybraný kanál -->
        <span v-if="channels.active" class="text-grey-7">({{ channels.members.length }})</span>
      </div>
    </div>
    <q-separator />

    <!-- Posúvateľná oblasť so zoznamom členov (zaberie zvyšok výšky) -->
    <q-scroll-area class="col">
      <!-- Zoznam sa vykreslí len ak je vybraný kanál a existuje aspoň jeden člen -->
      <q-list v-if="channels.active && sorted.length" dense>
        <!-- Jeden riadok na člena; :key pomáha Vue správne aktualizovať zoznam -->
         <!-- Udalosť 'mention' z potomka preposielame ďalej rodičovi -->
        <MemberItem
          v-for="m in sorted"
          :key="m.id"
          :member="m"
          @mention="(nick) => $emit('mention', nick)"
        />
      </q-list>
      <!-- Náhradný text, keď nie je čo zobraziť -->
      <div v-else class="q-pa-md text-caption text-grey-7">Vyber kanál, aby si videl jeho členov.</div>
    </q-scroll-area>
  </div>
</template>

<script setup>
import { computed } from 'vue'
// STATUS_ORDER: poradie stavov pri zoraďovaní (napr. online, away, offline)
import { STATUS_ORDER } from '@/stores/user'
import { useChannelStore } from '@/stores/channel'
import MemberItem from './MemberItem.vue'

// Udalosť smerom k rodičovi: 'mention' (prepošle sa z MemberItem)
// Nepriraďuje sa do premennej, lebo ju používa len šablóna cez $emit
defineEmits(['mention'])
const channels = useChannelStore()

// Zoradený zoznam členov: najprv podľa stavu, potom podľa prezývky
const sorted = computed(() =>
  // Kópia poľa ([...]), aby sa nezoradil pôvodný zoznam v store
  [...channels.members].sort(
    (a, b) =>
      // Rozdiel pozícií stavov v STATUS_ORDER určuje poradie podľa stavu
      STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
      // Ak majú rovnaký stav (rozdiel je 0), rozhodne abecedné poradie prezývok
      a.nickName.localeCompare(b.nickName)
  )
)
</script>
