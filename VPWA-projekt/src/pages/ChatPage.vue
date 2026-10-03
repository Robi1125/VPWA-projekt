<template>
  <q-layout view="hHh LpR fFf">
    <AppHeader title="IRC Chat" show-toggles @toggle-left="leftOpen = !leftOpen" @toggle-right="rightOpen = !rightOpen" />

    <q-drawer v-model="leftOpen" show-if-above side="left" bordered :width="290" :breakpoint="900">
      <ChannelList @select="onSelect" />
    </q-drawer>

    <q-drawer v-model="rightOpen" show-if-above side="right" bordered :width="250" :breakpoint="1200">
      <MemberList @mention="onMention" />
    </q-drawer>

    <q-page-container>
      <q-page :style-fn="pageStyle">
        <ChatWindow :channel="channels.active" />
      </q-page>
    </q-page-container>

    <q-footer bordered class="bg-white text-dark">
      <TypingIndicator :channel-id="channels.active?.id ?? null" />
      <CommandInput ref="inputRef" :channel="channels.active" @action="onAction" />
    </q-footer>
  </q-layout>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import AppHeader from '@/components/AppHeader.vue'
import ChannelList from '@/components/ChannelList.vue'
import ChatWindow from '@/components/ChatWindow.vue'
import CommandInput from '@/components/CommandInput.vue'
import MemberList from '@/components/MemberList.vue'
import TypingIndicator from '@/components/TypingIndicator.vue'
import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'

const $q = useQuasar()
const channels = useChannelStore()
const messages = useMessageStore()

const leftOpen = ref(false)
const rightOpen = ref(false)
const inputRef = ref(null)

const pageStyle = (offset) => ({ height: offset ? `calc(100vh - ${offset}px)` : '100vh' })

function onSelect() {
  if ($q.screen.lt.md) leftOpen.value = false
}

function onMention(nick) {
  inputRef.value?.insertMention(nick)
}

function onAction(action) {
  if (action === 'members') rightOpen.value = true
}

watch(
  () => messages.totalUnread,
  (n) => {
    document.title = n ? `(${n}) IRC Chat` : 'IRC Chat'
  },
  { immediate: true }
)

onMounted(async () => {
  if (!channels.activeId) {
    const first = channels.channels.find((c) => !c.invited)
    if (first) await channels.setActive(first.id)
  } else {
    await channels.setActive(channels.activeId)
  }
})

onBeforeUnmount(() => {
  document.title = 'IRC Chat'
})
</script>
