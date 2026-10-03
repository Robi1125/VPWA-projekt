<template>
  <div class="command-input q-pa-sm">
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
      @blur="stopTyping"
    >
      <template #append>
        <q-btn round flat dense color="primary" icon="send" :disable="!text.trim()" :loading="sending" @click="submit" />
      </template>
    </q-input>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { COMMANDS, execute } from '@/services/commandService'
import { useAuthStore } from '@/stores/auth'
import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'

const props = defineProps({
  channel: { type: Object, default: null }
})
const emit = defineEmits(['action'])

const $q = useQuasar()
const auth = useAuthStore()
const channels = useChannelStore()
const messages = useMessageStore()

const text = ref('')
const sending = ref(false)
const inputRef = ref(null)

const placeholder = computed(() =>
  props.channel
    ? `Správa do #${props.channel.name} alebo príkaz (/help)`
    : 'Zadaj príkaz, napr. /join general'
)

let typingChannelId = null 
let idleTimer = null

function stopTyping() {
  clearTimeout(idleTimer)
  if (typingChannelId !== null) {
    messages.typingOut(typingChannelId, '')
    typingChannelId = null
  }
}

watch(text, (val) => {
  const ch = props.channel
  if (!ch) return
  if (!val.trim() || val.startsWith('/')) {
    stopTyping() 
    return
  }
  typingChannelId = ch.id
  messages.typingOut(ch.id, val)
  clearTimeout(idleTimer)
  idleTimer = setTimeout(stopTyping, 6000)
})

watch(
  () => props.channel?.id,
  (_, oldId) => {
    if (oldId != null && typingChannelId === oldId) stopTyping()
  }
)


const suggestions = computed(() => {
  const t = text.value

  if (/^\/[a-z]*$/i.test(t)) {
    return COMMANDS.filter((c) => `/${c.name}`.startsWith(t.toLowerCase())).map((c) => ({
      label: c.usage,
      value: `/${c.name} `
    }))
  }
  const cmd = t.match(/^\/(revoke|kick)\s+@?([\w.-]*)$/i)
  if (cmd && props.channel) {
    const q = cmd[2].toLowerCase()
    return channels.members
      .filter((m) => m.id !== auth.user.id && m.nickName.toLowerCase().startsWith(q))
      .slice(0, 6)
      .map((m) => ({ label: m.nickName, value: `/${cmd[1].toLowerCase()} ${m.nickName}` }))
  }
  const at = t.match(/(?:^|\s)@([\w.-]*)$/)
  if (at && props.channel) {
    const q = at[1].toLowerCase()
    return channels.members
      .filter((m) => m.id !== auth.user.id && m.nickName.toLowerCase().startsWith(q))
      .slice(0, 6)
      .map((m) => ({ label: `@${m.nickName}`, value: m.nickName, mention: true }))
  }
  return []
})

function applySuggestion(s) {
  text.value = s.mention ? text.value.replace(/@[\w.-]*$/, `@${s.value} `) : s.value
  inputRef.value?.focus()
}

function insertMention(nick) {
  const sep = text.value && !/\s$/.test(text.value) ? ' ' : ''
  text.value = `${text.value}${sep}@${nick} `
  inputRef.value?.focus()
}
defineExpose({ insertMention })

async function submit() {
  const raw = text.value.trim()
  if (!raw || sending.value) return
  sending.value = true
  try {
    const res = await execute(raw, { channelId: props.channel?.id ?? null })
    if (res.ok) {
      text.value = ''
      if (res.info) $q.notify({ type: 'positive', message: res.info, multiLine: true, timeout: 3500 })
      if (res.action) emit('action', res.action)
    } else {
      $q.notify({ type: 'negative', message: res.error })
    }
  } finally {
    sending.value = false
    await nextTick()
    inputRef.value?.focus()
  }
}
</script>
