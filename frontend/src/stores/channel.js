import { defineStore } from 'pinia' // defineStore vytvorí Pinia store (centrálne úložisko dát)
import { SEED_USERS, nextId } from '@/data/seed' // SEED_USERS = vopred pripravení používatelia, nextId = vráti nové jedinečné id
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

export const useChannelStore = defineStore('channel', {
  // export = store je dostupný aj v iných súboroch; 'channel' = jedinečný názov store
  state: () => ({
    // stav = ukladané údaje
    channels: [], // kanály, v ktorých som členom
    others: [], // existujúce verejné kanály, v ktorých nie som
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
      return ch.members.map((id) => {
        // z poľa id urobí pole objektov používateľov
        const u = id === me.id ? me : SEED_USERS.find((x) => x.id === id) // ak je to moje id, použije sa môj objekt, inak sa hľadá medzi vopred pripravenými používateľmi
        return { ...u, isAdmin: ch.adminId === id } // kópia používateľa + príznak, či je správcom kanála
      })
    },
  },

  actions: {
    // actions = funkcie, ktoré menia stav; "this" je tento store
    load(seed) {
      // načíta počiatočné dáta (volá ju auth store pri štarte session)
      this.channels = sortChannels(seed.channels) // moje kanály, zoradené
      this.others = seed.others // ostatné verejné kanály
      this.activeId = null // zatiaľ nie je otvorený žiadny kanál
    },

    setActive(id) {
      // otvorí kanál s daným id
      this.activeId = id // zapamätá si otvorený kanál
      if (id == null) return // == null zachytí aj null aj undefined; nie je čo ďalej robiť
      useMessageStore().clearUnread(id) // vynuluje počet neprečítaných správ kanála
      const ch = this.byId(id) // nájde kanál
      if (ch?.invited) {
        // ?. = ak kanál neexistuje, nevznikne chyba; podmienka platí, ak išlo o pozvánku
        // pozvánka bola "videná" – zvýraznenie a topovanie zmizne
        ch.invited = false // pozvánka už nie je nová
        this.channels = sortChannels(this.channels) // kanál stratil prednosť, zoznam sa preusporiada
      }
    },

    // aktualizácia zoznamu pri novej správe
    touch(channelId, message) {
      const ch = this.byId(channelId) // nájde kanál, do ktorého správa prišla
      if (!ch) return // ak kanál nemáme, nič nerobíme
      ch.lastActivityAt = message.createdAt // čas poslednej aktivity = čas správy
      this.channels = sortChannels(this.channels) // preusporiada zoznam, kanál ide navrch
    },

    // /join channelName [private] – vstúpi do kanála, alebo ho vytvorí, ak neexistuje
    join(name, type = 'public') {
      // type má predvolenú hodnotu 'public'
      name = String(name ?? '').trim() // zmení na text (null -> ''), odstráni medzery na okrajoch
      if (!CHANNEL_RE.test(name)) {
        // názov nevyhovuje pravidlu
        throw new Error('Názov kanála: 1–30 znakov (písmená, čísla, _ - .)') // chyba preruší funkciu; volajúci ju zachytí cez try/catch
      }
      const me = useAuthStore().user // prihlásený používateľ
      const sameName = (c) => c.name.toLowerCase() === name.toLowerCase() // porovná názov kanála bez ohľadu na veľké/malé písmená

      const mine = this.channels.find(sameName) // hľadá medzi mojimi kanálmi
      if (mine) {
        // už som členom
        this.setActive(mine.id) // len ho otvorí
        return { channel: mine, created: false, already: true } // already = už som tam bol
      }

      let channel = this.others.find(sameName) // hľadá medzi verejnými kanálmi, v ktorých nie som
      const created = !channel // ak sa nenašiel, bude treba vytvoriť nový
      if (channel) {
        // kanál existuje, ale nie som člen
        this.others = this.others.filter((c) => c.id !== channel.id) // odstráni ho zo zoznamu cudzích kanálov
        channel.members.push(me.id) // pridá ma medzi členov
      } else {
        // kanál neexistuje, vytvorí sa nový
        channel = {
          id: nextId(), // nové jedinečné id
          name, // názov (skrátený zápis name: name)
          type: type === 'private' ? 'private' : 'public', // súkromný len ak je to presne 'private', inak verejný
          adminId: me.id, // správcom som ja
          isAdmin: true, // som správca
          invited: false, // nejde o pozvánku
          members: [me.id], // zatiaľ som jediný člen
          lastActivityAt: Date.now(), // aktuálny čas v milisekundách
        }
      }
      this.channels = sortChannels([...this.channels, channel]) // pridá kanál k mojim a zoradí
      useMessageStore().pushLocal(
        // vloží systémovú správu do kanála
        channel.id, // do ktorého kanála
        `Používateľ ${me.nickName} ${created ? 'vytvoril kanál' : 'vstúpil do kanála'}`, // text závisí od toho, či kanál vznikol, alebo som doň len vstúpil
      )
      this.setActive(channel.id) // otvorí kanál
      return { channel, created } // vráti výsledok volajúcemu (napr. na zobrazenie hlášky)
    },

    // /cancel – opustí kanál; ak je to správca, kanál zaniká
    cancel(channelId) {
      const ch = this.byId(channelId) // nájde kanál
      if (!ch) throw new Error('Kanál neexistuje') // kanál sa nenašiel
      if (ch.isAdmin) return this.quit(channelId) // správca kanál nemôže len opustiť, takže sa zruší

      const me = useAuthStore().user // prihlásený používateľ
      ch.members = ch.members.filter((id) => id !== me.id) // odstráni ma zo zoznamu členov
      this.channels = this.channels.filter((c) => c.id !== channelId) // odstráni kanál z mojich kanálov
      // verejný kanál existuje ďalej, dá sa doň vrátiť cez /join
      if (ch.type === 'public')
        this.others.push(ch) // verejný kanál ide medzi cudzie kanály
      else useMessageStore().forget(channelId) // súkromný kanál: zabudne jeho správy
      if (this.activeId === channelId) this.activeId = null // ak bol práve otvorený, zruší výber
    },

    // zrušenie kanála – iba správca
    quit(channelId) {
      const ch = this.byId(channelId) // nájde kanál
      if (!ch) throw new Error('Kanál neexistuje') // kanál sa nenašiel
      if (!ch.isAdmin) throw new Error('Kanál môže zrušiť iba správca') // nie som správca, chyba
      this.channels = this.channels.filter((c) => c.id !== channelId) // odstráni kanál z mojich kanálov
      useMessageStore().forget(channelId) // zabudne správy kanála
      if (this.activeId === channelId) this.activeId = null // ak bol otvorený, zruší výber
    },
  },
})
