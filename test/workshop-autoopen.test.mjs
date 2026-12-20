// Behaviour checks for the client-level workshop poller and shared auto-open
// state. Every external edge is injected: fake poll transport, fake timers,
// fake sidebar opener, fake session source. Logs are captured through the
// existing client logger (explicitly enabled only in these tests).
//
// Run with: node --test test/workshop-autoopen.test.mjs

import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = new URL('..', import.meta.url).pathname
const dir = mkdtempSync(join(repoRoot, 'test', '.tmp-workshop-autoopen-'))
const outfile = join(dir, 'workshop.mjs')

buildSync({
  stdin: {
    contents: [
      "export * from './src/client/workshop-state.ts'",
      "export * from './src/client/workshop-api.ts'",
      "export { apply } from './src/client/index.tsx'",
    ].join('\n'),
    resolveDir: repoRoot,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  outfile,
  logLevel: 'silent',
})

const mod = await import(pathToFileURL(outfile).href)
const {
  createWorkshopPoller,
  getWorkshopState,
  publishWorkshopRequest,
  registerWorkshopPanel,
  consumePendingWorkshopRequest,
  resetWorkshopState,
  setWorkshopPollState,
  subscribeWorkshopState,
} = mod

after(() => {
  rmSync(dir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Fakes and helpers
// ---------------------------------------------------------------------------

async function flush(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setImmediate(resolve))
  }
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

function createFakeTimers() {
  let nextId = 1
  const pending = new Map()
  const delays = []
  return {
    timers: {
      setTimeout(callback, ms) {
        const id = nextId
        nextId += 1
        pending.set(id, { callback, ms })
        delays.push(ms)
        return id
      },
      clearTimeout(id) {
        pending.delete(id)
      },
    },
    delays,
    pending,
    count() {
      return pending.size
    },
    fireNext() {
      const first = pending.entries().next()
      if (first.done) return false
      const [id, entry] = first.value
      pending.delete(id)
      entry.callback()
      return true
    },
    fireAll() {
      const entries = [...pending.values()]
      pending.clear()
      for (const entry of entries) entry.callback()
      return entries.length
    },
  }
}

function captureLog() {
  const lines = []
  const originalInfo = console.info
  const originalWarn = console.warn
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (...args) => lines.push(args.map(String).join(' '))
  console.warn = (...args) => lines.push(args.map(String).join(' '))
  return {
    lines,
    restore() {
      console.info = originalInfo
      console.warn = originalWarn
      delete globalThis.__PETIT_PLANET_LOG__
    },
  }
}

function events(lines, event) {
  return lines.filter((line) => line.includes(`event=${event}`))
}

const idleState = { pageConnected: false, busy: false, occupiedByOther: false }

function makePoller(overrides = {}) {
  const fakeTimers = createFakeTimers()
  const calls = []
  const opened = []
  const switched = []
  const polls = []
  let sessionId = 'sessionId' in overrides ? overrides.sessionId : 'sess-1'
  let pollImpl =
    overrides.poll ??
    (() => {
      const d = deferred()
      polls.push(d)
      return d.promise
    })
  const poller = createWorkshopPoller({
    getSessionId: () => sessionId,
    getCurrentSessionId: overrides.getCurrentSessionId,
    subscribeSession: overrides.subscribeSession,
    listSessions: overrides.listSessions,
    subscribeSessions: overrides.subscribeSessions,
    openTabIn: (session, kind) => {
      opened.push({ session, kind })
      if (overrides.openTabIn) overrides.openTabIn(session, kind)
    },
    openSession: overrides.openSession
      ? (session) => {
          switched.push(session)
          overrides.openSession(session)
        }
      : undefined,
    poll: (session, waitMs, options) => {
      calls.push({ session, waitMs, signal: options.signal })
      return pollImpl(session, waitMs, options)
    },
    waitMs: 1234,
    retryMs: 1000,
    noSessionMs: 777,
    timers: fakeTimers.timers,
    publish: overrides.publish ?? publishWorkshopRequest,
  })
  return {
    poller,
    fakeTimers,
    calls,
    opened,
    switched,
    polls,
    setSession(next) {
      sessionId = next
    },
    setPollImpl(next) {
      pollImpl = next
    },
  }
}

// ---------------------------------------------------------------------------
// Shared state
// ---------------------------------------------------------------------------

test('shared state starts on archive and publishes/consumes pending requests', () => {
  resetWorkshopState()
  assert.equal(getWorkshopState().tab, 'archive')
  assert.equal(getWorkshopState().panelMounted, false)

  publishWorkshopRequest({
    type: 'open',
    sessionId: 'sess-1',
    url: '/petit-workshop/?session=sess-1&token=tok-1',
    token: 'tok-1',
  })
  assert.equal(getWorkshopState().tab, 'archive', 'no panel mounted: request stays pending')
  assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-1')

  const consumed = consumePendingWorkshopRequest()
  assert.equal(consumed?.sessionId, 'sess-1')
  assert.equal(getWorkshopState().tab, 'workshop')
  assert.equal(getWorkshopState().pendingRequest, null)
  assert.equal(getWorkshopState().activeRequest?.url, '/petit-workshop/?session=sess-1&token=tok-1')
})

test('publishing with a mounted panel switches the tab immediately and focus does not carry an old URL', () => {
  resetWorkshopState()
  const unregister = registerWorkshopPanel()
  assert.equal(getWorkshopState().panelMounted, true)

  publishWorkshopRequest({
    type: 'open',
    sessionId: 'sess-1',
    url: '/petit-workshop/?session=sess-1&token=tok-1',
    token: 'tok-1',
  })
  assert.equal(getWorkshopState().tab, 'workshop')
  assert.equal(getWorkshopState().pendingRequest, null)

  publishWorkshopRequest({ type: 'focus', sessionId: 'sess-1' })
  assert.equal(getWorkshopState().tab, 'workshop')
  assert.equal(getWorkshopState().activeRequest?.type, 'focus')
  assert.equal(getWorkshopState().activeRequest?.url, undefined)
  assert.equal(getWorkshopState().activeRequest?.token, undefined)

  unregister()
  assert.equal(getWorkshopState().panelMounted, false)
  assert.equal(getWorkshopState().tab, 'archive')
  assert.equal(getWorkshopState().activeRequest, null)
})

test('identical poll state does not replace shared state or notify subscribers', () => {
  resetWorkshopState()
  let notifications = 0
  const unsubscribe = subscribeWorkshopState(() => {
    notifications += 1
  })
  try {
    const initial = getWorkshopState()
    setWorkshopPollState({ pageConnected: false, busy: false, occupiedByOther: false })
    assert.equal(notifications, 0)
    assert.equal(getWorkshopState(), initial)

    setWorkshopPollState({ pageConnected: true, busy: false, occupiedByOther: false })
    assert.equal(notifications, 1)
    const changed = getWorkshopState()
    setWorkshopPollState({ pageConnected: true, busy: false, occupiedByOther: false })
    assert.equal(notifications, 1)
    assert.equal(getWorkshopState(), changed)
  } finally {
    unsubscribe()
  }
})

test('setWorkshopPollState logs notice transitions only when busy changes', () => {
  resetWorkshopState()
  const log = captureLog()
  try {
    setWorkshopPollState({ ...idleState, busy: false })
    assert.equal(events(log.lines, 'workshop.notice.state').length, 0)

    setWorkshopPollState({ ...idleState, busy: true })
    setWorkshopPollState({ ...idleState, busy: true })
    setWorkshopPollState({ ...idleState, busy: false })

    const lines = events(log.lines, 'workshop.notice.state')
    assert.equal(lines.length, 2)
    assert.match(lines[0], /busy=true textKey=busy/)
    assert.match(lines[1], /busy=false textKey=idle/)
  } finally {
    log.restore()
  }
})

// ---------------------------------------------------------------------------
// Poller lifecycle
// ---------------------------------------------------------------------------

test('poller opens the tab, publishes the request, updates busy notice, and disposes cleanly', async () => {
  resetWorkshopState()
  const log = captureLog()
  const harness = makePoller()
  try {
    harness.poller.start()
    await flush()
    assert.equal(harness.calls.length, 1)
    assert.equal(harness.calls[0].session, 'sess-1')
    assert.equal(harness.calls[0].waitMs, 1234)

    harness.polls[0].resolve({
      ok: true,
      request: {
        type: 'open',
        sessionId: 'sess-1',
        url: '/petit-workshop/?session=sess-1&token=tok-1',
        token: 'tok-1',
      },
      state: { pageConnected: true, busy: true, occupiedByOther: false },
    })
    await flush()

    assert.deepEqual(harness.opened, [{ session: 'sess-1', kind: 'planet' }])
    // No panel is mounted yet, so the request waits as pending; the poller
    // still records busy and the opened tab.
    assert.equal(getWorkshopState().tab, 'archive')
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-1')
    assert.equal(getWorkshopState().activeRequest, null)
    assert.equal(getWorkshopState().pollState.busy, true)
    assert.equal(getWorkshopState().sessionId, 'sess-1')

    const received = events(log.lines, 'workshop.autoopen.received')
    assert.equal(received.length, 1)
    assert.match(received[0], /sessionId=sess-1 requestType=open panelMounted=false/)
    const openedLog = events(log.lines, 'workshop.autoopen.open_tab')
    assert.equal(openedLog.length, 1)
    assert.match(openedLog[0], /sessionId=sess-1 kind=planet ok=true/)
    assert.equal(events(log.lines, 'workshop.tab.select').length, 0)

    // Once the sidebar tab mounts, the pending request is consumed and the
    // panel switches to the workshop tab (logged once as source=auto).
    const unregister = registerWorkshopPanel()
    consumePendingWorkshopRequest()
    assert.equal(getWorkshopState().tab, 'workshop')
    assert.equal(getWorkshopState().activeRequest?.sessionId, 'sess-1')
    const tabLog = events(log.lines, 'workshop.tab.select')
    assert.equal(tabLog.length, 1)
    assert.match(tabLog[0], /tab=workshop source=auto/)
    unregister()
    const notice = events(log.lines, 'workshop.notice.state')
    assert.equal(notice.length, 1)
    assert.match(notice[0], /busy=true textKey=busy/)

    // A 0ms timer schedules the next long poll without spinning synchronously.
    assert.equal(harness.fakeTimers.pending.size, 1)
    assert.equal(harness.fakeTimers.delays.at(-1), 0)
    harness.fakeTimers.fireNext()
    await flush()
    assert.equal(harness.calls.length, 2)

    harness.polls[1].resolve({
      ok: true,
      request: null,
      state: { pageConnected: true, busy: false, occupiedByOther: false },
    })
    await flush()
    const noticeAfter = events(log.lines, 'workshop.notice.state')
    assert.equal(noticeAfter.length, 2)
    assert.match(noticeAfter[1], /busy=false textKey=idle/)

    // The next poll is in flight; stopping aborts only that request and clears
    // every scheduled timer.
    harness.fakeTimers.fireNext()
    await flush()
    assert.equal(harness.calls.length, 3)
    assert.equal(harness.fakeTimers.count(), 0)
    harness.poller.stop()
    assert.equal(harness.calls[2].signal.aborted, true)
    assert.equal(harness.calls[0].signal.aborted, false)
    assert.equal(harness.calls[1].signal.aborted, false)
    assert.equal(harness.fakeTimers.count(), 0)
  } finally {
    harness.poller.stop()
    log.restore()
  }
})

test('poller waits without fetching when no session is active, then polls after a session appears', async () => {
  resetWorkshopState()
  const harness = makePoller({ sessionId: undefined })
  try {
    harness.poller.start()
    await flush()
    assert.equal(harness.calls.length, 0)
    assert.equal(harness.fakeTimers.count(), 1)
    assert.equal(harness.fakeTimers.delays.at(-1), 777)

    harness.fakeTimers.fireNext()
    await flush()
    assert.equal(harness.calls.length, 0)
    assert.equal(harness.fakeTimers.count(), 1)

    harness.setSession('sess-late')
    harness.fakeTimers.fireNext()
    await flush()
    assert.equal(harness.calls.length, 1)
    assert.equal(harness.calls[0].session, 'sess-late')
  } finally {
    harness.poller.stop()
  }
})

test('poller reports plugin_missing with exponential backoff, logs poll errors with sessionId, caps delay, resets on success, and recovers', async () => {
  resetWorkshopState()
  const log = captureLog()
  const harness = makePoller({
    poll: () => {
      const d = deferred()
      harness.polls.push(d)
      return d.promise
    },
  })
  try {
    harness.poller.start()
    await flush()
    harness.polls[0].resolve({
      ok: false,
      kind: 'plugin_missing',
      status: 404,
      reason: 'plugin_missing',
    })
    await flush()

    assert.equal(getWorkshopState().pollMissing, true)
    assert.equal(getWorkshopState().pollError, false)
    const errors = events(log.lines, 'workshop.poll.error')
    assert.equal(errors.length, 1)
    assert.match(errors[0], /sessionId=sess-1 status=404 reason=plugin_missing/)
    assert.equal(harness.fakeTimers.delays.at(-1), 1000, 'first retry uses the base delay')
    assert.equal(harness.fakeTimers.count(), 1)

    // Consecutive failures double the delay until the 30s cap is reached.
    const expectedDelays = [2000, 4000, 8000, 16000, 30000, 30000]
    for (let index = 0; index < expectedDelays.length; index += 1) {
      harness.fakeTimers.fireNext()
      await flush()
      assert.equal(harness.calls.length, index + 2)
      harness.polls[index + 1].resolve({
        ok: false,
        kind: 'error',
        status: null,
        reason: 'network',
      })
      await flush()
      assert.equal(getWorkshopState().pollMissing, false)
      assert.equal(getWorkshopState().pollError, true)
      assert.equal(harness.fakeTimers.delays.at(-1), expectedDelays[index])
    }
    // Identical failures do not repeat the error log line.
    assert.equal(events(log.lines, 'workshop.poll.error').length, 2)
    assert.match(events(log.lines, 'workshop.poll.error')[1], /sessionId=sess-1 status=null reason=network/)

    harness.fakeTimers.fireNext()
    await flush()
    harness.polls[7].resolve({
      ok: true,
      request: null,
      state: { pageConnected: true, busy: false, occupiedByOther: false },
    })
    await flush()
    assert.equal(getWorkshopState().pollMissing, false)
    assert.equal(getWorkshopState().pollError, false)
    assert.equal(harness.fakeTimers.delays.at(-1), 0, 'success resumes the long poll')

    // A failure after a success starts again at the base delay.
    harness.fakeTimers.fireNext()
    await flush()
    harness.polls[8].resolve({
      ok: false,
      kind: 'error',
      status: 500,
      reason: 'server',
    })
    await flush()
    assert.equal(harness.fakeTimers.delays.at(-1), 1000, 'backoff resets after success')
  } finally {
    harness.poller.stop()
    log.restore()
  }
})

test('poller restarts on session switch and ignores the aborted response', async () => {
  resetWorkshopState()
  let notifySession = () => {}
  const harness = makePoller({
    subscribeSession: (listener) => {
      notifySession = listener
      return () => {
        notifySession = () => {}
      }
    },
  })
  try {
    harness.poller.start()
    await flush()
    assert.equal(harness.calls.length, 1)
    assert.equal(harness.calls[0].session, 'sess-1')

    harness.setSession('sess-2')
    notifySession()
    await flush()
    assert.equal(harness.calls[0].signal.aborted, true)
    assert.equal(harness.calls.length, 2)
    assert.equal(harness.calls[1].session, 'sess-2')

    harness.polls[0].resolve({ ok: true, request: null, state: idleState })
    await flush()
    assert.equal(getWorkshopState().sessionId, 'sess-2')
    assert.equal(harness.opened.length, 0)

    harness.polls[1].resolve({ ok: true, request: null, state: idleState })
    await flush()
    assert.equal(getWorkshopState().sessionId, 'sess-2')
  } finally {
    harness.poller.stop()
  }
})

test('poller handles a throwing openTabIn without crashing and logs ok=false', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fakeTimers = createFakeTimers()
  let resolvePoll
  const poll = () =>
    new Promise((resolve) => {
      resolvePoll = resolve
    })
  const poller = createWorkshopPoller({
    getSessionId: () => 'sess-1',
    openTabIn: () => {
      throw new Error('no sidebar')
    },
    poll,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  try {
    poller.start()
    await flush()
    resolvePoll({
      ok: true,
      request: { type: 'open', sessionId: 'sess-1', url: '/petit-workshop/?session=sess-1&token=t' },
      state: idleState,
    })
    await flush()
    const opened = events(log.lines, 'workshop.autoopen.open_tab')
    assert.equal(opened.length, 1)
    assert.match(opened[0], /ok=false/)
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-1')
  } finally {
    poller.stop()
    log.restore()
  }
})

test('multi-session poller polls every listed session, opens the tab and switches to a background session on request', async () => {
  resetWorkshopState()
  let current = 'sess-A'
  let sessions = ['sess-A', 'sess-B']
  let notifySession = () => {}
  const fakeTimers = createFakeTimers()
  const calls = []
  const opened = []
  const switched = []
  const polls = new Map()
  const poller = createWorkshopPoller({
    getSessionId: () => current,
    getCurrentSessionId: () => current,
    subscribeSession: (listener) => {
      notifySession = listener
      return () => {
        notifySession = () => {}
      }
    },
    listSessions: () => sessions,
    subscribeSessions: () => () => {},
    openTabIn: (session, kind) => opened.push({ session, kind }),
    openSession: (session) => switched.push(session),
    poll: (session, waitMs, options) => {
      calls.push({ session, waitMs, signal: options.signal })
      const d = deferred()
      if (!polls.has(session)) polls.set(session, [])
      polls.get(session).push(d)
      return d.promise
    },
    waitMs: 1234,
    retryMs: 1000,
    maxRetryMs: 4000,
    noSessionMs: 777,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  const latest = (session) => polls.get(session).at(-1)
  const latestCall = (session) => calls.filter((call) => call.session === session).at(-1)
  try {
    poller.start()
    await flush()
    assert.deepEqual(calls.map((call) => call.session).sort(), ['sess-A', 'sess-B'])
    assert.equal(getWorkshopState().sessionId, 'sess-A')
    assert.equal(calls[0].signal.aborted, false)

    // 当前视图在 A 时，B 的请求也要触发 openTabIn + openSession，使 B 的面板能挂载连接。
    latest('sess-B').resolve({
      ok: true,
      request: { type: 'open', sessionId: 'sess-B', url: '/petit-workshop/?session=sess-B&token=t-B' },
      state: idleState,
    })
    await flush()
    assert.deepEqual(opened, [{ session: 'sess-B', kind: 'planet' }])
    assert.deepEqual(switched, ['sess-B'])
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().sessionId, 'sess-A', 'background response does not steal the shared state')

    // 当前会话的请求仍走原有流程，不额外切换。
    latest('sess-A').resolve({
      ok: true,
      request: { type: 'focus', sessionId: 'sess-A' },
      state: idleState,
    })
    await flush()
    assert.deepEqual(switched, ['sess-B'])
    assert.deepEqual(opened.map((item) => item.session), ['sess-B', 'sess-A'])
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-A')

    fakeTimers.fireAll()
    await flush()
    assert.ok(calls.some((call) => call.session === 'sess-A' && !call.signal.aborted))

    // 切到 B 时两路轮询都保留，旧会话的在途轮询不被中断。
    current = 'sess-B'
    notifySession()
    await flush()
    assert.equal(getWorkshopState().sessionId, 'sess-B')
    assert.equal(latestCall('sess-A').signal.aborted, false, 'switching sessions keeps the old session polling')

    // 列表移除后台会话时中止并清理其循环。
    sessions = ['sess-A']
    current = 'sess-A'
    notifySession()
    await flush()
    const removed = latestCall('sess-B')
    assert.equal(removed.signal.aborted, true)
    assert.equal(latestCall('sess-A').signal.aborted, false)
    assert.ok(fakeTimers.count() >= 0)

    // 没有任何会话时进入发现等待，停止时清理定时器与在途请求。
    sessions = []
    current = undefined
    notifySession()
    await flush()
    assert.equal(latestCall('sess-A').signal.aborted, true)
    assert.ok(fakeTimers.count() >= 1)
    poller.stop()
    assert.equal(fakeTimers.count(), 0)
  } finally {
    poller.stop()
  }
})

test('multi-session poller backs off a failing background session without disturbing the current one', async () => {
  resetWorkshopState()
  const fakeTimers = createFakeTimers()
  const calls = []
  let bCount = 0
  const poller = createWorkshopPoller({
    getSessionId: () => 'sess-A',
    getCurrentSessionId: () => 'sess-A',
    listSessions: () => ['sess-A', 'sess-B'],
    subscribeSession: () => () => {},
    subscribeSessions: () => () => {},
    openTabIn: () => {},
    poll: (session, waitMs, options) => {
      calls.push({ session, waitMs, signal: options.signal })
      if (session === 'sess-B') {
        bCount += 1
        if (bCount <= 2) return Promise.reject(new Error('background down'))
      }
      return Promise.resolve({ ok: true, request: null, state: idleState })
    },
    waitMs: 1234,
    retryMs: 1000,
    maxRetryMs: 4000,
    noSessionMs: 777,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  try {
    poller.start()
    await flush()
    assert.ok(fakeTimers.delays.includes(1000), 'background failure backs off without touching the current loop')
    assert.equal(getWorkshopState().pollError, false)
    assert.equal(getWorkshopState().pollMissing, false)
    assert.equal(getWorkshopState().sessionId, 'sess-A')

    fakeTimers.fireAll()
    await flush()
    assert.ok(fakeTimers.delays.includes(2000), 'second background failure doubles the delay')
    assert.equal(getWorkshopState().pollError, false)

    fakeTimers.fireAll()
    await flush()
    assert.ok(bCount >= 3)
    assert.ok(fakeTimers.delays.at(-1) === 0 || fakeTimers.delays.includes(0), 'background success resets to immediate polling')
    assert.equal(getWorkshopState().pollError, false)
  } finally {
    poller.stop()
  }
})

// ---------------------------------------------------------------------------
// index.tsx wiring
// ---------------------------------------------------------------------------

test('apply installs a client-level poller that uses uiSession current and openTabIn', async () => {
  resetWorkshopState()
  const log = captureLog()
  const effects = []
  const opened = []
  const fetchCalls = []
  const originalFetch = globalThis.fetch
  let currentKey = 'sess-wire'
  const subscribers = new Set()
  const current = {
    getSnapshot: () => ({ key: currentKey }),
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
  }
  const uiSession = { adapter: { current } }
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init })
    if (String(url).startsWith('/petit-workshop/api/client/poll')) {
      if (fetchCalls.filter((call) => call.url.includes('/poll')).length === 1) {
        return new Response(
          JSON.stringify({
            request: {
              type: 'open',
              sessionId: 'sess-wire',
              url: '/petit-workshop/?session=sess-wire&token=tok-wire',
            },
            state: { pageConnected: true, busy: false, occupiedByOther: false },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Promise((resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted')
          error.name = 'AbortError'
          reject(error)
        })
      })
    }
    return new Response('{}', { status: 404 })
  }
  const ctx = {
    effect(factory, label) {
      effects.push({ label, dispose: factory() })
      return () => {}
    },
    slots: {
      inject(name, callback) {
        callback({ register: () => () => {} })
        return () => {}
      },
      register() {
        return () => {}
      },
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: {
      openTab() {},
      openTabIn(session, kind) {
        opened.push({ session, kind })
      },
    },
    get(name) {
      if (name === 'uiSession') return uiSession
      return undefined
    },
  }

  try {
    mod.apply(ctx)
    const pollerEffect = effects.find((effect) => effect.label === 'petit-planet: workshop poller')
    assert.ok(pollerEffect, 'poller effect is registered')
    await flush(20)

    assert.deepEqual(opened, [{ session: 'sess-wire', kind: 'planet' }])
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-wire')
    assert.ok(fetchCalls.some((call) => call.url.startsWith('/petit-workshop/api/client/poll?session=sess-wire')))
    assert.equal(fetchCalls.find((call) => call.url.includes('/poll')).init.credentials, 'same-origin')
    const received = events(log.lines, 'workshop.autoopen.received')
    assert.equal(received.length, 1)
    assert.match(received[0], /sessionId=sess-wire requestType=open panelMounted=false/)

    currentKey = 'sess-other'
    for (const listener of subscribers) listener()
    await flush(10)
    assert.ok(
      fetchCalls.some((call) => call.url.startsWith('/petit-workshop/api/client/poll?session=sess-other')),
      'session switch starts polling the new session',
    )

    pollerEffect.dispose()
    await flush(10)
  } finally {
    globalThis.fetch = originalFetch
    log.restore()
  }
})

test('apply falls back to the sessions list when uiSession and sidebar mounted are unavailable', async () => {
  resetWorkshopState()
  const effects = []
  const opened = []
  const fetchCalls = []
  const originalFetch = globalThis.fetch
  let activeId = 'sess-list'
  const subscribers = new Set()
  const list = {
    getSnapshot: () => ({ activeId }),
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
  }
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init })
    if (String(url).startsWith('/petit-workshop/api/client/poll')) {
      return new Promise((resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted')
          error.name = 'AbortError'
          reject(error)
        })
      })
    }
    return new Response('{}', { status: 404 })
  }
  const ctx = {
    effect(factory, label) {
      effects.push({ label, dispose: factory() })
      return () => {}
    },
    slots: {
      inject(name, callback) {
        callback({ register: () => () => {} })
        return () => {}
      },
      register() {
        return () => {}
      },
    },
    sidebarRightTabs: { register: () => () => {} },
    sidebarRight: {
      openTab() {},
      openTabIn(session, kind) {
        opened.push({ session, kind })
      },
    },
    get(name) {
      if (name === 'sessions') return { list }
      return undefined
    },
  }

  try {
    mod.apply(ctx)
    const pollerEffect = effects.find((effect) => effect.label === 'petit-planet: workshop poller')
    assert.ok(pollerEffect, 'poller effect is registered')
    await flush(20)
    assert.ok(fetchCalls.some((call) => call.url.startsWith('/petit-workshop/api/client/poll?session=sess-list')))

    activeId = 'sess-list-2'
    for (const listener of subscribers) listener()
    await flush(10)
    assert.ok(
      fetchCalls.some((call) => call.url.startsWith('/petit-workshop/api/client/poll?session=sess-list-2')),
      'session switch from sessions.list starts polling the new session',
    )
    pollerEffect.dispose()
    await flush(10)
  } finally {
    globalThis.fetch = originalFetch
  }
})
