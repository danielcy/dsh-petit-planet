/**
 * Structured, redacted logging for the workshop host plugin.
 *
 * Logging is OFF by default and mirrors the `dsh-petit-planet` host switch:
 *
 *   PETIT_WORKSHOP_LOG=1        explicit opt-in (wins over everything else)
 *   PETIT_WORKSHOP_LOG=0        explicit opt-out (also silences NODE_ENV=development)
 *   DSH_PETIT_WORKSHOP_LOG      accepted alias
 *   NODE_ENV=development        the conventional development signal
 *   NODE_ENV=production         silent, whatever else was configured
 *
 * Never pass page tokens, map document contents, credentials, or full script
 * source into the fields: callers log lengths and identifiers only.
 */

const PREFIX = '[petit-workshop]'

const VERBOSE_FLAGS = new Set(['1', 'on', 'true', 'yes', 'verbose', 'debug'])
const SILENT_FLAGS = new Set(['0', 'off', 'false', 'no', 'none', 'silent'])

function normalize(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/**
 * Pure policy: the environment in, the mode out.
 * @param {{ env?: Record<string, string | undefined> }} [input]
 * @returns {'verbose' | 'silent'}
 */
export function resolveLogMode({ env = {} } = {}) {
  const flag = normalize(env.PETIT_WORKSHOP_LOG ?? env.DSH_PETIT_WORKSHOP_LOG)
  if (SILENT_FLAGS.has(flag)) return 'silent'
  if (VERBOSE_FLAGS.has(flag)) return 'verbose'
  const nodeEnv = normalize(env.NODE_ENV)
  if (nodeEnv === 'production') return 'silent'
  if (nodeEnv === 'development') return 'verbose'
  return 'silent'
}

let activeMode = null

/** @returns {'verbose' | 'silent'} */
export function logMode() {
  if (activeMode === null) activeMode = resolveLogMode({ env: process.env })
  return activeMode
}

/**
 * Override the mode at runtime. `null` drops the override and re-resolves.
 * @param {'verbose' | 'silent' | null} mode
 * @returns {'verbose' | 'silent'}
 */
export function configureLogMode(mode) {
  activeMode = mode === 'verbose' || mode === 'silent' ? mode : null
  return logMode()
}

/** @returns {boolean} */
export function isLogEnabled() {
  return logMode() === 'verbose'
}

const SENSITIVE_KEYS = new Set([
  'token',
  'tokens',
  'secret',
  'password',
  'passwd',
  'authorization',
  'cookie',
  'credential',
  'credentials',
  'code',
  'script',
  'sourceCode',
  'url',
  'document',
  'map',
])

function sanitizeText(text) {
  return text.replace(
    /\b(token|secret|password|authorization|cookie)=([^\s&]+)/gi,
    (_match, key) => `${key}=[redacted]`,
  )
}

function sanitizeValue(key, value) {
  if (SENSITIVE_KEYS.has(key)) return '[redacted]'
  if (value === undefined) return value
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (key === 'path' || key === 'pathname') text = text.split(/[?#]/, 1)[0]
  return sanitizeText(text)
}

function emit(level, event, fields) {
  if (!isLogEnabled()) return
  const parts = [PREFIX, `event=${event}`]
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (value === undefined) continue
    const text = sanitizeValue(key, value)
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
  /** @returns {'verbose' | 'silent'} */
  mode: () => logMode(),
}
