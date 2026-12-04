import { defineStore } from 'pinia' // defineStore vytvorí Pinia store (centrálne úložisko dát)
import { api, apiError, getToken, setToken } from '@/services/api' // api = axios pre backend, token = prihlásenie uložené v localStorage
import { connectSocket, disconnectSocket } from '@/services/socket' // WebSocket na zmeny v reálnom čase
import { useChannelStore } from './channel' // store s kanálmi
import { useMessageStore } from './message' // store so správami

// Chyby z backendu (anglický text z validátora) preložíme na slovenské hlásenia
function registerError(e) {
  const err = e.response?.data?.errors?.[0] // prvá chyba validácie: { message, field, rule }
  if (err?.rule === 'database.unique' && err.field === 'nickName') return 'Táto prezývka je už obsadená'
  if (err?.rule === 'database.unique' && err.field === 'email') return 'Tento email je už registrovaný'
  return apiError(e, 'Registrácia zlyhala') // iná chyba: text zo servera, alebo všeobecná správa
}

export const useAuthStore = defineStore('auth', { // export = store je dostupný aj v iných súboroch; 'auth' = jedinečný názov store
  state: () => ({ // stav = ukladané údaje; funkcia vracia vždy čerstvú kópiu (potrebné pre $reset)
    user: null, // aktuálne prihlásený používateľ (objekt zo servera)
    ready: false, // session už bola skontrolovaná
  }),

  getters: { // getters = hodnoty vypočítané zo stavu (ako computed)
    isLoggedIn: (s) => !!s.user, // !! zmení hodnotu na true/false: je niekto prihlásený?
    fullName: (s) => (s.user ? `${s.user.firstName} ${s.user.lastName}` : ''), // celé meno, alebo prázdny text ak nikto nie je prihlásený
  },

  actions: { // actions = funkcie, ktoré menia stav; "this" je tento store
    // po načítaní stránky obnoví prihlásenie: ak máme uložený token, opýtame sa servera, komu patrí
    async bootstrap() {
      if (getToken()) {
        try {
          const { data } = await api.get('/account/profile') // GET /api/v1/account/profile s tokenom v hlavičke
          this.startSession(data.data) // Adonis balí odpoveď do { data: ... }
        } catch (e) {
          // 401 = token už neplatí -> zahodíme ho; pri nedostupnom serveri ho necháme na neskôr
          if (e.response?.status === 401) setToken(null)
        }
      }
      this.ready = true // kontrola prebehla (aj keď nikto nebol prihlásený)
    },

    async register({ firstName, lastName, nickName, email, password, passwordConfirmation }) {
      try {
        const { data } = await api.post('/auth/signup', {
          firstName,
          lastName,
          nickName,
          email,
          password,
          passwordConfirmation, // backend sám overí, že sa zhoduje s heslom
        })
        setToken(data.data.token) // server hneď po registrácii vráti aj token -> používateľ je prihlásený
        this.startSession(data.data.user)
      } catch (e) {
        throw new Error(registerError(e), { cause: e }) // stránka register.vue chybu zachytí a zobrazí; cause = pôvodná chyba (na ladenie)
      }
    },

    async login({ login, password }) { // "login" je prezývka alebo email
      try {
        const { data } = await api.post('/auth/login', { login: login.trim(), password })
        setToken(data.data.token)
        this.startSession(data.data.user)
      } catch (e) {
        // 400 = nesprávne údaje; všeobecná chyba, aby sa neprezradilo, či existuje účet
        throw new Error(e.response?.status === 400 ? 'Nesprávne meno alebo heslo' : apiError(e), {
          cause: e,
        })
      }
    },

    async logout() {
      try {
        await api.post('/account/logout') // server zmaže token z databázy
      } catch {
        // aj keď server neodpovie, lokálne odhlásenie musí prebehnúť
      }
      this.clearSession()
    },

    // zahodí token aj všetky dáta prihláseného používateľa
    clearSession() {
      disconnectSocket() // po odhlásení už nechceme dostávať žiadne udalosti
      setToken(null)
      useMessageStore().$reset() // vráti store so správami do počiatočného stavu
      useChannelStore().$reset() // vráti store s kanálmi do počiatočného stavu
      this.user = null // nikto nie je prihlásený; obrazovka sa prepne sama
    },

    // nastaví prihláseného používateľa
    startSession(user) {
      this.user = user // { id, firstName, lastName, nickName, email, status, notifyOnlyMentions, ... }
      // pripájame sa aj v stave offline: server vtedy neposiela správy, ale zmenu stavu z inej karty áno
      connectSocket()
    },
  },
})
