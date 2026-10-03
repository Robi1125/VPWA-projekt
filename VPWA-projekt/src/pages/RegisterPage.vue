<template>
  <q-layout view="hHh lpR fFf">
    <q-page-container>
      <q-page class="flex flex-center bg-grey-2 q-pa-md">
        <q-card flat bordered class="auth-card">
          <q-card-section class="text-center">
            <q-icon name="person_add" size="48px" color="primary" />
            <div class="text-h5 q-mt-sm">Registrácia</div>
          </q-card-section>

          <q-form @submit="onSubmit">
            <q-card-section class="q-gutter-md q-pt-none">
              <div class="row q-col-gutter-md">
                <q-input v-model="form.firstName" class="col-12 col-sm-6" outlined label="Meno" autofocus :rules="[required]" />
                <q-input v-model="form.lastName" class="col-12 col-sm-6" outlined label="Priezvisko" :rules="[required]" />
              </div>
              <q-input
                v-model="form.nickName"
                outlined
                label="Prezývka (nickName)"
                hint="2–20 znakov: písmená, čísla, _ - ."
                :rules="[required, (v) => /^[A-Za-z0-9_.-]{2,20}$/.test(v) || 'Neplatná prezývka']"
              />
              <q-input
                v-model="form.email"
                outlined
                type="email"
                label="Email"
                autocomplete="email"
                :rules="[required, (v) => /^\S+@\S+\.\S+$/.test(v) || 'Neplatný email']"
              />
              <q-input
                v-model="form.password"
                outlined
                type="password"
                label="Heslo"
                autocomplete="new-password"
                :rules="[required, (v) => v.length >= 6 || 'Aspoň 6 znakov']"
              />
              <q-input
                v-model="form.confirm"
                outlined
                type="password"
                label="Heslo znova"
                autocomplete="new-password"
                :rules="[required, (v) => v === form.password || 'Heslá sa nezhodujú']"
              />
            </q-card-section>

            <q-card-actions class="q-px-md q-pb-md column">
              <q-btn type="submit" color="primary" label="Zaregistrovať sa" class="full-width" :loading="loading" />
              <q-btn flat no-caps class="q-mt-sm" label="Už máš účet? Prihlás sa" :to="{ name: 'login' }" />
            </q-card-actions>
          </q-form>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from '@/stores/auth'

const $q = useQuasar()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({ firstName: '', lastName: '', nickName: '', email: '', password: '', confirm: '' })
const loading = ref(false)

const required = (v) => !!v || 'Povinné pole'

async function onSubmit() {
  loading.value = true
  try {
    const { confirm, ...payload } = form // eslint-disable-line no-unused-vars
    await auth.register(payload)
    $q.notify({ type: 'positive', message: 'Registrácia úspešná' })
    router.replace({ name: 'chat' })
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
