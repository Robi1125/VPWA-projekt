import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import ApiException from '#exceptions/api_exception'
import ws from '#services/ws'

// kanál bez novej správy dlhšie ako toto prestáva existovať
export const INACTIVE_DAYS = 30

type ChannelType = 'public' | 'private'

/**
 * Zmaže kanály neaktívne viac ako 30 dní (správy, členstvá a hlasy sa zmažú
 * kaskádovo cez FK). Názov kanála sa tak uvoľní pre "nový" kanál.
 * Volá sa pri každom čítaní a pripájaní sa ku kanálu a z príkazu `node ace channels:purge`.
 */
export async function purgeInactiveChannels(): Promise<number> {
  const limit = DateTime.now().minus({ days: INACTIVE_DAYS }).toJSDate()
  const ids: number[] = await db
    .from('channels')
    .where('last_activity_at', '<', limit)
    .delete()
    .returning('id')
    .then((rows) => rows.map((r: { id: number }) => r.id))
  // členovia zaniknutých kanálov si cez WebSocket obnovia zoznam
  for (const id of ids) ws.channelDeleted(id)
  return ids.length
}

/**
 * Kanály prihláseného používateľa: tie, v ktorých je členom, a pozvánky.
 * Pozvánky idú navrchu, potom podľa poslednej aktivity (novšie navrchu).
 * Zakázaný (banned) používateľ kanál v zozname nemá.
 */
export async function listForUser(userId: number) {
  await purgeInactiveChannels()

  const rows = await db
    .from('channel_members as cm')
    .join('channels as c', 'c.id', 'cm.channel_id')
    .where('cm.user_id', userId)
    .whereIn('cm.status', ['member', 'invited'])
    .select(
      'c.id',
      'c.name',
      'c.type',
      'c.admin_id',
      'c.last_activity_at',
      'c.created_at',
      'cm.status'
    )
    .orderByRaw(`(cm.status = 'invited') DESC, c.last_activity_at DESC`)

  // členov načítame jedným dotazom pre všetky kanály; z pozvánok ich neposielame
  const memberChannelIds = rows.filter((r) => r.status === 'member').map((r) => r.id)
  const membersByChannel = await loadMembers(memberChannelIds)

  return rows.map((r) => presentChannel(r, userId, membersByChannel.get(r.id) ?? []))
}

/** Jeden kanál z pohľadu používateľa (alebo null, ak v ňom nie je). */
export async function findForUser(userId: number, channelId: number) {
  const all = await listForUser(userId)
  return all.find((c) => c.id === channelId) ?? null
}

/**
 * /join channelName [private]
 *  - kanál neexistuje            -> vytvorí sa, používateľ je správca
 *  - verejný kanál               -> používateľ sa pridá
 *  - súkromný kanál              -> len s pozvánkou (pozvánka sa prijme)
 *  - používateľ je v kanáli zakázaný -> 403
 */
export async function join(userId: number, name: string, type: ChannelType = 'public') {
  await purgeInactiveChannels()

  try {
    return await db.transaction(async (trx) => {
      const existing = await trx
        .from('channels')
        .whereRaw('lower(name) = ?', [name.toLowerCase()])
        .first()

      if (!existing) {
        const now = new Date()
        const [created] = await trx
          .table('channels')
          .insert({ name, type, admin_id: userId, last_activity_at: now, created_at: now })
          .returning('id')
        const channelId = typeof created === 'object' ? created.id : created
        await trx
          .table('channel_members')
          .insert({ user_id: userId, channel_id: channelId, status: 'member', joined_at: now })
        return { channelId: channelId as number, created: true, already: false }
      }

      const membership = await trx
        .from('channel_members')
        .where({ channel_id: existing.id, user_id: userId })
        .first()

      if (membership?.status === 'member') {
        return { channelId: existing.id as number, created: false, already: true }
      }
      if (membership?.status === 'banned') {
        throw new ApiException(`Do kanála #${existing.name} máš zakázaný vstup`, { status: 403 })
      }
      if (membership?.status === 'invited') {
        await trx
          .from('channel_members')
          .where({ channel_id: existing.id, user_id: userId })
          .update({ status: 'member', joined_at: new Date() })
        return { channelId: existing.id as number, created: false, already: false }
      }
      if (existing.type === 'private') {
        throw new ApiException(
          `Kanál #${existing.name} je súkromný, vstup je možný iba na pozvánku`,
          { status: 403 }
        )
      }
      await trx.table('channel_members').insert({
        user_id: userId,
        channel_id: existing.id,
        status: 'member',
        joined_at: new Date(),
      })
      return { channelId: existing.id as number, created: false, already: false }
    })
  } catch (e) {
    // dvaja používatelia vytvorili kanál s rovnakým názvom naraz (porušenie unikátneho indexu)
    if ((e as { code?: string }).code === '23505') {
      throw new ApiException('Kanál s týmto názvom práve vznikol, skús to znova', { status: 409 })
    }
    throw e
  }
}

/** Prijatie pozvánky (používateľ otvoril zvýraznený kanál). */
export async function acceptInvite(userId: number, channelId: number) {
  const updated = await db
    .from('channel_members')
    .where({ channel_id: channelId, user_id: userId, status: 'invited' })
    .update({ status: 'member', joined_at: new Date() })
  if (!Number(updated)) throw new ApiException('Pozvánka neexistuje', { status: 404 })
}

/**
 * /cancel – opustenie kanála (alebo odmietnutie pozvánky).
 * Ak kanál opúšťa správca, kanál zaniká. Vracia true, ak kanál zanikol.
 * Záznam "banned" sa nemaže, aby sa vyhodený používateľ nemohol vrátiť odchodom a návratom.
 */
export async function leave(userId: number, channelId: number): Promise<boolean> {
  return db.transaction(async (trx) => {
    const membership = await trx
      .from('channel_members')
      .where({ channel_id: channelId, user_id: userId })
      .whereIn('status', ['member', 'invited'])
      .first()
    if (!membership) throw new ApiException('Kanál neexistuje', { status: 404 })

    const channel = await trx.from('channels').where('id', channelId).first()
    if (channel.admin_id === userId) {
      await trx.from('channels').where('id', channelId).delete()
      return true
    }

    await trx.from('channel_members').where({ channel_id: channelId, user_id: userId }).delete()
    // hlasy za vyhodenie tohto používateľa nemajú po odchode zmysel
    await trx.from('kick_votes').where({ channel_id: channelId, target_user_id: userId }).delete()
    return false
  })
}

/** /quit – zrušenie kanála, iba správca. */
export async function destroy(userId: number, channelId: number) {
  const channel = await db.from('channels').where('id', channelId).first()
  if (!channel) throw new ApiException('Kanál neexistuje', { status: 404 })
  if (channel.admin_id !== userId) {
    throw new ApiException('Kanál môže zrušiť iba správca', { status: 403 })
  }
  await db.from('channels').where('id', channelId).delete()
}

// --- pomocné funkcie ---

async function loadMembers(channelIds: number[]) {
  const map = new Map<number, { id: number; nickName: string; status: string }[]>()
  if (!channelIds.length) return map

  const rows = await db
    .from('channel_members as cm')
    .join('users as u', 'u.id', 'cm.user_id')
    .whereIn('cm.channel_id', channelIds)
    .where('cm.status', 'member')
    .select('cm.channel_id', 'u.id', 'u.nick_name', 'u.status')
    .orderBy('u.nick_name')

  for (const r of rows) {
    const list = map.get(r.channel_id) ?? []
    list.push({ id: r.id, nickName: r.nick_name, status: r.status })
    map.set(r.channel_id, list)
  }
  return map
}

function presentChannel(
  r: Record<string, any>,
  userId: number,
  members: { id: number; nickName: string; status: string }[]
) {
  return {
    id: r.id as number,
    name: r.name as string,
    type: r.type as ChannelType,
    adminId: r.admin_id as number,
    isAdmin: r.admin_id === userId,
    invited: r.status === 'invited',
    lastActivityAt: r.last_activity_at as Date,
    createdAt: r.created_at as Date,
    members,
  }
}
