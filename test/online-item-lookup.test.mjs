// Offline tests for src/host/online-item-lookup.js.
//
// Uses a fake catalog store, fake item map and fake logger; no network and no
// real mapping data are touched.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { createOnlineItemLookup } from '../src/host/online-item-lookup.js'

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/online/gateway/catalog.json', import.meta.url), 'utf8'),
)

const MAPPING = {
  'xinggu:1': 4564,
  'xinggu:2': 5882,
  'xinggu:3': 1003,
  'xinggu:4': 2004,
  'xinggu:6': 5883,
}

const REVERSE = Object.fromEntries(
  Object.entries(MAPPING).map(([catalogId, onlineItemId]) => [String(onlineItemId), catalogId]),
)

function createItemMap() {
  return {
    toOnlineId: (catalogId) =>
      Object.prototype.hasOwnProperty.call(MAPPING, catalogId) ? MAPPING[catalogId] : null,
    toCatalogItem: (onlineId) =>
      Object.prototype.hasOwnProperty.call(REVERSE, String(onlineId)) ? REVERSE[String(onlineId)] : null,
    mappingMeta: () => ({
      generatedAt: '2026-12-15T00:00:00.000Z',
      snapshotAt: null,
      source: 'offline-fixture',
      counts: { matched: 5, unmatched: 1, ambiguous: 0 },
    }),
  }
}

function createCatalogStore(catalog = fixture) {
  let loads = 0
  return {
    get loads() {
      return loads
    },
    async load() {
      loads += 1
      return { catalog, etag: '"offline-fixture"' }
    },
  }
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

function setup({ catalogStore = createCatalogStore(), itemMap = createItemMap() } = {}) {
  const log = createLog()
  const lookup = createOnlineItemLookup({ catalogStore, itemMap, log: log.log })
  return { lookup, log, catalogStore, itemMap }
}

const ITEM_SHAPE_KEYS = [
  'available',
  'catalogId',
  'category',
  'isCrop',
  'onlineItemId',
  'subcategory',
  'title',
]

test('search 返回图鉴条目形状、可用性与 isCrop 标记', async () => {
  const { lookup } = setup()
  const result = await lookup.search('', '植物')
  assert.deepEqual(Object.keys(result).sort(), ['items', 'total'])
  assert.equal(result.total, 3)
  assert.equal(result.items.length, 3)
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item).sort(), ITEM_SHAPE_KEYS)
  }
  const byId = Object.fromEntries(result.items.map((item) => [item.catalogId, item]))
  assert.deepEqual(byId['xinggu:3'], {
    catalogId: 'xinggu:3',
    title: '苹果',
    category: '植物',
    subcategory: '作物',
    isCrop: true,
    onlineItemId: 1003,
    available: true,
  })
  assert.deepEqual(byId['xinggu:2'], {
    catalogId: 'xinggu:2',
    title: '粉月季',
    category: '植物',
    subcategory: '花',
    isCrop: false,
    onlineItemId: 5882,
    available: true,
  })
  assert.equal(byId['xinggu:6'].isCrop, false)
  assert.equal(byId['xinggu:6'].available, true)
})

test('search 只返回图鉴条目，不返回星布终端页面标题', async () => {
  const { lookup } = setup()
  const result = await lookup.search()
  const knownIds = new Set([
    ...fixture.items.map((item) => item.id),
    ...fixture.neighbors.map((neighbor) => neighbor.id),
  ])
  assert.equal(result.total, knownIds.size)
  assert.equal(result.items.length, knownIds.size)
  assert.equal(result.items.every((item) => knownIds.has(item.catalogId)), true)
  assert.equal(result.items.some((item) => item.catalogId === 'yunguo'), true)
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item).sort(), ITEM_SHAPE_KEYS)
    assert.equal(typeof item.title, 'string')
    assert.equal(typeof item.catalogId, 'string')
  }
})

test('search 的 category 精确按图鉴分类名过滤，limit 夹取到 1..50 默认 20', async () => {
  const { lookup } = setup()
  // 子串 “家” 不是分类名，不能命中“家具”。
  const substring = await lookup.search('', '家')
  assert.deepEqual(substring, { total: 0, items: [] })
  const trimmed = await lookup.search('', '  植物  ')
  assert.equal(trimmed.total, 3)
  const furniture = await lookup.search('', '家具')
  assert.equal(furniture.total, 2)
  assert.equal(furniture.items.every((item) => item.category === '家具'), true)
  const dish = await lookup.search('', '菜肴')
  assert.equal(dish.total, 1)
  assert.equal(dish.items[0].catalogId, 'xinggu:4')
  assert.equal(dish.items[0].isCrop, false)

  const all = await lookup.search()
  assert.equal(all.total, 7)
  assert.equal(all.items.length, 7)
  assert.equal((await lookup.search('', undefined, 0)).items.length, 1)
  assert.equal((await lookup.search('', undefined, -5)).items.length, 1)
  assert.equal((await lookup.search('', undefined, 1)).items.length, 1)
  assert.equal((await lookup.search('', undefined, 2)).items.length, 2)
  assert.equal((await lookup.search('', undefined, 2.9)).items.length, 2)
  assert.equal((await lookup.search('', undefined, 999)).items.length, 7)
  assert.equal((await lookup.search('', undefined, 999)).total, 7)
  assert.equal((await lookup.search('', undefined, 'abc')).items.length, 7)
  assert.equal((await lookup.search('', undefined, NaN)).items.length, 7)
  assert.equal((await lookup.search('', undefined, null)).items.length, 7)
})

test('search 对 query 做 trim，未映射条目标记 available:false', async () => {
  const { lookup } = setup()
  const trimmed = await lookup.search('  马桶  ', '家具')
  assert.equal(trimmed.total, 1)
  assert.equal(trimmed.items[0].catalogId, 'xinggu:1')

  const unmapped = await lookup.search('云朵凳', '家具')
  assert.equal(unmapped.total, 1)
  assert.deepEqual(unmapped.items[0], {
    catalogId: 'xinggu:5',
    title: '云朵凳',
    category: '家具',
    subcategory: '装饰物',
    isCrop: false,
    onlineItemId: null,
    available: false,
  })

  const blank = await lookup.search('   ')
  assert.equal(blank.total, 7)
})

test('search 记录 online.lookup.search 日志且不包含查询原文', async () => {
  const { lookup, log } = setup()
  await lookup.search('  陶瓷马桶  ', '家具', 5)
  const entry = log.events('online.lookup.search')[0]
  assert.equal(entry.level, 'info')
  assert.deepEqual(entry.fields, { hasQuery: true, category: '家具', total: 1, available: 1 })
  assert.equal(JSON.stringify(entry.fields).includes('陶瓷马桶'), false)
  assert.equal(JSON.stringify(log.entries).includes('陶瓷马桶'), false)

  await lookup.search('   ')
  const second = log.events('online.lookup.search')[1]
  assert.deepEqual(second.fields, { hasQuery: false, category: null, total: 7, available: 5 })
})

test('search 日志 available 统计全部匹配而非当前页', async () => {
  const { lookup, log } = setup()
  const limited = await lookup.search('', undefined, 2)
  assert.equal(limited.total, 7)
  assert.equal(limited.items.length, 2)
  const returnedAvailable = limited.items.filter((item) => item.available).length
  const entry = log.events('online.lookup.search')[0]
  assert.deepEqual(entry.fields, { hasQuery: false, category: null, total: 7, available: 5 })
  assert.equal(entry.fields.available > returnedAvailable, true)

  const items = ['测试椅一', '测试椅二', '测试椅三'].map((name, index) => ({
    id: `chair:${index}`,
    name,
    category: '家具',
    subcategory: '装饰物',
  }))
  const itemMap = {
    toOnlineId: (catalogId) => (catalogId === 'chair:0' ? 700 : catalogId === 'chair:2' ? 702 : null),
    toCatalogItem: () => null,
  }
  const custom = setup({
    catalogStore: createCatalogStore({ items, neighbors: [] }),
    itemMap,
  })
  const paged = await custom.lookup.search('测试椅', '家具', 1)
  assert.equal(paged.total, 3)
  assert.equal(paged.items.length, 1)
  const pagedEntry = custom.log.events('online.lookup.search')[0]
  assert.deepEqual(pagedEntry.fields, { hasQuery: true, category: '家具', total: 3, available: 2 })
})

test('resolve 唯一命中返回 unique，支持 trim、别名与部分匹配', async () => {
  const { lookup } = setup()
  assert.deepEqual(await lookup.resolve(' 板栗木陶瓷马桶 '), {
    status: 'unique',
    item: {
      catalogId: 'xinggu:1',
      title: '板栗木陶瓷马桶',
      category: '家具',
      subcategory: '功能家具',
      isCrop: false,
      onlineItemId: 4564,
      available: true,
    },
  })
  const alias = await lookup.resolve('陶瓷马桶')
  assert.equal(alias.status, 'unique')
  assert.equal(alias.item.catalogId, 'xinggu:1')
  const foodAlias = await lookup.resolve('红苹果')
  assert.equal(foodAlias.status, 'unique')
  assert.equal(foodAlias.item.catalogId, 'xinggu:3')
  assert.equal(foodAlias.item.isCrop, true)
  const partial = await lookup.resolve('陶瓷')
  assert.equal(partial.status, 'unique')
  assert.equal(partial.item.catalogId, 'xinggu:1')
})

test('resolve 多个同名候选先返回 ambiguous，category 在同名候选中收窄', async () => {
  const { lookup } = setup()
  const ambiguous = await lookup.resolve('苹果')
  assert.equal(ambiguous.status, 'ambiguous')
  assert.equal(ambiguous.item, undefined)
  assert.equal(ambiguous.candidates.length, 2)
  assert.deepEqual(
    ambiguous.candidates.map((candidate) => candidate.category).sort(),
    ['菜肴', '植物'].sort(),
  )
  for (const candidate of ambiguous.candidates) {
    assert.deepEqual(Object.keys(candidate).sort(), ITEM_SHAPE_KEYS)
  }

  const plant = await lookup.resolve('苹果', '植物')
  assert.deepEqual(plant, {
    status: 'unique',
    item: {
      catalogId: 'xinggu:3',
      title: '苹果',
      category: '植物',
      subcategory: '作物',
      isCrop: true,
      onlineItemId: 1003,
      available: true,
    },
  })
  const dish = await lookup.resolve(' 苹果 ', ' 菜肴 ')
  assert.equal(dish.status, 'unique')
  assert.equal(dish.item.catalogId, 'xinggu:4')
  assert.equal(dish.item.isCrop, false)

  assert.deepEqual(await lookup.resolve('苹果', '家具'), { status: 'not-found' })
})

test('resolve 部分匹配歧义同样按分类收窄，并保留候选分类', async () => {
  const { lookup } = setup()
  const partial = await lookup.resolve('云')
  assert.equal(partial.status, 'ambiguous')
  assert.equal(partial.candidates.length, 2)
  assert.deepEqual(
    partial.candidates.map((candidate) => candidate.category).sort(),
    ['友邻', '家具'].sort(),
  )
  const neighbor = await lookup.resolve('云', '友邻')
  assert.equal(neighbor.status, 'not-mapped')
  assert.deepEqual(neighbor.item, {
    catalogId: 'yunguo',
    title: '云果',
    category: '友邻',
    subcategory: '',
    isCrop: false,
    onlineItemId: null,
    available: false,
  })
})

test('resolve 返回 not-mapped 与 not-found', async () => {
  const { lookup } = setup()
  const unmapped = await lookup.resolve('云朵凳')
  assert.equal(unmapped.status, 'not-mapped')
  assert.deepEqual(unmapped.item, {
    catalogId: 'xinggu:5',
    title: '云朵凳',
    category: '家具',
    subcategory: '装饰物',
    isCrop: false,
    onlineItemId: null,
    available: false,
  })
  assert.deepEqual(await lookup.resolve('云果'), {
    status: 'not-mapped',
    item: {
      catalogId: 'yunguo',
      title: '云果',
      category: '友邻',
      subcategory: '',
      isCrop: false,
      onlineItemId: null,
      available: false,
    },
  })

  assert.deepEqual(await lookup.resolve('完全不存在的物品'), { status: 'not-found' })
  assert.deepEqual(await lookup.resolve(''), { status: 'not-found' })
  assert.deepEqual(await lookup.resolve('   '), { status: 'not-found' })
  assert.deepEqual(await lookup.resolve(null), { status: 'not-found' })
})

test('resolve 歧义候选最多返回 10 个', async () => {
  const items = Array.from({ length: 12 }, (_, index) => ({
    id: `dup:${index}`,
    name: '同名测试物',
    category: '家具',
    subcategory: '装饰物',
  }))
  const { lookup } = setup({ catalogStore: createCatalogStore({ items, neighbors: [] }) })
  const result = await lookup.resolve('同名测试物')
  assert.equal(result.status, 'ambiguous')
  assert.equal(result.candidates.length, 10)
})

test('resolve 指定 category 时先收窄再解析，不会被部分匹配的 10 条上限截断', async () => {
  const others = Array.from({ length: 11 }, (_, index) => ({
    id: `other:${index}`,
    name: `测试花${index}`,
    category: '家具',
    subcategory: '装饰物',
  }))
  const target = { id: 'xinggu:3', name: '测试花目标', category: '植物', subcategory: '作物' }
  const { lookup } = setup({
    catalogStore: createCatalogStore({ items: [...others, target], neighbors: [] }),
  })
  const unscoped = await lookup.resolve('测试花')
  assert.equal(unscoped.status, 'ambiguous')
  assert.equal(unscoped.candidates.length, 10)
  assert.equal(unscoped.candidates.some((candidate) => candidate.catalogId === 'xinggu:3'), false)

  const scoped = await lookup.resolve('测试花', '植物')
  assert.equal(scoped.status, 'unique')
  assert.equal(scoped.item.catalogId, 'xinggu:3')
  assert.equal(scoped.item.isCrop, true)
})

test('resolve 记录 online.lookup.resolve 日志且不包含用户输入', async () => {
  const { lookup, log } = setup()
  assert.equal((await lookup.resolve('苹果')).status, 'ambiguous')
  assert.equal((await lookup.resolve('苹果', '植物')).status, 'unique')
  assert.equal((await lookup.resolve('不存在的东西')).status, 'not-found')
  assert.equal((await lookup.resolve('云朵凳')).status, 'not-mapped')

  const events = log.events('online.lookup.resolve')
  assert.equal(events.length, 4)
  assert.deepEqual(events[0], {
    level: 'info',
    event: 'online.lookup.resolve',
    fields: { status: 'ambiguous', category: null },
  })
  assert.deepEqual(events[1].fields, { status: 'unique', category: '植物' })
  assert.deepEqual(events[2].fields, { status: 'not-found', category: null })
  assert.deepEqual(events[3].fields, { status: 'not-mapped', category: null })
  assert.equal(JSON.stringify(log.entries).includes('苹果'), false)
  assert.equal(JSON.stringify(log.entries).includes('不存在的东西'), false)
  assert.equal(JSON.stringify(log.entries).includes('云朵凳'), false)
})

test('暴露 mappingMeta 供路由读取，映射模块缺失时给出空元信息', () => {
  const { lookup } = setup()
  assert.deepEqual(lookup.mappingMeta(), {
    generatedAt: '2026-12-15T00:00:00.000Z',
    snapshotAt: null,
    source: 'offline-fixture',
    counts: { matched: 5, unmatched: 1, ambiguous: 0 },
  })
  const { lookup: bare } = setup({
    itemMap: { toOnlineId: () => null, toCatalogItem: () => null },
  })
  assert.deepEqual(bare.mappingMeta(), {
    generatedAt: null,
    snapshotAt: null,
    source: null,
    counts: { matched: 0, unmatched: 0, ambiguous: 0 },
  })
})

test('每次 search/resolve 都通过 catalogStore.load 读取图鉴', async () => {
  const catalogStore = createCatalogStore()
  const { lookup } = setup({ catalogStore })
  await lookup.search('苹果')
  await lookup.resolve('苹果')
  assert.equal(catalogStore.loads, 2)
})
