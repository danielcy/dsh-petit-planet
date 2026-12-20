import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { apply } from '../plugins/dsh-petit-workshop/src/host/index.js'
import { configureLogMode } from '../plugins/dsh-petit-workshop/src/host/log.js'
import { createWorkshopMapStore } from '../plugins/dsh-petit-workshop/src/host/map-store.js'
import { createWorkshopBridge } from '../plugins/dsh-petit-workshop/src/host/bridge.js'
import { createWorkshopRoutes } from '../plugins/dsh-petit-workshop/src/host/routes.js'
import { registerWorkshopTools } from '../plugins/dsh-petit-workshop/src/host/tools.js'
import {
  GUIDE_SECTIONS,
  MESSAGES,
  PLUGIN_VERSION,
  ROUTE_PREFIX,
} from '../plugins/dsh-petit-workshop/src/host/constants.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const ASSETS_DIR = join(ROOT, 'plugins', 'dsh-petit-workshop', 'assets', 'page')

test.after(() => {
  configureLogMode(null)
})

// ---------------------------------------------------------------- harness

function fakeCtx() {
  const routes = new Map()
  const tools = new Map()
  const effects = []
  const listeners = new Map()
  const ctx = {
    webServer: {
      register(options) {
        routes.set(options.path, options)
        return () => routes.delete(options.path)
      },
    },
    tools: {
      register(tool) {
        tools.set(tool.name, tool)
        return () => tools.delete(tool.name)
      },
    },
    effect(factory) {
      const dispose = factory()
      effects.push(dispose)
      return dispose
    },
    on(event, listener) {
      listeners.set(event, listener)
      return () => listeners.delete(event)
    },
  }
  return { ctx, routes, tools, effects, listeners }
}

/** Mount the real t1 host plugin through apply() with fake webServer/tools ctx. */
function mountPlugin(t) {
  const home = mkdtempSync(join(tmpdir(), 'petit-workshop-it-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  t.after(() => {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    rmSync(home, { recursive: true, force: true })
  })
  const host = fakeCtx()
  apply(host.ctx)
  host.home = home
  host.storeDir = join(home, 'petit_workshop')
  host.dispose = () => {
    for (const dispose of [...host.effects].reverse()) dispose?.()
  }
  t.after(() => host.dispose())
  return host
}

/** Compose the same host modules directly with short, test-sized timeouts. */
function mountWithTimeouts(t, bridgeOptions = {}) {
  const home = mkdtempSync(join(tmpdir(), 'petit-workshop-it-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const host = fakeCtx()
  const mapStore = createWorkshopMapStore({ dir: join(home, 'petit_workshop') })
  const bridge = createWorkshopBridge({ mapStore, pageVersion: PLUGIN_VERSION, ...bridgeOptions })
  const handler = createWorkshopRoutes({ bridge, mapStore, assetsDir: ASSETS_DIR })
  registerWorkshopTools(host.ctx, { bridge })
  host.home = home
  host.storeDir = join(home, 'petit_workshop')
  host.mapStore = mapStore
  host.bridge = bridge
  host.dispose = () => {
    bridge.close()
    for (const dispose of [...host.effects].reverse()) dispose?.()
  }
  t.after(() => host.dispose())
  return { ...host, handler }
}

async function serve(t, handler) {
  const server = createServer(handler)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  t.after(async () => {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  })
  return `http://127.0.0.1:${port}`
}

async function startHost(t, host) {
  const route = host.routes.get(ROUTE_PREFIX)
  assert.ok(route, 'host must register the /petit-workshop prefix route')
  assert.equal(route.kind, 'prefix')
  return serve(t, route.handler)
}

async function readBody(res) {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function getJson(base, path) {
  const res = await fetch(`${base}${path}`)
  return { status: res.status, body: await readBody(res), headers: res.headers }
}

async function postJson(base, path, payload) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return { status: res.status, body: await readBody(res), headers: res.headers }
}

async function issueEntry(base, session) {
  const { status, body } = await getJson(
    base,
    `/petit-workshop/api/client/entry?session=${encodeURIComponent(session)}`,
  )
  assert.equal(status, 200)
  assert.ok(body.url.startsWith('/petit-workshop/'))
  return { url: body.url, token: new URL(body.url, base).searchParams.get('token') }
}

async function connectWithToken(base, session, token, overrides = {}) {
  const { status, body } = await postJson(base, '/petit-workshop/api/page/connect', {
    session,
    token,
    pageVersion: overrides.pageVersion ?? PLUGIN_VERSION,
    protocol: overrides.protocol ?? 1,
  })
  return { status, body, token }
}

async function connectPage(base, session, overrides = {}) {
  const entry = await issueEntry(base, session)
  return { ...(await connectWithToken(base, session, entry.token, overrides)), url: entry.url }
}

function pageQuery(session, token, wait) {
  const params = new URLSearchParams({ session, token })
  if (wait !== undefined) params.set('wait', String(wait))
  return `/petit-workshop/api/page/poll?${params.toString()}`
}

async function pagePoll(base, session, token, wait = 500) {
  return getJson(base, pageQuery(session, token, wait))
}

async function pageResult(base, session, token, payload) {
  return postJson(base, '/petit-workshop/api/page/result', { session, token, ...payload })
}

async function pageDisconnect(base, session, token) {
  return postJson(base, '/petit-workshop/api/page/disconnect', { session, token })
}

async function clientPoll(base, session, wait = 0) {
  const params = new URLSearchParams({ session, wait: String(wait) })
  const res = await getJson(base, `/petit-workshop/api/client/poll?${params.toString()}`)
  assert.equal(res.status, 200)
  return res.body
}

function exec(sessionId) {
  return { agent: { id: sessionId } }
}

function tool(host, name) {
  const registered = host.tools.get(name)
  assert.ok(registered, `tool ${name} must be registered`)
  return registered
}

function captureHostConsole(t) {
  const lines = []
  const record = (...args) => {
    lines.push(args.map((value) => (typeof value === 'string' ? value : String(value))).join(' '))
  }
  const original = { log: console.log, warn: console.warn, error: console.error }
  console.log = record
  console.warn = record
  console.error = record
  t.after(() => {
    console.log = original.log
    console.warn = original.warn
    console.error = original.error
  })
  return lines
}

function hostLines(lines) {
  return lines.filter((line) => line.startsWith('[petit-workshop] event='))
}

function findIndex(lines, needle) {
  return lines.findIndex((line) => line.includes(needle))
}

function assertSequence(lines, needles) {
  let previous = -1
  for (const needle of needles) {
    const index = findIndex(lines, needle)
    assert.ok(index >= 0, `expected log line containing: ${needle}\n--- logs ---\n${lines.join('\n')}`)
    assert.ok(
      index > previous,
      `expected "${needle}" after previous log at index ${previous}, got ${index}\n--- logs ---\n${lines.join('\n')}`,
    )
    previous = index
  }
}

function assertNoLines(lines, needles) {
  for (const needle of needles) {
    assert.equal(findIndex(lines, needle), -1, `unexpected log line containing: ${needle}`)
  }
}

// ---------------------------------------------------------------- flows

test('run_script end-to-end: client open -> page connect -> call -> result -> tool text and ordered host logs', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  assert.deepEqual(
    [...host.tools.keys()].sort(),
    ['planet_workshop_guide', 'planet_workshop_run_script'],
  )
  const base = await startHost(t, host)

  const code = 'return 42 // WORKSHOP_SECRET_CODE'
  const resultPromise = tool(host, 'planet_workshop_run_script').execute({ code }, exec('s1'))

  const poll = await clientPoll(base, 's1', 2000)
  assert.equal(poll.state.busy, true)
  assert.equal(poll.state.pageConnected, false)
  assert.equal(poll.state.occupiedByOther, false)
  assert.equal(poll.request?.type, 'open')
  assert.equal(poll.request?.sessionId, 's1')
  assert.ok(poll.request.url.startsWith('/petit-workshop/?session=s1&token='))
  const token = new URL(poll.request.url, base).searchParams.get('token')
  assert.ok(token)
  assert.equal(poll.request.token, token)

  const connect = await connectWithToken(base, 's1', token)
  assert.equal(connect.status, 200)
  assert.equal(connect.body.ok, true)
  assert.equal(connect.body.hostVersion, PLUGIN_VERSION)
  assert.equal(connect.body.protocol, 1)
  assert.equal(connect.body.lease.session, 's1')
  assert.ok(connect.body.lease.expiresAt > Date.now())

  const delivered = await pagePoll(base, 's1', token, 1000)
  assert.equal(delivered.status, 200)
  assert.equal(delivered.body.call.kind, 'run_script')
  assert.equal(delivered.body.call.code, code)
  const callId = delivered.body.call.id
  assert.match(callId, /^call-\d+$/)

  const settled = await pageResult(base, 's1', token, { callId, ok: true, result: '42' })
  assert.equal(settled.status, 200)
  assert.deepEqual(settled.body, { ok: true })

  assert.equal(await resultPromise, '42')

  // A completed call frees the session for the next call.
  const nextPromise = tool(host, 'planet_workshop_run_script').execute({ code: 'return "next"' }, exec('s1'))
  // The lease is already held by s1: ensureOpen enqueues a focus request and proceeds.
  const focusPoll = await clientPoll(base, 's1', 0)
  assert.equal(focusPoll.request?.type, 'focus')
  const nextDelivered = await pagePoll(base, 's1', token, 1000)
  assert.equal(nextDelivered.body.call.kind, 'run_script')
  assert.equal(nextDelivered.body.call.code, 'return "next"')
  await pageResult(base, 's1', token, {
    callId: nextDelivered.body.call.id,
    ok: true,
    result: 'next',
  })
  assert.equal(await nextPromise, 'next')

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.ensure.open.requested sessionId=s1',
    'event=bridge.page.connect sessionId=s1',
    'event=bridge.lease.acquired sessionId=s1 reason=connect',
    'event=bridge.ensure.connected sessionId=s1',
    'event=bridge.call.delivered sessionId=s1',
    'event=tool.workshop.run_script sessionId=s1',
  ])
  assertSequence(logs, [
    `event=bridge.call.delivered sessionId=s1 callId=${callId} kind=run_script codeLength=${code.length}`,
    'event=bridge.call.completed sessionId=s1',
    'event=tool.workshop.run_script sessionId=s1',
  ])
  assert.ok(logs.some((line) => line.includes('event=bridge.ensure.focus.sent sessionId=s1')))
  // Sensitive fields are redacted: script source and token never hit the logs.
  assert.ok(!lines.some((line) => line.includes('WORKSHOP_SECRET_CODE')))
  assert.ok(!lines.some((line) => line.includes(token)))
  assert.ok(logs.some((line) => line.includes('code=[redacted]') || line.includes('codeLength=')))
})

test('logs are off by default: a full flow emits zero console output', async (t) => {
  const savedEnv = {
    PETIT_WORKSHOP_LOG: process.env.PETIT_WORKSHOP_LOG,
    DSH_PETIT_WORKSHOP_LOG: process.env.DSH_PETIT_WORKSHOP_LOG,
    NODE_ENV: process.env.NODE_ENV,
  }
  delete process.env.PETIT_WORKSHOP_LOG
  delete process.env.DSH_PETIT_WORKSHOP_LOG
  delete process.env.NODE_ENV
  t.after(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    configureLogMode(null)
  })
  // 不传 silent，让默认策略自己解析：没有任何开关时必须是关的。
  assert.equal(configureLogMode(null), 'silent', 'logging resolves to off with no flags or NODE_ENV')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)

  const page = await connectPage(base, 'quiet')
  const poll = await clientPoll(base, 'quiet', 0)
  assert.equal(poll.state.pageConnected, true)
  const pending = tool(host, 'planet_workshop_run_script').execute({ code: 'return 1' }, exec('quiet'))
  const delivered = await pagePoll(base, 'quiet', page.token, 1000)
  await pageResult(base, 'quiet', page.token, {
    callId: delivered.body.call.id,
    ok: true,
    result: '1',
  })
  assert.equal(await pending, '1')
  const saved = await postJson(base, '/petit-workshop/api/page/map', {
    session: 'quiet',
    token: page.token,
    expectedRevision: 0,
    document: { hello: 'world' },
  })
  assert.equal(saved.status, 200)
  await pageDisconnect(base, 'quiet', page.token)

  assert.deepEqual(lines, [])
})

test('tool failures and guide sections: readable errors, prefixes, invalid inputs, and every guide section', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const page = await connectPage(base, 'g1')
  assert.equal(page.status, 200)

  // Invalid args never open the page or throw.
  assert.equal(await tool(host, 'planet_workshop_run_script').execute({ code: '   ' }, exec('g1')), MESSAGES.invalidCode)
  assert.equal(await tool(host, 'planet_workshop_run_script').execute({ code: 'x' }, {}), MESSAGES.invalidSession)
  assert.equal(await tool(host, 'planet_workshop_guide').execute({ section: 'nope' }, exec('g1')), MESSAGES.invalidSection)
  assert.equal(await tool(host, 'planet_workshop_guide').execute({ section: 'script' }, {}), MESSAGES.invalidSession)

  let callIndex = 0
  for (const section of GUIDE_SECTIONS) {
    callIndex += 1
    const pending = tool(host, 'planet_workshop_guide').execute({ section }, exec('g1'))
    const delivered = await pagePoll(base, 'g1', page.token, 1000)
    assert.equal(delivered.status, 200)
    assert.equal(delivered.body.call.kind, 'guide')
    assert.equal(delivered.body.call.section, section)
    const result = await pageResult(base, 'g1', page.token, {
      callId: delivered.body.call.id,
      ok: true,
      result: `GUIDE:${section}`,
    })
    assert.equal(result.status, 200)
    assert.equal(await pending, `GUIDE:${section}`)
  }

  const failed = tool(host, 'planet_workshop_run_script').execute({ code: 'throw new Error("x")' }, exec('g1'))
  const failedCall = await pagePoll(base, 'g1', page.token, 1000)
  await pageResult(base, 'g1', page.token, {
    callId: failedCall.body.call.id,
    ok: false,
    error: 'boom',
  })
  assert.equal(await failed, `${MESSAGES.scriptFailedPrefix}boom`)

  const scriptTimeout = tool(host, 'planet_workshop_run_script').execute({ code: 'while(true){}' }, exec('g1'))
  const timeoutCall = await pagePoll(base, 'g1', page.token, 1000)
  await pageResult(base, 'g1', page.token, {
    callId: timeoutCall.body.call.id,
    ok: false,
    error: 'script_timeout',
  })
  assert.equal(await scriptTimeout, MESSAGES.scriptTimeout)

  const guideFailed = tool(host, 'planet_workshop_guide').execute({ section: 'rules' }, exec('g1'))
  const guideFailedCall = await pagePoll(base, 'g1', page.token, 1000)
  await pageResult(base, 'g1', page.token, {
    callId: guideFailedCall.body.call.id,
    ok: false,
    error: 'nope',
  })
  assert.equal(await guideFailed, `${MESSAGES.guideFailedPrefix}nope`)

  const logs = hostLines(lines)
  for (const section of GUIDE_SECTIONS) {
    assert.ok(
      logs.some((line) => line.includes(`event=bridge.call.delivered`) && line.includes(`kind=guide section=${section}`)),
      `guide section ${section} should be delivered to the page`,
    )
  }
  assert.ok(logs.some((line) => line.includes('event=tool.workshop.guide') && line.includes('outcome=ok')))
  assert.ok(logs.some((line) => line.includes('event=tool.workshop.guide') && line.includes('outcome=invalid')))
  assert.ok(logs.some((line) => line.includes('event=tool.workshop.run_script') && line.includes('outcome=invalid')))
  assert.ok(logs.some((line) => line.includes('event=tool.workshop.run_script') && line.includes('errorCode=script_timeout')))
})

test('second session is occupied: busy state, rejected connect, occupied tool error, first session unaffected', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const pageA = await connectPage(base, 'sA')

  const pollB = await clientPoll(base, 'sB', 0)
  assert.deepEqual(pollB, {
    request: null,
    state: { pageConnected: false, busy: false, occupiedByOther: true },
  })

  const entryB = await issueEntry(base, 'sB')
  const connectB = await connectWithToken(base, 'sB', entryB.token)
  assert.equal(connectB.status, 409)
  assert.deepEqual(connectB.body, { error: 'busy', holderSession: 'sA' })

  const occupied = await tool(host, 'planet_workshop_run_script').execute({ code: 'return 1' }, exec('sB'))
  assert.equal(occupied, MESSAGES.occupied)
  assert.equal(
    (
      await clientPoll(base, 'sB', 0)
    ).request,
    null,
  )

  const ok = tool(host, 'planet_workshop_run_script').execute({ code: 'return "A"' }, exec('sA'))
  const delivered = await pagePoll(base, 'sA', pageA.token, 1000)
  await pageResult(base, 'sA', pageA.token, {
    callId: delivered.body.call.id,
    ok: true,
    result: 'A',
  })
  assert.equal(await ok, 'A')

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.page.connect.rejected sessionId=sB reason=busy',
    'event=bridge.ensure.failed sessionId=sB stage=occupied errorCode=occupied',
    'event=tool.workshop.run_script sessionId=sB',
  ])
  assert.ok(logs.some((line) => line.includes('outcome=error') && line.includes('errorCode=occupied')))
})

test('same-session concurrent calls: second rejected immediately with busy while first remains in flight', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const page = await connectPage(base, 's1')

  const first = tool(host, 'planet_workshop_run_script').execute({ code: 'first' }, exec('s1'))
  const delivered = await pagePoll(base, 's1', page.token, 1000)
  assert.equal(delivered.body.call.code, 'first')
  const busyState = await clientPoll(base, 's1', 0)
  assert.equal(busyState.state.busy, true)
  assert.equal(busyState.state.pageConnected, true)

  const second = await tool(host, 'planet_workshop_run_script').execute({ code: 'second' }, exec('s1'))
  assert.equal(second, MESSAGES.busy)

  await pageResult(base, 's1', page.token, {
    callId: delivered.body.call.id,
    ok: true,
    result: 'first-result',
  })
  assert.equal(await first, 'first-result')
  const idleState = await clientPoll(base, 's1', 0)
  assert.equal(idleState.state.busy, false)

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.call.delivered sessionId=s1',
    'event=bridge.call.rejected_busy sessionId=s1',
    'event=bridge.ensure.failed sessionId=s1 stage=busy errorCode=busy',
    'event=bridge.call.completed sessionId=s1',
  ])
  assert.ok(logs.some((line) => line.includes('event=tool.workshop.run_script') && line.includes('errorCode=busy')))
})

test('page disconnect mid-call: readable page_closed error, lease released, old token invalid, fresh page works', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const page = await connectPage(base, 's1')

  const pending = tool(host, 'planet_workshop_run_script').execute({ code: 'mid' }, exec('s1'))
  const delivered = await pagePoll(base, 's1', page.token, 1000)
  assert.equal(delivered.body.call.kind, 'run_script')

  const disconnected = await pageDisconnect(base, 's1', page.token)
  assert.equal(disconnected.status, 200)
  assert.deepEqual(disconnected.body, { ok: true })
  assert.equal(await pending, MESSAGES.pageClosed)

  // The released token no longer authenticates page requests.
  const stale = await pagePoll(base, 's1', page.token, 0)
  assert.equal(stale.status, 401)
  assert.deepEqual(stale.body, { error: 'bad_token' })

  const state = await clientPoll(base, 's1', 0)
  assert.equal(state.state.pageConnected, false)
  assert.equal(state.state.busy, false)

  // The lease is free: a fresh entry + connect succeeds and serves a new call.
  const fresh = await connectPage(base, 's1')
  assert.equal(fresh.status, 200)
  const next = tool(host, 'planet_workshop_run_script').execute({ code: 'after' }, exec('s1'))
  const nextDelivered = await pagePoll(base, 's1', fresh.token, 1000)
  await pageResult(base, 's1', fresh.token, {
    callId: nextDelivered.body.call.id,
    ok: true,
    result: 'ok-after',
  })
  assert.equal(await next, 'ok-after')

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.ensure.connected sessionId=s1',
    'event=bridge.call.delivered sessionId=s1',
    'event=bridge.page.disconnect sessionId=s1 reason=client pendingCallFailed=true',
    'event=bridge.lease.released sessionId=s1 reason=client',
    'event=tool.workshop.run_script sessionId=s1',
  ])
  assert.ok(
    logs.some((line) => line.includes('event=tool.workshop.run_script') && line.includes('errorCode=page_closed')),
  )
})

test('session/disposed listener releases both the page lease and a pending call', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const listener = host.listeners.get('session/disposed')
  assert.equal(typeof listener, 'function')

  const page = await connectPage(base, 's1')
  const pending = tool(host, 'planet_workshop_run_script').execute({ code: 'pending' }, exec('s1'))
  await pagePoll(base, 's1', page.token, 1000)

  listener({ id: 's1' })
  assert.equal(await pending, MESSAGES.pageClosed)

  const state = await clientPoll(base, 's1', 0)
  assert.equal(state.state.pageConnected, false)

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.page.disconnect sessionId=s1 reason=session_end pendingCallFailed=true',
    'event=bridge.lease.released sessionId=s1 reason=session_end',
  ])
})

test('version mismatch: tool returns readable version error, protocol mismatch, bad token, and recovery', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)

  const first = tool(host, 'planet_workshop_run_script').execute({ code: 'v1' }, exec('s1'))
  const open1 = await clientPoll(base, 's1', 1000)
  assert.equal(open1.request?.type, 'open')
  const token1 = open1.request.token
  const wrongVersion = await connectWithToken(base, 's1', token1, { pageVersion: '9.9.9' })
  assert.equal(wrongVersion.status, 409)
  assert.deepEqual(wrongVersion.body, {
    error: 'version_mismatch',
    expected: PLUGIN_VERSION,
    actual: '9.9.9',
  })
  assert.equal(await first, MESSAGES.versionMismatch)

  const badToken = await connectWithToken(base, 's1', 'not-a-token')
  assert.equal(badToken.status, 401)
  assert.deepEqual(badToken.body, { error: 'bad_token' })

  const second = tool(host, 'planet_workshop_run_script').execute({ code: 'v2' }, exec('s1'))
  const open2 = await clientPoll(base, 's1', 1000)
  assert.equal(open2.request?.type, 'open')
  const wrongProtocol = await connectWithToken(base, 's1', open2.request.token, { protocol: 2 })
  assert.equal(wrongProtocol.status, 409)
  assert.deepEqual(wrongProtocol.body, {
    error: 'version_mismatch',
    expected: 1,
    actual: 2,
  })
  assert.equal(await second, MESSAGES.versionMismatch)

  // Recovery: fresh tool call, matching connect, normal result.
  const third = tool(host, 'planet_workshop_run_script').execute({ code: 'v3' }, exec('s1'))
  const open3 = await clientPoll(base, 's1', 1000)
  const okConnect = await connectWithToken(base, 's1', open3.request.token)
  assert.equal(okConnect.status, 200)
  const delivered = await pagePoll(base, 's1', open3.request.token, 1000)
  await pageResult(base, 's1', open3.request.token, {
    callId: delivered.body.call.id,
    ok: true,
    result: 'recovered',
  })
  assert.equal(await third, 'recovered')

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.page.connect sessionId=s1',
    'event=bridge.page.connect.rejected sessionId=s1 reason=version_mismatch',
    'event=bridge.ensure.failed sessionId=s1 stage=connect errorCode=version_mismatch',
    'event=tool.workshop.run_script sessionId=s1',
    'event=bridge.page.connect.rejected sessionId=s1 reason=bad_token',
  ])
  assert.ok(logs.some((line) => line.includes('accepted=false')))
  assert.ok(logs.some((line) => line.includes('outcome=ok')))
})

test('lease timeout releases the page after the TTL and lets another session connect', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountWithTimeouts(t, {
    leaseTtlMs: 120,
    connectTimeoutMs: 500,
    callTimeoutMs: 500,
    clientPollMaxWaitMs: 100,
    pagePollMaxWaitMs: 100,
  })
  const base = await serve(t, host.handler)

  const pageA = await connectPage(base, 'sA')
  assert.equal(pageA.status, 200)
  assert.equal(host.bridge.isConnected('sA'), true)

  await new Promise((resolve) => setTimeout(resolve, 300))

  assert.equal(host.bridge.isConnected('sA'), false)
  const stateA = await clientPoll(base, 'sA', 0)
  assert.equal(stateA.state.pageConnected, false)

  const pageB = await connectPage(base, 'sB')
  assert.equal(pageB.status, 200)
  assert.equal(host.bridge.isConnected('sB'), true)

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=bridge.page.disconnect sessionId=sA reason=lease_timeout pendingCallFailed=false',
    'event=bridge.lease.released sessionId=sA reason=lease_timeout',
    'event=bridge.page.connect sessionId=sB',
  ])
})

test('call timeout: timed-out call returns the callTimeout message and leaves the page usable', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountWithTimeouts(t, {
    leaseTtlMs: 5000,
    connectTimeoutMs: 500,
    callTimeoutMs: 100,
    clientPollMaxWaitMs: 100,
    pagePollMaxWaitMs: 100,
  })
  const base = await serve(t, host.handler)
  const page = await connectPage(base, 's1')

  const pending = tool(host, 'planet_workshop_run_script').execute({ code: 'hang' }, exec('s1'))
  const delivered = await pagePoll(base, 's1', page.token, 200)
  assert.equal(delivered.body.call.kind, 'run_script')
  const callId = delivered.body.call.id
  assert.equal(await pending, MESSAGES.callTimeout)

  // Late result for the timed-out call is unknown; the next call still works.
  const late = await pageResult(base, 's1', page.token, { callId, ok: true, result: 'late' })
  assert.equal(late.status, 404)
  assert.deepEqual(late.body, { error: 'unknown_call' })

  const next = tool(host, 'planet_workshop_run_script').execute({ code: 'fast' }, exec('s1'))
  const nextDelivered = await pagePoll(base, 's1', page.token, 200)
  await pageResult(base, 's1', page.token, {
    callId: nextDelivered.body.call.id,
    ok: true,
    result: 'fast-result',
  })
  assert.equal(await next, 'fast-result')

  const logs = hostLines(lines)
  assertSequence(logs, [
    `event=bridge.call.timed_out sessionId=s1 callId=${callId}`,
    'event=bridge.ensure.failed sessionId=s1 stage=call errorCode=call_timeout',
    'event=tool.workshop.run_script sessionId=s1',
  ])
  assert.ok(logs.some((line) => line.includes('errorCode=call_timeout')))
})

test('map store via page routes: load empty, save revisions, backup, conflict, invalid, corrupt', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const page = await connectPage(base, 'm1')

  const mapGet = (session, token) =>
    getJson(
      base,
      `/petit-workshop/api/page/map?session=${encodeURIComponent(session)}&token=${encodeURIComponent(token)}`,
    )
  const mapPost = (body) => postJson(base, '/petit-workshop/api/page/map', body)

  const empty = await mapGet('m1', page.token)
  assert.equal(empty.status, 200)
  assert.deepEqual(empty.body, { revision: 0, document: null })

  const v1 = { name: 'first', tiles: [{ x: 1, y: 2 }] }
  const saved1 = await mapPost({
    session: 'm1',
    token: page.token,
    expectedRevision: 0,
    document: v1,
  })
  assert.equal(saved1.status, 200)
  assert.deepEqual(saved1.body, { ok: true, revision: 1 })
  const savePath = join(host.storeDir, 'map.save.json')
  const prevPath = join(host.storeDir, 'map.prev.json')
  assert.equal(existsSync(savePath), true)
  assert.equal(existsSync(prevPath), false)
  assert.deepEqual(JSON.parse(readFileSync(savePath, 'utf8')), { revision: 1, document: v1 })

  const v2 = { name: 'second', tiles: [] }
  const saved2 = await mapPost({
    session: 'm1',
    token: page.token,
    expectedRevision: 1,
    document: v2,
  })
  assert.equal(saved2.status, 200)
  assert.deepEqual(saved2.body, { ok: true, revision: 2 })
  assert.equal(existsSync(prevPath), true)
  assert.deepEqual(JSON.parse(readFileSync(prevPath, 'utf8')), { revision: 1, document: v1 })

  const conflict = await mapPost({
    session: 'm1',
    token: page.token,
    expectedRevision: 0,
    document: { name: 'stale' },
  })
  assert.equal(conflict.status, 409)
  assert.deepEqual(conflict.body, { error: 'conflict', currentRevision: 2 })

  const invalid = await mapPost({
    session: 'm1',
    token: page.token,
    expectedRevision: 2,
    document: ['not', 'an', 'object'],
  })
  assert.equal(invalid.status, 422)
  assert.deepEqual(invalid.body, { error: 'invalid' })

  const unauth = await mapPost({
    session: 'm1',
    token: 'bogus',
    expectedRevision: 2,
    document: v2,
  })
  assert.equal(unauth.status, 401)
  assert.deepEqual(unauth.body, { error: 'bad_token' })

  const loaded = await mapGet('m1', page.token)
  assert.equal(loaded.status, 200)
  assert.deepEqual(loaded.body, { revision: 2, document: v2 })

  // Corrupt storage is reported, never overwritten by reads.
  writeFileSync(savePath, '{not valid json', 'utf8')
  const corrupt = await mapGet('m1', page.token)
  assert.equal(corrupt.status, 422)
  assert.deepEqual(corrupt.body, { error: 'corrupt', backupAvailable: true })

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=map.load outcome=empty',
    'event=map.save.accepted revision=1 prevRevision=0',
    'event=map.save.accepted revision=2 prevRevision=1',
    'event=map.save.rejected reason=conflict expectedRevision=0 currentRevision=2',
    'event=map.save.rejected reason=invalid',
    'event=map.load outcome=corrupt',
  ])
  assert.ok(logs.some((line) => line.includes('event=map.save.accepted revision=2 prevRevision=1') && line.includes('backupWritten=true')))
  assert.ok(logs.some((line) => line.includes('event=map.load outcome=ok revision=2')))
})

test('map limits: 32 MiB document and 33 MiB body are rejected with 413, and a corrupt store is never overwritten', async (t) => {
  configureLogMode('verbose')
  const lines = captureHostConsole(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const page = await connectPage(base, 'lim')
  const savePath = join(host.storeDir, 'map.save.json')
  const prevPath = join(host.storeDir, 'map.prev.json')
  const mapPost = (body) => postJson(base, '/petit-workshop/api/page/map', body)

  // A document just over MAX_MAP_BYTES (32 MiB) fits inside the 33 MiB HTTP
  // body limit and is rejected by the map store with 413 too_large.
  const tooBigDocument = await mapPost({
    session: 'lim',
    token: page.token,
    expectedRevision: 0,
    document: { blob: 'x'.repeat(32 * 1024 * 1024 + 1) },
  })
  assert.equal(tooBigDocument.status, 413)
  assert.deepEqual(tooBigDocument.body, { error: 'too_large' })
  assert.equal(existsSync(savePath), false)
  assert.equal(existsSync(prevPath), false)

  // A body over MAX_MAP_BODY_BYTES is rejected while reading, before auth or
  // JSON parsing, with the same 413 too_large response.
  const tooBigBody = await mapPost({
    session: 'lim',
    token: page.token,
    expectedRevision: 0,
    document: { blob: 'y'.repeat(33 * 1024 * 1024) },
  })
  assert.equal(tooBigBody.status, 413)
  assert.deepEqual(tooBigBody.body, { error: 'too_large' })
  assert.equal(existsSync(savePath), false)
  assert.equal(existsSync(prevPath), false)

  // Corrupt storage: GET reports 422 corrupt; a save attempt fails with
  // write_failed and must leave the corrupt bytes (and the missing backup)
  // untouched rather than overwriting the file.
  mkdirSync(host.storeDir, { recursive: true })
  writeFileSync(savePath, '{corrupt', 'utf8')
  const corrupt = await getJson(
    base,
    `/petit-workshop/api/page/map?session=lim&token=${encodeURIComponent(page.token)}`,
  )
  assert.equal(corrupt.status, 422)
  assert.deepEqual(corrupt.body, { error: 'corrupt', backupAvailable: false })
  const saveOnCorrupt = await mapPost({
    session: 'lim',
    token: page.token,
    expectedRevision: 0,
    document: { name: 'should not land' },
  })
  assert.equal(saveOnCorrupt.status, 500)
  assert.deepEqual(saveOnCorrupt.body, { error: 'write_failed' })
  assert.equal(readFileSync(savePath, 'utf8'), '{corrupt')
  assert.equal(existsSync(prevPath), false)

  const logs = hostLines(lines)
  assertSequence(logs, [
    'event=map.save.rejected reason=too_large expectedRevision=0 currentRevision=null',
    'event=map.save.rejected reason=too_large expectedRevision=null currentRevision=null',
    'event=map.load outcome=corrupt',
    'event=map.save.rejected reason=write_failed expectedRevision=0 currentRevision=null',
  ])
})

test('plugin dispose removes both tools, the route, the session listener, and closes a pending call', async (t) => {
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  const page = await connectPage(base, 's1')
  const pending = tool(host, 'planet_workshop_run_script').execute({ code: 'pending' }, exec('s1'))
  await pagePoll(base, 's1', page.token, 1000)

  assert.equal(host.tools.size, 2)
  assert.equal(host.routes.size, 1)
  assert.equal(host.listeners.size, 1)

  host.dispose()
  assert.equal(await pending, MESSAGES.pageClosed)
  assert.equal(host.tools.size, 0)
  assert.equal(host.routes.size, 0)
  assert.equal(host.listeners.size, 0)
})
