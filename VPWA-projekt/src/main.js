import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { Quasar, Notify, Dialog, AppVisibility } from 'quasar'
import '@quasar/extras/material-icons/material-icons.css'
import 'quasar/dist/quasar.css'

import App from './App.vue'
import router from './router'

createApp(App)
  .use(createPinia())
  .use(Quasar, { plugins: { Notify, Dialog, AppVisibility } })
  .use(router)
  .mount('#app')