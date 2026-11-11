import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('first_name').notNullable()
      table.string('last_name').notNullable()
      table.string('nick_name', 20).notNullable().unique()
      table.string('email', 254).notNullable().unique()
      table.string('password_hash').notNullable()

      // natívny PostgreSQL enum typ user_status
      table
        .enu('status', ['online', 'dnd', 'offline'], {
          useNative: true,
          enumName: 'user_status',
        })
        .notNullable()
        .defaultTo('online')
      table.boolean('notify_only_mentions').notNullable().defaultTo(false)

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    // enum typ existuje nezávisle od tabuľky, treba ho zmazať zvlášť
    this.schema.raw('DROP TYPE IF EXISTS user_status')
  }
}
