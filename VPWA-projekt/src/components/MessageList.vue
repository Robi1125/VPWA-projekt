<template>
  <div class="message-list relative-position">
    <div ref="scroller" class="scroller absolute-full" @scroll.passive="onScroll">
      <div class="top-info text-center text-caption text-grey-6 q-pa-sm">
        <q-spinner v-if="state.loading" size="20px" color="primary" />
        <span v-else-if="state.loaded && !state.hasMore">Začiatok histórie kanála</span>
      </div>

      <template v-for="row in rows" :key="row.key">
        <div v-if="row.type === 'day'" class="day-sep row items-center q-px-md q-my-sm">
          <q-separator class="col" />
          <span class="q-px-sm text-caption text-grey-7">{{ row.label }}</span>
          <q-separator class="col" />
        </div>
        <MessageItem v-else :message="row.message" :show-header="row.showHeader" />
      </template>

      <div class="q-pb-sm" />
    </div>

    <q-btn
      v-if="!atBottom"
      fab-mini
      color="primary"
      icon="keyboard_arrow_down"
      class="scroll-fab"
      @click="scrollToBottom(true)"
    >
      <q-badge v-if="unseen" floating color="red" :label="unseen" />
    </q-btn>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useMessageStore } from '@/stores/message'
import MessageItem from './MessageItem.vue'

const props = defineProps({
  channelId: { type: Number, required: true }
})

const auth = useAuthStore()
const store = useMessageStore()
store.channelState(props.channelId)

const scroller = ref(null)
const atBottom = ref(true)
const unseen = ref(0)

const empty = { items: [], hasMore: false, loading: false, loaded: false }
const state = computed(() => store.byChannel[props.channelId] ?? empty)

const dayLabel = (ts) => {
  const d = new Date(ts)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86400000)
  if (d.toDateString() === today.toDateString()) return 'Dnes'
  if (d.toDateString() === yesterday.toDateString()) return 'Včera'
  return d.toLocaleDateString('sk-SK', { day: 'numeric', month: 'long', year: 'numeric' })
}

const rows = computed(() => {
  const out = []
  let prev = null
  let prevDay = null
  for (const m of state.value.items) {
    const day = new Date(m.createdAt).toDateString()
    if (day !== prevDay) {
      out.push({ type: 'day', key: `d-${day}`, label: dayLabel(m.createdAt) })
      prevDay = day
      prev = null
    }
    const showHeader =
      !m.system &&
      (!prev || prev.system || prev.authorId !== m.authorId || m.createdAt - prev.createdAt > 5 * 60_000)
    out.push({ type: 'msg', key: m.id, message: m, showHeader })
    prev = m
  }
  return out
})

function scrollToBottom(smooth = false) {
  const el = scroller.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  atBottom.value = true
  unseen.value = 0
}

async function loadMore() {
  const el = scroller.value
  if (!el || state.value.loading || !state.value.hasMore) return
  const prevHeight = el.scrollHeight
  const prevTop = el.scrollTop
  const count = await store.loadOlder(props.channelId)
  if (!count) return
  await nextTick()
  el.scrollTop = el.scrollHeight - prevHeight + prevTop
  fillIfNeeded()
}

function fillIfNeeded() {
  const el = scroller.value
  if (el && state.value.hasMore && el.scrollHeight <= el.clientHeight + 120) loadMore()
}

function onScroll() {
  const el = scroller.value
  atBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  if (atBottom.value) unseen.value = 0
  if (el.scrollTop < 150) loadMore()
}

const lastMessage = computed(() => state.value.items[state.value.items.length - 1])
watch(
  () => lastMessage.value?.id,
  async (id, oldId) => {
    if (id === undefined || oldId === undefined) return
    const mine = lastMessage.value?.authorId === auth.user?.id
    if (atBottom.value || mine || lastMessage.value?.local) {
      await nextTick()
      scrollToBottom()
    } else {
      unseen.value++
    }
  }
)

onMounted(async () => {
  await store.loadInitial(props.channelId)
  await nextTick()
  scrollToBottom()
  fillIfNeeded()
})
</script>

<style scoped>
.message-list {
  min-height: 0;
}
.scroller {
  overflow-y: auto;
  overscroll-behavior: contain;
}
.scroll-fab {
  position: absolute;
  right: 20px;
  bottom: 16px;
}
</style>
