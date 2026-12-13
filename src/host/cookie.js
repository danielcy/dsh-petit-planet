/** Cookie parsing/formatting for the miHoYo login state. Never logs values. */

const ALIASES = {
  ltuid: ['ltuid_v2', 'ltuid', 'account_id', 'account_id_v2'],
  ltoken: ['ltoken_v2', 'ltoken'],
  cookieToken: ['cookie_token_v2', 'cookie_token'],
  mid: ['mid', 'mid_v2'],
  stuid: ['stuid'],
}

/**
 * @param {string} raw
 * @returns {Record<string, string>}
 */
export function parseCookie(raw) {
  /** @type {Record<string, string>} */
  const jar = {}
  for (const piece of String(raw ?? '').split(';')) {
    const index = piece.indexOf('=')
    if (index <= 0) continue
    const name = piece.slice(0, index).trim()
    const value = piece.slice(index + 1).trim()
    if (name && value) jar[name] = value
  }
  return jar
}

/**
 * @param {Record<string, string>} jar
 * @param {string[]} names
 * @returns {string|undefined}
 */
export function pick(jar, names) {
  for (const name of names) {
    const value = jar[name]
    if (value) return value
  }
  return undefined
}

/**
 * The fields the record endpoints actually need, with v1/v2 aliases filled in.
 * @param {Record<string, string>} jar
 */
export function cookieFields(jar) {
  const ltuid = pick(jar, ALIASES.ltuid)
  const ltoken = pick(jar, ALIASES.ltoken)
  return {
    ltuid,
    ltoken,
    cookieToken: pick(jar, ALIASES.cookieToken),
    mid: pick(jar, ALIASES.mid),
    stuid: pick(jar, ALIASES.stuid),
  }
}

/**
 * @param {{ltuid?: string, ltoken?: string, cookieToken?: string, mid?: string}} fields
 * @returns {string}
 */
export function formatCookie(fields) {
  const parts = []
  if (fields.ltuid) {
    parts.push(`ltuid_v2=${fields.ltuid}`, `ltuid=${fields.ltuid}`, `account_id=${fields.ltuid}`)
  }
  if (fields.ltoken) parts.push(`ltoken_v2=${fields.ltoken}`, `ltoken=${fields.ltoken}`)
  if (fields.cookieToken) parts.push(`cookie_token_v2=${fields.cookieToken}`, `cookie_token=${fields.cookieToken}`)
  if (fields.mid) parts.push(`mid=${fields.mid}`)
  return parts.join('; ')
}

/**
 * A diagnostic fingerprint that cannot be replayed.
 * @param {string} cookie
 */
export function cookieFingerprint(cookie) {
  let hash = 0
  for (let i = 0; i < cookie.length; i += 1) hash = (hash * 31 + cookie.charCodeAt(i)) | 0
  return `${cookie.length}:${(hash >>> 0).toString(16)}`
}
