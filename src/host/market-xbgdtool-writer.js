// Anonymous xbgdtool market writer.
//
// Only POSTs to `${baseUrl}/9QOGpLQP5SxypD4W/v1/guest/publish` with credentials:'omit'.
// Never sends Cookie/Authorization, never includes a `consign` field.
// Logs only counts/status/duration/classification, never code/body/cookie.

import { log as hostLog } from './log.js'

const DEFAULT_BASE_URL = 'https://xbgdtool.com'
const API_BASE_PATH = '/9QOGpLQP5SxypD4W'
const PUBLISH_PATH = '/v1/guest/publish'
const DEFAULT_TIMEOUT_MS = 10000
const MAX_MESSAGE_LENGTH = 200
const MAX_ID_LENGTH = 128
const VALID_KINDS = new Set(['auth', 'invalid', 'not-found', 'conflict', 'unavailable', 'server'])

function marketError(kind, message, extra = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = kind
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) error[key] = value
  }
  return error
}

function isMarketError(error) {
  return Boolean(error) && error.name === 'MarketError' && VALID_KINDS.has(error.kind)
}

function readableMessage(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''
  return trimmed.length > MAX_MESSAGE_LENGTH ? `${trimmed.slice(0, MAX_MESSAGE_LENGTH)}…` : trimmed
}

function numeric(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function normalizeDay(value) {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  // The xbgdtool frontend sends `config.day` as a number. Keep that wire
  // contract even though the online gateway exposes gameDay as a string.
  return /^\d+$/.test(trimmed) ? Number(trimmed) : value
}

function defaultHttpMessage(status) {
  return typeof status === 'number' && status >= 400
    ? `星布终端发布失败（HTTP ${status}）`
    : '星布终端发布失败，请稍后重试'
}

function positiveIntegerId(value) {
  const parsed = numeric(value)
  return parsed !== undefined && Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

// The xbgdtool frontend sends prices as a name -> price map and seeds/shop as
// numeric item-id arrays. Its account save and guest publish share this wire
// shape, so adapt our internal entries at the boundary.
function serializePrices(entries) {
  const prices = {}
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw marketError('invalid', '星布终端发布参数不正确')
    }
    const name = typeof entry.name === 'string' ? entry.name.trim() : ''
    const price = numeric(entry.price)
    if (!name || price === undefined) {
      throw marketError('invalid', '星布终端发布参数不正确')
    }
    prices[name] = price
  }
  return prices
}

function serializeIds(entries) {
  const ids = []
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw marketError('invalid', '星布终端发布参数不正确')
    }
    const id = positiveIntegerId(entry.onlineItemId)
    if (id === undefined) {
      throw marketError('invalid', '星布终端发布参数不正确')
    }
    ids.push(id)
  }
  return ids
}

function normalizeInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw marketError('invalid', '星布终端发布参数不正确')
  }
  const { code, day, shareSanha } = input
  const priceEntries = input.prices === undefined ? [] : input.prices
  const seedEntries = input.seeds === undefined ? [] : input.seeds
  const shopEntries = input.shop === undefined ? [] : input.shop
  if (typeof code !== 'string' || code.trim().length === 0) {
    throw marketError('invalid', '星布终端发布参数不正确')
  }
  const dayValid =
    (typeof day === 'string' && day.trim().length > 0) ||
    (typeof day === 'number' && Number.isFinite(day))
  if (!dayValid) throw marketError('invalid', '星布终端发布参数不正确')
  if (!Array.isArray(priceEntries) || !Array.isArray(seedEntries) || !Array.isArray(shopEntries)) {
    throw marketError('invalid', '星布终端发布参数不正确')
  }
  const prices = serializePrices(priceEntries)
  const seeds = serializeIds(seedEntries)
  const shop = serializeIds(shopEntries)
  return {
    code,
    day: normalizeDay(day),
    shareSanha: shareSanha === undefined ? true : Boolean(shareSanha),
    prices,
    seeds,
    shop,
    counts: {
      prices: Object.keys(prices).length,
      seeds: seeds.length,
      shop: shop.length,
    },
  }
}

function extractUpstreamError(body, status, secrets = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const error = body.error
  const errorFlag = body.ok === false || body.success === false
  const errorPresence =
    (typeof error === 'string' && error.trim() !== '') ||
    (error !== null && typeof error === 'object' && !Array.isArray(error)) ||
    error === true
  const retcode = numeric(body.retcode)
  const code = numeric(body.code)
  const retcodeError = retcode !== undefined && retcode !== 0 && retcode !== 200
  const codeError = code !== undefined && code !== 0 && code !== 200
  if (!errorFlag && !errorPresence && !retcodeError && !codeError) return null

  const candidates = [
    typeof error === 'string' ? error : '',
    error && typeof error === 'object' ? error.message : '',
    error && typeof error === 'object' ? error.msg : '',
    error && typeof error === 'object' ? error.error : '',
    body.message,
    body.msg,
  ]
  let message = ''
  for (const candidate of candidates) {
    message = readableMessage(candidate)
    if (message) break
  }
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.length > 0) {
      message = message.split(secret).join('[redacted]')
    }
  }
  message = readableMessage(message)
  return { message: message || defaultHttpMessage(status) }
}

function pushRemoteId(target, seen, value) {
  if (typeof value !== 'string' && typeof value !== 'number') return
  if (typeof value === 'number' && !Number.isFinite(value)) return
  const text = String(value).trim()
  if (!text || text.length > MAX_ID_LENGTH || /[\u0000-\u001f\u007f]/.test(text)) return
  if (seen.has(text)) return
  seen.add(text)
  target.push(text)
}

function extractRemoteIds(body) {
  const ids = []
  const seen = new Set()
  for (const list of [body.remoteIds, body.remote_ids, body.data?.remoteIds, body.data?.remote_ids]) {
    if (!Array.isArray(list)) continue
    for (const value of list) pushRemoteId(ids, seen, value)
  }
  for (const value of [
    body.publish_id,
    body.batch_id,
    body.publishId,
    body.batchId,
    body.id,
    body.data?.publish_id,
    body.data?.batch_id,
    body.data?.publishId,
    body.data?.batchId,
    body.data?.id,
  ]) {
    pushRemoteId(ids, seen, value)
  }
  return ids
}

async function readBodyText(response) {
  if (typeof response.text === 'function') return response.text()
  if (typeof response.json === 'function') {
    const value = await response.json()
    return JSON.stringify(value)
  }
  if (typeof response.body === 'string') return response.body
  throw new Error('missing response body reader')
}

/**
 * @param {object} options
 * @param {Function} [options.fetchImpl]
 * @param {Function} [options.now]
 * @param {number} [options.timeoutMs]
 * @param {string} [options.baseUrl]
 * @param {{info:Function,warn:Function,error:Function}} [options.log]
 */
export function createXbgdtoolWriter({
  fetchImpl,
  now = Date.now,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  baseUrl = DEFAULT_BASE_URL,
  log = hostLog,
} = {}) {
  const logger = log ?? hostLog
  const clock = typeof now === 'function' ? now : () => Date.now()
  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs >= 0 ? timeoutMs : DEFAULT_TIMEOUT_MS
  const normalizedBaseUrl = String(baseUrl ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '') || DEFAULT_BASE_URL
  const doFetch =
    typeof fetchImpl === 'function'
      ? fetchImpl
      : typeof globalThis.fetch === 'function'
        ? globalThis.fetch.bind(globalThis)
        : null
  const elapsed = (started) => {
    const value = Number(clock()) - started
    return Number.isFinite(value) && value >= 0 ? value : 0
  }

  async function publish(input) {
    const { code, day, shareSanha, prices, seeds, shop, counts } = normalizeInput(input)
    const url = `${normalizedBaseUrl}${API_BASE_PATH}${PUBLISH_PATH}`
    const controller = new AbortController()
    let timer
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        const error = new Error('timeout')
        error.__timeout = true
        reject(error)
      }, effectiveTimeout)
    })
    const started = Number(clock())

    try {
      if (!doFetch) {
        // No request was sent, so the write result is not uncertain.
        throw marketError('unavailable', '无法连接星布终端，请稍后重试')
      }
      const init = {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, shareSanha, day, prices, seeds, shop }),
        signal: controller.signal,
      }

      let response
      try {
        response = await Promise.race([Promise.resolve().then(() => doFetch(url, init)), timeoutPromise])
      } catch (error) {
        const timedOut = error?.__timeout === true || controller.signal.aborted === true
        throw marketError(
          'unavailable',
          timedOut ? '星布终端请求超时，发布结果未知' : '星布终端连接失败，发布结果未知',
          { uncertain: true },
        )
      }

      if (!response || typeof response !== 'object') {
        throw marketError('unavailable', '星布终端返回不完整，发布结果未知', { uncertain: true })
      }
      const status = typeof response.status === 'number' ? response.status : undefined
      const ok =
        typeof response.ok === 'boolean'
          ? response.ok
          : status !== undefined && status >= 200 && status < 300

      let text
      try {
        text = await Promise.race([readBodyText(response), timeoutPromise])
      } catch (error) {
        if (!ok) {
          throw marketError('unavailable', defaultHttpMessage(status), status === undefined ? {} : { status })
        }
        const timedOut = error?.__timeout === true || controller.signal.aborted === true
        throw marketError(
          'unavailable',
          timedOut ? '星布终端请求超时，发布结果未知' : '星布终端响应读取失败，发布结果未知',
          { uncertain: true },
        )
      }

      if (!ok) {
        let upstream = null
        if (typeof text === 'string' && text.trim() !== '') {
          try {
            upstream = extractUpstreamError(JSON.parse(text), status, [code])
          } catch {
            upstream = null
          }
        }
        throw marketError(
          'unavailable',
          upstream?.message || defaultHttpMessage(status),
          status === undefined ? {} : { status },
        )
      }

      if (typeof text !== 'string' || text.trim() === '') {
        throw marketError(
          'unavailable',
          '星布终端返回不完整，发布结果未知',
          status === undefined ? { uncertain: true } : { uncertain: true, status },
        )
      }

      let body
      try {
        body = JSON.parse(text)
      } catch {
        throw marketError(
          'unavailable',
          '星布终端返回不完整，发布结果未知',
          status === undefined ? { uncertain: true } : { uncertain: true, status },
        )
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw marketError(
          'unavailable',
          '星布终端返回不完整，发布结果未知',
          status === undefined ? { uncertain: true } : { uncertain: true, status },
        )
      }

      const upstream = extractUpstreamError(body, status, [code])
      if (upstream) {
        throw marketError(
          'unavailable',
          upstream.message,
          status === undefined ? {} : { status },
        )
      }

      const remoteIds = extractRemoteIds(body)
      logger.info('market.xbgdtool.request', {
        outcome: 'ok',
        ...(status === undefined ? {} : { status }),
        ms: elapsed(started),
        ...counts,
        shareSanha,
      })
      return remoteIds.length > 0 ? { remoteIds, counts } : { counts }
    } catch (error) {
      const failure = isMarketError(error)
        ? error
        : marketError(
            'unavailable',
            controller.signal.aborted
              ? '星布终端请求超时，发布结果未知'
              : '星布终端连接失败，发布结果未知',
            { uncertain: true },
          )
      const status = typeof failure.status === 'number' ? failure.status : undefined
      logger.warn('market.xbgdtool.request', {
        outcome: 'error',
        ...(status === undefined ? {} : { status }),
        ms: elapsed(started),
        ...counts,
        shareSanha,
      })
      logger.warn('market.xbgdtool.error', {
        kind: failure.kind,
        ...(status === undefined ? {} : { status }),
        uncertain: failure.uncertain === true,
      })
      throw failure
    } finally {
      clearTimeout(timer)
    }
  }

  return { publish }
}
