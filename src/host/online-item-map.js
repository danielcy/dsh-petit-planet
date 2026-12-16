/**
 * Read-only 图鉴 ↔ 星布终端物品编号 mapping (data/online-item-map.json).
 *
 * The artifact is generated at build time by tools/build-online-item-map.mjs;
 * the runtime never fetches, never reads the build report, and never guesses.
 * The file is loaded lazily once. A missing or corrupt file degrades to "no
 * mapping" with a single warn log line and never throws into the plugin.
 *
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { log as hostLog } from './log.js'

/** @type {string[]} */
export const ONLINE_MAP_CANDIDATES = [
  '../../data/online-item-map.json',
  '../data/online-item-map.json',
].map((relative) => fileURLToPath(new URL(relative, import.meta.url)))

const EMPTY_COUNTS = () => ({ matched: 0, unmatched: 0, ambiguous: 0 })
const EMPTY_META = () => ({
  generatedAt: null,
  snapshotAt: null,
  source: null,
  counts: EMPTY_COUNTS(),
})

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validatePayload(payload) {
  if (!isPlainObject(payload)) return 'invalid-structure: payload is not an object'
  if (payload.version !== 1) return 'invalid-structure: unsupported version'
  if (!isPlainObject(payload.items)) return 'invalid-structure: items is not an object'
  if (!isPlainObject(payload.reverse)) return 'invalid-structure: reverse is not an object'
  if (payload.names !== undefined && payload.names !== null && !isPlainObject(payload.names)) {
    return 'invalid-structure: names is not an object'
  }
  return null
}

/**
 * Create an isolated mapping instance.
 *
 * @param {object} [options]
 * @param {string | URL} [options.filePath] Override map location (tests).
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 */
export function createOnlineItemMap({ filePath, log = hostLog } = {}) {
  const paths = filePath
    ? [filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)]
    : ONLINE_MAP_CANDIDATES
  let attempted = false
  /** @type {Map<string, number> | null} */
  let items = null
  /** @type {Map<string, string> | null} */
  let reverse = null
  /** @type {Map<string, string> | null} */
  let names = null
  let meta = EMPTY_META()

  function fail(reason) {
    log.warn('online.map.load.fail', { reason })
  }

  function ensureLoaded() {
    if (attempted) return
    attempted = true
    let reason = 'missing'
    for (const path of paths) {
      let text
      try {
        text = readFileSync(path, 'utf8')
      } catch (error) {
        if (error?.code === 'ENOENT') continue
        reason = `read-failed: ${error?.message ?? error}`
        break
      }
      let payload
      try {
        payload = JSON.parse(text)
      } catch (error) {
        reason = `invalid-json: ${error?.message ?? error}`
        break
      }
      const problem = validatePayload(payload)
      if (problem) {
        reason = problem
        break
      }
      const nextItems = new Map()
      for (const [catalogId, onlineId] of Object.entries(payload.items)) {
        if (typeof onlineId === 'number' && Number.isFinite(onlineId)) {
          nextItems.set(catalogId, onlineId)
        }
      }
      const nextReverse = new Map()
      for (const [onlineId, catalogId] of Object.entries(payload.reverse)) {
        if (typeof catalogId === 'string' && catalogId !== '') nextReverse.set(onlineId, catalogId)
      }
      const nextNames = new Map()
      if (isPlainObject(payload.names)) {
        for (const [onlineId, title] of Object.entries(payload.names)) {
          if (typeof title === 'string' && title.trim() !== '') nextNames.set(onlineId, title)
        }
      }
      const counts = isPlainObject(payload.counts) ? payload.counts : {}
      items = nextItems
      reverse = nextReverse
      names = nextNames
      meta = {
        generatedAt: typeof payload.generatedAt === 'string' ? payload.generatedAt : null,
        snapshotAt: typeof payload.snapshotAt === 'string' ? payload.snapshotAt : null,
        source: typeof payload.source === 'string' ? payload.source : null,
        counts: {
          matched: Number.isFinite(counts.matched) ? counts.matched : 0,
          unmatched: Number.isFinite(counts.unmatched) ? counts.unmatched : 0,
          ambiguous: Number.isFinite(counts.ambiguous) ? counts.ambiguous : 0,
        },
      }
      log.info('online.map.load', {
        entries: nextItems.size,
        reverseEntries: nextReverse.size,
        generatedAt: meta.generatedAt,
      })
      return
    }
    fail(reason)
  }

  return {
    /** @param {unknown} catalogId @returns {number | null} */
    toOnlineId(catalogId) {
      ensureLoaded()
      if (!items || typeof catalogId !== 'string') return null
      const value = items.get(catalogId)
      return typeof value === 'number' ? value : null
    },
    /** @param {unknown} onlineId @returns {string | null} */
    toCatalogItem(onlineId) {
      ensureLoaded()
      if (!reverse || onlineId === null || onlineId === undefined) return null
      const value = reverse.get(String(onlineId))
      return typeof value === 'string' ? value : null
    },
    /** @param {unknown} onlineId @returns {string | null} */
    toOnlineName(onlineId) {
      ensureLoaded()
      if (!names || onlineId === null || onlineId === undefined) return null
      const value = names.get(String(onlineId))
      return typeof value === 'string' ? value : null
    },
    /** @returns {{generatedAt: string|null, snapshotAt: string|null, source: string|null, counts: {matched:number, unmatched:number, ambiguous:number}}} */
    mappingMeta() {
      ensureLoaded()
      return {
        generatedAt: meta.generatedAt,
        snapshotAt: meta.snapshotAt,
        source: meta.source,
        counts: { ...meta.counts },
      }
    },
  }
}

const defaultMap = createOnlineItemMap()

/** @param {unknown} catalogId @returns {number | null} */
export function toOnlineId(catalogId) {
  return defaultMap.toOnlineId(catalogId)
}

/** @param {unknown} onlineId @returns {string | null} */
export function toCatalogItem(onlineId) {
  return defaultMap.toCatalogItem(onlineId)
}

/** @param {unknown} onlineId @returns {string | null} */
export function toOnlineName(onlineId) {
  return defaultMap.toOnlineName(onlineId)
}

export function mappingMeta() {
  return defaultMap.mappingMeta()
}
