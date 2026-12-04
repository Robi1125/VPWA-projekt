import { AppVisibility } from 'quasar' // Quasar plugin App Visibility: vie, či je karta s aplikáciou práve viditeľná

/*
 * Systémové (prehliadačové) notifikácie o nových správach.
 * Pravidlá (use case "notifikácie"):
 *  - notifikácia sa zobrazí iba vtedy, keď aplikácia NIE JE viditeľná (App Visibility)
 *  - obsahuje odosielateľa a začiatok správy
 *  - ak má používateľ zapnuté "iba správy adresované mne", chodia len správy s jeho @zmienkou
 *  - v stave DND (Nerušiť) a offline notifikácie nechodia
 */

const PREVIEW_LENGTH = 100 // najviac toľko znakov zo správy sa zobrazí v notifikácii

// podporuje prehliadač notifikácie? (napr. staršie iOS prehliadače nie)
const supported = () => typeof window !== 'undefined' && 'Notification' in window

// aktuálne povolenie: 'granted' | 'denied' | 'default' (ešte sa nepýtalo) | 'unsupported'
export const notificationPermission = () => (supported() ? Notification.permission : 'unsupported')

// vypýta povolenie od používateľa; vráti výsledné povolenie
export async function requestNotificationPermission() {
  if (!supported()) return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission // už rozhodnuté
  try {
    await Notification.requestPermission() // prehliadač ukáže okno "Povoliť notifikácie?"
  } catch {
    // nepodarilo sa opýtať: necháme pôvodný stav
  }
  return Notification.permission
}

// Povolenie vypýtame až pri prvom kliknutí v aplikácii: väčšina prehliadačov (napr. Safari)
// vyžaduje, aby bola žiadosť vyvolaná používateľom, a bez gesta ju Chrome často potichu zamietne.
export function armNotificationPermission() {
  if (!supported() || Notification.permission !== 'default') return
  window.addEventListener('click', () => requestNotificationPermission(), { once: true })
}

// je aplikácia (karta prehliadača) práve viditeľná?
function isAppVisible() {
  return AppVisibility.appVisible ?? document.visibilityState === 'visible'
}

// skráti text správy: zlúči biele znaky a pridá "…", ak je dlhší než max
export function previewText(text, max = PREVIEW_LENGTH) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

// má sa pre túto správu zobraziť notifikácia?
export function shouldNotify(message, me) {
  if (!me) return false // nie je prihlásený používateľ
  if (message.authorId === me.id) return false // vlastné správy neoznamujeme
  if (me.status !== 'online') return false // DND aj offline: bez notifikácií
  if (isAppVisible()) return false // aplikácia je na obrazovke, používateľ správu vidí
  // režim "iba správy adresované mne": musí v nej byť moja @zmienka
  if (me.notifyOnlyMentions && !(Array.isArray(message.mentions) && message.mentions.includes(me.id))) {
    return false
  }
  return true
}

/**
 * Zobrazí notifikáciu o novej správe, ak to pravidlá dovoľujú a prehliadač to povolil.
 * message: správa zo servera; me: prihlásený používateľ;
 * channelName: názov kanála; onOpen: čo sa stane po kliknutí na notifikáciu (otvorí sa kanál)
 */
export async function notifyNewMessage(message, { me, channelName, onOpen } = {}) {
  if (!supported() || Notification.permission !== 'granted') return
  if (!shouldNotify(message, me)) return
  const title = channelName ? `${message.authorNick} (#${channelName})` : message.authorNick
  const options = {
    body: previewText(message.text), // časť správy
    tag: `message-${message.id}`, // každá správa má vlastnú notifikáciu (rovnaké tag by sa nahradilo)
    icon: 'icons/icon-128x128.png',
    data: { channelId: message.channelId }, // service worker ho pri kliknutí vráti aplikácii
  }
  try {
    // PWA: notifikáciu zobrazí service worker (v nainštalovanej aplikácii new Notification() nefunguje),
    // kliknutie spracuje src-pwa/sw/custom-sw.js a pošle nám správu 'notification-click'
    const registration = await swRegistration()
    if (registration) {
      if (onOpen) openHandlers.set(message.channelId, onOpen)
      await registration.showNotification(title, options)
      return
    }
    // SPA (bez service workera): notifikácia priamo z okna
    const n = new Notification(title, options)
    n.onclick = () => {
      window.focus() // prepne na kartu s aplikáciou
      n.close()
      onOpen?.()
    }
  } catch {
    // prehliadač notifikáciu nepovolil (napr. new Notification() na mobile): ticho preskočíme
  }
}

// --- PWA (service worker) ---

// čo sa má stať po kliknutí na notifikáciu z kanála: { channelId -> onOpen } (najnovšia notifikácia kanála)
const openHandlers = new Map()

// aktívny service worker PWA verzie; v SPA (quasar dev bez -m pwa) žiadny nie je -> null
async function swRegistration() {
  if (!('serviceWorker' in navigator)) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return registration?.active ? registration : null
}

// service worker oznámil kliknutie na notifikáciu (okno už dal do popredia) -> otvoríme kanál
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type !== 'notification-click') return
    const onOpen = openHandlers.get(event.data.channelId)
    openHandlers.delete(event.data.channelId)
    onOpen?.()
  })
}