// Behaviour checks for the client online API layer.
//
// online-api.ts is bundled to a temporary ESM file with esbuild and fetch is
// injected, so every assertion covers exactly the request URL, credentials,
// envelope handling, 45s cache semantics and client logs. Fully offline.
//
// Run with: node --test test/online-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.online-api-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/online-api.ts')],
  outfile: join(tmpDir, 'online-api.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const { createOnlineApiClient } = await import(pathToFileURL(join(tmpDir, 'online-api.mjs')).href)

const META = {
  source: '星布终端（xbgdtool.com）',
  fetchedAt: '2026-12-15T00:00:00.000Z',
  stale: false,
}

const OVERVIEW = {
  gameDay: '128',
  crops: ['小麦', '番茄'],
  cropNote: '当期收购作物',
  activePlanets: 1182,
}

const QUOTE = {
  code: 'ABCD1234',
  price: 120,
  updatedAt: '2026-12-15T01:02:03.000Z',
  source: '玩家',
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

const STORE = {
  code: 'ABCD1234',
  updatedAt: '2026-12-15T01:02:03.000Z',
  source: '玩家',
  shelves: [{ onlineItemId: 4564, catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', category: '家具' }],
}

const LISTING = {
  code: 'ABCD1234',
  updatedAt: '2026-12-15T01:02:03.000Z',
  source: '玩家',
  price: 99,
  entries: [{ onlineItemId: 4564, catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', price: 99, flags: [] }],
}

const BP_SUMMARY = {
  id: 'b1',
  title: '温馨小屋',
  author: '作者',
  tags: ['温馨'],
  summary: '简介',
  thumbnailUrl: 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/thumb.jpg',
  stats: { views: 10, likes: 2, copies: 1 },
  createdAt: '2026-12-01T00:00:00.000Z',
  code: 'ABCD1234',
}

const BP_DETAIL = { ...BP_SUMMARY, description: '完整说明', codes: ['ABCD1234'] }

const PLANET = {
  code: 'ABCD1234',
  found: true,
  public: true,
  updatedAt: '2026-12-15T01:02:03.000Z',
  galaxyId: 'g1',
  prices: [{ crop: '小麦', price: 10, updatedAt: null, source: null }],
  shelves: [{ onlineItemId: 4564, catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', category: '家具' }],
  seeds: [],
  consign: [],
  sources: ['玩家'],
}

const MAPPING = {
  generatedAt: '2026-12-14T00:00:00.000Z',
  snapshotAt: '2026-12-14T00:00:00.000Z',
  source: 'xbgdtool',
  counts: { matched: 3, unmatched: 1, ambiguous: 0 },
}

function pathnameOf(url) {
  return new URL(url, 'http://localhost').pathname
}

function successPayload(url) {
  const path = pathnameOf(url)
  const parsed = new URL(url, 'http://localhost')
  const marker = '/online/'
  const index = path.indexOf(marker)
  const route = index >= 0 ? path.slice(index + marker.length) : path
  switch (route) {
    case 'overview':
      return { ok: true, overview: OVERVIEW, meta: META }
    case 'items':
      return { ok: true, total: 1, items: [ITEM], mapping: MAPPING }
    case 'market':
      return { ok: true, crop: '小麦', quotes: [QUOTE], tops: ['ABCD1234'], meta: META }
    case 'shops':
      if (!parsed.searchParams.has('item')) {
        const page = Number(parsed.searchParams.get('page') ?? 1)
        return {
          ok: true,
          item: null,
          stores: [STORE],
          page,
          hasMore: true,
          meta: META,
        }
      }
      return { ok: true, item: ITEM, stores: [STORE], meta: META }
    case 'consign':
      return { ok: true, item: ITEM, listings: [LISTING], meta: META }
    case 'blueprints':
      return { ok: true, items: [BP_SUMMARY], page: 1, totalPages: 2, total: 11, meta: META }
    case 'blueprint':
      return { ok: true, blueprint: BP_DETAIL, meta: META }
    case 'planet':
      return { ok: true, planet: PLANET, meta: META }
    default:
      throw new Error(`unexpected url ${url}`)
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function okFetch(calls = []) {
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    return jsonResponse(successPayload(String(url)))
  }
  return { fetchImpl, calls }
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

async function withLogs(run) {
  const lines = []
  const prevFlag = globalThis.__PETIT_PLANET_LOG__
  const origInfo = console.info
  const origWarn = console.warn
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (line) => lines.push({ level: 'info', line: String(line) })
  console.warn = (line) => lines.push({ level: 'warn', line: String(line) })
  try {
    const value = await run()
    return { value, lines }
  } finally {
    if (prevFlag === undefined) delete globalThis.__PETIT_PLANET_LOG__
    else globalThis.__PETIT_PLANET_LOG__ = prevFlag
    console.info = origInfo
    console.warn = origWarn
  }
}

function logLines(lines, event) {
  return lines.filter((entry) => entry.line.includes(`event=${event}`))
}

test('URL 与 host 契约一一对应：路径、参数编码、credentials 与 refresh=1', async () => {
  const { fetchImpl, calls } = okFetch()
  const client = createOnlineApiClient({ fetchImpl })

  await client.overview()
  await client.overview({ refresh: true })
  await client.market('粉月季')
  await client.market('A B', { refresh: true })
  await client.shops('xinggu:1166')
  await client.shops('xinggu:1166', { refresh: true })
  await client.shops()
  await client.shops(undefined, { page: 2 })
  await client.shops(undefined, { page: 2, refresh: true })
  await client.consign('xinggu:1166')
  await client.consign('xinggu:1166', { refresh: true })
  await client.blueprints()
  await client.blueprints({ query: '小屋', page: 2 })
  await client.blueprints({ query: '小屋', page: 2, refresh: true })
  await client.blueprint('b 1')
  await client.blueprint('b 1', { refresh: true })
  await client.planet(' ab12cd34 ')
  await client.planet('ab12cd34', { refresh: true })
  await client.items({ query: '板栗木陶瓷马桶', category: '家具', limit: 10 })
  await client.items()
  await client.items({ query: 'x', refresh: true })

  const base = '/petit-planet/api/online'
  const crop = encodeURIComponent('粉月季')
  const query = encodeURIComponent('小屋')
  const itemQuery = encodeURIComponent('板栗木陶瓷马桶')
  const category = encodeURIComponent('家具')
  assert.deepEqual(
    calls.map((call) => call.url),
    [
      `${base}/overview`,
      `${base}/overview?refresh=1`,
      `${base}/market?crop=${crop}`,
      `${base}/market?crop=A%20B&refresh=1`,
      `${base}/shops?item=xinggu%3A1166`,
      `${base}/shops?item=xinggu%3A1166&refresh=1`,
      `${base}/shops?page=1`,
      `${base}/shops?page=2`,
      `${base}/shops?page=2&refresh=1`,
      `${base}/consign?item=xinggu%3A1166&sort=new`,
      `${base}/consign?item=xinggu%3A1166&sort=new&refresh=1`,
      `${base}/blueprints?q=&page=1`,
      `${base}/blueprints?q=${query}&page=2`,
      `${base}/blueprints?q=${query}&page=2&refresh=1`,
      `${base}/blueprint?id=b%201`,
      `${base}/blueprint?id=b%201&refresh=1`,
      `${base}/planet?code=AB12CD34`,
      `${base}/planet?code=AB12CD34&refresh=1`,
      `${base}/items?q=${itemQuery}&category=${category}&limit=10`,
      `${base}/items?q=`,
      `${base}/items?q=x`,
    ],
  )
  for (const call of calls) {
    assert.equal(call.init.credentials, 'same-origin', `${call.url} 必须发送同源凭证`)
    assert.equal(call.init.method, undefined)
  }
})

test('无物品的商店列表模式接受 item:null 并保留 page/hasMore', async () => {
  const { fetchImpl, calls } = okFetch()
  const client = createOnlineApiClient({ fetchImpl })

  const first = await client.shops(undefined, { page: 2 })
  assert.deepEqual(first, {
    ok: true,
    item: null,
    stores: [STORE],
    page: 2,
    hasMore: true,
    meta: META,
  })
  assert.equal(calls[0].url, '/petit-planet/api/online/shops?page=2')
  const cached = await client.shops(undefined, { page: 2 })
  assert.deepEqual(cached, first)
  assert.equal(calls.length, 1)
})

test('每个方法都保留 host 成功响应字段并返回统一 envelope', async () => {
  const { fetchImpl } = okFetch()
  const client = createOnlineApiClient({ fetchImpl })

  assert.deepEqual(await client.overview(), { ok: true, overview: OVERVIEW, meta: META })
  assert.deepEqual(await client.market('小麦'), {
    ok: true,
    crop: '小麦',
    quotes: [QUOTE],
    tops: ['ABCD1234'],
    meta: META,
  })
  assert.deepEqual(await client.shops('xinggu:1166'), { ok: true, item: ITEM, stores: [STORE], meta: META })
  assert.deepEqual(await client.consign('xinggu:1166'), {
    ok: true,
    item: ITEM,
    listings: [LISTING],
    meta: META,
  })
  assert.deepEqual(await client.blueprints({ query: '小屋', page: 1 }), {
    ok: true,
    items: [BP_SUMMARY],
    page: 1,
    totalPages: 2,
    total: 11,
    meta: META,
  })
  assert.deepEqual(await client.blueprint('b1'), { ok: true, blueprint: BP_DETAIL, meta: META })
  assert.deepEqual(await client.planet('ABCD1234'), { ok: true, planet: PLANET, meta: META })
  assert.deepEqual(await client.items({ query: '板栗木' }), {
    ok: true,
    total: 1,
    items: [ITEM],
    mapping: MAPPING,
  })
})

test('自定义 base 拼在 /online 之前', async () => {
  const { fetchImpl, calls } = okFetch()
  const client = createOnlineApiClient({ fetchImpl, base: '/custom/api' })
  const result = await client.overview()
  assert.equal(result.ok, true)
  assert.equal(calls[0].url, '/custom/api/online/overview')
})

test('host 非 2xx 的 envelope 错误保留 kind/message 并附带 status', async () => {
  const cases = [
    {
      status: 400,
      error: { kind: 'invalid', message: '作物参数缺失' },
      call: (client) => client.market(''),
    },
    {
      status: 404,
      error: { kind: 'not-mapped', message: '该物品暂无联机数据' },
      call: (client) => client.shops('xinggu:1'),
    },
    {
      status: 404,
      error: { kind: 'not-found', message: '未知蓝图' },
      call: (client) => client.blueprint('nope'),
    },
    {
      status: 503,
      error: { kind: 'unavailable', message: '星布终端暂时无法访问' },
      call: (client) => client.overview(),
    },
    {
      status: 500,
      error: { kind: 'server', message: '插件内部错误' },
      call: (client) => client.planet('ABCD1234'),
    },
  ]

  for (const entry of cases) {
    const client = createOnlineApiClient({
      fetchImpl: async () => jsonResponse({ ok: false, error: entry.error }, entry.status),
    })
    const result = await entry.call(client)
    assert.deepEqual(result, {
      ok: false,
      error: { ...entry.error, status: entry.status },
    })
    assert.equal('cached' in result, false)
  }
})

test('HTTP 200 的 {ok:false,error} 同样保留 kind/message（不带 status）', async () => {
  const client = createOnlineApiClient({
    fetchImpl: async () =>
      jsonResponse({ ok: false, error: { kind: 'invalid', message: '参数有误' } }, 200),
  })
  assert.deepEqual(await client.overview(), {
    ok: false,
    error: { kind: 'invalid', message: '参数有误' },
  })
})

test('非 JSON / 无 envelope 归为 server，fetch 抛异常归为 network', async () => {
  const htmlClient = createOnlineApiClient({
    fetchImpl: async () => new Response('<html>502 Bad Gateway</html>', { status: 502 }),
  })
  assert.deepEqual(await htmlClient.overview(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（502）', status: 502 },
  })

  const okHtmlClient = createOnlineApiClient({
    fetchImpl: async () => new Response('<html>oops</html>', { status: 200 }),
  })
  assert.deepEqual(await okHtmlClient.overview(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（200）', status: 200 },
  })

  const noEnvelopeClient = createOnlineApiClient({
    fetchImpl: async () => jsonResponse({ hello: 'world' }, 200),
  })
  assert.deepEqual(await noEnvelopeClient.overview(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（200）', status: 200 },
  })

  const missingFieldClient = createOnlineApiClient({
    fetchImpl: async () => jsonResponse({ ok: true, meta: META }, 200),
  })
  assert.deepEqual(await missingFieldClient.overview(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（200）', status: 200 },
  })

  const networkClient = createOnlineApiClient({
    fetchImpl: async () => {
      throw new Error('socket hang up')
    },
  })
  const network = await networkClient.overview()
  assert.deepEqual(network, {
    ok: false,
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal('status' in network.error, false)
  assert.equal('cached' in network, false)
})

test('45s 新鲜期：age=44999 命中缓存不发请求，age=45000 重新取数', async () => {
  let now = 1_000_000
  let version = 0
  const calls = []
  const client = createOnlineApiClient({
    fetchImpl: async (url) => {
      calls.push(String(url))
      version += 1
      return jsonResponse({
        ok: true,
        overview: { ...OVERVIEW, activePlanets: version },
        meta: META,
      })
    },
    now: () => now,
  })

  const first = await client.overview()
  assert.equal(first.ok, true)
  assert.equal(first.overview.activePlanets, 1)

  now += 44_999
  const hit = await withLogs(() => client.overview())
  assert.equal(calls.length, 1)
  assert.equal(hit.value.overview.activePlanets, 1)
  const cacheHit = logLines(hit.lines, 'online.client.cache.hit')
  assert.equal(cacheHit.length, 1)
  assert.equal(cacheHit[0].level, 'info')
  assert.match(cacheHit[0].line, /section=overview/)
  assert.match(cacheHit[0].line, /ageMs=44999/)
  assert.equal(logLines(hit.lines, 'online.client.request').length, 0)

  now += 1
  const refetched = await withLogs(() => client.overview())
  assert.equal(calls.length, 2)
  assert.equal(refetched.value.overview.activePlanets, 2)
  const requests = logLines(refetched.lines, 'online.client.request')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].level, 'info')
  assert.match(requests[0].line, /section=overview/)
  assert.match(requests[0].line, /refresh=false/)
  assert.match(requests[0].line, /fromCache=false/)
})

test('refresh 绕过新鲜期、带 refresh=1 并替换缓存，且日志标记 refresh=true', async () => {
  let now = 0
  let version = 0
  const calls = []
  const client = createOnlineApiClient({
    fetchImpl: async (url) => {
      calls.push(String(url))
      version += 1
      return jsonResponse({ ok: true, overview: { ...OVERVIEW, activePlanets: version }, meta: META })
    },
    now: () => now,
  })

  await client.overview()
  now = 1000
  const refreshed = await withLogs(() => client.overview({ refresh: true }))
  assert.equal(calls.length, 2)
  assert.equal(calls[1], '/petit-planet/api/online/overview?refresh=1')
  assert.equal(refreshed.value.overview.activePlanets, 2)
  const requests = logLines(refreshed.lines, 'online.client.request')
  assert.equal(requests.length, 1)
  assert.match(requests[0].line, /section=overview/)
  assert.match(requests[0].line, /refresh=true/)

  now = 2000
  const hit = await client.overview()
  assert.equal(calls.length, 2)
  assert.equal(hit.overview.activePlanets, 2)
})

test('失败保留旧快照并附带 cached，刷新失败不覆盖缓存，失败记录 fetch.fail', async () => {
  let now = 0
  let mode = 'ok'
  let calls = 0
  const client = createOnlineApiClient({
    fetchImpl: async () => {
      calls += 1
      if (mode === 'network') throw new Error('down')
      if (mode === 'unavailable') {
        return jsonResponse(
          { ok: false, error: { kind: 'unavailable', message: '星布终端暂时无法访问' } },
          503,
        )
      }
      return jsonResponse({ ok: true, overview: OVERVIEW, meta: META })
    },
    now: () => now,
  })

  await client.overview()
  now = 1000
  mode = 'unavailable'
  const failed = await withLogs(() => client.overview({ refresh: true }))
  assert.equal(calls, 2)
  assert.deepEqual(failed.value, {
    ok: false,
    error: { kind: 'unavailable', message: '星布终端暂时无法访问', status: 503 },
    cached: { overview: OVERVIEW, meta: META },
  })
  const failLogs = logLines(failed.lines, 'online.client.fetch.fail')
  assert.equal(failLogs.length, 1)
  assert.equal(failLogs[0].level, 'warn')
  assert.match(failLogs[0].line, /section=overview/)
  assert.match(failLogs[0].line, /kind=unavailable/)
  assert.match(failLogs[0].line, /hasCached=true/)

  mode = 'ok'
  const hit = await client.overview()
  assert.equal(calls, 2)
  assert.equal(hit.ok, true)
  assert.deepEqual(hit.overview, OVERVIEW)

  now = 50_000
  mode = 'network'
  const failed2 = await withLogs(() => client.overview())
  assert.equal(calls, 3)
  assert.deepEqual(failed2.value, {
    ok: false,
    error: { kind: 'network', message: '无法连接到插件服务' },
    cached: { overview: OVERVIEW, meta: META },
  })
  assert.match(logLines(failed2.lines, 'online.client.fetch.fail')[0].line, /hasCached=true/)

  const cold = createOnlineApiClient({
    fetchImpl: async () => {
      throw new Error('no service')
    },
  })
  const coldResult = await withLogs(() => cold.overview())
  assert.deepEqual(coldResult.value, {
    ok: false,
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal('cached' in coldResult.value, false)
  const coldFails = logLines(coldResult.lines, 'online.client.fetch.fail')
  assert.equal(coldFails.length, 1)
  assert.match(coldFails[0].line, /kind=network/)
  assert.match(coldFails[0].line, /hasCached=false/)
})

test('缓存按板块键隔离：不同参数互不共享，星球码规范化为同一个键', async () => {
  const { fetchImpl, calls } = okFetch()
  const client = createOnlineApiClient({ fetchImpl, now: () => 0 })

  await client.market('小麦')
  await client.market('番茄')
  await client.market('小麦')
  await client.shops('xinggu:1')
  await client.shops('xinggu:2')
  await client.shops('xinggu:1')
  await client.consign('xinggu:1')
  await client.consign('xinggu:1')
  await client.blueprints({ query: 'x', page: 1 })
  await client.blueprints({ query: 'x', page: 2 })
  await client.blueprints({ query: 'x', page: 1 })
  await client.blueprint('b1')
  await client.blueprint('b2')
  await client.blueprint('b1')
  await client.planet(' abc12345 ')
  await client.planet('ABC12345')

  assert.equal(calls.length, 10)
})

test('同键并发请求合并（含 refresh），不同键不合并', async () => {
  const calls = []
  const gates = new Map()
  const fetchImpl = (url) => {
    const key = String(url)
    calls.push(key)
    const gate = deferred()
    gates.set(key, gate)
    return gate.promise
  }
  const client = createOnlineApiClient({ fetchImpl, now: () => 0 })

  const outcome = await withLogs(async () => {
    const overviewA = client.overview()
    const overviewB = client.overview()
    const overviewRefresh = client.overview({ refresh: true })
    assert.equal(calls.length, 1, '同键并发只应发一次请求')

    const market = client.market('小麦')
    const shops = client.shops('x')
    assert.equal(calls.length, 3, '不同键各自发请求')

    const [overviewUrl, marketUrl, shopsUrl] = calls
    gates.get(overviewUrl).resolve(jsonResponse(successPayload(overviewUrl)))
    gates.get(marketUrl).resolve(jsonResponse(successPayload(marketUrl)))
    gates.get(shopsUrl).resolve(jsonResponse(successPayload(shopsUrl)))

    const [a, b, refresh, m, s] = await Promise.all([
      overviewA,
      overviewB,
      overviewRefresh,
      market,
      shops,
    ])
    assert.deepEqual(a, { ok: true, overview: OVERVIEW, meta: META })
    assert.deepEqual(b, a)
    assert.deepEqual(refresh, a)
    assert.equal(m.ok, true)
    assert.equal(s.ok, true)
    return { calls: calls.length }
  })
  assert.equal(outcome.value.calls, 3)
  assert.equal(logLines(outcome.lines, 'online.client.request').length, 3)
})

test('items 不缓存、不加 refresh=1，失败不带 cached 且记录 hasCached=false', async () => {
  let calls = 0
  let fail = false
  const client = createOnlineApiClient({
    fetchImpl: async () => {
      calls += 1
      if (fail) {
        return jsonResponse(
          { ok: false, error: { kind: 'unavailable', message: '暂时不可用' } },
          503,
        )
      }
      return jsonResponse({ ok: true, total: 1, items: [ITEM], mapping: MAPPING })
    },
  })

  const first = await client.items({ query: '板栗木' })
  const second = await client.items({ query: '板栗木' })
  assert.equal(calls, 2)
  assert.deepEqual(first, { ok: true, total: 1, items: [ITEM], mapping: MAPPING })
  assert.deepEqual(second, first)

  fail = true
  const failed = await withLogs(() => client.items({ query: '板栗木' }))
  assert.equal(calls, 3)
  assert.deepEqual(failed.value, {
    ok: false,
    error: { kind: 'unavailable', message: '暂时不可用', status: 503 },
  })
  assert.equal('cached' in failed.value, false)
  assert.equal(logLines(failed.lines, 'online.client.cache.hit').length, 0)
  const failLogs = logLines(failed.lines, 'online.client.fetch.fail')
  assert.equal(failLogs.length, 1)
  assert.equal(failLogs[0].level, 'warn')
  assert.match(failLogs[0].line, /section=items/)
  assert.match(failLogs[0].line, /kind=unavailable/)
  assert.match(failLogs[0].line, /hasCached=false/)
  const requests = logLines(failed.lines, 'online.client.request')
  assert.equal(requests.length, 1)
  assert.match(requests[0].line, /section=items/)
  assert.match(requests[0].line, /refresh=false/)
})

test('日志不打印作物、查询词、蓝图 id 或星空码', async () => {
  const { lines } = await withLogs(async () => {
    const client = createOnlineApiClient({ fetchImpl: okFetch().fetchImpl, now: () => 0 })
    await client.market('秘密作物')
    await client.blueprints({ query: '秘密蓝图', page: 1 })
    await client.blueprint('secret-id')
    await client.planet('SECRET12')
    await client.items({ query: '秘密物品' })
  })
  assert.ok(lines.length >= 5)
  for (const entry of lines) {
    assert.equal(entry.line.includes('秘密作物'), false, entry.line)
    assert.equal(entry.line.includes('秘密蓝图'), false, entry.line)
    assert.equal(entry.line.includes('secret-id'), false, entry.line)
    assert.equal(entry.line.includes('SECRET12'), false, entry.line)
    assert.equal(entry.line.includes('秘密物品'), false, entry.line)
  }
})
