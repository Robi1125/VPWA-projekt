<template>
  <q-layout >
    <q-page-container>
      <!--
      flex - q-page bude flex kontajner, jeho potomkovia budú flex prvky
      flex-center - jeho potomkovia budú zarovnaní na stred (horizontálne aj vertikálne)
      q-pa-md - vnútorné odsadenie (padding) zo všetkých strán, veľkosť medium (16px),
      vďaka čomu sa obsah nelepí na okraj obrazovky
      -->
      <q-page class="flex flex-center bg-grey-2 q-pa-md">
        <!-- q-card: karta na zoskupenie obsahu; flat = bez tieňa, bordered = s okrajom -->
        <q-card flat bordered class="auth-card">
          <!-- q-card-section - jedna časť karty s vnútorným odsadením; text-center - zarovná obsah na stred -->
          <q-card-section class="text-center">
            <!--
            Hlavička karty: ikona a nadpis 
            q-icon - ikona (forum), veľkosť 48 px, primárna farba
            text-h5 - veľký nadpis, q-mt-sm - malý odstup zhora
            -->
            <q-icon name="person_add" size="48px" color="primary" />
            <div class="text-h5 q-mt-sm">Registrácia</div>
          </q-card-section>
          <!--
          q-form - formulár, zoskupuje vstupné polia a tlačidlá
          @submit="onSubmit" - po odoslaní zavolá funkciu onSubmit
          Pred odoslaním automaticky skontroluje pravidlá (rules) všetkých polí
          -->
          <q-form @submit="onSubmit">
            <!-- q-card-section: druhá časť karty pre polia; q-gutter-md = medzery medzi prvkami, q-pt-none = bez horného odsadenia -->
            <q-card-section class="q-gutter-md q-pt-none">
              <!-- row + q-col-gutter-md - dvojstĺpcový riadok s medzerou 16px medzi poľami
              col-12 col-sm-6 - pod 600px pod sebou, od 600px vedľa seba (po 50 %)
              autofocus - kurzor sa po načítaní nastaví do prvého poľa
              vonkajší div - oddelí záporné okraje q-col-gutter-md od q-gutter-md rodiča (inak by Meno nemalo ľavý okraj) -->
              <div>
                <div class="row q-col-gutter-md">
                  <q-input v-model="form.firstName" class="col-12 col-sm-6" outlined label="Meno" autofocus :rules="[required]" />
                  <q-input v-model="form.lastName" class="col-12 col-sm-6" outlined label="Priezvisko" :rules="[required]" />
                </div>
              </div>
              <!-- hint - pomôcka pod poľom (2–20 znakov: písmená, čísla, _ - .)
              rules - najprv povinné pole, potom regulárny výraz ^[A-Za-z0-9_.-]{2,20}$
              (celý text musí mať 2 až 20 povolených znakov, inak 'Neplatná prezývka') -->
              <q-input
                v-model="form.nickName"
                outlined
                label="Prezývka (nickName)"
                hint="2–20 znakov: písmená, čísla, _ - ."
                :rules="[required, (v) => /^[A-Za-z0-9_.-]{2,20}$/.test(v) || 'Neplatná prezývka']"
              />
              <!-- type="email" + autocomplete="email" - e-mailová klávesnica a ponuka automatického vyplnenia
              rules - povinné pole, potom regulárny výraz ^\S+@\S+\.\S+$
              (text bez medzier v tvare niečo@niečo.niečo, inak 'Neplatný email') -->
              <q-input
                v-model="form.email"
                outlined
                type="email"
                label="Email"
                autocomplete="email"
                :rules="[required, (v) => /^\S+@\S+\.\S+$/.test(v) || 'Neplatný email']"
              />
              <!-- type="password" + autocomplete="new-password" - skryté znaky a prehliadač nevypĺňa staré heslo
              rules - povinné pole, potom kontrola dĺžky 8 až 32 znakov
              (rovnaké pravidlo ako na backende vo validators/user.ts) -->
              <q-input
                v-model="form.password"
                outlined
                type="password"
                label="Heslo"
                autocomplete="new-password"
                :rules="[required, (v) => (v.length >= 8 && v.length <= 32) || 'Heslo musí mať 8 až 32 znakov']"
              />
              <!-- type="password" + autocomplete="new-password" - skryté znaky a prehliadač nevypĺňa staré heslo
              rules - povinné pole, potom porovnanie s form.password
              (hodnoty sa musia zhodovať, inak 'Heslá sa nezhodujú') -->
              <q-input
                v-model="form.confirm"
                outlined
                type="password"
                label="Heslo znova"
                autocomplete="new-password"
                :rules="[required, (v) => v === form.password || 'Heslá sa nezhodujú']"
              />
            </q-card-section>
            <!-- column - tlačidlá pod sebou; type="submit" - odošle q-form po úspešnej validácii
            :loading - zobrazí spinner a zablokuje tlačidlo počas odosielania
            flat + no-caps + to - odkaz bez pozadia na stránku /login -->
            <q-card-actions class="q-px-md q-pb-md column">
              <q-btn type="submit" color="primary" label="Zaregistrovať sa" class="full-width" :loading="loading" />
              <q-btn flat no-caps class="q-mt-sm" label="Už máš účet? Prihlás sa" to="/login" />
            </q-card-actions>
          </q-form>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
// Importy: reaktivita z Vue, router, Quasar a auth store
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from '@/stores/auth'
// $q - Quasar nástroje (napr. notifikácie), router - navigácia, auth - store s prihlásením/registráciou
const $q = useQuasar()
const router = useRouter()
const auth = useAuthStore()
// form - reaktívny objekt, na ktorý sú cez v-model naviazané polia formulára
const form = reactive({ firstName: '', lastName: '', nickName: '', email: '', password: '', confirm: '' })
// loading - true počas odosielania (spinner na tlačidle, zablokované tlačidlo)
const loading = ref(false)
// Validačné pravidlo: pole nesmie byť prázdne, inak vráti text chyby
const required = (v) => !!v || 'Povinné pole'
// Spustí sa po odoslaní formulára, keď prejdú všetky validačné pravidlá
async function onSubmit() {
  loading.value = true
  try {
    // potvrdenie hesla posielame aj na server, ktorý ho overí znova (pole confirm -> passwordConfirmation)
    const { confirm, ...payload } = form
    // Počkáme na odpoveď servera; pri chybe sa preskočí na catch
    await auth.register({ ...payload, passwordConfirmation: confirm })
     // Úspech: zelená notifikácia a presmerovanie na chat
    // (replace - tlačidlo Späť sa nevráti na registráciu)
    $q.notify({ type: 'positive', message: 'Registrácia úspešná' })
    router.replace('/')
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
  max-width: 480px;
}
</style>
