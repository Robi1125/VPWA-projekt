import { defineStore } from 'pinia'
import { Notify } from 'quasar'
import { nextId } from '@/data/seed'
import { useAuthStore } from './auth'
import { useChannelStore } from './channel'
import { mentionsNick } from './user'

const PREVIEW_LEN = 90

export const useMessageStore = defineStore('message', {
  state: () => ({
    // { [channelId]: [správy] }
    byChannel: {},
    // { [channelId]: [{ userId, nick, text }] } – kto práve píše (natvrdo zadané)
    typing: {},
    unread: {},
    mentions: {},
  }),

  getters: {
    typingFor: (s) => (channelId) => s.typing[channelId] ?? [],
    totalUnread: (s) => Object.values(s.unread).reduce((a, b) => a + b, 0),
  },

  actions: {
    load(seed) {
      this.byChannel = seed.messages
      this.typing = seed.typing
      this.unread = seed.unread
      this.mentions = seed.mentions
    },

    send(channelId, text) {
      const me = useAuthStore().user
      const channels = useChannelStore()
      const m = {
        id: nextId(),
        channelId,
        authorId: me.id,
        authorNick: me.nickName,
        text,
        createdAt: Date.now(),
      }
      ;(this.byChannel[channelId] ??= []).push(m)
      channels.touch(channelId, m)

      // ukážka notifikácie: správa adresovaná mne samému (@mojNick)
      if (mentionsNick(text, me.nickName)) {
        Notify.create({
          icon: 'chat',
          message: `${m.authorNick} • #${channels.byId(channelId)?.name} (pre teba)`,
          caption: text.length > PREVIEW_LEN ? text.slice(0, PREVIEW_LEN - 1).trimEnd() + '…' : text,
          timeout: 6000,
        })
      }
      return m
    },

    // systémová správa v kanáli – napr. výstup /list, /help alebo "vytvoril kanál"
    pushLocal(channelId, text) {
      ;(this.byChannel[channelId] ??= []).push({
        id: nextId(),
        channelId,
        local: true,
        system: true,
        text,
        createdAt: Date.now(),
      })
    },

    forget(channelId) {
      delete this.byChannel[channelId]
      delete this.typing[channelId]
      this.clearUnread(channelId)
    },

    clearUnread(channelId) {
      delete this.unread[channelId]
      delete this.mentions[channelId]
    },
  },
})
