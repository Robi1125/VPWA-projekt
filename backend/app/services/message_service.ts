import db from '@adonisjs/lucid/services/db'
import ApiException from '#exceptions/api_exception'
import { purgeInactiveChannels } from '#services/channel_service'

// najviac správ vrátených naraz (ochrana pred obrovskou odpoveďou)
export const MAX_PAGE = 100
export const DEFAULT_PAGE = 50

// @zmienka: rovnaký vzor prezývky ako na frontende (NICK_PATTERN v stores/user.js);
// bodka na konci sa nepočíta, aby "@bob." na konci vety našlo používateľa bob;
// pred @ nesmie byť písmeno/číslo, takže email "bob@irc.sk" nie je zmienka
const MENTION_RE = /(?<![A-Za-z0-9_.-])@([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)/g

/** Prezývky zmienené v texte (malými písmenami, bez duplicít). */
export function extractMentions(text: string): string[] {
  return [...new Set([...text.matchAll(MENTION_RE)].map((m) => m[1].toLowerCase()))]
}

/** Správa v tvare, v akom ju dostane frontend. */
function presentMessage(r: Record<string, any>) {
  return {
    id: r.id as number,
    channelId: r.channel_id as number,
    authorId: r.author_id as number,
    authorNick: r.nick_name as string,
    text: r.content as string,
    createdAt: r.created_at as Date,
    // id používateľov, ktorým je správa adresovaná (@nickName)
    mentions: ((r.mention_ids as number[] | null) ?? []).map(Number),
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
  const { row, mentionIds } = await db.transaction(async (trx) => {
    const [inserted] = await trx
      .table('messages')
      .insert({ channel_id: channelId, author_id: userId, content, created_at: now })
      .returning(['id', 'created_at'])
    await trx.from('channels').where('id', channelId).update({ last_activity_at: now })

    // prípad použitia 6: @nickName -> správa je adresovaná danému používateľovi.
    // Uložia sa iba zmienky členov kanála (nie neexistujúcich používateľov) a nie seba samého.
    const nicks = extractMentions(content)
    let ids: number[] = []
    if (nicks.length) {
      const users = await trx
        .from('channel_members as cm')
        .join('users as u', 'u.id', 'cm.user_id')
        .where('cm.channel_id', channelId)
        .where('cm.status', 'member')
        .whereNot('u.id', userId)
        .whereIn(trx.raw('lower(u.nick_name)'), nicks)
        .select('u.id')
      ids = users.map((u) => u.id as number)
      if (ids.length) {
        await trx
          .table('message_mentions')
          .insert(ids.map((id) => ({ message_id: inserted.id, user_id: id })))
      }
    }
    return { row: inserted, mentionIds: ids }
  })

  const author = await db.from('users').where('id', userId).select('nick_name').first()
  return presentMessage({
    id: row.id,
    channel_id: channelId,
    author_id: userId,
    nick_name: author.nick_name,
    content,
    created_at: row.created_at,
    mention_ids: mentionIds,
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
    // zmienky každej správy ako pole id (PostgreSQL array_agg), aby stačil jeden dotaz
    .select(
      db.raw(
        '(select array_agg(mm.user_id) from message_mentions mm where mm.message_id = m.id) as mention_ids'
      )
    )

  let rows: Record<string, any>[]
  if (opts.after !== undefined) {
    // novšie správy (doťahovanie po výpadku/offline): najviac MAX_PAGE naraz, o jednu viac,
    // aby klient vedel, že má pokračovať ďalšou stránkou (hasMore)
    rows = await query
      .where('m.id', '>', opts.after)
      .orderBy('m.id', 'asc')
      .limit(MAX_PAGE + 1)
    return { data: rows.slice(0, MAX_PAGE).map(presentMessage), hasMore: rows.length > MAX_PAGE }
  }

  if (opts.before !== undefined) query.where('m.id', '<', opts.before)
  // berieme o jednu viac, aby sme zistili, či existujú ešte staršie správy
  rows = await query.orderBy('m.id', 'desc').limit(limit + 1)
  const hasMore = rows.length > limit
  return { data: rows.slice(0, limit).reverse().map(presentMessage), hasMore }
}
