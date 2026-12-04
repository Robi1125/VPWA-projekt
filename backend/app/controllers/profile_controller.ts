import UserTransformer from '#transformers/user_transformer'
import { updateSettingsValidator, updateStatusValidator } from '#validators/user'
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

    // udalosti až po uložení do databázy, aby klienti nikdy nedostali stav, ktorý sa neuložil
    // offline: pripojenia používateľa opustia miestnosti kanálov (neprichádzajú správy), online/dnd: vrátia sa do nich
    await ws.statusChanged(user.id, status)
    // ostatným členom všetkých mojich kanálov sa zoznam členov obnoví (nový stav)
    const rows = await db
      .from('channel_members')
      .where({ user_id: user.id, status: 'member' })
      .select('channel_id')
    for (const r of rows) ws.channelChanged(r.channel_id)
    // všetky moje karty (aj tie v stave offline) prevezmú nový stav
    ws.accountChanged(user)

    return serialize(UserTransformer.transform(user))
  }

  /** PATCH /account/settings { notifyOnlyMentions } – notifikácie iba pre správy adresované mne */
  async updateSettings({ auth, request, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const { notifyOnlyMentions } = await request.validateUsing(updateSettingsValidator)

    user.notifyOnlyMentions = notifyOnlyMentions
    await user.save()
    ws.accountChanged(user) // ostatné karty prevezmú nové nastavenie

    return serialize(UserTransformer.transform(user))
  }
}
