/**
 * Client-side structured logging — silent unless a developer asks for it.
 *
 * The browser console is the least private place a plugin can talk: anyone
 * opening DevTools sees it, and a shipped profile has no business printing
 * mount/rollback chatter. So the default is silence, with three explicit ways
 * to turn it on:
 *
 *   localStorage['petit-planet:log'] = '1'   per-browser switch, survives reload
 *   globalThis.__PETIT_PLANET_LOG__ = true   for a scripted/one-off session
 *   NODE_ENV=development at build time       a development client bundle
 *
 * An explicit `false` / `'0'` wins over the build mode, so a developer build
 * can still be quieted without rebuilding.
 */

export type ClientLogLevel = 'info' | 'warn' | 'error'
export type ClientLogValue = string | number | boolean | null | undefined

const PREFIX = '[petit-planet]'
const DEBUG_GLOBAL = '__PETIT_PLANET_LOG__'
const DEBUG_STORAGE_KEY = 'petit-planet:log'
const ON = /^(?:1|on|true|yes|verbose|debug)$/i
const OFF = /^(?:0|off|false|no|none|silent)$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function formatValue(value: ClientLogValue): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'string') {
    const clean = value.replace(/[\r\n]+/g, ' ').trim()
    return /[\s"]/.test(clean) ? JSON.stringify(clean) : clean
  }
  return String(value)
}

/** Single-line structured log; callers only pass enums, ids and error text. */
export function formatClientLogLine(event: string, fields: Record<string, ClientLogValue> = {}): string {
  const parts = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${formatValue(value)}`)
  return `${PREFIX} event=${event}${parts.length > 0 ? ` ${parts.join(' ')}` : ''}`
}

function storedFlag(scope: Record<string, unknown>): boolean | null {
  let stored: unknown
  try {
    const storage = scope.localStorage
    if (!isRecord(storage) || typeof storage.getItem !== 'function') return null
    stored = (storage.getItem as (key: string) => unknown).call(storage, DEBUG_STORAGE_KEY)
  } catch {
    return null
  }
  if (typeof stored !== 'string') return null
  if (ON.test(stored.trim())) return true
  if (OFF.test(stored.trim())) return false
  return null
}

function builtForDevelopment(): boolean {
  try {
    return process.env.NODE_ENV === 'development'
  } catch {
    return false
  }
}

/**
 * Whether client logging is on. Explicit switches are checked first, then the
 * build mode, so nothing depends on a value nobody can see.
 */
export function clientLogEnabled(scope: unknown = globalThis): boolean {
  if (!isRecord(scope)) return false
  const explicit = scope[DEBUG_GLOBAL]
  if (explicit === true) return true
  if (explicit === false) return false
  const stored = storedFlag(scope)
  if (stored !== null) return stored
  return builtForDevelopment()
}

/** Emit an already-formatted line, if logging is on. */
export function emitClientLog(level: ClientLogLevel, line: string): void {
  if (!clientLogEnabled()) return
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.info(line)
}

/** Build and emit in one step. */
export function writeClientLog(
  level: ClientLogLevel,
  event: string,
  fields: Record<string, ClientLogValue> = {},
): void {
  emitClientLog(level, formatClientLogLine(event, fields))
}
