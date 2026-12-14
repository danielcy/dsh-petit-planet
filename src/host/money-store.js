/**
 * Read-only access to the committed 赚大钱 snapshot (data/money.json).
 *
 * Same layout contract as the fishing store: the source module lives in
 * `src/host/` and the esbuild bundle in `lib/`, so both candidate roots are
 * tried. Unlike the fishing store the first read is asynchronous and lazy —
 * `createMoneyStore()` does no I/O, the first `get()` loads the file — and a
 * missing or malformed artifact throws instead of degrading to `null`, leaving
 * the "暂时不可用" envelope to the route. Caching is keyed by mtime/size, and
 * concurrent callers share one in-flight read.
 */

import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { log as hostLog } from './log.js'

/**
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 * Trying both keeps the same file working in tests and in the shipped bundle.
 */
export const MONEY_CANDIDATES = ['../../data/money.json', '../data/money.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)

/** @param {string | URL} filePath */
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
}

/** @param {unknown} snapshot */
function countOrders(snapshot) {
  return Array.isArray(snapshot?.order) ? snapshot.order.length : 0
}

/**
 * @param {object} [options]
 * @param {string | URL} [options.filePath] Override the snapshot location (tests, tools).
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 * @param {() => number} [options.now] Clock used for the duration log (tests).
 */
export function createMoneyStore({ filePath, log = hostLog, now = Date.now } = {}) {
  const paths = filePath ? [toPath(filePath)] : MONEY_CANDIDATES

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
      log.info('money.load.start', { path })
      try {
        const buffer = await readFile(path)
        const info = await stat(path)
        const snapshot = JSON.parse(buffer.toString('utf8'))
        // Byte length of what was actually read, so the etag follows the file.
        const bytes = buffer.byteLength
        const etag = `"pp-money-${snapshot.version}-${bytes}"`
        log.info('money.load.done', {
          bytes,
          version: snapshot?.version ?? null,
          orders: countOrders(snapshot),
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
    log.error('money.load.failed', { reason: failure?.message ?? 'unknown' })
    throw failure ?? new Error('money.json 未找到')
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
            log.info('money.reload', { from: previous.etag, to: next.etag, bytes: next.bytes })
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
