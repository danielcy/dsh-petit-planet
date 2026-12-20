// Integration between the dsh-petit-planet client poller/state and the real
// dsh-petit-workshop host plugin. The host is mounted through its public
// apply() entry point and driven over real HTTP; the client modules come from
// the same source files the browser bundle is built from.

import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

import { apply } from '../plugins/dsh-petit-workshop/src/host/index.js'
import { configureLogMode } from '../plugins/dsh-petit-workshop/src/host/log.js'
import { MESSAGES, PLUGIN_VERSION, ROUTE_PREFIX } from '../plugins/dsh-petit-workshop/src/host/constants.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const tmpDir = mkdtempSync(join(ROOT, 'test', '.tmp-workshop-client-it-'))
const outfile = join(tmpDir, 'workshop-client.mjs')

buildSync({
  stdin: {
    contents: [
      "export * from './src/client/workshop-state.ts'",
      "export * from './src/client/workshop-api.ts'",
    ].join('\n'),
    resolveDir: ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'silent',
})

const {
  createWorkshopPoller,
  consumePendingWorkshopRequest,
  getWorkshopState,
  registerWorkshopPanel,
  requestWorkshopPoll,
  resetWorkshopState,
} = await import(pathToFileURL(outfile).href)

after(() => {
  rmSync(tmpDir, { recursive: true, force: true })
  configureLogMode(null)
  delete globalThis.__PETIT_PLANET_LOG__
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

function mountPlugin(t) {
  const home = mkdtempSync(join(tmpdir(), 'petit-workshop-client-it-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const host = fakeCtx()
  apply(host.ctx)
  host.dshHome = home
  host.dispose = () => {
    for (const dispose of [...host.effects].reverse()) dispose?.()
  }
  t.after(() => {
    host.dispose()
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    rmSync(home, { recursive: true, force: true })
  })
  return host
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
  assert.ok(route)
  return serve(t, route.handler)
}

/** Point the client's relative URLs at the test server for this test. */
function installFetchBase(t, base) {
  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/')) return realFetch(`${base}${input}`, init)
    return realFetch(input, init)
  }
  t.after(() => {
    globalThis.fetch = realFetch
  })
}

async function readBody(res) {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function postJson(base, path, payload) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return { status: res.status, body: await readBody(res) }
}

async function getJson(base, path) {
  const res = await fetch(`${base}${path}`)
  return { status: res.status, body: await readBody(res) }
}

async function waitFor(predicate, timeoutMs = 2000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const value = predicate()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('waitFor timed out')
}

function captureConsole(t) {
  const lines = []
  const record = (...args) => {
    lines.push(args.map((value) => (typeof value === 'string' ? value : String(value))).join(' '))
  }
  const original = { log: console.log, info: console.info, warn: console.warn, error: console.error }
  console.log = record
  console.info = record
  console.warn = record
  console.error = record
  t.after(() => {
    console.log = original.log
    console.info = original.info
    console.warn = original.warn
    console.error = original.error
  })
  return lines
}

function assertSequence(lines, needles) {
  let previous = -1
  for (const needle of needles) {
    const index = lines.findIndex((line) => line.includes(needle))
    assert.ok(index >= 0, `expected log line containing: ${needle}\n--- logs ---\n${lines.join('\n')}`)
    assert.ok(
      index > previous,
      `expected "${needle}" after previous log at index ${previous}, got ${index}\n--- logs ---\n${lines.join('\n')}`,
    )
    previous = index
  }
}

function enableClientLogs(t, lines) {
  globalThis.__PETIT_PLANET_LOG__ = true
  t.after(() => {
    delete globalThis.__PETIT_PLANET_LOG__
  })
  return lines
}

function resetState(t) {
  resetWorkshopState()
  t.after(() => resetWorkshopState())
}

async function connectFromPublishedRequest(base, state) {
  assert.equal(state.activeRequest.type, 'open')
  assert.ok(state.activeRequest.url.startsWith('/petit-workshop/?session='))
  const token = new URL(state.activeRequest.url, base).searchParams.get('token')
  assert.ok(token)
  const connect = await postJson(base, '/petit-workshop/api/page/connect', {
    session: state.activeRequest.sessionId,
    token,
    pageVersion: PLUGIN_VERSION,
    protocol: 1,
  })
  assert.equal(connect.status, 200)
  return token
}

async function flushPageCall(base, session, token, result = 'ok') {
  const pollParams = new URLSearchParams({ session, token, wait: '1000' })
  const delivered = await getJson(base, `/petit-workshop/api/page/poll?${pollParams.toString()}`)
  assert.equal(delivered.status, 200)
  assert.equal(delivered.body.call.kind, 'run_script')
  const resultResponse = await postJson(base, '/petit-workshop/api/page/result', {
    session,
    token,
    callId: delivered.body.call.id,
    ok: true,
    result,
  })
  assert.equal(resultResponse.status, 200)
  return delivered.body.call
}

// ---------------------------------------------------------------- tests

test('client poller + real host: open request opens the sidebar tab, the page connects with the published URL, and the tool returns', async (t) => {
  configureLogMode('verbose')
  const lines = enableClientLogs(t, captureConsole(t))
  resetState(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  installFetchBase(t, base)

  const pending = host.tools
    .get('planet_workshop_run_script')
    .execute({ code: 'return "hi"' }, { agent: { id: 's1' } })

  const opened = []
  let panelCleanup = null
  let poller = null
  poller = createWorkshopPoller({
    getSessionId: () => 's1',
    waitMs: 250,
    retryMs: 50,
    noSessionMs: 50,
    openTabIn: (sessionId, kind) => {
      opened.push({ sessionId, kind })
      // Opening the sidebar mounts the panel synchronously in this harness.
      panelCleanup = registerWorkshopPanel()
    },
    poll: (sessionId, waitMs, options) => requestWorkshopPoll(sessionId, waitMs, options),
  })
  poller.start()
  t.after(() => {
    poller.stop()
    panelCleanup?.()
  })

  const active = await waitFor(() => getWorkshopState().activeRequest?.url && getWorkshopState())
  assert.deepEqual(opened, [{ sessionId: 's1', kind: 'planet' }])
  assert.equal(active.tab, 'workshop')
  assert.equal(active.panelMounted, true)
  assert.equal(active.activeRequest.type, 'open')
  assert.equal(active.activeRequest.sessionId, 's1')

  const token = await connectFromPublishedRequest(base, active)
  const call = await flushPageCall(base, 's1', token, 'hi')
  assert.equal(call.code, 'return "hi"')
  assert.equal(await pending, 'hi')

  // The poller observes busy on the first state and idle once the call settles.
  await waitFor(() => getWorkshopState().notice.busy === false)
  assert.equal(getWorkshopState().pollState.pageConnected, true)
  assert.equal(getWorkshopState().pollState.busy, false)

  poller.stop()

  const clientLogs = lines.filter((line) => line.startsWith('[petit-planet] event='))
  const hostLogs = lines.filter((line) => line.startsWith('[petit-workshop] event='))

  assertSequence(clientLogs, [
    'event=workshop.autoopen.open_tab sessionId=s1 kind=planet ok=true',
    'event=workshop.autoopen.received sessionId=s1 requestType=open panelMounted=true',
    'event=workshop.tab.select tab=workshop source=auto',
    'event=workshop.notice.state busy=true textKey=busy',
    'event=workshop.notice.state busy=false textKey=idle',
  ])
  assertSequence(hostLogs, [
    'event=bridge.ensure.open.requested sessionId=s1',
    'event=bridge.page.connect sessionId=s1',
    'event=bridge.ensure.connected sessionId=s1',
    'event=bridge.call.delivered sessionId=s1',
    'event=bridge.call.completed sessionId=s1',
    'event=tool.workshop.run_script sessionId=s1',
  ])
  // Token and script source never leak into either log stream.
  assert.ok(!lines.some((line) => line.includes('return "hi"')))
  assert.ok(!lines.some((line) => line.includes(token)))
})

test('pending-before-mount with real host: the open request is queued, then consumed when the panel mounts and the published URL works', async (t) => {
  configureLogMode('verbose')
  const lines = enableClientLogs(t, captureConsole(t))
  resetState(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  installFetchBase(t, base)

  const pending = host.tools
    .get('planet_workshop_run_script')
    .execute({ code: 'return "queued"' }, { agent: { id: 's2' } })

  const opened = []
  let panelCleanup = null
  const poller = createWorkshopPoller({
    getSessionId: () => 's2',
    waitMs: 250,
    retryMs: 50,
    noSessionMs: 50,
    openTabIn: (sessionId, kind) => {
      opened.push({ sessionId, kind })
      // Simulate the sidebar opening asynchronously: the panel is not mounted yet.
    },
    poll: (sessionId, waitMs, options) => requestWorkshopPoll(sessionId, waitMs, options),
  })
  poller.start()
  t.after(() => {
    poller.stop()
    panelCleanup?.()
  })

  await waitFor(() => getWorkshopState().pendingRequest?.url)
  const before = getWorkshopState()
  assert.deepEqual(opened, [{ sessionId: 's2', kind: 'planet' }])
  assert.equal(before.panelMounted, false)
  assert.equal(before.activeRequest, null)
  assert.equal(before.pendingRequest.type, 'open')
  assert.equal(before.pendingRequest.sessionId, 's2')
  assert.equal(before.tab, 'archive')

  panelCleanup = registerWorkshopPanel()
  consumePendingWorkshopRequest()
  const afterMount = getWorkshopState()
  assert.equal(afterMount.panelMounted, true)
  assert.equal(afterMount.tab, 'workshop')
  assert.equal(afterMount.activeRequest.type, 'open')
  assert.equal(afterMount.activeRequest.url, before.pendingRequest.url)
  assert.equal(afterMount.pendingRequest, null)

  const token = await connectFromPublishedRequest(base, afterMount)
  const call = await flushPageCall(base, 's2', token, 'queued')
  assert.equal(call.code, 'return "queued"')
  assert.equal(await pending, 'queued')
  await waitFor(() => getWorkshopState().notice.busy === false)

  poller.stop()
  const clientLogs = lines.filter((line) => line.startsWith('[petit-planet] event='))
  assertSequence(clientLogs, [
    'event=workshop.autoopen.open_tab sessionId=s2 kind=planet ok=true',
    'event=workshop.autoopen.received sessionId=s2 requestType=open panelMounted=false',
    'event=workshop.notice.state busy=true textKey=busy',
    'event=workshop.autoopen.pending_consumed sessionId=s2',
    'event=workshop.tab.select tab=workshop source=auto',
    'event=workshop.notice.state busy=false textKey=idle',
  ])
})

test('occupied state through the real host: second session poll sees occupiedByOther and its tool call returns the occupied message', async (t) => {
  configureLogMode('verbose')
  resetState(t)
  const host = mountPlugin(t)
  const base = await startHost(t, host)
  installFetchBase(t, base)

  // Session A owns the single page lease.
  const entryA = await getJson(base, '/petit-workshop/api/client/entry?session=sA')
  const tokenA = new URL(entryA.body.url, base).searchParams.get('token')
  const connectA = await postJson(base, '/petit-workshop/api/page/connect', {
    session: 'sA',
    token: tokenA,
    pageVersion: PLUGIN_VERSION,
    protocol: 1,
  })
  assert.equal(connectA.status, 200)

  const state = await requestWorkshopPoll('sB', 0)
  assert.equal(state.ok, true)
  assert.equal(state.request, null)
  assert.deepEqual(state.state, { pageConnected: false, busy: false, occupiedByOther: true })

  const opened = []
  const poller = createWorkshopPoller({
    getSessionId: () => 'sB',
    waitMs: 100,
    retryMs: 50,
    noSessionMs: 50,
    openTabIn: (sessionId, kind) => opened.push({ sessionId, kind }),
    poll: (sessionId, waitMs, options) => requestWorkshopPoll(sessionId, waitMs, options),
  })
  poller.start()
  t.after(() => poller.stop())

  await waitFor(() => getWorkshopState().pollState.occupiedByOther === true)
  assert.deepEqual(opened, [])
  assert.equal(getWorkshopState().pollError, false)
  assert.equal(getWorkshopState().pollMissing, false)

  const result = await host.tools
    .get('planet_workshop_run_script')
    .execute({ code: 'return 1' }, { agent: { id: 'sB' } })
  assert.equal(result, MESSAGES.occupied)
  poller.stop()

  // Session A is still connected and unaffected.
  assert.equal((await requestWorkshopPoll('sB', 0)).state.occupiedByOther, true)
  const aState = await getJson(base, `/petit-workshop/api/page/map?session=sA&token=${encodeURIComponent(tokenA)}`)
  assert.equal(aState.status, 200)
})

test('plugin-missing through a real 404: poll reports plugin_missing and the poller records pollMissing with a single warn', async (t) => {
  configureLogMode('verbose')
  const lines = enableClientLogs(t, captureConsole(t))
  resetState(t)

  const base = await serve(t, (_req, res) => {
    res.statusCode = 404
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ error: 'not_found' }))
  })
  installFetchBase(t, base)

  const result = await requestWorkshopPoll('s1', 0)
  assert.equal(result.ok, false)
  assert.equal(result.kind, 'plugin_missing')
  assert.equal(result.status, 404)
  assert.equal(result.reason, 'plugin_missing')

  const poller = createWorkshopPoller({
    getSessionId: () => 's1',
    waitMs: 50,
    retryMs: 1000,
    noSessionMs: 50,
    openTabIn: () => {
      throw new Error('must not open a missing plugin')
    },
    poll: (sessionId, waitMs, options) => requestWorkshopPoll(sessionId, waitMs, options),
  })
  poller.start()
  t.after(() => poller.stop())

  await waitFor(() => getWorkshopState().pollMissing === true)
  poller.stop()

  const clientLogs = lines.filter((line) => line.startsWith('[petit-planet] event='))
  assert.equal(clientLogs.length, 1)
  assert.ok(clientLogs[0].includes('event=workshop.poll.error'))
  assert.ok(clientLogs[0].includes('status=404'))
  assert.ok(clientLogs[0].includes('reason=plugin_missing'))
})
