// Test data for infinite scroll: creates a "seeduser" account and a public
// "scrolltest" channel, then posts N numbered messages into it.
// Usage (while the backend is running):  node seed.mjs [count]
const API = 'http://localhost:3333/api/v1'
const COUNT = Number(process.argv[2] ?? 200)
const USER = { firstName: 'Seed', lastName: 'User', nickName: 'seeduser', email: 'seed@example.com' }
const PASSWORD = 'seedpass123'

async function call(method, path, body, token) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, json }
}

// sign up; if the user already exists, log in instead
let r = await call('POST', '/auth/signup', { ...USER, password: PASSWORD, passwordConfirmation: PASSWORD })
if (!r.ok) r = await call('POST', '/auth/login', { login: USER.nickName, password: PASSWORD })
if (!r.ok) {
  console.error('Login failed:', r.status, JSON.stringify(r.json))
  process.exit(1)
}
const token = r.json.data.token

r = await call('POST', '/channels/join', { name: 'scrolltest', type: 'public' }, token)
if (!r.ok) {
  console.error('Joining the channel failed:', r.status, JSON.stringify(r.json))
  process.exit(1)
}
const channelId = r.json.data.channel.id

// send sequentially so message ids and timestamps follow the numbering
for (let i = 1; i <= COUNT; i++) {
  r = await call('POST', `/channels/${channelId}/messages`, { text: `Test message #${i}` }, token)
  if (!r.ok) {
    console.error(`Message #${i} failed:`, r.status, JSON.stringify(r.json))
    process.exit(1)
  }
}
console.log(`Done: ${COUNT} messages posted in #scrolltest.`)