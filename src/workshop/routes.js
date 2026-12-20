/**
 * HTTP surface for the workshop host plugin.
 *
 * Prefix: /petit-workshop
 *   - static page assets under / and /<path> (non-/api paths)
 *   - client channel: /api/client/entry, /api/client/poll
 *   - page channel:   /api/page/connect, /api/page/poll, /api/page/result,
 *                     /api/page/disconnect, /api/page/map, /api/page/map/restore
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
    function finish(result) {
      if (done) return
      done = true
      req.off('data', onData)
      req.off('end', onEnd)
      req.off('error', onError)
      req.off('aborted', onAborted)
      req.off('close', onClose)
      resolve(result)
    }
    function onData(chunk) {
      if (done) return
      size += chunk.length
      if (size > limit) {
        finish({ ok: false, status: 413, error: 'too_large' })
        req.resume()
        return
      }
      chunks.push(chunk)
    }
    function onEnd() {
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
    }
    function onError() {
      finish({ ok: false, status: 400, error: 'invalid' })
    }
    function onAborted() {
      finish({ ok: false, status: 400, error: 'invalid', aborted: true })
    }
    function onClose() {
      if (!req.complete) onAborted()
    }
    req.on('data', onData)
    req.on('end', onEnd)
    req.on('error', onError)
    req.on('aborted', onAborted)
    req.on('close', onClose)
  })
}

function pollWithAbort(req, res, run) {
  const controller = new AbortController()
  const abort = () => {
    if (!controller.signal.aborted) controller.abort()
  }
  const onClose = () => {
    if (!res.writableEnded) abort()
  }
  req.on('aborted', abort)
  res.on('close', onClose)
  const cleanup = () => {
    req.off('aborted', abort)
    res.off('close', onClose)
  }
  return Promise.resolve()
    .then(() => run(controller.signal))
    .then(
      (result) => {
        cleanup()
        if (result?.aborted || controller.signal.aborted || res.destroyed || res.writableEnded) {
          return
        }
        if (result && typeof result.status === 'number' && 'body' in result) {
          sendJson(res, result.status, result.body)
        } else {
          sendJson(res, 200, result)
        }
      },
      (error) => {
        cleanup()
        throw error
      },
    )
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
    let safePath = ''
    try {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const pathname = url.pathname
      safePath = pathname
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
        return await pollWithAbort(req, res, (signal) =>
          bridge.clientPoll(session, url.searchParams.get('wait') ?? undefined, signal),
        )
      }

      if (sub === '/api/page/connect') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES)
        if (!parsed.ok) {
          if (parsed.aborted) return
          return sendJson(res, parsed.status, { error: parsed.error })
        }
        return sendBridgeResult(res, bridge.pageConnect(parsed.value))
      }

      if (sub === '/api/page/poll') {
        if (method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' })
        return await pollWithAbort(req, res, (signal) =>
          bridge.pagePoll(
            url.searchParams.get('session') ?? '',
            url.searchParams.get('token') ?? '',
            url.searchParams.get('wait') ?? undefined,
            signal,
          ),
        )
      }

      if (sub === '/api/page/result') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES)
        if (!parsed.ok) {
          if (parsed.aborted) return
          return sendJson(res, parsed.status, { error: parsed.error })
        }
        return sendBridgeResult(res, bridge.pageResult(parsed.value))
      }

      if (sub === '/api/page/disconnect') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES)
        if (!parsed.ok) {
          if (parsed.aborted) return
          return sendJson(res, parsed.status, { error: parsed.error })
        }
        return sendBridgeResult(res, bridge.pageDisconnect(parsed.value))
      }

      if (sub === '/api/page/map/restore') {
        if (method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' })
        const parsed = await readJson(req, MAX_JSON_BODY_BYTES)
        if (!parsed.ok) {
          if (parsed.aborted) return
          return sendJson(res, parsed.status, { error: parsed.error })
        }
        const auth = bridge.pageAuth(sessionOf(parsed.value.session), parsed.value.token)
        if (!auth.ok) return sendJson(res, 401, { error: auth.error })
        try {
          const restored = await mapStore.restoreBackup()
          return sendJson(res, 200, { ok: true, revision: restored.revision })
        } catch (error) {
          if (error instanceof WorkshopMapError) {
            if (error.code === 'no_backup') return sendJson(res, 404, { error: 'no_backup' })
            if (error.code === 'read_failed') return sendJson(res, 500, { error: 'read_failed' })
          }
          return sendJson(res, 500, { error: 'restore_failed' })
        }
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
              const backupAvailable = await mapStore.backupAvailable()
              return sendJson(res, 422, { error: 'corrupt', backupAvailable })
            }
            return sendJson(res, 500, { error: 'read_failed' })
          }
        }
        const parsed = await readJson(req, MAX_MAP_BODY_BYTES, 422)
        if (!parsed.ok) {
          if (parsed.aborted) return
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
        path: safePath,
        message: error instanceof Error ? error.message : String(error),
      })
      if (!res.headersSent && !res.destroyed && !res.writableEnded) sendJson(res, 500, { error: 'internal' })
      else if (!res.writableEnded) res.end()
    }
  }
}
