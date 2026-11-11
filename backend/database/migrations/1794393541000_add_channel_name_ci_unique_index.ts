import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected indexName = 'channels_name_lower_unique'

  async up() {
    // channelName je unikátny bez ohľadu na veľkosť písmen ("General" a "general" je ten istý kanál);
    // pôvodný UNIQUE na stĺpci name rozlišuje veľké a malé písmená
    this.schema.raw(`CREATE UNIQUE INDEX ${this.indexName} ON channels (lower(name))`)
  }

  async down() {
    this.schema.raw(`DROP INDEX IF EXISTS ${this.indexName}`)
  }
}
