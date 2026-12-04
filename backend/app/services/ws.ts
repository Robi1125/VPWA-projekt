import { Server, type Socket } from 'socket.io'
import server from '@adonisjs/core/services/server'
import logger from '@adonisjs/core/services/logger'
import { Secret } from '@adonisjs/core/helpers'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { MAX_MESSAGE_LENGTH } from '#validators/message'

/*
 * WebSocket (socket.io) – server posiela klientom zmeny v reálnom čase.
 * Akcie (odoslanie správy, /join, /kick, ...) idú stále cez HTTP API;
 * WebSocket slúži iba na "push" udalostí od servera ku klientom.
 *
 * Miestnosti (rooms):
 *   user:{id}     – všetky pripojenia (karty) jedného používateľa
 *   channel:{id}  – pripojenia všetkých členov kanála (status = member)
 *
 * Udalosti server -> klient:
 *   message:new       { správa }  – nová správa v kanáli
 *   channels:changed               – zoznam kanálov/členov sa zmenil, klient si ho načíta znova
 *   typing            { channelId, userId, nick, text } – rozpísaný text člena (prázdny = prestal písať)
 *   account:changed   { status, notifyOnlyMentions } – môj stav/nastavenia sa zmenili (aj v inej karte)
 *
 * Používateľ v stave offline je pripojený iba v miestnosti user:{id} (nie v miestnostiach kanálov).
 *
 * Udalosti klient -> server:
 *   typing            { channelId, text } – môj rozpísaný text v kanáli (prázdny = prestal som písať)
 */

const userRoom = (userId: number) => `user:${userId}`
const channelRoom = (channelId: number) => `channel:${channelId}`

class Ws {
  io: Server | null = null

  /** Pripojí socket.io k bežiacemu HTTP serveru Adonisu (volá sa zo start/ws.ts). */
  boot() {
    const nodeServer = server.getNodeServer()
    if (this.io || !nodeServer) return

    this.io = new Server(nodeServer, {
      // frontend beží na inej adrese (localhost:9000) než backend (localhost:3333)
      cors: { origin: true, credentials: true },
    })

    // overenie pri pripojení: klient posiela rovnaký token ako v HTTP hlavičke Authorization
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token
        const accessToken = token ? await User.accessTokens.verify(new Secret(token)) : null
        const user = accessToken ? await User.find(accessToken.tokenableId) : null
        if (!user) return next(new Error('unauthorized'))
        socket.data.userId = user.id
        socket.data.nickName = user.nickName
        next()
      } catch {
        next(new Error('unauthorized'))
      }
    })

    this.io.on('connection', (socket) => this.onConnection(socket))
  }

  private async onConnection(socket: Socket) {
    const userId = socket.data.userId as number
    socket.join(userRoom(userId))

    // handlery registrujeme ešte pred prvým await, aby sa nestratila žiadna udalosť od klienta
    this.handleTyping(socket)

    // pripojenie sa do miestností všetkých kanálov, v ktorých je používateľ členom (v stave offline do žiadnej)
    socket.join(await this.memberRooms(userId))
  }

  /**
   * Miestnosti kanálov, v ktorých je používateľ členom; prázdne, ak je v stave offline.
   * Stav sa číta v tom istom dopyte, aby sa offline používateľ nedostal do miestnosti ani pri súbehu so zmenou stavu.
   */
  private async memberRooms(userId: number): Promise<string[]> {
    const rows = await db
      .from('channel_members as cm')
      .join('users as u', 'u.id', 'cm.user_id')
      .where({ 'cm.user_id': userId, 'cm.status': 'member' })
      .whereNot('u.status', 'offline')
      .select('cm.channel_id')
    return rows.map((r) => channelRoom(r.channel_id))
  }

  /**
   * Prípad použitia 11: "Ed is typing" + rozpísaný text v reálnom čase.
   * Klient posiela `typing { channelId, text }` pri každej zmene textu (prázdny text = prestal písať).
   * Server ho prepošle ostatným členom kanála ako `typing { channelId, userId, nick, text }`.
   * Rozpísaný text sa neukladá do databázy, existuje iba počas písania.
   */
  private handleTyping(socket: Socket) {
    const userId = socket.data.userId as number
    const nick = socket.data.nickName as string
    const typingIn = new Set<number>() // kanály, v ktorých má tento socket rozpísaný text

    socket.on('typing', (payload: { channelId?: unknown; text?: unknown }) => {
      const channelId = Number(payload?.channelId)
      const text =
        typeof payload?.text === 'string' ? payload.text.slice(0, MAX_MESSAGE_LENGTH) : ''
      // písať môže iba člen kanála: socket je v miestnosti kanála práve vtedy, keď je členom
      // (pri vyhodení/revoke/odchode ho server z miestnosti hneď odstráni)
      if (!Number.isInteger(channelId) || !socket.rooms.has(channelRoom(channelId))) return

      if (text) typingIn.add(channelId)
      else typingIn.delete(channelId)
      // socket.to(...) = všetkým v miestnosti okrem odosielateľa
      socket.to(channelRoom(channelId)).emit('typing', { channelId, userId, nick, text })
    })

    // odpojenie (zatvorená karta, výpadok siete, offline) -> ostatným zmizne "píše…"
    socket.on('disconnecting', () => {
      for (const channelId of typingIn) {
        socket.to(channelRoom(channelId)).emit('typing', { channelId, userId, nick, text: '' })
      }
    })
  }

  // --- volajú controllery po úspešnej zmene v databáze ---
  // (ak socket.io nebeží, napr. v ace príkaze, všetko sa ticho preskočí)

  /** Nová správa -> všetkým členom kanála. */
  messageCreated(channelId: number, message: unknown) {
    this.io?.to(channelRoom(channelId)).emit('message:new', message)
  }

  /** Zmenil sa kanál (člen pribudol/odišiel) -> členovia si obnovia zoznam. */
  channelChanged(channelId: number) {
    this.io?.to(channelRoom(channelId)).emit('channels:changed')
  }

  /** Zmenil sa zoznam kanálov konkrétneho používateľa (pozvánka, vyhodenie, ...). */
  userChanged(userId: number) {
    this.io?.to(userRoom(userId)).emit('channels:changed')
  }

  /** Používateľ sa stal členom -> všetky jeho pripojenia začnú dostávať správy kanála (v stave offline až po návrate). */
  async addToChannel(userId: number, channelId: number) {
    if (!this.io) return
    const user = await db.from('users').where('id', userId).select('status').first()
    if (!user || user.status === 'offline') return
    this.io.in(userRoom(userId)).socketsJoin(channelRoom(channelId))
  }

  /**
   * Prípad použitia 9: zmena stavu.
   * Offline: pripojenia používateľa zostanú pripojené (dostávajú udalosti o účte a pozvánky),
   * ale opustia miestnosti všetkých kanálov, takže im neprichádzajú správy ani "píše…".
   * Online/DND: pripojenia sa vrátia do miestností kanálov; klient si zmeškané správy doťahuje sám (resync).
   */
  async statusChanged(userId: number, status: string) {
    if (!this.io) return
    if (status !== 'offline') {
      this.io.in(userRoom(userId)).socketsJoin(await this.memberRooms(userId))
      return
    }
    const left = new Set<string>()
    for (const socket of await this.io.in(userRoom(userId)).fetchSockets()) {
      for (const room of socket.rooms) {
        if (!room.startsWith('channel:')) continue
        socket.leave(room)
        left.add(room)
      }
    }
    // ak práve písal, ostatným členom zmizne jeho rozpísaný text
    for (const room of left) {
      const channelId = Number(room.slice('channel:'.length))
      this.io.to(room).emit('typing', { channelId, userId, text: '' })
    }
  }

  /** Zmenil sa stav alebo nastavenia účtu -> všetky karty používateľa ich prevezmú. */
  accountChanged(user: { id: number; status: string; notifyOnlyMentions: boolean }) {
    this.io?.to(userRoom(user.id)).emit('account:changed', {
      status: user.status,
      notifyOnlyMentions: user.notifyOnlyMentions,
    })
  }

  /** Používateľ už nie je členom (odišiel, vyhodenie, revoke) -> prestane dostávať správy kanála. */
  removeFromChannel(userId: number, channelId: number) {
    if (!this.io) return
    this.io.in(userRoom(userId)).socketsLeave(channelRoom(channelId))
    // ak práve písal, ostatným členom zmizne jeho rozpísaný text
    this.io.to(channelRoom(channelId)).emit('typing', { channelId, userId, text: '' })
  }

  /** Kanál zanikol -> členovia si obnovia zoznam a miestnosť sa vyprázdni. */
  channelDeleted(channelId: number) {
    if (!this.io) return
    this.io.to(channelRoom(channelId)).emit('channels:changed')
    this.io.in(channelRoom(channelId)).socketsLeave(channelRoom(channelId))
  }

  /** Ukončí socket.io pri vypnutí servera. */
  async close() {
    if (!this.io) return
    await this.io.close()
    this.io = null
    logger.info('WebSocket server closed')
  }
}

const ws = new Ws()
export default ws
