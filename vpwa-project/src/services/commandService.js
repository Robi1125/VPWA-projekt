import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'
import { STATUS_META } from '@/stores/user'

export const COMMANDS = [
  {
    name: 'join',
    usage: '/join channelName [private]',
    desc: 'pripojí sa do kanála (vytvorí ho, ak neexistuje)',
  },
  {
    name: 'invite',
    usage: '/invite nickName',
    desc: 'pozve používateľa do kanála (alebo obnoví prístup)',
  },
  { name: 'revoke', usage: '/revoke nickName', desc: 'správca odoberie člena z kanála' },
  {
    name: 'kick',
    usage: '/kick nickName',
    desc: 'vyhodí člena (3 hlasy členov = trvalý ban, správca okamžite)',
  },
  { name: 'quit', usage: '/quit', desc: 'správca zruší kanál' },
  { name: 'cancel', usage: '/cancel', desc: 'opustí kanál (ak ho opustí správca, kanál zaniká)' },
  { name: 'list', usage: '/list', desc: 'zobrazí zoznam členov kanála' },
  { name: 'help', usage: '/help', desc: 'zobrazí zoznam príkazov' },
]

// príkazy, ktoré v 1. fáze ešte nie sú implementované
const PHASE_2 = ['invite', 'revoke', 'kick']

const ok = (info = '', extra = {}) => ({ ok: true, info, ...extra })
const fail = (error) => ({ ok: false, error })

const needChannel = (ctx) => {
  if (!ctx.channelId) throw new Error('Najprv vyber kanál (alebo sa pripoj: /join channelName)')
  return ctx.channelId
}

const HANDLERS = {
  join([name, flag], ctx) {
    if (!name) throw new Error('Použitie: /join channelName [private]')
    if (flag && flag.toLowerCase() !== 'private') {
      throw new Error('Neznámy parameter. Použitie: /join channelName [private]')
    }
    const type = flag ? 'private' : 'public'
    const r = ctx.channels.join(name, type)
    const label = `#${r.channel.name}`
    if (r.created)
      return ok(`Kanál ${label} vytvorený (${type === 'private' ? 'súkromný' : 'verejný'})`)
    if (r.already) return ok(`Už si členom kanála ${label}`)
    return ok(`Pripojený do kanála ${label}`)
  },

  quit(_args, ctx) {
    const channelId = needChannel(ctx)
    ctx.channels.quit(channelId)
    return ok('Kanál bol zrušený')
  },

  cancel(_args, ctx) {
    const channelId = needChannel(ctx)
    const isAdmin = ctx.channels.byId(channelId)?.isAdmin
    ctx.channels.cancel(channelId)
    return ok(isAdmin ? 'Kanál bol zrušený (opustil ho správca)' : 'Opustil si kanál')
  },

  list(_args, ctx) {
    const channelId = needChannel(ctx)
    const ch = ctx.channels.byId(channelId)
    const members = ctx.channels.members
    const line = members
      .map((m) => `${m.nickName}${m.isAdmin ? ' ★' : ''} (${STATUS_META[m.status].label})`)
      .join(', ')
    ctx.messages.pushLocal(channelId, `Členovia #${ch?.name} [${members.length}]: ${line}`)
    return ok('', { action: 'members' })
  },

  help(_args, ctx) {
    const text =
      'Príkazy:\n' +
      COMMANDS.map((c) => `${c.usage} – ${c.desc}`).join('\n') +
      '\n@nickName v správe zvýrazní správu danému používateľovi.'
    if (ctx.channelId) {
      ctx.messages.pushLocal(ctx.channelId, text)
      return ok()
    }
    return ok(text)
  },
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
export function execute(raw, { channelId = null } = {}) {
  const parsed = parseInput(raw)
  const channels = useChannelStore()
  const messages = useMessageStore()

  try {
    if (parsed.type === 'message') {
      if (!channelId) return fail('Najprv sa pripoj do kanála: /join channelName')
      messages.send(channelId, parsed.text)
      return ok()
    }
    if (PHASE_2.includes(parsed.name)) return fail(`Príkaz /${parsed.name} bude dostupný v 2. fáze`)
    const handler = HANDLERS[parsed.name]
    if (!handler) return fail(`Neznámy príkaz /${parsed.name}. Skús /help`)
    return handler(parsed.args, { channelId, channels, messages })
  } catch (e) {
    return fail(e?.message || 'Nastala chyba')
  }
}
