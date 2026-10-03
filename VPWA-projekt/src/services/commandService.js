import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'
import { STATUS_META } from '@/stores/user'

export const COMMANDS = [
  { name: 'join', usage: '/join channelName [private]', desc: 'pripojí sa do kanála (vytvorí ho, ak neexistuje)' },
  { name: 'invite', usage: '/invite nickName', desc: 'pozve používateľa do kanála (alebo obnoví prístup)' },
  { name: 'revoke', usage: '/revoke nickName', desc: 'správca odoberie člena z kanála' },
  { name: 'kick', usage: '/kick nickName', desc: 'vyhodí člena (3 hlasy členov = trvalý ban, správca okamžite)' },
  { name: 'quit', usage: '/quit', desc: 'správca zruší kanál' },
  { name: 'cancel', usage: '/cancel', desc: 'opustí kanál (ak ho opustí správca, kanál zaniká)' },
  { name: 'list', usage: '/list', desc: 'zobrazí zoznam členov kanála' },
  { name: 'help', usage: '/help', desc: 'zobrazí zoznam príkazov' }
]

const ok = (info = '', extra = {}) => ({ ok: true, info, ...extra })
const fail = (error) => ({ ok: false, error })

const nickArg = (args, usage) => {
  const nick = args[0]?.replace(/^@/, '')
  if (!nick) throw new Error(`Použitie: ${usage}`)
  return nick
}

const needChannel = (ctx) => {
  if (!ctx.channelId) throw new Error('Najprv vyber kanál (alebo sa pripoj: /join channelName)')
  return ctx.channelId
}

const HANDLERS = {
  async join([name, flag], ctx) {
    if (!name) throw new Error('Použitie: /join channelName [private]')
    if (flag && flag.toLowerCase() !== 'private') {
      throw new Error('Neznámy parameter. Použitie: /join channelName [private]')
    }
    const type = flag ? 'private' : 'public'
    const r = await ctx.channels.join(name, type)
    const label = `#${r.channel.name}`
    if (r.created) return ok(`Kanál ${label} vytvorený (${type === 'private' ? 'súkromný' : 'verejný'})`)
    if (r.already) return ok(`Už si členom kanála ${label}`)
    return ok(`Pripojený do kanála ${label}`)
  },

  async invite(args, ctx) {
    const channelId = needChannel(ctx)
    const nick = nickArg(args, '/invite nickName')
    const r = await ctx.channels.invite(channelId, nick)
    return ok(r.restored ? `Prístup pre ${r.nick} obnovený` : `Používateľ ${r.nick} pozvaný`)
  },

  async revoke(args, ctx) {
    const channelId = needChannel(ctx)
    const nick = nickArg(args, '/revoke nickName')
    const r = await ctx.channels.revoke(channelId, nick)
    return ok(`Používateľ ${r.nick} odobraný z kanála`)
  },

  async kick(args, ctx) {
    const channelId = needChannel(ctx)
    const nick = nickArg(args, '/kick nickName')
    const r = await ctx.channels.kick(channelId, nick)
    return ok(
      r.banned
        ? `Používateľ ${r.nick} bol natrvalo vyhodený`
        : `Hlas zaznamenaný (${r.votes}/${r.needed}) – pri ${r.needed} hlasoch dostane ${r.nick} trvalý ban`
    )
  },

  async quit(_args, ctx) {
    const channelId = needChannel(ctx)
    await ctx.channels.quit(channelId)
    return ok('Kanál bol zrušený')
  },

  async cancel(_args, ctx) {
    const channelId = needChannel(ctx)
    const ch = ctx.channels.byId(channelId)
    await ctx.channels.cancel(channelId)
    return ok(ch?.isAdmin ? 'Kanál bol zrušený (opustil ho správca)' : 'Opustil si kanál')
  },

  async list(_args, ctx) {
    const channelId = needChannel(ctx)
    await ctx.channels.fetchMembers()
    const ch = ctx.channels.byId(channelId)
    const members = ctx.channels.members
    const line = members
      .map((m) => `${m.nickName}${m.isAdmin ? ' ★' : ''} (${STATUS_META[m.status].label})`)
      .join(', ')
    ctx.messages.pushLocal(channelId, `Členovia #${ch?.name} [${members.length}]: ${line}`)
    return ok('', { action: 'members' })
  },

  async help(_args, ctx) {
    const text =
      'Príkazy:\n' + COMMANDS.map((c) => `${c.usage} – ${c.desc}`).join('\n') +
      '\n@nickName v správe zvýrazní správu danému používateľovi.'
    if (ctx.channelId) {
      ctx.messages.pushLocal(ctx.channelId, text)
      return ok()
    }
    return ok(text)
  }
}

export function parseInput(raw) {
  const text = String(raw ?? '').trim()
  if (!text.startsWith('/')) return { type: 'message', text }
  const [name = '', ...args] = text.slice(1).split(/\s+/)
  return { type: 'command', name: name.toLowerCase(), args }
}

/**
 * Spracuje vstup z príkazového riadku – správu alebo príkaz.
 * Vracia { ok, info?, error?, action? }
 */
export async function execute(raw, { channelId = null } = {}) {
  const parsed = parseInput(raw)
  const channels = useChannelStore()
  const messages = useMessageStore()

  try {
    if (parsed.type === 'message') {
      if (!channelId) return fail('Najprv sa pripoj do kanála: /join channelName')
      await messages.send(channelId, parsed.text)
      return ok()
    }
    const handler = HANDLERS[parsed.name]
    if (!handler) return fail(`Neznámy príkaz /${parsed.name}. Skús /help`)
    return await handler(parsed.args, { channelId, channels, messages })
  } catch (e) {
    return fail(e?.message || 'Nastala chyba')
  }
}
