import db from '@adonisjs/lucid/services/db'
import ApiException from '#exceptions/api_exception'
import { purgeInactiveChannels } from '#services/channel_service'

// najviac správ vrátených naraz (ochrana pred obrovskou odpoveďou)
export const MAX_PAGE = 100
export const DEFAULT_PAGE = 50

/** Správa v tvare, v akom ju dostane frontend. */
function presentMessage(r: Record<string, any>) {
  return {
    id: r.id as number,
    channelId: r.channel_id as number,
    authorId: r.author_id as number,
    authorNick: r.nick_name as string,
    text: r.content as string,
    createdAt: r.created_at as Date,
  }
}

/**
 * Overí, že používateľ je v kanáli riadnym členom (status = member).
 * Pozvánka ani ban nestačia, takže do kanála nemožno písať ani čítať z neho bez členstva.
 */
async function assertMember(userId: number, channelId: number) {
  const membership = await db
    .from('channel_members')
    .where({ channel_id: channelId, user_id: userId, status: 'member' })
    .first()
  if (!membership) throw new ApiException('Nie si členom tohto kanála', { status: 403 })
}

/**
 * Odoslanie správy do kanála (prípad použitia 3).
 * Správa sa uloží a zároveň sa kanálu obnoví last_activity_at, vďaka čomu
 * kanál neprestane existovať po 30 dňoch a v zozname sa posunie navrch.
 */
export async function send(userId: number, channelId: number, content: string) {
  // neaktívny kanál (30 dní) sa najprv zmaže, aby sa doňho nedalo písať
  await purgeInactiveChannels()
  await assertMember(userId, channelId)

  const now = new Date()
  const row = await db.transaction(async (trx) => {
    const [inserted] = await trx
      .table('messages')
      .insert({ channel_id: channelId, author_id: userId, content, created_at: now })
      .returning(['id', 'created_at'])
    await trx.from('channels').where('id', channelId).update({ last_activity_at: now })
    return inserted
  })

  const author = await db.from('users').where('id', userId).select('nick_name').first()
  return presentMessage({
    id: row.id,
    channel_id: channelId,
    author_id: userId,
    nick_name: author.nick_name,
    content,
    created_at: row.created_at,
  })
}

/**
 * Správy kanála, vždy od najstaršej po najnovšiu.
 *  - bez parametrov: posledných `limit` správ (prvé otvorenie kanála)
 *  - after=<id>:     všetky novšie správy (doťahovanie nových správ)
 *  - before=<id>:    `limit` správ pred daným id (podklad pre infinite scroll)
 * `hasMore` hovorí, či existujú ešte staršie správy.
 */
export async function list(
  userId: number,
  channelId: number,
  opts: { before?: number; after?: number; limit?: number } = {}
) {
  await assertMember(userId, channelId)

  const limit = Math.min(Math.max(opts.limit ?? DEFAULT_PAGE, 1), MAX_PAGE)

  const query = db
    .from('messages as m')
    .join('users as u', 'u.id', 'm.author_id')
    .where('m.channel_id', channelId)
    .select('m.id', 'm.channel_id', 'm.author_id', 'u.nick_name', 'm.content', 'm.created_at')

  let rows: Record<string, any>[]
  if (opts.after !== undefined) {
    rows = await query.where('m.id', '>', opts.after).orderBy('m.id', 'asc').limit(MAX_PAGE)
    return { data: rows.map(presentMessage), hasMore: false }
  }

  if (opts.before !== undefined) query.where('m.id', '<', opts.before)
  // berieme o jednu viac, aby sme zistili, či existujú ešte staršie správy
  rows = await query.orderBy('m.id', 'desc').limit(limit + 1)
  const hasMore = rows.length > limit
  return { data: rows.slice(0, limit).reverse().map(presentMessage), hasMore }
}
