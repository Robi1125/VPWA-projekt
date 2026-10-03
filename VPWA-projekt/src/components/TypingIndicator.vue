<template>
  <div class="typing-bar row items-center no-wrap q-px-md text-caption text-grey-8">
    <template v-if="typers.length">
      <q-spinner-dots size="18px" color="primary" class="q-mr-sm" />
      <span class="ellipsis">
        <template v-for="(t, i) in typers" :key="t.userId">
          <span v-if="i > 0">{{ i === typers.length - 1 ? ' a ' : ', ' }}</span>
          <a class="typer text-primary" href="#" @click.prevent="open(t)">{{ t.nick }}</a>
        </template>
        {{ typers.length > 1 ? ' píšu…' : ' píše…' }}
      </span>
    </template>
  </div>

  <q-dialog v-model="dialogOpen">
    <q-card style="min-width: 320px; max-width: 90vw">
      <q-card-section class="row items-center q-pb-none">
        <div class="text-subtitle1">{{ selectedNick }} – rozpísaný text</div>
        <q-space />
        <q-btn v-close-popup icon="close" flat round dense />
      </q-card-section>
      <q-card-section>
        <div class="draft">
          <template v-if="draft">{{ draft }}</template>
          <span v-else class="text-grey-6">(momentálne nepíše)</span>
        </div>
        <div class="text-caption text-grey-6 q-mt-sm">Zobrazuje sa v reálnom čase, pred odoslaním.</div>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useMessageStore } from '@/stores/message'

const props = defineProps({
  channelId: { type: Number, default: null }
})

const message = useMessageStore()
const typers = computed(() => (props.channelId ? message.typingFor(props.channelId) : []))

const selectedId = ref(null)
const selectedNick = ref('')
const dialogOpen = computed({
  get: () => selectedId.value !== null,
  set: (v) => {
    if (!v) selectedId.value = null
  }
})
const draft = computed(() => typers.value.find((t) => t.userId === selectedId.value)?.text ?? '')

function open(t) {
  selectedId.value = t.userId
  selectedNick.value = t.nick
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
  white-space: pre-wrap;
  word-break: break-word;
  background: #f5f5f5;
  border-radius: 6px;
  padding: 10px 12px;
  min-height: 48px;
}
</style>
