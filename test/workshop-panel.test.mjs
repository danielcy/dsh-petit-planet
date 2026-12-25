// Behaviour checks for the fifth 工坊 tab, its iframe shell and notice bar.
// happy-dom provides the browser surface; Panel and the shared workshop state
// are bundled together so the tests drive the real buttons and listeners.
//
// Run with: node --test test/workshop-panel.test.mjs

import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost/' })
const globals = {
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  Text: window.Text,
  Comment: window.Comment,
  DocumentFragment: window.DocumentFragment,
  Event: window.Event,
  MouseEvent: window.MouseEvent,
  KeyboardEvent: window.KeyboardEvent,
  CustomEvent: window.CustomEvent,
  MessageEvent: window.MessageEvent,
  MutationObserver: window.MutationObserver,
  localStorage: window.localStorage,
  HTMLInputElement: window.HTMLInputElement,
  HTMLTextAreaElement: window.HTMLTextAreaElement,
  HTMLSelectElement: window.HTMLSelectElement,
  HTMLFormElement: window.HTMLFormElement,
  HTMLIFrameElement: window.HTMLIFrameElement,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: (callback) => setTimeout(() => callback(Date.now()), 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
}
for (const [key, value] of Object.entries(globals)) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
}
globalThis.self = window
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const React = await import('react')
const { renderToStaticMarkup } = await import('react-dom/server')
const { createRoot } = await import('react-dom/client')
const { createElement, act } = React

const repoRoot = new URL('..', import.meta.url).pathname
const dir = mkdtempSync(join(repoRoot, 'test', '.tmp-workshop-panel-'))
const outfile = join(dir, 'panel.mjs')
buildSync({
  stdin: {
    contents: [
      "export { Panel } from './src/client/panel.tsx'",
      "export * from './src/client/workshop-state.ts'",
      "export * from './src/client/workshop-api.ts'",
    ].join('\n'),
    resolveDir: repoRoot,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/client', 'react-dom/server', 'react/jsx-runtime'],
  outfile,
  logLevel: 'silent',
})

const {
  Panel,
  resetWorkshopState,
  setWorkshopPollState,
  publishWorkshopRequest,
  getWorkshopState,
  createWorkshopPoller,
} = await import(pathToFileURL(outfile).href)

after(() => {
  rmSync(dir, { recursive: true, force: true })
})

const NOTICE = '谷地助理正在工作，请不要关闭此页面，否则无法继续编辑'
const BUSY = '正在操作…'
const PLUGIN_MISSING = '工坊服务不可用，请重启 DSH 后重试'
const OCCUPIED = '工坊正在另一个会话中使用，关闭另一个会话的工坊后可重试'
const SAME_SESSION_IN_USE = '工坊正在此会话的另一个页面或窗口中打开，请先关闭或刷新那个页面后再重试'
const VERSION_MISMATCH = '请刷新页面或升级工坊插件'
const IDLE = { pageConnected: true, busy: false, occupiedByOther: false }

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const entryOk = (token = 'tok-1', session = 'sess-1') =>
  json({ url: `/petit-workshop/?session=${session}&token=${token}` })

let container = null
let root = null

async function flush(rounds = 3) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function renderPanel(props = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(createElement(Panel, props))
  })
  await flush()
  return container
}

async function unmountPanel() {
  if (root !== null) {
    await act(async () => {
      root.unmount()
    })
    root = null
  }
  if (container !== null) {
    container.remove()
    container = null
  }
}

async function clickTab(label) {
  const tab = [...container.querySelectorAll('.pp-tabs [role="tab"]')].find(
    (node) => node.textContent.trim() === label,
  )
  assert.ok(tab, `tab ${label} exists`)
  await act(async () => {
    tab.click()
  })
  await flush()
}

function workshopPane() {
  return container.querySelector('#pp-pane-workshop')
}

function iframe() {
  return workshopPane()?.querySelector('iframe') ?? null
}

function buttonByText(scope, label) {
  return [...scope.querySelectorAll('button')].find((node) => node.textContent.trim() === label) ?? null
}

// happy-dom does not create a browsing context for an unloaded iframe, so
// contentWindow is null there. Give the iframe element one stable fake window
// object: both the listener and the dispatched event then observe the same
// `source`, which is what a real browser provides.
function ensureFrameSource() {
  const frame = iframe()
  if (frame === null) return null
  if (frame.contentWindow === null || frame.contentWindow === undefined) {
    Object.defineProperty(frame, 'contentWindow', {
      value: { frame: true },
      configurable: true,
    })
  }
  return frame.contentWindow
}

function dispatchFromFrame(type, data, options = {}) {
  const origin = 'origin' in options ? options.origin : window.location.origin
  const source = 'source' in options ? options.source : ensureFrameSource()
  const event = new window.Event('message')
  Object.defineProperty(event, 'data', { value: { type, ...data } })
  Object.defineProperty(event, 'origin', { value: origin })
  Object.defineProperty(event, 'source', { value: source })
  window.dispatchEvent(event)
}

function installFetch(entryHandler) {
  const calls = { entry: [], other: [] }
  let handler = entryHandler ?? (() => entryOk())
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const text = String(url)
    if (text.startsWith('/petit-workshop/api/client/entry')) {
      calls.entry.push({ url: text, init })
      return handler(calls.entry.length, text, init)
    }
    calls.other.push(text)
    return json({ ok: false, error: { kind: 'server', message: 'stub' } }, 503)
  }
  return {
    calls,
    setEntryHandler(next) {
      handler = next
    },
    restore() {
      globalThis.fetch = original
    },
  }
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
    fireNext() {
      const first = pending.entries().next()
      if (first.done) return false
      const [id, entry] = first.value
      pending.delete(id)
      entry.callback()
      return true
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

// ---------------------------------------------------------------------------
// SSR structure
// ---------------------------------------------------------------------------

test('SSR renders five tabs with 工坊 last, default archive, and five mounted panes', () => {
  resetWorkshopState()
  const html = renderToStaticMarkup(createElement(Panel, {}))

  const tabsStart = html.indexOf('class="pp-tabs"')
  assert.ok(tabsStart > -1, 'SSR keeps the top-level .pp-tabs tablist')
  const tabsEnd = html.indexOf('</div>', tabsStart)
  assert.ok(tabsEnd > tabsStart, 'could not find the end of .pp-tabs')
  const topTabs = html.slice(tabsStart, tabsEnd)
  assert.equal((topTabs.match(/role="tab"/g) ?? []).length, 5)
  const labels = [...topTabs.matchAll(/role="tab"[^>]*>([^<]+)<\/button>/g)].map((match) => match[1].trim())
  assert.deepEqual(labels, ['档案', '图鉴', '攻略', '市集', '工坊'])
  assert.match(topTabs, /role="tab"[^>]*aria-selected="true"[^>]*>档案/)
  assert.match(topTabs, /role="tab"[^>]*aria-selected="false"[^>]*>工坊/)
  assert.equal((topTabs.match(/aria-selected="true"/g) ?? []).length, 1)
  assert.match(topTabs, /role="tab"[^>]*aria-controls="pp-pane-workshop"[^>]*aria-selected="false"[^>]*>工坊/)

  assert.equal((html.match(/class="pp-pane"/g) ?? []).length, 5)
  assert.equal((html.match(/class="pp-pane" hidden=""/g) ?? []).length, 4)
  assert.match(html, /id="pp-pane-workshop"/)
  assert.doesNotMatch(html, /<iframe/)
  assert.ok(!html.includes('谷地助理正在工作'), 'notice bar only mounts with the lazy workshop pane')
})

// ---------------------------------------------------------------------------
// Lazy pane, iframe shell, keep-alive, reopen
// ---------------------------------------------------------------------------

test('workshop pane is lazy, keeps the iframe mounted when hidden, and reloads on reopen', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  try {
    await renderPanel({ sessionId: 'sess-1' })
    assert.equal(iframe(), null, 'no iframe before first visit')
    assert.equal(fetchStub.calls.entry.length, 0)

    await clickTab('工坊')
    assert.equal(fetchStub.calls.entry.length, 1)
    assert.match(fetchStub.calls.entry[0].url, /\/petit-workshop\/api\/client\/entry\?session=sess-1$/)
    assert.equal(fetchStub.calls.entry[0].init.credentials, 'same-origin')

    const frame = iframe()
    assert.ok(frame, 'iframe mounts after entry succeeds')
    assert.equal(frame.getAttribute('title'), '谷地工坊')
    assert.equal(frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-forms allow-downloads')
    assert.equal(frame.getAttribute('referrerpolicy'), 'same-origin')
    assert.equal(frame.getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')

    const pane = workshopPane()
    assert.ok(pane.textContent.includes(NOTICE))
    const notice = pane.querySelector('[role="status"]')
    assert.ok(notice, 'notice bar is a live region')
    assert.equal(notice.getAttribute('aria-live'), 'polite')
    assert.equal(pane.getAttribute('role'), 'tabpanel')
    assert.equal(pane.getAttribute('aria-labelledby'), 'pp-tab-workshop')

    await clickTab('档案')
    assert.equal(iframe(), frame, 'switching away keeps the same iframe mounted')
    assert.equal(workshopPane().hidden, true)
    await clickTab('市集')
    assert.equal(iframe(), frame)
    assert.equal(workshopPane().hidden, true)

    await unmountPanel()
    assert.equal(document.querySelector('iframe'), null, 'closing the panel unmounts the iframe')

    resetWorkshopState()
    await renderPanel({ sessionId: 'sess-1' })
    assert.equal(iframe(), null)
    await clickTab('工坊')
    assert.equal(fetchStub.calls.entry.length, 2, 'reopening fetches a fresh entry')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-2')

    const kinds = events(log.lines, 'workshop.state').map((line) => /kind=(\w+)/.exec(line)?.[1])
    assert.ok(kinds.includes('loading'), 'loading state is logged')
    assert.ok(kinds.includes('ready'), 'ready state is logged')
    const mount = events(log.lines, 'workshop.iframe.mount')
    assert.equal(mount.length, 2, 'each pane mount logs its iframe mount')
    assert.match(mount[0], /sessionId=sess-1 lazy=true/)
    assert.equal(events(log.lines, 'workshop.tab.select').filter((line) => /source=click/.test(line)).length >= 2, true)
    const entryLogs = events(log.lines, 'workshop.entry.requested')
    assert.equal(entryLogs.length, 2)
    assert.match(entryLogs[0], /sessionId=sess-1 status=200/)
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('tab selection is keyboard operable (Enter/Space) and logs source=keyboard', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch()
  try {
    await renderPanel({ sessionId: 'sess-1' })
    const tabs = [...container.querySelectorAll('.pp-tabs [role="tab"]')]
    const workshopTab = tabs[4]
    await act(async () => {
      workshopTab.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await flush()
    assert.equal(getWorkshopState().tab, 'workshop')
    assert.equal(workshopTab.getAttribute('aria-selected'), 'true')
    assert.ok(events(log.lines, 'workshop.tab.select').some((line) => /tab=workshop source=keyboard/.test(line)))

    const archiveTab = tabs[0]
    await act(async () => {
      archiveTab.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    })
    await flush()
    assert.equal(getWorkshopState().tab, 'archive')
    assert.ok(events(log.lines, 'workshop.tab.select').some((line) => /tab=archive source=keyboard/.test(line)))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

// ---------------------------------------------------------------------------
// Pane states
// ---------------------------------------------------------------------------

test('plugin missing (404) shows the exact message and retry recovers', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch(() => json({ error: 'missing' }, 404))
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    const pane = workshopPane()
    assert.ok(pane.textContent.includes(PLUGIN_MISSING))
    assert.equal(iframe(), null)

    const retry = buttonByText(pane, '重试')
    assert.ok(retry, 'plugin missing offers retry')
    fetchStub.setEntryHandler(() => entryOk('tok-retry'))
    await act(async () => {
      retry.click()
    })
    await flush()
    assert.ok(iframe(), 'retry loads the iframe')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-retry')

    const entryLogs = events(log.lines, 'workshop.entry.requested')
    assert.match(entryLogs[0], /status=404/)
    assert.match(entryLogs[1], /status=200/)
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=plugin_missing/.test(line)))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('entry network failure shows retry and logs error without leaking tokens', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch(() => {
    throw new TypeError('network down')
  })
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    const pane = workshopPane()
    assert.equal(iframe(), null)
    assert.ok(buttonByText(pane, '重试'))
    assert.ok(!pane.textContent.includes(PLUGIN_MISSING))

    const entryLog = events(log.lines, 'workshop.entry.requested')[0]
    assert.match(entryLog, /sessionId=sess-1 status=null/)
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=error/.test(line)))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('occupied by another session shows the exact message with retry and recovers', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    assert.ok(iframe())

    await act(async () => {
      setWorkshopPollState({ pageConnected: true, busy: false, occupiedByOther: true })
    })
    await flush()
    let pane = workshopPane()
    assert.ok(pane.textContent.includes(OCCUPIED))
    assert.equal(iframe(), null)
    assert.ok(buttonByText(pane, '重试'))
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=occupied/.test(line)))

    await act(async () => {
      setWorkshopPollState({ ...IDLE })
    })
    await flush()
    pane = workshopPane()
    assert.ok(iframe(), 'clearing occupied fetches a fresh entry and shows the iframe')
    assert.equal(fetchStub.calls.entry.length, 2)
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('version mismatch message shows the exact message', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch()
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    assert.ok(iframe())
    await act(async () => {
      dispatchFromFrame('petit-workshop:version-mismatch', {})
    })
    await flush()
    const pane = workshopPane()
    assert.ok(pane.textContent.includes(VERSION_MISMATCH))
    assert.equal(iframe(), null)
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=version_mismatch/.test(line)))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('focus request without URL keeps the ready iframe and does not fetch a new entry', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    const frame = iframe()
    assert.ok(frame)
    assert.equal(fetchStub.calls.entry.length, 1)
    assert.equal(frame.getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')
    const mountsBefore = events(log.lines, 'workshop.iframe.mount').length

    await act(async () => {
      publishWorkshopRequest({ type: 'focus', sessionId: 'sess-1' })
    })
    await flush()

    assert.equal(getWorkshopState().tab, 'workshop')
    assert.equal(iframe(), frame, 'focus keeps the same iframe mounted')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')
    assert.equal(fetchStub.calls.entry.length, 1, 'focus does not fetch a new entry/token')
    assert.equal(events(log.lines, 'workshop.iframe.mount').length, mountsBefore, 'focus does not re-key the iframe')
    const received = events(log.lines, 'workshop.autoopen.received')
    assert.ok(received.some((line) => /sessionId=sess-1 requestType=focus panelMounted=true/.test(line)))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('focus without a live frame shows the same-session occupied state and recovers without stealing the lease', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  try {
    // 另一个窗口/页面仍持有该会话的租约，本页只剩一条不带 URL 的 focus。
    await act(async () => {
      setWorkshopPollState({ ...IDLE })
    })
    publishWorkshopRequest({ type: 'focus', sessionId: 'sess-1' })
    await renderPanel({ sessionId: 'sess-1' })
    await flush()

    let pane = workshopPane()
    assert.ok(pane, 'pending focus selects the workshop pane')
    assert.ok(pane.textContent.includes(SAME_SESSION_IN_USE))
    assert.equal(iframe(), null)
    assert.equal(fetchStub.calls.entry.length, 0, 'focus must not issue a new entry token')
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=in_use/.test(line)))

    // 另一个页面仍在时，重试也不能去抢租约。
    const retry = buttonByText(pane, '重试')
    assert.ok(retry)
    await act(async () => {
      retry.click()
    })
    await flush()
    assert.equal(fetchStub.calls.entry.length, 0)
    assert.ok(workshopPane().textContent.includes(SAME_SESSION_IN_USE))

    // 另一个页面关闭后 host 释放租约，轮询的 pageConnected 变 false，本页恢复取 entry。
    await act(async () => {
      setWorkshopPollState({ pageConnected: false, busy: false, occupiedByOther: false })
    })
    await flush()
    assert.equal(fetchStub.calls.entry.length, 1)
    assert.ok(iframe())
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')
    pane = workshopPane()
    assert.ok(!pane.textContent.includes(SAME_SESSION_IN_USE))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('poll transient error keeps the ready iframe mounted, shows a retryable banner, and recovery keeps src', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  const fakeTimers = createFakeTimers()
  let resolveFirst
  let pollCalls = 0
  const poller = createWorkshopPoller({
    getSessionId: () => 'sess-1',
    poll: () => {
      pollCalls += 1
      if (pollCalls === 1) {
        return new Promise((resolve) => {
          resolveFirst = resolve
        })
      }
      return Promise.resolve({ ok: true, request: null, state: { ...IDLE } })
    },
    timers: fakeTimers.timers,
    retryMs: 1000,
    waitMs: 0,
    publish: publishWorkshopRequest,
  })
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    const frame = iframe()
    assert.ok(frame)
    assert.equal(fetchStub.calls.entry.length, 1)

    poller.start()
    await flush()
    assert.equal(pollCalls, 1)
    await act(async () => {
      resolveFirst({ ok: false, kind: 'error', status: null, reason: 'network' })
    })
    await flush()

    assert.equal(getWorkshopState().pollError, true)
    assert.equal(iframe(), frame, 'transient poll failure keeps the same iframe mounted')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')
    let pane = workshopPane()
    assert.ok(pane.textContent.includes('工坊连接暂时中断'))
    assert.ok(buttonByText(pane, '重试'))
    assert.ok(events(log.lines, 'workshop.poll.error').some((line) => /sessionId=sess-1/.test(line)))
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=error/.test(line)))
    assert.equal(fakeTimers.delays.at(-1), 1000)

    await act(async () => {
      fakeTimers.fireNext()
    })
    await flush()
    assert.equal(pollCalls, 2)
    assert.equal(getWorkshopState().pollError, false)
    assert.equal(iframe(), frame, 'recovery does not remount the iframe')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')
    assert.equal(fetchStub.calls.entry.length, 1, 'recovery does not fetch another token')
    pane = workshopPane()
    assert.ok(!pane.textContent.includes('工坊连接暂时中断'))
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=ready/.test(line)))
  } finally {
    poller.stop()
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('poll 404 marks plugin missing, unmounts the iframe, and recovery fetches a fresh entry', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  const fakeTimers = createFakeTimers()
  let resolveFirst
  let resolveSecond
  let pollCalls = 0
  const poller = createWorkshopPoller({
    getSessionId: () => 'sess-1',
    poll: () => {
      pollCalls += 1
      if (pollCalls === 1) {
        return new Promise((resolve) => {
          resolveFirst = resolve
        })
      }
      if (pollCalls === 2) {
        return new Promise((resolve) => {
          resolveSecond = resolve
        })
      }
      return Promise.resolve({ ok: true, request: null, state: { ...IDLE } })
    },
    timers: fakeTimers.timers,
    retryMs: 1000,
    waitMs: 0,
    publish: publishWorkshopRequest,
  })
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    assert.ok(iframe())
    assert.equal(fetchStub.calls.entry.length, 1)

    poller.start()
    await flush()
    await act(async () => {
      resolveFirst({ ok: false, kind: 'plugin_missing', status: 404, reason: 'plugin_missing' })
    })
    await flush()

    assert.equal(getWorkshopState().pollMissing, true)
    assert.equal(iframe(), null)
    let pane = workshopPane()
    assert.ok(pane.textContent.includes(PLUGIN_MISSING))
    assert.ok(buttonByText(pane, '重试'))
    const errors = events(log.lines, 'workshop.poll.error')
    assert.match(errors[0], /sessionId=sess-1 status=404 reason=plugin_missing/)

    await act(async () => {
      fakeTimers.fireNext()
    })
    await flush()
    assert.equal(pollCalls, 2)
    await act(async () => {
      resolveSecond({ ok: true, request: null, state: { ...IDLE } })
    })
    await flush()

    assert.equal(getWorkshopState().pollMissing, false)
    assert.equal(fetchStub.calls.entry.length, 2, 'recovery refetches the entry')
    assert.ok(iframe())
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-2')
    pane = workshopPane()
    assert.ok(!pane.textContent.includes(PLUGIN_MISSING))
  } finally {
    poller.stop()
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('iframe load error shows a retryable error and retry reloads the page', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    const frame = iframe()
    assert.ok(frame)
    await act(async () => {
      frame.dispatchEvent(new window.Event('error', { bubbles: true }))
    })
    await flush()

    const pane = workshopPane()
    assert.ok(pane.textContent.includes('工坊页面加载失败'))
    assert.equal(iframe(), null, 'a page load error unmounts the broken iframe')
    const retry = buttonByText(pane, '重试')
    assert.ok(retry)
    assert.ok(events(log.lines, 'workshop.state').some((line) => /kind=error/.test(line)))

    fetchStub.setEntryHandler(() => entryOk('tok-retry'))
    await act(async () => {
      retry.click()
    })
    await flush()
    assert.ok(iframe(), 'retry loads a fresh iframe')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-retry')
    assert.equal(fetchStub.calls.entry.length, 2)
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

// ---------------------------------------------------------------------------
// Notice bar
// ---------------------------------------------------------------------------

test('busy state shows 正在操作… and restores; notice logs busy transitions', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch()
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    const pane = workshopPane()
    const notice = pane.querySelector('[role="status"]')
    assert.ok(notice.textContent.includes(NOTICE))
    assert.ok(!notice.textContent.includes(BUSY))

    await act(async () => {
      setWorkshopPollState({ ...IDLE, busy: true })
    })
    await flush()
    assert.ok(pane.querySelector('[role="status"]').textContent.includes(BUSY))
    assert.ok(pane.querySelector('[role="status"]').textContent.includes(NOTICE))

    await act(async () => {
      setWorkshopPollState({ ...IDLE, busy: false })
    })
    await flush()
    assert.ok(!pane.querySelector('[role="status"]').textContent.includes(BUSY))
    assert.ok(pane.querySelector('[role="status"]').textContent.includes(NOTICE))

    const lines = events(log.lines, 'workshop.notice.state')
    assert.equal(lines.length, 2)
    assert.match(lines[0], /busy=true textKey=busy/)
    assert.match(lines[1], /busy=false textKey=idle/)
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

// ---------------------------------------------------------------------------
// postMessage re-entry
// ---------------------------------------------------------------------------

test('need-entry from the iframe fetches a fresh entry; wrong origin/source are ignored', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch((count) => entryOk(`tok-${count}`))
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-1')

    await act(async () => {
      dispatchFromFrame('petit-workshop:need-entry', { sessionId: 'sess-1' }, { origin: 'http://evil.example' })
    })
    await flush()
    assert.equal(fetchStub.calls.entry.length, 1, 'wrong origin ignored')

    await act(async () => {
      dispatchFromFrame('petit-workshop:need-entry', { sessionId: 'sess-1' }, { source: window })
    })
    await flush()
    assert.equal(fetchStub.calls.entry.length, 1, 'wrong source ignored')

    await act(async () => {
      dispatchFromFrame('petit-workshop:need-entry', { sessionId: 'sess-1' })
    })
    await flush()
    assert.equal(fetchStub.calls.entry.length, 2)
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-1&token=tok-2')
    const needLogs = events(log.lines, 'workshop.iframe.need_entry')
    assert.equal(needLogs.length, 1)
    assert.match(needLogs[0], /sessionId=sess-1/)
    const entryLogs = events(log.lines, 'workshop.entry.requested')
    assert.match(entryLogs[1], /status=200/)
    const mountLogs = events(log.lines, 'workshop.iframe.mount')
    assert.equal(mountLogs.length, 2, 'a fresh token logs a new iframe mount')
    assert.match(mountLogs[1], /sessionId=sess-1 lazy=true/)
    const readyLogs = events(log.lines, 'workshop.state').filter((line) => /kind=ready/.test(line))
    assert.ok(readyLogs.length >= 2, 'a fresh token logs the ready state again')
    assert.ok(!log.lines.some((line) => line.includes('tok-')), 'tokens never appear in logs')
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

// ---------------------------------------------------------------------------
// Auto-open pending request and default-off logging
// ---------------------------------------------------------------------------

test('a pending auto-open request is consumed on panel mount and uses the supplied URL', async () => {
  resetWorkshopState()
  const log = captureLog()
  const fetchStub = installFetch()
  try {
    publishWorkshopRequest({
      type: 'open',
      sessionId: 'sess-pending',
      url: '/petit-workshop/?session=sess-pending&token=tok-pending',
      token: 'tok-pending',
    })
    assert.equal(getWorkshopState().pendingRequest?.sessionId, 'sess-pending')

    await renderPanel()
    await flush()
    assert.equal(getWorkshopState().tab, 'workshop')
    assert.equal(fetchStub.calls.entry.length, 0, 'supplied URL avoids an extra entry fetch')
    assert.equal(iframe().getAttribute('src'), '/petit-workshop/?session=sess-pending&token=tok-pending')
    assert.ok(events(log.lines, 'workshop.autoopen.pending_consumed').some((line) => /sessionId=sess-pending/.test(line)))
    assert.ok(events(log.lines, 'workshop.tab.select').some((line) => /tab=workshop source=auto/.test(line)))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    log.restore()
  }
})

test('workshop logs stay silent by default', async () => {
  resetWorkshopState()
  delete globalThis.__PETIT_PLANET_LOG__
  window.localStorage.clear()
  const lines = []
  const originalInfo = console.info
  const originalWarn = console.warn
  console.info = (...args) => lines.push(args.map(String).join(' '))
  console.warn = (...args) => lines.push(args.map(String).join(' '))
  const fetchStub = installFetch()
  try {
    await renderPanel({ sessionId: 'sess-1' })
    await clickTab('工坊')
    await clickTab('档案')
    assert.ok(iframe())
    assert.ok(!lines.some((line) => line.includes('[petit-planet] event=workshop')))
  } finally {
    await unmountPanel()
    fetchStub.restore()
    console.info = originalInfo
    console.warn = originalWarn
  }
})
