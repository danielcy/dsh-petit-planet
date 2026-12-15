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
import { LOCATION_CANDIDATES, attachLocations, readLocations } from './locations.js'
import { RECIPE_CANDIDATES, attachRecipes, readRecipes } from './recipes.js'
import { log as hostLog } from './log.js'

/**
 * The source module lives in `src/host/`, the esbuild bundle in `lib/`; the
 * package root is two levels up in the first case and one in the second.
 * Trying both keeps the same file working in tests and in the shipped bundle.
 */
const DEFAULT_CANDIDATES = ['../../data/catalog.json', '../data/catalog.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)
const GROWTH_CANDIDATES = ['../../data/growth.json', '../data/growth.json'].map((relative) =>
  fileURLToPath(new URL(relative, import.meta.url)),
)

/** Read the optional 生长过程 index; a missing file is not an error. */
async function readGrowth(paths) {
  for (const path of paths) {
    try {
      const buffer = await readFile(path)
      const growth = JSON.parse(buffer.toString('utf8'))
      return { entries: growth.entries ?? {}, note: growth.note ?? null, byteLength: buffer.byteLength }
    } catch (error) {
      if (error?.code !== 'ENOENT') return null
    }
  }
  return null
}

/** Attach growth info to flower entries in place; returns how many were hit. */
function attachGrowth(items, growth) {
  if (!growth || !Array.isArray(items)) return 0
  let count = 0
  for (const item of items) {
    const entry = growth.entries?.[item.id]
    if (entry) {
      item.growth = entry
      count += 1
    }
  }
  return count
}
/** @param {string | URL} filePath */
function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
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
  const growthPaths = filePath
    ? ownPath.endsWith('catalog.json')
      ? [ownPath.replace(/catalog\.json$/, 'growth.json')]
      : []
    : GROWTH_CANDIDATES
  const recipePaths = filePath
    ? ownPath.endsWith('catalog.json')
      ? [ownPath.replace(/catalog\.json$/, 'recipes.json')]
      : []
    : RECIPE_CANDIDATES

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
        const [locations, growth, recipes] = await Promise.all([
          readLocations(locationPaths),
          readGrowth(growthPaths),
          readRecipes(recipePaths),
        ])
        const merged = attachLocations(catalog.items, locations)
        const grown = attachGrowth(catalog.items, growth)
        const cooked = attachRecipes(catalog.items, recipes)
        if (merged > 0 && locations?.note) catalog.locationsNote = locations.note
        if (grown > 0 && growth?.note) catalog.growthNote = growth.note
        if (cooked > 0 && recipes?.note) catalog.recipesNote = recipes.note
        // Byte length of what was actually read, so the etag follows the file.
        const bytes = buffer.byteLength
        const suffix = `${locations?.byteLength ? `-${locations.byteLength}` : ''}${
          growth?.byteLength ? `-g${growth.byteLength}` : ''
        }${recipes?.byteLength ? `-r${recipes.byteLength}` : ''}`
        const etag = `"pp-catalog-${catalog.version}-${bytes}${suffix}"`
        log.info('catalog.load.done', {
          bytes,
          locations: locations?.count ?? 0,
          growth: grown,
          recipes: cooked,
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
