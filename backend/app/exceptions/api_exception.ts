import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Očakávaná chyba API (napr. 403 "nemáš oprávnenie", 404 "kanál neexistuje").
 * Odpoveď má rovnaký tvar ako validačné chyby: { errors: [{ message }] },
 * takže ju frontend (apiError v services/api.js) prečíta rovnakým spôsobom.
 */
export default class ApiException extends Exception {
  async handle(error: this, { response }: HttpContext) {
    response.status(error.status).send({ errors: [{ message: error.message }] })
  }
}
