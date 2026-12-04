import UserTransformer from '#transformers/user_transformer'
import { updateStatusValidator } from '#validators/user'
import ws from '#services/ws'
import db from '@adonisjs/lucid/services/db'
import type { HttpContext } from '@adonisjs/core/http'

export default class ProfileController {
  async show({ auth, serialize }: HttpContext) {
    return serialize(UserTransformer.transform(auth.getUserOrFail()))
  }

  /** PATCH /account/status { status } – zmena stavu (online / dnd / offline) */
  async updateStatus({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const { status } = await request.validateUsing(updateStatusValidator)

    user.status = status
    await user.save()

    // ostatným členom všetkých mojich kanálov sa zoznam členov obnoví (nový stav)
    // až po uložení do databázy, aby klienti nikdy nedostali stav, ktorý sa neuložil
    const rows = await db
      .from('channel_members')
      .where({ user_id: user.id, status: 'member' })
      .select('channel_id')
    for (const r of rows) ws.channelChanged(r.channel_id)
    // ostatné karty tohto používateľa
    ws.userChanged(user.id)

    return serialize(UserTransformer.transform(user))
  }
}