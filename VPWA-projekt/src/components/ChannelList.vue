<template>
  <!-- column - prvky pod sebou; no-wrap - bez zalamovania; fit - vyplní celú šírku a výšku rodiča -->
  <div class="column no-wrap fit">
    <!-- row - prvky vedľa seba; items-center - vertikálne na stred; q-pa-sm - vnútorné odsadenie 8px -->
    <div class="row items-center q-pa-sm">
      <!-- col - vyplní zvyšné miesto v riadku; text-subtitle1 - stredne veľké písmo; q-pl-xs - odsadenie 4px zľava -->
      <div class="col text-subtitle1 q-pl-xs">Kanály</div>
      <!-- @click="showCreate = true" - otvorí dialóg na vytvorenie kanála alebo pripojenie sa k nemu
      q-tooltip - bublina s textom po nabehnutí myšou na tlačidlo -->
      <q-btn flat round dense icon="add" color="primary" @click="showCreate = true">
        <q-tooltip>Vytvoriť alebo pripojiť sa ku kanálu</q-tooltip>
      </q-btn>
    </div>
    <q-separator />

    <!-- q-scroll-area + col - posúvateľná oblasť, vyplní zvyšnú výšku panela
     v-if / v-else - zoznam kanálov, ak existujú; inak text s nápovedou
     v-for + :key - jeden ChannelItem pre každý kanál (kľúč = c.id)
     :active - zvýrazní otvorený kanál; :unread / :mentions - počty zo store (alebo 0)
     @select / @leave / @remove - udalosti z ChannelItem, rodič ich spracuje so svojím kanálom c -->

    <q-scroll-area class="col">
      <q-list v-if="channels.channels.length">
        <ChannelItem
          v-for="c in channels.channels"
          :key="c.id"
          :channel="c"
          :active="c.id === channels.activeId"
          :unread="message.unread[c.id] || 0"
          :mentions="message.mentions[c.id] || 0"
          @select="select(c)"
          @leave="leave(c)"
          @remove="remove(c)"
        />
      </q-list>
      <div v-else class="q-pa-md text-caption text-grey-7">
        Zatiaľ nie si v žiadnom kanáli. Klikni na + alebo napíš
        <code>/join general</code> do príkazového riadku.
      </div>
    </q-scroll-area>

    <!-- q-dialog + v-model="showCreate" - vyskakovacie okno, zobrazí sa, keď je showCreate true
     q-form @submit="create" - po odoslaní a úspešnej validácii zavolá funkciu create
     q-input - názov kanála; autofocus - kurzor sa nastaví hneď po otvorení
     :rules - regulárny výraz: 1 až 30 znakov (písmená, čísla, _ - .); v || '' - ochrana pred null
     q-toggle + v-model="isPrivate" - prepínač súkromného kanála
     v-close-popup - tlačidlo Zrušiť zavrie okno bez uloženia
     type="submit" + :loading - odošle formulár a počas spracovania zobrazí spinner -->

    <q-dialog v-model="showCreate">
      <q-card style="min-width: 320px">
        <q-form @submit="create">
          <q-card-section class="text-h6">Kanál</q-card-section>
          <q-card-section class="q-pt-none">
            <q-input
              v-model="name"
              autofocus
              outlined
              dense
              label="Názov kanála"
              hint="Ak kanál neexistuje, vytvorí sa"
              :rules="[(v) => /^[A-Za-z0-9_.-]{1,30}$/.test(v || '') || 'Povolené: písmená, čísla, _ - . (max 30)']"
            />
            <q-toggle v-model="isPrivate" class="q-mt-sm" label="Súkromný kanál" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn v-close-popup flat label="Zrušiť" />
            <q-btn type="submit" color="primary" label="Pripojiť / vytvoriť" :loading="creating" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
// Importy: reaktivita, Quasar (notifikácie, dialógy), store kanálov a správ, komponent riadku kanála
import { ref } from 'vue'
import { useQuasar } from 'quasar'
import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'
import ChannelItem from './ChannelItem.vue'

// emit - udalosť 'select' pre rodiča (po výbere alebo vytvorení kanála)
const emit = defineEmits(['select'])
const $q = useQuasar()
const channels = useChannelStore()
const message = useMessageStore()

// Stav dialógu na vytvorenie kanála:
// showCreate - dialóg je otvorený; name - zadaný názov; isPrivate - prepínač súkromného kanála
// creating - prebieha odosielanie (spinner na tlačidle)
const showCreate = ref(false)
const name = ref('')
const isPrivate = ref(false)
const creating = ref(false)

// Výber kanála: nastaví ho ako aktívny a oznámi to rodičovi
async function select(c) {
  await channels.setActive(c.id)
  emit('select')
}

// Vytvorenie kanála alebo pripojenie sa k existujúcemu (podľa toho, či kanál už existuje)
async function create() {
  creating.value = true
  try {
    const r = await channels.join(name.value.trim(), isPrivate.value ? 'private' : 'public')
    // r.created - true, ak sa kanál práve vytvoril; inak sme sa len pripojili
    $q.notify({ type: 'positive', message: r.created ? 'Kanál vytvorený' : 'Pripojený do kanála' })
    // Zavrie dialóg a vynuluje formulár pre ďalšie použitie
    showCreate.value = false
    name.value = ''
    isPrivate.value = false
    emit('select')
  } catch (e) {
    // Chyba (napr. zákaz vstupu, súkromný kanál): dialóg ostane otvorený
    $q.notify({ type: 'negative', message: e.message })
  } finally {
    // Vypne spinner v každom prípade
    creating.value = false
  }
}

// Opustenie kanála: najprv potvrdzovací dialóg; správca pri odchode kanál ruší pre všetkých
function leave(c) {
  $q.dialog({
    title: 'Opustiť kanál',
    message: c.isAdmin
      ? `Si správca kanála #${c.name}. Ak ho opustíš, kanál zanikne pre všetkých.`
      : `Naozaj chceš opustiť kanál #${c.name}?`,
    persistent: true, // dialóg sa nezavrie kliknutím mimo, len tlačidlom
    ok: { label: 'Opustiť', color: 'negative', flat: true },
    cancel: { label: 'Zrušiť', flat: true }
  }).onOk(async () => {
    // Vykoná sa len po potvrdení; zoznam sa obnoví sám cez store
    try {
      await channels.cancel(c.id)
    } catch (e) {
      $q.notify({ type: 'negative', message: e.message })
    }
  })
}

// Zrušenie kanála (len správca): potvrdenie, potom natrvalo zmaže kanál aj históriu správ
function remove(c) {
  $q.dialog({
    title: 'Zrušiť kanál',
    message: `Kanál #${c.name} sa natrvalo zruší vrátane histórie správ.`,
    persistent: true,
    ok: { label: 'Zrušiť kanál', color: 'negative', flat: true },
    cancel: { label: 'Späť', flat: true }
  }).onOk(async () => {
    try {
      await channels.quit(c.id)
    } catch (e) {
      $q.notify({ type: 'negative', message: e.message })
    }
  })
}
</script>