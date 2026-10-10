import { defineStore } from 'pinia'
import { SEED_USERS, createSeed } from '@/data/seed'
import { useChannelStore } from './channel'
import { useMessageStore } from './message'

const ACCOUNTS_KEY = 'irc_accounts_v1' // zaregistrované účty
const SESSION_KEY = 'irc_session_v1' // id prihláseného používateľa

function hash(str) {
  let h = 5381
  for (const ch of str) h = ((h << 5) + h + ch.charCodeAt(0)) | 0
  return String(h)
}

const DEMO_ACCOUNT = {
  id: 100,
  firstName: 'Demo',
  lastName: 'Používateľ',
  nickName: 'demo',
  email: 'demo@irc.sk',
  passwordHash: hash('demo123'),
}

function storedAccounts() {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS_KEY)) ?? []
  } catch {
    return []
  }
}

const allAccounts = () => [DEMO_ACCOUNT, ...storedAccounts()]
const same = (a, b) => a.toLowerCase() === b.toLowerCase()

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null, // aktuálne prihlásený používateľ
    ready: false, // session už bola skontrolovaná
  }),

  getters: {
    isLoggedIn: (s) => !!s.user,
    fullName: (s) => (s.user ? `${s.user.firstName} ${s.user.lastName}` : ''),
  },

  actions: {
    // po načítaní stránky obnoví prihlásenie z localStorage
    bootstrap() {
      const id = localStorage.getItem(SESSION_KEY)
      const account = allAccounts().find((a) => String(a.id) === id)
      if (account) this.startSession(account)
      this.ready = true
    },

    register({ firstName, lastName, nickName, email, password }) {
      const accounts = allAccounts()
      if ([...accounts, ...SEED_USERS].some((u) => same(u.nickName, nickName))) {
        throw new Error('Táto prezývka je už obsadená')
      }
      if (accounts.some((u) => same(u.email, email))) {
        throw new Error('Tento email je už registrovaný')
      }
      const account = {
        id: Date.now(),
        firstName,
        lastName,
        nickName,
        email,
        passwordHash: hash(password),
      }
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...storedAccounts(), account]))
      this.startSession(account)
    },

    login({ login, password }) {
      const key = login.trim()
      const account = allAccounts().find((a) => same(a.nickName, key) || same(a.email, key))
      if (!account || account.passwordHash !== hash(password)) {
        throw new Error('Nesprávne meno alebo heslo')
      }
      this.startSession(account)
    },

    logout() {
      localStorage.removeItem(SESSION_KEY)
      useMessageStore().$reset()
      useChannelStore().$reset()
      this.user = null
    },

    // nastaví používateľa a načíta natvrdo zadané kanály a správy
    startSession(account) {
      // eslint-disable-next-line no-unused-vars
      const { passwordHash, ...profile } = account
      this.user = { ...profile, status: 'online', notifyOnlyMentions: false }
      localStorage.setItem(SESSION_KEY, String(account.id))

      const seed = createSeed(this.user)
      useChannelStore().load(seed)
      useMessageStore().load(seed)
    },
  },
})
