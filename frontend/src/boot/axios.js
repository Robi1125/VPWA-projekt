import { defineBoot } from '#q-app'
import { api, getToken } from '@/services/api'
import { useAuthStore } from '@/stores/auth'

// Boot súbor sa spustí pri štarte aplikácie, keď už existuje router aj Pinia
export default defineBoot(({ router, store }) => {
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
