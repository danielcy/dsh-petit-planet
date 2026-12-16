// Host online API router.
//
// Pure request handling: the caller supplies method, route (the subpath after
// /online/) and a URL, and gets back { status, body }. All data access goes
// through the injected offline gateway / lookup; this module touches no login,
// binding or network state.

import { OnlineError } from './online-gateway.js'
import { log as hostLog } from './log.js'

const ROUTES = new Set([
  'overview',
  'items',
  'market',
  'shops',
  'consign',
  'blueprints',
  'blueprint',
  'planet',
])

const STATUS_BY_KIND = {
  invalid: 400,
  'not-mapped': 404,
  'not-found': 404,
  unavailable: 503,
  server: 500,
}

function isOnlineError(error) {
  return error instanceof OnlineError || error?.name === 'OnlineError'
}

function queryParams(url) {
  if (url instanceof URLSearchParams) return url
  if (typeof url === 'string') return new URL(url, 'http://127.0.0.1').searchParams
  if (url && typeof url === 'object' && typeof url.search === 'string') {
    return new URLSearchParams(url.search)
  }
  return new URLSearchParams()
}

function positiveInteger(raw) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : null
}

function refreshOptions(params) {
  return params.get('refresh') === '1' ? { refresh: true } : {}
}

/**
 * @param {{ gateway: object, lookup?: object, log?: object }} deps
 * @returns {(request: { method?: string, route?: string, url?: URL | string }) => Promise<{ status: number, body: object }>}
 */
export function createOnlineRouter({ gateway, lookup, log = hostLog } = {}) {
  return async function handle({ method, route, url } = {}) {
    const startedAt = Date.now()
    const routeName = typeof route === 'string' ? route : ''

    function finish(status, body, kind) {
      const fields = { route: routeName, status, ms: Date.now() - startedAt }
      if (kind) fields.kind = kind
      log.info('online.api.request', fields)
      return { status, body }
    }

    function invalid(field, message) {
      log.warn('online.api.invalid', { route: routeName, field })
      return finish(400, { ok: false, error: { kind: 'invalid', message } }, 'invalid')
    }

    try {
      if (method !== 'GET') {
        return finish(
          405,
          { ok: false, error: { kind: 'invalid', message: '联机接口仅支持 GET' } },
          'invalid',
        )
      }
      if (!ROUTES.has(routeName)) {
        return finish(
          404,
          { ok: false, error: { kind: 'not-found', message: `未知接口 online/${routeName}` } },
          'not-found',
        )
      }

      const params = queryParams(url)
      const options = refreshOptions(params)

      switch (routeName) {
        case 'overview': {
          const result = await gateway.overview(options)
          return finish(200, { ok: true, overview: result.data, meta: result.meta })
        }
        case 'items': {
          const q = (params.get('q') ?? '').trim()
          if (!q) return invalid('q', '缺少搜索关键词')

          const rawLimit = params.get('limit')
          let limit = 20
          if (rawLimit !== null) {
            const parsed = positiveInteger(rawLimit)
            if (parsed === null || parsed > 50) return invalid('limit', 'limit 应为 1 到 50 的整数')
            limit = parsed
          }

          const rawCategory = params.get('category')
          const category = rawCategory === null ? undefined : rawCategory.trim() || undefined

          const result = await lookup.search(q, category, limit)
          const mapping = typeof lookup.mappingMeta === 'function' ? lookup.mappingMeta() : null
          return finish(200, {
            ok: true,
            total: result.total,
            items: result.items,
            mapping,
          })
        }
        case 'market': {
          const crop = (params.get('crop') ?? '').trim()
          if (!crop) return invalid('crop', '缺少作物名称')
          const result = await gateway.market(crop, options)
          return finish(200, {
            ok: true,
            crop: result.data.crop,
            quotes: result.data.quotes,
            tops: result.data.tops,
            meta: result.meta,
          })
        }
        case 'shops': {
          const rawItem = params.get('item')
          const item = (rawItem ?? '').trim()
          if (rawItem !== null && item === '') return invalid('item', '缺少物品编号')
          if (!item) {
            const rawPage = params.get('page')
            let page = 1
            if (rawPage !== null) {
              const parsed = positiveInteger(rawPage)
              if (parsed === null) return invalid('page', 'page 应为正整数')
              page = parsed
            }
            const request = { page }
            if (options.refresh) request.refresh = true
            const result = await gateway.shopList(request)
            return finish(200, {
              ok: true,
              item: null,
              stores: result.data.stores,
              page: result.data.page,
              hasMore: result.data.hasMore,
              meta: result.meta,
            })
          }
          const result = await gateway.shops(item, options)
          return finish(200, {
            ok: true,
            item: result.data.item,
            stores: result.data.stores,
            meta: result.meta,
          })
        }
        case 'consign': {
          const item = (params.get('item') ?? '').trim()
          if (!item) return invalid('item', '缺少物品编号')
          const rawSort = params.get('sort')
          if (rawSort !== null && rawSort !== 'new') {
            return invalid('sort', '排序参数仅支持 new')
          }
          const result = await gateway.consign(item, options)
          return finish(200, {
            ok: true,
            item: result.data.item,
            listings: result.data.listings,
            meta: result.meta,
          })
        }
        case 'blueprints': {
          const rawQuery = params.get('q')
          const query = rawQuery === null ? '' : rawQuery.trim()

          const rawPage = params.get('page')
          let page = 1
          if (rawPage !== null) {
            const parsed = positiveInteger(rawPage)
            if (parsed === null) return invalid('page', 'page 应为正整数')
            page = parsed
          }

          const request = { query, page }
          if (options.refresh) request.refresh = true
          const result = await gateway.blueprints(request)
          return finish(200, {
            ok: true,
            items: result.data.items,
            page: result.data.page,
            totalPages: result.data.totalPages,
            total: result.data.total,
            meta: result.meta,
          })
        }
        case 'blueprint': {
          const id = (params.get('id') ?? '').trim()
          if (!id) return invalid('id', '缺少蓝图编号')
          const result = await gateway.blueprint(id, options)
          return finish(200, {
            ok: true,
            blueprint: result.data.blueprint,
            meta: result.meta,
          })
        }
        case 'planet': {
          const code = (params.get('code') ?? '').trim().toUpperCase()
          if (!/^[A-Z0-9]{8}$/.test(code)) {
            return invalid('code', '星空码应为 8 位字母或数字')
          }
          const result = await gateway.planet(code, options)
          return finish(200, { ok: true, planet: result.data.planet, meta: result.meta })
        }
        default:
          return finish(
            404,
            { ok: false, error: { kind: 'not-found', message: `未知接口 online/${routeName}` } },
            'not-found',
          )
      }
    } catch (error) {
      if (isOnlineError(error)) {
        const status = STATUS_BY_KIND[error.kind] ?? 500
        return finish(
          status,
          { ok: false, error: { kind: error.kind, message: error.message } },
          error.kind,
        )
      }
      log.error('online.api.unexpected', { route: routeName })
      return finish(
        500,
        { ok: false, error: { kind: 'server', message: '插件内部错误' } },
        'server',
      )
    }
  }
}
