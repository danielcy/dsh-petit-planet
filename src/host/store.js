/**
 * Durable binding record. The credential seam stores one opaque grant payload;
 * everything this plugin knows about the account lives here, never in profile
 * configuration and never in a log line.
 */

import { PLUGIN_ID } from './constants.js'

/** `<scope>/<id>` — the credential seam's opaque key. */
export const BINDING_KEY = `${PLUGIN_ID}/binding`

/**
 * @typedef {object} BoundAccount
 * @property {string} uid          Game role uid.
 * @property {string} [nickname]
 * @property {string} [galaxyName]
 * @property {string} [region]
 * @property {string} [regionName]
 * @property {number|string} [level]
 * @property {string} [avatarUrl]
 */

/**
 * @typedef {object} BindingRecord
 * @property {string} accountId
 * @property {string} [mid]
 * @property {string} ltoken
 * @property {string} [cookieToken]
 * @property {string} boundAt     ISO timestamp.
 * @property {BoundAccount} account
 */

/**
 * @param {unknown} payload
 * @returns {BindingRecord|null}
 */
export function normalizeBinding(payload) {
  if (!payload || typeof payload !== 'object') return null
  const value = /** @type {any} */ (payload)
  if (typeof value.ltoken !== 'string' || value.ltoken === '') return null
  if (!value.account || typeof value.account.uid !== 'string') return null
  return {
    accountId: String(value.accountId ?? ''),
    mid: value.mid ? String(value.mid) : undefined,
    ltoken: value.ltoken,
    cookieToken: value.cookieToken ? String(value.cookieToken) : undefined,
    boundAt: typeof value.boundAt === 'string' ? value.boundAt : new Date(0).toISOString(),
    account: {
      uid: String(value.account.uid),
      nickname: value.account.nickname,
      galaxyName: value.account.galaxyName,
      region: value.account.region,
      regionName: value.account.regionName,
      level: value.account.level,
      avatarUrl: value.account.avatarUrl,
    },
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @returns {Promise<BindingRecord|null>}
 */
export async function readBinding(ctx) {
  const record = await ctx.credentials.readRecord(BINDING_KEY)
  if (!record || record.kind !== 'grant') return null
  return normalizeBinding(record.payload)
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {BindingRecord} binding
 */
export async function writeBinding(ctx, binding) {
  await ctx.credentials.modifyRecord(BINDING_KEY, () => ({ kind: 'grant', payload: binding }))
}

/** @param {import('@deepseek-ai/cordis').Context} ctx */
export async function clearBinding(ctx) {
  await ctx.credentials.deleteRecord(BINDING_KEY)
}

/**
 * The public half of a binding — what the panel may display.
 * @param {BindingRecord|null} binding
 */
export function publicAccount(binding) {
  if (!binding) return null
  return { ...binding.account, boundAt: binding.boundAt }
}
