import { io } from 'socket.io-client' // klient pre socket.io server na backende
import { SERVER_URL, getToken } from './api' // adresa servera a prihlasovací token
import { useChannelStore } from '@/stores/channel' // store s kanálmi
import { useMessageStore } from '@/stores/message' // store so správami

/*
 * WebSocket pripojenie k backendu (services/ws.ts na backende).
 * Server cezeň posiela zmeny v reálnom čase, akcie idú stále cez HTTP (services/api.js):
 *   message:new       – nová správa v kanáli, v ktorom som členom
 *   channels:changed  – zmenil sa môj zoznam kanálov alebo členov (pozvánka, vyhodenie, ...)
 */

let socket = null // jedno pripojenie pre celú aplikáciu (null = nepripojený)

// po (opätovnom) pripojení načítame aktuálny stav zo servera,
// aby sa doplnilo všetko, čo prišlo, kým sme neboli pripojení
async function resync() {
  const channels = useChannelStore()
  try {
    await channels.fetch() // zoznam kanálov
    await useMessageStore().sync(channels.activeId) // chýbajúce správy otvoreného kanála
  } catch {
    // sieť: skúsi sa to znova pri ďalšom pripojení
  }
}

// pripojí sa k serveru (volá sa po prihlásení a pri prepnutí zo stavu offline)
export function connectSocket() {
  if (socket) return // už sme pripojení
  socket = io(SERVER_URL, {
    // token sa načíta pri každom pokuse o pripojenie (aj pri automatickom znovupripojení)
    auth: (cb) => cb({ token: getToken() }),
  })

  socket.on('connect', resync) // prvé pripojenie aj každé znovupripojenie po výpadku
  socket.on('message:new', (m) => useMessageStore().receive(m)) // nová správa
  socket.on('channels:changed', () => useChannelStore().fetch().catch(() => {})) // zmena kanálov

  // server odmietol token (napr. odhlásenie v inej karte) -> neskúšame sa pripájať stále dokola
  socket.on('connect_error', (err) => {
    if (err.message === 'unauthorized') disconnectSocket()
  })
}

// odpojí sa (odhlásenie, stav offline)
export function disconnectSocket() {
  if (!socket) return
  socket.disconnect()
  socket = null
}
