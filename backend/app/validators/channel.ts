import vine from '@vinejs/vine'

/**
 * Validator pre /invite, /revoke a /kick: { nickName }
 * Znak @ na začiatku je povolený (/kick @bob), odstráni sa.
 */
export const memberNickValidator = vine.create({
  nickName: vine
    .string()
    .trim()
    .regex(/^@?[A-Za-z0-9_.-]{2,20}$/)
    .transform((v) => v.replace(/^@/, '')),
})
