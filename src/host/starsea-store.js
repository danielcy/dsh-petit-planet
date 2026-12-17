/**
 * Read-only access to the committed 星海旅行 snapshot (data/starsea.json).
 *
 * Same layout contract as the money store: the source module lives in
 * `src/host/` and the esbuild bundle in `lib/`, so both candidate roots are
 * tried. The first read is asynchronous and lazy — `createStarseaStore()` does
 * no I/O, the first `get()` loads the file — and a missing or malformed
 * artifact throws instead of degrading to `null`, leaving the "暂时不可用"
 * envelope to the route. Caching is keyed by mtime/size, and concurrent
 * callers share one in-flight read.
 */

import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { log as hostLog } from './log.js'

/**
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 * Trying both keeps the same file working in tests and in the shipped bundle.
 */
export const STARSEA_CANDIDATES = ['../../data/starsea.json', '../data/starsea.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)

/** @param {string | URL} filePath */
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
}

/** @param {unknown} snapshot */
function countZones(snapshot) {
  return Array.isArray(snapshot?.zones) ? snapshot.zones.length : 0
}

/** @param {unknown} snapshot */
function countIslands(snapshot) {
  return Array.isArray(snapshot?.zones)
    ? snapshot.zones.reduce((total, zone) => total + (Array.isArray(zone?.islands) ? zone.islands.length : 0), 0)
    : 0
}

/**
 * @param {object} [options]
 * @param {string | URL} [options.filePath] Override the snapshot location (tests, tools).
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 * @param {() => number} [options.now] Clock used for the duration log (tests).
 */
export function createStarseaStore({ filePath, log = hostLog, now = Date.now } = {}) {
  const paths = filePath ? [toPath(filePath)] : STARSEA_CANDIDATES

  /** @type {{key: string, path: string, snapshot: any, etag: string, bytes: number} | null} */
  let cached = null
  /** @type {Promise<{key: string, path: string, snapshot: any, etag: string, bytes: number}> | null} */
  let inflight = null

  /**
   * Read the first candidate that exists. Any error other than ENOENT (parse
   * failure, permissions) fails the read on purpose — a corrupt snapshot must
   * not look like an empty one.
   * @returns {Promise<{key: string, path: string, snapshot: any, etag: string, bytes: number}>}
   */
  async function readSnapshot() {
    const startedAt = now()
    /** @type {NodeJS.ErrnoException | undefined} */
    let failure
    for (const path of paths) {
      log.info('starsea.load.start', { path })
      try {
        const buffer = await readFile(path)
        const info = await stat(path)
        const snapshot = JSON.parse(buffer.toString('utf8'))
        // Byte length of what was actually read, so the etag follows the file.
        const bytes = buffer.byteLength
        const etag = `"pp-starsea-${snapshot.version}-${bytes}"`
        log.info('starsea.load.done', {
          bytes,
          version: snapshot?.version ?? null,
          zones: countZones(snapshot),
          islands: countIslands(snapshot),
          ms: now() - startedAt,
        })
        return { key: `${info.mtimeMs}:${info.size}`, path, snapshot, etag, bytes }
      } catch (error) {
        failure = error
        // A missing default candidate only means "the other layout wins".
        // Anything else (parse error, permissions) must fail this read.
        if (error?.code !== 'ENOENT') break
      }
    }
    log.error('starsea.load.failed', { reason: failure?.message ?? 'unknown' })
    throw failure ?? new Error('starsea.json 未找到')
  }

  /** @returns {Promise<boolean>} */
  async function isFresh() {
    if (!cached) return false
    try {
      const info = await stat(cached.path)
      return `${info.mtimeMs}:${info.size}` === cached.key
    } catch {
      return false
    }
  }

  /** @returns {Promise<{key: string, path: string, snapshot: any, etag: string, bytes: number}>} */
  async function load() {
    if (await isFresh()) return cached
    if (!inflight) {
      inflight = (async () => {
        try {
          const previous = cached
          const next = await readSnapshot()
          if (previous) {
            log.info('starsea.reload', { from: previous.etag, to: next.etag, bytes: next.bytes })
          }
          cached = next
          return next
        } finally {
          inflight = null
        }
      })()
    }
    return inflight
  }

  return {
    /** @returns {Promise<any>} */
    async get() {
      const { snapshot } = await load()
      return snapshot
    },
    /** @returns {string | null} */
    etag() {
      return cached ? cached.etag : null
    },
  }
}
