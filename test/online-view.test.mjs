// Behaviour checks for the 联机 (online) view and its local state machine.
// OnlineView.tsx is bundled to a temporary ESM file with esbuild, then rendered
// with react-dom/server so the tests exercise the real component under SSR.
//
// Run with: node --test test/online-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import { Window } from 'happy-dom'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { createOnlineGateway } from '../src/host/online-gateway.js'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.online-view-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: {
    OnlineView: join(repoRoot, 'src/client/views/OnlineView.tsx'),
    'online-api': join(repoRoot, 'src/client/online-api.ts'),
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

const onlineView = await import(pathToFileURL(join(tmpDir, 'OnlineView.mjs')).href)
const onlineApi = await import(pathToFileURL(join(tmpDir, 'online-api.mjs')).href)

const {
  OnlineView,
  parseOnlineSearch,
  formatOnlineTime,
  initialOnlineState,
  reduceOnlineView,
  onlinePendingLoads,
  onlineRefreshTargets,
  logOnlineSectionChange,
  logOnlineSearch,
  logOnlineSearchSubmit,
  logOnlineSearchClear,
  logOnlineSearchCodeFallback,
  logOnlineLoadPending,
  logOnlineDetailChangeCode,
  logOnlineItemOpen,
  logOnlineWishlistStart,
  logOnlineWishlistDone,
  logOnlineCopy,
  logOnlinePlanetNotFound,
  logOnlineThumbnailFallback,
  applyItemSelectTransition,
} = onlineView

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const META = {
  source: 'xbgdtool',
  fetchedAt: '2026-12-15T15:05:00.000Z',
}

const overviewData = {
  gameDay: '42',
  crops: ['粉月季', '月见草'],
  cropNote: '当期收购作物每天刷新',
  activePlanets: 1182,
}

const itemCrop = {
  catalogId: 'xinggu:50201',
  title: '粉月季',
  category: '植物',
  subcategory: '花卉',
  isCrop: true,
  onlineItemId: 5882,
  available: true,
}

const itemFurniture = {
  catalogId: 'xinggu:1166',
  title: '板栗木陶瓷马桶',
  category: '家具',
  subcategory: '卫浴',
  isCrop: false,
  onlineItemId: 4564,
  available: true,
}

const itemUnmapped = {
  catalogId: 'xinggu:9999',
  title: '神秘物件',
  category: '杂物',
  subcategory: '',
  isCrop: false,
  onlineItemId: null,
  available: false,
}

const marketData = {
  crop: '粉月季',
  quotes: [
    { code: 'ABCD1234', price: 128, updatedAt: '2026-12-15T14:30:00.000Z', source: '星布终端' },
    { code: 'EFGH5678', price: null, updatedAt: null, source: null },
  ],
  tops: ['ABCD1234', 'EFGH5678', 'IJKL9012'],
  meta: META,
}

const shopsData = {
  item: itemFurniture,
  stores: [
    {
      code: 'SHOP1111',
      updatedAt: '2026-12-15T13:00:00.000Z',
      source: '格连商店',
      shelves: [
        {
          onlineItemId: 4564,
          catalogId: 'xinggu:1166',
          title: '板栗木陶瓷马桶',
          category: '家具',
          purchasePrice: { amount: 240, currency: '碎钱' },
        },
        { onlineItemId: 3776, catalogId: null, title: null, category: null },
      ],
    },
  ],
  meta: META,
}

const consignData = {
  item: itemFurniture,
  listings: [
    {
      code: 'CONS2222',
      updatedAt: '2026-12-15T12:00:00.000Z',
      source: '寄售',
      price: 388,
      entries: [
        { onlineItemId: 4564, catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', price: 388, flags: [] },
        { onlineItemId: 3776, catalogId: 'xinggu:1520', title: '印花小圆凳', price: 120, flags: [] },
      ],
    },
  ],
  meta: META,
}

const blueprintsData = {
  items: [
    {
      id: 'bp-1',
      title: '海边小屋',
      author: '小星',
      tags: ['海边', '木屋'],
      summary: '一间面朝大海的小屋',
      thumbnailUrl: 'https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/img/1.png',
      stats: { views: 321, likes: 45, copies: 12 },
      createdAt: '2026-12-01T00:00:00.000Z',
      code: 'ABCD1234',
    },
  ],
  page: 1,
  totalPages: 3,
  total: 7,
  meta: META,
}

const blueprintDetail = {
  ...blueprintsData.items[0],
  description: '完整说明：木屋布局与家具清单都在这里。',
  codes: ['ABCD1234', 'EFGH5678'],
}

const planetFound = {
  code: 'ABCD1234',
  found: true,
  public: true,
  spec: '温带',
  updatedAt: '2026-12-15T10:00:00.000Z',
  galaxyId: 'G-77',
  prices: [
    { crop: '粉月季', price: 128, updatedAt: '2026-12-15T08:30:00.000Z', source: '星布终端' },
    { crop: '月见草', price: null, updatedAt: null, source: null },
  ],
  shelves: [
    { onlineItemId: 4564, catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', category: '家具' },
    { onlineItemId: 3776, catalogId: 'xinggu:1520', title: '印花小圆凳', category: '家具' },
    { onlineItemId: 8888, catalogId: null, title: null, category: null },
  ],
  seeds: [
    { onlineItemId: 5882, catalogId: 'xinggu:50201', title: '粉月季', category: '植物' },
  ],
  consign: [
    {
      onlineItemId: 4564,
      price: 388,
      flags: [],
      catalogId: 'xinggu:1166',
      title: '板栗木陶瓷马桶',
      category: '家具',
    },
    {
      onlineItemId: 9999,
      price: null,
      flags: [],
      catalogId: null,
      title: null,
      category: null,
    },
  ],
  consignAt: '2026-12-15T09:00:00.000Z',
  sources: ['xbgdtool', '社区补充'],
  source: '星布终端',
}

function load(data, meta = META) {
  return { status: 'ready', data, meta, error: null }
}

function render(props) {
  return renderToStaticMarkup(React.createElement(OnlineView, props))
}

function markupOnly(markup) {
  return markup.replace(/<style>[\s\S]*?<\/style>/g, '')
}

function countMatches(markup, pattern) {
  return (markup.match(pattern) ?? []).length
}

function sliceBetween(markup, startToken, endToken) {
  const start = markup.indexOf(startToken)
  assert.ok(start > -1, `缺少起始标记：${startToken}`)
  const end = markup.indexOf(endToken, start + startToken.length)
  assert.ok(end > -1, `缺少结束标记：${endToken}`)
  return markup.slice(start, end)
}

function makeApi(overrides = {}) {
  const calls = []
  const fail = () => {
    calls.push('unexpected')
    return Promise.reject(new Error('should not be called'))
  }
  const api = {
    calls,
    overview: (...args) => {
      calls.push(['overview', ...args])
      return overrides.overview ? overrides.overview(...args) : fail()
    },
    market: (...args) => {
      calls.push(['market', ...args])
      return overrides.market ? overrides.market(...args) : fail()
    },
    shops: (...args) => {
      calls.push(['shops', ...args])
      return overrides.shops ? overrides.shops(...args) : fail()
    },
    consign: (...args) => {
      calls.push(['consign', ...args])
      return overrides.consign ? overrides.consign(...args) : fail()
    },
    blueprints: (...args) => {
      calls.push(['blueprints', ...args])
      return overrides.blueprints ? overrides.blueprints(...args) : fail()
    },
    blueprint: (...args) => {
      calls.push(['blueprint', ...args])
      return overrides.blueprint ? overrides.blueprint(...args) : fail()
    },
    planet: (...args) => {
      calls.push(['planet', ...args])
      return overrides.planet ? overrides.planet(...args) : fail()
    },
    items: (...args) => {
      calls.push(['items', ...args])
      return overrides.items ? overrides.items(...args) : fail()
    },
  }
  return api
}

async function captureLogs(fn) {
  const lines = []
  const prevFlag = globalThis.__PETIT_PLANET_LOG__
  const origInfo = console.info
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (line) => lines.push(String(line))
  try {
    await fn()
  } finally {
    console.info = origInfo
    if (prevFlag === undefined) delete globalThis.__PETIT_PLANET_LOG__
    else globalThis.__PETIT_PLANET_LOG__ = prevFlag
  }
  return lines
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

test('parseOnlineSearch: 8 位字母数字→大写星空码；空白→neutral；其余→物品搜索且无格式提示', () => {
  assert.deepEqual(parseOnlineSearch('  abcd1234 '), { mode: 'code', code: 'ABCD1234', formatHint: false })
  assert.deepEqual(parseOnlineSearch('ABCD1234'), { mode: 'code', code: 'ABCD1234', formatHint: false })
  assert.deepEqual(parseOnlineSearch('粉月季'), { mode: 'item', query: '粉月季', formatHint: false })
  assert.deepEqual(parseOnlineSearch('  abc  '), { mode: 'item', query: 'abc', formatHint: false })
  assert.deepEqual(parseOnlineSearch('abc1234'), { mode: 'item', query: 'abc1234', formatHint: false })
  assert.deepEqual(parseOnlineSearch('  '), { mode: 'empty', formatHint: false })
  assert.deepEqual(parseOnlineSearch(''), { mode: 'empty', formatHint: false })
  // 8 位但含非字母数字/空格：不是星空码，也不是纯字母数字提示。
  assert.deepEqual(parseOnlineSearch('abcd 1234'), { mode: 'item', query: 'abcd 1234', formatHint: false })
  assert.deepEqual(parseOnlineSearch('粉月季粉月季粉月季'), {
    mode: 'item',
    query: '粉月季粉月季粉月季',
    formatHint: false,
  })
})

test('formatOnlineTime: 北京时间 YYYY-MM-DD HH:mm，空值/非法值返回空串', () => {
  assert.equal(formatOnlineTime('2026-12-15T15:05:00.000Z'), '2026-12-15 23:05')
  assert.equal(formatOnlineTime('2026-12-15T16:30:00.000Z'), '2026-12-16 00:30')
  assert.equal(formatOnlineTime('2026-01-01T00:00:00.000Z'), '2026-01-01 08:00')
  assert.equal(formatOnlineTime(''), '')
  assert.equal(formatOnlineTime(null), '')
  assert.equal(formatOnlineTime(undefined), '')
  assert.equal(formatOnlineTime('not-a-date'), '')
})

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

test('初始状态默认星海菜市，所有远程数据为 idle 且不自动加载', () => {
  const state = initialOnlineState()
  assert.equal(state.section, 'market')
  assert.equal(state.overview.status, 'idle')
  assert.equal(state.marketCrop, '')
  assert.deepEqual(state.market, {})
  assert.equal(state.shops.status, 'idle')
  assert.equal(state.consign.status, 'idle')
  assert.equal(state.blueprints.query, '')
  assert.equal(state.blueprints.page, 1)
  assert.equal(state.blueprints.load.status, 'idle')
  assert.equal(state.planet.open, false)
  assert.equal(state.blueprintDetail.open, false)
  assert.equal(state.marketSearch.status, 'idle')
  assert.equal(state.marketSearch.formatHint, false)
  assert.equal(state.shopsSearch.status, 'idle')
  assert.equal(state.shopsSearch.formatHint, false)
  assert.deepEqual(state.wishlist, [])
  assert.equal(state.wishlistCheck.running, false)
  assert.deepEqual(state.thumbnailFailed, {})
  assert.equal(state.copyFeedback, null)

  // initialSection 只改变当前板块；initialOnlineState 不发起任何加载。
  const shopsState = initialOnlineState({ section: 'shops' })
  assert.equal(shopsState.section, 'shops')
  assert.equal(shopsState.overview.status, 'idle')
})

test('板块切换、概况成功/失败/过期与默认作物选择', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'section/change', section: 'blueprints' })
  assert.equal(state.section, 'blueprints')

  state = reduceOnlineView(state, { type: 'overview/start' })
  assert.equal(state.overview.status, 'loading')
  state = reduceOnlineView(state, {
    type: 'overview/success',
    data: overviewData,
    meta: META,
  })
  assert.equal(state.overview.status, 'ready')
  assert.equal(state.overview.data.gameDay, '42')
  // 当前不在菜市板块时不预选作物。
  assert.equal(state.marketCrop, '')

  state = reduceOnlineView(state, { type: 'section/change', section: 'market' })
  assert.equal(state.marketCrop, '粉月季')
  // 再切走切回保留作物。
  state = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  state = reduceOnlineView(state, { type: 'section/change', section: 'market' })
  assert.equal(state.marketCrop, '粉月季')

  // 失败且无旧数据→error。
  const failed = reduceOnlineView(initialOnlineState(), {
    type: 'overview/failure',
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal(failed.overview.status, 'error')
  assert.equal(failed.overview.data, null)
  assert.equal(failed.overview.error.kind, 'network')

  // 失败但有旧数据/缓存→stale，保留旧数据和最后成功时间。
  const stale = reduceOnlineView(loadOverviewState(), {
    type: 'overview/failure',
    error: { kind: 'server', message: '请求失败（500）' },
  })
  assert.equal(stale.overview.status, 'stale')
  assert.equal(stale.overview.data.gameDay, '42')
  assert.equal(stale.overview.meta.fetchedAt, META.fetchedAt)
  assert.equal(stale.overview.error.kind, 'server')

  // 无旧数据时带 cached 也转 stale。
  const cached = reduceOnlineView(initialOnlineState(), {
    type: 'overview/failure',
    error: { kind: 'network', message: '无法连接到插件服务' },
    cached: { data: overviewData, meta: META },
  })
  assert.equal(cached.overview.status, 'stale')
  assert.equal(cached.overview.data.activePlanets, 1182)
})

function loadOverviewState() {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'overview/start' })
  state = reduceOnlineView(state, {
    type: 'overview/success',
    data: overviewData,
    meta: META,
  })
  return state
}

test('菜市：作物切换、成功/空态/过期/错误，多作物数据互不覆盖', () => {
  let state = loadOverviewState()
  // 概况在菜市板块加载成功后会自动选中首作物。
  assert.equal(state.marketCrop, '粉月季')

  state = reduceOnlineView(state, { type: 'market/start', crop: '粉月季' })
  state = reduceOnlineView(state, {
    type: 'market/success',
    crop: '粉月季',
    data: marketData,
  })
  assert.equal(state.market['粉月季'].status, 'ready')
  assert.equal(state.market['粉月季'].data.quotes.length, 2)

  state = reduceOnlineView(state, { type: 'market/crop', crop: '月见草' })
  assert.equal(state.marketCrop, '月见草')
  // 切换作物保留其它作物的已加载数据。
  assert.equal(state.market['粉月季'].status, 'ready')
  assert.equal(state.market['月见草'], undefined)

  state = reduceOnlineView(state, { type: 'market/start', crop: '月见草' })
  state = reduceOnlineView(state, {
    type: 'market/success',
    crop: '月见草',
    data: { ...marketData, crop: '月见草', quotes: [], tops: [] },
  })
  // 无报价属于空态，但仍保留数据（tops 等）。
  assert.equal(state.market['月见草'].status, 'empty')
  assert.deepEqual(state.market['月见草'].data.quotes, [])

  // 刷新失败并带缓存→stale。
  state = reduceOnlineView(state, { type: 'market/start', crop: '粉月季' })
  assert.equal(state.market['粉月季'].status, 'loading')
  assert.equal(state.market['粉月季'].data.quotes.length, 2)
  state = reduceOnlineView(state, {
    type: 'market/failure',
    crop: '粉月季',
    error: { kind: 'timeout', message: '请求超时' },
  })
  assert.equal(state.market['粉月季'].status, 'stale')
  assert.equal(state.market['粉月季'].data.quotes.length, 2)
  assert.equal(state.market['粉月季'].meta.fetchedAt, META.fetchedAt)

  // 无旧数据的失败→error。
  let fresh = initialOnlineState({ section: 'market' })
  fresh = reduceOnlineView(fresh, { type: 'market/crop', crop: '月见草' })
  fresh = reduceOnlineView(fresh, { type: 'market/start', crop: '月见草' })
  fresh = reduceOnlineView(fresh, {
    type: 'market/failure',
    crop: '月见草',
    error: { kind: 'invalid', message: '作物参数有误' },
  })
  assert.equal(fresh.market['月见草'].status, 'error')
  assert.equal(fresh.market['月见草'].error.kind, 'invalid')
})

test('搜索提交：8 位码打开星球详情；物品进入结果列表；无匹配保持中性空态且无格式提示', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'search/submit', raw: '  abcd1234 ' })
  assert.equal(state.marketSearch.mode, 'code')
  assert.equal(state.marketSearch.query, 'ABCD1234')
  assert.equal(state.planet.open, true)
  assert.equal(state.planet.code, 'ABCD1234')
  assert.equal(state.planet.load.status, 'idle')

  state = reduceOnlineView(state, { type: 'planet/start', code: 'ABCD1234' })
  state = reduceOnlineView(state, {
    type: 'planet/success',
    code: 'ABCD1234',
    data: { ...planetFound, found: false, public: undefined },
    meta: META,
  })
  // found:false 是正常结果，落入未找到空态。
  assert.equal(state.planet.load.status, 'empty')
  assert.equal(state.planet.load.data.found, false)

  state = reduceOnlineView(state, { type: 'search/submit', raw: '粉月季' })
  assert.equal(state.marketSearch.mode, 'item')
  assert.equal(state.marketSearch.query, '粉月季')
  assert.equal(state.marketSearch.formatHint, false)
  assert.equal(state.marketSearch.status, 'loading')
  // 物品搜索收起星球详情，结果列表可见。
  assert.equal(state.planet.open, false)

  state = reduceOnlineView(state, { type: 'search/success', query: '粉月季', results: [itemCrop] })
  assert.equal(state.marketSearch.status, 'ready')
  assert.deepEqual(state.marketSearch.results.map((item) => item.catalogId), ['xinggu:50201'])

  // 任意文本都是物品搜索；无匹配时没有格式提示，而是中性空态。
  state = reduceOnlineView(state, { type: 'search/submit', raw: 'abc' })
  state = reduceOnlineView(state, { type: 'search/success', query: 'abc', results: [] })
  assert.equal(state.marketSearch.mode, 'item')
  assert.equal(state.marketSearch.formatHint, false)
  assert.deepEqual(state.marketSearch.results, [])

  // 空输入不进入加载态。
  state = reduceOnlineView(state, { type: 'search/submit', raw: '   ' })
  assert.equal(state.marketSearch.query, '')
  assert.equal(state.marketSearch.status, 'idle')
  assert.equal(state.marketSearch.mode, null)
  assert.equal(state.marketSearch.formatHint, false)

  // 物品搜索失败。
  state = reduceOnlineView(state, { type: 'search/submit', raw: '粉月季' })
  state = reduceOnlineView(state, {
    type: 'search/failure',
    query: '粉月季',
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal(state.marketSearch.status, 'error')
  assert.equal(state.marketSearch.error.kind, 'network')
  assert.deepEqual(state.marketSearch.results, [])
})

test('选中物品：可用条目打开 shops+consign，作物另开菜市；不可用不可点', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'search/submit', raw: '马桶' })
  state = reduceOnlineView(state, { type: 'search/success', query: '马桶', results: [itemFurniture, itemUnmapped, itemCrop] })
  assert.equal(state.marketSearch.status, 'ready')

  const before = state
  state = reduceOnlineView(state, { type: 'item/select', item: itemUnmapped })
  assert.equal(state, before, '不可用条目不应改变状态')
  assert.equal(state.selectedItem, null)

  state = reduceOnlineView(state, { type: 'item/select', item: itemFurniture })
  assert.equal(state.section, 'shops')
  assert.equal(state.selectedItem.catalogId, 'xinggu:1166')
  assert.equal(state.shops.status, 'idle')
  assert.equal(state.consign.status, 'idle')
  assert.equal(state.marketCrop, '')
  // 选中物品后清空当前（菜市）页签的搜索输入与结果。
  assert.equal(state.marketSearch.mode, null)
  assert.equal(state.marketSearch.query, '')
  assert.equal(state.marketSearch.status, 'idle')
  assert.deepEqual(state.marketSearch.results, [])

  state = reduceOnlineView(state, {
    type: 'shops/start',
    item: itemFurniture,
  })
  state = reduceOnlineView(state, {
    type: 'shops/success',
    data: shopsData,
  })
  assert.equal(state.shops.status, 'ready')
  assert.equal(state.shops.data.stores.length, 1)

  // 选中作物：同步选择菜市作物，并让菜市加载。
  state = reduceOnlineView(state, { type: 'item/select', item: itemCrop })
  assert.equal(state.selectedItem.catalogId, 'xinggu:50201')
  assert.equal(state.marketCrop, '粉月季')
  assert.equal(state.shops.status, 'idle')
  assert.equal(state.consign.status, 'idle')

  // 迟到的旧物品响应被忽略。
  const late = reduceOnlineView(state, { type: 'shops/success', data: shopsData })
  assert.equal(late, state)
  const lateFail = reduceOnlineView(state, {
    type: 'shops/failure',
    catalogId: 'xinggu:1166',
    error: { kind: 'network', message: '失败' },
  })
  assert.equal(lateFail, state)
})

test('每页签搜索隔离：菜市与商店各自保留；清空只影响当前页签并关闭详情', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'search/submit', section: 'market', raw: '粉月季' })
  state = reduceOnlineView(state, {
    type: 'search/success',
    section: 'market',
    query: '粉月季',
    results: [itemCrop],
  })
  state = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  state = reduceOnlineView(state, { type: 'search/submit', section: 'shops', raw: '马桶' })
  state = reduceOnlineView(state, {
    type: 'search/success',
    section: 'shops',
    query: '马桶',
    results: [itemFurniture],
  })
  assert.equal(state.marketSearch.query, '粉月季')
  assert.equal(state.shopsSearch.query, '马桶')

  // 过期响应（页签内查询已变化）不会改写该页签。
  state = reduceOnlineView(state, { type: 'search/submit', section: 'market', raw: '月见草' })
  const staleMarket = reduceOnlineView(state, {
    type: 'search/success',
    section: 'market',
    query: '粉月季',
    results: [itemCrop],
  })
  assert.equal(staleMarket, state)
  state = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  state = reduceOnlineView(state, { type: 'search/submit', section: 'shops', raw: '圆凳' })
  const staleShops = reduceOnlineView(state, {
    type: 'search/success',
    section: 'shops',
    query: '马桶',
    results: [itemFurniture],
  })
  assert.equal(staleShops, state)
  state = reduceOnlineView(state, { type: 'search/success', section: 'shops', query: '圆凳', results: [] })

  // × 清空只清当前页签，并关闭已打开的星球/蓝图详情。
  state = reduceOnlineView(state, { type: 'planet/open', code: 'ABCD1234' })
  state = reduceOnlineView(state, { type: 'search/clear', section: 'market' })
  assert.equal(state.marketSearch.mode, null)
  assert.equal(state.marketSearch.query, '')
  assert.equal(state.planet.open, false)
  assert.equal(state.blueprintDetail.open, false)
  assert.equal(state.shopsSearch.query, '圆凳')
  assert.equal(state.shopsSearch.status, 'ready')

  // 物品清空同时清当前页签搜索。
  state = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  state = reduceOnlineView(state, { type: 'item/select', item: itemFurniture })
  state = reduceOnlineView(state, { type: 'search/submit', section: 'shops', raw: '圆凳' })
  state = reduceOnlineView(state, { type: 'search/success', section: 'shops', query: '圆凳', results: [] })
  state = reduceOnlineView(state, { type: 'item/clear' })
  assert.equal(state.selectedItem, null)
  assert.equal(state.shopsSearch.query, '')
  assert.equal(state.shopsSearch.status, 'idle')

  // 蓝图 × 关闭蓝图详情并清空查询/分页。
  let blueprintState = initialOnlineState({ section: 'blueprints' })
  blueprintState = reduceOnlineView(blueprintState, { type: 'blueprints/start', query: '海边', page: 2 })
  blueprintState = reduceOnlineView(blueprintState, { type: 'blueprint/open', id: 'bp-1' })
  blueprintState = reduceOnlineView(blueprintState, { type: 'blueprints/clear' })
  assert.equal(blueprintState.blueprints.query, '')
  assert.equal(blueprintState.blueprints.page, 1)
  assert.equal(blueprintState.blueprints.load.status, 'idle')
  assert.equal(blueprintState.blueprintDetail.open, false)
})

test('商店/寄售：成功、空态、未映射、参数错误与过期保留旧数据', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'item/select', item: itemFurniture })

  state = reduceOnlineView(state, { type: 'shops/start', item: itemFurniture })
  state = reduceOnlineView(state, { type: 'shops/success', data: shopsData })
  assert.equal(state.shops.status, 'ready')

  state = reduceOnlineView(state, { type: 'consign/start', item: itemFurniture })
  state = reduceOnlineView(state, { type: 'consign/success', data: consignData })
  assert.equal(state.consign.status, 'ready')

  // 空态。
  let empty = reduceOnlineView(
    reduceOnlineView(initialOnlineState(), { type: 'item/select', item: itemFurniture }),
    { type: 'shops/start', item: itemFurniture },
  )
  empty = reduceOnlineView(empty, {
    type: 'shops/success',
    data: { ...shopsData, stores: [] },
  })
  assert.equal(empty.shops.status, 'empty')
  empty = reduceOnlineView(empty, { type: 'consign/start', item: itemFurniture })
  empty = reduceOnlineView(empty, {
    type: 'consign/success',
    data: { ...consignData, listings: [] },
  })
  assert.equal(empty.consign.status, 'empty')

  // 未映射 / 参数错误保留错误 kind 供视图区分。
  const notMapped = reduceOnlineView(state, {
    type: 'shops/failure',
    catalogId: 'xinggu:1166',
    error: { kind: 'not-mapped', message: '物品未映射' },
  })
  assert.equal(notMapped.shops.status, 'stale')
  assert.equal(notMapped.shops.data.stores.length, 1)
  assert.equal(notMapped.shops.error.kind, 'not-mapped')

  let invalid = initialOnlineState()
  invalid = reduceOnlineView(invalid, { type: 'item/select', item: itemFurniture })
  invalid = reduceOnlineView(invalid, { type: 'shops/start', item: itemFurniture })
  invalid = reduceOnlineView(invalid, {
    type: 'shops/failure',
    catalogId: 'xinggu:1166',
    error: { kind: 'invalid', message: '物品编号无效' },
  })
  assert.equal(invalid.shops.status, 'error')
  assert.equal(invalid.shops.error.kind, 'invalid')
})

test('星蓝图：搜索/分页加载、空态、详情打开/成功/关闭与缩略图失败标记', () => {
  let state = initialOnlineState({ section: 'blueprints' })
  state = reduceOnlineView(state, { type: 'blueprints/start', query: '', page: 1 })
  state = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '',
    page: 1,
    data: blueprintsData,
  })
  assert.equal(state.blueprints.load.status, 'ready')
  assert.equal(state.blueprints.load.data.total, 7)

  // 翻页加载保留 query/page，并支持失败后 stale。
  state = reduceOnlineView(state, { type: 'blueprints/start', query: '', page: 2 })
  assert.equal(state.blueprints.page, 2)
  assert.equal(state.blueprints.load.status, 'loading')
  assert.equal(state.blueprints.load.data, null)
  state = reduceOnlineView(state, {
    type: 'blueprints/failure',
    query: '',
    page: 2,
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal(state.blueprints.load.status, 'error')

  // 搜索新关键词清空旧结果；空结果显示空态。
  state = reduceOnlineView(state, { type: 'blueprints/start', query: '海边', page: 1 })
  assert.equal(state.blueprints.query, '海边')
  assert.equal(state.blueprints.page, 1)
  state = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '海边',
    page: 1,
    data: { ...blueprintsData, items: [], total: 0, totalPages: 0, page: 1 },
  })
  assert.equal(state.blueprints.load.status, 'empty')

  // 详情。
  state = reduceOnlineView(state, { type: 'blueprint/open', id: 'bp-1' })
  assert.equal(state.blueprintDetail.open, true)
  assert.equal(state.blueprintDetail.id, 'bp-1')
  assert.equal(state.blueprintDetail.load.status, 'idle')
  state = reduceOnlineView(state, { type: 'blueprint/start', id: 'bp-1' })
  state = reduceOnlineView(state, {
    type: 'blueprint/success',
    id: 'bp-1',
    data: blueprintDetail,
    meta: META,
  })
  assert.equal(state.blueprintDetail.load.status, 'ready')
  assert.deepEqual(state.blueprintDetail.load.data.codes, ['ABCD1234', 'EFGH5678'])

  // 缩略图失败标记与复制结果。
  state = reduceOnlineView(state, { type: 'blueprint/thumbnail-fail', blueprintId: 'bp-1' })
  assert.equal(state.thumbnailFailed['bp-1'], true)
  state = reduceOnlineView(state, { type: 'copy/result', ok: false })
  assert.equal(state.copyFeedback.ok, false)
  state = reduceOnlineView(state, { type: 'copy/result', ok: true })
  assert.equal(state.copyFeedback.ok, true)
  assert.equal(state.copyFeedback.message, '已复制星空码')

  state = reduceOnlineView(state, { type: 'blueprint/close' })
  assert.equal(state.blueprintDetail.open, false)
  // 再次打开同一详情保留已加载数据。
  state = reduceOnlineView(state, { type: 'blueprint/open', id: 'bp-1' })
  assert.equal(state.blueprintDetail.load.status, 'ready')
})

test('星球详情：打开/成功/失败/关闭；切换板块关闭详情浮层', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'planet/open', code: ' abcd1234 ' })
  assert.equal(state.planet.open, true)
  assert.equal(state.planet.code, 'ABCD1234')
  state = reduceOnlineView(state, { type: 'planet/start', code: 'ABCD1234' })
  state = reduceOnlineView(state, {
    type: 'planet/success',
    code: 'ABCD1234',
    data: planetFound,
    meta: META,
  })
  assert.equal(state.planet.load.status, 'ready')
  assert.equal(state.planet.load.data.galaxyId, 'G-77')

  // 迟到的旧码响应被忽略。
  const late = reduceOnlineView(state, {
    type: 'planet/success',
    code: 'ZZZZ9999',
    data: { ...planetFound, code: 'ZZZZ9999' },
    meta: META,
  })
  assert.equal(late, state)

  state = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  assert.equal(state.section, 'shops')
  assert.equal(state.planet.open, false)
  assert.equal(state.blueprintDetail.open, false)

  state = reduceOnlineView(state, { type: 'planet/open', code: 'ABCD1234' })
  state = reduceOnlineView(state, { type: 'planet/close' })
  assert.equal(state.planet.open, false)
})

test('心愿单：同步/添加/移除，检查按条目保留结果且单项失败不影响其它项', () => {
  let state = initialOnlineState()
  const wishA = { catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', addedAt: '2026-12-15T00:00:00.000Z' }
  const wishB = { catalogId: 'xinggu:1520', title: '印花小圆凳', addedAt: '2026-12-15T00:00:00.000Z' }
  state = reduceOnlineView(state, { type: 'wishlist/sync', items: [wishA, wishB] })
  assert.deepEqual(state.wishlist.map((item) => item.catalogId), ['xinggu:1166', 'xinggu:1520'])
  // 重复添加忽略。
  state = reduceOnlineView(state, { type: 'wishlist/add', item: wishA })
  assert.equal(state.wishlist.length, 2)

  state = reduceOnlineView(state, {
    type: 'wishlist/check-start',
    catalogIds: ['xinggu:1166', 'xinggu:1520'],
    at: '2026-12-15T15:05:00.000Z',
  })
  assert.equal(state.wishlistCheck.running, true)
  assert.equal(state.wishlistCheck.items['xinggu:1166'].status, 'pending')
  assert.equal(state.wishlistCheck.items['xinggu:1520'].status, 'pending')

  state = reduceOnlineView(state, {
    type: 'wishlist/check-item',
    catalogId: 'xinggu:1166',
    status: 'ok',
    shopsCount: 2,
    consignCount: 1,
    error: null,
    checkedAt: '2026-12-15T15:05:01.000Z',
  })
  // 第一项已完成，第二项仍是 pending。
  assert.equal(state.wishlistCheck.items['xinggu:1166'].status, 'ok')
  assert.equal(state.wishlistCheck.items['xinggu:1520'].status, 'pending')

  state = reduceOnlineView(state, {
    type: 'wishlist/check-item',
    catalogId: 'xinggu:1520',
    status: 'error',
    shopsCount: 0,
    consignCount: 0,
    error: { kind: 'network', message: '无法连接到插件服务' },
    checkedAt: '2026-12-15T15:05:02.000Z',
  })
  state = reduceOnlineView(state, {
    type: 'wishlist/check-done',
    summary: { ok: 1, empty: 0, failed: 1 },
  })
  assert.equal(state.wishlistCheck.running, false)
  assert.deepEqual(state.wishlistCheck.summary, { ok: 1, empty: 0, failed: 1 })
  // 单项失败保留其它项的检查结果与检查时间。
  assert.equal(state.wishlistCheck.items['xinggu:1166'].status, 'ok')
  assert.equal(state.wishlistCheck.items['xinggu:1166'].checkedAt, '2026-12-15T15:05:01.000Z')
  assert.equal(state.wishlistCheck.items['xinggu:1520'].status, 'error')
  assert.equal(state.wishlistCheck.items['xinggu:1520'].error.kind, 'network')

  // 移除心愿项同时清理检查记录。
  state = reduceOnlineView(state, { type: 'wishlist/remove', catalogId: 'xinggu:1520' })
  assert.deepEqual(state.wishlist.map((item) => item.catalogId), ['xinggu:1166'])
  assert.equal(state.wishlistCheck.items['xinggu:1520'], undefined)
})

test('onlinePendingLoads：inactive 不加载；首次 active 仅概况+默认板块；其它板块懒加载', () => {
  const initial = initialOnlineState()
  const inactive = onlinePendingLoads(false, initial)
  assert.deepEqual(inactive, {
    overview: false,
    market: null,
    shops: null,
    consign: null,
    blueprints: null,
    blueprint: null,
    planet: null,
  })

  // 首次 active=true：只请求概况；概况成功后才按首作物请求默认菜市。
  const first = onlinePendingLoads(true, initial)
  assert.equal(first.overview, true)
  assert.equal(first.market, null)
  assert.equal(first.shops, null)
  assert.equal(first.blueprints, null)

  const overviewDone = loadOverviewState()
  const second = onlinePendingLoads(true, overviewDone)
  assert.equal(second.overview, false)
  assert.equal(second.market, '粉月季')
  assert.equal(second.shops, null)
  assert.equal(second.blueprints, null)

  // 菜市已加载后切换板块不重复请求菜市。
  let marketDone = reduceOnlineView(overviewDone, { type: 'market/start', crop: '粉月季' })
  marketDone = reduceOnlineView(marketDone, {
    type: 'market/success',
    crop: '粉月季',
    data: marketData,
  })
  let onBlueprints = reduceOnlineView(marketDone, { type: 'section/change', section: 'blueprints' })
  const pendingBlueprints = onlinePendingLoads(true, onBlueprints)
  assert.equal(pendingBlueprints.overview, false)
  assert.equal(pendingBlueprints.market, null)
  assert.deepEqual(pendingBlueprints.blueprints, { query: '', page: 1 })

  // 未进星蓝图板块时不懒加载星蓝图。
  const onShops = reduceOnlineView(marketDone, { type: 'section/change', section: 'shops' })
  assert.equal(onlinePendingLoads(true, onShops).blueprints, null)

  // 打开详情/物品时生成对应加载项。
  const detail = reduceOnlineView(onBlueprints, { type: 'blueprint/open', id: 'bp-1' })
  assert.equal(onlinePendingLoads(true, detail).blueprint, 'bp-1')
  const planet = reduceOnlineView(detail, { type: 'planet/open', code: 'abcd1234' })
  assert.equal(onlinePendingLoads(true, planet).planet, 'ABCD1234')
  const selected = reduceOnlineView(onShops, { type: 'item/select', item: itemFurniture })
  const pendingSelected = onlinePendingLoads(true, selected)
  assert.equal(pendingSelected.shops.catalogId, 'xinggu:1166')
  assert.equal(pendingSelected.consign, null)

  // 只有当前板块的详情按需加载：切到寄售时才请求寄售，不再预取商店。
  const onConsign = reduceOnlineView(selected, { type: 'section/change', section: 'consign' })
  const pendingConsign = onlinePendingLoads(true, onConsign)
  assert.equal(pendingConsign.shops, null)
  assert.equal(pendingConsign.consign.catalogId, 'xinggu:1166')

  // 全部为 idle 的 SSR 状态在 active=false 时仍不加载。
  const pendingOff = onlinePendingLoads(false, onBlueprints)
  assert.equal(pendingOff.overview, false)
  assert.equal(pendingOff.blueprints, null)
  assert.equal(pendingOff.blueprint, null)
  assert.equal(pendingOff.planet, null)
})

test('onlineRefreshTargets：手动刷新指向概况+当前板块（心愿板块触发检查）+已打开详情', () => {
  let state = loadOverviewState()
  state = reduceOnlineView(state, { type: 'market/start', crop: '粉月季' })
  state = reduceOnlineView(state, {
    type: 'market/success',
    crop: '粉月季',
    data: marketData,
  })
  assert.deepEqual(onlineRefreshTargets(state), [
    { kind: 'overview' },
    { kind: 'market', crop: '粉月季' },
  ])

  let wish = reduceOnlineView(state, { type: 'section/change', section: 'wishlist' })
  assert.deepEqual(onlineRefreshTargets(wish), [{ kind: 'overview' }, { kind: 'wishlist' }])

  let shops = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  shops = reduceOnlineView(shops, { type: 'item/select', item: itemFurniture })
  assert.deepEqual(onlineRefreshTargets(shops), [
    { kind: 'overview' },
    { kind: 'shops', item: itemFurniture },
  ])
  const consign = reduceOnlineView(shops, { type: 'section/change', section: 'consign' })
  assert.deepEqual(onlineRefreshTargets(consign), [
    { kind: 'overview' },
    { kind: 'consign', item: itemFurniture },
  ])

  let blueprints = reduceOnlineView(state, { type: 'section/change', section: 'blueprints' })
  assert.deepEqual(onlineRefreshTargets(blueprints), [
    { kind: 'overview' },
    { kind: 'blueprints', query: '', page: 1 },
  ])
  let detail = reduceOnlineView(blueprints, { type: 'blueprint/open', id: 'bp-1' })
  detail = reduceOnlineView(detail, { type: 'blueprint/start', id: 'bp-1' })
  detail = reduceOnlineView(detail, {
    type: 'blueprint/success',
    id: 'bp-1',
    data: blueprintDetail,
    meta: META,
  })
  assert.deepEqual(onlineRefreshTargets(detail), [
    { kind: 'overview' },
    { kind: 'blueprints', query: '', page: 1 },
    { kind: 'blueprint', id: 'bp-1' },
  ])

  let planet = reduceOnlineView(detail, { type: 'planet/open', code: 'ABCD1234' })
  planet = reduceOnlineView(planet, { type: 'planet/start', code: 'ABCD1234' })
  planet = reduceOnlineView(planet, {
    type: 'planet/success',
    code: 'ABCD1234',
    data: planetFound,
    meta: META,
  })
  assert.ok(onlineRefreshTargets(planet).some((target) => target.kind === 'planet'))
})

// ---------------------------------------------------------------------------
// SSR rendering
// ---------------------------------------------------------------------------

test('SSR 安全：inactive 时渲染骨架且不触网、不访问 localStorage/window', () => {
  const api = makeApi()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let localStorageTouched = false
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      localStorageTouched = true
      throw new Error('localStorage should not be touched during SSR')
    },
  })
  try {
    const markup = markupOnly(render({ active: false, api }))
    assert.ok(markup.includes('data-online-root="true"'))
    assert.ok(markup.includes('星海菜市'))
    assert.equal(api.calls.length, 0)
    assert.equal(localStorageTouched, false)
  } finally {
    if (descriptor === undefined) delete globalThis.localStorage
    else Object.defineProperty(globalThis, 'localStorage', descriptor)
  }
  // 不传 api/wishlist 的默认 props 同样可 SSR，不抛错。
  assert.doesNotThrow(() => render({ active: false }))
  assert.doesNotThrow(() => render({ active: true }))
})

test('SSR 骨架顺序：五板块导航→来源说明→菜市面板（顶部市集概况→分栏搜索）；无全局搜索；只读且不暴露区服', () => {
  const state = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: { 粉月季: load(marketData) },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))

  const navAt = markup.indexOf('data-online-nav="true"')
  const disclaimerAt = markup.indexOf('data-online-disclaimer="true"')
  const contentAt = markup.indexOf('data-online-content="true"')
  const marketAt = markup.indexOf('data-online-panel="market"')
  const overviewAt = markup.indexOf('data-online-overview="true"')
  const searchAt = markup.indexOf('data-online-market-search="true"')
  assert.ok(
    navAt > -1 &&
      disclaimerAt > navAt &&
      contentAt > disclaimerAt &&
      marketAt > contentAt &&
      overviewAt > marketAt &&
      searchAt > overviewAt,
  )
  // 旧的顶部全局搜索已移除，只在当前板块内搜索。
  assert.equal(markup.includes('data-online-search="true"'), false)

  const navButtons = [...markup.matchAll(/<button[^>]*data-online-section="([a-z]+)"[^>]*>([^<]*)<\/button>/g)]
  assert.deepEqual(
    navButtons.map((match) => match[1]),
    ['market', 'shops', 'consign', 'blueprints', 'wishlist'],
  )
  assert.deepEqual(
    navButtons.map((match) => match[2]),
    ['星海菜市', '格连商店', '寄售', '星蓝图', '心愿蹲货'],
  )
  const navMarkup = sliceBetween(markup, 'data-online-nav="true"', '</nav>')
  assert.equal(countMatches(navMarkup, /data-active="true"/g), 1)
  assert.ok(markup.includes('data-online-section="market" data-active="true"'))

  // 来源说明始终可见。
  assert.ok(markup.includes('数据来自星布终端（xbgdtool.com），玩家社区整理，非官方'))
  assert.ok(markup.includes('星空码可能已被主人关闭'))

  // 只读：无发布/登录/投票/复制蓝图/下载/区服切换入口。
  for (const forbidden of ['发布星球', '登录', '投票', '复制蓝图', '下载', '区服']) {
    assert.equal(markup.includes(forbidden), false, `不应出现：${forbidden}`)
  }
  assert.equal(countMatches(markup, /<textarea/g), 0)
})

test('SSR 概况条：游戏日、收购作物与说明、活跃星球数、获取时间与刷新按钮', () => {
  const markup = markupOnly(
    render({
      active: true,
      initialState: initialOnlineState({
        section: 'market',
        marketCrop: '粉月季',
        overview: load(overviewData),
        market: { 粉月季: load(marketData) },
      }),
    }),
  )
  const overview = sliceBetween(markup, 'data-online-overview="true"', 'data-online-market-search="true"')
  assert.ok(overview.includes('游戏日 42'))
  assert.ok(overview.includes('粉月季'))
  assert.ok(overview.includes('月见草'))
  assert.ok(overview.includes('当期收购作物每天刷新'))
  assert.ok(overview.includes('1182'))
  assert.ok(overview.includes('2026-12-15 23:05'))
  assert.ok(overview.includes('data-online-refresh="true"'))
})

test('SSR 菜市：作物切换、报价行保留空值、前几个热门码与空态', () => {
  const state = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: { 粉月季: load(marketData) },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const market = sliceBetween(markup, 'data-online-panel="market"', '</section>')

  assert.equal(countMatches(market, /data-online-crop="/g), 2)
  assert.ok(market.includes('data-online-crop="粉月季" data-active="true"'))
  assert.ok(market.includes('data-online-crop="月见草" data-active="false"'))

  const rows = [...market.matchAll(/data-online-quote="([A-Z0-9]+)"/g)].map((match) => match[1])
  assert.deepEqual(rows, ['ABCD1234', 'EFGH5678'])
  const firstRow = sliceBetween(market, 'data-online-quote="ABCD1234"', 'data-online-quote="EFGH5678"')
  assert.ok(firstRow.includes('128'))
  assert.ok(firstRow.includes('2026-12-15 22:30'))
  assert.ok(firstRow.includes('星布终端'))
  assert.match(firstRow, /data-online-quote-code="ABCD1234"[^>]*title="点击复制星空码"/)

  // 缺失价格不显示 0，时间/来源为空时显示占位符。
  const secondRow = sliceBetween(market, 'data-online-quote="EFGH5678"', 'data-online-tops')
  assert.equal(secondRow.includes('>0<'), false)
  assert.ok(secondRow.includes('—'))

  // 星布终端热门码取前几个（最多 5 个）。
  const tops = market.slice(market.indexOf('data-online-tops'))
  assert.ok(tops.includes('data-online-top="ABCD1234"'))
  assert.ok(tops.includes('data-online-top="IJKL9012"'))
  assert.match(tops, /data-online-top="ABCD1234"[^>]*title="点击复制星空码"/)

  const empty = initialOnlineState({
    section: 'market',
    marketCrop: '月见草',
    overview: load(overviewData),
    market: {
      月见草: {
        status: 'empty',
        data: { ...marketData, crop: '月见草', quotes: [], tops: [] },
        meta: META,
        error: null,
      },
    },
  })
  const emptyMarkup = markupOnly(render({ active: true, initialState: empty }))
  assert.ok(emptyMarkup.includes('暂无报价'))

  // 加载中 / 无旧数据错误 / 过期横幅。
  const loading = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: { 粉月季: { status: 'loading', data: null, meta: null, error: null } },
  })
  assert.ok(render({ active: true, initialState: loading }).includes('data-online-loading="true"'))

  const notMapped = initialOnlineState({
    section: 'shops',
    selectedItem: itemUnmapped,
    shops: {
      status: 'error',
      data: null,
      meta: null,
      error: { kind: 'not-mapped', message: '物品未映射' },
    },
  })
  const notMappedMarkup = markupOnly(render({ active: true, initialState: notMapped }))
    assert.ok(notMappedMarkup.includes('暂无市集数据'))

  const invalid = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    shops: {
      status: 'error',
      data: null,
      meta: null,
      error: { kind: 'invalid', message: '物品编号无效' },
    },
  })
  const invalidMarkup = markupOnly(render({ active: true, initialState: invalid }))
  assert.ok(invalidMarkup.includes('请求参数有误'))

  const stale = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: {
      粉月季: {
        status: 'stale',
        data: marketData,
        meta: META,
        error: { kind: 'network', message: '无法连接到插件服务' },
      },
    },
  })
  const staleMarkup = markupOnly(render({ active: true, initialState: stale }))
  assert.ok(staleMarkup.includes('data-online-stale="true"'))
  assert.ok(staleMarkup.includes('最后成功时间'))
  assert.ok(staleMarkup.includes('2026-12-15 23:05'))
  assert.ok(staleMarkup.includes('data-online-retry="true"'))
  // 过期时旧报价仍可见。
  assert.ok(staleMarkup.includes('data-online-quote="ABCD1234"'))

  const error = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: {
      粉月季: {
        status: 'error',
        data: null,
        meta: null,
        error: { kind: 'network', message: '无法连接到插件服务' },
      },
    },
  })
  const errorMarkup = markupOnly(render({ active: true, initialState: error }))
  assert.ok(errorMarkup.includes('无法连接'))
  assert.ok(errorMarkup.includes('data-online-retry="true"'))
})

test('SSR 格连商店：物品搜索、货架名称与数字编号回退、空/未映射/过期', () => {
  const state = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    shops: load(shopsData),
    overview: load(overviewData),
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const panel = sliceBetween(markup, 'data-online-panel="shops"', '</section>')
  assert.ok(panel.includes('板栗木陶瓷马桶'))
  assert.ok(panel.includes('SHOP1111'))
  assert.match(panel, /data-online-store-code="SHOP1111"[^>]*title="点击复制星空码"/)
  assert.ok(panel.includes('2026-12-15 21:00'))
  assert.ok(panel.includes('格连商店'))
  // 货架名称：映射到名称显示名称，映射不到显示数字编号。
  assert.equal(countMatches(panel, /class="pp-online-shelf"/g), 2)
  assert.match(
    panel,
    /class="pp-online-shelf"><span class="pp-online-icon pp-online-icon-lg pp-online-icon-fallback" aria-hidden="true">板<\/span><span class="pp-online-shelf-name">板栗木陶瓷马桶<\/span><span class="pp-online-shelf-price" data-online-shelf-price="purchase">￥240<\/span><\/li>/,
  )
  assert.match(
    panel,
    /class="pp-online-shelf"><span class="pp-online-icon pp-online-icon-lg pp-online-icon-fallback" aria-hidden="true">3<\/span><span class="pp-online-shelf-name">3776<\/span><\/li>/,
  )
  // 货架采用「大图在上、名称在下」的卡片：商店内用 grid 排列，图标放大到 56px。
  const styledMarkup = render({ active: true, initialState: state })
  assert.match(styledMarkup, /\.pp-online-store \.pp-online-shelves\{display:grid;/)
  assert.match(
    styledMarkup,
    /\.pp-online-store \.pp-online-shelf \.pp-online-icon[^{]*\{[^}]*width:56px;height:56px/,
  )
  assert.match(styledMarkup, /\.pp-online-shelf-price\{display:block;[^}]*color:/)

  const empty = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    shops: load({ ...shopsData, stores: [] }),
  })
  const emptyMarkup = markupOnly(render({ active: true, initialState: empty }))
  assert.ok(emptyMarkup.includes('暂无货架记录'))

  const stale = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    shops: {
      status: 'stale',
      data: shopsData,
      meta: META,
      error: { kind: 'timeout', message: '请求超时' },
    },
  })
  const staleMarkup = markupOnly(render({ active: true, initialState: stale }))
  assert.ok(staleMarkup.includes('data-online-stale="true"'))
  assert.ok(staleMarkup.includes('data-online-store="SHOP1111"'))

  // 未选中物品时显示搜索引导，不显示假数据。
  const noItem = markupOnly(render({ active: true, initialState: initialOnlineState({ section: 'shops' }) }))
  assert.ok(noItem.includes('data-online-shops-search="true"'))
  assert.ok(noItem.includes('搜索物品'))
})

test('SSR 格连商店：友邻服饰币购买价不展示', () => {
  const state = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    overview: load(overviewData),
    shops: load({
      ...shopsData,
      stores: [
        {
          ...shopsData.stores[0],
          shelves: [
            {
              onlineItemId: 4564,
              catalogId: 'xinggu:1166',
              title: '板栗木陶瓷马桶',
              category: '家具',
              purchasePrice: { amount: 240, currency: '友邻服饰币' },
            },
          ],
        },
      ],
    }),
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  assert.equal(markup.includes('data-online-shelf-price'), false)
})

test('SSR 寄售：最新码/目标价/更新时间/来源/同店其它寄售名称与空/未映射', () => {
  const state = initialOnlineState({
    section: 'consign',
    selectedItem: itemFurniture,
    consign: load(consignData),
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const panel = sliceBetween(markup, 'data-online-panel="consign"', '</section>')
  assert.ok(panel.includes('CONS2222'))
  assert.match(panel, /data-online-consign-code="CONS2222"[^>]*title="点击复制星空码"/)
  assert.ok(panel.includes('388'))
  assert.ok(panel.includes('2026-12-15 20:00'))
  assert.ok(panel.includes('寄售'))
  // 同店其它寄售名称（排除目标物品本身）。
  assert.ok(panel.includes('印花小圆凳'))
  assert.equal(panel.includes('板栗木陶瓷马桶 · 388'), false)

  const empty = initialOnlineState({
    section: 'consign',
    selectedItem: itemFurniture,
    consign: load({ ...consignData, listings: [] }),
  })
  assert.ok(markupOnly(render({ active: true, initialState: empty })).includes('暂无寄售记录'))

  const notMapped = initialOnlineState({
    section: 'consign',
    selectedItem: itemFurniture,
    consign: {
      status: 'error',
      data: null,
      meta: null,
      error: { kind: 'not-mapped', message: '物品未映射' },
    },
  })
  assert.ok(markupOnly(render({ active: true, initialState: notMapped })).includes('暂无市集数据'))
})

test('SSR 寄售：重复映射的在线编号不会把目标物品再次列为同店其它寄售', () => {
  const duplicateItem = {
    catalogId: 'xinggu:50270',
    title: '高山月季',
    category: '植物',
    subcategory: '花',
    isCrop: true,
    onlineItemId: 5821,
    available: true,
  }
  const state = initialOnlineState({
    section: 'consign',
    selectedItem: duplicateItem,
    consign: load({
      item: duplicateItem,
      listings: [
        {
          code: 'CONS3333',
          updatedAt: '2026-12-15T12:00:00.000Z',
          source: '寄售',
          price: 200,
          entries: [
            { onlineItemId: 5821, catalogId: 'xinggu:30109', title: '高山月季', price: 200, flags: [] },
            { onlineItemId: 3776, catalogId: 'xinggu:1520', title: '印花小圆凳', price: 120, flags: [] },
            { onlineItemId: null, catalogId: 'xinggu:50270', title: '高山月季', price: 210, flags: [] },
            { onlineItemId: 9999, catalogId: null, title: null, price: null, flags: [] },
          ],
        },
      ],
      meta: META,
    }),
  })
  const panel = sliceBetween(
    markupOnly(render({ active: true, initialState: state })),
    'data-online-panel="consign"',
    '</section>',
  )
  const others = sliceBetween(panel, 'pp-online-others', '</li>')
  assert.equal(others.includes('高山月季'), false, '同一在线编号的目标物品不能再次列为其它寄售')
  assert.ok(others.includes('印花小圆凳'))
  assert.ok(others.includes('9999'))
  assert.equal(countMatches(others, /class="pp-online-other"/g), 2)
})

test('SSR 格连商店/寄售：映射物品显示心愿单入口，未映射不可加，已加/移除状态同步', () => {
  const wish = { catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', addedAt: '2026-12-15T00:00:00.000Z' }

  const shopsMapped = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    shops: load(shopsData),
  })
  const shopsPanel = sliceBetween(
    markupOnly(render({ active: true, initialState: shopsMapped })),
    'data-online-panel="shops"',
    '</section>',
  )
  assert.ok(shopsPanel.includes('data-online-wish-add="xinggu:1166"'))
  assert.ok(
    sliceBetween(shopsPanel, 'data-online-wish-add="xinggu:1166"', '</button>').includes(
      'aria-label="将板栗木陶瓷马桶加入心愿单"',
    ),
  )

  const consignMapped = initialOnlineState({
    section: 'consign',
    selectedItem: itemFurniture,
    consign: load(consignData),
  })
  const consignPanel = sliceBetween(
    markupOnly(render({ active: true, initialState: consignMapped })),
    'data-online-panel="consign"',
    '</section>',
  )
  assert.ok(consignPanel.includes('data-online-wish-add="xinggu:1166"'))
  assert.ok(
    sliceBetween(consignPanel, 'data-online-wish-add="xinggu:1166"', '</button>').includes(
      'aria-label="将板栗木陶瓷马桶加入心愿单"',
    ),
  )

  for (const section of ['shops', 'consign']) {
    const unavailable = initialOnlineState({
      section,
      selectedItem: itemUnmapped,
      shops: load(shopsData),
      consign: load(consignData),
    })
    const panel = sliceBetween(
      markupOnly(render({ active: true, initialState: unavailable })),
      `data-online-panel="${section}"`,
      '</section>',
    )
    assert.ok(panel.includes('暂无市集数据'))
    assert.equal(panel.includes('data-online-wish-add'), false)
    assert.equal(panel.includes('加入心愿单'), false)

    const wishlisted = initialOnlineState({
      section,
      selectedItem: itemFurniture,
      shops: load(shopsData),
      consign: load(consignData),
      wishlist: [wish],
    })
    const addedMarkup = markupOnly(render({ active: true, initialState: wishlisted }))
    const addedPanel = sliceBetween(addedMarkup, `data-online-panel="${section}"`, '</section>')
    assert.equal(addedPanel.includes('data-online-wish-add="xinggu:1166"'), false)
    assert.ok(addedPanel.includes('已在心愿单'))

    const removed = reduceOnlineView(wishlisted, {
      type: 'wishlist/remove',
      catalogId: 'xinggu:1166',
    })
    const removedPanel = sliceBetween(
      markupOnly(render({ active: true, initialState: removed })),
      `data-online-panel="${section}"`,
      '</section>',
    )
    assert.ok(removedPanel.includes('data-online-wish-add="xinggu:1166"'))
    assert.equal(removedPanel.includes('已在心愿单'), false)
  }
})

test('SSR 星蓝图：列表字段、只读统计、分页与空态', () => {
  const state = initialOnlineState({
    section: 'blueprints',
    blueprints: { query: '', page: 1, load: load(blueprintsData) },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const panel = sliceBetween(markup, 'data-online-panel="blueprints"', '</section>')
  assert.ok(panel.includes('data-online-blueprints-search="true"'))
  assert.ok(panel.includes('海边小屋'))
  assert.ok(panel.includes('小星'))
  assert.ok(panel.includes('海边'))
  assert.ok(panel.includes('木屋'))
  assert.ok(panel.includes('一间面朝大海的小屋'))
  assert.ok(panel.includes('https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/img/1.png'))
  // 浏览 · 点赞 · 复制 只读统计。
  assert.ok(panel.includes('321'))
  assert.ok(panel.includes('45'))
  assert.ok(panel.includes('12'))
  assert.ok(panel.includes('浏览'))
  assert.ok(panel.includes('点赞'))
  assert.ok(panel.includes('复制'))
  // 分页：第 1 / 3 页，上一页禁用，下一页可用。
  assert.ok(panel.includes('第 1 / 3 页'))
  assert.match(panel, /<button[^>]*data-online-page-prev="true"[^>]*disabled/)
  assert.match(panel, /<button[^>]*data-online-page-next="true"/)
  assert.equal(panel.includes('复制蓝图'), false)

  const empty = initialOnlineState({
    section: 'blueprints',
    blueprints: {
      query: '不存在',
      page: 1,
      load: {
        status: 'empty',
        data: { ...blueprintsData, items: [], total: 0, totalPages: 0 },
        meta: META,
        error: null,
      },
    },
  })
  assert.ok(markupOnly(render({ active: true, initialState: empty })).includes('暂无蓝图'))
})

test('SSR 蓝图详情：完整说明、作者、关联星空码入口与未公开星空码、缩略图占位', () => {
  const state = initialOnlineState({
    section: 'blueprints',
    blueprints: { query: '', page: 1, load: load(blueprintsData) },
    blueprintDetail: {
      open: true,
      id: 'bp-1',
      load: load(blueprintDetail),
    },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const detail = sliceBetween(markup, 'data-online-blueprint-detail="true"', '</section>')
  assert.ok(detail.includes('完整说明：木屋布局与家具清单都在这里。'))
  assert.ok(detail.includes('小星'))
  assert.ok(detail.includes('data-online-blueprint-code="ABCD1234"'))
  assert.ok(detail.includes('data-online-blueprint-code="EFGH5678"'))
  assert.match(detail, /data-online-blueprint-code="ABCD1234"[^>]*title="点击复制星空码"/)
  assert.ok(detail.includes('data-online-blueprint-close="true"'))

  const noCode = initialOnlineState({
    section: 'blueprints',
    blueprintDetail: {
      open: true,
      id: 'bp-1',
      load: load({ ...blueprintDetail, codes: [] }),
    },
  })
  const noCodeMarkup = markupOnly(render({ active: true, initialState: noCode }))
  assert.ok(noCodeMarkup.includes('未公开星空码'))

  // 缩略图加载失败/缺失时切占位图。
  const failedThumb = initialOnlineState({
    section: 'blueprints',
    blueprints: { query: '', page: 1, load: load(blueprintsData) },
    thumbnailFailed: { 'bp-1': true },
  })
  const failedMarkup = markupOnly(render({ active: true, initialState: failedThumb }))
  assert.ok(failedMarkup.includes('data-online-thumb-placeholder="bp-1"'))
  assert.equal(failedMarkup.includes('https://xbgdtool.com/9QOGpLQP5SxypD4W/v1/img/1.png'), false)
  const noThumb = initialOnlineState({
    section: 'blueprints',
    blueprints: {
      query: '',
      page: 1,
      load: load({ ...blueprintsData, items: [{ ...blueprintsData.items[0], thumbnailUrl: null }] }),
    },
  })
  assert.ok(markupOnly(render({ active: true, initialState: noThumb })).includes('data-online-thumb-placeholder="bp-1"'))
})

test('SSR 物品搜索：菜市作物设为筛选、其它物品引导去格连商店，无映射项显示暂无市集数据且不可点/不可加', () => {
  let state = initialOnlineState({ section: 'market' })
  state = reduceOnlineView(state, { type: 'search/submit', raw: '粉月季' })
  state = reduceOnlineView(state, {
    type: 'search/success',
    query: '粉月季',
    results: [itemCrop, itemFurniture, itemUnmapped],
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const results = sliceBetween(markup, 'data-online-search-results="true"', 'data-online-content-end="true"')
  assert.ok(results.includes('data-online-item="xinggu:50201"'))
  assert.ok(results.includes('data-online-item-filter="xinggu:50201"'))
  assert.ok(results.includes('data-online-wish-add="xinggu:50201"'))
  assert.ok(results.includes('data-online-item-shops="xinggu:1166"'))
  assert.ok(results.includes('在格连商店查看'))
  assert.ok(results.includes('data-online-wish-add="xinggu:1166"'))
  assert.equal(results.includes('data-online-item-open="xinggu:50201"'), false)
  // 无映射项：没有打开/加心愿按钮，显示「暂无市集数据」。
  const unmappedSection = sliceBetween(
    results,
    'data-online-item="xinggu:9999"',
    '</li>',
  )
  assert.ok(unmappedSection.includes('暂无市集数据'))
  assert.equal(unmappedSection.includes('data-online-item-open'), false)
  assert.equal(unmappedSection.includes('data-online-wish-add'), false)
  assert.ok(unmappedSection.includes('data-online-item-unavailable="xinggu:9999"'))

  // 已在心愿单的物品不再显示添加按钮。
  const wishlisted = reduceOnlineView(state, {
    type: 'wishlist/add',
    item: { catalogId: 'xinggu:50201', title: '粉月季', addedAt: '2026-12-15T00:00:00.000Z' },
  })
  const wishMarkup = markupOnly(render({ active: true, initialState: wishlisted }))
  assert.equal(wishMarkup.includes('data-online-wish-add="xinggu:50201"'), false)
  assert.ok(wishMarkup.includes('data-online-wish-add="xinggu:1166"'))

  // 任意文本无匹配 → 中性空态，不显示星空码格式提示。
  let hintState = initialOnlineState()
  hintState = reduceOnlineView(hintState, { type: 'search/submit', raw: 'abc1234' })
  hintState = reduceOnlineView(hintState, { type: 'search/success', query: 'abc1234', results: [] })
  const hintMarkup = markupOnly(render({ active: true, initialState: hintState }))
  assert.equal(hintMarkup.includes('data-online-format-hint="true"'), false)
  assert.equal(hintMarkup.includes('星空码应为 8 位字母或数字'), false)
  assert.ok(hintMarkup.includes('data-online-search-empty="true"'))
  assert.ok(hintMarkup.includes('没有找到匹配的物品'))

  // 搜索加载中。
  let loading = initialOnlineState()
  loading = reduceOnlineView(loading, { type: 'search/submit', raw: '粉月季' })
  assert.ok(render({ active: true, initialState: loading }).includes('正在搜索物品'))
})

test('SSR 心愿蹲货：设备本地说明、添加/移除、逐项检查失败保留与上次检查时间', () => {
  const wishA = { catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', addedAt: '2026-12-15T00:00:00.000Z' }
  const wishB = { catalogId: 'xinggu:1520', title: '印花小圆凳', addedAt: '2026-12-15T00:00:00.000Z' }
  const wishC = { catalogId: 'xinggu:50201', title: '粉月季', addedAt: '2026-12-15T00:00:00.000Z' }
  const state = initialOnlineState({
    section: 'wishlist',
    wishlist: [wishA, wishB, wishC],
    wishlistCheck: {
      running: false,
      items: {
        'xinggu:1166': {
          catalogId: 'xinggu:1166',
          status: 'ok',
          shopsCount: 2,
          consignCount: 1,
          error: null,
          checkedAt: '2026-12-15T15:00:00.000Z',
        },
        'xinggu:1520': {
          catalogId: 'xinggu:1520',
          status: 'empty',
          shopsCount: 0,
          consignCount: 0,
          error: null,
          checkedAt: '2026-12-15T15:00:01.000Z',
        },
        'xinggu:50201': {
          catalogId: 'xinggu:50201',
          status: 'error',
          shopsCount: 0,
          consignCount: 0,
          error: { kind: 'network', message: '无法连接到插件服务' },
          checkedAt: '2026-12-15T15:00:02.000Z',
        },
      },
      summary: { ok: 1, empty: 1, failed: 1 },
    },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const panel = sliceBetween(markup, 'data-online-panel="wishlist"', '</section>')
  assert.ok(panel.includes('data-online-wishlist-note="true"'))
  assert.ok(panel.includes('只保存在本设备'))
  assert.ok(panel.includes('不会同步'))
  assert.equal(countMatches(panel, /data-online-wish-remove="/g), 3)
  // 三项检查结果逐项保留，单项失败不影响其它项。
  assert.match(panel, /data-online-wish-check="xinggu:1166" data-status="ok"/)
  assert.match(panel, /data-online-wish-check="xinggu:1520" data-status="empty"/)
  assert.match(panel, /data-online-wish-check="xinggu:50201" data-status="error"/)
  assert.ok(panel.includes('有货'))
  assert.ok(panel.includes('暂无在售或寄售'))
  assert.ok(panel.includes('检查失败'))
  assert.ok(panel.includes('无法连接到插件服务'))
  assert.ok(panel.includes('上次检查：2026-12-15 23:00'))
  assert.ok(panel.includes('板栗木陶瓷马桶'))
  assert.ok(panel.includes('印花小圆凳'))
  assert.ok(panel.includes('粉月季'))
  // 手动刷新入口。
  assert.ok(panel.includes('data-online-wish-refresh="true"') || markup.includes('data-online-refresh="true"'))

  const empty = initialOnlineState({ section: 'wishlist' })
  assert.ok(markupOnly(render({ active: true, initialState: empty })).includes('心愿单为空'))
})

test('SSR 星球详情：找到时展示完整字段与复制反馈；未找到时提供重试/换码', () => {
  const state = initialOnlineState({
    planet: {
      open: true,
      code: 'ABCD1234',
      load: load(planetFound),
    },
    copyFeedback: { ok: true, message: '已复制星空码' },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  const detail = sliceBetween(markup, 'data-online-planet-detail="true"', 'data-online-content-end')
  assert.ok(detail.includes('ABCD1234'))
  assert.ok(detail.includes('公开'))
  assert.ok(detail.includes('2026-12-15 18:00'))
  assert.ok(detail.includes('G-77'))
  assert.ok(detail.includes('温带'))
  // 价格数组：crop/price/更新时间/来源；缺失值保留占位。
  const rosePrice = sliceBetween(
    detail,
    'data-online-planet-price="粉月季"',
    '</div>',
  )
  assert.ok(rosePrice.includes('粉月季'))
  assert.ok(rosePrice.includes('128'))
  assert.ok(rosePrice.includes('2026-12-15 16:30'))
  assert.ok(rosePrice.includes('星布终端'))
  const eveningPrimrosePrice = sliceBetween(
    detail,
    'data-online-planet-price="月见草"',
    '</div>',
  )
  assert.ok(eveningPrimrosePrice.includes('月见草'))
  assert.ok(eveningPrimrosePrice.includes('—'))
  assert.equal(eveningPrimrosePrice.includes('null'), false)
  assert.equal(eveningPrimrosePrice.includes('undefined'), false)
  // 货架/种子/寄售按真实对象条目显示名称，映射不到显示数字编号。
  assert.ok(detail.includes('板栗木陶瓷马桶'))
  assert.ok(detail.includes('印花小圆凳'))
  assert.ok(detail.includes('8888'))
  assert.ok(detail.includes('种子植株'))
  assert.ok(detail.includes('粉月季'))
  assert.ok(detail.includes('板栗木陶瓷马桶 · 388'))
  assert.ok(detail.includes('9999'))
  assert.ok(detail.includes('xbgdtool'))
  assert.ok(detail.includes('社区补充'))
  // 不能把上游对象条目直接序列化为原始 JSON。
  assert.equal(detail.includes('"onlineItemId"'), false)
  assert.equal(detail.includes('{"'), false)
  assert.ok(detail.includes('data-online-copy="true"'))
  assert.ok(detail.includes('data-online-copy-feedback="ok"'))
  assert.ok(detail.includes('已复制星空码'))

  const failedCopy = markupOnly(
    render({
      active: true,
      initialState: initialOnlineState({
        planet: { open: true, code: 'ABCD1234', load: load(planetFound) },
        copyFeedback: { ok: false, message: '复制失败，请手动复制星空码' },
      }),
    }),
  )
  assert.ok(failedCopy.includes('data-online-copy-feedback="fail"'))
  assert.ok(failedCopy.includes('复制失败'))

  const notFound = initialOnlineState({
    planet: {
      open: true,
      code: 'ZZZZ9999',
      load: {
        status: 'empty',
        data: { ...planetFound, found: false, code: 'ZZZZ9999' },
        meta: META,
        error: null,
      },
    },
  })
  const notFoundMarkup = markupOnly(render({ active: true, initialState: notFound }))
  assert.ok(notFoundMarkup.includes('data-online-planet-notfound="true"'))
  assert.ok(notFoundMarkup.includes('未找到星球'))
  assert.ok(notFoundMarkup.includes('data-online-planet-retry="true"'))
  assert.ok(notFoundMarkup.includes('data-online-planet-change="true"'))
  assert.ok(notFoundMarkup.includes('data-online-planet-fallback="true"'))
  assert.ok(notFoundMarkup.includes('按物品名搜索'))

  const stalePlanet = initialOnlineState({
    planet: {
      open: true,
      code: 'ABCD1234',
      load: {
        status: 'stale',
        data: planetFound,
        meta: META,
        error: { kind: 'network', message: '无法连接到插件服务' },
      },
    },
  })
  const staleMarkup = markupOnly(render({ active: true, initialState: stalePlanet }))
  assert.ok(staleMarkup.includes('data-online-stale="true"'))
  assert.ok(staleMarkup.includes('datainline') === false)
  assert.ok(staleMarkup.includes('G-77'))
})

test('SSR 受控 section/hideNav：按 prop 展示板块；hideNav 只隐藏旧五板块导航', () => {
  const base = initialOnlineState({ section: 'market' })
  const hidden = markupOnly(
    render({ active: true, section: 'shops', hideNav: true, initialState: base }),
  )
  assert.ok(hidden.includes('data-online-panel="shops"'))
  assert.equal(hidden.includes('data-online-panel="market"'), false)
  assert.equal(hidden.includes('data-online-nav="true"'), false)
  assert.ok(hidden.includes('data-online-disclaimer="true"'))

  const controlled = markupOnly(
    render({ active: true, section: 'consign', initialState: base }),
  )
  assert.ok(controlled.includes('data-online-panel="consign"'))
  assert.equal(controlled.includes('data-online-panel="market"'), false)
  assert.ok(controlled.includes('data-online-nav="true"'))
  assert.ok(controlled.includes('data-online-section="consign" data-active="true"'))
})

test('SSR 每页签搜索隔离：菜市只显示菜市结果，商店只显示商店结果', () => {
  const state = initialOnlineState({
    section: 'market',
    marketSearch: { mode: 'item', query: '粉月季', status: 'ready', results: [itemCrop] },
    shopsSearch: { mode: 'item', query: '马桶', status: 'ready', results: [itemFurniture] },
  })
  const marketMarkup = markupOnly(render({ active: true, initialState: state }))
  const marketResults = sliceBetween(
    marketMarkup,
    'data-online-search-section="market"',
    'data-online-content-end',
  )
  assert.ok(marketResults.includes('data-online-item-filter="xinggu:50201"'))
  assert.equal(marketResults.includes('data-online-item-open="xinggu:1166"'), false)
  assert.equal(marketMarkup.includes('data-online-shops-search="true"'), false)

  const shopsState = { ...state, section: 'shops' }
  const shopsMarkup = markupOnly(render({ active: true, initialState: shopsState }))
  const shopsResults = sliceBetween(
    shopsMarkup,
    'data-online-search-section="shops"',
    'data-online-content-end',
  )
  assert.ok(shopsResults.includes('data-online-item-open="xinggu:1166"'))
  assert.equal(shopsResults.includes('data-online-item-filter="xinggu:50201"'), false)
  assert.equal(shopsMarkup.includes('data-online-market-search="true"'), false)
})

test('用户可见文案统一为市集：各板块不残留「联机」，心愿空态说明可从物品搜索添加', () => {
  const shopsState = initialOnlineState({
    section: 'shops',
    selectedItem: itemFurniture,
    shops: load(shopsData),
    marketSearch: { mode: 'item', query: '粉月季', status: 'ready', results: [itemCrop] },
    shopsSearch: { mode: 'item', query: '马桶', status: 'ready', results: [itemUnmapped] },
  })
  const consignState = initialOnlineState({
    section: 'consign',
    selectedItem: itemFurniture,
    consign: load(consignData),
  })
  const blueprintState = initialOnlineState({
    section: 'blueprints',
    blueprints: { query: '海边', page: 1, load: load(blueprintsData) },
    blueprintDetail: { open: true, id: 'bp-1', load: load(blueprintDetail) },
  })
  const planetState = initialOnlineState({
    section: 'market',
    planet: {
      open: true,
      code: 'ZZZZ9999',
      load: {
        status: 'empty',
        data: { ...planetFound, found: false, code: 'ZZZZ9999' },
        meta: META,
        error: null,
      },
    },
  })
  const wishlistState = initialOnlineState({ section: 'wishlist' })
  const markups = [
    render({ active: true }),
    render({ active: true, initialState: shopsState }),
    render({ active: true, initialState: consignState }),
    render({ active: true, initialState: blueprintState }),
    render({ active: true, initialState: planetState }),
    render({ active: true, initialState: wishlistState }),
  ].map(markupOnly)
  for (const markup of markups) {
    assert.equal(markup.includes('联机'), false, markup.slice(0, 200))
  }
  assert.ok(markups[0].includes('市集概况'))
  const wishlistMarkup = markups[5]
  assert.ok(wishlistMarkup.includes('心愿单为空，可在星海菜市或格连商店的物品搜索结果中添加'))
})

test('选择物品板块切换：受控市场选择通知父级切到商店，非受控落到商店，寄售保持寄售', () => {
  const runHarness = ({ controlled }) => {
    let state = initialOnlineState({ section: 'market' })
    state = reduceOnlineView(state, { type: 'search/submit', section: 'market', raw: '马桶' })
    state = reduceOnlineView(state, { type: 'search/submit', section: 'shops', raw: '圆凳' })
    let propSection = controlled ? 'market' : undefined
    let effectiveSection = propSection ?? state.section
    const requested = []
    const changes = []
    const dispatch = (action) => {
      state = reduceOnlineView(state, action)
      effectiveSection = propSection ?? state.section
    }
    const requestSection = (section, source) => {
      if (section === effectiveSection) return
      changes.push([section, source])
      state = reduceOnlineView(state, { type: 'section/change', section })
      requested.push(section)
      if (controlled) propSection = section
      effectiveSection = propSection ?? state.section
    }
    applyItemSelectTransition(effectiveSection, itemFurniture, requestSection, dispatch)
    return { state, effectiveSection, requested, changes }
  }

  const controlled = runHarness({ controlled: true })
  assert.deepEqual(controlled.requested, ['shops'])
  assert.deepEqual(controlled.changes, [['shops', 'nav']])
  assert.equal(controlled.effectiveSection, 'shops')
  assert.equal(controlled.state.section, 'shops')
  assert.equal(controlled.state.selectedItem?.catalogId, 'xinggu:1166')
  assert.equal(controlled.state.marketSearch.query, '')
  assert.equal(controlled.state.marketSearch.mode, null)
  assert.equal(controlled.state.shopsSearch.query, '圆凳')

  const uncontrolled = runHarness({ controlled: false })
  assert.deepEqual(uncontrolled.requested, ['shops'])
  assert.deepEqual(uncontrolled.changes, [['shops', 'nav']])
  assert.equal(uncontrolled.effectiveSection, 'shops')
  assert.equal(uncontrolled.state.section, 'shops')
  assert.equal(uncontrolled.state.selectedItem?.catalogId, 'xinggu:1166')
  assert.equal(uncontrolled.state.marketSearch.query, '')
  assert.equal(uncontrolled.state.shopsSearch.query, '圆凳')

  // 寄售分类内选择物品不发板块切换；不可用物品不通知也不选中。
  const consignEvents = []
  let consignState = initialOnlineState({ section: 'consign' })
  applyItemSelectTransition(
    'consign',
    itemFurniture,
    (section, source) => consignEvents.push([section, source]),
    (action) => {
      consignState = reduceOnlineView(consignState, action)
    },
  )
  assert.deepEqual(consignEvents, [])
  assert.equal(consignState.section, 'consign')
  assert.equal(consignState.selectedItem?.catalogId, 'xinggu:1166')

  const unavailableEvents = []
  let unavailableState = initialOnlineState({ section: 'market' })
  applyItemSelectTransition(
    'market',
    itemUnmapped,
    (section, source) => unavailableEvents.push([section, source]),
    (action) => {
      unavailableState = reduceOnlineView(unavailableState, action)
    },
  )
  assert.deepEqual(unavailableEvents, [])
  assert.equal(unavailableState.section, 'market')
  assert.equal(unavailableState.selectedItem, null)
})

test('交互：受控 section/onSectionChange/hideNav、× 清空关闭详情、换码聚焦菜市搜索、作物结果清空当前搜索', async () => {
  const window = new Window({ url: 'http://localhost/' })
  const globals = {
    window,
    document: window.document,
    navigator: window.navigator,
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
  const saved = new Map()
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  saved.set('IS_REACT_ACT_ENVIRONMENT', Object.getOwnPropertyDescriptor(globalThis, 'IS_REACT_ACT_ENVIRONMENT'))
  globalThis.IS_REACT_ACT_ENVIRONMENT = true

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
      root.render(React.createElement(OnlineView, props))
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
  const setValue = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  ).set

  try {
    // 受控 section 决定渲染板块；内部导航只通知父级，等待 prop 更新。
    const requested = []
    const controlled = await mount({
      active: false,
      section: 'shops',
      initialState: initialOnlineState({ section: 'shops' }),
      onSectionChange: (section) => requested.push(section),
    })
    assert.ok(controlled.container.querySelector('[data-online-panel="shops"]'))
    await click(controlled.container, '[data-online-section="market"]')
    assert.deepEqual(requested, ['market'])
    assert.ok(controlled.container.querySelector('[data-online-panel="shops"]'))

    await run(() => {
      controlled.root.render(
        React.createElement(OnlineView, {
          active: false,
          section: 'market',
          initialState: initialOnlineState({ section: 'shops' }),
          onSectionChange: (section) => requested.push(section),
        }),
      )
    })
    assert.ok(controlled.container.querySelector('[data-online-panel="market"]'))
    assert.equal(controlled.container.querySelector('[data-online-panel="shops"]'), null)

    await run(() => {
      controlled.root.render(
        React.createElement(OnlineView, {
          active: false,
          section: 'market',
          hideNav: true,
          initialState: initialOnlineState({ section: 'shops' }),
          onSectionChange: (section) => requested.push(section),
        }),
      )
    })
    assert.equal(controlled.container.querySelector('[data-online-nav="true"]'), null)
    assert.ok(controlled.container.querySelector('[data-online-panel="market"]'))

    // × 清空当前页签输入/结果，并关闭星球详情。
    const clearing = await mount({
      active: false,
      initialState: initialOnlineState({
        section: 'market',
        overview: load(overviewData),
        marketSearch: { mode: 'item', query: '粉月季', status: 'ready', results: [itemCrop] },
        planet: { open: true, code: 'ABCD1234', load: load(planetFound) },
      }),
    })
    const clearingInput = clearing.container.querySelector(
      '[data-online-market-search="true"] input',
    )
    assert.equal(clearingInput.value, '粉月季')
    assert.ok(clearing.container.querySelector('[data-online-planet-detail="true"]'))
    await click(clearing.container, '[data-online-search-clear="market"]')
    assert.equal(
      clearing.container.querySelector('[data-online-market-search="true"] input').value,
      '',
    )
    assert.equal(clearing.container.querySelector('[data-online-planet-detail="true"]'), null)
    assert.equal(clearing.container.querySelector('[data-online-item-filter]'), null)
    assert.ok(clearing.container.querySelector('[data-online-crop="粉月季"]'))

    // 受控父级忽略板块请求后，中间外部切换应清掉过期请求，之后外部切回同板块仍记 controlled。
    const staleRequested = []
    const staleControlled = await mount({
      active: false,
      section: 'market',
      initialState: initialOnlineState({ section: 'market' }),
      onSectionChange: (section) => staleRequested.push(section),
    })
    await click(staleControlled.container, '[data-online-section="shops"]')
    assert.deepEqual(staleRequested, ['shops'])
    const staleLogs = await captureLogs(async () => {
      await run(() => {
        staleControlled.root.render(
          React.createElement(OnlineView, {
            active: false,
            section: 'wishlist',
            initialState: initialOnlineState({ section: 'market' }),
            onSectionChange: (section) => staleRequested.push(section),
          }),
        )
      })
      await run(() => {
        staleControlled.root.render(
          React.createElement(OnlineView, {
            active: false,
            section: 'shops',
            initialState: initialOnlineState({ section: 'market' }),
            onSectionChange: (section) => staleRequested.push(section),
          }),
        )
      })
    })
    assert.ok(
      staleLogs
        .join('\n')
        .includes('event=online.section.change from=wishlist to=shops source=controlled'),
    )

    // 空格提交清空本地输入并隐藏 ×（菜市 / 商店 / 蓝图）。
    const blankMarket = await mount({
      active: false,
      initialState: initialOnlineState({ section: 'market' }),
    })
    const blankMarketInput = blankMarket.container.querySelector(
      '[data-online-market-search="true"] input',
    )
    await run(() => {
      setValue.call(blankMarketInput, '   ')
      blankMarketInput.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    assert.ok(blankMarket.container.querySelector('[data-online-search-clear="market"]'))
    await run(() => {
      blankMarketInput
        .closest('form')
        .dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
    })
    assert.equal(
      blankMarket.container.querySelector('[data-online-market-search="true"] input').value,
      '',
    )
    assert.equal(blankMarket.container.querySelector('[data-online-search-clear="market"]'), null)

    const blankShops = await mount({
      active: false,
      initialState: initialOnlineState({ section: 'shops' }),
    })
    const blankShopsInput = blankShops.container.querySelector(
      '[data-online-shops-search="true"] input',
    )
    await run(() => {
      setValue.call(blankShopsInput, '   ')
      blankShopsInput.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    assert.ok(blankShops.container.querySelector('[data-online-search-clear="shops"]'))
    await run(() => {
      blankShopsInput
        .closest('form')
        .dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
    })
    assert.equal(
      blankShops.container.querySelector('[data-online-shops-search="true"] input').value,
      '',
    )
    assert.equal(blankShops.container.querySelector('[data-online-search-clear="shops"]'), null)

    const blankBlueprintsApi = makeApi({
      blueprints: async () => ({
        ok: true,
        items: [],
        page: 1,
        totalPages: 0,
        total: 0,
        meta: META,
      }),
    })
    const blankBlueprints = await mount({
      active: false,
      api: blankBlueprintsApi,
      initialState: initialOnlineState({ section: 'blueprints' }),
    })
    const blankBlueprintInput = blankBlueprints.container.querySelector(
      '[data-online-blueprints-search="true"] input',
    )
    await run(() => {
      setValue.call(blankBlueprintInput, '   ')
      blankBlueprintInput.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    assert.ok(blankBlueprints.container.querySelector('[data-online-search-clear="blueprints"]'))
    await run(() => {
      blankBlueprintInput
        .closest('form')
        .dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
    })
    await run(() => {})
    assert.equal(
      blankBlueprints.container.querySelector('[data-online-blueprints-search="true"] input').value,
      '',
    )
    assert.equal(
      blankBlueprints.container.querySelector('[data-online-search-clear="blueprints"]'),
      null,
    )

    // 「换个星空码」关闭详情并聚焦菜市页签搜索框，发出 detail.change_code 日志。
    const planet = await mount({
      active: false,
      initialState: initialOnlineState({
        section: 'market',
        planet: {
          open: true,
          code: 'ZZZZ9999',
          load: {
            status: 'empty',
            data: { ...planetFound, found: false, code: 'ZZZZ9999' },
            meta: META,
            error: null,
          },
        },
      }),
    })
    const focusInput = planet.container.querySelector('[data-online-market-search="true"] input')
    const logs = await captureLogs(async () => {
      await click(planet.container, '[data-online-planet-change="true"]')
    })
    assert.equal(window.document.activeElement, focusInput)
    assert.equal(planet.container.querySelector('[data-online-planet-detail="true"]'), null)
    assert.ok(
      logs
        .join('\n')
        .includes('event=online.detail.change_code closed=true section=market focusedSearch=true'),
    )

    // 聚焦失败时 detail.change_code 记录实际 focusedSearch=false。
    const unfocusable = await mount({
      active: false,
      initialState: initialOnlineState({
        section: 'market',
        planet: {
          open: true,
          code: 'ZZZZ9999',
          load: {
            status: 'empty',
            data: { ...planetFound, found: false, code: 'ZZZZ9999' },
            meta: META,
            error: null,
          },
        },
      }),
    })
    const unfocusableInput = unfocusable.container.querySelector(
      '[data-online-market-search="true"] input',
    )
    unfocusableInput.focus = () => {}
    const unfocusLogs = await captureLogs(async () => {
      await click(unfocusable.container, '[data-online-planet-change="true"]')
    })
    assert.notEqual(window.document.activeElement, unfocusableInput)
    assert.ok(
      unfocusLogs
        .join('\n')
        .includes(
          'event=online.detail.change_code closed=true section=market focusedSearch=false',
        ),
    )

    // 菜市作物结果「设为筛选」清空当前页签搜索并选中该作物。
    const filtering = await mount({
      active: false,
      initialState: initialOnlineState({
        section: 'market',
        marketSearch: { mode: 'item', query: '粉月季', status: 'ready', results: [itemCrop] },
      }),
    })
    await click(filtering.container, '[data-online-item-filter="xinggu:50201"]')
    assert.equal(
      filtering.container.querySelector('[data-online-market-search="true"] input').value,
      '',
    )
    assert.equal(filtering.container.querySelector('[data-online-item-filter]'), null)
    assert.ok(filtering.container.querySelector('[data-online-crop="粉月季"][data-active="true"]'))

    // active 视图：懒加载待办日志、8 位码先查星球、未找到时物品搜索退路再清空。
    const api = makeApi({
      overview: async () => ({ ok: true, overview: overviewData, meta: META }),
      market: async (crop) => ({
        ok: true,
        crop,
        quotes: marketData.quotes,
        tops: marketData.tops,
        meta: META,
      }),
      planet: async (code) => ({
        ok: true,
        planet: { ...planetFound, found: false, code },
        meta: META,
      }),
      items: async () => ({ ok: true, items: [], meta: META }),
    })
    const lines = await captureLogs(async () => {
      const active = await mount({ active: true, api, initialState: initialOnlineState() })
      for (let index = 0; index < 4; index += 1) await run(() => {})
      const input = active.container.querySelector('[data-online-market-search="true"] input')
      await run(() => {
        setValue.call(input, 'ABC12345')
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
      })
      await run(() => {
        input.closest('form').dispatchEvent(
          new window.Event('submit', { bubbles: true, cancelable: true }),
        )
      })
      await run(() => {})
      assert.ok(active.container.querySelector('[data-online-planet-fallback="true"]'))
      assert.equal(api.calls.some((call) => call[0] === 'items'), false)
      await click(active.container, '[data-online-planet-fallback="true"]')
      await run(() => {})
      assert.ok(active.container.querySelector('[data-online-search-empty="true"]'))
      await click(active.container, '[data-online-search-clear="market"]')
    })
    const joined = lines.join('\n')
    assert.ok(joined.includes('event=online.load.pending section=market targets=overview'))
    assert.ok(joined.includes('event=online.load.pending section=market targets=market'))
    assert.ok(
      joined.includes('event=online.search.submit section=market mode=code hasValue=true found=false'),
    )
    assert.ok(joined.includes('event=online.search.code_fallback section=market offered=true'))
    assert.ok(joined.includes('event=online.search.submit section=market mode=item hasValue=true'))
    assert.ok(joined.includes('event=online.search.clear section=market source=ex'))
    assert.ok(api.calls.some((call) => call[0] === 'items'))
  } finally {
    for (const { root, container } of mounted) {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    }
    for (const [key, descriptor] of saved) {
      if (descriptor === undefined) delete globalThis[key]
      else Object.defineProperty(globalThis, key, descriptor)
    }
    await window.close()
  }
})

test('端到端契约：真实网关产出的星球详情按价格数组与对象条目渲染（不输出原始 JSON）', async () => {
  const catalog = {
    items: [
      { id: 'xinggu:1166', name: '板栗木陶瓷马桶', category: '家具', subcategory: '卫浴' },
      { id: 'xinggu:50201', name: '粉月季', category: '植物', subcategory: '花' },
      { id: 'xinggu:50270', name: '高山月季', category: '植物', subcategory: '花' },
      { id: 'xinggu:30109', name: '高山月季', category: '植物', subcategory: '花' },
    ],
  }
  const mapping = {
    'xinggu:1166': 4564,
    'xinggu:50201': 5882,
    'xinggu:50270': 5821,
    'xinggu:30109': 5821,
  }
  const reverse = { 4564: 'xinggu:1166', 5882: 'xinggu:50201', 5821: 'xinggu:30109' }
  const itemMap = {
    toOnlineId: (catalogId) =>
      Object.prototype.hasOwnProperty.call(mapping, catalogId) ? mapping[catalogId] : null,
    toCatalogItem: (onlineId) =>
      Object.prototype.hasOwnProperty.call(reverse, String(onlineId))
        ? reverse[String(onlineId)]
        : null,
  }
  const source = {
    fetchPlanet: async (code) => ({
      code,
      found: true,
      public: true,
      spec: '温带',
      updatedAt: '2026-12-15T10:00:00.000Z',
      galaxyId: 'G-77',
      prices: [
        { crop: '粉月季', price: 128, updatedAt: '2026-12-15T08:30:00.000Z', source: '星布终端' },
        { crop: '月见草', price: null, updatedAt: null, source: null },
      ],
      shelves: [{ onlineItemId: 4564 }, { onlineItemId: 7777 }, { onlineItemId: 5821 }],
      seeds: [{ onlineItemId: 5882 }],
      consign: [
        { onlineItemId: 4564, price: 388, flags: [] },
        { onlineItemId: 7777, price: null, flags: [] },
      ],
      consignAt: '2026-12-15T09:00:00.000Z',
      sources: ['xbgdtool', '社区补充'],
      source: '星布终端',
    }),
  }
  const gateway = createOnlineGateway({
    source,
    catalogStore: { load: async () => ({ catalog, etag: '"offline-contract"' }) },
    itemMap,
    log: { info() {}, warn() {}, error() {} },
    now: () => Date.parse('2026-12-15T15:05:00.000Z'),
  })
  const result = await gateway.planet('abcd1234')
  assert.deepEqual(result.data.planet.prices, [
    { crop: '粉月季', price: 128, updatedAt: '2026-12-15T08:30:00.000Z', source: '星布终端' },
    { crop: '月见草', price: null, updatedAt: null, source: null },
  ])
  assert.equal(result.data.planet.shelves.find((entry) => entry.onlineItemId === 7777).title, null)
  assert.equal(result.data.planet.shelves.find((entry) => entry.onlineItemId === 5821).catalogId, 'xinggu:30109')

  const state = initialOnlineState({
    planet: {
      open: true,
      code: 'ABCD1234',
      load: load(result.data.planet, result.meta),
    },
  })
  const detail = sliceBetween(
    markupOnly(render({ active: true, initialState: state })),
    'data-online-planet-detail="true"',
    'data-online-content-end',
  )
  const rosePrice = sliceBetween(detail, 'data-online-planet-price="粉月季"', '</div>')
  assert.ok(rosePrice.includes('128'))
  assert.ok(rosePrice.includes('2026-12-15 16:30'))
  assert.ok(rosePrice.includes('星布终端'))
  const missingPrice = sliceBetween(detail, 'data-online-planet-price="月见草"', '</div>')
  assert.ok(missingPrice.includes('—'))
  // 已映射条目显示图鉴名称，未映射条目显示数字 onlineItemId。
  assert.ok(detail.includes('板栗木陶瓷马桶'))
  assert.ok(detail.includes('粉月季'))
  assert.ok(detail.includes('高山月季'))
  assert.ok(detail.includes('7777'))
  assert.ok(detail.includes('板栗木陶瓷马桶 · 388'))
  assert.ok(detail.includes('温带'))
  // 任何对象条目都不能被序列化成原始 JSON。
  assert.equal(detail.includes('{"'), false)
  assert.equal(detail.includes('"onlineItemId"'), false)
  assert.equal(detail.includes('"catalogId"'), false)
})

test('SSR 纯文本转义：上游文本中的 HTML 不会作为标签渲染', () => {
  const state = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load({ ...overviewData, cropNote: '<img src=x onerror=alert(1)>说明' }),
    market: {
      粉月季: load({
        ...marketData,
        quotes: [
          {
            code: 'ABCD1234',
            price: 128,
            updatedAt: META.fetchedAt,
            source: '<script>alert(1)</script>',
          },
        ],
      }),
    },
  })
  const markup = markupOnly(render({ active: true, initialState: state }))
  assert.equal(markup.includes('<script>alert(1)</script>'), false)
  assert.equal(markup.includes('<img src=x'), false)
  assert.ok(markup.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(markup.includes('&lt;img src=x onerror=alert(1)&gt;说明'))
})

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

test('日志：每个 log_point 字段完整且不包含搜索原文、星空码或心愿单标题', async () => {
  const lines = await captureLogs(() => {
    logOnlineSectionChange('market', 'shops')
    logOnlineSectionChange('shops', 'market', 'planet_code')
    logOnlineSectionChange('market', 'wishlist', 'controlled')
    logOnlineSearch({ mode: 'code', formatHint: false }, 1)
    logOnlineSearch({ mode: 'item', formatHint: true }, 0)
    logOnlineSearchSubmit('market', 'code', true, true)
    logOnlineSearchSubmit('shops', 'item', true)
    logOnlineSearchSubmit('market', 'empty', false)
    logOnlineSearchClear('market', 'ex')
    logOnlineSearchClear('shops', 'item/select')
    logOnlineSearchClear('blueprints', 'empty')
    logOnlineSearchCodeFallback('market')
    logOnlineLoadPending('shops', 'shops')
    logOnlineDetailChangeCode(true)
    logOnlineDetailChangeCode(false)
    logOnlineItemOpen(true, true)
    logOnlineItemOpen(false, false)
    logOnlineWishlistStart(3)
    logOnlineWishlistDone({ ok: 1, empty: 1, failed: 1 })
    logOnlineCopy(true)
    logOnlineCopy(false)
    logOnlinePlanetNotFound()
    logOnlineThumbnailFallback('bp-1')
  })
  const joined = lines.join('\n')
  assert.ok(joined.includes('event=online.view.section.change from=market to=shops'))
  assert.ok(joined.includes('event=online.section.change from=market to=shops source=nav'))
  assert.ok(joined.includes('event=online.section.change from=shops to=market source=planet_code'))
  assert.ok(joined.includes('event=online.section.change from=market to=wishlist source=controlled'))
  assert.ok(joined.includes('event=online.view.search mode=code formatHint=false resultCount=1'))
  assert.ok(joined.includes('event=online.view.search mode=item formatHint=true resultCount=0'))
  assert.ok(joined.includes('event=online.search.submit section=market mode=code hasValue=true found=true'))
  assert.ok(joined.includes('event=online.search.submit section=shops mode=item hasValue=true'))
  assert.ok(joined.includes('event=online.search.submit section=market mode=empty hasValue=false'))
  assert.ok(joined.includes('event=online.search.clear section=market source=ex'))
  assert.ok(joined.includes('event=online.search.clear section=shops source=item/select'))
  assert.ok(joined.includes('event=online.search.clear section=blueprints source=empty'))
  assert.ok(joined.includes('event=online.search.code_fallback section=market offered=true'))
  assert.ok(joined.includes('event=online.load.pending section=shops targets=shops'))
  assert.ok(joined.includes('event=online.detail.change_code closed=true section=market focusedSearch=true'))
  assert.ok(joined.includes('event=online.detail.change_code closed=true section=market focusedSearch=false'))
  assert.ok(joined.includes('event=online.view.item.open available=true isCrop=true'))
  assert.ok(joined.includes('event=online.view.item.open available=false isCrop=false'))
  assert.ok(joined.includes('event=online.view.wishlist.check.start count=3'))
  assert.ok(joined.includes('event=online.view.wishlist.check.done ok=1 empty=1 failed=1'))
  assert.ok(joined.includes('event=online.view.copy ok=true'))
  assert.ok(joined.includes('event=online.view.copy ok=false'))
  assert.ok(joined.includes('event=online.view.planet.notfound'))
  assert.ok(joined.includes('event=online.view.blueprint.thumbnail.fallback blueprintId=bp-1'))
  // 日志字段中不应出现用户输入或物品名称（这里只验证格式化的字段不含额外文本）。
  for (const line of lines) {
    assert.equal(line.includes('粉月季'), false)
    assert.equal(line.includes('板栗木'), false)
  }
})

test('搜索竞态：旧 query 的成功/失败响应被忽略，当前 query 生效', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'search/submit', raw: '粉月季' })
  const staleSuccess = reduceOnlineView(state, {
    type: 'search/success',
    query: '旧词',
    results: [itemFurniture],
  })
  assert.equal(staleSuccess, state)
  const staleFailure = reduceOnlineView(state, {
    type: 'search/failure',
    query: '旧词',
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal(staleFailure, state)

  state = reduceOnlineView(state, { type: 'search/success', query: '粉月季', results: [itemCrop] })
  assert.equal(state.marketSearch.status, 'ready')
  assert.deepEqual(state.marketSearch.results.map((item) => item.catalogId), ['xinggu:50201'])

  // 新搜索发出后，旧 query 的慢响应不能覆盖新的加载态。
  state = reduceOnlineView(state, { type: 'search/submit', raw: '马桶' })
  const ignored = reduceOnlineView(state, {
    type: 'search/success',
    query: '粉月季',
    results: [itemCrop],
  })
  assert.equal(ignored, state)
  assert.equal(ignored.marketSearch.query, '马桶')
  assert.equal(ignored.marketSearch.status, 'loading')
  assert.deepEqual(ignored.marketSearch.results, [])

  const applied = reduceOnlineView(state, {
    type: 'search/success',
    query: '马桶',
    results: [itemFurniture],
  })
  assert.equal(applied.marketSearch.status, 'ready')
  assert.deepEqual(applied.marketSearch.results.map((item) => item.catalogId), ['xinggu:1166'])
})

test('星蓝图竞态：query/page 不匹配的成功/失败响应被忽略，匹配的生效', () => {
  let state = initialOnlineState({ section: 'blueprints' })
  state = reduceOnlineView(state, { type: 'blueprints/start', query: '', page: 1 })
  state = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '',
    page: 1,
    data: blueprintsData,
  })
  assert.equal(state.blueprints.load.status, 'ready')

  state = reduceOnlineView(state, { type: 'blueprints/start', query: '海边', page: 1 })
  const staleSuccess = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '',
    page: 1,
    data: blueprintsData,
  })
  assert.equal(staleSuccess, state)
  const staleFailure = reduceOnlineView(state, {
    type: 'blueprints/failure',
    query: '',
    page: 1,
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal(staleFailure, state)
  state = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '海边',
    page: 1,
    data: { ...blueprintsData, items: [blueprintsData.items[0]], total: 1, totalPages: 1 },
  })
  assert.equal(state.blueprints.query, '海边')
  assert.equal(state.blueprints.load.status, 'ready')

  // 翻页竞态：旧页响应不能覆盖新页加载态。
  state = reduceOnlineView(state, { type: 'blueprints/start', query: '海边', page: 2 })
  const stalePage = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '海边',
    page: 1,
    data: blueprintsData,
  })
  assert.equal(stalePage, state)
  const stalePageFailure = reduceOnlineView(state, {
    type: 'blueprints/failure',
    query: '海边',
    page: 1,
    error: { kind: 'network', message: '无法连接到插件服务' },
  })
  assert.equal(stalePageFailure, state)

  const applied = reduceOnlineView(state, {
    type: 'blueprints/success',
    query: '海边',
    page: 2,
    data: { ...blueprintsData, page: 2, totalPages: 2 },
  })
  assert.equal(applied.blueprints.page, 2)
  assert.equal(applied.blueprints.load.status, 'ready')
  assert.equal(applied.blueprints.load.data.page, 2)
})

test('心愿单项检查保留星空码、价格、更新时间与来源，重跑时保留旧详情', () => {
  const wishA = { catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', addedAt: '2026-12-15T00:00:00.000Z' }
  let state = initialOnlineState({ wishlist: [wishA] })
  state = reduceOnlineView(state, { type: 'wishlist/check-start', catalogIds: [wishA.catalogId], at: '2026-12-15T15:05:00.000Z' })
  state = reduceOnlineView(state, {
    type: 'wishlist/check-item',
    catalogId: wishA.catalogId,
    status: 'ok',
    shopsCount: 1,
    consignCount: 2,
    error: null,
    checkedAt: '2026-12-15T15:05:01.000Z',
    shops: [{ code: 'SHOP1111', updatedAt: '2026-12-15T13:00:00.000Z', source: '格连商店' }],
    consign: [
      { code: 'CONS2222', price: 388, updatedAt: '2026-12-15T12:00:00.000Z', source: '寄售' },
      { code: 'CONS3333', price: null, updatedAt: null, source: null },
    ],
  })
  const stored = state.wishlistCheck.items[wishA.catalogId]
  assert.deepEqual(stored.shops, [
    { code: 'SHOP1111', updatedAt: '2026-12-15T13:00:00.000Z', source: '格连商店' },
  ])
  assert.deepEqual(stored.consign, [
    { code: 'CONS2222', price: 388, updatedAt: '2026-12-15T12:00:00.000Z', source: '寄售' },
    { code: 'CONS3333', price: null, updatedAt: null, source: null },
  ])

  // 重新检查开始后，旧详情仍在，直到新结果到达。
  state = reduceOnlineView(state, { type: 'wishlist/check-start', catalogIds: [wishA.catalogId], at: '2026-12-15T15:06:00.000Z' })
  assert.deepEqual(state.wishlistCheck.items[wishA.catalogId].shops, stored.shops)
  assert.deepEqual(state.wishlistCheck.items[wishA.catalogId].consign, stored.consign)
})

test('复制反馈在打开其它星球或切换板块时清除', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'planet/open', code: 'ABCD1234' })
  state = reduceOnlineView(state, { type: 'copy/result', ok: true })
  assert.equal(state.copyFeedback?.ok, true)
  state = reduceOnlineView(state, { type: 'planet/open', code: 'EFGH5678' })
  assert.equal(state.copyFeedback, null)

  state = reduceOnlineView(state, { type: 'copy/result', ok: false })
  assert.equal(state.copyFeedback?.ok, false)
  state = reduceOnlineView(state, { type: 'section/change', section: 'shops' })
  assert.equal(state.copyFeedback, null)
})

test('SSR 复制反馈：常规板块显示全局浮条，星球详情只在详情内显示', () => {
  const marketState = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: { 粉月季: load(marketData) },
    copyFeedback: { ok: true, message: '已复制星空码' },
  })
  const marketMarkup = markupOnly(render({ active: true, initialState: marketState }))
  assert.ok(marketMarkup.includes('pp-online-copy-toast'))
  assert.equal(countMatches(marketMarkup, /data-online-copy-feedback="ok"/g), 1)
  assert.ok(marketMarkup.includes('已复制星空码'))

  const planetMarkup = markupOnly(
    render({
      active: true,
      initialState: initialOnlineState({
        planet: { open: true, code: 'ABCD1234', load: load(planetFound) },
        copyFeedback: { ok: true, message: '已复制星空码' },
      }),
    }),
  )
  assert.equal(countMatches(planetMarkup, /data-online-copy-feedback="ok"/g), 1)
  assert.equal(planetMarkup.includes('pp-online-copy-toast'), false)
})

test('SSR 菜市初始态：加载中不误报暂无报价，概况失败显示错误重试，概况成功无作物才显示暂无报价', () => {
  const initial = markupOnly(render({ active: true, initialState: initialOnlineState({ section: 'market' }) }))
  const initialMarket = sliceBetween(initial, 'data-online-panel="market"', '</section>')
  assert.ok(initialMarket.includes('正在加载菜市报价'))
  assert.equal(initialMarket.includes('暂无报价'), false)

  const overviewLoading = initialOnlineState({
    section: 'market',
    overview: { status: 'loading', data: null, meta: null, error: null },
  })
  const loadingMarket = sliceBetween(
    markupOnly(render({ active: true, initialState: overviewLoading })),
    'data-online-panel="market"',
    '</section>',
  )
  assert.ok(loadingMarket.includes('正在加载菜市报价'))
  assert.equal(loadingMarket.includes('暂无报价'), false)

  const overviewFailed = initialOnlineState({
    section: 'market',
    overview: {
      status: 'error',
      data: null,
      meta: null,
      error: { kind: 'network', message: '无法连接到插件服务' },
    },
  })
  const failedMarket = sliceBetween(
    markupOnly(render({ active: true, initialState: overviewFailed })),
    'data-online-panel="market"',
    '</section>',
  )
  assert.ok(failedMarket.includes('无法连接到插件服务'))
  assert.ok(failedMarket.includes('data-online-error="network"'))
  assert.ok(failedMarket.includes('data-online-retry="true"'))
  assert.equal(failedMarket.includes('暂无报价'), false)

  const noCrops = initialOnlineState({
    section: 'market',
    overview: load({ ...overviewData, crops: [] }),
  })
  const noCropsMarket = sliceBetween(
    markupOnly(render({ active: true, initialState: noCrops })),
    'data-online-panel="market"',
    '</section>',
  )
  assert.ok(noCropsMarket.includes('暂无报价'))
})

test('SSR 心愿详情：逐项展示星空码、寄售价格、更新时间与来源，空价格不显示 0', () => {
  const wishA = { catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', addedAt: '2026-12-15T00:00:00.000Z' }
  const wishB = { catalogId: 'xinggu:1520', title: '印花小圆凳', addedAt: '2026-12-15T00:00:00.000Z' }
  const state = initialOnlineState({
    section: 'wishlist',
    wishlist: [wishA, wishB],
    wishlistCheck: {
      running: false,
      items: {
        'xinggu:1166': {
          catalogId: 'xinggu:1166',
          status: 'ok',
          shopsCount: 1,
          consignCount: 2,
          error: null,
          checkedAt: '2026-12-15T15:00:00.000Z',
          shops: [{ code: 'SHOP1111', updatedAt: '2026-12-15T13:00:00.000Z', source: '格连商店' }],
          consign: [
            { code: 'CONS2222', price: 388, updatedAt: '2026-12-15T12:00:00.000Z', source: '寄售' },
            { code: 'CONS3333', price: null, updatedAt: null, source: null },
          ],
        },
        'xinggu:1520': {
          catalogId: 'xinggu:1520',
          status: 'empty',
          shopsCount: 0,
          consignCount: 0,
          error: null,
          checkedAt: '2026-12-15T15:00:01.000Z',
          shops: [],
          consign: [],
        },
      },
      summary: { ok: 1, empty: 1, failed: 0 },
    },
  })
  const panel = sliceBetween(
    markupOnly(render({ active: true, initialState: state })),
    'data-online-panel="wishlist"',
    '</section>',
  )
  const firstWish = sliceBetween(panel, 'data-online-wishlist-item="xinggu:1166"', 'data-online-wishlist-item="xinggu:1520"')
  assert.ok(firstWish.includes('data-online-wish-shop="SHOP1111"'))
  assert.match(firstWish, /data-online-wish-shop="SHOP1111"[\s\S]*?title="点击复制星空码"[\s\S]*?>SHOP1111<\/button>/)
  assert.ok(firstWish.includes('SHOP1111'))
  assert.ok(firstWish.includes('2026-12-15 21:00'))
  assert.ok(firstWish.includes('格连商店'))
  assert.ok(firstWish.includes('data-online-wish-consign="CONS2222"'))
  assert.match(firstWish, /data-online-wish-consign="CONS2222"[\s\S]*?title="点击复制星空码"[\s\S]*?>CONS2222<\/button>/)
  assert.ok(firstWish.includes('data-online-wish-price="388"'))
  assert.ok(firstWish.includes('388'))
  assert.ok(firstWish.includes('2026-12-15 20:00'))
  assert.ok(firstWish.includes('寄售'))
  assert.ok(firstWish.includes('data-online-wish-consign="CONS3333"'))
  assert.equal(firstWish.includes('data-online-wish-price="null"'), false)
  assert.equal(firstWish.includes('价格 0'), false)
  // 空的第二项不渲染详情列表。
  const secondWish = panel.slice(panel.indexOf('data-online-wishlist-item="xinggu:1520"'))
  assert.equal(secondWish.includes('data-online-wish-shop='), false)
  assert.equal(secondWish.includes('data-online-wish-consign='), false)
})

// ---------------------------------------------------------------------------
// Market / shop / consignment directories (2026-12 redesign)
// ---------------------------------------------------------------------------

test('联机：item/clear 清空选中物品并重置商店/寄售状态', () => {
  let state = initialOnlineState()
  state = reduceOnlineView(state, { type: 'item/select', item: itemFurniture })
  state = reduceOnlineView(state, { type: 'shops/start', item: itemFurniture })
  state = reduceOnlineView(state, { type: 'shops/success', data: shopsData })
  state = reduceOnlineView(state, { type: 'consign/start', item: itemFurniture })
  state = reduceOnlineView(state, { type: 'consign/success', data: consignData })
  state = reduceOnlineView(state, { type: 'copy/result', ok: true })

  state = reduceOnlineView(state, { type: 'item/clear' })
  assert.equal(state.selectedItem, null)
  assert.equal(state.shops.status, 'idle')
  assert.equal(state.shops.data, null)
  assert.equal(state.consign.status, 'idle')
  assert.equal(state.consign.data, null)
  assert.equal(state.copyFeedback, null)
  assert.equal(state.section, 'shops', '清空物品不应切换当前板块')
})

test('SSR 菜市：作物图标、参考价与收购概况', () => {
  const overview = {
    ...overviewData,
    cropDetails: [
      {
        name: '粉月季',
        catalogId: 'xinggu:50201',
        icon: 'https://xbgd.pid.im/assets/standalone/54355.png',
        price: 120,
        planetCount: 12,
        quoteCount: 34,
      },
      {
        name: '月见草',
        catalogId: 'xinggu:50202',
        icon: null,
        price: null,
        planetCount: 0,
        quoteCount: 0,
      },
    ],
  }
  const state = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overview),
    market: { 粉月季: load(marketData) },
  })
  const market = sliceBetween(
    markupOnly(render({ active: true, initialState: state })),
    'data-online-panel="market"',
    '</section>',
  )
  assert.ok(market.includes('data-online-market-summary="true"'))
  assert.ok(market.includes('https://xbgd.pid.im/assets/standalone/54355.png'))
  assert.ok(market.includes('120 碎钱'))
  assert.ok(market.includes('12 个星球 · 34 条报价'))
  assert.ok(market.includes('今日参考价'))
  // 第二项没有图标：回退到作物名首字。
  assert.ok(market.includes('pp-online-icon-fallback'))
})

test('SSR 格连商店：初始商店列表、热门物品与分页', () => {
  const listStores = [
    {
      code: 'SHOP1111',
      updatedAt: '2026-12-15T13:00:00.000Z',
      source: 'xbgdtool',
      galaxy: 3,
      shelves: [
        {
          onlineItemId: 4564,
          catalogId: 'xinggu:1166',
          title: '板栗木陶瓷马桶',
          category: '家具',
          icon: 'https://xbgd.pid.im/assets/standalone/25221.png',
        },
      ],
      seeds: [
        {
          onlineItemId: 5882,
          catalogId: 'xinggu:50201',
          title: '粉月季',
          category: '植物',
        },
      ],
    },
    {
      code: 'SHOP2222',
      updatedAt: '2026-12-15T13:05:00.000Z',
      source: 'xbgdtool',
      galaxy: 1,
      shelves: [],
      seeds: [],
    },
  ]
  const overview = {
    ...overviewData,
    hotItems: [
      {
        onlineItemId: 4564,
        catalogId: 'xinggu:1166',
        title: '板栗木陶瓷马桶',
        category: '家具',
        icon: 'https://xbgd.pid.im/assets/standalone/25221.png',
        count: 8,
      },
      {
        onlineItemId: 3776,
        catalogId: null,
        title: '印花小圆凳',
        category: '家具',
        count: 3,
      },
    ],
  }
  const state = initialOnlineState({ section: 'shops', overview: load(overview) })
  const panel = sliceBetween(
    markupOnly(
      render({
        active: true,
        initialState: state,
        initialShopList: {
          status: 'ready',
          stores: listStores,
          page: 1,
          hasMore: true,
          meta: META,
          error: null,
          loadedAt: 1_700_000_000_000,
        },
      }),
    ),
    'data-online-panel="shops"',
    '</section>',
  )
  assert.ok(panel.includes('data-online-shop-directory="true"'))
  assert.ok(panel.includes('data-online-hot-items="true"'))
  assert.match(panel, /data-online-hot-item="xinggu:1166"/)
  assert.match(panel, /data-online-hot-item="3776"[^>]*disabled/)
  assert.ok(panel.includes('8 家'))
  assert.ok(panel.includes('data-online-hot-items'))
  assert.ok(panel.includes('data-online-shop-list-summary="true"'))
  assert.ok(panel.includes('已展示 <strong>2</strong> 家星球商店'))
  assert.ok(panel.includes('data-online-store="SHOP1111"'))
  assert.ok(panel.includes('data-online-store="SHOP2222"'))
  assert.ok(panel.includes('data-online-store-code="SHOP2222"'))
  assert.ok(panel.includes('https://xbgd.pid.im/assets/standalone/25221.png'))
  assert.ok(panel.includes('星系 3'))
  assert.ok(panel.includes('pp-online-seed'))
  assert.ok(panel.includes('粉月季'))
  assert.ok(panel.includes('data-online-shop-more="true"'))
  assert.ok(panel.includes('还有更多'))

  const stalePanel = sliceBetween(
    markupOnly(
      render({
        active: true,
        initialState: state,
        initialShopList: {
          status: 'stale',
          stores: listStores,
          page: 1,
          hasMore: false,
          meta: META,
          error: { kind: 'timeout', message: '请求超时' },
          loadedAt: 1_700_000_000_000,
        },
      }),
    ),
    'data-online-panel="shops"',
    '</section>',
  )
  assert.ok(stalePanel.includes('data-online-stale="true"'))
  assert.ok(stalePanel.includes('格连商店列表可能已过期'))
  assert.ok(stalePanel.includes('data-online-store="SHOP1111"'))
  assert.equal(stalePanel.includes('data-online-shop-more="true"'), false)

  const emptyPanel = sliceBetween(
    markupOnly(
      render({
        active: true,
        initialState: state,
        initialShopList: {
          status: 'ready',
          stores: [],
          page: 1,
          hasMore: false,
          meta: META,
          error: null,
          loadedAt: 1_700_000_000_000,
        },
      }),
    ),
    'data-online-panel="shops"',
    '</section>',
  )
  assert.ok(emptyPanel.includes('暂无格连商店记录'))
})

test('SSR 寄售：初始物品目录、最低价摘要与未映射禁用', () => {
  const overview = {
    ...overviewData,
    consignItems: [
      {
        onlineItemId: 4564,
        catalogId: 'xinggu:1166',
        title: '板栗木陶瓷马桶',
        category: '家具',
        subcategory: '卫浴',
        icon: 'https://xbgd.pid.im/assets/standalone/25221.png',
        count: 5,
        minPrice: 266,
      },
      {
        onlineItemId: 3776,
        catalogId: 'xinggu:1520',
        title: '印花小圆凳',
        category: '家具',
        subcategory: '卫浴',
        count: 2,
        minPrice: 0,
      },
      {
        onlineItemId: 5847,
        catalogId: null,
        title: '大花马齿苋',
        category: '植物',
        subcategory: '花卉',
        count: 1,
        minPrice: 10,
      },
    ],
  }
  const state = initialOnlineState({ section: 'consign', overview: load(overview) })
  const panel = sliceBetween(
    markupOnly(render({ active: true, initialState: state })),
    'data-online-panel="consign"',
    '</section>',
  )
  assert.ok(panel.includes('data-online-consign-directory="true"'))
  assert.ok(panel.includes('data-online-consign-summary="true"'))
  assert.ok(panel.includes('种物品在寄售'))
  assert.ok(panel.includes('累计'))
  assert.ok(panel.includes('266'))
  assert.ok(panel.includes('碎钱起'))
  assert.ok(panel.includes('按热度'))
  assert.ok(panel.includes('按低价'))
  assert.match(panel, /data-online-consign-sort="hot"[^>]*data-active="true"/)
  assert.match(panel, /data-online-consign-item="xinggu:1166"/)
  assert.match(panel, /data-online-consign-item="xinggu:1520"/)
  assert.match(panel, /data-online-consign-item="5847"[^>]*disabled/)
  assert.ok(panel.includes('价格未知'))
    assert.ok(panel.includes('暂无市集数据'))
  assert.ok(panel.includes('data-online-consign-category="all"'))
  assert.ok(panel.includes('data-online-consign-category="卫浴"'))
  assert.ok(panel.includes('data-online-consign-category="花卉"'))
  assert.ok(panel.includes('大花马齿苋'))
})

test('联机列表在受限侧栏内拥有独立纵向滚动区', () => {
  const html = render({ active: true })
  const rootRule = html.match(/\.pp-online-root\{([^}]*)\}/)?.[1] ?? ''
  assert.match(rootRule, /flex:1 1 auto/)
  assert.match(rootRule, /min-height:0/)
  assert.match(rootRule, /overflow-y:auto/)
  assert.match(rootRule, /overflow-x:hidden/)
  // 滚动容器的直接子项不能收缩，否则带 overflow:hidden 的面板会被裁掉列表内容。
  assert.match(html, /\.pp-online-root>\*\{flex:0 0 auto;\}/)
})

// ---------------------------------------------------------------------------
// 45s client cache with injected fake clock / fetch
// ---------------------------------------------------------------------------

test('注入 fake fetch + 假时钟：45s 内命中客户端缓存不重复请求，超过 45s 重新请求；可注入 OnlineView', async () => {
  let clock = 1_000_000
  let fetchCount = 0
  const fetches = []
  const fetchImpl = async (url) => {
    fetchCount += 1
    fetches.push(String(url))
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        overview: overviewData,
        meta: META,
      }),
    }
  }
  const client = onlineApi.createOnlineApiClient({
    fetchImpl,
    now: () => clock,
  })
  const first = await client.overview()
  assert.equal(first.ok, true)
  assert.equal(fetchCount, 1)

  clock += 44_999
  const second = await client.overview()
  assert.equal(second.ok, true)
  assert.equal(second.overview.gameDay, '42')
  assert.equal(fetchCount, 1, '45s 内应命中缓存')

  clock += 2
  const third = await client.overview()
  assert.equal(third.ok, true)
  assert.equal(fetchCount, 2, '超过 45s 应重新请求')
  assert.ok(fetches.every((url) => url.startsWith('/petit-planet/api/online/overview')))

  // 注入 client 后的视图可 SSR 渲染（effects 不执行，不额外触网）。
  const state = initialOnlineState({
    section: 'market',
    marketCrop: '粉月季',
    overview: load(overviewData),
    market: { 粉月季: load(marketData) },
  })
  const markup = markupOnly(render({ active: true, api: client, initialState: state }))
  assert.ok(markup.includes('游戏日 42'))
  assert.equal(fetchCount, 2)
})

test('inactive 时 fake api 不被调用（SSR 不执行 effects，且首屏状态不触发加载）', () => {
  const api = makeApi()
  const markup = markupOnly(render({ active: false, api }))
  assert.ok(markup.includes('data-online-root="true"'))
  assert.equal(api.calls.length, 0)
})
