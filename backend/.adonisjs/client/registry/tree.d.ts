/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  auth: {
    newAccount: {
      store: typeof routes['auth.new_account.store']
    }
    accessTokens: {
      store: typeof routes['auth.access_tokens.store']
    }
  }
  profile: {
    profile: {
      show: typeof routes['profile.profile.show']
      updateStatus: typeof routes['profile.profile.update_status']
      updateSettings: typeof routes['profile.profile.update_settings']
    }
    accessTokens: {
      destroy: typeof routes['profile.access_tokens.destroy']
    }
  }
  channels: {
    channels: {
      index: typeof routes['channels.channels.index']
      join: typeof routes['channels.channels.join']
      accept: typeof routes['channels.channels.accept']
      leave: typeof routes['channels.channels.leave']
      invite: typeof routes['channels.channels.invite']
      revoke: typeof routes['channels.channels.revoke']
      kick: typeof routes['channels.channels.kick']
      destroy: typeof routes['channels.channels.destroy']
    }
    messages: {
      index: typeof routes['channels.messages.index']
      store: typeof routes['channels.messages.store']
    }
  }
}
