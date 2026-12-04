/*
 * Service worker PWA verzie aplikácie (quasar.config.js > pwa > workboxMode: 'InjectManifest').
 *
 * Jediné, čo robí navyše oproti SPA: obsluhuje kliknutie na systémovú notifikáciu o novej správe.
 * Notifikácie zobrazuje aplikácia cez registration.showNotification() (services/notification.js),
 * lebo v nainštalovanej aplikácii (najmä na Androide) konštruktor `new Notification()` nefunguje.
 *
 * Nič sa necachuje – aplikácia sa správa rovnako ako SPA (dáta idú vždy zo servera).
 * Workbox pri buildovaní vyžaduje, aby súbor obsahoval `self.__WB_MANIFEST` (zoznam súborov na precache);
 * odkaz ponechávame, ale zoznam zámerne nepoužívame.
 */

import { clientsClaim } from 'workbox-core'

void self.__WB_MANIFEST // požiadavka workbox (pozri vyššie), precache nepoužívame

self.skipWaiting() // nová verzia service workera sa aktivuje hneď, bez čakania na zatvorenie okien
clientsClaim() // a hneď prevezme otvorené okná aplikácie (aby im vedel posielať správy)

// kliknutie na notifikáciu: prepne na okno aplikácie a otvorí kanál, z ktorého správa prišla
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const channelId = event.notification.data?.channelId

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const win = windows.find((w) => w.focused) ?? windows[0] // okno aplikácie (ak ich je viac, prvé)
      if (win) {
        await win.focus() // okno sa dostane do popredia
        // aplikácia v okne otvorí kanál (poslucháč je v services/notification.js)
        win.postMessage({ type: 'notification-click', channelId })
      } else {
        await self.clients.openWindow('./') // aplikácia medzitým bola zatvorená: otvoríme ju
      }
    })(),
  )
})
