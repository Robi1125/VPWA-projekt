import vine from '@vinejs/vine'

// najdlhšia povolená správa (rovnaký limit je na frontende v stores/message.js)
export const MAX_MESSAGE_LENGTH = 2000

/**
 * Validator pre odoslanie správy do kanála.
 * Text sa orezáva, takže správa zložená iba z medzier je prázdna a neprejde.
 */
export const sendMessageValidator = vine.create({
  text: vine.string().trim().minLength(1).maxLength(MAX_MESSAGE_LENGTH),
})

/**
 * Validator query parametrov pri načítaní správ (stránkovanie kurzorom podľa id).
 * Query parametre prichádzajú ako text, preto sa prevádzajú na čísla.
 */
export const messageListValidator = vine.create({
  before: vine.number().withoutDecimals().positive().optional(),
  after: vine.number().withoutDecimals().min(0).optional(),
  limit: vine.number().withoutDecimals().positive().max(100).optional(),
})
