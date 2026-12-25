// Offline tests for src/host/market-publish.js.
//
// Everything is injected: fake auth/source/service/lookup/writer/clock/log.
// No real network, no cookies/tokens except fake marker values in assertions
// that prove they never reach logs.

import assert from 'node:assert/strict'
import test from 'node:test'

import { createMarketPublisher } from '../src/host/market-publish.js'

const BASE_TIME = Date.parse('2026-12-25T00:00:00.000Z')
const EXACT_STALE_MESSAGE = '无法确认当前市集数据，请稍后重试'
const EXACT_FINGERPRINT_MESSAGE = '市集数据已变化，请重新预览后再发布'
const EXACT_SYNC_WARNING = '发布到星布终端可能同步到星光小站（shareSanha 默认开启）'
const TARGET_ORDER = ['official-crops', 'official-seeds', 'official-goods', 'xbgdtool']
const LABELS = {
  'official-crops': '官方菜市（作物）',
  'official-seeds': '官方菜市（种子）',
  'official-goods': '官方商店（商品）',
  xbgdtool: '星布终端（菜价/种子/商店）',
}

function createLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields: fields ?? {} })
  return {
    entries,
    log: { info: record('info'), warn: record('warn'), error: record('error') },
    events: (name) => entries.filter((entry) => entry.event === name),
  }
}

function marketError(kind, message, extra = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = kind
  Object.assign(error, extra)
  return error
}

function makeItem(itemId, name, price = 10) {
  return {
    itemId: String(itemId),
    name,
    iconUrl: '',
    price,
    priceMultiplier: null,
    categoryName: '',
    categoryL1: '',
    categoryL2: '',
  }
}

function createHome(overrides = {}) {
  const base = {
    player: { uid: '1', nickname: 'tester', avatar: '' },
    crops: [makeItem(1, '苹果', 10), makeItem(2, '萝卜', 20)],
    seeds: [makeItem(3, '土豆', 5)],
    goods: [makeItem(4, '小圆凳', 100)],
    countdowns: {
      crop: { remainSeconds: 100, refreshStart: null, refreshEnd: '2026-12-25T06:00:00.000Z', serverTime: '2026-12-25T00:00:00.000Z' },
      seed: { remainSeconds: 200, refreshStart: null, refreshEnd: '2026-12-26T06:00:00.000Z', serverTime: '2026-12-25T00:00:00.000Z' },
      goods: { remainSeconds: 300, refreshStart: null, refreshEnd: '2026-12-27T06:00:00.000Z', serverTime: '2026-12-25T00:00:00.000Z' },
      weekly: { remainSeconds: 400, refreshStart: null, refreshEnd: '2026-12-28T06:00:00.000Z', serverTime: '2026-12-25T00:00:00.000Z' },
    },
    visitCode: { available: true, code: 'ABCD1234', remainSeconds: 300 },
    timezone: 'Asia/Shanghai',
    flags: { cropPriceFromMuip: false, cropPriceFromMarketPool: false },
    lastSaveTime: '2026-12-25T00:00:00.000Z',
  }
  return { ...base, ...overrides }
}

function unique(onlineItemId, title, extra = {}) {
  return {
    status: 'unique',
    item: {
      catalogId: `cat-${onlineItemId}`,
      title,
      category: 'crop',
      subcategory: '',
      isCrop: true,
      onlineItemId,
      available: true,
      ...extra,
    },
  }
}

function defaultLookupMap() {
  return {
    苹果: unique(1001, '苹果'),
    萝卜: { status: 'not-found' },
    土豆: { status: 'not-found' },
    土豆种子: unique(2002, '土豆种子'),
    小圆凳: unique(3003, '小圆凳'),
  }
}

function createLookup(custom) {
  const map = custom ?? defaultLookupMap()
  const calls = []
  return {
    calls,
    async resolve(name, category) {
      calls.push({ name, category })
      const found = Object.prototype.hasOwnProperty.call(map, name) ? map[name] : { status: 'not-found' }
      return found
    },
  }
}

function createSource(impl = {}) {
  const calls = { market: [], goods: [] }
  return {
    calls,
    async publishMarket(token, payload) {
      calls.market.push({ token, ...payload })
      if (impl.publishMarket) return impl.publishMarket(token, payload, calls.market.length)
      return { remoteIds: [`market-${calls.market.length}`] }
    },
    async publishGoods(token, payload) {
      calls.goods.push({ token, ...payload })
      if (impl.publishGoods) return impl.publishGoods(token, payload, calls.goods.length)
      return { remoteIds: [`goods-${calls.goods.length}`] }
    },
  }
}

function createAuth({ accountKey = 'acc-1', runPublish, asyncStatus = false, statusFn } = {}) {
  let key = accountKey
  const counters = { publish: 0, status: 0 }
  return {
    counters,
    status() {
      counters.status += 1
      if (statusFn) return statusFn(key)
      const value = { accountKey: key, bound: key !== null }
      return asyncStatus ? Promise.resolve(value) : value
    },
    setAccountKey(next) {
      key = next
    },
    async runPublish(fn) {
      counters.publish += 1
      if (runPublish) return runPublish(fn)
      return fn('fake-token')
    },
  }
}

function createWriter(impl) {
  const calls = []
  return {
    calls,
    async publish(payload) {
      calls.push(payload)
      if (impl) return impl(payload, calls.length)
      return {
        counts: { prices: payload.prices.length, seeds: payload.seeds.length, shop: payload.shop.length },
        remoteIds: ['x1'],
      }
    },
  }
}

function createService(initialHome = createHome(), initialMeta = {}) {
  let home = initialHome
  let meta = {
    fetchedAt: '2026-12-25T00:00:00.000Z',
    stale: false,
    warnings: [],
    ...initialMeta,
  }
  const calls = []
  return {
    calls,
    setHome(next) {
      home = next
    },
    setMeta(next) {
      meta = { ...meta, ...next }
    },
    setStale(stale, warnings = []) {
      meta = { ...meta, stale, warnings }
    },
    async home(options) {
      calls.push(options)
      return { data: structuredClone(home), meta: structuredClone(meta) }
    },
  }
}

function setup(options = {}) {
  const log = createLog()
  const clock = options.clock ?? {
    time: BASE_TIME,
    now() {
      return this.time
    },
    advance(ms) {
      this.time += ms
    },
  }
  const service = options.service ?? createService(options.home ?? createHome(), options.meta)
  const lookup = options.lookup ?? createLookup(options.lookupMap)
  const source = options.source ?? createSource(options.sourceImpl)
  const auth = options.auth ?? createAuth(options.authOptions)
  const writer = options.writer ?? createWriter(options.writerImpl)
  const dayContext = async () =>
    options.getDayContextValue ?? options.dayContext ?? { day: '2026-12-25', crops: ['苹果'] }
  const getDayContext = options.getDayContext ?? dayContext
  let seq = 0
  const generateId = options.generateId ?? (() => `plan-${++seq}`)
  const publisher = createMarketPublisher({
    auth,
    source,
    service,
    lookup,
    writer,
    getDayContext,
    now: () => clock.now(),
    log: log.log,
    planTtlMs: options.planTtlMs ?? 600000,
    generateId,
  })
  return { publisher, log, clock, service, lookup, source, auth, writer }
}

function targetById(preview, id) {
  return preview.targets.find((target) => target.id === id)
}

function skipsFor(skipped, type, name) {
  return skipped.filter((entry) => entry.type === type && entry.name === name)
}

function expectSkips(skipped, type, name, reason) {
  const entries = skipsFor(skipped, type, name)
  assert.equal(entries.length, 1, `expected exactly one skip for ${type}:${name}`)
  assert.equal(entries[0].reason, reason)
}

test('preview：默认返回完整预览、整板官方目标、xbgdtool 映射与警告，并记录 preview/plan 日志', async () => {
  const { publisher, service, lookup, log } = setup()
  const preview = await publisher.preview()

  assert.equal(typeof preview.planId, 'string')
  assert.equal(preview.planId, 'plan-1')
  assert.equal(preview.expiresAt, new Date(BASE_TIME + 600000).toISOString())
  assert.equal(preview.withVisitCode, true)
  assert.equal(preview.shareSanha, true)
  assert.equal(preview.code, 'ABCD1234')
  assert.deepEqual(preview.skipped, [{ name: '萝卜', type: 'crop', reason: '不在星布终端今日菜市' }])
  assert.equal('fingerprint' in preview, false)
  assert.equal('payloads' in preview, false)

  assert.deepEqual(preview.targets.map((target) => target.id), TARGET_ORDER)
  for (const target of preview.targets) {
    assert.equal(target.label, LABELS[target.id])
  }
  assert.deepEqual(targetById(preview, 'official-crops'), {
    id: 'official-crops',
    label: LABELS['official-crops'],
    available: true,
    count: 2,
    names: ['苹果', '萝卜'],
  })
  assert.deepEqual(targetById(preview, 'official-seeds'), {
    id: 'official-seeds',
    label: LABELS['official-seeds'],
    available: true,
    count: 1,
    names: ['土豆'],
  })
  assert.deepEqual(targetById(preview, 'official-goods'), {
    id: 'official-goods',
    label: LABELS['official-goods'],
    available: true,
    count: 1,
    names: ['小圆凳'],
  })
  assert.deepEqual(targetById(preview, 'xbgdtool'), {
    id: 'xbgdtool',
    label: LABELS.xbgdtool,
    available: true,
    count: 3,
    names: ['苹果', '土豆种子', '小圆凳'],
    counts: { prices: 1, seeds: 1, shop: 1 },
  })

  assert.ok(Array.isArray(preview.warnings) && preview.warnings.length >= 2)
  assert.ok(preview.warnings.includes(EXACT_SYNC_WARNING))
  assert.ok(preview.warnings.some((warning) => warning.includes('公开')))

  assert.deepEqual(service.calls, [{ refresh: true }])
  assert.deepEqual(lookup.calls.map((call) => call.name), ['苹果', '土豆', '土豆种子', '小圆凳'])
  assert.ok(lookup.calls.every((call) => call.category === undefined))

  const previewLogs = log.events('market.publish.preview')
  assert.equal(previewLogs.length, 1)
  assert.deepEqual(previewLogs[0].fields, {
    outcome: 'ok',
    availableTargets: 4,
    skipped: 1,
    hasCode: true,
    withVisitCode: true,
    shareSanha: true,
    xbgdtoolAvailable: true,
  })
  const planLogs = log.events('market.publish.plan')
  assert.deepEqual(planLogs.map((entry) => entry.fields), [{ outcome: 'created', planId: 'plan-1' }])
  assert.ok(!JSON.stringify(log.entries).includes('ABCD1234'))
})

test('preview：映射跳过（歧义/未映射/未找到/不可用/价格/非今日菜市/去重）与种子回退', async () => {
  const crops = [
    makeItem(1, '苹果', 10),
    makeItem(2, '香蕉', 0),
    makeItem(3, '梨', 100000),
    makeItem(4, '桃', 1.5),
    makeItem(5, '西瓜', 20),
    makeItem(6, '葡萄', 30),
    makeItem(7, '草莓', 40),
    makeItem(8, '龙眼', 50),
    makeItem(9, '橘子', 60),
    makeItem(10, '苹果dup', 70),
  ]
  const seeds = [
    makeItem(21, '土豆', 5),
    makeItem(22, '土豆种子', 5),
    makeItem(23, '大豆', 5),
    makeItem(24, '红豆', 5),
    makeItem(25, '绿豆', 5),
    makeItem(26, '黑豆', 5),
    makeItem(27, '花生', 5),
    makeItem(28, '玉米种子', 5),
  ]
  const goods = [
    makeItem(31, '小圆凳', 100),
    makeItem(32, '沙发', 200),
    makeItem(33, '桌子', 300),
    makeItem(34, '椅子', 400),
    makeItem(35, '柜子', 500),
    makeItem(36, '小圆凳2', 100),
  ]
  const home = createHome({ crops, seeds, goods })
  const lookupMap = {
    苹果: unique(1001, '苹果'),
    香蕉: unique(1002, '香蕉'),
    梨: unique(1003, '梨'),
    桃: unique(1004, '桃'),
    西瓜: unique(1005, '西瓜'),
    葡萄: { status: 'not-found' },
    草莓: { status: 'ambiguous' },
    龙眼: { status: 'not-mapped' },
    橘子: unique(1006, '橘子', { available: false }),
    苹果dup: unique(1001, '苹果'),
    土豆: { status: 'not-found' },
    土豆种子: unique(2002, '土豆种子'),
    大豆: { status: 'ambiguous' },
    大豆种子: { status: 'ambiguous' },
    红豆: { status: 'not-mapped' },
    红豆种子: { status: 'not-mapped' },
    绿豆: { status: 'not-found' },
    绿豆种子: { status: 'not-found' },
    黑豆: unique(2105, '黑豆种子', { available: false }),
    黑豆种子: unique(2105, '黑豆种子', { available: false }),
    花生: { status: 'ambiguous' },
    花生种子: unique(2003, '花生种子'),
    玉米种子: { status: 'not-found' },
    小圆凳: unique(3003, '小圆凳'),
    沙发: { status: 'ambiguous' },
    桌子: { status: 'not-mapped' },
    椅子: { status: 'not-found' },
    柜子: unique(3010, '柜子', { available: false }),
    小圆凳2: unique(3003, '小圆凳'),
  }
  const dayContext = {
    day: '2026-12-25',
    crops: ['苹果', '香蕉', '梨', '桃', '葡萄', '草莓', '龙眼', '橘子', '苹果dup'],
  }
  const { publisher, lookup, log } = setup({ home, lookupMap, dayContext })
  const preview = await publisher.preview()

  // 官方目标仍是整板：不过滤，全部来自 home 名称。
  assert.deepEqual(targetById(preview, 'official-crops').names, crops.map((item) => item.name))
  assert.equal(targetById(preview, 'official-crops').count, crops.length)
  assert.deepEqual(targetById(preview, 'official-seeds').names, seeds.map((item) => item.name))
  assert.equal(targetById(preview, 'official-seeds').count, seeds.length)
  assert.deepEqual(targetById(preview, 'official-goods').names, goods.map((item) => item.name))
  assert.equal(targetById(preview, 'official-goods').count, goods.length)

  // 作物
  expectSkips(preview.skipped, 'crop', '香蕉', '价格超出范围')
  expectSkips(preview.skipped, 'crop', '梨', '价格超出范围')
  expectSkips(preview.skipped, 'crop', '桃', '价格超出范围')
  expectSkips(preview.skipped, 'crop', '西瓜', '不在星布终端今日菜市')
  expectSkips(preview.skipped, 'crop', '葡萄', '未找到匹配物品')
  expectSkips(preview.skipped, 'crop', '草莓', '匹配到多个物品，已跳过')
  expectSkips(preview.skipped, 'crop', '龙眼', '物品未映射')
  expectSkips(preview.skipped, 'crop', '橘子', '物品当前不可用')
  assert.equal(skipsFor(preview.skipped, 'crop', '苹果dup').length, 0, 'duplicate id/name is silently skipped')

  // 种子
  expectSkips(preview.skipped, 'seed', '大豆', '匹配到多个物品，已跳过')
  expectSkips(preview.skipped, 'seed', '红豆', '物品未映射')
  expectSkips(preview.skipped, 'seed', '绿豆', '未找到匹配物品')
  expectSkips(preview.skipped, 'seed', '黑豆', '物品当前不可用')
  expectSkips(preview.skipped, 'seed', '玉米种子', '未找到匹配物品')
  assert.equal(skipsFor(preview.skipped, 'seed', '土豆种子').length, 0, 'duplicate seed is silently skipped')
  assert.ok(!lookup.calls.some((call) => call.name === '玉米种子种子'), 'already-suffixed seed must not get double suffix')

  // 商店
  expectSkips(preview.skipped, 'good', '沙发', '匹配到多个物品，已跳过')
  expectSkips(preview.skipped, 'good', '桌子', '物品未映射')
  expectSkips(preview.skipped, 'good', '椅子', '未找到匹配物品')
  expectSkips(preview.skipped, 'good', '柜子', '物品当前不可用')
  assert.equal(skipsFor(preview.skipped, 'good', '小圆凳2').length, 0, 'duplicate good is silently skipped')

  // 种子回退：土豆 -> 土豆种子，花生（歧义）-> 花生种子。
  assert.deepEqual(targetById(preview, 'xbgdtool'), {
    id: 'xbgdtool',
    label: LABELS.xbgdtool,
    available: true,
    count: 4,
    names: ['苹果', '土豆种子', '花生种子', '小圆凳'],
    counts: { prices: 1, seeds: 2, shop: 1 },
  })
  assert.equal(log.events('market.publish.preview')[0].fields.skipped, preview.skipped.length)
  assert.equal(log.events('market.publish.preview')[0].fields.availableTargets, 4)
})

test('preview：种子 30 / 商店 40 上限，官方目标仍为整板', async () => {
  const seeds = Array.from({ length: 31 }, (_, i) => makeItem(100 + i, `种子${i + 1}`, 5))
  const goods = Array.from({ length: 41 }, (_, i) => makeItem(200 + i, `商品${i + 1}`, 10))
  const home = createHome({ crops: [makeItem(1, '苹果', 10)], seeds, goods })
  const lookupMap = { 苹果: unique(1, '苹果') }
  for (let i = 1; i <= 31; i += 1) lookupMap[`种子${i}`] = unique(5000 + i, `种子${i}`)
  for (let i = 1; i <= 41; i += 1) lookupMap[`商品${i}`] = unique(6000 + i, `商品${i}`)
  const { publisher } = setup({ home, lookupMap })
  const preview = await publisher.preview()

  assert.deepEqual(
    preview.skipped.map((entry) => ({ ...entry })),
    [
      { name: '种子31', type: 'seed', reason: '超出数量上限' },
      { name: '商品41', type: 'good', reason: '超出数量上限' },
    ],
  )
  assert.equal(targetById(preview, 'official-seeds').count, 31)
  assert.equal(targetById(preview, 'official-goods').count, 41)

  const xbgdtool = targetById(preview, 'xbgdtool')
  assert.deepEqual(xbgdtool.counts, { prices: 1, seeds: 30, shop: 40 })
  assert.equal(xbgdtool.count, 71)
  assert.equal(xbgdtool.names.length, 71)
  assert.ok(xbgdtool.names.includes('种子30'))
  assert.ok(!xbgdtool.names.includes('种子31'))
  assert.ok(xbgdtool.names.includes('商品40'))
  assert.ok(!xbgdtool.names.includes('商品41'))
})

test('preview：无可用星空码时 xbgdtool 不可用但官方目标可用；withVisitCode/code 正确', async () => {
  const cases = [
    { visitCode: { available: false, code: 'ABCD1234', remainSeconds: 0 }, hasCode: true },
    { visitCode: { available: true, code: null, remainSeconds: 0 }, hasCode: false },
    { visitCode: { available: true, code: '', remainSeconds: 0 }, hasCode: false },
    { visitCode: undefined, hasCode: false },
  ]
  for (const testCase of cases) {
    const { publisher, log } = setup({ home: createHome({ visitCode: testCase.visitCode }) })
    const preview = await publisher.preview()
    assert.equal(preview.withVisitCode, false)
    assert.equal(preview.code, null)
    assert.equal(preview.shareSanha, true)
    for (const id of ['official-crops', 'official-seeds', 'official-goods']) {
      assert.equal(targetById(preview, id).available, true)
    }
    const xbgdtool = targetById(preview, 'xbgdtool')
    assert.equal(xbgdtool.available, false)
    assert.equal(typeof xbgdtool.reason, 'string')
    assert.ok(xbgdtool.reason.length > 0)
    assert.ok(xbgdtool.reason.includes('星空码'))
    assert.deepEqual(xbgdtool.counts, { prices: 1, seeds: 1, shop: 1 })
    const previewLog = log.events('market.publish.preview')[0].fields
    assert.equal(previewLog.outcome, 'ok')
    assert.equal(previewLog.availableTargets, 3)
    assert.equal(previewLog.hasCode, testCase.hasCode)
    assert.equal(previewLog.withVisitCode, false)
    assert.equal(previewLog.xbgdtoolAvailable, false)
    assert.equal(previewLog.shareSanha, true)
    assert.ok(!JSON.stringify(log.entries).includes('ABCD1234'))
  }
})

test('preview：有码但没有可映射内容时 xbgdtool 不可用', async () => {
  const home = createHome({
    crops: [makeItem(1, '苹果', 0)],
    seeds: [],
    goods: [],
  })
  const { publisher, log } = setup({ home, lookupMap: {} })
  const preview = await publisher.preview()
  assert.equal(preview.withVisitCode, true)
  assert.equal(preview.code, 'ABCD1234')
  assert.equal(targetById(preview, 'official-crops').available, true)
  assert.equal(targetById(preview, 'official-crops').count, 1)
  const xbgdtool = targetById(preview, 'xbgdtool')
  assert.equal(xbgdtool.available, false)
  assert.equal(typeof xbgdtool.reason, 'string')
  assert.ok(xbgdtool.reason.includes('可映射'))
  assert.deepEqual(xbgdtool.counts, { prices: 0, seeds: 0, shop: 0 })
  assert.equal(xbgdtool.count, 0)
  assert.deepEqual(xbgdtool.names, [])
  assert.equal(log.events('market.publish.preview')[0].fields.xbgdtoolAvailable, false)
})

test('preview：stale home fail closed（auth 警告→auth；否则 unavailable 精确消息），并记录日志', async () => {
  const authCase = setup({
    meta: {
      stale: true,
      warnings: [{ kind: 'auth', message: '登录态已过期', needsBinding: true, reason: 'unbound' }],
    },
  })
  await assert.rejects(
    () => authCase.publisher.preview(),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'auth')
      assert.equal(error.needsBinding, true)
      assert.equal(error.reason, 'unbound')
      assert.equal(error.message, '登录态已过期')
      return true
    },
  )
  assert.deepEqual(authCase.log.events('market.publish.conflict').map((entry) => entry.fields), [
    { reason: 'stale-home' },
  ])
  const errorPreviewLog = authCase.log.events('market.publish.preview')[0].fields
  assert.deepEqual(errorPreviewLog, {
    outcome: 'error',
    availableTargets: 0,
    skipped: 0,
    hasCode: false,
    withVisitCode: false,
    shareSanha: true,
    xbgdtoolAvailable: false,
  })
  assert.equal(authCase.log.events('market.publish.plan').length, 0)
  assert.equal(authCase.service.calls.length, 1)
  assert.ok(!JSON.stringify(authCase.log.entries).includes('ABCD1234'))

  for (const warnings of [
    [{ kind: 'unavailable', message: '网络错误' }],
    [{ kind: 'server', message: '上游故障' }],
    [],
  ]) {
    const ctx = setup({ meta: { stale: true, warnings } })
    await assert.rejects(
      () => ctx.publisher.preview(),
      (error) => {
        assert.equal(error.name, 'MarketError')
        assert.equal(error.kind, 'unavailable')
        assert.equal(error.message, EXACT_STALE_MESSAGE)
        return true
      },
    )
    assert.deepEqual(ctx.log.events('market.publish.conflict').map((entry) => entry.fields), [
      { reason: 'stale-home' },
    ])
    assert.equal(ctx.log.events('market.publish.preview')[0].fields.outcome, 'error')
    assert.equal(ctx.log.events('market.publish.plan').length, 0)
  }
})

test('preview：home 读取抛 auth 错误时透传 auth 并记录错误日志', async () => {
  const base = createService()
  const service = {
    ...base,
    async home(options) {
      base.calls.push(options)
      throw marketError('auth', '登录态已过期', { needsBinding: true, reason: 'expired' })
    },
  }
  const { publisher, log } = setup({ service })
  await assert.rejects(
    () => publisher.preview(),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'auth')
      assert.equal(error.needsBinding, true)
      assert.equal(error.reason, 'expired')
      assert.equal(error.message, '登录态已过期')
      return true
    },
  )
  assert.equal(log.events('market.publish.preview')[0].fields.outcome, 'error')
  assert.equal(log.events('market.publish.conflict').length, 0, 'thrown home read is not a stale-home conflict')
  assert.equal(log.events('market.publish.plan').length, 0)
})

test('preview：getDayContext 错误记录 preview 错误日志并抛出', async () => {
  const { publisher, log, service } = setup({
    getDayContext: async () => {
      throw marketError('server', '今日菜市数据不可用')
    },
  })
  await assert.rejects(
    () => publisher.preview(),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'server')
      assert.equal(error.message, '今日菜市数据不可用')
      return true
    },
  )
  assert.equal(log.events('market.publish.preview')[0].fields.outcome, 'error')
  assert.equal(log.events('market.publish.plan').length, 0)
  assert.equal(service.calls.length, 1)
})

test('publish：未知计划 not-found；过期计划 conflict 且不重复；preview 清理过期计划', async () => {
  // 未知计划
  const unknownCtx = setup()
  await assert.rejects(
    () => unknownCtx.publisher.publish({ planId: 'missing-plan' }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'not-found')
      assert.equal(error.message, '发布计划不存在，请重新预览')
      return true
    },
  )
  assert.equal(unknownCtx.log.events('market.publish.plan')[0].fields.outcome, 'not-found')
  assert.equal(unknownCtx.service.calls.length, 0)
  assert.equal(unknownCtx.source.calls.market.length + unknownCtx.source.calls.goods.length, 0)
  assert.equal(unknownCtx.writer.calls.length, 0)
  await assert.rejects(
    () => unknownCtx.publisher.publish({}),
    (error) => {
      assert.equal(error.kind, 'not-found')
      assert.equal(error.message, '发布计划不存在，请重新预览')
      return true
    },
  )

  // 过期计划（TTL 边界 now >= expiresAt 即过期）
  const expiryCtx = setup()
  const preview = await expiryCtx.publisher.preview()
  expiryCtx.clock.advance(600000)
  await assert.rejects(
    () => expiryCtx.publisher.publish({ planId: preview.planId }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'conflict')
      return true
    },
  )
  assert.deepEqual(expiryCtx.log.events('market.publish.conflict').map((entry) => entry.fields), [
    { reason: 'expired' },
  ])
  assert.deepEqual(
    expiryCtx.log.events('market.publish.plan').map((entry) => entry.fields),
    [
      { outcome: 'created', planId: 'plan-1' },
      { outcome: 'expired', planId: 'plan-1' },
    ],
  )
  assert.equal(expiryCtx.service.calls.length, 1, 'expired plan must fail before refreshing home')
  assert.equal(expiryCtx.source.calls.market.length + expiryCtx.source.calls.goods.length, 0)
  assert.equal(expiryCtx.writer.calls.length, 0)
  const expiredAgain = await expiryCtx.publisher
    .publish({ planId: preview.planId })
    .then(() => null)
    .catch((error) => error)
  assert.equal(expiredAgain.kind, 'not-found')
  assert.equal(expiredAgain.message, '发布计划不存在，请重新预览')
  assert.equal(expiryCtx.log.events('market.publish.plan').at(-1).fields.outcome, 'not-found')
  assert.equal(expiryCtx.service.calls.length, 1)

  // preview 清理过期计划
  const pruneCtx = setup()
  const first = await pruneCtx.publisher.preview()
  pruneCtx.clock.advance(600001)
  const second = await pruneCtx.publisher.preview()
  assert.notEqual(second.planId, first.planId)
  const planOutcomes = pruneCtx.log.events('market.publish.plan').map((entry) => entry.fields)
  assert.deepEqual(planOutcomes, [
    { outcome: 'created', planId: 'plan-1' },
    { outcome: 'expired', planId: 'plan-1' },
    { outcome: 'created', planId: 'plan-2' },
  ])
  await assert.rejects(
    () => pruneCtx.publisher.publish({ planId: first.planId }),
    (error) => error.kind === 'not-found',
  )
  const ok = await pruneCtx.publisher.publish({ planId: second.planId, targets: ['official-crops'] })
  assert.equal(ok.results[0].status, 'success')
})

test('publish：绑定账号变化 conflict，计划保留', async () => {
  const { publisher, auth, service, log } = setup()
  const preview = await publisher.preview()
  auth.setAccountKey('acc-2')
  await assert.rejects(
    () => publisher.publish({ planId: preview.planId }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'conflict')
      assert.equal(error.message, '当前绑定已变化，请重新预览')
      return true
    },
  )
  assert.equal(log.events('market.publish.plan').at(-1).fields.outcome, 'account-mismatch')
  assert.equal(log.events('market.publish.conflict').length, 0)
  assert.equal(service.calls.length, 1)
  assert.equal(auth.counters.publish, 0)
  assert.equal(log.events('market.publish.target').length, 0)

  auth.setAccountKey('acc-1')
  const result = await publisher.publish({ planId: preview.planId, targets: ['official-crops'] })
  assert.equal(result.results[0].status, 'success')
})

test('auth.status 异步：preview 等待并保存 accountKey；publish 比较当前 await 后的状态', async () => {
  const { publisher, auth, source, service, log } = setup({
    authOptions: { accountKey: 'acc-async', asyncStatus: true },
  })
  const preview = await publisher.preview()
  assert.equal(auth.counters.status, 1, 'preview must await status once')
  // If preview stored the fallback key instead of the awaited accountKey this
  // publish would fail with account-mismatch.
  const ok = await publisher.publish({ planId: preview.planId, targets: ['official-crops'] })
  assert.equal(ok.results[0].status, 'success')
  assert.equal(source.calls.market.length, 1)
  assert.equal(auth.counters.status, 2)

  const preview2 = await publisher.preview()
  assert.equal(auth.counters.status, 3)
  const serviceCallsBeforeMismatch = service.calls.length
  auth.setAccountKey('acc-other')
  await assert.rejects(
    () => publisher.publish({ planId: preview2.planId, targets: ['official-crops'] }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'conflict')
      assert.equal(error.message, '当前绑定已变化，请重新预览')
      return true
    },
  )
  assert.equal(auth.counters.status, 4, 'publish must await the current status')
  assert.equal(service.calls.length, serviceCallsBeforeMismatch, 'account mismatch must precede fresh home read')
  assert.equal(source.calls.market.length, 1, 'account mismatch must not write')
  assert.equal(auth.counters.publish, 1)
  assert.equal(log.events('market.publish.plan').at(-1).fields.outcome, 'account-mismatch')
})

test('auth.status 抛错/拒绝：稳定兜底键不产生未处理拒绝，也不绕过绑定校验', async () => {
  let mode = 'throw'
  const flaky = setup({
    authOptions: {
      statusFn: () => {
        if (mode === 'throw') throw new Error('status boom')
        if (mode === 'reject') return Promise.reject(new Error('status boom'))
        return Promise.resolve({ accountKey: 'acc-1' })
      },
    },
  })
  const preview = await flaky.publisher.preview()
  mode = 'reject'
  const ok = await flaky.publisher.publish({ planId: preview.planId, targets: ['official-crops'] })
  assert.equal(ok.results[0].status, 'success')

  // preview saw the real key, publish status rejects -> fallback differs -> safe conflict, no read/write.
  let phase = 'preview'
  const guarded = setup({
    authOptions: {
      statusFn: () => {
        if (phase === 'preview') return Promise.resolve({ accountKey: 'acc-1' })
        return Promise.reject(new Error('status boom'))
      },
    },
  })
  const guardedPreview = await guarded.publisher.preview()
  phase = 'publish'
  await assert.rejects(
    () => guarded.publisher.publish({ planId: guardedPreview.planId }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'conflict')
      assert.equal(error.message, '当前绑定已变化，请重新预览')
      return true
    },
  )
  assert.equal(guarded.service.calls.length, 1, 'failed status fails before fresh home read')
  assert.equal(guarded.source.calls.market.length + guarded.source.calls.goods.length, 0)
  assert.equal(guarded.writer.calls.length, 0)

  // Synchronous throw at both preview and publish uses the same stable fallback.
  const syncThrow = setup({
    authOptions: {
      statusFn: () => {
        throw new Error('status boom')
      },
    },
  })
  const syncPreview = await syncThrow.publisher.preview()
  const syncOk = await syncThrow.publisher.publish({ planId: syncPreview.planId, targets: ['official-crops'] })
  assert.equal(syncOk.results[0].status, 'success')
})

test('publish：已有成功目标重试不重复写入；xbgdtool 不可用时计划保留但默认重试只回放结果', async () => {
  const home = createHome({ visitCode: { available: false, code: null, remainSeconds: 0 } })
  const { publisher, source, writer, service, log } = setup({ home })
  const preview = await publisher.preview()
  const first = await publisher.publish({ planId: preview.planId })
  assert.deepEqual(first.results.map((result) => result.id), [
    'official-crops',
    'official-seeds',
    'official-goods',
  ])
  assert.ok(first.results.every((result) => result.status === 'success'))
  assert.equal(source.calls.market.length, 2)
  assert.equal(source.calls.goods.length, 1)
  assert.equal(writer.calls.length, 0)
  assert.equal(service.calls.length, 2)
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: preview.planId,
    selected: 3,
    success: 3,
    failed: 0,
    unknown: 0,
    executed: 3,
    reused: 0,
    planKept: true,
  })

  const second = await publisher.publish({ planId: preview.planId })
  assert.deepEqual(
    second.results.map((result) => [result.id, result.status]),
    first.results.map((result) => [result.id, result.status]),
  )
  assert.equal(source.calls.market.length, 2, 'successful official targets must not be re-run')
  assert.equal(source.calls.goods.length, 1)
  assert.equal(writer.calls.length, 0)
  assert.equal(service.calls.length, 3)
  const targetLogs = log.events('market.publish.target')
  assert.equal(targetLogs.length, 6, 'executed and reused targets each emit one target log')
  assert.deepEqual(
    targetLogs.slice(0, 3).map((entry) => [entry.fields.target, entry.fields.reused]),
    [
      ['official-crops', false],
      ['official-seeds', false],
      ['official-goods', false],
    ],
  )
  assert.deepEqual(
    targetLogs.slice(3).map((entry) => [entry.fields.target, entry.fields.reused]),
    [
      ['official-crops', true],
      ['official-seeds', true],
      ['official-goods', true],
    ],
  )
  for (const entry of targetLogs.slice(3)) {
    assert.equal(entry.fields.status, 'success')
    assert.equal(entry.fields.durationMs, 0)
    assert.equal(entry.fields.hasUncertain, false)
  }
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: preview.planId,
    selected: 3,
    success: 3,
    failed: 0,
    unknown: 0,
    executed: 0,
    reused: 3,
    planKept: true,
  })
})

test('publish：部分失败后默认或子集重试只执行未成功目标，已成功官方写入不重复', async () => {
  let writerFail = true
  const writerImpl = (payload) => {
    if (writerFail) throw marketError('unavailable', '星布终端发布失败', { status: 500 })
    return {
      counts: { prices: payload.prices.length, seeds: payload.seeds.length, shop: payload.shop.length },
    }
  }
  const { publisher, source, writer, log } = setup({ writerImpl })
  const preview = await publisher.preview()
  const first = await publisher.publish({ planId: preview.planId })
  assert.deepEqual(first.results.map((result) => [result.id, result.status]), [
    ['official-crops', 'success'],
    ['official-seeds', 'success'],
    ['official-goods', 'success'],
    ['xbgdtool', 'failed'],
  ])
  assert.equal(source.calls.market.length, 2)
  assert.equal(source.calls.goods.length, 1)
  assert.equal(writer.calls.length, 1)

  // Subset retry that includes already-successful targets replays them without writing.
  const replaySubset = await publisher.publish({
    planId: preview.planId,
    targets: ['official-crops', 'official-goods'],
  })
  assert.deepEqual(replaySubset.results.map((result) => [result.id, result.status]), [
    ['official-crops', 'success'],
    ['official-goods', 'success'],
  ])
  assert.equal(source.calls.market.length, 2)
  assert.equal(source.calls.goods.length, 1)
  assert.equal(writer.calls.length, 1)
  assert.deepEqual(
    log.events('market.publish.target').slice(-2).map((entry) => [entry.fields.target, entry.fields.reused]),
    [
      ['official-crops', true],
      ['official-goods', true],
    ],
  )
  assert.equal(log.events('market.publish.result').at(-1).fields.executed, 0)
  assert.equal(log.events('market.publish.result').at(-1).fields.reused, 2)
  assert.equal(log.events('market.publish.result').at(-1).fields.planKept, true)

  // Default retry after fixing xbgdtool executes only xbgdtool.
  writerFail = false
  const retry = await publisher.publish({ planId: preview.planId })
  assert.deepEqual(retry.results.map((result) => [result.id, result.status]), [
    ['official-crops', 'success'],
    ['official-seeds', 'success'],
    ['official-goods', 'success'],
    ['xbgdtool', 'success'],
  ])
  assert.equal(source.calls.market.length, 2, 'crops/seeds must not be re-run')
  assert.equal(source.calls.goods.length, 1, 'goods must not be re-run')
  assert.equal(writer.calls.length, 2, 'only xbgdtool is retried')
  assert.deepEqual(
    log.events('market.publish.target').slice(-4).map((entry) => [entry.fields.target, entry.fields.reused]),
    [
      ['official-crops', true],
      ['official-seeds', true],
      ['official-goods', true],
      ['xbgdtool', false],
    ],
  )
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: preview.planId,
    selected: 4,
    success: 4,
    failed: 0,
    unknown: 0,
    executed: 1,
    reused: 3,
    planKept: false,
  })
  await assert.rejects(
    () => publisher.publish({ planId: preview.planId }),
    (error) => error.kind === 'not-found',
  )
})

test('publish：非法 targets 全部 invalid，不刷新 home；空数组/省略选择全部可用目标', async () => {
  const noCodeHome = createHome({ visitCode: { available: false, code: null, remainSeconds: 0 } })
  const { publisher, service, source, writer, log } = setup({ home: noCodeHome })
  const preview = await publisher.preview()
  const invalidCases = [
    ['nope'],
    ['official-crops', 'official-crops'],
    ['xbgdtool'],
    'official-crops',
    ['official-crops', 3],
    [null],
    null,
    {},
  ]
  for (const targets of invalidCases) {
    await assert.rejects(
      () => publisher.publish({ planId: preview.planId, targets }),
      (error) => {
        assert.equal(error.name, 'MarketError')
        assert.equal(error.kind, 'invalid')
        assert.ok(typeof error.message === 'string' && error.message.length > 0)
        return true
      },
      `targets=${JSON.stringify(targets)} should be invalid`,
    )
  }
  assert.equal(log.events('market.publish.plan').filter((entry) => entry.fields.outcome === 'invalid-targets').length, invalidCases.length)
  assert.equal(service.calls.length, 1, 'invalid targets must be rejected before fresh home read')
  assert.equal(source.calls.market.length + source.calls.goods.length, 0)
  assert.equal(writer.calls.length, 0)

  // 非法 targets 不删除计划：空数组仍可选择全部可用目标（xbgdtool 不可用，只选 3 个官方目标）。
  const allAvailable = await publisher.publish({ planId: preview.planId, targets: [] })
  assert.deepEqual(allAvailable.results.map((result) => result.id), [
    'official-crops',
    'official-seeds',
    'official-goods',
  ])
  assert.ok(allAvailable.results.every((result) => result.status === 'success'))
  assert.equal(service.calls.length, 2)
  assert.equal(source.calls.market.length, 2)
  assert.equal(source.calls.goods.length, 1)
  assert.equal(writer.calls.length, 0)
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: preview.planId,
    selected: 3,
    success: 3,
    failed: 0,
    unknown: 0,
    executed: 3,
    reused: 0,
    planKept: true,
  })
  assert.equal(log.events('market.publish.plan').filter((entry) => entry.fields.outcome === 'not-found').length, 0)
})

test('publish：显式子集按规范顺序执行，乱序输入也不打乱顺序，且只执行选中的目标', async () => {
  const { publisher, source, writer } = setup()
  const preview = await publisher.preview()
  const result = await publisher.publish({ planId: preview.planId, targets: ['official-goods', 'official-crops'] })
  assert.deepEqual(result.results.map((entry) => entry.id), ['official-crops', 'official-goods'])
  assert.deepEqual(source.calls.market, [{ token: 'fake-token', type: 'Crop', withVisitCode: true }])
  assert.deepEqual(source.calls.goods, [{ token: 'fake-token', withVisitCode: true }])
  assert.equal(writer.calls.length, 0)
})

test('publish：每个指纹字段变化都会 conflict 且不写入；顺序变化不冲突', async () => {
  const mutations = [
    ['visitCode', (home) => { home.visitCode.available = false }, 'visitCode'],
    ['lastSaveTime', (home) => { home.lastSaveTime = '2026-12-25T01:00:00.000Z' }, 'lastSaveTime'],
    ['cropRefreshEnd', (home) => { home.countdowns.crop.refreshEnd = '2026-12-25T07:00:00.000Z' }, 'cropRefreshEnd'],
    ['seedRefreshEnd', (home) => { home.countdowns.seed.refreshEnd = '2026-12-26T07:00:00.000Z' }, 'seedRefreshEnd'],
    ['goodsRefreshEnd', (home) => { home.countdowns.goods.refreshEnd = '2026-12-27T07:00:00.000Z' }, 'goodsRefreshEnd'],
    ['weeklyRefreshEnd', (home) => { home.countdowns.weekly.refreshEnd = '2026-12-28T07:00:00.000Z' }, 'weeklyRefreshEnd'],
    ['weekly removed', (home) => { delete home.countdowns.weekly }, 'weeklyRefreshEnd'],
    ['crops add id', (home) => { home.crops.push(makeItem(99, '新作物', 5)) }, 'crops'],
    ['crops remove id', (home) => { home.crops.pop() }, 'crops'],
    ['crops price', (home) => { home.crops[0].price = 11 }, 'crops'],
    ['seeds add id', (home) => { home.seeds.push(makeItem(98, '新种子', 5)) }, 'seeds'],
    ['seeds price', (home) => { home.seeds[0].price = 7 }, 'seeds'],
    ['goods add id', (home) => { home.goods.push(makeItem(97, '新商品', 5)) }, 'goods'],
    ['goods price', (home) => { home.goods[0].price = 200 }, 'goods'],
  ]
  for (const [label, mutate, expectedChanged] of mutations) {
    const ctx = setup()
    const preview = await ctx.publisher.preview()
    const mutated = structuredClone(createHome())
    mutate(mutated)
    ctx.service.setHome(mutated)
    await assert.rejects(
      () => ctx.publisher.publish({ planId: preview.planId }),
      (error) => {
        assert.equal(error.name, 'MarketError', label)
        assert.equal(error.kind, 'conflict', label)
        assert.equal(error.message, EXACT_FINGERPRINT_MESSAGE, label)
        return true
      },
      label,
    )
    assert.equal(ctx.service.calls.length, 2, label)
    assert.equal(ctx.source.calls.market.length + ctx.source.calls.goods.length, 0, label)
    assert.equal(ctx.writer.calls.length, 0, label)
    const conflicts = ctx.log.events('market.publish.conflict')
    assert.equal(conflicts.length, 1, label)
    assert.equal(conflicts[0].fields.reason, 'fingerprint', label)
    assert.ok(Array.isArray(conflicts[0].fields.changed), label)
    assert.ok(conflicts[0].fields.changed.includes(expectedChanged), `${label}: changed=${JSON.stringify(conflicts[0].fields.changed)}`)
  }

  // home 中条目顺序变化不影响排序后的指纹，不触发冲突。
  const reorderCtx = setup()
  const preview = await reorderCtx.publisher.preview()
  const reordered = structuredClone(createHome())
  reordered.crops.reverse()
  reordered.seeds.reverse()
  reordered.goods.reverse()
  reorderCtx.service.setHome(reordered)
  const ok = await reorderCtx.publisher.publish({ planId: preview.planId, targets: ['official-crops'] })
  assert.equal(ok.results[0].status, 'success')
})

test('publish：成功路径顺序执行四个目标、注入 source、writer 载荷、计划清理与日志', async () => {
  const { publisher, service, auth, source, writer, log } = setup()
  const preview = await publisher.preview()
  const result = await publisher.publish({ planId: preview.planId })

  assert.deepEqual(result.results.map((entry) => entry.id), TARGET_ORDER)
  assert.ok(result.results.every((entry) => entry.status === 'success'))
  for (const entry of result.results) {
    assert.equal(entry.label, LABELS[entry.id])
    assert.ok(typeof entry.message === 'string' && entry.message.length > 0)
  }
  assert.deepEqual(result.results[0].remoteIds, ['market-1'])
  assert.deepEqual(result.results[1].remoteIds, ['market-2'])
  assert.deepEqual(result.results[2].remoteIds, ['goods-1'])
  assert.deepEqual(result.results[3].remoteIds, ['x1'])
  assert.deepEqual(result.results[3].counts, { prices: 1, seeds: 1, shop: 1 })
  assert.deepEqual(result.results[3].skipped, [{ name: '萝卜', type: 'crop', reason: '不在星布终端今日菜市' }])

  assert.deepEqual(source.calls.market, [
    { token: 'fake-token', type: 'Crop', withVisitCode: true },
    { token: 'fake-token', type: 'Seed', withVisitCode: true },
  ])
  assert.deepEqual(source.calls.goods, [{ token: 'fake-token', withVisitCode: true }])
  assert.equal(auth.counters.publish, 3)
  assert.equal(writer.calls.length, 1)
  assert.deepEqual(writer.calls[0], {
    code: 'ABCD1234',
    shareSanha: true,
    day: '2026-12-25',
    prices: [{ name: '苹果', onlineItemId: 1001, price: 10 }],
    seeds: [{ name: '土豆种子', onlineItemId: 2002 }],
    shop: [{ name: '小圆凳', onlineItemId: 3003, price: 100 }],
  })
  assert.equal('consign' in writer.calls[0], false)
  assert.deepEqual(service.calls, [{ refresh: true }, { refresh: true }])

  const targetLogs = log.events('market.publish.target')
  assert.deepEqual(targetLogs.map((entry) => entry.fields.target), TARGET_ORDER)
  assert.deepEqual(targetLogs.map((entry) => entry.fields.status), ['success', 'success', 'success', 'success'])
  assert.deepEqual(targetLogs.map((entry) => entry.fields.count), [2, 1, 1, 3])
  for (const entry of targetLogs) {
    assert.equal(typeof entry.fields.durationMs, 'number')
    assert.ok(entry.fields.durationMs >= 0)
    assert.equal(entry.fields.hasUncertain, false)
    assert.equal(entry.fields.reused, false)
    assert.equal('retcode' in entry.fields, false)
  }
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: 'plan-1',
    selected: 4,
    success: 4,
    failed: 0,
    unknown: 0,
    executed: 4,
    reused: 0,
    planKept: false,
  })

  // 成功后计划被清理，同时重试重新验证前先找不到计划。
  const serializedLogs = JSON.stringify(log.entries)
  for (const forbidden of ['ABCD1234', 'fake-token', '苹果', '土豆种子', '小圆凳']) {
    assert.ok(!serializedLogs.includes(forbidden), `log must not contain ${forbidden}`)
  }
  await assert.rejects(
    () => publisher.publish({ planId: preview.planId }),
    (error) => {
      assert.equal(error.kind, 'not-found')
      assert.equal(error.message, '发布计划不存在，请重新预览')
      return true
    },
  )
  assert.equal(log.events('market.publish.plan').at(-1).fields.outcome, 'not-found')
})

test('publish：部分失败与未知结果正常返回、计划保留、子集重试最终全成功清理', async () => {
  let seedFail = true
  let writerMode = 'uncertain'
  const sourceImpl = {
    publishMarket(token, payload) {
      if (payload.type === 'Seed' && seedFail) {
        throw marketError('unavailable', '上游拒绝了种子发布', { status: 500 })
      }
      return { remoteIds: [payload.type === 'Crop' ? 'c1' : 's1'] }
    },
    publishGoods() {
      return { remoteIds: ['g1'] }
    },
  }
  const writerImpl = (payload) => {
    if (writerMode === 'uncertain') {
      throw marketError('unavailable', '星布终端请求超时，发布结果未知', { uncertain: true })
    }
    return { counts: { prices: payload.prices.length, seeds: payload.seeds.length, shop: payload.shop.length } }
  }
  const { publisher, source, auth, writer, log, service } = setup({ sourceImpl, writerImpl })
  const preview = await publisher.preview()
  const first = await publisher.publish({ planId: preview.planId })

  assert.deepEqual(first.results.map((entry) => [entry.id, entry.status]), [
    ['official-crops', 'success'],
    ['official-seeds', 'failed'],
    ['official-goods', 'success'],
    ['xbgdtool', 'unknown'],
  ])
  assert.ok(first.results[1].message.includes('上游拒绝了种子发布'))
  assert.ok(first.results[3].message.includes('重试可能重复发布公开数据'))
  assert.equal(source.calls.market.length, 2, 'no auto-retry: crop + one failed seed attempt')
  assert.equal(source.calls.goods.length, 1)
  assert.equal(auth.counters.publish, 3)
  assert.equal(writer.calls.length, 1, 'no auto-retry on xbgdtool failure')
  assert.equal(service.calls.length, 2)
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: 'plan-1',
    selected: 4,
    success: 2,
    failed: 1,
    unknown: 1,
    executed: 4,
    reused: 0,
    planKept: true,
  })
  const targetLogs = log.events('market.publish.target')
  assert.deepEqual(targetLogs.map((entry) => entry.fields.status), ['success', 'failed', 'success', 'unknown'])
  assert.deepEqual(targetLogs.map((entry) => entry.fields.hasUncertain), [false, false, false, true])
  assert.equal(targetLogs[1].fields.retcode, undefined)
  assert.ok(!('retcode' in targetLogs[1].fields))

  // 子集重试：只执行选中的目标，修好种子后成功；其他失败记录仍保留。
  seedFail = false
  const retry = await publisher.publish({ planId: preview.planId, targets: ['official-seeds'] })
  assert.deepEqual(retry.results.map((entry) => entry.id), ['official-seeds'])
  assert.equal(retry.results[0].status, 'success')
  assert.equal(source.calls.market.length, 3)
  assert.equal(source.calls.goods.length, 1)
  assert.equal(writer.calls.length, 1)
  assert.equal(service.calls.length, 3)
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: 'plan-1',
    selected: 1,
    success: 1,
    failed: 0,
    unknown: 0,
    executed: 1,
    reused: 0,
    planKept: true,
  })

  // 修复星布终端后重试最后一个目标；四个目标全部记录成功 → 删除计划。
  writerMode = 'ok'
  const final = await publisher.publish({ planId: preview.planId, targets: ['xbgdtool'] })
  assert.deepEqual(final.results.map((entry) => entry.id), ['xbgdtool'])
  assert.equal(final.results[0].status, 'success')
  assert.deepEqual(final.results[0].counts, { prices: 1, seeds: 1, shop: 1 })
  assert.equal(writer.calls.length, 2)
  assert.equal(source.calls.market.length, 3)
  assert.equal(source.calls.goods.length, 1)
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: 'plan-1',
    selected: 1,
    success: 1,
    failed: 0,
    unknown: 0,
    executed: 1,
    reused: 0,
    planKept: false,
  })
  await assert.rejects(
    () => publisher.publish({ planId: preview.planId, targets: ['xbgdtool'] }),
    (error) => error.kind === 'not-found',
  )
})

test('publish：auth -100 / auth 失败按 failed 不重试，且不影响其他目标', async () => {
  const sourceImpl = {
    publishMarket(token, payload) {
      if (payload.type === 'Crop') {
        throw marketError('auth', '登录态已过期', {
          needsBinding: true,
          reason: 'expired',
          retcode: -100,
          uncertain: true,
        })
      }
      if (payload.type === 'Seed') {
        throw marketError('auth', '登录态已过期', { needsBinding: true, reason: 'expired' })
      }
      return { remoteIds: ['x'] }
    },
  }
  const { publisher, source, auth, writer, log } = setup({ sourceImpl })
  const preview = await publisher.preview()
  const result = await publisher.publish({ planId: preview.planId })

  assert.deepEqual(result.results.map((entry) => entry.status), ['failed', 'failed', 'success', 'success'])
  assert.ok(result.results[0].message.includes('登录态已过期'))
  assert.ok(result.results[1].message.includes('登录态已过期'))
  assert.equal(result.results[0].status === 'unknown' || result.results[1].status === 'unknown', false)
  assert.equal(source.calls.market.length, 2, 'auth/Crop and auth/Seed are each attempted exactly once')
  assert.equal(source.calls.goods.length, 1)
  assert.equal(auth.counters.publish, 3, 'runPublish is invoked once per official target; no internal retry')
  assert.equal(writer.calls.length, 1)
  const targetLogs = log.events('market.publish.target')
  assert.equal(targetLogs[0].fields.target, 'official-crops')
  assert.equal(targetLogs[0].fields.status, 'failed')
  assert.equal(targetLogs[0].fields.retcode, -100)
  assert.equal(targetLogs[1].fields.target, 'official-seeds')
  assert.equal(targetLogs[1].fields.status, 'failed')
  assert.equal('retcode' in targetLogs[1].fields, false)
  assert.deepEqual(log.events('market.publish.result').at(-1).fields, {
    planId: 'plan-1',
    selected: 4,
    success: 2,
    failed: 2,
    unknown: 0,
    executed: 4,
    reused: 0,
    planKept: true,
  })
})

test('publish：auth.runPublish 抛 auth 错误时官方目标 failed、不调用 source，xbgdtool 仍独立执行', async () => {
  const auth = createAuth({
    runPublish: () => {
      throw marketError('auth', '需要重新绑定', { needsBinding: true, reason: 'expired' })
    },
  })
  const { publisher, source, writer } = setup({ auth })
  const preview = await publisher.preview()
  const result = await publisher.publish({ planId: preview.planId })

  assert.deepEqual(result.results.map((entry) => entry.status), [
    'failed',
    'failed',
    'failed',
    'success',
  ])
  for (const entry of result.results.slice(0, 3)) {
    assert.ok(entry.message.includes('需要重新绑定'))
  }
  assert.equal(source.calls.market.length + source.calls.goods.length, 0)
  assert.equal(writer.calls.length, 1)
  assert.equal(auth.counters.publish, 3)
})

test('publish：独立目标抛普通错误转 failed（不泄漏原始消息），uncertain 转 unknown 并含重试警告', async () => {
  const sourceImpl = {
    publishMarket(token, payload) {
      if (payload.type === 'Seed') throw new Error('boom fake-token raw upstream body')
      return { remoteIds: ['c1'] }
    },
    publishGoods() {
      throw new Error('boom raw upstream body')
    },
  }
  const writerImpl = () => {
    const error = new Error('raw body secret')
    error.uncertain = true
    throw error
  }
  const { publisher, log, writer } = setup({ sourceImpl, writerImpl })
  const preview = await publisher.preview()
  const result = await publisher.publish({ planId: preview.planId })

  assert.deepEqual(result.results.map((entry) => entry.status), ['success', 'failed', 'failed', 'unknown'])
  assert.ok(!result.results[1].message.includes('boom'))
  assert.ok(!result.results[1].message.includes('fake-token'))
  assert.ok(!result.results[2].message.includes('boom'))
  assert.ok(!result.results[3].message.includes('raw body secret'))
  assert.ok(result.results[3].message.includes('重试可能重复发布公开数据'))
  assert.equal(writer.calls.length, 1)
  const targetLogs = log.events('market.publish.target')
  assert.deepEqual(targetLogs.map((entry) => entry.fields.status), ['success', 'failed', 'failed', 'unknown'])
  assert.deepEqual(targetLogs.map((entry) => entry.fields.hasUncertain), [false, false, false, true])
  const serialized = JSON.stringify(log.entries)
  assert.ok(!serialized.includes('fake-token'))
  assert.ok(!serialized.includes('raw body secret'))
  assert.ok(!serialized.includes('raw upstream body'))
})

test('publish：写入前刷新时 stale/auth 失败 fail closed；写入前 home 错误不写入', async () => {
  // stale + auth warning
  const authStale = setup()
  const p1 = await authStale.publisher.preview()
  authStale.service.setStale(true, [
    { kind: 'auth', message: '登录态已过期', needsBinding: true, reason: 'expired' },
  ])
  await assert.rejects(
    () => authStale.publisher.publish({ planId: p1.planId }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'auth')
      assert.equal(error.needsBinding, true)
      assert.equal(error.reason, 'expired')
      assert.equal(error.message, '登录态已过期')
      return true
    },
  )
  assert.equal(authStale.service.calls.length, 2)
  assert.equal(authStale.source.calls.market.length + authStale.source.calls.goods.length, 0)
  assert.equal(authStale.writer.calls.length, 0)
  assert.deepEqual(authStale.log.events('market.publish.conflict').map((entry) => entry.fields), [
    { reason: 'stale-home' },
  ])
  // 恢复新鲜后计划仍可用（conflict 未写入、未删计划）
  authStale.service.setStale(false, [])
  const recovered = await authStale.publisher.publish({ planId: p1.planId, targets: ['official-crops'] })
  assert.equal(recovered.results[0].status, 'success')

  // stale 非 auth → unavailable 精确消息
  const nonAuthStale = setup()
  const p2 = await nonAuthStale.publisher.preview()
  nonAuthStale.service.setStale(true, [{ kind: 'unavailable', message: '网络错误' }])
  await assert.rejects(
    () => nonAuthStale.publisher.publish({ planId: p2.planId }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'unavailable')
      assert.equal(error.message, EXACT_STALE_MESSAGE)
      return true
    },
  )
  assert.equal(nonAuthStale.source.calls.market.length + nonAuthStale.source.calls.goods.length, 0)
  assert.equal(nonAuthStale.writer.calls.length, 0)
  assert.deepEqual(nonAuthStale.log.events('market.publish.conflict').map((entry) => entry.fields), [
    { reason: 'stale-home' },
  ])

  // 写入前刷新 home 抛 auth 错误
  const base = createService()
  let homeCalls = 0
  const service = {
    ...base,
    async home(options) {
      homeCalls += 1
      if (homeCalls === 2) {
        throw marketError('auth', '登录态已过期', { needsBinding: true, reason: 'expired' })
      }
      return base.home(options)
    },
  }
  const throwing = setup({ service })
  const p3 = await throwing.publisher.preview()
  await assert.rejects(
    () => throwing.publisher.publish({ planId: p3.planId }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'auth')
      assert.equal(error.needsBinding, true)
      assert.equal(error.reason, 'expired')
      return true
    },
  )
  assert.equal(throwing.source.calls.market.length + throwing.source.calls.goods.length, 0)
  assert.equal(throwing.writer.calls.length, 0)
  assert.equal(throwing.log.events('market.publish.conflict').length, 0, 'thrown home read is not stale-home')
})

test('publish：上次写入改变 home 后重试返回 fingerprint conflict，恢复后同计划可继续', async () => {
  let writerMode = 'uncertain'
  const writerImpl = (payload) => {
    if (writerMode === 'uncertain') {
      throw marketError('unavailable', '星布终端请求超时，发布结果未知', { uncertain: true })
    }
    return { counts: { prices: payload.prices.length, seeds: payload.seeds.length, shop: payload.shop.length } }
  }
  const { publisher, service, source, writer, log } = setup({ writerImpl })
  const preview = await publisher.preview()
  const first = await publisher.publish({ planId: preview.planId })
  assert.equal(first.results[3].status, 'unknown')
  assert.equal(writer.calls.length, 1)
  const sourceCallsBefore = source.calls.market.length + source.calls.goods.length

  // 模拟之前成功的官方写入改变了 home。
  const changed = structuredClone(createHome())
  changed.lastSaveTime = '2026-12-25T01:00:00.000Z'
  service.setHome(changed)
  writerMode = 'ok'
  await assert.rejects(
    () => publisher.publish({ planId: preview.planId, targets: ['xbgdtool'] }),
    (error) => {
      assert.equal(error.name, 'MarketError')
      assert.equal(error.kind, 'conflict')
      assert.equal(error.message, EXACT_FINGERPRINT_MESSAGE)
      return true
    },
  )
  assert.equal(writer.calls.length, 1, 'freshness conflict must happen before any write')
  assert.equal(source.calls.market.length + source.calls.goods.length, sourceCallsBefore)
  const conflict = log.events('market.publish.conflict').at(-1).fields
  assert.equal(conflict.reason, 'fingerprint')
  assert.ok(conflict.changed.includes('lastSaveTime'))

  // 冲突不删除计划；恢复原 home 后同一计划仍可重试（手动）。
  service.setHome(createHome())
  const retry = await publisher.publish({ planId: preview.planId, targets: ['xbgdtool'] })
  assert.equal(retry.results[0].status, 'success')
  assert.equal(writer.calls.length, 2)
  assert.equal(log.events('market.publish.result').at(-1).fields.planKept, false)
})

test('publish：无码时官方请求 withVisitCode:false，日志不含 code/token/物品名', async () => {
  const home = createHome({ visitCode: { available: false, code: null, remainSeconds: 0 } })
  const { publisher, source, writer, log } = setup({ home })
  const preview = await publisher.preview()
  assert.equal(preview.withVisitCode, false)
  const result = await publisher.publish({ planId: preview.planId, targets: ['official-crops'] })
  assert.equal(result.results[0].status, 'success')
  assert.deepEqual(source.calls.market, [{ token: 'fake-token', type: 'Crop', withVisitCode: false }])
  assert.equal(writer.calls.length, 0)
  const serialized = JSON.stringify(log.entries)
  for (const forbidden of ['ABCD1234', 'fake-token', '苹果', '萝卜', '小圆凳']) {
    assert.ok(!serialized.includes(forbidden), `log must not contain ${forbidden}`)
  }
  assert.equal(log.events('market.publish.preview')[0].fields.hasCode, false)
  assert.equal(log.events('market.publish.preview')[0].fields.withVisitCode, false)
})
