<template>
  <div class="member-item">
    <q-item v-ripple clickable dense @click="$emit('mention', member.nickName)">
      <q-item-section avatar>
        <div class="avatar-wrap">
          <q-avatar size="32px" text-color="white" :style="{ background: avatarColor(member.nickName) }">
            {{ initials(member.nickName) }}
          </q-avatar>
          <span class="status-dot status-corner" :class="`bg-${meta.color}`" />
        </div>
      </q-item-section>
      <q-item-section>
        <q-item-label class="ellipsis">
          {{ member.nickName }}
          <q-icon v-if="member.isAdmin" name="star" color="amber-8" size="14px">
            <q-tooltip>Správca kanála</q-tooltip>
          </q-icon>
        </q-item-label>
        <q-item-label caption class="ellipsis">
          {{ member.firstName }} {{ member.lastName }} · {{ meta.label }}
        </q-item-label>
      </q-item-section>
    </q-item>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { STATUS_META, avatarColor, initials } from '@/stores/user'

const props = defineProps({
  member: { type: Object, required: true }
})
defineEmits(['mention'])

const meta = computed(() => STATUS_META[props.member.status] ?? STATUS_META.offline)
</script>

<style scoped>
.avatar-wrap {
  position: relative;
  display: inline-block;
}
.status-corner {
  position: absolute;
  right: -2px;
  bottom: -2px;
  border: 2px solid #fff;
  box-sizing: content-box;
}
</style>
