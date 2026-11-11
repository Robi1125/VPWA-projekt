<template>
  <!-- Systémová správa (napr. "Používateľ Robi vytvoril kanál"): len centrovaný sivý text -->
  <div v-if="message.system" class="system-msg text-caption text-grey-7 text-center q-my-xs q-px-md">
    <!-- Text systémovej správy -->
    {{ message.text }}
  </div>

  <!-- Bežná správa; triedy: mention-me = správa zmieňuje mňa, with-header = má hlavičku -->
  <div v-else class="message row no-wrap q-px-md" :class="{ 'mention-me': mentionsMe, 'with-header': showHeader }">
    <!-- Ľavý stĺpec: avatar, alebo (bez hlavičky) čas zobrazený pri prejdení myšou -->
    <div class="avatar-col">
      <!-- Farebný avatar: farba aj iniciály sa počítajú z prezývky autora -->
      <q-avatar
        v-if="showHeader"
        size="36px"
        text-color="white"
        :style="{ background: avatarColor(message.authorNick) }"
      >
        {{ initials(message.authorNick) }}
      </q-avatar>
      <!-- Bez hlavičky: čas je skrytý a zobrazí sa až po prejdení myšou (CSS) -->
      <span v-else class="hover-time text-caption text-grey-6">{{ time }}</span>
    </div>

    <!-- Pravý stĺpec: hlavička a text správy -->
    <div class="col">
      <!-- Hlavička: prezývka autora a čas -->
      <div v-if="showHeader" class="row items-baseline q-gutter-x-sm">
        <span class="text-weight-bold">{{ message.authorNick }}</span>
        <span class="text-caption text-grey-6">{{ time }}</span>
      </div>
      <!-- Text správy po častiach; zmienky (@prezývka) sa vykreslia ako samostatné span-y.
           Zalomenie pri <span> je zámerné: .msg-text má pre-wrap, takže by medzery/odriadkovanie
           medzi span-mi sa zobrazili v texte. -->
      <div class="msg-text">
        <span
          v-for="(p, i) in parts"
          :key="i"
          :class="p.mention ? ['mention-tag', { 'mention-self': p.self }] : null"
          >{{ p.text }}</span
        >
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
// avatarColor a initials sa používajú v šablóne; NICK_PATTERN: regex vzor povolených znakov v prezývke
// MENTION_PATTERN: regex celej @zmienky (pred @ nesmie byť písmeno, aby email nebol zmienka)
import { MENTION_PATTERN, NICK_PATTERN, avatarColor, initials, mentionsNick } from '@/stores/user'

// Props od rodiča: správa (povinná) a to, či sa má zobraziť hlavička (avatar + meno)
const props = defineProps({
  message: { type: Object, required: true },
  showHeader: { type: Boolean, default: true }
})

const auth = useAuthStore()

// Je správa adresovaná prihlásenému používateľovi?
// Správy zo servera majú pole `mentions` (id adresátov, ktorí sú členmi kanála);
// lokálne správy a rozpísaný text ho nemajú, tam sa hľadá @mojNick priamo v texte.
const mentionsMe = computed(() =>
  Array.isArray(props.message.mentions)
    ? props.message.mentions.includes(auth.user?.id)
    : mentionsNick(props.message.text, auth.user?.nickName)
)

// Čas správy vo formáte hodiny:minúty (slovenské nastavenia)
const time = computed(() =>
  new Date(props.message.createdAt).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' })
)

// Rozdelí text správy na časti, aby sa zmienky (@prezývka) dali zvýrazniť
const parts = computed(() => {
  const text = props.message.text ?? ''
  // Vlastná prezývka so znakom @, malými písmenami (na porovnanie)
  const myNick = `@${auth.user?.nickName ?? ''}`.toLowerCase()
  return text
    // Zátvorky v regexe zachovajú zmienky vo výsledku rozdelenia
    .split(new RegExp(`(${MENTION_PATTERN})`, 'g'))
    // Odstránime prázdne reťazce (vznikajú napr. keď správa začína zmienkou)
    .filter((t) => t !== '')
    .map((t) => {
      // Je táto časť skutočná zmienka? (celá časť zodpovedá vzoru prezývky)
      const mention = t.startsWith('@') && new RegExp(`^@${NICK_PATTERN}$`).test(t)
      // self = zmienka sa týka práve mňa (iba ak je mi správa naozaj adresovaná)
      return { text: t, mention, self: mention && mentionsMe.value && t.toLowerCase() === myNick }
    })
})
</script>

<style scoped>
/* Riadok správy; priehľadný ľavý okraj, aby sa pri zvýraznení nepposunul obsah */
.message {
  padding-top: 1px;
  padding-bottom: 1px;
  border-left: 3px solid transparent;
}
/* Správa s hlavičkou má väčší odstup od predchádzajúcej */
.message.with-header {
  margin-top: 8px;
}
/* Jemné zvýraznenie pozadia pri prejdení myšou */
.message:hover {
  background: rgba(0, 0, 0, 0.03);
}
/* Pevná šírka ľavého stĺpca (avatar / čas) */
.avatar-col {
  width: 48px;
  flex: 0 0 48px;
}
/* Čas bez hlavičky: skrytý, ale zaberá miesto */
.hover-time {
  visibility: hidden;
  font-size: 10px;
}
/* Čas sa zobrazí po prejdení myšou nad správou */
.message:hover .hover-time {
  visibility: visible;
}
/* Zachová zalomenia riadkov a zalomí príliš dlhé slová */
.msg-text {
  white-space: pre-wrap;
  word-break: break-word;
}
/* Systémová správa: zachová zalomenia, kurzíva */
.system-msg {
  white-space: pre-line;
  font-style: italic;
}
/* Správa, ktorá zmieňuje mňa: žlté pozadie a oranžový pruh vľavo */
.mention-me {
  background: #fff8e1;
  border-left-color: #ffb300;
}
.mention-me:hover {
  background: #fff3cd;
}
/* Každá zmienka (@prezývka): modrá, tučná */
.mention-tag {
  color: #1565c0;
  font-weight: 600;
}
/* Zmienka, ktorá sa týka mňa: navyše žlté pozadie so zaoblenými rohmi */
.mention-self {
  background: #ffe082;
  border-radius: 3px;
  padding: 0 2px;
}
</style>