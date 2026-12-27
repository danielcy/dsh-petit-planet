/**
 * Official 好星友市集 HTTP source.
 *
 * Owns the only outbound requests to the miHoYo activity API: the account
 * exchange for `e_hyg_token`, reads (home/list/filter options) and writes
 * (market/goods publish). Every upstream failure is translated into a local
 * duck-typed `MarketError`; cookies, tokens and raw bodies never leave here.
 */

import { log as hostLog } from './log.js'

const DEFAULT_TIMEOUT_MS = 10000
const DEFAULT_MAX_CONCURRENT = 4
const GAME_BIZ = 'hyg_cn'
const LANG = 'zh-cn'

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const MARKET_HEADERS = Object.freeze({
  Accept: 'application/json',
  Origin: 'https://act.mihoyo.com',
  Referer: 'https://act.mihoyo.com/',
  'User-Agent': BROWSER_USER_AGENT,
})

const MARKET_PATHS = Object.freeze({
  home: '/event/hyg_wet_market/shop/home',
  list: '/event/hyg_wet_market/market/list',
  filterOptions: '/event/hyg_wet_market/market/filter_options',
  publishMarket: '/event/hyg_wet_market/market/publish',
  publishGoods: '/event/hyg_wet_market/goods/publish',
  goodsList: '/event/hyg_wet_market/goods/list',
})

const GOODS_L1 = Object.freeze([4, 5])
const GOODS_DICT_TYPES = Object.freeze(['furniture', 'clothing'])

const DICT_TYPES = Object.freeze({ Crop: 'crop', Seed: 'seed', Goods: 'goods' })
const MARKET_TYPES = new Set(['Crop', 'Seed', 'Goods'])
const PUBLISH_TYPES = new Set(['Crop', 'Seed'])

export class MarketError extends Error {
  /**
   * @param {string} message
   * @param {{
   *   kind: 'auth'|'invalid'|'not-found'|'conflict'|'unavailable'|'server',
   *   needsBinding?: true,
   *   reason?: 'unbound'|'incomplete'|'expired',
   *   retcode?: number,
   *   status?: number,
   *   uncertain?: true,
   * }} [detail]
   */
  constructor(message, detail = {}) {
    super(message)
    this.name = 'MarketError'
    if (detail.kind !== undefined) this.kind = detail.kind
    if (detail.needsBinding === true) this.needsBinding = true
    if (detail.reason !== undefined) this.reason = detail.reason
    if (detail.retcode !== undefined && detail.retcode !== null) this.retcode = detail.retcode
    if (detail.status !== undefined && detail.status !== null) this.status = detail.status
    if (detail.uncertain === true) this.uncertain = true
  }
}

function makeError(kind, message, detail = {}) {
  return new MarketError(message, { ...detail, kind })
}

function malformed() {
  return makeError('server', '好星友市集响应格式异常', {})
}

function authExpired(status, retcode) {
  return makeError('auth', '好星友市集登录态已过期，请重新扫码', {
    needsBinding: true,
    reason: 'expired',
    status,
    retcode,
  })
}

function errorForRetcode(retcode, status) {
  if (retcode === -100 || retcode === 10001) return authExpired(status, retcode)
  return makeError('unavailable', '好星友市集返回异常，请稍后重试', { status, retcode })
}

function errorForStatus(status, retcode) {
  if (status === 401 || status === 403) return authExpired(status, retcode)
  return makeError('unavailable', '好星友市集服务暂时不可用，请稍后重试', { status, retcode })
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function numeric(value, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function optionalNumber(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw malformed()
    return value
  }
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) throw malformed()
    return parsed
  }
  throw malformed()
}

function toIso(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null
    const ms = value >= 1e12 ? value : value * 1000
    const date = new Date(ms)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return null
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const seconds = Number(trimmed)
      if (!Number.isFinite(seconds) || seconds <= 0) return null
      const ms = seconds >= 1e12 ? seconds : seconds * 1000
      const date = new Date(ms)
      return Number.isNaN(date.getTime()) ? null : date.toISOString()
    }
    const parsed = Date.parse(trimmed)
    if (Number.isNaN(parsed)) return null
    return new Date(parsed).toISOString()
  }
  return null
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string') return value
  }
  return ''
}

function normalizePlayer(raw) {
  if (!isPlainObject(raw)) throw malformed()
  return {
    uid: raw.uid === undefined || raw.uid === null ? '' : String(raw.uid),
    nickname: typeof raw.nickname === 'string' ? raw.nickname : '',
    avatar: firstString(raw.avatar_url, raw.avatar),
  }
}

function normalizeItem(raw) {
  if (!isPlainObject(raw)) throw malformed()
  const rawId = raw.item_id ?? raw.itemId ?? raw.id
  if (
    rawId === undefined ||
    rawId === null ||
    (typeof rawId !== 'string' && typeof rawId !== 'number') ||
    String(rawId).trim() === ''
  ) {
    throw malformed()
  }
  if (raw.name !== undefined && raw.name !== null && typeof raw.name !== 'string') throw malformed()
  const icon = raw.icon_url ?? raw.iconUrl
  if (icon !== undefined && icon !== null && typeof icon !== 'string') throw malformed()
  return {
    itemId: String(rawId),
    name: typeof raw.name === 'string' ? raw.name : '',
    iconUrl: typeof icon === 'string' ? icon : '',
    price: optionalNumber(raw.price),
    priceMultiplier: optionalNumber(raw.price_multiplier ?? raw.priceMultiplier ?? null),
    categoryName: String(raw.category_name ?? raw.categoryName ?? ''),
    categoryL1: String(raw.category_l1 ?? raw.categoryL1 ?? ''),
    categoryL2: String(raw.category_l2 ?? raw.categoryL2 ?? ''),
  }
}

function normalizeCountdown(raw) {
  if (raw === undefined || raw === null) {
    return { remainSeconds: 0, refreshStart: null, refreshEnd: null, serverTime: null }
  }
  if (!isPlainObject(raw)) throw malformed()
  return {
    remainSeconds: numeric(raw.remain_seconds ?? raw.remainSeconds, 0),
    refreshStart: toIso(raw.refresh_start_time ?? raw.refreshStartTime ?? null),
    refreshEnd: toIso(raw.refresh_end_time ?? raw.refreshEndTime ?? null),
    serverTime: toIso(raw.server_time ?? raw.serverTime ?? null),
  }
}

function normalizeVisitCode(raw) {
  if (raw === undefined || raw === null) {
    return { available: false, code: null, remainSeconds: 0 }
  }
  if (typeof raw === 'string') {
    const code = raw.trim()
    return { available: code !== '', code: code !== '' ? code : null, remainSeconds: 0 }
  }
  if (!isPlainObject(raw)) throw malformed()
  const available =
    raw.available === true || raw.available === 1 || raw.available === '1'
  return {
    available,
    code: typeof raw.code === 'string' && raw.code !== '' ? raw.code : null,
    remainSeconds: numeric(raw.remain_seconds ?? raw.remainSeconds, 0),
  }
}

function normalizeStalePeriod(raw) {
  if (raw === undefined || raw === null) {
    return { remainSeconds: 0, expireAt: null }
  }
  if (typeof raw === 'boolean') {
    return { remainSeconds: 0, expireAt: null }
  }
  if (!isPlainObject(raw)) throw malformed()
  return {
    remainSeconds: numeric(raw.remain_seconds ?? raw.remainSeconds, 0),
    expireAt: toIso(
      raw.expire_at ?? raw.expire_time ?? raw.expireAt ?? raw.expireTime ?? null,
    ),
  }
}

function normalizeIdString(value) {
  return value === undefined || value === null ? '' : String(value)
}

function normalizeNullableId(value) {
  return value === undefined || value === null || value === '' ? null : String(value)
}

function normalizeListEntry(raw) {
  if (!isPlainObject(raw)) throw malformed()
  const itemRaw = raw.item !== undefined && raw.item !== null ? raw.item : raw
  const publisherRaw =
    raw.publisher === undefined || raw.publisher === null ? {} : raw.publisher
  if (!isPlainObject(publisherRaw)) throw malformed()
  return {
    publishId: normalizeIdString(raw.publish_id ?? raw.publishId),
    batchId: normalizeIdString(raw.batch_id ?? raw.batchId),
    publisher: normalizePlayer(publisherRaw),
    item: normalizeItem(itemRaw),
    visitCode: normalizeVisitCode(raw.visit_code),
    stalePeriod: normalizeStalePeriod(raw.stale_period),
  }
}

function normalizeHome({ json }) {
  if (!isPlainObject(json) || !isPlainObject(json.data)) throw malformed()
  const data = json.data
  if (!isPlainObject(data.player)) throw malformed()
  if (!Array.isArray(data.crops) || !Array.isArray(data.seeds) || !Array.isArray(data.goods)) {
    throw malformed()
  }
  return {
    player: normalizePlayer(data.player),
    crops: data.crops.map(normalizeItem),
    seeds: data.seeds.map(normalizeItem),
    goods: data.goods.map(normalizeItem),
    countdowns: {
      crop: normalizeCountdown(data.crop_countdown),
      seed: normalizeCountdown(data.seed_countdown),
      goods: normalizeCountdown(data.goods_countdown),
      weekly: normalizeCountdown(data.weekly_countdown),
    },
    visitCode: normalizeVisitCode(data.visit_code),
    timezone: typeof data.timezone === 'string' ? data.timezone : '',
    flags: {
      cropPriceFromMuip: Boolean(data.crop_price_from_muip),
      cropPriceFromMarketPool: Boolean(data.crop_price_from_market_pool),
    },
    lastSaveTime: toIso(data.last_save_time ?? null),
  }
}

function comparePublishIdsDesc(left, right) {
  if (left === right) return 0
  if (left === '') return 1
  if (right === '') return -1
  if (/^\d+$/.test(left) && /^\d+$/.test(right)) {
    const a = BigInt(left)
    const b = BigInt(right)
    return a === b ? 0 : a > b ? -1 : 1
  }
  return left.localeCompare(right)
}

function mergeGoodsLists(left, right) {
  const seen = new Map()
  for (const entry of [...left.entries, ...right.entries]) {
    const key =
      entry.publishId !== ''
        ? `publish:${entry.publishId}`
        : `item:${entry.batchId}:${entry.item.itemId}:${entry.item.price}`
    if (!seen.has(key)) seen.set(key, entry)
  }
  return {
    type: 'Goods',
    entries: [...seen.values()].sort((a, b) =>
      comparePublishIdsDesc(a.publishId, b.publishId),
    ),
    pageSize: Math.max(left.pageSize, right.pageSize),
    curBatchId: left.curBatchId || right.curBatchId,
    prevBatchId: left.prevBatchId ?? right.prevBatchId,
    curRefreshEndTime: left.curRefreshEndTime ?? right.curRefreshEndTime,
  }
}

function mergeGoodsOptions(left, right) {
  const seen = new Set()
  const items = []
  for (const item of [...left.items, ...right.items]) {
    if (seen.has(item.itemId)) continue
    seen.add(item.itemId)
    items.push(item)
  }
  return {
    type: 'Goods',
    items,
    offset: Math.max(left.offset, right.offset),
    hasMore: left.hasMore || right.hasMore,
  }
}

function normalizeList({ json }, type) {
  if (!isPlainObject(json) || !isPlainObject(json.data)) throw malformed()
  const data = json.data
  if (!Array.isArray(data.entries)) throw malformed()
  return {
    type,
    entries: data.entries.map(normalizeListEntry),
    pageSize: numeric(data.page_size ?? data.pageSize, 0),
    curBatchId: normalizeIdString(data.cur_batch_id ?? data.curBatchId),
    prevBatchId: normalizeNullableId(data.prev_batch_id ?? data.prevBatchId),
    curRefreshEndTime: toIso(data.cur_refresh_end_time ?? data.curRefreshEndTime ?? null),
  }
}

function normalizeOptions({ json }, type) {
  if (!isPlainObject(json) || !isPlainObject(json.data)) throw malformed()
  const data = json.data
  if (!Array.isArray(data.items)) throw malformed()
  return {
    type,
    items: data.items.map((entry) => {
      if (!isPlainObject(entry)) throw malformed()
      const rawId = entry.id ?? entry.item_id ?? entry.itemId
      if (rawId === undefined || rawId === null || String(rawId).trim() === '') {
        throw malformed()
      }
      const name = entry.value ?? entry.name
      return {
        itemId: String(rawId),
        name: typeof name === 'string' ? name : String(name ?? ''),
      }
    }),
    offset: numeric(data.offset, 0),
    hasMore:
      data.has_more === true ||
      data.has_more === 1 ||
      data.has_more === '1' ||
      data.hasMore === true,
  }
}

function normalizePublishResult({ json }) {
  if (!isPlainObject(json)) throw malformed()
  const data = json.data
  if (data === undefined || data === null) return {}
  if (!isPlainObject(data)) throw malformed()
  const ids = []
  for (const key of ['publish_id', 'batch_id']) {
    const value = data[key]
    if (value !== undefined && value !== null && value !== '') ids.push(String(value))
  }
  return ids.length > 0 ? { remoteIds: ids } : {}
}

function splitCookieHeader(value) {
  return String(value)
    .split(/,(?=\s*[^;,=\s]+=)/)
    .map((piece) => piece.trim())
    .filter(Boolean)
}

function readSetCookies(headers) {
  if (!headers) return []
  if (typeof headers.getSetCookie === 'function') {
    const list = headers.getSetCookie()
    if (Array.isArray(list) && list.length > 0) return list.map(String)
  }
  if (typeof headers.get === 'function') {
    const joined = headers.get('set-cookie')
    if (joined) return splitCookieHeader(joined)
  }
  if (typeof headers === 'object') {
    const raw = headers['set-cookie'] ?? headers['Set-Cookie']
    if (Array.isArray(raw)) return raw.map(String)
    if (typeof raw === 'string') return splitCookieHeader(raw)
  }
  return []
}

function deriveTokenFromHeaders(headers) {
  let token = null
  let maxAgeSeconds
  for (const cookie of readSetCookies(headers)) {
    const first = cookie.split(';')[0] ?? ''
    const index = first.indexOf('=')
    if (index <= 0) continue
    const name = first.slice(0, index).trim()
    const value = first.slice(index + 1).trim()
    if (name.toLowerCase() !== 'e_hyg_token' || value === '') continue
    token = value
    const match = /(?:^|;)\s*max-age\s*=\s*(-?\d+)/i.exec(cookie)
    if (match) {
      const parsed = Number(match[1])
      maxAgeSeconds = Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
    } else {
      maxAgeSeconds = undefined
    }
  }
  return { token, maxAgeSeconds }
}

function normalizeExchange({ json, headers }) {
  const fromHeader = deriveTokenFromHeaders(headers)
  let token = fromHeader.token
  let maxAgeSeconds = fromHeader.maxAgeSeconds
  if (!token && isPlainObject(json)) {
    const data = isPlainObject(json.data) ? json.data : null
    const candidates = [json.token, json.e_hyg_token, data?.token, data?.e_hyg_token]
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate !== '') {
        token = candidate
        break
      }
    }
  }
  if (!token) {
    throw makeError('server', '好星友市集换票响应缺少凭证', {})
  }
  const result = { token }
  if (typeof maxAgeSeconds === 'number') result.maxAgeSeconds = maxAgeSeconds
  return result
}

function buildExchangeCookie({ accountId, cookieToken }) {
  const parts = []
  if (accountId) {
    parts.push(`account_id_v2=${accountId}`, `account_id=${accountId}`)
  }
  if (cookieToken) {
    parts.push(`cookie_token_v2=${cookieToken}`, `cookie_token=${cookieToken}`)
  }
  return parts.join('; ')
}

function buildQuery(params) {
  const search = new URLSearchParams()
  for (const [key, value] of params) search.append(key, value)
  const query = search.toString()
  return query ? `?${query}` : ''
}

function createSemaphore(limit) {
  let active = 0
  const waiters = []
  function grant() {
    active += 1
    let released = false
    return () => {
      if (released) return
      released = true
      active -= 1
      while (active < limit && waiters.length > 0) {
        const next = waiters.shift()
        next()
      }
    }
  }
  return function acquire() {
    return new Promise((resolve) => {
      if (active < limit) resolve(grant())
      else waiters.push(() => resolve(grant()))
    })
  }
}

function toMarketError(error, context) {
  let result
  if (error?.name === 'MarketError' && typeof error.kind === 'string') {
    result = error
  } else if (error?.kind === 'auth') {
    result = makeError('auth', '好星友市集登录态已过期，请重新扫码', {
      needsBinding: true,
      reason: error.reason ?? 'expired',
      retcode: error.retcode,
    })
  } else {
    result = makeError('server', '好星友市集返回了无法解析的响应', {})
  }
  if (
    result.status === undefined &&
    typeof context.status === 'number'
  ) {
    result.status = context.status
  }
  if (result.retcode === undefined && typeof context.retcode === 'number') {
    result.retcode = context.retcode
  }
  if (
    context.isWrite &&
    result.kind === 'server' &&
    result.uncertain === undefined &&
    typeof context.status === 'number' &&
    context.status >= 200 &&
    context.status < 300
  ) {
    result.uncertain = true
  }
  return result
}

function validateNonNegativeInt(value, fallback, label) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return Number(value.trim())
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw makeError('invalid', `${label} 必须是非负整数`, {})
  }
  return value
}

export function createMarketSource({
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  exchangeBaseUrl = 'https://api-takumi.mihoyo.com',
  marketBaseUrl = 'https://api-takumi.mihoyo.com',
  maxConcurrent = DEFAULT_MAX_CONCURRENT,
  log = hostLog,
} = {}) {
  const exchangeOrigin = String(exchangeBaseUrl).replace(/\/+$/, '')
  const marketOrigin = String(marketBaseUrl).replace(/\/+$/, '')
  const limit =
    typeof maxConcurrent === 'number' && Number.isInteger(maxConcurrent) && maxConcurrent > 0
      ? maxConcurrent
      : DEFAULT_MAX_CONCURRENT
  const acquire = createSemaphore(limit)

  function readNow() {
    const current = now()
    const value = current instanceof Date ? current.getTime() : Number(current)
    return Number.isFinite(value) ? value : 0
  }

  function elapsedMs(started) {
    return Math.max(0, readNow() - started)
  }

  function logRequest(op, status, started, outcome) {
    log?.info?.('market.source.request', {
      op,
      status: typeof status === 'number' ? status : null,
      ms: elapsedMs(started),
      outcome,
    })
  }

  function logError(op, error, started) {
    const fields = { op, kind: error.kind, ms: elapsedMs(started) }
    if (typeof error.status === 'number') fields.status = error.status
    if (typeof error.retcode === 'number') fields.retcode = error.retcode
    log?.warn?.('market.source.error', fields)
  }

  function requireToken(token) {
    if (typeof token !== 'string' || token === '') {
      throw makeError('auth', '好星友市集登录态缺失，请重新扫码', {
        needsBinding: true,
        reason: 'expired',
      })
    }
    return token
  }

  async function execute(op, {
    url,
    method = 'GET',
    headers,
    body,
    isWrite = false,
    exchange = false,
    normalize,
  }) {
    const release = await acquire()
    const started = readNow()
    let status = null
    let retcode
    let timer
    try {
      const controller = new AbortController()
      const timeoutError = new Error('market-source-timeout')
      timeoutError.name = 'MarketTimeoutError'
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort()
          reject(timeoutError)
        }, timeoutMs)
      })

      let response
      try {
        const fetchPromise = Promise.resolve().then(() =>
          fetchImpl(url, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: controller.signal,
            credentials: 'omit',
            redirect: 'manual',
          }),
        )
        response = await Promise.race([fetchPromise, timeoutPromise])
      } catch (error) {
        if (error?.name === 'AbortError' || error?.name === 'MarketTimeoutError') {
          throw makeError('unavailable', '好星友市集请求超时，请稍后重试', isWrite ? { uncertain: true } : {})
        }
        throw makeError('unavailable', '无法连接好星友市集，请稍后重试', isWrite ? { uncertain: true } : {})
      }

      status = typeof response?.status === 'number' ? response.status : null
      const ok =
        status !== null ? status >= 200 && status < 300 : response?.ok === true

      let text = ''
      try {
        const textPromise = Promise.resolve().then(async () => {
          if (response && typeof response.text === 'function') return await response.text()
          if (response && typeof response.json === 'function') {
            const data = await response.json()
            return data === undefined ? '' : JSON.stringify(data)
          }
          return ''
        })
        text = await Promise.race([textPromise, timeoutPromise])
      } catch (error) {
        if (error?.name === 'AbortError' || error?.name === 'MarketTimeoutError') {
          throw makeError('unavailable', '好星友市集请求超时，请稍后重试', isWrite ? { uncertain: true } : {})
        }
        throw makeError('unavailable', '无法连接好星友市集，请稍后重试', isWrite ? { uncertain: true } : {})
      }

      let json = null
      let jsonParsed = false
      if (typeof text === 'string' && text.trim() !== '') {
        try {
          json = JSON.parse(text)
          jsonParsed = true
        } catch {
          json = null
          jsonParsed = false
        }
      }

      if (isPlainObject(json)) {
        const rawRetcode = json.retcode
        if (typeof rawRetcode === 'number' && Number.isFinite(rawRetcode)) {
          retcode = rawRetcode
        } else if (typeof rawRetcode === 'string' && /^-?\d+$/.test(rawRetcode.trim())) {
          retcode = Number(rawRetcode)
        }
      }

      if (!ok) {
        throw errorForStatus(status, retcode)
      }

      if (retcode !== undefined && retcode !== 0) {
        throw errorForRetcode(retcode, status)
      }

      if (!jsonParsed && !exchange) {
        throw makeError('server', '好星友市集返回了无法解析的响应', {
          status,
          retcode,
          ...(isWrite ? { uncertain: true } : {}),
        })
      }

      const value = normalize({
        json,
        jsonParsed,
        headers: response?.headers ?? null,
        status,
        text,
      })
      logRequest(op, status, started, 'ok')
      return value
    } catch (error) {
      const marketError = toMarketError(error, { status, retcode, isWrite })
      logRequest(op, status, started, 'error')
      logError(op, marketError, started)
      throw marketError
    } finally {
      if (timer !== undefined) clearTimeout(timer)
      release()
    }
  }

  return {
    async exchangeToken({ cookieToken, accountId, role } = {}) {
      const uid = role?.uid === undefined || role?.uid === null ? '' : String(role.uid)
      const region = typeof role?.region === 'string' ? role.region : ''
      const account = accountId === undefined || accountId === null ? '' : String(accountId)
      const cookie = typeof cookieToken === 'string' ? cookieToken : ''
      if (!cookie || !account || !uid || !region) {
        throw makeError('auth', '当前绑定缺少好星友市集换票所需信息', {
          needsBinding: true,
          reason: 'incomplete',
        })
      }
      return execute('exchange', {
        url: `${exchangeOrigin}/common/badge/v1/login/account?game_biz=${GAME_BIZ}&lang=${LANG}`,
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': BROWSER_USER_AGENT,
          Cookie: buildExchangeCookie({ accountId: account, cookieToken: cookie }),
        },
        body: { game_biz: GAME_BIZ, lang: LANG, region, uid },
        exchange: true,
        normalize: normalizeExchange,
      })
    },

    async home(token) {
      const value = requireToken(token)
      return execute('home', {
        url: `${marketOrigin}${MARKET_PATHS.home}?game_biz=${GAME_BIZ}&lang=${LANG}`,
        method: 'GET',
        headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
        normalize: normalizeHome,
      })
    },

    async list(token, { type, filterItemId } = {}) {
      const value = requireToken(token)
      if (!MARKET_TYPES.has(type)) {
        throw makeError('invalid', '无效的市集类型', {})
      }
      const filterId = validateNonNegativeInt(filterItemId, 0, 'filterItemId')
      if (type === 'Goods') {
        const pages = await Promise.all(
          GOODS_L1.map((categoryL1) =>
            execute('list', {
              url:
                `${marketOrigin}${MARKET_PATHS.goodsList}` +
                buildQuery([
                  ['category_l1', String(categoryL1)],
                  ['category_l2', '0'],
                  ['filter_item_id', String(filterId)],
                  ['game_biz', GAME_BIZ],
                  ['lang', LANG],
                ]),
              method: 'GET',
              headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
              normalize: (context) => normalizeList(context, type),
            }),
          ),
        )
        return mergeGoodsLists(pages[0], pages[1])
      }
      return execute('list', {
        url:
          `${marketOrigin}${MARKET_PATHS.list}` +
          buildQuery([
            ['type', type],
            ['filter_item_id', String(filterId)],
            ['game_biz', GAME_BIZ],
            ['lang', LANG],
          ]),
        method: 'GET',
        headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
        normalize: (context) => normalizeList(context, type),
      })
    },

    async filterOptions(token, { type, query, offset, limit } = {}) {
      const value = requireToken(token)
      if (!MARKET_TYPES.has(type)) {
        throw makeError('invalid', '无效的市集类型', {})
      }
      const safeOffset = validateNonNegativeInt(offset, 0, 'offset')
      const safeLimit = validateNonNegativeInt(limit, 10, 'limit')
      const safeQuery = typeof query === 'string' ? query : ''
      const dictTypes = type === 'Goods' ? GOODS_DICT_TYPES : [DICT_TYPES[type]]
      const pages = await Promise.all(
        dictTypes.map((dictType) =>
          execute('filterOptions', {
            url:
              `${marketOrigin}${MARKET_PATHS.filterOptions}` +
              buildQuery([
                ['dict_type', dictType],
                ['offset', String(safeOffset)],
                ['limit', String(safeLimit)],
                ...(safeQuery !== '' ? [['value', safeQuery]] : []),
                ['game_biz', GAME_BIZ],
                ['lang', LANG],
              ]),
            method: 'GET',
            headers: { ...MARKET_HEADERS, Cookie: `e_hyg_token=${value}` },
            normalize: (context) => normalizeOptions(context, type),
          }),
        ),
      )
      return type === 'Goods' ? mergeGoodsOptions(pages[0], pages[1]) : pages[0]
    },

    async publishMarket(token, { type, withVisitCode } = {}) {
      const value = requireToken(token)
      if (!PUBLISH_TYPES.has(type)) {
        throw makeError('invalid', '无效的市集上架类型', {})
      }
      const payload = { type }
      if (withVisitCode !== undefined && withVisitCode !== null) {
        payload.with_visit_code = Boolean(withVisitCode)
      }
      return execute('publishMarket', {
        url: `${marketOrigin}${MARKET_PATHS.publishMarket}?game_biz=${GAME_BIZ}&lang=${LANG}`,
        method: 'POST',
        headers: {
          ...MARKET_HEADERS,
          'Content-Type': 'application/json',
          Cookie: `e_hyg_token=${value}`,
        },
        body: payload,
        isWrite: true,
        normalize: normalizePublishResult,
      })
    },

    async publishGoods(token, { withVisitCode } = {}) {
      const value = requireToken(token)
      const payload = {}
      if (withVisitCode !== undefined && withVisitCode !== null) {
        payload.with_visit_code = Boolean(withVisitCode)
      }
      return execute('publishGoods', {
        url: `${marketOrigin}${MARKET_PATHS.publishGoods}?game_biz=${GAME_BIZ}&lang=${LANG}`,
        method: 'POST',
        headers: {
          ...MARKET_HEADERS,
          'Content-Type': 'application/json',
          Cookie: `e_hyg_token=${value}`,
        },
        body: payload,
        isWrite: true,
        normalize: normalizePublishResult,
      })
    },
  }
}
