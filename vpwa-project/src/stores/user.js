import { defineStore } from 'pinia'
import { useAuthStore } from './auth'

export const STATUS_META = {
  online: { label: 'Online', color: 'positive' },
  dnd: { label: 'Nerušiť', color: 'negative' },
  offline: { label: 'Offline', color: 'grey-6' },
}
export const STATUS_ORDER = ['online', 'dnd', 'offline']

export function avatarColor(nick = '') {
  let h = 0
  for (const ch of nick) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h}, 55%, 45%)`
}
export const initials = (nick = '') => nick.slice(0, 2).toUpperCase()

// regex vzor povolených znakov v prezývke (použitý pri hľadaní @zmienok)
export const NICK_PATTERN = '[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*'

// obsahuje text zmienku @nick?
export function mentionsNick(text = '', nick = '') {
  if (!nick) return false
  const found = text.match(new RegExp(`@${NICK_PATTERN}`, 'g')) ?? []
  return found.some((m) => m.slice(1).toLowerCase() === nick.toLowerCase())
}

export const useUserStore = defineStore('user', {
  getters: {
    status: () => useAuthStore().user?.status ?? 'offline',
    notifyOnlyMentions: () => !!useAuthStore().user?.notifyOnlyMentions,
  },

  actions: {
    // 1. fáza: stav aj prepínač sa iba zobrazujú, nemajú ďalší účinok
    setStatus(status) {
      useAuthStore().user.status = status
    },

    setNotifyOnlyMentions(value) {
      useAuthStore().user.notifyOnlyMentions = value
    },
  },
})
