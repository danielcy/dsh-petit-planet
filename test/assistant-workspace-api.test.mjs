// External-behaviour checks for the assistant workspace HTTP surface.
// Handlers are called directly with fake req/res objects; no HTTP server or real
// home directory is used. Run with: node --test test/assistant-workspace-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createAssistantWorkspaceApi } from '../src/host/assistant-workspace-api.js'
import { createAssistantWorkspace } from '../src/host/assistant-workspace.js'
import { ROUTE_PREFIX } from '../src/host/constants.js'
import { inject as hostInject } from '../src/host/index.js'
import { createApiHandler } from '../src/host/routes.js'

const INVALID_MODE_MESSAGE = '图标模式仅支持 css 或 emoji'
const INVALID_JSON_MESSAGE = '请求体不是合法 JSON'

function createReq({ method = 'GET', url = '/', headers = {}, body } = {}) {
  return {
    method,
    url,
    headers,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(body)
    },
  }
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
    /** @param {string | Buffer} [body] */
    end(body) {
      this.body = body === undefined ? undefined : String(body)
    },
  }
}

function captureLog() {
  /** @type {{level: string, event: string, fields: Record<string, any>}[]} */
  const entries = []
  /** @param {string} level */
  const at = (level) => (event, fields = {}) => entries.push({ level, event, fields })
  return { entries, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

function event(entries, name) {
  const matches = entries.filter((entry) => entry.event === name)
  assert.ok(matches.length > 0, `缺少日志事件 ${name}`)
  return matches.at(-1)
}

function makeState(overrides = {}) {
  return {
    status: 'ready',
    workspaceId: 'ws-1',
    path: '/tmp/planet_assistant',
    title: '谷地助理',
    stage: null,
    message: null,
    iconMode: null,
    ...overrides,
  }
}

/**
 * Minimal fake of the t2 state machine, recording every call.
 * @param {object} [initial]
 * @param {{ onEnsure?: () => object, onSetIconMode?: (mode: string) => object }} [behaviour]
 */
function createFakeWorkspace(initial = {}, behaviour = {}) {
  let state = makeState(initial)
  const calls = { getState: 0, ensure: 0, setIconMode: [] }
  return {
    calls,
    workspace: {
      getState() {
        calls.getState += 1
        return { ...state }
      },
      async ensure() {
        calls.ensure += 1
        if (behaviour.onEnsure) state = { ...state, ...behaviour.onEnsure() }
        return { ...state }
      },
      async setIconMode(mode) {
        calls.setIconMode.push(mode)
        state = behaviour.onSetIconMode
          ? { ...state, ...behaviour.onSetIconMode(mode) }
          : { ...state, iconMode: mode }
        return { ...state }
      },
    },
  }
}

function assertEnvelopeHeaders(res) {
  assert.equal(res.statusCode, 200)
  assert.equal(res.getHeader('content-type'), 'application/json; charset=utf-8')
  assert.equal(res.getHeader('cache-control'), 'no-store')
}

async function request(handler, options) {
  const res = createRes()
  const owned = await handler(createReq(options), res)
  assert.equal(owned, true, `${options?.method ?? 'GET'} ${options?.url} 应由 API handler 接管`)
  return res
}

function assistantUrl(route) {
  return `${ROUTE_PREFIX}/${route}`
}

// ---------------------------------------------------------------------------
// Direct handler: routing, envelopes, headers, logging
// ---------------------------------------------------------------------------

test('GET assistant/state：ok 信封、状态字段、no-store，不触发 ensure/setIconMode', async () => {
  const { workspace, calls } = createFakeWorkspace({ stage: null })
  const { entries, log } = captureLog()
  const api = createAssistantWorkspaceApi({ workspace, log })

  const res = createRes()
  const owned = await api(
    'assistant/state',
    createReq({ method: 'GET', url: assistantUrl('assistant/state') }),
    res,
  )

  assert.equal(owned, true)
  assertEnvelopeHeaders(res)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, true)
  assert.deepEqual(body.state, makeState({ stage: null }))
  assert.deepEqual(calls, { getState: 1, ensure: 0, setIconMode: [] })

  const logged = event(entries, 'assistant.api.state')
  assert.equal(logged.level, 'info')
  assert.equal(logged.fields.status, 'ready')
  assert.equal(logged.fields.workspaceId, 'ws-1')
  assert.equal(logged.fields.stage, null)
})

test('未认领的路由或方法返回 false 且不写响应', async () => {
  const { workspace, calls } = createFakeWorkspace()
  const { log } = captureLog()
  const api = createAssistantWorkspaceApi({ workspace, log })

  const cases = [
    ['assistant/state', 'POST'],
    ['assistant/state', 'PUT'],
    ['assistant/retry', 'GET'],
    ['assistant/retry', 'PUT'],
    ['assistant/icon-mode', 'GET'],
    ['assistant/icon-mode', 'DELETE'],
    ['state', 'GET'],
    ['assistant/unknown', 'GET'],
    ['assistant/state/extra', 'GET'],
  ]

  for (const [route, method] of cases) {
    const res = createRes()
    const owned = await api(route, createReq({ method, url: assistantUrl(route) }), res)
    assert.equal(owned, false, `${method} ${route} 不应被认领`)
    assert.equal(res.statusCode, 200, `${method} ${route} 不应改动状态码`)
    assert.equal(res.body, undefined, `${method} ${route} 不应写响应体`)
  }
  assert.deepEqual(calls, { getState: 0, ensure: 0, setIconMode: [] })
})

test('POST assistant/retry：await ensure 后返回最新状态，失败仍是 ok:true', async () => {
  const { workspace, calls } = createFakeWorkspace(
    { status: 'pending', workspaceId: null, stage: null },
    {
      onEnsure: () => ({ status: 'failed', workspaceId: null, stage: 'create', message: 'boom' }),
    },
  )
  const { entries, log } = captureLog()
  const api = createAssistantWorkspaceApi({ workspace, log })

  const res = createRes()
  const owned = await api(
    'assistant/retry',
    createReq({ method: 'POST', url: assistantUrl('assistant/retry') }),
    res,
  )

  assert.equal(owned, true)
  assertEnvelopeHeaders(res)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, true)
  assert.equal(body.state.status, 'failed')
  assert.equal(body.state.stage, 'create')
  assert.equal(body.state.message, 'boom')
  assert.equal(calls.ensure, 1)

  const logged = event(entries, 'assistant.api.retry')
  assert.equal(logged.level, 'info')
  assert.equal(logged.fields.status, 'failed')
  assert.equal(logged.fields.stage, 'create')
  assert.equal('joinedInFlight' in logged.fields, false)
})

test('POST assistant/icon-mode：css/emoji 合法值写入并返回状态信封', async () => {
  for (const mode of ['css', 'emoji']) {
    const { workspace, calls } = createFakeWorkspace()
    const { entries, log } = captureLog()
    const api = createAssistantWorkspaceApi({ workspace, log })

    const res = createRes()
    const owned = await api(
      'assistant/icon-mode',
      createReq({
        method: 'POST',
        url: assistantUrl('assistant/icon-mode'),
        body: JSON.stringify({ mode }),
      }),
      res,
    )

    assert.equal(owned, true)
    assertEnvelopeHeaders(res)
    const body = JSON.parse(res.body)
    assert.equal(body.ok, true)
    assert.equal(body.state.iconMode, mode)
    assert.deepEqual(calls.setIconMode, [mode])

    const logged = event(entries, 'assistant.api.icon-mode')
    assert.equal(logged.level, 'info')
    assert.equal(logged.fields.requestedMode, mode)
    assert.equal(logged.fields.outcome, 'applied')
    assert.equal(logged.fields.status, 'ready')
    assert.equal(logged.fields.workspaceId, 'ws-1')
  }
})

test('POST assistant/icon-mode：空/缺失/非字符串/非法字符串一律拒绝且不调用状态机', async () => {
  const bodies = [
    undefined, // 空 body → {}
    '',
    JSON.stringify({}),
    JSON.stringify({ mode: '' }),
    JSON.stringify({ mode: 'dark' }),
    JSON.stringify({ mode: 42 }),
    JSON.stringify({ mode: null }),
    JSON.stringify({ mode: {} }),
  ]

  for (const body of bodies) {
    const { workspace, calls } = createFakeWorkspace()
    const { entries, log } = captureLog()
    const api = createAssistantWorkspaceApi({ workspace, log })

    const res = createRes()
    const owned = await api(
      'assistant/icon-mode',
      createReq({ method: 'POST', url: assistantUrl('assistant/icon-mode'), body }),
      res,
    )

    assert.equal(owned, true, `body=${String(body)} 应被认领`)
    assertEnvelopeHeaders(res)
    const parsed = JSON.parse(res.body)
    assert.equal(parsed.ok, false)
    assert.equal(parsed.error.kind, 'server')
    assert.equal(parsed.error.message, INVALID_MODE_MESSAGE)
    assert.deepEqual(calls.setIconMode, [])

    const logged = event(entries, 'assistant.api.icon-mode')
    assert.equal(logged.level, 'warn')
    assert.equal(logged.fields.outcome, 'rejected')
    assert.equal(logged.fields.reason, 'invalid-mode')
    assert.equal(logged.fields.status, 'ready')
    assert.equal(logged.fields.workspaceId, 'ws-1')
    assert.equal(typeof logged.fields.providedMode, 'string')
    if (body === undefined) assert.equal(logged.fields.providedMode, 'missing')
  }
})

test('POST assistant/icon-mode：非法 JSON 拒绝并记录 invalid-json，不泄露请求体', async () => {
  const { workspace, calls } = createFakeWorkspace()
  const { entries, log } = captureLog()
  const api = createAssistantWorkspaceApi({ workspace, log })

  const res = createRes()
  const owned = await api(
    'assistant/icon-mode',
    createReq({
      method: 'POST',
      url: assistantUrl('assistant/icon-mode'),
      body: '{"mode":"emoji" cookie=SECRET',
    }),
    res,
  )

  assert.equal(owned, true)
  assertEnvelopeHeaders(res)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, false)
  assert.equal(body.error.kind, 'server')
  assert.equal(body.error.message, INVALID_JSON_MESSAGE)
  assert.deepEqual(calls.setIconMode, [])

  const logged = event(entries, 'assistant.api.icon-mode')
  assert.equal(logged.level, 'warn')
  assert.equal(logged.fields.outcome, 'rejected')
  assert.equal(logged.fields.reason, 'invalid-json')
  assert.equal(JSON.stringify(logged.fields).includes('SECRET'), false)
})

test('POST assistant/icon-mode：非法 mode 日志只保留截断值', async () => {
  const { workspace } = createFakeWorkspace()
  const { entries, log } = captureLog()
  const api = createAssistantWorkspaceApi({ workspace, log })
  const longMode = `unsafe-${'x'.repeat(200)}-cookie=SECRET`

  const res = createRes()
  await api(
    'assistant/icon-mode',
    createReq({ method: 'POST', url: assistantUrl('assistant/icon-mode'), body: JSON.stringify({ mode: longMode }) }),
    res,
  )

  const logged = event(entries, 'assistant.api.icon-mode')
  assert.equal(logged.fields.reason, 'invalid-mode')
  assert.ok(typeof logged.fields.providedMode === 'string')
  assert.ok(logged.fields.providedMode.length <= 32, 'providedMode 必须截断')
  assert.equal(JSON.stringify(logged.fields).includes('SECRET'), false)
})

// ---------------------------------------------------------------------------
// createApiHandler integration
// ---------------------------------------------------------------------------

test('createApiHandler 传入 runtime.assistantWorkspace：三个路由经前缀可用', async () => {
  const { workspace, calls } = createFakeWorkspace()
  const { log } = captureLog()
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    log,
    assistantWorkspace: workspace,
  })

  const stateRes = await request(handler, {
    method: 'GET',
    url: assistantUrl('assistant/state'),
  })
  assertEnvelopeHeaders(stateRes)
  assert.equal(JSON.parse(stateRes.body).ok, true)

  const retryRes = await request(handler, {
    method: 'POST',
    url: assistantUrl('assistant/retry'),
  })
  assertEnvelopeHeaders(retryRes)
  assert.equal(JSON.parse(retryRes.body).ok, true)
  assert.equal(calls.ensure, 1)

  const iconRes = await request(handler, {
    method: 'POST',
    url: assistantUrl('assistant/icon-mode'),
    body: JSON.stringify({ mode: 'emoji' }),
  })
  assertEnvelopeHeaders(iconRes)
  assert.equal(JSON.parse(iconRes.body).state.iconMode, 'emoji')
  assert.deepEqual(calls.setIconMode, ['emoji'])
})

test('createApiHandler 传入 runtime.assistantWorkspace：方法不匹配仍是原有 404 信封', async () => {
  const { workspace } = createFakeWorkspace()
  const { log } = captureLog()
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    log,
    assistantWorkspace: workspace,
  })

  const res = await request(handler, {
    method: 'POST',
    url: assistantUrl('assistant/state'),
  })

  assert.equal(res.statusCode, 404)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, false)
  assert.match(body.error.message, /未知接口 assistant\/state/)
})

test('createApiHandler 不传 runtime.assistantWorkspace：新路由 404，原路由行为不变', async () => {
  const { log } = captureLog()
  const handler = createApiHandler({}, { deviceId: 'test-device', log })

  const assistantRes = await request(handler, {
    method: 'GET',
    url: assistantUrl('assistant/state'),
  })
  assert.equal(assistantRes.statusCode, 404)
  assert.match(JSON.parse(assistantRes.body).error.message, /未知接口 assistant\/state/)

  const catalogRes = await request(handler, { method: 'GET', url: assistantUrl('catalog') })
  assert.equal(catalogRes.statusCode, 200)
  assert.equal(catalogRes.getHeader('content-type'), 'application/json; charset=utf-8')
  assert.equal(catalogRes.getHeader('cache-control'), 'private, max-age=300')
  assert.equal(JSON.parse(catalogRes.body).ok, true)
})

// ---------------------------------------------------------------------------
// Concurrency with the real state machine and injected fake services
// ---------------------------------------------------------------------------

test('启动 ensure 与 API retry 并发时共享在途执行，底层 create 只发生一次', async (t) => {
  const created = await mkdtemp(join(tmpdir(), 'petit-planet-assistant-api-'))
  t.after(() => rm(created, { recursive: true, force: true }))
  const root = await realpath(created)
  const home = join(root, 'dsh-home')

  /** @type {{id: string, path: string, title: string}[]} */
  const records = []
  let createCalls = 0
  /** @type {() => void} */
  let releaseCreate
  const createGate = new Promise((resolve) => {
    releaseCreate = resolve
  })

  const services = {
    listWorkspaces: async () => records,
    createWorkspace: async (input) => {
      createCalls += 1
      await createGate
      const record = { id: 'ws-concurrent', path: input.path, title: input.title }
      records.push(record)
      return record
    },
    listSessions: async () => [],
    attachSession: async () => {},
    setWorkspaceTitle: async (id, title) => {
      const record = records.find((item) => item.id === id)
      if (record) record.title = title
    },
  }

  const { log } = captureLog()
  const workspace = createAssistantWorkspace({
    env: { DSH_HOME: home },
    homedir: join(root, 'homedir'),
    log,
    services,
  })
  const api = createAssistantWorkspaceApi({ workspace, log })

  // Mirrors index.js: startup ensure is fired and never awaited by the caller.
  const startup = workspace.ensure()
  const res = createRes()
  const retry = api(
    'assistant/retry',
    createReq({ method: 'POST', url: assistantUrl('assistant/retry') }),
    res,
  )

  releaseCreate()
  assert.equal(await retry, true)
  const startupState = await startup

  assert.equal(createCalls, 1, '并发 retry 不应重复创建 workspace')
  assert.equal(startupState.status, 'ready')
  assertEnvelopeHeaders(res)
  const body = JSON.parse(res.body)
  assert.equal(body.ok, true)
  assert.equal(body.state.status, 'ready')
  assert.equal(body.state.workspaceId, 'ws-concurrent')
})

// ---------------------------------------------------------------------------
// Host entry wiring invariants
// ---------------------------------------------------------------------------

test('宿主入口 inject 逐字保持 webServer/credentials/tools', () => {
  assert.deepEqual(hostInject, ['webServer', 'credentials', 'tools'])
})
