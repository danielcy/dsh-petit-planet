// External-behaviour checks for GET /petit-planet/api/catalog and its snapshot store.
// The handler is called directly with fake req/res objects; no HTTP server is started.
// Run with: node --test test/catalog-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createCatalogStore } from '../src/host/catalog.js'
import { ROUTE_PREFIX } from '../src/host/constants.js'
import { MiyousheError } from '../src/host/errors.js'
import { createApiHandler } from '../src/host/routes.js'

const CATALOG_URL = `${ROUTE_PREFIX}/catalog`
const CATALOG_PATH = new URL('../data/catalog.json', import.meta.url)
const LOCATIONS_PATH = new URL('../data/locations.json', import.meta.url)
const GROWTH_PATH = new URL('../data/growth.json', import.meta.url)
const RECIPES_PATH = new URL('../data/recipes.json', import.meta.url)

function createReq({ method = 'GET', url = CATALOG_URL, headers = {} } = {}) {
  return { method, url, headers }
}

function createRes() {
  /** @type {Map<string, unknown>} */
  const headers = new Map()
  return {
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

/**
 * @param {ReturnType<typeof createApiHandler>} handler
 */
async function request(handler, options) {
  const res = createRes()
  const owned = await handler(createReq(options), res)
  assert.equal(owned, true, 'catalog 请求应由 API handler 接管')
  return res
}

test('GET /catalog 返回 200、完整快照与可缓存头', async () => {
  // `{}` as ctx proves the route never reads a binding.
  const collector = createCollector()
  const handler = createApiHandler({}, { deviceId: 'test-device', log: collector.log })

  const res = await request(handler)

  assert.equal(res.statusCode, 200)
  assert.equal(res.getHeader('content-type'), 'application/json; charset=utf-8')
  assert.equal(res.getHeader('cache-control'), 'private, max-age=300')

  const { size } = await stat(CATALOG_PATH)
  const { size: locationsSize } = await stat(LOCATIONS_PATH)
  const { size: growthSize } = await stat(GROWTH_PATH)
  const { size: recipesSize } = await stat(RECIPES_PATH)
  assert.equal(
    res.getHeader('etag'),
    `"pp-catalog-1-${size}-${locationsSize}-g${growthSize}-r${recipesSize}"`,
  )

  const body = JSON.parse(res.body)
  assert.equal(body.ok, true)
  assert.equal(body.catalog.version, 1)
  assert.equal(body.catalog.items.length, 2186)
  assert.equal(body.catalog.neighbors.length, 12)

  const start = collector.events.find((event) => event.event === 'catalog.load.start')
  assert.ok(String(start?.fields.path).endsWith('/data/catalog.json'))

  const done = collector.events.find((event) => event.event === 'catalog.load.done')
  assert.equal(done?.fields.bytes, size)
  assert.equal(done?.fields.items, 2186)
  assert.equal(done?.fields.locations, 390)
  assert.equal(done?.fields.recipes, 121)
  assert.ok(Number.isInteger(done?.fields.ms) && done.fields.ms >= 0)

  const served = collector.events.find((event) => event.event === 'catalog.served')
  assert.deepEqual(served?.fields, {
    etag: `"pp-catalog-1-${size}-${locationsSize}-g${growthSize}-r${recipesSize}"`,
    items: 2186,
  })

  const flower = body.catalog.items.find((item) => item.name === '白冰凌花')
  assert.deepEqual(flower?.locations?.regions, ['沐雪季'])
  assert.ok(flower.locations.islands.length >= 3)
  assert.equal(flower.locations.season?.label, '沐雪季')

  const gated = body.catalog.items.find((item) => item.name === '白百子莲')
  assert.equal(gated?.locations?.condition?.value, 'bounty')
  assert.match(gated?.locations?.condition?.badge ?? '', /丰饶之屿/)
  assert.equal(body.catalog.locationsNote.includes('社区整理'), true)
  assert.equal(typeof body.catalog.growthNote, 'string')
  assert.equal(body.catalog.recipesNote.includes('BWIKI'), true)
  const lily = body.catalog.items.find((item) => item.name === '白百合')
  assert.equal(lily?.growth?.familyName, '百合')
  assert.equal(lily?.growth?.maturityDays, 2)
  const hybrid = body.catalog.items.find((item) => item.name === '黑绒百合')
  assert.equal(hybrid?.growth?.source, 'hybrid')
  assert.deepEqual(hybrid?.growth?.stages, ['花苞', '花株'])
})

test('if-none-match 命中时返回 304 且无 body', async () => {
  const collector = createCollector()
  const handler = createApiHandler({}, { deviceId: 'test-device', log: collector.log })

  const first = await request(handler)
  const etag = first.getHeader('etag')

  const second = await request(handler, { headers: { 'if-none-match': etag } })
  assert.equal(second.statusCode, 304)
  assert.equal(second.body, undefined)
  assert.equal(second.getHeader('etag'), etag)
  assert.equal(second.getHeader('content-type'), undefined)

  const notModified = collector.events.find((event) => event.event === 'catalog.not_modified')
  assert.deepEqual(notModified?.fields, { etag })

  // Weak validators and multi-value lists must match too.
  const weak = await request(handler, { headers: { 'if-none-match': `W/${etag}, "other"` } })
  assert.equal(weak.statusCode, 304)

  const miss = await request(handler, { headers: { 'if-none-match': '"pp-catalog-1-0"' } })
  assert.equal(miss.statusCode, 200)
  assert.equal(JSON.parse(miss.body).catalog.items.length, 2186)
})

test('快照文件不存在时返回错误信封', async () => {
  const collector = createCollector()
  const missing = join(tmpdir(), `pp-catalog-missing-${process.pid}-${Date.now()}.json`)
  const handler = createApiHandler(
    {},
    { deviceId: 'test-device', catalogFile: missing, log: collector.log },
  )

  const res = await request(handler)
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, false)
  assert.equal(body.error.kind, 'server')
  assert.equal(body.error.message, '图鉴数据读取失败')

  const failed = collector.events.find((event) => event.event === 'catalog.load.failed')
  assert.match(String(failed?.fields.reason), /ENOENT/)

  await assert.rejects(
    () => createCatalogStore({ filePath: missing, log: collector.log }).load(),
    (error) =>
      error instanceof MiyousheError &&
      error.kind === 'server' &&
      error.message === '图鉴数据读取失败',
  )
})

test('store 默认解析到包内快照，并缓存同一份数据', async () => {
  const collector = createCollector()
  const store = createCatalogStore({ log: collector.log })

  const [first, second] = await Promise.all([store.load(), store.load()])
  assert.equal(first.etag, second.etag)
  assert.equal(first.catalog, second.catalog)
  assert.equal(first.catalog.items.length, 2186)
  assert.equal(first.catalog.neighbors.length, 12)
  assert.equal(
    collector.events.filter((event) => event.event === 'catalog.load.done').length,
    1,
    '并发 load 只应读取一次文件',
  )

  const third = await store.load()
  assert.equal(third.etag, first.etag)
  assert.equal(
    collector.events.filter((event) => event.event === 'catalog.load.done').length,
    1,
    '缓存的快照不应重复读取',
  )
})

test('快照字节变化后重新加载并产生新 etag', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-catalog-store-'))
  const file = join(dir, 'catalog.json')
  const small = JSON.stringify({ version: 1, categories: [], items: [], neighbors: [] })
  const larger = JSON.stringify({
    version: 1,
    categories: [],
    items: [{ id: 'a' }],
    neighbors: [],
  })
  try {
    await writeFile(file, small)
    const store = createCatalogStore({ filePath: file, log: createCollector().log })

    const first = await store.load()
    assert.equal(first.etag, `"pp-catalog-1-${Buffer.byteLength(small)}"`)
    assert.equal(first.catalog.items.length, 0)

    await writeFile(file, larger)
    const second = await store.load()
    assert.equal(second.etag, `"pp-catalog-1-${Buffer.byteLength(larger)}"`)
    assert.notEqual(second.etag, first.etag)
    assert.equal(second.catalog.items.length, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
