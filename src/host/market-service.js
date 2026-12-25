/**
 * 好星友市集 read service.
 *
 * A thin, in-memory TTL cache in front of the official market source. It never
 * talks HTTP itself: reads go through `auth.runRead(fn(token))` and the source
 * returns normalized data without `meta`; this service adds `meta`
 * (`fetchedAt`, `stale`, `warnings`).
 *
 * Security: tokens, cookies and raw upstream bodies never enter logs or errors.
 * Only `op`, key parts (type / filterItemId / query / offset / limit),
 * `refresh`, outcome, duration, error kind and counts are logged.
 */

import { log as hostLog } from './log.js'

const DEFAULT_TTL = Object.freeze({ home: 60_000, list: 60_000, options: 300_000 })
const OPTIONS_LIMIT = 10
const ANONYMOUS_IDENTITY = 'anonymous'

const ERROR_KINDS = new Set(['auth', 'invalid', 'not-found', 'conflict', 'unavailable', 'server'])

function createClock(now) {
  return () => {
    const value = typeof now === 'function' ? now() : now
    if (value instanceof Date) return value.getTime()
    const ms = Number(value)
    return Number.isFinite(ms) ? ms : Date.now()
  }
}

function resolveTtl(ttlMs) {
  const ttl = { ...DEFAULT_TTL }
  if (typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs >= 0) {
    return { home: ttlMs, list: ttlMs, options: ttlMs }
  }
  if (ttlMs && typeof ttlMs === 'object') {
    for (const op of ['home', 'list', 'options']) {
      const value = ttlMs[op]
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) ttl[op] = value
    }
    const optionsValue = ttlMs.filterOptions
    if (typeof optionsValue === 'number' && Number.isFinite(optionsValue) && optionsValue >= 0) {
      ttl.options = optionsValue
    }
  }
  return ttl
}

function makeCacheKey(identity, op, parts) {
  return JSON.stringify([identity, op, parts])
}

function responseFromEntry(entry) {
  return {
    data: entry.data,
    meta: {
      fetchedAt: entry.fetchedAt,
      stale: entry.stale,
      warnings: entry.warnings.map((warning) => ({ ...warning })),
    },
  }
}

function normalizeError(error) {
  if (error && error.name === 'MarketError' && ERROR_KINDS.has(error.kind)) return error
  const normalized = new Error('好星友市集服务异常，请稍后重试')
  normalized.name = 'MarketError'
  normalized.kind = 'server'
  return normalized
}

function warningFromError(error) {
  const warning = { kind: error.kind, message: error.message }
  if (error.kind === 'auth') {
    warning.needsBinding = true
    if (error.reason !== undefined) warning.reason = error.reason
  }
  return warning
}

/**
 * @param {{
 *   auth: {
 *     runRead: (fn: (token: string) => Promise<unknown>) => Promise<unknown>,
 *     status?: () =>
 *       | { accountKey?: string }
 *       | undefined
 *       | Promise<{ accountKey?: string } | undefined>,
 *     invalidate?: () => void,
 *   },
 *   source: {
 *     home: (token: string) => Promise<unknown>,
 *     list: (token: string, params: { type: string, filterItemId: number }) => Promise<unknown>,
 *     filterOptions: (token: string, params: { type: string, query: string, offset: number, limit: number }) => Promise<unknown>,
 *   },
 *   now?: () => number,
 *   log?: { info?: Function, warn?: Function, error?: Function },
 *   ttlMs?: number | { home?: number, list?: number, options?: number },
 * }} input
 */
export function createMarketService({ auth, source, now = Date.now, log = hostLog, ttlMs } = {}) {
  const clock = createClock(now)
  const logger = log ?? hostLog
  const ttl = resolveTtl(ttlMs)
  /** @type {Map<string, { data: unknown, fetchedAtMs: number, fetchedAt: string, stale: boolean, warnings: Array<Record<string, unknown>> }>} */
  const cache = new Map()
  /** @type {Map<string, Promise<{ entry: any, outcome: 'fresh' | 'stale' }>>} */
  const inflight = new Map()
  let generation = 0

  function emit(level, event, fields) {
    const fn = logger?.[level]
    if (typeof fn === 'function') fn(event, fields)
  }

  function emitRequest(op, parts, refresh, outcome, startedAt) {
    emit('info', 'market.service.request', {
      op,
      ...parts,
      refresh,
      outcome,
      ms: Math.max(0, Math.round(clock() - startedAt)),
    })
  }

  function invokeSource(op, parts, token) {
    if (op === 'home') return source.home(token)
    if (op === 'list') return source.list(token, { type: parts.type, filterItemId: parts.filterItemId })
    return source.filterOptions(token, {
      type: parts.type,
      query: parts.query,
      offset: parts.offset,
      limit: parts.limit,
    })
  }

  async function identity() {
    try {
      // `status()` is async under the frozen contract; `await` also tolerates
      // legacy/sync fakes in tests or older callers.
      const status = await auth?.status?.()
      const key = status?.accountKey
      if (key !== undefined && key !== null && key !== '') return String(key)
    } catch {
      // Status problems (including rejected async status promises) must not
      // break reads; fall back to the shared anonymous identity.
    }
    return ANONYMOUS_IDENTITY
  }

  async function runTask(key, gen, op, parts) {
    try {
      const raw = await auth.runRead((token) => invokeSource(op, parts, token))
      const fetchedAtMs = clock()
      const entry = {
        data: raw,
        fetchedAtMs,
        fetchedAt: new Date(fetchedAtMs).toISOString(),
        stale: false,
        warnings: [],
      }
      if (gen === generation) cache.set(key, entry)
      return { entry, outcome: 'fresh' }
    } catch (error) {
      const normalized = normalizeError(error)
      // A read that started before invalidate() must never read or write the
      // newer generation's cache entry.
      const cached = gen === generation ? cache.get(key) : undefined
      if (cached) {
        const warning = warningFromError(normalized)
        const entry = {
          data: cached.data,
          fetchedAtMs: cached.fetchedAtMs,
          fetchedAt: cached.fetchedAt,
          stale: true,
          warnings: [...cached.warnings, warning],
        }
        cache.set(key, entry)
        emit('warn', 'market.service.stale', {
          op,
          reason: normalized.reason ?? normalized.kind,
          hasAuthWarning: warning.kind === 'auth',
        })
        return { entry, outcome: 'stale' }
      }
      throw normalized
    }
  }

  async function read(op, parts, { refresh } = {}) {
    const flag = Boolean(refresh)
    const startedAt = clock()
    // Await the account identity before computing the cache key or touching
    // the in-flight map, so async `auth.status()` still isolates accounts.
    const key = makeCacheKey(await identity(), op, parts)

    // A concurrent same-key call — including a refresh race — joins the one
    // in-flight read, even if a warm cache entry exists.
    let task = inflight.get(key)
    const joined = Boolean(task)
    if (!task) {
      const cached = cache.get(key)
      if (!flag && cached && clock() - cached.fetchedAtMs < ttl[op]) {
        emitRequest(op, parts, flag, 'cache', startedAt)
        return responseFromEntry(cached)
      }
      const gen = generation
      task = runTask(key, gen, op, parts)
      inflight.set(key, task)
      const cleanup = () => {
        if (inflight.get(key) === task) inflight.delete(key)
      }
      task.then(cleanup, cleanup)
    }

    try {
      const outcome = await task
      emitRequest(op, parts, flag, joined ? 'merged' : outcome.outcome, startedAt)
      return responseFromEntry(outcome.entry)
    } catch (error) {
      const normalized = normalizeError(error)
      emitRequest(op, parts, flag, 'error', startedAt)
      emit('error', 'market.service.error', {
        op,
        kind: normalized.kind,
        hasOldData: Boolean(cache.get(key)),
      })
      throw normalized
    }
  }

  async function home({ refresh } = {}) {
    return read('home', {}, { refresh })
  }

  async function list({ type, filterItemId, refresh } = {}) {
    const parts = { type: type ?? null, filterItemId: filterItemId ?? 0 }
    return read('list', parts, { refresh })
  }

  async function filterOptions({ type, query, offset, refresh } = {}) {
    const parts = {
      type: type ?? null,
      query: query ?? '',
      offset: offset ?? 0,
      limit: OPTIONS_LIMIT,
    }
    return read('options', parts, { refresh })
  }

  function invalidate() {
    const cleared = cache.size
    cache.clear()
    inflight.clear()
    generation += 1
    try {
      if (typeof auth?.invalidate === 'function') auth.invalidate()
    } catch {
      // The service cache is already cleared; never let auth cleanup failure
      // keep stale service data reachable.
    }
    emit('info', 'market.service.invalidate', { cleared })
    return cleared
  }

  return { home, list, filterOptions, invalidate }
}
