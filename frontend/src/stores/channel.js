import { defineStore } from 'pinia' // defineStore vytvorí Pinia store (centrálne úložisko dát)
import { api, apiError } from '@/services/api' // api = axios pre backend, apiError = text chyby pre používateľa
import { useAuthStore } from './auth' // store s prihláseným používateľom
import { useMessageStore } from './message' // store so správami

const CHANNEL_RE = /^[A-Za-z0-9_.-]{1,30}$/ // pravidlo pre názov kanála: 1-30 znakov, povolené písmená, čísla, _ . -

// pozvánky navrchu, potom podľa poslednej aktivity
const sortChannels = (list) =>
  // zoradí kanály; vráti nové pole
  [...list].sort(
    // [...list] = kópia, lebo sort mení pole na mieste
    // najprv pozvánky (true = 1 je navrchu); ak je rovnosť (rozdiel 0), rozhoduje čas poslednej aktivity (novšie navrchu)
    (a, b) => Number(b.invited) - Number(a.invited) || b.lastActivityAt - a.lastActivityAt,
  )

// kanál zo servera -> kanál v aplikácii; server posiela časy ako text (ISO), appka počíta s číslom (ms)
const fromServer = (c) => ({
  ...c, // všetky polia zo servera: id, name, type, adminId, isAdmin, invited, members
  lastActivityAt: Date.parse(c.lastActivityAt), // text -> milisekundy, aby fungovalo zoradenie
  createdAt: Date.parse(c.createdAt),
})

// chyba z backendu -> text pre používateľa
function channelError(e, fallback) {
  const err = e.response?.data?.errors?.[0] // prvá chyba: { message, field?, rule? }
  if (err?.field === 'name') return 'Názov kanála: 1–30 znakov (písmená, čísla, _ - .)' // zlý názov (validátor vracia anglický text)
  return apiError(e, fallback) // iná chyba: text zo servera, alebo všeobecná správa
}

export const useChannelStore = defineStore('channel', {
  // export = store je dostupný aj v iných súboroch; 'channel' = jedinečný názov store
  state: () => ({
    // stav = ukladané údaje
    channels: [], // kanály, v ktorých som členom, a pozvánky
    activeId: null, // id práve otvoreného kanála (null = žiadny)
  }),

  getters: {
    // getters = hodnoty vypočítané zo stavu (ako computed)
    active: (s) => s.channels.find((c) => c.id === s.activeId) ?? null, // otvorený kanál; find vráti prvý zhodný, ?? null = ak nič, tak null
    // getter, ktorý vracia funkciu, aby sa dal volať s parametrom: this.byId(5); vráti kanál s daným id alebo null
    byId: (s) => (id) => s.channels.find((c) => c.id === id) ?? null,

    // členovia aktívneho kanála
    members() {
      // klasická metóda (nie šípka), lebo používa this
      const ch = this.active // otvorený kanál
      if (!ch) return [] // ak nie je otvorený žiadny, vráti prázdne pole
      const me = useAuthStore().user // prihlásený používateľ
      return ch.members.map((m) => ({
        // server posiela členov ako { id, nickName, status }
        ...m, // kópia člena
        status: m.id === me.id ? me.status : m.status, // svoj stav beriem z aktuálneho nastavenia (mení sa hneď)
        isAdmin: ch.adminId === m.id, // príznak, či je správcom kanála
      }))
    },
  },

  actions: {
    // actions = funkcie, ktoré menia stav; "this" je tento store

    // načíta zoznam mojich kanálov zo servera (pri štarte, po zmenách a pravidelne)
    async fetch() {
      const { data } = await api.get('/channels') // GET /api/v1/channels -> { data: [kanály] }
      const fresh = data.data.map(fromServer) // prevod časov
      const messages = useMessageStore() // store so správami
      // kanály, ktoré zo zoznamu zmizli (vyhodenie, zrušenie, 30 dní bez aktivity), zabudneme aj so správami
      for (const old of this.channels) {
        if (!fresh.some((c) => c.id === old.id)) messages.forget(old.id)
      }
      this.channels = sortChannels(fresh) // uloží a zoradí
      if (this.activeId != null && !this.byId(this.activeId)) this.activeId = null // otvorený kanál už neexistuje
    },

    async setActive(id) {
      // otvorí kanál s daným id
      this.activeId = id // zapamätá si otvorený kanál
      if (id == null) return // == null zachytí aj null aj undefined; nie je čo ďalej robiť
      useMessageStore().clearUnread(id) // vynuluje počet neprečítaných správ kanála
      const ch = this.byId(id) // nájde kanál
      if (ch?.invited) {
        // ?. = ak kanál neexistuje, nevznikne chyba; podmienka platí, ak išlo o pozvánku
        // otvorenie pozvánky = jej prijatie: server z nej urobí členstvo
        try {
          const { data } = await api.post(`/channels/${id}/accept`) // POST /channels/:id/accept -> kanál už ako člen
          this.upsert(fromServer(data.data)) // nahradí pozvánku skutočným kanálom (zmizne zvýraznenie)
        } catch {
          // pozvánka medzitým zanikla (správca ju odobral, kanál sa zrušil): obnovíme zoznam zo servera
          await this.fetch().catch(() => {})
        }
      }
      if (this.activeId === id && this.byId(id) && !this.byId(id).invited) {
        // správy kanála načítame zo servera (ak sa medzitým neotvoril iný kanál a nejde o nevybavenú pozvánku)
        await useMessageStore().sync(id)
      }
    },

    // vloží kanál do zoznamu, alebo nahradí existujúci s rovnakým id; zoznam zoradí
    upsert(channel) {
      this.channels = sortChannels([...this.channels.filter((c) => c.id !== channel.id), channel])
    },

    // aktualizácia zoznamu pri novej správe
    touch(channelId, message) {
      const ch = this.byId(channelId) // nájde kanál, do ktorého správa prišla
      if (!ch) return // ak kanál nemáme, nič nerobíme
      ch.lastActivityAt = message.createdAt // čas poslednej aktivity = čas správy
      this.channels = sortChannels(this.channels) // preusporiada zoznam, kanál ide navrch
    },

    // /join channelName [private] – vstúpi do kanála, alebo ho vytvorí, ak neexistuje
    async join(name, type = 'public') {
      // type má predvolenú hodnotu 'public'
      name = String(name ?? '').trim() // zmení na text (null -> ''), odstráni medzery na okrajoch
      if (!CHANNEL_RE.test(name)) {
        // názov nevyhovuje pravidlu
        throw new Error('Názov kanála: 1–30 znakov (písmená, čísla, _ - .)') // chyba preruší funkciu; volajúci ju zachytí cez try/catch
      }
      let result // odpoveď servera: { channel, created, already }
      try {
        const { data } = await api.post('/channels/join', { name, type }) // server kanál vytvorí, alebo ma do neho pridá
        result = data.data
      } catch (e) {
        // napr. súkromný kanál bez pozvánky, alebo zákaz vstupu po vyhodení
        throw new Error(channelError(e, 'Pripojenie do kanála zlyhalo'), { cause: e })
      }
      const channel = fromServer(result.channel) // prevod časov
      this.upsert(channel) // pridá kanál do zoznamu (alebo obnoví jeho údaje)
      if (!result.already) {
        // systémovú správu pridáme iba pri skutočnom vytvorení alebo vstupe
        const me = useAuthStore().user // prihlásený používateľ
        useMessageStore().pushLocal(
          // vloží systémovú správu do kanála
          channel.id, // do ktorého kanála
          `Používateľ ${me.nickName} ${result.created ? 'vytvoril kanál' : 'vstúpil do kanála'}`, // text závisí od toho, či kanál vznikol, alebo som doň len vstúpil
        )
      }
      await this.setActive(channel.id) // otvorí kanál
      return { channel, created: result.created, already: result.already } // vráti výsledok volajúcemu (napr. na zobrazenie hlášky)
    },

    // /cancel – opustí kanál; ak je to správca, kanál zaniká
    async cancel(channelId) {
      const ch = this.byId(channelId) // nájde kanál
      if (!ch) throw new Error('Kanál neexistuje') // kanál sa nenašiel
      try {
        await api.post(`/channels/${channelId}/leave`) // server ma odstráni z kanála (správcovi kanál zruší)
      } catch (e) {
        throw new Error(apiError(e, 'Opustenie kanála zlyhalo'), { cause: e })
      }
      this.drop(channelId) // odstráni kanál z mojho zoznamu
    },

    // zrušenie kanála – iba správca
    async quit(channelId) {
      const ch = this.byId(channelId) // nájde kanál
      if (!ch) throw new Error('Kanál neexistuje') // kanál sa nenašiel
      if (!ch.isAdmin) throw new Error('Kanál môže zrušiť iba správca') // nie som správca, chyba (server to overí tiež)
      try {
        await api.delete(`/channels/${channelId}`) // server kanál zmaže aj s históriou správ
      } catch (e) {
        throw new Error(apiError(e, 'Zrušenie kanála zlyhalo'), { cause: e })
      }
      this.drop(channelId) // odstráni kanál z mojho zoznamu
    },

    // /invite, /revoke, /kick – spoločný postup: požiadavka na server, potom obnovenie zoznamu
    // (zmenil sa zoznam členov kanála); vráti odpoveď servera, pri chybe vyhodí Error
    async memberAction(channelId, action, nickName, fallback) {
      let result
      try {
        const { data } = await api.post(`/channels/${channelId}/${action}`, { nickName }) // POST /channels/:id/invite|revoke|kick
        result = data.data
      } catch (e) {
        const err = e.response?.data?.errors?.[0]
        if (err?.field === 'nickName') throw new Error('Neplatná prezývka', { cause: e }) // validátor vracia anglický text
        throw new Error(apiError(e, fallback), { cause: e })
      }
      await this.fetch().catch(() => {}) // aktuálni členovia (pri chybe siete ostane starý zoznam)
      return result
    },

    // /invite nickName – pozvánka do kanála; správca tým obnoví prístup vyhodenému používateľovi
    // vracia { nickName, restored }
    invite(channelId, nickName) {
      return this.memberAction(channelId, 'invite', nickName, 'Pozvanie zlyhalo')
    },

    // /revoke nickName – správca odoberie člena zo súkromného kanála; vracia { nickName }
    revoke(channelId, nickName) {
      return this.memberAction(channelId, 'revoke', nickName, 'Odobratie zlyhalo')
    },

    // /kick nickName – hlas za vyhodenie, alebo okamžitý ban od správcu
    // vracia { nickName, banned, votes }
    kick(channelId, nickName) {
      return this.memberAction(channelId, 'kick', nickName, 'Vyhodenie zlyhalo')
    },

    // odstráni kanál z mojho zoznamu a zabudne jeho správy
    drop(channelId) {
      this.channels = this.channels.filter((c) => c.id !== channelId) // kanál zmizne zo zoznamu
      useMessageStore().forget(channelId) // zabudne správy kanála
      if (this.activeId === channelId) this.activeId = null // ak bol otvorený, zruší výber
    },
  },
})
