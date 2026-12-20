/**
 * HTTP surface for the workshop host plugin.
 *
 * Prefix: /petit-workshop
 *   - static page assets under / and /<path> (non-/api paths)
 *   - client channel: /api/client/entry, /api/client/poll
 *   - page channel:   /api/page/connect, /api/page/poll, /api/page/result,
 *                     /api/page/disconnect, /api/page/map
 *   - page script calls: /api/page/poll
 */

import { MAX_JSON_BODY_BYTES, MAX_MAP_BYTES, ROUTE_PREFIX } from './constants.js'
import { log as hostLog } from './log.js'
import { WorkshopMapError } from './map-store.js'
import { createStaticAssets } from './static-assets.js'

const MAX_MAP_BODY_BYTES = MAX_MAP_BYTES + MAX_JSON_BODY_BYTES

function sendJson(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body), 'utf8')
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Length', String(payload.length))
  res.end(payload)
}

function readJson(req, limit, invalidStatus = 400) {
  return new Promise((resolve) => {
    let size = 0
    let done = false
    const chunks = []
    const finish = (result) => {
      if (done) return
      done = true
      resolve(result)
    }
    req.on('data', (chunk) => {
      if (done) return
      size += chunk.length
      if (size > limit) {
        finish({ ok: false, status: 413, error: 'too_large' })
        req.resume()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (done) return
      const text = Buffer.concat(chunks).toString('utf8')
      if (text.trim() === '') {
        finish({ ok: true, value: {} })
        return
      }
      try {
        const value = JSON.parse(text)
        if (value === null || typeof value !== 'object' || Array.isArray(value)) {
          finish({ ok: false, status: invalidStatus, error: 'invalid' })
          return
        }
        finish({ ok: true, value })
      } catch {
        finish({ ok: false, status: invalidStatus, error: 'invalid' })
      }
    })
    req.on('error', () => finish({ ok: false, status: 400, error: 'invalid' }))
  })
}

function sessionOf(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function sendBridgeResult(res, result) {
  sendJson(res, result.status, result.body)
}

/**
 * @param {{
 *   bridge: ReturnType<import('./bridge.js').createWorkshopBridge>,
 *   mapStore: ReturnType<import('./map-store.js').createWorkshopMapStore>,
 *   assetsDir: string,
 *   log?: { info: Function, warn: Function, error: Function },
 * }} options
 */
export function createWorkshopRoutes({ bridge, mapStore, assetsDir, log = hostLog }) {
  const staticAssets = createStaticAssets({ assetsDir, log })

  return async function handler(req, res) {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const pathname = url.pathname
      if (!pathname.startsWith(ROUTE_PREFIX)) {
        sendJson(res, 404, { error: 'not_found' })
        return
      }
      const sub = pathname.slice(ROUTE_PREFIX.length)
      const method = (req.method ?? 'GET').toUpperCase()

      // ---- static page assets: everything not under /api
      if (sub === '' || sub === '/' || !sub.startsWith('/api/')) {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'method_not_allowed' })
          return
        }
        await staticAssets.serve(req, res, pathname)
        return
      }

      // ---- API routes
      if (sub === '/api/client/entry') {
        if (method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' })
        const session = sessionOf(url.searchParams.get('session'))
        if (!session) return sendJson(res, 400, { error: 'missing_session' })
        const { url: pageUrl } = bridge.issueEntry(session)
        return sendJson(res, 200, { url: pageUrl })
      }

      if (sub === '/api/client/poll') {
        if (method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' })
        const session = sessionOf(url.searchParams.get('session'))
        if (!session) return sendJson(res, 400, { error: 'missing_session' })
        const result = await bridge.clientPoll(session, url.searchParams.get('wait') ?? undefined)
        return sendJson(res, 200, result)
      }

      if (sub === '/api/page/connect') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES)
        if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error })
        return sendBridgeResult(res, bridge.pageConnect(parsed.value))
      }

      if (sub === '/api/page/poll') {
        if (method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' })
        const result = await bridge.pagePoll(
          url.searchParams.get('session') ?? '',
          url.searchParams.get('token') ?? '',
          url.searchParams.get('wait') ?? undefined,
        )
        return sendBridgeResult(res, result)
      }

      if (sub === '/api/page/result') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES)
        if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error })
        return sendBridgeResult(res, bridge.pageResult(parsed.value))
      }

      if (sub === '/api/page/disconnect') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES)
        if (!parsed.ok) return sendJson(res, parsed.status, { error: parsed.error })
        return sendBridgeResult(res, bridge.pageDisconnect(parsed.value))
      }

      if (sub === '/api/page/map') {
        if (method !== 'GET' && method !== 'POST') {
          return sendJson(res, 405, { error: 'method_not_allowed' })
        }
        if (method === 'GET') {
          const auth = bridge.pageAuth(
            url.searchParams.get('session') ?? '',
            url.searchParams.get('token') ?? '',
          )
          if (!auth.ok) return sendJson(res, 401, { error: auth.error })
          try {
            const { document, revision } = await mapStore.load()
            return sendJson(res, 200, { revision, document })
          } catch (error) {
            if (error instanceof WorkshopMapError && error.code === 'corrupt') {
              return sendJson(res, 422, { error: 'corrupt' })
            }
            return sendJson(res, 500, { error: 'read_failed' })
          }
        }
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES, 422)
        if (!parsed.ok) {
          if (parsed.status === 413) {
            log.warn('map.save.rejected', {
              reason: 'too_large',
              expectedRevision: null,
              currentRevision: null,
            })
          }
          return sendJson(res, parsed.status, { error: parsed.error })
        }
        const body = parsed.value
        const auth = bridge.pageAuth(sessionOf(body.session), body.token)
        if (!auth.ok) return sendJson(res, 401, { error: auth.error })
        try {
          const saved = await mapStore.save({
            expectedRevision: body.expectedRevision,
            document: body.document,
          })
          return sendJson(res, 200, { ok: true, revision: saved.revision })
        } catch (error) {
          if (error instanceof WorkshopMapError) {
            if (error.code === 'conflict') {
              return sendJson(res, 409, { error: 'conflict', currentRevision: error.currentRevision })
            }
            if (error.code === 'too_large') return sendJson(res, 413, { error: 'too_large' })
            if (error.code === 'invalid') return sendJson(res, 422, { error: 'invalid' })
          }
          return sendJson(res, 500, { error: 'write_failed' })
        }
      }

      return sendJson(res, 404, { error: 'not_found' })
    } catch (error) {
      log.error('routes.error', {
        path: req.url ?? '',
        message: error instanceof Error ? error.message : String(error),
      })
      if (!res.headersSent) sendJson(res, 500, { error: 'internal' })
      else if (!res.writableEnded) res.end()
    }
  }
}
