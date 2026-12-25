import test from 'node:test'
import assert from 'node:assert/strict'
import { createMarketAuth } from '../src/host/market-auth.js'

const TOKEN_A = 'EHYG_TOKEN_ALPHA_SECRET'
const TOKEN_B = 'EHYG_TOKEN_BETA_SECRET'
const COOKIE_SECRET = 'COOKIE_TOKEN_SECRET_XYZ'
const ACCOUNT_ID = 'account-123'
const UID = '100086001'
const REGION = 'cn_gf01'
const HOUR = 3600 * 1000
const DAY = 24 * HOUR

function makeLog() {
  const entries = []
  const record = (level) => (event, fields) => {
    entries.push({ level, event, fields: fields ? { ...fields } : fields })
  }
  return {
    entries,
    info: record('info'),
    warn: record('warn'),
    error: record('error'),
    events(name) {
      return entries.filter((entry) => entry.event === name)
    },
  }
}

function makeClock(start = 1_762_000_000_000) {
  let current = start
  return {
    now: () => current,
    advance(ms) {
      current += ms
      return current
    },
    set(ms) {
      current = ms
      return current
    },
  }
}

function marketError(kind, detail = {}) {
  const error = new Error(detail.message ?? `upstream ${kind}`)
  error.name = 'MarketError'
  error.kind = kind
  for (const [key, value] of Object.entries(detail)) {
    if (key !== 'message' && value !== undefined) error[key] = value
  }
  return error
}

function binding(overrides = {}) {
  return {
    accountId: ACCOUNT_ID,
    mid: 'mid-1',
    ltoken: 'LTONENOTALLOWED',
    cookieToken: COOKIE_SECRET,
    boundAt: '2026-12-01T00:00:00.000Z',
    account: {
      uid: UID,
      nickname: '派蒙',
      region: REGION,
    },
    ...overrides,
  }
}

function authError(message, extra = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = 'auth'
  Object.assign(error, extra)
  return error
}

function createScenario({
  bindingValue: initialBinding = binding(),
  exchangeResult = { token: TOKEN_A, maxAgeSeconds: 172800 },
  exchangeImpl,
  refreshMarginMs,
  readBinding: customReadBinding,
} = {}) {
  const log = makeLog()
  const clock = makeClock()
  const state = {
    binding: initialBinding,
  }
  const exchangeCalls = []
  const source = {
    async exchangeToken(args) {
      exchangeCalls.push({ ...args, role: args.role ? { ...args.role } : args.role })
      if (exchangeImpl) return exchangeImpl(args, exchangeCalls.length)
      return exchangeResult
    },
  }
  const auth = createMarketAuth({
    source,
    readBinding: customReadBinding ?? (() => state.binding),
    now: clock.now,
    log,
    ...(refreshMarginMs !== undefined ? { refreshMarginMs } : {}),
  })
  return { auth, log, clock, state, exchangeCalls, source }
}

function assertNoSecrets(value, secrets = [TOKEN_A, TOKEN_B, COOKIE_SECRET, 'LTONENOTALLOWED']) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value)
  for (const secret of secrets) {
    assert.equal(
      serialized.includes(secret),
      false,
      `expected no secret ${secret} in ${serialized.slice(0, 200)}`,
    )
  }
}

test('createMarketAuth 暴露 runRead / runPublish / invalidate / status', () => {
  const { auth } = createScenario()
  assert.equal(typeof auth.runRead, 'function')
  assert.equal(typeof auth.runPublish, 'function')
  assert.equal(typeof auth.invalidate, 'function')
  assert.equal(typeof auth.status, 'function')
})

test('未绑定：auth unbound，不调用 exchange，不调用 fn，校验日志为 unbound', async () => {
  const { auth, log, exchangeCalls } = createScenario({ bindingValue: null })
  let called = 0
  await assert.rejects(auth.runRead(async () => { called += 1 }), (error) => {
    assert.equal(error.name, 'MarketError')
    assert.equal(error.kind, 'auth')
    assert.equal(error.needsBinding, true)
    assert.equal(error.reason, 'unbound')
    assert.match(error.message, /绑定/)
    return true
  })
  await assert.rejects(auth.runPublish(async () => { called += 1 }), (error) => {
    assert.equal(error.kind, 'auth')
    assert.equal(error.reason, 'unbound')
    return true
  })
  assert.equal(called, 0)
  assert.equal(exchangeCalls.length, 0)
  const checks = log.events('market.auth.check')
  assert.equal(checks.length, 2)
  for (const entry of checks) {
    assert.deepEqual(entry.fields, { outcome: 'unbound', reason: 'unbound' })
  }
})

test('绑定字段不完整：逐项缺失均为 incomplete，且不调用 exchange', async () => {
  const cases = [
    ['accountId', (b) => ({ ...b, accountId: undefined })],
    ['cookieToken', (b) => ({ ...b, cookieToken: '' })],
    ['account.uid', (b) => ({ ...b, account: { ...b.account, uid: undefined } })],
    ['account.region', (b) => ({ ...b, account: { ...b.account, region: '   ' } })],
    ['account', (b) => ({ ...b, account: undefined })],
  ]
  for (const [label, mutate] of cases) {
    const { auth, log, exchangeCalls } = createScenario({ bindingValue: mutate(binding()) })
    let called = 0
    await assert.rejects(auth.runRead(async () => { called += 1 }), (error) => {
      assert.equal(error.name, 'MarketError', label)
      assert.equal(error.kind, 'auth', label)
      assert.equal(error.needsBinding, true, label)
      assert.equal(error.reason, 'incomplete', label)
      assert.match(error.message, /绑定/)
      return true
    })
    assert.equal(called, 0, label)
    assert.equal(exchangeCalls.length, 0, label)
    const checks = log.events('market.auth.check')
    assert.equal(checks.length, 1, label)
    assert.deepEqual(checks[0].fields, { outcome: 'incomplete', reason: 'incomplete' }, label)
  }
})

test('有效绑定：用当前 binding 字段换票，token 缓存复用，日志记录 ok/expiresInSec 且不泄露', async () => {
  const { auth, log, exchangeCalls } = createScenario()
  const seenTokens = []
  const first = await auth.runRead(async (token) => {
    seenTokens.push(token)
    return { ok: 1 }
  })
  assert.deepEqual(first, { ok: 1 })
  const second = await auth.runRead(async (token) => {
    seenTokens.push(token)
    return { ok: 2 }
  })
  assert.deepEqual(second, { ok: 2 })
  assert.deepEqual(seenTokens, [TOKEN_A, TOKEN_A])
  assert.equal(exchangeCalls.length, 1)
  assert.equal(exchangeCalls[0].cookieToken, COOKIE_SECRET)
  assert.equal(exchangeCalls[0].accountId, ACCOUNT_ID)
  assert.deepEqual(exchangeCalls[0].role, { uid: UID, region: REGION })

  const checks = log.events('market.auth.check')
  assert.equal(checks.length, 2)
  assert.deepEqual(checks[0].fields, { outcome: 'ok' })

  const refresh = log.events('market.auth.refresh')
  assert.equal(refresh.length, 1)
  assert.equal(refresh[0].fields.reason, 'missing')
  assert.equal(refresh[0].fields.outcome, 'ok')

  const exchange = log.events('market.auth.exchange')
  assert.equal(exchange.length, 1)
  assert.equal(exchange[0].fields.outcome, 'ok')
  assert.equal(exchange[0].fields.expiresInSec, 172800)
  assert.equal(typeof exchange[0].fields.ms, 'number')
  assert.equal('token' in exchange[0].fields, false)

  assertNoSecrets(log.entries)
})

test('Max-Age 提前 5 分钟刷新，缓存有效期内不重复换票', async () => {
  let counter = 0
  const { auth, log, clock, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: counter === 1 ? TOKEN_A : TOKEN_B, maxAgeSeconds: 600 }
    },
  })
  const tokens = []
  await auth.runRead(async (token) => tokens.push(token))
  assert.deepEqual(tokens, [TOKEN_A])
  assert.equal(exchangeCalls.length, 1)

  clock.advance(5 * 60 * 1000 - 1)
  await auth.runRead(async (token) => tokens.push(token))
  assert.deepEqual(tokens, [TOKEN_A, TOKEN_A])
  assert.equal(exchangeCalls.length, 1)

  clock.advance(1)
  await auth.runRead(async (token) => tokens.push(token))
  assert.deepEqual(tokens, [TOKEN_A, TOKEN_A, TOKEN_B])
  assert.equal(exchangeCalls.length, 2)
  const refresh = log.events('market.auth.refresh')
  assert.deepEqual(refresh.map((entry) => entry.fields.reason), ['missing', 'expiring'])
  assert.equal(log.events('market.auth.exchange')[0].fields.expiresInSec, 600)
})

test('缺省 maxAgeSeconds 时按 48 小时过期并在到期前 5 分钟刷新', async () => {
  let counter = 0
  const { auth, log, clock, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: counter === 1 ? TOKEN_A : TOKEN_B }
    },
  })
  await auth.runRead(async () => 'first')
  clock.advance(48 * HOUR - 5 * 60 * 1000 - 1)
  await auth.runRead(async () => 'second')
  assert.equal(exchangeCalls.length, 1)
  clock.advance(1)
  await auth.runRead(async () => 'third')
  assert.equal(exchangeCalls.length, 2)
  assert.equal(log.events('market.auth.exchange')[0].fields.expiresInSec, 172800)
  assert.equal(log.events('market.auth.refresh')[1].fields.reason, 'expiring')
})

test('invalidate 清除缓存，下次使用 fresh exchange 且 refresh 原因为 invalidated', async () => {
  let counter = 0
  const { auth, log, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: counter === 1 ? TOKEN_A : TOKEN_B, maxAgeSeconds: 3600 }
    },
  })
  const tokens = []
  await auth.runRead(async (token) => tokens.push(token))
  auth.invalidate()
  await auth.runRead(async (token) => tokens.push(token))
  assert.deepEqual(tokens, [TOKEN_A, TOKEN_B])
  assert.equal(exchangeCalls.length, 2)
  const refresh = log.events('market.auth.refresh')
  assert.deepEqual(refresh.map((entry) => entry.fields.reason), [
    'missing',
    'invalidated',
    'invalidated',
  ])
})

test('绑定身份变化（accountId / uid / region）会重新换票', async () => {
  let counter = 0
  const { auth, log, state, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: `TOKEN_${counter}`, maxAgeSeconds: 3600 }
    },
  })
  const tokens = []
  await auth.runRead(async (token) => tokens.push(token))
  state.binding = binding({ accountId: 'account-other' })
  await auth.runRead(async (token) => tokens.push(token))
  state.binding = binding({ account: { uid: '100086002', region: REGION } })
  await auth.runRead(async (token) => tokens.push(token))
  state.binding = binding({ account: { uid: '100086002', region: 'asia' } })
  await auth.runRead(async (token) => tokens.push(token))
  assert.deepEqual(tokens, ['TOKEN_1', 'TOKEN_2', 'TOKEN_3', 'TOKEN_4'])
  assert.equal(exchangeCalls.length, 4)
  assert.deepEqual(exchangeCalls[1].role, { uid: UID, region: REGION })
  assert.deepEqual(
    log.events('market.auth.refresh').map((entry) => entry.fields.reason),
    ['missing', 'missing', 'missing', 'missing'],
  )
})

test('runRead 首次 auth 失败（-100）失效缓存并仅重试一次，第二次成功', async () => {
  let counter = 0
  const { auth, log, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: counter === 1 ? TOKEN_A : TOKEN_B, maxAgeSeconds: 3600 }
    },
  })
  const seenTokens = []
  let calls = 0
  const result = await auth.runRead(async (token) => {
    calls += 1
    seenTokens.push(token)
    if (calls === 1) {
      throw marketError('auth', { reason: 'expired', retcode: -100, status: 200 })
    }
    return 'recovered'
  })
  assert.equal(result, 'recovered')
  assert.equal(calls, 2)
  assert.deepEqual(seenTokens, [TOKEN_A, TOKEN_B])
  assert.equal(exchangeCalls.length, 2)
  const retry = log.events('market.auth.retry')
  assert.equal(retry.length, 1)
  assert.deepEqual(retry[0].fields, { op: 'read', attempt: 1, reason: '-100' })
  const refresh = log.events('market.auth.refresh')
  assert.deepEqual(refresh.map((entry) => entry.fields.reason), [
    'missing',
    'invalidated',
    'invalidated',
  ])
  assert.equal(refresh[0].fields.outcome, 'ok')
})

test('runRead 第二次仍为 auth 失败：抛出 auth expired，失效缓存，之后重新换票，重试日志仅一次', async () => {
  let counter = 0
  const { auth, log, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: counter === 1 ? TOKEN_A : TOKEN_B, maxAgeSeconds: 3600 }
    },
  })
  let calls = 0
  await assert.rejects(
    auth.runRead(async () => {
      calls += 1
      throw marketError('auth', { reason: 'expired', retcode: -100, status: 200 })
    }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'auth')
      assert.equal(error.needsBinding, true)
      assert.equal(error.reason, 'expired')
      assert.equal(error.retcode, -100)
      assert.equal(error.status, 200)
      assert.match(error.message, /过期/)
      return true
    },
  )
  assert.equal(calls, 2)
  assert.equal(exchangeCalls.length, 2)
  assert.equal(log.events('market.auth.retry').length, 1)

  let third = 0
  const next = await auth.runRead(async (token) => {
    third += 1
    return token
  })
  assert.equal(third, 1)
  assert.equal(exchangeCalls.length, 3)
  assert.equal(next, TOKEN_B)
})

test('runRead auth 检测覆盖 kind=auth、retcode=10001 与仅 retcode=-100 的 MarketError', async () => {
  for (const makeFailure of [
    () => marketError('auth', { reason: 'expired', retcode: 10001 }),
    () => {
      const error = marketError('unavailable', { retcode: -100 })
      return error
    },
    () => {
      const error = marketError('unavailable')
      error.needsBinding = true
      return error
    },
  ]) {
    const { auth, exchangeCalls } = createScenario()
    let calls = 0
    const value = await auth.runRead(async (token) => {
      calls += 1
      if (calls === 1) throw makeFailure()
      return token
    })
    assert.equal(value, TOKEN_A)
    assert.equal(calls, 2)
    assert.equal(exchangeCalls.length, 2)
  }
})

test('runRead 非 auth 错误不重试、不失效缓存，异常原样抛出', async () => {
  const { auth, log, exchangeCalls } = createScenario()
  const upstream = marketError('unavailable', { status: 503 })
  let firstCalls = 0
  await assert.rejects(
    auth.runRead(async () => {
      firstCalls += 1
      throw upstream
    }),
    (error) => error === upstream,
  )
  assert.equal(firstCalls, 1)
  assert.equal(exchangeCalls.length, 1)
  assert.equal(log.events('market.auth.retry').length, 0)

  const result = await auth.runRead(async (token) => token)
  assert.equal(result, TOKEN_A)
  assert.equal(exchangeCalls.length, 1)
})

test('runRead 首次 auth 失败后重试出现非 auth 错误：原样抛出且不再重试', async () => {
  const { auth, exchangeCalls } = createScenario()
  const second = marketError('server', { status: 500 })
  let calls = 0
  await assert.rejects(
    auth.runRead(async () => {
      calls += 1
      if (calls === 1) throw marketError('auth', { retcode: -100, reason: 'expired' })
      throw second
    }),
    (error) => error === second,
  )
  assert.equal(calls, 2)
  assert.equal(exchangeCalls.length, 2)
})

test('runPublish 只执行一次：auth 失败失效缓存并抛 expired，不重试、不发 retry 日志', async () => {
  let counter = 0
  const { auth, log, exchangeCalls } = createScenario({
    exchangeImpl: () => {
      counter += 1
      return { token: counter === 1 ? TOKEN_A : TOKEN_B, maxAgeSeconds: 3600 }
    },
  })
  let calls = 0
  await assert.rejects(
    auth.runPublish(async () => {
      calls += 1
      throw marketError('auth', { reason: 'expired', retcode: -100, status: 200 })
    }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'auth')
      assert.equal(error.needsBinding, true)
      assert.equal(error.reason, 'expired')
      assert.equal(error.retcode, -100)
      return true
    },
  )
  assert.equal(calls, 1)
  assert.equal(exchangeCalls.length, 1)
  assert.equal(log.events('market.auth.retry').length, 0)

  const tokens = []
  await auth.runRead(async (token) => tokens.push(token))
  assert.deepEqual(tokens, [TOKEN_B])
  assert.equal(exchangeCalls.length, 2)
  assert.equal(log.events('market.auth.refresh')[1].fields.reason, 'invalidated')
})

test('runPublish 成功返回 fn 结果；非 auth 错误不失效缓存', async () => {
  const { auth, exchangeCalls } = createScenario()
  const published = await auth.runPublish(async (token) => {
    assert.equal(token, TOKEN_A)
    return { remoteIds: ['1', '2'] }
  })
  assert.deepEqual(published, { remoteIds: ['1', '2'] })
  const failure = marketError('unavailable', { status: 500 })
  await assert.rejects(
    auth.runPublish(async () => {
      throw failure
    }),
    (error) => error === failure,
  )
  await auth.runRead(async (token) => token)
  assert.equal(exchangeCalls.length, 1)
})

test('swap exchange 失败：auth 失败保留诊断并记录 exchange error 日志，fn 不执行', async () => {
  const { auth, log } = createScenario({
    bindingValue: binding(),
    exchangeImpl: () => {
      throw marketError('auth', { reason: 'expired', retcode: -100, status: 200 })
    },
  })
  let called = 0
  await assert.rejects(auth.runRead(async () => { called += 1 }), (error) => {
    assert.equal(error.name, 'MarketError')
    assert.equal(error.kind, 'auth')
    assert.equal(error.needsBinding, true)
    assert.equal(error.reason, 'expired')
    assert.equal(error.retcode, -100)
    assert.equal(error.status, 200)
    return true
  })
  assert.equal(called, 0)
  const exchange = log.events('market.auth.exchange')
  assert.equal(exchange.length, 1)
  assert.equal(exchange[0].fields.outcome, 'error')
  assert.equal(exchange[0].fields.reason, 'expired')
  assert.equal(typeof exchange[0].fields.ms, 'number')
  assertNoSecrets(log.entries)
})

test('exchange 返回不可用错误原样透传；缺少 token 视为 server 且不缓存', async () => {
  const unavailable = marketError('unavailable', { status: 503 })
  const scenario1 = createScenario({
    exchangeImpl: () => {
      throw unavailable
    },
  })
  await assert.rejects(scenario1.auth.runRead(async () => 'x'), (error) => error === unavailable)
  assert.equal(scenario1.log.events('market.auth.exchange')[0].fields.outcome, 'error')

  const scenario2 = createScenario({
    exchangeImpl: () => ({ maxAgeSeconds: 100 }),
  })
  await assert.rejects(scenario2.auth.runRead(async () => 'x'), (error) => {
    assert.equal(error.name, 'MarketError')
    assert.equal(error.kind, 'server')
    return true
  })
  assert.equal(scenario2.log.events('market.auth.exchange')[0].fields.outcome, 'error')

  // 没有缓存：修复换票后下一次调用必须先换票
  let counter = 0
  const scenario3 = createScenario({
    exchangeImpl: () => {
      counter += 1
      return counter === 1 ? { token: '' } : { token: TOKEN_B, maxAgeSeconds: 100 }
    },
  })
  await assert.rejects(scenario3.auth.runRead(async () => 'x'))
  assert.equal(await scenario3.auth.runRead(async (token) => token), TOKEN_B)
})

test('exchange 未知异常归为 MarketError server，不泄露原始内容', async () => {
  const { auth, log } = createScenario({
    exchangeImpl: () => {
      throw new Error(`boom ${COOKIE_SECRET} ${TOKEN_A}`)
    },
  })
  await assert.rejects(auth.runRead(async () => 'x'), (error) => {
    assert.equal(error.name, 'MarketError')
    assert.equal(error.kind, 'server')
    assertNoSecrets(error.message)
    assertNoSecrets(error)
    return true
  })
  assert.equal(log.events('market.auth.exchange')[0].fields.outcome, 'error')
  assertNoSecrets(log.entries)
})

test('兼容顶层 uid/region 绑定字段并传入 exchange role', async () => {
  const { auth, exchangeCalls } = createScenario({
    bindingValue: {
      accountId: ACCOUNT_ID,
      cookieToken: COOKIE_SECRET,
      uid: UID,
      region: REGION,
    },
  })
  const token = await auth.runRead(async (value) => value)
  assert.equal(token, TOKEN_A)
  assert.deepEqual(exchangeCalls[0].role, { uid: UID, region: REGION })
})

test('status 返回绑定与令牌快照，不泄露 token/cookie', async () => {
  const { auth, clock, state } = createScenario({
    exchangeImpl: () => ({ token: TOKEN_A, maxAgeSeconds: 3600 }),
  })
  const expectedKey = `${ACCOUNT_ID}\u0000${UID}\u0000${REGION}`

  const unbound = await createScenario({ bindingValue: null }).auth.status()
  assert.equal(unbound.bound, false)
  assert.equal(unbound.complete, false)
  assert.equal(unbound.ready, false)
  assert.equal(unbound.reason, 'unbound')
  assert.equal(unbound.hasToken, false)
  assert.equal('accountKey' in unbound, false)

  const incomplete = await createScenario({
    bindingValue: binding({ cookieToken: '' }),
  }).auth.status()
  assert.equal(incomplete.bound, true)
  assert.equal(incomplete.complete, false)
  assert.equal(incomplete.ready, false)
  assert.equal(incomplete.reason, 'incomplete')
  assert.equal(incomplete.hasToken, false)
  assert.equal('accountKey' in incomplete, false)

  const before = await auth.status()
  assert.equal(before.bound, true)
  assert.equal(before.complete, true)
  assert.equal(before.ready, true)
  assert.equal(before.hasToken, false)
  assert.equal(before.expiresAt, null)
  assert.deepEqual(before.identity, { accountId: ACCOUNT_ID, uid: UID, region: REGION })
  assert.equal(before.accountKey, expectedKey)

  await auth.runRead(async () => 'ok')
  const after = await auth.status()
  assert.equal(after.ready, true)
  assert.equal(after.hasToken, true)
  assert.equal(after.accountKey, expectedKey)
  assert.equal(after.expiresAt, new Date(clock.now() + 3600 * 1000).toISOString())
  assertNoSecrets(after)
  assertNoSecrets(JSON.stringify(after))

  auth.invalidate()
  assert.equal((await auth.status()).hasToken, false)

  state.binding = null
  assert.equal((await auth.status()).reason, 'unbound')
})

test('status 会 await 异步 readBinding，完成绑定时返回稳定 accountKey（与 token 缓存 key 相同）', async () => {
  const clock = makeClock()
  const log = makeLog()
  const exchangeCalls = []
  const source = {
    async exchangeToken(args) {
      exchangeCalls.push(args)
      return { token: TOKEN_A, maxAgeSeconds: 3600 }
    },
  }
  let hold = true
  let releaseHold
  let holdPromise = new Promise((resolve) => {
    releaseHold = resolve
  })
  let current = binding()
  const auth = createMarketAuth({
    source,
    readBinding: async () => {
      if (hold) await holdPromise
      return current
    },
    now: clock.now,
    log,
  })

  const pending = auth.status()
  assert.equal(typeof pending.then, 'function')
  let settled = false
  pending.then(() => {
    settled = true
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(settled, false, 'status() 不能在 readBinding 完成前解析')
  hold = false
  releaseHold()
  const before = await pending
  assert.deepEqual(before, {
    bound: true,
    complete: true,
    ready: true,
    identity: { accountId: ACCOUNT_ID, uid: UID, region: REGION },
    accountKey: `${ACCOUNT_ID}\u0000${UID}\u0000${REGION}`,
    hasToken: false,
    expiresAt: null,
  })
  assertNoSecrets(before)
  assertNoSecrets(JSON.stringify(before))

  await auth.runRead(async (token) => {
    assert.equal(token, TOKEN_A)
    return 'ok'
  })
  const after = await auth.status()
  assert.deepEqual(after, {
    bound: true,
    complete: true,
    ready: true,
    identity: { accountId: ACCOUNT_ID, uid: UID, region: REGION },
    accountKey: `${ACCOUNT_ID}\u0000${UID}\u0000${REGION}`,
    hasToken: true,
    expiresAt: new Date(clock.now() + 3600 * 1000).toISOString(),
  })
  assertNoSecrets(after)

  // 换绑为不完整绑定：accountKey 必须消失，不能复用旧 identity。
  current = binding({ cookieToken: '' })
  hold = true
  holdPromise = new Promise((resolve) => {
    releaseHold = resolve
  })
  const incompletePending = auth.status()
  await new Promise((resolve) => setImmediate(resolve))
  let incompleteSettled = false
  incompletePending.then(() => {
    incompleteSettled = true
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(incompleteSettled, false)
  hold = false
  releaseHold()
  const incomplete = await incompletePending
  assert.deepEqual(incomplete, {
    bound: true,
    complete: false,
    ready: false,
    reason: 'incomplete',
    identity: null,
    hasToken: false,
    expiresAt: null,
  })
  assert.equal('accountKey' in incomplete, false)

  current = null
  const unbound = await auth.status()
  assert.deepEqual(unbound, {
    bound: false,
    complete: false,
    ready: false,
    reason: 'unbound',
    identity: null,
    hasToken: false,
    expiresAt: null,
  })
  assert.equal('accountKey' in unbound, false)
})

test('readBinding 拒绝或同步抛错：status/runRead 不伪造绑定、不产生未处理拒绝，并记录绑定错误日志', async () => {
  const secret = 'BINDING_READ_FAIL_SECRET_XYZ'
  const rejections = [
    async () => {
      throw new Error(secret)
    },
    () => {
      throw new Error(secret)
    },
    () => Promise.reject(new Error(secret)),
  ]
  for (const readBinding of rejections) {
    const scenario = createScenario({ readBinding })
    const result = await scenario.auth.status()
    assert.deepEqual(result, {
      bound: false,
      complete: false,
      ready: false,
      identity: null,
      hasToken: false,
      expiresAt: null,
    })
    assert.equal('accountKey' in result, false)
    assert.equal('reason' in result, false)
    assertNoSecrets(result)
    assertNoSecrets(JSON.stringify(result))
    let check = scenario.log.events('market.auth.check')[0]
    assert.deepEqual(check.fields, { outcome: 'error', reason: 'binding-error' })

    await assert.rejects(scenario.auth.runRead(async () => 'never'), (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'server')
      assert.equal(error.needsBinding, undefined)
      assert.equal(error.reason, undefined)
      assert.match(error.message, /绑定/)
      assertNoSecrets(error)
      assertNoSecrets(error.message)
      return true
    })
    await assert.rejects(scenario.auth.runPublish(async () => 'never'), (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'server')
      assertNoSecrets(error)
      return true
    })
    assert.equal(scenario.exchangeCalls.length, 0)
    const checks = scenario.log.events('market.auth.check')
    assert.equal(checks.length, 3)
    for (const entry of checks) {
      assert.deepEqual(entry.fields, { outcome: 'error', reason: 'binding-error' })
    }
    assertNoSecrets(scenario.log.entries)
  }
})

test('runRead 重试日志记录实际失败原因/retcode，而不是硬编码 -100', async () => {
  const cases = [
    [marketError('auth', { reason: 'expired', retcode: 10001 }), '10001'],
    [marketError('auth', { reason: 'expired' }), 'expired'],
    [marketError('unavailable', { retcode: -100 }), '-100'],
  ]
  for (const [failure, expectedReason] of cases) {
    const { auth, log } = createScenario()
    let calls = 0
    const value = await auth.runRead(async (token) => {
      calls += 1
      if (calls === 1) throw failure
      return token
    })
    assert.equal(value, TOKEN_A)
    assert.equal(calls, 2)
    const retry = log.events('market.auth.retry')
    assert.equal(retry.length, 1)
    assert.deepEqual(retry[0].fields, { op: 'read', attempt: 1, reason: expectedReason })
  }
})

test('invalidate 在清空缓存前记录 invalidated 原因，无缓存时不记录', async () => {
  const empty = createScenario()
  empty.auth.invalidate()
  assert.equal(empty.log.events('market.auth.refresh').length, 0)

  const { auth, log } = createScenario({
    exchangeImpl: () => ({ token: TOKEN_A, maxAgeSeconds: 3600 }),
  })
  await auth.runRead(async () => 'ok')
  auth.invalidate()
  let refresh = log.events('market.auth.refresh')
  assert.deepEqual(
    refresh.map((entry) => entry.fields),
    [
      { reason: 'missing', outcome: 'ok' },
      { reason: 'invalidated', outcome: 'cleared' },
    ],
  )
  assert.equal((await auth.status()).hasToken, false)
  await auth.runRead(async () => 'ok')
  refresh = log.events('market.auth.refresh')
  assert.deepEqual(
    refresh.map((entry) => entry.fields),
    [
      { reason: 'missing', outcome: 'ok' },
      { reason: 'invalidated', outcome: 'cleared' },
      { reason: 'invalidated', outcome: 'ok' },
    ],
  )
})

test('并发读取在冷缓存时合并为一次 exchange；换票期间的 invalidate 不会回填旧 token', async () => {
  {
    let release
    const gate = new Promise((resolve) => {
      release = resolve
    })
    const { auth, exchangeCalls, log } = createScenario({
      exchangeImpl: async () => {
        await gate
        return { token: TOKEN_A, maxAgeSeconds: 3600 }
      },
    })
    const seen = []
    const first = auth.runRead(async (token) => {
      seen.push(token)
      return 'a'
    })
    const second = auth.runRead(async (token) => {
      seen.push(token)
      return 'b'
    })
    await new Promise((resolve) => setImmediate(resolve))
    release()
    assert.deepEqual(await Promise.all([first, second]), ['a', 'b'])
    assert.deepEqual(seen, [TOKEN_A, TOKEN_A])
    assert.equal(exchangeCalls.length, 1)
    assert.equal(log.events('market.auth.exchange').length, 1)
  }
  {
    let release
    const gate = new Promise((resolve) => {
      release = resolve
    })
    let count = 0
    const { auth, exchangeCalls } = createScenario({
      exchangeImpl: async () => {
        count += 1
        if (count === 1) await gate
        return { token: count === 1 ? TOKEN_A : TOKEN_B, maxAgeSeconds: 3600 }
      },
    })
    const first = auth.runRead(async (token) => token)
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(exchangeCalls.length, 1)
    auth.invalidate()
    release()
    assert.equal(await first, TOKEN_A)
    assert.equal((await auth.status()).hasToken, false)
    assert.equal(await auth.runRead(async (token) => token), TOKEN_B)
    assert.equal(exchangeCalls.length, 2)
  }
})

test('所有 auth 日志字段仅含允许的枚举/时长，绝不含 token、cookie 或 ltoken', async () => {
  const { auth, log } = createScenario({
    exchangeImpl: (args, index) =>
      index === 1 ? { token: TOKEN_A, maxAgeSeconds: 900 } : { token: TOKEN_B, maxAgeSeconds: 900 },
  })
  await auth.runRead(async (token) => {
    assert.equal(token, TOKEN_A)
    return 'ok'
  })
  auth.invalidate()
  await auth.runRead(async (token) => {
    assert.equal(token, TOKEN_B)
    return 'ok'
  })
  const allowed = {
    'market.auth.check': new Set(['outcome', 'reason']),
    'market.auth.exchange': new Set(['outcome', 'reason', 'expiresInSec', 'ms']),
    'market.auth.refresh': new Set(['reason', 'outcome']),
    'market.auth.retry': new Set(['op', 'attempt', 'reason']),
  }
  assert.ok(log.entries.length > 0)
  for (const entry of log.entries) {
    assert.ok(allowed[entry.event], `unexpected event ${entry.event}`)
    for (const key of Object.keys(entry.fields)) {
      assert.ok(allowed[entry.event].has(key), `unexpected field ${entry.event}.${key}`)
    }
  }
  for (const event of [
    'market.auth.check',
    'market.auth.exchange',
    'market.auth.refresh',
  ]) {
    assert.ok(log.events(event).length > 0, `expected ${event}`)
  }
  assertNoSecrets(log.entries)
})
