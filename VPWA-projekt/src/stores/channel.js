import { defineStore } from 'pinia'
import { Notify } from 'quasar'
import * as api from '@/services/api'
import { useAuthStore } from './auth'
import { useMessageStore } from './message'

let unsub = null
let timer = null

// pozvánky navrchu, potom podľa poslednej aktivity
const sortChannels = (list) =>
  [...list].sort(
    (a, b) => Number(b.invited) - Number(a.invited) || b.lastActivityAt - a.lastActivityAt
  )

export const useChannelStore = defineStore('channel', {
  state: () => ({
    channels: [],
    activeId: null,
    members: [] // členovia aktívneho kanála
  }),

  getters: {
    active: (s) => s.channels.find((c) => c.id === s.activeId) ?? null,
    byId: (s) => (id) => s.channels.find((c) => c.id === id) ?? null
  },

  actions: {
    init() {
      if (unsub) return
      unsub = api.subscribe((evt) => this.handleEvent(evt))
      // 30 dní inaktivity: pravidelne overíme, či niektorý kanál nezanikol
      timer = setInterval(() => this.refresh(), 60_000)
    },

    dispose() {
      unsub?.()
      unsub = null
      clearInterval(timer)
      timer = null
      this.$reset()
    },

    async fetch() {
      const me = useAuthStore().user
      if (!me) return
      const list = await api.getChannels(me.id)
      const gone = this.channels.filter((c) => !list.some((n) => n.id === c.id))
      this.channels = list
      gone.forEach((c) => useMessageStore().forget(c.id))
      if (this.activeId && !list.some((c) => c.id === this.activeId)) {
        this.activeId = null
        this.members = []
      }
    },

    async refresh() {
      await this.fetch()
      await this.fetchMembers()
    },

    async fetchMembers() {
      const me = useAuthStore().user
      if (!me || !this.activeId) {
        this.members = []
        return
      }
      try {
        this.members = await api.getMembers(me.id, this.activeId)
      } catch {
        this.members = []
      }
    },

    async setActive(id) {
      const me = useAuthStore().user
      const msg = useMessageStore()
      this.activeId = id
      if (id == null) {
        this.members = []
        return
      }
      msg.clearUnread(id)
      const ch = this.byId(id)
      if (ch?.invited) {
        // pozvánka bola "videná" – zvýraznenie a topovanie zmizne
        await api.markInviteSeen(me.id, id)
        await this.fetch()
      }
      await Promise.all([msg.loadInitial(id), this.fetchMembers()])
    },

    // lokálna aktualizácia zoznamu pri novej správe (bez čítania celej DB)
    touch(channelId, message) {
      if (message.system) return
      const ch = this.channels.find((c) => c.id === channelId)
      if (!ch) return
      ch.lastActivityAt = message.createdAt
      ch.lastMessage = { nick: message.authorNick, text: message.text }
      this.channels = sortChannels(this.channels)
    },

    async join(name, type = 'public') {
      const me = useAuthStore().user
      const r = await api.joinChannel(me.id, name, type)
      await this.fetch()
      await this.setActive(r.channel.id)
      return r
    },

    invite(channelId, nick) {
      return api.inviteMember(useAuthStore().user.id, channelId, nick)
    },

    revoke(channelId, nick) {
      return api.revokeMember(useAuthStore().user.id, channelId, nick)
    },

    kick(channelId, nick) {
      return api.kickMember(useAuthStore().user.id, channelId, nick)
    },

    async quit(channelId) {
      await api.quitChannel(useAuthStore().user.id, channelId)
      await this.fetch()
    },

    async cancel(channelId) {
      await api.cancelMembership(useAuthStore().user.id, channelId)
      await this.fetch()
    },

    async handleEvent(evt) {
      const me = useAuthStore().user
      if (!me) return

      if (evt.type === 'user') {
        if (this.activeId) this.fetchMembers() // zmena stavu člena
        return
      }
      if (evt.type !== 'channel') return

      const involved = evt.memberIds?.includes(me.id) || evt.targetUserId === me.id
      if (!involved) return
      if (me.status === 'offline') return // offline: nič neprichádza, po online sa všetko dotiahne

      await this.fetch()

      const label = `#${evt.channelName}`
      if (evt.targetUserId === me.id) {
        if (evt.kind === 'invite') {
          Notify.create({ type: 'info', icon: 'mail', message: `${evt.actorNick} ťa pozval do kanála ${label}` })
        } else if (evt.kind === 'revoke') {
          Notify.create({ type: 'warning', message: `Bol si odobraný z kanála ${label}` })
        } else if (evt.kind === 'ban') {
          Notify.create({ type: 'negative', message: `Bol si natrvalo vyhodený z kanála ${label}` })
        }
      }
      if (evt.kind === 'deleted' && evt.actorId !== me.id) {
        Notify.create({ type: 'warning', message: `Kanál ${label} bol zrušený` })
      }
      if (evt.kind === 'expired') {
        Notify.create({ type: 'warning', message: `Kanál ${label} zanikol po 30 dňoch nečinnosti` })
      }

      if (evt.channelId === this.activeId) await this.fetchMembers()
    }
  }
})
