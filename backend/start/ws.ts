/*
|--------------------------------------------------------------------------
| WebSocket server
|--------------------------------------------------------------------------
|
| Spúšťa sa iba pri behu HTTP servera (environment 'web' v adonisrc.ts).
| Hook `ready` sa zavolá, až keď už existuje Node.js HTTP server,
| ku ktorému sa socket.io pripojí.
|
*/

import app from '@adonisjs/core/services/app'
import ws from '#services/ws'

app.ready(() => ws.boot())
app.terminating(() => ws.close())
