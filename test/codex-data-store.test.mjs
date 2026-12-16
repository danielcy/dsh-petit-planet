import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  applyCodexOverlay,
  createCodexDataStore,
  resolveCodexOverlayPath,
  validateCodexOverlay,
} from '../src/host/codex-data-store.js'

function sampleCatalog() {
  return {
    version: 1,
    generatedAt: '2026-12-16T07:00:00.000Z',
    source: 'test',
    categories: [
      {
        id: '植物',
        name: '植物',
        count: 2,
        subcategories: [{ id: '作物', name: '作物', count: 2 }],
      },
      { id: '友邻', name: '友邻', count: 1, subcategories: [] },
    ],
    items: [
      {
        id: 'xinggu:1',
        name: '小麦',
        aliases: ['麦子'],
        category: '植物',
        subcategory: '作物',
        quality: '蓝色',
        qualityLevel: 1,
        icon: 'https://example.test/wheat.png',
        description: '旧描述',
        facts: [
          { label: '获取方式', value: '旧值' },
          { label: '用途', value: '做饭' },
        ],
      },
      {
        id: 'xinggu:2',
        name: '番茄',
        category: '植物',
        subcategory: '作物',
        quality: '蓝色',
        qualityLevel: 1,
        icon: '',
        description: '',
        facts: [],
      },
    ],
    neighbors: [{ id: 'n1', name: '友邻', avatar: '', likes: [] }],
  }
}

function sampleOverlay() {
  return {
    schema: 1,
    baseVersion: 1,
    generatedAt: '2026-12-16T08:00:00.000Z',
    snapshotFetchedAt: '2026-12-16T07:30:00.000Z',
    source: { label: 'BWIKI 星布谷地图鉴' },
    records: [
      {
        kind: 'update',
        id: 'xinggu:1',
        title: '小麦',
        bwiki: {
          name: '小麦',
          description: '新描述',
          purchasePrice: { amount: 12, currency: '碎钱' },
          facts: [
            { label: '获取方式', value: '种植获得' },
            { label: '新字段', value: '新值' },
          ],
        },
        gameFallback: { facts: [{ label: '成熟周期', value: '1天' }] },
      },
      {
        kind: 'new',
        id: 'xinggu:30212',
        title: '小麦种子',
        bwiki: {
          name: '小麦种子',
          facts: [{ label: '售价', value: '1' }],
        },
        item: {
          id: 'xinggu:30212',
          name: '小麦种子',
          category: '种植材料',
          subcategory: '种子',
          quality: '',
          qualityLevel: null,
          icon: 'https://example.test/seed.png',
          description: '种子',
          facts: [{ label: '成熟周期', value: '1天' }],
          sellPrice: { amount: 1, currency: '碎钱' },
        },
      },
    ],
    gaps: { totals: { importedNew: 1, updatedExisting: 1, missingItems: 2 } },
  }
}

function createBaseStore(catalog = sampleCatalog()) {
  let loads = 0
  let invalidations = 0
  return {
    counts: () => ({ loads, invalidations }),
    invalidate() {
      invalidations += 1
    },
    async load() {
      loads += 1
      return { catalog, etag: '"pp-catalog-1-100"' }
    },
  }
}

function createLogger() {
  const events = []
  const record = (level) => (event, fields) => events.push({ level, event, fields })
  return { events, info: record('info'), warn: record('warn'), error: record('error') }
}

test('resolveCodexOverlayPath prefers explicit override and respects DSH_HOME', () => {
  assert.equal(
    resolveCodexOverlayPath({ env: { DSH_HOME: '/tmp/dsh-home' }, homedir: '/home/user' }),
    '/tmp/dsh-home/petit-planet/codex-overlay.json',
  )
  assert.equal(
    resolveCodexOverlayPath({
      env: { DSH_HOME: '/tmp/dsh-home', PETIT_PLANET_CODEX_OVERLAY: '/tmp/custom.json' },
      homedir: '/home/user',
    }),
    '/tmp/custom.json',
  )
  assert.equal(
    resolveCodexOverlayPath({ env: {}, homedir: '/home/user' }),
    '/home/user/.dsh/petit-planet/codex-overlay.json',
  )
})

test('without an overlay the baseline catalog and ETag pass through unchanged', async () => {
  const base = sampleCatalog()
  const baseStore = createBaseStore(base)
  const store = createCodexDataStore({ baseStore, overlayFile: '/nonexistent/overlay.json', log: createLogger() })
  const first = await store.load()
  assert.equal(first.catalog, base)
  assert.equal(first.etag, '"pp-catalog-1-100"')
  assert.equal(first.catalog.overlay, undefined)
})

test('valid overlay updates fields, preserves local-only facts, adds entries, and recomputes categories', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'petit-codex-overlay-'))
  try {
    const overlayFile = join(dir, 'overlay.json')
    const catalog = sampleCatalog()
    const baseStore = createBaseStore(catalog)
    const log = createLogger()
    const store = createCodexDataStore({ baseStore, overlayFile, log })
    await writeFile(overlayFile, JSON.stringify(sampleOverlay()))

    const result = await store.load()
    assert.notEqual(result.catalog, catalog)
    assert.equal(result.catalog.items.length, 3)
    assert.equal(result.catalog.generatedAt, '2026-12-16T08:00:00.000Z')
    assert.match(result.etag, /-o[0-9a-f]+"$/)

    const wheat = result.catalog.items.find((item) => item.id === 'xinggu:1')
    assert.equal(wheat.description, '新描述')
    assert.deepEqual(wheat.purchasePrice, { amount: 12, currency: '碎钱' })
    assert.deepEqual(wheat.aliases, ['麦子'])
    assert.deepEqual(wheat.facts, [
      { label: '获取方式', value: '种植获得' },
      { label: '用途', value: '做饭' },
      { label: '新字段', value: '新值' },
      { label: '成熟周期', value: '1天' },
    ])

    const seed = result.catalog.items.find((item) => item.id === 'xinggu:30212')
    assert.equal(seed.category, '种植材料')
    assert.equal(result.catalog.overlay.state, 'applied')
    assert.equal(result.catalog.overlay.added, 1)
    assert.equal(result.catalog.overlay.updated, 1)

    const planting = result.catalog.categories.find((category) => category.id === '种植材料')
    assert.ok(planting)
    assert.deepEqual(planting.subcategories, [{ id: '种子', name: '种子', count: 1 }])
    assert.equal(planting.count, 1)
    assert.deepEqual(result.catalog.categories.map((category) => category.id), ['植物', '种植材料', '友邻'])
    assert.equal(result.catalog.categories.find((category) => category.id === '植物').count, 2)
    assert.equal(result.catalog.categories.find((category) => category.id === '友邻').count, 1)

    // The source catalog is not mutated.
    assert.equal(catalog.items.length, 2)
    assert.equal(catalog.items[0].description, '旧描述')

    const source = await readFile(overlayFile, 'utf8')
    assert.ok(source.length > 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('ETag changes when overlay bytes change and resets when overlay is removed', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'petit-codex-overlay-'))
  try {
    const overlayFile = join(dir, 'overlay.json')
    const store = createCodexDataStore({ baseStore: createBaseStore(), overlayFile, log: createLogger() })
    const baseline = await store.load()
    await writeFile(overlayFile, JSON.stringify(sampleOverlay()))
    store.invalidate()
    const withOverlay = await store.load()
    assert.notEqual(withOverlay.etag, baseline.etag)
    assert.match(withOverlay.etag, /-o[0-9a-f]+"$/)

    const changed = sampleOverlay()
    changed.generatedAt = '2026-12-16T09:00:00.000Z'
    await writeFile(overlayFile, JSON.stringify(changed))
    store.invalidate()
    const updated = await store.load()
    assert.notEqual(updated.etag, withOverlay.etag)

    await rm(overlayFile)
    store.invalidate()
    const reset = await store.load()
    assert.equal(reset.etag, baseline.etag)
    assert.equal(reset.catalog.overlay, undefined)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('invalid or wrong-version overlays fall back to the baseline and log a warning', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'petit-codex-overlay-'))
  try {
    const overlayFile = join(dir, 'overlay.json')
    const catalog = sampleCatalog()
    const log = createLogger()
    const store = createCodexDataStore({ baseStore: createBaseStore(catalog), overlayFile, log })

    await writeFile(overlayFile, '{not json')
    const parsed = await store.load()
    assert.equal(parsed.catalog.items.length, 2)
    assert.equal(parsed.catalog.overlay.state, 'invalid')
    assert.match(parsed.catalog.overlay.warning, /回退/)
    assert.match(parsed.etag, /-x"$/)
    assert.ok(log.events.some((event) => event.level === 'warn' && event.event === 'codex.overlay.invalid'))

    const wrong = sampleOverlay()
    wrong.baseVersion = 9
    await writeFile(overlayFile, JSON.stringify(wrong))
    store.invalidate()
    const versioned = await store.load()
    assert.equal(versioned.catalog.overlay.state, 'invalid')

    const broken = sampleOverlay()
    broken.records[0].bwiki.sellPrice = { amount: '12', currency: '' }
    await writeFile(overlayFile, JSON.stringify(broken))
    store.invalidate()
    const rejected = await store.load()
    assert.equal(rejected.catalog.overlay.state, 'invalid')
    assert.equal(rejected.catalog.items.length, 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('validateCodexOverlay rejects duplicates and malformed records', () => {
  const overlay = sampleOverlay()
  assert.equal(validateCodexOverlay(overlay, { catalog: sampleCatalog() }).ok, true)

  const duplicate = sampleOverlay()
  duplicate.records.push(structuredClone(duplicate.records[0]))
  assert.equal(validateCodexOverlay(duplicate, { catalog: sampleCatalog() }).ok, false)

  const noItem = sampleOverlay()
  delete noItem.records[1].item
  assert.equal(validateCodexOverlay(noItem, { catalog: sampleCatalog() }).ok, false)

  const badFact = sampleOverlay()
  badFact.records[0].bwiki.facts = [{ label: '', value: 1 }]
  assert.equal(validateCodexOverlay(badFact, { catalog: sampleCatalog() }).ok, false)
})

test('applyCodexOverlay skips updates whose base item is gone', () => {
  const catalog = sampleCatalog()
  const overlay = sampleOverlay()
  overlay.records.push({
    kind: 'update',
    id: 'xinggu:99999',
    title: '已不存在的物品',
    bwiki: { name: '已不存在的物品' },
  })
  const result = applyCodexOverlay(catalog, overlay)
  assert.equal(result.items.length, 3)
  assert.equal(result.overlay.skipped, 1)
})
