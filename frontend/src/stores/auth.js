import { defineStore } from 'pinia' // defineStore vytvorí Pinia store (centrálne úložisko dát)
import { SEED_USERS, createSeed } from '@/data/seed' // SEED_USERS = vopred pripravení používatelia, createSeed = vytvorí počiatočné dáta (kanály, správy)
import { useChannelStore } from './channel' // store s kanálmi
import { useMessageStore } from './message' // store so správami

const ACCOUNTS_KEY = 'irc_accounts_v1' // zaregistrované účty
const SESSION_KEY = 'irc_session_v1' // id prihláseného používateľa

// jednoduchý hash hesla (algoritmus djb2); NIE je bezpečný, vhodný len na demo/školský projekt
function hash(str) { // zmení text (heslo) na číslo zapísané ako text
  let h = 5381 // počiatočná hodnota algoritmu djb2
  for (const ch of str) h = ((h << 5) + h + ch.charCodeAt(0)) | 0 // pre každý znak: h * 33 + kód znaku; | 0 orezá výsledok na 32-bitové číslo
  return String(h) // výsledok vrátime ako text
}

const DEMO_ACCOUNT = { // pevne zadaný demo účet, funguje bez registrácie
  id: 100, // jedinečné ID účtu
  firstName: 'Demo', // krstné meno
  lastName: 'Používateľ', // priezvisko
  nickName: 'demo', // prezývka (na prihlásenie)
  email: 'demo@irc.sk', // email (aj ním sa dá prihlásiť)
  passwordHash: hash('demo123'), // uložený je len hash hesla "demo123", nie samotné heslo
}

function storedAccounts() { // vráti účty zaregistrované v tomto prehliadači
  try { // pokus o načítanie
    return JSON.parse(localStorage.getItem(ACCOUNTS_KEY)) ?? [] // text z localStorage zmení na pole; ?? [] = ak nič nie je, vráti prázdne pole
  } catch { // ak je uložený text poškodený (JSON.parse zlyhá)
    return [] // správame sa, akoby nebol žiadny účet
  }
}

const allAccounts = () => [DEMO_ACCOUNT, ...storedAccounts()] // všetky účty: demo + zaregistrované ("..." rozloží pole)
const same = (a, b) => a.toLowerCase() === b.toLowerCase() // porovná dva texty bez ohľadu na veľké/malé písmená

export const useAuthStore = defineStore('auth', { // export = store je dostupný aj v iných súboroch; 'auth' = jedinečný názov store
  state: () => ({ // stav = ukladané údaje; funkcia vracia vždy čerstvú kópiu (potrebné pre $reset)
    user: null, // aktuálne prihlásený používateľ
    ready: false, // session už bola skontrolovaná
  }),

  getters: { // getters = hodnoty vypočítané zo stavu (ako computed)
    isLoggedIn: (s) => !!s.user, // !! zmení hodnotu na true/false: je niekto prihlásený?
    fullName: (s) => (s.user ? `${s.user.firstName} ${s.user.lastName}` : ''), // celé meno, alebo prázdny text ak nikto nie je prihlásený
  },

  actions: { // actions = funkcie, ktoré menia stav; "this" je tento store
    // po načítaní stránky obnoví prihlásenie z localStorage
    bootstrap() {
      const id = localStorage.getItem(SESSION_KEY) // uložené id prihláseného používateľa (text alebo null)
      const account = allAccounts().find((a) => String(a.id) === id) // nájde prvý účet s týmto id; String() lebo localStorage vracia text
      if (account) this.startSession(account) // ak sa účet našiel, spustí session
      this.ready = true // kontrola prebehla (aj keď nikto nebol prihlásený)
    },

    register({ firstName, lastName, nickName, email, password }) { // registrácia; objekt z parametra sa hneď rozloží na jednotlivé polia
      const accounts = allAccounts() // všetky existujúce účty
      // prezývka musí byť unikátna medzi účtami aj medzi vopred pripravenými používateľmi (some = aspoň jeden vyhovuje)
      if ([...accounts, ...SEED_USERS].some((u) => same(u.nickName, nickName))) {
        throw new Error('Táto prezývka je už obsadená') // chyba preruší funkciu; volajúci ju zachytí cez try/catch
      }
      if (accounts.some((u) => same(u.email, email))) { // email musí byť unikátny medzi účtami
        throw new Error('Tento email je už registrovaný') // chyba: email sa už používa
      }
      const account = { // nový účet
        id: Date.now(), // aktuálny čas v ms ako jedinečné id
        firstName, // krstné meno (skrátený zápis firstName: firstName)
        lastName, // priezvisko
        nickName, // prezývka
        email, // email
        passwordHash: hash(password), // ukladá sa len hash hesla
      }
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...storedAccounts(), account])) // pridá nový účet na koniec zoznamu a uloží ho ako text
      this.startSession(account) // hneď ho aj prihlási
    },

    login({ login, password }) { // prihlásenie; "login" je tu meno alebo email zadaný používateľom
      const key = login.trim() // odstráni medzery na začiatku a konci
      const account = allAccounts().find((a) => same(a.nickName, key) || same(a.email, key)) // nájde účet podľa prezývky ALEBO emailu
      if (!account || account.passwordHash !== hash(password)) { // účet neexistuje, alebo hash zadaného hesla nesedí
        throw new Error('Nesprávne meno alebo heslo') // všeobecná chyba, aby sa neprezradilo, čo bolo zlé
      }
      this.startSession(account) // údaje sedia, spustí session
    },

    logout() { // odhlásenie
      localStorage.removeItem(SESSION_KEY) // zmaže uložené prihlásenie, takže po obnovení stránky sa už nikto neprihlási
      useMessageStore().$reset() // vráti store so správami do počiatočného stavu
      useChannelStore().$reset() // vráti store s kanálmi do počiatočného stavu
      this.user = null // nikto nie je prihlásený; obrazovka sa prepne sama
    },

    // nastaví používateľa a načíta kanály a správy
    startSession(account) {
      // eslint-disable-next-line no-unused-vars
      const { passwordHash, ...profile } = account // vyberie passwordHash bokom, zvyšok polí zbalí do "profile"; hash tak nepôjde do user
      this.user = { ...profile, status: 'online', notifyOnlyMentions: false } // používateľ = profil + stav "online" + upozornenia na všetko (nielen zmienky)
      localStorage.setItem(SESSION_KEY, String(account.id)) // zapamätá si id prihláseného; String() lebo localStorage ukladá len text

      const seed = createSeed(this.user) // vytvorí počiatočné dáta pre tohto používateľa
      useChannelStore().load(seed) // načíta kanály do store
      useMessageStore().load(seed) // načíta správy do store
    },
  },
})
