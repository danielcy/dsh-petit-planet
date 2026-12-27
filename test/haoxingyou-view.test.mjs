// Behaviour checks for the 好星友市集 view and its local state machine.
// HaoxingyouMarketView.tsx is bundled to a temporary ESM file with esbuild,
// then rendered with react-dom/server (and happy-dom for interaction tests).
//
// Run with: node --test test/haoxingyou-view.test.mjs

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
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.haoxingyou-view-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: {
    HaoxingyouMarketView: join(repoRoot, 'src/client/views/HaoxingyouMarketView.tsx'),
    'haoxingyou-format': join(repoRoot, 'src/client/views/haoxingyou-format.ts'),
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

const view = await import(pathToFileURL(join(tmpDir, 'HaoxingyouMarketView.mjs')).href)
const fmt = await import(pathToFileURL(join(tmpDir, 'haoxingyou-format.mjs')).href)
const { HaoxingyouMarketView } = view

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const META = {
  fetchedAt: '2026-12-25T09:00:00.000Z',
  stale: false,
  warnings: [],
}

const ITEM = (id, name, price = 120) => ({
  itemId: id,
  name,
  iconUrl: `https://example.invalid/${id}.png`,
  price,
  priceMultiplier: null,
  categoryName: '作物',
  categoryL1: '1',
  categoryL2: '2',
})

const COUNTDOWN = {
  remainSeconds: 3600,
  refreshStart: '2026-12-25T08:00:00.000Z',
  refreshEnd: '2026-12-25T10:00:00.000Z',
  serverTime: '2026-12-25T09:00:00.000Z',
}

const HOME = {
  player: { uid: 'uid-1', nickname: '星友甲', avatar: 'https://example.invalid/a.png' },
  crops: [ITEM('1001', '小麦', 120), ITEM('1002', '草莓', null)],
  seeds: [ITEM('2001', '小麦种子', 30)],
  goods: [ITEM('3001', '木椅', 240)],
  countdowns: { crop: COUNTDOWN, seed: COUNTDOWN, goods: COUNTDOWN, weekly: COUNTDOWN },
  visitCode: { available: true, code: 'VISIT-1234', remainSeconds: 1800 },
  timezone: 'Asia/Shanghai',
  flags: { cropPriceFromMuip: true, cropPriceFromMarketPool: false },
  lastSaveTime: '2026-12-25T09:00:00.000Z',
  meta: META,
}

const ENTRY = (index, price = 100 + index) => ({
  publishId: `pub-${index}`,
  batchId: 'batch-1',
  publisher: { uid: `uid-${index}`, nickname: `玩家${index}`, avatar: `https://example.invalid/u${index}.png` },
  item: ITEM(`item-${index}`, `作物${index}`, price),
  visitCode:
    index % 2 === 0
      ? { available: true, code: `CODE-${index}`, remainSeconds: 1800 }
      : { available: false, code: null, remainSeconds: 0 },
  stalePeriod: { remainSeconds: 900, expireAt: '2026-12-25T09:15:00.000Z' },
})

const LIST = {
  type: 'Crop',
  entries: Array.from({ length: 12 }, (_, index) => ENTRY(index)),
  pageSize: 10,
  curBatchId: 'batch-1',
  prevBatchId: 'batch-0',
  curRefreshEndTime: '2026-12-25T10:00:00.000Z',
  meta: META,
}

const OPTIONS = {
  type: 'Crop',
  items: [{ itemId: '1001', name: '小麦' }],
  offset: 10,
  hasMore: true,
  meta: META,
}

const PREVIEW = {
  planId: 'plan-secret-1',
  expiresAt: '2026-12-25T09:10:00.000Z',
  withVisitCode: true,
  shareSanha: true,
  code: 'VISIT-1234',
  targets: [
    { id: 'official-crops', label: '官方菜市（作物）', available: true, count: 1, names: ['小麦'] },
    { id: 'official-seeds', label: '官方菜市（种子）', available: false, reason: '当前绑定不含种子权限', count: 0, names: [] },
    { id: 'official-goods', label: '官方商店（商品）', available: true, count: 1, names: ['木椅'] },
    {
      id: 'xbgdtool',
      label: '星布终端（菜价/种子/商店）',
      available: true,
      count: 3,
      names: ['小麦', '小麦种子', '木椅'],
      counts: { prices: 1, seeds: 1, shop: 1 },
    },
  ],
  skipped: [{ name: '草莓', type: 'crop', reason: '作物未解锁' }],
  warnings: ['部分作物未包含在内'],
  visibilityReminder: '发布后内容将在市集中公开可见',
}

const RESULTS = [
  { id: 'official-crops', label: '官方菜市（作物）', status: 'success', message: '已发布', counts: { prices: 1, seeds: 0, shop: 0 } },
  { id: 'official-goods', label: '官方商店（商品）', status: 'failed', message: '超时，请稍后重试' },
  { id: 'xbgdtool', label: '星布终端（菜价/种子/商店）', status: 'unknown', message: '结果未知，可能已公开', remoteIds: ['remote-1'] },
]

function loadedState(extra = {}) {
  return fmt.initialHaoxingyouState({
    home: { data: HOME, stale: false, receivedAt: Date.parse(HOME.meta.fetchedAt) },
    lastSuccessAt: HOME.meta.fetchedAt,
    boards: {
      Crop: {
        list: LIST,
        options: OPTIONS,
        optionsQueryDraft: '',
      },
    },
    shop: {
      list: { ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 2) },
      options: { ...OPTIONS, type: 'Goods', items: [{ itemId: '3001', name: '木椅' }], hasMore: false },
    },
    ...extra,
  })
}

function previewState(publishExtra = {}, extra = {}) {
  const base = loadedState(extra)
  return {
    ...base,
    publish: fmt.initialPublishState({
      open: true,
      status: 'preview',
      preview: PREVIEW,
      selectedTargets: fmt.availableTargetIds(PREVIEW),
      ...publishExtra,
    }),
  }
}

function render(props = {}, state) {
  return renderToStaticMarkup(
    React.createElement(HaoxingyouMarketView, {
      active: true,
      api: fakeApi().api,
      now: () => Date.parse('2026-12-25T09:10:00.000Z'),
      ...(state ? { initialState: state } : {}),
      ...props,
    }),
  )
}

function textOf(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
}

function fakeApi(overrides = {}) {
  const calls = []
  const call = (name, impl) => async (input) => {
    calls.push([name, input])
    if (overrides[name]) return overrides[name](input)
    return { ok: true, data: defaultData(name, input), fromCache: false }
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

function defaultData(name, input) {
  if (name === 'home') return HOME
  if (name === 'list') {
    if (input?.type === 'Goods') {
      return { ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 2) }
    }
    return { ...LIST, type: input?.type ?? 'Crop' }
  }
  if (name === 'options') {
    return {
      ...OPTIONS,
      type: input?.type ?? 'Crop',
      items: input?.type === 'Goods' ? [{ itemId: '3001', name: '木椅' }] : OPTIONS.items,
    }
  }
  if (name === 'previewPublish') return PREVIEW
  if (name === 'publish') return { results: RESULTS }
  throw new Error(`unexpected api call ${name}`)
}

function extractAttr(html, attr, value) {
  const marker = `${attr}="${value}"`
  const index = html.indexOf(marker)
  assert.ok(index >= 0, `markup is missing ${marker}`)
  return index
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

async function captureLogEntries(fn) {
  const entries = []
  const prevFlag = globalThis.__PETIT_PLANET_LOG__
  const orig = { info: console.info, warn: console.warn, error: console.error }
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (line) => entries.push({ level: 'info', line: String(line) })
  console.warn = (line) => entries.push({ level: 'warn', line: String(line) })
  console.error = (line) => entries.push({ level: 'error', line: String(line) })
  try {
    await fn(entries)
  } finally {
    console.info = orig.info
    console.warn = orig.warn
    console.error = orig.error
    if (prevFlag === undefined) delete globalThis.__PETIT_PLANET_LOG__
    else globalThis.__PETIT_PLANET_LOG__ = prevFlag
  }
  return entries
}

function logLines(lines, event) {
  return lines.filter((line) => line.includes(`event=${event}`))
}

async function setupDom({ navigatorOverride, intervalCapture = false } = {}) {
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
  setGlobal('navigator', navigatorOverride ?? window.navigator)
  const intervals = []
  if (intervalCapture) {
    setGlobal('setInterval', (fn, ms) => {
      const id = intervals.length + 1
      intervals.push({ id, fn, ms, cleared: false })
      return id
    })
    setGlobal('clearInterval', (id) => {
      const entry = intervals.find((item) => item.id === id)
      if (entry) entry.cleared = true
    })
  }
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
      root.render(React.createElement(HaoxingyouMarketView, props))
    })
    return { root, container }
  }
  const click = async (container, selector) => {
    const element = container.querySelector(selector)
    assert.ok(element, `缺少可点击元素：${selector}`)
    await run(() => {
      element.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })
  }
  const setInput = async (container, selector, value) => {
    const element = container.querySelector(selector)
    assert.ok(element, `缺少输入框：${selector}`)
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    await run(() => {
      element.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
  }
  const submit = async (container, selector) => {
    const element = container.querySelector(selector)
    assert.ok(element, `缺少表单：${selector}`)
    await run(() => {
      element.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
    })
  }
  let restored = false
  const unmountAll = async () => {
    for (const { root } of mounted) {
      await run(() => {
        root.unmount()
      })
    }
    mounted.length = 0
  }
  const restore = () => {
    if (restored) return
    restored = true
    for (const [key, descriptor] of saved) {
      if (descriptor === undefined) delete globalThis[key]
      else Object.defineProperty(globalThis, key, descriptor)
    }
  }
  return { window, run, mount, click, setInput, submit, unmountAll, restore, intervals }
}

// ---------------------------------------------------------------------------
// SSR: default / loaded home / source notes / auth
// ---------------------------------------------------------------------------

test('SSR 默认状态：市集标题、来源说明、默认 Crop、未加载占位，不出现「联机」', () => {
  const { api, calls } = fakeApi()
  const html = render({ api, active: false })
  assert.match(html, /data-haoxingyou-root="true"/)
  assert.match(html, /data-hx-active="false"/)
  assert.match(html, /<style>/)
  assert.ok(html.includes('好星友市集'))
  assert.ok(html.includes('米游社活动页'))
  assert.ok(html.includes('非公开'))
  assert.ok(html.includes('星布终端'))
  assert.ok(html.includes('非官方'))
  assert.ok(html.includes('正在读取我的市集') || html.includes('尚未读取我的市集'))
  assert.match(html, /role="tab"[^>]*data-hx-segment="Crop"[^>]*aria-selected="true"/)
  assert.match(html, /role="tab"[^>]*data-hx-segment="Seed"[^>]*aria-selected="false"/)
  assert.ok(html.includes('data-hx-board="Crop"'))
  assert.ok(html.includes('data-hx-board="Goods"'))
  assert.equal(html.includes('联机'), false)
  assert.equal(calls.length, 0, 'SSR 不发起请求')
})

test('SSR 加载 home：玩家行、北京时间、三块作物/种子/格连商店商品、价格 null→—、倒计时按注入 now 派生', () => {
  const html = render({}, loadedState())
  const text = textOf(html)
  assert.ok(text.includes('星友甲'))
  assert.ok(html.includes('data-hx-fetched-at'))
  assert.ok(text.includes('2026-12-25 17:00:00'), 'fetchedAt 以北京时间展示')
  assert.ok(text.includes('北京时间'))

  for (const [key, label] of [
    ['crops', '作物'],
    ['seeds', '种子'],
    ['goods', '格连商店商品'],
  ]) {
    const start = extractAttr(html, 'data-hx-block', key)
    const slice = html.slice(start, start + 2500)
    assert.ok(slice.includes(label), `${key} block has label ${label}`)
  }

  const cropsStart = extractAttr(html, 'data-hx-block', 'crops')
  const cropsSlice = html.slice(cropsStart, html.indexOf('data-hx-block="seeds"'))
  assert.ok(cropsSlice.includes('共 2 件'))
  assert.ok(cropsSlice.includes('小麦'))
  assert.ok(cropsSlice.includes('草莓'))
  assert.ok(cropsSlice.includes('120'))
  assert.match(cropsSlice, /data-hx-price="1001">120</)
  assert.match(cropsSlice, /data-hx-price="1002">—</)
  assert.match(cropsSlice, /data-hx-countdown="crops"[^>]*>[^<]*50分0秒/)

  const seedsStart = extractAttr(html, 'data-hx-block', 'seeds')
  const seedsSlice = html.slice(seedsStart, html.indexOf('data-hx-block="goods"'))
  assert.ok(seedsSlice.includes('共 1 件'))
  assert.ok(seedsSlice.includes('小麦种子'))
  assert.ok(seedsSlice.includes('30'))

  const goodsStart = extractAttr(html, 'data-hx-block', 'goods')
  const goodsSlice = html.slice(goodsStart, html.indexOf('data-hx-block="goods"') + 2500)
  assert.ok(goodsSlice.includes('共 1 件'))
  assert.ok(goodsSlice.includes('木椅'))
  assert.ok(goodsSlice.includes('240'))

  // 没有任何推荐/排行/涨跌派生文案。
  assert.equal(/推荐|排行|涨跌|涨幅/.test(text), false)
})

test('SSR 我的：星空码可复制/不可用两种状态、刷新与一键发布按钮', () => {
  const html = render({}, loadedState())
  assert.match(html, /data-hx-code="true"[^>]*>VISIT-1234</)
  assert.match(html, /<button[^>]*data-hx-copy="true"[^>]*>复制星空码<\/button>/)
  assert.match(html, /<button[^>]*data-hx-refresh="true"[^>]*>刷新数据<\/button>/)
  assert.match(html, /<button[^>]*data-hx-publish-open="true"[^>]*>一键发布<\/button>/)

  const unavailableHome = {
    ...HOME,
    visitCode: { available: false, code: null, remainSeconds: 0 },
  }
  const unavailable = render({}, loadedState({ home: { data: unavailableHome, stale: false } }))
  assert.ok(textOf(unavailable).includes('星空码暂不可用'))
  assert.match(unavailable, /<button[^>]*data-hx-copy="true"[^>]*disabled=""/)
})

test('SSR 认证卡三种精确文案、去绑定按钮禁用/可用、旧数据保留并标可能已过期与上次成功时间', () => {
  const expected = {
    unbound: '绑定米游社账号后查看',
    incomplete: '当前绑定不含好星友市集凭证，请重新扫码',
    expired: '登录态已过期，请重新扫码',
  }
  for (const [reason, copy] of Object.entries(expected)) {
    const state = loadedState({
      auth: { shown: true, reason, hasStale: true },
    })
    const html = render({ onOpenProfile: () => {} }, state)
    const cardStart = extractAttr(html, 'data-hx-auth-card', reason)
    const card = html.slice(cardStart - 60, cardStart + 1200)
    assert.ok(card.includes(copy), `${reason} card copy`)
    assert.match(html, /<button[^>]*data-hx-open-profile="true"[^>]*>去绑定<\/button>/)
    assert.equal(/data-hx-open-profile="true"[^>]*disabled/.test(html), false)
    assert.match(html, /data-hx-stale-banner="true"/)
    const bannerStart = html.indexOf('data-hx-stale-banner="true"')
    const banner = textOf(html.slice(bannerStart, bannerStart + 500))
    assert.ok(banner.includes('可能已过期'))
    assert.ok(banner.includes('2026-12-25 17:00:00'))
    // 旧数据继续展示在卡片下方。
    assert.ok(html.slice(cardStart).includes('星友甲'))
  }

  const noCallback = render(
    { onOpenProfile: undefined },
    fmt.initialHaoxingyouState({ auth: { shown: true, reason: 'unbound', hasStale: false } }),
  )
  assert.match(noCallback, /<button[^>]*data-hx-open-profile="true"[^>]*disabled=""/)
  assert.ok(textOf(noCallback).includes('请在「档案」中绑定米游社账号'))
  assert.equal(noCallback.includes('data-hx-stale-banner'), false)
})

test('SSR 认证卡不会把缓存冒充实时：home stale 标记 + 搜索/列表/选项各自 stale 徽标', () => {
  const staleHome = {
    ...HOME,
    meta: { ...META, fetchedAt: '2026-12-24T09:00:00.000Z', stale: true, warnings: [{ kind: 'auth', message: 'expired', reason: 'expired' }] },
  }
  const state = loadedState({
    home: { data: staleHome, stale: true },
    boards: {
      Crop: {
        list: { ...LIST, meta: { ...META, stale: true } },
        listStale: true,
        listStatus: 'stale',
        options: OPTIONS,
        optionsStale: true,
        optionsStatus: 'stale',
      },
    },
    auth: { shown: true, reason: 'expired', hasStale: true },
    lastSuccessAt: '2026-12-24T09:00:00.000Z',
  })
  const html = render({}, state)
  assert.ok(textOf(html).includes('可能已过期'))
  assert.match(html, /data-hx-home-stale="true"/)
  assert.match(html, /data-hx-list-stale="Crop"/)
  assert.match(html, /data-hx-options-stale="Crop"/)
  assert.ok(html.includes('2026-12-24 17:00:00'))
})

test('SSR 看板：选项筛选、列表 10 条/页、客户端翻页、条目发布者/价格/星空码/批次/到期', () => {
  const state = loadedState({
    boards: {
      Crop: {
        list: LIST,
        options: OPTIONS,
        filterItemId: 1001,
        filterName: '小麦',
        optionsQuery: '麦',
        optionsQueryDraft: '麦',
        optionsPage: 0,
      },
    },
  })
  const html = render({}, state)
  assert.match(html, /data-hx-options-input="Crop"/)
  assert.match(html, /data-hx-option="1001"[^>]*aria-pressed="true"/)
  assert.ok(textOf(html).includes('当前筛选：小麦'))
  assert.match(html, /data-hx-filter-clear="Crop"/)
  assert.match(html, /data-hx-options-next="Crop"/)
  assert.equal(/data-hx-options-prev="Crop"[^>]*disabled/.test(html), true)
  assert.match(html, /data-hx-list-next="Crop"/)
  assert.equal(/data-hx-list-prev="Crop"[^>]*disabled/.test(html), true)

  const boardSlice = html.slice(html.indexOf('data-hx-board="Crop"'), html.indexOf('data-hx-board="Goods"'))
  const pageOneEntries = boardSlice.match(/data-hx-entry="/g) ?? []
  assert.equal(pageOneEntries.length, 10, '第一页 10 条')
  assert.ok(html.includes('玩家0'))
  assert.ok(html.includes('data-hx-entry-code="pub-0"'))
  assert.ok(html.includes('CODE-0'))
  assert.ok(html.includes('data-hx-entry-code-unavailable="pub-1"'))
  assert.ok(html.includes('data-hx-item-name="pub-0"'))
  assert.ok(html.includes('data-hx-price="pub-0"'))
  assert.ok(html.includes('批次 batch-1'))
  assert.ok(textOf(html).includes('2026-12-25 17:15:00'))
  assert.equal(html.includes('pub-10'), false)
  assert.equal(html.includes('共 12 件'), true)

  const secondPage = render({}, loadedState({
    boards: { Crop: { list: LIST, options: OPTIONS, listPage: 1 } },
  }))
  const secondSlice = secondPage.slice(secondPage.indexOf('data-hx-board="Crop"'), secondPage.indexOf('data-hx-board="Goods"'))
  assert.equal((secondSlice.match(/data-hx-entry="/g) ?? []).length, 2)
  assert.ok(secondSlice.includes('pub-10'))
  assert.equal(/data-hx-list-next="Crop"[^>]*disabled/.test(secondPage), true)
})

test('SSR 列表/选项的空、加载、错误、过期状态彼此可区分，错误保留重试按钮', () => {
  const loading = render({}, loadedState({
    boards: { Crop: { listStatus: 'loading', optionsStatus: 'loading' } },
  }))
  assert.match(loading, /data-hx-list-loading="Crop"/)
  assert.match(loading, /data-hx-options-loading="Crop"/)

  const errorState = loadedState({
    boards: {
      Crop: {
        listStatus: 'error',
        listError: { kind: 'server', message: '列表服务暂时不可用' },
        optionsStatus: 'error',
        optionsError: { kind: 'invalid', message: '筛选选项返回异常' },
      },
    },
  })
  const errorHtml = render({}, errorState)
  assert.match(errorHtml, /data-hx-list-error="Crop"/)
  assert.match(errorHtml, /data-hx-list-retry="Crop"/)
  assert.ok(textOf(errorHtml).includes('列表服务暂时不可用'))
  assert.match(errorHtml, /data-hx-options-error="Crop"/)
  assert.match(errorHtml, /data-hx-options-retry="Crop"/)
  assert.ok(textOf(errorHtml).includes('筛选选项返回异常'))

  const staleWithData = render({}, loadedState({
    boards: {
      Crop: {
        list: LIST,
        listStale: true,
        listStatus: 'stale',
        listError: { kind: 'unavailable', message: '网络不可用，显示上次结果' },
        options: OPTIONS,
      },
    },
  }))
  assert.ok(textOf(staleWithData).includes('可能已过期'))
  assert.match(staleWithData, /data-hx-list-stale="Crop"/)
  assert.match(staleWithData, /data-hx-list-error="Crop"/)
  const cropStart = staleWithData.indexOf('data-hx-board="Crop"')
  const cropEnd = staleWithData.indexOf('data-hx-board="Goods"')
  assert.equal((staleWithData.slice(cropStart, cropEnd).match(/data-hx-entry="/g) ?? []).length, 10)

  const empty = render({}, loadedState({
    boards: { Crop: { list: { ...LIST, entries: [] }, options: { ...OPTIONS, items: [], hasMore: false } } },
  }))
  assert.match(empty, /data-hx-list-empty="Crop"/)
  assert.match(empty, /data-hx-options-empty="Crop"/)
})

test('SSR 商店 Goods 看板使用同一套条目展示与独立控件', () => {
  const html = render({}, loadedState())
  const index = html.indexOf('data-hx-board="Goods"')
  assert.ok(index > 0)
  const slice = html.slice(index, index + 5000)
  assert.ok(slice.includes('data-hx-options-input="Goods"'))
  assert.match(slice, /data-hx-option="3001"/)
  assert.match(slice, /data-hx-entry="pub-0"/)
  assert.ok(textOf(slice).includes('玩家0'))
  assert.ok(textOf(slice).includes('木椅'))
})

test('SSR 我的加载/错误占位可读，看板失败不清空我的与另一块看板', () => {
  const homeError = fmt.initialHaoxingyouState({
    home: { status: 'error', error: { kind: 'server', message: '我的市集服务错误' } },
  })
  const html = render({}, homeError)
  assert.match(html, /data-hx-home-error="true"/)
  assert.match(html, /data-hx-home-retry="true"/)
  assert.ok(textOf(html).includes('我的市集服务错误'))
  assert.equal(html.includes('data-hx-block="crops"'), false)

  const homeLoading = fmt.initialHaoxingyouState({
    home: { status: 'loading', loading: true },
    boards: {
      Crop: { listStatus: 'error', listError: { kind: 'server', message: '菜市失败' } },
      Seed: { list: { ...LIST, type: 'Seed' } },
    },
    shop: { list: { ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 1) } },
  })
  const mixed = render({}, homeLoading)
  assert.match(mixed, /data-hx-home-loading="true"/)
  assert.match(mixed, /data-hx-options-input="Crop"/)
  assert.equal(mixed.includes('data-hx-options-input="Seed"'), false)
  assert.ok(mixed.includes('pub-0'))

  const seedView = render({}, { ...homeLoading, marketSegment: 'Seed' })
  assert.match(seedView, /data-hx-options-input="Seed"/)
  assert.ok(seedView.includes('pub-0'))
})

test('SSR 窄侧栏 CSS：根容器无固定宽最小宽度、允许换行与 min-width:0', () => {
  const html = render({}, loadedState())
  const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? ''
  assert.ok(style.includes('.pp-hx-root'))
  assert.ok(style.includes('flex-wrap:wrap'))
  assert.ok(style.includes('min-width:0'))
  assert.equal(/\.pp-hx-root\{[^}]*min-width:\s*[2-9]\d\dpx/.test(style), false)
  assert.ok(style.includes('@media'))
})

test('SSR：meta auth 警告（缓存回退）也显示认证卡与旧数据过期标记', () => {
  const warned = {
    ...HOME,
    meta: {
      ...META,
      stale: true,
      warnings: [{ kind: 'auth', message: '登录态已过期', reason: 'expired' }],
    },
  }
  const html = render(
    {},
    fmt.initialHaoxingyouState({ home: { data: warned, stale: true }, lastSuccessAt: META.fetchedAt }),
  )
  assert.match(html, /data-hx-auth-card="expired"/)
  assert.ok(textOf(html).includes('登录态已过期，请重新扫码'))
  assert.match(html, /data-hx-stale-banner="true"/)
  assert.ok(html.includes('星友甲'))
})

test('交互：激活加载五路数据、Seed 懒加载、切回不重载、刷新只带当前看板与商店 refresh:true、卸载清理定时器', async () => {
  const dom = await setupDom({ intervalCapture: true })
  try {
    const { api, calls } = fakeApi()
    const h = await dom.mount({
      active: true,
      api,
      now: () => Date.parse('2026-12-25T09:10:00.000Z'),
    })
    assert.deepEqual(calls, [
      ['home', undefined],
      ['list', { type: 'Crop' }],
      ['options', { type: 'Crop' }],
      ['list', { type: 'Goods' }],
      ['options', { type: 'Goods' }],
    ])
    assert.equal(h.container.querySelector('[data-hx-nickname="true"]').textContent, '星友甲')

    await dom.click(h.container, '[data-hx-segment="Seed"]')
    assert.ok(calls.some(([name, input]) => name === 'list' && input.type === 'Seed'))
    assert.ok(calls.some(([name, input]) => name === 'options' && input.type === 'Seed'))
    const afterSeed = calls.length
    await dom.click(h.container, '[data-hx-segment="Crop"]')
    assert.equal(calls.length, afterSeed, '切回已加载的 Crop 不重复请求')

    await dom.click(h.container, '[data-hx-segment="Seed"]')
    const beforeRefresh = calls.length
    await dom.click(h.container, '[data-hx-refresh="true"]')
    const refreshCalls = calls.slice(beforeRefresh)
    assert.ok(refreshCalls.some(([name, input]) => name === 'home' && input?.refresh === true))
    assert.ok(
      refreshCalls.some(([name, input]) => name === 'list' && input.type === 'Seed' && input.refresh === true),
    )
    assert.ok(
      refreshCalls.some(([name, input]) => name === 'options' && input.type === 'Seed' && input.refresh === true),
    )
    assert.ok(
      refreshCalls.some(([name, input]) => name === 'list' && input.type === 'Goods' && input.refresh === true),
    )
    assert.ok(
      refreshCalls.some(([name, input]) => name === 'options' && input.type === 'Goods' && input.refresh === true),
    )
    assert.equal(
      refreshCalls.some(([name, input]) => (name === 'list' || name === 'options') && input.type === 'Crop'),
      false,
      '刷新不包含未激活的 Crop 看板',
    )

    const tickers = dom.intervals.filter((item) => item.ms === 1000)
    assert.ok(tickers.length >= 1)
    assert.ok(tickers.every((item) => item.cleared === false))
    await dom.unmountAll()
    assert.ok(tickers.every((item) => item.cleared === true), '卸载后清理一秒定时器')
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：筛选查询/选中/清除、选项分页、列表客户端分页、Crop/Seed 状态互不重置，日志不含查询文本与星空码', async () => {
  const dom = await setupDom()
  try {
    const ok = (data) => ({ ok: true, data, fromCache: false })
    const { api, calls } = fakeApi({
      list: (input) => {
        if (input.type === 'Goods') return ok({ ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 2) })
        if (input.filterItemId === 1001) return ok({ ...LIST, entries: LIST.entries.slice(0, 1) })
        return ok({ ...LIST, type: input.type })
      },
      options: (input) => {
        if (input.type === 'Seed' && input.offset === 10) {
          return ok({
            ...OPTIONS,
            type: 'Seed',
            items: [{ itemId: '2001', name: '小麦种子' }],
            offset: 20,
            hasMore: false,
          })
        }
        if (input.type === 'Seed') {
          return ok({
            ...OPTIONS,
            type: 'Seed',
            items: [{ itemId: '2001', name: '小麦种子' }],
            offset: 0,
            hasMore: true,
          })
        }
        if (input.query === '草莓') {
          return ok({ ...OPTIONS, items: [{ itemId: '1002', name: '草莓' }], offset: 0, hasMore: false })
        }
        return ok({ ...OPTIONS, type: input.type })
      },
    })
    const state = loadedState({
      boards: {
        Crop: { list: LIST, options: OPTIONS, optionsQueryDraft: '' },
        Seed: {
          list: { ...LIST, type: 'Seed', entries: LIST.entries.slice(0, 2) },
          options: { ...OPTIONS, type: 'Seed', offset: 0, hasMore: true },
          optionsNextOffset: 10,
          optionsQueryDraft: '',
        },
      },
    })
    const lines = await captureLogs(async () => {
      const h = await dom.mount({ active: true, api, initialState: state })
      assert.deepEqual(calls, [], '初始 SSR 状态已加载时不发请求')

      // 选中筛选物品 → 重载该看板列表；清除筛选 → 回到无筛选列表。
      await dom.click(h.container, '[data-hx-option="1001"]')
      assert.deepEqual(calls.at(-1), ['list', { type: 'Crop', filterItemId: 1001 }])
      assert.ok(h.container.querySelector('[data-hx-filter-clear="Crop"]'))
      assert.equal(h.container.querySelectorAll('[data-hx-board="Crop"] [data-hx-entry]').length, 1)

      await dom.click(h.container, '[data-hx-filter-clear="Crop"]')
      assert.deepEqual(calls.at(-1), ['list', { type: 'Crop' }])
      assert.equal(h.container.querySelector('[data-hx-filter-clear="Crop"]'), null)
      assert.equal(h.container.querySelectorAll('[data-hx-board="Crop"] [data-hx-entry]').length, 10)

      // 关键词搜索：提交 trimmed query 并重置 offset；清除恢复空查询。
      await dom.setInput(h.container, '[data-hx-options-input="Crop"]', ' 草莓 ')
      await dom.submit(h.container, '[data-hx-options-form="Crop"]')
      assert.deepEqual(calls.at(-1), ['options', { type: 'Crop', query: '草莓' }])
      assert.ok(h.container.querySelector('[data-hx-option="1002"]'))
      assert.equal(h.container.querySelector('[data-hx-options-next="Crop"]').disabled, true)

      await dom.click(h.container, '[data-hx-options-clear="Crop"]')
      assert.deepEqual(calls.at(-1), ['options', { type: 'Crop' }])
      assert.equal(h.container.querySelector('[data-hx-options-input="Crop"]').value, '')
      assert.ok(h.container.querySelector('[data-hx-option="1001"]'))

      // Seed 选项分页：下一页 offset=10，上一页回到 offset=0；Crop 状态不受影响。
      await dom.click(h.container, '[data-hx-segment="Seed"]')
      assert.equal(calls.length, 4, '切到已加载的 Seed 不发请求')
      const nextSeed = h.container.querySelector('[data-hx-options-next="Seed"]')
      assert.equal(nextSeed.disabled, false)
      await dom.click(h.container, '[data-hx-options-next="Seed"]')
      assert.deepEqual(calls.at(-1), ['options', { type: 'Seed', offset: 10 }])
      const seedBoard = () => h.container.querySelector('[data-hx-board="Seed"]')
      assert.ok(textOf(seedBoard().outerHTML).includes('筛选选项第 2 页'))
      assert.equal(seedBoard().querySelector('[data-hx-options-next="Seed"]').disabled, true)
      assert.equal(seedBoard().querySelector('[data-hx-options-prev="Seed"]').disabled, false)

      await dom.click(h.container, '[data-hx-options-prev="Seed"]')
      assert.deepEqual(calls.at(-1), ['options', { type: 'Seed' }])
      assert.ok(textOf(seedBoard().outerHTML).includes('筛选选项第 1 页'))
      assert.equal(seedBoard().querySelector('[data-hx-options-next="Seed"]').disabled, false)

      // Seed 输入独立草稿；切回 Crop 仍是空输入，且列表分页为客户端分页（不发请求）。
      await dom.setInput(h.container, '[data-hx-options-input="Seed"]', '独立草稿')
      await dom.click(h.container, '[data-hx-segment="Crop"]')
      assert.equal(h.container.querySelector('[data-hx-options-input="Crop"]').value, '')
      assert.equal(calls.length, 6)
      await dom.click(h.container, '[data-hx-list-next="Crop"]')
      assert.equal(calls.length, 6)
      assert.equal(h.container.querySelectorAll('[data-hx-board="Crop"] [data-hx-entry]').length, 2)
      assert.ok(textOf(h.container.querySelector('[data-hx-board="Crop"]').outerHTML).includes('第 2 / 2 页'))
      await dom.click(h.container, '[data-hx-list-prev="Crop"]')
      assert.equal(h.container.querySelectorAll('[data-hx-board="Crop"] [data-hx-entry]').length, 10)
      assert.ok(textOf(h.container.querySelector('[data-hx-board="Crop"]').outerHTML).includes('第 1 / 2 页'))
    })

    const filters = logLines(lines, 'market.view.filter')
    assert.ok(filters.some((line) => line.includes('segment=Crop kind=item hasValue=true')))
    assert.ok(filters.some((line) => line.includes('segment=Crop kind=item hasValue=false')))
    assert.ok(filters.some((line) => line.includes('segment=Crop kind=query hasValue=true')))
    assert.ok(filters.some((line) => line.includes('segment=Crop kind=query hasValue=false')))
    assert.ok(filters.some((line) => line.includes('segment=Seed kind=page hasValue=true')))
    assert.ok(filters.some((line) => line.includes('segment=Crop kind=page hasValue=true')))
    assert.ok(filters.some((line) => line.includes('segment=Crop kind=page hasValue=false')))
    assert.ok(filters.some((line) => line.includes('segment=Seed kind=tab hasValue=true')))
    const loads = logLines(lines, 'market.view.load')
    assert.ok(loads.some((line) => line.includes('section=board outcome=ok')))
    assert.ok(loads.some((line) => line.includes('section=options outcome=ok')))
    for (const line of lines) {
      assert.equal(line.includes('草莓'), false, '日志不含查询文本')
      assert.equal(line.includes('独立草稿'), false, '日志不含输入草稿')
      assert.equal(line.includes('VISIT-1234'), false)
      assert.equal(line.includes('CODE-'), false)
      assert.equal(line.includes('plan-secret-1'), false)
    }
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：条目复制按钮给出单条成功/失败反馈，且各条目互不影响', async () => {
  const written = []
  const dom = await setupDom({
    navigatorOverride: {
      clipboard: {
        writeText: async (text) => {
          written.push(text)
        },
      },
    },
  })
  try {
    const { api } = fakeApi()
    const h = await dom.mount({ active: true, api, initialState: loadedState() })
    await dom.click(h.container, '[data-hx-copy-entry="pub-0"]')
    assert.equal(written.at(-1), 'CODE-0')
    assert.ok(h.container.querySelector('[data-hx-entry-copy-feedback="pub-0"]').textContent.includes('复制成功'))
    assert.equal(h.container.querySelectorAll('[data-hx-entry-copy-feedback]').length, 1)
    assert.equal(h.container.querySelector('[data-hx-entry-copy-feedback="pub-2"]') === null, true)

    globalThis.navigator = {
      clipboard: {
        writeText: async () => {
          throw new Error('denied')
        },
      },
    }
    Object.defineProperty(globalThis.document, 'execCommand', {
      value: undefined,
      configurable: true,
      writable: true,
    })
    await dom.click(h.container, '[data-hx-copy-entry="pub-2"]')
    assert.ok(h.container.querySelector('[data-hx-entry-copy-feedback="pub-2"]').textContent.includes('复制失败'))
    const first = h.container.querySelector('[data-hx-entry-copy-feedback="pub-0"]')
    assert.ok(first, '条目的反馈互不清除')
    assert.ok(first.textContent.includes('复制成功'))
    assert.equal(first.textContent.includes('复制失败'), false)
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：复制成功与回退失败、星空码可选中、图像错误占位、倒计时每秒更新', async () => {
  const written = []
  const clipboardOk = {
    clipboard: {
      writeText: async (text) => {
        written.push(text)
      },
    },
  }
  const dom = await setupDom({ navigatorOverride: clipboardOk, intervalCapture: true })
  let nowValue = Date.parse('2026-12-25T09:10:00.000Z')
  try {
    const { api } = fakeApi()
    const entries = await captureLogEntries(async () => {
      const h = await dom.mount({ active: true, api, now: () => nowValue, initialState: loadedState() })
      const cropCountdown = () => h.container.querySelector('[data-hx-countdown="crops"]').textContent
      assert.ok(cropCountdown().includes('50分0秒'))
      const ticker = dom.intervals.find((item) => item.ms === 1000 && item.cleared === false)
      assert.ok(ticker)
      nowValue += 60_000
      await dom.run(() => {
        ticker.fn()
      })
      assert.ok(cropCountdown().includes('49分0秒'))

      const code = h.container.querySelector('[data-hx-code="true"]')
      assert.equal(code.textContent, 'VISIT-1234')
      assert.equal(code.tagName, 'CODE', '复制不可用时星空码仍可选择')
      await dom.click(h.container, '[data-hx-copy="true"]')
      assert.deepEqual(written, ['VISIT-1234'])
      assert.ok(
        h.container.querySelector('[data-hx-copy-feedback="true"]').textContent.includes('复制成功'),
      )

      // 剪贴板拒绝且文档回退不可用 → 失败反馈。
      globalThis.navigator = {
        clipboard: {
          writeText: async () => {
            throw new Error('denied')
          },
        },
      }
      Object.defineProperty(globalThis.document, 'execCommand', {
        value: undefined,
        configurable: true,
        writable: true,
      })
      await dom.click(h.container, '[data-hx-copy="true"]')
      assert.ok(
        h.container.querySelector('[data-hx-copy-feedback="true"]').textContent.includes('复制失败'),
      )

      // 头像图片错误 → 本地占位，不加载远程 HTML。
      const avatar = h.container.querySelector('[data-hx-player="true"] img')
      assert.ok(avatar)
      await dom.run(() => {
        avatar.dispatchEvent(new window.Event('error', { bubbles: true }))
      })
      assert.equal(h.container.querySelector('[data-hx-player="true"] img'), null)
      const placeholder = h.container.querySelector('[data-hx-player="true"] [role="img"]')
      assert.ok(placeholder)
      assert.ok(placeholder.getAttribute('aria-label').includes('暂无图片'))
    })

    const lines = entries.map((entry) => entry.line)
    assert.ok(logLines(lines, 'market.view.mount').some((line) => line.includes('active=true hasInjectedApi=true')))
    assert.equal(logLines(lines, 'market.view.auth_card').length, 0)
    const copyLogs = entries.filter((entry) => entry.line.includes('event=market.view.copy_code'))
    const copyOk = copyLogs.find((entry) => entry.line.includes('outcome=ok'))
    const copyError = copyLogs.find((entry) => entry.line.includes('outcome=error'))
    assert.ok(copyOk)
    assert.ok(copyError)
    assert.equal(copyOk.level, 'info', '复制成功日志为 info')
    assert.equal(copyError.level, 'warn', '复制失败日志为 warn')
    for (const line of lines) {
      assert.equal(line.includes('VISIT-1234'), false, '日志不含星空码值')
      assert.equal(line.includes('CODE-'), false)
      assert.equal(line.includes('denied'), false)
    }
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：active=false 渲染既有状态不加载、不启动计时；激活后补齐缺失数据；认证卡日志不重复且去绑定转发 onOpenProfile', async () => {
  const dom = await setupDom({ intervalCapture: true })
  try {
    const { api, calls } = fakeApi()
    const lines = await captureLogs(async () => {
      const h = await dom.mount({ active: false, api, initialState: loadedState() })
      assert.equal(calls.length, 0, 'inactive 不发起加载')
      assert.equal(dom.intervals.filter((item) => item.ms === 1000 && !item.cleared).length, 0)
      assert.equal(h.container.querySelector('[data-hx-nickname="true"]').textContent, '星友甲')
      assert.match(h.container.outerHTML, /data-hx-active="false"/)

      // 空状态 inactive 不加载；激活后一次补齐五路数据。
      const empty = fakeApi()
      const h2 = await dom.mount({ active: false, api: empty.api })
      assert.equal(empty.calls.length, 0)
      await dom.run(() => {
        h2.root.render(React.createElement(HaoxingyouMarketView, { active: true, api: empty.api }))
      })
      assert.deepEqual(
        empty.calls.map(([name, input]) => [name, input?.type]),
        [
          ['home', undefined],
          ['list', 'Crop'],
          ['options', 'Crop'],
          ['list', 'Goods'],
          ['options', 'Goods'],
        ],
      )
      assert.equal(empty.calls.some(([, input]) => input?.refresh === true), false)

      // 认证卡：显示一次日志；重新渲染不重复；点击去绑定转发并记录。
      const opened = []
      const authState = loadedState({ auth: { shown: true, reason: 'expired', hasStale: true } })
      const h3 = await dom.mount({
        active: true,
        api: fakeApi().api,
        initialState: authState,
        onOpenProfile: () => opened.push('profile'),
      })
      assert.match(h3.container.outerHTML, /data-hx-auth-card="expired"/)
      await dom.run(() => {
        h3.root.render(
          React.createElement(HaoxingyouMarketView, {
            active: true,
            api: fakeApi().api,
            initialState: authState,
            onOpenProfile: () => opened.push('profile'),
          }),
        )
      })
      await dom.click(h3.container, '[data-hx-open-profile="true"]')
      assert.deepEqual(opened, ['profile'])
      const h4 = await dom.mount({
        active: true,
        api: fakeApi().api,
        initialState: loadedState({ auth: { shown: true, reason: 'unbound', hasStale: false } }),
        onOpenProfile: undefined,
      })
      assert.equal(h4.container.querySelector('[data-hx-open-profile="true"]').disabled, true)
    })

    const authLogs = logLines(lines, 'market.view.auth_card')
    assert.equal(
      authLogs.filter((line) => line.includes('reason=expired')).length,
      1,
      '同一认证卡状态只记录一次',
    )
    assert.ok(authLogs.some((line) => line.includes('reason=expired hasStale=true')))
    assert.ok(logLines(lines, 'market.panel.open_profile').some((line) => line.includes('from=haoxingyou')))
    assert.ok(
      logLines(lines, 'market.view.activate').some((line) => line.includes('active=false hasState=true')),
    )
    assert.ok(
      logLines(lines, 'market.view.activate').some((line) => line.includes('active=true hasState=false')),
    )
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：打开发布预览（加载/字段齐全/不可用目标/关闭/错误重试）', async () => {
  const dom = await setupDom({ intervalCapture: true })
  try {
    const deferred = () => {
      let resolve
      const promise = new Promise((r) => {
        resolve = r
      })
      return { promise, resolve }
    }
    // 第一次预览挂起，展示加载态；解析后展示所有字段。
    const first = deferred()
    let previewCalls = 0
    const api = fakeApi({
      previewPublish: () => {
        previewCalls += 1
        if (previewCalls === 1) return first.promise
        return { ok: true, data: PREVIEW, fromCache: false }
      },
    })
    const lines = await captureLogs(async () => {
      const h = await dom.mount({ active: true, api: api.api, initialState: loadedState(), now: () => Date.parse('2026-12-25T09:10:00.000Z') })
      assert.equal(h.container.querySelector('[data-hx-publish-modal="true"]'), null)
      await dom.click(h.container, '[data-hx-publish-open="true"]')
      assert.equal(previewCalls, 1)
      const modal = () => h.container.querySelector('[data-hx-publish-modal="true"]')
      assert.ok(modal())
      assert.equal(modal().getAttribute('role'), 'dialog')
      assert.equal(modal().getAttribute('aria-modal'), 'true')
      assert.ok(textOf(modal().innerHTML).includes('正在生成发布预览'))

      await dom.run(() => {
        first.resolve({ ok: true, data: PREVIEW, fromCache: false })
      })
      const text = textOf(modal().innerHTML)
      // 目标、计数、名称、不可用原因。
      for (const id of ['official-crops', 'official-seeds', 'official-goods', 'xbgdtool']) {
        assert.ok(modal().querySelector(`[data-hx-target="${id}"]`), `目标 ${id}`)
      }
      assert.ok(text.includes('官方菜市（作物）'))
      assert.ok(text.includes('官方菜市（种子）'))
      assert.ok(text.includes('官方商店（商品）'))
      assert.ok(text.includes('星布终端（菜价/种子/商店）'))
      assert.ok(text.includes('当前绑定不含种子权限'))
      assert.ok(text.includes('小麦'))
      assert.ok(text.includes('小麦种子'))
      assert.ok(text.includes('木椅'))
      // xbgdtool 的菜价/种子/商店计数。
      const xbgdtool = modal().querySelector('[data-hx-target="xbgdtool"]')
      assert.ok(textOf(xbgdtool.innerHTML).includes('菜价'))
      assert.ok(textOf(xbgdtool.innerHTML).includes('种子'))
      assert.ok(textOf(xbgdtool.innerHTML).includes('商店'))
      // 校验框：仅可用目标，默认全选，不可用禁用。
      assert.equal(modal().querySelector('[data-hx-target-checkbox="official-crops"]').checked, true)
      assert.equal(modal().querySelector('[data-hx-target-checkbox="official-goods"]').checked, true)
      assert.equal(modal().querySelector('[data-hx-target-checkbox="xbgdtool"]').checked, true)
      assert.equal(
        modal().querySelector('[data-hx-target-checkbox="official-seeds"]'),
        null,
        '不可用目标不提供复选框',
      )
      // 其余预览字段。
      assert.ok(text.includes('VISIT-1234'))
      assert.ok(text.includes('包含星空码'))
      assert.ok(text.includes('星光小站'))
      assert.ok(text.includes('部分作物未包含在内'))
      assert.ok(text.includes('草莓'))
      assert.ok(text.includes('作物未解锁'))
      assert.ok(text.includes('发布后内容将在市集中公开可见'))
      assert.ok(text.includes('方案有效期'))
      assert.equal(modal().querySelector('[data-hx-publish-confirm]').disabled, false)

      // 关闭按钮关闭弹窗。
      await dom.click(h.container, '[data-hx-publish-close="true"]')
      assert.equal(modal(), null)

      // 预览错误：保持弹窗、显示可读错误、重试后成功。
      let errorCalls = 0
      const errorApi = fakeApi({
        previewPublish: () => {
          errorCalls += 1
          if (errorCalls === 1) return { ok: false, error: { kind: 'server', message: '服务器繁忙，请稍后再试' } }
          return { ok: true, data: PREVIEW, fromCache: false }
        },
      })
      const h2 = await dom.mount({ active: true, api: errorApi.api, initialState: loadedState() })
      await dom.click(h2.container, '[data-hx-publish-open="true"]')
      const m2 = () => h2.container.querySelector('[data-hx-publish-modal="true"]')
      assert.ok(m2())
      assert.ok(textOf(m2().innerHTML).includes('服务器繁忙，请稍后再试'))
      assert.equal(errorCalls, 1)
      await dom.click(h2.container, '[data-hx-preview-retry="true"]')
      assert.equal(errorCalls, 2)
      assert.ok(m2().querySelector('[data-hx-target="official-crops"]'))
      assert.equal(m2().querySelector('[data-hx-publish-confirm]').disabled, false)

      // Escape 关闭预览弹窗。
      await dom.run(() => {
        window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })
      assert.equal(m2(), null)
    })

    const previewLogs = logLines(lines, 'market.view.preview')
    assert.ok(previewLogs.some((line) => line.includes('outcome=ok availableTargets=3 skipped=1')))
    assert.ok(previewLogs.some((line) => line.includes('outcome=error')))
    for (const line of lines) {
      assert.equal(line.includes('plan-secret-1'), false, '日志不含 planId')
      assert.equal(line.includes('VISIT-1234'), false, '日志不含星空码')
      assert.equal(line.includes('服务器繁忙'), false, '日志不含原始错误文本')
    }
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：确认按钮禁用规则、发布调用参数、发布中禁用、结果 success/failed/unknown 展示且 unknown 绝不标成功', async () => {
  const dom = await setupDom({ intervalCapture: true })
  try {
    let resolvePublish
    const pending = new Promise((resolve) => {
      resolvePublish = resolve
    })
    const { api, calls } = fakeApi({
      publish: () => pending,
    })
    const lines = await captureLogs(async () => {
      const h = await dom.mount({
        active: true,
        api,
        initialState: previewState({ selectedTargets: ['official-crops', 'official-goods', 'xbgdtool'] }),
      })
      const modal = () => h.container.querySelector('[data-hx-publish-modal="true"]')
      const confirm = () => modal().querySelector('[data-hx-publish-confirm]')
      assert.ok(modal())
      assert.equal(confirm().disabled, false)

      // 取消全部可用目标 → 确认禁用；再勾回 xbgdtool → 可用。
      await dom.click(h.container, '[data-hx-target-checkbox="official-crops"]')
      assert.equal(confirm().disabled, false)
      await dom.click(h.container, '[data-hx-target-checkbox="official-goods"]')
      assert.equal(modal().querySelector('[data-hx-target-checkbox="official-goods"]').disabled, false)
      await dom.click(h.container, '[data-hx-target-checkbox="xbgdtool"]')
      assert.equal(confirm().disabled, true)
      await dom.click(h.container, '[data-hx-target-checkbox="xbgdtool"]')
      assert.equal(confirm().disabled, false)
      assert.equal(calls.filter(([name]) => name === 'publish').length, 0)

      // 仅发布选中的 xbgdtool；发布中确认按钮禁用。
      await dom.click(h.container, '[data-hx-publish-confirm="true"]')
      assert.deepEqual(calls.at(-1), ['publish', { planId: 'plan-secret-1', targets: ['xbgdtool'] }])
      assert.equal(confirm().disabled, true)
      assert.ok(textOf(modal().innerHTML).includes('正在发布'))

      await dom.run(() => {
        resolvePublish({ ok: true, data: { results: RESULTS }, fromCache: false })
      })
      // 部分失败/未知：全部结果保留，独立状态标签。
      for (const id of ['official-crops', 'official-goods', 'xbgdtool']) {
        assert.ok(modal().querySelector(`[data-hx-publish-result="${id}"]`), `结果 ${id}`)
      }
      const success = modal().querySelector('[data-hx-publish-result="official-crops"]')
      const failed = modal().querySelector('[data-hx-publish-result="official-goods"]')
      const unknown = modal().querySelector('[data-hx-publish-result="xbgdtool"]')
      assert.equal(success.getAttribute('data-hx-result-status'), 'success')
      assert.ok(textOf(success.innerHTML).includes('成功'))
      assert.ok(textOf(success.innerHTML).includes('已发布'))
      assert.ok(textOf(success.innerHTML).includes('菜价 1'))
      assert.equal(failed.getAttribute('data-hx-result-status'), 'failed')
      assert.ok(textOf(failed.innerHTML).includes('失败'))
      assert.ok(textOf(failed.innerHTML).includes('超时，请稍后重试'))
      assert.equal(unknown.getAttribute('data-hx-result-status'), 'unknown')
      assert.ok(textOf(unknown.innerHTML).includes('结果未知'))
      assert.ok(textOf(unknown.innerHTML).includes('可能已公开'))
      assert.ok(textOf(unknown.innerHTML).includes('remote-1'))
      assert.equal(textOf(unknown.innerHTML).includes('成功'), false, 'unknown 绝不标注成功')
      // 重试入口与警告。
      assert.ok(textOf(modal().innerHTML).includes('重试可能重复公开'))
      assert.ok(modal().querySelector('[data-hx-publish-retry="true"]'))
      assert.equal(confirm().disabled, true, '结果阶段不能直接重复确认发布')
    })

    const publishLogs = logLines(lines, 'market.view.publish')
    assert.ok(publishLogs.some((line) => line.includes('phase=confirm') && line.includes('targets=xbgdtool')))
    assert.ok(publishLogs.some((line) => line.includes('phase=result') && line.includes('outcome=partial')))
    assert.ok(publishLogs.some((line) => line.includes('official-crops:success') && line.includes('xbgdtool:unknown')))
    assert.ok(publishLogs.some((line) => line.includes('phase=result') && line.includes('statuses=')))
    for (const line of lines) {
      assert.equal(line.includes('plan-secret-1'), false)
      assert.equal(line.includes('remote-1'), false, '日志不含远端 ID')
      assert.equal(line.includes('超时，请稍后重试'), false, '日志不含结果消息文本')
    }
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：重试只发送 failed/unknown 目标且同 planId、带重复公开警告；冲突/认证/无效 envelope 错误处理', async () => {
  const dom = await setupDom({ intervalCapture: true })
  try {
    const resultsState = previewState({
      status: 'results',
      results: RESULTS,
      selectedTargets: ['official-crops', 'official-goods', 'xbgdtool'],
      publishing: false,
    })
    const retried = await fakeApi({
      publish: () => ({ ok: true, data: { results: [{ id: 'official-goods', label: '官方商店（商品）', status: 'success', message: '已发布' }] }, fromCache: false }),
    })
    const lines = await captureLogs(async () => {
      const h = await dom.mount({ active: true, api: retried.api, initialState: resultsState })
      const modal = () => h.container.querySelector('[data-hx-publish-modal="true"]')
      assert.ok(textOf(modal().innerHTML).includes('重试可能重复公开'))
      await dom.click(h.container, '[data-hx-publish-retry="true"]')
      assert.deepEqual(retried.calls.at(-1), [
        'publish',
        { planId: 'plan-secret-1', targets: ['official-goods', 'xbgdtool'] },
      ])
      // 合并结果保留其余目标；官方商店从 failed 变 success，星布终端仍 unknown。
      assert.equal(modal().querySelector('[data-hx-publish-result="official-goods"]').getAttribute('data-hx-result-status'), 'success')
      assert.equal(modal().querySelector('[data-hx-publish-result="xbgdtool"]').getAttribute('data-hx-result-status'), 'unknown')
      assert.equal(modal().querySelector('[data-hx-publish-result="official-crops"]').getAttribute('data-hx-result-status'), 'success')

      // 冲突：发布调用失败 → 数据已变化/方案过期 + 重新预览按钮。
      const conflictState = previewState({ selectedTargets: ['official-crops'] })
      const conflictApi = fakeApi({
        publish: () => ({ ok: false, error: { kind: 'conflict', message: '市集数据已变化，方案已过期' } }),
        previewPublish: () => ({ ok: true, data: PREVIEW, fromCache: false }),
      })
      const h2 = await dom.mount({ active: true, api: conflictApi.api, initialState: conflictState })
      await dom.click(h2.container, '[data-hx-publish-confirm="true"]')
      const m2 = () => h2.container.querySelector('[data-hx-publish-modal="true"]')
      assert.ok(m2(), '冲突后弹窗保留')
      assert.ok(textOf(m2().innerHTML).includes('市集数据已变化'))
      assert.ok(textOf(m2().innerHTML).includes('重新预览'))
      assert.ok(m2().querySelector('[data-hx-repreview="true"]'))
      assert.equal(conflictApi.calls.filter(([name]) => name === 'previewPublish').length, 0)
      await dom.click(h2.container, '[data-hx-repreview="true"]')
      assert.equal(conflictApi.calls.filter(([name]) => name === 'previewPublish').length, 1)
      assert.equal(m2().querySelector('[data-hx-publish-result="official-crops"]'), null, '重新预览清空旧结果')

      // 认证错误：关闭弹窗并展示认证卡（过期文案）。
      const authApi = fakeApi({
        publish: () => ({ ok: false, error: { kind: 'auth', message: '登录态已过期', reason: 'expired' } }),
      })
      const h3 = await dom.mount({ active: true, api: authApi.api, initialState: previewState({ selectedTargets: ['official-crops'] }) })
      await dom.click(h3.container, '[data-hx-publish-confirm="true"]')
      assert.equal(h3.container.querySelector('[data-hx-publish-modal="true"]'), null)
      assert.match(h3.container.outerHTML, /data-hx-auth-card="expired"/)

      // 无效 envelope：可读错误，不渲染任何成功/结果伪造。
      const invalidApi = fakeApi({
        publish: () => ({ ok: false, error: { kind: 'invalid', message: '返回数据格式不正确' } }),
      })
      const h4 = await dom.mount({ active: true, api: invalidApi.api, initialState: previewState({ selectedTargets: ['official-crops'] }) })
      await dom.click(h4.container, '[data-hx-publish-confirm="true"]')
      const m4 = () => h4.container.querySelector('[data-hx-publish-modal="true"]')
      assert.ok(m4())
      assert.ok(textOf(m4().innerHTML).includes('返回数据格式不正确'))
      assert.equal(m4().querySelector('[data-hx-publish-result]'), null)
      assert.equal(m4().querySelector('[data-hx-repreview="true"]'), null, '无效返回不是冲突，不显示方案过期')
    })

    const retryLogs = logLines(lines, 'market.view.retry')
    assert.ok(retryLogs.some((line) => line.includes('targets=official-goods,xbgdtool')))
    assert.ok(retryLogs.some((line) => line.includes('reason=failed')))
    const unknownRetry = retryLogs.find((line) => line.includes('reason=unknown'))
    assert.ok(unknownRetry)
    assert.ok(unknownRetry.includes('targets=xbgdtool'))
    assert.equal(unknownRetry.includes('official-goods'), false, 'unknown 日志只记录 unknown 子集')
    const publishLogs = logLines(lines, 'market.view.publish')
    assert.ok(publishLogs.some((line) => line.includes('phase=retry')))
    assert.ok(publishLogs.some((line) => line.includes('outcome=conflict')))
    assert.ok(publishLogs.some((line) => line.includes('outcome=invalid')))
    assert.ok(logLines(lines, 'market.view.auth_card').some((line) => line.includes('reason=expired')))
    for (const line of lines) {
      assert.equal(line.includes('plan-secret-1'), false)
      assert.equal(line.includes('VISIT-1234'), false)
    }
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：刷新日志区分 start/ok/error，刷新失败与降级加载使用 warn', async () => {
  const dom = await setupDom()
  try {
    let staleHome = true
    let failList = false
    const okResult = (data) => ({ ok: true, data, fromCache: false })
    const { api } = fakeApi({
      home: () => ({ ok: true, data: HOME, fromCache: staleHome }),
      list: (input) => {
        if (failList) return { ok: false, error: { kind: 'server', message: '刷新失败' } }
        if (input?.type === 'Goods') return okResult({ ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 2) })
        return okResult({ ...LIST, type: input?.type ?? 'Crop' })
      },
    })
    const entries = await captureLogEntries(async () => {
      const h = await dom.mount({ active: true, api })
      // 初次加载 home 为降级数据 → warn(stale)。
      staleHome = false
      await dom.click(h.container, '[data-hx-refresh="true"]')
      failList = true
      await dom.click(h.container, '[data-hx-refresh="true"]')
    })
    const staleLoad = entries.find(
      (entry) => entry.line.includes('event=market.view.load') && entry.line.includes('section=home outcome=stale'),
    )
    assert.ok(staleLoad, '降级加载写 load 日志')
    assert.equal(staleLoad.level, 'warn', '降级加载为 warn')
    const refreshLogs = entries.filter((entry) => entry.line.includes('event=market.view.refresh'))
    const startLogs = refreshLogs.filter((entry) => entry.line.includes('outcome=start'))
    const okLogs = refreshLogs.filter((entry) => entry.line.includes('outcome=ok'))
    const errorLogs = refreshLogs.filter((entry) => entry.line.includes('outcome=error'))
    assert.ok(startLogs.length > 0)
    assert.ok(okLogs.length > 0)
    assert.ok(errorLogs.length > 0)
    assert.ok(startLogs.every((entry) => entry.level === 'info'), '刷新开始为 info')
    assert.ok(okLogs.every((entry) => entry.level === 'info'), '刷新成功为 info')
    assert.ok(errorLogs.every((entry) => entry.level === 'warn'), '刷新失败为 warn')
    assert.ok(errorLogs.some((entry) => entry.line.includes('section=board')))
    assert.ok(errorLogs.some((entry) => entry.line.includes('section=shop')))
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：同键列表请求最新优先，旧响应先到被忽略，新请求照常发出并渲染', async () => {
  const dom = await setupDom()
  try {
    let resolveOld
    let resolveNew
    const oldPromise = new Promise((resolve) => {
      resolveOld = resolve
    })
    const newPromise = new Promise((resolve) => {
      resolveNew = resolve
    })
    let cropListCalls = 0
    const { api, calls } = fakeApi({
      list: (input) => {
        if (input?.type === 'Goods') {
          return { ok: true, data: { ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 2) }, fromCache: false }
        }
        if (input?.type === 'Crop') {
          cropListCalls += 1
          return cropListCalls === 1 ? oldPromise : newPromise
        }
        return { ok: true, data: { ...LIST, type: input?.type ?? 'Crop' }, fromCache: false }
      },
    })
    const lines = await captureLogs(async () => {
      const h = await dom.mount({ active: true, api, initialState: loadedState() })
      await dom.click(h.container, '[data-hx-option="1001"]')
      assert.deepEqual(calls.at(-1), ['list', { type: 'Crop', filterItemId: 1001 }])
      assert.ok(h.container.querySelector('[data-hx-list-loading="Crop"]'))
      await dom.click(h.container, '[data-hx-filter-clear="Crop"]')
      assert.equal(cropListCalls, 2, '同一看板旧列表请求未完成时仍发出新请求')
      assert.deepEqual(calls.at(-1), ['list', { type: 'Crop' }])

      await dom.run(() => {
        resolveOld({
          ok: true,
          data: { ...LIST, entries: LIST.entries.slice(0, 1) },
          fromCache: false,
        })
      })
      assert.equal(
        h.container.querySelectorAll('[data-hx-board="Crop"] [data-hx-entry]').length,
        10,
        '旧响应不覆盖当前列表',
      )
      assert.ok(h.container.querySelector('[data-hx-list-loading="Crop"]'), '等待新响应期间仍为加载态')

      await dom.run(() => {
        resolveNew({
          ok: true,
          data: { ...LIST, entries: LIST.entries.slice(0, 10) },
          fromCache: false,
        })
      })
      assert.equal(h.container.querySelectorAll('[data-hx-board="Crop"] [data-hx-entry]').length, 10)
      assert.equal(h.container.querySelector('[data-hx-list-loading="Crop"]'), null)
      assert.equal(h.container.querySelector('[data-hx-filter-clear="Crop"]'), null)
    })
    assert.equal(
      logLines(lines, 'market.view.load').filter(
        (line) => line.includes('section=board outcome=ok'),
      ).length,
      1,
      '旧响应不写成功日志',
    )
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('交互：同键选项请求最新优先，旧响应先到被忽略，新查询照常发出并渲染', async () => {
  const dom = await setupDom()
  try {
    let resolveOld
    let resolveNew
    const oldPromise = new Promise((resolve) => {
      resolveOld = resolve
    })
    const newPromise = new Promise((resolve) => {
      resolveNew = resolve
    })
    let cropOptionCalls = 0
    const { api, calls } = fakeApi({
      options: (input) => {
        if (input?.type === 'Goods') {
          return {
            ok: true,
            data: { ...OPTIONS, type: 'Goods', items: [{ itemId: '3001', name: '木椅' }] },
            fromCache: false,
          }
        }
        if (input?.type === 'Crop') {
          cropOptionCalls += 1
          return cropOptionCalls === 1 ? oldPromise : newPromise
        }
        return { ok: true, data: { ...OPTIONS, type: input?.type ?? 'Crop' }, fromCache: false }
      },
    })
    const lines = await captureLogs(async () => {
      const h = await dom.mount({ active: true, api, initialState: loadedState() })
      await dom.setInput(h.container, '[data-hx-options-input="Crop"]', '草')
      await dom.submit(h.container, '[data-hx-options-form="Crop"]')
      assert.deepEqual(calls.at(-1), ['options', { type: 'Crop', query: '草' }])
      assert.ok(h.container.querySelector('[data-hx-options-loading="Crop"]'))

      await dom.setInput(h.container, '[data-hx-options-input="Crop"]', '草莓')
      await dom.submit(h.container, '[data-hx-options-form="Crop"]')
      assert.equal(cropOptionCalls, 2, '旧选项请求未完成时新查询仍发出')
      assert.deepEqual(calls.at(-1), ['options', { type: 'Crop', query: '草莓' }])

      await dom.run(() => {
        resolveOld({
          ok: true,
          data: {
            ...OPTIONS,
            type: 'Crop',
            items: [{ itemId: '9001', name: '旧结果' }],
            offset: 0,
            hasMore: false,
          },
          fromCache: false,
        })
      })
      assert.equal(h.container.querySelector('[data-hx-option="9001"]'), null, '旧响应不渲染')
      assert.ok(h.container.querySelector('[data-hx-options-loading="Crop"]'), '等待新响应期间仍为加载态')

      await dom.run(() => {
        resolveNew({
          ok: true,
          data: {
            ...OPTIONS,
            type: 'Crop',
            items: [{ itemId: '1002', name: '草莓' }],
            offset: 0,
            hasMore: false,
          },
          fromCache: false,
        })
      })
      assert.equal(h.container.querySelector('[data-hx-option="9001"]'), null)
      assert.ok(h.container.querySelector('[data-hx-option="1002"]'))
      assert.equal(h.container.querySelector('[data-hx-options-loading="Crop"]'), null)
    })
    assert.equal(
      logLines(lines, 'market.view.load').filter(
        (line) => line.includes('section=options outcome=ok'),
      ).length,
      1,
      '旧响应不写成功日志',
    )
  } finally {
    await dom.unmountAll()
    dom.restore()
  }
})

test('SSR：看板 tablist 独立命名，页签 aria-controls 指向真实看板，不可用目标不使用 label', () => {
  const html = render({ api: fakeApi().api, active: false }, previewState())
  const window = new Window({ url: 'http://localhost/' })
  const doc = window.document
  doc.body.innerHTML = html
  const tablist = doc.querySelector('.pp-hx-tabs')
  assert.ok(tablist)
  assert.equal(tablist.getAttribute('role'), 'tablist')
  assert.ok(tablist.getAttribute('aria-label'))
  assert.notEqual(tablist.getAttribute('aria-label'), '市集板块', '内层看板 tablist 不与市集页签同名')
  for (const segment of ['Crop', 'Seed']) {
    const tab = doc.getElementById(`pp-hx-tab-${segment}`)
    assert.ok(tab)
    assert.equal(tab.getAttribute('role'), 'tab')
    const panelId = tab.getAttribute('aria-controls')
    assert.ok(panelId)
    const panel = doc.getElementById(panelId)
    assert.ok(panel, `${segment} 页签的 aria-controls 有真实目标`)
    assert.equal(panel.getAttribute('role'), 'tabpanel')
    assert.equal(panel.getAttribute('aria-labelledby'), `pp-hx-tab-${segment}`)
  }
  const unavailable = doc.querySelector('[data-hx-target="official-seeds"]')
  assert.ok(unavailable)
  assert.equal(unavailable.querySelector('label'), null, '不可用目标不套 label')
  assert.equal(unavailable.querySelector('input[type="checkbox"]'), null)
  const available = doc.querySelector('[data-hx-target="official-crops"]')
  assert.ok(available)
  assert.ok(available.querySelector('label'), '可用目标仍由 label 包裹复选框')
  assert.ok(available.querySelector('input[type="checkbox"]'))
})

test('SSR：预览加载/错误/发布中/结果/冲突与认证卡状态均可由 initialState 直接渲染', () => {
  const base = previewState()
  const renderPublish = (publishSeed, extra = {}) => {
    const state = previewState(publishSeed, extra)
    return render({}, state)
  }
  const loading = render({}, {
    ...loadedState(),
    publish: fmt.initialPublishState({ open: true, status: 'loading' }),
  })
  assert.ok(textOf(loading).includes('正在生成发布预览'))
  assert.ok(loading.includes('data-hx-publish-modal="true"'))

  const previewError = renderPublish({
    status: 'preview-error',
    previewError: { kind: 'server', message: '暂时无法生成预览' },
  })
  assert.ok(textOf(previewError).includes('暂时无法生成预览'))
  assert.ok(previewError.includes('data-hx-preview-retry="true"'))

  const publishing = renderPublish({
    status: 'publishing',
    publishing: true,
    selectedTargets: ['official-crops'],
  })
  const pubConfirm = publishing.match(/<button[^>]*data-hx-publish-confirm[^>]*>/)?.[0] ?? ''
  assert.ok(pubConfirm.includes('disabled'))

  const results = renderPublish({ status: 'results', results: RESULTS, selectedTargets: [] })
  assert.ok(textOf(results).includes('结果未知'))
  assert.equal(results.includes('data-hx-publish-retry="true"'), true)

  const conflict = renderPublish({
    status: 'error',
    publishError: { kind: 'conflict', message: '市集数据已变化' },
  })
  assert.ok(conflict.includes('data-hx-repreview="true"'))
  assert.ok(textOf(conflict).includes('重新预览'))

  const invalid = renderPublish({
    status: 'error',
    publishError: { kind: 'invalid', message: '返回数据格式不正确' },
  })
  assert.equal(invalid.includes('data-hx-repreview="true"'), false)

  // 预览结果内不可用目标没有可用复选框，只有原因。
  const noAvailableState = previewState({ selectedTargets: [] }, {})
  const noAvailable = render({}, {
    ...noAvailableState,
    publish: {
      ...noAvailableState.publish,
      preview: {
        ...PREVIEW,
        targets: PREVIEW.targets.map((target) => ({ ...target, available: false, reason: '暂不可用' })),
      },
    },
  })
  assert.ok(textOf(noAvailable).includes('暂不可用'))
  assert.ok(noAvailable.match(/<button[^>]*data-hx-publish-confirm[^>]*>/)?.[0].includes('disabled'))
})
