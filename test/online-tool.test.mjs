// Agent online tool tests.
//
// Fake gateway / lookup / logger only: no network, no HTTP server, no binding
// state and no written files. The tool reads through the gateway and renders
// human-readable Chinese text.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { OnlineError } from '../src/host/online-gateway.js'
import { createOnlineTools, registerOnlineTools } from '../src/host/online-tool.js'

const META = {
  source: '星布终端（xbgdtool.com）',
  fetchedAt: '2026-12-15T01:02:03.000Z',
  stale: false,
}

const STALE_META = {
  source: '星布终端（xbgdtool.com）',
  fetchedAt: '2026-12-15T00:00:00.000Z',
  stale: true,
}

const FOOTER =
  '数据来自星布终端（xbgdtool.com），玩家社区整理，非官方；星空码可能已被主人关闭。'

const ITEM = {
  catalogId: 'xinggu:50201',
  title: '粉月季',
  category: '植物',
  subcategory: '作物',
  isCrop: true,
  onlineItemId: 5882,
  available: true,
}

const NON_CROP = {
  catalogId: 'xinggu:1166',
  title: '板栗木陶瓷马桶',
  category: '家具',
  subcategory: '功能家具',
  isCrop: false,
  onlineItemId: 4564,
  available: true,
}

const STORES = [
  {
    code: 'SHOP1234',
    updatedAt: '2026-12-15T02:00:00.000Z',
    source: '玩家A',
    shelves: [
      { onlineItemId: 5882, catalogId: 'xinggu:50201', title: '粉月季', category: '植物' },
      { onlineItemId: 9999, catalogId: null, title: null, category: null },
    ],
  },
  {
    code: 'SHOP5678',
    updatedAt: null,
    source: null,
    shelves: [],
  },
]

const LISTINGS = [
  {
    code: 'CONS1234',
    updatedAt: '2026-12-15T03:00:00.000Z',
    source: '玩家B',
    price: 88,
    entries: [
      { onlineItemId: 5882, catalogId: 'xinggu:50201', title: '粉月季', price: 88, flags: [] },
      { onlineItemId: 7777, catalogId: null, title: null, price: 120, flags: ['议价'] },
    ],
  },
]

const QUOTES = [
  { code: 'MKT12345', price: 130, updatedAt: '2026-12-15T04:00:00.000Z', source: '玩家C' },
  { code: 'MKT67890', price: null, updatedAt: null, source: null },
]

const MAPPING = {
  generatedAt: null,
  snapshotAt: null,
  source: null,
  counts: { matched: 0, unmatched: 0, ambiguous: 0 },
}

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
  const names = ['overview', 'market', 'shops', 'consign', 'blueprints', 'blueprint', 'planet']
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

function createFakeLookup({ resolveResult, resolveImpl } = {}) {
  const calls = { resolve: [], search: [] }
  const lookup = {
    async resolve(name, category) {
      calls.resolve.push({ name, category })
      if (resolveImpl) return resolveImpl(name, category)
      if (resolveResult) return resolveResult
      return { status: 'not-found' }
    },
    async search(...args) {
      calls.search.push(args)
      throw new Error('unexpected lookup.search')
    },
    mappingMeta() {
      return MAPPING
    },
  }
  return { lookup, calls }
}

function setup({ resolveResult, resolveImpl, gatewayOverrides = {} } = {}) {
  const log = createLog()
  const { gateway, calls: gatewayCalls } = createFakeGateway(gatewayOverrides)
  const { lookup, calls: lookupCalls } = createFakeLookup({ resolveResult, resolveImpl })
  const [tool] = createOnlineTools({ gateway, lookup, log: log.log })
  return { tool, log, gateway, gatewayCalls, lookup, lookupCalls }
}

function sectionText(text, start, end) {
  const startIndex = text.indexOf(start)
  assert.notEqual(startIndex, -1, `missing section ${start}`)
  if (!end) return text.slice(startIndex)
  const endIndex = text.indexOf(end, startIndex + start.length)
  assert.notEqual(endIndex, -1, `missing section ${end}`)
  return text.slice(startIndex, endIndex)
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function assertNoLeak(log, patterns) {
  const serialized = JSON.stringify(log.entries)
  for (const pattern of patterns) {
    assert.doesNotMatch(serialized, pattern)
  }
}

test('tool definition matches the documented schema and render contract', () => {
  const env = setup()
  assert.equal(Array.isArray(createOnlineTools({ gateway: env.gateway, lookup: env.lookup, log: env.log.log })), true)
  const tools = createOnlineTools({ gateway: env.gateway, lookup: env.lookup, log: env.log.log })
  assert.equal(tools.length, 1)
  const [tool] = tools
  assert.equal(tool.name, 'planet_online_codes')
  assert.equal(typeof tool.description, 'string')
  assert.match(tool.description, /星空码/)
  assert.match(tool.description, /联机/)
  assert.deepEqual(tool.parameters, {
    type: 'object',
    properties: {
      name: { type: 'string', description: '图鉴物品名称（必填）' },
      category: { type: 'string', description: '可选图鉴分类，用于同名收窄' },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 50,
        default: 20,
        description: '每个板块最多显示的条数',
      },
    },
    required: ['name'],
    additionalProperties: false,
  })
  assert.equal(Object.hasOwn(tool.parameters.properties, 'refresh'), false)
  assert.deepEqual(tool.output.schema, { type: 'string' })
  assert.deepEqual(tool.output.render({}, 'text'), [{ type: 'text', text: 'text' }])
  assert.deepEqual(tool.output.render({}, 42), [{ type: 'text', text: '42' }])
  assert.equal(typeof tool.execute, 'function')
})

test('invalid arguments return short usage without calling lookup or gateway', async () => {
  const env = setup({ resolveResult: { status: 'not-found' } })
  const badArgs = [
    undefined,
    null,
    {},
    { name: '' },
    { name: '   ' },
    { name: 42 },
    { name: '粉月季', limit: 0 },
    { name: '粉月季', limit: 51 },
    { name: '粉月季', limit: 1.5 },
    { name: '粉月季', limit: '5' },
    { name: '粉月季', limit: null },
    { name: '粉月季', limit: Number.NaN },
  ]
  for (const args of badArgs) {
    const text = await env.tool.execute(args)
    assert.equal(typeof text, 'string')
    assert.match(text, /planet_online_codes/)
    assert.match(text, /name/)
    assert.match(text, /limit/)
  }
  assert.equal(env.lookupCalls.resolve.length, 0)
  assert.equal(env.gatewayCalls.length, 0)
  assert.equal(env.log.events('online.tool.query').length, 0)
})

test('unique non-crop item queries shops and consign only and renders all details', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: NON_CROP },
    gatewayOverrides: {
      shops: () => ({ data: { item: NON_CROP, stores: STORES }, meta: META }),
      consign: () => ({ data: { item: NON_CROP, listings: LISTINGS }, meta: META }),
    },
  })
  const text = await env.tool.execute({ name: '板栗木陶瓷马桶' })
  assert.equal(typeof text, 'string')
  assert.deepEqual(env.gatewayCalls.map((call) => call.name).sort(), ['consign', 'shops'])
  assert.deepEqual(env.gatewayCalls.find((call) => call.name === 'shops').args, ['xinggu:1166'])
  assert.deepEqual(env.gatewayCalls.find((call) => call.name === 'consign').args, ['xinggu:1166'])
  assert.deepEqual(env.lookupCalls.resolve, [{ name: '板栗木陶瓷马桶', category: undefined }])
  assert.equal(env.lookupCalls.search.length, 0)

  assert.match(text, /板栗木陶瓷马桶/)
  assert.match(text, /xinggu:1166/)
  assert.match(text, /4564/)
  assert.match(text, /【格连商店】/)
  assert.match(text, /【寄售】/)
  assert.doesNotMatch(text, /【星海菜市】/)
  assert.match(text, /2026-12-15T01:02:03\.000Z/)
  assert.doesNotMatch(text, /已过期/)

  const shopsSection = sectionText(text, '【格连商店】', '【寄售】')
  const consignSection = sectionText(text, '【寄售】')
  assert.match(shopsSection, /SHOP1234/)
  assert.match(shopsSection, /玩家A/)
  assert.match(shopsSection, /2026-12-15T02:00:00\.000Z/)
  assert.match(shopsSection, /粉月季/)
  assert.match(shopsSection, /9999/)
  assert.match(shopsSection, /SHOP5678/)
  assert.match(shopsSection, /未提供|未标注/)
  assert.match(shopsSection, /共 2 条/)
  assert.doesNotMatch(shopsSection, /仅显示/)
  assert.doesNotMatch(shopsSection, /价格/)

  assert.match(consignSection, /CONS1234/)
  assert.match(consignSection, /88/)
  assert.match(consignSection, /同店其它寄售/)
  assert.match(consignSection, /120/)
  assert.match(consignSection, /议价/)
  assert.match(consignSection, /共 1 条/)

  assert.doesNotMatch(text, /null|undefined|NaN/)
  assert.ok(text.endsWith(FOOTER))

  const queries = env.log.events('online.tool.query')
  assert.equal(queries.length, 1)
  assert.equal(queries[0].level, 'info')
  assert.deepEqual(queries[0].fields, {
    status: 'ok',
    catalogId: 'xinggu:1166',
    category: null,
    limit: 20,
    sections: { shops: 'ok', consign: 'ok' },
    stale: false,
    truncated: false,
  })
  assertNoLeak(env.log, [/板栗木陶瓷马桶/, /SHOP1234/, /SHOP5678/, /CONS1234/, /MKT12345/])
})

test('crop item queries shops, consign and market concurrently', async () => {
  const shopsDeferred = deferred()
  const consignDeferred = deferred()
  const marketDeferred = deferred()
  const env = setup({
    resolveResult: { status: 'unique', item: ITEM },
    gatewayOverrides: {
      shops: () => shopsDeferred.promise,
      consign: () => consignDeferred.promise,
      market: () => marketDeferred.promise,
    },
  })
  const pending = env.tool.execute({ name: ' 粉月季 ', category: ' 植物 ' })
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(env.gatewayCalls.map((call) => call.name).sort(), ['consign', 'market', 'shops'])
  assert.deepEqual(env.gatewayCalls.find((call) => call.name === 'market').args, ['粉月季'])
  assert.deepEqual(env.gatewayCalls.find((call) => call.name === 'shops').args, ['xinggu:50201'])
  assert.deepEqual(env.gatewayCalls.find((call) => call.name === 'consign').args, ['xinggu:50201'])
  assert.deepEqual(env.lookupCalls.resolve, [{ name: '粉月季', category: '植物' }])
  for (const call of env.gatewayCalls) assert.equal(call.args.length, 1)

  shopsDeferred.resolve({ data: { item: ITEM, stores: STORES }, meta: META })
  consignDeferred.resolve({ data: { item: ITEM, listings: LISTINGS }, meta: META })
  marketDeferred.resolve({
    data: { crop: '粉月季', quotes: QUOTES, tops: ['TOPCODE1'] },
    meta: META,
  })
  const text = await pending

  assert.match(text, /粉月季/)
  assert.match(text, /xinggu:50201/)
  assert.match(text, /5882/)
  assert.match(text, /【星海菜市】/)
  assert.match(text, /TOPCODE1/)
  const marketSection = sectionText(text, '【星海菜市】')
  assert.match(marketSection, /MKT12345/)
  assert.match(marketSection, /130/)
  assert.match(marketSection, /玩家C/)
  assert.match(marketSection, /2026-12-15T04:00:00\.000Z/)
  assert.match(marketSection, /MKT67890/)
  const missingPriceLine = marketSection
    .split('\n')
    .find((line) => line.includes('MKT67890'))
  assert.ok(missingPriceLine)
  assert.doesNotMatch(missingPriceLine, /价格/)
  assert.match(marketSection, /共 2 条/)
  assert.doesNotMatch(text, /null|undefined|NaN|价格：0/)
  assert.ok(text.endsWith(FOOTER))

  const query = env.log.events('online.tool.query')[0]
  assert.deepEqual(query.fields, {
    status: 'ok',
    catalogId: 'xinggu:50201',
    category: '植物',
    limit: 20,
    sections: { shops: 'ok', consign: 'ok', market: 'ok' },
    stale: false,
    truncated: false,
  })
  assertNoLeak(env.log, [/粉月季/, /SHOP1234/, /CONS1234/, /MKT12345/, /TOPCODE1/])
})

test('ambiguous resolve lists candidates by category and never calls the gateway', async () => {
  const env = setup({
    resolveResult: {
      status: 'ambiguous',
      candidates: [
        { ...ITEM, catalogId: 'xinggu:1', title: '粉月季' },
        { ...ITEM, catalogId: 'xinggu:2', title: '粉月季', category: '家具', subcategory: '装饰', isCrop: false },
      ],
    },
  })
  const text = await env.tool.execute({ name: '月季' })
  assert.equal(env.gatewayCalls.length, 0)
  assert.equal(env.lookupCalls.resolve.length, 1)
  assert.match(text, /候选/)
  assert.match(text, /植物/)
  assert.match(text, /家具/)
  assert.match(text, /category/)
  assert.match(text, /分类/)
  assert.match(text, /xinggu:1/)
  assert.match(text, /xinggu:2/)
  assert.ok(text.endsWith(FOOTER))

  const queries = env.log.events('online.tool.query')
  assert.equal(queries.length, 1)
  assert.equal(queries[0].level, 'info')
  assert.deepEqual(queries[0].fields, {
    status: 'ambiguous',
    category: null,
    limit: 20,
    sections: {},
    stale: false,
    truncated: false,
  })
  assert.equal(Object.hasOwn(queries[0].fields, 'catalogId'), false)
  assertNoLeak(env.log, [/月季/])
})

test('not-found resolve explains the catalog miss without calling the gateway', async () => {
  const env = setup({ resolveResult: { status: 'not-found' } })
  const text = await env.tool.execute({ name: '不存在的物品' })
  assert.equal(env.gatewayCalls.length, 0)
  assert.match(text, /图鉴中没有/)
  assert.match(text, /不存在的物品/)
  assert.ok(text.endsWith(FOOTER))
  const query = env.log.events('online.tool.query')[0]
  assert.equal(query.level, 'info')
  assert.deepEqual(query.fields, {
    status: 'not-found',
    category: null,
    limit: 20,
    sections: {},
    stale: false,
    truncated: false,
  })
  assert.equal(Object.hasOwn(query.fields, 'catalogId'), false)
  assertNoLeak(env.log, [/不存在的物品/])
})

test('not-mapped and unavailable-unique items explain missing online data', async () => {
  const unavailable = { ...NON_CROP, onlineItemId: null, available: false }
  for (const resolveResult of [
    { status: 'not-mapped', item: unavailable },
    { status: 'unique', item: unavailable },
  ]) {
    const env = setup({
      resolveResult,
      gatewayOverrides: {
        shops: () => {
          throw new Error('gateway must not be called')
        },
      },
    })
    const text = await env.tool.execute({ name: '板栗木陶瓷马桶' })
    assert.equal(env.gatewayCalls.length, 0)
    assert.match(text, /暂无联机编号|暂无联机数据/)
    assert.match(text, /板栗木陶瓷马桶/)
    assert.ok(text.endsWith(FOOTER))
    const query = env.log.events('online.tool.query')[0]
    assert.equal(query.level, 'info')
    assert.deepEqual(query.fields, {
      status: 'not-mapped',
      catalogId: 'xinggu:1166',
      category: null,
      limit: 20,
      sections: {},
      stale: false,
      truncated: false,
    })
    assertNoLeak(env.log, [/板栗木陶瓷马桶/])
  }
})

test('empty section results say 未找到 instead of failing', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: NON_CROP },
    gatewayOverrides: {
      shops: () => ({ data: { item: NON_CROP, stores: [] }, meta: META }),
      consign: () => ({ data: { item: NON_CROP, listings: [] }, meta: META }),
    },
  })
  const text = await env.tool.execute({ name: '板栗木陶瓷马桶' })
  assert.equal((text.match(/未找到/g) ?? []).length, 2)
  assert.match(sectionText(text, '【格连商店】', '【寄售】'), /未找到/)
  assert.match(sectionText(text, '【寄售】'), /未找到/)
  const query = env.log.events('online.tool.query')[0]
  assert.equal(query.fields.status, 'ok')
  assert.deepEqual(query.fields.sections, { shops: 'ok', consign: 'ok' })
  assert.equal(query.fields.truncated, false)

  const crop = setup({
    resolveResult: { status: 'unique', item: ITEM },
    gatewayOverrides: {
      shops: () => ({ data: { item: ITEM, stores: [] }, meta: META }),
      consign: () => ({ data: { item: ITEM, listings: [] }, meta: META }),
      market: () => ({ data: { crop: '粉月季', quotes: [], tops: [] }, meta: META }),
    },
  })
  const cropText = await crop.tool.execute({ name: '粉月季' })
  assert.equal((cropText.match(/未找到/g) ?? []).length, 3)
  assert.match(sectionText(cropText, '【星海菜市】'), /未找到/)
  const cropQuery = crop.log.events('online.tool.query')[0]
  assert.equal(cropQuery.fields.status, 'ok')
  assert.deepEqual(cropQuery.fields.sections, { shops: 'ok', consign: 'ok', market: 'ok' })
})

test('one failed section keeps the other sections and logs the failure', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: ITEM },
    gatewayOverrides: {
      shops: () => ({ data: { item: ITEM, stores: STORES }, meta: META }),
      consign: () => {
        throw new OnlineError('unavailable', '星布终端服务暂时不可用，请稍后重试')
      },
      market: () => ({ data: { crop: '粉月季', quotes: QUOTES, tops: [] }, meta: META }),
    },
  })
  const text = await env.tool.execute({ name: '粉月季' })
  assert.match(text, /SHOP1234/)
  assert.match(text, /MKT12345/)
  const consignSection = sectionText(text, '【寄售】', '【星海菜市】')
  assert.match(consignSection, /查询失败/)
  assert.match(consignSection, /unavailable/)
  assert.match(consignSection, /星布终端服务暂时不可用，请稍后重试/)
  assert.ok(text.endsWith(FOOTER))

  const query = env.log.events('online.tool.query')[0]
  assert.equal(query.level, 'info')
  assert.deepEqual(query.fields, {
    status: 'ok',
    catalogId: 'xinggu:50201',
    category: null,
    limit: 20,
    sections: { shops: 'ok', consign: 'failed', market: 'ok' },
    stale: false,
    truncated: false,
  })
  const fails = env.log.events('online.tool.section.fail')
  assert.equal(fails.length, 1)
  assert.equal(fails[0].level, 'warn')
  assert.deepEqual(fails[0].fields, { section: 'consign', kind: 'unavailable' })
  assertNoLeak(env.log, [/粉月季/, /SHOP1234/, /CONS1234/, /MKT12345/])
})

test('all failed sections return short reasons and log status failed', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: ITEM },
    gatewayOverrides: {
      shops: () => {
        throw new OnlineError('unavailable', '服务不可用')
      },
      consign: () => {
        throw new Error('boom')
      },
      market: () => {
        throw new OnlineError('server', '内部错误')
      },
    },
  })
  const text = await env.tool.execute({ name: '粉月季' })
  assert.match(text, /格连商店/)
  assert.match(text, /寄售/)
  assert.match(text, /星海菜市/)
  assert.match(text, /unavailable/)
  assert.match(text, /服务不可用/)
  assert.match(text, /server/)
  assert.match(text, /boom/)
  assert.match(text, /内部错误/)
  assert.doesNotMatch(text, /未找到/)
  assert.ok(text.endsWith(FOOTER))

  const query = env.log.events('online.tool.query')[0]
  assert.equal(query.level, 'info')
  assert.deepEqual(query.fields, {
    status: 'failed',
    catalogId: 'xinggu:50201',
    category: null,
    limit: 20,
    sections: { shops: 'failed', consign: 'failed', market: 'failed' },
    stale: false,
    truncated: false,
  })
  const fails = env.log.events('online.tool.section.fail')
  assert.equal(fails.length, 3)
  assert.deepEqual(
    fails.map((entry) => entry.fields),
    [
      { section: 'shops', kind: 'unavailable' },
      { section: 'consign', kind: 'server' },
      { section: 'market', kind: 'server' },
    ],
  )
  assert.ok(fails.every((entry) => entry.level === 'warn'))
  assertNoLeak(env.log, [/粉月季/, /SHOP1234/, /CONS1234/, /MKT12345/])
})

test('stale meta is marked 已过期 with the original fetchedAt per section', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: NON_CROP },
    gatewayOverrides: {
      shops: () => ({ data: { item: NON_CROP, stores: STORES }, meta: META }),
      consign: () => ({ data: { item: NON_CROP, listings: LISTINGS }, meta: STALE_META }),
    },
  })
  const text = await env.tool.execute({ name: '板栗木陶瓷马桶' })
  const shopsSection = sectionText(text, '【格连商店】', '【寄售】')
  const consignSection = sectionText(text, '【寄售】')
  assert.doesNotMatch(shopsSection, /已过期/)
  assert.match(consignSection, /已过期/)
  assert.match(consignSection, /2026-12-15T00:00:00\.000Z/)
  assert.doesNotMatch(consignSection, /2026-12-15T01:02:03\.000Z/)

  const query = env.log.events('online.tool.query')[0]
  assert.equal(query.fields.stale, true)
  assert.equal(query.fields.status, 'ok')
})

test('limit truncates every section but reports the total count', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: ITEM },
    gatewayOverrides: {
      shops: () => ({ data: { item: ITEM, stores: STORES }, meta: META }),
      consign: () => ({
        data: {
          item: ITEM,
          listings: [
            ...LISTINGS,
            { ...LISTINGS[0], code: 'CONS9999' },
          ],
        },
        meta: META,
      }),
      market: () => ({
        data: { crop: '粉月季', quotes: QUOTES, tops: ['TOP1', 'TOP2'] },
        meta: META,
      }),
    },
  })
  const text = await env.tool.execute({ name: '粉月季', limit: 1 })
  assert.match(text, /共 2 条，仅显示前 1 条/)
  assert.equal((text.match(/共 2 条，仅显示前 1 条/g) ?? []).length >= 3, true)
  assert.match(text, /SHOP1234/)
  assert.doesNotMatch(text, /SHOP5678/)
  assert.match(text, /CONS1234/)
  assert.doesNotMatch(text, /CONS9999/)
  assert.match(text, /MKT12345/)
  assert.doesNotMatch(text, /MKT67890/)

  const query = env.log.events('online.tool.query')[0]
  assert.equal(query.fields.truncated, true)
  assert.equal(query.fields.status, 'ok')
  assert.deepEqual(query.fields.sections, { shops: 'ok', consign: 'ok', market: 'ok' })
})

test('limit 50 keeps all rows and reports totals without truncation', async () => {
  const env = setup({
    resolveResult: { status: 'unique', item: NON_CROP },
    gatewayOverrides: {
      shops: () => ({ data: { item: NON_CROP, stores: STORES }, meta: META }),
      consign: () => ({ data: { item: NON_CROP, listings: LISTINGS }, meta: META }),
    },
  })
  const text = await env.tool.execute({ name: '板栗木陶瓷马桶', limit: 50 })
  assert.match(text, /共 2 条/)
  assert.match(text, /共 1 条/)
  assert.doesNotMatch(text, /仅显示/)
  assert.equal(env.log.events('online.tool.query')[0].fields.truncated, false)
  assert.equal(env.log.events('online.tool.query')[0].fields.limit, 50)
})

test('registerOnlineTools registers the tool, logs and returns a disposer', () => {
  const { gateway } = createFakeGateway()
  const { lookup } = createFakeLookup()
  const log = createLog()
  const registered = []
  const disposed = []
  const ctx = {
    tools: {
      register(tool) {
        registered.push(tool)
        return () => {
          disposed.push(tool.name)
        }
      },
    },
  }
  const dispose = registerOnlineTools(ctx, { gateway, lookup, log: log.log })
  assert.equal(registered.length, 1)
  assert.equal(registered[0].name, 'planet_online_codes')
  const events = log.events('online.tools.registered')
  assert.equal(events.length, 1)
  assert.equal(events[0].level, 'info')
  assert.deepEqual(events[0].fields, { count: 1, names: ['planet_online_codes'] })
  assert.equal(typeof dispose, 'function')
  dispose()
  assert.deepEqual(disposed, ['planet_online_codes'])
})

test('online tool source is offline, read-only and independent of login state', async () => {
  const source = await readFile(new URL('../src/host/online-tool.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /from ['"][^'"]*(binding|passport|miyoushe|cookie|store)['"]/)
  assert.doesNotMatch(source, /\bfetch\s*\(/)
  assert.doesNotMatch(source, /\bPOST\b|\bPUT\b|\bDELETE\b|\bPATCH\b/)
})
