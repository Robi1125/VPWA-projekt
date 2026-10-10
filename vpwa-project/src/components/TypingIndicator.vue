<template>
  <div v-if="typers.length">
    <!-- rozpísaný text sa zobrazí ako bežná správa (bledšia, lebo ešte nie je odoslaná) -->
    <div v-for="d in drafts" :key="d.id" class="draft">
      <MessageItem :message="d" />
    </div>

    <div class="typing-bar row items-center no-wrap q-px-md text-caption text-grey-8">
      <q-spinner-dots size="18px" color="primary" class="q-mr-sm" />
      <span class="ellipsis">
        <template v-for="(t, i) in typers" :key="t.userId">
          <span v-if="i > 0">{{ i === typers.length - 1 ? ' a ' : ', ' }}</span>
          <a class="typer text-primary" href="#" @click.prevent="toggle(t)">{{ t.nick }}</a>
        </template>
        {{ typers.length > 1 ? ' píšu…' : ' píše…' }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useMessageStore } from '@/stores/message'
import MessageItem from './MessageItem.vue'

const props = defineProps({
  channelId: { type: Number, default: null }
})
// 'toggle' - rozpísaný text sa zobrazil alebo skryl (rodič si podľa toho posunie zoznam)
const emit = defineEmits(['toggle'])

const message = useMessageStore()
const typers = computed(() => (props.channelId ? message.typingFor(props.channelId) : []))

// id používateľov, ktorých rozpísaný text je práve zobrazený
const openIds = ref([])

// rozpísané texty v tvare správy, aby ich vedel vykresliť MessageItem
const drafts = computed(() =>
  typers.value
    .filter((t) => openIds.value.includes(t.userId))
    .map((t) => ({
      id: `draft-${t.userId}`,
      authorId: t.userId,
      authorNick: t.nick,
      text: t.text,
      createdAt: Date.now()
    }))
)

// klik na prezývku zobrazí alebo skryje rozpísaný text
function toggle(t) {
  openIds.value = openIds.value.includes(t.userId)
    ? openIds.value.filter((id) => id !== t.userId)
    : [...openIds.value, t.userId]
  emit('toggle')
}
</script>

<style scoped>
.typing-bar {
  min-height: 24px;
}
.typer {
  font-weight: 600;
  text-decoration: none;
}
.typer:hover {
  text-decoration: underline;
}
.draft {
  opacity: 0.6;
}
</style>
