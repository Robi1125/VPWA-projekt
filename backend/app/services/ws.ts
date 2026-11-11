import { Server, type Socket } from 'socket.io'
import server from '@adonisjs/core/services/server'
import logger from '@adonisjs/core/services/logger'
import { Secret } from '@adonisjs/core/helpers'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'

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

    // pripojenie sa do miestností všetkých kanálov, v ktorých je používateľ členom
    const rows = await db
      .from('channel_members')
      .where({ user_id: userId, status: 'member' })
      .select('channel_id')
    socket.join(rows.map((r) => channelRoom(r.channel_id)))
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

  /** Používateľ sa stal členom -> všetky jeho pripojenia začnú dostávať správy kanála. */
  addToChannel(userId: number, channelId: number) {
    this.io?.in(userRoom(userId)).socketsJoin(channelRoom(channelId))
  }

  /** Používateľ už nie je členom (odišiel, vyhodenie, revoke) -> prestane dostávať správy kanála. */
  removeFromChannel(userId: number, channelId: number) {
    this.io?.in(userRoom(userId)).socketsLeave(channelRoom(channelId))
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
