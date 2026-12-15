/**
 * Offline item lookup over the committed 图鉴 snapshot.
 *
 * Search and resolve only ever return 图鉴 entries (catalog items and
 * neighbors); they never scrape or surface 星布终端 page titles. Availability
 * for live online lookup comes from the build-time item map.
 */

import * as defaultItemMap from './online-item-map.js'
import { allEntries, resolveEntry, searchCatalog } from '../shared/codex-search.js'
import { log as hostLog } from './log.js'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_AMBIGUOUS = 10

const EMPTY_MAPPING_META = () => ({
  generatedAt: null,
  snapshotAt: null,
  source: null,
  counts: { matched: 0, unmatched: 0, ambiguous: 0 },
})

function normalizeCategory(category) {
  if (typeof category !== 'string') return null
  const trimmed = category.trim()
  return trimmed === '' ? null : trimmed
}

function normalizeQuery(query) {
  if (typeof query === 'string') return query.trim()
  if (query === undefined || query === null) return ''
  return String(query).trim()
}

function clampLimit(limit) {
  if (limit === undefined || limit === null || limit === '') return DEFAULT_LIMIT
  const value = Number(limit)
  if (!Number.isFinite(value)) return DEFAULT_LIMIT
  return Math.min(MAX_LIMIT, Math.max(1, Math.trunc(value)))
}

function onlineItemIdOf(entry, itemMap) {
  const raw = typeof itemMap?.toOnlineId === 'function' ? itemMap.toOnlineId(entry.id) : null
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
}

function toItem(entry, itemMap) {
  const category = typeof entry.category === 'string' ? entry.category : ''
  const subcategory = typeof entry.subcategory === 'string' ? entry.subcategory : ''
  const onlineItemId = onlineItemIdOf(entry, itemMap)
  return {
    catalogId: typeof entry.id === 'string' ? entry.id : String(entry.id ?? ''),
    title: typeof entry.name === 'string' ? entry.name : '',
    category,
    subcategory,
    isCrop: category === '植物' && subcategory === '作物',
    onlineItemId,
    available: onlineItemId !== null,
  }
}

/**
 * Narrow the catalog to one exact 图鉴 category name so `searchCatalog` keeps
 * its own scoring/total/limit semantics over only the matching entries.
 */
function catalogForCategory(catalog, category) {
  if (category === null) return catalog
  const items = Array.isArray(catalog?.items)
    ? catalog.items.filter((item) => item && item.category === category)
    : []
  const neighbors = Array.isArray(catalog?.neighbors) ? catalog.neighbors : []
  return {
    ...catalog,
    items,
    neighbors: category === '友邻' ? neighbors : [],
  }
}

/**
 * Count how many entries in the full matched set are mapped to an online id,
 * regardless of the requested page limit. `result` is the first search page.
 */
function countAvailableMatches(scoped, trimmedQuery, result, itemMap) {
  if (result.items.length >= result.total) {
    return result.items.filter((entry) => onlineItemIdOf(entry, itemMap) !== null).length
  }
  if (trimmedQuery === '') {
    return allEntries(scoped).filter((entry) => onlineItemIdOf(entry, itemMap) !== null).length
  }
  let available = 0
  for (const entry of result.items) {
    if (onlineItemIdOf(entry, itemMap) !== null) available += 1
  }
  let offset = result.items.length
  while (offset < result.total) {
    const page = searchCatalog(scoped, { query: trimmedQuery, limit: MAX_LIMIT, offset })
    if (page.items.length === 0) break
    for (const entry of page.items) {
      if (onlineItemIdOf(entry, itemMap) !== null) available += 1
    }
    offset += page.items.length
  }
  return available
}

/**
 * @param {object} [options]
 * @param {{ load: () => Promise<{catalog: any, etag: string}> }} options.catalogStore
 * @param {{ toOnlineId: Function, toCatalogItem: Function, mappingMeta?: Function }} [options.itemMap]
 * @param {{ info: Function, warn: Function, error: Function }} [options.log]
 */
export function createOnlineItemLookup({
  catalogStore,
  itemMap = defaultItemMap,
  log = hostLog,
} = {}) {
  async function loadCatalog() {
    const loaded = await catalogStore.load()
    return loaded?.catalog
  }

  async function search(query, category, limit = DEFAULT_LIMIT) {
    const safeLimit = clampLimit(limit)
    const categoryName = normalizeCategory(category)
    const trimmedQuery = normalizeQuery(query)
    const hasQuery = trimmedQuery !== ''
    const catalog = await loadCatalog()
    const scoped = catalogForCategory(catalog, categoryName)
    const result = searchCatalog(scoped, { query: trimmedQuery, limit: safeLimit })
    const items = result.items.map((entry) => toItem(entry, itemMap))
    const available = countAvailableMatches(scoped, trimmedQuery, result, itemMap)
    log?.info?.('online.lookup.search', {
      hasQuery,
      category: categoryName,
      total: result.total,
      available,
    })
    return { total: result.total, items }
  }

  async function resolve(name, category) {
    const categoryName = normalizeCategory(category)
    const catalog = await loadCatalog()
    const scoped = categoryName === null ? catalog : catalogForCategory(catalog, categoryName)
    const trimmed = typeof name === 'string' ? name.trim() : ''
    let outcome = { status: 'not-found' }
    if (trimmed !== '') {
      const found = resolveEntry(scoped, trimmed)
      let candidates = found.entry ? [found.entry] : Array.isArray(found.ambiguous) ? found.ambiguous : []
      if (categoryName !== null) {
        candidates = candidates.filter((entry) => entry.category === categoryName)
      }
      if (candidates.length === 1) {
        const item = toItem(candidates[0], itemMap)
        outcome = item.available
          ? { status: 'unique', item }
          : { status: 'not-mapped', item }
      } else if (candidates.length > 1) {
        outcome = {
          status: 'ambiguous',
          candidates: candidates.slice(0, MAX_AMBIGUOUS).map((entry) => toItem(entry, itemMap)),
        }
      }
    }
    log?.info?.('online.lookup.resolve', { status: outcome.status, category: categoryName })
    return outcome
  }

  function mappingMeta() {
    if (typeof itemMap?.mappingMeta === 'function') return itemMap.mappingMeta()
    return EMPTY_MAPPING_META()
  }

  return { search, resolve, mappingMeta }
}
