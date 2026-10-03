<template>
  <div class="column no-wrap fit">
    <div class="row items-center q-pa-sm">
      <div class="col text-subtitle1 q-pl-xs">
        Členovia
        <span v-if="channels.active" class="text-grey-7">({{ channels.members.length }})</span>
      </div>
    </div>
    <q-separator />

    <q-scroll-area class="col">
      <q-list v-if="channels.active && sorted.length" dense>
        <MemberItem
          v-for="m in sorted"
          :key="m.id"
          :member="m"
          @mention="(nick) => $emit('mention', nick)"
        />
      </q-list>
      <div v-else class="q-pa-md text-caption text-grey-7">Vyber kanál, aby si videl jeho členov.</div>
    </q-scroll-area>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { STATUS_ORDER } from '@/stores/user'
import { useChannelStore } from '@/stores/channel'
import MemberItem from './MemberItem.vue'

defineEmits(['mention'])
const channels = useChannelStore()

const sorted = computed(() =>
  [...channels.members].sort(
    (a, b) =>
      STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
      a.nickName.localeCompare(b.nickName)
  )
)
</script>
