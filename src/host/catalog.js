/**
 * Read-only access to the committed 图鉴 snapshot (data/catalog.json).
 *
 * The snapshot is a build artifact, not live data: it is read once, cached, and
 * only re-read when the file's mtime/size changes. The ETag is derived from the
 * snapshot's own version plus its byte size, so it stays stable across requests
 * and changes exactly when the committed file changes.
 *
 * `data/locations.json` (where each collectable entry can be found) rides along
 * as a separate artifact so the codex snapshot stays byte-for-byte the source
 * it was built from; the two are merged on load.
 */

import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { MiyousheError } from './errors.js'
import { log as hostLog } from './log.js'

/**
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 * Trying both keeps the same file working in tests and in the shipped bundle.
 */
const DEFAULT_CANDIDATES = ['../../data/catalog.json', '../data/catalog.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)
const LOCATION_CANDIDATES = ['../../data/locations.json', '../data/locations.json'].map(
  (relative) => fileURLToPath(new URL(relative, import.meta.url)),
)

/** @param {string | URL} filePath */
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
}

/**
 * Read the optional 分布 index. A missing file is normal (older installs), but
 * a malformed one must not silently drop the data: the entry still loads, the
 * failure is logged, and the API keeps serving the plain snapshot.
 *
 * @param {string[]} paths
 * @returns {Promise<{entries: Record<string, any>, note?: string, count: number, byteLength: number} | null>}
 */
async function readLocations(paths) {
  for (const path of paths) {
    try {
      const buffer = await readFile(path)
      const payload = JSON.parse(buffer.toString('utf8'))
      const entries = payload && typeof payload.entries === 'object' ? payload.entries : {}
      return {
        entries,
        note: typeof payload?.note === 'string' ? payload.note : undefined,
        count: Object.keys(entries).length,
        byteLength: buffer.byteLength,
      }
    } catch (error) {
      if (error?.code === 'ENOENT') continue
      return null
    }
  }
  return null
}

/**
 * @param {any} catalog
 * @param {{entries: Record<string, any>, note?: string}} locations
 */
function mergeLocations(catalog, locations) {
  const items = Array.isArray(catalog?.items) ? catalog.items : []
  let merged = 0
  for (const item of items) {
    const entry = item && locations.entries[item.id]
    if (!entry) continue
    item.locations = entry
    merged += 1
  }
  if (merged > 0 && locations.note) catalog.locationsNote = locations.note
}

/**
 * @param {object} [options]
 * @param {string | URL} [options.filePath] Override the snapshot location (tests, tools).
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 * @returns {{load: () => Promise<{catalog: any, etag: string}>}}
 */
export function createCatalogStore({ filePath, log = hostLog } = {}) {
  const paths = filePath ? [toPath(filePath)] : DEFAULT_CANDIDATES
  const ownPath = filePath ? toPath(filePath) : ''
  const locationPaths = filePath
    ? ownPath.endsWith('catalog.json')
      ? [ownPath.replace(/catalog\.json$/, 'locations.json')]
      : []
    : LOCATION_CANDIDATES

  /** @type {{key: string, path: string, catalog: any, etag: string} | null} */
  let cached = null
  /** @type {Promise<{catalog: any, etag: string}> | null} */
  let inflight = null

  async function read() {
    const startedAt = Date.now()
    /** @type {NodeJS.ErrnoException | undefined} */
    let failure
    for (const path of paths) {
      log.info('catalog.load.start', { path })
      try {
        const [buffer, info] = await Promise.all([readFile(path), stat(path)])
        const catalog = JSON.parse(buffer.toString('utf8'))
        const locations = await readLocations(locationPaths)
        if (locations) mergeLocations(catalog, locations)
        // Byte length of what was actually read, so the etag follows the file.
        const bytes = buffer.byteLength
        const suffix = locations?.byteLength ? `-${locations.byteLength}` : ''
        const etag = `"pp-catalog-${catalog.version}-${bytes}${suffix}"`
        log.info('catalog.load.done', {
          bytes,
          locations: locations?.count ?? 0,
          items: Array.isArray(catalog.items) ? catalog.items.length : 0,
          ms: Date.now() - startedAt,
        })
        return { key: `${info.mtimeMs}:${info.size}`, path, catalog, etag }
      } catch (error) {
        failure = error
        // A missing default candidate only means "the other layout wins".
        // Anything else (parse error, permissions) must fail loudly.
        if (error?.code !== 'ENOENT') break
      }
    }
    log.error('catalog.load.failed', { reason: failure?.message ?? 'unknown' })
    throw new MiyousheError('server', '图鉴数据读取失败', { cause: failure })
  }

  async function isFresh() {
    if (!cached) return false
    try {
      const info = await stat(cached.path)
      return `${info.mtimeMs}:${info.size}` === cached.key
    } catch {
      return false
    }
  }

  return {
    async load() {
      if (await isFresh()) return { catalog: cached.catalog, etag: cached.etag }
      if (!inflight) {
        inflight = read()
          .then((entry) => {
            cached = entry
            return { catalog: entry.catalog, etag: entry.etag }
          })
          .finally(() => {
            inflight = null
          })
      }
      return inflight
    },
  }
}
