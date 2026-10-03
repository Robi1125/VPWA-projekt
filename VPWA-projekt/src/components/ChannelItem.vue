<template>
  <q-item
    clickable
    :active="active"
    active-class="bg-blue-1 text-primary"
    :class="{ 'channel-invited': channel.invited }"
    @click="$emit('select')"
  >
    <q-item-section avatar>
      <q-icon :name="channel.type === 'private' ? 'lock' : 'tag'" />
    </q-item-section>

    <q-item-section>
      <q-item-label class="ellipsis" :class="{ 'text-weight-bold': unread || channel.invited }">
        {{ channel.name }}
        <q-icon v-if="channel.isAdmin" name="star" color="amber-8" size="14px">
          <q-tooltip>Si správca kanála</q-tooltip>
        </q-icon>
      </q-item-label>
      <q-item-label caption lines="1">
        <template v-if="channel.invited">Máš novú pozvánku</template>
        <template v-else-if="channel.lastMessage">
          {{ channel.lastMessage.nick }}: {{ channel.lastMessage.text }}
        </template>
        <template v-else>Zatiaľ žiadne správy</template>
      </q-item-label>
    </q-item-section>

    <q-item-section side>
      <div class="row items-center no-wrap q-gutter-xs">
        <q-badge v-if="channel.invited" color="orange" label="pozvánka" />
        <q-badge v-else-if="mentions" color="red" :label="`@${mentions}`" />
        <q-badge v-if="unread && !channel.invited" rounded color="primary" :label="unread" />

        <q-btn flat round dense size="sm" icon="more_vert" @click.stop>
          <q-menu auto-close>
            <q-list dense style="min-width: 170px">
              <q-item clickable @click="$emit('leave')">
                <q-item-section avatar><q-icon name="logout" size="18px" /></q-item-section>
                <q-item-section>Opustiť kanál</q-item-section>
              </q-item>
              <q-item v-if="channel.isAdmin" clickable class="text-negative" @click="$emit('remove')">
                <q-item-section avatar><q-icon name="delete" size="18px" /></q-item-section>
                <q-item-section>Zrušiť kanál</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-btn>
      </div>
    </q-item-section>
  </q-item>
</template>

<script setup>
defineProps({
  channel: { type: Object, required: true },
  active: { type: Boolean, default: false },
  unread: { type: Number, default: 0 },
  mentions: { type: Number, default: 0 }
})
defineEmits(['select', 'leave', 'remove'])
</script>

<style scoped>
.channel-invited {
  background: #fff3e0;
  border-left: 4px solid #fb8c00;
  animation: invite-pulse 2s ease-in-out 3;
}
@keyframes invite-pulse {
  50% {
    background: #ffe0b2;
  }
}
</style>
