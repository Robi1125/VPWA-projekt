<template>
  <div class="chat-window column no-wrap fit">
    <q-banner v-if="auth.user?.status === 'offline'" dense class="bg-grey-3 text-grey-9">
      <template #avatar><q-icon name="cloud_off" /></template>
      Si v stave offline – nové správy neprichádzajú. Po prepnutí na online sa kanály aktualizujú.
    </q-banner>
    <q-banner v-else-if="auth.user?.status === 'dnd'" dense class="bg-red-1 text-red-9">
      <template #avatar><q-icon name="do_not_disturb_on" /></template>
      Režim Nerušiť – notifikácie sú vypnuté.
    </q-banner>

    <template v-if="channel">
      <div class="channel-bar row items-center no-wrap q-px-md q-py-xs">
        <q-icon :name="channel.type === 'private' ? 'lock' : 'tag'" class="q-mr-xs" />
        <span class="text-subtitle1 text-weight-medium ellipsis">{{ channel.name }}</span>
        <q-badge class="q-ml-sm" outline :color="channel.type === 'private' ? 'deep-orange' : 'primary'">
          {{ channel.type === 'private' ? 'súkromný' : 'verejný' }}
        </q-badge>
        <q-space />
        <span class="text-caption text-grey-7">{{ channel.memberCount }} členov</span>
      </div>
      <q-separator />
      <MessageList :key="channel.id" :channel-id="channel.id" class="col" />
    </template>

    <div v-else class="col column flex-center text-grey-7 q-pa-lg text-center">
      <q-icon name="forum" size="64px" color="grey-5" />
      <div class="text-h6 q-mt-md">Vitaj v IRC Chate</div>
      <div class="q-mt-sm">Vyber kanál vľavo, alebo sa pripoj do nového príkazom</div>
      <code class="q-mt-sm">/join general</code>
      <div class="q-mt-md text-caption">Zoznam príkazov: <code>/help</code></div>
    </div>
  </div>
</template>

<script setup>
import { useAuthStore } from '@/stores/auth'
import MessageList from './MessageList.vue'

defineProps({
  channel: { type: Object, default: null }
})

const auth = useAuthStore()
</script>
