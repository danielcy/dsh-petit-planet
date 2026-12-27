// Behaviour checks for the 好星友市集 read service (s2: market-service).
// Run with: node --test test/market-service.test.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { createMarketService } from '../src/host/market-service.js'
import { configureLogMode, logMode } from '../src/host/log.js'

function createCollector() {
  /** @type {{ level: string, event: string, fields: Record<string, any> }[]} */
  const events = []
  /** @param {string} level */
  const at = (level) => (event, fields = {}) => events.push({ level, event, fields })
  return { events, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

function createClock(start = 1_700_000_000_000) {
  let t = start
  return {
    now: () => t,
    advance(ms) {
      t += ms
    },
  }
}

function createGate() {
  let release
  const promise = new Promise((resolve) => {
    release = resolve
  })
  return { promise, release: () => release() }
}

function nextTick() {
  return new Promise((resolve) => setImmediate(resolve))
}

async function waitFor(predicate) {
  for (let i = 0; i < 50 && !predicate(); i += 1) await nextTick()
  assert.equal(predicate(), true)
}

function marketError(kind, message, extra = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = kind
  Object.assign(error, extra)
  return error
}

function makeHome(tag) {
  return {
    player: { uid: '10001', nickname: tag, avatar: 'https://img.example/a.png' },
    crops: [
      {
        itemId: '101',
        name: `${tag}-作物`,
        iconUrl: 'https://img.example/c.png',
        price: 12,
        priceMultiplier: 1,
        categoryName: '作物',
        categoryL1: '4',
        categoryL2: '5',
      },
    ],
    seeds: [],
    goods: [],
    countdowns: {
      crop: {
        remainSeconds: 100,
        refreshStart: '2026-12-25T00:00:00.000Z',
        refreshEnd: '2026-12-25T01:00:00.000Z',
        serverTime: '2026-12-25T00:00:00.000Z',
      },
      seed: { remainSeconds: 100, refreshStart: null, refreshEnd: null, serverTime: null },
      goods: { remainSeconds: 100, refreshStart: null, refreshEnd: null, serverTime: null },
      weekly: { remainSeconds: 100, refreshStart: null, refreshEnd: null, serverTime: null },
    },
    visitCode: { available: false, code: null, remainSeconds: 0 },
    timezone: 'Asia/Shanghai',
    flags: { cropPriceFromMuip: false, cropPriceFromMarketPool: false },
    lastSaveTime: null,
    tag,
  }
}

function makeList(type, tag) {
  return { type, entries: [], pageSize: 10, curBatchId: tag, prevBatchId: null, curRefreshEndTime: null, tag }
}

function makeOptions(type, tag) {
  return { type, items: [{ itemId: '1', name: tag }], offset: 0, hasMore: false, tag }
}

function createHarness({
  withStatus = true,
  accountKey = 'account-A',
  start = 1_700_000_000_000,
  asyncStatus = false,
} = {}) {
  const collector = createCollector()
  const clock = createClock(start)
  const calls = { home: [], list: [], options: [], runRead: 0, authInvalidate: 0 }
  const state = {
    accountKey,
    data: {
      home: makeHome('home-v1'),
      list: makeList('Crop', 'list-v1'),
      options: makeOptions('Crop', 'options-v1'),
    },
    errors: { home: null, list: null, options: null },
    produce: { home: null, list: null, options: null },
    gate: null,
  }

  const auth = {
    runRead: async (fn) => {
      calls.runRead += 1
      return fn('token-XYZ')
    },
    invalidate: () => {
      calls.authInvalidate += 1
    },
  }
  if (withStatus) {
    auth.status = asyncStatus
      ? async () => ({ accountKey: state.accountKey })
      : () => ({ accountKey: state.accountKey })
  }

  async function respond(kind, token, params) {
    if (state.gate) await state.gate(kind, params)
    if (state.errors[kind]) throw state.errors[kind]
    const produce = state.produce[kind]
    return produce ? produce(token, params) : state.data[kind]
  }

  const source = {
    home: (token) => {
      calls.home.push({ token })
      return respond('home', token, null)
    },
    list: (token, params) => {
      calls.list.push({ token, params })
      return respond('list', token, params)
    },
    filterOptions: (token, params) => {
      calls.options.push({ token, params })
      return respond('options', token, params)
    },
  }

  return {
    collector,
    clock,
    calls,
    state,
    auth,
    source,
    events: collector.events,
    service: createMarketService({ auth, source, now: clock.now, log: collector.log }),
  }
}

test('home 首次读取经 auth.runRead + source.home，返回 {data, meta} 并记录 fresh 请求日志', async () => {
  const h = createHarness()
  const result = await h.service.home()

  assert.deepEqual(result.data, h.state.data.home)
  assert.equal(Object.hasOwn(result.data, 'meta'), false)
  assert.deepEqual(result.meta, {
    fetchedAt: new Date(h.clock.now()).toISOString(),
    stale: false,
    warnings: [],
  })
  assert.equal(h.calls.runRead, 1)
  assert.deepEqual(h.calls.home, [{ token: 'token-XYZ' }])

  const requests = h.events.filter((e) => e.event === 'market.service.request')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].level, 'info')
  assert.deepEqual(requests[0].fields, { op: 'home', refresh: false, outcome: 'fresh', ms: 0 })
  assert.equal(JSON.stringify(h.events).includes('token-XYZ'), false)
})

test('TTL 到期前返回缓存、到期后重新读取：home/list 60s，options 5 分钟', async () => {
  const h = createHarness()
  const homeFirst = await h.service.home()
  const listFirst = await h.service.list({ type: 'Crop' })
  const optionsFirst = await h.service.filterOptions({ type: 'Crop' })
  assert.equal(h.calls.runRead, 3)

  h.clock.advance(59_999)
  const homeCached = await h.service.home()
  const listCached = await h.service.list({ type: 'Crop' })
  const optionsCached = await h.service.filterOptions({ type: 'Crop' })
  assert.equal(h.calls.runRead, 3)
  assert.equal(homeCached.meta.fetchedAt, homeFirst.meta.fetchedAt)
  assert.equal(listCached.meta.fetchedAt, listFirst.meta.fetchedAt)
  assert.equal(optionsCached.meta.fetchedAt, optionsFirst.meta.fetchedAt)
  assert.deepEqual(listCached.data, listFirst.data)
  assert.deepEqual(optionsCached.data, optionsFirst.data)
  assert.equal(h.events.filter((e) => e.event === 'market.service.request').at(-1).fields.outcome, 'cache')

  h.clock.advance(1) // t = 60s
  await h.service.home()
  await h.service.list({ type: 'Crop' })
  assert.equal(h.calls.home.length, 2)
  assert.equal(h.calls.list.length, 2)
  assert.equal(h.calls.options.length, 1, 'options 的 TTL 是 5 分钟')

  h.clock.advance(240_000) // t = 300s
  await h.service.filterOptions({ type: 'Crop' })
  assert.equal(h.calls.options.length, 2)
})

test('ttlMs 可覆盖各操作 TTL（含 filterOptions 别名）', async () => {
  const h = createHarness()
  const service = createMarketService({
    auth: h.auth,
    source: h.source,
    now: h.clock.now,
    log: h.collector.log,
    ttlMs: { home: 1_000, list: 60_000, filterOptions: 5_000 },
  })
  await service.home()
  await service.filterOptions({ type: 'Crop' })
  h.clock.advance(4_999)
  await service.filterOptions({ type: 'Crop' })
  assert.equal(h.calls.options.length, 1, 'options 未到期命中缓存')
  h.clock.advance(2)
  await service.filterOptions({ type: 'Crop' })
  assert.equal(h.calls.options.length, 2, 'options 5s 到期重新读取')
  h.clock.advance(1)
  await service.home()
  assert.equal(h.calls.home.length, 2, 'home 1s 到期重新读取')
})

test('refresh 绕过 TTL 重新读取并刷新缓存，后续普通读取命中新值', async () => {
  const h = createHarness()
  await h.service.home()
  await h.service.list({ type: 'Crop' })
  await h.service.filterOptions({ type: 'Crop' })
  assert.equal(h.calls.runRead, 3)

  h.state.data.home = makeHome('home-v2')
  h.state.data.list = makeList('Crop', 'list-v2')
  h.state.data.options = makeOptions('Crop', 'options-v2')

  const [home, list, options] = await Promise.all([
    h.service.home({ refresh: true }),
    h.service.list({ type: 'Crop', refresh: true }),
    h.service.filterOptions({ type: 'Crop', refresh: true }),
  ])
  assert.equal(h.calls.home.length, 2)
  assert.equal(h.calls.list.length, 2)
  assert.equal(h.calls.options.length, 2)
  assert.equal(home.data.player.nickname, 'home-v2')
  assert.equal(list.data.curBatchId, 'list-v2')
  assert.equal(options.data.tag, 'options-v2')
  const refreshed = h.events.filter((e) => e.event === 'market.service.request' && e.fields.refresh === true)
  assert.equal(refreshed.length, 3)
  assert.ok(refreshed.every((e) => e.fields.outcome === 'fresh'))

  const homeAgain = await h.service.home()
  assert.equal(homeAgain.data.player.nickname, 'home-v2')
  assert.equal(h.calls.home.length, 2)
})

test('同 key 并发请求共享一个 in-flight：冷启动与 refresh 竞争都只发一次读取', async () => {
  const h = createHarness()
  const gate = createGate()
  h.state.gate = () => gate.promise
  h.state.data.home = makeHome('home-race')

  const first = h.service.home()
  const second = h.service.home()
  const third = h.service.home()
  await nextTick()
  assert.equal(h.calls.runRead, 1, '并发调用只进入一次 auth.runRead')
  assert.equal(h.calls.home.length, 1, '并发调用只进入一次 source.home')
  gate.release()
  const results = await Promise.all([first, second, third])
  assert.deepEqual(
    results.map((r) => r.data.player.nickname),
    ['home-race', 'home-race', 'home-race'],
  )
  assert.equal(new Set(results.map((r) => r.meta.fetchedAt)).size, 1)
  assert.equal(h.calls.runRead, 1)
  const outcomes = h.events
    .filter((e) => e.event === 'market.service.request')
    .map((e) => e.fields.outcome)
    .sort()
  assert.deepEqual(outcomes, ['fresh', 'merged', 'merged'])

  // refresh 竞争：缓存已存在时两个并发 refresh 仍只发一次读取
  h.state.gate = null
  h.state.data.home = makeHome('home-v3')
  const refreshGate = createGate()
  h.state.gate = () => refreshGate.promise
  const r1 = h.service.home({ refresh: true })
  const r2 = h.service.home({ refresh: true })
  await nextTick()
  assert.equal(h.calls.home.length, 2)
  refreshGate.release()
  const [a, b] = await Promise.all([r1, r2])
  assert.equal(a.data.player.nickname, 'home-v3')
  assert.equal(b.data.player.nickname, 'home-v3')
  assert.equal(h.calls.home.length, 2, 'refresh 竞争只发一次读取')
  const lastTwo = h.events
    .filter((e) => e.event === 'market.service.request')
    .slice(-2)
    .map((e) => e.fields.outcome)
    .sort()
  assert.deepEqual(lastTwo, ['fresh', 'merged'])
})

test('refresh 进行中时同 key 普通读取也合并到该 in-flight，不返回旧缓存', async () => {
  const h = createHarness()
  const first = await h.service.home()
  const gate = createGate()
  h.state.gate = () => gate.promise
  h.state.data.home = makeHome('home-v2')
  const refresh = h.service.home({ refresh: true })
  const normal = h.service.home()
  await nextTick()
  assert.equal(h.calls.home.length, 2)
  h.clock.advance(1_000)
  gate.release()
  const [a, b] = await Promise.all([refresh, normal])
  assert.equal(a.data.player.nickname, 'home-v2')
  assert.equal(b.data.player.nickname, 'home-v2')
  assert.notEqual(b.meta.fetchedAt, first.meta.fetchedAt)
  const outcomes = h.events
    .filter((e) => e.event === 'market.service.request')
    .slice(-2)
    .map((e) => e.fields.outcome)
    .sort()
  assert.deepEqual(outcomes, ['fresh', 'merged'])
})

test('不同操作与参数各自独立缓存，source 收到规范的参数', async () => {
  const h = createHarness()
  h.state.produce.home = () => makeHome('home-A')
  h.state.produce.list = (_token, params) => makeList(params.type, `list-${params.type}-${params.filterItemId}`)
  h.state.produce.options = (_token, params) =>
    makeOptions(params.type, `options-${params.type}-${params.query}-${params.offset}`)

  const h1 = await h.service.home()
  const l1 = await h.service.list({ type: 'Crop' })
  const l2 = await h.service.list({ type: 'Crop', filterItemId: 5 })
  const l3 = await h.service.list({ type: 'Seed' })
  const o1 = await h.service.filterOptions({ type: 'Crop' })
  const o2 = await h.service.filterOptions({ type: 'Crop', query: '苹果' })
  const o3 = await h.service.filterOptions({ type: 'Crop', offset: 10 })

  assert.equal(h1.data.player.nickname, 'home-A')
  assert.equal(l1.data.curBatchId, 'list-Crop-0')
  assert.equal(l2.data.curBatchId, 'list-Crop-5')
  assert.equal(l3.data.curBatchId, 'list-Seed-0')
  assert.equal(o1.data.tag, 'options-Crop--0')
  assert.equal(o2.data.tag, 'options-Crop-苹果-0')
  assert.equal(o3.data.tag, 'options-Crop--10')
  assert.equal(h.calls.runRead, 7)
  assert.deepEqual(
    h.calls.list.map((c) => c.params),
    [
      { type: 'Crop', filterItemId: 0 },
      { type: 'Crop', filterItemId: 5 },
      { type: 'Seed', filterItemId: 0 },
    ],
  )
  assert.deepEqual(
    h.calls.options.map((c) => c.params),
    [
      { type: 'Crop', query: '', offset: 0, limit: 10 },
      { type: 'Crop', query: '苹果', offset: 0, limit: 10 },
      { type: 'Crop', query: '', offset: 10, limit: 10 },
    ],
  )

  const listReq = h.events.find(
    (e) => e.event === 'market.service.request' && e.fields.op === 'list' && e.fields.filterItemId === 5,
  )
  assert.deepEqual(listReq.fields, {
    op: 'list',
    type: 'Crop',
    filterItemId: 5,
    refresh: false,
    outcome: 'fresh',
    ms: 0,
  })
  const optReq = h.events.find(
    (e) => e.event === 'market.service.request' && e.fields.op === 'options' && e.fields.query === '苹果',
  )
  assert.deepEqual(optReq.fields, {
    op: 'options',
    type: 'Crop',
    query: '苹果',
    offset: 0,
    limit: 10,
    refresh: false,
    outcome: 'fresh',
    ms: 0,
  })

  // 再次读取全部命中缓存
  await h.service.home()
  await h.service.list({ type: 'Crop', filterItemId: 5 })
  await h.service.filterOptions({ type: 'Crop', query: '苹果' })
  assert.equal(h.calls.runRead, 7)
})

test('读取失败但有上次成功数据时返回 stale（保留 fetchedAt），附 warning 并记录 stale/request 日志', async () => {
  const h = createHarness()
  const v1 = h.state.data.home
  const first = await h.service.home()
  h.clock.advance(60_000)
  h.state.data.home = makeHome('home-v2-unused')
  h.state.errors.home = marketError('unavailable', '官方市集暂时不可用，请稍后重试', {
    status: 503,
    retcode: 1001,
  })

  const stale = await h.service.home()
  assert.equal(stale.meta.stale, true)
  assert.equal(stale.meta.fetchedAt, first.meta.fetchedAt)
  assert.deepEqual(stale.data, v1)
  assert.deepEqual(stale.meta.warnings, [
    { kind: 'unavailable', message: '官方市集暂时不可用，请稍后重试' },
  ])
  assert.deepEqual(Object.keys(stale.meta.warnings[0]).sort(), ['kind', 'message'])

  const staleLogs = h.events.filter((e) => e.event === 'market.service.stale')
  assert.equal(staleLogs.length, 1)
  assert.equal(staleLogs[0].level, 'warn')
  assert.deepEqual(staleLogs[0].fields, { op: 'home', reason: 'unavailable', hasAuthWarning: false })
  assert.equal(h.events.filter((e) => e.event === 'market.service.error').length, 0)
  const req = h.events.filter((e) => e.event === 'market.service.request').at(-1)
  assert.equal(req.fields.outcome, 'stale')
  assert.equal(req.fields.refresh, false)
  // 诊断字段不进入日志
  assert.equal(JSON.stringify(h.events).includes('retcode'), false)
  assert.equal(JSON.stringify(h.events).includes('status'), false)
  assert.equal(JSON.stringify(h.events).includes('token-XYZ'), false)
})

test('有旧数据时 auth 失败返回 stale，warning 与 stale 日志带 needsBinding/reason', async () => {
  const h = createHarness()
  const first = await h.service.home()
  h.state.errors.home = marketError('auth', '登录状态已过期，请重新绑定账号', {
    needsBinding: true,
    reason: 'expired',
    retcode: -100,
    status: 401,
  })

  // 即使仍在 TTL 内，refresh 也会尝试读取并走 stale 回退
  const stale = await h.service.home({ refresh: true })
  assert.equal(stale.meta.stale, true)
  assert.equal(stale.meta.fetchedAt, first.meta.fetchedAt)
  assert.deepEqual(stale.meta.warnings, [
    {
      kind: 'auth',
      message: '登录状态已过期，请重新绑定账号',
      needsBinding: true,
      reason: 'expired',
    },
  ])
  assert.equal(stale.data.player.nickname, 'home-v1')

  const staleLog = h.events.find((e) => e.event === 'market.service.stale')
  assert.deepEqual(staleLog.fields, { op: 'home', reason: 'expired', hasAuthWarning: true })
  assert.equal(h.events.some((e) => e.event === 'market.service.error'), false)
})

test('auth 失败的 stale warning 始终带 needsBinding=true，并保留 unbound/incomplete 原因', async () => {
  for (const reason of ['unbound', 'incomplete']) {
    const h = createHarness()
    await h.service.home()
    h.state.errors.home = marketError('auth', '账号绑定信息不完整，请重新绑定', { reason })
    const stale = await h.service.home({ refresh: true })
    assert.deepEqual(stale.meta.warnings, [
      { kind: 'auth', message: '账号绑定信息不完整，请重新绑定', needsBinding: true, reason },
    ])
  }
})

test('没有旧数据时抛出 MarketError 并记录 error 请求/错误日志，不产生 stale 回退', async () => {
  const h = createHarness()
  const failure = marketError('unavailable', '官方市集暂时不可用，请稍后重试', { status: 503, retcode: 1001 })
  h.state.errors.home = failure
  await assert.rejects(
    () => h.service.home(),
    (err) => {
      assert.equal(err, failure)
      assert.equal(err.name, 'MarketError')
      assert.equal(err.kind, 'unavailable')
      return true
    },
  )
  assert.equal(h.events.filter((e) => e.event === 'market.service.stale').length, 0)
  const errorLogs = h.events.filter((e) => e.event === 'market.service.error')
  assert.equal(errorLogs.length, 1)
  assert.equal(errorLogs[0].level, 'error')
  assert.deepEqual(errorLogs[0].fields, { op: 'home', kind: 'unavailable', hasOldData: false })
  const req = h.events.filter((e) => e.event === 'market.service.request').at(-1)
  assert.equal(req.fields.outcome, 'error')
  assert.equal(JSON.stringify(h.events).includes('token-XYZ'), false)
})

test('没有旧数据时 auth 错误原样抛出（保留 needsBinding/reason），并记录 error 日志', async () => {
  const h = createHarness()
  const failure = marketError('auth', '尚未绑定星布谷地账号', { needsBinding: true, reason: 'unbound' })
  h.state.errors.home = failure
  await assert.rejects(
    () => h.service.home(),
    (err) => {
      assert.equal(err, failure)
      assert.equal(err.kind, 'auth')
      assert.equal(err.needsBinding, true)
      assert.equal(err.reason, 'unbound')
      return true
    },
  )
  const errorLog = h.events.find((e) => e.event === 'market.service.error')
  assert.deepEqual(errorLog.fields, { op: 'home', kind: 'auth', hasOldData: false })
})

test('非 MarketError 的内部异常归一化为 server，不泄露原始错误文本', async () => {
  const h = createHarness()
  h.state.errors.home = new Error('raw-upstream-body SENSITIVE')
  await assert.rejects(
    () => h.service.home(),
    (err) => {
      assert.equal(err.name, 'MarketError')
      assert.equal(err.kind, 'server')
      assert.equal(typeof err.message, 'string')
      assert.equal(err.message.includes('SENSITIVE'), false)
      return true
    },
  )
  const errorLog = h.events.find((e) => e.event === 'market.service.error')
  assert.deepEqual(errorLog.fields, { op: 'home', kind: 'server', hasOldData: false })
  assert.equal(JSON.stringify(h.events).includes('SENSITIVE'), false)
})

test('账号身份变化时缓存隔离：不回退到其他账号旧数据，切回后仍命中自己的缓存', async () => {
  const h = createHarness({ accountKey: 'account-A' })
  h.state.produce.home = () => makeHome(`home-${h.state.accountKey}`)

  const a1 = await h.service.home()
  assert.equal(a1.data.player.nickname, 'home-account-A')
  assert.equal(h.calls.runRead, 1)

  h.state.accountKey = 'account-B'
  const b1 = await h.service.home()
  assert.equal(b1.data.player.nickname, 'home-account-B')
  assert.equal(h.calls.runRead, 2)

  h.state.accountKey = 'account-A'
  const a2 = await h.service.home()
  assert.equal(a2.data.player.nickname, 'home-account-A')
  assert.equal(a2.meta.fetchedAt, a1.meta.fetchedAt)
  assert.equal(h.calls.runRead, 2)

  h.state.accountKey = 'account-C'
  h.state.errors.home = marketError('unavailable', '官方市集暂时不可用，请稍后重试')
  await assert.rejects(
    () => h.service.home(),
    (err) => err.kind === 'unavailable',
  )
  assert.equal(h.calls.runRead, 3)
  assert.equal(h.events.some((e) => e.event === 'market.service.stale'), false)
})

test('auth.status 缺失或没有 accountKey 时使用常量 key，仍可缓存', async () => {
  const withoutStatus = createHarness({ withStatus: false })
  await withoutStatus.service.home()
  await withoutStatus.service.home()
  assert.equal(withoutStatus.calls.runRead, 1)

  const blank = createHarness({ accountKey: undefined })
  await blank.service.home()
  await blank.service.home()
  assert.equal(blank.calls.runRead, 1)
})

test('async auth.status 提供 accountKey 时按账号隔离缓存，切回账号命中自己的条目', async () => {
  const h = createHarness({ asyncStatus: true, accountKey: 'account-A' })
  h.state.produce.home = () => makeHome(`home-${h.state.accountKey}`)

  const a1 = await h.service.home()
  assert.equal(a1.data.player.nickname, 'home-account-A')
  assert.equal(h.calls.runRead, 1)

  h.state.accountKey = 'account-B'
  const b1 = await h.service.home()
  assert.equal(b1.data.player.nickname, 'home-account-B')
  assert.equal(h.calls.runRead, 2)

  h.state.accountKey = 'account-A'
  const a2 = await h.service.home()
  assert.equal(a2.data.player.nickname, 'home-account-A')
  assert.equal(a2.meta.fetchedAt, a1.meta.fetchedAt)
  assert.equal(h.calls.runRead, 2, '不同 accountKey 不得复用或混用缓存条目')
})

test('async auth.status 下不同账号的并发读取各自独立 in-flight，不跨账号合并或混用', async () => {
  const h = createHarness({ asyncStatus: true })
  const queue = ['account-A', 'account-B']
  h.auth.status = async () => ({ accountKey: queue.shift() })
  let seq = 0
  h.state.produce.home = () => makeHome(`home-${++seq}`)
  const gate = createGate()
  h.state.gate = () => gate.promise

  const pendingA = h.service.home()
  const pendingB = h.service.home()
  try {
    await waitFor(() => h.calls.home.length === 2)
    assert.equal(h.calls.home.length, 2, '不同账号不应共享同一个 in-flight 任务')
  } finally {
    gate.release()
  }
  const [a, b] = await Promise.all([pendingA, pendingB])
  assert.equal(a.data.player.nickname, 'home-1')
  assert.equal(b.data.player.nickname, 'home-2')

  queue.push('account-A', 'account-B')
  const aCached = await h.service.home()
  const bCached = await h.service.home()
  assert.equal(aCached.data.player.nickname, 'home-1')
  assert.equal(aCached.meta.fetchedAt, a.meta.fetchedAt)
  assert.equal(bCached.data.player.nickname, 'home-2')
  assert.equal(bCached.meta.fetchedAt, b.meta.fetchedAt)
  assert.equal(h.calls.home.length, 2, '再次读取应命中各自账号缓存')
})

test('async auth.status 拒绝或 accountKey 为空时回退常量匿名 key，不产生未处理拒绝', async () => {
  const h = createHarness({ asyncStatus: true })
  h.auth.status = async () => {
    throw new Error('binding read failed')
  }
  const first = await h.service.home()
  assert.equal(first.data.player.nickname, 'home-v1')
  const second = await h.service.home()
  assert.equal(second.meta.fetchedAt, first.meta.fetchedAt)
  assert.equal(h.calls.runRead, 1, '回退匿名 key 后仍命中缓存')

  const blank = createHarness({ asyncStatus: true, accountKey: '' })
  await blank.service.home()
  await blank.service.home()
  assert.equal(blank.calls.runRead, 1)
})

test('invalidate 清空服务缓存并调用 auth.invalidate，记录 cleared 数量', async () => {
  const h = createHarness()
  await h.service.home()
  await h.service.list({ type: 'Crop' })
  assert.equal(h.calls.authInvalidate, 0)

  const cleared = h.service.invalidate()
  assert.equal(cleared, 2)
  assert.equal(h.calls.authInvalidate, 1)
  const inv = h.events.filter((e) => e.event === 'market.service.invalidate')
  assert.equal(inv.length, 1)
  assert.equal(inv[0].level, 'info')
  assert.deepEqual(inv[0].fields, { cleared: 2 })
  assert.equal(JSON.stringify(h.events).includes('token-XYZ'), false)

  await h.service.home()
  await h.service.list({ type: 'Crop' })
  assert.equal(h.calls.runRead, 4)
  assert.equal(h.service.invalidate(), 2)
  assert.equal(h.events.filter((e) => e.event === 'market.service.invalidate').at(-1).fields.cleared, 2)

  const empty = createHarness()
  assert.equal(empty.service.invalidate(), 0)
  delete empty.auth.invalidate
  assert.equal(empty.service.invalidate(), 0, 'auth 没有 invalidate 也应安全')
})

test('invalidate 丢弃在途读取：旧任务完成后不写入缓存，新调用重新读取', async () => {
  const h = createHarness()
  const gate = createGate()
  h.state.gate = () => gate.promise
  h.state.data.home = makeHome('home-old')
  const oldCall = h.service.home()
  await nextTick()
  assert.equal(h.calls.home.length, 1)

  h.service.invalidate()
  h.state.gate = null
  h.state.data.home = makeHome('home-new')
  const newCall = h.service.home()
  await nextTick()
  assert.equal(h.calls.home.length, 2, 'invalidate 后不加入旧 in-flight')
  const fresh = await newCall
  h.state.data.home = makeHome('home-old')
  gate.release()
  const old = await oldCall
  assert.equal(fresh.data.player.nickname, 'home-new')
  assert.equal(old.data.player.nickname, 'home-old')

  const after = await h.service.home()
  assert.equal(after.data.player.nickname, 'home-new')
  assert.equal(h.calls.home.length, 2)
})

test('in-flight 在结束后移除：失败后可立即重试，成功后 refresh 触发新读取', async () => {
  const h = createHarness()
  h.state.errors.home = marketError('unavailable', '官方市集暂时不可用，请稍后重试')
  await assert.rejects(
    () => h.service.home(),
    (err) => err.kind === 'unavailable',
  )
  h.state.errors.home = null
  const ok = await h.service.home()
  assert.equal(ok.meta.stale, false)
  assert.equal(h.calls.home.length, 2)
  await h.service.home({ refresh: true })
  assert.equal(h.calls.home.length, 3)
})

test('刷新失败后 stale 状态与 warning 保留在缓存直到下次成功；成功时重置', async () => {
  const h = createHarness()
  const first = await h.service.home()
  h.state.errors.home = marketError('unavailable', '官方市集暂时不可用，请稍后重试')

  const staleRefresh = await h.service.home({ refresh: true })
  assert.equal(staleRefresh.meta.stale, true)
  assert.equal(staleRefresh.meta.warnings.length, 1)

  // TTL 内普通读取命中缓存，保留 stale 标记与 warning
  h.clock.advance(1_000)
  const cached = await h.service.home()
  assert.equal(cached.meta.stale, true)
  assert.equal(cached.meta.fetchedAt, first.meta.fetchedAt)
  assert.equal(cached.meta.warnings.length, 1)
  assert.equal(h.events.filter((e) => e.event === 'market.service.request').at(-1).fields.outcome, 'cache')

  // 再次失败的 refresh 追加 warning
  const again = await h.service.home({ refresh: true })
  assert.equal(again.meta.warnings.length, 2)
  assert.equal(h.events.filter((e) => e.event === 'market.service.request').at(-1).fields.outcome, 'stale')

  // 成功刷新后重置 stale 与 warnings，并更新 fetchedAt
  h.state.errors.home = null
  h.state.data.home = makeHome('home-v2')
  h.clock.advance(5_000)
  const fresh = await h.service.home({ refresh: true })
  assert.equal(fresh.meta.stale, false)
  assert.deepEqual(fresh.meta.warnings, [])
  assert.equal(fresh.meta.fetchedAt, new Date(h.clock.now()).toISOString())
  assert.notEqual(fresh.meta.fetchedAt, first.meta.fetchedAt)
  assert.equal(fresh.data.player.nickname, 'home-v2')

  const cachedFresh = await h.service.home()
  assert.equal(cachedFresh.meta.stale, false)
  assert.deepEqual(cachedFresh.meta.warnings, [])
})

test('stale 回退只作用于同一 key，不污染其他参数或操作', async () => {
  const h = createHarness()
  h.state.produce.list = (_token, params) => makeList(params.type, `list-${params.type}-${params.filterItemId}`)
  await h.service.list({ type: 'Crop' })
  h.state.produce.list = null
  h.state.errors.list = marketError('unavailable', '官方市集暂时不可用，请稍后重试')

  await assert.rejects(
    () => h.service.list({ type: 'Crop', filterItemId: 5 }),
    (err) => err.kind === 'unavailable',
  )
  const stale = await h.service.list({ type: 'Crop', refresh: true })
  assert.equal(stale.meta.stale, true)
  assert.equal(stale.data.curBatchId, 'list-Crop-0')

  const home = await h.service.home()
  assert.equal(home.meta.stale, false)
  assert.equal(home.data.player.nickname, 'home-v1')
})

test('默认 host logger 在静默模式下不输出日志（default-off）', async () => {
  const h = createHarness()
  const previousMode = logMode()
  const original = { log: console.log, warn: console.warn, error: console.error }
  const lines = []
  configureLogMode('silent')
  console.log = (...args) => lines.push(args)
  console.warn = (...args) => lines.push(args)
  console.error = (...args) => lines.push(args)
  try {
    const service = createMarketService({ auth: h.auth, source: h.source, now: h.clock.now })
    await service.home()
    h.state.errors.home = marketError('unavailable', '官方市集暂时不可用，请稍后重试')
    await service.home({ refresh: true })
    service.invalidate()
    h.state.errors.list = marketError('auth', '尚未绑定星布谷地账号', { needsBinding: true, reason: 'unbound' })
    await assert.rejects(
      () => service.list({ type: 'Crop' }),
      (err) => err.kind === 'auth',
    )
  } finally {
    console.log = original.log
    console.warn = original.warn
    console.error = original.error
    configureLogMode(previousMode)
  }
  assert.equal(lines.length, 0)
})

test('服务仅驻留内存：模块不引入 fs/localStorage/sessionStorage', async () => {
  const sourceText = await readFile(new URL('../src/host/market-service.js', import.meta.url), 'utf8')
  assert.doesNotMatch(sourceText, /from\s+['"](?:node:)?fs(?:\/promises)?['"]/)
  assert.doesNotMatch(sourceText, /\blocalStorage\b|\bsessionStorage\b|\bwriteFile\b|\bappendFile\b/)
  assert.match(sourceText, /from\s+['"]\.\/log\.js['"]/)
})
