// Offline tests for the read-only online source adapter.
//
// Everything runs against injected fake fetch/clock/log and a fixed fixture;
// no test touches the network.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  ONLINE_SOURCE_LABEL,
  OnlineSourceError,
  createOnlineSource,
} from '../src/host/online-source.js'

const API_BASE = 'https://xbgdtool.com/9QOGpLQP5SxypD4W'
const fixtures = JSON.parse(
  readFileSync(new URL('./fixtures/online/source/fixtures.json', import.meta.url), 'utf8'),
)

function apiUrl(path, params = {}) {
  const url = new URL(API_BASE + path)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  return url.href
}

function apiKey(path, params = {}) {
  const url = new URL(apiUrl(path, params))
  return url.pathname + url.search
}

function createLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields })
  return { entries, info: record('info'), warn: record('warn'), error: record('error') }
}

function createClock(stepMs = 5) {
  let current = 1700000000000
  return () => {
    const value = new Date(current)
    current += stepMs
    return value
  }
}

function jsonResponse(status, body) {
  const text = JSON.stringify(body)
  return { status, ok: status >= 200 && status < 300, text: async () => text }
}

function textResponse(status, text) {
  return { status, ok: status >= 200 && status < 300, text: async () => text }
}

function createFetch(routes) {
  const calls = []
  const impl = async (url, init = {}) => {
    calls.push({ url, init })
    const parsed = new URL(url)
    const key = parsed.pathname + parsed.search
    const handler = routes[key]
    if (handler === undefined) throw new Error(`unexpected upstream request: ${key}`)
    if (typeof handler === 'function') return handler({ url: parsed, init })
    return handler
  }
  impl.calls = calls
  return impl
}

function createSource(routes, overrides = {}) {
  const log = createLog()
  const fetchImpl = createFetch(routes)
  const source = createOnlineSource({
    fetchImpl,
    now: createClock(),
    log,
    ...overrides,
  })
  return { source, fetchImpl, log }
}

test('导出固定标签、错误类型与只读方法', () => {
  assert.equal(ONLINE_SOURCE_LABEL, '星布终端（xbgdtool.com）')
  assert.equal(typeof OnlineSourceError, 'function')
  const source = createOnlineSource({
    fetchImpl: createFetch({}),
    now: createClock(),
    log: createLog(),
  })
  for (const name of [
    'fetchBoot',
    'fetchMarket',
    'fetchMarketTops',
    'fetchShops',
    'fetchShopList',
    'fetchConsign',
    'fetchBlueprints',
    'fetchBlueprint',
    'fetchPlanet',
  ]) {
    assert.equal(typeof source[name], 'function', `${name} should be exported`)
  }
})

test('fetchBoot 归一化概况并按 online.source.request 记录成功拉取', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/boot')]: jsonResponse(200, fixtures.boot),
  })

  const result = await source.fetchBoot()

  assert.deepEqual(result, {
    gameDay: '123',
    crops: ['小麦', '番茄', '胡萝卜'],
    cropNote: '今日收购以小麦为主',
    activePlanets: 1182,
    marketSummary: {
      小麦: { price: 120, planetCount: 3, quoteCount: 5 },
      番茄: { price: 48, planetCount: 2, quoteCount: 4 },
    },
    shopCounts: [
      { onlineItemId: 4564, count: 2 },
      { onlineItemId: 3776, count: 1 },
    ],
    seedCounts: [{ onlineItemId: 8815, count: 4 }],
    consignCounts: [
      { onlineItemId: 4564, planetCount: 2, minPrice: 90 },
      { onlineItemId: 3776, planetCount: 1, minPrice: 30 },
    ],
    specialCounts: [{ onlineItemId: 1001, count: 3 }],
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/boot'))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'boot', status: 200, ms: 5 },
    },
  ])
})

test('每次只发 GET，固定基路径且 credentials=omit，不携带 Cookie 或认证头', async () => {
  const { source, fetchImpl } = createSource({
    [apiKey('/v1/boot')]: jsonResponse(200, fixtures.boot),
  })

  await source.fetchBoot()

  assert.equal(fetchImpl.calls.length, 1)
  const { url, init } = fetchImpl.calls[0]
  assert.equal(url, 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/boot')
  assert.equal(init.method, 'GET')
  assert.equal(init.credentials, 'omit')
  const headerKeys = Object.keys(init.headers ?? {}).map((key) => key.toLowerCase())
  assert.equal(headerKeys.includes('cookie'), false)
  assert.equal(headerKeys.includes('authorization'), false)
  assert.equal(typeof init.signal?.aborted, 'boolean')
})

test('全部联机方法统一走 GET + 固定基路径，不带请求体、Cookie 或认证头', async () => {
  const { source, fetchImpl } = createSource({
    [apiKey('/v1/boot')]: jsonResponse(200, fixtures.boot),
    [apiKey('/v1/market', { crop: '小麦' })]: jsonResponse(200, fixtures.market),
    [apiKey('/v1/market/tops')]: jsonResponse(200, fixtures.marketTops),
    [apiKey('/v1/shops', { item: 4564 })]: jsonResponse(200, fixtures.shops),
    [apiKey('/v1/shops', { n: 18, page: 1 })]: jsonResponse(200, fixtures.shops),
    [apiKey('/v1/consign', { item: 4564, sort: 'new' })]: jsonResponse(200, fixtures.consign),
    [apiKey('/v1/blueprints', { q: '', page: 1 })]: jsonResponse(200, fixtures.blueprints),
    [apiKey('/v1/pbp', { id: 'bp-1001' })]: jsonResponse(200, fixtures.blueprintPbp),
    [apiKey('/v1/planet', { code: 'ABCD1234' })]: jsonResponse(200, fixtures.planet),
  })

  await source.fetchBoot()
  await source.fetchMarket('小麦')
  await source.fetchMarketTops()
  await source.fetchShops(4564)
  await source.fetchShopList({ page: 1, limit: 18 })
  await source.fetchConsign(4564)
  await source.fetchBlueprints()
  await source.fetchBlueprint('bp-1001')
  await source.fetchPlanet('ABCD1234')

  assert.deepEqual(
    fetchImpl.calls.map((call) => call.url),
    [
      apiUrl('/v1/boot'),
      apiUrl('/v1/market', { crop: '小麦' }),
      apiUrl('/v1/market/tops'),
      apiUrl('/v1/shops', { item: 4564 }),
      apiUrl('/v1/shops', { n: 18, page: 1 }),
      apiUrl('/v1/consign', { item: 4564, sort: 'new' }),
      apiUrl('/v1/blueprints', { q: '', page: 1 }),
      apiUrl('/v1/pbp', { id: 'bp-1001' }),
      apiUrl('/v1/planet', { code: 'ABCD1234' }),
    ],
  )
  for (const { init } of fetchImpl.calls) {
    assert.equal(init.method, 'GET')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.body, undefined)
    assert.equal(init.headers, undefined)
  }
})

test('不做缓存：重复调用仍重新请求上游', async () => {
  const { source, fetchImpl } = createSource({
    [apiKey('/v1/boot')]: jsonResponse(200, fixtures.boot),
  })

  const first = await source.fetchBoot()
  const second = await source.fetchBoot()

  assert.equal(fetchImpl.calls.length, 2)
  assert.deepEqual(second, first)
  assert.notEqual(second, first)
})

test('fetchMarket 保持上游报价顺序并保留空时间与空来源', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/market', { crop: '小麦' })]: jsonResponse(200, fixtures.market),
  })

  const result = await source.fetchMarket('小麦')

  assert.deepEqual(result, {
    crop: '小麦',
    quotes: [
      {
        code: 'ABCD1234',
        price: 120,
        updatedAt: '2023-11-14T22:13:20.000Z',
        source: '玩家甲',
      },
      { code: 'EFGH5678', price: null, updatedAt: null, source: null },
      {
        code: 'IJKL9012',
        price: 95.5,
        updatedAt: '2023-11-14T23:13:20.000Z',
        source: '玩家乙',
      },
    ],
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/market', { crop: '小麦' }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'market', status: 200, ms: 5 },
    },
  ])
})

test('fetchMarketTops 返回作物到码数组的映射', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/market/tops')]: jsonResponse(200, fixtures.marketTops),
  })

  const result = await source.fetchMarketTops()

  assert.deepEqual(result, {
    小麦: ['ABCD1234', 'EFGH5678'],
    番茄: [],
  })
  assert.equal(Array.isArray(result), false)
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/market/tops'))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'marketTops', status: 200, ms: 5 },
    },
  ])
})

test('fetchShops 分离货架与种子并保留星系字段', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/shops', { item: 4564 })]: jsonResponse(200, fixtures.shops),
  })

  const result = await source.fetchShops(4564)

  assert.deepEqual(result, [
    {
      code: 'SHOP0001',
      updatedAt: '2023-11-15T00:13:20.000Z',
      source: '玩家丙',
      galaxy: 2,
      shelves: [4564, 3776, 5882],
      seeds: [3776, 5882],
    },
    {
      code: 'SHOP0002',
      updatedAt: '2023-11-14T22:13:20.000Z',
      source: '玩家丁',
      galaxy: 0,
      shelves: [],
      seeds: [],
    },
    {
      code: 'SHOP0003',
      updatedAt: '2023-11-14T22:13:20.000Z',
      source: '玩家戊',
      galaxy: 0,
      shelves: [100],
      seeds: [],
    },
  ])
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/shops', { item: 4564 }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'shops', status: 200, ms: 5 },
    },
  ])
})

test('fetchShopList 返回不带物品筛选的商店列表并带分页参数', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/shops', { n: 18, page: 2 })]: jsonResponse(200, fixtures.shops),
  })

  const result = await source.fetchShopList({ page: 2, limit: 18 })

  assert.equal(result.length, 3)
  assert.deepEqual(result[0], {
    code: 'SHOP0001',
    updatedAt: '2023-11-15T00:13:20.000Z',
    source: '玩家丙',
    galaxy: 2,
    shelves: [4564, 3776, 5882],
    seeds: [3776, 5882],
  })
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/shops', { n: 18, page: 2 }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'shops', status: 200, ms: 5 },
    },
  ])
})

test('fetchConsign 按时间倒序稳定排序、保留全部条目并提取目标价格与标记', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/consign', { item: 4564, sort: 'new' })]: jsonResponse(200, fixtures.consign),
  })

  const result = await source.fetchConsign(4564)

  assert.deepEqual(result, [
    {
      code: 'CS000002',
      updatedAt: '2023-11-14T23:03:20.000Z',
      source: '玩家乙',
      price: null,
      entries: [
        {
          onlineItemId: 3776,
          count: 1,
          price: 180,
          note: 'x',
          sold: null,
          flags: [],
        },
      ],
    },
    {
      code: 'CS000003',
      updatedAt: '2023-11-14T22:46:40.000Z',
      source: '玩家丙',
      price: 0,
      entries: [
        { onlineItemId: 4564, count: 3, price: 0, note: null, sold: null, flags: [] },
      ],
    },
    {
      code: 'CS000005',
      updatedAt: '2023-11-14T22:46:40.000Z',
      source: '玩家己',
      price: 88,
      entries: [
        { onlineItemId: 4564, count: 10, price: 88, note: null, sold: null, flags: [] },
      ],
    },
    {
      code: 'CS000001',
      updatedAt: '2023-11-14T22:30:00.000Z',
      source: '玩家甲',
      price: 150,
      entries: [
        {
          onlineItemId: 4564,
          count: 5,
          price: 150,
          note: '九成新',
          sold: null,
          flags: [],
        },
        {
          onlineItemId: 3776,
          count: 2,
          price: 200,
          note: '旧',
          sold: null,
          flags: [],
        },
      ],
    },
    {
      code: 'CS000004',
      updatedAt: null,
      source: null,
      price: 99,
      entries: [
        { onlineItemId: 4564, count: 1, price: 99, note: 'note', sold: 2, flags: ['tag'] },
      ],
    },
  ])
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/consign', { item: 4564, sort: 'new' }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'consign', status: 200, ms: 5 },
    },
  ])
})

test('fetchBlueprints 归一化列表、解析缩略图绝对地址并丢弃用户态字段', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/blueprints', { q: '广场', page: 1 })]: jsonResponse(200, fixtures.blueprints),
  })

  const result = await source.fetchBlueprints({ query: '广场', page: 1 })

  assert.deepEqual(result, {
    items: [
      {
        id: 'bp-1001',
        title: '小镇广场',
        author: '作者甲',
        tags: ['广场', '喷泉'],
        summary: '带喷泉的广场蓝图',
        thumbnailUrl: 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/img/thumb-1001.png',
        stats: { views: 345, likes: 67, copies: 12 },
        createdAt: '2023-11-14T22:13:20.000Z',
        code: 'ABCD1234',
      },
      {
        id: 'bp-1002',
        title: '木屋',
        author: '作者乙',
        tags: [],
        summary: '小木屋',
        thumbnailUrl: 'https://cdn.example/1002.png',
        stats: { views: null, likes: null, copies: null },
        createdAt: null,
        code: null,
      },
    ],
    page: 1,
    totalPages: 1,
    total: 2,
  })
  for (const item of result.items) {
    for (const dropped of ['my', 'rank', 'votes', 'src', 'pm', 'cat', 'img', 'thumb', 'desc']) {
      assert.equal(dropped in item, false, `${dropped} should not leak into list items`)
    }
  }
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/blueprints', { q: '广场', page: 1 }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'blueprints', status: 200, ms: 5 },
    },
  ])
})

test('fetchBlueprint 先从 /v1/pbp 获取 PetitMaker 蓝图详情', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/pbp', { id: 'bp-1001' })]: jsonResponse(200, fixtures.blueprintPbp),
  })

  const result = await source.fetchBlueprint('bp-1001')

  assert.deepEqual(result, {
    id: 'bp-1001',
    title: '小镇广场',
    author: '作者甲',
    tags: ['广场', '喷泉'],
    summary: '带喷泉的广场蓝图',
    thumbnailUrl: 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/img/thumb-1001.png',
    stats: { views: 345, likes: 67, copies: 12 },
    createdAt: '2023-11-14T22:13:20.000Z',
    code: 'ABCD1234',
    description: 'PetitMaker 完整说明',
    codes: ['ABCD1234'],
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/pbp', { id: 'bp-1001' }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'blueprint', status: 200, ms: 5 },
    },
  ])
})

test('fetchBlueprint 在 /v1/pbp 返回 404 时回退到 /v1/blueprint', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/pbp', { id: 'bp-1002' })]: textResponse(404, '<html>not found</html>'),
    [apiKey('/v1/blueprint', { id: 'bp-1002' })]: jsonResponse(200, fixtures.blueprintPlain),
  })

  const result = await source.fetchBlueprint('bp-1002')

  assert.deepEqual(result, {
    id: 'bp-1002',
    title: '木屋',
    author: '作者乙',
    tags: ['木屋'],
    summary: '小木屋简介',
    thumbnailUrl: 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/img/thumb-1002.png',
    stats: { views: 50, likes: 8, copies: 5 },
    createdAt: '2023-11-14T23:13:20.000Z',
    code: 'EFGH5678',
    description: '完整说明：先铺地板再搭墙。',
    codes: ['EFGH5678', 'IJKL9012'],
  })
  assert.equal(fetchImpl.calls.length, 2)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/pbp', { id: 'bp-1002' }))
  assert.equal(fetchImpl.calls[1].url, apiUrl('/v1/blueprint', { id: 'bp-1002' }))
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'blueprint', kind: 'upstream', status: 404, ms: 5 },
    },
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'blueprint', status: 200, ms: 5 },
    },
  ])
})

test('fetchBlueprint 在 400 含「蓝图编号不对」时回退，两者都不存在时返回 null', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/pbp', { id: 'missing' })]: textResponse(400, '<b>蓝图编号不对</b>'),
    [apiKey('/v1/blueprint', { id: 'missing' })]: textResponse(404, '<html>not found</html>'),
  })

  const result = await source.fetchBlueprint('missing')

  assert.equal(result, null)
  assert.equal(fetchImpl.calls.length, 2)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/pbp', { id: 'missing' }))
  assert.equal(fetchImpl.calls[1].url, apiUrl('/v1/blueprint', { id: 'missing' }))
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'blueprint', kind: 'upstream', status: 400, ms: 5 },
    },
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'blueprint', kind: 'upstream', status: 404, ms: 5 },
    },
  ])
})

test('fetchPlanet 归一化星球价格、货架、种子、寄售与来源字段', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/planet', { code: 'ABCD1234' })]: jsonResponse(200, fixtures.planet),
  })

  const result = await source.fetchPlanet('ABCD1234')

  assert.deepEqual(result, {
    code: 'ABCD1234',
    found: true,
    public: true,
    spec: '温带',
    updatedAt: '2023-11-15T01:00:00.000Z',
    galaxyId: 'G-77',
    prices: [
      {
        crop: '小麦',
        price: 120,
        updatedAt: '2023-11-15T01:00:00.000Z',
        source: '玩家甲',
      },
      {
        crop: '番茄',
        price: null,
        updatedAt: '2023-11-15T01:00:00.000Z',
        source: '玩家甲',
      },
    ],
    shelves: [{ onlineItemId: 4564 }, { onlineItemId: 3776 }],
    seeds: [{ onlineItemId: 1001 }, { onlineItemId: 1002 }],
    consign: [
      { onlineItemId: 4564, price: 90, flags: ['好价'] },
      { onlineItemId: 5882, price: null, flags: ['急出'] },
    ],
    consignAt: '2023-11-15T01:03:20.000Z',
    sources: ['玩家甲', '玩家乙'],
    source: '玩家甲',
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].url, apiUrl('/v1/planet', { code: 'ABCD1234' }))
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'planet', status: 200, ms: 5 },
    },
  ])
})

test('fetchPlanet 对上游 found:false 返回正常未找到结果而不抛错', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/planet', { code: 'ZZZZ9999' })]: jsonResponse(200, fixtures.planetNotFound),
  })

  const result = await source.fetchPlanet('ZZZZ9999')

  assert.deepEqual(result, { code: 'ZZZZ9999', found: false })
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'planet', status: 200, ms: 5 },
    },
  ])
})

test('fetchPlanet 对上游 404 转换为 found:false 并记录 upstream 警告', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/planet', { code: 'NOPE0000' })]: textResponse(404, '<html>no such planet</html>'),
  })

  const result = await source.fetchPlanet('NOPE0000')

  assert.deepEqual(result, { code: 'NOPE0000', found: false })
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'planet', kind: 'upstream', status: 404, ms: 5 },
    },
  ])
})

test('上游非 2xx 归类为 upstream，且不泄露响应体或 Cookie', async () => {
  const body = '<html><body>Internal error cookie=session-secret</body></html>'
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/boot')]: textResponse(503, body),
  })

  await assert.rejects(source.fetchBoot(), (error) => {
    assert.ok(error instanceof OnlineSourceError)
    assert.equal(error.name, 'OnlineSourceError')
    assert.equal(error.kind, 'upstream')
    assert.equal(error.status, 503)
    assert.equal(error.op, 'boot')
    assert.equal(/html|cookie|session-secret|Internal/i.test(error.message), false)
    return true
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'boot', kind: 'upstream', status: 503, ms: 5 },
    },
  ])
})

test('非 JSON、空响应与结构不符归类为 malformed', async () => {
  const cases = [
    {
      label: 'html body',
      path: apiKey('/v1/boot'),
      response: textResponse(200, '<html>html-body-secret</html>'),
      op: 'boot',
      call: (source) => source.fetchBoot(),
      leak: /html-body-secret/i,
    },
    {
      label: 'empty body',
      path: apiKey('/v1/boot'),
      response: textResponse(200, ''),
      op: 'boot',
      call: (source) => source.fetchBoot(),
    },
    {
      label: 'wrong boot shape',
      path: apiKey('/v1/boot'),
      response: jsonResponse(200, {
        config: { day: '123', market: { crops: ['小麦'], note: 'n' } },
        summary: { n: 1, s: [1] },
      }),
      op: 'boot',
      call: (source) => source.fetchBoot(),
    },
    {
      label: 'market tops must be object',
      path: apiKey('/v1/market/tops'),
      response: jsonResponse(200, { p: 1, priceFrom: 'x', codes: ['ABCD1234'] }),
      op: 'marketTops',
      call: (source) => source.fetchMarketTops(),
    },
  ]

  for (const scenario of cases) {
    const { source, fetchImpl, log } = createSource({
      [scenario.path]: scenario.response,
    })
    await assert.rejects(scenario.call(source), (error) => {
      assert.ok(error instanceof OnlineSourceError, scenario.label)
      assert.equal(error.kind, 'malformed', scenario.label)
      assert.equal(error.status, 200, scenario.label)
      assert.equal(error.op, scenario.op, scenario.label)
      if (scenario.leak) {
        assert.equal(scenario.leak.test(error.message), false, scenario.label)
      }
      return true
    })
    assert.equal(fetchImpl.calls.length, 1, scenario.label)
    assert.deepEqual(
      log.entries,
      [
        {
          level: 'warn',
          event: 'online.source.error',
          fields: {
            op: scenario.op,
            kind: 'malformed',
            status: 200,
            ms: 5,
          },
        },
      ],
      scenario.label,
    )
  }
})

test('请求超时归类为 timeout、中止信号并记录 warn', async () => {
  const log = createLog()
  let signal
  const source = createOnlineSource({
    fetchImpl: (url, init) => {
      signal = init.signal
      return new Promise(() => {})
    },
    now: createClock(),
    log,
    timeoutMs: 10,
  })

  await assert.rejects(source.fetchBoot(), (error) => {
    assert.ok(error instanceof OnlineSourceError)
    assert.equal(error.kind, 'timeout')
    assert.equal(error.op, 'boot')
    assert.equal(error.status, undefined)
    assert.equal(typeof error.message, 'string')
    return true
  })
  assert.equal(signal.aborted, true)
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'boot', kind: 'timeout', status: null, ms: 5 },
    },
  ])
})

test('响应体读取阶段超时同样归类为 timeout 并中止请求', async () => {
  const log = createLog()
  let signal
  const source = createOnlineSource({
    fetchImpl: async (url, init) => {
      signal = init.signal
      return {
        status: 200,
        ok: true,
        text: async () => {
          await new Promise((resolve) => setTimeout(resolve, 40))
          return JSON.stringify(fixtures.boot)
        },
      }
    },
    now: createClock(),
    log,
    timeoutMs: 10,
  })

  await assert.rejects(source.fetchBoot(), (error) => {
    assert.ok(error instanceof OnlineSourceError)
    assert.equal(error.kind, 'timeout')
    assert.equal(error.op, 'boot')
    assert.equal(error.status, undefined)
    return true
  })
  assert.equal(signal.aborted, true)
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'boot', kind: 'timeout', status: null, ms: 5 },
    },
  ])
})

test('响应体读取抛错归类为 network 而不是 malformed，且不泄露底层错误', async () => {
  const log = createLog()
  const source = createOnlineSource({
    fetchImpl: async () => ({
      status: 200,
      ok: true,
      text: async () => {
        throw new TypeError('body stream failed cookie=secret')
      },
    }),
    now: createClock(),
    log,
  })

  await assert.rejects(source.fetchBoot(), (error) => {
    assert.ok(error instanceof OnlineSourceError)
    assert.equal(error.kind, 'network')
    assert.equal(error.op, 'boot')
    assert.equal(error.status, 200)
    assert.equal(/body stream|cookie|secret/i.test(error.message), false)
    return true
  })
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'boot', kind: 'network', status: 200, ms: 5 },
    },
  ])
})

test('网络异常归类为 network，且不泄露底层错误或查询内容', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/market', { crop: '小麦' })]: () => {
      throw new TypeError('connect ECONNREFUSED crop=小麦 cookie=secret')
    },
  })

  await assert.rejects(source.fetchMarket('小麦'), (error) => {
    assert.ok(error instanceof OnlineSourceError)
    assert.equal(error.kind, 'network')
    assert.equal(error.op, 'market')
    assert.equal(error.status, undefined)
    assert.equal(/ECONNREFUSED|secret|小麦|cookie/i.test(error.message), false)
    return true
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'market', kind: 'network', status: null, ms: 5 },
    },
  ])
})

test('fetchBlueprint 仅在 404 或 400 含「蓝图编号不对」时回退，其它错误为 upstream', async () => {
  const cases = [
    { status: 500, body: '<!doctype html>internal-error-secret' },
    { status: 400, body: '蓝图编号错误' },
  ]

  for (const scenario of cases) {
    const { source, fetchImpl, log } = createSource({
      [apiKey('/v1/pbp', { id: 'bp-1' })]: textResponse(scenario.status, scenario.body),
    })
    await assert.rejects(source.fetchBlueprint('bp-1'), (error) => {
      assert.ok(error instanceof OnlineSourceError)
      assert.equal(error.kind, 'upstream')
      assert.equal(error.status, scenario.status)
      assert.equal(error.op, 'blueprint')
      assert.equal(error.message.includes('internal-error-secret'), false)
      assert.equal(error.message.includes('蓝图编号错误'), false)
      return true
    })
    assert.equal(fetchImpl.calls.length, 1)
    assert.deepEqual(log.entries, [
      {
        level: 'warn',
        event: 'online.source.error',
        fields: {
          op: 'blueprint',
          kind: 'upstream',
          status: scenario.status,
          ms: 5,
        },
      },
    ])
  }
})

test('fetchBlueprint 遇到空响应返回 null 且不回退', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/pbp', { id: 'bp-empty' })]: textResponse(200, ''),
  })

  const result = await source.fetchBlueprint('bp-empty')

  assert.equal(result, null)
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(log.entries, [
    {
      level: 'info',
      event: 'online.source.request',
      fields: { op: 'blueprint', status: 200, ms: 5 },
    },
  ])
})

test('fetchPlanet 对 404 以外的非 2xx 归类为 upstream', async () => {
  const { source, fetchImpl, log } = createSource({
    [apiKey('/v1/planet', { code: 'ABCD1234' })]: textResponse(
      500,
      '<html>planet backend down</html>',
    ),
  })

  await assert.rejects(source.fetchPlanet('ABCD1234'), (error) => {
    assert.ok(error instanceof OnlineSourceError)
    assert.equal(error.kind, 'upstream')
    assert.equal(error.status, 500)
    assert.equal(error.op, 'planet')
    assert.equal(/html|planet backend down/i.test(error.message), false)
    return true
  })
  assert.equal(fetchImpl.calls.length, 1)
  assert.deepEqual(log.entries, [
    {
      level: 'warn',
      event: 'online.source.error',
      fields: { op: 'planet', kind: 'upstream', status: 500, ms: 5 },
    },
  ])
})
