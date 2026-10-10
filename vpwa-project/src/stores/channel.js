import { defineStore } from 'pinia'
import { SEED_USERS, nextId } from '@/data/seed'
import { useAuthStore } from './auth'
import { useMessageStore } from './message'

const CHANNEL_RE = /^[A-Za-z0-9_.-]{1,30}$/

// pozvánky navrchu, potom podľa poslednej aktivity
const sortChannels = (list) =>
  [...list].sort(
    (a, b) => Number(b.invited) - Number(a.invited) || b.lastActivityAt - a.lastActivityAt,
  )

export const useChannelStore = defineStore('channel', {
  state: () => ({
    channels: [], // kanály, v ktorých som členom
    others: [], // existujúce verejné kanály, v ktorých nie som
    activeId: null,
  }),

  getters: {
    active: (s) => s.channels.find((c) => c.id === s.activeId) ?? null,
    byId: (s) => (id) => s.channels.find((c) => c.id === id) ?? null,

    // členovia aktívneho kanála
    members() {
      const ch = this.active
      if (!ch) return []
      const me = useAuthStore().user
      return ch.members.map((id) => {
        const u = id === me.id ? me : SEED_USERS.find((x) => x.id === id)
        return { ...u, isAdmin: ch.adminId === id }
      })
    },
  },

  actions: {
    load(seed) {
      this.channels = sortChannels(seed.channels)
      this.others = seed.others
      this.activeId = null
    },

    setActive(id) {
      this.activeId = id
      if (id == null) return
      useMessageStore().clearUnread(id)
      const ch = this.byId(id)
      if (ch?.invited) {
        // pozvánka bola "videná" – zvýraznenie a topovanie zmizne
        ch.invited = false
        this.channels = sortChannels(this.channels)
      }
    },

    // aktualizácia zoznamu pri novej správe
    touch(channelId, message) {
      const ch = this.byId(channelId)
      if (!ch) return
      ch.lastActivityAt = message.createdAt
      this.channels = sortChannels(this.channels)
    },

    // /join channelName [private] – vstúpi do kanála, alebo ho vytvorí, ak neexistuje
    join(name, type = 'public') {
      name = String(name ?? '').trim()
      if (!CHANNEL_RE.test(name)) {
        throw new Error('Názov kanála: 1–30 znakov (písmená, čísla, _ - .)')
      }
      const me = useAuthStore().user
      const sameName = (c) => c.name.toLowerCase() === name.toLowerCase()

      const mine = this.channels.find(sameName)
      if (mine) {
        this.setActive(mine.id)
        return { channel: mine, created: false, already: true }
      }

      let channel = this.others.find(sameName)
      const created = !channel
      if (channel) {
        this.others = this.others.filter((c) => c.id !== channel.id)
        channel.members.push(me.id)
      } else {
        channel = {
          id: nextId(),
          name,
          type: type === 'private' ? 'private' : 'public',
          adminId: me.id,
          isAdmin: true,
          invited: false,
          members: [me.id],
          lastActivityAt: Date.now(),
        }
      }
      this.channels = sortChannels([...this.channels, channel])
      useMessageStore().pushLocal(
        channel.id,
        `Používateľ ${me.nickName} ${created ? 'vytvoril kanál' : 'vstúpil do kanála'}`,
      )
      this.setActive(channel.id)
      return { channel, created }
    },

    // /cancel – opustí kanál; ak je to správca, kanál zaniká
    cancel(channelId) {
      const ch = this.byId(channelId)
      if (!ch) throw new Error('Kanál neexistuje')
      if (ch.isAdmin) return this.quit(channelId)

      const me = useAuthStore().user
      ch.members = ch.members.filter((id) => id !== me.id)
      this.channels = this.channels.filter((c) => c.id !== channelId)
      // verejný kanál existuje ďalej, dá sa doň vrátiť cez /join
      if (ch.type === 'public') this.others.push(ch)
      else useMessageStore().forget(channelId)
      if (this.activeId === channelId) this.activeId = null
    },

    // zrušenie kanála – iba správca
    quit(channelId) {
      const ch = this.byId(channelId)
      if (!ch) throw new Error('Kanál neexistuje')
      if (!ch.isAdmin) throw new Error('Kanál môže zrušiť iba správca')
      this.channels = this.channels.filter((c) => c.id !== channelId)
      useMessageStore().forget(channelId)
      if (this.activeId === channelId) this.activeId = null
    },
  },
})
