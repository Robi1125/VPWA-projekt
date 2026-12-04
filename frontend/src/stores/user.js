import { defineStore } from 'pinia' // funkcia na vytvorenie Pinia store
import { useAuthStore } from './auth' // store s prihláseným používateľom
import { api, apiError } from '@/services/api' // api = axios pre backend, apiError = text chyby pre používateľa
import { resync } from '@/services/socket' // po návrate z offline doplní zmeškané kanály a správy
import { useMessageStore } from './message' // store so správami (offline: vymaže, kto píše)

export const STATUS_META = { // zobrazenie jednotlivých stavov (text a farba)
  online: { label: 'Online', color: 'positive' }, // dostupný, zelená farba
  dnd: { label: 'Nerušiť', color: 'negative' }, // nerušiť (Do Not Disturb), červená farba
  offline: { label: 'Offline', color: 'grey-6' }, // nedostupný, sivá farba
} // koniec STATUS_META
export const STATUS_ORDER = ['online', 'dnd', 'offline'] // poradie stavov (menu, zoradenie)

export function avatarColor(nick = '') { // vytvorí farbu avatara z prezývky
  let h = 0 // odtieň farby (hue), na začiatku 0
  for (const ch of nick) h = (h * 31 + ch.charCodeAt(0)) % 360 // jednoduchý hash znakov, výsledok 0-359
  return `hsl(${h}, 55%, 45%)` // CSS farba: odtieň, sýtosť 55 %, svetlosť 45 %
} // koniec avatarColor
export const initials = (nick = '') => nick.slice(0, 2).toUpperCase() // prvé dve písmená veľkými

// regex vzor povolených znakov v prezývke (použitý pri hľadaní @zmienok)
export const NICK_PATTERN = '[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*' // znaky, čísla, _ a -, časti oddelené bodkou
// celá @zmienka: pred @ nesmie byť písmeno/číslo, takže email "bob@irc.sk" nie je zmienka
// (rovnaký vzor ako MENTION_RE na backende v services/message_service.ts)
export const MENTION_PATTERN = `(?<![A-Za-z0-9_.-])@${NICK_PATTERN}`

// obsahuje text zmienku @nick?
export function mentionsNick(text = '', nick = '') { // zistí, či text zmieňuje danú prezývku
  if (!nick) return false // bez prezývky nie je čo hľadať
  // nájde všetky @zmienky v texte, ak žiadna nie je, použije prázdne pole
  const found = text.match(new RegExp(MENTION_PATTERN, 'g')) ?? []
  // aspoň jedna zmienka sa musí presne zhodovať s prezývkou (bez ohľadu na veľkosť písmen)
  return found.some((m) => m.slice(1).toLowerCase() === nick.toLowerCase())
} // koniec mentionsNick

export const useUserStore = defineStore('user', { // store s unikátnym názvom 'user'
  getters: { // vypočítané hodnoty (ako computed)
    status: () => useAuthStore().user?.status ?? 'offline', // stav používateľa, predvolene offline
    notifyOnlyMentions: () => !!useAuthStore().user?.notifyOnlyMentions, // upozorňovať len na zmienky (true/false)
  }, // koniec getters

  actions: { // metódy, ktoré menia stav
    // stav sa uloží na server (PATCH /account/status); server ho oznámi ostatným členom kanálov
    // a všetkým mojim kartám (udalosť account:changed -> applyAccount)
    async setStatus(status) { // nastaví stav prihláseného používateľa
      let data
      try {
        ;({ data } = await api.patch('/account/status', { status })) // -> { data: používateľ }
      } catch (e) {
        throw new Error(apiError(e, 'Stav sa nepodarilo zmeniť'), { cause: e }) // UserStatus.vue / settings.vue chybu zobrazí
      }
      this.applyAccount(data.data) // táto karta nečaká na WebSocket
    }, // koniec setStatus

    // notifikácie iba pre správy adresované mne – uloží sa na server (PATCH /account/settings)
    async setNotifyOnlyMentions(value) {
      let data
      try {
        ;({ data } = await api.patch('/account/settings', { notifyOnlyMentions: value }))
      } catch (e) {
        throw new Error(apiError(e, 'Nastavenie sa nepodarilo uložiť'), { cause: e })
      }
      this.applyAccount(data.data)
    }, // koniec setNotifyOnlyMentions

    // prevezme stav a nastavenia zo servera: odpoveď na PATCH v tejto karte, alebo udalosť
    // account:changed z WebSocketu (zmena v inej karte / na inom zariadení); volanie viackrát nevadí
    applyAccount({ status, notifyOnlyMentions } = {}) {
      const me = useAuthStore().user
      if (!me) return
      const wasOffline = me.status === 'offline'
      if (status) me.status = status
      if (typeof notifyOnlyMentions === 'boolean') me.notifyOnlyMentions = notifyOnlyMentions

      if (!wasOffline && me.status === 'offline') {
        useMessageStore().clearTyping() // offline: nikoho píšuceho už nevidíme (server nám typing neposiela)
      } else if (wasOffline && me.status !== 'offline') {
        // návrat z offline: server nás vrátil do miestností kanálov, doplníme zmeškané kanály aj správy
        resync()
      }
    }, // koniec applyAccount
  }, // koniec actions
}) // koniec defineStore