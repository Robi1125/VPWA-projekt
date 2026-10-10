<template>
  <!-- Jeden riadok v zozname členov kanála -->
  <div class="member-item">
    <!-- Klik na riadok vyšle udalosť 'mention' s prezývkou člena -->
    <q-item v-ripple clickable dense @click="$emit('mention', member.nickName)">
      <!-- Ľavá časť: avatar so stavovou bodkou -->
      <q-item-section avatar>
        <!-- Obal, voči ktorému sa polohuje stavová bodka -->
        <div class="avatar-wrap">
          <!-- Farebný avatar: farba aj iniciály sa počítajú z prezývky -->
          <q-avatar size="32px" text-color="white" :style="{ background: avatarColor(member.nickName) }">
            {{ initials(member.nickName) }}
          </q-avatar>
          <!-- Stavová bodka v rohu avatara; farba podľa stavu (bg-green, bg-grey, ...) -->
          <span class="status-dot status-corner" :class="`bg-${meta.color}`" />
        </div>
      </q-item-section>

      <!-- Pravá časť: texty -->
      <q-item-section>
        <!-- Prezývka; dlhý text sa skráti na "..." -->
        <q-item-label class="ellipsis">
          {{ member.nickName }}
          <!-- Hviezdička sa zobrazí iba správcovi kanála -->
          <q-icon v-if="member.isAdmin" name="star" color="amber-8" size="14px">
            <q-tooltip>Správca kanála</q-tooltip>
          </q-icon>
        </q-item-label>
        <!-- Menší popis: celé meno a textový stav -->
        <q-item-label caption class="ellipsis">
          {{ member.firstName }} {{ member.lastName }} · {{ meta.label }}
        </q-item-label>
      </q-item-section>
    </q-item>
  </div>
</template>

<script setup>
import { computed } from 'vue'
// STATUS_META: farba a popis pre každý stav; avatarColor a initials: pomocné funkcie pre avatar
import { STATUS_META, avatarColor, initials } from '@/stores/user'

// Prop od rodiča: objekt člena (povinný)
const props = defineProps({
  member: { type: Object, required: true }
})
// Udalosť smerom k rodičovi: 'mention' (kliknutie na člena)
// Nepriraďuje sa do premennej, lebo ju používa len šablóna cez $emit
defineEmits(['mention'])

// Farba a popis stavu člena; ak je stav neznámy, použije sa 'offline'
const meta = computed(() => STATUS_META[props.member.status] ?? STATUS_META.offline)
</script>

<style scoped>
/* Obal avatara: základ pre absolútne polohovanú bodku */
.avatar-wrap {
  position: relative;
  display: inline-block;
}
/* Stavová bodka v pravom dolnom rohu avatara */
.status-corner {
  position: absolute;
  right: -2px;
  bottom: -2px;
  /* Biely okraj oddeľuje bodku od avatara */
  border: 2px solid #fff;
  /* Okraj sa pripočíta k veľkosti bodky, nezmenšuje ju */
  box-sizing: content-box;
}
</style>