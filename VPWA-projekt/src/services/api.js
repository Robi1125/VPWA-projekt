

export const NICK_PATTERN = '[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*'
export const KICK_VOTES_TO_BAN = 3

const DB_KEY = 'irc_chat_db_v1'
const SESSION_KEY = 'irc_chat_session_v1'
const EXPIRY_MS = 30 * 24 * 60 * 60 * 1000 
const MAX_TEXT = 2000
const STATUSES = ['online', 'dnd', 'offline']

const NICK_RE = /^[A-Za-z0-9_.-]{2,20}$/
const CHANNEL_RE = /^[A-Za-z0-9_.-]{1,30}$/



const listeners = new Set()
const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('irc_chat_events') : null

function dispatch(evt) {
  listeners.forEach((fn) => {
    try {
      fn(evt)
    } catch (e) {
      console.error('event listener error', e)
    }
  })
}

if (bus) bus.onmessage = (e) => dispatch(e.data)

function emit(evt) {
  dispatch(evt) 
  bus?.postMessage(evt)
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}



function load() {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw)
  } catch (e) {
    console.warn('DB read failed', e)
  }
  return { seq: 1, users: [], channels: [], messages: {} }
}

function save(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db))
}

function finish(db, events = []) {
  save(db)
  events.forEach(emit)
}

function open() {
  const db = load()
  purgeExpired(db)
  return db
}

function purgeExpired(db) {
  const limit = Date.now() - EXPIRY_MS
  const gone = db.channels.filter((c) => c.lastActivityAt < limit)
  if (!gone.length) return
  db.channels = db.channels.filter((c) => c.lastActivityAt >= limit)
  const events = gone.map((c) => {
    delete db.messages[c.id]
    return chEvt('expired', c, null, null, [...c.members])
  })
  finish(db, events)
}


const nickEq = (a, b) => a.toLowerCase() === b.toLowerCase()

function pub(user) {
  // eslint-disable-next-line no-unused-vars
  const { passwordHash, ...rest } = user
  return rest
}

function hash(str) {
  let h = 5381
  for (const ch of str) h = ((h << 5) + h + ch.charCodeAt(0)) | 0
  return String(h)
}

function requireUser(db, id) {
  const u = db.users.find((x) => x.id === id)
  if (!u) throw new Error('Používateľ neexistuje')
  return u
}

function requireChannel(db, id) {
  const c = db.channels.find((x) => x.id === id)
  if (!c) throw new Error('Kanál neexistuje (možno zanikol)')
  return c
}

function requireMember(ch, userId) {
  if (!ch.members.includes(userId)) throw new Error('Nie si členom tohto kanála')
}

function findByNick(db, nick) {
  const n = String(nick ?? '').replace(/^@/, '')
  const u = db.users.find((x) => nickEq(x.nickName, n))
  if (!u) throw new Error(`Používateľ ${n || '?'} neexistuje`)
  return u
}

function chEvt(kind, ch, actor, targetUserId, memberIds) {
  return {
    type: 'channel',
    kind,
    channelId: ch.id,
    channelName: ch.name,
    actorId: actor?.id ?? null,
    actorNick: actor?.nickName ?? '',
    targetUserId: targetUserId ?? null,
    memberIds
  }
}

function addSystem(db, ch, text) {
  const m = { id: db.seq++, channelId: ch.id, system: true, text, createdAt: Date.now() }
  ;(db.messages[ch.id] ??= []).push(m)
  return m
}

const sysEvt = (ch, m, memberIds) => ({
  type: 'message',
  channelId: ch.id,
  message: m,
  memberIds: memberIds ?? [...ch.members]
})

function viewChannel(db, ch, userId) {
  const list = db.messages[ch.id] ?? []
  let lastMessage = null
  for (let i = list.length - 1; i >= 0; i--) {
    if (!list[i].system) {
      lastMessage = { nick: list[i].authorNick, text: list[i].text }
      break
    }
  }
  return {
    id: ch.id,
    name: ch.name,
    type: ch.type,
    adminId: ch.adminId,
    isAdmin: ch.adminId === userId,
    invited: ch.unseenInvites.includes(userId),
    memberCount: ch.members.length,
    lastActivityAt: ch.lastActivityAt,
    lastMessage
  }
}

function lowerBound(list, id) {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].id < id) lo = mid + 1
    else hi = mid
  }
  return lo
}

function upperBound(list, id) {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].id <= id) lo = mid + 1
    else hi = mid
  }
  return lo
}

function parseMentions(db, ch, text) {
  const ids = new Set()
  for (const m of text.matchAll(new RegExp('@(' + NICK_PATTERN + ')', 'g'))) {
    const u = db.users.find((x) => nickEq(x.nickName, m[1]))
    if (u && ch.members.includes(u.id)) ids.add(u.id)
  }
  return [...ids]
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export async function register({ firstName, lastName, nickName, email, password }) {
  firstName = firstName?.trim()
  lastName = lastName?.trim()
  nickName = nickName?.trim()
  email = email?.trim()
  if (!firstName || !lastName) throw new Error('Meno a priezvisko sú povinné')
  if (!NICK_RE.test(nickName ?? '')) {
    throw new Error('Prezývka: 2–20 znakov (písmená, čísla, _ - .)')
  }
  if (!/^\S+@\S+\.\S+$/.test(email ?? '')) throw new Error('Neplatný email')
  if (!password || password.length < 6) throw new Error('Heslo musí mať aspoň 6 znakov')

  const db = open()
  if (db.users.some((u) => nickEq(u.nickName, nickName))) {
    throw new Error('Táto prezývka je už obsadená')
  }
  if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('Tento email je už registrovaný')
  }
  const user = {
    id: db.seq++,
    firstName,
    lastName,
    nickName,
    email,
    passwordHash: hash(password),
    status: 'online',
    loggedIn: true,
    notifyOnlyMentions: false,
    createdAt: Date.now()
  }
  db.users.push(user)
  save(db)
  sessionStorage.setItem(SESSION_KEY, String(user.id))
  emit({ type: 'user', userId: user.id, user: pub(user) })
  return pub(user)
}

export async function login({ login: who, password }) {
  const db = open()
  const key = String(who ?? '').trim().toLowerCase()
  const user = db.users.find(
    (u) => u.nickName.toLowerCase() === key || u.email.toLowerCase() === key
  )
  if (!user || user.passwordHash !== hash(password ?? '')) {
    throw new Error('Nesprávne meno alebo heslo')
  }
  user.loggedIn = true
  save(db)
  sessionStorage.setItem(SESSION_KEY, String(user.id))
  emit({ type: 'user', userId: user.id, user: pub(user) })
  return pub(user)
}

export async function restoreSession() {
  const id = Number(sessionStorage.getItem(SESSION_KEY))
  if (!id) return null
  const db = open()
  const user = db.users.find((u) => u.id === id)
  if (!user) {
    sessionStorage.removeItem(SESSION_KEY)
    return null
  }
  if (!user.loggedIn) {
    user.loggedIn = true
    save(db)
    emit({ type: 'user', userId: user.id, user: pub(user) })
  }
  return pub(user)
}

export async function logout() {
  const id = Number(sessionStorage.getItem(SESSION_KEY))
  sessionStorage.removeItem(SESSION_KEY)
  if (!id) return
  const db = load()
  const user = db.users.find((u) => u.id === id)
  if (!user) return
  user.loggedIn = false
  save(db)
  emit({ type: 'user', userId: user.id, user: pub(user) })
}

export async function updateUser(userId, patch) {
  const db = open()
  const user = requireUser(db, userId)
  if ('status' in patch) {
    if (!STATUSES.includes(patch.status)) throw new Error('Neplatný stav')
    user.status = patch.status
  }
  if ('notifyOnlyMentions' in patch) user.notifyOnlyMentions = !!patch.notifyOnlyMentions
  finish(db, [{ type: 'user', userId, user: pub(user) }])
  return pub(user)
}

export async function getChannels(userId) {
  const db = open()
  return db.channels
    .filter((c) => c.members.includes(userId))
    .map((c) => viewChannel(db, c, userId))
    .sort(
      (a, b) =>
        Number(b.invited) - Number(a.invited) || b.lastActivityAt - a.lastActivityAt
    )
}

export async function getMembers(userId, channelId) {
  const db = open()
  const ch = requireChannel(db, channelId)
  requireMember(ch, userId)
  return ch.members.map((id) => {
    const u = db.users.find((x) => x.id === id)
    return {
      id: u.id,
      nickName: u.nickName,
      firstName: u.firstName,
      lastName: u.lastName,
      status: u.loggedIn ? u.status : 'offline',
      isAdmin: ch.adminId === id
    }
  })
}

export async function markInviteSeen(userId, channelId) {
  const db = open()
  const ch = db.channels.find((c) => c.id === channelId)
  if (!ch) return
  ch.unseenInvites = ch.unseenInvites.filter((id) => id !== userId)
  save(db)
}

// /join channelName [private]
export async function joinChannel(userId, name, type = 'public') {
  name = String(name ?? '').trim()
  if (!CHANNEL_RE.test(name)) {
    throw new Error('Názov kanála: 1–30 znakov (písmená, čísla, _ - .)')
  }
  const db = open()
  const user = requireUser(db, userId)
  let ch = db.channels.find((c) => nickEq(c.name, name))

  if (!ch) {
    const now = Date.now()
    ch = {
      id: db.seq++,
      name,
      type: type === 'private' ? 'private' : 'public',
      adminId: userId,
      members: [userId],
      banned: [],
      kickVotes: {},
      unseenInvites: [],
      createdAt: now,
      lastActivityAt: now
    }
    db.channels.push(ch)
    db.messages[ch.id] = []
    const sys = addSystem(db, ch, `Používateľ ${user.nickName} vytvoril kanál`)
    finish(db, [chEvt('created', ch, user, null, [userId]), sysEvt(ch, sys)])
    return { channel: viewChannel(db, ch, userId), created: true }
  }

  if (ch.members.includes(userId)) {
    return { channel: viewChannel(db, ch, userId), created: false, already: true }
  }
  if (ch.banned.includes(userId)) {
    throw new Error('Do tohto kanála máš trvalý zákaz vstupu')
  }
  if (ch.type === 'private') {
    throw new Error('Kanál je súkromný – vstúpiť môžeš len na pozvánku správcu')
  }
  ch.members.push(userId)
  const sys = addSystem(db, ch, `Používateľ ${user.nickName} vstúpil do kanála`)
  finish(db, [chEvt('join', ch, user, userId, [...ch.members]), sysEvt(ch, sys)])
  return { channel: viewChannel(db, ch, userId), created: false }
}

// /invite nickName – súkromný: iba správca; verejný: ktorýkoľvek člen
export async function inviteMember(actorId, channelId, nick) {
  const db = open()
  const actor = requireUser(db, actorId)
  const ch = requireChannel(db, channelId)
  requireMember(ch, actorId)
  const isAdmin = ch.adminId === actorId
  if (ch.type === 'private' && !isAdmin) {
    throw new Error('Do súkromného kanála môže pozývať iba správca')
  }
  const target = findByNick(db, nick)
  if (ch.members.includes(target.id)) {
    throw new Error(`${target.nickName} je už členom kanála`)
  }
  let restored = false
  if (ch.banned.includes(target.id)) {
    if (!isAdmin) {
      throw new Error(`${target.nickName} má v kanáli trvalý zákaz – obnoviť prístup môže iba správca`)
    }
    ch.banned = ch.banned.filter((id) => id !== target.id)
    delete ch.kickVotes[target.id]
    restored = true
  }
  ch.members.push(target.id)
  ch.unseenInvites.push(target.id)
  const sys = addSystem(
    db,
    ch,
    restored
      ? `Správca obnovil prístup používateľovi ${target.nickName}`
      : `Používateľ ${actor.nickName} pozval používateľa ${target.nickName}`
  )
  finish(db, [chEvt('invite', ch, actor, target.id, [...ch.members]), sysEvt(ch, sys)])
  return { nick: target.nickName, restored }
}

// /revoke nickName – správca odoberie člena
export async function revokeMember(actorId, channelId, nick) {
  const db = open()
  const actor = requireUser(db, actorId)
  const ch = requireChannel(db, channelId)
  requireMember(ch, actorId)
  if (ch.adminId !== actorId) throw new Error('Členov odoberať môže iba správca')
  const target = findByNick(db, nick)
  if (target.id === ch.adminId) throw new Error('Správcu nemožno odobrať')
  if (!ch.members.includes(target.id)) throw new Error(`${target.nickName} nie je členom kanála`)

  const audience = [...ch.members]
  ch.members = ch.members.filter((id) => id !== target.id)
  ch.unseenInvites = ch.unseenInvites.filter((id) => id !== target.id)
  const sys = addSystem(db, ch, `Používateľ ${target.nickName} bol odobraný z kanála`)
  finish(db, [chEvt('revoke', ch, actor, target.id, audience), sysEvt(ch, sys)])
  return { nick: target.nickName }
}

// /kick nickName – verejný kanál; 3 hlasy členov alebo správca = trvalý ban
export async function kickMember(actorId, channelId, nick) {
  const db = open()
  const actor = requireUser(db, actorId)
  const ch = requireChannel(db, channelId)
  requireMember(ch, actorId)
  if (ch.type === 'private') throw new Error('V súkromnom kanáli použi /revoke')
  const target = findByNick(db, nick)
  if (target.id === actorId) throw new Error('Nemôžeš vyhodiť sám seba (použi /cancel)')
  if (target.id === ch.adminId) throw new Error('Správcu kanála nemožno vyhodiť')
  if (!ch.members.includes(target.id)) throw new Error(`${target.nickName} nie je členom kanála`)

  const isAdmin = ch.adminId === actorId
  const votes = new Set(ch.kickVotes[target.id] ?? [])
  votes.add(actorId)
  ch.kickVotes[target.id] = [...votes]

  if (isAdmin || votes.size >= KICK_VOTES_TO_BAN) {
    const audience = [...ch.members]
    ch.members = ch.members.filter((id) => id !== target.id)
    ch.unseenInvites = ch.unseenInvites.filter((id) => id !== target.id)
    if (!ch.banned.includes(target.id)) ch.banned.push(target.id)
    delete ch.kickVotes[target.id]
    const sys = addSystem(db, ch, `Používateľ ${target.nickName} bol natrvalo vyhodený z kanála`)
    finish(db, [chEvt('ban', ch, actor, target.id, audience), sysEvt(ch, sys)])
    return { banned: true, nick: target.nickName, votes: votes.size, needed: KICK_VOTES_TO_BAN }
  }

  finish(db, [])
  return { banned: false, nick: target.nickName, votes: votes.size, needed: KICK_VOTES_TO_BAN }
}

function removeChannel(db, ch, actor) {
  const memberIds = [...ch.members]
  db.channels = db.channels.filter((c) => c.id !== ch.id)
  delete db.messages[ch.id]
  finish(db, [chEvt('deleted', ch, actor, null, memberIds)])
  return { deleted: true }
}

// /quit – iba správca, kanál zaniká
export async function quitChannel(userId, channelId) {
  const db = open()
  const user = requireUser(db, userId)
  const ch = requireChannel(db, channelId)
  if (ch.adminId !== userId) throw new Error('Kanál môže zrušiť iba správca')
  return removeChannel(db, ch, user)
}

// /cancel – člen opustí kanál; ak je to správca, kanál zaniká
export async function cancelMembership(userId, channelId) {
  const db = open()
  const user = requireUser(db, userId)
  const ch = requireChannel(db, channelId)
  requireMember(ch, userId)
  if (ch.adminId === userId) return removeChannel(db, ch, user)

  ch.members = ch.members.filter((id) => id !== userId)
  ch.unseenInvites = ch.unseenInvites.filter((id) => id !== userId)
  const sys = addSystem(db, ch, `Používateľ ${user.nickName} opustil kanál`)
  finish(db, [chEvt('leave', ch, user, userId, [...ch.members, userId]), sysEvt(ch, sys)])
  return { left: true }
}

/* ------------------------------------------------------------------ */
/* Správy                                                              */
/* ------------------------------------------------------------------ */

// before: najstaršia už načítaná id -> staršia stránka
// after:  najnovšia už načítaná id  -> všetko novšie (dobiehanie po offline stave)
export async function getMessages(userId, channelId, { before = null, after = null, limit = 30 } = {}) {
  const db = open()
  const ch = requireChannel(db, channelId)
  requireMember(ch, userId)
  const list = db.messages[ch.id] ?? []

  if (after != null) {
    const start = upperBound(list, after)
    return {
      items: list.slice(start, start + 500),
      hasMore: false,
      truncated: list.length - start > 500
    }
  }
  const end = before == null ? list.length : lowerBound(list, before)
  const start = Math.max(0, end - limit)
  return { items: list.slice(start, end), hasMore: start > 0 }
}

export async function postMessage(userId, channelId, text) {
  text = String(text ?? '').trim()
  if (!text) throw new Error('Prázdna správa')
  if (text.length > MAX_TEXT) throw new Error(`Správa je príliš dlhá (max ${MAX_TEXT} znakov)`)
  const db = open()
  const user = requireUser(db, userId)
  const ch = requireChannel(db, channelId)
  requireMember(ch, userId)

  const msg = {
    id: db.seq++,
    channelId,
    authorId: userId,
    authorNick: user.nickName,
    text,
    mentions: parseMentions(db, ch, text),
    createdAt: Date.now()
  }
  ;(db.messages[channelId] ??= []).push(msg)
  ch.lastActivityAt = msg.createdAt
  finish(db, [sysEvt(ch, msg)])
  return msg
}

export function sendTyping(user, channelId, text) {
  emit({
    type: 'typing',
    channelId,
    userId: user.id,
    nick: user.nickName,
    text: String(text ?? '').slice(0, 500)
  })
}
