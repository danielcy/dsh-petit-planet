/**
 * Read-only adapter for the public 星布终端 (xbgdtool.com) online data.
 *
 * Only the national-server (cn) GET endpoints under the fixed API base path are
 * reachable. Callers never supply a URL, region, cookie or login state.
 */

import { log as hostLog } from './log.js'

export const ONLINE_SOURCE_LABEL = '星布终端（xbgdtool.com）'

const API_BASE_PATH = '/9QOGpLQP5SxypD4W'
const BLUEPRINT_NOT_FOUND_TEXT = '蓝图编号不对'

const PATHS = Object.freeze({
  boot: '/v1/boot',
  market: '/v1/market',
  marketTops: '/v1/market/tops',
  shops: '/v1/shops',
  consign: '/v1/consign',
  blueprints: '/v1/blueprints',
  blueprint: '/v1/blueprint',
  pbp: '/v1/pbp',
  planet: '/v1/planet',
})

const ERROR_MESSAGES = Object.freeze({
  timeout: () => '上游请求超时',
  network: () => '无法连接上游服务',
  upstream: (status) => `上游返回异常状态（HTTP ${status ?? '未知'}）`,
  malformed: () => '上游响应格式异常',
})

export class OnlineSourceError extends Error {
  /**
   * @param {string} message
   * @param {{ kind?: 'timeout' | 'network' | 'upstream' | 'malformed', status?: number, op?: string }} [details]
   */
  constructor(message, { kind, status, op } = {}) {
    super(message)
    this.name = 'OnlineSourceError'
    this.kind = kind
    if (status !== undefined) this.status = status
    if (op !== undefined) this.op = op
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function bad() {
  throw new Error('malformed')
}

function requireString(value) {
  if (typeof value !== 'string') bad()
  return value
}

function optionalString(value) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') bad()
  return value
}

function optionalNumber(value) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) bad()
  return value
}

function toIsoSeconds(value) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) bad()
  const date = new Date(value * 1000)
  if (Number.isNaN(date.getTime())) bad()
  return date.toISOString()
}

function isBlueprintMissing(status, text) {
  return status === 404 || (status === 400 && text.includes(BLUEPRINT_NOT_FOUND_TEXT))
}

function normalizeBoot(data) {
  if (!isPlainObject(data)) bad()
  const { config, summary } = data
  if (!isPlainObject(config) || !isPlainObject(summary)) bad()
  if (!isPlainObject(config.market)) bad()
  if (typeof config.day !== 'number' || !Number.isFinite(config.day)) bad()
  if (typeof config.market.note !== 'string') bad()
  if (
    !Array.isArray(config.market.crops) ||
    !config.market.crops.every((crop) => typeof crop === 'string')
  ) {
    bad()
  }
  if (typeof summary.n !== 'number' || !Number.isFinite(summary.n)) bad()
  return {
    gameDay: String(config.day),
    crops: config.market.crops.slice(),
    cropNote: config.market.note,
    activePlanets: summary.n,
    marketSummary: normalizeCropSummary(summary.m),
    shopCounts: normalizeItemCounts(summary.s),
    seedCounts: normalizeItemCounts(summary.e),
    consignCounts: normalizeConsignCounts(summary.c),
    specialCounts: normalizeItemCounts(summary.f),
  }
}

function normalizeCropSummary(value) {
  if (value === undefined || value === null) return {}
  if (!isPlainObject(value)) bad()
  const output = {}
  for (const [crop, row] of Object.entries(value)) {
    if (crop.trim() === '' || !Array.isArray(row) || row.length < 2) bad()
    output[crop] = {
      price: optionalNumber(row[0]),
      planetCount: requireNumber(row[1]),
      quoteCount: row.length > 2 ? requireNumber(row[2]) : 0,
    }
  }
  return output
}

function normalizeItemCounts(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length % 2 !== 0) bad()
  const output = []
  for (let index = 0; index < value.length; index += 2) {
    output.push({
      onlineItemId: requireNumber(value[index]),
      count: requireNumber(value[index + 1]),
    })
  }
  return output
}

function normalizeConsignCounts(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length % 3 !== 0) bad()
  const output = []
  for (let index = 0; index < value.length; index += 3) {
    output.push({
      onlineItemId: requireNumber(value[index]),
      planetCount: requireNumber(value[index + 1]),
      minPrice: requireNumber(value[index + 2]),
    })
  }
  return output
}

function buildPath(path, params = {}) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `${path}?${query}` : path
}

function normalizeMarket(data) {
  if (!isPlainObject(data)) bad()
  const crop = requireString(data.crop)
  if (!Array.isArray(data.l)) bad()
  const quotes = data.l.map((row) => {
    if (!Array.isArray(row)) bad()
    return {
      code: requireString(row[0]),
      price: optionalNumber(row[1]),
      updatedAt: toIsoSeconds(row[2]),
      source: optionalString(row[3]),
    }
  })
  return { crop, quotes }
}

function normalizeMarketTops(data) {
  if (!isPlainObject(data) || !isPlainObject(data.codes)) bad()
  const entries = []
  for (const [crop, codes] of Object.entries(data.codes)) {
    if (!Array.isArray(codes) || !codes.every((code) => typeof code === 'string')) bad()
    entries.push([crop, codes.slice()])
  }
  return Object.fromEntries(entries)
}

function requireNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) bad()
  return value
}

function findLastString(row, start) {
  for (let index = row.length - 1; index >= start; index -= 1) {
    if (typeof row[index] === 'string') return row[index]
  }
  return null
}

function normalizeShops(data) {
  if (!isPlainObject(data) || !Array.isArray(data.l)) bad()
  return data.l.map((row) => {
    if (!Array.isArray(row)) bad()
    const code = requireString(row[0])
    if (!Array.isArray(row[1])) bad()
    let seeds = []
    if (row[2] !== undefined && row[2] !== null) {
      if (!Array.isArray(row[2])) bad()
      seeds = row[2].filter(Number.isFinite)
    }
    const shelves = row[1].filter(Number.isFinite)
    return {
      code,
      updatedAt: toIsoSeconds(row[3]),
      source: findLastString(row, 5),
      galaxy: optionalNumber(row[4]),
      shelves,
      seeds,
    }
  })
}

function resolveImage(value, apiBase) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  return `${apiBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
}

function blueprintIdOf(raw, fallbackId) {
  if (typeof raw.id === 'string' && raw.id !== '') return raw.id
  if (typeof raw.id === 'number' && Number.isFinite(raw.id)) return String(raw.id)
  if (fallbackId !== undefined && fallbackId !== null && fallbackId !== '') return String(fallbackId)
  bad()
}

function normalizeBlueprintItem(raw, fallbackId, apiBase) {
  if (!isPlainObject(raw)) bad()
  const id = blueprintIdOf(raw, fallbackId)
  if (raw.title !== undefined && raw.title !== null && typeof raw.title !== 'string') bad()
  if (raw.author !== undefined && raw.author !== null && typeof raw.author !== 'string') bad()
  if (raw.desc !== undefined && raw.desc !== null && typeof raw.desc !== 'string') bad()
  let tags = []
  if (raw.tags !== undefined && raw.tags !== null) {
    if (!Array.isArray(raw.tags)) bad()
    tags = raw.tags.filter((tag) => typeof tag === 'string')
  }
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    author: typeof raw.author === 'string' ? raw.author : '',
    tags,
    summary: typeof raw.desc === 'string' ? raw.desc : '',
    thumbnailUrl: resolveImage(raw.thumb, apiBase) ?? resolveImage(raw.img, apiBase),
    stats: {
      views: optionalNumber(raw.views),
      likes: optionalNumber(raw.likes),
      copies: optionalNumber(raw.copies),
    },
    createdAt: toIsoSeconds(raw.created),
    code: optionalString(raw.code),
  }
}

function normalizeBlueprints(data, apiBase) {
  if (!isPlainObject(data) || !Array.isArray(data.l)) bad()
  return {
    items: data.l.map((raw) => normalizeBlueprintItem(raw, undefined, apiBase)),
    page: requireNumber(data.page),
    totalPages: requireNumber(data.pages),
    total: requireNumber(data.total),
  }
}

function normalizeBlueprintDetail(data, requestedId, apiBase) {
  let value = data
  if (Array.isArray(value)) {
    if (value.length === 0) return null
    value = value[0]
  }
  if (value === null || value === undefined) return null
  if (!isPlainObject(value)) bad()
  if (value.found === false) return null
  if (Object.keys(value).length === 0) return null
  const item = normalizeBlueprintItem(value, requestedId, apiBase)
  let codes = []
  if (Array.isArray(value.codes)) {
    codes = value.codes.filter((entry) => typeof entry === 'string')
  }
  if (codes.length === 0 && typeof value.code === 'string' && value.code !== '') codes = [value.code]
  const code =
    typeof value.code === 'string' && value.code !== '' ? value.code : (codes[0] ?? null)
  const description = typeof value.description === 'string' ? value.description : item.summary
  return { ...item, code, description, codes }
}

function optionalArray(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) bad()
  return value
}

function optionalStringArray(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) bad()
  return value.filter((entry) => typeof entry === 'string')
}

function readOnlineItemId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (Array.isArray(value)) {
    if (value.length === 0) bad()
    return readOnlineItemId(value[0])
  }
  if (isPlainObject(value)) {
    for (const key of ['onlineItemId', 'itemId', 'id', 'item']) {
      if (value[key] !== undefined && value[key] !== null) return readOnlineItemId(value[key])
    }
  }
  bad()
}

function readFlags(values) {
  const flags = []
  for (const value of values) {
    if (typeof value === 'string') flags.push(value)
  }
  return flags
}

function normalizePlanet(data, requestedCode) {
  if (!isPlainObject(data)) bad()
  if (data.found === false) {
    const code =
      typeof data.code === 'string' && data.code !== '' ? data.code : requestedCode
    return { code, found: false }
  }
  if (data.found !== true) bad()
  const code = requireString(data.code)
  let isPublic
  if (typeof data.pub === 'boolean') isPublic = data.pub
  else if (data.pub === 0 || data.pub === 1) isPublic = data.pub === 1
  else bad()
  const updatedAt = toIsoSeconds(data.updated)
  const galaxyId = optionalString(data.galaxy)
  const spec = optionalString(data.spec)
  const source = optionalString(data.src)

  let prices = []
  if (data.prices !== undefined && data.prices !== null) {
    if (!isPlainObject(data.prices)) bad()
    prices = Object.entries(data.prices).map(([crop, price]) => ({
      crop,
      price: optionalNumber(price),
      updatedAt,
      source,
    }))
  }

  const shelves = optionalArray(data.shop).map((entry) => ({
    onlineItemId: readOnlineItemId(entry),
  }))
  const seeds = optionalArray(data.seeds).map((entry) => ({
    onlineItemId: readOnlineItemId(entry),
  }))
  const consign = optionalArray(data.consign).map((entry) => {
    if (Array.isArray(entry)) {
      return {
        onlineItemId: readOnlineItemId(entry),
        price: optionalNumber(entry[1]),
        flags: readFlags(entry.slice(3)),
      }
    }
    if (isPlainObject(entry)) {
      return {
        onlineItemId: readOnlineItemId(entry),
        price: optionalNumber(entry.price),
        flags: optionalStringArray(entry.flags),
      }
    }
    bad()
  })

  return {
    code,
    found: true,
    public: isPublic,
    spec,
    updatedAt,
    galaxyId,
    prices,
    shelves,
    seeds,
    consign,
    consignAt: toIsoSeconds(data.consignAt),
    sources: optionalStringArray(data.sources),
    source,
  }
}

function normalizeConsign(data, targetItemId) {
  if (!isPlainObject(data) || !Array.isArray(data.l)) bad()
  const rows = data.l.map((row) => {
    if (!Array.isArray(row)) bad()
    const code = requireString(row[0])
    if (!Array.isArray(row[1])) bad()
    const entries = row[1].map((entry) => {
      if (!Array.isArray(entry)) bad()
      return {
        onlineItemId: requireNumber(entry[0]),
        count: optionalNumber(entry[1]),
        price: optionalNumber(entry[2]),
        note: optionalString(entry[3]),
        sold: optionalNumber(entry[4]),
        flags: readFlags(entry.slice(5)),
      }
    })
    const ts = optionalNumber(row[2])
    const source = typeof row[3] === 'string' ? row[3] : findLastString(row, 4)
    const target = entries.find((entry) => entry.onlineItemId === targetItemId)
    return {
      ts,
      result: {
        code,
        updatedAt: toIsoSeconds(ts),
        source,
        price: target ? target.price : null,
        entries,
      },
    }
  })
  rows.sort((left, right) => {
    if (left.ts === null) return right.ts === null ? 0 : 1
    if (right.ts === null) return -1
    return right.ts - left.ts
  })
  return rows.map((row) => row.result)
}

export function createOnlineSource({
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  timeoutMs = 10000,
  baseUrl = 'https://xbgdtool.com',
  log = hostLog,
} = {}) {
  const origin = String(baseUrl).replace(/\/+$/, '')
  const apiBase = `${origin}${API_BASE_PATH}`

  function readNow() {
    const current = now()
    const value = current instanceof Date ? current.getTime() : Number(current)
    return Number.isFinite(value) ? value : 0
  }

  function elapsedMs(started) {
    return Math.max(0, readNow() - started)
  }

  function logSuccess(op, status, started) {
    log?.info?.('online.source.request', {
      op,
      status: status ?? null,
      ms: elapsedMs(started),
    })
  }

  function logFailure(op, kind, status, started) {
    log?.warn?.('online.source.error', {
      op,
      kind,
      status: status ?? null,
      ms: elapsedMs(started),
    })
  }

  function fail(op, kind, status, started) {
    logFailure(op, kind, status, started)
    return new OnlineSourceError(ERROR_MESSAGES[kind](status), {
      kind,
      op,
      ...(typeof status === 'number' ? { status } : {}),
    })
  }

  async function readText(response) {
    if (response && typeof response.text === 'function') return await response.text()
    if (response && typeof response.json === 'function') {
      const data = await response.json()
      return data === undefined ? null : JSON.stringify(data)
    }
    return null
  }

  async function perform(op, path, { missing, allowEmpty = false } = {}) {
    const started = readNow()
    const controller = new AbortController()
    let timedOut = false
    let timer
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true
          controller.abort()
          reject(new OnlineSourceError(ERROR_MESSAGES.timeout(), { kind: 'timeout', op }))
        }, timeoutMs)
      })
      let fetchPromise
      try {
        fetchPromise = Promise.resolve(
          fetchImpl(apiBase + path, {
            method: 'GET',
            credentials: 'omit',
            signal: controller.signal,
          }),
        )
      } catch (error) {
        fetchPromise = Promise.reject(error)
      }
      let response
      try {
        response = await Promise.race([fetchPromise, timeoutPromise])
      } catch (error) {
        if (timedOut || error?.name === 'AbortError' || error?.kind === 'timeout') {
          throw fail(op, 'timeout', null, started)
        }
        throw fail(op, 'network', null, started)
      }
      const status = typeof response?.status === 'number' ? response.status : null
      const ok = status !== null ? status >= 200 && status < 300 : response?.ok === true
      let text
      try {
        text = await Promise.race([readText(response), timeoutPromise])
      } catch (error) {
        if (timedOut || error?.name === 'AbortError' || error?.kind === 'timeout') {
          throw fail(op, 'timeout', null, started)
        }
        throw fail(op, 'network', status, started)
      }
      if (timedOut) throw fail(op, 'timeout', null, started)
      if (!ok) {
        if (typeof missing === 'function' && status !== null && missing(status, text ?? '')) {
          logFailure(op, 'upstream', status, started)
          return { outcome: 'missing', status, started }
        }
        throw fail(op, 'upstream', status, started)
      }
      if (typeof text !== 'string') throw fail(op, 'malformed', status, started)
      if (text.trim() === '') {
        if (allowEmpty) return { outcome: 'empty', status, started }
        throw fail(op, 'malformed', status, started)
      }
      let data
      try {
        data = JSON.parse(text)
      } catch {
        throw fail(op, 'malformed', status, started)
      }
      return { outcome: 'ok', data, status, started }
    } finally {
      clearTimeout(timer)
    }
  }

  function finish(op, status, started, normalize) {
    let result
    try {
      result = normalize()
    } catch {
      throw fail(op, 'malformed', status, started)
    }
    logSuccess(op, status, started)
    return result
  }

  async function fetchBoot() {
    const op = 'boot'
    const res = await perform(op, PATHS.boot)
    return finish(op, res.status, res.started, () => normalizeBoot(res.data))
  }

  async function fetchMarket(crop) {
    const op = 'market'
    if (typeof crop !== 'string' || crop.trim() === '') {
      throw new OnlineSourceError('无效的作物名称', { kind: 'malformed', op })
    }
    const res = await perform(op, buildPath(PATHS.market, { crop }))
    return finish(op, res.status, res.started, () => normalizeMarket(res.data))
  }

  async function fetchMarketTops() {
    const op = 'marketTops'
    const res = await perform(op, PATHS.marketTops)
    return finish(op, res.status, res.started, () => normalizeMarketTops(res.data))
  }

  function normalizeItemId(value, op) {
    let numeric = NaN
    if (typeof value === 'number') numeric = value
    else if (typeof value === 'string' && /^\d+$/.test(value)) numeric = Number(value)
    if (!Number.isFinite(numeric)) {
      throw new OnlineSourceError('无效的物品 id', { kind: 'malformed', op })
    }
    return numeric
  }

  async function fetchShops(onlineItemId) {
    const op = 'shops'
    const item = normalizeItemId(onlineItemId, op)
    const res = await perform(op, buildPath(PATHS.shops, { item }))
    return finish(op, res.status, res.started, () => normalizeShops(res.data))
  }

  async function fetchShopList({ page = 1, limit = 18 } = {}) {
    const op = 'shops'
    const res = await perform(op, buildPath(PATHS.shops, { n: limit, page }))
    return finish(op, res.status, res.started, () => normalizeShops(res.data))
  }

  async function fetchConsign(onlineItemId) {
    const op = 'consign'
    const item = normalizeItemId(onlineItemId, op)
    const res = await perform(op, buildPath(PATHS.consign, { item, sort: 'new' }))
    return finish(op, res.status, res.started, () => normalizeConsign(res.data, item))
  }

  function normalizeBlueprintId(value, op) {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    if (typeof value === 'string' && value.trim() !== '') return value
    throw new OnlineSourceError('无效的蓝图编号', { kind: 'malformed', op })
  }

  async function fetchBlueprints({ query = '', page = 1 } = {}) {
    const op = 'blueprints'
    const res = await perform(op, buildPath(PATHS.blueprints, { q: query, page }))
    return finish(op, res.status, res.started, () => normalizeBlueprints(res.data, apiBase))
  }

  async function fetchBlueprint(id) {
    const op = 'blueprint'
    const blueprintId = normalizeBlueprintId(id, op)
    const options = { missing: isBlueprintMissing, allowEmpty: true }

    const pbp = await perform(op, buildPath(PATHS.pbp, { id: blueprintId }), options)
    if (pbp.outcome === 'empty') {
      logSuccess(op, pbp.status, pbp.started)
      return null
    }
    if (pbp.outcome !== 'missing') {
      return finish(op, pbp.status, pbp.started, () =>
        normalizeBlueprintDetail(pbp.data, blueprintId, apiBase),
      )
    }

    const fallback = await perform(
      op,
      buildPath(PATHS.blueprint, { id: blueprintId }),
      options,
    )
    if (fallback.outcome === 'missing') return null
    if (fallback.outcome === 'empty') {
      logSuccess(op, fallback.status, fallback.started)
      return null
    }
    return finish(op, fallback.status, fallback.started, () =>
      normalizeBlueprintDetail(fallback.data, blueprintId, apiBase),
    )
  }

  async function fetchPlanet(code) {
    const op = 'planet'
    if (typeof code !== 'string' || code.trim() === '') {
      throw new OnlineSourceError('无效的星球码', { kind: 'malformed', op })
    }
    const res = await perform(op, buildPath(PATHS.planet, { code }), {
      missing: (status) => status === 404,
    })
    if (res.outcome === 'missing') {
      return { code, found: false }
    }
    return finish(op, res.status, res.started, () => normalizePlanet(res.data, code))
  }

  return {
    fetchBoot,
    fetchMarket,
    fetchMarketTops,
    fetchShops,
    fetchShopList,
    fetchConsign,
    fetchBlueprints,
    fetchBlueprint,
    fetchPlanet,
  }
}
