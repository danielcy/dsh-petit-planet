/**
 * Structured, redacted logging. After the fact, the logs alone must answer
 * "did this requirement run, and where did it stop?" — without ever printing a
 * cookie or a full uid.
 *
 * Logging is OFF by default. A plugin that narrates itself in every user's
 * terminal is noise, so verbose output must be asked for:
 *
 *   PETIT_PLANET_LOG=1        explicit opt-in (wins over everything else)
 *   PETIT_PLANET_LOG=0        explicit opt-out (also silences NODE_ENV=development)
 *   NODE_ENV=development      the conventional development signal
 *   NODE_ENV=production       silent, whatever else was configured
 *
 * Anything else — no env at all, a shipped profile, the desktop app — stays
 * silent. `DSH_PETIT_PLANET_LOG` is accepted as an alias so a host-level default
 * can be set without leaking a plugin-specific name into every shell.
 */

const PREFIX = '[petit-planet]'

const VERBOSE_FLAGS = new Set(['1', 'on', 'true', 'yes', 'verbose', 'debug'])
const SILENT_FLAGS = new Set(['0', 'off', 'false', 'no', 'none', 'silent'])

function normalize(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/**
 * Pure policy: the environment in, the mode out. Kept separate from the console
 * so the rules can be tested without capturing stdio.
 *
 * @param {{ env?: Record<string, string | undefined> }} [input]
 * @returns {'verbose' | 'silent'}
 */
export function resolveLogMode({ env = {} } = {}) {
  const flag = normalize(env.PETIT_PLANET_LOG ?? env.DSH_PETIT_PLANET_LOG)
  if (SILENT_FLAGS.has(flag)) return 'silent'
  if (VERBOSE_FLAGS.has(flag)) return 'verbose'
  const nodeEnv = normalize(env.NODE_ENV)
  if (nodeEnv === 'production') return 'silent'
  if (nodeEnv === 'development') return 'verbose'
  return 'silent'
}

/** Keep the last four digits so two accounts can be told apart, no more. */
export function maskUid(uid) {
  if (uid === undefined || uid === null) return '-'
  const value = String(uid)
  return value.length <= 4 ? '*'.repeat(value.length) : `${'*'.repeat(value.length - 4)}${value.slice(-4)}`
}

let activeMode = null

/**
 * Current mode. Resolved once, lazily, so nothing has to be wired at boot.
 * @returns {'verbose' | 'silent'}
 */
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

function emit(level, event, fields) {
  if (!isLogEnabled()) return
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
  /** @returns {'verbose' | 'silent'} */
  mode: () => logMode(),
}
