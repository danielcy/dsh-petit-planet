// Wiring checks for the 好星友市集 feature: HTTP dispatch, body parsing,
// official-adapter disable switch, host assembly, binding/token flow, publish
// scenarios and the full-stack client round trip. Everything is offline: fake
// and late-bound global fetch stand in for miHoYo and xbgdtool.
// Run with: node --test test/market-wiring.test.mjs

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { pathToFileURL } from 'node:url'
import { buildSync } from 'esbuild'

import { apply } from '../src/host/index.js'
import { configureLogMode } from '../src/host/log.js'
import { createMarketRouter } from '../src/host/market-api.js'
import { createMarketAuth } from '../src/host/market-auth.js'
import { createMarketPublisher } from '../src/host/market-publish.js'
import { createMarketService } from '../src/host/market-service.js'
import { createXbgdtoolWriter } from '../src/host/market-xbgdtool-writer.js'
import { createApiHandler } from '../src/host/routes.js'
import { readBinding as readStoredBinding } from '../src/host/store.js'

const ROUTE_PREFIX = '/petit-planet/api'
const ENTRY = new URL('../src/host/index.js', import.meta.url)
const CLIENT_ENTRY = new URL('../src/client/market-api.ts', import.meta.url).pathname

const clientBuildDir = await mkdtemp(join(tmpdir(), 'petit-planet-market-client-'))
const clientBundlePath = join(clientBuildDir, 'market-api.mjs')
buildSync({
  entryPoints: [CLIENT_ENTRY],
  outfile: clientBundlePath,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})
const { createMarketApiClient } = await import(pathToFileURL(clientBundlePath).href)
after(async () => {
  await rm(clientBuildDir, { recursive: true, force: true })
})

function createReq({ method = 'GET', url, headers = {}, body } = {}) {
  const chunks = body === undefined ? [] : [Buffer.from(body)]
  return {
    method,
    url,
    headers,
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
}

function createRes() {
  /** @type {Map<string, unknown>} */
  const headers = new Map()
  return {
    headers,
    statusCode: 200,
    /** @type {string | undefined} */
    body: undefined,
    /** @param {string} name @param {unknown} value */
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value)
    },
    /** @param {string} name */
    getHeader(name) {
      return headers.get(name.toLowerCase())
    },
    /** @param {string} [body] */
    end(body) {
      this.body = body
    },
  }
}

function createCollector() {
  /** @type {{level: string, event: string, fields: Record<string, any>}[]} */
  const events = []
  /** @param {string} level */
  const at = (level) => (event, fields = {}) => events.push({ level, event, fields })
  return { events, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

function createFakeHostContext({ bindingRecord = null } = {}) {
  const effects = []
  const tools = []
  const registrations = []
  const credentials = {
    record: bindingRecord,
    async readRecord() {
      return this.record
    },
  }
  const ctx = {
    credentials,
    get() {
      return undefined
    },
    effect(factory, label) {
      effects.push({ label, dispose: factory() })
      return () => {}
    },
    webServer: {
      register(options) {
        registrations.push(options)
        return () => {}
      },
    },
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {}
      },
    },
  }
  return { ctx, credentials, effects, tools, registrations }
}

const COMPLETE_BINDING = {
  accountId: 'acc-1001',
  mid: 'mid-1',
  ltoken: 'LTOKEN_SECRET_NEVER_SENT',
  cookieToken: 'COOKIE_TOKEN_SECRET_ABC',
  boundAt: '2026-12-01T00:00:00.000Z',
  account: {
    uid: '1001001',
    nickname: '星友',
    region: 'prod_gf_cn',
    regionName: '国服',
    galaxyName: '星河',
  },
}

function grantRecord(binding) {
  return binding ? { kind: 'grant', payload: structuredClone(binding) } : null
}

async function invoke(handler, req) {
  const res = createRes()
  const owned = await handler(req, res)
  assert.equal(owned, true, '请求应由 API handler 接管')
  let body
  if (res.body !== undefined) {
    try {
      body = JSON.parse(res.body)
    } catch {
      body = undefined
    }
  }
  return { status: res.statusCode, body, raw: res.body, headers: res.headers }
}

async function useTempHome(t) {
  const dir = await mkdtemp(join(tmpdir(), 'petit-planet-market-wiring-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await rm(dir, { recursive: true, force: true })
  })
  return dir
}

function jsonResponse(status, body, setCookies = []) {
  const cookies = [...setCookies]
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      getSetCookie: () => [...cookies],
      get: (name) => {
        const key = String(name).toLowerCase()
        if (key === 'set-cookie') return cookies.join(', ')
        if (key === 'content-type') return 'application/json; charset=utf-8'
        return null
      },
    },
    text: async () => text,
    json: async () => JSON.parse(text),
  }
}

function headerValue(headers, name) {
  if (!headers) return undefined
  if (typeof headers.get === 'function') {
    const direct = headers.get(name)
    if (direct !== null && direct !== undefined) return direct
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name.toLowerCase()) return value
  }
  return undefined
}

function rawHomeData(overrides = {}) {
  return {
    player: {
      uid: 1001001,
      nickname: '星友',
      avatar_id: '7',
      avatar_url: 'https://img.example/a.png',
      region_name: '国服',
    },
    crops: [
      {
        item_id: 11,
        name: '小麦',
        icon_url: 'https://img.example/wheat.png',
        price: 120,
        category_name: '作物',
        category_l1: 1,
        category_l2: 2,
        price_multiplier: 1.5,
      },
      {
        item_id: 12,
        name: '苹果',
        icon_url: 'https://img.example/apple.png',
        price: 80,
        category_name: '作物',
        category_l1: 1,
        category_l2: 2,
        price_multiplier: 1.2,
      },
      {
        item_id: 13,
        name: '萝卜',
        icon_url: 'https://img.example/radish.png',
        price: 30,
        category_name: '作物',
        category_l1: 1,
        category_l2: 2,
        price_multiplier: 1,
      },
    ],
    seeds: [
      {
        item_id: 21,
        name: '小麦种子',
        icon_url: '',
        price: null,
        category_name: '种子',
        category_l1: 3,
        category_l2: null,
        price_multiplier: null,
      },
    ],
    goods: [
      {
        item_id: 31,
        name: '花盆',
        icon_url: '',
        price: 50,
        category_name: '商品',
        category_l1: 4,
        category_l2: '',
        price_multiplier: null,
      },
    ],
    crop_countdown: {
      server_time: 1766650000,
      refresh_end_time: 1766657000,
      remain_seconds: 7000,
      refresh_start_time: 1766650000,
      logged_in_current_slot: true,
    },
    seed_countdown: {
      server_time: 1766650000,
      refresh_end_time: 1766684000,
      remain_seconds: 34000,
      refresh_start_time: null,
    },
    goods_countdown: {
      server_time: 1766650000,
      refresh_end_time: 1766684000,
      remain_seconds: 34000,
      refresh_start_time: null,
    },
    weekly_countdown: null,
    visit_code: { available: true, code: 'ABCD1234', remain_seconds: 3600 },
    timezone: 'Asia/Shanghai',
    crop_price_from_muip: true,
    crop_price_from_market_pool: false,
    last_save_time: 1766649000,
    first_login_time: 1,
    ...overrides,
  }
}

function normalizedHomeData(overrides = {}) {
  return {
    player: { uid: '1001001', nickname: '星友', avatar: 'https://img.example/a.png' },
    crops: [
      {
        itemId: '11',
        name: '小麦',
        iconUrl: 'https://img.example/wheat.png',
        price: 120,
        priceMultiplier: 1.5,
        categoryName: '作物',
        categoryL1: '1',
        categoryL2: '2',
      },
      {
        itemId: '12',
        name: '苹果',
        iconUrl: 'https://img.example/apple.png',
        price: 80,
        priceMultiplier: 1.2,
        categoryName: '作物',
        categoryL1: '1',
        categoryL2: '2',
      },
      {
        itemId: '13',
        name: '萝卜',
        iconUrl: 'https://img.example/radish.png',
        price: 30,
        priceMultiplier: 1,
        categoryName: '作物',
        categoryL1: '1',
        categoryL2: '2',
      },
    ],
    seeds: [
      {
        itemId: '21',
        name: '小麦种子',
        iconUrl: '',
        price: null,
        priceMultiplier: null,
        categoryName: '种子',
        categoryL1: '3',
        categoryL2: '',
      },
    ],
    goods: [
      {
        itemId: '31',
        name: '花盆',
        iconUrl: '',
        price: 50,
        priceMultiplier: null,
        categoryName: '商品',
        categoryL1: '4',
        categoryL2: '',
      },
    ],
    countdowns: {
      crop: {
        remainSeconds: 7000,
        refreshStart: '2025-12-25T09:26:40.000Z',
        refreshEnd: '2025-12-25T11:23:20.000Z',
        serverTime: '2025-12-25T09:26:40.000Z',
      },
      seed: {
        remainSeconds: 34000,
        refreshStart: null,
        refreshEnd: '2025-12-26T00:00:00.000Z',
        serverTime: '2025-12-25T09:26:40.000Z',
      },
      goods: {
        remainSeconds: 34000,
        refreshStart: null,
        refreshEnd: '2025-12-26T00:00:00.000Z',
        serverTime: '2025-12-25T09:26:40.000Z',
      },
      weekly: { remainSeconds: 0, refreshStart: null, refreshEnd: null, serverTime: null },
    },
    visitCode: { available: true, code: 'ABCD1234', remainSeconds: 3600 },
    timezone: 'Asia/Shanghai',
    flags: { cropPriceFromMuip: true, cropPriceFromMarketPool: false },
    lastSaveTime: '2025-12-25T09:10:00.000Z',
    ...overrides,
  }
}

function listResponseData() {
  return {
    entries: [
      {
        publish_id: 9001,
        batch_id: '500',
        publisher: {
          uid: 1001001,
          nickname: '星友',
          avatar_id: '7',
          avatar_url: 'https://img.example/a.png',
          region_name: '国服',
        },
        item: {
          item_id: 11,
          name: '小麦',
          icon_url: 'https://img.example/wheat.png',
          price: 120,
          category_name: '作物',
          category_l1: 1,
          category_l2: 2,
          price_multiplier: 1.5,
        },
        visit_code: null,
        stale_period: null,
      },
    ],
    page_size: 10,
    cur_batch_id: '500',
    prev_batch_id: null,
    cur_refresh_end_time: '1766684000',
  }
}

function exchangeUrl() {
  return 'https://api-takumi.mihoyo.com/common/badge/v1/login/account?game_biz=hyg_cn&lang=zh-cn'
}

function marketUrl(path) {
  return `https://api-takumi.mihoyo.com/event/hyg_wet_market/${path}`
}

function rawMarketFetch({ homeData, listData, optionsData, exchangeBody, exchangeCookies } = {}) {
  const home = homeData ?? rawHomeData()
  const list = listData ?? listResponseData()
  const options = optionsData ?? {
    items: [
      { id: 5, value: '小麦' },
      { id: '6', value: '玉米' },
    ],
    has_more: true,
    offset: '20',
  }
  return async (url, init = {}) => {
    const parsed = new URL(String(url))
    if (parsed.pathname === '/common/badge/v1/login/account') {
      return jsonResponse(
        200,
        exchangeBody ?? { retcode: 0, message: 'OK' },
        exchangeCookies ?? [
          'e_hyg_token=MARKET_TOKEN_SECRET_XYZ; Path=/; Domain=mihoyo.com; Max-Age=172800; HttpOnly; Secure',
        ],
      )
    }
    if (parsed.pathname === '/event/hyg_wet_market/shop/home') {
      return jsonResponse(200, { retcode: 0, message: 'OK', data: home })
    }
    if (parsed.pathname === '/event/hyg_wet_market/market/list') {
      return jsonResponse(200, { retcode: 0, message: 'OK', data: list })
    }
    if (parsed.pathname === '/event/hyg_wet_market/market/filter_options') {
      return jsonResponse(200, { retcode: 0, message: 'OK', data: options })
    }
    throw new Error(`unexpected fetch ${url}`)
  }
}

async function setupAppliedHost(t, { bindingRecord = null } = {}) {
  await useTempHome(t)
  const { ctx, credentials, tools, registrations, effects } = createFakeHostContext({
    bindingRecord,
  })
  const lines = []
  const originalConsole = {
    log: console.log,
    warn: console.warn,
    error: console.error,
    info: console.info,
  }
  const capture = (...args) => lines.push(args.join(' '))
  console.log = capture
  console.warn = capture
  console.error = capture
  console.info = capture
  configureLogMode('verbose')
  t.after(() => {
    configureLogMode(null)
    console.log = originalConsole.log
    console.warn = originalConsole.warn
    console.error = originalConsole.error
    console.info = originalConsole.info
  })
  apply(ctx)
  const prefix = registrations.find((entry) => entry.path === ROUTE_PREFIX)
  assert.ok(prefix, 'API 前缀处理器已注册')
  const handler = async (req, res) => {
    await prefix.handler(req, res)
    return true
  }
  return {
    handler,
    prefix,
    prefixHandler: prefix.handler,
    tools,
    registrations,
    effects,
    credentials,
    lines,
    ctx,
  }
}

function installFetch(fetchImpl) {
  const original = globalThis.fetch
  globalThis.fetch = fetchImpl
  return () => {
    globalThis.fetch = original
  }
}

const MARKET_SECRETS = [
  'MARKET_TOKEN_SECRET_XYZ',
  'FAKE_E_HYG_TOKEN_SECRET',
  'COOKIE_TOKEN_SECRET_ABC',
  'LTOKEN_SECRET_NEVER_SENT',
  'RAW_HOME_BODY_SECRET',
  'e_hyg_token=',
  'cookie_token',
  'account_id_v2',
]

function assertNoSecrets(text, label) {
  for (const secret of MARKET_SECRETS) {
    assert.equal(text.includes(secret), false, `${label} 不得包含敏感值 ${secret}`)
  }
}

const TARGET_ORDER = ['official-crops', 'official-seeds', 'official-goods', 'xbgdtool']

function marketErrorForTest(kind, message, extra = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = kind
  Object.assign(error, extra)
  return error
}

function uniqueItem(onlineItemId, title) {
  return {
    status: 'unique',
    item: {
      catalogId: `cat-${onlineItemId}`,
      title,
      category: 'crop',
      subcategory: '',
      isCrop: true,
      onlineItemId,
      available: true,
    },
  }
}

function createFakeSource({ home, state = {}, overrides = {}, log = null } = {}) {
  const sourceState = { home: home ?? normalizedHomeData(), ...state }
  const emit = (op) => log?.info?.('market.source.request', { op, status: 200, ms: 0, outcome: 'ok' })
  const calls = {
    exchangeToken: [],
    home: [],
    list: [],
    filterOptions: [],
    publishMarket: [],
    publishGoods: [],
  }
  const source = {
    async exchangeToken(input) {
      calls.exchangeToken.push(structuredClone(input))
      const result = overrides.exchangeToken
        ? await overrides.exchangeToken(input)
        : { token: 'FAKE_E_HYG_TOKEN_SECRET', maxAgeSeconds: 172800 }
      emit('exchange')
      return result
    },
    async home(token) {
      calls.home.push(token)
      const result = overrides.home
        ? await overrides.home(token, sourceState)
        : structuredClone(sourceState.home)
      emit('home')
      return result
    },
    async list(token, params) {
      calls.list.push({ token, ...params })
      const result = overrides.list
        ? await overrides.list(token, params, sourceState)
        : {
            type: params.type,
            entries: [],
            pageSize: 10,
            curBatchId: null,
            prevBatchId: null,
            curRefreshEndTime: null,
          }
      emit('list')
      return result
    },
    async filterOptions(token, params) {
      calls.filterOptions.push({ token, ...params })
      const result = overrides.filterOptions
        ? await overrides.filterOptions(token, params, sourceState)
        : { type: params.type, items: [], offset: params.offset ?? 0, hasMore: false }
      emit('filterOptions')
      return result
    },
    async publishMarket(token, params) {
      calls.publishMarket.push({ token, ...params })
      const result = overrides.publishMarket
        ? await overrides.publishMarket(token, params, calls.publishMarket.length, sourceState)
        : { remoteIds: [`remote-${params.type.toLowerCase()}`] }
      emit('publishMarket')
      return result
    },
    async publishGoods(token, params) {
      calls.publishGoods.push({ token, ...params })
      const result = overrides.publishGoods
        ? await overrides.publishGoods(token, params, calls.publishGoods.length, sourceState)
        : { remoteIds: ['remote-goods'] }
      emit('publishGoods')
      return result
    },
  }
  return { source, sourceState, calls }
}

function createPublisherStack(options = {}) {
  const credentials = {
    record:
      options.bindingRecord !== undefined
        ? options.bindingRecord
        : grantRecord(options.binding ?? COMPLETE_BINDING),
    async readRecord() {
      return this.record
    },
  }
  const storeCtx = { credentials }
  const clock = { value: options.startMs ?? 1_766_665_000_000 }
  const collector = options.collector ?? createCollector()
  const overrides = options.overrides ?? {}
  const { source, sourceState, calls } = createFakeSource({
    home: options.home,
    state: options.sourceState,
    overrides,
    log: collector.log,
  })
  const lookupMap = options.lookupMap ?? {
    小麦: uniqueItem(1001, '小麦'),
    苹果: uniqueItem(1002, '苹果'),
    萝卜: uniqueItem(1003, '萝卜'),
    小麦种子: uniqueItem(2002, '小麦种子'),
    花盆: uniqueItem(3003, '花盆'),
  }
  const lookupCalls = []
  const lookup = {
    async resolve(name, category) {
      lookupCalls.push({ name, category })
      return lookupMap[name] ?? { status: 'not-found' }
    },
  }
  const auth = createMarketAuth({
    source,
    readBinding: () => readStoredBinding(storeCtx),
    now: () => clock.value,
    log: collector.log,
  })
  const service = createMarketService({
    auth,
    source,
    now: () => clock.value,
    log: collector.log,
  })
  const writerCalls = []
  const writerImpl =
    options.writerImpl ??
    ((input) => ({
      counts: {
        prices: input.prices.length,
        seeds: input.seeds.length,
        shop: input.shop.length,
      },
      remoteIds: ['xbg-1'],
    }))
  const writer = {
    async publish(input) {
      writerCalls.push(structuredClone(input))
      return writerImpl(input, writerCalls.length)
    },
  }
  const getDayContext = async () =>
    structuredClone(options.dayContext ?? { day: '2026-12-25', crops: ['小麦'] })
  let planSeq = 0
  const publisher = createMarketPublisher({
    auth,
    source,
    service,
    lookup,
    writer,
    getDayContext,
    now: () => clock.value,
    log: collector.log,
    generateId: () => `plan-${++planSeq}`,
  })
  const router = createMarketRouter({
    service,
    publish: publisher,
    log: collector.log,
    now: () => clock.value,
  })
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    marketRouter: router,
    log: collector.log,
  })
  return {
    handler,
    collector,
    credentials,
    storeCtx,
    clock,
    source,
    sourceState,
    calls,
    lookup,
    lookupCalls,
    auth,
    service,
    writer,
    writerCalls,
    publisher,
    router,
    overrides,
  }
}

function postJson(handler, sub, body) {
  return invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/${sub}`,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  )
}

function eventFields(collector, event, predicate = () => true) {
  return collector.events
    .filter((entry) => entry.event === event && predicate(entry.fields))
    .map((entry) => entry.fields)
}

test('GET /haoxingyou/home is forwarded to runtime.marketRouter', async () => {
  const calls = []
  const collector = createCollector()
  const router = {
    async handle(request) {
      calls.push(request)
      return { status: 200, body: { ok: true, home: { player: { uid: 1001001 } } } }
    },
  }
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    marketRouter: router,
    log: collector.log,
  })

  const res = await invoke(
    handler,
    createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home?refresh=1` }),
  )
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, home: { player: { uid: 1001001 } } })
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8')
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].method, 'GET')
  assert.equal(calls[0].route, 'home')
  assert.ok(calls[0].url instanceof URL)
  assert.equal(calls[0].url.searchParams.get('refresh'), '1')
  assert.equal('body' in calls[0], false, 'GET 不应解析请求体')

  const root = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyou` }))
  assert.equal(root.status, 200)
  assert.equal(calls[1].route, '', '/haoxingyou 转发为空子路由')

  const nearMiss = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyoux/home` }))
  assert.equal(nearMiss.status, 404)
  assert.deepEqual(nearMiss.body, {
    ok: false,
    error: { kind: 'server', message: '未知接口 haoxingyoux/home' },
  })
  assert.equal(calls.length, 2, '/haoxingyoux 不得匹配市集路由')
})

test('POST publish routes parse JSON bodies and reject malformed JSON with 400', async () => {
  const calls = []
  const collector = createCollector()
  const router = async (request) => {
    calls.push(request)
    return { status: 200, body: { ok: true, forwarded: request.route } }
  }
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    marketRouter: router,
    log: collector.log,
  })

  const preview = await invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/publish/preview`,
    }),
  )
  assert.equal(preview.status, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].route, 'publish/preview')
  assert.deepEqual(calls[0].body, {}, '空请求体按 {} 处理')

  const publish = await invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/publish`,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ planId: 'plan-1', targets: ['xbgdtool'] }),
    }),
  )
  assert.equal(publish.status, 200)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].route, 'publish')
  assert.deepEqual(calls[1].body, { planId: 'plan-1', targets: ['xbgdtool'] })

  const malformedPreview = await invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/publish/preview`,
      body: '{"cookieToken":"COOKIE_TOKEN_SECRET_ABC","broken":',
    }),
  )
  assert.equal(malformedPreview.status, 400)
  assert.deepEqual(malformedPreview.body, {
    ok: false,
    error: { kind: 'invalid', message: '请求体不是有效的 JSON' },
  })
  assert.equal(calls.length, 2, '非法 JSON 不得进入 router')
  assert.equal(
    collector.events.some((entry) => entry.event === 'route.unexpected'),
    false,
  )
  const malformedLogs = collector.events.filter((entry) => entry.event === 'market.request.rejected')
  assert.equal(malformedLogs.length, 1, '非法 JSON 必须留下结构化拒绝日志')
  assert.equal(malformedLogs[0].level, 'warn')
  assert.deepEqual(malformedLogs[0].fields, {
    route: 'publish/preview',
    reason: 'invalid-json',
    status: 400,
  })
  assert.equal(JSON.stringify(malformedLogs[0]).includes('COOKIE_TOKEN_SECRET_ABC'), false)

  const malformedPublish = await invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/publish`,
      body: 'not json',
    }),
  )
  assert.equal(malformedPublish.status, 400)
  assert.deepEqual(malformedPublish.body, {
    ok: false,
    error: { kind: 'invalid', message: '请求体不是有效的 JSON' },
  })
  assert.equal(calls.length, 2)
  assert.deepEqual(
    collector.events
      .filter((entry) => entry.event === 'market.request.rejected')
      .map((entry) => entry.fields),
    [
      { route: 'publish/preview', reason: 'invalid-json', status: 400 },
      { route: 'publish', reason: 'invalid-json', status: 400 },
    ],
  )

  const getWithBody = await invoke(
    handler,
    createReq({
      url: `${ROUTE_PREFIX}/haoxingyou/options?type=Crop`,
      body: '{"ignored":',
    }),
  )
  assert.equal(getWithBody.status, 200)
  assert.equal(calls.length, 3)
  assert.equal(calls[2].route, 'options')
  assert.equal('body' in calls[2], false, 'GET 不解析请求体')

  const otherPost = await invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/unknown`,
      body: '{"ignored":',
    }),
  )
  assert.equal(otherPost.status, 200)
  assert.equal(calls.length, 4)
  assert.equal(calls[3].route, 'unknown')
  assert.equal('body' in calls[3], false, '只有发布相关 POST 需要解析 JSON')
})

test('official market adapter can be disabled per request without affecting online routes', async () => {
  const keys = ['PETIT_PLANET_MARKET_OFFICIAL', 'DSH_PETIT_PLANET_MARKET_OFFICIAL']
  const saved = new Map(keys.map((key) => [key, process.env[key]]))
  const restore = () => {
    for (const key of keys) {
      const value = saved.get(key)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
  const env = (primary, alias) => {
    if (primary === undefined) delete process.env.PETIT_PLANET_MARKET_OFFICIAL
    else process.env.PETIT_PLANET_MARKET_OFFICIAL = primary
    if (alias === undefined) delete process.env.DSH_PETIT_PLANET_MARKET_OFFICIAL
    else process.env.DSH_PETIT_PLANET_MARKET_OFFICIAL = alias
  }

  const marketCalls = []
  const onlineCalls = []
  const collector = createCollector()
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    marketRouter: async (request) => {
      marketCalls.push(request)
      return { status: 200, body: { ok: true, home: { player: { uid: 1 } } } }
    },
    onlineRouter: async (request) => {
      onlineCalls.push(request)
      return { status: 200, body: { ok: true, online: true } }
    },
    log: collector.log,
  })

  const disabledError = {
    ok: false,
    error: { kind: 'unavailable', message: '好星友市集官方适配已停用' },
  }

  try {
    env(undefined, undefined)
    const enabled = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }))
    assert.equal(enabled.status, 200)
    assert.equal(marketCalls.length, 1)

    env('0', undefined)
    const blockedHome = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }))
    assert.equal(blockedHome.status, 503)
    assert.deepEqual(blockedHome.body, disabledError)
    assert.equal(marketCalls.length, 1)
    assert.ok(
      collector.events.some(
        (entry) => entry.event === 'market.official.disabled' && entry.fields.route === 'home',
      ),
    )

    const blockedPreview = await invoke(
      handler,
      createReq({
        method: 'POST',
        url: `${ROUTE_PREFIX}/haoxingyou/publish/preview`,
        body: '{"broken":',
      }),
    )
    assert.equal(blockedPreview.status, 503)
    assert.deepEqual(blockedPreview.body, disabledError)
    assert.equal(marketCalls.length, 1, '停用检查先于请求体解析')
    assert.ok(
      collector.events.some(
        (entry) =>
          entry.event === 'market.official.disabled' &&
          entry.fields.route === 'publish/preview',
      ),
    )

    const online = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/online` }))
    assert.equal(online.status, 200)
    assert.equal(onlineCalls.length, 1)
    assert.equal(onlineCalls[0].route, '')

    env('1', '0')
    const enabledAgain = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }))
    assert.equal(enabledAgain.status, 200, '主环境变量优先于别名')
    assert.equal(marketCalls.length, 2)

    env(undefined, '0')
    const aliasBlocked = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }))
    assert.equal(aliasBlocked.status, 503)
    const nearMiss = await invoke(handler, createReq({ url: `${ROUTE_PREFIX}/haoxingyoux/home` }))
    assert.equal(nearMiss.status, 404, '停用只拦截 /haoxingyou 前缀')
  } finally {
    restore()
  }

  assert.equal(process.env.PETIT_PLANET_MARKET_OFFICIAL, saved.get('PETIT_PLANET_MARKET_OFFICIAL'))
  assert.equal(
    process.env.DSH_PETIT_PLANET_MARKET_OFFICIAL,
    saved.get('DSH_PETIT_PLANET_MARKET_OFFICIAL'),
  )
})

test('apply wires the market stack, logs market.wiring and performs the bound exchange/market reads', async (t) => {
  const fetchCalls = []
  const rawFetch = rawMarketFetch({
    homeData: rawHomeData({ raw_secret: 'RAW_HOME_BODY_SECRET' }),
  })
  const restoreFetch = installFetch(async (url, init = {}) => {
    fetchCalls.push({ url: String(url), init })
    return rawFetch(url, init)
  })
  try {
    const host = await setupAppliedHost(t, {
      bindingRecord: grantRecord(COMPLETE_BINDING),
    })
    assert.equal(fetchCalls.length, 0, 'apply 自身不访问网络')
    assert.equal(host.tools.length, 12, '不新增任何工具')

    const wiringLine = host.lines.find((line) => line.includes('event=market.wiring'))
    assert.ok(wiringLine, 'apply 应记录 market.wiring 日志')
    assert.match(wiringLine, /enabled=true/)
    assert.match(wiringLine, /officialEnabled=true/)
    assert.match(wiringLine, /hasLookup=true/)
    assert.match(wiringLine, /hasDayProvider=true/)

    const homeRes = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home?refresh=1` }),
    )
    assert.equal(homeRes.status, 200)
    assert.equal(homeRes.body.ok, true)
    const home = homeRes.body.home
    assert.deepEqual(home.player, {
      uid: '1001001',
      nickname: '星友',
      avatar: 'https://img.example/a.png',
    })
    assert.equal(home.visitCode.code, 'ABCD1234')
    assert.equal(home.meta.stale, false)
    assert.ok(Array.isArray(home.meta.warnings))
    assert.equal(typeof home.meta.fetchedAt, 'string')
    assert.equal('raw_secret' in home, false, '未识别字段不得透传')
    assertNoSecrets(homeRes.raw, 'home 响应')
    assert.equal(fetchCalls.length, 2, '一次换票 + 一次 home')

    const cachedHome = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }),
    )
    assert.equal(cachedHome.status, 200)
    assert.equal(fetchCalls.length, 2, '60 秒 TTL 内 home 命中缓存')
    assert.equal(cachedHome.body.home.meta.stale, false)

    const listRes = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/list?type=Crop&filterItemId=7` }),
    )
    assert.equal(listRes.status, 200)
    assert.equal(listRes.body.ok, true)
    assert.equal(listRes.body.list.type, 'Crop')
    assert.equal(listRes.body.list.entries[0].publishId, '9001')
    assert.equal(listRes.body.list.entries[0].item.name, '小麦')
    assert.equal(listRes.body.list.meta.stale, false)
    assert.equal(fetchCalls.length, 3)
    assertNoSecrets(listRes.raw, 'list 响应')

    const optionsRes = await invoke(
      host.handler,
      createReq({
        url: `${ROUTE_PREFIX}/haoxingyou/options?type=Crop&q=${encodeURIComponent('麦')}&offset=10`,
      }),
    )
    assert.equal(optionsRes.status, 200)
    assert.equal(optionsRes.body.ok, true)
    assert.equal(optionsRes.body.options.type, 'Crop')
    assert.deepEqual(optionsRes.body.options.items, [
      { itemId: '5', name: '小麦' },
      { itemId: '6', name: '玉米' },
    ])
    assert.equal(optionsRes.body.options.offset, 20)
    assert.equal(optionsRes.body.options.hasMore, true)
    assert.equal(optionsRes.body.options.meta.stale, false)
    assert.equal(fetchCalls.length, 4)
    assertNoSecrets(optionsRes.raw, 'options 响应')

    // --- exchange request ---
    const exchangeCall = fetchCalls[0]
    assert.equal(exchangeCall.url, exchangeUrl())
    assert.equal(exchangeCall.init.method, 'POST')
    const exchangeCookie = headerValue(exchangeCall.init.headers, 'cookie')
    assert.equal(typeof exchangeCookie, 'string')
    assert.equal(exchangeCookie.toLowerCase().includes('ltoken'), false)
    assert.equal(exchangeCookie.includes('LTOKEN_SECRET_NEVER_SENT'), false)
    const pairs = Object.fromEntries(
      exchangeCookie.split('; ').map((part) => {
        const index = part.indexOf('=')
        return [part.slice(0, index), part.slice(index + 1)]
      }),
    )
    assert.deepEqual(Object.keys(pairs).sort(), [
      'account_id',
      'account_id_v2',
      'cookie_token',
      'cookie_token_v2',
    ])
    assert.equal(pairs.account_id, COMPLETE_BINDING.accountId)
    assert.equal(pairs.account_id_v2, COMPLETE_BINDING.accountId)
    assert.equal(pairs.cookie_token, COMPLETE_BINDING.cookieToken)
    assert.equal(pairs.cookie_token_v2, COMPLETE_BINDING.cookieToken)
    const exchangeBody = JSON.parse(exchangeCall.init.body)
    assert.deepEqual(exchangeBody, {
      game_biz: 'hyg_cn',
      lang: 'zh-cn',
      region: 'prod_gf_cn',
      uid: '1001001',
    })
    assert.equal(JSON.stringify(exchangeBody).includes('LTOKEN'), false)
    assert.equal(headerValue(exchangeCall.init.headers, 'authorization'), undefined)

    // --- market requests: only e_hyg_token, nothing else ---
    const [homeCall, listCall, optionsCall] = fetchCalls.slice(1)
    for (const call of [homeCall, listCall, optionsCall]) {
      const parsed = new URL(call.url)
      assert.equal(headerValue(call.init.headers, 'cookie'), 'e_hyg_token=MARKET_TOKEN_SECRET_XYZ')
      assert.equal(headerValue(call.init.headers, 'authorization'), undefined)
      assert.equal(call.init.credentials, 'omit')
      assert.equal(call.init.redirect, 'manual')
      assert.equal(parsed.searchParams.get('game_biz'), 'hyg_cn')
      assert.equal(parsed.searchParams.get('lang'), 'zh-cn')
      const lowerUrl = call.url.toLowerCase()
      assert.equal(lowerUrl.includes('ltoken'), false)
      assert.equal(lowerUrl.includes('authkey'), false)
      assert.equal(lowerUrl.includes('x-rpc'), false)
      assert.equal(/(?:[?&])ds=/.test(lowerUrl), false)
      assert.equal(call.url.includes(COMPLETE_BINDING.cookieToken), false)
      const headerKeys = Object.keys(call.init.headers).map((key) => key.toLowerCase())
      for (const forbidden of ['authorization', 'authkey', 'ds', 'x-rpc-auth', 'x-rpc-device_id']) {
        assert.equal(headerKeys.includes(forbidden), false)
      }
    }
    assert.equal(
      homeCall.url,
      marketUrl('shop/home?game_biz=hyg_cn&lang=zh-cn'),
    )
    const listUrl = new URL(listCall.url)
    assert.equal(listUrl.pathname, '/event/hyg_wet_market/market/list')
    assert.equal(listUrl.searchParams.get('type'), 'Crop')
    assert.equal(listUrl.searchParams.get('filter_item_id'), '7')
    const optionsUrl = new URL(optionsCall.url)
    assert.equal(optionsUrl.pathname, '/event/hyg_wet_market/market/filter_options')
    assert.equal(optionsUrl.searchParams.get('dict_type'), 'crop')
    assert.equal(optionsUrl.searchParams.get('offset'), '10')
    assert.equal(optionsUrl.searchParams.get('limit'), '10')
    assert.equal(optionsUrl.searchParams.get('value'), '麦')

    const logText = host.lines.join('\n')
    assert.match(logText, /event=market\.auth\.exchange/)
    assert.match(logText, /event=market\.source\.request/)
    assert.match(logText, /event=market\.service\.request/)
    assertNoSecrets(logText, 'host 日志')
    const homeSourceLogs = logText
      .split('\n')
      .filter((line) => line.includes('event=market.source.request') && line.includes('op=home'))
    assert.ok(homeSourceLogs.length >= 1)
    assert.ok(host.lines.some((line) => line.includes('event=market.source.request') && line.includes('op=list')))
    assert.ok(
      host.lines.some(
        (line) =>
          line.includes('event=market.source.request') && line.includes('op=filterOptions'),
      ),
    )
  } finally {
    restoreFetch()
  }
})

test('unbound and incomplete bindings return auth envelopes without any network call', async (t) => {
  let fetchCalls = 0
  const restoreFetch = installFetch(async () => {
    fetchCalls += 1
    throw new Error('绑定不完整时不应访问网络')
  })
  try {
    const unboundHost = await setupAppliedHost(t, { bindingRecord: null })
    const home = await invoke(
      unboundHost.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }),
    )
    assert.equal(home.status, 401)
    assert.deepEqual(home.body, {
      ok: false,
      error: {
        kind: 'auth',
        message: '尚未绑定米游社账号，请先完成绑定',
        needsBinding: true,
        reason: 'unbound',
      },
    })
    assertNoSecrets(home.raw, '未绑定响应')

    const preview = await invoke(
      unboundHost.handler,
      createReq({ method: 'POST', url: `${ROUTE_PREFIX}/haoxingyou/publish/preview` }),
    )
    assert.equal(preview.status, 401)
    assert.equal(preview.body.error.kind, 'auth')
    assert.equal(preview.body.error.reason, 'unbound')
    assert.equal(preview.body.error.needsBinding, true)
    assert.equal(fetchCalls, 0)

    const incompleteHost = await setupAppliedHost(t, {
      bindingRecord: grantRecord({ ...COMPLETE_BINDING, cookieToken: undefined }),
    })
    const options = await invoke(
      incompleteHost.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/options?type=Crop` }),
    )
    assert.equal(options.status, 401)
    assert.deepEqual(options.body, {
      ok: false,
      error: {
        kind: 'auth',
        message: '当前绑定信息不完整，请重新扫码绑定',
        needsBinding: true,
        reason: 'incomplete',
      },
    })
    assert.equal(fetchCalls, 0)
  } finally {
    restoreFetch()
  }
})

test('env disable blocks market requests through the applied host while old online routes keep working', async (t) => {
  const keys = ['PETIT_PLANET_MARKET_OFFICIAL', 'DSH_PETIT_PLANET_MARKET_OFFICIAL']
  const saved = new Map(keys.map((key) => [key, process.env[key]]))
  const restoreEnv = () => {
    for (const key of keys) {
      const value = saved.get(key)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
  const env = (primary, alias) => {
    if (primary === undefined) delete process.env.PETIT_PLANET_MARKET_OFFICIAL
    else process.env.PETIT_PLANET_MARKET_OFFICIAL = primary
    if (alias === undefined) delete process.env.DSH_PETIT_PLANET_MARKET_OFFICIAL
    else process.env.DSH_PETIT_PLANET_MARKET_OFFICIAL = alias
  }
  const fetchCalls = []
  const rawFetch = rawMarketFetch({})
  const restoreFetch = installFetch(async (url, init = {}) => {
    fetchCalls.push({ url: String(url), init })
    return rawFetch(url, init)
  })
  try {
    const host = await setupAppliedHost(t, {
      bindingRecord: grantRecord(COMPLETE_BINDING),
    })
    assert.equal(fetchCalls.length, 0)

    env('0', undefined)
    const blocked = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }),
    )
    assert.equal(blocked.status, 503)
    assert.deepEqual(blocked.body, {
      ok: false,
      error: { kind: 'unavailable', message: '好星友市集官方适配已停用' },
    })

    const blockedPreview = await invoke(
      host.handler,
      createReq({
        method: 'POST',
        url: `${ROUTE_PREFIX}/haoxingyou/publish/preview`,
        body: '{broken',
      }),
    )
    assert.equal(blockedPreview.status, 503)
    assert.deepEqual(blockedPreview.body, blocked.body)

    const online = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/online/items?q=${encodeURIComponent('苹果')}` }),
    )
    assert.equal(online.status, 200)
    assert.equal(online.body.ok, true)
    assert.ok(Array.isArray(online.body.items))
    assert.equal(fetchCalls.length, 0, '停用时市集与本地联机查询都不访问网络')

    env('1', '0')
    const reenabled = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }),
    )
    assert.equal(reenabled.status, 200)
    assert.equal(fetchCalls.length, 2)

    env(undefined, '0')
    const aliasBlocked = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }),
    )
    assert.equal(aliasBlocked.status, 503)
    assert.equal(fetchCalls.length, 2, '停用检查先于缓存/网络访问')

    env('1', '0')
    const cachedAgain = await invoke(
      host.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/home` }),
    )
    assert.equal(cachedAgain.status, 200)
    assert.equal(fetchCalls.length, 2)

    const disabledLines = host.lines.filter((line) =>
      line.includes('event=market.official.disabled'),
    )
    assert.ok(disabledLines.some((line) => line.includes('route=home')))
    assert.ok(disabledLines.some((line) => line.includes('route=publish/preview')))
    assertNoSecrets(host.lines.join('\n'), 'host 日志')
  } finally {
    restoreEnv()
    restoreFetch()
  }
})

test('publish preview then publish executes all targets through the real publisher and router', async () => {
  const stack = createPublisherStack()
  const expectedExpiresAt = new Date(stack.clock.value + 600000).toISOString()

  const previewRes = await postJson(stack.handler, 'publish/preview')
  assert.equal(previewRes.status, 200)
  assert.equal(previewRes.body.ok, true)
  const preview = previewRes.body.preview
  assert.equal(preview.planId, 'plan-1')
  assert.equal(preview.expiresAt, expectedExpiresAt)
  assert.equal(preview.withVisitCode, true)
  assert.equal(preview.shareSanha, true)
  assert.equal(preview.code, 'ABCD1234')
  assert.deepEqual(preview.targets.map((target) => target.id), TARGET_ORDER)
  assert.ok(preview.targets.every((target) => target.available === true))
  const targetsById = Object.fromEntries(preview.targets.map((target) => [target.id, target]))
  assert.equal(targetsById['official-crops'].count, 3)
  assert.deepEqual(targetsById['official-crops'].names, ['小麦', '苹果', '萝卜'])
  assert.deepEqual(targetsById['official-seeds'].names, ['小麦种子'])
  assert.deepEqual(targetsById['official-goods'].names, ['花盆'])
  assert.deepEqual(targetsById.xbgdtool.counts, { prices: 1, seeds: 1, shop: 1 })
  assert.deepEqual(targetsById.xbgdtool.names, ['小麦', '小麦种子', '花盆'])
  assert.equal(targetsById.xbgdtool.count, 3)
  assert.deepEqual(
    preview.skipped.map((entry) => entry.name),
    ['苹果', '萝卜'],
  )
  assert.ok(preview.skipped.every((entry) => entry.type === 'crop'))
  assert.deepEqual(preview.warnings, [
    '发布到官方市集的内容会公开展示给其他玩家，请确认后再发布。',
    '发布到星布终端可能同步到星光小站（shareSanha 默认开启）',
  ])
  assertNoSecrets(previewRes.raw, 'preview 响应')

  // Preview reads a fresh home, but writes nothing.
  assert.equal(stack.calls.exchangeToken.length, 1)
  assert.equal(stack.calls.home.length, 1)
  assert.equal(stack.calls.publishMarket.length, 0)
  assert.equal(stack.calls.publishGoods.length, 0)
  assert.equal(stack.writerCalls.length, 0)

  const publishRes = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(publishRes.status, 200)
  assert.equal(publishRes.body.ok, true)
  const results = publishRes.body.results
  assert.deepEqual(results.map((result) => result.id), TARGET_ORDER)
  assert.deepEqual(results.map((result) => result.status), [
    'success',
    'success',
    'success',
    'success',
  ])
  assert.equal(results[0].message, '发布成功')
  assert.deepEqual(results[0].remoteIds, ['remote-crop'])
  assert.deepEqual(results[1].remoteIds, ['remote-seed'])
  assert.deepEqual(results[2].remoteIds, ['remote-goods'])
  assert.deepEqual(results[3].counts, { prices: 1, seeds: 1, shop: 1 })
  assert.deepEqual(results[3].remoteIds, ['xbg-1'])
  assert.deepEqual(results[3].skipped, preview.skipped)
  assertNoSecrets(publishRes.raw, 'publish 响应')

  // Publish re-checks fresh home once; the token stays cached.
  assert.equal(stack.calls.exchangeToken.length, 1)
  assert.equal(stack.calls.home.length, 2)
  assert.deepEqual(stack.calls.publishMarket, [
    { token: 'FAKE_E_HYG_TOKEN_SECRET', type: 'Crop', withVisitCode: true },
    { token: 'FAKE_E_HYG_TOKEN_SECRET', type: 'Seed', withVisitCode: true },
  ])
  assert.deepEqual(stack.calls.publishGoods, [
    { token: 'FAKE_E_HYG_TOKEN_SECRET', withVisitCode: true },
  ])
  assert.deepEqual(stack.writerCalls, [
    {
      code: 'ABCD1234',
      shareSanha: true,
      day: '2026-12-25',
      prices: [{ name: '小麦', onlineItemId: 1001, price: 120 }],
      seeds: [{ name: '小麦种子', onlineItemId: 2002 }],
      shop: [{ name: '花盆', onlineItemId: 3003, price: 50 }],
    },
  ])

  const events = stack.collector.events
  const eventNames = events.map((entry) => entry.event)
  for (const name of [
    'market.auth.exchange',
    'market.source.request',
    'market.service.request',
    'market.publish.preview',
    'market.publish.plan',
    'market.publish.target',
    'market.publish.result',
    'market.api.publish',
    'market.api.request',
  ]) {
    assert.ok(eventNames.includes(name), `缺少日志事件 ${name}`)
  }
  assert.deepEqual(
    eventFields(stack.collector, 'market.publish.target').map((fields) => [
      fields.target,
      fields.status,
      fields.reused,
    ]),
    [
      ['official-crops', 'success', false],
      ['official-seeds', 'success', false],
      ['official-goods', 'success', false],
      ['xbgdtool', 'success', false],
    ],
  )
  const resultLog = eventFields(stack.collector, 'market.publish.result')[0]
  assert.deepEqual(
    [resultLog.success, resultLog.failed, resultLog.unknown, resultLog.planKept],
    [4, 0, 0, false],
  )
  assert.equal(
    eventFields(stack.collector, 'market.publish.preview')[0].availableTargets,
    4,
  )
  assert.ok(
    eventFields(stack.collector, 'market.api.request').some(
      (fields) => fields.route === 'publish/preview' && fields.outcome === 'ok',
    ),
  )
  assert.ok(
    eventFields(stack.collector, 'market.api.request').some(
      (fields) => fields.route === 'publish' && fields.outcome === 'ok',
    ),
  )
  const planLogs = eventFields(stack.collector, 'market.publish.plan')
  assert.ok(planLogs.some((fields) => fields.outcome === 'created' && fields.planId === 'plan-1'))
  assertNoSecrets(JSON.stringify(events), 'market 日志')

  // The plan is consumed after full success and cannot be replayed.
  const replay = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(replay.status, 404)
  assert.equal(replay.body.ok, false)
  assert.equal(replay.body.error.kind, 'not-found')
  assert.equal(stack.calls.publishMarket.length, 2, '已消费计划不得再次写入')
  assert.equal(stack.writerCalls.length, 1)
})

test('partially failed publish returns 200 with per-target results and manual retry reuses successes', async () => {
  const overrides = {
    publishMarket(token, params) {
      if (params.type === 'Seed') {
        throw marketErrorForTest('auth', '登录态已失效，请重新绑定', {
          needsBinding: true,
          reason: 'expired',
        })
      }
      return { remoteIds: [`remote-${params.type.toLowerCase()}`] }
    },
  }
  const stack = createPublisherStack({ overrides })
  const preview = (await postJson(stack.handler, 'publish/preview')).body.preview

  const first = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(first.status, 200, '部分失败仍返回 HTTP 200 和逐目标结果')
  assert.equal(first.body.ok, true)
  const firstResults = first.body.results
  assert.deepEqual(firstResults.map((result) => result.id), TARGET_ORDER)
  assert.deepEqual(firstResults.map((result) => result.status), [
    'success',
    'failed',
    'success',
    'success',
  ])
  assert.equal(firstResults[1].message.includes('登录态'), true)
  assert.equal('remoteIds' in firstResults[1], false)
  assert.deepEqual(firstResults[0].remoteIds, ['remote-crop'])
  assert.deepEqual(firstResults[2].remoteIds, ['remote-goods'])
  assert.deepEqual(firstResults[3].remoteIds, ['xbg-1'])
  assertNoSecrets(first.raw, '部分失败响应')

  // No automatic retry of a failed write target. The auth failure does
  // invalidate the cached market token, so the following goods target performs
  // a fresh exchange before its own (successful) write.
  assert.equal(stack.calls.exchangeToken.length, 2)
  assert.deepEqual(stack.calls.publishMarket, [
    { token: 'FAKE_E_HYG_TOKEN_SECRET', type: 'Crop', withVisitCode: true },
    { token: 'FAKE_E_HYG_TOKEN_SECRET', type: 'Seed', withVisitCode: true },
  ])
  assert.equal(stack.calls.publishGoods.length, 1)
  assert.equal(stack.writerCalls.length, 1)
  assert.deepEqual(
    eventFields(stack.collector, 'market.publish.result').map((fields) => [
      fields.success,
      fields.failed,
      fields.unknown,
      fields.planKept,
    ]),
    [[3, 1, 0, true]],
  )
  const firstTargets = eventFields(stack.collector, 'market.publish.target')
  assert.deepEqual(
    firstTargets.map((fields) => [fields.target, fields.status, fields.reused]),
    [
      ['official-crops', 'success', false],
      ['official-seeds', 'failed', false],
      ['official-goods', 'success', false],
      ['xbgdtool', 'success', false],
    ],
  )

  overrides.publishMarket = (token, params) => ({
    remoteIds: [`retry-${params.type.toLowerCase()}`],
  })
  const retry = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(retry.status, 200)
  const retryResults = retry.body.results
  assert.deepEqual(retryResults.map((result) => result.id), TARGET_ORDER)
  assert.deepEqual(retryResults.map((result) => result.status), [
    'success',
    'success',
    'success',
    'success',
  ])
  assert.deepEqual(retryResults[0].remoteIds, ['remote-crop'], '已成功目标复用原结果')
  assert.deepEqual(retryResults[1].remoteIds, ['retry-seed'])
  assert.deepEqual(retryResults[2].remoteIds, ['remote-goods'])
  assert.deepEqual(retryResults[3].remoteIds, ['xbg-1'])

  // Only the failed target is executed again.
  assert.equal(stack.calls.publishMarket.length, 3)
  assert.equal(stack.calls.publishMarket[2].type, 'Seed')
  assert.equal(stack.calls.publishGoods.length, 1)
  assert.equal(stack.writerCalls.length, 1)
  const allTargetLogs = eventFields(stack.collector, 'market.publish.target')
  const retryTargets = allTargetLogs.slice(firstTargets.length)
  assert.deepEqual(
    retryTargets.map((fields) => [fields.target, fields.status, fields.reused]),
    [
      ['official-crops', 'success', true],
      ['official-seeds', 'success', false],
      ['official-goods', 'success', true],
      ['xbgdtool', 'success', true],
    ],
  )
  assert.deepEqual(
    eventFields(stack.collector, 'market.publish.result').map((fields) => fields.planKept),
    [true, false],
  )
  assertNoSecrets(JSON.stringify(stack.collector.events), '部分失败与重试日志')
})

test('uncertain xbgdtool write is reported as unknown and only a manual retry may duplicate it', async () => {
  let writerAttempts = 0
  const stack = createPublisherStack({
    writerImpl: (input) => {
      writerAttempts += 1
      if (writerAttempts === 1) {
        throw marketErrorForTest('unavailable', '星布终端请求超时，发布结果未知', {
          uncertain: true,
        })
      }
      return {
        counts: { prices: input.prices.length, seeds: input.seeds.length, shop: input.shop.length },
        remoteIds: ['xbg-retry'],
      }
    },
  })
  const preview = (await postJson(stack.handler, 'publish/preview')).body.preview

  const first = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(first.status, 200)
  assert.deepEqual(first.body.results.map((result) => result.status), [
    'success',
    'success',
    'success',
    'unknown',
  ])
  const unknown = first.body.results[3]
  assert.equal(unknown.id, 'xbgdtool')
  assert.equal(unknown.status, 'unknown')
  assert.equal(unknown.message.includes('星布终端请求超时，发布结果未知'), true)
  assert.equal(unknown.message.includes('重试可能重复发布公开数据'), true)
  assert.equal('counts' in unknown, false)
  assert.equal(stack.writerCalls.length, 1)
  assert.equal(stack.calls.publishMarket.length, 2)
  assert.equal(stack.calls.publishGoods.length, 1)
  assert.deepEqual(
    eventFields(stack.collector, 'market.publish.result').map((fields) => [
      fields.success,
      fields.failed,
      fields.unknown,
      fields.planKept,
    ]),
    [[3, 0, 1, true]],
  )
  const firstTargets = eventFields(stack.collector, 'market.publish.target')
  assert.deepEqual(
    [...new Set(firstTargets.map((fields) => fields.status))].sort(),
    ['success', 'unknown'],
  )

  const retry = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(retry.status, 200)
  assert.deepEqual(retry.body.results.map((result) => result.status), [
    'success',
    'success',
    'success',
    'success',
  ])
  assert.deepEqual(retry.body.results[3].counts, { prices: 1, seeds: 1, shop: 1 })
  assert.deepEqual(retry.body.results[3].remoteIds, ['xbg-retry'])
  // Official targets were not re-executed on the manual retry; the writer was.
  assert.equal(stack.calls.publishMarket.length, 2)
  assert.equal(stack.calls.publishGoods.length, 1)
  assert.equal(stack.writerCalls.length, 2)
  const retryTargets = eventFields(stack.collector, 'market.publish.target').slice(
    firstTargets.length,
  )
  assert.deepEqual(
    retryTargets.map((fields) => [fields.target, fields.status, fields.reused]),
    [
      ['official-crops', 'success', true],
      ['official-seeds', 'success', true],
      ['official-goods', 'success', true],
      ['xbgdtool', 'success', false],
    ],
  )
  assertNoSecrets(JSON.stringify(stack.collector.events), '未知结果与重试日志')
})

test('a changed fresh home is a fingerprint conflict and no target is written', async () => {
  const stack = createPublisherStack()
  const preview = (await postJson(stack.handler, 'publish/preview')).body.preview
  stack.sourceState.home.crops[0].price = 121

  const res = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(res.status, 409)
  assert.deepEqual(res.body, {
    ok: false,
    error: { kind: 'conflict', message: '市集数据已变化，请重新预览后再发布' },
  })
  assert.equal(stack.calls.home.length, 2, '发布前会重新读取 home 校验指纹')
  assert.equal(stack.calls.publishMarket.length, 0)
  assert.equal(stack.calls.publishGoods.length, 0)
  assert.equal(stack.writerCalls.length, 0)
  const conflicts = eventFields(stack.collector, 'market.publish.conflict')
  assert.ok(conflicts.some((fields) => fields.reason === 'fingerprint'))
  assert.ok(
    eventFields(stack.collector, 'market.api.request').some(
      (fields) => fields.route === 'publish' && fields.status === 409,
    ),
  )
})

test('binding loss between preview and publish is a conflict and writes nothing', async () => {
  const stack = createPublisherStack()
  const preview = (await postJson(stack.handler, 'publish/preview')).body.preview
  stack.credentials.record = null

  const res = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(res.status, 409)
  assert.deepEqual(res.body, {
    ok: false,
    error: {
      kind: 'conflict',
      message: '当前绑定已变化，请重新预览',
    },
  })
  assert.equal(stack.calls.publishMarket.length, 0)
  assert.equal(stack.calls.publishGoods.length, 0)
  assert.equal(stack.writerCalls.length, 0)
})

test('auth exchange failure during publish fresh-home check surfaces an auth envelope and writes nothing', async () => {
  const stack = createPublisherStack()
  const preview = (await postJson(stack.handler, 'publish/preview')).body.preview
  stack.auth.invalidate()
  stack.overrides.exchangeToken = () => {
    throw marketErrorForTest('auth', '好星友市集登录态已过期，请重新扫码', {
      needsBinding: true,
      reason: 'expired',
    })
  }

  const res = await postJson(stack.handler, 'publish', { planId: preview.planId })
  assert.equal(res.status, 401)
  assert.equal(res.body.ok, false)
  assert.equal(res.body.error.kind, 'auth')
  assert.equal(res.body.error.needsBinding, true)
  assert.equal(res.body.error.reason, 'expired')
  assert.equal(typeof res.body.error.message, 'string')
  assert.equal(res.body.error.message.length > 0, true)
  assert.equal(stack.calls.publishMarket.length, 0)
  assert.equal(stack.calls.publishGoods.length, 0)
  assert.equal(stack.writerCalls.length, 0)
  assert.ok(
    eventFields(stack.collector, 'market.publish.conflict').some(
      (fields) => fields.reason === 'stale-home',
    ),
  )
  assertNoSecrets(JSON.stringify(stack.collector.events), '换票失败日志')
})

test('full-stack client API drives the host router and falls back to stale data with an auth warning', async () => {
  const stack = createPublisherStack()
  const requests = []
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(String(url))
    requests.push({ url: String(url), init })
    const subPath = parsed.pathname.replace(/^\/haoxingyou\//, '')
    const req = createReq({
      method: init.method ?? 'GET',
      url: `${ROUTE_PREFIX}/haoxingyou/${subPath}${parsed.search}`,
      headers: init.headers ?? {},
      body: init.body,
    })
    const res = await invoke(stack.handler, req)
    return {
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      async json() {
        if (res.raw === undefined) throw new Error('empty response')
        return JSON.parse(res.raw)
      },
    }
  }

  const clientLines = []
  const originalConsole = { info: console.info, warn: console.warn, error: console.error }
  const previousFlag = globalThis.__PETIT_PLANET_LOG__
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (...args) => clientLines.push(args.join(' '))
  console.warn = (...args) => clientLines.push(args.join(' '))
  console.error = (...args) => clientLines.push(args.join(' '))
  try {
    const client = createMarketApiClient({
      baseUrl: 'http://petit-planet.test',
      fetchImpl,
    })

    const home = await client.home({ refresh: true })
    assert.equal(home.ok, true)
    assert.equal(home.fromCache, false)
    assert.equal(home.data.player.uid, '1001001')
    assert.equal(home.data.meta.stale, false)

    const list = await client.list({ type: 'Crop', filterItemId: 7 })
    assert.equal(list.ok, true)
    assert.equal(list.fromCache, false)
    assert.equal(list.data.type, 'Crop')
    assert.equal(list.data.meta.stale, false)

    const options = await client.options({ type: 'Crop', query: '麦', offset: 10 })
    assert.equal(options.ok, true)
    assert.equal(options.data.type, 'Crop')
    assert.equal(options.data.offset, 10)
    assert.equal(options.data.meta.stale, false)

    const preview = await client.previewPublish()
    assert.equal(preview.ok, true)
    assert.equal(preview.data.planId, 'plan-1')
    assert.equal(preview.data.targets.length, 4)
    assert.equal(preview.data.shareSanha, true)

    const publish = await client.publish({ planId: preview.data.planId })
    assert.equal(publish.ok, true)
    assert.equal(publish.data.results.length, 4)
    assert.ok(publish.data.results.every((result) => result.status === 'success'))

    // Request methods/URLs/bodies produced by the client.
    assert.equal(requests.length, 5)
    const [homeReq, listReq, optionsReq, previewReq, publishReq] = requests
    assert.equal(homeReq.init.method, undefined)
    assert.deepEqual(homeReq.init, { credentials: 'same-origin' })
    assert.equal(new URL(homeReq.url).pathname, '/haoxingyou/home')
    assert.equal(new URL(homeReq.url).searchParams.get('refresh'), '1')
    assert.equal(new URL(listReq.url).pathname, '/haoxingyou/list')
    assert.equal(new URL(listReq.url).searchParams.get('type'), 'Crop')
    assert.equal(new URL(listReq.url).searchParams.get('filterItemId'), '7')
    assert.equal(new URL(listReq.url).searchParams.get('refresh'), null)
    const optionsUrl = new URL(optionsReq.url)
    assert.equal(optionsUrl.pathname, '/haoxingyou/options')
    assert.equal(optionsUrl.searchParams.get('type'), 'Crop')
    assert.equal(optionsUrl.searchParams.get('q'), '麦')
    assert.equal(optionsUrl.searchParams.get('offset'), '10')
    assert.equal(previewReq.init.method, 'POST')
    assert.equal(previewReq.init.credentials, 'same-origin')
    assert.equal(headerValue(previewReq.init.headers, 'content-type'), 'application/json')
    assert.deepEqual(JSON.parse(previewReq.init.body), {})
    assert.equal(new URL(previewReq.url).pathname, '/haoxingyou/publish/preview')
    assert.equal(publishReq.init.method, 'POST')
    assert.deepEqual(JSON.parse(publishReq.init.body), { planId: 'plan-1' })
    assert.equal(new URL(publishReq.url).pathname, '/haoxingyou/publish')

    // Host logs from the full round trip.
    const hostEvents = stack.collector.events
    const hostEventNames = hostEvents.map((entry) => entry.event)
    for (const name of [
      'market.auth.exchange',
      'market.source.request',
      'market.service.request',
      'market.publish.preview',
      'market.publish.target',
      'market.api.request',
      'market.api.publish',
    ]) {
      assert.ok(hostEventNames.includes(name), `full-stack 缺少 host 事件 ${name}`)
    }
    assert.ok(
      eventFields(stack.collector, 'market.api.request').some(
        (fields) => fields.route === 'home' && fields.outcome === 'ok',
      ),
    )
    assertNoSecrets(JSON.stringify(hostEvents), 'full-stack host 日志')

    // After a successful home fetch, lose the binding. The host answers 401;
    // the client keeps serving its last home as stale with an auth warning.
    stack.credentials.record = null
    const stale = await client.home({ refresh: true })
    assert.equal(stale.ok, true)
    assert.equal(stale.fromCache, true)
    assert.equal(stale.data.player.uid, '1001001')
    assert.equal(stale.data.meta.stale, true)
    assert.deepEqual(stale.data.meta.warnings, [
      {
        kind: 'auth',
        message: '尚未绑定米游社账号，请先完成绑定',
        needsBinding: true,
        reason: 'unbound',
      },
    ])
    assert.equal(requests.length, 6)
    const staleReqUrl = new URL(requests[5].url)
    assert.equal(staleReqUrl.pathname, '/haoxingyou/home')
    assert.equal(staleReqUrl.searchParams.get('refresh'), '1')

    const staleHostRequest = eventFields(stack.collector, 'market.api.request').at(-1)
    assert.equal(staleHostRequest.route, 'home')
    assert.equal(staleHostRequest.status, 401)

    const clientLogText = clientLines.join('\n')
    assert.match(clientLogText, /event=market\.client\.request/)
    assert.match(clientLogText, /event=market\.client\.error/)
    assert.ok(
      clientLines.some(
        (line) =>
          line.includes('event=market.client.request') &&
          line.includes('op=home') &&
          line.includes('outcome=ok'),
      ),
    )
    assert.ok(
      clientLines.some(
        (line) =>
          line.includes('event=market.client.request') &&
          line.includes('op=home') &&
          line.includes('outcome=stale') &&
          line.includes('fromCache=true'),
      ),
    )
    assert.ok(
      clientLines.some(
        (line) =>
          line.includes('event=market.client.error') &&
          line.includes('op=home') &&
          line.includes('kind=auth'),
      ),
    )
    for (const op of ['list', 'options', 'preview', 'publish']) {
      assert.ok(
        clientLines.some(
          (line) => line.includes('event=market.client.request') && line.includes(`op=${op}`),
        ),
        `客户端缺少 ${op} 请求日志`,
      )
    }
    assertNoSecrets(clientLogText, 'client 日志')
  } finally {
    console.info = originalConsole.info
    console.warn = originalConsole.warn
    console.error = originalConsole.error
    if (previousFlag === undefined) delete globalThis.__PETIT_PLANET_LOG__
    else globalThis.__PETIT_PLANET_LOG__ = previousFlag
  }
})

test('GET query validation returns invalid 400 envelopes and refresh/filter parsing is passed to the service', async () => {
  const stack = createPublisherStack()
  const serviceCalls = []
  for (const op of ['home', 'list', 'filterOptions']) {
    const original = stack.service[op].bind(stack.service)
    stack.service[op] = async (params) => {
      serviceCalls.push({ op, params: structuredClone(params) })
      return original(params)
    }
  }

  const invalidCases = [
    ['list?type=Berry', 'type 仅支持 Crop、Seed、Goods'],
    ['list', 'type 仅支持 Crop、Seed、Goods'],
    ['options?type=bad', 'type 仅支持 Crop、Seed、Goods'],
    ['options', 'type 仅支持 Crop、Seed、Goods'],
    ['list?type=Crop&filterItemId=-1', 'filterItemId 应为非负整数'],
    ['list?type=Crop&filterItemId=abc', 'filterItemId 应为非负整数'],
    ['options?type=Crop&offset=-1', 'offset 应为非负整数'],
    ['options?type=Crop&offset=abc', 'offset 应为非负整数'],
    ['options?type=Crop&offset=1.5', 'offset 应为非负整数'],
  ]
  for (const [path, message] of invalidCases) {
    const res = await invoke(
      stack.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/${path}` }),
    )
    assert.equal(res.status, 400, path)
    assert.deepEqual(res.body, { ok: false, error: { kind: 'invalid', message } }, path)
  }
  assert.equal(serviceCalls.length, 0, '非法查询不得进入读服务')

  const reads = [
    ['home?refresh=1', 'home', { refresh: true }],
    ['home?refresh=true', 'home', { refresh: true }],
    ['home?refresh=0', 'home', { refresh: false }],
    ['home?refresh=yes', 'home', { refresh: false }],
    ['home', 'home', { refresh: false }],
    ['list?type=Crop&filterItemId=', 'list', { type: 'Crop', filterItemId: 0, refresh: false }],
    [
      'list?type=Goods&filterItemId=7&refresh=true',
      'list',
      { type: 'Goods', filterItemId: 7, refresh: true },
    ],
    [
      'options?type=Seed&q=%E9%BA%A6&offset=20&refresh=1',
      'filterOptions',
      { type: 'Seed', query: '麦', offset: 20, refresh: true },
    ],
    ['options?type=Crop', 'filterOptions', { type: 'Crop', query: '', offset: 0, refresh: false }],
  ]
  for (const [path] of reads) {
    const res = await invoke(
      stack.handler,
      createReq({ url: `${ROUTE_PREFIX}/haoxingyou/${path}` }),
    )
    assert.equal(res.status, 200, path)
    assert.equal(res.body.ok, true, path)
  }
  assert.deepEqual(
    serviceCalls,
    reads.map(([, op, params]) => ({ op, params })),
  )
  const invalidLogs = eventFields(stack.collector, 'market.api.request').filter(
    (fields) => fields.outcome === 'error' && fields.status === 400,
  )
  assert.equal(invalidLogs.length, invalidCases.length)
})

test('the real xbgdtool writer sends an anonymous guest publish with the exact body and no credentials', async () => {
  const writes = []
  const collector = createCollector()
  const xbgWriter = createXbgdtoolWriter({
    fetchImpl: async (url, init = {}) => {
      writes.push({ url: String(url), init })
      return jsonResponse(200, { ok: true })
    },
    now: () => 1_766_665_000_000,
    log: collector.log,
  })
  const stack = createPublisherStack({
    collector,
    writerImpl: (input) => xbgWriter.publish(input),
  })

  const previewRes = await invoke(
    stack.handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/publish/preview`,
    }),
  )
  assert.equal(previewRes.status, 200)
  assert.equal(previewRes.body.ok, true)
  assert.equal(previewRes.body.preview.shareSanha, true)
  const planId = previewRes.body.preview.planId
  assert.equal(typeof planId, 'string')

  const publishRes = await postJson(stack.handler, 'publish', { planId })
  assert.equal(publishRes.status, 200)
  assert.equal(publishRes.body.ok, true)
  assert.equal(writes.length, 1, '只发起一次游客发布请求')
  const xbg = publishRes.body.results.find((result) => result.id === 'xbgdtool')
  assert.equal(xbg?.status, 'success')

  const [{ url, init }] = writes
  assert.equal(url, 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/guest/publish')
  assert.equal(init.method, 'POST')
  assert.equal(init.credentials, 'omit')
  const headerNames = Object.keys(init.headers).map((key) => key.toLowerCase())
  assert.deepEqual(headerNames, ['content-type'])
  assert.equal(headerValue(init.headers, 'content-type'), 'application/json')
  assert.equal(headerValue(init.headers, 'cookie'), undefined)
  assert.equal(headerValue(init.headers, 'authorization'), undefined)
  assert.equal(url.toLowerCase().includes('consign'), false)
  assert.equal(JSON.stringify(init.headers).toLowerCase().includes('consign'), false)

  const payload = JSON.parse(init.body)
  const input = stack.writerCalls[0]
  assert.deepEqual(payload, {
    code: input.code,
    shareSanha: input.shareSanha,
    day: input.day,
    prices: Object.fromEntries(input.prices.map((entry) => [entry.name, entry.price])),
    seeds: input.seeds.map((entry) => entry.onlineItemId),
    shop: input.shop.map((entry) => entry.onlineItemId),
  })
  assert.equal(payload.code, 'ABCD1234')
  assert.equal(payload.shareSanha, true)
  assert.equal(payload.day, '2026-12-25')
  assert.equal(Object.keys(payload.prices).length > 0, true)
  assert.equal(payload.seeds.length > 0, true)
  assert.equal(payload.shop.length > 0, true)
  assert.equal(init.body.toLowerCase().includes('consign'), false)
  assert.equal(init.body.toLowerCase().includes('cookie'), false)
  assert.equal(init.body.toLowerCase().includes('authorization'), false)

  const targetLogs = eventFields(
    collector,
    'market.publish.target',
    (fields) => fields.target === 'xbgdtool',
  )
  assert.equal(targetLogs.length, 1)
  assert.equal(targetLogs[0].status, 'success')
  for (const entry of writes) {
    const names = Object.keys(entry.init.headers).map((key) => key.toLowerCase())
    assert.equal(names.includes('cookie'), false, '游客发布不得携带 Cookie')
    assert.equal(names.includes('authorization'), false, '游客发布不得携带 Authorization')
    const wire = `${JSON.stringify(entry.init.headers)}\n${entry.init.body}`
    for (const secret of ['COOKIE_TOKEN', 'LTOKEN_SECRET', 'e_hyg_token', 'authorization']) {
      assert.equal(wire.toLowerCase().includes(secret.toLowerCase()), false, `请求不得包含 ${secret}`)
    }
  }
})

test('host dispatch forwards wrong method and unknown routes to the real market router', async () => {
  const calls = []
  const collector = createCollector()
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    log: collector.log,
    marketRouter: createMarketRouter({
      log: collector.log,
      now: () => 1_766_665_000_000,
      service: {
        async home() {
          calls.push('home')
          throw new Error('unexpected service call')
        },
      },
      publish: {
        async preview() {
          calls.push('preview')
          throw new Error('unexpected publish call')
        },
        async publish() {
          calls.push('publish')
          throw new Error('unexpected publish call')
        },
      },
    }),
  })

  const wrongMethod = await invoke(
    handler,
    createReq({ method: 'GET', url: `${ROUTE_PREFIX}/haoxingyou/publish/preview` }),
  )
  assert.equal(wrongMethod.status, 400)
  assert.deepEqual(wrongMethod.body, {
    ok: false,
    error: { kind: 'invalid', message: '该接口仅支持 POST' },
  })

  const unknown = await invoke(
    handler,
    createReq({
      method: 'POST',
      url: `${ROUTE_PREFIX}/haoxingyou/unknown`,
      headers: { 'content-type': 'application/json' },
      body: '{"ignored":true}',
    }),
  )
  assert.equal(unknown.status, 404)
  assert.deepEqual(unknown.body, {
    ok: false,
    error: { kind: 'not-found', message: '未知接口 haoxingyou/unknown' },
  })

  assert.deepEqual(calls, [], '错误方法与未知路由不得触达 service/publish')
  const apiRequests = eventFields(collector, 'market.api.request')
  assert.deepEqual(
    apiRequests.map((fields) => [fields.method, fields.route, fields.status]),
    [
      ['GET', 'publish/preview', 400],
      ['POST', 'unknown', 404],
    ],
  )
})

test('the applied host maps the online gateway day context and persists a publish through the real writer', async (t) => {
  const bootFixture = JSON.parse(
    readFileSync(new URL('./fixtures/online/source/fixtures.json', import.meta.url), 'utf8'),
  ).boot
  const fetchCalls = []
  const rawFetch = rawMarketFetch({})
  const restoreFetch = installFetch(async (url, init = {}) => {
    fetchCalls.push({ url: String(url), init })
    const parsed = new URL(String(url))
    if (parsed.pathname === '/9QOGpLQP5SxypD4W/v1/boot') {
      return jsonResponse(200, bootFixture)
    }
    if (parsed.pathname === '/event/hyg_wet_market/market/publish') {
      return jsonResponse(200, {
        retcode: 0,
        message: 'OK',
        data: { publish_id: 7001, batch_id: 'b-7001' },
      })
    }
    if (parsed.pathname === '/event/hyg_wet_market/goods/publish') {
      return jsonResponse(200, { retcode: 0, message: 'OK', data: { publish_id: 7002 } })
    }
    if (parsed.pathname === '/9QOGpLQP5SxypD4W/v1/guest/publish') {
      return jsonResponse(200, { ok: true })
    }
    return rawFetch(url, init)
  })
  try {
    const host = await setupAppliedHost(t, {
      bindingRecord: grantRecord(COMPLETE_BINDING),
    })
    assert.equal(fetchCalls.length, 0, 'apply 不访问网络')

    const previewRes = await invoke(
      host.handler,
      createReq({
        method: 'POST',
        url: `${ROUTE_PREFIX}/haoxingyou/publish/preview`,
      }),
    )
    assert.equal(previewRes.status, 200)
    assert.equal(previewRes.body.ok, true)
    const preview = previewRes.body.preview
    assert.equal(preview.shareSanha, true)
    assert.equal(preview.withVisitCode, true)
    const xbgTarget = preview.targets.find((target) => target.id === 'xbgdtool')
    assert.equal(xbgTarget.available, true)
    assert.deepEqual(xbgTarget.counts, { prices: 1, seeds: 1, shop: 0 })
    assert.deepEqual(xbgTarget.names, ['小麦', '小麦种子'])
    assert.ok(
      preview.skipped.some(
        (entry) => entry.name === '苹果' && entry.reason === '不在星布终端今日菜市',
      ),
      'getDayContext 的今日菜市来自 onlineGateway.overview()',
    )

    const bootCalls = fetchCalls.filter(
      (call) => new URL(call.url).pathname === '/9QOGpLQP5SxypD4W/v1/boot',
    )
    assert.equal(bootCalls.length, 1, '预览时才懒加载 boot 当日菜市')

    const publishRes = await postJson(host.handler, 'publish', { planId: preview.planId })
    assert.equal(publishRes.status, 200)
    assert.equal(publishRes.body.ok, true)
    for (const result of publishRes.body.results) {
      assert.equal(result.status, 'success', `${result.id} 应发布成功`)
    }

    const xbgCall = fetchCalls.find(
      (call) => new URL(call.url).pathname === '/9QOGpLQP5SxypD4W/v1/guest/publish',
    )
    assert.ok(xbgCall, '发布经真实 writer 发往星布终端')
    assert.equal(xbgCall.url, 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/guest/publish')
    assert.equal(xbgCall.init.method, 'POST')
    assert.equal(xbgCall.init.credentials, 'omit')
    assert.equal(headerValue(xbgCall.init.headers, 'cookie'), undefined)
    assert.equal(headerValue(xbgCall.init.headers, 'authorization'), undefined)
    assert.equal(xbgCall.url.toLowerCase().includes('consign'), false)
    const xbgBody = JSON.parse(xbgCall.init.body)
    assert.equal(xbgBody.code, 'ABCD1234')
    assert.equal(xbgBody.shareSanha, true)
    assert.equal(xbgBody.day, 123)
    assert.deepEqual(xbgBody.prices, { 小麦: 120 })
    assert.deepEqual(xbgBody.seeds, [8815])
    assert.deepEqual(xbgBody.shop, [])
    assert.equal(xbgCall.init.body.toLowerCase().includes('consign'), false)

    const logText = host.lines.join('\n')
    assert.match(logText, /event=market\.wiring/)
    assert.match(logText, /event=market\.publish\.preview/)
    assert.match(logText, /event=market\.publish\.target/)
    assertNoSecrets(logText, 'applied host 发布日志')
  } finally {
    restoreFetch()
  }
})
