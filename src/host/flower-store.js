/**
 * Read-only access to the committed 鲜花杂交 snapshot (data/flowers.json).
 *
 * Same contract as the catalog store: the snapshot is a build artifact, so it
 * is read once, cached by mtime/size, and re-read only when the file changes.
 * The ETag is derived from the snapshot's own version plus its byte size, so it
 * changes exactly when the committed file changes.
 */

import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { MiyousheError } from './errors.js'
import { LOCATION_CANDIDATES, attachLocations, readLocations } from './locations.js'
import { log as hostLog } from './log.js'

/**
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 * Trying both keeps the same file working in tests and in the shipped bundle.
 */
const DEFAULT_CANDIDATES = ['../../data/flowers.json', '../data/flowers.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)

/** @param {string | URL} filePath */
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
}

/**
 * Number of breeding recipes in the snapshot: colors that name two parents.
 * Exported so the HTTP route reports the same number as the loader.
 * @param {any} flowers
 */
export function countRecipes(flowers) {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : []
  let count = 0
  for (const color of colors) {
    const parents = color?.recipe?.parents
    if (Array.isArray(parents) && parents.length === 2) count += 1
  }
  return count
}

/**
 * @param {object} [options]
 * @param {string | URL} [options.filePath] Override the snapshot location (tests, tools).
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 * @returns {{load: () => Promise<{flowers: any, etag: string}>}}
 */
export function createFlowerStore({ filePath, log = hostLog } = {}) {
  const paths = filePath ? [toPath(filePath)] : DEFAULT_CANDIDATES
  const ownPath = filePath ? toPath(filePath) : ''
  const locationPaths = filePath
    ? ownPath.endsWith('flowers.json')
      ? [ownPath.replace(/flowers\.json$/, 'locations.json')]
      : []
    : LOCATION_CANDIDATES

  /** @type {{key: string, path: string, flowers: any, etag: string} | null} */
  let cached = null
  /** @type {Promise<{flowers: any, etag: string}> | null} */
  let inflight = null

  async function read() {
    const startedAt = Date.now()
    /** @type {NodeJS.ErrnoException | undefined} */
    let failure
    for (const path of paths) {
      log.info('flowers.load.start', { path })
      try {
        const [buffer, info] = await Promise.all([readFile(path), stat(path)])
        const flowers = JSON.parse(buffer.toString('utf8'))
        const locations = await readLocations(locationPaths)
        const merged = attachLocations(flowers.colors, locations)
        if (merged > 0 && locations?.note) flowers.locationsNote = locations.note
        // Byte length of what was actually read, so the etag follows the file.
        const bytes = buffer.byteLength
        const suffix = locations?.byteLength ? `-${locations.byteLength}` : ''
        const etag = `"pp-flowers-${flowers.version}-${bytes}${suffix}"`
        log.info('flowers.load.done', {
          bytes,
          locations: merged,
          families: Array.isArray(flowers.families) ? flowers.families.length : 0,
          colors: Array.isArray(flowers.colors) ? flowers.colors.length : 0,
          recipes: countRecipes(flowers),
          ms: Date.now() - startedAt,
        })
        return { key: `${info.mtimeMs}:${info.size}`, path, flowers, etag }
      } catch (error) {
        failure = error
        // A missing default candidate only means "the other layout wins".
        // Anything else (parse error, permissions) must fail loudly.
        if (error?.code !== 'ENOENT') break
      }
    }
    log.error('flowers.load.failed', { reason: failure?.message ?? 'unknown' })
    throw new MiyousheError('server', '花卉数据读取失败', { cause: failure })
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
      if (await isFresh()) return { flowers: cached.flowers, etag: cached.etag }
      if (!inflight) {
        inflight = read()
          .then((entry) => {
            cached = entry
            return { flowers: entry.flowers, etag: entry.etag }
          })
          .finally(() => {
            inflight = null
          })
      }
      return inflight
    },
  }
}
