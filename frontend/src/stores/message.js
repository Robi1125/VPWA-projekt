import { defineStore } from 'pinia' // funkcia na vytvorenie Pinia store
import { api, apiError } from '@/services/api' // api = axios pre backend, apiError = text chyby pre používateľa
import { nextId } from '@/services/localId' // generátor id pre lokálne (systémové) správy
import { useChannelStore } from './channel' // store s kanálmi
import { useAuthStore } from './auth' // store s prihláseným používateľom
import { notifyNewMessage } from '@/services/notification' // systémová notifikácia o novej správe
import { isSocketConnected } from '@/services/socket' // dostávam práve správy naživo?

export const MAX_MESSAGE_LENGTH = 2000 // rovnaký limit ako na backende (validators/message.ts)

// správa zo servera -> správa v aplikácii; server posiela čas ako text (ISO), appka počíta s číslom (ms)
const fromServer = (m) => ({ ...m, createdAt: Date.parse(m.createdAt) })

// Prípad použitia 9: v stave offline správy neprichádzajú – nenačítavame ich ani cez HTTP;
// po návrate na online ich doplní resync() (services/socket.js)
const isOffline = () => useAuthStore().user?.status === 'offline'

// chyba z backendu -> text pre používateľa
function sendError(e) {
  const err = e.response?.data?.errors?.[0] // prvá chyba: { message, field?, rule? }
  if (err?.field === 'text') return `Správa musí mať 1–${MAX_MESSAGE_LENGTH} znakov` // validátor vracia anglický text
  return apiError(e, 'Správu sa nepodarilo odoslať') // iná chyba: text zo servera, alebo všeobecná správa
}

export const useMessageStore = defineStore('message', { // store s unikátnym názvom 'message'
  state: () => ({ // stav store ako funkcia vracajúca objekt
    // { [channelId]: [správy] } – správy zo servera aj lokálne systémové, zoradené podľa času
    byChannel: {}, // správy rozdelené podľa kanála
    // { [channelId]: [{ userId, nick, text }] } – kto práve píše a jeho rozpísaný text (udalosť typing z WebSocketu)
    typing: {}, // kto práve píše v danom kanáli
    unread: {}, // počet neprečítaných správ podľa kanála
    mentions: {}, // počet zmienok (@) podľa kanála
    // { [channelId]: boolean } – existujú na serveri ešte staršie správy? (undefined = história ešte nebola načítaná)
    hasMore: {},
    // { [channelId]: true } – práve sa doťahujú staršie správy (ochrana pred dvojitým načítaním)
    loadingOlder: {},
  }), // koniec state

  getters: { // vypočítané hodnoty (ako computed)
    // vráti zoznam píšucich v kanáli, alebo prázdne pole ak žiadny nie je
    typingFor: (s) => (channelId) => s.typing[channelId] ?? [],
    // spočíta neprečítané správy zo všetkých kanálov
    totalUnread: (s) => Object.values(s.unread).reduce((a, b) => a + b, 0),
  }, // koniec getters

  actions: { // metódy, ktoré menia stav
    // odošle správu do kanála na server; vráti uloženú správu, pri chybe vyhodí Error
    async send(channelId, text) {
      text = String(text ?? '').trim() // odstráni medzery na okrajoch (rovnako ako backend)
      if (!text) throw new Error('Správa je prázdna') // prázdnu správu neposielame
      if (text.length > MAX_MESSAGE_LENGTH) {
        throw new Error(`Správa môže mať najviac ${MAX_MESSAGE_LENGTH} znakov`)
      }
      let saved // správa uložená na serveri (s id z databázy)
      try {
        const { data } = await api.post(`/channels/${channelId}/messages`, { text }) // POST /channels/:id/messages -> { data: správa }
        saved = fromServer(data.data)
      } catch (e) {
        // napr. už nie som členom kanála (vyhodenie), kanál zanikol, alebo server nie je dostupný
        if (e.response?.status === 403 || e.response?.status === 404) {
          useChannelStore().fetch().catch(() => {}) // zoznam kanálov sa zosúladí so serverom
        }
        throw new Error(sendError(e), { cause: e })
      }
      // Ak práve nedostávam správy naživo (offline alebo výpadok WebSocketu), správy ostatných, ktoré prišli
      // pred touto, ešte nemám. Moja správa preto nesmie slúžiť ako kurzor pre sync() – inak by ich preskočil.
      if (isOffline() || !isSocketConnected()) saved.unsynced = true
      this.merge(channelId, [saved]) // správa sa hneď zobrazí (bez čakania na obnovenie)
      return saved // vráti vytvorenú správu volajúcemu
    }, // koniec send

    // načíta správy kanála zo servera:
    //  - história ešte nie je načítaná -> posledných 50 správ
    //  - už je načítaná                -> všetky novšie, než je posledná správa, ktorú mám zo servera
    //    bez medzery (kurzor); po dlhom offline aj viac stránok po sebe
    async sync(channelId) {
      if (channelId == null || isOffline()) return // nie je vybraný žiadny kanál / offline: správy neprichádzajú
      // kurzor = posledná správa zo servera, pred ktorou určite nič nechýba; moje správy odoslané počas
      // offline (unsynced) sa nerátajú – správy ostatných spred nich ešte nemám
      const known = this.serverMessages(channelId).filter((m) => !m.unsynced)
      // História ešte nebola načítaná (hasMore nie je nastavené): načítame poslednú stránku odznova
      // (duplicity merge() preskočí), aby staršie správy nechýbali.
      const initial = !known.length || this.hasMore[channelId] === undefined
      try {
        if (initial) {
          const { data } = await api.get(`/channels/${channelId}/messages`) // GET /channels/:id/messages -> { data: [správy], hasMore }
          this.merge(channelId, data.data.map(fromServer))
          this.hasMore[channelId] = !!data.hasMore // existujú ešte staršie správy? (pre infinite scroll)
          return
        }
        let after = known[known.length - 1].id // kurzor = id poslednej správy bez medzery
        for (;;) {
          const { data } = await api.get(`/channels/${channelId}/messages`, { params: { after } })
          if (!(channelId in this.byChannel)) return // kanál medzitým zanikol/zabudli sme ho (forget)
          const fresh = data.data.map(fromServer)
          this.merge(channelId, fresh)
          // hasMore pri "after" = je ešte ďalšia stránka novších správ (nie staršie správy pre infinite scroll)
          if (!data.hasMore || !fresh.length) return
          after = fresh[fresh.length - 1].id
        }
      } catch (e) {
        // nie som už členom (vyhodenie) alebo kanál zanikol: obnovíme zoznam kanálov; ostatné chyby (sieť) ticho ignorujeme,
        // lebo sa to skúsi pri ďalšom obnovení
        if (e.response?.status === 403 || e.response?.status === 404) {
          await useChannelStore().fetch().catch(() => {})
        }
      }
    }, // koniec sync

    // Infinite scroll: doťahne ďalšiu stránku starších správ (pred najstaršou známou správou zo servera).
    // Vracia počet načítaných správ; 0 aj pri chybe siete alebo ak už nie je čo načítať.
    async loadOlder(channelId) {
      if (channelId == null || isOffline()) return 0 // offline: ani staršie správy nenačítavame
      // nie je čo načítať, história ešte nebola načítaná (najprv musí prebehnúť sync), alebo už sa načítava
      if (this.hasMore[channelId] !== true || this.loadingOlder[channelId]) return 0
      const oldest = this.serverMessages(channelId)[0] // zoznam je zoradený od najstaršej
      if (!oldest) return 0
      this.loadingOlder[channelId] = true
      try {
        const { data } = await api.get(`/channels/${channelId}/messages`, {
          params: { before: oldest.id }, // kurzor = id najstaršej známej správy
        })
        // kanál medzitým zanikol/zabudli sme ho (forget): výsledok zahodíme
        if (!(channelId in this.byChannel)) return 0
        const older = data.data.map(fromServer)
        // staršie správy nesmú posunúť kanál v zozname (touch: false), lebo by sa mu "zostarla" aktivita
        this.merge(channelId, older, { touch: false })
        this.hasMore[channelId] = !!data.hasMore
        return older.length
      } catch (e) {
        if (e.response?.status === 403 || e.response?.status === 404) {
          await useChannelStore().fetch().catch(() => {}) // už nie som člen / kanál zanikol
        }
        return 0 // sieťové chyby ticho ignorujeme, pri ďalšom posune sa skúsi znova
      } finally {
        delete this.loadingOlder[channelId]
      }
    }, // koniec loadOlder

    // nová správa z WebSocketu (udalosť message:new, services/socket.js)
    receive(raw) {
      if (isOffline()) return // poistka: offline klient by správy dostávať nemal (server ho z miestností kanálov odstráni)
      const m = fromServer(raw)
      const channels = useChannelStore()
      const me = useAuthStore().user
      const isActive = channels.activeId === m.channelId // kanál je práve otvorený

      // Správu vložíme iba do kanála, ktorého históriu už máme (alebo je otvorený).
      // Inak by sync() pri otvorení kanála načítal len správy novšie ako táto a staršie by chýbali.
      if (isActive || this.serverMessages(m.channelId).length) this.merge(m.channelId, [m])
      else channels.touch(m.channelId, m) // aspoň posunie kanál navrch zoznamu

      // autor správu odoslal -> jeho rozpísaný text už neukazujeme (nečakáme na "prestal písať")
      this.setTyping({ channelId: m.channelId, userId: m.authorId, text: '' })

      // neprečítané a zmienky počítame iba v neotvorených kanáloch a nie pre vlastné správy
      if (!isActive && m.authorId !== me?.id) {
        this.unread[m.channelId] = (this.unread[m.channelId] ?? 0) + 1
        if (m.mentions?.includes(me?.id)) {
          this.mentions[m.channelId] = (this.mentions[m.channelId] ?? 0) + 1
        }
      }

      // systémová notifikácia (len ak aplikácia nie je viditeľná, nie je DND/offline
      // a ak je zapnuté "iba moje @zmienky", tak len pre správy so zmienkou – pravidlá sú v notification.js)
      notifyNewMessage(m, {
        me,
        channelName: channels.byId(m.channelId)?.name,
        onOpen: () => channels.setActive(m.channelId), // kliknutie na notifikáciu otvorí kanál
      })
    },

    // udalosť typing z WebSocketu: iný člen kanála píše (text), alebo prestal (prázdny text)
    setTyping({ channelId, userId, nick, text }) {
      if (userId === useAuthStore().user?.id) return // moje vlastné písanie (z inej karty) neukazujeme
      const list = this.typing[channelId] ?? []
      const i = list.findIndex((t) => t.userId === userId)
      if (!text) {
        // prestal písať: odstránime ho; prázdny zoznam kanála zmažeme
        if (i === -1) return
        const rest = list.filter((t) => t.userId !== userId)
        if (rest.length) this.typing[channelId] = rest
        else delete this.typing[channelId]
      } else if (i === -1) {
        this.typing[channelId] = [...list, { userId, nick, text }] // začal písať -> na koniec zoznamu
      } else {
        list[i] = { ...list[i], text } // píše ďalej -> nový text, poradie pisateľov sa nemení
      }
    },

    // Po výpadku spojenia alebo návrate z offline: v histórii neotvorených kanálov môžu chýbať správy, ktoré medzitým
    // prišli. Zahodíme ju (neprečítané ostávajú) – pri otvorení kanála sa načíta znova; otvorený kanál doplní sync().
    // Inak by ďalšia živá správa v takom kanáli posunula kurzor za chýbajúce správy a tie by sa už nenačítali.
    dropInactiveHistory(activeId) {
      for (const key of Object.keys(this.byChannel)) {
        const id = Number(key)
        if (id === activeId) continue
        delete this.byChannel[id]
        delete this.hasMore[id]
      }
    },

    // zabudne, kto píše (po výpadku spojenia mohli chýbať udalosti "prestal písať")
    clearTyping() {
      this.typing = {}
    },

    // správy kanála, ktoré pochádzajú zo servera (bez lokálnych systémových), podľa id
    serverMessages(channelId) {
      return (this.byChannel[channelId] ?? []).filter((m) => !m.local)
    },

    // pridá správy do kanála; duplicity (rovnaké id) preskočí a zoznam zoradí podľa času
    // touch = false: kanál sa v zozname neposúva (používa sa pri načítaní starších správ)
    merge(channelId, incoming, { touch = true } = {}) {
      const list = (this.byChannel[channelId] ??= []) // ak pre kanál ešte neexistuje pole, vytvorí sa prázdne
      const have = new Set(list.map((m) => m.id)) // id správ, ktoré už máme
      const added = incoming.filter((m) => !have.has(m.id)) // iba nové
      if (!added.length) return // nič nové
      // sort je stabilný: lokálne správy a správy s rovnakým časom zostanú v pôvodnom poradí
      this.byChannel[channelId] = [...list, ...added].sort((a, b) => a.createdAt - b.createdAt)
      if (!touch) return
      const last = added[added.length - 1] // najnovšia z pridaných
      useChannelStore().touch(channelId, last) // kanál sa v zozname posunie navrch
    }, // koniec merge

    // systémová správa v kanáli – napr. výstup /list, /help alebo "vytvoril kanál"
    pushLocal(channelId, text) { // pridá lokálnu systémovú správu
      // vytvorí pole pre kanál, ak chýba, a pridá doň systémovú správu
      ;(this.byChannel[channelId] ??= []).push({
        id: nextId(), // unikátne ID správy ("local-N")
        channelId, // ID kanála
        local: true, // správa je len lokálna (nikam sa neposiela)
        system: true, // označenie systémovej správy (iný vzhľad)
        text, // text správy
        createdAt: Date.now(), // čas vytvorenia
      }) // koniec push
    }, // koniec pushLocal

    forget(channelId) { // úplne odstráni dáta kanála zo store
      delete this.byChannel[channelId] // zmaže všetky správy kanála
      delete this.typing[channelId] // zmaže údaje o píšucich
      delete this.hasMore[channelId] // história sa pri ďalšom otvorení načíta odznova
      delete this.loadingOlder[channelId]
      this.clearUnread(channelId) // vynuluje neprečítané a zmienky
    }, // koniec forget

    clearUnread(channelId) { // označí kanál ako prečítaný
      delete this.unread[channelId] // zmaže počítadlo neprečítaných
      delete this.mentions[channelId] // zmaže počítadlo zmienok
    },
  },
})