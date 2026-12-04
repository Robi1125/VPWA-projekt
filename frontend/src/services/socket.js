import { io } from 'socket.io-client' // klient pre socket.io server na backende
import { SERVER_URL, getToken } from './api' // adresa servera a prihlasovací token
import { useChannelStore } from '@/stores/channel' // store s kanálmi
import { useMessageStore } from '@/stores/message' // store so správami
import { useUserStore } from '@/stores/user' // stav a nastavenia prihláseného používateľa

/*
 * WebSocket pripojenie k backendu (services/ws.ts na backende).
 * Server cezeň posiela zmeny v reálnom čase, akcie idú stále cez HTTP (services/api.js):
 *   message:new       – nová správa v kanáli, v ktorom som členom
 *   channels:changed  – zmenil sa môj zoznam kanálov alebo členov (pozvánka, vyhodenie, ...)
 *   typing            – iný člen kanála píše (jeho rozpísaný text), prázdny text = prestal
 *   account:changed   – môj stav alebo nastavenia sa zmenili (aj v inej karte / na inom zariadení)
 *
 * Pripojenie trvá aj v stave offline: server vtedy socket odstráni z miestností kanálov,
 * takže neprichádzajú správy, ale udalosti o účte áno (všetky karty tak sledujú zmenu stavu).
 * Klient posiela serveru:
 *   typing            – môj rozpísaný text (sendTyping nižšie)
 */

let socket = null // jedno pripojenie pre celú aplikáciu (null = nepripojený)

// po (opätovnom) pripojení načítame aktuálny stav zo servera,
// aby sa doplnilo všetko, čo prišlo, kým sme neboli pripojení
export async function resync() {
  const channels = useChannelStore()
  // história neotvorených kanálov môže mať medzery -> načíta sa znova pri ich otvorení
  useMessageStore().dropInactiveHistory(channels.activeId)
  try {
    await channels.fetch() // zoznam kanálov
    await useMessageStore().sync(channels.activeId) // chýbajúce správy otvoreného kanála
  } catch {
    // sieť: skúsi sa to znova pri ďalšom pripojení
  }
}

// dostávam práve správy naživo? (pripojený WebSocket)
export const isSocketConnected = () => !!socket?.connected

// pripojí sa k serveru (volá sa po prihlásení / obnovení stránky)
export function connectSocket() {
  if (socket) return // už sme pripojení
  socket = io(SERVER_URL, {
    // token sa načíta pri každom pokuse o pripojenie (aj pri automatickom znovupripojení)
    auth: (cb) => cb({ token: getToken() }),
  })

  socket.on('connect', () => {
    // kým sme neboli pripojení, mohli sme zmeškať "prestal písať" -> staré údaje zahodíme
    useMessageStore().clearTyping()
    resync() // prvé pripojenie aj každé znovupripojenie po výpadku
  })
  socket.on('message:new', (m) => useMessageStore().receive(m)) // nová správa
  socket.on('channels:changed', () => useChannelStore().fetch().catch(() => {})) // zmena kanálov
  socket.on('typing', (t) => useMessageStore().setTyping(t)) // niekto píše / prestal písať
  socket.on('account:changed', (a) => useUserStore().applyAccount(a)) // stav/nastavenia zmenené (aj v inej karte)

  // server odmietol token (napr. odhlásenie v inej karte) -> neskúšame sa pripájať stále dokola
  socket.on('connect_error', (err) => {
    if (err.message === 'unauthorized') disconnectSocket()
  })
}

// odpojí sa (odhlásenie)
export function disconnectSocket() {
  if (!socket) return
  clearTimeout(typingTimer) // neodoslané "píšem" už nemá zmysel posielať
  typingTimer = null
  pendingTyping.clear()
  useMessageStore().clearTyping()
  socket.disconnect()
  socket = null
}

// --- prípad použitia 11: môj rozpísaný text posielame ostatným členom kanála ---

const TYPING_THROTTLE_MS = 100 // najviac jedna správa o písaní za 100 ms (pri rýchlom písaní)
const pendingTyping = new Map() // channelId -> posledný text, ktorý ešte treba odoslať
let typingTimer = null

/**
 * Oznámi serveru môj rozpísaný text v kanáli (prázdny text = prestal som písať).
 * Volania v rýchlom slede sa zlúčia: po 100 ms sa odošle iba posledný text každého kanála,
 * takže ostatní vidia každú zmenu takmer okamžite, ale server nedostane udalosť pri každom znaku.
 */
export function sendTyping(channelId, text) {
  if (!socket) return
  pendingTyping.set(channelId, text)
  if (!typingTimer) typingTimer = setTimeout(flushTyping, TYPING_THROTTLE_MS)
}

function flushTyping() {
  typingTimer = null
  // bez pripojenia neposielame: socket.io by udalosti uložil a odoslal až po znovupripojení (zastarané)
  if (socket?.connected) {
    for (const [channelId, text] of pendingTyping) socket.emit('typing', { channelId, text })
  }
  pendingTyping.clear()
}
