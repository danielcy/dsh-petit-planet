import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createCodexDataStore } from '../src/host/codex-data-store.js'
import { CodexRefreshError, createCodexRefreshEngine } from '../src/host/codex-refresh-engine.js'

const logger = { info() {}, warn() {}, error() {} }

const BASE_CATALOG = {
  version: 1,
  generatedAt: '2026-12-15T00:00:00.000Z',
  categories: [
    { id: '植物', name: '植物', count: 1, subcategories: [{ id: '作物', name: '作物', count: 1 }] },
    { id: '友邻', name: '友邻', count: 0, subcategories: [] },
  ],
  items: [
    {
      id: 'xinggu:30215',
      name: '小麦',
      category: '植物',
      subcategory: '作物',
      quality: '蓝色',
      qualityLevel: 1,
      icon: 'https://example.test/wheat.png',
      description: '旧描述',
      facts: [{ label: '获取方式', value: '种植获得' }, { label: '用途', value: '横版果实' }],
      aliases: ['旧小麦'],
    },
  ],
  neighbors: [],
}

const BASE_STORE = {
  async load() {
    return { catalog: structuredClone(BASE_CATALOG), etag: '"pp-catalog-1-base"' }
  },
}

const GARDENING = {
  crops: [
    {
      seedId: 30212,
      seedName: '小麦种子',
      days: 1,
      sprout: '小麦苗',
      stageIds: [50154],
      variants: [{ plantId: 50156, plantName: '瘦小小麦株', fruitId: 30214, fruitName: '瘦小小麦' }],
    },
  ],
  chains: [],
  flowers: [],
  fertilizers: [],
  gathering: [],
}
const GAME_DATA = {
  gardening: GARDENING,
  materials: {},
  meta: { dataVersion: 'test-1' },
  fetchedAt: '2026-12-16T08:00:00.000Z',
  sourceLabel: 'planet_wiki 游戏数据',
}

function page(title, content, extra = {}) {
  return {
    title,
    pageid: 1,
    revision: 2,
    timestamp: '2026-12-16T07:00:00.000Z',
    content,
    icon: 'https://patchwiki.test/seed.png',
    ...extra,
  }
}

const SEED_PAGE = page(
  '小麦种子',
  '{{植物\n|编号=\n|类别=种子\n|类型=种子\n|稀有度=1\n|描述=埋到土中能种出小麦。\n|获得途径=格连商店购买\n|售价=1\n|成熟周期=2天\n}}',
)
const WHEAT_PAGE = page(
  '小麦',
  '{{植物\n|类别=作物\n|描述=新描述\n|售价=12\n|购买价=万象礼券*30\n|获取方式=种植获得\n|新字段=新值\n}}',
)

function fakeBwiki(pages = [SEED_PAGE, WHEAT_PAGE], failedPages = []) {
  const calls = []
  return {
    calls,
    async fetch({ onList, onBatch } = {}) {
      calls.push('fetch')
      onList?.(pages.length + failedPages.length)
      onBatch?.({ processed: pages.length + failedPages.length })
      return {
        schema: 1,
        source: 'BWIKI 星布谷地',
        sourceUrl: 'https://wiki.biligame.net/list',
        fetchedAt: '2026-12-16T08:01:00.000Z',
        rows: [...pages, ...failedPages].map((item) => ({ title: item.title, group: '种子', icon: item.icon })),
        pages,
        items: Object.fromEntries(pages.map((item) => [item.title, item])),
        failedPages,
      }
    },
  }
}

function fakeGameLoader() {
  return { async fetch() { return structuredClone(GAME_DATA) } }
}

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'pp-codex-refresh-'))
  const overlayFile = join(dir, 'overlay.json')
  const dataStore = createCodexDataStore({ baseStore: BASE_STORE, overlayFile, log: logger })
  return { dir, overlayFile, dataStore }
}

test('successful refresh writes an overlay and makes the effective catalog immediately usable', async (t) => {
  const { dir, overlayFile, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  const bwiki = fakeBwiki()
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: bwiki,
    gameDataLoader: fakeGameLoader(),
    now: () => Date.parse('2026-12-16T08:05:00.000Z'),
    log: logger,
  })

  const started = await engine.start()
  assert.equal(started.started, true)
  assert.equal(started.task.running, true)
  assert.equal(started.task.stage, 'list')
  const done = await engine.waitForIdle()
  assert.equal(done.running, false)
  assert.equal(done.result, 'success')
  assert.equal(done.stage, 'done')
  assert.equal(done.processed, 2)
  assert.equal(done.total, 2)
  assert.equal(done.failed, 0)
  assert.equal(done.overlay.enabled, true)
  assert.equal(done.overlay.lastSuccessAt, '2026-12-16T08:05:00.000Z')

  const effective = await dataStore.load()
  const items = effective.catalog.items
  assert.equal(items.length, 2)
  const seed = items.find((item) => item.id === 'xinggu:30212')
  assert.equal(seed.name, '小麦种子')
  assert.equal(seed.category, '种植材料')
  assert.equal(seed.subcategory, '种子')
  assert.deepEqual(seed.facts.find((fact) => fact.label === '成熟周期'), { label: '成熟周期', value: '2天' })
  assert.deepEqual(seed.sellPrice, { amount: 1, currency: '碎钱' })
  const wheat = items.find((item) => item.id === 'xinggu:30215')
  assert.equal(wheat.description, '新描述')
  assert.deepEqual(wheat.purchasePrice, { amount: 30, currency: '万象礼券' })
  assert.equal(wheat.facts.find((fact) => fact.label === '用途').value, '横版果实')
  assert.equal(wheat.facts.find((fact) => fact.label === '新字段').value, '新值')
  assert.equal(wheat.aliases.includes('旧小麦'), true)
  assert.deepEqual(
    effective.catalog.categories.map((category) => [category.id, category.count]),
    [['植物', 1], ['种植材料', 1], ['友邻', 0]],
  )

  const raw = JSON.parse(await readFile(overlayFile, 'utf8'))
  assert.equal(raw.schema, 1)
  assert.equal(raw.baseVersion, 1)
  assert.equal(raw.result, 'success')
  assert.equal(raw.records.length, 2)
  assert.equal(raw.lastSuccessAt, '2026-12-16T08:05:00.000Z')
})

test('start is single-flight and returns the already-running task', async (t) => {
  const { dir, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const calls = []
  const bwiki = {
    async fetch() {
      calls.push(1)
      await gate
      return {
        schema: 1, source: 'B', fetchedAt: '2026-12-16T08:01:00.000Z', rows: [], pages: [], failedPages: [],
      }
    },
  }
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: bwiki,
    gameDataLoader: fakeGameLoader(),
    log: logger,
  })
  const first = await engine.start()
  const second = await engine.start()
  assert.equal(first.started, true)
  assert.equal(second.started, false)
  assert.equal(second.task.running, true)
  assert.equal(calls.length, 1)
  release()
  await engine.waitForIdle()
})

test('a blocked list fetch fails without writing an overlay', async (t) => {
  const { dir, overlayFile, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: { async fetch() { throw new Error('BWIKI 拦截或要求人机验证') } },
    gameDataLoader: fakeGameLoader(),
    log: logger,
  })
  await engine.start()
  const done = await engine.waitForIdle()
  assert.equal(done.running, false)
  assert.equal(done.result, 'failed')
  assert.equal(done.stage, 'failed')
  assert.match(done.message, /BWIKI/)
  await assert.rejects(() => readFile(overlayFile, 'utf8'), { code: 'ENOENT' })
  const effective = await dataStore.load()
  assert.equal(effective.catalog.overlay, undefined)
})

test('page failures keep the previous overlay record and mark the run partial', async (t) => {
  const { dir, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  const first = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: fakeBwiki(),
    gameDataLoader: fakeGameLoader(),
    now: () => Date.parse('2026-12-16T08:05:00.000Z'),
    log: logger,
  })
  await first.start()
  await first.waitForIdle()

  const failed = page('小麦种子', '', { reason: 'fetch-failed' })
  const second = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: fakeBwiki([WHEAT_PAGE], [failed]),
    gameDataLoader: fakeGameLoader(),
    now: () => Date.parse('2026-12-16T08:10:00.000Z'),
    log: logger,
  })
  await second.start()
  const done = await second.waitForIdle()
  assert.equal(done.result, 'partial')
  assert.equal(done.failed, 1)
  assert.match(done.warnings.join('\n'), /保留 1 条上次覆盖记录/)
  const effective = await dataStore.load()
  assert.ok(effective.catalog.items.some((item) => item.id === 'xinggu:30212'), 'old seed record remains effective')
  assert.equal(effective.catalog.overlay.refreshResult, 'partial')
})

test('a game-data failure updates known local items but keeps old id-backed records', async (t) => {
  const { dir, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  const first = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: fakeBwiki(),
    gameDataLoader: fakeGameLoader(),
    log: logger,
  })
  await first.start()
  await first.waitForIdle()

  const second = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: fakeBwiki(),
    gameDataLoader: { async fetch() { throw new Error('游戏数据返回 HTTP 503') } },
    log: logger,
  })
  await second.start()
  const done = await second.waitForIdle()
  assert.equal(done.result, 'partial')
  assert.match(done.warnings.join('\n'), /游戏数据获取失败/)
  const effective = await dataStore.load()
  const items = effective.catalog.items
  assert.ok(items.some((item) => item.id === 'xinggu:30212'), 'previous seed overlay survives game data outage')
  assert.equal(items.find((item) => item.id === 'xinggu:30215').description, '新描述')
  assert.equal(items.find((item) => item.id === 'xinggu:30215').facts.find((fact) => fact.label === '成熟周期'), undefined)
})

test('reset removes the overlay and restores the baseline immediately', async (t) => {
  const { dir, overlayFile, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: fakeBwiki(),
    gameDataLoader: fakeGameLoader(),
    log: logger,
  })
  await engine.start()
  await engine.waitForIdle()
  const reset = await engine.reset()
  assert.equal(reset.removed, true)
  assert.equal(reset.task.overlay.enabled, false)
  await assert.rejects(() => readFile(overlayFile, 'utf8'), { code: 'ENOENT' })
  const effective = await dataStore.load()
  assert.equal(effective.catalog.items.length, 1)
  assert.equal(effective.catalog.overlay, undefined)
  assert.equal(effective.etag, '"pp-catalog-1-base"')
})

test('reset is rejected while a refresh is running', async (t) => {
  const { dir, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: {
      async fetch() {
        await gate
        return { schema: 1, source: 'B', fetchedAt: '2026-12-16T08:01:00.000Z', rows: [], pages: [], failedPages: [] }
      },
    },
    gameDataLoader: fakeGameLoader(),
    log: logger,
  })
  await engine.start()
  await assert.rejects(
    () => engine.reset(),
    (error) => error instanceof CodexRefreshError && error.code === 'refresh-running',
  )
  release()
  await engine.waitForIdle()
})

test('overlay replaced atomically: an existing overlay survives a write failure', async (t) => {
  const { dir, overlayFile, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  // Pre-create an invalid parent that cannot receive files.
  const blocker = join(dir, 'not-a-dir')
  await writeFile(blocker, 'x', 'utf8')
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    overlayFile: join(blocker, 'overlay.json'),
    bwikiSource: fakeBwiki(),
    gameDataLoader: fakeGameLoader(),
    log: logger,
  })
  await engine.start()
  const done = await engine.waitForIdle()
  assert.equal(done.result, 'failed')
  await assert.rejects(() => readFile(overlayFile, 'utf8'), { code: 'ENOENT' })
})

test('refresh stores the cross-category inventory gaps in the overlay', async (t) => {
  const { dir, overlayFile, dataStore } = await setup()
  t.after(() => rm(dir, { recursive: true, force: true }))
  const baseBwiki = fakeBwiki([SEED_PAGE])
  const baseFetch = baseBwiki.fetch.bind(baseBwiki)
  baseBwiki.fetch = async (options) => {
    const snapshot = await baseFetch(options)
    return {
      ...snapshot,
      inventory: {
        schema: 1,
        source: 'BWIKI 测试清单',
        sourceUrl: 'https://wiki.biligame.test/',
        fetchedAt: '2026-12-16T08:01:00.000Z',
        groups: [
          {
            name: '植物',
            pageTitle: '植物筛选',
            url: 'https://wiki.biligame.test/plant',
            titles: ['小麦', '尚未导入的植物'],
          },
        ],
      },
    }
  }
  const engine = createCodexRefreshEngine({
    baseStore: BASE_STORE,
    dataStore,
    bwikiSource: baseBwiki,
    gameDataLoader: fakeGameLoader(),
    now: () => Date.parse('2026-12-16T08:05:00.000Z'),
    log: logger,
  })
  await engine.start()
  const done = await engine.waitForIdle()
  assert.equal(done.result, 'success')
  const raw = JSON.parse(await readFile(overlayFile, 'utf8'))
  assert.deepEqual(raw.gaps.inventoryGaps.totals, { total: 2, found: 1, missing: 1 })
  assert.deepEqual(raw.gaps.inventoryGaps.groups[0].missing, ['尚未导入的植物'])
})
