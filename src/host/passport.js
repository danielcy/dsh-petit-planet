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

      // The passport gateway only accepts POST here (GET answers 405 text/plain),
      // and reports progress with word states rather than numeric codes.
      let response
      try {
        response = await requestJson(QR_QUERY_URL, {
          method: 'POST',
          headers,
          body: { ticket, app_id: WEB_APP_ID },
          fetchImpl,
        })
      } catch (cause) {
        // A single flaky poll should not kill the QR: keep the session alive
        // and let the next tick decide.
        log?.warn('qr.poll.failed', { ticket: ticket.slice(0, 8), reason: cause?.message ?? 'unknown' })
        return { state: 'pending' }
      }
      const { status, headers: responseHeaders, json } = response

      if (status === 429) return { state: 'error', message: '请求过于频繁，请稍后再试' }
      if (!json || json.retcode !== 0 || !json.data) {
        return { state: 'pending' }
      }

      const data = json.data
      const state = String(data.status ?? data.stat ?? data.state ?? '').toLowerCase()
      if (state === 'confirmed') {
        const setCookies = typeof responseHeaders.getSetCookie === 'function' ? responseHeaders.getSetCookie() : []
        let cookieHeader = setCookies.map(item => item.split(';')[0]).join('; ')
        const tokens = Array.isArray(data.tokens) ? data.tokens : []
        for (const token of tokens) {
          if (token && typeof token.token === 'string' && token.token !== '') {
            // web flow token types: 1 ltoken, 2 cookie_token (upstream numbering)
            if (Number(token.token_type) === 2) cookieHeader += `${cookieHeader === '' ? '' : '; '}cookie_token_v2=${token.token}`
            else cookieHeader += `${cookieHeader === '' ? '' : '; '}ltoken_v2=${token.token}`
          }
        }
        const mid = data.user_info?.mid
        if (mid !== undefined && !/\bmid=/.test(cookieHeader)) cookieHeader += `${cookieHeader === '' ? '' : '; '}mid=${mid}`
        sessions.delete(ticket)
        if (cookieHeader.includes('ltoken_v2=') || cookieHeader.includes('ltoken=')) {
          log?.info('qr.confirmed', { ticket: ticket.slice(0, 8), cookieFields: setCookies.length, tokens: tokens.length })
          return { state: 'confirmed', cookie: cookieHeader }
        }
        log?.warn('qr.confirmed.no_cookie', { ticket: ticket.slice(0, 8) })
        return { state: 'error', message: '已确认，但没有拿到登录凭证，请重试或改用 Cookie 绑定' }
      }
      if (state === 'scanned') return { state: 'scanned' }
      return { state: 'pending' }
    },
  }
}
