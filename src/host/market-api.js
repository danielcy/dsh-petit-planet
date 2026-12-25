// Host 好星友市集 API router.
//
// Pure request handling: the caller supplies method, route (the subpath after
// /haoxingyou/), url and an already-parsed JSON body, and gets back
// { status, body }. All data access goes through the injected service / publish
// objects; this module touches no login, binding, token or network state, and
// never copies raw upstream diagnostics into the envelope or logs.

import { log as hostLog } from './log.js'

const READ_ROUTES = new Set(['home', 'list', 'options'])
const TYPES = new Set(['Crop', 'Seed', 'Goods'])
const TARGET_IDS = new Set(['official-crops', 'official-seeds', 'official-goods', 'xbgdtool'])

const STATUS_BY_KIND = {
  auth: 401,
  invalid: 400,
  'not-found': 404,
  conflict: 409,
  unavailable: 503,
  server: 500,
}

const AUTH_REASONS = new Set(['unbound', 'incomplete', 'expired'])

const DEFAULT_ERROR_MESSAGES = {
  auth: '请重新绑定账号后再试',
  invalid: '请求参数不合法',
  'not-found': '未找到对应内容',
  conflict: '当前状态已变化，请重试',
  unavailable: '市集服务暂时不可用，请稍后重试',
  server: '插件内部错误',
}

function normalizeRoute(route) {
  let value = typeof route === 'string' ? route : ''
  value = value.replace(/^\/+/, '')
  if (value === 'haoxingyou') value = ''
  else if (value.startsWith('haoxingyou/')) value = value.slice('haoxingyou/'.length)
  return value
}

function queryParams(url) {
  try {
    if (url instanceof URLSearchParams) return url
    if (typeof url === 'string') return new URL(url, 'http://127.0.0.1').searchParams
    if (url && typeof url === 'object' && typeof url.search === 'string') {
      return new URLSearchParams(url.search)
    }
  } catch {
    // A malformed URL is treated as having no query rather than crashing.
  }
  return new URLSearchParams()
}

function parseRefresh(params) {
  const raw = params.get('refresh')
  return raw === '1' || raw === 'true'
}

function parseNonNegativeInteger(raw, { allowBlank = false } = {}) {
  if (raw === null || raw === undefined) return { ok: true, value: 0 }
  if (allowBlank && raw === '') return { ok: true, value: 0 }
  if (!/^\d+$/.test(raw)) return { ok: false }
  const value = Number(raw)
  if (!Number.isSafeInteger(value)) return { ok: false }
  return { ok: true, value }
}

function mergeMeta(result) {
  if (result && typeof result === 'object' && 'data' in result) {
    const meta = result.meta ?? result.data?.meta ?? null
    return { ...(result.data ?? {}), meta }
  }
  return result
}

function isStale(payload) {
  return payload?.meta?.stale === true
}

function isPlainBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body)
}

function countStatus(results, status) {
  return results.filter((result) => result?.status === status).length
}

function isMarketError(error) {
  return (
    error?.name === 'MarketError' &&
    typeof error.kind === 'string' &&
    Object.hasOwn(STATUS_BY_KIND, error.kind)
  )
}

/**
 * Whitelist the fields that may cross the HTTP boundary. Diagnostics such as
 * retcode/status/uncertain, tokens and raw upstream bodies stay out.
 */
function marketErrorEnvelope(error) {
  const kind = error.kind
  const message =
    typeof error.message === 'string' && error.message.trim() !== ''
      ? error.message
      : DEFAULT_ERROR_MESSAGES[kind]
  const envelope = { kind, message }
  if (kind === 'auth') {
    envelope.needsBinding = true
    if (AUTH_REASONS.has(error.reason)) envelope.reason = error.reason
  }
  return envelope
}

/**
 * @param {{ service: object, publish: object, log?: object, now?: () => number }} deps
 * @returns {(request: { method?: string, route?: string, url?: URL | string | URLSearchParams, body?: unknown }) => Promise<{ status: number, body: object }>}
 */
export function createMarketRouter({ service, publish, log = hostLog, now } = {}) {
  const clock = typeof now === 'function' ? now : Date.now
  const logger = log ?? hostLog

  function emit(level, event, fields) {
    const fn = logger?.[level]
    if (typeof fn === 'function') fn.call(logger, event, fields)
  }

  async function handle(request = {}) {
    const { method, route, url, body } = request ?? {}
    const startedAt = clock()
    const routeName = normalizeRoute(route)
    const params = queryParams(url)
    const refresh = READ_ROUTES.has(routeName) ? parseRefresh(params) : false
    const methodName = typeof method === 'string' ? method : ''

    function finish(status, payload, outcome, kind) {
      if (kind) {
        const fields = { route: routeName, kind, status }
        if (kind === 'server') emit('error', 'market.api.error', fields)
        else emit('warn', 'market.api.error', fields)
      }
      emit('info', 'market.api.request', {
        method: methodName,
        route: routeName,
        status,
        outcome,
        durationMs: Math.max(0, clock() - startedAt),
        refresh,
      })
      return { status, body: payload }
    }

    function invalid(message) {
      return finish(400, { ok: false, error: { kind: 'invalid', message } }, 'error', 'invalid')
    }

    try {
      if (READ_ROUTES.has(routeName)) {
        if (methodName !== 'GET') return invalid('该接口仅支持 GET')
        if (routeName === 'home') {
          const result = await service.home({ refresh })
          const home = mergeMeta(result)
          return finish(200, { ok: true, home }, isStale(home) ? 'stale' : 'ok')
        }
        const type = params.get('type')
        if (!TYPES.has(type)) return invalid('type 仅支持 Crop、Seed、Goods')
        if (routeName === 'list') {
          const filterItemId = parseNonNegativeInteger(params.get('filterItemId'), {
            allowBlank: true,
          })
          if (!filterItemId.ok) return invalid('filterItemId 应为非负整数')
          const result = await service.list({ type, filterItemId: filterItemId.value, refresh })
          const list = mergeMeta(result)
          return finish(200, { ok: true, list }, isStale(list) ? 'stale' : 'ok')
        }
        const offset = parseNonNegativeInteger(params.get('offset'))
        if (!offset.ok) return invalid('offset 应为非负整数')
        const query = params.get('q') ?? ''
        const result = await service.filterOptions({ type, query, offset: offset.value, refresh })
        const options = mergeMeta(result)
        return finish(200, { ok: true, options }, isStale(options) ? 'stale' : 'ok')
      }
      if (routeName === 'publish/preview' || routeName === 'publish') {
        if (methodName !== 'POST') return invalid('该接口仅支持 POST')
        if (!isPlainBody(body)) return invalid('请求体应为 JSON 对象')
        if (routeName === 'publish/preview') {
          const result = await publish.preview()
          return finish(200, { ok: true, preview: result }, 'ok')
        }
        if (typeof body.planId !== 'string' || body.planId.trim() === '') {
          return invalid('planId 不能为空')
        }
        let targets
        if (body.targets !== undefined) {
          if (!Array.isArray(body.targets)) return invalid('targets 应为目标编号数组')
          const seen = new Set()
          for (const target of body.targets) {
            if (typeof target !== 'string' || !TARGET_IDS.has(target)) {
              return invalid('targets 包含不支持的目标')
            }
            if (seen.has(target)) return invalid('targets 不能重复')
            seen.add(target)
          }
          targets = [...body.targets]
        }
        const input = targets === undefined ? { planId: body.planId } : { planId: body.planId, targets }
        const result = await publish.publish(input)
        const results = Array.isArray(result?.results) ? result.results : []
        const selectedTargets =
          targets !== undefined && targets.length > 0
            ? targets
            : results.map((entry) => entry?.id).filter((id) => typeof id === 'string')
        emit('info', 'market.api.publish', {
          planId: body.planId,
          selectedTargets,
          resultCount: results.length,
          failed: countStatus(results, 'failed'),
          unknown: countStatus(results, 'unknown'),
        })
        return finish(200, { ok: true, results }, 'ok')
      }
      return finish(
        404,
        { ok: false, error: { kind: 'not-found', message: `未知接口 haoxingyou/${routeName}` } },
        'error',
        'not-found',
      )
    } catch (error) {
      if (isMarketError(error)) {
        const kind = error.kind
        const status = STATUS_BY_KIND[kind]
        return finish(status, { ok: false, error: marketErrorEnvelope(error) }, 'error', kind)
      }
      return finish(
        500,
        { ok: false, error: { kind: 'server', message: '插件内部错误' } },
        'error',
        'server',
      )
    }
  }

  // Primary contract: the returned value is callable. Expose the same function
  // as `.handle` so a consumer written as `router.handle(request)` keeps working.
  handle.handle = handle
  return handle
}
