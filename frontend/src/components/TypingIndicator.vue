<template>
  <div v-if="typers.length"> <!-- celý blok existuje len vtedy, ak niekto píše (0 = nepravda) -->
    <!-- rozpísaný text sa zobrazí ako bežná správa (bledšia, lebo ešte nie je odoslaná) -->
    <div v-for="d in drafts" :key="d.id" class="draft"> <!-- pre každý otvorený rozpísaný text jeden blok; :key = unikátne ID -->
      <MessageItem :message="d" /> <!-- rozpísaný text sa vykreslí rovnakým komponentom ako bežná správa -->
    </div>

    <div class="typing-bar row items-center no-wrap q-px-md text-caption text-grey-8"> <!-- lišta "niekto píše": riadok, zarovnanie na stred, bez zalamovania, malé sivé písmo -->
      <q-spinner-dots size="18px" color="primary" class="q-mr-sm" /> <!-- animované bodky; q-mr-sm = malý pravý odstup -->
      <span class="ellipsis"> <!-- ak sa text nezmestí, skráti sa pomocou "…" -->
        <template v-for="(t, i) in typers" :key="t.userId"> <!-- cyklus cez pisateľov; t = pisateľ, i = jeho poradie (od 0) -->
          <span v-if="i > 0">{{ i === typers.length - 1 ? ' a ' : ', ' }}</span> <!-- oddeľovač od druhého mena: pred posledným " a ", inak čiarka -->
          <a class="typer text-primary" href="#" @click.prevent="toggle(t)">{{ t.nick }}</a> <!-- prezývka ako odkaz; .prevent zruší skok na vrch stránky -->
        </template>
        <!-- koncovka vety: pri viacerých pisateľoch množné číslo "píšu…", pri jednom "píše…" -->
        {{ typers.length > 1 ? ' píšu…' : ' píše…' }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue' // computed = odvodené hodnoty, ref = reaktívna premenná
import { useMessageStore } from '@/stores/message' // store so správami (aj s info o písaní)
import MessageItem from './MessageItem.vue' // komponent jednej správy

const props = defineProps({ // vstupy komponentu od rodiča
  channelId: { type: Number, default: null } // ID kanála; ak nie je zadané, je null
})
// 'toggle' - rozpísaný text sa zobrazil alebo skryl (rodič si podľa toho posunie zoznam)
const emit = defineEmits(['toggle']) // zoznam udalostí, ktoré komponent smie posielať rodičovi

const message = useMessageStore() // inštancia storu (názov "message" je skratka pre store správ)
// pisatelia v aktuálnom kanáli; ak kanál nie je zadaný, vráti sa prázdne pole (aby .length nespadlo)
const typers = computed(() => (props.channelId ? message.typingFor(props.channelId) : []))

// id používateľov, ktorých rozpísaný text je práve zobrazený
const openIds = ref([]) // na začiatku nie je otvorený žiadny

// rozpísané texty v tvare správy, aby ich vedel vykresliť MessageItem
const drafts = computed(() => // prepočíta sa vždy, keď sa zmení typers alebo openIds
  typers.value // zoznam pisateľov (.value, lebo je to computed)
    .filter((t) => openIds.value.includes(t.userId)) // ponechá len tých, ktorých sme rozklikli
    .map((t) => ({ // každého pisateľa prerobí na objekt v tvare správy
      id: `draft-${t.userId}`, // unikátne ID, aby sa nepomiešalo so skutočnou správou
      authorId: t.userId, // ID autora
      authorNick: t.nick, // prezývka autora
      text: t.text, // zatiaľ neodoslaný text
      createdAt: Date.now() // aktuálny čas v milisekundách (rozpísaný text nemá vlastný čas)
    }))
)

// klik na prezývku zobrazí alebo skryje rozpísaný text
function toggle(t) { // t = pisateľ, na ktorého sa kliklo
  openIds.value = openIds.value.includes(t.userId) // je už jeho text otvorený?
    ? openIds.value.filter((id) => id !== t.userId) // áno -> nové pole bez neho (zatvorenie)
    : [...openIds.value, t.userId] // nie -> nové pole s ním na konci (otvorenie); ... rozloží prvky
  emit('toggle') // oznámi rodičovi, že sa zmenila výška obsahu (rodič podľa toho odroluje)
}
</script>

<style scoped>
/* scoped = štýly platia len pre tento komponent */
.typing-bar {
  min-height: 24px; /* lišta má minimálnu výšku, aby pri zmene obsahu neskákala */
}
.typer {
  font-weight: 600; /* prezývka polotučným písmom */
  text-decoration: none; /* bez podčiarknutia (odkaz ho má predvolene) */
}
.typer:hover {
  text-decoration: underline; /* podčiarknutie len pri prechode myšou */
}
.draft {
  opacity: 0.6; /* bledšie zobrazenie, lebo správa ešte nie je odoslaná */
}
</style>