import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { INACTIVE_DAYS, purgeInactiveChannels } from '#services/channel_service'

export default class PurgeInactiveChannels extends BaseCommand {
  static commandName = 'channels:purge'
  static description = `Zmaže kanály bez novej správy dlhšie ako ${INACTIVE_DAYS} dní`
  static options: CommandOptions = { startApp: true }

  async run() {
    const deleted = await purgeInactiveChannels()
    this.logger.success(`Zmazané kanály: ${deleted}`)
  }
}
