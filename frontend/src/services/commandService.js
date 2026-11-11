import { useChannelStore } from '@/stores/channel'
import { useMessageStore } from '@/stores/message'
import { STATUS_META } from '@/stores/user'

// Zoznam všetkých príkazov (názov, spôsob použitia a popis).
// Používa ho /help a je exportovaný, aby ho vedelo použiť aj UI (napr. našepkávač).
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

// rovnaká hodnota ako KICK_VOTES_TO_BAN na backende (services/membership_service.ts)
const KICK_VOTES_TO_BAN = 3

// Pomocné funkcie na jednotný tvar odpovede:
// ok   -> { ok: true, info, ...extra }
// fail -> { ok: false, error }
const ok = (info = '', extra = {}) => ({ ok: true, info, ...extra })
const fail = (error) => ({ ok: false, error })

// Overí, že je vybraný kanál. Ak nie, vyhodí chybu
// (zachytí ju `catch` v execute a zmení na odpoveď typu fail).
const needChannel = (ctx) => {
  if (!ctx.channelId) throw new Error('Najprv vyber kanál (alebo sa pripoj: /join channelName)')
  return ctx.channelId
}

// Overí, že príkaz dostal prezývku; "@bob" aj "bob" sú v poriadku (@ sa odstráni)
const needNick = (nick, usage) => {
  if (!nick) throw new Error(`Použitie: ${usage}`)
  return nick.replace(/^@/, '')
}

// Obsluha jednotlivých príkazov: kľúč = názov príkazu.
// Každý handler dostane pole argumentov a kontext `ctx`
// ({ channelId, channels, messages }).
const HANDLERS = {
  // /join channelName [private] – pripojenie do kanála alebo jeho vytvorenie
  async join([name, flag], ctx) {
    // názov kanála je povinný
    if (!name) throw new Error('Použitie: /join channelName [private]')
    // voliteľný druhý parameter môže byť iba "private"
    if (flag && flag.toLowerCase() !== 'private') {
      throw new Error('Neznámy parameter. Použitie: /join channelName [private]')
    }
    // bez parametra je kanál verejný, s parametrom súkromný
    const type = flag ? 'private' : 'public'
    const r = await ctx.channels.join(name, type) // čaká na server
    const label = `#${r.channel.name}`
    // správa podľa výsledku: vytvorený / už člen / pripojený
    if (r.created)
      return ok(`Kanál ${label} vytvorený (${type === 'private' ? 'súkromný' : 'verejný'})`)
    if (r.already) return ok(`Už si členom kanála ${label}`)
    return ok(`Pripojený do kanála ${label}`)
  },

  // /invite nickName – pozvánka do kanála (správca tým obnoví prístup vyhodenému používateľovi)
  async invite([nick], ctx) {
    const channelId = needChannel(ctx)
    const r = await ctx.channels.invite(channelId, needNick(nick, '/invite nickName'))
    return ok(
      r.restored
        ? `Používateľ ${r.nickName} má opäť prístup do kanála (dostal pozvánku)`
        : `Pozvánka pre ${r.nickName} bola odoslaná`,
    )
  },

  // /revoke nickName – správca odoberie člena zo súkromného kanála
  async revoke([nick], ctx) {
    const channelId = needChannel(ctx)
    const r = await ctx.channels.revoke(channelId, needNick(nick, '/revoke nickName'))
    return ok(`Používateľ ${r.nickName} bol odobratý z kanála`)
  },

  // /kick nickName – hlas za vyhodenie; pri 3 hlasoch alebo od správcu trvalý ban
  async kick([nick], ctx) {
    const channelId = needChannel(ctx)
    const r = await ctx.channels.kick(channelId, needNick(nick, '/kick nickName'))
    if (r.banned) return ok(`Používateľ ${r.nickName} bol natrvalo vyhodený z kanála`)
    return ok(`Hlas za vyhodenie ${r.nickName} zaznamenaný (${r.votes}/${KICK_VOTES_TO_BAN})`)
  },

  // /quit – správca zruší kanál
  // (`_args` sa nepoužíva, ale `ctx` musí zostať druhým parametrom)
  async quit(_args, ctx) {
    const channelId = needChannel(ctx)
    await ctx.channels.quit(channelId)
    return ok('Kanál bol zrušený')
  },

  // /cancel – opustenie kanála (ak odíde správca, kanál zaniká)
  async cancel(_args, ctx) {
    const channelId = needChannel(ctx)
    // zistíme to ešte pred opustením, kým kanál existuje
    const isAdmin = ctx.channels.byId(channelId)?.isAdmin
    await ctx.channels.cancel(channelId)
    return ok(isAdmin ? 'Kanál bol zrušený (opustil ho správca)' : 'Opustil si kanál')
  },

  // /list – zobrazí členov kanála
  list(_args, ctx) {
    const channelId = needChannel(ctx)
    const ch = ctx.channels.byId(channelId)
    const members = ctx.channels.members
    // z každého člena urobíme text: "nick ★ (stav)", ★ = správca
    const line = members
      .map((m) => `${m.nickName}${m.isAdmin ? ' ★' : ''} (${STATUS_META[m.status].label})`)
      .join(', ')
    // lokálna správa: vidí ju iba používateľ, ktorý zadal príkaz
    ctx.messages.pushLocal(channelId, `Členovia #${ch?.name} [${members.length}]: ${line}`)
    // `action` je signál pre UI (napr. otvoriť panel členov)
    return ok('', { action: 'members' })
  },

  // /help – zobrazí zoznam príkazov
  help(_args, ctx) {
    // text sa skladá z poľa COMMANDS
    const text =
      'Príkazy:\n' +
      COMMANDS.map((c) => `${c.usage} – ${c.desc}`).join('\n') +
      '\n@nickName v správe zvýrazní správu danému používateľovi.'
    // ak je vybraný kanál, zobrazí sa ako lokálna správa v kanáli
    if (ctx.channelId) {
      ctx.messages.pushLocal(ctx.channelId, text)
      return ok()
    }
    // inak text vrátime v `info` a zobrazí ho UI
    return ok(text)
  },
}

// Rozloží vstup používateľa na správu alebo príkaz.
// "Ahoj"            -> { type: 'message', text: 'Ahoj' }
// "/join general"   -> { type: 'command', name: 'join', args: ['general'] }
export function parseInput(raw) {
  // zabezpečíme text a odstránime medzery na okrajoch
  const text = String(raw ?? '').trim()
  // ak nezačína znakom "/", ide o bežnú správu
  if (!text.startsWith('/')) return { type: 'message', text }
  // odrežeme "/" a rozdelíme podľa medzier;
  // prvé slovo je názov príkazu, ostatné sú argumenty
  const [name = '', ...args] = text.slice(1).split(/\s+/)
  // názov prevedieme na malé písmená (/JOIN = /join)
  return { type: 'command', name: name.toLowerCase(), args }
}

/**
 * Spracuje vstup z príkazového riadku – správu alebo príkaz.
 * Vracia { ok, info?, error?, action? }
 */
export async function execute(raw, { channelId = null } = {}) {
  const parsed = parseInput(raw)
  // store-y získavame až vo vnútri funkcie, keď je Pinia už aktívna
  const channels = useChannelStore()
  const messages = useMessageStore()

  try {
    // bežná správa: potrebujeme vybraný kanál
    if (parsed.type === 'message') {
      if (!channelId) return fail('Najprv sa pripoj do kanála: /join channelName')
      await messages.send(channelId, parsed.text) // čaká na server; chyba (napr. už nie som člen) sa zachytí nižšie
      return ok()
    }
    // nájdeme obslužnú funkciu podľa názvu príkazu
    const handler = HANDLERS[parsed.name]
    if (!handler) return fail(`Neznámy príkaz /${parsed.name}. Skús /help`)
    // spustíme handler s argumentmi a kontextom
    return await handler(parsed.args, { channelId, channels, messages }) // await: chyby z asynchrónnych handlerov zachytí catch nižšie
  } catch (e) {
    // chyby vyhodené v handleroch (throw) zmeníme na odpoveď typu fail
    return fail(e?.message || 'Nastala chyba')
  }
}
