// Runtime interaction checks for the 星海旅行 guide in the real panel.
// happy-dom provides the browser surface; the panel is bundled with esbuild so
// these tests click the actual buttons instead of inspecting private names.
//
// Run with: node --test test/starsea-interaction.test.mjs

import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test, { after } from 'node:test'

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
const { createRoot } = await import('react-dom/client')
const { createElement, act } = React

const dir = mkdtempSync(join(process.cwd(), 'test', '.tmp-starsea-interaction-'))
const outfile = join(dir, 'panel.mjs')
buildSync({
  entryPoints: ['src/client/panel.tsx'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  outfile,
  logLevel: 'silent',
})
const { Panel } = await import(pathToFileURL(outfile).href)

const starseaSnapshot = JSON.parse(readFileSync(new URL('../data/starsea.json', import.meta.url), 'utf8'))
const flowersSnapshot = { version: 1, generatedAt: '', sourceNote: '', sources: [], families: [], colors: [] }
const moneySnapshot = { version: 1, generatedAt: '', sourceNote: '', sources: [], order: [], budget: {} }

after(() => {
  rmSync(dir, { recursive: true, force: true })
})

const response = (body, etag) =>
  new Response(JSON.stringify(body), { status: 200, headers: etag ? { etag } : {} })

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function flushTicks(times = 4) {
  for (let i = 0; i < times; i += 1) await flush()
}

async function click(element) {
  assert.ok(element, 'click target exists')
  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  await flushTicks(3)
}

async function waitFor(container, selector) {
  for (let i = 0; i < 20; i += 1) {
    const element = container.querySelector(selector)
    if (element) return element
    await flush()
  }
  throw new Error(`waiting for ${selector} timed out`)
}

function tab(container, label) {
  return [...container.querySelectorAll('[role="tab"]')].find((element) => element.textContent.trim() === label)
}

let capturedLogs = []
const originalConsole = { info: console.info, warn: console.warn, error: console.error }

function enableLogs() {
  capturedLogs = []
  globalThis.__PETIT_PLANET_LOG__ = true
  for (const level of ['info', 'warn', 'error']) {
    console[level] = (...args) => capturedLogs.push(args.join(' '))
  }
}

function restoreLogs() {
  globalThis.__PETIT_PLANET_LOG__ = false
  console.info = originalConsole.info
  console.warn = originalConsole.warn
  console.error = originalConsole.error
}

const starseaLogs = () => capturedLogs.filter((line) => line.includes('event=starsea.'))
const starseaRequests = (calls) => calls.filter((call) => call.path === '/petit-planet/api/starsea')

function baseFetch(calls, starseaHandler) {
  return async (url, init = {}) => {
    const path = new URL(String(url), 'http://localhost').pathname
    calls.push({ path, init, headers: init.headers ?? {} })
    if (path === '/petit-planet/api/state') return response({ ok: true, bound: false })
    if (path === '/petit-planet/api/flowers') return response({ ok: true, flowers: flowersSnapshot }, '"f1"')
    if (path === '/petit-planet/api/money') return response({ ok: true, money: moneySnapshot }, '"m1"')
    if (path === '/petit-planet/api/starsea') return starseaHandler(calls)
    throw new Error(`unexpected request in interaction test: ${path}`)
  }
}

async function mountPanel() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(Panel))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  await flushTicks(4)
  return { container, root }
}

async function openStarseaFromHome(container) {
  await click(tab(container, '攻略'))
  const card = await waitFor(container, '[data-guide-module="starsea"]')
  await click(card)
}

test('点开星海旅行卡才请求；返回、选择与滚动在切 tab 后保留', async () => {
  enableLogs()
  const calls = []
  globalThis.fetch = baseFetch(calls, () => response({ ok: true, starsea: starseaSnapshot }, '"s1"'))
  let mounted
  try {
    mounted = await mountPanel()
    const { container, root } = mounted
    await click(tab(container, '攻略'))
    const card = await waitFor(container, '[data-guide-module="starsea"]')
    assert.equal(starseaRequests(calls).length, 0, 'opening the guide tab must not prefetch starsea')

    await click(card)
    const rootElement = await waitFor(container, '[data-starsea-root="true"]')
    assert.equal(starseaRequests(calls).length, 1)
    assert.ok(rootElement)

    await click(container.querySelector('[data-starsea-zone="h84"]'))
    await click(container.querySelector('[data-starsea-state="rich"]'))
    assert.equal(container.querySelector('[data-starsea-zone="h84"]').getAttribute('aria-pressed'), 'true')
    assert.equal(container.querySelector('[data-starsea-state="rich"]').getAttribute('aria-pressed'), 'true')

    const scroll = container.querySelector('.pp-starsea-scroll')
    assert.ok(scroll)
    scroll.scrollTop = 320

    await click(tab(container, '档案'))
    assert.equal(scroll.isConnected, true, 'the hidden starsea page must stay mounted')
    assert.equal(scroll.scrollTop, 320)

    await click(tab(container, '攻略'))
    assert.equal(container.querySelector('.pp-starsea-scroll'), scroll)
    assert.equal(scroll.scrollTop, 320)
    assert.equal(container.querySelector('[data-starsea-zone="h84"]').getAttribute('aria-pressed'), 'true')
    assert.equal(container.querySelector('[data-starsea-state="rich"]').getAttribute('aria-pressed'), 'true')
    assert.equal(starseaRequests(calls).length, 1)

    await click(container.querySelector('[data-starsea-back="true"]'))
    assert.ok(container.querySelector('[data-guide-module="starsea"]'))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.back')))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.select kind=zone from=t31 to=h84')))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.select kind=state from=normal to=rich')))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.open cached=false')))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.load.start force=false')))

    // 回到首页再进来：快照已在内存里，不再请求，但上次的岛与状态还在。
    await click(container.querySelector('[data-guide-module="starsea"]'))
    await waitFor(container, '[data-starsea-root="true"]')
    assert.equal(starseaRequests(calls).length, 1)
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.open cached=true')))
    assert.equal(container.querySelector('[data-starsea-zone="h84"]').getAttribute('aria-pressed'), 'true')
    assert.equal(container.querySelector('[data-starsea-state="rich"]').getAttribute('aria-pressed'), 'true')

  } finally {
    restoreLogs()
    if (mounted) {
      await act(async () => {
        mounted.root.unmount()
      })
    }
    document.body.innerHTML = ''
  }
})

test('星海旅行加载失败后显示重试；重试绕过缓存并恢复内容', async () => {
  enableLogs()
  const calls = []
  let attempts = 0
  globalThis.fetch = baseFetch(calls, () => {
    attempts += 1
    if (attempts === 1) {
      return response({ ok: false, error: { kind: 'server', message: '星海旅行暂时不可用' } })
    }
    return response({ ok: true, starsea: starseaSnapshot }, '"s2"')
  })
  let mounted
  try {
    mounted = await mountPanel()
    const { container, root } = mounted
    await openStarseaFromHome(container)
    const error = await waitFor(container, '[data-starsea-error="true"]')
    assert.match(error.textContent, /星海旅行数据取不回来/)
    assert.match(error.textContent, /星海旅行暂时不可用/)
    assert.ok(container.querySelector('[data-starsea-retry="true"]'))
    assert.equal(starseaRequests(calls).length, 1)

    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.load.start force=false')))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.load.failed message=星海旅行暂时不可用 force=false')))

    await click(container.querySelector('[data-starsea-retry="true"]'))
    await waitFor(container, '[data-starsea-root="true"]')
    assert.equal(container.querySelector('[data-starsea-error="true"]'), null)
    assert.equal(starseaRequests(calls).length, 2)
    const retry = starseaRequests(calls)[1]
    assert.equal(retry.init.cache, 'no-store')
    assert.equal(retry.headers['if-none-match'], undefined)
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.load.start force=true')))
    assert.ok(starseaLogs().some((line) => line.includes('event=starsea.load.done version=1')))

  } finally {
    restoreLogs()
    if (mounted) {
      await act(async () => {
        mounted.root.unmount()
      })
    }
    document.body.innerHTML = ''
  }
})

test('忙碌与错误壳层点返回都会回到攻略首页并记录 starsea.back', async () => {
  enableLogs()
  const calls = []
  const pending = []
  globalThis.fetch = baseFetch(calls, () => new Promise((resolve) => pending.push(resolve)))
  let mounted
  try {
    mounted = await mountPanel()
    const { container, root } = mounted

    await openStarseaFromHome(container)
    await waitFor(container, '[data-starsea-busy="true"]')
    assert.equal(pending.length, 1)
    await click(container.querySelector('[data-starsea-back="true"]'))
    assert.ok(container.querySelector('[data-guide-module="starsea"]'))
    assert.equal(starseaLogs().filter((line) => line.includes('event=starsea.back')).length, 1)

    await act(async () => {
      pending.shift()(response({ ok: false, error: { kind: 'server', message: '星海旅行暂时不可用' } }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await flushTicks(3)

    await click(container.querySelector('[data-guide-module="starsea"]'))
    await waitFor(container, '[data-starsea-busy="true"]')
    assert.equal(pending.length, 1)
    await act(async () => {
      pending.shift()(response({ ok: false, error: { kind: 'server', message: '星海旅行暂时不可用' } }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await flushTicks(3)
    const error = await waitFor(container, '[data-starsea-error="true"]')
    assert.ok(error)

    await click(container.querySelector('[data-starsea-back="true"]'))
    assert.ok(container.querySelector('[data-guide-module="starsea"]'))
    assert.equal(starseaLogs().filter((line) => line.includes('event=starsea.back')).length, 2)

  } finally {
    restoreLogs()
    if (mounted) {
      await act(async () => {
        mounted.root.unmount()
      })
    }
    document.body.innerHTML = ''
  }
})
