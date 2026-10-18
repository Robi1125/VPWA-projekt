// Dáta pre 1. fázu projektu, nahrádzajú backend.
// Po každom načítaní stránky sa kanály a správy vrátia do tohto stavu.

// spoločné počítadlo id pre nové kanály a správy
let seq = 1000
export const nextId = () => ++seq

export const SEED_USERS = [
  { id: 1, nickName: 'Ed', firstName: 'Eduard', lastName: 'Novák', status: 'online' },
  { id: 2, nickName: 'Anna', firstName: 'Anna', lastName: 'Kováčová', status: 'online' },
  { id: 3, nickName: 'Peter', firstName: 'Peter', lastName: 'Horváth', status: 'dnd' },
  { id: 4, nickName: 'Zuzka', firstName: 'Zuzana', lastName: 'Baloghová', status: 'offline' },
  { id: 5, nickName: 'Marek', firstName: 'Marek', lastName: 'Varga', status: 'online' },
]

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

// [id autora, text] –> opakuje sa, aby mal kanál #general dlhú históriu na scrollovanie
const HISTORY = [
  [1, 'Ahojte, kto už začal s prvou fázou?'],
  [2, 'Ja mám rozrobené prihlásenie a registráciu.'],
  [2, 'Zatiaľ len formuláre, bez servera.'],
  [3, 'Ja riešim zoznam kanálov v ľavom paneli.'],
  [5, 'Používame Quasar CLI alebo len Vite plugin?'],
  [1, 'Quasar CLI, tak to chcú na cvičení.'],
  [4, 'Kto spraví UML diagram dátového modelu?'],
  [3, 'Môžem ho pripraviť cez víkend.'],
  [5, 'Super, ja zatiaľ pozriem príkazový riadok.'],
  [2, 'Nezabudnite, že musí byť responzívny.'],
  [1, 'Drawer sa na mobile skryje sám, to je v pohode.'],
  [4, 'Dajte vedieť, keď to bude na GitHube.'],
]

export function createSeed(me) {
  const now = Date.now()
  const nick = (id) => (id === me.id ? me.nickName : SEED_USERS.find((u) => u.id === id).nickName)

  const msg = (channelId, authorId, text, createdAt) => ({
    id: nextId(),
    channelId,
    authorId,
    authorNick: nick(authorId),
    text,
    createdAt,
  })
  const sys = (channelId, text, createdAt) => ({
    id: nextId(),
    channelId,
    system: true,
    text,
    createdAt,
  })

  // #general –> ukážkový kanál: dlhá história, správa adresovaná mne (@nickName)
  const general = [sys(1, 'Používateľ Ed vytvoril kanál', now - 3 * DAY)]
  for (let i = 0; i < 60; i++) {
    const [authorId, text] = HISTORY[i % HISTORY.length]
    general.push(msg(1, authorId, text, now - 3 * DAY + (i + 1) * 70 * MIN))
  }
  general.push(msg(1, 2, 'Kto má na starosti návrh obrazoviek?', now - 20 * MIN))
  general.push(
    msg(
      1,
      1,
      `@${me.nickName} pozri si prosím návrh obrazoviek, potrebujem tvoj názor.`,
      now - 5 * MIN,
    ),
  )

  const messages = {
    1: general,
    2: [
      sys(2, 'Používateľ Marek vytvoril kanál', now - 6 * DAY),
      msg(2, 5, 'Ide niekto v piatok na obed?', now - DAY - 2 * HOUR),
      msg(2, 4, 'Ja idem, o 12:00 pred fakultou.', now - DAY - HOUR),
      msg(2, 3, 'Pridám sa.', now - DAY),
    ],
    3: [
      sys(3, `Používateľ ${me.nickName} vytvoril kanál`, now - 2 * DAY),
      msg(3, me.id, 'Sem si budeme písať veci k projektu.', now - 2 * DAY + MIN),
      msg(3, 2, 'Dobre, repozitár je už vytvorený.', now - HOUR),
    ],
    4: [
      sys(4, 'Používateľ Anna vytvoril kanál', now - 4 * DAY),
      msg(4, 2, 'Sem dávam návrhy farieb a ikon.', now - 3 * HOUR),
      sys(4, `Používateľ Anna pozval používateľa ${me.nickName}`, now - 2 * HOUR),
    ],
    5: [
      sys(5, 'Používateľ Peter vytvoril kanál', now - 5 * DAY),
      msg(5, 3, 'Otázky ku Quasaru píšte sem.', now - 5 * DAY + MIN),
    ],
  }

  const channel = (id, name, type, adminId, members, invited = false) => {
    const list = messages[id]
    return {
      id,
      name,
      type,
      adminId,
      isAdmin: adminId === me.id,
      invited,
      members, // id členov kanála
      lastActivityAt: list[list.length - 1].createdAt,
    }
  }

  // Vráti json dát, ktoré sa ukážu na frontende
  return {
    // kanály, v ktorých som členom
    channels: [
      channel(1, 'general', 'public', 1, [1, 2, 3, 4, 5, me.id]),
      channel(2, 'random', 'public', 5, [3, 4, 5, me.id]),
      channel(3, 'projekt-vpwa', 'private', me.id, [me.id, 2]),
      channel(4, 'dizajn', 'public', 2, [2, 1, me.id], true), // nová pozvánka
    ],
    // existujúce verejné kanály, v ktorých nie som –> dá sa do nich vstúpiť cez /join
    others: [channel(5, 'quasar', 'public', 3, [3, 2, 5])],
    messages,
    // Ed práve píše správu v #general
    typing: {
      1: [{ userId: 1, nick: 'Ed', text: 'Ešte doplním dátový model a pošlem ho sem, len čo' }],
    },
    unread: { 2: 2 },
    mentions: {},
  }
}
