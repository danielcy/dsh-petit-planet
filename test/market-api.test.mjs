// Behaviour checks for the host 好星友市集 API router (src/host/market-api.js).
//
// The router is a pure request handler: this suite injects fake service and
// publish objects plus a spy logger, and never touches the network, binding or
// token state.
//
// Run with: node --test test/market-api.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createMarketRouter } from '../src/host/market-api.js'
import { configureLogMode } from '../src/host/log.js'

const META = {
  fetchedAt: '2026-12-25T00:00:00.000Z',
  stale: false,
  warnings: [],
}

const HOME = {
  player: { uid: '10001', nickname: '星', avatar: 'https://example.invalid/a.png' },
  crops: [],
  seeds: [],
  goods: [],
  countdowns: {},
  visitCode: { available: false, code: null, remainSeconds: 0 },
  timezone: 'Asia/Shanghai',
  flags: { cropPriceFromMuip: false, cropPriceFromMarketPool: false },
  lastSaveTime: null,
}

const LIST = {
  type: 'Crop',
  entries: [],
  pageSize: 10,
  curBatchId: 'batch-1',
  prevBatchId: null,
  curRefreshEndTime: null,
}

const OPTIONS = {
  type: 'Goods',
  items: [{ itemId: '1', name: '苹果' }],
  offset: 10,
  hasMore: false,
}

const PREVIEW = {
  planId: 'plan-1',
  expiresAt: '2026-12-25T01:00:00.000Z',
  withVisitCode: false,
  shareSanha: true,
  code: null,
  targets: [],
  skipped: [],
  warnings: ['w'],
}

function spyLog() {
  const calls = []
  const record = (level) => (event, fields) => calls.push({ level, event, fields })
  return {
    calls,
    info: record('info'),
    warn: record('warn'),
    error: record('error'),
    events(name) {
      return calls.filter((call) => call.event === name)
    },
  }
}

function makeRouter({ home, list, filterOptions, preview, publish, now } = {}) {
  const calls = { home: [], list: [], options: [], preview: 0, publish: [] }
  const log = spyLog()
  const service = {
    async home(opts) {
      calls.home.push(opts)
      return typeof home === 'function' ? home(opts) : (home ?? { data: HOME, meta: META })
    },
    async list(opts) {
      calls.list.push(opts)
      return typeof list === 'function' ? list(opts) : (list ?? { data: LIST, meta: META })
    },
    async filterOptions(opts) {
      calls.options.push(opts)
      return typeof filterOptions === 'function'
        ? filterOptions(opts)
        : (filterOptions ?? { data: OPTIONS, meta: META })
    },
  }
  const publisher = {
    async preview() {
      calls.preview += 1
      return typeof preview === 'function' ? preview() : (preview ?? PREVIEW)
    },
    async publish(input) {
      calls.publish.push(input)
      return typeof publish === 'function' ? publish(input) : (publish ?? { results: [] })
    },
  }
  const router = createMarketRouter({ service, publish: publisher, log, now })
  return { router, calls, log }
}

// --- read routes: happy paths -------------------------------------------------

test('GET home returns home with meta inside and logs an ok request', async () => {
  const { router, calls, log } = makeRouter()
  const result = await router({ method: 'GET', route: 'home', url: '' })

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, home: { ...HOME, meta: META } })
  assert.deepEqual(calls.home, [{ refresh: false }])

  const requests = log.events('market.api.request')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].level, 'info')
  assert.deepEqual(Object.keys(requests[0].fields).sort(), [
    'durationMs',
    'method',
    'outcome',
    'refresh',
    'route',
    'status',
  ])
  assert.equal(requests[0].fields.method, 'GET')
  assert.equal(requests[0].fields.route, 'home')
  assert.equal(requests[0].fields.status, 200)
  assert.equal(requests[0].fields.outcome, 'ok')
  assert.equal(requests[0].fields.refresh, false)
  assert.equal(typeof requests[0].fields.durationMs, 'number')
  assert.ok(requests[0].fields.durationMs >= 0)
  assert.equal(log.events('market.api.error').length, 0)
})

test('GET home accepts refresh=1 and refresh=true only', async () => {
  for (const refresh of ['1', 'true']) {
    const { router, calls } = makeRouter()
    await router({ method: 'GET', route: 'home', url: `home?refresh=${refresh}` })
    assert.deepEqual(calls.home, [{ refresh: true }])
  }
  for (const raw of ['0', 'yes', '', 'TRUE']) {
    const { router, calls } = makeRouter()
    await router({ method: 'GET', route: 'home', url: `home?refresh=${raw}` })
    assert.deepEqual(calls.home, [{ refresh: false }])
  }
})

test('stale home is a normal 200 and logged as outcome stale', async () => {
  const staleMeta = {
    fetchedAt: '2026-12-24T00:00:00.000Z',
    stale: true,
    warnings: [{ kind: 'unavailable', message: '市集服务暂时不可用' }],
  }
  const { router, log } = makeRouter({ home: { data: HOME, meta: staleMeta } })
  const result = await router({ method: 'GET', route: 'home', url: '' })

  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  assert.deepEqual(result.body.home.meta, staleMeta)
  const [request] = log.events('market.api.request')
  assert.equal(request.fields.outcome, 'stale')
  assert.equal(request.fields.status, 200)
  assert.equal(log.events('market.api.error').length, 0)
})

test('GET list validates type and parses filterItemId and refresh', async () => {
  const { router, calls } = makeRouter()
  const result = await router({
    method: 'GET',
    route: 'list',
    url: 'list?type=Seed&filterItemId=42&refresh=1',
  })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, list: { ...LIST, meta: META } })
  assert.deepEqual(calls.list, [{ type: 'Seed', filterItemId: 42, refresh: true }])
})

test('GET list defaults filterItemId to 0 and accepts a blank filterItemId', async () => {
  for (const url of ['list?type=Crop', 'list?type=Crop&filterItemId=']) {
    const { router, calls } = makeRouter()
    const result = await router({ method: 'GET', route: 'list', url })
    assert.equal(result.status, 200)
    assert.deepEqual(calls.list, [{ type: 'Crop', filterItemId: 0, refresh: false }])
  }
})

test('GET list parses URL and URLSearchParams forms', async () => {
  const url = new URL('http://127.0.0.1/haoxingyou/list?type=Goods&filterItemId=7&refresh=true')
  const first = makeRouter()
  await first.router({ method: 'GET', route: 'list', url })
  assert.deepEqual(first.calls.list, [{ type: 'Goods', filterItemId: 7, refresh: true }])

  const params = new URLSearchParams({ type: 'Seed', filterItemId: '3', refresh: '1' })
  const second = makeRouter()
  await second.router({ method: 'GET', route: 'list', url: params })
  assert.deepEqual(second.calls.list, [{ type: 'Seed', filterItemId: 3, refresh: true }])
})

test('GET options passes type/query/offset/refresh and no client limit', async () => {
  const { router, calls } = makeRouter()
  const result = await router({
    method: 'GET',
    route: 'options',
    url: 'options?type=Goods&q=%E8%8B%B9%E6%9E%9C&offset=20&refresh=true&limit=99',
  })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, options: { ...OPTIONS, meta: META } })
  assert.deepEqual(calls.options, [{ type: 'Goods', query: '苹果', offset: 20, refresh: true }])
  assert.equal(Object.hasOwn(calls.options[0], 'limit'), false)
})

test('GET options defaults query to empty string and offset to 0', async () => {
  const { router, calls } = makeRouter()
  await router({ method: 'GET', route: 'options', url: 'options?type=Crop' })
  assert.deepEqual(calls.options, [{ type: 'Crop', query: '', offset: 0, refresh: false }])
})

test('route tolerates a leading slash and the haoxingyou prefix', async () => {
  for (const route of ['/home', 'haoxingyou/home', '/haoxingyou/home']) {
    const { router, calls, log } = makeRouter()
    const result = await router({ method: 'GET', route, url: '' })
    assert.equal(result.status, 200)
    assert.deepEqual(calls.home, [{ refresh: false }])
    assert.equal(log.events('market.api.request')[0].fields.route, 'home')
  }
})

// --- validation, method, route ------------------------------------------------

test('method mismatch is invalid 400 and does not touch service or publish', async () => {
  const cases = [
    ['POST', 'home'],
    ['DELETE', 'list'],
    ['PUT', 'options'],
    ['GET', 'publish/preview'],
    ['GET', 'publish'],
  ]
  for (const [method, route] of cases) {
    const { router, calls, log } = makeRouter()
    const result = await router.handle({ method, route, url: '', body: {} })
    assert.equal(result.status, 400, `${method} ${route}`)
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.kind, 'invalid')
    assert.equal(typeof result.body.error.message, 'string')
    assert.ok(result.body.error.message.length > 0)
    assert.equal(calls.home.length + calls.list.length + calls.options.length, 0)
    assert.equal(calls.preview, 0)
    assert.equal(calls.publish.length, 0)
    const [request] = log.events('market.api.request')
    assert.equal(request.fields.status, 400)
    assert.equal(request.fields.outcome, 'error')
    const errors = log.events('market.api.error')
    assert.equal(errors.length, 1)
    assert.deepEqual(Object.keys(errors[0].fields).sort(), ['kind', 'route', 'status'])
    assert.equal(errors[0].fields.kind, 'invalid')
    assert.equal(errors[0].fields.status, 400)
  }
})

test('unknown subroute is not-found 404', async () => {
  for (const [method, route] of [
    ['GET', 'nope'],
    ['POST', 'publish/other'],
    ['GET', ''],
    ['POST', undefined],
  ]) {
    const { router, log } = makeRouter()
    const result = await router.handle({ method, route, url: '' })
    assert.equal(result.status, 404)
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.kind, 'not-found')
    const [request] = log.events('market.api.request')
    assert.equal(request.fields.status, 404)
    assert.equal(request.fields.outcome, 'error')
    assert.equal(log.events('market.api.error')[0].fields.kind, 'not-found')
  }
})

test('list rejects missing or unknown type before calling service', async () => {
  for (const url of ['list', 'list?type=', 'list?type=crop', 'list?type=Other']) {
    const { router, calls, log } = makeRouter()
    const result = await router.handle({ method: 'GET', route: 'list', url })
    assert.equal(result.status, 400, url)
    assert.equal(result.body.error.kind, 'invalid')
    assert.equal(calls.list.length, 0)
    assert.equal(log.events('market.api.error')[0].fields.kind, 'invalid')
  }
})

test('options rejects missing or unknown type before calling service', async () => {
  for (const url of ['options', 'options?type=', 'options?type=goods', 'options?type=Seed2']) {
    const { router, calls } = makeRouter()
    const result = await router.handle({ method: 'GET', route: 'options', url })
    assert.equal(result.status, 400, url)
    assert.equal(result.body.error.kind, 'invalid')
    assert.equal(calls.options.length, 0)
  }
})

test('list rejects malformed filterItemId', async () => {
  for (const raw of ['abc', '-1', '1.5', '1e3', '%20', '99999999999999999999']) {
    const { router, calls } = makeRouter()
    const result = await router.handle({
      method: 'GET',
      route: 'list',
      url: `list?type=Crop&filterItemId=${raw}`,
    })
    assert.equal(result.status, 400, raw)
    assert.equal(result.body.error.kind, 'invalid')
    assert.equal(calls.list.length, 0)
  }
})

test('list accepts filterItemId=0 and leading zeros as non-negative integers', async () => {
  for (const [raw, expected] of [['0', 0], ['007', 7]]) {
    const { router, calls } = makeRouter()
    const result = await router.handle({
      method: 'GET',
      route: 'list',
      url: `list?type=Crop&filterItemId=${raw}`,
    })
    assert.equal(result.status, 200)
    assert.equal(calls.list[0].filterItemId, expected)
  }
})

test('options rejects malformed offset', async () => {
  for (const raw of ['abc', '-1', '2.5', '', '%20', '99999999999999999999']) {
    const { router, calls } = makeRouter()
    const result = await router.handle({
      method: 'GET',
      route: 'options',
      url: `options?type=Crop&offset=${raw}`,
    })
    assert.equal(result.status, 400, raw)
    assert.equal(result.body.error.kind, 'invalid')
    assert.equal(calls.options.length, 0)
  }
})

test('validation errors never log query values', async () => {
  const { router, log } = makeRouter()
  await router.handle({ method: 'GET', route: 'options', url: 'options?type=Crop&q=SECRETQ&offset=x' })
  const text = JSON.stringify(log.calls)
  assert.equal(text.includes('SECRETQ'), false)
})

// --- publish endpoints --------------------------------------------------------

function publishResults(overrides = {}) {
  return {
    results: [
      {
        id: 'official-crops',
        label: '官方菜市（作物）',
        status: 'success',
        message: 'ok',
        counts: { published: 2 },
      },
      {
        id: 'xbgdtool',
        label: '星布终端（菜价/种子/商店）',
        status: 'failed',
        message: '星布终端拒绝了请求',
      },
      ...(overrides.extra ?? []),
    ],
  }
}

test('POST publish/preview returns the preview object and does not log a publish summary', async () => {
  const { router, calls, log } = makeRouter()
  const result = await router.handle({ method: 'POST', route: 'publish/preview', url: '', body: {} })

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, preview: PREVIEW })
  assert.equal(calls.preview, 1)
  const [request] = log.events('market.api.request')
  assert.equal(request.fields.method, 'POST')
  assert.equal(request.fields.route, 'publish/preview')
  assert.equal(request.fields.status, 200)
  assert.equal(request.fields.outcome, 'ok')
  assert.equal(request.fields.refresh, false)
  assert.equal(log.events('market.api.publish').length, 0)
  assert.equal(log.events('market.api.error').length, 0)
})

test('publish endpoints reject a missing or non-object body', async () => {
  for (const route of ['publish/preview', 'publish']) {
    for (const body of [undefined, null, [], 'text', 42, true]) {
      const { router, calls, log } = makeRouter()
      const result = await router.handle({ method: 'POST', route, url: '', body })
      assert.equal(result.status, 400, `${route} ${JSON.stringify(body)}`)
      assert.equal(result.body.ok, false)
      assert.equal(result.body.error.kind, 'invalid')
      assert.equal(calls.preview, 0)
      assert.equal(calls.publish.length, 0)
      assert.equal(log.events('market.api.error')[0].fields.kind, 'invalid')
      assert.equal(log.events('market.api.publish').length, 0)
    }
  }
})

test('POST publish forwards planId and explicit targets and returns 200 with partial results', async () => {
  const { router, calls, log } = makeRouter({ publish: publishResults() })
  const result = await router.handle({
    method: 'POST',
    route: 'publish',
    url: '',
    body: { planId: 'plan-1', targets: ['official-crops', 'xbgdtool'] },
  })

  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true, results: publishResults().results })
  assert.deepEqual(calls.publish, [{ planId: 'plan-1', targets: ['official-crops', 'xbgdtool'] }])

  const publishLogs = log.events('market.api.publish')
  assert.equal(publishLogs.length, 1)
  assert.equal(publishLogs[0].level, 'info')
  assert.deepEqual(publishLogs[0].fields, {
    planId: 'plan-1',
    selectedTargets: ['official-crops', 'xbgdtool'],
    resultCount: 2,
    failed: 1,
    unknown: 0,
  })
  const [request] = log.events('market.api.request')
  assert.equal(request.fields.method, 'POST')
  assert.equal(request.fields.route, 'publish')
  assert.equal(request.fields.status, 200)
  assert.equal(request.fields.outcome, 'ok')
})

test('POST publish counts unknown results in the summary log', async () => {
  const results = {
    results: [
      { id: 'official-crops', label: 'a', status: 'success', message: 'ok' },
      { id: 'official-seeds', label: 'b', status: 'failed', message: 'no' },
      { id: 'official-goods', label: 'c', status: 'unknown', message: 'maybe' },
      { id: 'xbgdtool', label: 'd', status: 'unknown', message: 'maybe' },
    ],
  }
  const { router, log } = makeRouter({ publish: results })
  const result = await router.handle({
    method: 'POST',
    route: 'publish',
    url: '',
    body: { planId: 'plan-2', targets: ['official-crops', 'official-seeds', 'official-goods', 'xbgdtool'] },
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.ok, true)
  const fields = log.events('market.api.publish')[0].fields
  assert.equal(fields.resultCount, 4)
  assert.equal(fields.failed, 1)
  assert.equal(fields.unknown, 2)
})

test('POST publish omits targets when absent and derives selectedTargets from results', async () => {
  const results = publishResults()
  const { router, calls, log } = makeRouter({ publish: results })
  const result = await router.handle({ method: 'POST', route: 'publish', url: '', body: { planId: 'plan-3' } })

  assert.equal(result.status, 200)
  assert.equal(Object.hasOwn(calls.publish[0], 'targets'), false)
  assert.deepEqual(calls.publish[0], { planId: 'plan-3' })
  const fields = log.events('market.api.publish')[0].fields
  assert.deepEqual(fields.selectedTargets, ['official-crops', 'xbgdtool'])
})

test('POST publish passes an empty targets array through and derives selectedTargets from results', async () => {
  const results = publishResults()
  const { router, calls, log } = makeRouter({ publish: results })
  const result = await router.handle({
    method: 'POST',
    route: 'publish',
    url: '',
    body: { planId: 'plan-4', targets: [] },
  })
  assert.equal(result.status, 200)
  assert.deepEqual(calls.publish[0], { planId: 'plan-4', targets: [] })
  assert.deepEqual(log.events('market.api.publish')[0].fields.selectedTargets, [
    'official-crops',
    'xbgdtool',
  ])
})

test('POST publish rejects invalid planId and targets before calling publisher', async () => {
  const bodies = [
    {},
    { planId: '' },
    { planId: '   ' },
    { planId: 12 },
    { planId: null },
    { planId: 'p', targets: 'official-crops' },
    { planId: 'p', targets: null },
    { planId: 'p', targets: { id: 'official-crops' } },
    { planId: 'p', targets: ['bogus'] },
    { planId: 'p', targets: ['official-crops', 'bogus'] },
    { planId: 'p', targets: [1] },
    { planId: 'p', targets: ['official-crops', 2] },
    { planId: 'p', targets: ['official-crops', 'official-crops'] },
  ]
  for (const body of bodies) {
    const { router, calls, log } = makeRouter()
    const result = await router.handle({ method: 'POST', route: 'publish', url: '', body })
    assert.equal(result.status, 400, JSON.stringify(body))
    assert.equal(result.body.ok, false)
    assert.equal(result.body.error.kind, 'invalid')
    assert.equal(calls.publish.length, 0)
    assert.equal(log.events('market.api.publish').length, 0)
    assert.equal(log.events('market.api.error')[0].fields.kind, 'invalid')
  }
})

test('POST publish accepts every known target id', async () => {
  const targets = ['official-crops', 'official-seeds', 'official-goods', 'xbgdtool']
  const { router, calls } = makeRouter()
  const result = await router.handle({
    method: 'POST',
    route: 'publish',
    url: '',
    body: { planId: 'plan-5', targets },
  })
  assert.equal(result.status, 200)
  assert.deepEqual(calls.publish, [{ planId: 'plan-5', targets }])
})


// --- error mapping, logs, secrets ---------------------------------------------

function marketError(fields, message = '市集操作失败') {
  return Object.assign(new Error(message), { name: 'MarketError', ...fields })
}

test('MarketError kinds map to status and a minimal envelope', async () => {
  const cases = [
    {
      error: marketError({ kind: 'auth', reason: 'expired', retcode: -100, status: 401 }, '登录已过期，请重新绑定'),
      status: 401,
      expected: { kind: 'auth', message: '登录已过期，请重新绑定', needsBinding: true, reason: 'expired' },
    },
    {
      error: marketError({ kind: 'auth', reason: 'unbound' }, '尚未绑定账号'),
      status: 401,
      expected: { kind: 'auth', message: '尚未绑定账号', needsBinding: true, reason: 'unbound' },
    },
    {
      error: marketError({ kind: 'auth', reason: 'incomplete' }, '绑定信息不完整'),
      status: 401,
      expected: { kind: 'auth', message: '绑定信息不完整', needsBinding: true, reason: 'incomplete' },
    },
    {
      error: marketError({ kind: 'auth', needsBinding: false, reason: 'weird' }, '需要重新认证'),
      status: 401,
      expected: { kind: 'auth', message: '需要重新认证', needsBinding: true },
    },
    {
      error: marketError({ kind: 'invalid' }, '请求参数不合法'),
      status: 400,
      expected: { kind: 'invalid', message: '请求参数不合法' },
    },
    {
      error: marketError({ kind: 'not-found' }, '发布计划不存在，请重新预览'),
      status: 404,
      expected: { kind: 'not-found', message: '发布计划不存在，请重新预览' },
    },
    {
      error: marketError({ kind: 'conflict' }, '市集数据已变化，请重新预览后再发布'),
      status: 409,
      expected: { kind: 'conflict', message: '市集数据已变化，请重新预览后再发布' },
    },
    {
      error: marketError({ kind: 'unavailable' }, '市集服务暂时不可用'),
      status: 503,
      expected: { kind: 'unavailable', message: '市集服务暂时不可用' },
    },
    {
      error: marketError({ kind: 'server' }, '官方返回结构异常'),
      status: 500,
      expected: { kind: 'server', message: '官方返回结构异常' },
    },
  ]
  for (const { error, status, expected } of cases) {
    const { router, log } = makeRouter({
      home: () => {
        throw error
      },
    })
    const result = await router.handle({ method: 'GET', route: 'home', url: '' })
    assert.equal(result.status, status, JSON.stringify(expected))
    assert.deepEqual(result.body, { ok: false, error: expected })
    const [request] = log.events('market.api.request')
    assert.equal(request.fields.status, status)
    assert.equal(request.fields.outcome, 'error')
    const errors = log.events('market.api.error')
    assert.equal(errors.length, 1)
    assert.deepEqual(errors[0].fields, { route: 'home', kind: expected.kind, status })
    assert.equal(errors[0].level, expected.kind === 'server' ? 'error' : 'warn')
    assert.equal(JSON.stringify(log.calls).includes('登录已过期'), false)
  }
})

test('MarketError without a usable message falls back to a readable Chinese message', async () => {
  for (const [kind, fallback] of [
    ['auth', '请重新绑定账号后再试'],
    ['server', '插件内部错误'],
  ]) {
    const { router } = makeRouter({
      home: () => {
        throw marketError({ kind }, '')
      },
    })
    const result = await router.handle({ method: 'GET', route: 'home', url: '' })
    assert.equal(result.body.error.message, fallback)
  }
})

test('auth and unavailable diagnostics stay out of envelope and logs', async () => {
  const error = marketError(
    {
      kind: 'auth',
      reason: 'expired',
      retcode: -100,
      status: 401,
      uncertain: true,
      token: 'e_hyg_token=SECRETTOKEN',
      cookie: 'cookie_token=SECRETCOOKIE',
      raw: '<html>SECRETRAW</html>',
      response: { retcode: -100, message: 'raw upstream body' },
    },
    '登录已过期，请重新绑定',
  )
  const { router, log } = makeRouter({
    home: () => {
      throw error
    },
  })
  const result = await router.handle({
    method: 'GET',
    route: 'home',
    url: 'home?token=SECRETTOKEN&refresh=1',
  })
  assert.equal(result.status, 401)
  const bodyText = JSON.stringify(result.body)
  for (const secret of ['SECRETTOKEN', 'SECRETCOOKIE', 'SECRETRAW', 'retcode', 'uncertain', 'raw upstream body']) {
    assert.equal(bodyText.includes(secret), false, `body leaked ${secret}`)
  }
  assert.deepEqual(Object.keys(result.body.error).sort(), [
    'kind',
    'message',
    'needsBinding',
    'reason',
  ])
  const logText = JSON.stringify(log.calls)
  for (const secret of ['SECRETTOKEN', 'SECRETCOOKIE', 'SECRETRAW', 'retcode', 'raw upstream body']) {
    assert.equal(logText.includes(secret), false, `log leaked ${secret}`)
  }
  const errors = log.events('market.api.error')
  assert.deepEqual(Object.keys(errors[0].fields).sort(), ['kind', 'route', 'status'])
})

test('unknown errors become a generic server 500 without stack or message leak', async () => {
  const secret = 'e_hyg_token=SECRETTOKEN'
  for (const thrown of [
    new Error(`boom ${secret}\n    at secret (file:///private/path.js:1:1)`),
    'plain string with SECRETTOKEN',
    { kind: 'auth', message: 'forged without MarketError name' },
    { name: 'MarketError', kind: 'weird', message: 'unknown kind' },
    undefined,
  ]) {
    const { router, log } = makeRouter({
      home: () => {
        throw thrown
      },
    })
    const result = await router.handle({ method: 'GET', route: 'home', url: '' })
    assert.equal(result.status, 500)
    assert.deepEqual(result.body, {
      ok: false,
      error: { kind: 'server', message: '插件内部错误' },
    })
    const bodyText = JSON.stringify(result.body)
    assert.equal(bodyText.includes('SECRETTOKEN'), false)
    assert.equal(bodyText.includes('boom'), false)
    assert.equal(bodyText.includes('at secret'), false)
    const errors = log.events('market.api.error')
    assert.equal(errors.length, 1)
    assert.equal(errors[0].level, 'error')
    assert.deepEqual(Object.keys(errors[0].fields).sort(), ['kind', 'route', 'status'])
    assert.deepEqual(errors[0].fields, { route: 'home', kind: 'server', status: 500 })
    assert.equal(JSON.stringify(log.calls).includes('SECRETTOKEN'), false)
    assert.equal(JSON.stringify(log.calls).includes('boom'), false)
    const [request] = log.events('market.api.request')
    assert.equal(request.fields.status, 500)
    assert.equal(request.fields.outcome, 'error')
  }
})

test('errors thrown by the publisher map and log without a publish summary', async () => {
  const { router, log } = makeRouter({
    publish: () => {
      throw marketError({ kind: 'conflict' }, '当前绑定已变化，请重新预览')
    },
  })
  const result = await router.handle({
    method: 'POST',
    route: 'publish',
    url: '',
    body: { planId: 'plan-1' },
  })
  assert.equal(result.status, 409)
  assert.deepEqual(result.body, {
    ok: false,
    error: { kind: 'conflict', message: '当前绑定已变化，请重新预览' },
  })
  assert.equal(log.events('market.api.publish').length, 0)
  assert.deepEqual(log.events('market.api.error')[0].fields, {
    route: 'publish',
    kind: 'conflict',
    status: 409,
  })
  const [request] = log.events('market.api.request')
  assert.equal(request.fields.route, 'publish')
  assert.equal(request.fields.status, 409)
  assert.equal(request.fields.outcome, 'error')
})

test('errors thrown by preview map to the envelope without logging publish', async () => {
  const { router, log } = makeRouter({
    preview: () => {
      throw marketError({ kind: 'unavailable' }, '无法确认当前市集数据，请稍后重试')
    },
  })
  const result = await router.handle({ method: 'POST', route: 'publish/preview', url: '', body: {} })
  assert.equal(result.status, 503)
  assert.equal(result.body.error.kind, 'unavailable')
  assert.equal(log.events('market.api.publish').length, 0)
  assert.deepEqual(log.events('market.api.error')[0].fields, {
    route: 'publish/preview',
    kind: 'unavailable',
    status: 503,
  })
})

test('durationMs is measured from the injected clock', async () => {
  const times = [1000, 1042]
  const { router, log } = makeRouter({ now: () => times.shift() })
  await router.handle({ method: 'GET', route: 'home', url: '' })
  assert.equal(log.events('market.api.request')[0].fields.durationMs, 42)
})

test('successful requests never log query values or data bodies', async () => {
  const { router, log } = makeRouter()
  await router.handle({
    method: 'GET',
    route: 'options',
    url: 'options?type=Crop&q=SECRETQ&offset=0',
  })
  const text = JSON.stringify(log.calls)
  assert.equal(text.includes('SECRETQ'), false)
  assert.equal(text.includes('苹果'), false)
  assert.equal(text.includes('10001'), false)
})

test('the returned value is callable and exposes the same handler as .handle', async () => {
  const { router, calls } = makeRouter()
  assert.equal(typeof router, 'function')
  assert.equal(router.handle, router)
  const result = await router.handle({ method: 'GET', route: 'home', url: '' })
  assert.equal(result.status, 200)
  assert.equal(calls.home.length, 1)
})

test('default logger emits nothing while logging is off', async () => {
  const { service } = makeRouter()
  const router = createMarketRouter({
    service,
    publish: { preview: async () => PREVIEW, publish: async () => ({ results: [] }) },
  })
  const captured = []
  const originals = {
    log: console.log,
    warn: console.warn,
    error: console.error,
  }
  console.log = (...args) => captured.push(args)
  console.warn = (...args) => captured.push(args)
  console.error = (...args) => captured.push(args)
  const previous = configureLogMode('silent')
  try {
    await router({ method: 'GET', route: 'home', url: '' })
    await router({ method: 'GET', route: 'nope', url: '' })
  } finally {
    configureLogMode(null)
    console.log = originals.log
    console.warn = originals.warn
    console.error = originals.error
  }
  assert.equal(previous, 'silent')
  assert.equal(captured.length, 0)
})
