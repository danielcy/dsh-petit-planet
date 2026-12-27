// Offline tests for src/host/market-xbgdtool-writer.js.
//
// Uses a fake fetch and fake clock/log: no real network, no Cookie/Authorization.

import assert from 'node:assert/strict'
import test from 'node:test'

import { createXbgdtoolWriter } from '../src/host/market-xbgdtool-writer.js'

function createLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields: fields ?? {} })
  return {
    entries,
    log: { info: record('info'), warn: record('warn'), error: record('error') },
    events: (name) => entries.filter((entry) => entry.event === name),
  }
}

function jsonResponse(status, body) {
  const ok = status >= 200 && status < 300
  return {
    ok,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  }
}

function setup({ fetchImpl, timeoutMs = 10000, baseUrl, now } = {}) {
  const log = createLog()
  const calls = []
  const fakeFetch =
    fetchImpl ??
    (async (url, init) => {
      calls.push({ url, init })
      return jsonResponse(200, { ok: true })
    })
  let t = 1000
  const clock = now ?? (() => t)
  const writer = createXbgdtoolWriter({
    fetchImpl: fakeFetch,
    now: clock,
    timeoutMs,
    ...(baseUrl === undefined ? {} : { baseUrl }),
    log: log.log,
  })
  return {
    writer,
    log,
    calls,
    fetchImpl: fakeFetch,
    advance: (ms) => {
      t += ms
    },
  }
}

const PAYLOAD = {
  code: 'ABCD1234',
  day: '20814',
  prices: [{ name: '苹果', onlineItemId: 1001, price: 10 }],
  seeds: [{ name: '土豆种子', onlineItemId: 2002 }],
  shop: [{ name: '小圆凳', onlineItemId: 3003, price: 100 }],
}

test('publish 只 POST /9QOGpLQP5SxypD4W/v1/guest/publish，credentials omit，无 Cookie/Authorization，body 键精确且 shareSanha 默认 true', async () => {
  const { writer, calls, log } = setup()
  const result = await writer.publish(PAYLOAD)
  assert.equal(calls.length, 1)
  const { url, init } = calls[0]
  assert.equal(url, 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/guest/publish')
  assert.equal(init.method, 'POST')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.headers['Content-Type'], 'application/json')
  const names = Object.keys(init.headers).map((key) => key.toLowerCase())
  assert.ok(!names.includes('cookie'))
  assert.ok(!names.includes('authorization'))
  for (const value of Object.values(init.headers)) {
    assert.ok(!String(value).toLowerCase().includes('cookie'))
    assert.ok(!String(value).toLowerCase().includes('authorization'))
  }
  const body = JSON.parse(init.body)
  assert.deepEqual(Object.keys(body).sort(), ['code', 'day', 'prices', 'seeds', 'shareSanha', 'shop'])
  assert.equal(body.code, 'ABCD1234')
  assert.equal(body.shareSanha, true)
  assert.equal(typeof body.shareSanha, 'boolean')
  assert.equal('consign' in body, false)
  assert.deepEqual(body.prices, { 苹果: 10 })
  assert.deepEqual(body.seeds, [2002])
  assert.deepEqual(body.shop, [3003])
  assert.equal(body.day, 20814)
  assert.equal(typeof body.day, 'number')
  assert.deepEqual(result, { counts: { prices: 1, seeds: 1, shop: 1 } })
  assert.equal('remoteIds' in result, false)
  const request = log.events('market.xbgdtool.request')
  assert.equal(request.length, 1)
  assert.deepEqual(request[0].fields, {
    outcome: 'ok',
    status: 200,
    ms: 0,
    prices: 1,
    seeds: 1,
    shop: 1,
    shareSanha: true,
  })
  assert.equal(log.events('market.xbgdtool.error').length, 0)
  const serialized = JSON.stringify(log.entries)
  assert.ok(!serialized.includes('ABCD1234'))
  assert.ok(!serialized.includes('Cookie'))
  assert.ok(!serialized.includes('Authorization'))
})

test('shareSanha 显式 false 仍以 boolean 发送；未传的块补空数组，body 始终含全部键', async () => {
  const { writer, calls } = setup()
  await writer.publish({ code: 'CODE0001', shareSanha: false, day: '3', prices: [], seeds: [], shop: [] })
  const body = JSON.parse(calls[0].init.body)
  assert.deepEqual(Object.keys(body).sort(), ['code', 'day', 'prices', 'seeds', 'shareSanha', 'shop'])
  assert.equal(body.shareSanha, false)
  assert.equal(typeof body.shareSanha, 'boolean')
  assert.equal(body.day, 3)
  assert.equal(typeof body.day, 'number')
  assert.deepEqual(body.prices, {})
  assert.deepEqual(body.seeds, [])
  assert.deepEqual(body.shop, [])
})

test('baseUrl 尾部斜杠被规范化，仍只请求带 API 前缀的 /v1/guest/publish', async () => {
  const { writer, calls } = setup({ baseUrl: 'https://example.test/' })
  await writer.publish(PAYLOAD)
  assert.equal(calls[0].url, 'https://example.test/9QOGpLQP5SxypD4W/v1/guest/publish')
})

test('上游安全 ids 作为 remoteIds 返回，counts 按输入块长度计算', async () => {
  const fetchImpl = async () => jsonResponse(200, { ok: true, data: { remote_ids: ['r1', 42, '', null, { x: 1 }] } })
  const { writer } = setup({ fetchImpl })
  const result = await writer.publish({ ...PAYLOAD, seeds: [], shop: [] })
  assert.deepEqual(result.counts, { prices: 1, seeds: 0, shop: 0 })
  assert.deepEqual(result.remoteIds, ['r1', '42'])
})

test('2xx 但上游可读错误标记 → unavailable，无 uncertain，message 可读', async () => {
  const fetchImpl = async () => jsonResponse(200, { ok: false, message: '星空码已过期' })
  const { writer, log } = setup({ fetchImpl })
  await assert.rejects(
    () => writer.publish(PAYLOAD),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.message, '星空码已过期')
      assert.notEqual(error.uncertain, true)
      assert.equal('retcode' in error, false)
      assert.equal('body' in error, false)
      return true
    },
  )
  assert.deepEqual(
    { ...log.events('market.xbgdtool.error')[0].fields },
    { kind: 'unavailable', status: 200, uncertain: false },
  )
  const request = log.events('market.xbgdtool.request')[0]
  assert.equal(request.level, 'warn')
  assert.equal(request.fields.outcome, 'error')
  assert.equal(request.fields.status, 200)
  assert.equal(request.fields.prices, 1)
  assert.equal(request.fields.seeds, 1)
  assert.equal(request.fields.shop, 1)
  assert.equal(request.fields.shareSanha, true)
  assert.ok(!JSON.stringify(log.entries).includes('ABCD1234'))
})

test('上游可读错误回显星空码时从错误中脱敏，且不进入日志', async () => {
  const secret = 'SECRET-CODE-9'
  const fetchImpl = async () => jsonResponse(400, { error: { message: `星空码 ${secret} 无效` } })
  const { writer, log } = setup({ fetchImpl })
  await assert.rejects(
    () => writer.publish({ ...PAYLOAD, code: secret }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'unavailable')
      assert.ok(!error.message.includes(secret))
      assert.ok(!JSON.stringify(error).includes(secret))
      return true
    },
  )
  assert.ok(!JSON.stringify(log.entries).includes(secret))
})

test('非 2xx 使用上游可读错误，无 uncertain；无 body 时给出通用可读错误', async () => {
  const withMessage = setup({
    fetchImpl: async () => jsonResponse(400, { error: { message: '请求参数不正确' } }),
  })
  await assert.rejects(
    () => withMessage.writer.publish(PAYLOAD),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.message, '请求参数不正确')
      assert.equal(error.status, 400)
      assert.notEqual(error.uncertain, true)
      return true
    },
  )
  assert.deepEqual(withMessage.log.events('market.xbgdtool.error')[0].fields, {
    kind: 'unavailable',
    status: 400,
    uncertain: false,
  })

  const noBody = setup({ fetchImpl: async () => jsonResponse(500, '') })
  await assert.rejects(
    () => noBody.writer.publish(PAYLOAD),
    (error) => {
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.status, 500)
      assert.equal(error.uncertain, undefined)
      assert.ok(/500/.test(error.message) || error.message.length > 0)
      return true
    },
  )
})

test('网络失败 → unavailable + uncertain:true，且已分类日志', async () => {
  const fetchImpl = async () => {
    throw new Error('connect ECONNREFUSED')
  }
  const { writer, log } = setup({ fetchImpl })
  await assert.rejects(
    () => writer.publish(PAYLOAD),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.uncertain, true)
      assert.ok(error.message.includes('未知') || error.message.includes('重试'))
      return true
    },
  )
  assert.equal(log.events('market.xbgdtool.error')[0].fields.kind, 'unavailable')
  assert.equal(log.events('market.xbgdtool.error')[0].fields.uncertain, true)
  assert.equal(log.events('market.xbgdtool.request')[0].fields.outcome, 'error')
})

test('超时 → unavailable + uncertain:true，并触发 abort', async () => {
  let aborted = false
  const fetchImpl = async (url, init) =>
    new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        aborted = true
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      })
    })
  const { writer, log } = setup({ fetchImpl, timeoutMs: 20 })
  await assert.rejects(
    () => writer.publish(PAYLOAD),
    (error) => {
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.uncertain, true)
      return true
    },
  )
  assert.equal(aborted, true)
  assert.equal(log.events('market.xbgdtool.error')[0].fields.uncertain, true)
})

test('响应不完整 / 非法 JSON / body 读取失败 → unavailable + uncertain:true', async () => {
  const cases = [
    async () => ({ ok: true, status: 200, text: async () => '' }),
    async () => ({ ok: true, status: 200, text: async () => '{"ok":true' }),
    async () => ({ ok: true, status: 200, text: async () => '[]' }),
    async () => ({ ok: true, status: 200, text: async () => 'null' }),
    async () => ({ ok: true, status: 200, text: async () => '"ok"' }),
    async () => ({
      ok: true,
      status: 200,
      text: async () => {
        throw new Error('stream closed')
      },
    }),
    async () => ({ ok: true, status: 200 }),
  ]
  for (const fetchImpl of cases) {
    const { writer } = setup({ fetchImpl })
    await assert.rejects(
      () => writer.publish(PAYLOAD),
      (error) => {
        assert.equal(error.name, 'MarketError')
        assert.equal(error.kind, 'unavailable')
        assert.equal(error.uncertain, true)
        return true
      },
    )
  }
})

test('返回 retcode 非 0 视为上游可读错误，无 uncertain', async () => {
  const fetchImpl = async () => jsonResponse(200, { retcode: 1001, message: '游客发布被拒绝' })
  const { writer } = setup({ fetchImpl })
  await assert.rejects(
    () => writer.publish(PAYLOAD),
    (error) => {
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.message, '游客发布被拒绝')
      assert.notEqual(error.uncertain, true)
      return true
    },
  )
})

test('参数不合法 → MarketError invalid，不发请求', async () => {
  const { writer, calls } = setup()
  const invalidInputs = [
    {},
    { code: '', day: '1', prices: [], seeds: [], shop: [] },
    { code: 'X', day: '', prices: [], seeds: [], shop: [] },
    { code: 'X', day: 1, prices: null, seeds: [], shop: [] },
    { code: 'X', day: 1, prices: {}, seeds: [], shop: [] },
    { code: 'X', day: 1, prices: [{ name: '', price: 1 }], seeds: [], shop: [] },
    { code: 'X', day: 1, prices: [{ name: '苹果' }], seeds: [], shop: [] },
    { code: 'X', day: 1, prices: [], seeds: [{}], shop: [] },
    { code: 'X', day: 1, prices: [], seeds: [], shop: [{ onlineItemId: 0 }] },
  ]
  for (const input of invalidInputs) {
    await assert.rejects(
      () => writer.publish(input),
      (error) => {
        assert.equal(error.name, 'MarketError')
        assert.equal(error.kind, 'invalid')
        return true
      },
    )
  }
  assert.equal(calls.length, 0)
})

test('不向日志记录 code、请求体或 cookie', async () => {
  const fetchImpl = async () => jsonResponse(200, { ok: true })
  const { writer, log } = setup({ fetchImpl })
  await writer.publish(PAYLOAD)
  const raw = JSON.stringify(log.entries)
  for (const forbidden of ['ABCD1234', '小圆凳', '土豆种子', 'password', 'e_hyg_token']) {
    assert.ok(!raw.includes(forbidden))
  }
  assert.equal(log.events('market.xbgdtool.request')[0].fields.shareSanha, true)
})

test('2xx 任意解析后的 JSON 对象视为成功（无需成功标记；空对象与 planet 响应也成功）', async () => {
  const bodies = [
    {},
    { planet: { prices: 1, seeds: 1, shop: 1 } },
    { message: 'ok' },
    { unexpected: true },
    { data: null },
    { ok: true },
    { success: true },
    { code: 0 },
    { code: 200 },
    { retcode: 0 },
    { retcode: 200 },
    { status: 200 },
    { data: { done: true } },
    { remote_ids: ['r1'] },
  ]
  for (const body of bodies) {
    const { writer, log } = setup({ fetchImpl: async () => jsonResponse(200, body) })
    const result = await writer.publish(PAYLOAD)
    assert.deepEqual(result.counts, { prices: 1, seeds: 1, shop: 1 }, `body=${JSON.stringify(body)}`)
    const request = log.events('market.xbgdtool.request')
    assert.equal(request.length, 1, `body=${JSON.stringify(body)}`)
    assert.equal(request[0].fields.outcome, 'ok', `body=${JSON.stringify(body)}`)
    assert.equal(log.events('market.xbgdtool.error').length, 0, `body=${JSON.stringify(body)}`)
  }
})

test('2xx 显式错误标记仍失败（error/ok:false/success:false/retcode/code 非 0/200）且不标 uncertain', async () => {
  const cases = [
    [{ error: '星空码已过期' }, '星空码已过期'],
    [{ error: { message: '请求参数不正确' } }, '请求参数不正确'],
    [{ error: true, message: '游客发布被拒绝' }, '游客发布被拒绝'],
    [{ ok: false, message: '登录态失效' }, '登录态失效'],
    [{ success: false, message: '发布被拒绝' }, '发布被拒绝'],
    [{ retcode: 1001, message: '游客发布被拒绝' }, '游客发布被拒绝'],
    [{ code: 500, message: '服务错误' }, '服务错误'],
  ]
  for (const [body, expectedMessage] of cases) {
    const { writer, log } = setup({ fetchImpl: async () => jsonResponse(200, body) })
    await assert.rejects(
      () => writer.publish(PAYLOAD),
      (error) => {
        assert.equal(error.name, 'MarketError', JSON.stringify(body))
        assert.equal(error.kind, 'unavailable', JSON.stringify(body))
        assert.equal(error.message, expectedMessage, JSON.stringify(body))
        assert.notEqual(error.uncertain, true, JSON.stringify(body))
        assert.equal('retcode' in error, false, JSON.stringify(body))
        assert.equal('body' in error, false, JSON.stringify(body))
        return true
      },
      `body=${JSON.stringify(body)}`,
    )
    assert.deepEqual(
      log.events('market.xbgdtool.error')[0].fields,
      { kind: 'unavailable', status: 200, uncertain: false },
      `body=${JSON.stringify(body)}`,
    )
    assert.equal(log.events('market.xbgdtool.request')[0].level, 'warn', `body=${JSON.stringify(body)}`)
    assert.ok(!JSON.stringify(log.entries).includes('ABCD1234'), `body=${JSON.stringify(body)}`)
  }
})

test('没有可用的 fetch 时不发请求：unavailable 且不标 uncertain', async () => {
  const log = createLog()
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = undefined
    const writer = createXbgdtoolWriter({ log: log.log, now: () => 1000 })
    await assert.rejects(
      () => writer.publish(PAYLOAD),
      (error) => {
        assert.equal(error.name, 'MarketError')
        assert.equal(error.kind, 'unavailable')
        assert.notEqual(error.uncertain, true)
        assert.ok(typeof error.message === 'string' && error.message.length > 0)
        return true
      },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
  assert.deepEqual(log.events('market.xbgdtool.error')[0].fields, {
    kind: 'unavailable',
    uncertain: false,
  })
  const request = log.events('market.xbgdtool.request')[0]
  assert.equal(request.level, 'warn')
  assert.equal(request.fields.outcome, 'error')
  assert.equal(request.fields.prices, 1)
  assert.equal(request.fields.seeds, 1)
  assert.equal(request.fields.shop, 1)
})
