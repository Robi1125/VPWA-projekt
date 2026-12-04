<template>
  <!-- hlavný layout: hlavička, dva bočné panely, obsah a pätička -->
  <q-layout view="hHh LpR lFr">
    <!-- hlavička; tlačidlá prepínajú ľavý a pravý panel -->
    <AppHeader
      title="IRC Chat"
      show-toggles
      @toggle-left="leftOpen = !leftOpen"
      @toggle-right="rightOpen = !rightOpen"
    />

    <!-- ľavý panel: zoznam kanálov (na širokej obrazovke otvorený automaticky) -->
    <q-drawer v-model="leftOpen" show-if-above side="left" bordered :width="290" :breakpoint="900">
      <ChannelList @select="onSelect" />
      <!-- po výbere kanála sa zavolá onSelect -->
    </q-drawer>

    <!-- pravý panel: zoznam členov kanála -->
    <q-drawer
      v-model="rightOpen"
      show-if-above
      side="right"
      bordered
      :width="250"
      :breakpoint="1200"
    >
      <MemberList @mention="onMention" />
      <!-- kliknutie na člena vloží @zmienku -->
    </q-drawer>

    <!-- hlavný obsah stránky -->
    <q-page-container>
      <q-page :style-fn="pageStyle">
        <!-- výška stránky vypočítaná funkciou pageStyle -->
        <ChatWindow :channel="channels.active" />
        <!-- okno so správami aktívneho kanála -->
      </q-page>
    </q-page-container>

    <!-- pätička s riadkom na písanie správ -->
    <q-footer bordered class="bg-white text-dark">
      <!-- ref umožňuje volať metódy komponentu zo scriptu -->
      <CommandInput ref="inputRef" :channel="channels.active" @action="onAction" />
    </q-footer>
  </q-layout>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue' // reaktivita a životný cyklus
import { useQuasar } from 'quasar' // prístup k Quasar objektu ($q)
import AppHeader from '@/components/AppHeader.vue' // hlavička aplikácie
import ChannelList from '@/components/ChannelList.vue' // zoznam kanálov
import ChatWindow from '@/components/ChatWindow.vue' // okno so správami
import CommandInput from '@/components/CommandInput.vue' // vstup pre správy a príkazy
import MemberList from '@/components/MemberList.vue' // zoznam členov
import { useChannelStore } from '@/stores/channel' // store s kanálmi
import { useMessageStore } from '@/stores/message' // store so správami
import { useAuthStore } from '@/stores/auth' // prihlásený používateľ (prezývka v titulku okna)
import { armNotificationPermission } from '@/services/notification' // povolenie systémových notifikácií

const $q = useQuasar() // Quasar objekt (napr. veľkosť obrazovky)
const channels = useChannelStore() // inštancia store kanálov
const messages = useMessageStore() // inštancia store správ
const auth = useAuthStore() // inštancia store prihláseného používateľa

const leftOpen = ref(false) // je ľavý panel otvorený?
const rightOpen = ref(false) // je pravý panel otvorený?
const inputRef = ref(null) // odkaz na komponent CommandInput

// vypočíta výšku stránky: celá výška okna mínus hlavička a pätička (offset)
const pageStyle = (offset) => ({ height: offset ? `calc(100vh - ${offset}px)` : '100vh' })

function onSelect() {
  // zavolá sa po výbere kanála
  if ($q.screen.lt.md) leftOpen.value = false // na malej obrazovke zavrie ľavý panel
}

function onMention(nick) {
  // zavolá sa po kliknutí na člena v zozname
  inputRef.value?.insertMention(nick) // vloží @nick do vstupného poľa
}

function onAction(action) {
  // spracuje akciu z vstupného poľa
  if (action === 'members') rightOpen.value = true // príkaz pre členov otvorí pravý panel
}

watch(
  // sleduje zmenu hodnôt: počet všetkých neprečítaných správ a prezývku prihláseného používateľa
  () => [messages.totalUnread, auth.user?.nickName],
  ([n, nick]) => {
    // spustí sa pri každej zmene; titulok karty/okna: počet neprečítaných + kto je prihlásený
    // (pri viacerých oknách s rôznymi účtami je tak hneď jasné, ktoré okno patrí komu)
    const base = nick ? `IRC Chat – @${nick}` : 'IRC Chat'
    document.title = n ? `(${n}) ${base}` : base
  },
  { immediate: true }, // spustí sa hneď aj pri štarte
)

// Nové správy a zmeny kanálov prichádzajú cez WebSocket (services/socket.js),
// stránka si preto dáta načíta iba raz pri zobrazení.
onMounted(async () => {
  // po zobrazení stránky
  armNotificationPermission() // pri prvom kliknutí sa používateľa opýta na povolenie notifikácií
  try {
    await channels.fetch() // načíta kanály prihláseného používateľa zo servera
  } catch {
    $q.notify({ type: 'negative', message: 'Kanály sa nepodarilo načítať' })
  }
  if (!channels.activeId) {
    // ak ešte nie je aktívny žiadny kanál
    const first = channels.channels.find((c) => !c.invited) // prvý kanál, kde už som členom (nie pozvánka)
    if (first) await channels.setActive(first.id) // ak taký existuje, aktivuje ho
  } else {
    // inak už nejaký kanál aktívny je
    await channels.setActive(channels.activeId) // znova ho aktivuje (obnoví jeho stav)
  }
})

onBeforeUnmount(() => {
  // tesne pred odchodom zo stránky
  document.title = 'IRC Chat' // vráti pôvodný titulok karty
})
</script>