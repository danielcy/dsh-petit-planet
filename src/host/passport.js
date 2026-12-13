/**
 * QR login session state machine (web flow, ADR-0001).
 *
 * Contract:
 *   createQrLogin() -> { ticket, qrUrl, qrDataUrl, expiresAt }
 *   pollQrLogin(ticket) -> { state: 'pending'|'scanned'|'confirmed'|'expired'|'error', cookie?, message? }
 *
 * `now` is injected so expiry and boundary cases are testable without waiting.
 */

import { createRequire } from 'node:module'

import { QR_CREATE_URL, QR_QUERY_URL, QR_TTL_SECONDS, WEB_APP_ID } from './constants.js'
import { MiyousheError } from './errors.js'
import { requestJson } from './http.js'

// qrcode is CommonJS with an internal `require('fs')`; loading it through
// createRequire keeps the host bundle ESM instead of forcing esbuild to
// emulate `require` at runtime.
const require = createRequire(import.meta.url)
const QRCode = require('qrcode')

/**
 * @param {object} [options]
 * @param {string} [options.deviceId]
 * @param {() => number} [options.now]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {import('./log.js').log} [options.log]
 */
export function createPassport(options = {}) {
  const { deviceId = 'petit-planet', now = Date.now, fetchImpl = globalThis.fetch, log } = options

  /** @type {Map<string, { createdMs: number, expiresMs: number, qrUrl: string }>} */
  const sessions = new Map()

  const headers = {
    'x-rpc-app_id': WEB_APP_ID,
    'x-rpc-device_id': deviceId,
    'content-type': 'application/json',
    accept: 'application/json',
    'user-agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  }

  return {
    async createQrLogin() {
      const { status, json } = await requestJson(QR_CREATE_URL, {
        method: 'POST',
        headers,
        body: {},
        fetchImpl,
      })
      if (status < 200 || status >= 300 || !json || json.retcode !== 0 || !json.data?.ticket) {
        throw new MiyousheError('server', json?.message ?? '无法创建米游社登录二维码', {
          retcode: json?.retcode,
          status,
        })
      }
      const ticket = String(json.data.ticket)
      const qrUrl = String(json.data.url ?? '')
      const expire = Number(new URL(qrUrl, 'https://user.mihoyo.com').searchParams.get('expire'))
      const expiresMs = Number.isFinite(expire) && expire > 0 ? expire * 1000 : now() + QR_TTL_SECONDS * 1000
      sessions.set(ticket, { createdMs: now(), expiresMs, qrUrl })
      const qrDataUrl = await QRCode.toDataURL(qrUrl || ticket, {
        margin: 1,
        width: 360,
        color: { dark: '#12233C', light: '#FBF3E2' },
      })
      log?.info('qr.created', { ticket: ticket.slice(0, 8), ttlSec: Math.round((expiresMs - now()) / 1000) })
      return { ticket, qrUrl, qrDataUrl, expiresAt: new Date(expiresMs).toISOString() }
    },

    async pollQrLogin(ticket) {
      const session = sessions.get(ticket)
      if (!ticket || !session) {
        return { state: 'expired', message: '二维码已失效，请刷新' }
      }
      if (now() > session.expiresMs) {
        sessions.delete(ticket)
        log?.info('qr.expired', { ticket: ticket.slice(0, 8) })
        return { state: 'expired', message: '二维码已过期，请刷新' }
      }

      const query = `ticket=${encodeURIComponent(ticket)}&app_id=${WEB_APP_ID}`
      const { status, headers: responseHeaders, json } = await requestJson(`${QR_QUERY_URL}?${query}`, {
        headers: { ...headers, 'x-rpc-app_id': WEB_APP_ID },
        fetchImpl,
      })
      const setCookies = typeof responseHeaders.getSetCookie === 'function' ? responseHeaders.getSetCookie() : []
      const cookieHeader = setCookies.map(item => item.split(';')[0]).join('; ')

      if (cookieHeader.includes('ltoken_v2=') || cookieHeader.includes('ltoken=')) {
        sessions.delete(ticket)
        log?.info('qr.confirmed', { ticket: ticket.slice(0, 8), cookieFields: setCookies.length })
        return { state: 'confirmed', cookie: cookieHeader }
      }

      if (json?.retcode === 0 && json.data) {
        const raw = json.data.status ?? json.data.stat ?? json.data.state
        const code = typeof raw === 'string' ? Number(raw) : raw
        if (code === 1) return { state: 'scanned' }
        if (code === 2) {
          // Some builds report confirmation without exposing Set-Cookie to fetch.
          sessions.delete(ticket)
          return { state: 'error', message: '已确认，但没有拿到登录凭证，请重试' }
        }
        return { state: 'pending' }
      }

      if (status === 429) return { state: 'error', message: '请求过于频繁，请稍后再试' }
      return { state: 'pending' }
    },
  }
}
