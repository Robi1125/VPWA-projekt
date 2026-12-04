import axios from 'axios'

// adresa AdonisJS backendu (node ace serve beží na porte 3333); na nej beží aj WebSocket
export const SERVER_URL = 'http://localhost:3333'
const API_URL = `${SERVER_URL}/api/v1`

// pod týmto kľúčom je v localStorage uložený prístupový token prihláseného používateľa
export const TOKEN_KEY = 'irc_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

// jedna inštancia axiosu pre celú aplikáciu
export const api = axios.create({
  baseURL: API_URL,
  // bez tejto hlavičky by Adonis pri chybe mohol vrátiť HTML namiesto JSON
  headers: { Accept: 'application/json' },
})

// pred každou požiadavkou pridá token, aby backend vedel, kto ju posiela
api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/**
 * Z chyby axiosu vytiahne text pre používateľa.
 * Adonis vracia chyby v tvare { errors: [{ message, field?, rule? }] }.
 */
export function apiError(e, fallback = 'Nastala chyba') {
  if (!e.response) return 'Server je nedostupný'
  return e.response.data?.errors?.[0]?.message ?? fallback
}
