// Offline tests for src/host/online-gateway.js.
//
// Everything runs against an injected fake source, fake catalog store, fake
// item map, fake logger and fake clock; no network and no files are written.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { ONLINE_SOURCE_LABEL, OnlineSourceError } from '../src/host/online-source.js'
import { OnlineError, createOnlineGateway } from '../src/host/online-gateway.js'

const T0 = 1700000000000

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/online/gateway/catalog.json', import.meta.url), 'utf8'),
)

const MAPPING = {
  'xinggu:1': 4564,
  'xinggu:2': 5882,
  'xinggu:3': 1003,
  'xinggu:4': 2004,
  'xinggu:6': 5883,
}

const REVERSE = {
  4564: 'xinggu:1',
  5882: 'xinggu:2',
  1003: 'xinggu:3',
  2004: 'xinggu:4',
  5883: 'xinggu:6',
  9999: 'xinggu:missing',
}

const ITEM_1 = {
  catalogId: 'xinggu:1',
  title: '板栗木陶瓷马桶',
  category: '家具',
  subcategory: '功能家具',
  isCrop: false,
  onlineItemId: 4564,
  available: true,
}

function createClock(initial = T0) {
  let current = initial
  return {
    now: () => current,
    set: (value) => {
      current = value
    },
    advance: (ms) => {
      current += ms
    },
    get: () => current,
  }
}

function createLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields: fields ?? {} })
  const log = { info: record('info'), warn: record('warn'), error: record('error') }
  return {
    entries,
    log,
    events: (name) => entries.filter((entry) => entry.event === name),
  }
}

function createItemMap() {
  return {
    toOnlineId: (catalogId) =>
      Object.prototype.hasOwnProperty.call(MAPPING, catalogId) ? MAPPING[catalogId] : null,
    toCatalogItem: (onlineId) =>
      Object.prototype.hasOwnProperty.call(REVERSE, String(onlineId)) ? REVERSE[String(onlineId)] : null,
  }
}

function createCatalogStore(catalog = fixture) {
  let loads = 0
  return {
    get loads() {
      return loads
    },
    async load() {
      loads += 1
      return { catalog, etag: '"offline-fixture"' }
    },
  }
}

function createFakeSource(handlers = {}) {
  const calls = []
  const defaults = {
    fetchBoot: async () => ({
      gameDay: '321',
      crops: ['苹果', '粉月季'],
      cropNote: '市场说明',
      activePlanets: 1182,
      marketSummary: {
        苹果: { price: 12, planetCount: 1, quoteCount: 2 },
        粉月季: { price: null, planetCount: 2, quoteCount: 0 },
      },
      shopCounts: [
        { onlineItemId: 5882, count: 3 },
        { onlineItemId: 1003, count: 1 },
      ],
      seedCounts: [{ onlineItemId: 1003, count: 4 }],
      consignCounts: [
        { onlineItemId: 5882, planetCount: 5, minPrice: 80 },
        { onlineItemId: 4564, planetCount: 2, minPrice: 120 },
      ],
      specialCounts: [{ onlineItemId: 9999, count: 1 }],
    }),
    fetchMarket: async (crop) => ({
      crop,
      quotes: [{ code: 'MKT1AAA1', price: 12, updatedAt: '2026-12-15T00:00:00.000Z', source: '来路' }],
    }),
    fetchMarketTops: async () => ({ 苹果: ['TOP1AAAA', 'TOP2BBBB'], 粉月季: ['TOP3CCCC'] }),
    fetchShops: async () => [
      {
        code: 'S1CODE01',
        updatedAt: '2026-12-15T01:00:00.000Z',
        source: '来源A',
        galaxy: 2,
        shelves: [5882, 8888, 1003],
        seeds: [1003],
      },
      { code: 'S2CODE02', updatedAt: null, source: null, shelves: [9999], seeds: [] },
    ],
    fetchShopList: async ({ page }) => [
      {
        code: `LIST0${page}`,
        updatedAt: '2026-12-15T01:00:00.000Z',
        source: '来源L',
        galaxy: page,
        shelves: [5882],
        seeds: [],
      },
    ],
    fetchConsign: async () => [
      {
        code: 'C1CODE01',
        updatedAt: '2026-12-15T03:00:00.000Z',
        source: '来源B',
        price: 120,
        entries: [
          {
            onlineItemId: 4564,
            count: 2,
            price: 120,
            note: null,
            sold: null,
            flags: ['最低价'],
          },
          { onlineItemId: 5882, count: 1, price: 80, note: null, sold: null, flags: [] },
          {
            onlineItemId: 8888,
            count: 3,
            price: null,
            note: '新上架',
            sold: null,
            flags: [],
          },
        ],
      },
    ],
    fetchBlueprints: async ({ query, page }) => ({
      items: [
        {
          id: 'bp1',
          title: '蓝图一',
          author: '作者',
          tags: [],
          summary: '简介',
          thumbnailUrl: 'https://xbgdtool.com/img.png',
          stats: { views: 1, likes: 2, copies: 3 },
          createdAt: null,
          code: 'CODE1234',
        },
      ],
      page,
      totalPages: 3,
      total: 7,
    }),
    fetchBlueprint: async (id) => ({
      id,
      title: '蓝图详情',
      author: '作者',
      tags: [],
      summary: '简介',
      thumbnailUrl: null,
      stats: { views: 1, likes: 2, copies: 3 },
      createdAt: null,
      code: 'CODE1234',
      description: '详细',
      codes: ['CODE1234'],
    }),
    fetchPlanet: async (code) => ({
      code,
      found: true,
      public: true,
      spec: 'SPEC',
      updatedAt: '2026-12-15T04:00:00.000Z',
      galaxyId: 'G1',
      prices: [{ crop: '苹果', price: 12, updatedAt: '2026-12-15T04:00:00.000Z', source: '来源' }],
      shelves: [{ onlineItemId: 5882 }, { onlineItemId: 8888 }],
      seeds: [{ onlineItemId: 1003 }],
      consign: [
        {
          onlineItemId: 4564,
          count: 2,
          price: 99,
          note: null,
          sold: null,
          flags: ['新'],
        },
        {
          onlineItemId: 9999,
          count: 1,
          price: null,
          note: null,
          sold: null,
          flags: [],
        },
      ],
      consignAt: '2026-12-15T03:00:00.000Z',
      sources: ['来源'],
      source: '来源',
    }),
  }
  const merged = { ...defaults, ...handlers }
  const source = {}
  for (const method of Object.keys(defaults)) {
    source[method] = async (...args) => {
      calls.push({ method, args })
      return await merged[method](...args)
    }
  }
  source.calls = calls
  source.count = (method) => calls.filter((call) => call.method === method).length
  return source
}

function setup(options = {}) {
  const clock = options.clock ?? createClock()
  const source = options.source ?? createFakeSource(options.handlers)
  const catalogStore = options.catalogStore ?? createCatalogStore()
  const itemMap = options.itemMap ?? createItemMap()
  const log = createLog()
  const gateway = createOnlineGateway({
    source,
    catalogStore,
    itemMap,
    log: log.log,
    now: clock.now,
    ...(options.ttlMs !== undefined ? { ttlMs: options.ttlMs } : {}),
    ...(options.maxConcurrent !== undefined ? { maxConcurrent: options.maxConcurrent } : {}),
  })
  return { gateway, source, clock, catalogStore, itemMap, log }
}

async function flush(times = 4) {
  for (let index = 0; index < times; index += 1) await Promise.resolve()
}

async function waitFor(predicate, attempts = 200) {
  for (let index = 0; index < attempts; index += 1) {
    if (predicate()) return
    await Promise.resolve()
  }
  assert.fail('等待条件超时')
}

test('导出 OnlineError 与八个 live 方法', () => {
  const error = new OnlineError('invalid', '参数不正确')
  assert.equal(error instanceof Error, true)
  assert.equal(error.name, 'OnlineError')
  assert.equal(error.kind, 'invalid')
  assert.equal(error.message, '参数不正确')
  const { gateway } = setup()
  for (const method of [
    'overview',
    'market',
    'shops',
    'shopList',
    'consign',
    'blueprints',
    'blueprint',
    'planet',
  ]) {
    assert.equal(typeof gateway[method], 'function')
  }
})

test('overview 返回归一化数据与统一 meta，并记录 fetch.ok', async () => {
  const { gateway, source, clock, log } = setup()
  clock.set(T0)
  const result = await gateway.overview()
  assert.deepEqual(result.data, {
    gameDay: '321',
    crops: ['苹果', '粉月季'],
    cropNote: '市场说明',
    activePlanets: 1182,
    cropDetails: [
      {
        name: '苹果',
        catalogId: 'xinggu:3',
        icon: null,
        price: 12,
        planetCount: 1,
        quoteCount: 2,
      },
      {
        name: '粉月季',
        catalogId: 'xinggu:2',
        icon: null,
        price: null,
        planetCount: 2,
        quoteCount: 0,
      },
    ],
    hotItems: [
      {
        onlineItemId: 1003,
        catalogId: 'xinggu:3',
        title: '苹果',
        category: '植物',
        subcategory: '作物',
        icon: null,
        count: 5,
      },
      {
        onlineItemId: 5882,
        catalogId: 'xinggu:2',
        title: '粉月季',
        category: '植物',
        subcategory: '花',
        icon: null,
        count: 3,
      },
      {
        onlineItemId: 9999,
        catalogId: null,
        title: null,
        category: null,
        subcategory: null,
        icon: null,
        count: 1,
      },
    ],
    consignItems: [
      {
        onlineItemId: 5882,
        catalogId: 'xinggu:2',
        title: '粉月季',
        category: '植物',
        subcategory: '花',
        icon: null,
        count: 5,
        minPrice: 80,
      },
      {
        onlineItemId: 4564,
        catalogId: 'xinggu:1',
        title: '板栗木陶瓷马桶',
        category: '家具',
        subcategory: '功能家具',
        icon: null,
        count: 2,
        minPrice: 120,
      },
    ],
  })
  assert.deepEqual(result.meta, {
    source: ONLINE_SOURCE_LABEL,
    fetchedAt: new Date(T0).toISOString(),
    stale: false,
  })
  assert.equal(result.meta.source, '星布终端（xbgdtool.com）')
  assert.equal(source.count('fetchBoot'), 1)
  const ok = log.events('online.gateway.fetch.ok')
  assert.equal(ok.length, 1)
  assert.equal(ok[0].level, 'info')
  assert.deepEqual(ok[0].fields, { resource: 'overview', ms: 0 })
})

test('fetchedAt 在成功拉取后由 now() 生成，耗时写入 fetch.ok', async () => {
  const clock = createClock(T0)
  const { gateway, log } = setup({
    clock,
    handlers: {
      fetchBoot: async () => {
        clock.set(T0 + 25)
        return { gameDay: '7', crops: [], cropNote: '', activePlanets: 3 }
      },
    },
  })
  const result = await gateway.overview()
  assert.equal(result.meta.fetchedAt, new Date(T0 + 25).toISOString())
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, { resource: 'overview', ms: 25 })
})

test('45s 新鲜期边界：44999 命中缓存，45000 重取', async () => {
  const { gateway, clock, source, log } = setup()
  const first = await gateway.overview()
  assert.equal(first.meta.fetchedAt, new Date(T0).toISOString())

  clock.set(T0 + 44999)
  const hit = await gateway.overview()
  assert.equal(source.count('fetchBoot'), 1)
  assert.equal(hit.meta.stale, false)
  assert.equal(hit.meta.fetchedAt, new Date(T0).toISOString())
  const hitLog = log.events('online.gateway.cache.hit')
  assert.equal(hitLog.length, 1)
  assert.equal(hitLog[0].level, 'info')
  assert.deepEqual(hitLog[0].fields, { resource: 'overview', ageMs: 44999 })

  clock.set(T0 + 45000)
  const refetched = await gateway.overview()
  assert.equal(source.count('fetchBoot'), 2)
  assert.equal(refetched.meta.stale, false)
  assert.equal(refetched.meta.fetchedAt, new Date(T0 + 45000).toISOString())
  assert.equal(log.events('online.gateway.fetch.ok').length, 2)
})

test('refresh=true 绕过新鲜期重新拉取', async () => {
  const { gateway, clock, source } = setup()
  await gateway.overview()
  clock.advance(1000)
  const refresh = await gateway.overview({ refresh: true })
  assert.equal(source.count('fetchBoot'), 2)
  assert.equal(refresh.meta.fetchedAt, new Date(T0 + 1000).toISOString())
  // 也接受位置参数形式的 refresh 布尔值
  const positional = await gateway.overview(true)
  assert.equal(source.count('fetchBoot'), 3)
  assert.equal(positional.meta.fetchedAt, new Date(T0 + 1000).toISOString())
})

test('同一键并发请求只发一次上游调用', async () => {
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const source = createFakeSource({
    fetchBoot: async () => {
      await gate
      return { gameDay: '1', crops: [], cropNote: '', activePlanets: 1 }
    },
  })
  const { gateway, log } = setup({ source })
  const first = gateway.overview()
  const second = gateway.overview()
  await waitFor(() => source.count('fetchBoot') === 1)
  await flush()
  assert.equal(source.count('fetchBoot'), 1)
  release()
  const [left, right] = await Promise.all([first, second])
  assert.deepEqual(left, right)
  assert.equal(source.count('fetchBoot'), 1)
  const coalesce = log.events('online.gateway.coalesce')
  assert.equal(coalesce.length, 1)
  assert.equal(coalesce[0].level, 'info')
  assert.deepEqual(coalesce[0].fields, { resource: 'overview' })
  assert.equal(log.events('online.gateway.fetch.ok').length, 1)
})

test('同键 refresh 进行中时后续请求合并共用一次上游', async () => {
  const clock = createClock(T0)
  let calls = 0
  let release
  const deferred = new Promise((resolve) => {
    release = resolve
  })
  const source = createFakeSource({
    fetchBoot: async () => {
      calls += 1
      if (calls === 1) return { gameDay: '1', crops: [], cropNote: '', activePlanets: 1 }
      return deferred
    },
  })
  const { gateway, log } = setup({ clock, source })
  await gateway.overview()
  clock.advance(1000)
  const first = gateway.overview({ refresh: true })
  await flush()
  assert.equal(source.count('fetchBoot'), 2)
  const second = gateway.overview({ refresh: true })
  const third = gateway.overview()
  await flush()
  assert.equal(source.count('fetchBoot'), 2)
  release({ gameDay: '2', crops: ['苹果'], cropNote: 'x', activePlanets: 9 })
  const results = await Promise.all([first, second, third])
  assert.equal(source.count('fetchBoot'), 2)
  for (const result of results) {
    assert.equal(result.data.gameDay, '2')
    assert.equal(result.meta.fetchedAt, new Date(T0 + 1000).toISOString())
    assert.equal(result.meta.stale, false)
  }
  const coalesce = log.events('online.gateway.coalesce')
  assert.equal(coalesce.length, 2)
  assert.deepEqual(coalesce[0].fields, { resource: 'overview' })
})

test('新鲜期过后取数失败只对同键回退旧数据并记录 stale', async () => {
  let fail = false
  const handlers = {
    fetchBoot: async () => {
      if (fail) throw new OnlineSourceError('超时', { kind: 'timeout' })
      return { gameDay: '1', crops: [], cropNote: '', activePlanets: 1 }
    },
  }
  const { gateway, clock, source, log } = setup({ handlers })
  const first = await gateway.overview()
  assert.equal(first.meta.stale, false)
  clock.set(T0 + 45000)
  fail = true
  const second = await gateway.overview()
  assert.deepEqual(second.data, first.data)
  assert.deepEqual(second.meta, {
    source: ONLINE_SOURCE_LABEL,
    fetchedAt: first.meta.fetchedAt,
    stale: true,
    warnings: [],
  })
  assert.equal(source.count('fetchBoot'), 2)
  assert.equal(log.events('online.gateway.fetch.ok').length, 1)
  const failLog = log.events('online.gateway.fetch.fail')
  assert.equal(failLog.length, 1)
  assert.equal(failLog[0].level, 'warn')
  assert.deepEqual(failLog[0].fields, { resource: 'overview', kind: 'unavailable', staleFallback: true })
  const staleLog = log.events('online.gateway.stale')
  assert.equal(staleLog.length, 1)
  assert.equal(staleLog[0].level, 'warn')
  assert.deepEqual(staleLog[0].fields, { resource: 'overview', ageMs: 45000 })

  // 旧成功数据仍保留，重复失败继续回退同一份数据
  const third = await gateway.overview()
  assert.equal(third.meta.stale, true)
  assert.equal(third.meta.fetchedAt, first.meta.fetchedAt)
  assert.equal(source.count('fetchBoot'), 3)
})

test('刷新失败回退旧成功数据并保留原 fetchedAt 与缓存', async () => {
  let fail = false
  const handlers = {
    fetchBoot: async () => {
      if (fail) throw new OnlineSourceError('HTTP 503', { kind: 'upstream', status: 503 })
      return { gameDay: '1', crops: [], cropNote: '', activePlanets: 1 }
    },
  }
  const { gateway, clock, source, log } = setup({ handlers })
  const original = await gateway.overview()
  clock.advance(5000)
  fail = true
  const stale = await gateway.overview({ refresh: true })
  assert.equal(stale.meta.stale, true)
  assert.equal(stale.meta.fetchedAt, original.meta.fetchedAt)
  assert.deepEqual(stale.data, original.data)
  assert.equal(source.count('fetchBoot'), 2)
  assert.equal(log.events('online.gateway.cache.hit').length, 0)
  const failLog = log.events('online.gateway.fetch.fail')
  assert.equal(failLog.length, 1)
  assert.equal(failLog[0].level, 'warn')
  assert.deepEqual(failLog[0].fields, { resource: 'overview', kind: 'unavailable', staleFallback: true })
  const staleLog = log.events('online.gateway.stale')
  assert.equal(staleLog.length, 1)
  assert.equal(staleLog[0].level, 'warn')
  assert.deepEqual(staleLog[0].fields, { resource: 'overview', ageMs: 5000 })

  // 旧数据仍在新窗口内，后续普通请求命中旧缓存且不再请求上游
  fail = false
  const cached = await gateway.overview()
  assert.equal(cached.meta.stale, false)
  assert.equal(cached.meta.fetchedAt, original.meta.fetchedAt)
  assert.equal(source.count('fetchBoot'), 2)
  const hit = log.events('online.gateway.cache.hit')
  assert.equal(hit.length, 1)
  assert.deepEqual(hit[0].fields, { resource: 'overview', ageMs: 5000 })
})

test('market 并行请求报价与置顶码，取 codes[crop] ?? []', async () => {
  let releaseQuotes
  let releaseTops
  const quotesDeferred = new Promise((resolve) => {
    releaseQuotes = resolve
  })
  const topsDeferred = new Promise((resolve) => {
    releaseTops = resolve
  })
  const handlers = {
    fetchMarket: async () => quotesDeferred,
    fetchMarketTops: async () => topsDeferred,
  }
  const { gateway, source } = setup({ handlers })
  const promise = gateway.market('苹果')
  await waitFor(() => source.count('fetchMarket') === 1 && source.count('fetchMarketTops') === 1)
  releaseTops({ 苹果: ['TOP1AAAA'] })
  releaseQuotes({
    crop: '苹果',
    quotes: [{ code: 'MKT1AAA1', price: 12, updatedAt: null, source: null }],
  })
  const result = await promise
  assert.deepEqual(result.data, {
    crop: '苹果',
    quotes: [{ code: 'MKT1AAA1', price: 12, updatedAt: null, source: null }],
    tops: ['TOP1AAAA'],
  })
  assert.deepEqual(result.meta, {
    source: ONLINE_SOURCE_LABEL,
    fetchedAt: new Date(T0).toISOString(),
    stale: false,
  })
})

test('market 置顶码缺失该作物时只告警，不影响报价且不置 stale', async () => {
  const { gateway, source, log } = setup({
    handlers: { fetchMarketTops: async () => ({ 粉月季: ['TOP3CCCC'] }) },
  })
  const result = await gateway.market('苹果')
  assert.deepEqual(result.data.tops, [])
  assert.equal(result.data.quotes.length, 1)
  assert.equal(result.meta.stale, false)
  assert.equal(result.meta.warnings.length, 1)
  assert.equal(result.meta.warnings[0].includes('置顶'), true)
  const warn = log.events('online.gateway.warn')
  assert.equal(warn.length, 1)
  assert.equal(warn[0].level, 'warn')
  assert.deepEqual(warn[0].fields, { resource: 'market', warning: result.meta.warnings[0] })
  assert.equal(log.events('online.gateway.fetch.ok').length, 1)
  assert.equal(log.events('online.gateway.fetch.fail').length, 0)
  assert.equal(log.events('online.gateway.stale').length, 0)

  const cached = await gateway.market('苹果')
  assert.equal(source.count('fetchMarket'), 1)
  assert.deepEqual(cached.meta.warnings, result.meta.warnings)
  assert.equal(cached.meta.stale, false)
  assert.equal(cached.meta.fetchedAt, result.meta.fetchedAt)
})

test('market 置顶码拉取失败只告警且不置 stale', async () => {
  const handlers = {
    fetchMarketTops: async () => {
      throw new OnlineSourceError('upstream down', { kind: 'upstream', status: 503 })
    },
  }
  const { gateway, log, source } = setup({ handlers })
  const result = await gateway.market('苹果')
  assert.deepEqual(result.data.tops, [])
  assert.equal(result.data.quotes.length, 1)
  assert.equal(result.meta.stale, false)
  assert.equal(result.meta.warnings.length, 1)
  assert.equal(log.events('online.gateway.warn').length, 1)
  assert.equal(log.events('online.gateway.warn')[0].fields.resource, 'market')
  assert.equal(log.events('online.gateway.stale').length, 0)
  assert.equal(log.events('online.gateway.fetch.fail').length, 0)
  assert.equal(log.events('online.gateway.fetch.ok').length, 1)
  assert.equal(source.count('fetchMarket'), 1)
})

test('market 主体失败无缓存报 unavailable，有同键缓存回退 stale 并保留 warnings', async () => {
  let fail = false
  const handlers = {
    fetchMarket: async (crop) => {
      if (fail) throw new OnlineSourceError('timeout', { kind: 'timeout' })
      return { crop, quotes: [{ code: 'MKT1AAA1', price: 12, updatedAt: null, source: null }] }
    },
    fetchMarketTops: async () => ({ 粉月季: ['TOP3CCCC'] }),
  }
  const { gateway, clock, log } = setup({ handlers })
  fail = true
  await assert.rejects(
    () => gateway.market('苹果'),
    (error) => {
      assert.equal(error instanceof OnlineError, true)
      assert.equal(error.kind, 'unavailable')
      assert.match(error.message, /[\u4e00-\u9fff]/)
      return true
    },
  )
  const failLog = log.events('online.gateway.fetch.fail')
  assert.equal(failLog.length, 1)
  assert.deepEqual(failLog[0].fields, {
    resource: 'market',
    param: '苹果',
    kind: 'unavailable',
    staleFallback: false,
  })
  assert.equal(log.events('online.gateway.stale').length, 0)

  fail = false
  const first = await gateway.market('苹果')
  assert.equal(first.meta.warnings.length, 1)
  clock.set(T0 + 45000)
  fail = true
  const stale = await gateway.market('苹果')
  assert.equal(stale.meta.stale, true)
  assert.equal(stale.meta.fetchedAt, first.meta.fetchedAt)
  assert.deepEqual(stale.data, first.data)
  assert.deepEqual(stale.meta.warnings, first.meta.warnings)
  const failLogs = log.events('online.gateway.fetch.fail')
  assert.equal(failLogs.length, 2)
  assert.deepEqual(failLogs[1].fields, {
    resource: 'market',
    param: '苹果',
    kind: 'unavailable',
    staleFallback: true,
  })
  const staleLog = log.events('online.gateway.stale')
  assert.equal(staleLog.length, 1)
  assert.deepEqual(staleLog[0].fields, { resource: 'market', param: '苹果', ageMs: 45000 })
})

test('market 同次响应的 fetchedAt 统一且耗时写入 fetch.ok', async () => {
  const clock = createClock(T0)
  const handlers = {
    fetchMarket: async (crop) => {
      clock.set(T0 + 10)
      return { crop, quotes: [] }
    },
    fetchMarketTops: async () => ({ 苹果: ['TOP1AAAA'] }),
  }
  const { gateway, log } = setup({ clock, handlers })
  const result = await gateway.market('苹果')
  assert.equal(result.meta.fetchedAt, new Date(T0 + 10).toISOString())
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, {
    resource: 'market',
    param: '苹果',
    ms: 10,
  })
})

test('market 作物参数为空或非字符串时报 invalid 且不访问上游', async () => {
  const { gateway, source } = setup()
  for (const crop of ['', '   ', null, undefined, 123]) {
    await assert.rejects(
      () => gateway.market(crop),
      (error) => error instanceof OnlineError && error.kind === 'invalid',
    )
  }
  assert.equal(source.count('fetchMarket'), 0)
  assert.equal(source.count('fetchMarketTops'), 0)
})

test('不同键缓存与回退彼此隔离', async () => {
  let failingCrop = null
  const handlers = {
    fetchMarket: async (crop) => {
      if (crop === failingCrop) throw new OnlineSourceError('超时', { kind: 'timeout' })
      return { crop, quotes: [{ code: 'MKT1AAA1', price: 10, updatedAt: null, source: null }] }
    },
    fetchMarketTops: async () => ({ 苹果: ['TOP1AAAA'], 粉月季: ['TOP2BBBB'] }),
  }
  const { gateway, clock, source } = setup({ handlers })
  const apple = await gateway.market('苹果')
  clock.set(T0 + 45000)
  failingCrop = '粉月季'
  await assert.rejects(
    () => gateway.market('粉月季'),
    (error) => error instanceof OnlineError && error.kind === 'unavailable',
  )
  failingCrop = '苹果'
  const staleApple = await gateway.market('苹果')
  assert.equal(staleApple.meta.stale, true)
  assert.deepEqual(staleApple.data, apple.data)
  assert.equal(source.count('fetchMarket'), 3)
})

test('shops 发送对应数字 id 并反查货架物品名称，保留未映射数字编号', async () => {
  const { gateway, source, log } = setup()
  const result = await gateway.shops('xinggu:1')
  assert.deepEqual(source.calls[0], { method: 'fetchShops', args: [4564] })
  assert.equal(result.meta.stale, false)
  assert.deepEqual(result.data.item, ITEM_1)
  assert.deepEqual(result.data.stores, [
    {
      code: 'S1CODE01',
      updatedAt: '2026-12-15T01:00:00.000Z',
      source: '来源A',
      galaxy: 2,
      shelves: [
        {
          onlineItemId: 5882,
          catalogId: 'xinggu:2',
          title: '粉月季',
          category: '植物',
          subcategory: '花',
          icon: null,
        },
        {
          onlineItemId: 8888,
          catalogId: null,
          title: null,
          category: null,
          subcategory: null,
          icon: null,
        },
        {
          onlineItemId: 1003,
          catalogId: 'xinggu:3',
          title: '苹果',
          category: '植物',
          subcategory: '作物',
          icon: null,
        },
      ],
      seeds: [
        {
          onlineItemId: 1003,
          catalogId: 'xinggu:3',
          title: '苹果',
          category: '植物',
          subcategory: '作物',
          icon: null,
        },
      ],
    },
    {
      code: 'S2CODE02',
      updatedAt: null,
      source: null,
      galaxy: null,
      shelves: [
        {
          onlineItemId: 9999,
          catalogId: null,
          title: null,
          category: null,
          subcategory: null,
          icon: null,
        },
      ],
      seeds: [],
    },
  ])
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, {
    resource: 'shops',
    param: 4564,
    ms: 0,
  })

  const cached = await gateway.shops('xinggu:1')
  assert.equal(source.count('fetchShops'), 1)
  assert.deepEqual(cached.data, result.data)
  const hit = log.events('online.gateway.cache.hit')[0]
  assert.equal(hit.level, 'info')
  assert.deepEqual(hit.fields, { resource: 'shops', param: 4564, ageMs: 0 })

  await gateway.shops('xinggu:2')
  assert.equal(source.count('fetchShops'), 2)
  assert.deepEqual(source.calls[1], { method: 'fetchShops', args: [5882] })
})

test('shops 为可定位到图鉴的货架物品透传购买价', async () => {
  const handlers = {
    fetchShops: async () => [
      {
        code: 'S3CODE03',
        updatedAt: null,
        source: null,
        galaxy: null,
        shelves: [4564, 5882],
        seeds: [],
      },
    ],
  }
  const { gateway } = setup({ handlers })
  const result = await gateway.shops('xinggu:1')
  assert.deepEqual(result.data.stores[0].shelves[0].purchasePrice, {
    amount: 240,
    currency: '碎钱',
  })
  assert.equal(Object.hasOwn(result.data.stores[0].shelves[1], 'purchasePrice'), false)
})

test('shops 不同物品缓存隔离，失败不借用其它物品缓存', async () => {
  const handlers = {
    fetchShops: async (id) => {
      if (id === 5882) throw new OnlineSourceError('坏了', { kind: 'upstream', status: 500 })
      return [{ code: 'S1CODE01', updatedAt: null, source: null, shelves: [] }]
    },
  }
  const { gateway, clock, source } = setup({ handlers })
  await gateway.shops('xinggu:1')
  clock.set(T0 + 45000)
  await assert.rejects(
    () => gateway.shops('xinggu:2'),
    (error) => error instanceof OnlineError && error.kind === 'unavailable',
  )
  assert.equal(source.count('fetchShops'), 2)
})

test('shopList 按页拉取商店列表并写入页码日志', async () => {
  const { gateway, source, log } = setup()
  const first = await gateway.shopList()
  assert.deepEqual(source.calls[0], {
    method: 'fetchShopList',
    args: [{ page: 1, limit: 18 }],
  })
  assert.equal(first.data.page, 1)
  assert.equal(first.data.hasMore, false)
  assert.deepEqual(first.data.stores[0], {
    code: 'LIST01',
    updatedAt: '2026-12-15T01:00:00.000Z',
    source: '来源L',
    galaxy: 1,
    shelves: [
      {
        onlineItemId: 5882,
        catalogId: 'xinggu:2',
        title: '粉月季',
        category: '植物',
        subcategory: '花',
        icon: null,
      },
    ],
    seeds: [],
  })
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, {
    resource: 'shops',
    page: 1,
    ms: 0,
  })

  const second = await gateway.shopList({ page: 2 })
  assert.deepEqual(source.calls[1], {
    method: 'fetchShopList',
    args: [{ page: 2, limit: 18 }],
  })
  assert.equal(second.data.page, 2)
  assert.equal(second.data.stores[0].code, 'LIST02')

  const cached = await gateway.shopList()
  assert.equal(source.count('fetchShopList'), 2)
  assert.equal(cached.data.stores[0].code, 'LIST01')
})

test('shops/consign 参数校验与未知/未映射错误', async () => {
  const { gateway, source, catalogStore } = setup()
  await assert.rejects(
    () => gateway.shops('xinggu:unknown'),
    (error) => error instanceof OnlineError && error.kind === 'not-found',
  )
  await assert.rejects(
    () => gateway.shops('xinggu:5'),
    (error) => error instanceof OnlineError && error.kind === 'not-mapped',
  )
  await assert.rejects(
    () => gateway.shops('   '),
    (error) => error instanceof OnlineError && error.kind === 'invalid',
  )
  await assert.rejects(
    () => gateway.shops(undefined),
    (error) => error instanceof OnlineError && error.kind === 'invalid',
  )
  await assert.rejects(
    () => gateway.consign('xinggu:unknown'),
    (error) => error instanceof OnlineError && error.kind === 'not-found',
  )
  await assert.rejects(
    () => gateway.consign('xinggu:5'),
    (error) => error instanceof OnlineError && error.kind === 'not-mapped',
  )
  await assert.rejects(
    () => gateway.consign(null),
    (error) => error instanceof OnlineError && error.kind === 'invalid',
  )
  assert.equal(source.count('fetchShops'), 0)
  assert.equal(source.count('fetchConsign'), 0)
  assert.equal(catalogStore.loads > 0, true)
})

test('反向映射命中图鉴中不存在的条目时 catalogId 归空而不是悬空引用', async () => {
  const handlers = {
    fetchShops: async () => [{ code: 'S1CODE01', updatedAt: null, source: null, shelves: [[9999]] }],
    fetchConsign: async () => [
      {
        code: 'C1CODE01',
        updatedAt: null,
        source: null,
        price: 5,
        entries: [{ onlineItemId: 9999, price: 5, flags: [] }],
      },
    ],
    fetchPlanet: async (code) => ({
      code,
      found: true,
      public: true,
      spec: 'SPEC',
      updatedAt: null,
      galaxyId: null,
      prices: [],
      shelves: [{ onlineItemId: 9999 }],
      seeds: [],
      consign: [{ onlineItemId: 9999, price: 5, flags: [] }],
      consignAt: null,
      sources: [],
      source: null,
    }),
  }
  const { gateway } = setup({ handlers })
  const shops = await gateway.shops('xinggu:1')
  assert.deepEqual(shops.data.stores[0].shelves, [
    {
      onlineItemId: 9999,
      catalogId: null,
      title: null,
      category: null,
      subcategory: null,
      icon: null,
    },
  ])
  const consign = await gateway.consign('xinggu:1')
  assert.deepEqual(consign.data.listings[0].entries, [
    {
      onlineItemId: 9999,
      catalogId: null,
      title: null,
      category: null,
      subcategory: null,
      icon: null,
      count: null,
      price: 5,
      note: null,
      sold: null,
      flags: [],
    },
  ])
  const planet = await gateway.planet('ABCD1234')
  assert.deepEqual(planet.data.planet.shelves, [
    {
      onlineItemId: 9999,
      catalogId: null,
      title: null,
      category: null,
      subcategory: null,
      icon: null,
    },
  ])
  assert.deepEqual(planet.data.planet.consign, [
    {
      onlineItemId: 9999,
      price: 5,
      flags: [],
      catalogId: null,
      title: null,
      category: null,
      subcategory: null,
      icon: null,
    },
  ])
})

test('consign 发送对应数字 id 并反查同店寄售条目标题', async () => {
  const { gateway, source, log } = setup()
  const result = await gateway.consign('xinggu:1')
  assert.deepEqual(source.calls[0], { method: 'fetchConsign', args: [4564] })
  assert.deepEqual(result.data.item, ITEM_1)
  assert.deepEqual(result.data.listings, [
    {
      code: 'C1CODE01',
      updatedAt: '2026-12-15T03:00:00.000Z',
      source: '来源B',
      price: 120,
      entries: [
        {
          onlineItemId: 4564,
          catalogId: 'xinggu:1',
          title: '板栗木陶瓷马桶',
          category: '家具',
          subcategory: '功能家具',
          icon: null,
          count: 2,
          price: 120,
          note: null,
          sold: null,
          flags: ['最低价'],
        },
        {
          onlineItemId: 5882,
          catalogId: 'xinggu:2',
          title: '粉月季',
          category: '植物',
          subcategory: '花',
          icon: null,
          count: 1,
          price: 80,
          note: null,
          sold: null,
          flags: [],
        },
        {
          onlineItemId: 8888,
          catalogId: null,
          title: null,
          category: null,
          subcategory: null,
          icon: null,
          count: 3,
          price: null,
          note: '新上架',
          sold: null,
          flags: [],
        },
      ],
    },
  ])
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, {
    resource: 'consign',
    param: 4564,
    ms: 0,
  })
  const cached = await gateway.consign('xinggu:1')
  assert.equal(source.count('fetchConsign'), 1)
  assert.deepEqual(cached.data, result.data)
  const hit = log.events('online.gateway.cache.hit')[0]
  assert.equal(hit.level, 'info')
  assert.deepEqual(hit.fields, { resource: 'consign', param: 4564, ageMs: 0 })
})

test('blueprints trim query、校验 page 并按参数分键缓存且日志不打印 query', async () => {
  const { gateway, source, log } = setup()
  const result = await gateway.blueprints({ query: '  秘密查询  ', page: 2 })
  assert.deepEqual(source.calls[0], { method: 'fetchBlueprints', args: [{ query: '秘密查询', page: 2 }] })
  assert.deepEqual(result.data, {
    items: [
      {
        id: 'bp1',
        title: '蓝图一',
        author: '作者',
        tags: [],
        summary: '简介',
        thumbnailUrl: 'https://xbgdtool.com/img.png',
        stats: { views: 1, likes: 2, copies: 3 },
        createdAt: null,
        code: 'CODE1234',
      },
    ],
    page: 2,
    totalPages: 3,
    total: 7,
  })
  assert.equal(result.meta.stale, false)
  const ok = log.events('online.gateway.fetch.ok')[0]
  assert.equal(ok.level, 'info')
  assert.deepEqual(ok.fields, { resource: 'blueprints', page: 2, hasQuery: true, ms: 0 })
  assert.equal(JSON.stringify(log.entries).includes('秘密查询'), false)

  const defaults = await gateway.blueprints()
  assert.deepEqual(source.calls[1], { method: 'fetchBlueprints', args: [{ query: '', page: 1 }] })
  assert.deepEqual(log.events('online.gateway.fetch.ok')[1].fields, {
    resource: 'blueprints',
    page: 1,
    hasQuery: false,
    ms: 0,
  })

  const cached = await gateway.blueprints({ query: '  秘密查询 ', page: 2 })
  assert.equal(source.count('fetchBlueprints'), 2)
  assert.equal(cached.meta.stale, false)
  assert.deepEqual(cached.data, result.data)
  const hit = log.events('online.gateway.cache.hit')[0]
  assert.equal(hit.level, 'info')
  assert.deepEqual(hit.fields, { resource: 'blueprints', page: 2, hasQuery: true, ageMs: 0 })

  await gateway.blueprints({ query: '秘密查询', page: 3 })
  await gateway.blueprints({ query: '其它查询', page: 2 })
  assert.equal(source.count('fetchBlueprints'), 4)
})

test('blueprints 的 page 必须为正整数，query 非法时报 invalid 且不访问上游', async () => {
  const { gateway, source } = setup()
  for (const page of [0, -1, 1.5, '2', null, NaN, Infinity]) {
    await assert.rejects(
      () => gateway.blueprints({ query: 'x', page }),
      (error) => error instanceof OnlineError && error.kind === 'invalid',
    )
  }
  await assert.rejects(
    () => gateway.blueprints({ query: 123 }),
    (error) => error instanceof OnlineError && error.kind === 'invalid',
  )
  assert.equal(source.count('fetchBlueprints'), 0)
})

test('blueprint 包装详情、trim id 并缓存', async () => {
  const { gateway, source, log } = setup()
  const result = await gateway.blueprint('  BP123  ')
  assert.deepEqual(source.calls[0], { method: 'fetchBlueprint', args: ['BP123'] })
  assert.equal(result.data.blueprint.id, 'BP123')
  assert.equal(result.data.blueprint.title, '蓝图详情')
  assert.equal(result.meta.stale, false)
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, {
    resource: 'blueprint',
    param: 'BP123',
    ms: 0,
  })
  const cached = await gateway.blueprint('BP123')
  assert.equal(source.count('fetchBlueprint'), 1)
  assert.equal(cached.meta.stale, false)
  const hit = log.events('online.gateway.cache.hit')[0]
  assert.equal(hit.level, 'info')
  assert.deepEqual(hit.fields, { resource: 'blueprint', param: 'BP123', ageMs: 0 })
})

test('blueprint 上游返回 null 时抛 not-found 且不写缓存', async () => {
  const { gateway, log, source } = setup({ handlers: { fetchBlueprint: async () => null } })
  await assert.rejects(
    () => gateway.blueprint('missing'),
    (error) => error instanceof OnlineError && error.kind === 'not-found',
  )
  assert.equal(source.count('fetchBlueprint'), 1)
  assert.equal(log.events('online.gateway.fetch.ok').length, 0)
  const fail = log.events('online.gateway.fetch.fail')[0]
  assert.equal(fail.level, 'warn')
  assert.deepEqual(fail.fields, {
    resource: 'blueprint',
    param: 'missing',
    kind: 'not-found',
    staleFallback: false,
  })
  await assert.rejects(
    () => gateway.blueprint('missing'),
    (error) => error instanceof OnlineError && error.kind === 'not-found',
  )
  assert.equal(source.count('fetchBlueprint'), 2)
})

test('blueprint 已有缓存时刷新返回 null 抛 not-found、不回退旧缓存也不覆盖缓存', async () => {
  let current = { id: 'BP123', title: '旧蓝图' }
  const { gateway, clock, log, source } = setup({ handlers: { fetchBlueprint: async () => current } })
  const first = await gateway.blueprint('BP123')
  assert.equal(first.data.blueprint.title, '旧蓝图')
  current = null
  await assert.rejects(
    () => gateway.blueprint('BP123', { refresh: true }),
    (error) => error instanceof OnlineError && error.kind === 'not-found',
  )
  const fail = log.events('online.gateway.fetch.fail').at(-1)
  assert.equal(fail.level, 'warn')
  assert.deepEqual(fail.fields, {
    resource: 'blueprint',
    param: 'BP123',
    kind: 'not-found',
    staleFallback: false,
  })
  assert.equal(log.events('online.gateway.stale').length, 0)

  clock.advance(1000)
  const cached = await gateway.blueprint('BP123')
  assert.equal(cached.meta.stale, false)
  assert.equal(cached.data.blueprint.title, '旧蓝图')
  assert.equal(source.count('fetchBlueprint'), 2)
  const hit = log.events('online.gateway.cache.hit').at(-1)
  assert.deepEqual(hit.fields, { resource: 'blueprint', param: 'BP123', ageMs: 1000 })
})

test('blueprint 编号为空或类型非法时报 invalid 且不访问上游', async () => {
  const { gateway, source } = setup()
  for (const id of ['', '   ', null, undefined, {}, NaN]) {
    await assert.rejects(
      () => gateway.blueprint(id),
      (error) => error instanceof OnlineError && error.kind === 'invalid',
    )
  }
  assert.equal(source.count('fetchBlueprint'), 0)
})

test('planet 归一化星空码、反查货架/种子/寄售条目名称', async () => {
  const { gateway, source, log } = setup()
  const result = await gateway.planet('  abcd1234 ')
  assert.deepEqual(source.calls[0], { method: 'fetchPlanet', args: ['ABCD1234'] })
  assert.equal(result.meta.stale, false)
  assert.equal(result.meta.fetchedAt, new Date(T0).toISOString())
  assert.deepEqual(log.events('online.gateway.fetch.ok')[0].fields, {
    resource: 'planet',
    param: 'ABCD1234',
    ms: 0,
  })
  assert.deepEqual(result.data.planet, {
    code: 'ABCD1234',
    found: true,
    public: true,
    spec: 'SPEC',
    updatedAt: '2026-12-15T04:00:00.000Z',
    galaxyId: 'G1',
    prices: [{ crop: '苹果', price: 12, updatedAt: '2026-12-15T04:00:00.000Z', source: '来源' }],
    shelves: [
      {
        onlineItemId: 5882,
        catalogId: 'xinggu:2',
        title: '粉月季',
        category: '植物',
        subcategory: '花',
        icon: null,
      },
      {
        onlineItemId: 8888,
        catalogId: null,
        title: null,
        category: null,
        subcategory: null,
        icon: null,
      },
    ],
    seeds: [
      {
        onlineItemId: 1003,
        catalogId: 'xinggu:3',
        title: '苹果',
        category: '植物',
        subcategory: '作物',
        icon: null,
      },
    ],
    consign: [
      {
        onlineItemId: 4564,
        count: 2,
        price: 99,
        note: null,
        sold: null,
        flags: ['新'],
        catalogId: 'xinggu:1',
        title: '板栗木陶瓷马桶',
        category: '家具',
        subcategory: '功能家具',
        icon: null,
      },
      {
        onlineItemId: 9999,
        count: 1,
        price: null,
        note: null,
        sold: null,
        flags: [],
        catalogId: null,
        title: null,
        category: null,
        subcategory: null,
        icon: null,
      },
    ],
    consignAt: '2026-12-15T03:00:00.000Z',
    sources: ['来源'],
    source: '来源',
  })
})

test('planet found:false 是成功数据，进入缓存与 meta', async () => {
  const { gateway, source, log } = setup({
    handlers: { fetchPlanet: async (code) => ({ code, found: false }) },
  })
  const result = await gateway.planet('zzzz9999')
  assert.deepEqual(result.data, { planet: { code: 'ZZZZ9999', found: false } })
  assert.deepEqual(result.meta, {
    source: ONLINE_SOURCE_LABEL,
    fetchedAt: new Date(T0).toISOString(),
    stale: false,
  })
  const cached = await gateway.planet('ZZZZ9999')
  assert.equal(source.count('fetchPlanet'), 1)
  assert.deepEqual(cached.data, { planet: { code: 'ZZZZ9999', found: false } })
  assert.equal(cached.meta.stale, false)
  const hit = log.events('online.gateway.cache.hit')[0]
  assert.equal(hit.level, 'info')
  assert.deepEqual(hit.fields, { resource: 'planet', param: 'ZZZZ9999', ageMs: 0 })
})

test('planet 星空码非法时报 invalid 且不访问上游', async () => {
  const { gateway, source } = setup()
  for (const code of ['', '   ', 'ABC', 'ABCD12345', 'ABCD-123', '中文123456', null, undefined, 12345678]) {
    await assert.rejects(
      () => gateway.planet(code),
      (error) => error instanceof OnlineError && error.kind === 'invalid',
    )
  }
  assert.equal(source.count('fetchPlanet'), 0)
})

test('全局最多 4 个并发上游调用（超出排队）', async () => {
  let active = 0
  let peak = 0
  const started = []
  const pending = []
  const handlers = {
    fetchPlanet: (code) =>
      new Promise((resolve) => {
        active += 1
        peak = Math.max(peak, active)
        started.push(code)
        pending.push({
          release: () => {
            active -= 1
            resolve({ code, found: false })
          },
        })
      }),
  }
  const { gateway } = setup({ handlers })
  const codes = ['AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC', 'DDDDDDDD', 'EEEEEEEE', 'FFFFFFFF']
  const promises = codes.map((code) => gateway.planet(code))
  await waitFor(() => started.length === 4)
  await flush(10)
  assert.equal(started.length, 4)
  assert.equal(peak, 4)
  pending.shift().release()
  await waitFor(() => started.length === 5)
  assert.equal(peak, 4)
  pending.shift().release()
  await waitFor(() => started.length === 6)
  while (pending.length > 0) pending.shift().release()
  const results = await Promise.all(promises)
  assert.equal(results.length, 6)
  assert.equal(peak, 4)
  assert.equal(started.length, 6)
})

test('market 的两个上游调用也计入 4 并发限额', async () => {
  let active = 0
  let peak = 0
  const started = []
  const pending = []
  const track = (tag, value) =>
    new Promise((resolve) => {
      active += 1
      peak = Math.max(peak, active)
      started.push(tag)
      pending.push({
        release: () => {
          active -= 1
          resolve(value)
        },
      })
    })
  const handlers = {
    fetchMarket: (crop) => track(`market:${crop}`, { crop, quotes: [] }),
    fetchMarketTops: () => track('tops', { 作物A: [], 作物B: [], 作物C: [] }),
  }
  const { gateway } = setup({ handlers })
  const promises = ['作物A', '作物B', '作物C'].map((crop) => gateway.market(crop))
  await waitFor(() => started.length === 4)
  await flush(10)
  assert.equal(started.length, 4)
  assert.equal(peak, 4)
  while (pending.length > 0) {
    pending.shift().release()
    await flush(10)
  }
  const results = await Promise.all(promises)
  assert.equal(results.length, 3)
  assert.equal(peak, 4)
  assert.equal(started.filter((tag) => tag.startsWith('market:')).length, 3)
  assert.equal(started.filter((tag) => tag === 'tops').length, 3)
})

test('缓存仅保存在网关实例内存，不跨实例共享也不落盘', async () => {
  const source = createFakeSource()
  const log = createLog()
  const catalogStore = createCatalogStore()
  const itemMap = createItemMap()
  const now = () => T0
  const first = createOnlineGateway({ source, catalogStore, itemMap, log: log.log, now })
  const second = createOnlineGateway({ source, catalogStore, itemMap, log: log.log, now })
  await first.overview()
  await first.overview()
  assert.equal(source.count('fetchBoot'), 1)
  await second.overview()
  assert.equal(source.count('fetchBoot'), 2)
  const moduleSource = readFileSync(new URL('../src/host/online-gateway.js', import.meta.url), 'utf8')
  assert.equal(/node:fs|readFile|writeFile/.test(moduleSource), false)
})

test('上游错误统一归并为中文 unavailable，内部异常为 server，且不直接调用 fetch', async () => {
  const originalFetch = globalThis.fetch
  let fetchCalled = false
  globalThis.fetch = async () => {
    fetchCalled = true
    throw new Error('不应直接调用 fetch')
  }
  try {
    for (const kind of ['timeout', 'network', 'upstream', 'malformed']) {
      const raw = `<html>raw-${kind}</html>`
      const { gateway, log } = setup({
        handlers: {
          fetchBoot: async () => {
            throw new OnlineSourceError(raw, { kind })
          },
        },
      })
      await assert.rejects(
        () => gateway.overview(),
        (error) => {
          assert.equal(error instanceof OnlineError, true)
          assert.equal(error.kind, 'unavailable')
          assert.match(error.message, /[\u4e00-\u9fff]/)
          assert.equal(error.message.includes('raw-'), false)
          assert.equal(error.message.includes('<'), false)
          return true
        },
      )
      assert.deepEqual(log.events('online.gateway.fetch.fail')[0].fields, {
        resource: 'overview',
        kind: 'unavailable',
        staleFallback: false,
      })
      assert.equal(log.events('online.gateway.stale').length, 0)
    }

    const { gateway: broken } = setup({
      handlers: {
        fetchBoot: async () => {
          throw new Error('内部崩溃秘密')
        },
      },
    })
    await assert.rejects(
      () => broken.overview(),
      (error) => {
        assert.equal(error instanceof OnlineError, true)
        assert.equal(error.kind, 'server')
        assert.equal(error.message.includes('秘密'), false)
        return true
      },
    )

    const { gateway: withCatalogError } = setup({
      catalogStore: {
        async load() {
          throw new Error('磁盘坏了')
        },
      },
    })
    await assert.rejects(
      () => withCatalogError.shops('xinggu:1'),
      (error) => error instanceof OnlineError && error.kind === 'server',
    )
    assert.equal(fetchCalled, false)
  } finally {
    globalThis.fetch = originalFetch
  }
})
