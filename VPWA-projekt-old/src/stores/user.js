import { defineStore } from 'pinia'
import * as api from '@/services/api'
import { useAuthStore } from './auth'
import { useChannelStore } from './channel'
import { useMessageStore } from './message'

export const STATUS_META = {
  online: { label: 'Online', color: 'positive' },
  dnd: { label: 'Nerušiť', color: 'negative' },
  offline: { label: 'Offline', color: 'grey-6' }
}
export const STATUS_ORDER = ['online', 'dnd', 'offline']

export function avatarColor(nick = '') {
  let h = 0
  for (const ch of nick) h = (h * 31 + ch.charCodeAt(0)) % 360
  return `hsl(${h}, 55%, 45%)`
}
export const initials = (nick = '') => nick.slice(0, 2).toUpperCase()

let unsub = null

export const useUserStore = defineStore('user', {
  getters: {
    status: () => useAuthStore().user?.status ?? 'offline',
    notifyOnlyMentions: () => !!useAuthStore().user?.notifyOnlyMentions
  },

  actions: {
    init() {
      if (unsub) return
      unsub = api.subscribe((evt) => this.handleEvent(evt))
    },

    dispose() {
      unsub?.()
      unsub = null
    },

    handleEvent(evt) {
      if (evt.type !== 'user') return
      const auth = useAuthStore()
      if (auth.user && evt.userId === auth.user.id && evt.user) {
        auth.user = { ...auth.user, ...evt.user }
      }
    },

    async setStatus(status) {
      const auth = useAuthStore()
      const prev = auth.user.status
      auth.user = await api.updateUser(auth.user.id, { status })
      if (prev === 'offline' && status !== 'offline') await this.catchUp()
      if (status === 'offline') useMessageStore().clearTyping()
    },

    async setNotifyOnlyMentions(value) {
      const auth = useAuthStore()
      auth.user = await api.updateUser(auth.user.id, { notifyOnlyMentions: value })
    },

    async catchUp() {
      await useChannelStore().refresh()
      await useMessageStore().refreshAll()
    }
  }
})
