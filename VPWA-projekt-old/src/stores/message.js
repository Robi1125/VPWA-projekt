import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import * as api from '@/services/api'
import { notifyIfNeeded } from '@/services/notificationService'
import { useAuthStore } from './auth'
import { useChannelStore } from './channel'

const PAGE_SIZE = 30
const TYPING_TTL = 8000

let unsub = null
let pruneTimer = null
let localSeq = 0

const numericId = (m) => typeof m.id === 'number'

export const useMessageStore = defineStore('message', {
  state: () => ({
    // { [channelId]: { items, hasMore, loading, loaded } }
    byChannel: {},
    // { [channelId]: { [userId]: { userId, nick, text, ts } } }
    typing: {},
    unread: {},
    mentions: {}
  }),

  getters: {
    typingFor: (s) => (channelId) => Object.values(s.typing[channelId] ?? {}),
    totalUnread: (s) => Object.values(s.unread).reduce((a, b) => a + b, 0)
  },

  actions: {
    init() {
      if (unsub) return
      unsub = api.subscribe((evt) => this.handleEvent(evt))
      pruneTimer = setInterval(() => this.pruneTyping(), 1500)
    },

    dispose() {
      unsub?.()
      unsub = null
      clearInterval(pruneTimer)
      pruneTimer = null
      this.$reset()
    },

    channelState(id) {
      if (!this.byChannel[id]) {
        this.byChannel[id] = { items: [], hasMore: true, loading: false, loaded: false }
      }
      return this.byChannel[id]
    },

    /* ----------------------------- história ----------------------------- */

    async loadInitial(id) {
      const s = this.channelState(id)
      if (s.loaded || s.loading) return
      const me = useAuthStore().user
      s.loading = true
      try {
        const r = await api.getMessages(me.id, id, { limit: PAGE_SIZE })
        s.items = r.items.map(markRaw)
        s.hasMore = r.hasMore
        s.loaded = true
      } finally {
        s.loading = false
      }
    },

    // infinite scroll: staršia stránka (vracia počet načítaných správ)
    async loadOlder(id) {
      const s = this.channelState(id)
      if (!s.loaded || !s.hasMore || s.loading) return 0
      const me = useAuthStore().user
      const oldest = s.items.find(numericId)
      s.loading = true
      try {
        const r = await api.getMessages(me.id, id, { before: oldest?.id, limit: PAGE_SIZE })
        s.items = [...r.items.map(markRaw), ...s.items]
        s.hasMore = r.hasMore
        return r.items.length
      } finally {
        s.loading = false
      }
    },

    /* ------------------------------ odosielanie ------------------------------ */

    async send(channelId, text) {
      const me = useAuthStore().user
      const m = await api.postMessage(me.id, channelId, text)
      this.append(channelId, markRaw(m))
      useChannelStore().touch(channelId, m)
      this.typingOut(channelId, '')
      return m
    },

    // lokálna (nepersistovaná) systémová správa – napr. výstup /list, /help
    pushLocal(channelId, text) {
      const s = this.channelState(channelId)
      s.items.push(
        markRaw({ id: `local-${++localSeq}`, local: true, system: true, text, createdAt: Date.now() })
      )
    },

    append(channelId, m) {
      const s = this.byChannel[channelId]
      if (!s || !s.loaded) return // keď kanál otvoríme, načíta sa z DB
      const from = Math.max(0, s.items.length - 100)
      for (let i = s.items.length - 1; i >= from; i--) {
        if (s.items[i].id === m.id) return // duplicita (vlastná správa príde aj ako udalosť)
      }
      s.items.push(m)
    },

    forget(channelId) {
      delete this.byChannel[channelId]
      delete this.typing[channelId]
      delete this.unread[channelId]
      delete this.mentions[channelId]
    },

    clearUnread(channelId) {
      delete this.unread[channelId]
      delete this.mentions[channelId]
    },

    /* ------------------------------- realtime ------------------------------- */

    handleEvent(evt) {
      if (evt.type === 'message') this.onMessage(evt)
      else if (evt.type === 'typing') this.onTyping(evt)
    },

    onMessage(evt) {
      const me = useAuthStore().user
      if (!me || me.status === 'offline') return // offline: správy neprichádzajú
      if (!evt.memberIds?.includes(me.id)) return

      const channels = useChannelStore()
      const m = markRaw(evt.message)
      this.append(evt.channelId, m)
      if (m.system) return

      channels.touch(evt.channelId, m)
      if (this.typing[evt.channelId]) delete this.typing[evt.channelId][m.authorId]
      if (m.authorId === me.id) return

      if (evt.channelId !== channels.activeId) {
        this.unread[evt.channelId] = (this.unread[evt.channelId] ?? 0) + 1
        if (m.mentions?.includes(me.id)) {
          this.mentions[evt.channelId] = (this.mentions[evt.channelId] ?? 0) + 1
        }
      }
      notifyIfNeeded({ user: me, channel: channels.byId(evt.channelId), message: m })
    },

    onTyping(evt) {
      const me = useAuthStore().user
      if (!me || me.status === 'offline' || evt.userId === me.id) return
      if (!useChannelStore().byId(evt.channelId)) return

      if (!evt.text) {
        if (this.typing[evt.channelId]) delete this.typing[evt.channelId][evt.userId]
        return
      }
      if (!this.typing[evt.channelId]) this.typing[evt.channelId] = {}
      this.typing[evt.channelId][evt.userId] = {
        userId: evt.userId,
        nick: evt.nick,
        text: evt.text,
        ts: Date.now()
      }
    },

    typingOut(channelId, text) {
      const me = useAuthStore().user
      if (!me || me.status === 'offline') return
      api.sendTyping(me, channelId, text)
    },

    pruneTyping() {
      const now = Date.now()
      for (const ch of Object.values(this.typing)) {
        for (const [uid, t] of Object.entries(ch)) {
          if (now - t.ts > TYPING_TTL) delete ch[uid]
        }
      }
    },

    clearTyping() {
      this.typing = {}
    },

    async refreshAll() {
      const channels = useChannelStore()
      await Promise.all(channels.channels.map((c) => this.refreshChannel(c.id)))
    },

    async refreshChannel(id) {
      const s = this.byChannel[id]
      if (!s?.loaded) return
      const me = useAuthStore().user
      const channels = useChannelStore()
      const lastId = [...s.items].reverse().find(numericId)?.id ?? 0

      const r = await api.getMessages(me.id, id, { after: lastId })
      if (r.truncated) {
        // príliš veľa nových správ – načítame odznova
        s.loaded = false
        s.items = []
        s.hasMore = true
        await this.loadInitial(id)
        return
      }
      for (const m of r.items) {
        this.append(id, markRaw(m))
        if (m.system || m.authorId === me.id) continue
        channels.touch(id, m)
        if (id !== channels.activeId) {
          this.unread[id] = (this.unread[id] ?? 0) + 1
          if (m.mentions?.includes(me.id)) this.mentions[id] = (this.mentions[id] ?? 0) + 1
        }
      }
    }
  }
})
