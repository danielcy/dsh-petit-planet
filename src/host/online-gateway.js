/**
 * Read-only gateway in front of the 星布终端 adapter.
 *
 * Pages and agent tools share this single data entry: it owns the 45s
 * in-memory cache, same-key request coalescing (including refresh), the global
 * 4-call concurrency limit, stale fallback for same-key failures and the item
 * id ↔ 图鉴 reverse mapping. It never talks to the network directly and never
 * reads login state; all upstream access goes through the injected source.
 */

import { ONLINE_SOURCE_LABEL, OnlineSourceError } from './online-source.js'
import * as defaultItemMap from './online-item-map.js'
import { log as hostLog } from './log.js'

const DEFAULT_TTL_MS = 45000
const DEFAULT_MAX_CONCURRENT = 4
const REGION = 'cn'
const SHOP_PAGE_SIZE = 18
const HOT_ITEMS_LIMIT = 12

const SOURCE_ERROR_MESSAGES = Object.freeze({
  timeout: '星布终端响应超时，请稍后重试',
  network: '无法连接星布终端，请稍后重试',
  upstream: '星布终端服务暂时不可用，请稍后重试',
  malformed: '星布终端返回的数据格式异常，请稍后重试',
})

const DEFAULT_ERROR_MESSAGES = Object.freeze({
  invalid: '请求参数不正确',
  'not-mapped': '该物品暂无联机数据',
  'not-found': '没有找到对应数据',
  unavailable: '联机数据暂时不可用，请稍后重试',
  server: '联机数据服务内部错误',
})

const TOP_FAILED_WARNING = '星海菜市置顶星空码暂时不可用，已仅返回报价'
const TOP_MISSING_WARNING = '星海菜市暂未提供该作物的置顶星空码'

/**
 * Error surfaced to pages/agent tools. `kind` is the stable contract used to
 * pick HTTP statuses; `message` is always a readable Chinese reason.
 */
export class OnlineError extends Error {
  /**
   * @param {'invalid' | 'not-mapped' | 'not-found' | 'unavailable' | 'server'} kind
   * @param {string} [message]
   */
  constructor(kind, message) {
    const text =
      typeof message === 'string' && message !== ''
        ? message
        : (DEFAULT_ERROR_MESSAGES[kind] ?? DEFAULT_ERROR_MESSAGES.server)
    super(text)
    this.name = 'OnlineError'
    this.kind = kind
  }
}

function classifyError(error) {
  if (error instanceof OnlineError) return error
  const sourceKind = error?.kind
  if (
    error instanceof OnlineSourceError ||
    error?.name === 'OnlineSourceError' ||
    (typeof sourceKind === 'string' &&
      Object.prototype.hasOwnProperty.call(SOURCE_ERROR_MESSAGES, sourceKind))
  ) {
    return new OnlineError(
      'unavailable',
      SOURCE_ERROR_MESSAGES[sourceKind] ?? DEFAULT_ERROR_MESSAGES.unavailable,
    )
  }
  return new OnlineError('server', DEFAULT_ERROR_MESSAGES.server)
}

function readRefresh(options) {
  if (typeof options === 'boolean') return options
  return options?.refresh === true
}

function normalizeCrop(crop) {
  if (typeof crop !== 'string') throw new OnlineError('invalid', '缺少作物名称')
  const trimmed = crop.trim()
  if (trimmed === '') throw new OnlineError('invalid', '缺少作物名称')
  return trimmed
}

function normalizeQuery(query) {
  if (query === undefined || query === null) return ''
  if (typeof query !== 'string') throw new OnlineError('invalid', '搜索词格式不正确')
  return query.trim()
}

function normalizePage(page) {
  if (page === undefined) return 1
  if (typeof page !== 'number' || !Number.isInteger(page) || page < 1) {
    throw new OnlineError('invalid', '页码应为正整数')
  }
  return page
}

function normalizePlanetCode(code) {
  if (typeof code !== 'string') throw new OnlineError('invalid', '星空码应为 8 位字母或数字')
  const normalized = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{8}$/.test(normalized)) {
    throw new OnlineError('invalid', '星空码应为 8 位字母或数字')
  }
  return normalized
}

function normalizeBlueprintId(id) {
  if (typeof id === 'number' && Number.isFinite(id)) return String(id)
  if (typeof id === 'string') {
    const trimmed = id.trim()
    if (trimmed !== '') return trimmed
  }
  throw new OnlineError('invalid', '缺少蓝图编号')
}

function makeKey(resource, ...parts) {
  return [REGION, resource, ...parts].join(':')
}

/**
 * @param {object} options
 * @param {object} options.source t1 source adapter (fetchBoot/fetchMarket/...)
 * @param {{ load: () => Promise<{catalog: any}> }} options.catalogStore
 * @param {{ toOnlineId: Function, toCatalogItem: Function }} [options.itemMap]
 * @param {{ info: Function, warn: Function, error: Function }} [options.log]
 * @param {number} [options.ttlMs]
 * @param {number} [options.maxConcurrent]
 * @param {() => number | Date} [options.now]
 */
export function createOnlineGateway({
  source,
  catalogStore,
  itemMap = defaultItemMap,
  log = hostLog,
  ttlMs = DEFAULT_TTL_MS,
  maxConcurrent = DEFAULT_MAX_CONCURRENT,
  now = () => Date.now(),
} = {}) {
  const effectiveTtl = Number.isFinite(ttlMs) ? ttlMs : DEFAULT_TTL_MS
  const concurrency =
    Number.isInteger(maxConcurrent) && maxConcurrent > 0 ? maxConcurrent : DEFAULT_MAX_CONCURRENT

  /** @type {Map<string, {data: any, warnings: string[], fetchedAt: string, fetchedAtMs: number}>} */
  const cache = new Map()
  /** @type {Map<string, {promise: Promise<any>}>} */
  const inflight = new Map()

  // Global semaphore shared by every upstream call, including market's pair.
  let active = 0
  const waiters = []

  function readNow() {
    const value = now()
    const ms = value instanceof Date ? value.getTime() : Number(value)
    return Number.isFinite(ms) ? ms : 0
  }

  function isoOf(ms) {
    return new Date(ms).toISOString()
  }

  function acquireSlot() {
    if (active < concurrency) {
      active += 1
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      waiters.push(resolve)
    })
  }

  function releaseSlot() {
    const next = waiters.shift()
    if (next) next()
    else active -= 1
  }

  async function withSlot(task) {
    await acquireSlot()
    try {
      return await task()
    } finally {
      releaseSlot()
    }
  }

  function successResult(entry) {
    const meta = { source: ONLINE_SOURCE_LABEL, fetchedAt: entry.fetchedAt, stale: false }
    if (entry.warnings.length > 0) meta.warnings = entry.warnings.slice()
    return { data: entry.data, meta }
  }

  function staleResult(entry) {
    return {
      data: entry.data,
      meta: {
        source: ONLINE_SOURCE_LABEL,
        fetchedAt: entry.fetchedAt,
        stale: true,
        warnings: entry.warnings.slice(),
      },
    }
  }

  /**
   * Shared cache / coalescing / concurrency / stale-fallback pipeline.
   */
  async function liveCall({ resource, key, refresh, param, page, hasQuery, run }) {
    const fields = () => {
      const output = { resource }
      if (param !== undefined) output.param = param
      if (page !== undefined) output.page = page
      if (hasQuery !== undefined) output.hasQuery = hasQuery
      return output
    }

    const pending = inflight.get(key)
    if (pending) {
      log?.info?.('online.gateway.coalesce', fields())
      return pending.promise
    }

    if (!refresh) {
      const hit = cache.get(key)
      if (hit) {
        const ageMs = Math.max(0, readNow() - hit.fetchedAtMs)
        if (ageMs < effectiveTtl) {
          log?.info?.('online.gateway.cache.hit', { ...fields(), ageMs })
          return successResult(hit)
        }
      }
    }

    const startedMs = readNow()
    const holder = {}
    const promise = (async () => {
      // Always yield once so `inflight` is registered before the run can settle.
      await Promise.resolve()
      try {
        const outcome = await run()
        const fetchedAtMs = readNow()
        const warnings = Array.isArray(outcome?.warnings) ? outcome.warnings.slice() : []
        const entry = {
          data: outcome?.data,
          warnings,
          fetchedAtMs,
          fetchedAt: isoOf(fetchedAtMs),
        }
        cache.set(key, entry)
        log?.info?.('online.gateway.fetch.ok', {
          ...fields(),
          ms: Math.max(0, fetchedAtMs - startedMs),
        })
        return successResult(entry)
      } catch (error) {
        const onlineError = classifyError(error)
        const canStale = onlineError.kind === 'unavailable' || onlineError.kind === 'server'
        const cachedEntry = canStale ? cache.get(key) : undefined
        if (cachedEntry) {
          log?.warn?.('online.gateway.fetch.fail', {
            ...fields(),
            kind: onlineError.kind,
            staleFallback: true,
          })
          const ageMs = Math.max(0, readNow() - cachedEntry.fetchedAtMs)
          log?.warn?.('online.gateway.stale', { ...fields(), ageMs })
          return staleResult(cachedEntry)
        }
        log?.warn?.('online.gateway.fetch.fail', {
          ...fields(),
          kind: onlineError.kind,
          staleFallback: false,
        })
        throw onlineError
      } finally {
        if (inflight.get(key) === holder) inflight.delete(key)
      }
    })()
    holder.promise = promise
    inflight.set(key, holder)
    return promise
  }

  async function loadCatalog() {
    const loaded = await catalogStore.load()
    return loaded?.catalog
  }

  function findEntry(catalog, catalogId) {
    if (!catalog || typeof catalog !== 'object') return null
    const items = Array.isArray(catalog.items) ? catalog.items : []
    const item = items.find((entry) => entry && entry.id === catalogId)
    if (item) return item
    const neighbors = Array.isArray(catalog.neighbors) ? catalog.neighbors : []
    return neighbors.find((entry) => entry && entry.id === catalogId) ?? null
  }

  function requestItemShape(entry, onlineItemId) {
    const category = typeof entry.category === 'string' ? entry.category : ''
    const subcategory = typeof entry.subcategory === 'string' ? entry.subcategory : ''
    return {
      catalogId: entry.id,
      title: typeof entry.name === 'string' ? entry.name : '',
      category,
      subcategory,
      isCrop: category === '植物' && subcategory === '作物',
      onlineItemId,
      available: true,
    }
  }

  async function prepareItem(catalogId) {
    if (typeof catalogId !== 'string' || catalogId.trim() === '') {
      throw new OnlineError('invalid', '缺少物品编号')
    }
    const id = catalogId.trim()
    let catalog
    try {
      catalog = await loadCatalog()
    } catch (error) {
      throw classifyError(error)
    }
    const entry = findEntry(catalog, id)
    if (!entry) throw new OnlineError('not-found', '图鉴中没有该物品')
    const raw = typeof itemMap?.toOnlineId === 'function' ? itemMap.toOnlineId(entry.id) : null
    const onlineItemId = typeof raw === 'number' && Number.isFinite(raw) ? raw : null
    if (onlineItemId === null) throw new OnlineError('not-mapped', '该物品暂无联机编号')
    return { entry, onlineItemId, catalog }
  }

  function reverseLookup(onlineItemId, catalog) {
    const raw =
      typeof itemMap?.toCatalogItem === 'function' ? itemMap.toCatalogItem(onlineItemId) : null
    const catalogId = typeof raw === 'string' && raw !== '' ? raw : null
    const entry = catalogId === null ? null : findEntry(catalog, catalogId)
    if (!entry) {
      const fallbackTitle =
        typeof itemMap?.toOnlineName === 'function' ? itemMap.toOnlineName(onlineItemId) : null
      return {
        catalogId: null,
        title: typeof fallbackTitle === 'string' ? fallbackTitle : null,
        category: null,
        subcategory: null,
        icon: null,
      }
    }
    return {
      catalogId: entry.id,
      title: typeof entry.name === 'string' ? entry.name : null,
      category: typeof entry.category === 'string' ? entry.category : null,
      subcategory: typeof entry.subcategory === 'string' ? entry.subcategory : null,
      icon: typeof entry.icon === 'string' && entry.icon !== '' ? entry.icon : null,
    }
  }

  function flattenIds(value) {
    const ids = []
    for (const entry of Array.isArray(value) ? value : []) {
      if (Array.isArray(entry)) {
        for (const nested of entry) {
          if (typeof nested === 'number' && Number.isFinite(nested)) ids.push(nested)
        }
      } else if (typeof entry === 'number' && Number.isFinite(entry)) {
        ids.push(entry)
      }
    }
    return ids
  }

  function mapItemRef(onlineItemId, catalog) {
    const reverse = reverseLookup(onlineItemId, catalog)
    return {
      onlineItemId,
      catalogId: reverse.catalogId,
      title: reverse.title,
      category: reverse.category,
      subcategory: reverse.subcategory,
      icon: reverse.icon,
    }
  }

  function mapShelfRef(onlineItemId, catalog) {
    const ref = mapItemRef(onlineItemId, catalog)
    const entry = ref.catalogId === null ? null : findEntry(catalog, ref.catalogId)
    const price = entry?.purchasePrice
    if (!price || typeof price.amount !== 'number' || typeof price.currency !== 'string') {
      return ref
    }
    return {
      ...ref,
      purchasePrice: { amount: price.amount, currency: price.currency },
    }
  }

  function mapStore(store, catalog) {
    return {
      code: typeof store?.code === 'string' ? store.code : '',
      updatedAt: store?.updatedAt ?? null,
      source: store?.source ?? null,
      galaxy: store?.galaxy ?? null,
      shelves: flattenIds(store?.shelves).map((onlineItemId) =>
        mapShelfRef(onlineItemId, catalog),
      ),
      seeds: flattenIds(store?.seeds).map((onlineItemId) => mapShelfRef(onlineItemId, catalog)),
    }
  }

  function mapListing(listing, catalog) {
    const entries = (Array.isArray(listing?.entries) ? listing.entries : []).map((entry) => {
      const onlineItemId = entry?.onlineItemId
      const ref = mapItemRef(onlineItemId, catalog)
      return {
        ...ref,
        count: entry?.count ?? null,
        price: entry?.price ?? null,
        note: entry?.note ?? null,
        sold: entry?.sold ?? null,
        flags: Array.isArray(entry?.flags) ? entry.flags.slice() : [],
      }
    })
    return {
      code: typeof listing?.code === 'string' ? listing.code : '',
      updatedAt: listing?.updatedAt ?? null,
      source: listing?.source ?? null,
      price: listing?.price ?? null,
      entries,
    }
  }

  function attachPlanetItems(raw, catalog) {
    const attach = (entry) => ({
      ...entry,
      ...mapItemRef(entry?.onlineItemId, catalog),
    })
    return {
      ...raw,
      shelves: Array.isArray(raw.shelves) ? raw.shelves.map(attach) : [],
      seeds: Array.isArray(raw.seeds) ? raw.seeds.map(attach) : [],
      consign: Array.isArray(raw.consign) ? raw.consign.map(attach) : [],
    }
  }

  function findCatalogEntryByName(catalog, name) {
    const items = Array.isArray(catalog?.items) ? catalog.items : []
    const matches = items.filter((entry) => entry && entry.name === name)
    if (matches.length === 0) return null
    return (
      matches.find((entry) => entry.category === '植物' && entry.subcategory === '作物') ??
      matches[0]
    )
  }

  function buildCropDetails(boot, catalog) {
    return boot.crops.map((crop) => {
      const entry = findCatalogEntryByName(catalog, crop)
      const summary = boot.marketSummary?.[crop]
      return {
        name: crop,
        catalogId: entry?.id ?? null,
        icon: typeof entry?.icon === 'string' && entry.icon !== '' ? entry.icon : null,
        price: summary?.price ?? null,
        planetCount: summary?.planetCount ?? null,
        quoteCount: summary?.quoteCount ?? null,
      }
    })
  }

  function buildHotItems(boot, catalog) {
    const counts = new Map()
    for (const list of [boot.shopCounts, boot.seedCounts, boot.specialCounts]) {
      for (const item of Array.isArray(list) ? list : []) {
        if (!Number.isFinite(item?.onlineItemId) || !Number.isFinite(item?.count)) continue
        counts.set(item.onlineItemId, (counts.get(item.onlineItemId) ?? 0) + item.count)
      }
    }
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0] - right[0])
      .slice(0, HOT_ITEMS_LIMIT)
      .map(([onlineItemId, count]) => ({
        ...mapItemRef(onlineItemId, catalog),
        count,
      }))
  }

  function buildConsignItems(boot, catalog) {
    return (Array.isArray(boot.consignCounts) ? boot.consignCounts : [])
      .map((item) => ({
        ...mapItemRef(item.onlineItemId, catalog),
        count: item.planetCount,
        minPrice: item.minPrice,
      }))
      .sort(
        (left, right) =>
          right.count - left.count ||
          left.minPrice - right.minPrice ||
          left.onlineItemId - right.onlineItemId,
      )
  }

  async function overview(options = {}) {
    return liveCall({
      resource: 'overview',
      key: makeKey('overview'),
      refresh: readRefresh(options),
      run: async () => {
        const boot = await withSlot(() => source.fetchBoot())
        const warnings = []
        let catalog = null
        try {
          catalog = await loadCatalog()
        } catch {
          warnings.push('图鉴快照暂不可用，物品图标与名称可能缺失')
          log?.warn?.('online.gateway.warn', { resource: 'overview', warning: warnings[0] })
        }
        return {
          data: {
            gameDay: boot.gameDay,
            crops: boot.crops,
            cropNote: boot.cropNote,
            activePlanets: boot.activePlanets,
            cropDetails: buildCropDetails(boot, catalog),
            hotItems: buildHotItems(boot, catalog),
            consignItems: buildConsignItems(boot, catalog),
          },
          warnings,
        }
      },
    })
  }

  async function fetchMarketData(crop) {
    const quotesPromise = withSlot(() => source.fetchMarket(crop)).then(
      (value) => ({ ok: true, value }),
      (error) => ({ ok: false, error }),
    )
    const topsPromise = withSlot(() => source.fetchMarketTops()).then(
      (value) => ({ ok: true, value }),
      (error) => ({ ok: false, error }),
    )
    const [quotesOutcome, topsOutcome] = await Promise.all([quotesPromise, topsPromise])
    if (!quotesOutcome.ok) throw quotesOutcome.error

    const market = quotesOutcome.value
    const warnings = []
    let tops = []
    if (!topsOutcome.ok) {
      warnings.push(TOP_FAILED_WARNING)
    } else {
      const codes = topsOutcome.value
      const list =
        codes && typeof codes === 'object' ? codes[crop] : undefined
      if (Array.isArray(list)) tops = list.slice()
      else warnings.push(TOP_MISSING_WARNING)
    }
    for (const warning of warnings) {
      log?.warn?.('online.gateway.warn', { resource: 'market', warning })
    }
    return {
      data: {
        crop: typeof market?.crop === 'string' ? market.crop : crop,
        quotes: Array.isArray(market?.quotes) ? market.quotes : [],
        tops,
      },
      warnings,
    }
  }

  async function market(crop, options = {}) {
    const normalizedCrop = normalizeCrop(crop)
    return liveCall({
      resource: 'market',
      param: normalizedCrop,
      key: makeKey('market', encodeURIComponent(normalizedCrop)),
      refresh: readRefresh(options),
      run: () => fetchMarketData(normalizedCrop),
    })
  }

  async function shops(catalogId, options = {}) {
    const refresh = readRefresh(options)
    const { entry, onlineItemId, catalog } = await prepareItem(catalogId)
    return liveCall({
      resource: 'shops',
      param: onlineItemId,
      key: makeKey('shops', onlineItemId),
      refresh,
      run: async () => {
        const rows = await withSlot(() => source.fetchShops(onlineItemId))
        const stores = (Array.isArray(rows) ? rows : []).map((store) => mapStore(store, catalog))
        return {
          data: { item: requestItemShape(entry, onlineItemId), stores },
          warnings: [],
        }
      },
    })
  }

  async function shopList(options = {}) {
    const refresh = readRefresh(options)
    const page = normalizePage(options.page)
    return liveCall({
      resource: 'shops',
      page,
      key: makeKey('shops', 'list', page),
      refresh,
      run: async () => {
        const warnings = []
        let catalog = null
        try {
          catalog = await loadCatalog()
        } catch {
          warnings.push('图鉴快照暂不可用，物品图标与名称可能缺失')
          log?.warn?.('online.gateway.warn', { resource: 'shops', warning: warnings[0] })
        }
        const rows = await withSlot(() =>
          source.fetchShopList({ page, limit: SHOP_PAGE_SIZE }),
        )
        const stores = (Array.isArray(rows) ? rows : []).map((store) => mapStore(store, catalog))
        return {
          data: { stores, page, hasMore: stores.length >= SHOP_PAGE_SIZE },
          warnings,
        }
      },
    })
  }

  async function consign(catalogId, options = {}) {
    const refresh = readRefresh(options)
    const { entry, onlineItemId, catalog } = await prepareItem(catalogId)
    return liveCall({
      resource: 'consign',
      param: onlineItemId,
      key: makeKey('consign', onlineItemId),
      refresh,
      run: async () => {
        const rows = await withSlot(() => source.fetchConsign(onlineItemId))
        const listings = (Array.isArray(rows) ? rows : []).map((listing) =>
          mapListing(listing, catalog),
        )
        return {
          data: { item: requestItemShape(entry, onlineItemId), listings },
          warnings: [],
        }
      },
    })
  }

  async function blueprints(options = {}) {
    const opts = options && typeof options === 'object' ? options : {}
    const refresh = readRefresh(options)
    const query = normalizeQuery(opts.query)
    const page = normalizePage(opts.page)
    return liveCall({
      resource: 'blueprints',
      page,
      hasQuery: query !== '',
      key: makeKey('blueprints', page, encodeURIComponent(query)),
      refresh,
      run: async () => {
        const result = await withSlot(() => source.fetchBlueprints({ query, page }))
        return {
          data: {
            items: Array.isArray(result?.items) ? result.items : [],
            page: result?.page ?? page,
            totalPages: result?.totalPages ?? 0,
            total: result?.total ?? 0,
          },
          warnings: [],
        }
      },
    })
  }

  async function blueprint(id, options = {}) {
    const normalizedId = normalizeBlueprintId(id)
    return liveCall({
      resource: 'blueprint',
      param: normalizedId,
      key: makeKey('blueprint', encodeURIComponent(normalizedId)),
      refresh: readRefresh(options),
      run: async () => {
        const detail = await withSlot(() => source.fetchBlueprint(normalizedId))
        if (detail === null || detail === undefined) {
          throw new OnlineError('not-found', '未找到该蓝图')
        }
        return { data: { blueprint: detail }, warnings: [] }
      },
    })
  }

  async function planet(code, options = {}) {
    const normalizedCode = normalizePlanetCode(code)
    return liveCall({
      resource: 'planet',
      param: normalizedCode,
      key: makeKey('planet', normalizedCode),
      refresh: readRefresh(options),
      run: async () => {
        const raw = await withSlot(() => source.fetchPlanet(normalizedCode))
        if (!raw || raw.found === false) {
          const planetData = raw && raw.found === false ? { ...raw } : { code: normalizedCode, found: false }
          return { data: { planet: planetData }, warnings: [] }
        }
        const catalog = await loadCatalog()
        return { data: { planet: attachPlanetItems(raw, catalog) }, warnings: [] }
      },
    })
  }

  return { overview, market, shops, shopList, consign, blueprints, blueprint, planet }
}
