// External-behaviour checks for GET /petit-planet/api/starsea and its snapshot store.
// The handler is called directly with fake req/res objects; no HTTP server is started.
// Run with: node --test test/starsea-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { ROUTE_PREFIX } from '../src/host/constants.js'
import { createStarseaStore } from '../src/host/starsea-store.js'
import { createApiHandler } from '../src/host/routes.js'

const STARSEA_URL = `${ROUTE_PREFIX}/starsea`

const MINIMAL = {
  version: 1,
  zones: [
    { id: 't31', name: '塔法', code: 'T31', common: ['露芽', '树胶'], islands: [{ id: 't31-1' }, { id: 't31-2' }] },
    { id: 'h83', name: '禾夏', code: 'H83', common: ['露芽'], islands: [{ id: 'h83-1' }] },
  ],
}

function createReq({ method = 'GET', url = STARSEA_URL, headers = {} } = {}) {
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
  assert.equal(owned, true, 'starsea 请求应由 API handler 接管')
  return res
}

async function withSnapshotFile(run) {
  const dir = await mkdtemp(join(tmpdir(), 'pp-starsea-api-'))
  const file = join(dir, 'starsea.json')
  await writeFile(file, `${JSON.stringify(MINIMAL, null, 2)}\n`)
  try {
    await run(file)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('GET /starsea 返回 200、快照与可缓存头，并发请求只读一次文件', async () => {
  await withSnapshotFile(async (file) => {
    // `{}` as ctx proves the route never reads a binding.
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', starseaFile: file, log: collector.log })

    const [first, second] = await Promise.all([request(handler), request(handler)])

    assert.equal(first.statusCode, 200)
    assert.equal(first.getHeader('content-type'), 'application/json; charset=utf-8')
    assert.equal(first.getHeader('cache-control'), 'private, max-age=300')

    const { size } = await stat(file)
    assert.equal(first.getHeader('etag'), `"pp-starsea-1-${size}"`)
    assert.equal(second.getHeader('etag'), first.getHeader('etag'))

    const body = JSON.parse(first.body)
    assert.deepEqual(Object.keys(body), ['ok', 'starsea'])
    assert.equal(body.ok, true)
    assert.equal(body.starsea.version, 1)
    assert.equal(body.starsea.zones.length, 2)

    const done = collector.events.find((event) => event.event === 'starsea.load.done')
    assert.equal(done?.fields.bytes, size)
    assert.equal(done?.fields.version, 1)
    assert.equal(done?.fields.zones, 2)
    assert.equal(done?.fields.islands, 3)
    assert.ok(Number.isInteger(done?.fields.ms) && done.fields.ms >= 0)
    assert.equal(
      collector.events.filter((event) => event.event === 'starsea.load.done').length,
      1,
      '并发 get() 只应读取一次文件',
    )

    const served = collector.events.find((event) => event.event === 'starsea.served')
    assert.deepEqual(served?.fields, { etag: `"pp-starsea-1-${size}"`, version: 1, zones: 2, islands: 3 })
  })
})

test('显式注入 starseaStore 时路由直接复用', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const store = createStarseaStore({ filePath: file, log: collector.log })
    const handler = createApiHandler({}, { deviceId: 'test-device', starseaStore: store, log: collector.log })

    const res = await request(handler)
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.body).starsea.version, 1)
    assert.equal(collector.events.filter((event) => event.event === 'starsea.load.done').length, 1)
  })
})

test('if-none-match 命中时返回 304 且无 body', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', starseaFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 304)
    assert.equal(second.body, undefined)
    assert.equal(second.getHeader('etag'), etag)
    assert.equal(second.getHeader('cache-control'), 'private, max-age=300')
    assert.equal(second.getHeader('content-type'), undefined)

    const notModified = collector.events.find((event) => event.event === 'starsea.not_modified')
    assert.deepEqual(notModified?.fields, { etag })

    // Weak validators and multi-value lists must match too.
    const weak = await request(handler, { headers: { 'if-none-match': `W/${etag}, "other"` } })
    assert.equal(weak.statusCode, 304)

    const miss = await request(handler, { headers: { 'if-none-match': '"pp-starsea-1-0"' } })
    assert.equal(miss.statusCode, 200)
    assert.equal(JSON.parse(miss.body).starsea.version, 1)
  })
})

test('快照字节变化后重新加载、记录 reload 并产生新 etag', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', starseaFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const larger = {
      ...MINIMAL,
      zones: [
        ...MINIMAL.zones,
        { id: 'h84', name: '沐雪季', code: 'H84', common: ['露芽'], islands: [{ id: 'h84-1' }] },
      ],
    }
    await writeFile(file, `${JSON.stringify(larger, null, 2)}\n`)

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 200)
    const nextEtag = second.getHeader('etag')
    assert.notEqual(nextEtag, etag)
    assert.equal(JSON.parse(second.body).starsea.zones.length, 3)
    assert.equal(nextEtag, `"pp-starsea-1-${(await stat(file)).size}"`)

    const reload = collector.events.find((event) => event.event === 'starsea.reload')
    assert.deepEqual(reload?.fields, { from: etag, to: nextEtag, bytes: (await stat(file)).size })
  })
})

test('快照文件不存在时返回 empty 降级信封并记录失败日志', async () => {
  const collector = createCollector()
  const missing = join(tmpdir(), `pp-starsea-missing-${process.pid}-${Date.now()}.json`)
  const handler = createApiHandler({}, { deviceId: 'test-device', starseaFile: missing, log: collector.log })

  const res = await request(handler)
  assert.equal(res.statusCode, 200)
  assert.equal(res.getHeader('etag'), undefined)
  assert.deepEqual(JSON.parse(res.body), {
    ok: false,
    error: { kind: 'empty', message: '星海旅行数据暂时不可用' },
  })

  const failed = collector.events.find((event) => event.event === 'starsea.load.failed')
  assert.match(String(failed?.fields.reason), /ENOENT/)
  const servedFailed = collector.events.find((event) => event.event === 'starsea.served.failed')
  assert.match(String(servedFailed?.fields.message), /ENOENT/)

  // The store throws instead of silently returning an empty snapshot.
  const store = createStarseaStore({ filePath: missing, log: collector.log })
  await assert.rejects(() => store.get(), /ENOENT/)
  assert.equal(store.etag(), null)
})

test('快照文件损坏时同样返回 200 降级信封，解析错误不吞', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', starseaFile: file, log: collector.log })
    await writeFile(file, '{ "version": 1, "zones": [ }')

    const res = await request(handler)
    assert.equal(res.statusCode, 200)
    assert.equal(res.getHeader('etag'), undefined)
    assert.deepEqual(JSON.parse(res.body), {
      ok: false,
      error: { kind: 'empty', message: '星海旅行数据暂时不可用' },
    })

    const failed = collector.events.filter((event) => event.event === 'starsea.load.failed')
    assert.ok(failed.length >= 1)
    assert.match(String(failed.at(-1)?.fields.reason), /JSON|position|Unexpected/i)

    const store = createStarseaStore({ filePath: file, log: collector.log })
    await assert.rejects(() => store.get(), /JSON|position|Unexpected/i)
    assert.equal(store.etag(), null)
  })
})
