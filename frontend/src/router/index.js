import { defineRouter } from '#q-app'
import { routes, handleHotUpdate } from 'vue-router/auto-routes'
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router'
import { useAuthStore } from '@/stores/auth'

// Stránky dostupné iba neprihlásenému používateľovi (hosťovi).
// Všetko ostatné vyžaduje prihlásenie.
const GUEST_PAGES = ['/login', '/register']

/*
 * Ak nepoužívame SSR režim, môžeme inštanciu routera exportovať
 * priamo; funkcia nižšie môže byť aj asynchrónna (async/await
 * alebo Promise, ktorý vráti inštanciu routera).
 */

// Quasar odovzdá funkcii Pinia store, ktorý použijeme v navigačnom stráži
export default defineRouter(({ store }) => {
  // Výber režimu histórie podľa prostredia:
  //  - SSR (server)        -> memory history (nie je prehliadač)
  //  - režim 'history'     -> čisté URL (/login)
  //  - inak (predvolené)   -> hash režim (/#/login)
  const createHistory = import.meta.env.QUASAR_SERVER
    ? createMemoryHistory
    : import.meta.env.QUASAR_VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory

  // Vytvorenie inštancie routera
  const Router = createRouter({
    // Po každej navigácii sa stránka posunie úplne hore
    scrollBehavior: () => ({ left: 0, top: 0 }),

    // Zoznam trás generovaný automaticky zo súborov v priečinku pages/
    routes,

    // Toto nemeňte tu, ale v quasar.conf.js!
    // quasar.conf.js -> build -> vueRouterMode
    // quasar.conf.js -> build -> publicPath
    history: createHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
  })

  // Navigačný strážca: spustí sa pred každou zmenou stránky.
  // Parameter `to` je cieľová trasa, kam chce používateľ prejsť.
  Router.beforeEach(async (to) => {
    // Získame auth store (musíme mu explicitne odovzdať `store`,
    // lebo Pinia ešte nemusí byť globálne aktívna)
    const auth = useAuthStore(store)

    // Ak sa stav prihlásenia ešte nenačítal, spustíme jeho načítanie.
    // await: počkáme na odpoveď servera, inak by sme používateľa poslali na /login skôr,
    // ako sa zistí, že je prihlásený
    if (!auth.ready) await auth.bootstrap()

    // Je cieľová stránka určená iba pre hostí (login / registrácia)?
    const guestOnly = GUEST_PAGES.includes(to.path)

    // Chránená stránka a používateľ nie je prihlásený:
    // presmerujeme na /login a zapamätáme si pôvodný cieľ v `redirect`,
    // aby sme ho po úspešnom prihlásení vedeli vrátiť tam, kam chcel ísť
    if (!guestOnly && !auth.isLoggedIn) {
      return { path: '/login', query: { redirect: to.fullPath } }
    }

    // Stránka pre hostí, ale používateľ je už prihlásený:
    // nemá zmysel zobrazovať login/registráciu, pošleme ho na hlavnú stránku
    if (guestOnly && auth.isLoggedIn) return '/'

    // Ak nevrátime nič, navigácia pokračuje normálne
  })

  // Zapnutie HMR (Hot Module Replacement) pre router počas vývoja,
  // aby sa zmeny v trasách prejavili bez úplného obnovenia stránky
  if (import.meta.hot) {
    handleHotUpdate(Router)
  }

  // Vrátime hotový router, ktorý Quasar použije v aplikácii
  return Router
})
