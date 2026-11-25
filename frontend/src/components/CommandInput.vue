<template>
  <!-- q-pa-sm - vnútorné odsadenie 8px zo všetkých strán -->
  <div class="q-pa-sm">
    <!-- Návrhy (čipy): zobrazia sa len ak existuje aspoň jeden návrh
         row + q-gutter-xs - čipy vedľa seba s medzerou 4px; q-mb-xs - odsadenie 4px zospodu
         v-for + :key - jeden čip pre každý návrh s (kľúč = s.label)
         dense + clickable - kompaktný a klikateľný čip; color + text-color - svetlomodré pozadie, modrý text
         @click - po kliknutí zavolá applySuggestion s práve kliknutým návrhom s -->
    <div v-if="suggestions.length" class="row q-gutter-xs q-mb-xs">
      <q-chip
        v-for="s in suggestions"
        :key="s.label"
        dense
        clickable
        color="blue-1"
        text-color="primary"
        @click="applySuggestion(s)"
      >
        {{ s.label }}
      </q-chip>
    </div>

    <!-- Vstupné pole:
         ref="inputRef" - odkaz na pole v skripte (napr. inputRef.value?.focus() vráti kurzor do poľa)
         v-model="text" - zadaný text; type="textarea" - viacriadkové pole
         outlined + dense - orámované a kompaktné; autogrow - pole rastie s počtom riadkov
         autofocus - kurzor v poli hneď po načítaní
         :input-style - maximálna výška 120px, potom sa v poli posúva
         :placeholder - nápoveda v poli (podľa toho, či je vybraný kanál)
         @keydown.enter.exact.prevent - samotný Enter odošle správu a nevloží nový riadok, (.exact - nie s Shiftom/Ctrl; Shift+Enter = nový riadok) -->
    <q-input
      ref="inputRef"
      v-model="text"
      type="textarea"
      outlined
      dense
      autogrow
      autofocus
      :input-style="{ maxHeight: '120px' }"
      :placeholder="placeholder"
      @keydown.enter.exact.prevent="submit"
    >
      <!-- #append - slot vpravo vnútri poľa
           :disable="!text.trim()" - tlačidlo je zablokované, ak je text prázdny
           :loading="sending" - spinner počas odosielania; @click - odoslanie (rovnako ako Enter) -->
      <template #append>
        <q-btn round flat dense color="primary" icon="send" :disable="!text.trim()" :loading="sending" @click="submit" />
      </template>
    </q-input>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { COMMANDS, execute } from '@/services/commandService'
import { sendTyping } from '@/services/socket' // oznámenie "píšem" ostatným členom kanála
import { useAuthStore } from '@/stores/auth'
import { useChannelStore } from '@/stores/channel'

// Prop od rodiča: aktívny kanál (objekt) alebo null, ak nie je žiadny vybraný
const props = defineProps({
  channel: { type: Object, default: null }
})
// Udalosť smerom k rodičovi: 'action' (napr. po úspešnom vykonaní príkazu)
const emit = defineEmits(['action'])

const $q = useQuasar()
const auth = useAuthStore()
const channels = useChannelStore()

const text = ref('')          // aktuálny text vo vstupnom poli
const sending = ref(false)    // true, kým sa odosiela správa/príkaz
const inputRef = ref(null)    // referencia na vstupné pole (kvôli focus())

// Placeholder sa mení podľa toho, či je vybraný kanál
const placeholder = computed(() =>
  props.channel
    ? `Správa do #${props.channel.name} alebo príkaz (/help)`
    : 'Zadaj príkaz, napr. /join general'
)

// Zoznam návrhov (automatické dopĺňanie) podľa toho, čo používateľ píše
const suggestions = computed(() => {
  const t = text.value

  // 1) Píše sa názov príkazu (napr. "/jo") -> ponúkneme zodpovedajúce príkazy
  if (/^\/[a-z]*$/i.test(t)) {
    return COMMANDS.filter((c) => `/${c.name}`.startsWith(t.toLowerCase())).map((c) => ({
      label: c.usage,          // text zobrazený v zozname
      value: `/${c.name} `     // text vložený do vstupu po kliknutí
    }))
  }

  // 2) Príkazy /revoke alebo /kick s menom -> ponúkneme členov kanála
  const cmd = t.match(/^\/(revoke|kick)\s+@?([\w.-]*)$/i)
  if (cmd && props.channel) {
    const q = cmd[2].toLowerCase() // už napísaná časť prezývky
    return channels.members
      // Vynecháme seba a necháme len prezývky začínajúce na q
      .filter((m) => m.id !== auth.user.id && m.nickName.toLowerCase().startsWith(q))
      .slice(0, 6) // maximálne 6 návrhov
      .map((m) => ({ label: m.nickName, value: `/${cmd[1].toLowerCase()} ${m.nickName}` }))
  }

  // 3) Zmienka cez @ (napr. "ahoj @Ja") -> ponúkneme členov kanála
  const at = t.match(/(?:^|\s)@([\w.-]*)$/)
  if (at && props.channel) {
    const q = at[1].toLowerCase() // časť prezývky za znakom @
    return channels.members
      .filter((m) => m.id !== auth.user.id && m.nickName.toLowerCase().startsWith(q))
      .slice(0, 6)
      .map((m) => ({ label: `@${m.nickName}`, value: m.nickName, mention: true }))
  }

  // Žiadne návrhy
  return []
})

// Použije vybraný návrh po kliknutí
function applySuggestion(s) {
  // Zmienka: nahradí rozpísané "@..." na konci textu celou prezývkou
  // Príkaz: celý text nahradí hodnotou návrhu
  text.value = s.mention ? text.value.replace(/@[\w.-]*$/, `@${s.value} `) : s.value
  inputRef.value?.focus()
}

// Vloží zmienku (@prezývka) na koniec textu; volá ju rodič cez defineExpose
function insertMention(nick) {
  // Ak text nekončí medzerou, pridáme medzeru pred zmienku
  const sep = text.value && !/\s$/.test(text.value) ? ' ' : ''
  text.value = `${text.value}${sep}@${nick} `
  inputRef.value?.focus()
}
// Sprístupní funkciu rodičovi (cez template ref)
defineExpose({ insertMention })

// --- Prípad použitia 11: ostatní členovia kanála vidia, že píšem, aj môj rozpísaný text ---
let typingChannel = null // kanál, do ktorého som naposledy poslal "píšem"
let typingSent = '' // text, ktorý ostatní práve vidia ('' = nepíšem)

watch([() => props.channel?.id ?? null, text], ([channelId, t]) => {
  // príkazy (/join, /kick, ...) nie sú správa, ostatným ich neukazujeme
  const draft = channelId && t.trim() && !t.trimStart().startsWith('/') ? t : ''

  // prepnutie kanála: v pôvodnom kanáli prestávam písať
  if (channelId !== typingChannel) {
    if (typingChannel && typingSent) sendTyping(typingChannel, '')
    typingChannel = channelId
    typingSent = ''
  }
  // posielame iba zmenu (po odoslaní správy sa text vymaže -> odíde '' = prestal som písať)
  if (channelId && draft !== typingSent) {
    sendTyping(channelId, draft)
    typingSent = draft
  }
})

// odchod zo stránky (napr. do nastavení): rozpísaný text u ostatných zmizne
onBeforeUnmount(() => {
  if (typingChannel && typingSent) sendTyping(typingChannel, '')
})

// Odoslanie správy alebo príkazu
async function submit() {
  const raw = text.value.trim()
  // Prázdny text alebo prebiehajúce odosielanie ignorujeme
  if (!raw || sending.value) return
  sending.value = true
  try {
    // Vykonáme príkaz/správu v aktuálnom kanáli (alebo bez kanála)
    const res = await execute(raw, { channelId: props.channel?.id ?? null })
    if (res.ok) {
      text.value = '' // vyčistíme vstup po úspechu
      // Informačná správa (ak ju príkaz vrátil)
      if (res.info) $q.notify({ type: 'positive', message: res.info, multiLine: true, timeout: 3500 })
      // Odovzdáme akciu rodičovi (napr. prepnutie kanála)
      if (res.action) emit('action', res.action)
    } else {
      // Chyba -> zobrazíme červené oznámenie
      $q.notify({ type: 'negative', message: res.error })
    }
  } finally {
    // Vždy (aj pri chybe) odblokujeme odosielanie a vrátime focus do poľa
    sending.value = false
    await nextTick()
    inputRef.value?.focus()
  }
}
</script>
