<template>
  <div class="message-list relative-position"> <!-- koreň; relative-position = základ pre absolútne prvky vnútri -->
    <!-- Posúvateľný kontajner: ref="scroller" -> prístup cez scroller.value; absolute-full = vyplní celého rodiča;
         @scroll.passive = handler onScroll pri každom posune, .passive = handler nevolá preventDefault(), posun je plynulejší -->
    <div ref="scroller" class="scroller absolute-full" @scroll.passive="onScroll">
      <div class="top-info text-center text-caption text-grey-6 q-pa-sm"> <!-- vycentrovaný malý sivý text s paddingom -->
        <q-spinner-dots v-if="loadingOlder" size="20px" color="primary" /> <!-- práve sa doťahujú staršie správy -->
        <span v-else-if="store.hasMore[channelId] === false">Začiatok histórie kanála</span> <!-- všetko je načítané -->
        <span v-else-if="store.hasMore[channelId]">Posuň vyššie pre staršie správy</span> <!-- ďalšie sa načítajú pri posune -->
      </div>

      <template v-for="row in rows" :key="row.key"> <!-- cyklus cez riadky; :key = unikátny kľúč pre efektívny update DOM -->
        <div v-if="row.type === 'day'" class="day-sep row items-center q-px-md q-my-sm"> <!-- oddeľovač dňa -->
          <q-separator class="col" /> <!-- ľavá čiara, col = zaberie zvyšné miesto -->
          <span class="q-px-sm text-caption text-grey-7">{{ row.label }}</span> <!-- text dňa (Dnes/Včera/dátum) -->
          <q-separator class="col" /> <!-- pravá čiara -->
        </div>
        <MessageItem v-else :message="row.message" :show-header="row.showHeader" /> <!-- inak je to správa; showHeader = zobraziť autora a čas -->
      </template>

      <TypingIndicator :channel-id="channelId" @toggle="onDraftToggle" /> <!-- "niekto píše"; @toggle = zobrazenie/skrytie rozpísaného textu -->

      <div class="q-pb-sm" /> <!-- malý spodný odstup, aby posledná správa nebola nalepená na okraj -->
    </div>

    <!-- Plávajúce tlačidlo "choď dole" (komentár je nad ním, lebo vnútri značky sa komentáre písať nedajú):
         v-if="!atBottom" -> zobrazí sa len ak používateľ nie je na konci zoznamu;
         fab-mini -> malé kruhové tlačidlo; @click -> po kliknutí plynulo odroluje nadol -->
    <q-btn
      v-if="!atBottom"
      fab-mini
      color="primary"
      icon="keyboard_arrow_down"
      class="scroll-fab"
      @click="scrollToBottom(true)"
    >
      <q-badge v-if="unseen" floating color="red" :label="unseen" /> <!-- červený odznak s počtom nových správ; len ak unseen > 0 -->
    </q-btn>
  </div>
</template>

<script setup>
// <script setup> = skrátený zápis Composition API; všetko deklarované tu je dostupné v template
import { computed, nextTick, onMounted, ref, watch } from 'vue' // computed = odvodené hodnoty, nextTick = počkať na DOM, onMounted = hook po pripojení, ref = reaktívna premenná, watch = sledovanie zmien
import { useAuthStore } from '@/stores/auth' // store s prihláseným používateľom ("@" = alias na src)
import { useMessageStore } from '@/stores/message' // store so správami
import MessageItem from './MessageItem.vue' // komponent jednej správy
import TypingIndicator from './TypingIndicator.vue' // komponent indikátora písania

const props = defineProps({ // definícia vstupov komponentu
  channelId: { type: Number, required: true } // ID kanála; povinné číslo
})

const auth = useAuthStore() // inštancia auth storu
const store = useMessageStore() // inštancia storu so správami

const scroller = ref(null) // referencia na DOM scrollera; null kým sa komponent nepripojí
const atBottom = ref(true) // či je používateľ na konci zoznamu (na začiatku áno)
const unseen = ref(0) // počet nových správ, ktoré prišli, kým bol používateľ vyššie

const items = computed(() => store.byChannel[props.channelId] ?? []) // správy kanála; ?? [] = prázdne pole, ak ešte nič nie je

const dayLabel = (ts) => { // z časovej pečiatky urobí text pre oddeľovač dňa
  const d = new Date(ts) // dátum správy
  const today = new Date() // dnešný dátum
  const yesterday = new Date(Date.now() - 86400000) // včera = teraz mínus 24 h (86 400 000 ms)
  if (d.toDateString() === today.toDateString()) return 'Dnes' // toDateString() = len dátum bez času, takže porovnávame dni
  if (d.toDateString() === yesterday.toDateString()) return 'Včera' // správa je z včerajška
  return d.toLocaleDateString('sk-SK', { day: 'numeric', month: 'long', year: 'numeric' }) // inak slovenský dátum, napr. "5. októbra 2026"
}

// Z plochého zoznamu správ vyrobí zoznam "riadkov": pred prvou správou každého dňa pribudne oddeľovač
// dňa a pri každej správe sa vypočíta, či má mať hlavičku (autor + čas).
const rows = computed(() => {
  const out = [] // výsledné pole riadkov
  let prev = null // predchádzajúca správa (na porovnávanie)
  let prevDay = null // deň predchádzajúcej správy ako text
  for (const m of items.value) { // prechádzame všetky správy v poradí
    const day = new Date(m.createdAt).toDateString() // deň aktuálnej správy ako text
    if (day !== prevDay) { // ak sa deň zmenil oproti predchádzajúcej správe
      out.push({ type: 'day', key: `d-${day}`, label: dayLabel(m.createdAt) }) // pridáme oddeľovač dňa; kľúč "d-" + deň
      prevDay = day // zapamätáme si nový deň
      prev = null // po oddeľovači začíname odznova, takže prvá správa dňa dostane hlavičku
    }
    // Hlavička sa zobrazí, ak správa nie je systémová A zároveň platí aspoň jedna z podmienok nižšie
    const showHeader =
      !m.system && // systémové správy hlavičku nemajú
      (!prev || // je to prvá správa v dni, alebo
        prev.system || // predchádzajúca bola systémová, alebo
        prev.authorId !== m.authorId || // predchádzajúca je od iného autora, alebo
        m.createdAt - prev.createdAt > 5 * 60_000) // uplynulo viac ako 5 minút (60_000 ms = 1 minúta)
    out.push({ type: 'msg', key: m.id, message: m, showHeader }) // pridáme riadok so správou; kľúč = ID správy
    prev = m // aktuálna správa je "predchádzajúca" pre ďalšiu iteráciu
  }
  return out // vrátime hotové pole riadkov
})

function scrollToBottom(smooth = false) { // odroluje na koniec; smooth = true -> animácia, false -> okamžitý skok
  const el = scroller.value // skutočný DOM element scrollera
  if (!el) return // ak ešte neexistuje (komponent nie je pripojený), nič nerobíme
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }) // posun na výšku celého obsahu = úplné dno
  atBottom.value = true // poznačíme si, že sme dole
  unseen.value = 0 // vynulujeme počítadlo neprečítaných správ
}

// po zobrazení/skrytí rozpísaného textu ostaneme na konci zoznamu
// (pôvodný komentár autora; zobrazenie alebo skrytie textu mení výšku obsahu, preto treba znova odrolovať nadol)
async function onDraftToggle() {
  if (!atBottom.value) return // ak používateľ číta staršie správy, nič nerobíme
  await nextTick() // počkáme, kým Vue prekreslí DOM, aby scrollHeight zodpovedal novej výške
  scrollToBottom() // odrolujeme na koniec
}

const LOAD_THRESHOLD = 200 // keď je do vrchu menej než toľko px, začneme doťahovať staršie správy
const loadingOlder = computed(() => !!store.loadingOlder[props.channelId]) // práve sa načítavajú staršie správy
let loadFailed = false // posledné doťahovanie zlyhalo/nič nepriniesli: neskúšame dokola, kým používateľ neodíde od vrchu

// Infinite scroll: doťahne stránku starších správ a zachová pozíciu, na ktorú sa používateľ pozeral
// (inak by sa po vložení správ nad ne obsah "odsunul" a používateľ by stratil miesto).
async function loadOlder() {
  const el = scroller.value // DOM element scrollera
  if (!el || store.hasMore[props.channelId] !== true || loadingOlder.value) return
  const prevHeight = el.scrollHeight // výška obsahu pred vložením starších správ
  const prevTop = el.scrollTop // pozícia posunu pred vložením
  const count = await store.loadOlder(props.channelId) // počet načítaných správ
  loadFailed = count === 0 // 0 = chyba siete (alebo už nič nie je); ďalší pokus až po odskrolovaní od vrchu
  if (!count) return
  await nextTick() // počkáme, kým Vue vykreslí nové správy
  // nové správy pribudli nad pôvodný obsah: posunieme sa o rozdiel výšok, aby ostalo viditeľné to isté miesto
  el.scrollTop = prevTop + (el.scrollHeight - prevHeight)
  // ak sa správy nezmestili ani na celú výšku okna (krátke správy), pokračujeme, kým nevznikne posuvník
  checkTop(true)
}

// je používateľ pri vrchu zoznamu (alebo zoznam ešte nemá posuvník)? ak áno, doťahuje sa história
// fillOnly = true: kontroluje sa len, či zoznam vôbec má posuvník (obsah je vyšší než okno); ak nie, scroll udalosť
// nikdy neprišla, takže históriu treba doťahovať sami. Inak by sme pri štarte (kým sa neodroluje na dno) načítali zbytočne.
function checkTop(fillOnly = false) {
  const el = scroller.value
  if (!el || loadFailed) return
  if (fillOnly ? el.scrollHeight <= el.clientHeight : el.scrollTop < LOAD_THRESHOLD) loadOlder()
}

function onScroll() { // spustí sa pri každom posune scrollera
  const el = scroller.value // DOM element scrollera
  atBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80 // vzdialenosť od dna < 80 px = "dole" (tolerancia na drobný posun)
  if (atBottom.value) unseen.value = 0 // ak je dole, všetko videl, takže počítadlo nulujeme
  if (el.scrollTop >= LOAD_THRESHOLD) loadFailed = false // odišiel od vrchu: ďalší pokus je opäť povolený
  checkTop() // pri vrchu sa načítajú staršie správy
}

const lastMessage = computed(() => items.value[items.value.length - 1]) // posledná správa (undefined, ak je zoznam prázdny)
watch(
  () => lastMessage.value?.id, // sledujeme ID poslednej správy; ?. zabráni chybe, ak správa neexistuje
  async (id, oldId) => { // callback s novým a starým ID; zmení sa pri príchode novej správy
    if (id === undefined) return // zoznam je prázdny, nie je čo robiť
    if (oldId === undefined) { // prvé načítanie správ zo servera (zoznam bol prázdny) -> začneme pri najnovších
      await nextTick() // počkáme na vykreslenie správ
      scrollToBottom() // odrolujeme na koniec
      // ak prvá stránka nevyplní celé okno, nevznikne posuvník a udalosť scroll by nikdy neprišla
      checkTop(true)
      return
    }
    const mine = lastMessage.value?.authorId === auth.user?.id // je posledná správa moja?
    if (atBottom.value || mine || lastMessage.value?.local) { // sme dole, alebo je správa moja, alebo lokálna (ešte neodoslaná)
      await nextTick() // počkáme na vykreslenie novej správy
      scrollToBottom() // odrolujeme na koniec
    } else { // používateľa nerušíme (číta vyššie)
      unseen.value++ // len zvýšime počet neprečítaných správ
    }
  }
)

// rozpísaný text iného člena sa mení pri každom znaku a mení výšku obsahu;
// ak je používateľ dole, ostane dole (rovnako ako pri onDraftToggle)
watch(() => store.typingFor(props.channelId), onDraftToggle, { deep: true })

onMounted(async () => { // po prvom pripojení komponentu na stránku
  await nextTick() // počkáme, kým sa vykreslia správy
  scrollToBottom() // hneď začneme na konci zoznamu (pri najnovších správach)
  checkTop(true) // krátky zoznam bez posuvníka: história sa doťahuje hneď
})

// hasMore sa nastaví až po načítaní prvej stránky zo servera; ak vtedy chýba posuvník, dotiahneme ďalšie správy
watch(
  () => store.hasMore[props.channelId],
  async (more) => {
    if (more !== true) return
    await nextTick()
    checkTop(true)
  }
)
</script>

<style scoped>
/* scoped = štýly platia len pre tento komponent */
.message-list {
  min-height: 0; /* vo flex rozložení dovolí prvku zmenšiť sa pod výšku obsahu, inak by sa scroller neposúval, ale natiahol celú stránku */
}
.scroller {
  overflow-y: auto; /* vertikálny posuvník sa zobrazí, keď je obsahu viac, než sa zmestí */
  overscroll-behavior: contain; /* posun na konci zoznamu "nepreteká" do rodiča (stránky) */
  overflow-anchor: none; /* pozíciu po načítaní starších správ nastavujeme ručne (loadOlder), prehliadač ju nesmie upravovať zároveň */
}
.scroll-fab {
  position: absolute; /* pozícia vzhľadom na .message-list (ten má position: relative) */
  right: 20px; /* odstup od pravého okraja */
  bottom: 16px; /* odstup od spodného okraja */
}
</style>