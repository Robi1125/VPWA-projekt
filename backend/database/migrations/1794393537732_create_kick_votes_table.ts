import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'kick_votes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('channel_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('channels')
        .onDelete('CASCADE')
      table
        .integer('target_user_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table
        .integer('voter_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.timestamp('created_at').notNullable()

      // každý člen môže hlasovať proti danému používateľovi v kanáli iba raz,
      // takže 3 riadky = 3 rôzni hlasujúci -> trvalý ban
      table.unique(['channel_id', 'target_user_id', 'voter_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
