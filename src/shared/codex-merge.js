/**
 * Pure 图鉴 merge logic shared by the build script and the local refresh
 * engine. No file, network, or clock access lives here.
 */

import { bwikiPageToRecord, normalizeTitle } from './codex-bwiki.js'

export const PLANTING_CATEGORY = '种植材料'
export const PLANTING_SUBCATEGORIES = ['种子', '植株', '肥料']
export const NEIGHBOR_CATEGORY = '友邻'

export const DEFAULT_CATEGORY_ORDER = [
  '家具',
  '服饰',
  '妆容',
  '发型',
  '生物',
  '植物',
  '菜肴',
  '露卡果实',
  '杂物',
  PLANTING_CATEGORY,
]

const zhCollator = new Intl.Collator('zh-Hans-CN')

const nonEmpty = (value) => typeof value === 'string' && value.trim() !== ''

function addAlias(item, name) {
  const target = normalizeTitle(name)
  if (!target || target === normalizeTitle(item.name)) return
  if (target === normalizeTitle(item.aliases?.find?.((alias) => normalizeTitle(alias) === target) ?? '')) {
    if ((item.aliases ?? []).some((alias) => normalizeTitle(alias) === target)) return
  }
  if (!(item.aliases ?? []).some((alias) => normalizeTitle(alias) === target)) {
    item.aliases = [...(item.aliases ?? []), name]
  }
}

/**
 * Merge facts in stable order: local original order first, BWIKI overwrites in
 * place, new BWIKI labels follow source order, and game fallback labels fill
 * only labels that are still missing.
 */
export function mergeCodexFacts(baseFacts, bwikiFacts = [], fallbackFacts = []) {
  const merged = []
  const index = new Map()
  const push = (fact) => {
    const label = String(fact?.label ?? '').trim()
    if (!label) return
    const value = String(fact?.value ?? '')
    index.set(label, merged.length)
    merged.push({ label, value })
  }
  for (const fact of Array.isArray(baseFacts) ? baseFacts : []) push(fact)

  const overwritten = []
  for (const fact of Array.isArray(bwikiFacts) ? bwikiFacts : []) {
    const label = String(fact?.label ?? '').trim()
    if (!label) continue
    const value = String(fact?.value ?? '')
    if (!nonEmpty(value)) continue
    if (!index.has(label)) {
      index.set(label, merged.length)
      merged.push({ label, value })
      continue
    }
    const at = index.get(label)
    if (nonEmpty(merged[at].value) && merged[at].value !== value) overwritten.push(label)
    merged[at] = { label, value }
  }

  for (const fact of Array.isArray(fallbackFacts) ? fallbackFacts : []) {
    const label = String(fact?.label ?? '').trim()
    const value = String(fact?.value ?? '')
    if (!label || !nonEmpty(value) || index.has(label)) continue
    index.set(label, merged.length)
    merged.push({ label, value })
  }
  return { facts: merged, overwritten }
}

function applyPriceField(item, field, next, overwritten) {
  if (!next) return
  const before = item[field]
  if (before && (before.amount !== next.amount || before.currency !== next.currency)) overwritten.push(field)
  item[field] = next
}

/**
 * Apply a BWiki update patch to one item. The patch only contains values that
 * came from BWiki (plus optional game fallback facts); nothing is deleted.
 */
export function applyBwikiPatchToItem(base, patch, fallbackFacts = []) {
  const item = {
    ...base,
    ...(Array.isArray(base.aliases) ? { aliases: [...base.aliases] } : {}),
    facts: Array.isArray(base.facts) ? base.facts.map((fact) => ({ ...fact })) : [],
  }
  const overwritten = []
  if (nonEmpty(patch?.name) && normalizeTitle(patch.name) !== normalizeTitle(item.name)) {
    overwritten.push('name')
    const oldName = item.name
    item.name = patch.name
    addAlias(item, oldName)
    if (Array.isArray(item.aliases)) {
      item.aliases = item.aliases.filter((alias) => normalizeTitle(alias) !== normalizeTitle(patch.name))
    }
  }
  if (nonEmpty(patch?.description) && item.description !== patch.description) {
    if (nonEmpty(item.description)) overwritten.push('description')
    item.description = patch.description
  }
  if (nonEmpty(patch?.icon) && item.icon !== patch.icon) {
    if (nonEmpty(item.icon)) overwritten.push('icon')
    item.icon = patch.icon
  }
  applyPriceField(item, 'purchasePrice', patch?.purchasePrice ?? null, overwritten)
  applyPriceField(item, 'sellPrice', patch?.sellPrice ?? null, overwritten)
  const { facts, overwritten: factOverwrites } = mergeCodexFacts(item.facts, patch?.facts ?? [], fallbackFacts)
  item.facts = facts
  overwritten.push(...factOverwrites)
  return { item, overwritten }
}

function fallbackFactsFor(gameSource, id) {
  const gameId = String(id ?? '').replace(/^xinggu:/, '')
  return gameSource?.fallbackFacts?.(gameId) ?? []
}

function makeNewItem(record, id, gameSource) {
  const fallbackFacts = fallbackFactsFor(gameSource, id)
  const { facts } = mergeCodexFacts([], record.facts, fallbackFacts)
  const item = {
    id,
    name: record.name ?? record.title,
    category: record.category,
    subcategory: record.subcategory,
    quality: '',
    qualityLevel: null,
    icon: record.icon ?? '',
    description: record.description ?? '',
    facts,
  }
  if (record.purchasePrice) item.purchasePrice = record.purchasePrice
  if (record.sellPrice) item.sellPrice = record.sellPrice
  return item
}

function enrichmentFacts(record, id, gameSource) {
  return fallbackFactsFor(gameSource, id)
}

function cleanOverlayPatch(record, id, gameSource) {
  const patch = { name: record.name ?? record.title }
  if (nonEmpty(record.description)) patch.description = record.description
  if (nonEmpty(record.icon)) patch.icon = record.icon
  if (record.purchasePrice) patch.purchasePrice = record.purchasePrice
  if (record.sellPrice) patch.sellPrice = record.sellPrice
  patch.facts = Array.isArray(record.facts) ? record.facts : []
  const fallback = enrichmentFacts(record, id, gameSource)
  return { bwiki: patch, gameFallback: fallback.length > 0 ? { facts: fallback } : undefined }
}

/**
 * @param {{ baseItems: any[], baseCategories?: any[], bwikiPages: any[], gameSource?: any, source?: { label?: string, fetchedAt?: string | null } }} options
 */
export function mergeCodexItems({
  baseItems = [],
  baseCategories = [],
  bwikiPages = [],
  gameSource = null,
  source = {},
}) {
  const items = baseItems.map((item) => ({
    ...item,
    ...(Array.isArray(item.aliases) ? { aliases: [...item.aliases] } : {}),
    facts: Array.isArray(item.facts) ? item.facts.map((fact) => ({ ...fact })) : [],
  }))
  const itemById = new Map(items.map((item) => [item.id, item]))
  const byName = new Map()
  const byAlias = new Map()
  for (const item of items) {
    const key = normalizeTitle(item.name)
    if (key && !byName.has(key)) byName.set(key, item)
    for (const alias of item.aliases ?? []) {
      const aliasKey = normalizeTitle(alias)
      if (aliasKey && !byAlias.has(aliasKey)) byAlias.set(aliasKey, item)
    }
  }
  const findExisting = (title) => {
    const key = normalizeTitle(title)
    return byName.get(key) ?? byAlias.get(key) ?? null
  }

  /** @type {Map<string, any>} */
  const parsedByTitle = new Map()
  for (const page of Array.isArray(bwikiPages) ? bwikiPages : []) {
    const titleKey = normalizeTitle(page?.title)
    if (!titleKey || parsedByTitle.has(titleKey)) continue
    const record = page?.ok !== undefined ? page : bwikiPageToRecord(page.title, page, { listRow: page.listRow ?? page })
    parsedByTitle.set(titleKey, record)
  }
  const parsed = [...parsedByTitle.values()]

  const gaps = {
    generatedAt: source?.fetchedAt ?? null,
    source: source?.label ?? '',
    batch: {
      name: '全分类图鉴',
      totalRows: parsed.length,
      importedNew: 0,
      updatedExisting: 0,
      existingUpdates: {},
    },
    missingItems: [],
    ambiguousItems: [],
    idConflicts: [],
    unclassified: [],
    priceMissing: [],
    priceUnparsed: [],
    failedPages: [],
    qualityMissing: [],
    missingFields: [],
    overwrittenFields: [],
    categories: [],
    totals: {},
  }
  const records = []
  const overwritten = new Map()
  const overwrittenText = new Map()
  const addOverwritten = (label, title) => {
    if (!label) return
    if (!overwritten.has(label)) overwritten.set(label, new Set())
    overwritten.get(label).add(title)
  }
  const priceGapsFor = (record, category, title) => {
    for (const [field, rawKey, parsedKey] of [
      ['purchasePrice', '购买价', 'purchasePrice'],
      ['sellPrice', '售价', 'sellPrice'],
    ]) {
      const raw = record.rawValues?.[rawKey] ?? ''
      if (raw === '') {
        gaps.priceMissing.push({ field, title, category: category ?? null })
      } else if (!record[parsedKey]) {
        gaps.priceUnparsed.push({ field, title, category: category ?? null, raw })
      }
    }
  }
  const candidateGroups = new Map()
  const prepared = []

  for (const record of parsed) {
    if (!record.ok) {
      gaps.failedPages.push({
        title: record.title,
        category: record.category ?? null,
        reason: record.reason ?? 'parse-failed',
      })
      continue
    }
    priceGapsFor(record, record.category, record.title)
    const recordName = record.name ?? record.title
    const existing = findExisting(recordName)
    if (existing) {
      prepared.push({ record, existing, gameId: null, id: existing.id, target: 'existing' })
      continue
    }
    const resolution = gameSource?.resolve
      ? gameSource.resolve(recordName, { category: record.category })
      : { status: 'not-found', ids: [], candidates: [] }
    if (resolution.status === 'not-found') {
      gaps.missingItems.push({ title: record.title, category: record.category ?? null, group: record.listGroup ?? '' })
      continue
    }
    if (resolution.status === 'ambiguous') {
      gaps.ambiguousItems.push({
        title: record.title,
        category: record.category ?? null,
        group: record.listGroup ?? '',
        ids: resolution.ids,
        candidates: resolution.candidates?.map((candidate) => candidate.id) ?? resolution.ids,
      })
      continue
    }
    const id = `xinggu:${resolution.id}`
    const bucket = candidateGroups.get(id) ?? []
    bucket.push(record.title)
    candidateGroups.set(id, bucket)
    prepared.push({ record, existing: null, gameId: resolution.id, id, target: 'candidate' })
  }

  const conflicts = new Set()
  for (const [id, titles] of candidateGroups) {
    if (titles.length > 1) {
      for (const title of titles) {
        conflicts.add(`${title}\u0000${id}`)
        gaps.idConflicts.push({
          title,
          id,
          ids: [id],
          category: parsed.find((record) => normalizeTitle(record.title) === normalizeTitle(title))?.category ?? null,
          reason: 'multiple-titles-same-id',
          titles,
        })
      }
    }
  }

  const factsPresence = new Map()
  const activeRecords = []
  for (const entry of prepared) {
    const { record } = entry
    if (conflicts.has(`${record.title}\u0000${entry.id}`)) continue
    activeRecords.push(record)
    const labels = new Set((record.facts ?? []).map((fact) => fact.label))
    for (const [label] of factsPresence) {
      if (!labels.has(label)) {
        const entryMissing = factsPresence.get(label)
        entryMissing.titles.push(record.title)
      }
    }
    for (const label of labels) {
      if (!factsPresence.has(label)) factsPresence.set(label, { total: 0, titles: [] })
      factsPresence.get(label).total += 1
    }
  }
  for (const [label, info] of factsPresence) {
    if (info.titles.length > 0) {
      gaps.missingFields.push({ field: label, missing: info.titles.length, total: info.total + info.titles.length, titles: info.titles })
    }
  }
  // Missing labels can only be known after the union above; recompute once more
  // so counts include labels introduced late in the page order.
  gaps.missingFields = []
  for (const [label, info] of factsPresence) {
    const total = activeRecords.length
    const present = activeRecords.filter((record) => (record.facts ?? []).some((fact) => fact.label === label)).length
    if (present < total) {
      gaps.missingFields.push({
        field: label,
        missing: total - present,
        total,
        titles: activeRecords
          .filter((record) => !(record.facts ?? []).some((fact) => fact.label === label))
          .map((record) => record.title),
      })
    }
  }

  for (const entry of prepared) {
    const { record, id } = entry
    if (conflicts.has(`${record.title}\u0000${id}`)) continue
    if (entry.target === 'existing') {
      const existing = entry.existing
      const { item, overwritten: overwrittenKeys } = applyBwikiPatchToItem(
        existing,
        cleanOverlayPatch(record, id, gameSource).bwiki,
        enrichmentFacts(record, id, gameSource),
      )
      itemById.set(id, item)
      const at = items.findIndex((candidate) => candidate.id === id)
      if (at >= 0) items[at] = item
      for (const key of overwrittenKeys) addOverwritten(key, record.title)
      gaps.batch.updatedExisting += 1
      gaps.batch.existingUpdates[item.category] = (gaps.batch.existingUpdates[item.category] ?? 0) + 1
      const patch = cleanOverlayPatch(record, id, gameSource)
      records.push({
        kind: 'update',
        id,
        title: record.title,
        provenance: provenanceOf(record, source),
        ...patch,
      })
      continue
    }
    if (entry.target !== 'candidate') continue
    if (itemById.has(id)) {
      // A single unmatched title resolving to an existing id is a rename, not
      // a conflict. Multiple titles were already rejected above.
      const existing = itemById.get(id)
      const { item, overwritten: overwrittenKeys } = applyBwikiPatchToItem(
        existing,
        cleanOverlayPatch(record, id, gameSource).bwiki,
        enrichmentFacts(record, id, gameSource),
      )
      itemById.set(id, item)
      const at = items.findIndex((candidate) => candidate.id === id)
      if (at >= 0) items[at] = item
      for (const key of overwrittenKeys) addOverwritten(key, record.title)
      gaps.batch.updatedExisting += 1
      gaps.batch.existingUpdates[item.category] = (gaps.batch.existingUpdates[item.category] ?? 0) + 1
      const patch = cleanOverlayPatch(record, id, gameSource)
      records.push({
        kind: 'update',
        id,
        title: record.title,
        provenance: provenanceOf(record, source),
        ...patch,
      })
      continue
    }
    if (!record.category) {
      gaps.unclassified.push({
        title: record.title,
        category: null,
        group: record.listGroup ?? '',
        kind: record.categoryKind ?? '',
      })
      continue
    }
    const item = makeNewItem(record, id, gameSource)
    items.push(item)
    itemById.set(id, item)
    gaps.batch.importedNew += 1
    gaps.qualityMissing.push({ title: record.title, category: item.category })
    const patch = cleanOverlayPatch(record, id, gameSource)
    records.push({
      kind: 'new',
      id,
      title: record.title,
      provenance: provenanceOf(record, source),
      ...patch,
      item,
    })
  }

  gaps.overwrittenFields = [...overwritten.entries()]
    .map(([field, titles]) => ({ field, count: titles.size, titles: [...titles] }))
    .sort((left, right) => left.field.localeCompare(right.field))
  gaps.batch.totalRows = parsed.length
  gaps.totals = {
    bwikiRows: parsed.length,
    importedNew: gaps.batch.importedNew,
    updatedExisting: gaps.batch.updatedExisting,
    missingItems: gaps.missingItems.length,
    ambiguousItems: gaps.ambiguousItems.length,
    idConflicts: gaps.idConflicts.length,
    unclassified: gaps.unclassified.length,
    priceMissing: gaps.priceMissing.length,
    priceUnparsed: gaps.priceUnparsed.length,
    qualityMissing: gaps.qualityMissing.length,
    failedPages: gaps.failedPages.length,
  }
  gaps.categories = summarizeGapCategories({
    items,
    baseCategories,
    gaps,
    records,
  })
  return { items, records, gaps, parsed }
}

function provenanceOf(record, source = {}) {
  return {
    source: BWIKI_SOURCE_LABEL_FOR_RECORDS,
    url: `https://wiki.biligame.com/xbgd/${encodeURIComponent(record.title)}`,
    fetchedAt: record.fetchedAt ?? source?.fetchedAt ?? null,
    pageid: record.pageid ?? null,
    revision: record.revision ?? null,
    revisionTimestamp: record.timestamp ?? null,
  }
}

const BWIKI_SOURCE_LABEL_FOR_RECORDS = 'BWIKI 星布谷地图鉴'

function summarizeGapCategories({ items, baseCategories, gaps, records = [] }) {
  const order =
    Array.isArray(baseCategories) && baseCategories.length > 0
      ? baseCategories.map((category) => category.id)
      : [...DEFAULT_CATEGORY_ORDER, NEIGHBOR_CATEGORY]
  if (!order.includes(PLANTING_CATEGORY)) order.splice(order.indexOf(NEIGHBOR_CATEGORY) >= 0 ? order.indexOf(NEIGHBOR_CATEGORY) : order.length, 0, PLANTING_CATEGORY)
  const counts = new Map()
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
  const summarize = (kind) => {
    const result = {}
    for (const gap of gaps[kind] ?? []) {
      const key = gap.category ?? 'unclassified'
      result[key] = (result[key] ?? 0) + 1
    }
    return result
  }
  const missing = summarize('missingItems')
  const ambiguous = summarize('ambiguousItems')
  const conflicts = summarize('idConflicts')
  const unclassified = summarize('unclassified')
  const failed = summarize('failedPages')
  const priceMissing = summarize('priceMissing')
  const priceUnparsed = summarize('priceUnparsed')
  const importedByCategory = new Map()
  const processedCategories = new Set()
  for (const record of records) {
    const category = record?.item?.category ?? items.find((item) => item.id === record?.id)?.category ?? null
    if (!category) continue
    processedCategories.add(category)
    if (record.kind === 'new') {
      importedByCategory.set(category, (importedByCategory.get(category) ?? 0) + 1)
    }
  }
  return order
    .filter((id) => id !== NEIGHBOR_CATEGORY)
    .map((id) => {
      const pending =
        (missing[id] ?? 0) + (ambiguous[id] ?? 0) + (conflicts[id] ?? 0) +
        (unclassified[id] ?? 0) + (failed[id] ?? 0)
      return {
        id,
        name: id,
        count: counts.get(id) ?? 0,
        status: processedCategories.has(id) && pending === 0 ? 'complete' : 'pending',
        importedNew: importedByCategory.get(id) ?? 0,
        updatedExisting: gaps.batch.existingUpdates?.[id] ?? 0,
        missingItems: missing[id] ?? 0,
        ambiguousItems: ambiguous[id] ?? 0,
        idConflicts: conflicts[id] ?? 0,
        unclassified: unclassified[id] ?? 0,
        priceMissing: priceMissing[id] ?? 0,
        priceUnparsed: priceUnparsed[id] ?? 0,
        failedPages: failed[id] ?? 0,
      }
    })
}

/**
 * Recompute effective categories (counts and subcategories) from items. The
 * category order and subcategory order already present in the base survive;
 * new categories are placed before 友邻. This is what makes the overlay's
 * `种植材料` entries appear in the client without copying a category tree.
 */
export function recomputeCodexCategories(baseCategories, items, neighborCount = 0) {
  const base = Array.isArray(baseCategories) ? baseCategories : []
  const order = base.map((category) => category.id)
  if (!order.includes(PLANTING_CATEGORY)) {
    const at = order.includes(NEIGHBOR_CATEGORY) ? order.indexOf(NEIGHBOR_CATEGORY) : order.length
    order.splice(at, 0, PLANTING_CATEGORY)
  }
  for (const id of DEFAULT_CATEGORY_ORDER) {
    if (!order.includes(id)) order.push(id)
  }
  const counts = new Map()
  const subs = new Map()
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1)
    const sub = String(item.subcategory ?? '')
    if (!sub) continue
    const key = `${item.category}\u0000${sub}`
    subs.set(key, (subs.get(key) ?? 0) + 1)
  }
  const categoryOrder = (id, baseOrder) => {
    if (id === PLANTING_CATEGORY) return PLANTING_SUBCATEGORIES
    return baseOrder
  }
  const result = []
  for (const id of order) {
    if (id === NEIGHBOR_CATEGORY) {
      const old = base.find((category) => category.id === id)
      result.push({ id, name: old?.name ?? id, count: neighborCount || old?.count || 0, subcategories: [] })
      continue
    }
    const old = base.find((category) => category.id === id)
    if (!counts.has(id) && !old) continue
    const oldOrder = (old?.subcategories ?? []).map((sub) => sub.id ?? sub.name)
    const preferred = categoryOrder(id, oldOrder)
    const present = new Set()
    for (const [key] of subs) {
      const [category, sub] = key.split('\u0000')
      if (category === id) present.add(sub)
    }
    const ordered = [
      ...preferred.filter((sub) => present.has(sub)),
      ...[...present].filter((sub) => !preferred.includes(sub)).sort((a, b) => zhCollator.compare(a, b)),
    ]
    result.push({
      id,
      name: old?.name ?? id,
      count: counts.get(id) ?? 0,
      subcategories: ordered.map((sub) => ({ id: sub, name: sub, count: subs.get(`${id}\u0000${sub}`) ?? 0 })),
    })
  }
  return result
}
