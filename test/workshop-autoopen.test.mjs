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
    backgroundWaitMs: overrides.backgroundWaitMs,
    backgroundIntervalMs: overrides.backgroundIntervalMs,
    tabOpenRetryMs: overrides.tabOpenRetryMs,
    tabOpenTimeoutMs: overrides.tabOpenTimeoutMs,
    tabsIn: overrides.tabsIn,
    getMountedSessionId: overrides.getMountedSessionId,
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

/**
 * Stateful fake for DSH's SidebarRightController. `openTabIn` is a no-op until
 * the session's sidebar store is adopted, exactly like the real host; a tab
 * that already exists is focused instead of duplicated.
 */
function createStateSidebar(initiallyAdopted = []) {
  const adopted = new Set(initiallyAdopted)
  let mounted = initiallyAdopted[0]
  const mountedListeners = new Set()
  const tabs = []
  const attempts = []
  const controller = {
    openTabIn(sessionId, kind) {
      attempts.push({ sessionId, kind, adopted: adopted.has(sessionId) })
      if (!adopted.has(sessionId)) return
      if (!tabs.some((tab) => tab.sessionId === sessionId && tab.kind === kind)) {
        tabs.push({ sessionId, kind })
      }
    },
    tabsIn(sessionId) {
      return adopted.has(sessionId) ? tabs.filter((tab) => tab.sessionId === sessionId) : []
    },
    mounted: {
      getSnapshot: () => mounted,
      subscribe(listener) {
        mountedListeners.add(listener)
        return () => mountedListeners.delete(listener)
      },
    },
  }
  return {
    controller,
    attempts,
    tabs,
    adopt(sessionId) {
      adopted.add(sessionId)
      mounted = sessionId
      for (const listener of [...mountedListeners]) listener()
    },
    unmount() {
      mounted = undefined
      for (const listener of [...mountedListeners]) listener()
    },
    notifyMounted() {
      for (const listener of [...mountedListeners]) listener()
    },
    isAdopted(sessionId) {
      return adopted.has(sessionId)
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

test('background session that was never rendered switches first, waits for sidebar adoption, then opens its tab without losing the request', async () => {
  resetWorkshopState()
  const log = captureLog()
  let current = 'sess-A'
  const sessions = ['sess-A', 'sess-B']
  const sidebar = createStateSidebar(['sess-A'])
  const fakeTimers = createFakeTimers()
  const calls = []
  const switched = []
  const pendingPolls = new Map()
  let notify = () => {}
  const poll = (session, waitMs, options) => {
    calls.push({ session, waitMs, signal: options.signal })
    const d = deferred()
    if (!pendingPolls.has(session)) pendingPolls.set(session, [])
    pendingPolls.get(session).push({ d, waitMs, signal: options.signal })
    options.signal.addEventListener('abort', () => d.reject(new Error('aborted')), { once: true })
    return d.promise
  }
  const poller = createWorkshopPoller({
    getSessionId: () => current,
    getCurrentSessionId: () => current,
    subscribeSession: (listener) => {
      notify = listener
      return () => {
        notify = () => {}
      }
    },
    listSessions: () => sessions,
    subscribeSessions: () => () => {},
    openTabIn: (sessionId, kind) => sidebar.controller.openTabIn(sessionId, kind),
    openSession: (sessionId) => {
      switched.push(sessionId)
      current = sessionId
      // The session's sidebar store is only adopted on the next tick after the
      // switch (DSH mints it while rendering the session's slot runtime).
      queueMicrotask(() => sidebar.adopt(sessionId))
      notify()
    },
    poll,
    waitMs: 1234,
    tabOpenRetryMs: 100,
    tabOpenTimeoutMs: 2000,
    tabsIn: sidebar.controller.tabsIn,
    getMountedSessionId: sidebar.controller.mounted.getSnapshot,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  const latest = (session) => pendingPolls.get(session).at(-1)
  try {
    poller.start()
    await flush()
    assert.deepEqual(calls.map((call) => call.session).sort(), ['sess-A', 'sess-B'])
    assert.equal(calls.find((call) => call.session === 'sess-A').waitMs, 1234)
    assert.equal(latest('sess-B').waitMs, 0, 'background poll must be short')
    assert.equal(sidebar.controller.tabsIn('sess-B').length, 0)

    const request = {
      type: 'open',
      sessionId: 'sess-B',
      url: '/petit-workshop/?session=sess-B&token=t-B',
      token: 't-B',
    }
    latest('sess-B').d.resolve({
      ok: true,
      request,
      state: { pageConnected: true, busy: true, occupiedByOther: false },
    })
    await flush()

    assert.deepEqual(switched, ['sess-B'], 'switches before trying to open the target tab')
    assert.equal(current, 'sess-B')
    assert.equal(sidebar.controller.mounted.getSnapshot(), 'sess-B', 'target session is adopted after the switch tick')
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().pollState.busy, true, 'target poll state is published before its pane mounts')
    assert.equal(getWorkshopState().sessionId, 'sess-B')
    // The immediate openTabIn attempt happened before adoption and was a no-op;
    // the poller keeps a bounded retry timer instead of giving up.
    assert.equal(sidebar.tabs.length, 0)
    assert.equal(sidebar.attempts[0].adopted, false, 'immediate attempt is a no-op before adoption')
    assert.equal(fakeTimers.delays.at(-1), 100)
    assert.ok(fakeTimers.count() >= 1)
    assert.equal(events(log.lines, 'workshop.autoopen.open_tab').length, 0)

    // The retry observes adoption and opens the planet tab exactly once.
    fakeTimers.fireNext()
    await flush()
    assert.deepEqual(sidebar.tabs, [{ sessionId: 'sess-B', kind: 'planet' }])
    assert.equal(sidebar.attempts.at(-1).adopted, true)
    const openLog = events(log.lines, 'workshop.autoopen.open_tab')
    assert.equal(openLog.length, 1)
    assert.match(openLog[0], /sessionId=sess-B kind=planet ok=true/)
    assert.equal(events(log.lines, 'workshop.autoopen.open_session').length, 1)

    // A panel that mounts later still finds the pending request and state.
    const unregister = registerWorkshopPanel()
    assert.equal(consumePendingWorkshopRequest()?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().activeRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().tab, 'workshop')
    unregister()
  } finally {
    poller.stop()
    log.restore()
  }
})

test('current session request keeps immediate openTabIn and does not switch', async () => {
  resetWorkshopState()
  let current = 'sess-A'
  const sessions = ['sess-A', 'sess-B']
  const sidebar = createStateSidebar(['sess-A'])
  const fakeTimers = createFakeTimers()
  const calls = []
  const switched = []
  const pendingPolls = new Map()
  let notify = () => {}
  const poller = createWorkshopPoller({
    getSessionId: () => current,
    getCurrentSessionId: () => current,
    subscribeSession: (listener) => {
      notify = listener
      return () => {
        notify = () => {}
      }
    },
    listSessions: () => sessions,
    subscribeSessions: () => () => {},
    openTabIn: (sessionId, kind) => sidebar.controller.openTabIn(sessionId, kind),
    openSession: (sessionId) => {
      switched.push(sessionId)
      current = sessionId
      sidebar.adopt(sessionId)
      notify()
    },
    poll: (session, waitMs, options) => {
      calls.push({ session, waitMs, signal: options.signal })
      const d = deferred()
      if (!pendingPolls.has(session)) pendingPolls.set(session, [])
      pendingPolls.get(session).push({ d, waitMs, signal: options.signal })
      options.signal.addEventListener('abort', () => d.reject(new Error('aborted')), { once: true })
      return d.promise
    },
    waitMs: 1234,
    tabOpenRetryMs: 100,
    tabsIn: sidebar.controller.tabsIn,
    getMountedSessionId: sidebar.controller.mounted.getSnapshot,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  try {
    poller.start()
    await flush()
    pendingPolls.get('sess-A').at(-1).d.resolve({
      ok: true,
      request: {
        type: 'open',
        sessionId: 'sess-A',
        url: '/petit-workshop/?session=sess-A&token=t-A',
        token: 't-A',
      },
      state: { pageConnected: true, busy: false, occupiedByOther: false },
    })
    await flush()
    assert.deepEqual(switched, [])
    assert.deepEqual(sidebar.attempts, [{ sessionId: 'sess-A', kind: 'planet', adopted: true }])
    assert.deepEqual(sidebar.tabs, [{ sessionId: 'sess-A', kind: 'planet' }])
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-A')
    assert.equal(fakeTimers.delays.includes(100), false, 'current session tab open is immediate, no retry timer')
  } finally {
    poller.stop()
  }
})

test('background request stays pending while another panel is mounted and survives its unmount', async () => {
  resetWorkshopState()
  let current = 'sess-A'
  const sessions = ['sess-A', 'sess-B']
  const sidebar = createStateSidebar(['sess-A'])
  const fakeTimers = createFakeTimers()
  const pendingPolls = new Map()
  let notify = () => {}
  const poller = createWorkshopPoller({
    getSessionId: () => current,
    getCurrentSessionId: () => current,
    subscribeSession: (listener) => {
      notify = listener
      return () => {
        notify = () => {}
      }
    },
    listSessions: () => sessions,
    subscribeSessions: () => () => {},
    openTabIn: (sessionId, kind) => sidebar.controller.openTabIn(sessionId, kind),
    openSession: (sessionId) => {
      current = sessionId
      queueMicrotask(() => sidebar.adopt(sessionId))
      notify()
    },
    poll: (session, waitMs, options) => {
      const d = deferred()
      if (!pendingPolls.has(session)) pendingPolls.set(session, [])
      pendingPolls.get(session).push({ d, waitMs, signal: options.signal })
      options.signal.addEventListener('abort', () => d.reject(new Error('aborted')), { once: true })
      return d.promise
    },
    waitMs: 1234,
    tabOpenRetryMs: 100,
    tabOpenTimeoutMs: 2000,
    tabsIn: sidebar.controller.tabsIn,
    getMountedSessionId: sidebar.controller.mounted.getSnapshot,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  try {
    // The panel of the currently viewed session is mounted.
    const unregisterA = registerWorkshopPanel()
    poller.start()
    await flush()
    const bPoll = pendingPolls.get('sess-B').at(-1)
    assert.equal(bPoll.waitMs, 0)
    bPoll.d.resolve({
      ok: true,
      request: {
        type: 'open',
        sessionId: 'sess-B',
        url: '/petit-workshop/?session=sess-B&token=t-B',
        token: 't-B',
      },
      state: { pageConnected: true, busy: true, occupiedByOther: false },
    })
    await flush()
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().activeRequest, null, 'the mounted panel of sess-A must not take sess-B request')
    assert.equal(getWorkshopState().tab, 'archive')

    // sess-A panel unmounts during the switch; its cleanup must not drop the
    // pending request for sess-B.
    unregisterA()
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().activeRequest, null)

    const unregisterB = registerWorkshopPanel()
    assert.equal(consumePendingWorkshopRequest()?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().activeRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().tab, 'workshop')
    unregisterB()
  } finally {
    poller.stop()
  }
})

test('background request degrades safely when openSession is missing or throws', async () => {
  const run = async (openSession) => {
    resetWorkshopState()
    const log = captureLog()
    let current = 'sess-A'
    const harness = makePoller({
      sessionId: 'sess-A',
      getCurrentSessionId: () => current,
      listSessions: () => ['sess-A', 'sess-B'],
      openSession,
      poll: (session) => {
        if (session === 'sess-B') {
          return Promise.resolve({
            ok: true,
            request: { type: 'open', sessionId: 'sess-B', url: '/petit-workshop/?session=sess-B&token=t-B' },
            state: { pageConnected: true, busy: true, occupiedByOther: false },
          })
        }
        const d = deferred()
        return d.promise
      },
    })
    try {
      harness.poller.start()
      await flush()
      // Current session poll is still alive; A is untouched.
      const aCall = harness.calls.find((call) => call.session === 'sess-A')
      assert.ok(aCall)
      assert.equal(aCall.signal.aborted, false)
      assert.deepEqual(harness.opened, [], 'never opens a tab in a session that was not switched to')
      assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B', 'request is preserved for a later manual switch')
      assert.equal(getWorkshopState().sessionId, 'sess-A')
      assert.equal(getWorkshopState().pollState.busy, false, 'background poll state is not applied to the current session')
      return { harness, log, switched: harness.switched }
    } finally {
      harness.poller.stop()
      log.restore()
    }
  }

  const throwing = await run(() => {
    throw new Error('cannot switch')
  })
  assert.deepEqual(throwing.switched, ['sess-B'])

  const missing = await run(undefined)
  assert.deepEqual(missing.switched, [])
})

test('ten-session scheduler holds at most one long poll and one background short poll, rotates, and moves long-poll ownership on switch', async () => {
  resetWorkshopState()
  let current = 'sess-0'
  const sessions = Array.from({ length: 10 }, (_, index) => `sess-${index}`)
  const sidebar = createStateSidebar(['sess-0'])
  const fakeTimers = createFakeTimers()
  let notify = () => {}
  const calls = []
  let longInFlight = 0
  let longMax = 0
  let bgInFlight = 0
  let bgMax = 0
  let totalInFlight = 0
  let totalMax = 0
  let delivered = false
  const switched = []
  const poller = createWorkshopPoller({
    getSessionId: () => current,
    getCurrentSessionId: () => current,
    subscribeSession: (listener) => {
      notify = listener
      return () => {
        notify = () => {}
      }
    },
    listSessions: () => sessions,
    subscribeSessions: () => () => {},
    openTabIn: (sessionId, kind) => sidebar.controller.openTabIn(sessionId, kind),
    openSession: (sessionId) => {
      switched.push(sessionId)
      current = sessionId
      queueMicrotask(() => sidebar.adopt(sessionId))
      notify()
    },
    poll: (session, waitMs, options) => {
      calls.push({ session, waitMs, signal: options.signal })
      if (session !== current) {
        assert.equal(waitMs, 0, `background session ${session} must be polled with wait=0`)
        bgInFlight += 1
        bgMax = Math.max(bgMax, bgInFlight)
        totalInFlight = longInFlight + bgInFlight
        totalMax = Math.max(totalMax, totalInFlight)
        return Promise.resolve().then(() => {
          bgInFlight -= 1
          if (session === 'sess-7' && !delivered) {
            delivered = true
            return {
              ok: true,
              request: {
                type: 'open',
                sessionId: 'sess-7',
                url: '/petit-workshop/?session=sess-7&token=t-7',
                token: 't-7',
              },
              state: { pageConnected: true, busy: false, occupiedByOther: false },
            }
          }
          return { ok: true, request: null, state: idleState }
        })
      }
      assert.ok(waitMs > 0, 'current session must use the long-poll wait')
      longInFlight += 1
      longMax = Math.max(longMax, longInFlight)
      totalInFlight = longInFlight + bgInFlight
      totalMax = Math.max(totalMax, totalInFlight)
      const d = deferred()
      options.signal.addEventListener(
        'abort',
        () => {
          longInFlight -= 1
          d.reject(new Error('aborted'))
        },
        { once: true },
      )
      return d.promise
    },
    waitMs: 1234,
    backgroundIntervalMs: 50,
    tabOpenRetryMs: 100,
    tabOpenTimeoutMs: 2000,
    tabsIn: sidebar.controller.tabsIn,
    getMountedSessionId: sidebar.controller.mounted.getSnapshot,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  try {
    poller.start()
    await flush()
    assert.equal(longMax, 1)
    assert.equal(bgMax, 1)
    assert.ok(totalMax <= 2)

    let steps = 0
    while (!delivered && steps <= sessions.length) {
      assert.ok(fakeTimers.count() > 0, 'background rotation schedules the next visit')
      fakeTimers.fireNext()
      await flush()
      steps += 1
    }
    assert.equal(delivered, true)
    assert.ok(steps <= sessions.length, `background request discovered in ${steps} visits, within one rotation`)
    assert.ok(steps * 50 < 2000, 'background discovery stays well under the 30s ensureOpen timeout')
    assert.equal(longMax, 1, 'at most one long poll is ever in flight')
    assert.ok(bgMax <= 1, 'at most one background short poll is in flight')
    assert.ok(totalMax <= 2, 'at most two poll connections are held open')
    assert.deepEqual(switched, ['sess-7'])
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-7')

    // The tab opens once sess-7's sidebar store is adopted after the switch.
    let tabOpened = sidebar.tabs.some((tab) => tab.sessionId === 'sess-7' && tab.kind === 'planet')
    for (let index = 0; index < 5 && !tabOpened; index += 1) {
      if (fakeTimers.count() === 0) break
      fakeTimers.fireNext()
      await flush()
      tabOpened = sidebar.tabs.some((tab) => tab.sessionId === 'sess-7' && tab.kind === 'planet')
    }
    assert.equal(tabOpened, true, 'background tab opens after adoption')
    const s7LongCalls = calls.filter((call) => call.session === 'sess-7' && call.waitMs > 0)
    assert.ok(s7LongCalls.length >= 1)
    assert.equal(s7LongCalls.at(-1).signal.aborted, false)

    // Another manual switch aborts sess-7's long poll and gives the long poll
    // to sess-3; sess-7 returns to the short background rotation.
    current = 'sess-3'
    notify()
    await flush()
    assert.equal(s7LongCalls.every((call) => call.signal.aborted), true, 'leaving a session aborts its long poll')
    const activeLong = calls.filter((call) => call.waitMs > 0 && !call.signal.aborted)
    assert.equal(activeLong.length, 1)
    assert.equal(activeLong[0].session, 'sess-3')
    let s7ShortPolled = false
    for (let index = 0; index < sessions.length && !s7ShortPolled; index += 1) {
      if (fakeTimers.count() === 0) await flush()
      assert.ok(fakeTimers.count() > 0, 'background rotation keeps running')
      fakeTimers.fireNext()
      await flush()
      s7ShortPolled = calls.some((call) => call.session === 'sess-7' && call.waitMs === 0)
    }
    assert.equal(s7ShortPolled, true, 'previous current session becomes a wait=0 background poll')
    assert.ok(totalMax <= 2)
  } finally {
    poller.stop()
  }
  await flush()
  assert.equal(fakeTimers.count(), 0, 'stop clears every timer')
  assert.equal(
    calls.filter((call) => call.waitMs > 0).at(-1).signal.aborted,
    true,
    'stop aborts the current long poll',
  )
})

test('removing a session aborts its in-flight background poll and removing a tab target clears its retry timer', async () => {
  resetWorkshopState()
  let current = 'sess-A'
  let sessions = ['sess-A', 'sess-B']
  const sidebar = createStateSidebar(['sess-A'])
  let notify = () => {}
  const fakeTimers = createFakeTimers()
  const calls = []
  const pendingPolls = new Map()
  const poller = createWorkshopPoller({
    getSessionId: () => current,
    getCurrentSessionId: () => current,
    subscribeSession: (listener) => {
      notify = listener
      return () => {
        notify = () => {}
      }
    },
    listSessions: () => sessions,
    subscribeSessions: () => () => {},
    openTabIn: (sessionId, kind) => sidebar.controller.openTabIn(sessionId, kind),
    openSession: (sessionId) => {
      current = sessionId
      queueMicrotask(() => sidebar.adopt(sessionId))
      notify()
    },
    poll: (session, waitMs, options) => {
      calls.push({ session, waitMs, signal: options.signal })
      const d = deferred()
      if (!pendingPolls.has(session)) pendingPolls.set(session, [])
      pendingPolls.get(session).push({ d, waitMs, signal: options.signal })
      options.signal.addEventListener('abort', () => d.reject(new Error('aborted')), { once: true })
      return d.promise
    },
    waitMs: 1234,
    tabOpenRetryMs: 100,
    tabOpenTimeoutMs: 2000,
    tabsIn: sidebar.controller.tabsIn,
    getMountedSessionId: sidebar.controller.mounted.getSnapshot,
    timers: fakeTimers.timers,
    publish: publishWorkshopRequest,
  })
  try {
    poller.start()
    await flush()
    const bCall = pendingPolls.get('sess-B').at(-1)
    assert.equal(bCall.waitMs, 0)
    assert.equal(bCall.signal.aborted, false)

    // Removing the background session aborts its in-flight short poll.
    sessions = ['sess-A']
    current = 'sess-A'
    notify()
    await flush()
    assert.equal(bCall.signal.aborted, true)
    assert.equal(calls.filter((call) => call.session === 'sess-B').length, 1)

    // A background request whose target session never adopts holds a retry
    // timer; removing that session clears it.
    sidebar.adopt('sess-B')
    sessions = ['sess-A', 'sess-B']
    notify()
    await flush()
    const b2 = pendingPolls.get('sess-B').at(-1)
    assert.equal(b2.waitMs, 0)
    poller.stop()
    await flush()
    assert.equal(fakeTimers.count(), 0)
    assert.equal(b2.signal.aborted, true)

    resetWorkshopState()
    current = 'sess-A'
    sessions = ['sess-A', 'sess-B']
    const unadopted = createStateSidebar(['sess-A'])
    const fakeTimers2 = createFakeTimers()
    const pendingPolls2 = new Map()
    let notify2 = () => {}
    const poller2 = createWorkshopPoller({
      getSessionId: () => current,
      getCurrentSessionId: () => current,
      subscribeSession: (listener) => {
        notify2 = listener
        return () => {
          notify2 = () => {}
        }
      },
      listSessions: () => sessions,
      subscribeSessions: () => () => {},
      openTabIn: (sessionId, kind) => unadopted.controller.openTabIn(sessionId, kind),
      openSession: (sessionId) => {
        current = sessionId
        notify2()
      },
      poll: (session, waitMs, options) => {
        const d = deferred()
        if (!pendingPolls2.has(session)) pendingPolls2.set(session, [])
        pendingPolls2.get(session).push({ d, waitMs, signal: options.signal })
        options.signal.addEventListener('abort', () => d.reject(new Error('aborted')), { once: true })
        return d.promise
      },
      waitMs: 1234,
      tabOpenRetryMs: 100,
      tabOpenTimeoutMs: 2000,
      tabsIn: unadopted.controller.tabsIn,
      getMountedSessionId: unadopted.controller.mounted.getSnapshot,
      timers: fakeTimers2.timers,
      publish: publishWorkshopRequest,
    })
    try {
      poller2.start()
      await flush()
      pendingPolls2.get('sess-B').at(-1).d.resolve({
        ok: true,
        request: { type: 'open', sessionId: 'sess-B', url: '/petit-workshop/?session=sess-B&token=t-B' },
        state: idleState,
      })
      await flush()
      assert.ok(fakeTimers2.count() >= 1, 'unadopted target keeps a bounded tab retry timer')
      assert.equal(unadopted.tabs.length, 0)
      // Remove the target session while its tab retry timer is pending.
      sessions = ['sess-A']
      current = 'sess-A'
      notify2()
      await flush()
      assert.equal(fakeTimers2.count(), 0, 'removing the session clears its tab retry timer')
    } finally {
      poller2.stop()
    }
    assert.equal(fakeTimers2.count(), 0)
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

test('apply resolves uiWorkspace per request, so one registered after apply still switches sessions and opens the tab', async () => {
  resetWorkshopState()
  const log = captureLog()
  const effects = []
  const fetchCalls = []
  const hangingSignals = []
  const workspaceSwitched = []
  const opened = []
  const tabs = []
  const adopted = new Set(['sess-A'])
  let mountedSession = 'sess-A'
  let workspaceReady = false
  let bPolls = 0
  const mountedListeners = new Set()
  const originalFetch = globalThis.fetch
  const openB = {
    request: {
      type: 'open',
      sessionId: 'sess-B',
      url: '/petit-workshop/?session=sess-B&token=tok-b',
      token: 'tok-b',
    },
    state: { pageConnected: true, busy: true, occupiedByOther: false },
  }
  const hang = (init) => {
    if (init?.signal) hangingSignals.push(init.signal)
    return new Promise((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        reject(error)
      })
    })
  }
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init })
    const target = String(url)
    if (target.startsWith('/petit-workshop/api/client/poll')) {
      if (target.includes('session=sess-B')) {
        if (workspaceSwitched.length > 0) return hang(init)
        if (workspaceReady) {
          return new Response(JSON.stringify(openB), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        bPolls += 1
        if (bPolls === 1) {
          return new Response(JSON.stringify(openB), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        return new Response(JSON.stringify({ request: null, state: openB.state }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return hang(init)
    }
    return new Response('{}', { status: 404 })
  }
  const sidebar = {
    openTab() {},
    openTabIn(sessionId, kind) {
      opened.push({ session: sessionId, kind })
      if (!adopted.has(sessionId)) return
      if (!tabs.some((tab) => tab.sessionId === sessionId && tab.kind === kind)) {
        tabs.push({ sessionId, kind })
      }
    },
    tabsIn(sessionId) {
      return adopted.has(sessionId) ? tabs.filter((tab) => tab.sessionId === sessionId) : []
    },
    mounted: {
      getSnapshot: () => mountedSession,
      subscribe(listener) {
        mountedListeners.add(listener)
        return () => mountedListeners.delete(listener)
      },
    },
  }
  const workspace = {
    openSession(sessionId) {
      workspaceSwitched.push(sessionId)
      adopted.add(sessionId)
      mountedSession = sessionId
      for (const listener of [...mountedListeners]) listener()
    },
  }
  const notifications = new Set()
  const sessionsList = {
    getSnapshot: () => ({ activeId: mountedSession, byId: { 'sess-A': {}, 'sess-B': {} } }),
    subscribe(listener) {
      notifications.add(listener)
      return () => notifications.delete(listener)
    },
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
    sidebarRight: sidebar,
    get(name) {
      if (name === 'sessions') return { list: sessionsList }
      if (name === 'uiWorkspace') return workspaceReady ? workspace : undefined
      return undefined
    },
  }

  try {
    mod.apply(ctx)
    const pollerEffect = effects.find((effect) => effect.label === 'petit-planet: workshop poller')
    assert.ok(pollerEffect, 'poller effect is registered')
    await flush(30)

    // uiWorkspace is not registered yet: the background request is queued
    // safely without switching or opening a tab in the wrong session.
    assert.ok(fetchCalls.some((call) => call.url.includes('session=sess-B')))
    assert.ok(
      fetchCalls
        .filter((call) => call.url.includes('session=sess-B'))
        .every((call) => call.url.includes('wait=0')),
      'background session polls use wait=0',
    )
    assert.deepEqual(workspaceSwitched, [])
    assert.deepEqual(opened, [])
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B')
    assert.match(events(log.lines, 'workshop.autoopen.open_session')[0], /ok=false/)

    // uiWorkspace becomes available later; the next background request must
    // resolve it dynamically and perform the switch.
    workspaceReady = true
    let waited = 0
    while (workspaceSwitched.length === 0 && waited < 1000) {
      await new Promise((resolve) => setTimeout(resolve, 10))
      waited += 10
    }
    await flush(10)
    assert.deepEqual(workspaceSwitched, ['sess-B'], 'dynamically resolved uiWorkspace switches the session')
    assert.deepEqual(opened, [{ session: 'sess-B', kind: 'planet' }])
    assert.deepEqual(tabs, [{ sessionId: 'sess-B', kind: 'planet' }])
    assert.equal(getWorkshopState().sessionId, 'sess-B')
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-B')
    assert.equal(getWorkshopState().pollState.busy, true)

    pollerEffect.dispose()
    await flush(10)
    const callsAfterDispose = fetchCalls.length
    assert.ok(hangingSignals.length >= 1)
    assert.equal(hangingSignals.every((signal) => signal.aborted), true, 'dispose aborts hanging polls')
    await new Promise((resolve) => setTimeout(resolve, 80))
    assert.equal(fetchCalls.length, callsAfterDispose, 'dispose leaves no polling timers behind')
  } finally {
    globalThis.fetch = originalFetch
    log.restore()
  }
})
