import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'channels'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('name', 30).notNullable().unique()
      table
        .enu('type', ['public', 'private'], {
          useNative: true,
          enumName: 'channel_type',
        })
        .notNullable()
        .defaultTo('public')

      // správca = používateľ, ktorý kanál vytvoril
      table
        .integer('admin_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')

      // podľa tohto stĺpca sa mažú kanály neaktívne viac ako 30 dní
      table.timestamp('last_activity_at').notNullable().index()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS channel_type')
  }
}
