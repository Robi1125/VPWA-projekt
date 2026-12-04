import type { HttpContext } from '@adonisjs/core/http'
import { messageListValidator, sendMessageValidator } from '#validators/message'
import * as messages from '#services/message_service'
import ws from '#services/ws'
import ApiException from '#exceptions/api_exception'

export default class MessagesController {
  /** GET /channels/:id/messages?before=&after=&limit= – správy kanála */
  async index({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    // Prípad použitia 9: v stave offline správy neprichádzajú – ani cez WebSocket (ws.ts), ani cez HTTP.
    // Rozhoduje stav uložený na serveri, takže pravidlo platí bez ohľadu na to, čo robí klient.
    if (user.status === 'offline') {
      throw new ApiException('V stave offline sa správy nenačítavajú', { status: 409 })
    }
    const query = await request.validateUsing(messageListValidator, { data: request.qs() })
    return messages.list(user.id, Number(params.id), query)
  }

  /** POST /channels/:id/messages { text } – odoslanie správy do kanála */
  async store({ auth, params, request }: HttpContext) {
    const user = auth.getUserOrFail()
    const { text } = await request.validateUsing(sendMessageValidator)
    const message = await messages.send(user.id, Number(params.id), text)
    // všetci členovia kanála dostanú správu hneď cez WebSocket (aj odosielateľ v iných kartách)
    ws.messageCreated(message.channelId, message)
    return { data: message }
  }
}
