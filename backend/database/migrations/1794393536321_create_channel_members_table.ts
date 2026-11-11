import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'channel_members'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table
        .integer('user_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table
        .integer('channel_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('channels')
        .onDelete('CASCADE')

      // member = člen, invited = čakajúca pozvánka, banned = trvalý ban
      table
        .enu('status', ['member', 'invited', 'banned'], {
          useNative: true,
          enumName: 'member_status',
        })
        .notNullable()
        .defaultTo('member')

      // kto poslal pozvánku; po zmazaní jeho účtu ostane pozvánka platná
      table
        .integer('invited_by')
        .nullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')

      table.timestamp('joined_at').nullable()
      // počítanie neprečítaných správ
      table.timestamp('last_read_at').nullable()

      // jeden používateľ je v kanáli najviac raz
      table.primary(['user_id', 'channel_id'])
      // primárny kľúč začína user_id, pre zoznam členov kanála treba index aj na channel_id
      table.index(['channel_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS member_status')
  }
}
