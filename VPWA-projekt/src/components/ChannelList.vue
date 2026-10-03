<template>
  <div class="column no-wrap fit">
    <div class="row items-center q-pa-sm">
      <div class="col text-subtitle1 q-pl-xs">Kanály</div>
      <q-btn flat round dense icon="add" color="primary" @click="showCreate = true">
        <q-tooltip>Vytvoriť alebo pripojiť sa ku kanálu</q-tooltip>
      </q-btn>
    </div>
    <q-separator />

    <q-scroll-area class="col">
      <q-list v-if="channels.channels.length">
        <ChannelItem
          v-for="c in channels.channels"
          :key="c.id"
          :channel="c"
          :active="c.id === channels.activeId"
          :unread="message.unread[c.id] || 0"
          :mentions="message.mentions[c.id] || 0"
          @select="select(c)"
          @leave="leave(c)"
          @remove="remove(c)"
        />
      </q-list>
      <div v-else class="q-pa-md text-caption text-grey-7">
        Zatiaľ nie si v žiadnom kanáli. Klikni na + alebo napíš
        <code>/join general</code> do príkazového riadku.
      </div>
    </q-scroll-area>

    <q-dialog v-model="showCreate">
      <q-card style="min-width: 320px">
        <q-form @submit="create">
          <q-card-section class="text-h6">Kanál</q-card-section>
          <q-card-section class="q-pt-none">
            <q-input
              v-model="name"
              autofocus
              outlined
              dense
              label="Názov kanála"
              hint="Ak kanál neexistuje, vytvorí sa"
              :rules="[(v) => /^[A-Za-z0-9_.-]{1,30}$/.test(v || '') || 'Povolené: písmená, čísla, _ - . (max 30)']"
            />
            <q-toggle v-model="isPrivate" class="q-mt-sm" label="Súkromný kanál" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn v-close-popup flat label="Zrušiť" />
            <q-btn type="submit" color="primary" label="Pripojiť / vytvoriť" :loading="creating" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useQuasar } from 'quasar'
import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'
import ChannelItem from './ChannelItem.vue'

const emit = defineEmits(['select'])
const $q = useQuasar()
const channels = useChannelStore()
const message = useMessageStore()

const showCreate = ref(false)
const name = ref('')
const isPrivate = ref(false)
const creating = ref(false)

async function select(c) {
  await channels.setActive(c.id)
  emit('select')
}

async function create() {
  creating.value = true
  try {
    const r = await channels.join(name.value.trim(), isPrivate.value ? 'private' : 'public')
    $q.notify({ type: 'positive', message: r.created ? 'Kanál vytvorený' : 'Pripojený do kanála' })
    showCreate.value = false
    name.value = ''
    isPrivate.value = false
    emit('select')
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  } finally {
    creating.value = false
  }
}

function leave(c) {
  $q.dialog({
    title: 'Opustiť kanál',
    message: c.isAdmin
      ? `Si správca kanála #${c.name}. Ak ho opustíš, kanál zanikne pre všetkých.`
      : `Naozaj chceš opustiť kanál #${c.name}?`,
    persistent: true,
    ok: { label: 'Opustiť', color: 'negative', flat: true },
    cancel: { label: 'Zrušiť', flat: true }
  }).onOk(async () => {
    try {
      await channels.cancel(c.id)
    } catch (e) {
      $q.notify({ type: 'negative', message: e.message })
    }
  })
}

function remove(c) {
  $q.dialog({
    title: 'Zrušiť kanál',
    message: `Kanál #${c.name} sa natrvalo zruší vrátane histórie správ.`,
    persistent: true,
    ok: { label: 'Zrušiť kanál', color: 'negative', flat: true },
    cancel: { label: 'Späť', flat: true }
  }).onOk(async () => {
    try {
      await channels.quit(c.id)
    } catch (e) {
      $q.notify({ type: 'negative', message: e.message })
    }
  })
}
</script>
