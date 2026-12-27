/**
 * Client for the plugin host's 好星友市集 routes under
 * `/petit-planet/api/haoxingyou`.
 *
 * Every method unwraps the host envelope into a discriminated result. Read
 * calls keep the last successful payload in process memory and fall back to it
 * (as stale data with an appended warning) when the host cannot be reached;
 * publish preview/publish never cache. No direct official or xbgdtool calls,
 * no web storage, and no tokens pass through this layer.
 */

import { writeClientLog } from './log'

export type MarketWarningKind = 'auth' | 'unavailable' | 'server' | 'invalid' | 'conflict'
export type MarketWarning = {
  kind: MarketWarningKind
  message: string
  needsBinding?: true
  reason?: 'unbound' | 'incomplete' | 'expired'
}

export type MarketMeta = {
  fetchedAt: string
  stale: boolean
  warnings: MarketWarning[]
}

export type MarketItem = {
  itemId: string
  name: string
  iconUrl: string
  price: number | null
  priceMultiplier: number | null
  categoryName: string
  categoryL1: string
  categoryL2: string
}

export type MarketCountdown = {
  remainSeconds: number
  refreshStart: string | null
  refreshEnd: string | null
  serverTime: string | null
}

export type MarketVisitCode = {
  available: boolean
  code: string | null
  remainSeconds: number
}

export type MarketHome = {
  player: { uid: string; nickname: string; avatar: string }
  crops: MarketItem[]
  seeds: MarketItem[]
  goods: MarketItem[]
  countdowns: {
    crop: MarketCountdown
    seed: MarketCountdown
    goods: MarketCountdown
    weekly: MarketCountdown
  }
  visitCode: MarketVisitCode
  timezone: string
  flags: { cropPriceFromMuip: boolean; cropPriceFromMarketPool: boolean }
  lastSaveTime: string | null
  meta: MarketMeta
}

export type MarketType = 'Crop' | 'Seed' | 'Goods'

export type MarketListEntry = {
  publishId: string
  batchId: string
  publisher: { uid: string; nickname: string; avatar: string }
  item: MarketItem
  visitCode: MarketVisitCode
  stalePeriod: { remainSeconds: number; expireAt: string | null }
}

export type MarketList = {
  type: MarketType
  entries: MarketListEntry[]
  pageSize: number
  curBatchId: string
  prevBatchId: string | null
  curRefreshEndTime: string | null
  meta: MarketMeta
}

export type MarketOptions = {
  type: MarketType
  items: { itemId: string; name: string }[]
  offset: number
  hasMore: boolean
  meta: MarketMeta
}

export type MarketPublishTargetId =
  | 'official-crops'
  | 'official-seeds'
  | 'official-goods'
  | 'xbgdtool'

export type MarketPublishTargetCounts = {
  prices: number
  seeds: number
  shop: number
}

export type MarketPublishTarget = {
  id: MarketPublishTargetId
  label: string
  available: boolean
  reason?: string
  count: number
  names: string[]
  counts?: MarketPublishTargetCounts
}

export type MarketPublishSkipped = {
  name: string
  type: 'crop' | 'seed' | 'good'
  reason: string
}

export type MarketPublishPreview = {
  planId: string
  expiresAt: string
  withVisitCode: boolean
  shareSanha: true
  code: string | null
  targets: MarketPublishTarget[]
  skipped: MarketPublishSkipped[]
  warnings: string[]
}

export type MarketPublishTargetResultStatus = 'success' | 'failed' | 'unknown'

export type MarketPublishTargetResult = {
  id: MarketPublishTargetId
  label: string
  status: MarketPublishTargetResultStatus
  message: string
  counts?: MarketPublishTargetCounts
  skipped?: MarketPublishSkipped[]
  remoteIds?: string[]
}

/** Host router naming for the same publish result shape. */
export type MarketTargetResult = MarketPublishTargetResult
export type MarketTargetId = MarketPublishTargetId

export type MarketClientErrorKind =
  | 'auth'
  | 'invalid'
  | 'not-found'
  | 'conflict'
  | 'unavailable'
  | 'server'

export type MarketClientError = {
  kind: MarketClientErrorKind
  message: string
  needsBinding?: true
  reason?: 'unbound' | 'incomplete' | 'expired'
}

export type MarketClientResult<T> =
  | { ok: true; data: T; fromCache: boolean }
  | { ok: false; error: MarketClientError }

export type MarketHomeOptions = { refresh?: boolean }

export type MarketListOptions = {
  type: MarketType
  filterItemId?: number
  refresh?: boolean
}

export type MarketOptionsOptions = {
  type: MarketType
  query?: string
  offset?: number
  refresh?: boolean
}

export type MarketPublishInput = {
  planId: string
  targets?: MarketPublishTargetId[]
}

export type MarketClientApi = {
  home(opts?: MarketHomeOptions): Promise<MarketClientResult<MarketHome>>
  list(opts: MarketListOptions): Promise<MarketClientResult<MarketList>>
  options(opts: MarketOptionsOptions): Promise<MarketClientResult<MarketOptions>>
  previewPublish(): Promise<MarketClientResult<MarketPublishPreview>>
  publish(
    input: MarketPublishInput,
  ): Promise<MarketClientResult<{ results: MarketTargetResult[] }>>
  invalidate(): void
}

export type MarketApiClientOptions = {
  fetchImpl?: typeof fetch
  baseUrl?: string
}

const CLIENT_ERROR_KINDS: ReadonlySet<string> = new Set([
  'auth',
  'invalid',
  'not-found',
  'conflict',
  'unavailable',
  'server',
])
const AUTH_REASONS: ReadonlySet<string> = new Set(['unbound', 'incomplete', 'expired'])

type RawOutcome =
  | { ok: true; body: Record<string, unknown>; status: number }
  | { ok: false; error: MarketClientError; status: number }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function buildUrl(
  base: string,
  path: string,
  params: Array<[string, string | undefined]>,
  refresh: boolean,
): string {
  const query: string[] = []
  for (const [key, value] of params) {
    if (value === undefined) continue
    query.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
  }
  if (refresh) query.push('refresh=1')
  const suffix = query.length > 0 ? `?${query.join('&')}` : ''
  return `${base}/haoxingyou/${path}${suffix}`
}

function defaultMessage(kind: MarketClientErrorKind, status: number): string {
  switch (kind) {
    case 'auth':
      return '绑定信息已失效，请重新绑定'
    case 'invalid':
      return '请求参数有误'
    case 'not-found':
      return '未找到请求的数据'
    case 'conflict':
      return '数据已发生变化，请刷新后重试'
    case 'unavailable':
      return '服务暂时不可用，请稍后重试'
    case 'server':
      return `请求失败（${status}）`
  }
}

function kindFromStatus(status: number): MarketClientErrorKind {
  switch (status) {
    case 401:
      return 'auth'
    case 400:
      return 'invalid'
    case 404:
      return 'not-found'
    case 409:
      return 'conflict'
    case 503:
      return 'unavailable'
    default:
      return 'server'
  }
}

function withAuthFields(error: MarketClientError, raw: Record<string, unknown>): void {
  if (error.kind !== 'auth') return
  error.needsBinding = true
  if (typeof raw.reason === 'string' && AUTH_REASONS.has(raw.reason)) {
    error.reason = raw.reason as NonNullable<MarketClientError['reason']>
  }
}

function statusError(status: number): MarketClientError {
  const kind = kindFromStatus(status)
  const error: MarketClientError = { kind, message: defaultMessage(kind, status) }
  withAuthFields(error, {})
  return error
}

function networkError(): MarketClientError {
  return { kind: 'unavailable', message: '网络请求失败，请稍后重试' }
}

function envelopeError(raw: Record<string, unknown>, status: number): MarketClientError {
  const kind: MarketClientErrorKind =
    typeof raw.kind === 'string' && CLIENT_ERROR_KINDS.has(raw.kind)
      ? (raw.kind as MarketClientErrorKind)
      : 'server'
  const message =
    typeof raw.message === 'string' && raw.message.trim().length > 0
      ? raw.message
      : defaultMessage(kind, status)
  const error: MarketClientError = { kind, message }
  withAuthFields(error, raw)
  return error
}

function isFallbackError(error: MarketClientError): boolean {
  return error.kind === 'auth' || error.kind === 'unavailable' || error.kind === 'server'
}

function warningFromError(error: MarketClientError): MarketWarning {
  const warning: MarketWarning = {
    kind: error.kind as MarketWarningKind,
    message: error.message,
  }
  if (error.kind === 'auth') {
    warning.needsBinding = true
    if (error.reason !== undefined) warning.reason = error.reason
  }
  return warning
}

type CacheEntry = {
  op: 'home' | 'list' | 'options'
  logKey: string
  data: { meta: MarketMeta }
}

export function createMarketApiClient(
  options: MarketApiClientOptions = {},
): MarketClientApi {
  const fetchImpl =
    options.fetchImpl ??
    (typeof globalThis.fetch === 'function'
      ? globalThis.fetch.bind(globalThis)
      : undefined)
  const base = (options.baseUrl ?? '/petit-planet/api').replace(/\/+$/, '')
  const cache = new Map<string, CacheEntry>()

  async function request(url: string, init?: RequestInit): Promise<RawOutcome> {
    if (fetchImpl === undefined) {
      return { ok: false, error: networkError(), status: 0 }
    }
    let response: Response
    try {
      response = await fetchImpl(url, init)
    } catch {
      return { ok: false, error: networkError(), status: 0 }
    }
    const status = typeof response.status === 'number' ? response.status : 200
    const httpOk =
      typeof response.ok === 'boolean' ? response.ok : status >= 200 && status < 300
    let body: unknown
    let parsed = false
    try {
      body = await response.json()
      parsed = true
    } catch {
      parsed = false
    }
    if (!httpOk) {
      if (parsed && isRecord(body) && isRecord(body.error)) {
        return { ok: false, error: envelopeError(body.error, status), status }
      }
      return { ok: false, error: statusError(status), status }
    }
    if (!parsed) {
      return { ok: false, error: statusError(status), status }
    }
    if (isRecord(body) && body.ok === false) {
      if (isRecord(body.error)) {
        return { ok: false, error: envelopeError(body.error, status), status }
      }
      return { ok: false, error: statusError(status), status }
    }
    if (!isRecord(body) || body.ok !== true) {
      return { ok: false, error: statusError(status), status }
    }
    return { ok: true, body, status }
  }

  function get(
    path: string,
    params: Array<[string, string | undefined]>,
    refresh: boolean,
  ): Promise<RawOutcome> {
    return request(buildUrl(base, path, params, refresh), {
      credentials: 'same-origin',
    })
  }

  function post(path: string, payload: unknown): Promise<RawOutcome> {
    return request(`${base}/haoxingyou/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
    })
  }

  function errorLogFields(
    op: string,
    kind: MarketClientErrorKind,
    status: number,
  ): { op: string; kind: MarketClientErrorKind; status: number | undefined } {
    return { op, kind, status: status > 0 ? status : undefined }
  }

  async function readWithCache<T extends { meta: MarketMeta }>(
    op: 'home' | 'list' | 'options',
    refresh: boolean,
    cacheKey: string,
    logKey: string,
    run: () => Promise<RawOutcome>,
    extract: (body: Record<string, unknown>) => T | null,
  ): Promise<MarketClientResult<T>> {
    const started = Date.now()
    const outcome = await run()
    const ms = Math.max(0, Date.now() - started)
    if (outcome.ok) {
      const data = extract(outcome.body)
      if (data !== null) {
        cache.set(cacheKey, { op, logKey, data })
        writeClientLog('info', 'market.client.cache', {
          op,
          key: logKey,
          result: 'store',
        })
        writeClientLog('info', 'market.client.request', {
          op,
          refresh,
          outcome: 'ok',
          ms,
          fromCache: false,
        })
        return { ok: true, data, fromCache: false }
      }
    }
    const error = outcome.ok ? statusError(outcome.status) : outcome.error
    writeClientLog('warn', 'market.client.error', errorLogFields(op, error.kind, outcome.status))
    if (isFallbackError(error)) {
      const cached = cache.get(cacheKey)
      if (cached !== undefined) {
        writeClientLog('info', 'market.client.cache', {
          op,
          key: logKey,
          result: 'hit',
        })
        writeClientLog('warn', 'market.client.cache', {
          op,
          key: logKey,
          result: 'fallback',
        })
        const warnings = Array.isArray(cached.data.meta.warnings)
          ? cached.data.meta.warnings
          : []
        const staleData = {
          ...cached.data,
          meta: {
            ...cached.data.meta,
            stale: true,
            warnings: [...warnings, warningFromError(error)],
          },
        } as T
        writeClientLog('warn', 'market.client.request', {
          op,
          refresh,
          outcome: 'stale',
          ms,
          fromCache: true,
        })
        return { ok: true, data: staleData, fromCache: true }
      }
    }
    writeClientLog('warn', 'market.client.request', {
      op,
      refresh,
      outcome: 'error',
      ms,
      fromCache: false,
    })
    return { ok: false, error }
  }

  async function runWrite<T>(
    op: 'preview' | 'publish',
    run: () => Promise<RawOutcome>,
    extract: (body: Record<string, unknown>) => T | null,
  ): Promise<MarketClientResult<T>> {
    const started = Date.now()
    const outcome = await run()
    const ms = Math.max(0, Date.now() - started)
    if (outcome.ok) {
      const data = extract(outcome.body)
      if (data !== null) {
        writeClientLog('info', 'market.client.request', {
          op,
          outcome: 'ok',
          ms,
          fromCache: false,
        })
        return { ok: true, data, fromCache: false }
      }
    }
    const error = outcome.ok ? statusError(outcome.status) : outcome.error
    writeClientLog('warn', 'market.client.error', errorLogFields(op, error.kind, outcome.status))
    writeClientLog('warn', 'market.client.request', {
      op,
      outcome: 'error',
      ms,
      fromCache: false,
    })
    return { ok: false, error }
  }

  function validHome(data: unknown): MarketHome | null {
    return isRecord(data) && isRecord(data.meta) ? (data as unknown as MarketHome) : null
  }

  function validList(data: unknown): MarketList | null {
    return isRecord(data) && isRecord(data.meta) ? (data as unknown as MarketList) : null
  }

  function validOptions(data: unknown): MarketOptions | null {
    return isRecord(data) && isRecord(data.meta) ? (data as unknown as MarketOptions) : null
  }

  function validPreview(data: unknown): MarketPublishPreview | null {
    if (
      !isRecord(data) ||
      typeof data.planId !== 'string' ||
      typeof data.expiresAt !== 'string' ||
      data.shareSanha !== true ||
      !Array.isArray(data.targets) ||
      !Array.isArray(data.skipped) ||
      !Array.isArray(data.warnings)
    ) {
      return null
    }
    return data as unknown as MarketPublishPreview
  }

  function readHome(refresh: boolean): Promise<MarketClientResult<MarketHome>> {
    return readWithCache<MarketHome>(
      'home',
      refresh,
      'home',
      'home',
      () => get('home', [], refresh),
      (body) => validHome(body.home),
    )
  }

  function readList(opts: MarketListOptions): Promise<MarketClientResult<MarketList>> {
    const refresh = opts.refresh === true
    const filterItemId = opts.filterItemId ?? 0
    const logKey = `list:${opts.type}:${filterItemId}`
    return readWithCache<MarketList>(
      'list',
      refresh,
      JSON.stringify(['list', opts.type, filterItemId]),
      logKey,
      () =>
        get(
          'list',
          [
            ['type', String(opts.type)],
            ['filterItemId', String(filterItemId)],
          ],
          refresh,
        ),
      (body) => validList(body.list),
    )
  }

  function readOptions(opts: MarketOptionsOptions): Promise<MarketClientResult<MarketOptions>> {
    const refresh = opts.refresh === true
    const query = opts.query ?? ''
    const offset = opts.offset ?? 0
    const logKey = `options:${opts.type}:${offset}:hasQuery=${query.length > 0}`
    return readWithCache<MarketOptions>(
      'options',
      refresh,
      JSON.stringify(['options', opts.type, query, offset]),
      logKey,
      () =>
        get(
          'options',
          [
            ['type', String(opts.type)],
            ['q', query],
            ['offset', String(offset)],
          ],
          refresh,
        ),
      (body) => validOptions(body.options),
    )
  }

  function previewPublish(): Promise<MarketClientResult<MarketPublishPreview>> {
    return runWrite<MarketPublishPreview>(
      'preview',
      () => post('publish/preview', {}),
      (body) => validPreview(body.preview),
    )
  }

  function publish(
    input: MarketPublishInput,
  ): Promise<MarketClientResult<{ results: MarketTargetResult[] }>> {
    return runWrite<{ results: MarketTargetResult[] }>(
      'publish',
      () =>
        post('publish', {
          planId: input.planId,
          targets: input.targets,
        }),
      (body) =>
        Array.isArray(body.results)
          ? { results: body.results as MarketTargetResult[] }
          : null,
    )
  }

  return {
    home(opts: MarketHomeOptions = {}) {
      return readHome(opts.refresh === true)
    },
    list(opts: MarketListOptions) {
      return readList(opts)
    },
    options(opts: MarketOptionsOptions) {
      return readOptions(opts)
    },
    previewPublish,
    publish,
    invalidate() {
      for (const entry of cache.values()) {
        writeClientLog('info', 'market.client.cache', {
          op: entry.op,
          key: entry.logKey,
          result: 'clear',
        })
      }
      cache.clear()
    },
  }
}
