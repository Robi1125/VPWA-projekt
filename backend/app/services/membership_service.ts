import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import ApiException from '#exceptions/api_exception'

// koľko rôznych členov musí hlasovať za vyhodenie, aby dostal používateľ trvalý ban
export const KICK_VOTES_TO_BAN = 3

type Trx = TransactionClientContract

/**
 * Spoločné overenia pre /invite, /revoke a /kick:
 * kanál existuje, používateľ, ktorý príkaz zadal, je jeho členom,
 * cieľový používateľ existuje a nie je to on sám.
 */
async function loadContext(trx: Trx, actorId: number, channelId: number, nickName: string) {
  const channel = await trx.from('channels').where('id', channelId).forUpdate().first()
  if (!channel) throw new ApiException('Kanál neexistuje', { status: 404 })

  const actor = await trx
    .from('channel_members')
    .where({ channel_id: channelId, user_id: actorId, status: 'member' })
    .first()
  if (!actor) throw new ApiException('Nie si členom tohto kanála', { status: 403 })

  // prezývka bez ohľadu na veľkosť písmen; presná zhoda má prednosť
  const target = await trx
    .from('users')
    .whereRaw('lower(nick_name) = ?', [nickName.toLowerCase()])
    .orderByRaw('(nick_name = ?) DESC', [nickName])
    .select('id', 'nick_name')
    .first()
  if (!target) throw new ApiException(`Používateľ ${nickName} neexistuje`, { status: 404 })
  if (target.id === actorId) {
    throw new ApiException('Tento príkaz nemôžeš použiť sám na seba', { status: 400 })
  }

  // členstvo cieľového používateľa: member / invited / banned / undefined (nie je v kanáli)
  const membership = await trx
    .from('channel_members')
    .where({ channel_id: channelId, user_id: target.id })
    .first()

  return {
    channel,
    isAdmin: channel.admin_id === actorId,
    target: { id: target.id as number, nickName: target.nick_name as string },
    targetStatus: membership?.status as 'member' | 'invited' | 'banned' | undefined,
  }
}

// zmaže všetky hlasy za vyhodenie daného používateľa z kanála
function clearVotes(trx: Trx, channelId: number, targetId: number) {
  return trx.from('kick_votes').where({ channel_id: channelId, target_user_id: targetId }).delete()
}

/**
 * /invite nickName
 *  - verejný kanál: pozvať môže ktorýkoľvek člen
 *  - súkromný kanál: iba správca
 *  - vyhodený (banned) používateľ: prístup mu môže obnoviť iba správca
 * Pozvaný používateľ dostane stav "invited", takže sa mu kanál zobrazí zvýraznený navrchu.
 */
export async function invite(actorId: number, channelId: number, nickName: string) {
  return db.transaction(async (trx) => {
    const { channel, isAdmin, target, targetStatus } = await loadContext(
      trx,
      actorId,
      channelId,
      nickName
    )

    if (channel.type === 'private' && !isAdmin) {
      throw new ApiException('Do súkromného kanála môže pozývať iba správca', { status: 403 })
    }
    if (targetStatus === 'member') {
      throw new ApiException(`${target.nickName} už je členom kanála`, { status: 409 })
    }
    if (targetStatus === 'invited') {
      throw new ApiException(`${target.nickName} už má pozvánku do kanála`, { status: 409 })
    }

    if (targetStatus === 'banned') {
      if (!isAdmin) {
        throw new ApiException(
          `${target.nickName} má v kanáli zakázaný vstup, prístup môže obnoviť iba správca`,
          { status: 403 }
        )
      }
      // správca obnovuje prístup: z banu sa stane pozvánka a staré hlasy sa zmažú
      await trx
        .from('channel_members')
        .where({ channel_id: channelId, user_id: target.id })
        .update({ status: 'invited', invited_by: actorId, joined_at: null })
      await clearVotes(trx, channelId, target.id)
      return { userId: target.id, nickName: target.nickName, restored: true }
    }

    await trx.table('channel_members').insert({
      user_id: target.id,
      channel_id: channelId,
      status: 'invited',
      invited_by: actorId,
    })
    return { userId: target.id, nickName: target.nickName, restored: false }
  })
}

/**
 * /revoke nickName – správca odoberie používateľa zo súkromného kanála
 * (aj nevybavenú pozvánku). Používateľ sa môže vrátiť len na novú pozvánku.
 */
export async function revoke(actorId: number, channelId: number, nickName: string) {
  return db.transaction(async (trx) => {
    const { channel, isAdmin, target, targetStatus } = await loadContext(
      trx,
      actorId,
      channelId,
      nickName
    )

    if (!isAdmin) throw new ApiException('Odoberať členov môže iba správca', { status: 403 })
    if (channel.type !== 'private') {
      throw new ApiException('/revoke funguje iba v súkromnom kanáli, vo verejnom použi /kick', {
        status: 400,
      })
    }
    if (targetStatus !== 'member' && targetStatus !== 'invited') {
      throw new ApiException(`${target.nickName} nie je členom kanála`, { status: 404 })
    }

    await trx.from('channel_members').where({ channel_id: channelId, user_id: target.id }).delete()
    await clearVotes(trx, channelId, target.id)
    return { userId: target.id, nickName: target.nickName }
  })
}

/**
 * /kick nickName
 *  - správca: okamžitý trvalý ban (v ľubovoľnom kanáli)
 *  - člen verejného kanála: hlas za vyhodenie; pri KICK_VOTES_TO_BAN hlasoch od rôznych členov ban
 *  - správcu kanála vyhodiť nemožno
 * Ban = stav "banned" v channel_members; záznam ostáva, aby sa nedalo vrátiť cez /join.
 */
export async function kick(actorId: number, channelId: number, nickName: string) {
  try {
    return await db.transaction(async (trx) => {
      const { channel, isAdmin, target, targetStatus } = await loadContext(
        trx,
        actorId,
        channelId,
        nickName
      )

      if (target.id === channel.admin_id) {
        throw new ApiException('Správcu kanála nemožno vyhodiť', { status: 403 })
      }
      if (targetStatus === 'banned') {
        throw new ApiException(`${target.nickName} už má v kanáli zakázaný vstup`, { status: 409 })
      }
      if (targetStatus !== 'member' && targetStatus !== 'invited') {
        throw new ApiException(`${target.nickName} nie je členom kanála`, { status: 404 })
      }

      const ban = async () => {
        await trx
          .from('channel_members')
          .where({ channel_id: channelId, user_id: target.id })
          .update({ status: 'banned' })
        await clearVotes(trx, channelId, target.id)
      }

      if (isAdmin) {
        await ban()
        return { userId: target.id, nickName: target.nickName, banned: true, votes: null }
      }

      if (channel.type === 'private') {
        throw new ApiException('V súkromnom kanáli môže vyhadzovať iba správca', { status: 403 })
      }

      // hlas za vyhodenie; unikátny index (channel, target, voter) zabráni dvojitému hlasovaniu
      await trx.table('kick_votes').insert({
        channel_id: channelId,
        target_user_id: target.id,
        voter_id: actorId,
        created_at: new Date(),
      })

      const [{ count }] = await trx
        .from('kick_votes')
        .where({ channel_id: channelId, target_user_id: target.id })
        .count('* as count')
      const votes = Number(count)

      if (votes >= KICK_VOTES_TO_BAN) {
        await ban()
        return { userId: target.id, nickName: target.nickName, banned: true, votes }
      }
      return { userId: target.id, nickName: target.nickName, banned: false, votes }
    })
  } catch (e) {
    // porušenie unikátneho indexu = tento člen už za vyhodenie hlasoval
    if ((e as { code?: string }).code === '23505') {
      throw new ApiException(`Za vyhodenie ${nickName} si už hlasoval`, { status: 409 })
    }
    throw e
  }
}
