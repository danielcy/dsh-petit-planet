#!/usr/bin/env node
// Build data/catalog.json from the vendored planet_wiki 1.0 snapshot.
//
// Usage:
//   node tools/build-catalog.mjs [--source <dir>]
//
// The script trims the snapshot down to the fields the 图鉴 UI needs, validates
// it, and only then writes data/catalog.json. Every step prints one structured
// line prefixed with `[catalog]`; on any failure it prints
// `[catalog] build.failed reason=...` and exits with code 1 without writing.

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { normalizeBwikiSnapshot } from '../src/shared/codex-bwiki.js'
import { createCodexGameSource } from '../src/shared/codex-game-source.js'
import { buildInventoryGaps, normalizeInventorySnapshot } from '../src/shared/codex-inventory.js'
import { mergeCodexItems, PLANTING_CATEGORY, PLANTING_SUBCATEGORIES } from '../src/shared/codex-merge.js'

const DEFAULT_SOURCE = fileURLToPath(new URL('./sources/planet-1.0', import.meta.url))
const DEFAULT_BWIKI_SOURCE = fileURLToPath(new URL('./sources/bwiki-1.0/items.json', import.meta.url))
const DEFAULT_INVENTORY_SOURCE = fileURLToPath(new URL('./sources/bwiki-1.0/category-inventory.json', import.meta.url))
const DEFAULT_GAME_SOURCE = fileURLToPath(new URL('./sources/planet-wiki-1.0', import.meta.url))
const OUTPUT_REL = 'data/catalog.json'
const GAPS_OUTPUT_REL = 'data/codex-gaps.json'

const BASE_EXPECTED_ITEMS = 2382
const EXPECTED_ITEMS = 3033
const EXPECTED_NEIGHBORS = 18

// Fixed display order: the test suite pins this, and items follow it too.
const BASE_CATEGORY_ORDER = ['家具', '服饰', '妆容', '发型', '生物', '植物', '菜肴', '露卡果实', '杂物']
const CATEGORY_ORDER = [...BASE_CATEGORY_ORDER, PLANTING_CATEGORY]
const NEIGHBOR_CATEGORY = '友邻'

const BASE_EXPECTED_COUNTS = new Map([
  ['家具', 972],
  ['服饰', 628],
  ['妆容', 33],
  ['生物', 317],
  ['植物', 202],
  ['菜肴', 160],
  ['发型', 31],
  ['露卡果实', 23],
  ['杂物', 16],
])
const EXPECTED_COUNTS = new Map([
  ['家具', 1030],
  ['服饰', 650],
  ['妆容', 33],
  ['生物', 317],
  ['植物', 276],
  ['菜肴', 160],
  ['发型', 31],
  ['露卡果实', 23],
  ['杂物', 24],
  [PLANTING_CATEGORY, 489],
])

// The 18 shipped neighbors get readable, stable slugs. Unknown names fall back
// to a deterministic hash suffix so the rule never depends on a pinyin library.
const NEIGHBOR_SLUGS = new Map([
  ['云果', 'yunguo'],
  ['伊佐奇', 'yizuoqi'],
  ['多杰朗', 'duojielang'],
  ['蛮蛮', 'manman'],
  ['萨飞里', 'safeili'],
  ['哈佩诺', 'hapeinuo'],
  ['缇卡', 'tika'],
  ['热贝尔', 'rebeier'],
  ['绵朵莉', 'mianduoli'],
  ['鹤玉', 'heyu'],
  ['幻雪', 'huanxue'],
  ['纳蕾娜', 'naleina'],
  ['图塔', 'tuta'],
  ['墨尔斯', 'moersi'],
  ['格连', 'gelian'],
  ['艾莎莎尼', 'aishashani'],
  ['莫白', 'mobai'],
  ['鹊可', 'queke'],
])

const zhCollator = new Intl.Collator('zh-Hans-CN')
const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))

class BuildError extends Error {
  constructor(reason, fields = {}) {
    super(reason)
    this.name = 'BuildError'
    this.reason = reason
    this.fields = fields
  }
}

const fail = (reason, fields) => {
  throw new BuildError(reason, fields)
}

const asString = (value) => (value == null ? '' : String(value))

const token = (value) => asString(value).replace(/\s+/g, '_')

const log = (line) => {
  console.log(`[catalog] ${line}`)
}

const logFields = (fields) =>
  Object.entries(fields)
    .map(([key, value]) => `${key}=${token(value)}`)
    .join(' ')

// Compare two Chinese strings by locale, then by code point so ties are stable.
const compareText = (left, right) => {
  const byLocale = zhCollator.compare(left, right)
  if (byLocale !== 0) return byLocale
  return left < right ? -1 : left > right ? 1 : 0
}

const subKey = (category, subcategory) => `${category}\u0000${subcategory}`

const parseArgs = (argv) => {
  let source = DEFAULT_SOURCE
  let bwikiSource = DEFAULT_BWIKI_SOURCE
  let inventorySource = DEFAULT_INVENTORY_SOURCE
  let gameSource = DEFAULT_GAME_SOURCE
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node tools/build-catalog.mjs [--source <dir>] [--bwiki-source <file>] [--inventory-source <file>] [--game-source <dir>]',
      )
      process.exit(0)
    } else if (arg === '--source') {
      source = argv[index + 1]
      index += 1
      if (!source) fail('missing-source-value', {})
    } else if (arg.startsWith('--source=')) {
      source = arg.slice('--source='.length)
      if (!source) fail('missing-source-value', {})
    } else if (arg === '--bwiki-source') {
      bwikiSource = argv[index + 1]
      index += 1
      if (!bwikiSource) fail('missing-bwiki-source-value', {})
    } else if (arg.startsWith('--bwiki-source=')) {
      bwikiSource = arg.slice('--bwiki-source='.length)
      if (!bwikiSource) fail('missing-bwiki-source-value', {})
    } else if (arg === '--inventory-source') {
      inventorySource = argv[index + 1]
      index += 1
      if (!inventorySource) fail('missing-inventory-source-value', {})
    } else if (arg.startsWith('--inventory-source=')) {
      inventorySource = arg.slice('--inventory-source='.length)
      if (!inventorySource) fail('missing-inventory-source-value', {})
    } else if (arg === '--game-source') {
      gameSource = argv[index + 1]
      index += 1
      if (!gameSource) fail('missing-game-source-value', {})
    } else if (arg.startsWith('--game-source=')) {
      gameSource = arg.slice('--game-source='.length)
      if (!gameSource) fail('missing-game-source-value', {})
    } else {
      fail('unknown-argument', { arg })
    }
  }
  return {
    source: path.resolve(source),
    bwikiSource: path.resolve(bwikiSource),
    inventorySource: path.resolve(inventorySource),
    gameSource: path.resolve(gameSource),
  }
}

const readJson = async (filePath, label) => {
  let text
  try {
    text = await readFile(filePath, 'utf8')
  } catch {
    fail('source-read-failed', { file: label })
  }
  try {
    return JSON.parse(text)
  } catch {
    fail('source-parse-failed', { file: label })
  }
}

const normalizeFacts = (facts) => {
  if (!Array.isArray(facts)) return []
  return facts
    .filter((fact) => fact && (fact.label != null || fact.value != null))
    .map((fact) => ({
      label: asString(fact.label),
      value: asString(fact.value),
    }))
}

const normalizeItems = (rawItems) => {
  const items = []
  const dropped = []

  for (const raw of rawItems) {
    const id = asString(raw?.id)
    if (!id) {
      dropped.push({ id: '(missing)', reason: 'missing-id' })
      continue
    }

    const rawName = asString(raw.name).trim()
    if (!rawName) {
      dropped.push({ id, reason: 'missing-name' })
      continue
    }
    const name = rawName
    const aliases = Array.isArray(raw.aliases)
      ? raw.aliases.map((alias) => asString(alias).trim()).filter((alias) => alias !== '' && alias !== name)
      : []

    const category = asString(raw.category).trim()
    if (!category) {
      dropped.push({ id, reason: 'missing-category' })
      continue
    }

    items.push({
      id,
      name,
      ...(aliases.length > 0 ? { aliases } : {}),
      category,
      subcategory: asString(raw.subcategory).trim(),
      quality: asString(raw.quality),
      qualityLevel: Number.isFinite(raw.qualityLevel)
        ? raw.qualityLevel
        : Number.isFinite(raw.quality_level)
          ? raw.quality_level
          : 0,
      icon: asString(raw.icon),
      description: asString(raw.description),
      facts: normalizeFacts(raw.facts ?? raw?.details?.facts),
    })
  }

  const currentNames = new Set(items.map((item) => item.name))
  for (const item of items) {
    if (!Array.isArray(item.aliases)) continue
    const aliases = [
      ...new Set(item.aliases.filter((alias) => alias !== '' && !currentNames.has(alias))),
    ]
    if (aliases.length === 0) delete item.aliases
    else item.aliases = aliases
  }

  return { items, dropped }
}

const sortItems = (items, categoryOrder = CATEGORY_ORDER) => {
  const categoryIndex = new Map(categoryOrder.map((id, index) => [id, index]))
  items.sort(
    (left, right) =>
      (categoryIndex.get(left.category) ?? categoryOrder.length) -
        (categoryIndex.get(right.category) ?? categoryOrder.length) ||
      compareText(left.subcategory, right.subcategory) ||
      compareText(left.name, right.name) ||
      compareText(left.id, right.id),
  )
  return items
}

const neighborSlug = (name) => {
  const known = NEIGHBOR_SLUGS.get(name)
  if (known) return known

  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const hash = createHash('sha1').update(name).digest('hex').slice(0, 8)
  return /[a-z]/.test(ascii) ? `${ascii}-${hash}` : `nb-${hash}`
}

const normalizeNeighbors = (rawNeighbors) => {
  const neighbors = []
  const seen = new Set()

  for (const raw of rawNeighbors) {
    const name = asString(raw?.name).trim()
    if (!name) fail('neighbor-missing-name', { index: neighbors.length })

    const id = neighborSlug(name)
    if (seen.has(id)) fail('duplicate-neighbor-id', { id })
    seen.add(id)

    const giftGuide = raw?.giftGuide ?? {}
    neighbors.push({
      id,
      name,
      job: asString(raw.job),
      birthday: asString(raw.birthday),
      origin: asString(raw.origin),
      introTitle: asString(raw.intro_title),
      introText: asString(raw.intro_text),
      avatar: asString(raw.avatar),
      portrait: asString(raw.portrait),
      likes: Array.isArray(raw.likes)
        ? raw.likes.map((like) => ({
            name: asString(like?.name),
            detail: asString(like?.detail),
            icon: asString(like?.icon),
          }))
        : [],
      giftGuide: {
        功能: asString(giftGuide['功能']),
        喜爱: asString(giftGuide['喜爱']),
        好感: asString(giftGuide['好感']),
        反感: asString(giftGuide['反感']),
      },
    })
  }

  return neighbors
}

const validate = ({
  rawCatalog,
  rawNeighbors,
  items,
  neighbors,
  expectedItems = EXPECTED_ITEMS,
  expectedCounts = EXPECTED_COUNTS,
  categoryOrder = CATEGORY_ORDER,
  checkDeclared = false,
}) => {
  if (!Array.isArray(rawNeighbors)) fail('source-shape-invalid', { file: 'neighbors.items' })
  if (!Array.isArray(rawCatalog.items)) fail('source-shape-invalid', { file: 'catalog.items' })

  if (rawCatalog.count != null && rawCatalog.count !== rawCatalog.items.length) {
    fail('source-count-mismatch', {
      declared: rawCatalog.count,
      actual: rawCatalog.items.length,
    })
  }

  if (items.length !== expectedItems) {
    fail('items-total-mismatch', { expected: expectedItems, actual: items.length })
  }

  const itemIds = new Set()
  const categorySet = new Set(categoryOrder)
  for (const item of items) {
    if (itemIds.has(item.id)) fail('duplicate-item-id', { id: item.id })
    itemIds.add(item.id)

    if (!item.name) fail('empty-item-name', { id: item.id })
    if (!categorySet.has(item.category)) {
      fail('unknown-item-category', { id: item.id, category: item.category })
    }
  }

  const counts = new Map(categoryOrder.map((id) => [id, 0]))
  const subCounts = new Map()
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    const key = subKey(item.category, item.subcategory)
    subCounts.set(key, (subCounts.get(key) ?? 0) + 1)
  }

  if (checkDeclared) {
    // Cross-check the snapshot's own declared counts before trusting our output.
    for (const declared of rawCatalog.categories ?? []) {
      const actual = counts.get(declared.id)
      if (actual === undefined) fail('source-unknown-category', { kind: declared.id })
      if (declared.count !== actual) {
        fail('source-category-count-mismatch', {
          kind: declared.id,
          declared: declared.count,
          actual,
        })
      }
      for (const sub of declared.subcategories ?? []) {
        const subActual = subCounts.get(subKey(declared.id, sub.id)) ?? 0
        if (sub.count !== subActual) {
          fail('source-subcategory-count-mismatch', {
            kind: `${declared.id}/${sub.id}`,
            declared: sub.count,
            actual: subActual,
          })
        }
      }
    }
  }

  for (const [kind, expected] of expectedCounts) {
    const actual = counts.get(kind)
    if (actual !== expected) {
      fail('category-count-mismatch', { kind, expected, actual })
    }
  }

  if (neighbors.length !== EXPECTED_NEIGHBORS) {
    fail('neighbors-total-mismatch', {
      expected: EXPECTED_NEIGHBORS,
      actual: neighbors.length,
    })
  }

  for (const neighbor of neighbors) {
    if (!neighbor.name) fail('neighbor-missing-name', { id: neighbor.id })
    if (!Array.isArray(neighbor.likes)) fail('neighbor-invalid-likes', { id: neighbor.id })
  }

  return { counts, subCounts }
}

const buildCategories = ({
  counts,
  subCounts,
  neighborCount,
  categoryOrder = CATEGORY_ORDER,
}) => {
  const subcategoriesFor = (categoryId) => {
    const subcategories = []
    for (const [key, count] of subCounts) {
      const [category, subcategory] = key.split('\u0000')
      if (category !== categoryId || count === 0) continue
      subcategories.push({ id: subcategory, name: subcategory, count })
    }
    if (categoryId === PLANTING_CATEGORY) {
      const order = new Map(PLANTING_SUBCATEGORIES.map((id, index) => [id, index]))
      subcategories.sort(
        (left, right) =>
          (order.get(left.id) ?? PLANTING_SUBCATEGORIES.length) -
            (order.get(right.id) ?? PLANTING_SUBCATEGORIES.length) ||
          compareText(left.name, right.name),
      )
    } else {
      subcategories.sort((left, right) => compareText(left.name, right.name))
    }
    return subcategories
  }

  const categories = categoryOrder.map((id) => ({
    id,
    name: id,
    count: counts.get(id),
    subcategories: subcategoriesFor(id),
  }))

  categories.push({
    id: NEIGHBOR_CATEGORY,
    name: NEIGHBOR_CATEGORY,
    count: neighborCount,
    subcategories: [],
  })

  return categories
}

const main = async () => {
  const { source: sourceDir, bwikiSource, inventorySource, gameSource } = parseArgs(process.argv.slice(2))
  log(`build.start source=${sourceDir} bwiki=${bwikiSource} inventory=${inventorySource} game=${gameSource}`)

  const catalogPath = path.join(sourceDir, 'catalog.json')
  const neighborsPath = path.join(sourceDir, 'neighbors.json')
  const gamePaths = ['gardening.json', 'materials.json', 'meta.json', 'codex.json'].map((name) =>
    path.join(gameSource, name),
  )
  const missing = [catalogPath, neighborsPath, bwikiSource, inventorySource, ...gamePaths].filter(
    (filePath) => !existsSync(filePath),
  )
  if (missing.length > 0) {
    fail('source-not-found', { path: missing.join('|') })
  }

  const [rawCatalog, rawNeighborsFile, rawBwiki, rawInventory, gardening, materials, meta, codex] = await Promise.all([
    readJson(catalogPath, 'catalog.json'),
    readJson(neighborsPath, 'neighbors.json'),
    readJson(bwikiSource, 'items.json'),
    readJson(inventorySource, 'category-inventory.json'),
    readJson(gamePaths[0], 'gardening.json'),
    readJson(gamePaths[1], 'materials.json'),
    readJson(gamePaths[2], 'meta.json'),
    readJson(gamePaths[3], 'codex.json'),
  ])
  const gameSourcePath = path.join(gameSource, 'source.json')
  const gameSnapshot = existsSync(gameSourcePath)
    ? await readJson(gameSourcePath, 'source.json')
    : null

  if (!rawCatalog || typeof rawCatalog !== 'object' || !Array.isArray(rawCatalog.items)) {
    fail('source-shape-invalid', { file: 'catalog.json' })
  }
  const rawItems = rawCatalog.items
  const rawNeighbors = Array.isArray(rawNeighborsFile)
    ? rawNeighborsFile
    : rawNeighborsFile?.items
  if (!Array.isArray(rawNeighbors)) {
    fail('source-shape-invalid', { file: 'neighbors.json' })
  }

  const { items, dropped } = normalizeItems(rawItems)
  for (const entry of dropped) {
    log(`build.dropped id=${token(entry.id)} reason=${entry.reason}`)
  }
  if (dropped.length > 0) {
    fail('items-dropped', { count: dropped.length })
  }

  sortItems(items, BASE_CATEGORY_ORDER)
  const neighbors = normalizeNeighbors(rawNeighbors)
  const baseValidation = validate({
    rawCatalog,
    rawNeighbors,
    items,
    neighbors,
    expectedItems: BASE_EXPECTED_ITEMS,
    expectedCounts: BASE_EXPECTED_COUNTS,
    categoryOrder: BASE_CATEGORY_ORDER,
    checkDeclared: true,
  })

  const baseCategories = buildCategories({
    counts: baseValidation.counts,
    subCounts: baseValidation.subCounts,
    neighborCount: neighbors.length,
    categoryOrder: BASE_CATEGORY_ORDER,
  })

  const bwikiSnapshot = normalizeBwikiSnapshot(rawBwiki)
  let inventory
  try {
    inventory = normalizeInventorySnapshot(rawInventory)
  } catch (error) {
    fail('source-shape-invalid', { file: 'category-inventory.json', detail: error?.message ?? error })
  }
  const resolvedGame = createCodexGameSource({ gardening, materials, meta, codex })
  const merged = mergeCodexItems({
    baseItems: items,
    baseCategories,
    bwikiPages: [...bwikiSnapshot.pages, ...bwikiSnapshot.failedPages],
    gameSource: resolvedGame,
    source: {
      label: bwikiSnapshot.source || 'BWIKI 星布谷地图鉴',
      fetchedAt: bwikiSnapshot.fetchedAt,
    },
  })

  const finalItems = sortItems(merged.items)
  const finalValidation = validate({
    rawCatalog,
    rawNeighbors,
    items: finalItems,
    neighbors,
    expectedItems: EXPECTED_ITEMS,
    expectedCounts: EXPECTED_COUNTS,
    categoryOrder: CATEGORY_ORDER,
    checkDeclared: false,
  })
  const categories = buildCategories({
    counts: finalValidation.counts,
    subCounts: finalValidation.subCounts,
    neighborCount: neighbors.length,
    categoryOrder: CATEGORY_ORDER,
  })
  for (const category of categories) {
    log(`build.category kind=${token(category.id)} items=${category.count}`)
  }

  const snapshotTimes = [rawCatalog.fetchedAt, bwikiSnapshot.fetchedAt, inventory.fetchedAt]
    .map((value) => (value ? new Date(value) : null))
    .filter((date) => date && !Number.isNaN(date.getTime()))
  if (snapshotTimes.length === 0) fail('source-missing-timestamp', {})
  const generatedAt = new Date(
    Math.max(...snapshotTimes.map((date) => date.getTime())),
  ).toISOString()

  const dataSources = [
    {
      id: 'planet_wiki',
      label: asString(rawCatalog.source) || 'planet_wiki 1.0 公测图鉴（图鉴首页口径）',
      fetchedAt: rawCatalog.fetchedAt ?? null,
    },
    {
      id: 'bwiki',
      label: bwikiSnapshot.source || 'BWIKI 星布谷地图鉴',
      fetchedAt: bwikiSnapshot.fetchedAt ?? null,
      scope: PLANTING_CATEGORY,
    },
    {
      id: 'bwiki-inventory',
      label: inventory.source,
      fetchedAt: inventory.fetchedAt,
      scope: '全分类缺口盘点',
    },
    {
      id: 'game',
      label: resolvedGame.sourceLabel,
      fetchedAt: asString(gameSnapshot?.fetchedAt) || meta?.dataVersion?.generatedAt || null,
      scope: '物品 ID 与非价格空字段补缺',
    },
  ]

  const output = {
    version: 1,
    generatedAt,
    source: asString(rawCatalog.source) || 'planet_wiki 1.0 公测图鉴（图鉴首页口径）',
    dataSources,
    categories,
    items: finalItems,
    neighbors,
  }

  log(
    `build.merged new=${merged.gaps.batch.importedNew} updated=${merged.gaps.batch.updatedExisting} ` +
      `missing=${merged.gaps.missingItems.length} ambiguous=${merged.gaps.ambiguousItems.length} ` +
      `conflicts=${merged.gaps.idConflicts.length} failed=${merged.gaps.failedPages.length}`,
  )
  log(`build.validated items=${finalItems.length} neighbors=${neighbors.length}`)

  const json = `${JSON.stringify(output)}\n`
  const outputPath = path.join(REPO_ROOT, OUTPUT_REL)
  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, json, 'utf8')

  const inventoryGaps = buildInventoryGaps({
    inventory,
    items: finalItems,
    neighbors,
  })
  log(
    `build.inventory groups=${inventoryGaps.groups.length} total=${inventoryGaps.totals.total} ` +
      `found=${inventoryGaps.totals.found} missing=${inventoryGaps.totals.missing}`,
  )

  const gapsOutput = {
    ...merged.gaps,
    schema: 1,
    generatedAt,
    snapshotFetchedAt: bwikiSnapshot.fetchedAt ?? null,
    finalItems: finalItems.length,
    inventoryGaps,
  }
  const gapsPath = path.join(REPO_ROOT, GAPS_OUTPUT_REL)
  await mkdir(path.dirname(gapsPath), { recursive: true })
  await writeFile(gapsPath, `${JSON.stringify(gapsOutput)}\n`, 'utf8')

  log(`build.written bytes=${Buffer.byteLength(json, 'utf8')} path=${OUTPUT_REL}`)
  log(`build.gaps path=${GAPS_OUTPUT_REL}`)
}

try {
  await main()
} catch (error) {
  const reason = error instanceof BuildError ? error.reason : 'unexpected-error'
  const fields = error instanceof BuildError ? error.fields : { detail: error?.message ?? error }
  console.log(`[catalog] build.failed reason=${reason} ${logFields(fields)}`.trim())
  console.error(`[catalog] build failed: ${reason} ${logFields(fields)}`.trim())
  process.exitCode = 1
}
