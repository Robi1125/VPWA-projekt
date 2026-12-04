/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

router.get('/', () => {
  return { hello: 'world' }
})

router
  .group(() => {
    router
      .group(() => {
        router.post('signup', [controllers.NewAccount, 'store'])
        router.post('login', [controllers.AccessTokens, 'store'])
      })
      .prefix('auth')
      .as('auth')

    router
      .group(() => {
        router.get('profile', [controllers.Profile, 'show'])
        router.patch('status', [controllers.Profile, 'updateStatus'])
        router.patch('settings', [controllers.Profile, 'updateSettings'])
        router.post('logout', [controllers.AccessTokens, 'destroy'])
      })
      .prefix('account')
      .as('profile')
      .use(middleware.auth())
  })
  .prefix('/api/v1')

router
  .group(() => {
    router.get('/', [controllers.Channels, 'index'])
    router.post('join', [controllers.Channels, 'join'])
    router
      .post(':id/accept', [controllers.Channels, 'accept'])
      .where('id', router.matchers.number())
    router.post(':id/leave', [controllers.Channels, 'leave']).where('id', router.matchers.number())
    router
      .post(':id/invite', [controllers.Channels, 'invite'])
      .where('id', router.matchers.number())
    router
      .post(':id/revoke', [controllers.Channels, 'revoke'])
      .where('id', router.matchers.number())
    router.post(':id/kick', [controllers.Channels, 'kick']).where('id', router.matchers.number())
    router.delete(':id', [controllers.Channels, 'destroy']).where('id', router.matchers.number())
    router
      .get(':id/messages', [controllers.Messages, 'index'])
      .where('id', router.matchers.number())
    router
      .post(':id/messages', [controllers.Messages, 'store'])
      .where('id', router.matchers.number())
  })
  .prefix('/api/v1/channels')
  .as('channels')
  .use(middleware.auth())
