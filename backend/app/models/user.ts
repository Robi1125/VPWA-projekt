import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { type AccessToken, DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'

// prihlásiť sa dá prezývkou aj emailom; heslo je v stĺpci password_hash
const AuthFinder = withAuthFinder(hash, {
  uids: ['email', 'nickName'],
  passwordColumnName: 'passwordHash',
})

export default class User extends compose(UserSchema, AuthFinder) {
  static accessTokens = DbAccessTokensProvider.forModel(User)
  declare currentAccessToken?: AccessToken

  get fullName() {
    return `${this.firstName} ${this.lastName}`
  }
}
