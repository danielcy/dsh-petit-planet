/**
 * HTTP surface. Every route answers with an envelope rather than an HTTP status,
 * because the panel needs to distinguish "expired login" from "no data" and from
 * "miHoYo is down" — a bare 500 erases exactly the information the UI shows.
 */

import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createAssistantWorkspaceApi } from './assistant-workspace-api.js'
import { bindWithCookie } from './binding.js'
import { createCatalogStore } from './catalog.js'
import { countEntries, createFishingStore } from './fishing-store.js'
import { countRecipes, createFlowerStore } from './flower-store.js'
import { formatCookie } from './cookie.js'
import { loadArchive } from './archive.js'
import { ASSET_PREFIX, ROUTE_PREFIX } from './constants.js'
import { MiyousheError } from './errors.js'
import { log } from './log.js'
import { createMoneyStore } from './money-store.js'
import { createStarseaStore } from './starsea-store.js'
import { createMiyousheClient } from './miyoushe.js'
import { createPassport } from './passport.js'
import { clearBinding, publicAccount, readBinding } from './store.js'

const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets')

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

/** @param {import('node:http').ServerResponse} res @param {number} status @param {unknown} payload */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(body)
}

/** @param {import('node:http').ServerResponse} res @param {unknown} error */
function sendError(res, error) {
  if (error instanceof MiyousheError) {
    sendJson(res, 200, { ok: false, error: error.toJSON() })
    return
  }
  log.error('route.unexpected', { message: error?.message ?? String(error) })
  sendJson(res, 500, { ok: false, error: { kind: 'server', message: '插件内部错误' } })
}

/**
 * Committed snapshots (catalog, flowers) are the cacheable payloads: they are
 * build artifacts, not account data, so they get an ETag instead of the default
 * `no-store`.
 * @param {import('node:http').ServerResponse} res
 * @param {unknown} payload
 * @param {string} etag
 */
function sendSnapshotJson(res, payload, etag) {
  res.statusCode = 200
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('etag', etag)
  res.setHeader('cache-control', 'private, max-age=300')
  res.end(JSON.stringify(payload))
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {string} etag
 */
function etagMatches(req, etag) {
  const header = req.headers?.['if-none-match']
  if (!header) return false
  const normalize = (value) => value.trim().replace(/^W\//i, '').replace(/^"(.*)"$/, '$1')
  const target = normalize(etag)
  return String(header)
    .split(',')
    .some((candidate) => candidate.trim() === '*' || normalize(candidate) === target)
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
async function readJsonBody(req, { invalidMessage = '请求体不是合法 JSON' } = {}) {
  /** @type {Buffer[]} */
  const chunks = []
  for await (const chunk of req) chunks.push(Buffer.from(chunk))
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new MiyousheError('server', invalidMessage)
  }
}

/**
 * Official 好星友市集 adapter switch. Read on every request so a user can turn
 * the adapter off without restarting the host; the plugin-specific variable
 * wins over the host-level alias.
 * @param {Record<string, string | undefined>} [env]
 * @returns {boolean}
 */
export function isMarketOfficialEnabled(env = process.env) {
  return (env?.PETIT_PLANET_MARKET_OFFICIAL ?? env?.DSH_PETIT_PLANET_MARKET_OFFICIAL) !== '0'
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{
 *   deviceId: string,
 *   passport?: ReturnType<typeof createPassport>,
 *   catalogFile?: string | URL,
 *   catalogStore?: ReturnType<typeof createCatalogStore>,
 *   flowerFile?: string | URL,
 *   flowerStore?: ReturnType<typeof createFlowerStore>,
 *   fishingFile?: string | URL,
 *   fishingStore?: ReturnType<typeof createFishingStore>,
 *   moneyFile?: string | URL,
 *   moneyStore?: ReturnType<typeof createMoneyStore>,
 *   starseaFile?: string | URL,
 *   starseaStore?: ReturnType<typeof createStarseaStore>,
 *   assistantWorkspace?: { getState: () => object, ensure: () => Promise<object>, setIconMode: (mode: 'css' | 'emoji') => Promise<object> },
 *   onlineRouter?: ((request: { method?: string, route?: string, url: URL | string }) => Promise<{ status: number, body: object }>) | { handle: (request: { method?: string, route?: string, url: URL | string }) => Promise<{ status: number, body: object }> },
 *   marketRouter?: ((request: { method?: string, route?: string, url?: URL | string, body?: unknown }) => Promise<{ status: number, body: object }>) | { handle: (request: { method?: string, route?: string, url?: URL | string, body?: unknown }) => Promise<{ status: number, body: object }> },
 *   log?: {info: Function, warn: Function, error: Function},
 * }} runtime
 */
export function createApiHandler(ctx, runtime) {
  const handlerLog = runtime.log ?? log
  // Optional: only mounted when the host entry created the state machine, so
  // every existing caller keeps the exact old routing table.
  const assistantApi = runtime.assistantWorkspace
    ? createAssistantWorkspaceApi({ workspace: runtime.assistantWorkspace, log: handlerLog })
    : null
  const passport = runtime.passport ?? createPassport({ deviceId: runtime.deviceId, log })
  const catalogStore =
    runtime.catalogStore ?? createCatalogStore({ filePath: runtime.catalogFile, log: handlerLog })
  const flowerStore =
    runtime.flowerStore ?? createFlowerStore({ filePath: runtime.flowerFile, log: handlerLog })
  const fishingStore =
    runtime.fishingStore ?? createFishingStore({ filePath: runtime.fishingFile, log: handlerLog })
  // Created on first use so a caller that never touches /money never touches
  // data/money.json — the store itself is lazy, this just keeps construction
  // free for existing tests and for deployments without the snapshot.
  /** @type {ReturnType<typeof createMoneyStore> | undefined} */
  let moneyStore = runtime.moneyStore
  const getMoneyStore = () =>
    (moneyStore ??= createMoneyStore({ filePath: runtime.moneyFile, log: handlerLog }))
  // Same lazy contract for the 星海旅行 snapshot: existing callers that never
  // request /starsea never construct the store or touch data/starsea.json.
  /** @type {ReturnType<typeof createStarseaStore> | undefined} */
  let starseaStore = runtime.starseaStore
  const getStarseaStore = () =>
    (starseaStore ??= createStarseaStore({ filePath: runtime.starseaFile, log: handlerLog }))

  /**
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @returns {Promise<boolean>} whether this handler owned the request
   */
  return async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (!url.pathname.startsWith(`${ROUTE_PREFIX}/`)) return false
    const route = url.pathname.slice(ROUTE_PREFIX.length + 1)

    try {
      if (route === 'state' && req.method === 'GET') {
        const binding = await readBinding(ctx)
        sendJson(res, 200, { ok: true, bound: Boolean(binding), account: publicAccount(binding) })
        return true
      }

      if (route === 'qr/create' && req.method === 'POST') {
        const qr = await passport.createQrLogin()
        sendJson(res, 200, { ok: true, ...qr })
        return true
      }

      if (route === 'qr/poll') {
        const ticket = url.searchParams.get('ticket') ?? ''
        const result = await passport.pollQrLogin(ticket)
        if (result.state === 'confirmed' && result.cookie) {
          try {
            const binding = await bindWithCookie({ ctx, cookie: result.cookie, deviceId: runtime.deviceId })
            sendJson(res, 200, { ok: true, state: 'confirmed', account: publicAccount(binding) })
          } catch (error) {
            // A confirmed scan is one-shot: if verification fails, say so in the
            // panel instead of letting the generic 500 handler swallow it.
            handlerLog.error('qr.bind.failed', {
              message: error instanceof Error ? error.message : String(error),
            })
            if (error instanceof MiyousheError) {
              sendJson(res, 200, { ok: false, error: error.toJSON() })
            } else {
              sendJson(res, 200, {
                ok: false,
                error: { kind: 'server', message: '扫码成功，但读取档案失败，请重试' },
              })
            }
          }
          return true
        }
        sendJson(res, 200, { ok: true, state: result.state, message: result.message })
        return true
      }

      if (route === 'binding/cookie' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const binding = await bindWithCookie({ ctx, cookie: String(body.cookie ?? ''), deviceId: runtime.deviceId })
        sendJson(res, 200, { ok: true, account: publicAccount(binding) })
        return true
      }

      if (route === 'binding/logout' && req.method === 'POST') {
        await clearBinding(ctx)
        handlerLog.info('binding.cleared')
        sendJson(res, 200, { ok: true })
        return true
      }

      // Binding-independent on purpose: the catalog is the same for every account.
      if (route === 'catalog' && req.method === 'GET') {
        const { catalog, etag } = await catalogStore.load()
        if (etagMatches(req, etag)) {
          handlerLog.info('catalog.not_modified', { etag })
          res.statusCode = 304
          res.setHeader('etag', etag)
          res.setHeader('cache-control', 'private, max-age=300')
          res.end()
          return true
        }
        handlerLog.info('catalog.served', {
          etag,
          items: Array.isArray(catalog?.items) ? catalog.items.length : 0,
        })
        sendSnapshotJson(res, { ok: true, catalog }, etag)
        return true
      }

      // Also binding-independent: every account sees the same flower snapshot.
      if (route === 'flowers' && req.method === 'GET') {
        const { flowers, etag } = await flowerStore.load()
        if (etagMatches(req, etag)) {
          handlerLog.info('flowers.not_modified', { etag })
          res.statusCode = 304
          res.setHeader('etag', etag)
          res.setHeader('cache-control', 'private, max-age=300')
          res.end()
          return true
        }
        handlerLog.info('flowers.served', {
          etag,
          families: Array.isArray(flowers?.families) ? flowers.families.length : 0,
          colors: Array.isArray(flowers?.colors) ? flowers.colors.length : 0,
          recipes: countRecipes(flowers),
        })
        sendSnapshotJson(res, { ok: true, flowers }, etag)
        return true
      }

      // Also binding-independent: the fishing guide is a committed snapshot.
      if (route === 'fishing' && req.method === 'GET') {
        const { snapshot, etag } = await fishingStore.load()
        if (!snapshot || !etag) {
          sendJson(res, 200, {
            ok: false,
            error: { kind: 'server', message: '攻略数据暂时不可用' },
          })
          return true
        }
        if (etagMatches(req, etag)) {
          handlerLog.info('fishing.not_modified', { etag })
          res.statusCode = 304
          res.setHeader('etag', etag)
          res.setHeader('cache-control', 'private, max-age=300')
          res.end()
          return true
        }
        handlerLog.info('fishing.served', {
          etag,
          waters: Array.isArray(snapshot?.waters) ? snapshot.waters.length : 0,
          entries: countEntries(snapshot),
        })
        sendSnapshotJson(res, { ok: true, fishing: snapshot }, etag)
        return true
      }

      // Also binding-independent: the 赚大钱 guide is a committed snapshot.
      if (route === 'money' && req.method === 'GET') {
        try {
          const store = getMoneyStore()
          const snapshot = await store.get()
          const etag = store.etag()
          if (!snapshot || !etag) {
            sendJson(res, 200, {
              ok: false,
              error: { kind: 'empty', message: '赚大钱数据暂时不可用' },
            })
            return true
          }
          if (etagMatches(req, etag)) {
            handlerLog.info('money.not_modified', { etag })
            res.statusCode = 304
            res.setHeader('etag', etag)
            res.setHeader('cache-control', 'private, max-age=300')
            res.end()
            return true
          }
          handlerLog.info('money.served', {
            etag,
            orders: Array.isArray(snapshot?.order) ? snapshot.order.length : 0,
          })
          sendSnapshotJson(res, { ok: true, money: snapshot }, etag)
          return true
        } catch (error) {
          handlerLog.error('money.served.failed', {
            message: error instanceof Error ? error.message : String(error),
          })
          sendJson(res, 200, {
            ok: false,
            error: { kind: 'empty', message: '赚大钱数据暂时不可用' },
          })
          return true
        }
      }

      // Also binding-independent: the 星海旅行 guide is a committed snapshot.
      if (route === 'starsea' && req.method === 'GET') {
        try {
          const store = getStarseaStore()
          const snapshot = await store.get()
          const etag = store.etag()
          if (!snapshot || !etag) {
            sendJson(res, 200, {
              ok: false,
              error: { kind: 'empty', message: '星海旅行数据暂时不可用' },
            })
            return true
          }
          const zones = Array.isArray(snapshot?.zones) ? snapshot.zones : []
          const islands = zones.reduce(
            (total, zone) => total + (Array.isArray(zone?.islands) ? zone.islands.length : 0),
            0,
          )
          if (etagMatches(req, etag)) {
            handlerLog.info('starsea.not_modified', { etag })
            res.statusCode = 304
            res.setHeader('etag', etag)
            res.setHeader('cache-control', 'private, max-age=300')
            res.end()
            return true
          }
          handlerLog.info('starsea.served', {
            etag,
            version: snapshot?.version ?? null,
            zones: zones.length,
            islands,
          })
          sendSnapshotJson(res, { ok: true, starsea: snapshot }, etag)
          return true
        } catch (error) {
          handlerLog.error('starsea.served.failed', {
            message: error instanceof Error ? error.message : String(error),
          })
          sendJson(res, 200, {
            ok: false,
            error: { kind: 'empty', message: '星海旅行数据暂时不可用' },
          })
          return true
        }
      }

      if (route === 'archive' && req.method === 'GET') {
        const binding = await readBinding(ctx)
        if (!binding) {
          sendJson(res, 200, { ok: false, error: { kind: 'auth', message: '尚未绑定米游社账号' } })
          return true
        }
        const client = createMiyousheClient({
          cookie: formatCookie({
            ltuid: binding.accountId,
            ltoken: binding.ltoken,
            cookieToken: binding.cookieToken,
            mid: binding.mid,
          }),
          deviceId: runtime.deviceId,
          log,
        })
        const archive = await loadArchive(client, {
          uid: binding.account.uid,
          mysUid: binding.accountId,
          now: new Date(),
        })
        sendJson(res, 200, { ok: true, archive })
        return true
      }

      if (assistantApi && await assistantApi(route, req, res)) return true

      if (route === 'online' || route.startsWith('online/')) {
        const onlineRouter = runtime.onlineRouter
        const onlineHandle =
          typeof onlineRouter === 'function'
            ? onlineRouter
            : typeof onlineRouter?.handle === 'function'
              ? (request) => onlineRouter.handle(request)
              : null
        if (onlineHandle) {
          const sub = route === 'online' ? '' : route.slice('online/'.length)
          const result = await onlineHandle({ method: req.method, route: sub, url })
          sendJson(res, result.status, result.body)
          return true
        }
      }

      if (route === 'haoxingyou' || route.startsWith('haoxingyou/')) {
        const sub = route === 'haoxingyou' ? '' : route.slice('haoxingyou/'.length)
        if (!isMarketOfficialEnabled()) {
          handlerLog.info('market.official.disabled', { route: sub })
          sendJson(res, 503, {
            ok: false,
            error: { kind: 'unavailable', message: '好星友市集官方适配已停用' },
          })
          return true
        }
        const marketRouter = runtime.marketRouter
        const marketHandle =
          typeof marketRouter === 'function'
            ? marketRouter
            : typeof marketRouter?.handle === 'function'
              ? (request) => marketRouter.handle(request)
              : null
        if (marketHandle) {
          const publishesJson = sub === 'publish/preview' || sub === 'publish'
          const request = { method: req.method, route: sub, url }
          if (req.method === 'POST' && publishesJson) {
            try {
              request.body = await readJsonBody(req, { invalidMessage: '请求体不是有效的 JSON' })
            } catch (error) {
              if (error instanceof MiyousheError) {
                handlerLog.warn('market.request.rejected', {
                  route: sub,
                  reason: 'invalid-json',
                  status: 400,
                })
                sendJson(res, 400, {
                  ok: false,
                  error: { kind: 'invalid', message: '请求体不是有效的 JSON' },
                })
                return true
              }
              throw error
            }
          }
          const result = await marketHandle(request)
          sendJson(res, result.status, result.body)
          return true
        }
      }

      sendJson(res, 404, { ok: false, error: { kind: 'server', message: `未知接口 ${route}` } })
      return true
    } catch (error) {
      sendError(res, error)
      return true
    }
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export function createAssetHandler(ctx) {
  return async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const name = decodeURIComponent(url.pathname.slice(ASSET_PREFIX.length + 1))
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) {
      res.statusCode = 400
      res.end('bad asset')
      return
    }
    try {
      const bytes = await readFile(join(ASSETS_DIR, name))
      const dot = name.lastIndexOf('.')
      res.statusCode = 200
      res.setHeader('content-type', MIME[name.slice(dot)] ?? 'application/octet-stream')
      res.setHeader('cache-control', 'public, max-age=86400')
      res.end(bytes)
    } catch {
      res.statusCode = 404
      res.end('not found')
    }
  }
}
