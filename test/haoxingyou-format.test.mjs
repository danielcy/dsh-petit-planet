// Behaviour checks for the 好星友市集 pure state machine and helpers.
//
// haoxingyou-format.ts is bundled to a temporary ESM file with esbuild; no
// React, network or clock is involved.
//
// Run with: node --test test/haoxingyou-format.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.haoxingyou-format-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/views/haoxingyou-format.ts')],
  outfile: join(tmpDir, 'haoxingyou-format.mjs'),
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const fmt = await import(pathToFileURL(join(tmpDir, 'haoxingyou-format.mjs')).href)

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
  visitCode: index % 2 === 0 ? { available: true, code: `CODE-${index}`, remainSeconds: 1800 } : { available: false, code: null, remainSeconds: 0 },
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
}

const ok = (data, fromCache = false) => ({ ok: true, data, fromCache })
const fail = (kind, extra = {}) => ({ ok: false, error: { kind, message: `${kind} 错误`, ...extra } })

function stateWithHome(home = HOME, extra = {}) {
  return fmt.initialHaoxingyouState({
    home: { data: home, status: 'ready', stale: false, receivedAt: Date.parse(HOME.meta.fetchedAt) },
    lastSuccessAt: home.meta.fetchedAt,
    ...extra,
  })
}

function loadBoard(state, target, data) {
  let next = fmt.reduceHaoxingyou(state, { type: 'load/start', target, reqId: 1, at: 0 })
  next = fmt.reduceHaoxingyou(next, { type: 'load/result', target, reqId: 1, at: 0, result: ok(data) })
  return next
}

function loadedCrop(extra = {}) {
  let state = stateWithHome(HOME, extra)
  state = loadBoard(state, 'list:Crop', LIST)
  state = loadBoard(state, 'options:Crop', OPTIONS)
  return state
}

// ---------------------------------------------------------------------------
// Initial state / seed
// ---------------------------------------------------------------------------

test('初始状态 SSR 安全：home 未加载、默认 Crop、三块看板独立、发布关闭', () => {
  const state = fmt.initialHaoxingyouState()
  assert.equal(state.home.status, 'idle')
  assert.equal(state.home.data, null)
  assert.equal(state.home.loading, false)
  assert.equal(state.marketSegment, 'Crop')
  assert.equal(state.boards.Crop.listStatus, 'idle')
  assert.equal(state.boards.Crop.optionsStatus, 'idle')
  assert.equal(state.boards.Seed.listStatus, 'idle')
  assert.equal(state.shop.listStatus, 'idle')
  assert.deepEqual(state.boards.Crop.optionsHistory, [])
  assert.equal(state.auth.shown, false)
  assert.equal(state.copy.outcome, 'idle')
  assert.equal(state.publish.open, false)
  assert.equal(state.publish.status, 'closed')
  assert.deepEqual(state.imageFallback, {})
  assert.deepEqual(state.requests, {})
})

test('initialState 允许注入已加载的 home/看板和认证卡，用于 SSR 与续接', () => {
  const state = fmt.initialHaoxingyouState({
    home: { data: HOME, stale: false },
    boards: { Crop: { list: LIST, listStatus: 'ready' } },
    marketSegment: 'Seed',
    auth: { shown: true, reason: 'expired' },
  })
  assert.equal(state.home.status, 'ready')
  assert.equal(state.home.data.player.nickname, '星友甲')
  assert.equal(state.boards.Crop.listStatus, 'ready')
  assert.equal(state.boards.Seed.listStatus, 'idle')
  assert.equal(state.marketSegment, 'Seed')
  assert.equal(state.auth.shown, true)
  assert.equal(state.auth.reason, 'expired')
  assert.equal(state.auth.hasStale, false)
})

// ---------------------------------------------------------------------------
// Home loads, auth and stale handling
// ---------------------------------------------------------------------------

test('home 加载成功：记录数据、刷新时间，并让未载入的看板保持闲置', () => {
  let state = fmt.initialHaoxingyouState()
  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'home', reqId: 1, at: 1000 })
  assert.equal(state.home.loading, true)
  assert.equal(state.home.status, 'loading')
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'home',
    reqId: 1,
    at: 2000,
    result: ok(HOME),
  })
  assert.equal(state.home.loading, false)
  assert.equal(state.home.status, 'ready')
  assert.equal(state.home.stale, false)
  assert.equal(state.home.data.player.nickname, '星友甲')
  assert.equal(state.lastSuccessAt, HOME.meta.fetchedAt)
  assert.equal(state.home.receivedAt, 2000)
  assert.equal(state.boards.Crop.listStatus, 'idle')
  assert.equal(state.shop.listStatus, 'idle')
})

test('乱序响应被丢弃：只有最新 reqId 的结果生效', () => {
  let state = fmt.initialHaoxingyouState()
  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'home', reqId: 1, at: 0 })
  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'home', reqId: 2, at: 0 })
  const newer = { ...HOME, player: { ...HOME.player, nickname: '新星友' } }
  state = fmt.reduceHaoxingyou(state, { type: 'load/result', target: 'home', reqId: 2, at: 5, result: ok(newer) })
  state = fmt.reduceHaoxingyou(state, { type: 'load/result', target: 'home', reqId: 1, at: 6, result: ok(HOME) })
  assert.equal(state.home.data.player.nickname, '新星友')
})

test('缓存回退（ok+stale+auth warning）：显示认证卡并保留旧数据', () => {
  const cached = {
    ...HOME,
    meta: {
      fetchedAt: '2026-12-24T09:00:00.000Z',
      stale: true,
      warnings: [{ kind: 'auth', message: '登录态已过期', reason: 'expired' }],
    },
  }
  let state = stateWithHome(HOME)
  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'home', reqId: 3, at: 0 })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'home',
    reqId: 3,
    at: 0,
    result: { ok: true, data: cached, fromCache: true },
  })
  assert.equal(state.home.status, 'stale')
  assert.equal(state.home.stale, true)
  assert.equal(state.home.data.player.nickname, '星友甲')
  assert.equal(state.auth.shown, true)
  assert.equal(state.auth.reason, 'expired')
  assert.equal(state.auth.hasStale, true)
  assert.equal(state.lastSuccessAt, '2026-12-24T09:00:00.000Z')
})

test('auth 信封错误：无旧数据时卡片 hasStale=false，有旧数据时保留并标记可能过期', () => {
  let fresh = fmt.initialHaoxingyouState()
  fresh = fmt.reduceHaoxingyou(fresh, { type: 'load/start', target: 'home', reqId: 1, at: 0 })
  fresh = fmt.reduceHaoxingyou(fresh, {
    type: 'load/result',
    target: 'home',
    reqId: 1,
    at: 0,
    result: fail('auth', { reason: 'unbound' }),
  })
  assert.equal(fresh.home.status, 'error')
  assert.equal(fresh.home.data, null)
  assert.equal(fresh.auth.shown, true)
  assert.equal(fresh.auth.reason, 'unbound')
  assert.equal(fresh.auth.hasStale, false)

  let old = stateWithHome(HOME)
  old = fmt.reduceHaoxingyou(old, { type: 'load/start', target: 'home', reqId: 2, at: 0 })
  old = fmt.reduceHaoxingyou(old, {
    type: 'load/result',
    target: 'home',
    reqId: 2,
    at: 0,
    result: fail('auth', { reason: 'incomplete' }),
  })
  assert.equal(old.home.data.player.nickname, '星友甲')
  assert.equal(old.home.status, 'stale')
  assert.equal(old.home.stale, true)
  assert.equal(old.auth.shown, true)
  assert.equal(old.auth.reason, 'incomplete')
  assert.equal(old.auth.hasStale, true)
  assert.equal(old.lastSuccessAt, HOME.meta.fetchedAt)
})

test('广义看板 auth 错误也会抬起认证卡；一次实时 home 成功会清掉旧卡', () => {
  let state = stateWithHome(HOME)
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/start',
    target: 'list:Crop',
    reqId: 1,
    at: 0,
  })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'list:Crop',
    reqId: 1,
    at: 0,
    result: fail('auth', { reason: 'expired' }),
  })
  assert.equal(state.auth.shown, true)
  assert.equal(state.auth.reason, 'expired')
  assert.equal(state.auth.hasStale, true)
  assert.equal(state.boards.Crop.listStatus, 'error')

  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'home', reqId: 2, at: 0 })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'home',
    reqId: 2,
    at: 0,
    result: ok({ ...HOME, meta: { ...META, fetchedAt: '2026-12-25T10:00:00.000Z' } }),
  })
  assert.equal(state.auth.shown, false)
  assert.equal(state.auth.reason, null)
})

test('列表与选项失败保留旧的成功显示，并分别标记 stale/error', () => {
  let state = loadedCrop()
  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'list:Crop', reqId: 9, at: 0 })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'list:Crop',
    reqId: 9,
    at: 0,
    result: fail('unavailable'),
  })
  assert.equal(state.boards.Crop.listStatus, 'stale')
  assert.equal(state.boards.Crop.list.entries.length, 12)
  assert.equal(state.boards.Crop.listError.kind, 'unavailable')
  assert.equal(state.boards.Crop.listStale, true)

  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'options:Crop', reqId: 10, at: 0 })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'options:Crop',
    reqId: 10,
    at: 0,
    result: fail('invalid'),
  })
  assert.equal(state.boards.Crop.optionsStatus, 'stale')
  assert.equal(state.boards.Crop.options.items.length, 1)
  assert.equal(state.boards.Crop.optionsError.kind, 'invalid')

  // 其它板块完全没被这次失败影响。
  assert.equal(state.boards.Seed.optionsStatus, 'idle')
  assert.equal(state.shop.optionsStatus, 'idle')
  assert.equal(state.home.data.player.nickname, '星友甲')
})

// ---------------------------------------------------------------------------
// Segments, filters, paging
// ---------------------------------------------------------------------------

test('Crop/Seed 独立：切换段不重置状态，各段查询/筛选/页互不串扰', () => {
  let state = loadedCrop()
  state = fmt.reduceHaoxingyou(state, { type: 'segment/select', segment: 'Seed' })
  assert.equal(state.marketSegment, 'Seed')
  assert.equal(state.boards.Crop.list.entries.length, 12)
  assert.equal(state.boards.Seed.listStatus, 'idle')

  state = fmt.reduceHaoxingyou(state, { type: 'filter/query-draft', segment: 'Seed', draft: '麦' })
  assert.equal(state.boards.Seed.optionsQueryDraft, '麦')
  assert.equal(state.boards.Crop.optionsQueryDraft, '')
  state = fmt.reduceHaoxingyou(state, { type: 'filter/query-submit', segment: 'Seed', query: ' 麦 ' })
  assert.equal(state.boards.Seed.optionsQuery, '麦')
  assert.equal(state.boards.Seed.optionsOffset, 0)
  assert.equal(state.boards.Seed.optionsPage, 0)
  assert.deepEqual(state.boards.Seed.optionsHistory, [])
  assert.equal(state.boards.Seed.options, null)
  assert.equal(state.boards.Crop.optionsQuery, '')

  state = fmt.reduceHaoxingyou(state, { type: 'filter/item', segment: 'Seed', itemId: 2001, name: '小麦种子' })
  assert.equal(state.boards.Seed.filterItemId, 2001)
  assert.equal(state.boards.Seed.filterName, '小麦种子')
  assert.equal(state.boards.Crop.filterItemId, null)

  state = fmt.reduceHaoxingyou(state, { type: 'filter/query-clear', segment: 'Seed' })
  assert.equal(state.boards.Seed.optionsQuery, '')
  assert.equal(state.boards.Seed.optionsQueryDraft, '')
  state = fmt.reduceHaoxingyou(state, { type: 'filter/item-clear', segment: 'Seed' })
  assert.equal(state.boards.Seed.filterItemId, null)
  assert.equal(state.boards.Seed.filterName, null)
  // 切回 Crop：原有内容原样保留。
  state = fmt.reduceHaoxingyou(state, { type: 'segment/select', segment: 'Crop' })
  assert.equal(state.boards.Crop.optionsQuery, '')
  assert.equal(state.boards.Crop.list.entries.length, 12)
})

test('选项翻页使用 API 返回的 offset/hasMore，并维护历史栈', () => {
  let state = loadedCrop()
  // Crop options 当前第 0 页，响应给出 offset=10 且 hasMore。
  assert.equal(state.boards.Crop.optionsNextOffset, 10)
  state = fmt.reduceHaoxingyou(state, { type: 'options/page', segment: 'Crop', direction: 'next' })
  assert.equal(state.boards.Crop.optionsOffset, 10)
  assert.equal(state.boards.Crop.optionsPage, 1)
  assert.deepEqual(state.boards.Crop.optionsHistory, [0])
  assert.equal(state.boards.Crop.optionsNextOffset, null)

  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'options:Crop', reqId: 5, at: 0 })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'options:Crop',
    reqId: 5,
    at: 0,
    result: ok({
      ...OPTIONS,
      items: [{ itemId: '1002', name: '草莓' }],
      offset: 20,
      hasMore: false,
    }),
  })
  assert.equal(state.boards.Crop.options.items[0].name, '草莓')
  assert.equal(state.boards.Crop.optionsNextOffset, null)

  state = fmt.reduceHaoxingyou(state, { type: 'options/page', segment: 'Crop', direction: 'prev' })
  assert.equal(state.boards.Crop.optionsOffset, 0)
  assert.equal(state.boards.Crop.optionsPage, 0)
  assert.deepEqual(state.boards.Crop.optionsHistory, [])
  // 第一页不能继续向前。
  state = fmt.reduceHaoxingyou(state, { type: 'options/page', segment: 'Crop', direction: 'prev' })
  assert.equal(state.boards.Crop.optionsPage, 0)
  assert.equal(state.boards.Crop.optionsOffset, 0)
})

test('未加载完 nextOffset 时禁止继续向后翻页', () => {
  let state = loadedCrop()
  state = fmt.reduceHaoxingyou(state, { type: 'options/page', segment: 'Crop', direction: 'next' })
  const blocked = fmt.reduceHaoxingyou(state, { type: 'options/page', segment: 'Crop', direction: 'next' })
  assert.equal(blocked.boards.Crop.optionsPage, 1)
  assert.equal(blocked.boards.Crop.optionsOffset, 10)
})

test('列表客户端分页每页 10 条；筛选/刷新后保持页号在有效范围', () => {
  assert.equal(fmt.LIST_PAGE_SIZE, 10)
  assert.equal(fmt.pageCount(12), 2)
  assert.equal(fmt.pageCount(0), 1)
  assert.equal(fmt.pageEntries(LIST.entries, 0).length, 10)
  assert.equal(fmt.pageEntries(LIST.entries, 1).length, 2)
  assert.equal(fmt.pageEntries(LIST.entries, 9).length, 2)

  let state = loadedCrop()
  state = fmt.reduceHaoxingyou(state, { type: 'board/list-page', segment: 'Crop', page: 1 })
  assert.equal(state.boards.Crop.listPage, 1)
  // 换成只有 3 条的新列表后，页号被夹回有效范围。
  state = fmt.reduceHaoxingyou(state, { type: 'load/start', target: 'list:Crop', reqId: 2, at: 0 })
  state = fmt.reduceHaoxingyou(state, {
    type: 'load/result',
    target: 'list:Crop',
    reqId: 2,
    at: 0,
    result: ok({ ...LIST, entries: LIST.entries.slice(0, 3) }),
  })
  assert.equal(state.boards.Crop.listPage, 0)
  // 选择筛选后页号归零。
  state = fmt.reduceHaoxingyou(state, { type: 'filter/item', segment: 'Crop', itemId: 1001, name: '小麦' })
  state = fmt.reduceHaoxingyou(state, { type: 'board/list-page', segment: 'Crop', page: 1 })
  assert.equal(state.boards.Crop.listPage, 0)
})

test('商店 Goods 看板与菜市 Crop/Seed 状态完全独立', () => {
  let state = loadedCrop()
  const shopList = { ...LIST, type: 'Goods', entries: LIST.entries.slice(0, 2) }
  state = loadBoard(state, 'list:Goods', shopList)
  state = loadBoard(state, 'options:Goods', {
    ...OPTIONS,
    type: 'Goods',
    items: [{ itemId: '3001', name: '木椅' }],
  })
  state = fmt.reduceHaoxingyou(state, { type: 'filter/item', segment: 'Goods', itemId: 3001, name: '木椅' })
  state = fmt.reduceHaoxingyou(state, { type: 'options/page', segment: 'Goods', direction: 'next' })
  assert.equal(state.shop.filterItemId, 3001)
  assert.equal(state.shop.optionsPage, 1)
  assert.equal(state.boards.Crop.filterItemId, null)
  assert.equal(state.boards.Crop.optionsPage, 0)
  assert.equal(state.boards.Seed.filterItemId, null)
  assert.equal(state.shop.list.entries.length, 2)
  assert.equal(state.boards.Crop.list.entries.length, 12)
})

// ---------------------------------------------------------------------------
// Preview / publish / retry
// ---------------------------------------------------------------------------

function previewOpen(state = stateWithHome(HOME)) {
  let next = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 10, reset: true })
  next = fmt.reduceHaoxingyou(next, { type: 'preview/result', reqId: 10, at: 0, result: ok(PREVIEW) })
  return next
}

test('预览成功后所有可用目标默认全选，不可用目标不选且保留原因', () => {
  let state = stateWithHome(HOME)
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 10, reset: true })
  assert.equal(state.publish.open, true)
  assert.equal(state.publish.status, 'loading')
  state = fmt.reduceHaoxingyou(state, { type: 'preview/result', reqId: 10, at: 0, result: ok(PREVIEW) })
  assert.equal(state.publish.status, 'preview')
  assert.deepEqual(state.publish.selectedTargets, ['official-crops', 'official-goods', 'xbgdtool'])
  assert.equal(state.publish.preview.targets.find((t) => t.id === 'official-seeds').available, false)
  assert.equal(state.publish.previewError, null)
})

test('预览失败保持弹窗打开并可重试；旧 reqId 不覆盖', () => {
  let state = stateWithHome(HOME)
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 10, reset: true })
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 11, reset: false })
  state = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 10,
    at: 0,
    result: ok(PREVIEW),
  })
  assert.equal(state.publish.status, 'loading')
  state = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 11,
    at: 0,
    result: fail('server'),
  })
  assert.equal(state.publish.open, true)
  assert.equal(state.publish.status, 'preview-error')
  assert.equal(state.publish.previewError.kind, 'server')
})

test('预览 auth 错误：关闭弹窗并抬起认证卡', () => {
  let state = stateWithHome(HOME)
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 10, reset: true })
  state = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 10,
    at: 0,
    result: fail('auth', { reason: 'expired' }),
  })
  assert.equal(state.publish.open, false)
  assert.equal(state.publish.status, 'closed')
  assert.equal(state.auth.shown, true)
  assert.equal(state.auth.reason, 'expired')
})

test('取消勾选可用目标；不可用目标不可勾选；发布中不可改选', () => {
  let state = previewOpen()
  state = fmt.reduceHaoxingyou(state, { type: 'publish/toggle-target', target: 'xbgdtool' })
  assert.deepEqual(state.publish.selectedTargets, ['official-crops', 'official-goods'])
  state = fmt.reduceHaoxingyou(state, { type: 'publish/toggle-target', target: 'official-seeds' })
  assert.deepEqual(state.publish.selectedTargets, ['official-crops', 'official-goods'])
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/start',
    reqId: 20,
    targets: ['official-crops', 'official-goods'],
  })
  state = fmt.reduceHaoxingyou(state, { type: 'publish/toggle-target', target: 'official-crops' })
  assert.deepEqual(state.publish.selectedTargets, ['official-crops', 'official-goods'])
  // 没有可用目标时不能开始发布。
  let empty = fmt.initialHaoxingyouState({
    publish: {
      open: true,
      status: 'preview',
      preview: PREVIEW,
      selectedTargets: [],
    },
  })
  const after = fmt.reduceHaoxingyou(empty, { type: 'publish/start', reqId: 21, targets: [] })
  assert.equal(after.publish.status, 'preview')
  assert.equal(after.publish.publishing, false)
})

test('发布结果 success/failed/unknown 全量保留；unknown 不混为成功', () => {
  let state = previewOpen()
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/start',
    reqId: 20,
    targets: ['official-crops', 'official-goods', 'xbgdtool'],
  })
  assert.equal(state.publish.status, 'publishing')
  assert.equal(state.publish.publishing, true)
  const results = [
    { id: 'official-crops', label: '官方菜市（作物）', status: 'success', message: '已发布', counts: { prices: 1, seeds: 0, shop: 0 } },
    { id: 'official-goods', label: '官方商店（商品）', status: 'failed', message: '超时' },
    { id: 'xbgdtool', label: '星布终端（菜价/种子/商店）', status: 'unknown', message: '结果未知' },
  ]
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/result',
    reqId: 20,
    at: 0,
    result: ok({ results }),
  })
  assert.equal(state.publish.status, 'results')
  assert.equal(state.publish.publishing, false)
  assert.deepEqual(state.publish.results.map((r) => r.status), ['success', 'failed', 'unknown'])
  assert.deepEqual(fmt.retryableResultIds(state.publish.results), ['official-goods', 'xbgdtool'])
})

test('重试只发送 failed/unknown 目标，并与既有成功结果合并', () => {
  let state = previewOpen()
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/start',
    reqId: 20,
    targets: ['official-crops', 'official-goods', 'xbgdtool'],
  })
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/result',
    reqId: 20,
    at: 0,
    result: ok({
      results: [
        { id: 'official-crops', label: '官方菜市（作物）', status: 'success', message: '已发布' },
        { id: 'official-goods', label: '官方商店（商品）', status: 'failed', message: '超时' },
        { id: 'xbgdtool', label: '星布终端', status: 'unknown', message: '结果未知' },
      ],
    }),
  })
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/start',
    reqId: 21,
    targets: ['official-goods', 'xbgdtool'],
    retry: true,
  })
  assert.equal(state.publish.status, 'publishing')
  assert.deepEqual(state.publish.retryTargets, ['official-goods', 'xbgdtool'])
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/result',
    reqId: 21,
    at: 0,
    result: ok({
      results: [
        { id: 'official-goods', label: '官方商店（商品）', status: 'success', message: '补发成功' },
        { id: 'xbgdtool', label: '星布终端', status: 'failed', message: '仍然失败' },
      ],
    }),
  })
  assert.deepEqual(state.publish.results.map((r) => [r.id, r.status]), [
    ['official-crops', 'success'],
    ['official-goods', 'success'],
    ['xbgdtool', 'failed'],
  ])
  assert.equal(state.publish.status, 'results')
  assert.deepEqual(fmt.retryableResultIds(state.publish.results), ['xbgdtool'])
})

test('发布 conflict：保留预览与错误，可重新预览；auth 关闭弹窗并抬卡；invalid 可读', () => {
  let state = previewOpen()
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/start',
    reqId: 20,
    targets: ['official-crops'],
  })
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/result',
    reqId: 20,
    at: 0,
    result: fail('conflict'),
  })
  assert.equal(state.publish.open, true)
  assert.equal(state.publish.status, 'error')
  assert.equal(state.publish.publishError.kind, 'conflict')
  assert.equal(state.publish.preview.planId, 'plan-secret-1')
  assert.equal(state.publish.publishing, false)

  // 重新预览会清掉旧错误/旧结果并生成新选择。
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 22, reset: true })
  assert.equal(state.publish.status, 'loading')
  assert.equal(state.publish.publishError, null)
  assert.deepEqual(state.publish.results, [])
  assert.deepEqual(state.publish.selectedTargets, [])

  let authState = previewOpen()
  authState = fmt.reduceHaoxingyou(authState, {
    type: 'publish/start',
    reqId: 23,
    targets: ['official-crops'],
  })
  authState = fmt.reduceHaoxingyou(authState, {
    type: 'publish/result',
    reqId: 23,
    at: 0,
    result: fail('auth', { reason: 'expired' }),
  })
  assert.equal(authState.publish.open, false)
  assert.equal(authState.auth.shown, true)
  assert.equal(authState.auth.reason, 'expired')

  let invalidState = previewOpen()
  invalidState = fmt.reduceHaoxingyou(invalidState, {
    type: 'publish/start',
    reqId: 24,
    targets: ['official-crops'],
  })
  invalidState = fmt.reduceHaoxingyou(invalidState, {
    type: 'publish/result',
    reqId: 24,
    at: 0,
    result: fail('invalid'),
  })
  assert.equal(invalidState.publish.status, 'error')
  assert.equal(invalidState.publish.publishError.kind, 'invalid')
})

test('关闭发布弹窗复位为 closed，迟到的发布结果被忽略', () => {
  let state = previewOpen()
  state = fmt.reduceHaoxingyou(state, {
    type: 'publish/start',
    reqId: 20,
    targets: ['official-crops'],
  })
  state = fmt.reduceHaoxingyou(state, { type: 'publish/close' })
  assert.equal(state.publish.open, false)
  assert.equal(state.publish.status, 'closed')
  assert.equal(state.publish.publishing, false)
  const late = fmt.reduceHaoxingyou(state, {
    type: 'publish/result',
    reqId: 20,
    at: 0,
    result: ok({ results: [{ id: 'official-crops', label: '官方菜市（作物）', status: 'success', message: 'ok' }] }),
  })
  assert.equal(late.publish.open, false)
  assert.equal(late.publish.status, 'closed')
})

test('导出 hasAnyData 与 boardOf 供视图复用，避免重复实现', () => {
  assert.equal(typeof fmt.hasAnyData, 'function')
  assert.equal(typeof fmt.boardOf, 'function')
  const empty = fmt.initialHaoxingyouState()
  assert.equal(fmt.hasAnyData(empty), false)
  assert.equal(fmt.boardOf(empty, 'Crop'), empty.boards.Crop)
  assert.equal(fmt.boardOf(empty, 'Seed'), empty.boards.Seed)
  assert.equal(fmt.boardOf(empty, 'Goods'), empty.shop)
  assert.equal(fmt.hasAnyData(loadedCrop()), true)
  const listOnly = {
    ...empty,
    boards: { ...empty.boards, Crop: { ...empty.boards.Crop, list: LIST } },
  }
  assert.equal(fmt.hasAnyData(listOnly), true)
  const shopOptionsOnly = {
    ...empty,
    shop: { ...empty.shop, options: OPTIONS },
  }
  assert.equal(fmt.hasAnyData(shopOptionsOnly), true)
})

test('预览加载中关闭弹窗会清除 preview 请求，迟到的成功或失败预览都不会重开弹窗', () => {
  let state = fmt.initialHaoxingyouState()
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 10, reset: true })
  assert.equal(state.publish.open, true)
  assert.equal(state.publish.status, 'loading')
  assert.equal(state.requests.preview, 10)
  state = fmt.reduceHaoxingyou(state, { type: 'publish/close' })
  assert.equal(state.publish.open, false)
  assert.equal(state.publish.status, 'closed')
  assert.equal(state.requests.preview, undefined)

  const lateSuccess = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 10,
    at: 0,
    result: ok(PREVIEW),
  })
  assert.equal(lateSuccess.publish.open, false)
  assert.equal(lateSuccess.publish.status, 'closed')
  assert.equal(lateSuccess.publish.preview, null)

  const lateFailure = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 10,
    at: 0,
    result: fail('server'),
  })
  assert.equal(lateFailure.publish.open, false)
  assert.equal(lateFailure.publish.status, 'closed')
  assert.equal(lateFailure.publish.previewError, null)
})

test('关闭后立即重开预览：旧预览请求被忽略，只有当前请求生效', () => {
  let state = fmt.initialHaoxingyouState()
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 10, reset: true })
  state = fmt.reduceHaoxingyou(state, { type: 'publish/close' })
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 11, reset: true })
  assert.equal(state.publish.open, true)
  assert.equal(state.publish.status, 'loading')
  assert.equal(state.requests.preview, 11)

  const old = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 10,
    at: 0,
    result: ok(PREVIEW),
  })
  assert.equal(old.publish.open, true)
  assert.equal(old.publish.status, 'loading')
  assert.equal(old.publish.preview, null)
  assert.equal(old.requests.preview, 11)

  const fresh = { ...PREVIEW, planId: 'plan-new-11' }
  const applied = fmt.reduceHaoxingyou(old, {
    type: 'preview/result',
    reqId: 11,
    at: 0,
    result: ok(fresh),
  })
  assert.equal(applied.publish.open, true)
  assert.equal(applied.publish.status, 'preview')
  assert.equal(applied.publish.preview?.planId, 'plan-new-11')
})

test('预览鉴权失败关闭弹窗并清除 preview 请求', () => {
  let state = fmt.initialHaoxingyouState()
  state = fmt.reduceHaoxingyou(state, { type: 'preview/start', reqId: 30, reset: true })
  state = fmt.reduceHaoxingyou(state, {
    type: 'preview/result',
    reqId: 30,
    at: 0,
    result: fail('auth', { reason: 'unbound', message: '未绑定' }),
  })
  assert.equal(state.publish.open, false)
  assert.equal(state.publish.status, 'closed')
  assert.equal(state.auth.shown, true)
  assert.equal(state.requests.preview, undefined)
})

test('日志可用的结果摘要只含状态与数量，不含 message/remoteIds/planId/code', () => {
  const summary = fmt.resultsStatusSummary([
    { id: 'official-crops', label: '官方菜市（作物）', status: 'success', message: 'secret message', remoteIds: ['remote-secret'] },
    { id: 'xbgdtool', label: '星布终端', status: 'unknown', message: 'plan-secret-1 VISIT-1234' },
  ])
  assert.match(summary, /success:1/)
  assert.match(summary, /unknown:1/)
  assert.doesNotMatch(summary, /secret message|remote-secret|plan-secret-1|VISIT-1234/)
  assert.equal(fmt.publishResultOutcome([{ status: 'success' }, { status: 'failed' }]), 'partial')
  assert.equal(fmt.publishResultOutcome([{ status: 'success' }]), 'ok')
  assert.equal(fmt.publishResultOutcome([{ status: 'failed' }, { status: 'unknown' }]), 'failed')
})

// ---------------------------------------------------------------------------
// Pure helpers: countdown, time, copy, image, auth copy
// ---------------------------------------------------------------------------

test('倒计时只基于服务端返回的 remainSeconds/serverTime 与注入 now 计算', () => {
  const at = Date.parse(COUNTDOWN.serverTime)
  assert.equal(fmt.countdownRemaining(COUNTDOWN, null, at), 3600)
  assert.equal(fmt.countdownRemaining(COUNTDOWN, null, at + 600_000), 3000)
  assert.equal(fmt.countdownRemaining(COUNTDOWN, null, at + 9_999_000), 0)
  // 没有 serverTime 时退回数据 fetchedAt。
  assert.equal(fmt.countdownRemaining({ ...COUNTDOWN, serverTime: null }, HOME.meta.fetchedAt, at + 120_000), 3480)
})
