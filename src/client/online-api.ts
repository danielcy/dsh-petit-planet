/**
 * Client for the plugin host's online data routes under `/petit-planet/api`.
 *
 * Every method returns a discriminated envelope: `{ ok: true, ...hostFields }`
 * on success, or `{ ok: false, error, cached? }` on failure. Cacheable sections
 * keep a snapshot for 45 seconds, coalesce concurrent same-key requests, and
 * return the last good snapshot alongside an error when a refresh fails.
 */

import { writeClientLog } from './log'

export type OnlineErrorKind =
  | 'invalid'
  | 'not-mapped'
  | 'not-found'
  | 'unavailable'
  | 'server'
  | 'network'

export interface OnlineMeta {
  source: string
  fetchedAt: string
  stale?: boolean
  warnings?: string[]
}

export interface OnlineApiError {
  kind: OnlineErrorKind
  message: string
  status?: number
}

export interface OnlinePrice {
  amount: number
  currency: string
}

export interface Overview {
  gameDay: string
  crops: string[]
  cropNote: string
  activePlanets: number
  cropDetails?: CropDetail[]
  hotItems?: HotItem[]
  consignItems?: ConsignDirectoryItem[]
}

export interface CropDetail {
  name: string
  catalogId: string | null
  icon: string | null
  price: number | null
  planetCount: number | null
  quoteCount: number | null
}

export interface HotItem extends ShopShelf {
  count: number
}

export interface ConsignDirectoryItem extends ShopShelf {
  count: number
  minPrice: number
}

export interface MarketQuote {
  code: string
  price: number | null
  updatedAt: string | null
  source: string | null
}

export interface OnlineItem {
  catalogId: string
  title: string
  category: string
  subcategory: string
  isCrop: boolean
  onlineItemId: number | null
  available: boolean
}

export interface ShopShelf {
  onlineItemId: number | null
  catalogId: string | null
  title: string | null
  category: string | null
  subcategory?: string | null
  icon?: string | null
  purchasePrice?: OnlinePrice | null
}

export interface ShopStore {
  code: string
  updatedAt: string | null
  source: string | null
  shelves: ShopShelf[]
  seeds?: ShopShelf[]
  galaxy?: number | null
}

export interface Shops {
  item: OnlineItem | null
  stores: ShopStore[]
  page?: number
  hasMore?: boolean
}

export interface ConsignEntry {
  onlineItemId: number | null
  catalogId: string | null
  title: string | null
  subcategory?: string | null
  icon?: string | null
  count?: number | null
  price: number | null
  note?: string | null
  sold?: number | null
  flags: string[]
}

export interface ConsignListing {
  code: string
  updatedAt: string | null
  source: string | null
  price: number | null
  entries: ConsignEntry[]
}

export interface Consign {
  item: OnlineItem
  listings: ConsignListing[]
}

export interface BlueprintSummary {
  id: string
  title: string
  author: string
  tags: string[]
  summary: string
  thumbnailUrl: string | null
  stats: { views: number; likes: number; copies: number }
  createdAt: string | null
  code: string | null
}

export interface BlueprintDetail extends BlueprintSummary {
  description: string
  codes: string[]
}

/**
 * The host has emitted several planet payload variants during development;
 * keep the shape permissive so the client never rejects a newer host field.
 */
export interface PlanetDetail {
  code: string
  found: boolean
  public?: boolean
  pub?: boolean
  updatedAt?: string | null
  galaxyId?: string | null
  galaxy?: unknown
  spec?: unknown
  prices?: unknown
  price?: unknown
  shelves?: unknown
  shop?: unknown
  seeds?: unknown
  consign?: unknown
  consignAt?: string | null
  sources?: string[]
  [key: string]: unknown
}

export interface MappingMeta {
  generatedAt?: string
  snapshotAt?: string
  source?: string
  counts?: { matched?: number; unmatched?: number; ambiguous?: number }
  [key: string]: unknown
}

export interface OnlineRequestOptions {
  refresh?: boolean
}

export interface OnlineBlueprintsOptions extends OnlineRequestOptions {
  query?: string
  page?: number
}

export interface OnlineShopsOptions extends OnlineRequestOptions {
  page?: number
}

export interface OnlineItemsOptions {
  query?: string
  category?: string
  limit?: number
}

interface OverviewData {
  overview: Overview
  meta: OnlineMeta
}

interface MarketData {
  crop: string
  quotes: MarketQuote[]
  tops: string[]
  meta: OnlineMeta
}

interface ShopsData {
  item: OnlineItem | null
  stores: ShopStore[]
  page?: number
  hasMore?: boolean
  meta: OnlineMeta
}

interface ConsignData {
  item: OnlineItem
  listings: ConsignListing[]
  meta: OnlineMeta
}

interface BlueprintsData {
  items: BlueprintSummary[]
  page: number
  totalPages: number
  total: number
  meta: OnlineMeta
}

interface BlueprintData {
  blueprint: BlueprintDetail
  meta: OnlineMeta
}

interface PlanetData {
  planet: PlanetDetail
  meta: OnlineMeta
}

interface ItemsData {
  total: number
  items: OnlineItem[]
  mapping: MappingMeta
}

export type OnlineSuccess<T> = { ok: true } & T
export type OnlineFailure<T> = {
  ok: false
  error: OnlineApiError
  cached?: T
}
export type OnlineResult<T> = OnlineSuccess<T> | OnlineFailure<T>

export type OnlineOverviewResult = OnlineResult<OverviewData>
export type OnlineMarketResult = OnlineResult<MarketData>
export type OnlineShopsResult = OnlineResult<ShopsData>
export type OnlineConsignResult = OnlineResult<ConsignData>
export type OnlineBlueprintsResult = OnlineResult<BlueprintsData>
export type OnlineBlueprintResult = OnlineResult<BlueprintData>
export type OnlinePlanetResult = OnlineResult<PlanetData>
export type OnlineItemsResult = OnlineResult<ItemsData>

export interface OnlineApiClient {
  overview(options?: OnlineRequestOptions): Promise<OnlineOverviewResult>
  market(crop: string, options?: OnlineRequestOptions): Promise<OnlineMarketResult>
  shops(catalogId?: string, options?: OnlineShopsOptions): Promise<OnlineShopsResult>
  consign(catalogId: string, options?: OnlineRequestOptions): Promise<OnlineConsignResult>
  blueprints(options?: OnlineBlueprintsOptions): Promise<OnlineBlueprintsResult>
  blueprint(id: string, options?: OnlineRequestOptions): Promise<OnlineBlueprintResult>
  planet(code: string, options?: OnlineRequestOptions): Promise<OnlinePlanetResult>
  items(options?: OnlineItemsOptions): Promise<OnlineItemsResult>
}

export interface OnlineApiClientOptions {
  fetchImpl?: typeof fetch
  now?: () => number
  base?: string
  ttlMs?: number
}

const DEFAULT_BASE = '/petit-planet/api'
const DEFAULT_TTL_MS = 45_000
const ERROR_KINDS: ReadonlySet<string> = new Set([
  'invalid',
  'not-mapped',
  'not-found',
  'unavailable',
  'server',
  'network',
])

type Snapshot = Record<string, unknown>
type ParseResult = { ok: true; snapshot: Snapshot } | { ok: false }

type FetchOutcome =
  | { ok: true; snapshot: Snapshot }
  | { ok: false; error: OnlineApiError }

interface CacheEntry {
  at: number
  snapshot: Snapshot
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function withoutOk(body: Record<string, unknown>): Snapshot {
  const snapshot: Snapshot = {}
  for (const [key, value] of Object.entries(body)) {
    if (key !== 'ok') snapshot[key] = value
  }
  return snapshot
}

function parseError(raw: unknown, status: number, attachStatus: boolean): OnlineApiError {
  const kind: OnlineErrorKind =
    isRecord(raw) && typeof raw.kind === 'string' && ERROR_KINDS.has(raw.kind)
      ? (raw.kind as OnlineErrorKind)
      : 'server'
  const message =
    isRecord(raw) && typeof raw.message === 'string' && raw.message.trim()
      ? raw.message
      : `请求失败（${status}）`
  return attachStatus ? { kind, message, status } : { kind, message }
}

function serverError(status: number): OnlineApiError {
  return { kind: 'server', message: `请求失败（${status}）`, status }
}

function networkError(): OnlineApiError {
  return { kind: 'network', message: '无法连接到插件服务' }
}

function buildUrl(
  base: string,
  path: string,
  params: Array<[string, string | number | undefined]>,
  withRefresh: boolean,
): string {
  const query: string[] = []
  for (const [key, value] of params) {
    if (value === undefined) continue
    query.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  if (withRefresh) query.push('refresh=1')
  const suffix = query.length > 0 ? `?${query.join('&')}` : ''
  return `${base}/online/${path}${suffix}`
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

async function fetchEnvelope(
  fetchImpl: typeof fetch,
  url: string,
  parseSuccess: (body: Record<string, unknown>) => ParseResult,
): Promise<FetchOutcome> {
  let response: Response
  try {
    response = await fetchImpl(url, { credentials: 'same-origin' })
  } catch {
    return { ok: false, error: networkError() }
  }

  const status = response.status
  const httpOk =
    typeof response.ok === 'boolean' ? response.ok : status >= 200 && status < 300
  const body = await readJson(response)

  if (isRecord(body) && body.ok === true && httpOk) {
    const parsed = parseSuccess(body)
    if (parsed.ok) return { ok: true, snapshot: parsed.snapshot }
    return { ok: false, error: serverError(status) }
  }

  if (isRecord(body) && body.ok === false && isRecord(body.error)) {
    return { ok: false, error: parseError(body.error, status, !httpOk) }
  }

  if (!httpOk) return { ok: false, error: serverError(status) }
  return { ok: false, error: serverError(status) }
}

export function createOnlineApiClient(options: OnlineApiClientOptions = {}): OnlineApiClient {
  const fetchImpl =
    options.fetchImpl ??
    (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined)
  const now = options.now ?? (() => Date.now())
  const base = (options.base ?? DEFAULT_BASE).replace(/\/+$/, '')
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS

  const cache = new Map<string, CacheEntry>()
  const inFlight = new Map<string, Promise<OnlineResult<Snapshot>>>()

  async function runCached<T extends object>(
    section: string,
    cacheKey: string,
    url: string,
    refresh: boolean,
    parseSuccess: (body: Record<string, unknown>) => ParseResult,
  ): Promise<OnlineResult<T>> {
    if (!refresh) {
      const entry = cache.get(cacheKey)
      if (entry !== undefined) {
        const ageMs = now() - entry.at
        if (ageMs < ttlMs) {
          writeClientLog('info', 'online.client.cache.hit', { section, ageMs })
          return { ok: true, ...entry.snapshot } as unknown as OnlineResult<T>
        }
      }
    }

    const pending = inFlight.get(cacheKey)
    if (pending !== undefined) return (await pending) as unknown as OnlineResult<T>

    writeClientLog('info', 'online.client.request', {
      section,
      refresh,
      fromCache: false,
    })

    const promise = (async (): Promise<OnlineResult<Snapshot>> => {
      if (fetchImpl === undefined) {
        const cached = cache.get(cacheKey)
        writeClientLog('warn', 'online.client.fetch.fail', {
          section,
          kind: 'network',
          hasCached: cached !== undefined,
        })
        return cached !== undefined
          ? { ok: false, error: networkError(), cached: cached.snapshot }
          : { ok: false, error: networkError() }
      }

      const outcome = await fetchEnvelope(fetchImpl, url, parseSuccess)
      if (outcome.ok) {
        cache.set(cacheKey, { at: now(), snapshot: outcome.snapshot })
        return { ok: true, ...outcome.snapshot }
      }

      const cached = cache.get(cacheKey)
      writeClientLog('warn', 'online.client.fetch.fail', {
        section,
        kind: outcome.error.kind,
        hasCached: cached !== undefined,
      })
      return cached !== undefined
        ? { ok: false, error: outcome.error, cached: cached.snapshot }
        : { ok: false, error: outcome.error }
    })()

    inFlight.set(cacheKey, promise)
    try {
      return (await promise) as unknown as OnlineResult<T>
    } finally {
      if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey)
    }
  }

  const parseOverview = (body: Record<string, unknown>): ParseResult =>
    isRecord(body.overview) && isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parseMarket = (body: Record<string, unknown>): ParseResult =>
    typeof body.crop === 'string' && Array.isArray(body.quotes) && isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parseShops = (body: Record<string, unknown>): ParseResult =>
    (body.item === null || body.item === undefined || isRecord(body.item)) &&
    Array.isArray(body.stores) &&
    isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parseConsign = (body: Record<string, unknown>): ParseResult =>
    isRecord(body.item) && Array.isArray(body.listings) && isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parseBlueprints = (body: Record<string, unknown>): ParseResult =>
    Array.isArray(body.items) &&
    typeof body.page === 'number' &&
    typeof body.totalPages === 'number' &&
    typeof body.total === 'number' &&
    isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parseBlueprint = (body: Record<string, unknown>): ParseResult =>
    isRecord(body.blueprint) && isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parsePlanet = (body: Record<string, unknown>): ParseResult =>
    isRecord(body.planet) && isRecord(body.meta)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  const parseItems = (body: Record<string, unknown>): ParseResult =>
    typeof body.total === 'number' && Array.isArray(body.items) && isRecord(body.mapping)
      ? { ok: true, snapshot: withoutOk(body) }
      : { ok: false }

  return {
    overview(opts: OnlineRequestOptions = {}) {
      const refresh = opts.refresh === true
      const url = buildUrl(base, 'overview', [], refresh)
      return runCached<OverviewData>('overview', 'overview', url, refresh, parseOverview)
    },

    market(crop: string, opts: OnlineRequestOptions = {}) {
      const refresh = opts.refresh === true
      const value = String(crop ?? '')
      const url = buildUrl(base, 'market', [['crop', value]], refresh)
      return runCached<MarketData>('market', `market:${value}`, url, refresh, parseMarket)
    },

    shops(catalogId?: string, opts: OnlineShopsOptions = {}) {
      const refresh = opts.refresh === true
      const value = catalogId === undefined || catalogId === null ? '' : String(catalogId).trim()
      const page = opts.page ?? 1
      const params: Array<[string, string | number | undefined]> = value
        ? [['item', value]]
        : [['page', page]]
      const url = buildUrl(base, 'shops', params, refresh)
      const cacheKey = value ? `shops:${value}` : `shops:list:${page}`
      return runCached<ShopsData>('shops', cacheKey, url, refresh, parseShops)
    },

    consign(catalogId: string, opts: OnlineRequestOptions = {}) {
      const refresh = opts.refresh === true
      const value = String(catalogId ?? '')
      const url = buildUrl(
        base,
        'consign',
        [
          ['item', value],
          ['sort', 'new'],
        ],
        refresh,
      )
      return runCached<ConsignData>('consign', `consign:${value}`, url, refresh, parseConsign)
    },

    blueprints(opts: OnlineBlueprintsOptions = {}) {
      const refresh = opts.refresh === true
      const query = opts.query ?? ''
      const page = opts.page ?? 1
      const url = buildUrl(
        base,
        'blueprints',
        [
          ['q', query],
          ['page', page],
        ],
        refresh,
      )
      return runCached<BlueprintsData>(
        'blueprints',
        `blueprints:${JSON.stringify([query, page])}`,
        url,
        refresh,
        parseBlueprints,
      )
    },

    blueprint(id: string, opts: OnlineRequestOptions = {}) {
      const refresh = opts.refresh === true
      const value = String(id ?? '')
      const url = buildUrl(base, 'blueprint', [['id', value]], refresh)
      return runCached<BlueprintData>('blueprint', `blueprint:${value}`, url, refresh, parseBlueprint)
    },

    planet(code: string, opts: OnlineRequestOptions = {}) {
      const refresh = opts.refresh === true
      const normalized = String(code ?? '').trim().toUpperCase()
      const url = buildUrl(base, 'planet', [['code', normalized]], refresh)
      return runCached<PlanetData>('planet', `planet:${normalized}`, url, refresh, parsePlanet)
    },

    async items(opts: OnlineItemsOptions = {}) {
      const query = opts.query ?? ''
      const params: Array<[string, string | number | undefined]> = [['q', query]]
      if (opts.category !== undefined && opts.category !== '') {
        params.push(['category', opts.category])
      }
      if (opts.limit !== undefined && opts.limit !== null) {
        params.push(['limit', opts.limit])
      }
      const url = buildUrl(base, 'items', params, false)
      writeClientLog('info', 'online.client.request', {
        section: 'items',
        refresh: false,
        fromCache: false,
      })

      if (fetchImpl === undefined) {
        const error = networkError()
        writeClientLog('warn', 'online.client.fetch.fail', {
          section: 'items',
          kind: error.kind,
          hasCached: false,
        })
        return { ok: false, error }
      }

      const outcome = await fetchEnvelope(fetchImpl, url, parseItems)
      if (outcome.ok) {
        return { ok: true, ...outcome.snapshot } as OnlineItemsResult
      }
      writeClientLog('warn', 'online.client.fetch.fail', {
        section: 'items',
        kind: outcome.error.kind,
        hasCached: false,
      })
      return { ok: false, error: outcome.error }
    },
  }
}
