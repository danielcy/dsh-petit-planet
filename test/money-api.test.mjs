// External-behaviour checks for GET /petit-planet/api/money and its snapshot store.
// The handler is called directly with fake req/res objects; no HTTP server is started.
// Run with: node --test test/money-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { ROUTE_PREFIX } from '../src/host/constants.js'
import { createMoneyStore } from '../src/host/money-store.js'
import { createApiHandler } from '../src/host/routes.js'

const MONEY_URL = `${ROUTE_PREFIX}/money`

/** Smallest snapshot that still exercises every count the route reports. */
const MINIMAL = {
  version: 1,
  stats: { order: 3 },
  order: [
    { title: '收菜并比价', text: '先看今日菜市哪样作物在涨价。' },
    { title: '接星订单', text: '把已经做好的料理直接送达。' },
    { title: '赶海或钓鱼', text: '填满收尾的十几分钟。' },
  ],
  oneOff: [{ title: '格连高价家具', badge: '开局前 3 次', text: '每天 1 次、每次 200 碎钱。' }],
  daily: [
    {
      id: 'stardash',
      title: '星订单',
      text: '每天有接单上限。',
      points: ['1 级每天 2 单，2 级起 3 单', '每单 150 + 10 配送费'],
    },
  ],
  goals: [{ name: '迷你小瓦屋', cost: 1200, requirement: '第 1 天付款' }],
  keep: [{ name: '流金石', note: '高阶升级材料' }],
  ruler: [{ group: '鱼类', items: [{ name: '哲罗鲑', price: 220 }], note: '基础价' }],
}

function createReq({ method = 'GET', url = MONEY_URL, headers = {} } = {}) {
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
  assert.equal(owned, true, 'money 请求应由 API handler 接管')
  return res
}

async function withSnapshotFile(run) {
  const dir = await mkdtemp(join(tmpdir(), 'pp-money-api-'))
  const file = join(dir, 'money.json')
  await writeFile(file, `${JSON.stringify(MINIMAL, null, 2)}\n`)
  try {
    await run(file)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('GET /money 返回 200、快照与可缓存头，并发请求只读一次文件', async () => {
  await withSnapshotFile(async (file) => {
    // `{}` as ctx proves the route never reads a binding.
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', moneyFile: file, log: collector.log })

    const [first, second] = await Promise.all([request(handler), request(handler)])

    assert.equal(first.statusCode, 200)
    assert.equal(first.getHeader('content-type'), 'application/json; charset=utf-8')
    assert.equal(first.getHeader('cache-control'), 'private, max-age=300')

    const { size } = await stat(file)
    assert.equal(first.getHeader('etag'), `"pp-money-1-${size}"`)
    assert.equal(second.getHeader('etag'), first.getHeader('etag'))

    const body = JSON.parse(first.body)
    assert.deepEqual(Object.keys(body), ['ok', 'money'])
    assert.equal(body.ok, true)
    assert.equal(body.money.version, 1)
    assert.equal(body.money.order.length, 3)

    const done = collector.events.find((event) => event.event === 'money.load.done')
    assert.equal(done?.fields.bytes, size)
    assert.equal(done?.fields.version, 1)
    assert.equal(done?.fields.orders, 3)
    assert.ok(Number.isInteger(done?.fields.ms) && done.fields.ms >= 0)
    assert.equal(
      collector.events.filter((event) => event.event === 'money.load.done').length,
      1,
      '并发 get() 只应读取一次文件',
    )

    const served = collector.events.find((event) => event.event === 'money.served')
    assert.deepEqual(served?.fields, { etag: `"pp-money-1-${size}"`, orders: 3 })
  })
})

test('if-none-match 命中时返回 304 且无 body', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', moneyFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 304)
    assert.equal(second.body, undefined)
    assert.equal(second.getHeader('etag'), etag)
    assert.equal(second.getHeader('cache-control'), 'private, max-age=300')
    assert.equal(second.getHeader('content-type'), undefined)

    const notModified = collector.events.find((event) => event.event === 'money.not_modified')
    assert.deepEqual(notModified?.fields, { etag })

    // Weak validators and multi-value lists must match too.
    const weak = await request(handler, { headers: { 'if-none-match': `W/${etag}, "other"` } })
    assert.equal(weak.statusCode, 304)

    const miss = await request(handler, { headers: { 'if-none-match': '"pp-money-1-0"' } })
    assert.equal(miss.statusCode, 200)
    assert.equal(JSON.parse(miss.body).money.version, 1)
  })
})

test('快照字节变化后重新加载、记录 reload 并产生新 etag', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', moneyFile: file, log: collector.log })

    const first = await request(handler)
    const etag = first.getHeader('etag')

    const larger = {
      ...MINIMAL,
      order: [...MINIMAL.order, { title: '睡前寄售架补货', text: '把多余材料摆上寄售架。' }],
    }
    await writeFile(file, `${JSON.stringify(larger, null, 2)}\n`)

    const second = await request(handler, { headers: { 'if-none-match': etag } })
    assert.equal(second.statusCode, 200)
    const nextEtag = second.getHeader('etag')
    assert.notEqual(nextEtag, etag)
    assert.equal(JSON.parse(second.body).money.order.length, 4)
    assert.equal(nextEtag, `"pp-money-1-${(await stat(file)).size}"`)

    const reload = collector.events.find((event) => event.event === 'money.reload')
    assert.deepEqual(reload?.fields, { from: etag, to: nextEtag, bytes: (await stat(file)).size })
  })
})

test('快照文件不存在时返回 empty 降级信封并记录失败日志', async () => {
  const collector = createCollector()
  const missing = join(tmpdir(), `pp-money-missing-${process.pid}-${Date.now()}.json`)
  const handler = createApiHandler({}, { deviceId: 'test-device', moneyFile: missing, log: collector.log })

  const res = await request(handler)
  assert.equal(res.statusCode, 200)
  assert.equal(res.getHeader('etag'), undefined)
  assert.deepEqual(JSON.parse(res.body), {
    ok: false,
    error: { kind: 'empty', message: '赚大钱数据暂时不可用' },
  })

  const failed = collector.events.find((event) => event.event === 'money.load.failed')
  assert.match(String(failed?.fields.reason), /ENOENT/)
  const servedFailed = collector.events.find((event) => event.event === 'money.served.failed')
  assert.match(String(servedFailed?.fields.message), /ENOENT/)

  // The store throws instead of silently returning an empty snapshot.
  const store = createMoneyStore({ filePath: missing, log: collector.log })
  await assert.rejects(() => store.get(), /ENOENT/)
  assert.equal(store.etag(), null)
})

test('快照文件损坏时同样返回 200 降级信封，解析错误不吞', async () => {
  await withSnapshotFile(async (file) => {
    const collector = createCollector()
    const handler = createApiHandler({}, { deviceId: 'test-device', moneyFile: file, log: collector.log })
    await writeFile(file, '{ "version": 1, "order": [ }')

    const res = await request(handler)
    assert.equal(res.statusCode, 200)
    assert.equal(res.getHeader('etag'), undefined)
    assert.deepEqual(JSON.parse(res.body), {
      ok: false,
      error: { kind: 'empty', message: '赚大钱数据暂时不可用' },
    })

    const failed = collector.events.filter((event) => event.event === 'money.load.failed')
    assert.ok(failed.length >= 1)
    assert.match(String(failed.at(-1)?.fields.reason), /JSON|position|Unexpected/i)

    const store = createMoneyStore({ filePath: file, log: collector.log })
    await assert.rejects(() => store.get(), /JSON|position|Unexpected/i)
    assert.equal(store.etag(), null)
  })
})
