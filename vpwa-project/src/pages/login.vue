<template>
  <q-layout>
    <q-page-container>
      <!--
    flex - q-page bude flex kontajner, jeho potomkovia budú flex prvky
    flex-center - jeho potomkovia budú zarovnaní na stred (horizontálne aj vertikálne)
      -->
      <q-page class="flex flex-center bg-grey-2 q-pa-md"> 
        <!-- q-card: karta na zoskupenie obsahu; flat = bez tieňa, bordered = s okrajom -->
        <q-card flat bordered class="auth-card">
          <!-- q-card-section - jedna časť karty s vnútorným odsadením; text-center - zarovná obsah na stred -->
          <q-card-section class="text-center">
            <!--
            Hlavička karty: ikona, nadpis a podnadpis
            q-icon - ikona (forum), veľkosť 48 px, primárna farba
            text-h5 - veľký nadpis, q-mt-sm - malý odstup zhora
            text-caption - malý text, text-grey-7 - tmavšia sivá
            -->
            <q-icon name="forum" size="48px" color="primary" />
            <div class="text-h5 q-mt-sm">IRC Chat</div>
            <div class="text-caption text-grey-7">Prihlás sa do svojho účtu</div>
            <div class="text-caption text-grey-6">Demo účet: demo / demo123</div>
          </q-card-section>
          <!--
          q-form - formulár, zoskupuje vstupné polia a tlačidlá
          @submit="onSubmit" - po odoslaní zavolá funkciu onSubmit
          Pred odoslaním automaticky skontroluje pravidlá (rules) všetkých polí
          -->
          <q-form @submit="onSubmit">
            <!-- q-card-section: druhá časť karty pre polia; q-gutter-md = medzery medzi prvkami, q-pt-none = bez horného odsadenia -->
            <q-card-section class="q-gutter-md q-pt-none">
              <!--
              q-input - vstupné pole pre prezývku alebo email
              v-model - obojsmerné prepojenie s form.login
              outlined - pole s celým okrajom, label - popisok poľa
              autofocus - kurzor sa nastaví pri načítaní, autocomplete - nápoveda pre prehliadač
              autocomplete - ulozene data v browseri
              :rules - zoznam overovacích funkcií (required)
              -->
              <q-input
                v-model="form.login"
                outlined
                label="Prezývka alebo email"
                autofocus
                autocomplete="username"
                :rules="[required]"
              />
              <!-- :type - ak je showPwd true, heslo je viditeľné ('text'), inak skryté ('password') -->
              <q-input
                v-model="form.password"
                outlined
                label="Heslo"
                :type="showPwd ? 'text' : 'password'"
                autocomplete="current-password"
                :rules="[required]"
              >
              <!--
              #append - slot na pravom konci poľa
              q-icon - ikona oka, mení sa podľa showPwd (visibility / visibility_off)
              cursor-pointer - kurzor v tvare ruky
              @click - po kliknutí prepne showPwd medzi true a false
              -->
                <template #append>
                  <q-icon
                    :name="showPwd ? 'visibility_off' : 'visibility'"
                    class="cursor-pointer"
                    @click="showPwd = !showPwd"
                  />
                </template>
              </q-input>
            </q-card-section>
            <!-- q-card-actions - kontajner na tlačidlá; q-px-md/q-pb-md = odsadenie, column = prvky pod sebou -->
            <q-card-actions class="q-px-md q-pb-md column">
              <!-- q-btn: tlačidlo na prihlásenie; type="submit" odošle formulár, full-width = celá šírka, :loading = zobrazí načítanie -->
              <q-btn type="submit" color="primary" label="Prihlásiť sa" class="full-width" :loading="loading" />
              <!-- q-btn: odkaz na registráciu; flat = bez pozadia, no-caps = bez veľkých písmen, to = presmeruje na stránku /register -->
              <q-btn flat no-caps class="q-mt-sm" label="Nemáš účet? Zaregistruj sa" to="/register" />
            </q-card-actions>
          </q-form>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { reactive, ref } from 'vue' // reaktívne premenné
import { useRoute, useRouter } from 'vue-router'  // route = aktuálna stránka, router = navigácia
import { useQuasar } from 'quasar' // nástroje Quasaru (napr. notifikácie)
import { useAuthStore } from '@/stores/auth' // store s prihlasovacou logikou

const $q = useQuasar() // na zobrazenie notifikácií
const route = useRoute() // čítanie údajov o aktuálnej stránke (napr. ?redirect=...)
const router = useRouter() // presmerovanie na inú stránku
const auth = useAuthStore() // prístup k funkcii auth.login

const form = reactive({ login: '', password: '' }) // hodnoty polí (v-model)
const showPwd = ref(false)   // false = heslo skryté, true = viditeľné
const loading = ref(false)  // true = tlačidlo sa točí a je deaktivované

// vráti true, ak pole nie je prázdne, inak chybovú správu
const required = (v) => !!v || 'Povinné pole' 

// --- Odoslanie formulára (volá sa z @submit na q-form, až keď prejdú pravidlá) ---
async function onSubmit() {
  loading.value = true
  try {
    await auth.login({ login: form.login, password: form.password })
    router.replace(route.query.redirect || '/')
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.auth-card {
  width: 100%;
  max-width: 400px;
}
</style>
