// External-behaviour checks for GET /petit-planet/api/fishing and its snapshot store.
// The handler is called directly with fake req/res objects; no HTTP server is started.
// Run with: node --test test/fishing-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { ROUTE_PREFIX } from '../src/host/constants.js'
import { countEntries, createFishingStore } from '../src/host/fishing-store.js'
import { createApiHandler } from '../src/host/routes.js'

const FISHING_URL = `${ROUTE_PREFIX}/fishing`
const FISHING_PATH = new URL('../data/fishing.json', import.meta.url)

/** Smallest snapshot that still exercises every count the route reports. */
const MINIMAL = {
  version: 1,
  stats: { waters: 1, fishRefs: 3, top: 1, weatherFish: 1, measured: 0 },
  waters: [
    {
      id: 'river',
      name: '河流',
      access: '开局可达',
      howTo: '河边就能抛竿。',
      fish: [{ name: '马口鱼', time: '全天', season: '全年', weather: '任意天气' }],
    },
  ],
  value: {
    top: [{ fish: '哲罗鲑', price: 220, water: '山地湖泊', time: '全天', season: '春季、夏季' }],
    weatherFish: [{ fish: '箱鲀', water: '近海', time: '白天', weather: '雨天', season: '全年' }],
  },
}

function createReq({ method = 'GET', url = FISHING_URL, headers = {} } = {}) {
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
  assert.equal(owned, true, 'fishing 请求应由 API handler 接管')
  return res
}

async function withSnapshotFile(run) {
  const dir = await mkdtemp(join(tmpdir(), 'pp-fishing-api-'))
  const file = join(dir, 'fishing.json')
  await writeFile(file, `${JSON.stringify(MINIMAL, null, 2)}\n`)
  try {
    await run(file)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('GET /fishing 返回 200、完整快照与可缓存头', async () => {
  await withSnapshotFile(async (file) => {
    // `{}` as ctx proves the route never reads a binding.
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', fishingFile: file, log: collector.log })

    const res = await request(handler)

    assert.equal(res.statusCode, 200)
    assert.equal(res.getHeader('content-type'), 'application/json; charset=utf-8')
    assert.equal(res.getHeader('cache-control'), 'private, max-age=300')

    const { size } = await stat(file)
    assert.equal(res.getHeader('etag'), `"pp-fishing-1-${size}"`)

    const body = JSON.parse(res.body)
    assert.deepEqual(Object.keys(body), ['ok', 'snapshot'])
    assert.equal(body.ok, true)
    assert.equal(body.snapshot.version, 1)
    assert.equal(body.snapshot.waters[0].id, 'river')
    assert.equal(countEntries(body.snapshot), 3)

    const done = collector.events.find((event) => event.event === 'fishing.load.done')
    assert.equal(done?.fields.bytes, size)
    assert.equal(done?.fields.entries, 3)
    assert.deepEqual(done?.fields.stats, MINIMAL.stats)
    assert.ok(Number.isInteger(done?.fields.ms) && done.fields.ms >= 0)

    const served = collector.events.find((event) => event.event === 'fishing.served')
    assert.deepEqual(served?.fields, { etag: `"pp-fishing-1-${size}"`, waters: 1, entries: 3 })
  })
})

test('if-none-match 命中时返回 304 且无 body', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', fishingFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 304)
    assert.equal(second.body, undefined)
    assert.equal(second.getHeader('etag'), etag)
    assert.equal(second.getHeader('cache-control'), 'private, max-age=300')
    assert.equal(second.getHeader('content-type'), undefined)

    const notModified = collector.events.find((event) => event.event === 'fishing.not_modified')
    assert.deepEqual(notModified?.fields, { etag })

    // Weak validators and multi-value lists must match too.
    const weak = await request(handler, { headers: { 'if-none-match': `W/${etag}, "other"` } })
    assert.equal(weak.statusCode, 304)

    const miss = await request(handler, { headers: { 'if-none-match': '"pp-fishing-1-0"' } })
    assert.equal(miss.statusCode, 200)
    assert.equal(JSON.parse(miss.body).snapshot.version, 1)
  })
})

test('快照文件不存在时返回错误信封', async () => {
  const collector = createCollector()
  const missing = join(tmpdir(), `pp-fishing-missing-${process.pid}-${Date.now()}.json`)
  const handler = createApiHandler({}, { deviceId: 'test-device', fishingFile: missing, log: collector.log })

  const res = await request(handler)
  assert.equal(res.statusCode, 200)
  const body = JSON.parse(res.body)
  assert.deepEqual(body, {
    ok: false,
    error: { kind: 'server', message: '攻略数据暂时不可用' },
  })

  const failed = collector.events.find((event) => event.event === 'fishing.load.failed')
  assert.match(String(failed?.fields.reason), /ENOENT/)

  // A missing snapshot degrades to null instead of throwing, so startup survives.
  const store = createFishingStore({ filePath: missing, log: collector.log })
  assert.deepEqual(await store.load(), { snapshot: null, etag: null })
  assert.equal(store.get(), null)
  assert.equal(store.etag, null)
})

test('快照文件损坏时同样返回 200 降级信封', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler(
      {},
      { deviceId: 'test-device', fishingFile: file, log: collector.log },
    )
    await writeFile(file, '{ "version": 1, "waters": [ }')

    const res = await request(handler)
    assert.equal(res.statusCode, 200)
    assert.equal(res.getHeader('etag'), undefined)
    assert.deepEqual(JSON.parse(res.body), {
      ok: false,
      error: { kind: 'server', message: '攻略数据暂时不可用' },
    })

    const failed = collector.events.filter((event) => event.event === 'fishing.load.failed')
    assert.ok(failed.length >= 1)
    assert.match(String(failed.at(-1)?.fields.reason), /JSON|position|Unexpected/i)

    const store = createFishingStore({ filePath: file, log: collector.log })
    assert.equal(store.get(), null)
    assert.equal(store.etag, null)
  })
})

test('快照字节变化后重新加载并产生新 etag', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', fishingFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const larger = { ...MINIMAL, waters: [...MINIMAL.waters, { ...MINIMAL.waters[0], id: 'lake', name: '平原湖泊' }] }
    await writeFile(file, `${JSON.stringify(larger, null, 2)}\n`)

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 200)
    const nextEtag = second.getHeader('etag')
    assert.notEqual(nextEtag, etag)
    assert.equal(JSON.parse(second.body).snapshot.waters.length, 2)
    assert.equal(nextEtag, `"pp-fishing-1-${(await stat(file)).size}"`)
  })
})

test('store 默认解析到包内快照，并缓存同一份数据', async () => {
  const collector = createCollector()
  const store = createFishingStore({ log: collector.log })

  const [first, second] = await Promise.all([store.load(), store.load()])
  assert.equal(first.etag, second.etag)
  assert.equal(first.snapshot, second.snapshot)
  assert.equal(first.snapshot.version, 1)
  assert.equal(first.snapshot.waters.length, 5)
  assert.equal(countEntries(first.snapshot), 30)
  assert.equal(
    collector.events.filter((event) => event.event === 'fishing.load.done').length,
    1,
    '并发 load 只应读取一次文件',
  )

  const third = await store.load()
  assert.equal(third.etag, first.etag)
  assert.equal(
    collector.events.filter((event) => event.event === 'fishing.load.unchanged').length >= 1,
    true,
    '未变化的快照应走 unchanged 分支',
  )
  assert.equal(
    collector.events.filter((event) => event.event === 'fishing.load.done').length,
    1,
    '缓存的快照不应重复读取',
  )
  assert.equal(store.etag, `"pp-fishing-1-${(await stat(FISHING_PATH)).size}"`)
})
