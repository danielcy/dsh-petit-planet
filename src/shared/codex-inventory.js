import { normalizeTitle, splitBwikiTitle } from './codex-bwiki.js'

export const INVENTORY_SOURCE_LABEL =
  'BWIKI 星布谷地图鉴分类筛选页成员清单（缺口盘点）'

export class CodexInventoryError extends Error {
  constructor(message) {
    super(message)
    this.name = 'CodexInventoryError'
  }
}

const requireObject = (value, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new CodexInventoryError(`${label} 不是对象`)
  }
  return value
}

/**
 * Normalize the membership snapshot used to measure coverage across all
 * BWIKI categories. The ordering and duplicate-free membership come from the
 * rendered filter pages, never from the pages' own summary counters.
 */
export function normalizeInventorySnapshot(value) {
  const snapshot = requireObject(value, 'inventory snapshot')
  if (snapshot.schema !== 1) {
    throw new CodexInventoryError('inventory snapshot schema 必须为 1')
  }
  if (!Array.isArray(snapshot.groups)) {
    throw new CodexInventoryError('inventory snapshot 缺少 groups')
  }

  const groups = snapshot.groups.map((group, index) => {
    const entry = requireObject(group, `groups[${index}]`)
    if (typeof entry.name !== 'string' || entry.name.trim() === '') {
      throw new CodexInventoryError(`groups[${index}].name 为空`)
    }
    if (!Array.isArray(entry.titles)) {
      throw new CodexInventoryError(`groups[${index}].titles 不是数组`)
    }
    const seen = new Set()
    const titles = []
    for (const title of entry.titles) {
      if (typeof title !== 'string') continue
      const normalized = normalizeTitle(title)
      if (!normalized || seen.has(normalized)) continue
      seen.add(normalized)
      titles.push(title.trim())
    }
    return {
      name: entry.name.trim(),
      pageTitle: typeof entry.pageTitle === 'string' ? entry.pageTitle : null,
      url: typeof entry.url === 'string' ? entry.url : null,
      titles,
    }
  })

  return {
    schema: 1,
    source: typeof snapshot.source === 'string' ? snapshot.source : INVENTORY_SOURCE_LABEL,
    sourceUrl: typeof snapshot.sourceUrl === 'string' ? snapshot.sourceUrl : null,
    fetchedAt: typeof snapshot.fetchedAt === 'string' ? snapshot.fetchedAt : null,
    groups,
  }
}

/**
 * Compare the BWIKI membership lists with the effective catalog. Titles are
 * matched by the same normalized name/alias rule the rest of the codex uses,
 * so aliases and local-only entries do not show up as false gaps.
 */
export function buildInventoryGaps({ inventory, items = [], neighbors = [] }) {
  const snapshot = normalizeInventorySnapshot(inventory)
  const known = new Set()
  const remember = (name) => {
    const normalized = normalizeTitle(name)
    if (normalized) known.add(normalized)
  }
  for (const item of items) {
    remember(item?.name)
    if (Array.isArray(item?.aliases)) {
      for (const alias of item.aliases) remember(alias)
    }
  }
  for (const neighbor of neighbors) remember(neighbor?.name)

  const groups = snapshot.groups.map((group) => {
    const missing = []
    let found = 0
    for (const title of group.titles) {
      const split = splitBwikiTitle(title)
      const matches = known.has(normalizeTitle(title)) || known.has(split.name)
      if (matches) found += 1
      else missing.push(title)
    }
    return {
      name: group.name,
      pageTitle: group.pageTitle,
      url: group.url,
      total: group.titles.length,
      found,
      missingCount: missing.length,
      missing,
    }
  })

  return {
    schema: 1,
    source: snapshot.source,
    sourceUrl: snapshot.sourceUrl,
    fetchedAt: snapshot.fetchedAt,
    groups,
    totals: {
      total: groups.reduce((sum, group) => sum + group.total, 0),
      found: groups.reduce((sum, group) => sum + group.found, 0),
      missing: groups.reduce((sum, group) => sum + group.missingCount, 0),
    },
  }
}
