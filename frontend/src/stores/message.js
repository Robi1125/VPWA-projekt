import { defineStore } from 'pinia' // funkcia na vytvorenie Pinia store
import { Notify } from 'quasar' // Quasar notifikácie (toast správy)
import { nextId } from '@/data/seed' // generátor unikátnych ID
import { useAuthStore } from './auth' // store s prihláseným používateľom
import { useChannelStore } from './channel' // store s kanálmi
import { mentionsNick } from './user' // kontrola, či text obsahuje @nick

const PREVIEW_LEN = 90 // max. dĺžka náhľadu správy v notifikácii

export const useMessageStore = defineStore('message', { // store s unikátnym názvom 'message'
  state: () => ({ // stav store ako funkcia vracajúca objekt
    // { [channelId]: [správy] }
    byChannel: {}, // správy rozdelené podľa kanála
    // { [channelId]: [{ userId, nick, text }] } – kto práve píše (natvrdo zadané)
    typing: {}, // kto práve píše v danom kanáli
    unread: {}, // počet neprečítaných správ podľa kanála
    mentions: {}, // počet zmienok (@) podľa kanála
  }), // koniec state

  getters: { // vypočítané hodnoty (ako computed)
    // vráti zoznam píšucich v kanáli, alebo prázdne pole ak žiadny nie je
    typingFor: (s) => (channelId) => s.typing[channelId] ?? [],
    // spočíta neprečítané správy zo všetkých kanálov
    totalUnread: (s) => Object.values(s.unread).reduce((a, b) => a + b, 0),
  }, // koniec getters

  actions: { // metódy, ktoré menia stav
    load(seed) { // načíta počiatočné (testovacie) dáta
      this.byChannel = seed.messages // nastaví správy zo seedu
      this.typing = seed.typing // nastaví údaje o písaní
      this.unread = seed.unread // nastaví počty neprečítaných
      this.mentions = seed.mentions // nastaví počty zmienok
    }, // koniec load

    send(channelId, text) { // odošle novú správu do kanála
      const me = useAuthStore().user // aktuálne prihlásený používateľ
      const channels = useChannelStore() // prístup k store kanálov
      const m = { // objekt novej správy
        id: nextId(), // unikátne ID správy
        channelId, // ID kanála, kam správa patrí
        authorId: me.id, // ID autora
        authorNick: me.nickName, // prezývka autora
        text, // samotný text správy
        createdAt: Date.now(), // čas vytvorenia v milisekundách
      }   // koniec objektu správy
      // ak pre kanál ešte neexistuje pole, vytvorí sa prázdne, potom sa pridá správa
      ;(this.byChannel[channelId] ??= []).push(m)
      channels.touch(channelId, m) // aktualizuje kanál (posledná správa/aktivita)

      // ukážka notifikácie: správa adresovaná mne samému (@mojNick)
      if (mentionsNick(text, me.nickName)) { // správa obsahuje moju zmienku
        Notify.create({ // zobrazí toast notifikáciu
          icon: 'chat', // ikona chatu
          // autor, názov kanála (?. ochráni pred neexistujúcim kanálom)
          message: `${m.authorNick} • #${channels.byId(channelId)?.name} (pre teba)`,
          // ak je text dlhší ako limit, skráti sa a pridá sa "…"
          caption: text.length > PREVIEW_LEN ? text.slice(0, PREVIEW_LEN - 1).trimEnd() + '…' : text,
          timeout: 6000, // notifikácia zmizne po 6 sekundách
        }) // koniec Notify.create
      } // koniec podmienky
      return m // vráti vytvorenú správu volajúcemu
    }, // koniec send

    // systémová správa v kanáli – napr. výstup /list, /help alebo "vytvoril kanál"
    pushLocal(channelId, text) { // pridá lokálnu systémovú správu
      // vytvorí pole pre kanál, ak chýba, a pridá doň systémovú správu
      ;(this.byChannel[channelId] ??= []).push({
        id: nextId(), // unikátne ID správy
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
      this.clearUnread(channelId) // vynuluje neprečítané a zmienky
    }, // koniec forget

    clearUnread(channelId) { // označí kanál ako prečítaný
      delete this.unread[channelId] // zmaže počítadlo neprečítaných
      delete this.mentions[channelId] // zmaže počítadlo zmienok
    },
  },
})
