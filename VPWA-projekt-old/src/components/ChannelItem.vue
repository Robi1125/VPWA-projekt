<template>
  <!-- clickable - riadok je klikateľný; :active - zvýrazní práve otvorený kanál (active-class = farby)
     :class - ak je kanál pozvánka, pridá sa trieda channel-invited (oranžové pozadie)
     $emit('select') - po kliknutí oznámi rodičovi, aby otvoril kanál -->
  <q-item
    clickable
      :active="active"
      active-class="bg-blue-1 text-primary"
    :class="{ 'channel-invited': channel.invited }"
    @click="$emit('select')"
  > <!-- avatar - úzka sekcia vľavo pre ikonu
    :name - súkromný kanál má ikonu zámku (lock), verejný znak # (tag) -->
    <q-item-section avatar>
      <q-icon :name="channel.type === 'private' ? 'lock' : 'tag'" />
    </q-item-section>
    <!-- q-item-section bez props - stredná sekcia, vyplní zvyšné miesto (názov kanála a posledná správa) -->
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
    <!-- side - úzka sekcia vpravo, zaberie len miesto podľa obsahu (odznaky a menu) -->
    <q-item-section side>
      <!-- row - prvky vedľa seba; items-center - vertikálne na stred
      no-wrap - bez zalamovania do nového riadku; q-gutter-xs - medzera 4px medzi prvkami -->
      <div class="row items-center no-wrap q-gutter-xs">
        <!-- 1. odznak: pozvánka (oranžový); inak 2. odznak: počet zmienok @ (červený)
        3. odznak: počet neprečítaných správ (modrý, okrúhly), skrytý pri pozvánke
        `@${mentions}` - šablónový reťazec, napr. @3 -->
        <q-badge v-if="channel.invited" color="orange" label="pozvánka" />
        <q-badge v-else-if="mentions" color="red" :label="`@${mentions}`" />
        <q-badge v-if="unread && !channel.invited" rounded color="primary" :label="unread" />
        <!-- more_vert - tlačidlo s tromi bodkami, otvorí menu
        @click.stop - zastaví šírenie kliknutia, aby sa neotvoril kanál (@click na q-item) -->
        <q-btn flat round dense size="sm" icon="more_vert" @click.stop>
          <q-menu auto-close>
            <q-list dense style="min-width: 170px">
              <!-- clickable - položka menu je klikateľná
              $emit('leave') - oznámi rodičovi, že používateľ chce opustiť kanál (menu sa zavrie cez auto-close) -->
              <q-item clickable @click="$emit('leave')">
                <q-item-section avatar><q-icon name="logout" size="18px" /></q-item-section>
                <q-item-section>Opustiť kanál</q-item-section>
              </q-item>
              <!-- v-if="channel.isAdmin" - položka sa zobrazí len správcovi kanála
              class="text-negative" - červený text a ikona (nebezpečná akcia)
              $emit('remove') - oznámi rodičovi, že používateľ chce kanál zrušiť -->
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
// props - hodnoty, ktoré odovzdáva rodič:
// channel - objekt kanála (povinný); active - kanál je práve otvorený (zvýraznený riadok)
// unread - počet neprečítaných správ; mentions - počet zmienok (@)
defineProps({
  channel: { type: Object, required: true },
  active: { type: Boolean, default: false },
  unread: { type: Number, default: 0 },
  mentions: { type: Number, default: 0 }
})
// emits - udalosti pre rodiča: select - otvoriť kanál, leave - opustiť kanál, remove - zrušiť kanál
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
