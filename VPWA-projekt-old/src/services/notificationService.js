import { AppVisibility, Notify } from 'quasar'

const PREVIEW_LEN = 90

const truncate = (text, n = PREVIEW_LEN) =>
  text.length > n ? text.slice(0, n - 1).trimEnd() + '…' : text


export function isAppVisible() {
  return AppVisibility.appVisible
}

export function notificationPermission() {
  return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
}

export async function requestPermission() {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'default') return Notification.requestPermission()
  return Notification.permission
}

export function shouldNotify({ user, message }) {
  if (!user || !message) return false
  if (user.status !== 'online') return false 
  if (isAppVisible()) return false 
  if (message.system || message.authorId === user.id) return false
  const mentioned = !!message.mentions?.includes(user.id)
  if (user.notifyOnlyMentions && !mentioned) return false
  return true
}

export function notifyIfNeeded({ user, channel, message }) {
  if (!shouldNotify({ user, message })) return

  const mentioned = !!message.mentions?.includes(user.id)
  const title = `${message.authorNick}${channel ? ` • #${channel.name}` : ''}${mentioned ? ' (pre teba)' : ''}`
  const body = truncate(message.text)

  if (notificationPermission() === 'granted') {
    try {
      const n = new Notification(title, { body, tag: `irc-${message.channelId}` })
      n.onclick = () => {
        window.focus()
        n.close()
      }
      return
    } catch {
     
    }
  }
  Notify.create({ message: title, caption: body, icon: 'chat', timeout: 6000 })
}
