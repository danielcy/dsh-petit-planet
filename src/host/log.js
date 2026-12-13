/**
 * Structured, redacted logging. The whole point: after the fact, the logs alone
 * must answer "did this requirement run, and where did it stop?" — without ever
 * printing a cookie or a full uid.
 */

const PREFIX = '[petit-planet]'

/** Keep the last four digits so two accounts can be told apart, no more. */
export function maskUid(uid) {
  if (uid === undefined || uid === null) return '-'
  const value = String(uid)
  return value.length <= 4 ? '*'.repeat(value.length) : `${'*'.repeat(value.length - 4)}${value.slice(-4)}`
}

function emit(level, event, fields) {
  const parts = [`${PREFIX} ${level}`, `event=${event}`]
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (value === undefined) continue
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
    parts.push(`${key}=${text.replace(/\s+/g, ' ')}`)
  }
  const line = parts.join(' ')
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

export const log = {
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  info: (event, fields) => emit('info', event, fields),
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  warn: (event, fields) => emit('warn', event, fields),
  /** @param {string} event @param {Record<string, unknown>} [fields] */
  error: (event, fields) => emit('error', event, fields),
}
