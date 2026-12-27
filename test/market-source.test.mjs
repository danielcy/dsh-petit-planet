// Offline tests for the official 好星友市集 HTTP source.
//
// No test touches the network: fetch, clock and log are all injected fakes.

import assert from 'node:assert/strict'
import test from 'node:test'

import { MarketError, createMarketSource } from '../src/host/market-source.js'

const EXCHANGE_BASE = 'https://api-takumi.mihoyo.com'
const MARKET_BASE = 'https://api-takumi.mihoyo.com'
const EXCHANGE_URL =
  'https://api-takumi.mihoyo.com/common/badge/v1/login/account?game_biz=hyg_cn&lang=zh-cn'

const FAKE_TOKEN = 'FAKE_E_HYG_TOKEN_9f8e7d'
const FAKE_COOKIE_TOKEN = 'FAKE_COOKIE_TOKEN_4c3b2a'
const FAKE_ACCOUNT_ID = 'FAKE_ACCOUNT_1122'

function iso(seconds) {
  return new Date(Number(seconds) * 1000).toISOString()
}

function createLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields: { ...fields } })
  return { entries, info: record('info'), warn: record('warn'), error: record('error') }
}

function createClock(stepMs = 3) {
  let current = 1700000000000
  return () => {
    const value = new Date(current)
    current += stepMs
    return value
  }
}

function makeHeaders(setCookies = []) {
  const list = setCookies.slice()
  return {
    getSetCookie: () => list.slice(),
    get: (name) => {
      if (String(name).toLowerCase() !== 'set-cookie') return null
      return list.join(', ')
    },
  }
}

function jsonResponse(status, body, setCookies = []) {
  const text = JSON.stringify(body)
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
    headers: makeHeaders(setCookies),
  }
}

function emptyResponse(status, setCookies = []) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => '',
    headers: makeHeaders(setCookies),
  }
}

function textResponse(status, text, setCookies = []) {
  return {
    status,
    ok: status >= 200 && status < 300,
    text: async () => text,
    headers: makeHeaders(setCookies),
  }
}

/**
 * @param {(input: {url: string, init: any, index: number}) => any} responder
 */
function createFetch(responder) {
  const calls = []
  let inFlight = 0
  let maxInFlight = 0
  const impl = async (url, init = {}) => {
    calls.push({ url: String(url), init })
    inFlight += 1
    if (inFlight > maxInFlight) maxInFlight = inFlight
    try {
      return await responder({ url: String(url), init, index: calls.length - 1 })
    } finally {
      inFlight -= 1
    }
  }
  impl.calls = calls
  impl.getMaxInFlight = () => maxInFlight
  return impl
}

function createSource(responder, overrides = {}) {
  const log = createLog()
  const fetchImpl = createFetch(responder)
  const source = createMarketSource({
    fetchImpl,
    now: createClock(),
    log,
    ...overrides,
  })
  return { source, fetchImpl, log }
}

function headerValue(init, name) {
  const headers = init?.headers ?? {}
  const lower = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value
  }
  return undefined
}

function cookiePairs(init) {
  const raw = headerValue(init, 'cookie') ?? ''
  const pairs = {}
  for (const piece of raw.split(';')) {
    const index = piece.indexOf('=')
    if (index <= 0) continue
    const key = piece.slice(0, index).trim()
    const value = piece.slice(index + 1).trim()
    pairs[key] = value
  }
  return pairs
}

function expectMarketError(error, expected) {
  assert.equal(error?.name, 'MarketError')
  assert.ok(error instanceof Error)
  assert.equal(error.kind, expected.kind)
  if (expected.reason !== undefined) assert.equal(error.reason, expected.reason)
  if (expected.needsBinding !== undefined) assert.equal(error.needsBinding, expected.needsBinding)
  if (expected.retcode !== undefined) assert.equal(error.retcode, expected.retcode)
  if (expected.status !== undefined) assert.equal(error.status, expected.status)
  if (expected.uncertain !== undefined) assert.equal(error.uncertain, expected.uncertain)
  assert.equal(typeof error.message, 'string')
  assert.ok(error.message.length > 0)
  return true
}

function assertNoLeak(value, secrets) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  for (const secret of secrets) {
    assert.equal(text.includes(secret), false, `leaked secret ${secret}`)
  }
}

test('导出 createMarketSource 与 MarketError，返回全部冻结方法', () => {
  assert.equal(typeof MarketError, 'function')
  const { source } = createSource(() => {
    throw new Error('no request expected')
  })
  for (const name of [
    'exchangeToken',
    'home',
    'list',
    'filterOptions',
    'publishMarket',
    'publishGoods',
  ]) {
    assert.equal(typeof source[name], 'function', `${name} should be a function`)
  }
})

test('exchangeToken 手工构造 Cookie（无 ltoken）、发送 JSON body、解析 Set-Cookie 与 Max-Age', async () => {
  const { source, fetchImpl, log } = createSource(({ url, init }) => {
    assert.equal(url, EXCHANGE_URL)
    assert.equal(init.method, 'POST')
    assert.equal(headerValue(init, 'content-type'), 'application/json')
    assert.equal(init.body, JSON.stringify({
      game_biz: 'hyg_cn',
      lang: 'zh-cn',
      region: 'prod_gf_cn',
      uid: '10001',
    }))
    const pairs = cookiePairs(init)
    assert.equal(pairs.account_id_v2, FAKE_ACCOUNT_ID)
    assert.equal(pairs.account_id, FAKE_ACCOUNT_ID)
    assert.equal(pairs.cookie_token_v2, FAKE_COOKIE_TOKEN)
    assert.equal(pairs.cookie_token, FAKE_COOKIE_TOKEN)
    assert.equal(Object.keys(pairs).some((name) => name.toLowerCase().includes('ltoken')), false)
    assert.equal(Object.keys(pairs).every((name) =>
      ['account_id_v2', 'account_id', 'cookie_token_v2', 'cookie_token'].includes(name)), true)
    return jsonResponse(200, { retcode: 0, message: 'OK', data: { game_uid: '10001' } }, [
      'e_hyg_token=FAKE_E_HYG_TOKEN_exchanged; Path=/; Domain=mihoyo.com; Max-Age=172800',
    ])
  })

  const result = await source.exchangeToken({
    cookieToken: FAKE_COOKIE_TOKEN,
    accountId: FAKE_ACCOUNT_ID,
    role: { uid: '10001', region: 'prod_gf_cn' },
  })

  assert.deepEqual(result, { token: 'FAKE_E_HYG_TOKEN_exchanged', maxAgeSeconds: 172800 })
  assert.equal(fetchImpl.calls.length, 1)

  const request = log.entries.find((entry) => entry.event === 'market.source.request')
  assert.deepEqual(
    { op: request.fields.op, status: request.fields.status, outcome: request.fields.outcome },
    { op: 'exchange', status: 200, outcome: 'ok' },
  )
  assert.equal(typeof request.fields.ms, 'number')
  assert.deepEqual(Object.keys(request.fields).sort(), ['ms', 'op', 'outcome', 'status'])
  assert.equal(log.entries.some((entry) => entry.event === 'market.source.error'), false)
  assertNoLeak(log.entries, [FAKE_TOKEN, FAKE_COOKIE_TOKEN, FAKE_ACCOUNT_ID, 'FAKE_E_HYG_TOKEN_exchanged'])
})

test('exchangeToken 在 Set-Cookie 缺失时回退 body token，Max-Age 缺失时不返回 maxAgeSeconds', async () => {
  const { source } = createSource(() =>
    jsonResponse(200, { retcode: 0, message: 'OK', data: { token: 'BODY_TOKEN_1' } }))
  const fromBody = await source.exchangeToken({
    cookieToken: FAKE_COOKIE_TOKEN,
    accountId: FAKE_ACCOUNT_ID,
    role: { uid: '10001', region: 'prod_gf_cn' },
  })
  assert.deepEqual(fromBody, { token: 'BODY_TOKEN_1' })
  assert.equal('maxAgeSeconds' in fromBody, false)

  const { source: source2 } = createSource(() =>
    emptyResponse(200, ['e_hyg_token=COOKIE_ONLY_TOKEN; Path=/; Domain=mihoyo.com']))
  const fromCookie = await source2.exchangeToken({
    cookieToken: FAKE_COOKIE_TOKEN,
    accountId: FAKE_ACCOUNT_ID,
    role: { uid: '10001', region: 'prod_gf_cn' },
  })
  assert.deepEqual(fromCookie, { token: 'COOKIE_ONLY_TOKEN' })
})

test('exchangeToken 允许空/non-JSON 响应体，只要 Set-Cookie 提供 token', async () => {
  const { source } = createSource(() =>
    textResponse(200, '<html>opaque proxy</html>', ['e_hyg_token=OPAQUE_PROXY_TOKEN; Max-Age=3600']))
  const result = await source.exchangeToken({
    cookieToken: FAKE_COOKIE_TOKEN,
    accountId: FAKE_ACCOUNT_ID,
    role: { uid: '10001', region: 'prod_gf_cn' },
  })
  assert.deepEqual(result, { token: 'OPAQUE_PROXY_TOKEN', maxAgeSeconds: 3600 })
})

test('exchangeToken 处理 retcode -100（auth expired）、非 2xx（unavailable）与缺失 token（server）', async () => {
  {
    const { source, log } = createSource(() =>
      jsonResponse(200, { retcode: -100, message: 'UPSTREAM_SECRET_MESSAGE: bad cookie' }))
    await assert.rejects(
      source.exchangeToken({
        cookieToken: FAKE_COOKIE_TOKEN,
        accountId: FAKE_ACCOUNT_ID,
        role: { uid: '10001', region: 'prod_gf_cn' },
      }),
      (error) => expectMarketError(error, {
        kind: 'auth',
        reason: 'expired',
        needsBinding: true,
        retcode: -100,
        status: 200,
      }) && assertNoLeak(error, ['UPSTREAM_SECRET_MESSAGE', FAKE_COOKIE_TOKEN, FAKE_ACCOUNT_ID]) === undefined,
    )
    const errorLog = log.entries.find((entry) => entry.event === 'market.source.error')
    assert.equal(errorLog.fields.op, 'exchange')
    assert.equal(errorLog.fields.kind, 'auth')
    assert.equal(errorLog.fields.retcode, -100)
    assert.equal(errorLog.fields.status, 200)
    assert.equal(typeof errorLog.fields.ms, 'number')
  }
  {
    const { source } = createSource(() => jsonResponse(502, { message: 'bad gateway' }))
    await assert.rejects(
      source.exchangeToken({
        cookieToken: FAKE_COOKIE_TOKEN,
        accountId: FAKE_ACCOUNT_ID,
        role: { uid: '10001', region: 'prod_gf_cn' },
      }),
      (error) => expectMarketError(error, { kind: 'unavailable', status: 502 }),
    )
  }
  {
    const { source } = createSource(() => jsonResponse(200, { retcode: 0, message: 'OK', data: {} }))
    await assert.rejects(
      source.exchangeToken({
        cookieToken: FAKE_COOKIE_TOKEN,
        accountId: FAKE_ACCOUNT_ID,
        role: { uid: '10001', region: 'prod_gf_cn' },
      }),
      (error) => expectMarketError(error, { kind: 'server', status: 200 }),
    )
  }
})

test('exchangeToken 缺少必要换票字段时不发请求，返回 auth incomplete', async () => {
  const { source, fetchImpl } = createSource(() => {
    throw new Error('should not request')
  })
  await assert.rejects(
    source.exchangeToken({ cookieToken: '', accountId: FAKE_ACCOUNT_ID, role: { uid: '1', region: 'r' } }),
    (error) => expectMarketError(error, { kind: 'auth', reason: 'incomplete', needsBinding: true }),
  )
  assert.equal(fetchImpl.calls.length, 0)
})

const homeRaw = {
  retcode: 0,
  message: 'OK',
  data: {
    player: {
      uid: 10086,
      nickname: '星友',
      avatar_id: '7',
      avatar_url: 'https://img.example/a.png',
      region_name: '国服',
    },
    crops: [
      {
        item_id: 11,
        name: '小麦',
        icon_url: 'https://img.example/11.png',
        price: 120,
        category_name: '作物',
        category_l1: 1,
        category_l2: 2,
        price_multiplier: 1.5,
      },
    ],
    seeds: [
      {
        item_id: '21',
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
        icon_url: 'https://img.example/31.png',
        price: 80,
        category_name: '商品',
        category_l1: '4',
        category_l2: '5',
        price_multiplier: 2,
      },
    ],
    crop_countdown: {
      server_time: '1766650000',
      refresh_end_time: 1766657000,
      remain_seconds: 7000,
      refresh_start_time: 1766650000,
      logged_in_current_slot: true,
    },
    seed_countdown: {
      server_time: 1766650000,
      refresh_end_time: '1766684000',
      remain_seconds: 34000,
      refresh_start_time: null,
    },
    goods_countdown: {},
    weekly_countdown: null,
    visit_code: { available: true, code: 'VISIT-ABC', remain_seconds: 3600 },
    timezone: 'Asia/Shanghai',
    crop_price_from_muip: true,
    crop_price_from_market_pool: false,
    last_save_time: 1766649000,
    first_login_time: 1,
  },
}

const emptyCountdown = {
  remainSeconds: 0,
  refreshStart: null,
  refreshEnd: null,
  serverTime: null,
}

test('home 请求 URL/头正确（Cookie 仅 e_hyg_token），并归一化全部字段', async () => {
  const { source, fetchImpl, log } = createSource(({ url, init }) => {
    assert.equal(url, `${MARKET_BASE}/event/hyg_wet_market/shop/home?game_biz=hyg_cn&lang=zh-cn`)
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    assert.equal(headerValue(init, 'accept'), 'application/json')
    assert.equal(headerValue(init, 'origin'), 'https://act.mihoyo.com')
    assert.equal(headerValue(init, 'referer'), 'https://act.mihoyo.com/')
    assert.equal(typeof headerValue(init, 'user-agent'), 'string')
    assert.ok(headerValue(init, 'user-agent').length > 0)
    assert.equal(headerValue(init, 'cookie'), `e_hyg_token=${FAKE_TOKEN}`)
    const pairs = cookiePairs(init)
    assert.deepEqual(Object.keys(pairs), ['e_hyg_token'])
    assert.equal(JSON.stringify(init.headers).toLowerCase().includes('ltoken'), false)
    return jsonResponse(200, homeRaw)
  })

  const home = await source.home(FAKE_TOKEN)

  assert.deepEqual(home, {
    player: { uid: '10086', nickname: '星友', avatar: 'https://img.example/a.png' },
    crops: [
      {
        itemId: '11',
        name: '小麦',
        iconUrl: 'https://img.example/11.png',
        price: 120,
        priceMultiplier: 1.5,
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
        iconUrl: 'https://img.example/31.png',
        price: 80,
        priceMultiplier: 2,
        categoryName: '商品',
        categoryL1: '4',
        categoryL2: '5',
      },
    ],
    countdowns: {
      crop: {
        remainSeconds: 7000,
        refreshStart: iso(1766650000),
        refreshEnd: iso(1766657000),
        serverTime: iso(1766650000),
      },
      seed: {
        remainSeconds: 34000,
        refreshStart: null,
        refreshEnd: iso(1766684000),
        serverTime: iso(1766650000),
      },
      goods: emptyCountdown,
      weekly: emptyCountdown,
    },
    visitCode: { available: true, code: 'VISIT-ABC', remainSeconds: 3600 },
    timezone: 'Asia/Shanghai',
    flags: { cropPriceFromMuip: true, cropPriceFromMarketPool: false },
    lastSaveTime: iso(1766649000),
  })
  assert.equal('meta' in home, false)
  assert.equal(fetchImpl.calls.length, 1)

  const request = log.entries.find((entry) => entry.event === 'market.source.request')
  assert.equal(request.fields.op, 'home')
  assert.equal(request.fields.status, 200)
  assert.equal(request.fields.outcome, 'ok')
  assert.equal(log.entries.some((entry) => entry.event === 'market.source.error'), false)
  assertNoLeak(log.entries, [FAKE_TOKEN, 'VISIT-ABC'])
})

test('home 把 null/缺失的 visit_code 与时间归零/置 null，不添加 meta', async () => {
  const raw = {
    retcode: 0,
    data: {
      player: {},
      crops: [],
      seeds: [],
      goods: [],
      visit_code: null,
      last_save_time: null,
    },
  }
  const { source } = createSource(() => jsonResponse(200, raw))
  const home = await source.home(FAKE_TOKEN)
  assert.deepEqual(home.player, { uid: '', nickname: '', avatar: '' })
  assert.deepEqual(home.countdowns, {
    crop: emptyCountdown,
    seed: emptyCountdown,
    goods: emptyCountdown,
    weekly: emptyCountdown,
  })
  assert.deepEqual(home.visitCode, { available: false, code: null, remainSeconds: 0 })
  assert.equal(home.lastSaveTime, null)
  assert.equal('meta' in home, false)
})

test('list 使用 type/filter_item_id/game_biz/lang，保留全部 entries（不切片）并归一化 null 字段', async () => {
  const entriesRaw = []
  for (let index = 0; index < 12; index += 1) {
    entriesRaw.push({
      publish_id: 900 + index,
      batch_id: 500,
      publisher: {
        uid: 20000 + index,
        nickname: `星友${index}`,
        avatar_id: '3',
        avatar_url: `https://img.example/p${index}.png`,
        region_name: '国服',
      },
      item: {
        item_id: 11,
        name: '小麦',
        icon_url: 'https://img.example/11.png',
        price: 120 + index,
        category_name: '作物',
        category_l1: 1,
        category_l2: 2,
        price_multiplier: 1,
      },
      visit_code: null,
      stale_period: null,
    })
  }
  entriesRaw[1].visit_code = { available: true, code: 'V-1', remain_seconds: 30 }
  entriesRaw[1].stale_period = { remain_seconds: 20, expire_time: 1766700000 }

  const { source, fetchImpl, log } = createSource(({ url, init }) => {
    assert.equal(
      url,
      `${MARKET_BASE}/event/hyg_wet_market/market/list?type=Crop&filter_item_id=7&game_biz=hyg_cn&lang=zh-cn`,
    )
    assert.equal(headerValue(init, 'cookie'), `e_hyg_token=${FAKE_TOKEN}`)
    return jsonResponse(200, {
      retcode: 0,
      message: 'OK',
      data: {
        entries: entriesRaw,
        page_size: 10,
        cur_batch_id: '500',
        prev_batch_id: null,
        cur_refresh_end_time: '1766684000',
      },
    })
  })

  const list = await source.list(FAKE_TOKEN, { type: 'Crop', filterItemId: 7 })

  assert.equal(list.type, 'Crop')
  assert.equal(list.entries.length, 12)
  assert.equal(list.pageSize, 10)
  assert.equal(list.curBatchId, '500')
  assert.equal(list.prevBatchId, null)
  assert.equal(list.curRefreshEndTime, iso(1766684000))
  assert.equal('meta' in list, false)
  assert.deepEqual(list.entries[0], {
    publishId: '900',
    batchId: '500',
    publisher: { uid: '20000', nickname: '星友0', avatar: 'https://img.example/p0.png' },
    item: {
      itemId: '11',
      name: '小麦',
      iconUrl: 'https://img.example/11.png',
      price: 120,
      priceMultiplier: 1,
      categoryName: '作物',
      categoryL1: '1',
      categoryL2: '2',
    },
    visitCode: { available: false, code: null, remainSeconds: 0 },
    stalePeriod: { remainSeconds: 0, expireAt: null },
  })
  assert.deepEqual(list.entries[1].visitCode, { available: true, code: 'V-1', remainSeconds: 30 })
  assert.deepEqual(list.entries[1].stalePeriod, {
    remainSeconds: 20,
    expireAt: iso(1766700000),
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(log.entries.find((entry) => entry.event === 'market.source.request').fields.op, 'list')
})

test('list 接受字符串 visit_code 与布尔 stale_period', async () => {
  const { source } = createSource(() =>
    jsonResponse(200, {
      retcode: 0,
      data: {
        entries: [
          {
            publish_id: '1',
            batch_id: '2',
            publisher: { uid: 1, nickname: 'A' },
            item_id: 3,
            name: '小麦',
            price: 10,
            visit_code: '7AC269ZP',
            stale_period: false,
          },
          {
            publish_id: '2',
            batch_id: '2',
            publisher: { uid: 2, nickname: 'B' },
            item_id: 4,
            name: '玉米',
            price: 11,
            visit_code: '',
            stale_period: true,
          },
        ],
        page_size: 10,
      },
    }),
  )
  const list = await source.list(FAKE_TOKEN, { type: 'Crop' })
  assert.deepEqual(list.entries[0].visitCode, {
    available: true,
    code: '7AC269ZP',
    remainSeconds: 0,
  })
  assert.deepEqual(list.entries[0].stalePeriod, { remainSeconds: 0, expireAt: null })
  assert.deepEqual(list.entries[1].visitCode, {
    available: false,
    code: null,
    remainSeconds: 0,
  })
  assert.deepEqual(list.entries[1].stalePeriod, { remainSeconds: 0, expireAt: null })
})

test('list 支持扁平 item 结构与默认 filterItemId=0、prev_batch_id 字符串', async () => {
  const { source, fetchImpl } = createSource(({ url }) => {
    assert.equal(
      url,
      `${MARKET_BASE}/event/hyg_wet_market/market/list?type=Seed&filter_item_id=0&game_biz=hyg_cn&lang=zh-cn`,
    )
    return jsonResponse(200, {
      retcode: 0,
      data: {
        entries: [
          {
            publish_id: 'p1',
            batch_id: 9,
            publisher: { uid: 1, nickname: 'A', avatar_url: 'u' },
            item_id: 31,
            name: '花盆',
            icon_url: 'i',
            price: 80,
            category_name: '商品',
            category_l1: 4,
            category_l2: 5,
            price_multiplier: 1,
            visit_code: null,
            stale_period: null,
          },
        ],
        page_size: 10,
        cur_batch_id: 9,
        prev_batch_id: 8,
        cur_refresh_end_time: null,
      },
    })
  })

  const list = await source.list(FAKE_TOKEN, { type: 'Seed', filterItemId: 0 })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(list.entries.length, 1)
  assert.equal(list.entries[0].publishId, 'p1')
  assert.equal(list.entries[0].batchId, '9')
  assert.equal(list.entries[0].item.itemId, '31')
  assert.equal(list.prevBatchId, '8')
  assert.equal(list.curRefreshEndTime, null)
})

test('list 对 Goods 分别请求家具/服饰并按 publish_id 合并', async () => {
  const { source, fetchImpl } = createSource(({ url }) => {
    if (url.includes('category_l1=4')) {
      return jsonResponse(200, {
        retcode: 0,
        data: {
          entries: [
            {
              publish_id: '900',
              batch_id: '500',
              publisher: { uid: 1, nickname: 'A' },
              item: { item_id: 301, name: '家具', price: 30, category_l1: 4, category_l2: 0 },
              visit_code: null,
              stale_period: null,
            },
          ],
          page_size: 10,
          cur_batch_id: '500',
          prev_batch_id: null,
          cur_refresh_end_time: '1766684000',
        },
      })
    }
    assert.ok(url.includes('category_l1=5'))
    return jsonResponse(200, {
      retcode: 0,
      data: {
        entries: [
          {
            publish_id: '950',
            batch_id: '500',
            publisher: { uid: 2, nickname: 'B' },
            item: { item_id: 302, name: '服饰', price: 40, category_l1: 5, category_l2: 0 },
            visit_code: null,
            stale_period: null,
          },
        ],
        page_size: 10,
        cur_batch_id: '500',
        prev_batch_id: '499',
        cur_refresh_end_time: '1766684001',
      },
    })
  })

  const list = await source.list(FAKE_TOKEN, { type: 'Goods', filterItemId: 0 })

  assert.deepEqual(fetchImpl.calls.map((call) => call.url), [
    `${MARKET_BASE}/event/hyg_wet_market/goods/list?category_l1=4&category_l2=0&filter_item_id=0&game_biz=hyg_cn&lang=zh-cn`,
    `${MARKET_BASE}/event/hyg_wet_market/goods/list?category_l1=5&category_l2=0&filter_item_id=0&game_biz=hyg_cn&lang=zh-cn`,
  ])
  assert.equal(list.type, 'Goods')
  assert.deepEqual(list.entries.map((entry) => entry.publishId), ['950', '900'])
  assert.equal(list.pageSize, 10)
  assert.equal(list.curBatchId, '500')
  assert.equal(list.prevBatchId, '499')
  assert.equal(list.curRefreshEndTime, iso(1766684000))
})

test('filterOptions 映射 dict_type、offset/limit、value 仅非空时发送，并保留响应 offset/hasMore', async () => {
  const { source, fetchImpl, log } = createSource(({ url }) => {
    if (url.includes('dict_type=seed')) {
      assert.equal(
        url,
        `${MARKET_BASE}/event/hyg_wet_market/market/filter_options?dict_type=seed&offset=10&limit=10&value=%E9%BA%A6&game_biz=hyg_cn&lang=zh-cn`,
      )
      return jsonResponse(200, {
        retcode: 0,
        data: { items: [{ id: 5, value: '小麦' }, { id: '6', value: '玉米' }], has_more: true, offset: '20' },
      })
    }
    if (url.includes('dict_type=crop')) {
      assert.equal(
        url,
        `${MARKET_BASE}/event/hyg_wet_market/market/filter_options?dict_type=crop&offset=0&limit=10&game_biz=hyg_cn&lang=zh-cn`,
      )
      return jsonResponse(200, { retcode: 0, data: { items: [], has_more: false, offset: 0 } })
    }
    if (url.includes('dict_type=furniture')) {
      assert.equal(
        url,
        `${MARKET_BASE}/event/hyg_wet_market/market/filter_options?dict_type=furniture&offset=0&limit=5&value=g&game_biz=hyg_cn&lang=zh-cn`,
      )
      return jsonResponse(200, {
        retcode: 0,
        data: {
          items: [{ id: 1, value: '肥料' }, { id: 2, value: '木凳' }],
          has_more: true,
          offset: 10,
        },
      })
    }
    assert.equal(
      url,
      `${MARKET_BASE}/event/hyg_wet_market/market/filter_options?dict_type=clothing&offset=0&limit=5&value=g&game_biz=hyg_cn&lang=zh-cn`,
    )
    return jsonResponse(200, {
      retcode: 0,
      data: {
        items: [{ id: 2, value: '木凳' }, { id: 3, value: '衣服' }],
        has_more: false,
        offset: 20,
      },
    })
  })

  const seed = await source.filterOptions(FAKE_TOKEN, {
    type: 'Seed',
    query: '麦',
    offset: 10,
    limit: 10,
  })
  assert.deepEqual(seed, {
    type: 'Seed',
    items: [
      { itemId: '5', name: '小麦' },
      { itemId: '6', name: '玉米' },
    ],
    offset: 20,
    hasMore: true,
  })
  assert.equal('meta' in seed, false)

  const crop = await source.filterOptions(FAKE_TOKEN, {
    type: 'Crop',
    query: '',
    offset: 0,
    limit: 10,
  })
  assert.deepEqual(crop, { type: 'Crop', items: [], offset: 0, hasMore: false })

  const goods = await source.filterOptions(FAKE_TOKEN, {
    type: 'Goods',
    query: 'g',
    offset: 0,
    limit: 5,
  })
  assert.deepEqual(goods, {
    type: 'Goods',
    items: [
      { itemId: '1', name: '肥料' },
      { itemId: '2', name: '木凳' },
      { itemId: '3', name: '衣服' },
    ],
    offset: 20,
    hasMore: true,
  })
  assert.equal(fetchImpl.calls.length, 4)
  assert.equal(fetchImpl.calls[0].init.method, 'GET')
  assert.equal(log.entries.filter((entry) => entry.event === 'market.source.request').length, 4)
})

test('publishMarket 发送 POST JSON（with_visit_code 仅按给定值）并返回 remoteIds', async () => {
  const { source, fetchImpl, log } = createSource(({ url, init, index }) => {
    if (index === 0) {
      assert.equal(url, `${MARKET_BASE}/event/hyg_wet_market/market/publish?game_biz=hyg_cn&lang=zh-cn`)
      assert.equal(init.method, 'POST')
      assert.equal(headerValue(init, 'content-type'), 'application/json')
      assert.equal(headerValue(init, 'cookie'), `e_hyg_token=${FAKE_TOKEN}`)
      assert.equal(headerValue(init, 'origin'), 'https://act.mihoyo.com')
      assert.equal(headerValue(init, 'referer'), 'https://act.mihoyo.com/')
      assert.deepEqual(JSON.parse(init.body), { type: 'Crop', with_visit_code: true })
      return jsonResponse(200, { retcode: 0, data: { publish_id: 123, batch_id: '456' } })
    }
    if (index === 1) {
      assert.equal(url, `${MARKET_BASE}/event/hyg_wet_market/market/publish?game_biz=hyg_cn&lang=zh-cn`)
      assert.deepEqual(JSON.parse(init.body), { type: 'Seed' })
      return jsonResponse(200, { retcode: 0, data: {} })
    }
    assert.deepEqual(JSON.parse(init.body), { type: 'Seed', with_visit_code: false })
    return jsonResponse(200, { retcode: 0, data: { publish_id: 'p9', batch_id: 'b9' } })
  })

  const first = await source.publishMarket(FAKE_TOKEN, { type: 'Crop', withVisitCode: true })
  assert.deepEqual(first, { remoteIds: ['123', '456'] })

  const second = await source.publishMarket(FAKE_TOKEN, { type: 'Seed' })
  assert.deepEqual(second, {})
  assert.equal('remoteIds' in second, false)

  const third = await source.publishMarket(FAKE_TOKEN, { type: 'Seed', withVisitCode: false })
  assert.deepEqual(third, { remoteIds: ['p9', 'b9'] })

  assert.equal(fetchImpl.calls.length, 3)
  const requests = log.entries.filter((entry) => entry.event === 'market.source.request')
  assert.deepEqual(requests.map((entry) => entry.fields.op), ['publishMarket', 'publishMarket', 'publishMarket'])
  assert.equal(log.entries.some((entry) => entry.event === 'market.source.error'), false)
})

test('publishGoods 发送 POST JSON 到 goods/publish，with_visit_code 可选，返回 remoteIds', async () => {
  const { source, fetchImpl } = createSource(({ url, init, index }) => {
    assert.equal(url, `${MARKET_BASE}/event/hyg_wet_market/goods/publish?game_biz=hyg_cn&lang=zh-cn`)
    assert.equal(init.method, 'POST')
    assert.equal(headerValue(init, 'cookie'), `e_hyg_token=${FAKE_TOKEN}`)
    if (index === 0) {
      assert.deepEqual(JSON.parse(init.body), { with_visit_code: true })
      return jsonResponse(200, { retcode: 0, data: { publish_id: 1, batch_id: 2 } })
    }
    assert.deepEqual(JSON.parse(init.body), {})
    return jsonResponse(200, { retcode: 0, data: {} })
  })

  assert.deepEqual(
    await source.publishGoods(FAKE_TOKEN, { withVisitCode: true }),
    { remoteIds: ['1', '2'] },
  )
  assert.deepEqual(await source.publishGoods(FAKE_TOKEN, {}), {})
})

test('共享信号量：exchange 与 market 调用合计最多 4 个并发', async () => {
  const gates = []
  const { source, fetchImpl } = createSource(async ({ url }) => {
    await new Promise((resolve) => {
      gates.push(resolve)
    })
    if (url.includes('/common/badge/v1/login/account')) {
      return jsonResponse(200, { retcode: 0 }, ['e_hyg_token=T; Max-Age=172800'])
    }
    return jsonResponse(200, homeRaw)
  }, { maxConcurrent: 4 })

  const pending = [
    source.exchangeToken({
      cookieToken: FAKE_COOKIE_TOKEN,
      accountId: FAKE_ACCOUNT_ID,
      role: { uid: '10001', region: 'prod_gf_cn' },
    }),
    ...Array.from({ length: 8 }, () => source.home(FAKE_TOKEN)),
  ]
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  async function waitUntil(predicate) {
    for (let turn = 0; turn < 200 && !predicate(); turn += 1) await tick()
    assert.equal(predicate(), true)
  }

  let released = 0
  while (released < 9) {
    await waitUntil(
      () =>
        gates.length === Math.min(4, 9 - released) &&
        fetchImpl.calls.length === Math.min(9, released + 4),
    )
    assert.ok(fetchImpl.getMaxInFlight() <= 4)
    const batch = gates.splice(0)
    released += batch.length
    for (const release of batch) release()
    await tick()
    assert.ok(fetchImpl.getMaxInFlight() <= 4)
  }
  const results = await Promise.all(pending)
  assert.equal(results.length, 9)
  assert.equal(fetchImpl.calls.length, 9)
  assert.equal(fetchImpl.getMaxInFlight(), 4)
})

test('超时通过 AbortController 分类为 unavailable，read 不带 uncertain', async () => {
  const { source, fetchImpl, log } = createSource(({ init }) => {
    return new Promise((_, reject) => {
      const abort = () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      }
      if (init.signal?.aborted) abort()
      else init.signal?.addEventListener('abort', abort, { once: true })
    })
  }, { timeoutMs: 15 })

  await assert.rejects(source.home(FAKE_TOKEN), (error) => {
    assert.equal(expectMarketError(error, { kind: 'unavailable' }), true)
    assert.equal(error.uncertain, undefined)
    return true
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].init.signal instanceof AbortSignal, true)
  const request = log.entries.find((entry) => entry.event === 'market.source.request')
  assert.equal(request.fields.op, 'home')
  assert.equal(request.fields.status, null)
  assert.equal(request.fields.outcome, 'error')
  const errorLog = log.entries.find((entry) => entry.event === 'market.source.error')
  assert.equal(errorLog.fields.kind, 'unavailable')
  assert.equal(errorLog.fields.op, 'home')
  assert.equal(typeof errorLog.fields.ms, 'number')
  assert.equal('retcode' in errorLog.fields, false)
  assertNoLeak(log.entries, [FAKE_TOKEN])
})

test('网络错误分类为 unavailable，write 在网络失败时带 uncertain:true', async () => {
  {
    const { source, log } = createSource(() => {
      throw new TypeError('fetch failed')
    })
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, { kind: 'unavailable' })
      assert.equal(error.uncertain, undefined)
      return true
    })
    const errorLog = log.entries.find((entry) => entry.event === 'market.source.error')
    assert.equal(errorLog.fields.op, 'home')
    assert.equal(errorLog.fields.kind, 'unavailable')
  }
  {
    const { source } = createSource(() => {
      throw new TypeError('fetch failed')
    })
    await assert.rejects(
      source.publishMarket(FAKE_TOKEN, { type: 'Crop' }),
      (error) => expectMarketError(error, { kind: 'unavailable', uncertain: true }),
    )
    await assert.rejects(
      source.publishGoods(FAKE_TOKEN, {}),
      (error) => expectMarketError(error, { kind: 'unavailable', uncertain: true }),
    )
  }
})

test('超时写入带 uncertain:true；已知 HTTP/retcode 拒绝不带 uncertain', async () => {
  {
    const { source } = createSource(({ init }) => new Promise((_, reject) => {
      const abort = () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      }
      if (init.signal?.aborted) abort()
      else init.signal?.addEventListener('abort', abort, { once: true })
    }), { timeoutMs: 15 })
    await assert.rejects(
      source.publishMarket(FAKE_TOKEN, { type: 'Seed' }),
      (error) => expectMarketError(error, { kind: 'unavailable', uncertain: true }),
    )
  }
  {
    const { source } = createSource(() => jsonResponse(500, { message: 'server down' }))
    await assert.rejects(
      source.publishGoods(FAKE_TOKEN, {}),
      (error) => {
        expectMarketError(error, { kind: 'unavailable', status: 500 })
        assert.equal(error.uncertain, undefined)
        return true
      },
    )
  }
  {
    const { source } = createSource(() => jsonResponse(200, { retcode: -1, message: 'busy' }))
    await assert.rejects(
      source.publishMarket(FAKE_TOKEN, { type: 'Crop' }),
      (error) => {
        expectMarketError(error, { kind: 'unavailable', retcode: -1 })
        assert.equal(error.uncertain, undefined)
        return true
      },
    )
  }
})

test('非 2xx、retcode -100/10001、回退到其他 retcode 的分类与诊断字段', async () => {
  {
    const { source } = createSource(() => jsonResponse(500, { message: 'oops' }))
    await assert.rejects(
      source.home(FAKE_TOKEN),
      (error) => expectMarketError(error, { kind: 'unavailable', status: 500 }),
    )
  }
  {
    const { source } = createSource(() => jsonResponse(401, { message: 'unauthorized' }))
    await assert.rejects(
      source.home(FAKE_TOKEN),
      (error) => expectMarketError(error, {
        kind: 'auth', reason: 'expired', needsBinding: true, status: 401,
      }),
    )
  }
  for (const retcode of [-100, 10001]) {
    const { source, log } = createSource(() => jsonResponse(200, { retcode, message: 'invalid token' }))
    await assert.rejects(
      source.home(FAKE_TOKEN),
      (error) => expectMarketError(error, {
        kind: 'auth', reason: 'expired', needsBinding: true, retcode, status: 200,
      }),
    )
    const errorLog = log.entries.find((entry) => entry.event === 'market.source.error')
    assert.equal(errorLog.fields.kind, 'auth')
    assert.equal(errorLog.fields.retcode, retcode)
  }
  {
    const { source } = createSource(() => jsonResponse(200, { retcode: 1234, message: 'nope' }))
    await assert.rejects(
      source.home(FAKE_TOKEN),
      (error) => expectMarketError(error, {
        kind: 'unavailable', retcode: 1234, status: 200,
      }),
    )
  }
})

test('non-JSON 与畸形结构分类为 server，invalid 参数不发请求', async () => {
  {
    const { source } = createSource(() => textResponse(200, 'not json at all'))
    await assert.rejects(
      source.home(FAKE_TOKEN),
      (error) => expectMarketError(error, { kind: 'server', status: 200 }),
    )
  }
  {
    const { source } = createSource(() => jsonResponse(200, { retcode: 0, data: { player: null } }))
    await assert.rejects(
      source.home(FAKE_TOKEN),
      (error) => expectMarketError(error, { kind: 'server', status: 200 }),
    )
  }
  {
    const { source } = createSource(() => jsonResponse(200, {
      retcode: 0,
      data: { entries: 'not-an-array', page_size: 10 },
    }))
    await assert.rejects(
      source.list(FAKE_TOKEN, { type: 'Crop' }),
      (error) => expectMarketError(error, { kind: 'server' }),
    )
  }
  {
    const { source, fetchImpl } = createSource(() => {
      throw new Error('should not request')
    })
    await assert.rejects(
      source.list(FAKE_TOKEN, { type: 'Bad' }),
      (error) => expectMarketError(error, { kind: 'invalid' }),
    )
    await assert.rejects(
      source.filterOptions(FAKE_TOKEN, { type: 'Crop', query: '', offset: -1, limit: 10 }),
      (error) => expectMarketError(error, { kind: 'invalid' }),
    )
    assert.equal(fetchImpl.calls.length, 0)
  }
})

test('错误消息不暴露 retcode/HTTP 状态码，诊断信息只保留在字段与日志', async () => {
  {
    const { source, log } = createSource(() => jsonResponse(500, { message: 'RAW_BODY_500' }))
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, { kind: 'unavailable', status: 500 })
      assert.equal(error.message.includes('好星友市集'), true)
      assert.equal(error.message.includes('请稍后重试'), true)
      for (const token of ['500', 'HTTP', 'status', 'retcode', 'RAW_BODY_500']) {
        assert.equal(error.message.includes(token), false, `message leaked ${token}`)
      }
      return true
    })
    const errorLog = log.entries.find((entry) => entry.event === 'market.source.error')
    assert.equal(errorLog.fields.kind, 'unavailable')
    assert.equal(errorLog.fields.status, 500)
  }
  {
    const { source, log } = createSource(() => jsonResponse(200, { retcode: 1234, message: 'RAW_BODY_1234' }))
    await assert.rejects(source.list(FAKE_TOKEN, { type: 'Crop' }), (error) => {
      expectMarketError(error, { kind: 'unavailable', retcode: 1234, status: 200 })
      assert.equal(error.message.includes('好星友市集'), true)
      assert.equal(error.message.includes('请稍后重试'), true)
      for (const token of ['1234', 'HTTP', 'status', 'retcode', 'RAW_BODY_1234']) {
        assert.equal(error.message.includes(token), false, `message leaked ${token}`)
      }
      return true
    })
    const errorLog = log.entries.find((entry) => entry.event === 'market.source.error')
    assert.equal(errorLog.fields.kind, 'unavailable')
    assert.equal(errorLog.fields.status, 200)
    assert.equal(errorLog.fields.retcode, 1234)
  }
  {
    const { source } = createSource(() => jsonResponse(401, { retcode: 10001, message: 'RAW_BODY_401' }))
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, {
        kind: 'auth', reason: 'expired', needsBinding: true, status: 401, retcode: 10001,
      })
      assert.equal(error.message.includes('请重新扫码'), true)
      for (const token of ['401', '10001', 'HTTP', 'status', 'retcode', 'RAW_BODY_401']) {
        assert.equal(error.message.includes(token), false, `message leaked ${token}`)
      }
      return true
    })
  }
})

test('非 2xx 优先按 HTTP 分类，不被响应体中的 retcode 改写', async () => {
  {
    const { source } = createSource(() => jsonResponse(500, { retcode: -100, message: 'busy' }))
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, { kind: 'unavailable', status: 500, retcode: -100 })
      assert.equal(error.needsBinding, undefined)
      assert.equal(error.reason, undefined)
      return true
    })
  }
  {
    const { source } = createSource(() => jsonResponse(401, { retcode: 1234, message: 'unauthorized' }))
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, {
        kind: 'auth', reason: 'expired', needsBinding: true, status: 401, retcode: 1234,
      })
      return true
    })
  }
  {
    const { source } = createSource(() => jsonResponse(500, { retcode: 0, data: {} }))
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, { kind: 'unavailable', status: 500 })
      return true
    })
  }
})

test('redirect: manual 下的 3xx/0 状态按不可用处理，不泄露状态码', async () => {
  for (const status of [302, 0]) {
    const { source, fetchImpl } = createSource(() => emptyResponse(status))
    await assert.rejects(source.home(FAKE_TOKEN), (error) => {
      expectMarketError(error, { kind: 'unavailable', status })
      assert.equal(error.uncertain, undefined)
      assert.equal(error.message.includes('请稍后重试'), true)
      assert.equal(error.message.includes(String(status)), false)
      return true
    })
    assert.equal(fetchImpl.calls.length, 1)
    assert.equal(fetchImpl.calls[0].init.redirect, 'manual')
  }
  {
    const { source } = createSource(() => emptyResponse(302))
    await assert.rejects(source.publishGoods(FAKE_TOKEN, {}), (error) => {
      expectMarketError(error, { kind: 'unavailable', status: 302 })
      assert.equal(error.uncertain, undefined)
      assert.equal(error.message.includes('302'), false)
      return true
    })
  }
})

test('错误、日志与响应中不泄露 token、Cookie 或原始上游 body', async () => {
  const rawBody = { retcode: -1, message: 'RAW_UPSTREAM_BODY_SECRET_XYZ', data: { token: 'RAW_BODY_TOKEN' } }
  const { source, log } = createSource(() => jsonResponse(200, rawBody))
  await assert.rejects(source.list(FAKE_TOKEN, { type: 'Crop' }), (error) => {
    assertNoLeak(error, [
      FAKE_TOKEN,
      FAKE_COOKIE_TOKEN,
      'RAW_UPSTREAM_BODY_SECRET_XYZ',
      'RAW_BODY_TOKEN',
    ])
    assertNoLeak(error.message, [
      FAKE_TOKEN,
      'RAW_UPSTREAM_BODY_SECRET_XYZ',
      'RAW_BODY_TOKEN',
    ])
    assert.deepEqual(Object.keys(error).sort(), ['kind', 'name', 'retcode', 'status'])
    return true
  })
  assertNoLeak(log.entries, [
    FAKE_TOKEN,
    FAKE_COOKIE_TOKEN,
    'RAW_UPSTREAM_BODY_SECRET_XYZ',
    'RAW_BODY_TOKEN',
  ])
  for (const entry of log.entries) {
    if (entry.event === 'market.source.request') {
      assert.deepEqual(Object.keys(entry.fields).sort(), ['ms', 'op', 'outcome', 'status'])
    }
    if (entry.event === 'market.source.error') {
      assert.equal(['op', 'ms', 'kind', 'status', 'retcode'].includes(Object.keys(entry.fields)[0]), true)
      assert.equal(Object.keys(entry.fields).every((key) =>
        ['op', 'ms', 'kind', 'status', 'retcode'].includes(key)), true)
    }
  }
})
