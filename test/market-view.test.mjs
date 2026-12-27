// Behaviour checks for the 市集 container (MarketView): inner nav, hidden panes,
// old OnlineView seam and forwarding. Bundled with esbuild, rendered SSR and
// with happy-dom for event-level tests. No network.
//
// Run with: node --test test/market-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import { Window } from 'happy-dom'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.market-view-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: {
    MarketView: join(repoRoot, 'src/client/views/MarketView.tsx'),
    'online-format': join(repoRoot, 'src/client/views/online-format.ts'),
  },
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
})

const mv = await import(pathToFileURL(join(tmpDir, 'MarketView.mjs')).href)
const ofmt = await import(pathToFileURL(join(tmpDir, 'online-format.mjs')).href)
const { MarketView, initialMarketViewState, MARKET_VIEW_TABS } = mv

const META = {
  fetchedAt: '2026-12-25T09:00:00.000Z',
  stale: false,
  warnings: [],
}
const COUNTDOWN = {
  remainSeconds: 3600,
  refreshStart: '2026-12-25T08:00:00.000Z',
  refreshEnd: '2026-12-25T10:00:00.000Z',
  serverTime: '2026-12-25T09:00:00.000Z',
}
const HOME = {
  player: { uid: 'uid-1', nickname: '星友甲', avatar: 'https://example.invalid/a.png' },
  crops: [],
  seeds: [],
  goods: [],
  countdowns: { crop: COUNTDOWN, seed: COUNTDOWN, goods: COUNTDOWN, weekly: COUNTDOWN },
  visitCode: { available: false, code: null, remainSeconds: 0 },
  timezone: 'Asia/Shanghai',
  flags: { cropPriceFromMuip: false, cropPriceFromMarketPool: false },
  lastSaveTime: '2026-12-25T09:00:00.000Z',
  meta: META,
}
const LIST = (type) => ({
  type,
  entries: [],
  pageSize: 10,
  curBatchId: 'batch-1',
  prevBatchId: null,
  curRefreshEndTime: '2026-12-25T10:00:00.000Z',
  meta: META,
})
const OPTIONS = (type) => ({
  type,
  items: [],
  offset: 0,
  hasMore: false,
  meta: META,
})

function fakeMarketApi(overrides = {}) {
  const calls = []
  const call = (name) => async (input) => {
    calls.push([name, input])
    if (overrides[name]) return overrides[name](input)
    const data =
      name === 'home'
        ? HOME
        : name === 'list'
          ? LIST(input?.type ?? 'Crop')
          : name === 'options'
            ? OPTIONS(input?.type ?? 'Crop')
            : null
    return { ok: true, data, fromCache: false }
  }
  const api = {
    home: call('home'),
    list: call('list'),
    options: call('options'),
    previewPublish: call('previewPublish'),
    publish: call('publish'),
    invalidate: () => calls.push(['invalidate']),
  }
  return { api, calls }
}

function render(props = {}) {
  return renderToStaticMarkup(React.createElement(MarketView, { active: false, ...props }))
}

function parse(html) {
  const window = new Window({ url: 'http://localhost/' })
  window.document.body.innerHTML = html
  return window.document
}

function navTabs(doc) {
  return [...doc.querySelectorAll('[data-market-nav="true"] [role="tab"]')]
}

async function captureLogs(fn) {
  const lines = []
  const prevFlag = globalThis.__PETIT_PLANET_LOG__
  const orig = { info: console.info, warn: console.warn, error: console.error }
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (line) => lines.push(String(line))
  console.warn = (line) => lines.push(String(line))
  console.error = (line) => lines.push(String(line))
  try {
    await fn(lines)
  } finally {
    console.info = orig.info
    console.warn = orig.warn
    console.error = orig.error
    if (prevFlag === undefined) delete globalThis.__PETIT_PLANET_LOG__
    else globalThis.__PETIT_PLANET_LOG__ = prevFlag
  }
  return lines
}

function logLines(lines, event) {
  return lines.filter((line) => line.includes(`event=${event}`))
}

async function setupDom() {
  const window = new Window({ url: 'http://localhost/' })
  const saved = new Map()
  const setGlobal = (key, value) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  const globals = {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    MouseEvent: window.MouseEvent,
    localStorage: window.localStorage,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (callback) => setTimeout(() => callback(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  }
  for (const [key, value] of Object.entries(globals)) setGlobal(key, value)
  setGlobal('navigator', window.navigator)
  const intervals = []
  setGlobal('setInterval', (fn, ms) => {
    const id = intervals.length + 1
    intervals.push({ id, fn, ms, cleared: false })
    return id
  })
  setGlobal('clearInterval', (id) => {
    const entry = intervals.find((item) => item.id === id)
    if (entry) entry.cleared = true
  })
  setGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const { act } = React
  const { createRoot } = await import('react-dom/client')
  const mounted = []
  const run = async (fn) => {
    await act(async () => {
      await fn()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  const mount = async (props) => {
    const container = window.document.createElement('div')
    window.document.body.appendChild(container)
    const root = createRoot(container)
    mounted.push({ root, container })
    await run(() => {
      root.render(React.createElement(MarketView, props))
    })
    return { root, container }
  }
  const click = async (container, selector) => {
    const element = container.querySelector(selector)
    assert.ok(element, `缺少可点击元素：${selector}`)
    await run(() => {
      element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }))
    })
  }
  const unmountAll = async () => {
    for (const { root, container } of mounted) {
      await run(() => {
        root.unmount()
      })
      container.remove()
    }
  }
  const restore = () => {
    for (const [key, descriptor] of saved) {
      if (descriptor === undefined) delete globalThis[key]
      else Object.defineProperty(globalThis, key, descriptor)
    }
  }
  return { window, run, mount, click, unmountAll, restore, intervals }
}

test('SSR 默认：市集内导航顺序/默认好星友市集/两个内层视图都挂载/旧导航隐藏/窄样式', () => {
  const html = render()
  const doc = parse(html)
  const tabs = navTabs(doc)
  assert.deepEqual(
    tabs.map((tab) => tab.textContent.trim()),
    ['好星友市集', '星海菜市', '格连商店', '寄售', '星蓝图', '心愿蹲货'],
  )
  assert.deepEqual(
    tabs.map((tab) => tab.getAttribute('aria-selected')),
    ['true', 'false', 'false', 'false', 'false', 'false'],
  )
  const nav = doc.querySelector('[data-market-nav="true"]')
  assert.ok(nav)
  assert.equal(nav.getAttribute('role'), 'tablist')
  assert.ok(!nav.textContent.includes('联机'))

  const good = doc.querySelector('[data-market-panel="haoxingyou"]')
  const online = doc.querySelector('[data-market-panel="online"]')
  assert.ok(good)
  assert.ok(online)
  assert.equal(good.hasAttribute('hidden'), false)
  assert.equal(online.hasAttribute('hidden'), true)
  assert.ok(good.querySelector('[data-haoxingyou-root="true"]'))
  assert.ok(online.querySelector('[data-online-root="true"]'))
  assert.equal(doc.querySelector('[data-online-nav="true"]'), null)

  assert.ok(html.includes('.pp-mkt-root'))
  assert.ok(html.includes('flex-wrap:wrap'))
  assert.ok(html.includes('min-width:0'))
  assert.ok(html.includes('@media'))
  assert.match(
    html,
    /\.pp-mkt-root\{[^}]*flex:1 1 auto[^}]*min-height:0[^}]*overflow-y:auto[^}]*padding:4px 14px 22px/,
  )
  assert.match(html, /\.pp-mkt-root \.pp-online-root\{[^}]*padding:0/)
})

test('SSR initialState：可指定旧板块作为初始内层页签', () => {
  const html = render({ initialState: initialMarketViewState({ tab: 'shops' }) })
  const doc = parse(html)
  const tabs = navTabs(doc)
  assert.equal(tabs.find((tab) => tab.getAttribute('aria-selected') === 'true').textContent.trim(), '格连商店')
  const good = doc.querySelector('[data-market-panel="haoxingyou"]')
  const online = doc.querySelector('[data-market-panel="online"]')
  assert.equal(good.hasAttribute('hidden'), true)
  assert.equal(online.hasAttribute('hidden'), false)
  assert.ok(online.querySelector('[data-online-panel="shops"]'))
  assert.equal(doc.querySelector('[data-online-nav="true"]'), null)
  assert.equal(good.getAttribute('aria-labelledby'), 'pp-mkt-tab-haoxingyou')
  assert.equal(online.getAttribute('aria-labelledby'), 'pp-mkt-tab-shops', '在线面板标签跟随当前旧板块')
  for (const tab of tabs) {
    const controls = tab.getAttribute('aria-controls')
    assert.ok(controls && doc.getElementById(controls), `页签 ${tab.dataset.marketTab} 的 aria-controls 指向真实面板`)
  }
})

test('导出状态助手与 MARKET_VIEW_TABS 顺序', () => {
  assert.deepEqual(initialMarketViewState(), { tab: 'haoxingyou', oldSection: 'market' })
  assert.deepEqual(initialMarketViewState({ tab: 'shops' }), { tab: 'shops', oldSection: 'shops' })
  assert.deepEqual(
    MARKET_VIEW_TABS.map((tab) => [tab.id, tab.label]),
    [
      ['haoxingyou', '好星友市集'],
      ['market', '星海菜市'],
      ['shops', '格连商店'],
      ['consign', '寄售'],
      ['blueprints', '星蓝图'],
      ['wishlist', '心愿蹲货'],
    ],
  )
})

test('交互：内外页签切换只改 hidden 不卸载两个视图，并记录 nav/initial 日志', async () => {
  const dom = await setupDom()
  try {
    const fake = fakeMarketApi()
    const lines = await captureLogs(async () => {
      const { container } = await dom.mount({ active: false, api: fake.api })
      const goodPanel = container.querySelector('[data-market-panel="haoxingyou"]')
      const onlinePanel = container.querySelector('[data-market-panel="online"]')
      const goodRoot = container.querySelector('[data-haoxingyou-root="true"]')
      const onlineRoot = container.querySelector('[data-online-root="true"]')
      assert.ok(goodPanel && onlinePanel && goodRoot && onlineRoot)

      await dom.click(container, '[data-market-tab="shops"]')
      assert.equal(container.querySelector('[data-market-tab="shops"]').getAttribute('aria-selected'), 'true')
      assert.equal(container.querySelector('[data-market-tab="haoxingyou"]').getAttribute('aria-selected'), 'false')
      assert.equal(goodPanel.hasAttribute('hidden'), true)
      assert.equal(onlinePanel.hasAttribute('hidden'), false)
      assert.ok(container.querySelector('[data-online-panel="shops"]'))
      assert.equal(container.querySelector('[data-haoxingyou-root="true"]'), goodRoot)
      assert.equal(container.querySelector('[data-online-root="true"]'), onlineRoot)

      await dom.click(container, '[data-market-tab="haoxingyou"]')
      assert.equal(container.querySelector('[data-market-tab="haoxingyou"]').getAttribute('aria-selected'), 'true')
      assert.equal(goodPanel.hasAttribute('hidden'), false)
      assert.equal(onlinePanel.hasAttribute('hidden'), true)
      assert.equal(container.querySelector('[data-haoxingyou-root="true"]'), goodRoot)
      assert.equal(container.querySelector('[data-online-root="true"]'), onlineRoot)
    })
    assert.equal(fake.calls.length, 0)
    const initial = logLines(lines, 'market.tab.select').filter((line) => line.includes('source=initial'))
    assert.equal(initial.length, 1)
    assert.ok(initial[0].includes('tab=haoxingyou'))
    const nav = logLines(lines, 'market.tab.select').filter((line) => line.includes('source=nav'))
    assert.equal(nav.length, 2)
    assert.ok(nav.some((line) => line.includes('tab=shops') && line.includes('source=nav')))
    assert.ok(nav.some((line) => line.includes('tab=haoxingyou') && line.includes('source=nav')))
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：旧 OnlineView 的「换个星空码」请求 market 时显示旧星海菜市而不是好星友市集', async () => {
  const dom = await setupDom()
  try {
    const onlineState = ofmt.initialOnlineState({
      section: 'market',
      planet: {
        open: true,
        code: 'ZZZZ9999',
        load: {
          status: 'empty',
          data: { code: 'ZZZZ9999', found: false, public: undefined },
          meta: META,
          error: null,
        },
      },
    })
    const lines = await captureLogs(async () => {
      const { container } = await dom.mount({
        active: false,
        api: fakeMarketApi().api,
        initialState: { tab: 'haoxingyou', oldSection: 'market', online: onlineState },
      })
      const goodPanel = container.querySelector('[data-market-panel="haoxingyou"]')
      const onlinePanel = container.querySelector('[data-market-panel="online"]')
      assert.equal(goodPanel.hasAttribute('hidden'), false)
      assert.equal(onlinePanel.hasAttribute('hidden'), true)
      assert.ok(container.querySelector('[data-online-planet-change="true"]'))

      await dom.click(container, '[data-online-planet-change="true"]')
      assert.equal(container.querySelector('[data-market-tab="market"]').getAttribute('aria-selected'), 'true')
      assert.equal(container.querySelector('[data-market-tab="haoxingyou"]').getAttribute('aria-selected'), 'false')
      assert.equal(goodPanel.hasAttribute('hidden'), true)
      assert.equal(onlinePanel.hasAttribute('hidden'), false)
      assert.ok(container.querySelector('[data-online-panel="market"]'))
    })
    const select = logLines(lines, 'market.tab.select')
    assert.ok(
      select.some(
        (line) => line.includes('tab=market') && line.includes('source=planet_code'),
      ),
    )
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：注入 API、激活加载、onOpenProfile 转发与日志，不访问网络', async () => {
  const dom = await setupDom()
  try {
    const fake = fakeMarketApi({
      home: () => ({
        ok: true,
        data: {
          ...HOME,
          meta: {
            ...META,
            warnings: [{ kind: 'auth', message: '绑定米游社账号后查看', reason: 'unbound' }],
          },
        },
        fromCache: false,
      }),
    })
    let openCount = 0
    const lines = await captureLogs(async () => {
      const { container } = await dom.mount({
        active: true,
        api: fake.api,
        onOpenProfile: () => {
          openCount += 1
        },
      })
      const trigger = container.querySelector('[data-hx-open-profile="true"]')
      assert.ok(trigger)
      assert.equal(trigger.disabled, false)
      await dom.click(container, '[data-hx-open-profile="true"]')
      const markup = container.innerHTML
      assert.ok(!markup.includes('联机'))
    })
    assert.equal(openCount, 1)
    assert.ok(fake.calls.some(([name]) => name === 'home'))
    assert.ok(fake.calls.some(([name]) => name === 'list'))
    assert.ok(fake.calls.some(([name]) => name === 'options'))
    const profileLogs = logLines(lines, 'market.panel.open_profile')
    assert.equal(profileLogs.length, 1)
    assert.ok(profileLogs[0].includes('from=haoxingyou'))
    assert.ok(dom.intervals.some((entry) => entry.ms === 1000))
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：市场内层 tablist 键盘方向键/Home/End 移动焦点并切换页签', async () => {
  const dom = await setupDom()
  try {
    const fake = fakeMarketApi()
    const lines = await captureLogs(async () => {
      const { container } = await dom.mount({ active: false, api: fake.api })
      const tab = (id) => container.querySelector(`[data-market-tab="${id}"]`)
      const key = async (id, name) => {
        await dom.run(() => {
          tab(id).dispatchEvent(
            new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
          )
        })
      }
      tab('haoxingyou').focus()
      assert.equal(dom.window.document.activeElement, tab('haoxingyou'))
      await key('haoxingyou', 'ArrowRight')
      assert.equal(tab('market').getAttribute('aria-selected'), 'true')
      assert.equal(tab('market').tabIndex, 0)
      assert.equal(tab('haoxingyou').tabIndex, -1)
      assert.equal(dom.window.document.activeElement, tab('market'))

      await key('market', 'ArrowLeft')
      assert.equal(tab('haoxingyou').getAttribute('aria-selected'), 'true')
      assert.equal(dom.window.document.activeElement, tab('haoxingyou'))

      await key('haoxingyou', 'End')
      assert.equal(tab('wishlist').getAttribute('aria-selected'), 'true')
      assert.equal(tab('wishlist').tabIndex, 0)
      assert.equal(dom.window.document.activeElement, tab('wishlist'))

      await key('wishlist', 'ArrowRight')
      assert.equal(tab('haoxingyou').getAttribute('aria-selected'), 'true')
      assert.equal(dom.window.document.activeElement, tab('haoxingyou'))

      await key('haoxingyou', 'ArrowLeft')
      assert.equal(tab('wishlist').getAttribute('aria-selected'), 'true')
      assert.equal(dom.window.document.activeElement, tab('wishlist'))

      await key('wishlist', 'Home')
      assert.equal(tab('haoxingyou').getAttribute('aria-selected'), 'true')
      assert.equal(dom.window.document.activeElement, tab('haoxingyou'))
      assert.equal(container.querySelector('[data-market-panel="haoxingyou"]').hasAttribute('hidden'), false)
    })
    assert.equal(fake.calls.length, 0)
    const nav = logLines(lines, 'market.tab.select').filter((line) => line.includes('source=nav'))
    assert.equal(nav.length, 6)
    assert.ok(nav.every((line) => !line.includes('source=planet_code')))
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})
