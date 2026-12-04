import type { HttpContext } from '@adonisjs/core/http'
import { joinChannelValidator } from '#validators/user'
import ApiException from '#exceptions/api_exception'
import * as channels from '#services/channel_service'
import * as membership from '#services/membership_service'
import ws from '#services/ws'
import { memberNickValidator } from '#validators/channel'

// Udalosti cez WebSocket sa posielajú až po úspešnej zmene v databáze (po transakcii),
// aby klienti nikdy nedostali informáciu o zmene, ktorá sa nakoniec neuložila.

export default class ChannelsController {
  /** GET /channels – kanály, v ktorých som členom, a pozvánky */
  async index({ auth }: HttpContext) {
    const user = auth.getUserOrFail()
    return { data: await channels.listForUser(user.id) }
  }

  /** POST /channels/join { name, type? } – /join channelName [private] */
  async join({ auth, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const { name, type } = await request.validateUsing(joinChannelValidator)

    const result = await channels.join(user.id, name, type)
    if (!result.already) {
      // nový člen: jeho pripojenia začnú dostávať správy kanála, ostatní uvidia nového člena
      await ws.addToChannel(user.id, result.channelId)
      ws.channelChanged(result.channelId)
    }
    const channel = await channels.findForUser(user.id, result.channelId)
    return { data: { channel, created: result.created, already: result.already } }
  }

  /** POST /channels/:id/accept – prijatie pozvánky */
  async accept({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const id = Number(params.id)
    await channels.acceptInvite(user.id, id)
    await ws.addToChannel(user.id, id)
    ws.channelChanged(id)
    const channel = await channels.findForUser(user.id, id)
    if (!channel) throw new ApiException('Kanál neexistuje', { status: 404 })
    return { data: channel }
  }

  /** POST /channels/:id/leave – /cancel; správca tým kanál ruší */
  async leave({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const id = Number(params.id)
    const deleted = await channels.leave(user.id, id)
    if (deleted) {
      ws.channelDeleted(id)
    } else {
      ws.removeFromChannel(user.id, id)
      ws.channelChanged(id) // zostávajúci členovia
      ws.userChanged(user.id) // ostatné karty toho, kto odišiel
    }
    return { data: { deleted } }
  }

  /** POST /channels/:id/invite { nickName } – /invite nickName */
  async invite({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const { nickName } = await request.validateUsing(memberNickValidator)
    const result = await membership.invite(user.id, Number(params.id), nickName)
    ws.userChanged(result.userId) // pozvanému sa hneď zobrazí zvýraznený kanál
    return { data: result }
  }

  /** POST /channels/:id/revoke { nickName } – /revoke nickName, iba správca súkromného kanála */
  async revoke({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const id = Number(params.id)
    const { nickName } = await request.validateUsing(memberNickValidator)
    const result = await membership.revoke(user.id, id, nickName)
    ws.removeFromChannel(result.userId, id) // odobratý už nedostane žiadnu správu kanála
    ws.userChanged(result.userId)
    ws.channelChanged(id)
    return { data: result }
  }

  /** POST /channels/:id/kick { nickName } – /kick nickName (hlas, alebo ban od správcu) */
  async kick({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const id = Number(params.id)
    const { nickName } = await request.validateUsing(memberNickValidator)
    const result = await membership.kick(user.id, id, nickName)
    if (result.banned) {
      // samotný hlas nič nemení; až ban vyhodí používateľa z kanála
      ws.removeFromChannel(result.userId, id)
      ws.userChanged(result.userId)
      ws.channelChanged(id)
    }
    return { data: result }
  }

  /** DELETE /channels/:id – /quit, iba správca */
  async destroy({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const id = Number(params.id)
    await channels.destroy(user.id, id)
    ws.channelDeleted(id)
    return { data: { deleted: true } }
  }
}
