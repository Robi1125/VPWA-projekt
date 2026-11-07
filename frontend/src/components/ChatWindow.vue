<template>
  <!-- column + no-wrap + fit - obsah pod sebou, bez zalamovania, vyplní celú šírku a výšku rodiča -->
  <div class="column no-wrap fit">
    <!-- Pásy so stavom používateľa (zobrazí sa najviac jeden):
         offline - nové správy neprichádzajú; dnd (Nerušiť) - notifikácie sú vypnuté
         auth.user?.status - ?. chráni pred chybou, kým používateľ nie je načítaný
         #avatar - slot pre ikonu vľavo v páse -->
    <q-banner v-if="auth.user?.status === 'offline'" dense class="bg-grey-3 text-grey-9">
      <template #avatar><q-icon name="cloud_off" /></template>
      Si v stave offline – nové správy neprichádzajú. Po prepnutí na online sa kanály aktualizujú.
    </q-banner>
    <q-banner v-else-if="auth.user?.status === 'dnd'" dense class="bg-red-1 text-red-9">
      <template #avatar><q-icon name="do_not_disturb_on" /></template>
      Režim Nerušiť – notifikácie sú vypnuté.
    </q-banner>

    <!-- Vetva 1: kanál je vybraný (template je len neviditeľný obal pre viac prvkov) -->
    <template v-if="channel">
      <!-- Horná lišta kanála: row + items-center - prvky vedľa seba, vertikálne na stred
           q-px-md / q-py-xs - odsadenie 16px zľava-sprava a 4px zhora-zdola -->
      <div class="channel-bar row items-center no-wrap q-px-md q-py-xs">
        <!-- Ikona: súkromný kanál = zámok (lock), verejný = # (tag) -->
        <q-icon :name="channel.type === 'private' ? 'lock' : 'tag'" class="q-mr-xs" />
        <!-- Názov kanála; ellipsis - dlhý názov sa skráti trojbodkou -->
        <span class="text-subtitle1 text-weight-medium ellipsis">{{ channel.name }}</span>
        <!-- Odznak typu kanála (len obrys): oranžový = súkromný, modrý = verejný -->
        <q-badge class="q-ml-sm" outline :color="channel.type === 'private' ? 'deep-orange' : 'primary'">
          {{ channel.type === 'private' ? 'súkromný' : 'verejný' }}
        </q-badge>
        <!-- q-space - vyplní voľné miesto, takže počet členov je úplne vpravo -->
        <q-space />
        <span class="text-caption text-grey-7">{{ channel.members.length }} členov</span>
      </div>
      <q-separator />
      <!-- Zoznam správ; col - vyplní zvyšnú výšku
           :key - pri zmene kanála sa komponent znova vytvorí (čistý stav, žiadne zvyšky z predošlého kanála)
           :channel-id - prop, ktorého kanála správy sa majú zobraziť -->
      <MessageList :key="channel.id" :channel-id="channel.id" class="col" />
    </template>

    <!-- Vetva 2: kanál nie je vybraný - uvítacia obrazovka s nápovedou
         flex-center - obsah na stred (horizontálne aj vertikálne); text-center - zarovnanie textu na stred -->
    <div v-else class="col column flex-center text-grey-7 q-pa-lg text-center">
      <q-icon name="forum" size="64px" color="grey-5" />
      <div class="text-h6 q-mt-md">Vitaj v IRC Chate</div>
      <div class="q-mt-sm">Vyber kanál vľavo, alebo sa pripoj do nového príkazom</div>
      <code class="q-mt-sm">/join general</code>
      <div class="q-mt-md text-caption">Zoznam príkazov: <code>/help</code></div>
    </div>
  </div>
</template>

<script setup>
// Importy: auth store (stav používateľa) a komponent so zoznamom správ
import { useAuthStore } from '@/stores/auth'
import MessageList from './MessageList.vue'

// channel - aktívny kanál od rodiča; null = žiadny kanál nie je vybraný
defineProps({
  channel: { type: Object, default: null }
})

const auth = useAuthStore()
</script>
