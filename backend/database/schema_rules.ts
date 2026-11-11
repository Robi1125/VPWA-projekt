import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

// Úpravy pre automaticky generovaný database/schema.ts (node ace migration:run)
export default {
  columns: {
    // hash hesla sa nikdy neposiela v JSON odpovedi
    password_hash: {
      tsType: 'string',
      decorators: [{ name: '@column', args: { serializeAs: null } }],
    },
  },
  tables: {
    // PostgreSQL enumy -> presné TypeScript typy namiesto string
    users: {
      columns: {
        status: { tsType: "'online' | 'dnd' | 'offline'", decorators: [{ name: '@column' }] },
      },
    },
    channels: {
      columns: {
        type: { tsType: "'public' | 'private'", decorators: [{ name: '@column' }] },
      },
    },
    channel_members: {
      columns: {
        status: { tsType: "'member' | 'invited' | 'banned'", decorators: [{ name: '@column' }] },
      },
    },
  },
} satisfies SchemaRules
