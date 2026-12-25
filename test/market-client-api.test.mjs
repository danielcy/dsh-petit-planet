// Behaviour checks for the client market API layer (好星友市集).
//
// market-api.ts is bundled to a temporary ESM file with esbuild and fetch is
// injected, so assertions cover exact plugin host request URLs, envelope
// unwrapping, in-memory last-success fallback and client logs. Fully offline.
//
// Run with: node --test test/market-client-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.market-api-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/market-api.ts')],
  outfile: join(tmpDir, 'market-api.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const { createMarketApiClient } = await import(pathToFileURL(join(tmpDir, 'market-api.mjs')).href)

const META = {
  fetchedAt: '2026-12-25T09:00:00.000Z',
  stale: false,
  warnings: [],
}

const ITEM = {
  itemId: '1001',
  name: '小麦',
  iconUrl: 'https://example.invalid/wheat.png',
  price: 120,
  priceMultiplier: null,
  categoryName: '作物',
  categoryL1: '1',
  categoryL2: '2',
}

const COUNTDOWN = {
  remainSeconds: 3600,
  refreshStart: '2026-12-25T08:00:00.000Z',
  refreshEnd: '2026-12-25T10:00:00.000Z',
  serverTime: '2026-12-25T09:00:00.000Z',
}

const VISIT = { available: true, code: 'ABCD1234', remainSeconds: 1800 }

const HOME = {
  player: {
    uid: '12345',
    nickname: '星友',
    avatar: 'https://example.invalid/avatar.png',
  },
  crops: [ITEM],
  seeds: [{ ...ITEM, itemId: '1002', name: '小麦种子' }],
  goods: [],
  countdowns: { crop: COUNTDOWN, seed: COUNTDOWN, goods: COUNTDOWN, weekly: COUNTDOWN },
  visitCode: VISIT,
  timezone: 'Asia/Shanghai',
  flags: { cropPriceFromMuip: false, cropPriceFromMarketPool: true },
  lastSaveTime: '2026-12-25T08:30:00.000Z',
  meta: META,
}

const LIST_ENTRY = {
  publishId: 'p1',
  batchId: 'b1',
  publisher: {
    uid: '54321',
    nickname: '卖家',
    avatar: 'https://example.invalid/seller.png',
  },
  item: ITEM,
  visitCode: VISIT,
  stalePeriod: { remainSeconds: 600, expireAt: '2026-12-25T09:10:00.000Z' },
}

const LIST = {
  type: 'Crop',
  entries: [LIST_ENTRY],
  pageSize: 10,
  curBatchId: 'b1',
  prevBatchId: null,
  curRefreshEndTime: '2026-12-25T10:00:00.000Z',
  meta: META,
}

const OPTIONS = {
  type: 'Crop',
  items: [{ itemId: '1001', name: '小麦' }],
  offset: 10,
  hasMore: true,
  meta: META,
}

const PREVIEW = {
  planId: 'plan-1',
  expiresAt: '2026-12-25T09:10:00.000Z',
  withVisitCode: true,
  shareSanha: true,
  code: 'ABCD1234',
  targets: [
    { id: 'official-crops', label: '官方菜市（作物）', available: true, count: 1, names: ['小麦'] },
    {
      id: 'xbgdtool',
      label: '星布终端（菜价/种子/商店）',
      available: false,
      reason: '星布终端今日菜市暂未更新',
      count: 0,
      names: [],
      counts: { prices: 0, seeds: 0, shop: 0 },
    },
  ],
  skipped: [{ name: '神秘物品', type: 'good', reason: '物品未映射' }],
  warnings: ['发布到星布终端可能同步到星光小站（shareSanha 默认开启）'],
}

const RESULTS = [
  {
    id: 'official-crops',
    label: '官方菜市（作物）',
    status: 'success',
    message: '已发布 1 条',
    counts: { prices: 1, seeds: 0, shop: 0 },
    remoteIds: ['9001', '8001'],
  },
  {
    id: 'xbgdtool',
    label: '星布终端（菜价/种子/商店）',
    status: 'failed',
    message: '星布终端未发布',
  },
]

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function routeOf(url) {
  const path = new URL(String(url), 'http://localhost').pathname
  const marker = '/haoxingyou/'
  const index = path.indexOf(marker)
  return index >= 0 ? path.slice(index + marker.length) : path
}

function defaultSuccess(url) {
  const parsed = new URL(String(url), 'http://localhost')
  switch (routeOf(url)) {
    case 'home':
      return { ok: true, home: HOME }
    case 'list':
      return { ok: true, list: { ...LIST, type: parsed.searchParams.get('type') } }
    case 'options':
      return { ok: true, options: { ...OPTIONS, type: parsed.searchParams.get('type') } }
    case 'publish/preview':
      return { ok: true, preview: PREVIEW }
    case 'publish':
      return { ok: true, results: RESULTS }
    default:
      throw new Error(`unexpected url ${url}`)
  }
}

function okFetch(calls = []) {
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    return jsonResponse(defaultSuccess(url))
  }
  return { fetchImpl, calls }
}

test('URL/方法/头/体：只走 /haoxingyou/*，refresh=1 按需附加，查询编码，POST JSON', async () => {
  const { fetchImpl, calls } = okFetch()
  const client = createMarketApiClient({ fetchImpl, baseUrl: '/custom/api/' })

  await client.home()
  await client.home({ refresh: true })
  await client.list({ type: 'Crop' })
  await client.list({ type: 'Seed', filterItemId: 7, refresh: true })
  await client.options({ type: 'Goods' })
  await client.options({ type: 'Crop', query: 'A B&c', offset: 20, refresh: true })
  await client.previewPublish()
  await client.publish({ planId: 'plan 1' })
  await client.publish({ planId: 'plan-2', targets: ['official-crops', 'xbgdtool'] })

  assert.deepEqual(
    calls.map((call) => call.url),
    [
      '/custom/api/haoxingyou/home',
      '/custom/api/haoxingyou/home?refresh=1',
      '/custom/api/haoxingyou/list?type=Crop&filterItemId=0',
      '/custom/api/haoxingyou/list?type=Seed&filterItemId=7&refresh=1',
      '/custom/api/haoxingyou/options?type=Goods&q=&offset=0',
      '/custom/api/haoxingyou/options?type=Crop&q=A%20B%26c&offset=20&refresh=1',
      '/custom/api/haoxingyou/publish/preview',
      '/custom/api/haoxingyou/publish',
      '/custom/api/haoxingyou/publish',
    ],
  )

  for (const call of calls) {
    assert.equal(call.url.startsWith('/custom/api/haoxingyou/'), true, call.url)
    assert.equal(call.url.includes('mihoyo'), false, call.url)
    assert.equal(call.url.includes('xbgdtool.com'), false, call.url)
    assert.equal(call.init.credentials, 'same-origin')
  }

  for (const call of calls.slice(0, 6)) {
    assert.equal(call.init.method, undefined)
    assert.equal(call.init.body, undefined)
    assert.equal(call.init.headers, undefined)
  }

  const preview = calls[6]
  assert.equal(preview.init.method, 'POST')
  assert.deepEqual(preview.init.headers, { 'Content-Type': 'application/json' })
  assert.equal(preview.init.body, '{}')

  const publish = calls[7]
  assert.equal(publish.init.method, 'POST')
  assert.deepEqual(publish.init.headers, { 'Content-Type': 'application/json' })
  assert.equal(publish.init.body, '{"planId":"plan 1"}')

  const targeted = calls[8]
  assert.equal(targeted.init.method, 'POST')
  assert.deepEqual(targeted.init.headers, { 'Content-Type': 'application/json' })
  assert.equal(
    targeted.init.body,
    '{"planId":"plan-2","targets":["official-crops","xbgdtool"]}',
  )
})

test('默认 baseUrl 使用宿主前缀并发往 /haoxingyou；成功 envelope 拆为 data 且 fromCache=false', async () => {
  const { fetchImpl, calls } = okFetch()
  const client = createMarketApiClient({ fetchImpl })

  assert.deepEqual(await client.home(), { ok: true, data: HOME, fromCache: false })
  assert.deepEqual(await client.list({ type: 'Crop' }), {
    ok: true,
    data: { ...LIST, type: 'Crop' },
    fromCache: false,
  })
  assert.deepEqual(await client.options({ type: 'Seed', query: '小麦' }), {
    ok: true,
    data: { ...OPTIONS, type: 'Seed' },
    fromCache: false,
  })
  assert.deepEqual(await client.previewPublish(), {
    ok: true,
    data: PREVIEW,
    fromCache: false,
  })
  assert.deepEqual(await client.publish({ planId: 'plan-1' }), {
    ok: true,
    data: { results: RESULTS },
    fromCache: false,
  })

  assert.equal(calls[0].url, '/petit-planet/api/haoxingyou/home')
  assert.equal(calls[1].url, '/petit-planet/api/haoxingyou/list?type=Crop&filterItemId=0')
})

test('非 2xx 的 error envelope 保留 kind/message 与 auth 字段，不泄露额外字段', async () => {
  const cases = [
    {
      status: 401,
      error: {
        kind: 'auth',
        message: '绑定已失效，请重新绑定',
        needsBinding: true,
        reason: 'expired',
        retcode: -100,
        token: 'SECRET_TOKEN',
        cookie: 'e_hyg_token=SECRET_COOKIE',
      },
      expected: {
        kind: 'auth',
        message: '绑定已失效，请重新绑定',
        needsBinding: true,
        reason: 'expired',
      },
      call: (client) => client.home(),
    },
    {
      status: 400,
      error: { kind: 'invalid', message: '参数有误', needsBinding: true, reason: 'unbound' },
      expected: { kind: 'invalid', message: '参数有误' },
      call: (client) => client.list({ type: 'Crop' }),
    },
    {
      status: 404,
      error: { kind: 'not-found', message: '发布计划不存在，请重新预览' },
      expected: { kind: 'not-found', message: '发布计划不存在，请重新预览' },
      call: (client) =>
        client.publish({ planId: 'missing' }).then((result) => result),
    },
    {
      status: 409,
      error: { kind: 'conflict', message: '市集数据已变化，请重新预览后再发布' },
      expected: { kind: 'conflict', message: '市集数据已变化，请重新预览后再发布' },
      call: (client) => client.previewPublish(),
    },
    {
      status: 503,
      error: { kind: 'unavailable', message: '好星友市集官方适配已停用' },
      expected: { kind: 'unavailable', message: '好星友市集官方适配已停用' },
      call: (client) => client.options({ type: 'Goods' }),
    },
    {
      status: 500,
      error: { kind: 'server', message: '插件内部错误', stack: 'at secret' },
      expected: { kind: 'server', message: '插件内部错误' },
      call: (client) => client.home(),
    },
  ]

  for (const entry of cases) {
    const client = createMarketApiClient({
      fetchImpl: async () => jsonResponse({ ok: false, error: entry.error }, entry.status),
    })
    const result = await entry.call(client)
    assert.deepEqual(result, { ok: false, error: entry.expected })
    assert.equal('status' in result.error, false, 'client error must not expose status')
    assert.equal('retcode' in result.error, false)
    assert.equal('token' in result.error, false)
    assert.equal('cookie' in result.error, false)
  }
})

test('auth 错误始终带 needsBinding=true，缺失时按 kind/status 补可读中文文案', async () => {
  const authClient = createMarketApiClient({
    fetchImpl: async () =>
      jsonResponse(
        { ok: false, error: { kind: 'auth', message: '请先绑定账号', reason: 'unbound' } },
        401,
      ),
  })
  assert.deepEqual(await authClient.home(), {
    ok: false,
    error: { kind: 'auth', message: '请先绑定账号', needsBinding: true, reason: 'unbound' },
  })

  const weirdReasonClient = createMarketApiClient({
    fetchImpl: async () =>
      jsonResponse(
        { ok: false, error: { kind: 'auth', message: '  ', needsBinding: true, reason: 'bogus' } },
        401,
      ),
  })
  assert.deepEqual(await weirdReasonClient.home(), {
    ok: false,
    error: { kind: 'auth', message: '绑定信息已失效，请重新绑定', needsBinding: true },
  })

  const unknownKindClient = createMarketApiClient({
    fetchImpl: async () =>
      jsonResponse({ ok: false, error: { kind: 'mystery', message: '未知错误', status: 418 } }, 500),
  })
  assert.deepEqual(await unknownKindClient.home(), {
    ok: false,
    error: { kind: 'server', message: '未知错误' },
  })

  const emptyServerClient = createMarketApiClient({
    fetchImpl: async () => jsonResponse({ ok: false, error: { kind: 'server', message: '' } }, 500),
  })
  assert.deepEqual(await emptyServerClient.home(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（500）' },
  })
})

test('非 2xx 非 JSON 或缺 error 时按 HTTP 状态合成错误（401/400/404/409/503/其它）', async () => {
  const cases = [
    {
      status: 401,
      response: () => new Response('<html>unauthorized</html>', { status: 401 }),
      expected: { kind: 'auth', message: '绑定信息已失效，请重新绑定', needsBinding: true },
    },
    {
      status: 400,
      response: () => jsonResponse({ ok: false }, 400),
      expected: { kind: 'invalid', message: '请求参数有误' },
    },
    {
      status: 404,
      response: () => new Response('not found', { status: 404 }),
      expected: { kind: 'not-found', message: '未找到请求的数据' },
    },
    {
      status: 409,
      response: () => new Response('<html>conflict</html>', { status: 409 }),
      expected: { kind: 'conflict', message: '数据已发生变化，请刷新后重试' },
    },
    {
      status: 503,
      response: () => new Response('down', { status: 503 }),
      expected: { kind: 'unavailable', message: '服务暂时不可用，请稍后重试' },
    },
    {
      status: 502,
      response: () => new Response('<html>bad gateway</html>', { status: 502 }),
      expected: { kind: 'server', message: '请求失败（502）' },
    },
    {
      status: 500,
      response: () => jsonResponse({ hello: 'world' }, 500),
      expected: { kind: 'server', message: '请求失败（500）' },
    },
  ]

  for (const entry of cases) {
    const client = createMarketApiClient({ fetchImpl: async () => entry.response() })
    const result = await client.home()
    assert.deepEqual(result, { ok: false, error: entry.expected }, `status ${entry.status}`)
  }
})

test('HTTP 200 的 {ok:false,error} 透传错误；非 JSON/缺字段/畸形成功响应归为 server', async () => {
  const envelopeClient = createMarketApiClient({
    fetchImpl: async () =>
      jsonResponse({ ok: false, error: { kind: 'invalid', message: '参数有误' } }, 200),
  })
  assert.deepEqual(await envelopeClient.home(), {
    ok: false,
    error: { kind: 'invalid', message: '参数有误' },
  })

  const missingErrorClient = createMarketApiClient({
    fetchImpl: async () => jsonResponse({ ok: false }, 200),
  })
  assert.deepEqual(await missingErrorClient.home(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（200）' },
  })

  const nonJsonClient = createMarketApiClient({
    fetchImpl: async () => new Response('<html>oops</html>', { status: 200 }),
  })
  assert.deepEqual(await nonJsonClient.home(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（200）' },
  })

  const arrayClient = createMarketApiClient({
    fetchImpl: async () => jsonResponse([], 200),
  })
  assert.deepEqual(await arrayClient.home(), {
    ok: false,
    error: { kind: 'server', message: '请求失败（200）' },
  })

  const malformed = [
    { call: (client) => client.home(), body: { ok: true } },
    { call: (client) => client.home(), body: { ok: true, home: null } },
    { call: (client) => client.home(), body: { ok: true, home: { ...HOME, meta: undefined } } },
    { call: (client) => client.list({ type: 'Crop' }), body: { ok: true, list: { ...LIST, meta: [] } } },
    { call: (client) => client.options({ type: 'Crop' }), body: { ok: true, options: 'nope' } },
    { call: (client) => client.previewPublish(), body: { ok: true, preview: { ...PREVIEW, planId: 12 } } },
    { call: (client) => client.previewPublish(), body: { ok: true, preview: { ...PREVIEW, targets: null } } },
    { call: (client) => client.publish({ planId: 'p' }), body: { ok: true, results: {} } },
  ]
  for (const entry of malformed) {
    const client = createMarketApiClient({
      fetchImpl: async () => jsonResponse(entry.body, 200),
    })
    assert.deepEqual(await entry.call(client), {
      ok: false,
      error: { kind: 'server', message: '请求失败（200）' },
    })
  }
})

test('fetch 抛错或缺 fetch 可用归为 unavailable「网络请求失败，请稍后重试」，不带 status', async () => {
  const throwingClient = createMarketApiClient({
    fetchImpl: async () => {
      throw new Error('socket hang up')
    },
  })
  const thrown = await throwingClient.home()
  assert.deepEqual(thrown, {
    ok: false,
    error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  })
  assert.equal('status' in thrown.error, false)

  const origFetch = globalThis.fetch
  try {
    globalThis.fetch = undefined
    const noFetchClient = createMarketApiClient()
    assert.deepEqual(await noFetchClient.home(), {
      ok: false,
      error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
    })
    assert.deepEqual(await noFetchClient.previewPublish(), {
      ok: false,
      error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
    })
  } finally {
    globalThis.fetch = origFetch
  }
})

function scriptedFetch(steps) {
  const calls = []
  let index = 0
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    const step = steps[index]
    index += 1
    if (step === undefined) throw new Error(`unexpected fetch #${index}: ${url}`)
    if (typeof step === 'function') return step(url, init)
    if (step instanceof Error) throw step
    if (step instanceof Response) return step
    return jsonResponse(step)
  }
  return { fetchImpl, calls }
}

async function withLogs(run, { enabled = true } = {}) {
  const lines = []
  const hadFlag = Object.prototype.hasOwnProperty.call(globalThis, '__PETIT_PLANET_LOG__')
  const prevFlag = globalThis.__PETIT_PLANET_LOG__
  const hadNodeEnv = Object.prototype.hasOwnProperty.call(process.env, 'NODE_ENV')
  const prevNodeEnv = process.env.NODE_ENV
  const origInfo = console.info
  const origWarn = console.warn
  const origError = console.error
  if (enabled) {
    globalThis.__PETIT_PLANET_LOG__ = true
  } else {
    delete globalThis.__PETIT_PLANET_LOG__
    process.env.NODE_ENV = 'test'
  }
  console.info = (line) => lines.push({ level: 'info', line: String(line) })
  console.warn = (line) => lines.push({ level: 'warn', line: String(line) })
  console.error = (line) => lines.push({ level: 'error', line: String(line) })
  try {
    const value = await run()
    return { value, lines }
  } finally {
    if (hadFlag) globalThis.__PETIT_PLANET_LOG__ = prevFlag
    else delete globalThis.__PETIT_PLANET_LOG__
    if (hadNodeEnv) process.env.NODE_ENV = prevNodeEnv
    else delete process.env.NODE_ENV
    console.info = origInfo
    console.warn = origWarn
    console.error = origError
  }
}

function logLines(lines, event) {
  return lines.filter((entry) => entry.line.includes(`event=${event} `))
}

test('成功写入缓存；网络/503/server/解析失败回退 stale，保留 fetchedAt 并追加 warning', async () => {
  const F1 = '2026-12-25T09:00:00.000Z'
  const F2 = '2026-12-25T09:05:00.000Z'
  const F3 = '2026-12-25T09:10:00.000Z'
  const home1 = { ...HOME, meta: { fetchedAt: F1, stale: false, warnings: [] } }
  const home2 = {
    ...HOME,
    meta: {
      fetchedAt: F2,
      stale: false,
      warnings: [{ kind: 'server', message: '宿主提示' }],
    },
  }
  const home3 = { ...HOME, meta: { fetchedAt: F3, stale: false, warnings: [] } }
  const { fetchImpl, calls } = scriptedFetch([
    { ok: true, home: home1 },
    new Error('socket hang up'),
    { ok: true, home: home2 },
    () =>
      jsonResponse(
        { ok: false, error: { kind: 'server', message: '插件内部错误' } },
        500,
      ),
    () => new Response('<html>oops</html>', { status: 200 }),
    { ok: true, home: home3 },
  ])
  const client = createMarketApiClient({ fetchImpl })

  const first = await client.home()
  assert.deepEqual(first, { ok: true, data: home1, fromCache: false })

  const network = await client.home()
  assert.equal(network.ok, true)
  assert.equal(network.fromCache, true)
  assert.equal(network.data.meta.fetchedAt, F1)
  assert.equal(network.data.meta.stale, true)
  assert.deepEqual(network.data.meta.warnings, [
    { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  ])
  assert.equal(network.data.player.uid, HOME.player.uid)
  assert.equal(first.data.meta.stale, false, 'fallback must not mutate cached success')

  const second = await client.home()
  assert.deepEqual(second, { ok: true, data: home2, fromCache: false })

  const server = await client.home()
  assert.equal(server.ok, true)
  assert.equal(server.fromCache, true)
  assert.deepEqual(server.data.meta, {
    fetchedAt: F2,
    stale: true,
    warnings: [
      { kind: 'server', message: '宿主提示' },
      { kind: 'server', message: '插件内部错误' },
    ],
  })

  const parse = await client.home()
  assert.equal(parse.ok, true)
  assert.equal(parse.fromCache, true)
  assert.deepEqual(parse.data.meta, {
    fetchedAt: F2,
    stale: true,
    warnings: [
      { kind: 'server', message: '宿主提示' },
      { kind: 'server', message: '请求失败（200）' },
    ],
  })

  const third = await client.home()
  assert.deepEqual(third, { ok: true, data: home3, fromCache: false })
  assert.equal(calls.length, 6)
  for (const call of calls) {
    const url = new URL(String(call.url), 'http://localhost')
    assert.equal(url.searchParams.has('refresh'), false, call.url)
  }
})

test('auth 失败回退 stale，warning 保留 needsBinding/reason；refresh=true 带 refresh=1', async () => {
  const cached = {
    ...LIST,
    meta: {
      fetchedAt: '2026-12-25T09:00:00.000Z',
      stale: false,
      warnings: [{ kind: 'unavailable', message: '旧警告' }],
    },
  }
  const { fetchImpl, calls } = scriptedFetch([
    { ok: true, list: cached },
    () =>
      jsonResponse(
        {
          ok: false,
          error: {
            kind: 'auth',
            message: '绑定已失效',
            needsBinding: true,
            reason: 'expired',
            token: 'SECRET_TOKEN',
          },
        },
        401,
      ),
  ])
  const client = createMarketApiClient({ fetchImpl })

  const first = await client.list({ type: 'Crop', filterItemId: 2 })
  assert.deepEqual(first, { ok: true, data: cached, fromCache: false })

  const second = await client.list({ type: 'Crop', filterItemId: 2, refresh: true })
  assert.equal(calls[1].url.includes('refresh=1'), true)
  assert.equal(calls[1].url.includes('filterItemId=2'), true)
  assert.deepEqual(second, {
    ok: true,
    fromCache: true,
    data: {
      ...cached,
      meta: {
        fetchedAt: '2026-12-25T09:00:00.000Z',
        stale: true,
        warnings: [
          { kind: 'unavailable', message: '旧警告' },
          {
            kind: 'auth',
            message: '绑定已失效',
            needsBinding: true,
            reason: 'expired',
          },
        ],
      },
    },
  })
})

test('缓存按 key 隔离：list(type+filterItemId) 与 options(type+query+offset) 互不混用', async () => {
  const listCrop = {
    ...LIST,
    type: 'Crop',
    entries: [{ ...LIST_ENTRY, publishId: 'crop-1' }],
  }
  const listSeed = {
    ...LIST,
    type: 'Seed',
    entries: [{ ...LIST_ENTRY, publishId: 'seed-1' }],
  }
  const opt1 = {
    ...OPTIONS,
    type: 'Crop',
    offset: 0,
    items: [{ itemId: '1', name: '苹果' }],
  }
  const opt2 = {
    ...OPTIONS,
    type: 'Crop',
    offset: 10,
    items: [{ itemId: '2', name: '苹果' }],
  }
  const opt3 = {
    ...OPTIONS,
    type: 'Crop',
    offset: 0,
    items: [{ itemId: '3', name: '香蕉' }],
  }
  const { fetchImpl, calls } = scriptedFetch([
    { ok: true, list: listCrop },
    { ok: true, list: listSeed },
    { ok: true, options: opt1 },
    { ok: true, options: opt2 },
    { ok: true, options: opt3 },
    new Error('offline'),
    new Error('offline'),
    new Error('offline'),
    new Error('offline'),
    new Error('offline'),
    new Error('offline'),
    new Error('offline'),
  ])
  const client = createMarketApiClient({ fetchImpl })

  assert.equal((await client.list({ type: 'Crop', filterItemId: 1 })).fromCache, false)
  assert.equal((await client.list({ type: 'Seed', filterItemId: 1 })).fromCache, false)
  assert.equal(
    (await client.options({ type: 'Crop', query: '苹果', offset: 0 })).fromCache,
    false,
  )
  assert.equal(
    (await client.options({ type: 'Crop', query: '苹果', offset: 10 })).fromCache,
    false,
  )
  assert.equal(
    (await client.options({ type: 'Crop', query: '香蕉', offset: 0 })).fromCache,
    false,
  )

  const fc = await client.list({ type: 'Crop', filterItemId: 1 })
  const fs = await client.list({ type: 'Seed', filterItemId: 1 })
  const f1 = await client.options({ type: 'Crop', query: '苹果', offset: 0 })
  const f2 = await client.options({ type: 'Crop', query: '苹果', offset: 10 })
  const f3 = await client.options({ type: 'Crop', query: '香蕉', offset: 0 })
  assert.equal(fc.fromCache, true)
  assert.equal(fc.data.entries[0].publishId, 'crop-1')
  assert.equal(fs.fromCache, true)
  assert.equal(fs.data.entries[0].publishId, 'seed-1')
  assert.equal(f1.fromCache, true)
  assert.equal(f1.data.items[0].itemId, '1')
  assert.equal(f2.fromCache, true)
  assert.equal(f2.data.items[0].itemId, '2')
  assert.equal(f3.fromCache, true)
  assert.equal(f3.data.items[0].itemId, '3')
  for (const result of [fc, fs, f1, f2, f3]) {
    assert.equal(result.data.meta.stale, true)
    assert.equal(result.data.meta.fetchedAt, META.fetchedAt)
  }

  assert.deepEqual(await client.list({ type: 'Crop', filterItemId: 2 }), {
    ok: false,
    error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  })
  assert.deepEqual(await client.options({ type: 'Crop', query: '不存在', offset: 0 }), {
    ok: false,
    error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  })
  assert.equal(calls.length, 12)
})

test('invalid/not-found/conflict 永不回退 stale，缓存保留供后续可用失败使用', async () => {
  const home1 = {
    ...HOME,
    meta: { fetchedAt: '2026-12-25T09:00:00.000Z', stale: false, warnings: [] },
  }
  const { fetchImpl, calls } = scriptedFetch([
    { ok: true, home: home1 },
    () =>
      jsonResponse(
        { ok: false, error: { kind: 'invalid', message: '参数有误' } },
        400,
      ),
    () =>
      jsonResponse(
        { ok: false, error: { kind: 'not-found', message: '不存在' } },
        404,
      ),
    () =>
      jsonResponse(
        { ok: false, error: { kind: 'conflict', message: '冲突' } },
        409,
      ),
    new Error('offline'),
  ])
  const client = createMarketApiClient({ fetchImpl })
  await client.home()

  assert.deepEqual(await client.home(), {
    ok: false,
    error: { kind: 'invalid', message: '参数有误' },
  })
  assert.deepEqual(await client.home(), {
    ok: false,
    error: { kind: 'not-found', message: '不存在' },
  })
  assert.deepEqual(await client.home(), {
    ok: false,
    error: { kind: 'conflict', message: '冲突' },
  })

  const fallback = await client.home()
  assert.equal(fallback.ok, true)
  assert.equal(fallback.fromCache, true)
  assert.equal(fallback.data.meta.fetchedAt, '2026-12-25T09:00:00.000Z')
  assert.deepEqual(fallback.data.meta.warnings, [
    { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  ])
  assert.equal(calls.length, 5)
})

test('preview/publish 不缓存且失败不回退；invalidate 清空全部缓存', async () => {
  const { fetchImpl, calls } = scriptedFetch([
    { ok: true, home: HOME },
    { ok: true, list: LIST },
    { ok: true, preview: PREVIEW },
    () =>
      jsonResponse(
        { ok: false, error: { kind: 'unavailable', message: '官方适配停用' } },
        503,
      ),
    { ok: true, results: RESULTS },
    new Error('offline'),
    new Error('offline'),
  ])
  const client = createMarketApiClient({ fetchImpl })
  await client.home()
  await client.list({ type: 'Crop' })

  assert.deepEqual(await client.previewPublish(), {
    ok: true,
    data: PREVIEW,
    fromCache: false,
  })
  assert.deepEqual(await client.previewPublish(), {
    ok: false,
    error: { kind: 'unavailable', message: '官方适配停用' },
  })
  assert.deepEqual(await client.publish({ planId: 'p1' }), {
    ok: true,
    data: { results: RESULTS },
    fromCache: false,
  })
  assert.deepEqual(await client.publish({ planId: 'p1' }), {
    ok: false,
    error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  })

  client.invalidate()
  assert.deepEqual(await client.home(), {
    ok: false,
    error: { kind: 'unavailable', message: '网络请求失败，请稍后重试' },
  })
  assert.equal(calls.length, 7)
})

test('日志默认关闭时不输出任何 client 日志（成功、回退、失败、invalidate）', async () => {
  const { fetchImpl } = scriptedFetch([
    { ok: true, home: HOME },
    new Error('offline'),
    () =>
      jsonResponse(
        { ok: false, error: { kind: 'invalid', message: 'bad' } },
        400,
      ),
    { ok: true, list: LIST },
  ])
  const client = createMarketApiClient({ fetchImpl })
  const { lines } = await withLogs(
    async () => {
      await client.home()
      await client.home()
      await client.home()
      await client.list({ type: 'Crop' })
      client.invalidate()
      return 'done'
    },
    { enabled: false },
  )
  assert.deepEqual(lines, [])
})

test('request/error/cache 日志覆盖成功、回退、失败、清空，且不含查询、计划、token 或响应体', async () => {
  const secretQuery = '秘密关键词A B'
  const secretPlan = 'plan-secret-123'
  const home1 = {
    ...HOME,
    meta: { fetchedAt: '2026-12-25T09:00:00.000Z', stale: false, warnings: [] },
  }
  const { fetchImpl } = scriptedFetch([
    { ok: true, home: home1 },
    () =>
      jsonResponse(
        {
          ok: false,
          error: {
            kind: 'unavailable',
            message: 'SECRET_BODY 官方适配出错',
            token: 'SECRET_TOKEN',
          },
        },
        503,
      ),
    () =>
      jsonResponse(
        {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'SECRET_BAD 参数有误',
            cookie: 'SECRET_COOKIE',
          },
        },
        400,
      ),
    { ok: true, options: OPTIONS },
    { ok: true, preview: PREVIEW },
    () =>
      jsonResponse(
        {
          ok: false,
          error: {
            kind: 'conflict',
            message: 'SECRET_CONFLICT',
            planId: 'SECRET_PLAN',
          },
        },
        409,
      ),
    new Error('offline'),
  ])
  const client = createMarketApiClient({ fetchImpl })
  const { lines } = await withLogs(async () => {
    await client.home()
    await client.home()
    await client.list({ type: 'Crop', filterItemId: 5 })
    await client.options({ type: 'Crop', query: secretQuery, offset: 20 })
    await client.previewPublish()
    await client.publish({ planId: secretPlan })
    await client.options({
      type: 'Crop',
      query: secretQuery,
      offset: 20,
      refresh: true,
    })
    client.invalidate()
  })

  const requests = logLines(lines, 'market.client.request')
  assert.equal(requests.length, 7)
  const requestAt = (op, outcome) =>
    requests.find(
      (entry) =>
        entry.line.includes(`op=${op} `) && entry.line.includes(`outcome=${outcome} `),
    )
  const homeOk = requestAt('home', 'ok')
  assert.equal(homeOk.level, 'info')
  assert.match(
    homeOk.line,
    /event=market\.client\.request op=home refresh=false outcome=ok ms=\d+ fromCache=false$/,
  )
  const homeStale = requestAt('home', 'stale')
  assert.equal(homeStale.level, 'warn')
  assert.match(
    homeStale.line,
    /event=market\.client\.request op=home refresh=false outcome=stale ms=\d+ fromCache=true$/,
  )
  const listError = requestAt('list', 'error')
  assert.equal(listError.level, 'warn')
  assert.match(
    listError.line,
    /event=market\.client\.request op=list refresh=false outcome=error ms=\d+ fromCache=false$/,
  )
  const optionsOk = requestAt('options', 'ok')
  assert.equal(optionsOk.level, 'info')
  assert.match(
    optionsOk.line,
    /event=market\.client\.request op=options refresh=false outcome=ok ms=\d+ fromCache=false$/,
  )
  const previewOk = requestAt('preview', 'ok')
  assert.equal(previewOk.level, 'info')
  assert.match(
    previewOk.line,
    /event=market\.client\.request op=preview outcome=ok ms=\d+ fromCache=false$/,
  )
  assert.equal(previewOk.line.includes('refresh='), false)
  const publishError = requestAt('publish', 'error')
  assert.equal(publishError.level, 'warn')
  assert.match(
    publishError.line,
    /event=market\.client\.request op=publish outcome=error ms=\d+ fromCache=false$/,
  )
  assert.equal(publishError.line.includes('refresh='), false)
  const optionsStale = requests.filter(
    (entry) =>
      entry.line.includes('op=options ') &&
      entry.line.includes('refresh=true ') &&
      entry.line.includes('outcome=stale '),
  )
  assert.equal(optionsStale.length, 1)
  assert.equal(optionsStale[0].level, 'warn')
  assert.match(optionsStale[0].line, /fromCache=true$/)

  const errors = logLines(lines, 'market.client.error')
  assert.equal(errors.length, 4)
  for (const entry of errors) assert.equal(entry.level, 'warn')
  const errorFor = (op, kind) =>
    errors.find(
      (entry) =>
        entry.line.includes(`op=${op} `) && entry.line.includes(`kind=${kind}`),
    )
  assert.match(errorFor('home', 'unavailable').line, / status=503$/)
  assert.match(errorFor('list', 'invalid').line, / status=400$/)
  assert.match(errorFor('publish', 'conflict').line, / status=409$/)
  const networkError = errorFor('options', 'unavailable')
  assert.equal(networkError.line, '[petit-planet] event=market.client.error op=options kind=unavailable')

  const cacheLogs = logLines(lines, 'market.client.cache')
  assert.equal(cacheLogs.length, 8)
  const cacheByResult = (result) =>
    cacheLogs.filter((entry) => entry.line.includes(`result=${result}`))
  const stores = cacheByResult('store')
  const hits = cacheByResult('hit')
  const fallbacks = cacheByResult('fallback')
  const clears = cacheByResult('clear')
  assert.equal(stores.length, 2)
  assert.equal(hits.length, 2)
  assert.equal(fallbacks.length, 2)
  assert.equal(clears.length, 2)
  for (const entry of stores) assert.equal(entry.level, 'info')
  for (const entry of hits) assert.equal(entry.level, 'info')
  for (const entry of fallbacks) assert.equal(entry.level, 'warn')
  for (const entry of clears) assert.equal(entry.level, 'info')
  assert.ok(
    stores.some((entry) =>
      entry.line.endsWith(
        'event=market.client.cache op=options key=options:Crop:20:hasQuery=true result=store',
      ),
    ),
  )
  assert.ok(stores.some((entry) => entry.line.includes('op=home key=home result=store')))
  assert.ok(hits.some((entry) => entry.line.includes('op=home key=home result=hit')))
  assert.ok(
    fallbacks.some((entry) =>
      entry.line.includes('op=home key=home result=fallback'),
    ),
  )
  assert.ok(
    hits.some((entry) =>
      entry.line.includes('op=options key=options:Crop:20:hasQuery=true result=hit'),
    ),
  )
  assert.ok(
    clears.some((entry) => entry.line.includes('op=home key=home result=clear')),
  )
  assert.ok(
    clears.some((entry) =>
      entry.line.includes('op=options key=options:Crop:20:hasQuery=true result=clear'),
    ),
  )
  for (const entry of cacheLogs) {
    assert.equal(entry.line.includes('list:'), false)
  }

  const all = lines.map((entry) => entry.line).join('\n')
  for (const forbidden of [
    secretQuery,
    '秘密关键词',
    'A B',
    secretPlan,
    'plan-secret',
    'SECRET_TOKEN',
    'SECRET_COOKIE',
    'SECRET_BODY',
    'SECRET_BAD',
    'SECRET_CONFLICT',
    'SECRET_PLAN',
    '官方适配出错',
    '参数有误',
  ]) {
    assert.equal(all.includes(forbidden), false, `log leaked ${forbidden}`)
  }
})
