import type { HttpContext } from '@adonisjs/core/http'
import { joinChannelValidator } from '#validators/user'
import ApiException from '#exceptions/api_exception'
import * as channels from '#services/channel_service'
import * as membership from '#services/membership_service'
import { memberNickValidator } from '#validators/channel'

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
    const channel = await channels.findForUser(user.id, result.channelId)
    return { data: { channel, created: result.created, already: result.already } }
  }

  /** POST /channels/:id/accept – prijatie pozvánky */
  async accept({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const id = Number(params.id)
    await channels.acceptInvite(user.id, id)
    const channel = await channels.findForUser(user.id, id)
    if (!channel) throw new ApiException('Kanál neexistuje', { status: 404 })
    return { data: channel }
  }

  /** POST /channels/:id/leave – /cancel; správca tým kanál ruší */
  async leave({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    const deleted = await channels.leave(user.id, Number(params.id))
    return { data: { deleted } }
  }

  /** POST /channels/:id/invite { nickName } – /invite nickName */
  async invite({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const { nickName } = await request.validateUsing(memberNickValidator)
    return { data: await membership.invite(user.id, Number(params.id), nickName) }
  }

  /** POST /channels/:id/revoke { nickName } – /revoke nickName, iba správca súkromného kanála */
  async revoke({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const { nickName } = await request.validateUsing(memberNickValidator)
    return { data: await membership.revoke(user.id, Number(params.id), nickName) }
  }

  /** POST /channels/:id/kick { nickName } – /kick nickName (hlas, alebo ban od správcu) */
  async kick({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const { nickName } = await request.validateUsing(memberNickValidator)
    return { data: await membership.kick(user.id, Number(params.id), nickName) }
  }

  /** DELETE /channels/:id – /quit, iba správca */
  async destroy({ auth, params }: HttpContext) {
    const user = auth.getUserOrFail()
    await channels.destroy(user.id, Number(params.id))
    return { data: { deleted: true } }
  }
}
