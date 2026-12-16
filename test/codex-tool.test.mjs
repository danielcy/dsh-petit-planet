import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { createCodexTools } from '../src/host/codex-tool.js'
import { categorySummary, resolveEntry, searchCatalog } from '../src/shared/codex-search.js'

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'))
const silent = { info() {}, warn() {}, error() {} }
const store = { load: async () => ({ catalog, etag: '"test"' }) }
const tools = Object.fromEntries(createCodexTools({ store, log: silent }).map((tool) => [tool.name, tool]))

test('search ranks name hits and returns compact text', async () => {
  const text = await tools.planet_codex_search.execute({ query: '苹果', limit: 5 })
  assert.match(text, /图鉴命中 \d+ 条/)
  assert.match(text, /苹果树/)
  assert.match(text, /planet_codex_entry/)
})

test('search filters by category and subcategory', () => {
  const byCategory = searchCatalog(catalog, { query: '鱼', category: '家具', limit: 20 })
  assert.ok(byCategory.total > 0)
  assert.ok(byCategory.items.every((item) => item.category === '家具'))

  const bySubcategory = searchCatalog(catalog, { category: '生物', subcategory: '海岸', limit: 5 })
  assert.ok(bySubcategory.total > 5)
  assert.ok(bySubcategory.items.every((item) => item.subcategory.includes('海岸')))
})

test('search paginates without losing the total', () => {
  const page = searchCatalog(catalog, { query: '苹果', limit: 2, offset: 1 })
  assert.equal(page.items.length, 2)
  assert.equal(page.offset, 1)
  assert.ok(page.total >= 3)
})

test('neighbors are searchable and resolvable', async () => {
  const hit = searchCatalog(catalog, { query: '云果', limit: 3 })
  assert.equal(hit.items[0].name, '云果')
  assert.equal(hit.items[0].kind, 'neighbor')

  const text = await tools.planet_codex_entry.execute({ name: '云果' })
  assert.match(text, /职业|种植家/)
  assert.match(text, /喜欢：/)
  assert.match(text, /生日/)

  const sparse = await tools.planet_codex_entry.execute({ name: '图塔' })
  assert.match(sparse, /图塔｜友邻/)
  assert.doesNotMatch(sparse, /礼物指南/)
})

test('entry returns facts for items', async () => {
  const { entry } = resolveEntry(catalog, '板栗木陶瓷马桶')
  assert.ok(entry)
  const text = await tools.planet_codex_entry.execute({ name: '板栗木陶瓷马桶' })
  assert.match(text, /家具/)
  assert.match(text, /获取方式/)
})

test('entry appends 分布 when the snapshot carries locations', async () => {
  const located = {
    ...catalog,
    items: catalog.items.map((item) =>
      item.name === '白冰凌花'
        ? {
            ...item,
            locations: {
              regions: ['沐雪季'],
              islands: [
                { name: '松泉屿', zone: 'h84', zoneName: '沐雪季', code: 'H84' },
                { name: '雪原屿', zone: 'h84', zoneName: '沐雪季', code: 'H84' },
              ],
            },
          }
        : item,
    ),
  }
  const local = Object.fromEntries(
    createCodexTools({
      store: { load: async () => ({ catalog: located, etag: '"loc"' }) },
      log: silent,
    }).map((tool) => [tool.name, tool]),
  )
  const text = await local.planet_codex_entry.execute({ name: '白冰凌花' })
  assert.match(text, /分布：沐雪季；2 座星屿：松泉屿、雪原屿/)
})

test('entry appends 生长 when the snapshot carries growth', async () => {
  const growth = JSON.parse(await readFile(new URL('../data/growth.json', import.meta.url), 'utf8'))
  const items = catalog.items.map((item) =>
    growth.entries[item.id] ? { ...item, growth: growth.entries[item.id] } : item,
  )
  const local = Object.fromEntries(
    createCodexTools({ store: { load: async () => ({ catalog: { ...catalog, items }, etag: '"g"' }) }, log: silent })
      .map((tool) => [tool.name, tool]),
  )
  const lily = await local.planet_codex_entry.execute({ name: '白百合' })
  assert.match(lily, /生长：种子 → 花苗 → 花苞 → 花株 → 采摘（星球花种子，成熟 2 天）/)
  assert.match(lily, /来源：.*格连商店/)

  const hybrid = await local.planet_codex_entry.execute({ name: '黑绒百合' })
  assert.match(hybrid, /生长：花苞 → 花株 → 采摘（杂交，成熟 1 天）/)
})

test('entry appends 分布 with 稀有状态 when the snapshot carries it', async () => {
  const locations = JSON.parse(await readFile(new URL('../data/locations.json', import.meta.url), 'utf8'))
  const items = catalog.items.map((item) =>
    locations.entries[item.id] ? { ...item, locations: locations.entries[item.id] } : item,
  )
  const local = Object.fromEntries(
    createCodexTools({ store: { load: async () => ({ catalog: { ...catalog, items }, etag: '"l"' }) }, log: silent })
      .map((tool) => [tool.name, tool]),
  )
  const gated = await local.planet_codex_entry.execute({ name: '紫百子莲' })
  assert.match(gated, /分布：.*仅在丰富之屿出现/)

  const creature = await local.planet_codex_entry.execute({ name: '三色锦鲤' })
  assert.match(creature, /出现条件：/)
})

test('ambiguous and missing names stay actionable', async () => {
  const partial = resolveEntry(catalog, '苹果')
  assert.equal(partial.entry, null)
  assert.ok(partial.ambiguous.length > 0)

  const missing = await tools.planet_codex_entry.execute({ name: '不存在的名字' })
  assert.match(missing, /没有叫/)
})

test('catalog tool lists every category with counts', async () => {
  const text = await tools.planet_codex_catalog.execute({})
  const summary = categorySummary(catalog)
  assert.equal(summary.length, 11)
  for (const category of summary) assert.match(text, new RegExp(category.name))
  assert.match(text, /社区整理/)
  assert.match(text, /功能家具/)
  assert.doesNotMatch(text, /\[object Object\]/)
})

test('search without arguments points at categories', async () => {
  const text = await tools.planet_codex_search.execute({})
  assert.match(text, /11 个分类|个分类/)
  assert.match(text, /关键词或分类/)
})

test('refresh tool starts, reports status and resets through the injected refresher', async () => {
  const calls = []
  const done = {
    running: false,
    stage: 'done',
    stageLabel: '已完成',
    processed: 10,
    total: 10,
    failed: 0,
    result: 'success',
    message: '刷新完成',
    warnings: [],
    lastSuccessAt: '2026-12-16T08:00:00.000Z',
    overlay: {
      enabled: true,
      state: 'applied',
      added: 2,
      updated: 1,
      generatedAt: '2026-12-16T08:00:00.000Z',
      snapshotFetchedAt: '2026-12-16T07:59:00.000Z',
    },
  }
  const refresher = {
    async start() {
      calls.push('start')
      return { started: true, task: { ...done, running: true, stage: 'list', stageLabel: '抓取分类清单' } }
    },
    async status() {
      calls.push('status')
      return done
    },
    async reset() {
      calls.push('reset')
      return { removed: true, task: { ...done, stage: 'idle', result: null, overlay: { enabled: false, state: 'none' } } }
    },
  }
  const local = Object.fromEntries(
    createCodexTools({ store, refresher, log: silent }).map((tool) => [tool.name, tool]),
  )
  const tool = local.planet_codex_refresh
  assert.ok(tool)

  const started = await tool.execute({ action: 'start' })
  assert.match(started, /已开始图鉴刷新/)
  assert.match(started, /刷新进行中：抓取分类清单/)

  const status = await tool.execute({ action: 'status' })
  assert.match(status, /上次刷新：成功/)
  assert.match(status, /本地覆盖快照：生效中/)
  assert.match(status, /新增 2 条/)

  const reset = await tool.execute({ action: 'reset' })
  assert.match(reset, /已删除本地覆盖快照/)
  assert.match(reset, /本地覆盖快照：未启用/)

  assert.match(await tool.execute({ action: 'oops' }), /用法：planet_codex_refresh/)
  assert.deepEqual(calls, ['start', 'status', 'reset'])
})
