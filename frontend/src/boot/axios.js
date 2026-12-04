import { defineBoot } from '#q-app'
import { api, getToken, TOKEN_KEY } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

// Boot súbor sa spustí pri štarte aplikácie, keď už existuje router aj Pinia
export default defineBoot(({ router, store }) => {
  // Karty na rovnakej adrese (napr. nainštalovaná PWA a karta prehliadača na localhost:9200) zdieľajú localStorage,
  // teda aj token. Keď sa v inej karte niekto prihlási (aj iným účtom) alebo odhlási, táto karta by ďalej ukazovala
  // pôvodného používateľa, ale požiadavky by posielala už s cudzím tokenom. Preto sa načíta znova s aktuálnym tokenom.
  // (udalosť storage prichádza iba z iných kariet, nie z vlastného setToken)
  window.addEventListener('storage', (e) => {
    if (e.key === TOKEN_KEY || e.key === null) window.location.reload() // null = localStorage.clear()
  })

  // 401 = token je neplatný alebo expirovaný -> odhlásime používateľa a pošleme ho na login
  api.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401 && getToken()) {
        useAuthStore(store).clearSession()
        router.replace('/login')
      }
      return Promise.reject(error)
    },
  )
})
