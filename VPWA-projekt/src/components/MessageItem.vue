<template>
  <div v-if="message.system" class="system-msg text-caption text-grey-7 text-center q-my-xs q-px-md">
    {{ message.text }}
  </div>

  <div v-else class="message row no-wrap q-px-md" :class="{ 'mention-me': mentionsMe, 'with-header': showHeader }">
    <div class="avatar-col">
      <q-avatar
        v-if="showHeader"
        size="36px"
        text-color="white"
        :style="{ background: avatarColor(message.authorNick) }"
      >
        {{ initials(message.authorNick) }}
      </q-avatar>
      <span v-else class="hover-time text-caption text-grey-6">{{ time }}</span>
    </div>

    <div class="col">
      <div v-if="showHeader" class="row items-baseline q-gutter-x-sm">
        <span class="text-weight-bold">{{ message.authorNick }}</span>
        <span class="text-caption text-grey-6">{{ time }}</span>
        <q-badge v-if="mentionsMe" color="amber-8" label="pre teba" />
      </div>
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
import { NICK_PATTERN } from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { avatarColor, initials } from '@/stores/user'

const props = defineProps({
  message: { type: Object, required: true },
  showHeader: { type: Boolean, default: true }
})

const auth = useAuthStore()

const mentionsMe = computed(() => !!props.message.mentions?.includes(auth.user?.id))

const time = computed(() =>
  new Date(props.message.createdAt).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' })
)
const parts = computed(() => {
  const text = props.message.text ?? ''
  const myNick = `@${auth.user?.nickName ?? ''}`.toLowerCase()
  return text
    .split(new RegExp(`(@${NICK_PATTERN})`, 'g'))
    .filter((t) => t !== '')
    .map((t) => {
      const mention = t.startsWith('@') && new RegExp(`^@${NICK_PATTERN}$`).test(t)
      return { text: t, mention, self: mention && t.toLowerCase() === myNick }
    })
})
</script>

<style scoped>
.message {
  padding-top: 1px;
  padding-bottom: 1px;
  border-left: 3px solid transparent;
}
.message.with-header {
  margin-top: 8px;
}
.message:hover {
  background: rgba(0, 0, 0, 0.03);
}
.avatar-col {
  width: 48px;
  flex: 0 0 48px;
}
.hover-time {
  visibility: hidden;
  font-size: 10px;
}
.message:hover .hover-time {
  visibility: visible;
}
.msg-text {
  white-space: pre-wrap;
  word-break: break-word;
}
.system-msg {
  white-space: pre-line;
  font-style: italic;
}
.mention-me {
  background: #fff8e1;
  border-left-color: #ffb300;
}
.mention-me:hover {
  background: #fff3cd;
}
.mention-tag {
  color: #1565c0;
  font-weight: 600;
}
.mention-self {
  background: #ffe082;
  border-radius: 3px;
  padding: 0 2px;
}
</style>
