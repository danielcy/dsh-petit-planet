// External-behaviour checks for GET /petit-planet/api/flowers and its snapshot store.
// The handler is called directly with fake req/res objects; no HTTP server is started.
// Run with: node --test test/flower-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { ROUTE_PREFIX } from '../src/host/constants.js'
import { MiyousheError } from '../src/host/errors.js'
import { createFlowerStore } from '../src/host/flower-store.js'
import { createApiHandler } from '../src/host/routes.js'

const FLOWERS_URL = `${ROUTE_PREFIX}/flowers`
const FLOWERS_PATH = new URL('../data/flowers.json', import.meta.url)
const LOCATIONS_PATH = new URL('../data/locations.json', import.meta.url)

/** A snapshot small enough to inspect by eye, but shaped like the real one. */
const SMALL = {
  version: 1,
  families: [
    {
      id: 'lily',
      name: '百合',
      colorCount: 3,
      tiers: { base: ['c:white', 'c:yellow'], blue: ['c:orange'], purple: [], gold: [] },
    },
  ],
  colors: [
    { id: 'c:white', name: '白百合', familyId: 'lily', tier: 'base', quality: '白色' },
    { id: 'c:yellow', name: '黄百合', familyId: 'lily', tier: 'base', quality: '白色' },
    {
      id: 'c:orange',
      name: '灿黄百合',
      familyId: 'lily',
      tier: 'blue',
      quality: '蓝色',
      recipe: { parents: ['c:white', 'c:yellow'], self: false },
    },
  ],
}

const LARGER = {
  ...SMALL,
  families: [
    {
      ...SMALL.families[0],
      colorCount: 4,
      tiers: { base: ['c:white', 'c:yellow'], blue: ['c:orange', 'c:violet'], purple: [], gold: [] },
    },
  ],
  colors: [
    ...SMALL.colors,
    {
      id: 'c:violet',
      name: '紫霞百合',
      familyId: 'lily',
      tier: 'blue',
      quality: '蓝色',
      recipe: { parents: ['c:orange', 'c:orange'], self: true },
    },
  ],
}

function createReq({ method = 'GET', url = FLOWERS_URL, headers = {} } = {}) {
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
  assert.equal(owned, true, 'flowers 请求应由 API handler 接管')
  return res
}

test('GET /flowers 返回 200、完整快照与可缓存头', async () => {
  const collector = createCollector()
  const dir = await mkdtemp(join(tmpdir(), 'pp-flowers-api-'))
  const file = join(dir, 'flowers.json')
  const body = JSON.stringify(SMALL)
  try {
    await writeFile(file, body)
    // `{}` as ctx proves the route never reads a binding.
    const handler = createApiHandler({}, { deviceId: 'test-device', flowerFile: file, log: collector.log })
    const res = await request(handler)

    assert.equal(res.statusCode, 200)
    assert.equal(res.getHeader('content-type'), 'application/json; charset=utf-8')
    assert.equal(res.getHeader('cache-control'), 'private, max-age=300')

    const { size } = await stat(file)
    const etag = `"pp-flowers-1-${size}"`
    assert.equal(res.getHeader('etag'), etag)

    const payload = JSON.parse(res.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.flowers.version, 1)
    assert.equal(payload.flowers.families.length, 1)
    assert.equal(payload.flowers.colors.length, 3)

    const start = collector.events.find((event) => event.event === 'flowers.load.start')
    assert.ok(String(start?.fields.path).endsWith('/flowers.json'))

    const done = collector.events.find((event) => event.event === 'flowers.load.done')
    assert.equal(done?.fields.bytes, size)
    assert.equal(done?.fields.families, 1)
    assert.equal(done?.fields.colors, 3)
    assert.equal(done?.fields.recipes, 1)
    assert.ok(Number.isInteger(done?.fields.ms) && done.fields.ms >= 0)

    const served = collector.events.find((event) => event.event === 'flowers.served')
    assert.deepEqual(served?.fields, { etag, families: 1, colors: 3, recipes: 1 })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('if-none-match 命中时返回 304 且无 body', async () => {
  const collector = createCollector()
  const dir = await mkdtemp(join(tmpdir(), 'pp-flowers-etag-'))
  const file = join(dir, 'flowers.json')
  try {
    await writeFile(file, JSON.stringify(SMALL))
    const handler = createApiHandler({}, { deviceId: 'test-device', flowerFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 304)
    assert.equal(second.body, undefined)
    assert.equal(second.getHeader('etag'), etag)
    assert.equal(second.getHeader('content-type'), undefined)

    const notModified = collector.events.find((event) => event.event === 'flowers.not_modified')
    assert.deepEqual(notModified?.fields, { etag })

    // Weak validators and multi-value lists must match too.
    const weak = await request(handler, { headers: { 'if-none-match': `W/${etag}, "other"` } })
    assert.equal(weak.statusCode, 304)

    const miss = await request(handler, { headers: { 'if-none-match': '"pp-flowers-1-0"' } })
    assert.equal(miss.statusCode, 200)
    assert.equal(JSON.parse(miss.body).flowers.colors.length, 3)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('快照变化后重新加载并产生新 etag', async () => {
  const collector = createCollector()
  const dir = await mkdtemp(join(tmpdir(), 'pp-flowers-reload-'))
  const file = join(dir, 'flowers.json')
  try {
    await writeFile(file, JSON.stringify(SMALL))
    const handler = createApiHandler({}, { deviceId: 'test-device', flowerFile: file, log: collector.log })

    const first = await request(handler)
    assert.equal(JSON.parse(first.body).flowers.colors.length, 3)

    await writeFile(file, JSON.stringify(LARGER))
    const second = await request(handler)
    assert.equal(JSON.parse(second.body).flowers.colors.length, 4)
    assert.notEqual(second.getHeader('etag'), first.getHeader('etag'))
    assert.equal(
      collector.events.filter((event) => event.event === 'flowers.load.done').length,
      2,
      '文件变化后应重新读取一次',
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('快照文件不存在时返回错误信封', async () => {
  const collector = createCollector()
  const missing = join(tmpdir(), `pp-flowers-missing-${process.pid}-${Date.now()}.json`)
  const handler = createApiHandler(
    {},
    { deviceId: 'test-device', flowerFile: missing, log: collector.log },
  )

  const res = await request(handler)
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, false)
  assert.equal(body.error.kind, 'server')
  assert.equal(body.error.message, '花卉数据读取失败')

  const failed = collector.events.find((event) => event.event === 'flowers.load.failed')
  assert.match(String(failed?.fields.reason), /ENOENT/)

  await assert.rejects(
    () => createFlowerStore({ filePath: missing, log: collector.log }).load(),
    (error) =>
      error instanceof MiyousheError &&
      error.kind === 'server' &&
      error.message === '花卉数据读取失败',
  )
})

test('store 默认解析到包内快照，并缓存同一份数据', async () => {
  const collector = createCollector()
  const store = createFlowerStore({ log: collector.log })

  const [first, second] = await Promise.all([store.load(), store.load()])
  assert.equal(first.etag, second.etag)
  assert.equal(first.flowers, second.flowers)
  assert.equal(first.flowers.families.length, 14)
  assert.equal(first.flowers.colors.length, 93)

  const { size } = await stat(FLOWERS_PATH)
  const locationsSize = (await stat(LOCATIONS_PATH)).size
  assert.equal(first.etag, `"pp-flowers-1-${size}-${locationsSize}"`)
  // 分布 is attached on load, so the guide can answer "where" per base color.
  const white = first.flowers.colors.find((color) => color.name === '白大花马齿苋')
  assert.equal(white?.locations?.regions?.[0], '塔法')
  assert.ok(Array.isArray(white?.locations?.islands) && white.locations.islands.length > 0)
  const hybrid = first.flowers.colors.find((color) => color.name === '朝颜矮牵牛')
  assert.equal(hybrid?.locations, undefined)

  const done = collector.events.find((event) => event.event === 'flowers.load.done')
  assert.equal(done?.fields.recipes, 51)
  assert.equal(
    collector.events.filter((event) => event.event === 'flowers.load.done').length,
    1,
    '并发 load 只应读取一次文件',
  )

  const third = await store.load()
  assert.equal(third.etag, first.etag)
  assert.equal(
    collector.events.filter((event) => event.event === 'flowers.load.done').length,
    1,
    '缓存的快照不应重复读取',
  )
})
