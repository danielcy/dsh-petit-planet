/**
 * Read-only access to the committed 钓鱼大师 snapshot (data/fishing.json).
 *
 * Same contract as the catalog and flower stores — one snapshot, cached by
 * mtime/size, ETag derived from the snapshot version plus its byte size — with
 * one difference: the first read happens synchronously when the store is
 * created, so `get()` / `etag` are plain accessors and a missing or malformed
 * file degrades to `null` instead of throwing. `load()` re-checks stat and
 * reloads only when the committed artifact changes; concurrent callers share a
 * single in-flight read.
 */

import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { log as hostLog } from './log.js'

/**
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 * Trying both keeps the same file working in tests and in the shipped bundle.
 */
const DEFAULT_CANDIDATES = ['../../data/fishing.json', '../data/fishing.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)

/** @param {string | URL} filePath */
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
}

/**
 * Number of fish references in the snapshot: the representative fish on every
 * water card, the Top 10 price table and the weather-limited fish. Exported so
 * the route reports the same number as the loader.
 * @param {any} snapshot
 */
export function countEntries(snapshot) {
  const waters = Array.isArray(snapshot?.waters) ? snapshot.waters : []
  const fish = waters.reduce(
    (sum, water) => sum + (Array.isArray(water?.fish) ? water.fish.length : 0),
    0,
  )
  const top = Array.isArray(snapshot?.value?.top) ? snapshot.value.top.length : 0
  const weather = Array.isArray(snapshot?.value?.weatherFish) ? snapshot.value.weatherFish.length : 0
  return fish + top + weather
}

/**
 * Read the first candidate that exists. Synchronous on purpose: it runs once
 * when the store is created, so callers can read the snapshot without awaiting.
 * Returns `null` when every candidate is missing or the file does not parse —
 * the panel degrades to "攻略暂不可用" instead of failing startup.
 *
 * @param {string[]} paths
 * @param {{info: Function, warn: Function, error: Function}} log
 * @returns {{key: string, path: string, snapshot: any, etag: string} | null}
 */
function readSnapshot(paths, log) {
  const startedAt = Date.now()
  /** @type {NodeJS.ErrnoException | undefined} */
  let failure
  for (const path of paths) {
    log.info('fishing.load.start', { path })
    try {
      const buffer = readFileSync(path)
      const info = statSync(path)
      const snapshot = JSON.parse(buffer.toString('utf8'))
      // Byte length of what was actually read, so the etag follows the file.
      const bytes = buffer.byteLength
      const etag = `"pp-fishing-${snapshot.version}-${bytes}"`
      log.info('fishing.load.done', {
        bytes,
        entries: countEntries(snapshot),
        stats: snapshot.stats ?? null,
        ms: Date.now() - startedAt,
      })
      return { key: `${info.mtimeMs}:${info.size}`, path, snapshot, etag }
    } catch (error) {
      failure = error
      // A missing default candidate only means "the other layout wins".
      // Anything else (parse error, permissions) must fail this read.
      if (error?.code !== 'ENOENT') break
    }
  }
  log.error('fishing.load.failed', { reason: failure?.message ?? 'unknown' })
  return null
}

/**
 * @param {object} [options]
 * @param {string | URL} [options.filePath] Override the snapshot location (tests, tools).
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 */
export function createFishingStore({ filePath, log = hostLog } = {}) {
  const paths = filePath ? [toPath(filePath)] : DEFAULT_CANDIDATES

  /** @type {{key: string, path: string, snapshot: any, etag: string} | null} */
  let cached = readSnapshot(paths, log)
  /** @type {Promise<{snapshot: any, etag: string | null}> | null} */
  let inflight = null

  /** @returns {{snapshot: any, etag: string | null}} */
  function current() {
    return cached ? { snapshot: cached.snapshot, etag: cached.etag } : { snapshot: null, etag: null }
  }

  function isFresh() {
    if (!cached) return false
    try {
      const info = statSync(cached.path)
      return `${info.mtimeMs}:${info.size}` === cached.key
    } catch {
      return false
    }
  }

  return {
    /** @returns {any | null} */
    get() {
      return cached ? cached.snapshot : null
    },
    /** @returns {string | null} */
    get etag() {
      return cached ? cached.etag : null
    },
    /** @returns {Promise<{snapshot: any, etag: string | null}>} */
    async load() {
      if (isFresh()) {
        log.info('fishing.load.unchanged', { etag: cached.etag })
        return current()
      }
      if (!inflight) {
        inflight = Promise.resolve()
          .then(() => {
            cached = readSnapshot(paths, log)
            return current()
          })
          .finally(() => {
            inflight = null
          })
      }
      return inflight
    },
  }
}
