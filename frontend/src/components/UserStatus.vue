<template>
  <q-btn-dropdown flat no-caps dense class="q-px-sm" :ripple="false"> <!-- rozbaľovacie tlačidlo: flat = bez pozadia, no-caps = bez veľkých písmen, dense = kompaktné, :ripple="false" = bez vlnovej animácie -->
    <template #label> <!-- slot "label": vlastný obsah miesto bežného textu tlačidla -->
      <span class="status-dot q-mr-xs" :class="`bg-${meta.color}`" /> <!-- farebná bodka; trieda sa skladá z farby aktuálneho stavu, napr. bg-positive -->
      <span class="gt-xs">{{ meta.label }}</span> <!-- názov stavu; gt-xs = zobrazí sa len na obrazovkách väčších ako najmenšie (mobil) -->
    </template>

    <q-list dense style="min-width: 170px"> <!-- zoznam možností v rozbaľovacom menu; minimálna šírka 170 px -->
      <!-- Jedna položka zoznamu pre každý stav (komentár je nad ňou, lebo vnútri značky sa komentáre písať nedajú):
           v-for = cyklus cez STATUS_ORDER (poradie stavov); :key = unikátny kľúč položky;
           v-close-popup = po kliknutí sa menu automaticky zavrie; clickable = položka je klikateľná;
           :active = zvýrazní položku, ak je to aktuálny stav používateľa; @click = zavolá change s vybraným stavom -->
      <q-item
        v-for="key in STATUS_ORDER"
        :key="key"
        v-close-popup
        clickable
        :active="key === user.status"
        @click="change(key)"
      >
        <q-item-section avatar> <!-- ľavá časť položky vyhradená pre ikonu/obrázok -->
          <span class="status-dot" :class="`bg-${STATUS_META[key].color}`" /> <!-- farebná bodka tohto stavu -->
        </q-item-section>
        <q-item-section>{{ STATUS_META[key].label }}</q-item-section> <!-- názov tohto stavu -->
      </q-item>
    </q-list>
  </q-btn-dropdown>
</template>

<script setup>
import { computed } from 'vue' // computed = odvodené (automaticky prepočítavané) hodnoty
import { useQuasar } from 'quasar' // prístup ku globálnemu objektu Quasaru (napr. na notifikácie)
import { STATUS_META, STATUS_ORDER, useUserStore } from '@/stores/user' // STATUS_META = farba a názov každého stavu, STATUS_ORDER = poradie stavov, useUserStore = store používateľa

const $q = useQuasar() // objekt Quasaru; názov $q je zvyk
const user = useUserStore() // inštancia storu s údajmi o používateľovi (aj aktuálny stav)
const meta = computed(() => STATUS_META[user.status]) // farba a názov aktuálneho stavu; prepočíta sa automaticky, keď sa zmení user.status

async function change(status) { // zmení stav používateľa; async, lebo ide pravdepodobne o volanie servera
  try { // pokus o zmenu stavu
    await user.setStatus(status) // počká na dokončenie zmeny v store
  } catch (e) { // ak nastane chyba (napr. server neodpovedá)
    $q.notify({ type: 'negative', message: e.message }) // zobrazí červenú notifikáciu s textom chyby
  }
}
</script>