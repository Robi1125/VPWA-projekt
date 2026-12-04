import vine from '@vinejs/vine'

/**
 * Shared rules for email and password.
 */
const email = () => vine.string().email().maxLength(254)
const password = () => vine.string().minLength(8).maxLength(32)

/**
 * Validator to use when performing self-signup
 */
export const signupValidator = vine.create({
  firstName: vine.string().trim().minLength(1),
  lastName: vine.string().trim().minLength(1),
  // rovnaké pravidlo ako na frontende (register.vue)
  nickName: vine
    .string()
    .regex(/^[A-Za-z0-9_.-]{2,20}$/)
    .unique({ table: 'users', column: 'nick_name' }),
  email: email().unique({ table: 'users', column: 'email' }),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
})

/**
 * Validator to use before validating user credentials
 * during login
 */
export const loginValidator = vine.create({
  // prezývka alebo email
  login: vine.string().trim(),
  password: vine.string(),
})

/**
 * Validator pre /join channelName [private]
 */
export const joinChannelValidator = vine.create({
  // rovnaké pravidlo ako na frontende (stores/channel.js)
  name: vine
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_.-]{1,30}$/),
  type: vine.enum(['public', 'private'] as const).optional(),
})

/**
 * Validator pre zmenu stavu používateľa: PATCH /account/status { status }
 */
export const updateStatusValidator = vine.create({
  status: vine.enum(['online', 'dnd', 'offline'] as const),
})

/**
 * Validator pre nastavenia notifikácií: PATCH /account/settings { notifyOnlyMentions }
 */
export const updateSettingsValidator = vine.create({
  notifyOnlyMentions: vine.boolean(),
})
