// Host online API router tests.
//
// The router is constructed with fake gateway / lookup / logger dependencies:
// no HTTP server, no network and no binding state. `handle` only returns
// `{ status, body }`; it never writes to a response object.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { createOnlineRouter } from '../src/host/online-api.js'
import { OnlineError } from '../src/host/online-gateway.js'

const META = {
  source: '星布终端（xbgdtool.com）',
  fetchedAt: '2026-12-15T01:02:03.000Z',
  stale: false,
}

const ITEM = {
  catalogId: 'xinggu:1166',
  title: '板栗木陶瓷马桶',
  category: '家具',
  subcategory: '功能家具',
  isCrop: false,
  onlineItemId: 4564,
  available: true,
}

const MAPPING = {
  generatedAt: '2026-12-15T00:00:00.000Z',
  snapshotAt: '2026-12-15T00:00:00.000Z',
  source: 'test',
  counts: { matched: 3, unmatched: 1, ambiguous: 0 },
}

const OVERVIEW = {
  gameDay: '128',
  crops: ['小麦', '番茄'],
  cropNote: '当期收购作物',
  activePlanets: 1182,
}

const QUOTES = [
  { code: 'ABCD1234', price: 120, updatedAt: '2026-12-15T01:00:00.000Z', source: '玩家' },
  { code: 'EFGH5678', price: null, updatedAt: null, source: null },
]

const MARKET_DATA = { crop: '小麦', quotes: QUOTES, tops: ['ABCD1234'] }
const STORES = [{ code: 'SHOP1234', updatedAt: '2026-12-15T02:00:00.000Z', source: '玩家', shelves: [] }]
const SHOPS_DATA = { item: ITEM, stores: STORES }
const LISTINGS = [
  {
    code: 'CONS1234',
    updatedAt: '2026-12-15T03:00:00.000Z',
    source: '玩家',
    price: 88,
    entries: [],
  },
]
const CONSIGN_DATA = { item: ITEM, listings: LISTINGS }
const BLUEPRINTS_DATA = {
  items: [{ id: 'b1', title: '蓝图一' }],
  page: 2,
  totalPages: 5,
  total: 100,
}
const BLUEPRINT_DATA = { blueprint: { id: 'b1', title: '蓝图一' } }
const PLANET_DATA = { code: 'ABCD1234', found: false }

function createLog() {
  const entries = []
  const record = (level) => (event, fields) => {
    entries.push({ level, event, fields: fields ?? {} })
  }
  return {
    entries,
    events: (name) => entries.filter((entry) => entry.event === name),
    log: { info: record('info'), warn: record('warn'), error: record('error') },
  }
}

function createFakeGateway(overrides = {}) {
  const calls = []
  const names = ['overview', 'market', 'shops', 'shopList', 'consign', 'blueprints', 'blueprint', 'planet']
  const gateway = Object.fromEntries(
    names.map((name) => [
      name,
      async (...args) => {
        calls.push({ name, args })
        const impl = overrides[name]
        if (!impl) throw new Error(`unexpected gateway.${name}`)
        return impl(...args)
      },
    ]),
  )
  return { gateway, calls }
}

function createFakeLookup({ search, mappingMeta } = {}) {
  const calls = { search: [], mappingMeta: 0 }
  const lookup = {
    async search(q, category, limit) {
      calls.search.push({ q, category, limit })
      if (!search) throw new Error('unexpected lookup.search')
      return search(q, category, limit)
    },
    mappingMeta() {
      calls.mappingMeta += 1
      if (!mappingMeta) throw new Error('unexpected lookup.mappingMeta')
      return mappingMeta()
    },
  }
  return { lookup, calls }
}

function urlFor(query = '') {
  return new URL(`http://127.0.0.1/api/online/test${query ? `?${query}` : ''}`)
}

function setup({ gatewayOverrides = {}, search, mappingMeta } = {}) {
  const logger = createLog()
  const { gateway, calls: gatewayCalls } = createFakeGateway(gatewayOverrides)
  const { lookup, calls: lookupCalls } = createFakeLookup({ search, mappingMeta })
  const router = createOnlineRouter({ gateway, lookup, log: logger.log })
  return { router, logger, gateway, gatewayCalls, lookup, lookupCalls }
}

function call(router, route, query = '', method = 'GET') {
  return router({ method, route, url: urlFor(query) })
}

test('overview returns envelope with meta and only refresh=1 enables refresh', async () => {
  const env = setup({ gatewayOverrides: { overview: () => ({ data: OVERVIEW, meta: META }) } })
  const res = await call(env.router, 'overview', 'refresh=1&ignored=1')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, overview: OVERVIEW, meta: META })
  assert.deepEqual(env.gatewayCalls, [{ name: 'overview', args: [{ refresh: true }] }])
  assert.equal(env.lookupCalls.search.length, 0)

  for (const query of ['refresh=0', 'refresh=true', 'refresh=2', 'refresh=1x', 'refresh=', 'x=1']) {
    const fresh = setup({ gatewayOverrides: { overview: () => ({ data: OVERVIEW, meta: META }) } })
    const other = await call(fresh.router, 'overview', query)
    assert.equal(other.status, 200)
    assert.deepEqual(fresh.gatewayCalls, [{ name: 'overview', args: [{}] }])
  }
})

test('items searches the offline lookup, includes mapping and never touches the gateway', async () => {
  const results = [ITEM, { ...ITEM, catalogId: 'xinggu:2', title: '另一件' }]
  const env = setup({
    search: () => ({ total: 2, items: results }),
    mappingMeta: () => MAPPING,
  })
  const res = await call(
    env.router,
    'items',
    'q=%20%E8%8B%B9%E6%9E%9C%20&category=%20%E6%B0%B4%E6%9E%9C%20&limit=5&refresh=1',
  )
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, total: 2, items: results, mapping: MAPPING })
  assert.equal(Object.hasOwn(res.body, 'meta'), false)
  assert.deepEqual(env.lookupCalls.search, [{ q: '苹果', category: '水果', limit: 5 }])
  assert.equal(env.lookupCalls.mappingMeta, 1)
  assert.equal(env.gatewayCalls.length, 0)
})

test('items defaults limit to 20 and category to undefined', async () => {
  const env = setup({
    search: () => ({ total: 0, items: [] }),
    mappingMeta: () => MAPPING,
  })
  const res = await call(env.router, 'items', 'q=%E8%8B%B9%E6%9E%9C')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, total: 0, items: [], mapping: MAPPING })
  assert.deepEqual(env.lookupCalls.search, [{ q: '苹果', category: undefined, limit: 20 }])
  assert.equal(env.gatewayCalls.length, 0)
})

test('items accepts limit boundaries 1 and 50', async () => {
  const env = setup({
    search: () => ({ total: 0, items: [] }),
    mappingMeta: () => MAPPING,
  })
  for (const value of ['1', '50']) {
    const res = await call(env.router, 'items', `q=x&limit=${value}`)
    assert.equal(res.status, 200)
  }
  assert.deepEqual(
    env.lookupCalls.search.map((entry) => entry.limit),
    [1, 50],
  )
  assert.equal(env.gatewayCalls.length, 0)
})

test('items rejects missing/blank q with 400 invalid and logs only the field', async () => {
  const env = setup({
    search: () => {
      throw new Error('search must not run')
    },
    mappingMeta: () => MAPPING,
  })
  for (const query of ['', 'q=', 'q=%20%20']) {
    const res = await call(env.router, 'items', query)
    assert.equal(res.status, 400)
    assert.deepEqual(res.body, {
      ok: false,
      error: { kind: 'invalid', message: '缺少搜索关键词' },
    })
  }
  assert.equal(env.lookupCalls.search.length, 0)
  assert.equal(env.gatewayCalls.length, 0)
  const invalid = env.logger.events('online.api.invalid')
  assert.equal(invalid.length, 3)
  assert.equal(invalid[0].level, 'warn')
  assert.deepEqual(invalid[0].fields, { route: 'items', field: 'q' })
  const requests = env.logger.events('online.api.request')
  assert.equal(requests.length, 3)
  assert.equal(requests[0].level, 'info')
  assert.equal(requests[0].fields.route, 'items')
  assert.equal(requests[0].fields.status, 400)
  assert.equal(requests[0].fields.kind, 'invalid')
  assert.equal(typeof requests[0].fields.ms, 'number')
  assert.doesNotMatch(JSON.stringify(env.logger.entries), /%E8|苹果|q=/)
})

test('items rejects bad limits with 400 invalid', async () => {
  const env = setup({
    search: () => {
      throw new Error('search must not run')
    },
    mappingMeta: () => MAPPING,
  })
  for (const value of ['0', '51', '1.5', 'abc', '', '-1', '%205']) {
    const res = await call(env.router, 'items', `q=x&limit=${value}`)
    assert.equal(res.status, 400)
    assert.equal(res.body.ok, false)
    assert.equal(res.body.error.kind, 'invalid')
  }
  assert.equal(env.lookupCalls.search.length, 0)
  const invalid = env.logger.events('online.api.invalid')
  assert.equal(invalid.length, 7)
  assert.ok(invalid.every((entry) => entry.fields.route === 'items' && entry.fields.field === 'limit'))
})

test('market returns quotes/tops/meta and forwards trimmed crop and refresh', async () => {
  const env = setup({ gatewayOverrides: { market: () => ({ data: MARKET_DATA, meta: META }) } })
  const res = await call(env.router, 'market', 'crop=%20%E5%B0%8F%E9%BA%A6%20&refresh=1&x=1')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, {
    ok: true,
    crop: '小麦',
    quotes: QUOTES,
    tops: ['ABCD1234'],
    meta: META,
  })
  assert.deepEqual(env.gatewayCalls, [{ name: 'market', args: ['小麦', { refresh: true }] }])
})

test('market rejects missing crop and does not call the gateway', async () => {
  const env = setup()
  for (const query of ['', 'crop=', 'crop=%20%20']) {
    const res = await call(env.router, 'market', query)
    assert.equal(res.status, 400)
    assert.deepEqual(res.body, { ok: false, error: { kind: 'invalid', message: '缺少作物名称' } })
  }
  assert.equal(env.gatewayCalls.length, 0)
  assert.ok(
    env.logger
      .events('online.api.invalid')
      .every((entry) => entry.fields.route === 'market' && entry.fields.field === 'crop'),
  )
})

test('shops returns item/stores/meta, supports list mode and validates item/page', async () => {
  const env = setup({ gatewayOverrides: { shops: () => ({ data: SHOPS_DATA, meta: META }) } })
  const res = await call(env.router, 'shops', 'item=%20xinggu%3A1166%20&refresh=0')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, item: ITEM, stores: STORES, meta: META })
  assert.deepEqual(env.gatewayCalls, [{ name: 'shops', args: ['xinggu:1166', {}] }])

  const listEnv = setup({
    gatewayOverrides: {
      shopList: () => ({ data: { stores: STORES, page: 2, hasMore: true }, meta: META }),
    },
  })
  const list = await call(listEnv.router, 'shops', 'page=2')
  assert.equal(list.status, 200)
  assert.deepEqual(list.body, {
    ok: true,
    item: null,
    stores: STORES,
    page: 2,
    hasMore: true,
    meta: META,
  })
  assert.deepEqual(listEnv.gatewayCalls, [{ name: 'shopList', args: [{ page: 2 }] }])

  const defaultList = setup({
    gatewayOverrides: {
      shopList: () => ({ data: { stores: STORES, page: 1, hasMore: false }, meta: META }),
    },
  })
  const listDefault = await call(defaultList.router, 'shops', '')
  assert.equal(listDefault.status, 200)
  assert.deepEqual(defaultList.gatewayCalls, [{ name: 'shopList', args: [{ page: 1 }] }])

  const bad = setup()
  for (const query of ['item=', 'item=%20%20']) {
    const rejected = await call(bad.router, 'shops', query)
    assert.equal(rejected.status, 400)
    assert.deepEqual(rejected.body, { ok: false, error: { kind: 'invalid', message: '缺少物品编号' } })
  }
  assert.equal(bad.gatewayCalls.length, 0)
  assert.ok(
    bad.logger
      .events('online.api.invalid')
      .every((entry) => entry.fields.route === 'shops' && entry.fields.field === 'item'),
  )

  const badPage = setup()
  for (const query of ['page=0', 'page=-1', 'page=abc', 'page=1.5', 'page=']) {
    const rejected = await call(badPage.router, 'shops', query)
    assert.equal(rejected.status, 400)
    assert.equal(rejected.body.ok, false)
    assert.equal(rejected.body.error.kind, 'invalid')
  }
  assert.equal(badPage.gatewayCalls.length, 0)
  assert.ok(
    badPage.logger
      .events('online.api.invalid')
      .every((entry) => entry.fields.route === 'shops' && entry.fields.field === 'page'),
  )
})

test('consign returns item/listings/meta, validates item and only accepts sort=new', async () => {
  const env = setup({ gatewayOverrides: { consign: () => ({ data: CONSIGN_DATA, meta: META }) } })
  const res = await call(env.router, 'consign', 'item=xinggu:1166&sort=new&refresh=1')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, item: ITEM, listings: LISTINGS, meta: META })
  assert.deepEqual(env.gatewayCalls, [{ name: 'consign', args: ['xinggu:1166', { refresh: true }] }])

  const defaultSort = setup({
    gatewayOverrides: { consign: () => ({ data: CONSIGN_DATA, meta: META }) },
  })
  const def = await call(defaultSort.router, 'consign', 'item=xinggu:1166')
  assert.equal(def.status, 200)
  assert.deepEqual(defaultSort.gatewayCalls, [{ name: 'consign', args: ['xinggu:1166', {}] }])

  const badSort = setup()
  for (const value of ['old', '', 'NEW', '%20new']) {
    const rejected = await call(badSort.router, 'consign', `item=x&sort=${value}`)
    assert.equal(rejected.status, 400)
    assert.equal(rejected.body.ok, false)
    assert.equal(rejected.body.error.kind, 'invalid')
  }
  assert.equal(badSort.gatewayCalls.length, 0)
  assert.ok(
    badSort.logger
      .events('online.api.invalid')
      .every((entry) => entry.fields.route === 'consign' && entry.fields.field === 'sort'),
  )

  const badItem = setup()
  for (const query of ['', 'item=', 'item=%20%20']) {
    const rejected = await call(badItem.router, 'consign', query)
    assert.equal(rejected.status, 400)
    assert.deepEqual(rejected.body, { ok: false, error: { kind: 'invalid', message: '缺少物品编号' } })
  }
  assert.equal(badItem.gatewayCalls.length, 0)
})

test('blueprints validates q/page and forwards query/page/refresh', async () => {
  const env = setup({
    gatewayOverrides: { blueprints: () => ({ data: BLUEPRINTS_DATA, meta: META }) },
  })
  const res = await call(
    env.router,
    'blueprints',
    'q=%20%E8%93%9D%E5%9B%BE%20&page=2&refresh=1',
  )
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, {
    ok: true,
    items: BLUEPRINTS_DATA.items,
    page: 2,
    totalPages: 5,
    total: 100,
    meta: META,
  })
  assert.deepEqual(env.gatewayCalls, [
    { name: 'blueprints', args: [{ query: '蓝图', page: 2, refresh: true }] },
  ])

  const defaults = setup({
    gatewayOverrides: {
      blueprints: (options) => ({
        data: { ...BLUEPRINTS_DATA, page: options.page },
        meta: META,
      }),
    },
  })
  const def = await call(defaults.router, 'blueprints')
  assert.equal(def.status, 200)
  assert.equal(def.body.page, 1)
  assert.deepEqual(defaults.gatewayCalls, [
    { name: 'blueprints', args: [{ query: '', page: 1 }] },
  ])

  const badPage = setup({
    gatewayOverrides: {
      blueprints: (options) => ({
        data: { ...BLUEPRINTS_DATA, page: options.page },
        meta: META,
      }),
    },
  })
  for (const value of ['0', '-1', '1.5', 'abc', '', '%202', '01']) {
    const rejected = await call(badPage.router, 'blueprints', `page=${value}`)
    if (value === '01') {
      // Leading zeros are still a positive integer; accepted as page 1.
      assert.equal(rejected.status, 200)
      continue
    }
    assert.equal(rejected.status, 400)
    assert.equal(rejected.body.error.kind, 'invalid')
  }
  assert.ok(
    badPage.logger.events('online.api.invalid').every((entry) => entry.fields.field === 'page'),
  )
})

test('blueprint validates id and forwards it', async () => {
  const env = setup({
    gatewayOverrides: { blueprint: () => ({ data: BLUEPRINT_DATA, meta: META }) },
  })
  const res = await call(env.router, 'blueprint', 'id=%20b1%20&refresh=1')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, blueprint: BLUEPRINT_DATA.blueprint, meta: META })
  assert.deepEqual(env.gatewayCalls, [{ name: 'blueprint', args: ['b1', { refresh: true }] }])

  const bad = setup()
  for (const query of ['', 'id=', 'id=%20%20']) {
    const rejected = await call(bad.router, 'blueprint', query)
    assert.equal(rejected.status, 400)
    assert.deepEqual(rejected.body, { ok: false, error: { kind: 'invalid', message: '缺少蓝图编号' } })
  }
  assert.equal(bad.gatewayCalls.length, 0)
  assert.ok(
    bad.logger
      .events('online.api.invalid')
      .every((entry) => entry.fields.route === 'blueprint' && entry.fields.field === 'id'),
  )
})

test('planet normalizes the code, returns 200 for found:false and rejects bad codes', async () => {
  const env = setup({
    gatewayOverrides: { planet: () => ({ data: { planet: PLANET_DATA }, meta: META }) },
  })
  const res = await call(env.router, 'planet', 'code=%20abcd1234%20&refresh=1')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { ok: true, planet: PLANET_DATA, meta: META })
  assert.deepEqual(env.gatewayCalls, [{ name: 'planet', args: ['ABCD1234', { refresh: true }] }])

  const bad = setup()
  for (const query of ['', 'code=', 'code=ABC1234', 'code=ABCD12345', 'code=ABCD-123', 'code=ABCD123!', 'code=ABCD%20123']) {
    const rejected = await call(bad.router, 'planet', query)
    assert.equal(rejected.status, 400)
    assert.deepEqual(rejected.body, {
      ok: false,
      error: { kind: 'invalid', message: '星空码应为 8 位字母或数字' },
    })
  }
  assert.equal(bad.gatewayCalls.length, 0)
  assert.ok(
    bad.logger
      .events('online.api.invalid')
      .every((entry) => entry.fields.route === 'planet' && entry.fields.field === 'code'),
  )
  assert.doesNotMatch(JSON.stringify(bad.logger.entries), /abcd1234|ABCD1234|ABCD-123/)
})

test('unknown route returns 404 not-found with the documented message', async () => {
  const env = setup()
  const res = await call(env.router, 'nope', 'q=secret')
  assert.equal(res.status, 404)
  assert.deepEqual(res.body, {
    ok: false,
    error: { kind: 'not-found', message: '未知接口 online/nope' },
  })
  assert.equal(env.gatewayCalls.length, 0)
  assert.equal(env.lookupCalls.search.length, 0)
  assert.equal(env.logger.events('online.api.invalid').length, 0)
  const request = env.logger.events('online.api.request')[0]
  assert.equal(request.fields.route, 'nope')
  assert.equal(request.fields.status, 404)
  assert.equal(request.fields.kind, 'not-found')
  assert.doesNotMatch(JSON.stringify(env.logger.entries), /secret/)
})

test('non-GET methods return 405 invalid and never read data', async () => {
  const env = setup()
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']) {
    const res = await call(env.router, 'overview', '', method)
    assert.equal(res.status, 405)
    assert.deepEqual(res.body, {
      ok: false,
      error: { kind: 'invalid', message: '联机接口仅支持 GET' },
    })
  }
  assert.equal(env.gatewayCalls.length, 0)
  assert.equal(env.lookupCalls.search.length, 0)
  assert.equal(env.logger.events('online.api.invalid').length, 0)
  const requests = env.logger.events('online.api.request')
  assert.equal(requests.length, 5)
  assert.ok(
    requests.every(
      (entry) =>
        entry.level === 'info' &&
        entry.fields.route === 'overview' &&
        entry.fields.status === 405 &&
        entry.fields.kind === 'invalid' &&
        typeof entry.fields.ms === 'number',
    ),
  )
})

test('OnlineError kinds map to the documented HTTP statuses', async () => {
  const cases = [
    ['invalid', 400],
    ['not-mapped', 404],
    ['not-found', 404],
    ['unavailable', 503],
    ['server', 500],
  ]
  for (const [kind, status] of cases) {
    const env = setup({
      gatewayOverrides: {
        market: () => {
          throw new OnlineError(kind, `msg-${kind}`)
        },
      },
    })
    const res = await call(env.router, 'market', 'crop=%E5%B0%8F%E9%BA%A6')
    assert.equal(res.status, status)
    assert.deepEqual(res.body, {
      ok: false,
      error: { kind, message: `msg-${kind}` },
    })
    const request = env.logger.events('online.api.request')[0]
    assert.equal(request.fields.route, 'market')
    assert.equal(request.fields.status, status)
    assert.equal(request.fields.kind, kind)
    assert.equal(env.logger.events('online.api.unexpected').length, 0)
  }
})

test('not-mapped item and unknown blueprint surface 404 OnlineError envelopes', async () => {
  const shops = setup({
    gatewayOverrides: {
      shops: () => {
        throw new OnlineError('not-mapped', '该物品暂无联机编号')
      },
    },
  })
  const shopsRes = await call(shops.router, 'shops', 'item=xinggu:1')
  assert.equal(shopsRes.status, 404)
  assert.deepEqual(shopsRes.body, {
    ok: false,
    error: { kind: 'not-mapped', message: '该物品暂无联机编号' },
  })

  const blueprint = setup({
    gatewayOverrides: {
      blueprint: () => {
        throw new OnlineError('not-found', '未找到该蓝图')
      },
    },
  })
  const blueprintRes = await call(blueprint.router, 'blueprint', 'id=missing')
  assert.equal(blueprintRes.status, 404)
  assert.deepEqual(blueprintRes.body, {
    ok: false,
    error: { kind: 'not-found', message: '未找到该蓝图' },
  })
})

test('unexpected exceptions log an error and return a generic 500', async () => {
  const env = setup({
    gatewayOverrides: {
      market: () => {
        throw new Error('boom secret 小麦')
      },
    },
  })
  const res = await call(env.router, 'market', 'crop=%E5%B0%8F%E9%BA%A6')
  assert.equal(res.status, 500)
  assert.deepEqual(res.body, {
    ok: false,
    error: { kind: 'server', message: '插件内部错误' },
  })
  const unexpected = env.logger.events('online.api.unexpected')
  assert.equal(unexpected.length, 1)
  assert.equal(unexpected[0].level, 'error')
  assert.deepEqual(unexpected[0].fields, { route: 'market' })
  const request = env.logger.events('online.api.request')[0]
  assert.equal(request.fields.route, 'market')
  assert.equal(request.fields.status, 500)
  assert.equal(request.fields.kind, 'server')
  assert.doesNotMatch(JSON.stringify(env.logger.entries), /boom|secret|小麦|crop=/)
})

test('request logs stay select: no queries, item names or planet codes', async () => {
  const env = setup({
    gatewayOverrides: {
      overview: () => ({ data: OVERVIEW, meta: META }),
      planet: () => ({ data: { planet: { code: 'WXYZ9876', found: true } }, meta: META }),
    },
    search: () => ({ total: 1, items: [ITEM] }),
    mappingMeta: () => MAPPING,
  })
  await call(env.router, 'items', 'q=%E7%A7%98%E5%AF%86%E7%89%A9%E5%93%81&limit=5')
  await call(env.router, 'overview', 'refresh=1')
  await call(env.router, 'planet', 'code=wxyz9876')
  const requests = env.logger.events('online.api.request')
  assert.equal(requests.length, 3)
  assert.equal(requests[0].level, 'info')
  assert.equal(requests[0].fields.route, 'items')
  assert.equal(requests[0].fields.status, 200)
  assert.deepEqual(Object.keys(requests[0].fields).sort(), ['ms', 'route', 'status'])
  assert.equal(Object.hasOwn(requests[0].fields, 'kind'), false)
  assert.equal(requests[1].fields.route, 'overview')
  assert.equal(requests[2].fields.route, 'planet')
  assert.doesNotMatch(
    JSON.stringify(env.logger.entries),
    /秘密物品|refresh=1|WXYZ9876|wxyz9876|%E7%A7%98/,
  )
})

test('router source is offline and independent of binding/login state', async () => {
  const source = await readFile(new URL('../src/host/online-api.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /from ['"][^'"]*(binding|passport|miyoushe|cookie|store)['"]/)
  assert.doesNotMatch(source, /\bfetch\s*\(/)
  assert.doesNotMatch(source, /node:http/)
})
