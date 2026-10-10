import { defineStore } from 'pinia'
import * as api from '@/services/api'
import { useChannelStore } from './channel'
import { useMessageStore } from './message'
import { useUserStore } from './user'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null, // aktuálne prihlásený používateľ
    ready: false // session už bola skontrolovaná
  }),

  getters: {
    isLoggedIn: (s) => !!s.user,
    fullName: (s) => (s.user ? `${s.user.firstName} ${s.user.lastName}` : '')
  },

  actions: {
    async bootstrap() {
      this.user = await api.restoreSession()
      if (this.user) await this.startSession()
      this.ready = true
    },

    async register(payload) {
      this.user = await api.register(payload)
      await this.startSession()
    },

    async login(payload) {
      this.user = await api.login(payload)
      await this.startSession()
    },

    async logout() {
      useMessageStore().dispose()
      useChannelStore().dispose()
      useUserStore().dispose()
      await api.logout()
      this.user = null
    },

    // realtime odbery + prvé načítanie kanálov
    async startSession() {
      useUserStore().init()
      useChannelStore().init()
      useMessageStore().init()
      await useChannelStore().fetch()
    }
  }
})
