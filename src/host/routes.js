/**
 * HTTP surface. Every route answers with an envelope rather than an HTTP status,
 * because the panel needs to distinguish "expired login" from "no data" and from
 * "miHoYo is down" — a bare 500 erases exactly the information the UI shows.
 */

import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { bindWithCookie } from './binding.js'
import { formatCookie } from './cookie.js'
import { loadArchive } from './archive.js'
import { ASSET_PREFIX, ROUTE_PREFIX } from './constants.js'
import { MiyousheError } from './errors.js'
import { log } from './log.js'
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
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
async function readJsonBody(req) {
  /** @type {Buffer[]} */
  const chunks = []
  for await (const chunk of req) chunks.push(Buffer.from(chunk))
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new MiyousheError('server', '请求体不是合法 JSON')
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{deviceId: string, passport?: ReturnType<typeof createPassport>}} runtime
 */
export function createApiHandler(ctx, runtime) {
  const passport = runtime.passport ?? createPassport({ deviceId: runtime.deviceId, log })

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
          const binding = await bindWithCookie({ ctx, cookie: result.cookie, deviceId: runtime.deviceId })
          sendJson(res, 200, { ok: true, state: 'confirmed', account: publicAccount(binding) })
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
        log.info('binding.cleared')
        sendJson(res, 200, { ok: true })
        return true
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
