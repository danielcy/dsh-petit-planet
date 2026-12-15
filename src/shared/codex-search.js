/**
 * Pure search over the 图鉴 snapshot.
 *
 * Kept framework-free so the host tool and the tests share one implementation:
 * the tool only adapts a catalog into model-facing text, all ranking lives here.
 */

/** Fields that can match a query, with the weight each hit contributes. */
const FIELDS = [
  ['name', 60],
  ['aliases', 45],
  ['subcategory', 30],
  ['category', 24],
  ['description', 18],
  ['facts', 14],
  ['recipe', 14],
]

/** @param {unknown} value */
function textOf(value) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textOf).join(' ')
  if (value && typeof value === 'object') return Object.values(value).map(textOf).join(' ')
  return ''
}

/**
 * Normalize for matching: lowercase, and drop whitespace so "露 卡树" still
 * finds "露卡树".
 * @param {string} value
 */
export function normalize(value) {
  return value.toLowerCase().replace(/\s+/g, '')
}

/**
 * Split a user query into terms; any term must match (AND), matching the way
 * people naturally narrow a search.
 * @param {string} query
 */
export function terms(query) {
  return String(query ?? '')
    .trim()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean)
}

/**
 * @param {string} haystack normalized field text
 * @param {string} term normalized term
 * @param {number} weight
 */
function scoreTerm(haystack, term, weight) {
  if (!term) return 0
  const at = haystack.indexOf(term)
  if (at < 0) return 0
  // Prefix hits are stronger than hits buried inside a sentence.
  return weight + (at === 0 ? weight * 0.5 : 0)
}

/**
 * @param {any} entry
 * @param {string[]} queryTerms
 */
function scoreEntry(entry, queryTerms) {
  if (queryTerms.length === 0) return 1
  const normalized = Object.fromEntries(FIELDS.map(([field]) => [field, normalize(textOf(entry[field]))]))
  let total = 0
  for (const term of queryTerms) {
    let best = 0
    for (const [field, weight] of FIELDS) {
      best = Math.max(best, scoreTerm(normalized[field], term, weight))
    }
    // Neighbor-only fields still count, at a lower weight.
    for (const field of ['job', 'origin', 'birthday', 'introTitle', 'introText', 'likes', 'giftGuide']) {
      best = Math.max(best, scoreTerm(normalize(textOf(entry[field])), term, 16))
    }
    if (best === 0) return 0
    total += best
  }
  return total
}

/**
 * @param {any} catalog
 * @returns {any[]}
 */
export function allEntries(catalog) {
  const items = Array.isArray(catalog?.items) ? catalog.items : []
  const neighbors = Array.isArray(catalog?.neighbors) ? catalog.neighbors : []
  return [
    ...items.map((item) => ({ ...item, kind: 'item' })),
    ...neighbors.map((neighbor) => ({ ...neighbor, kind: 'neighbor', category: '友邻' })),
  ]
}

/**
 * @param {any} catalog
 * @param {object} [options]
 * @param {string} [options.query]
 * @param {string} [options.category] category id or name
 * @param {string} [options.subcategory]
 * @param {number} [options.limit]
 * @param {number} [options.offset]
 * @returns {{total: number, offset: number, limit: number, items: any[]}}
 */
export function searchCatalog(catalog, { query = '', category = '', subcategory = '', limit = 8, offset = 0 } = {}) {
  const queryTerms = terms(query)
  const categoryTerm = normalize(String(category ?? ''))
  const subcategoryTerm = normalize(String(subcategory ?? ''))

  const scored = []
  for (const entry of allEntries(catalog)) {
    if (categoryTerm) {
      const hay = `${normalize(textOf(entry.category))} ${normalize(textOf(entry.categoryId))}`
      if (!hay.includes(categoryTerm)) continue
    }
    if (subcategoryTerm) {
      if (!normalize(textOf(entry.subcategory)).includes(subcategoryTerm)) continue
    }
    const score = scoreEntry(entry, queryTerms)
    if (score > 0) scored.push({ entry, score })
  }

  scored.sort((left, right) => right.score - left.score
    || String(left.entry.name ?? '').localeCompare(String(right.entry.name ?? ''), 'zh-Hans-CN'))

  const safeLimit = Math.min(Math.max(Number(limit) || 8, 1), 50)
  const safeOffset = Math.max(Number(offset) || 0, 0)
  return {
    total: scored.length,
    offset: safeOffset,
    limit: safeLimit,
    items: scored.slice(safeOffset, safeOffset + safeLimit).map((hit) => hit.entry),
  }
}

/**
 * Resolve one entry by exact name/id/旧名别名 first, then by unique substring.
 * @param {any} catalog
 * @param {string} name
 * @returns {{entry: any | null, ambiguous: any[]}}
 */
export function resolveEntry(catalog, name) {
  const needle = normalize(String(name ?? ''))
  if (!needle) return { entry: null, ambiguous: [] }
  const entries = allEntries(catalog)
  const aliasesOf = (entry) => (Array.isArray(entry.aliases) ? entry.aliases.map((alias) => normalize(textOf(alias))) : [])
  const exact = entries.filter((entry) =>
    normalize(textOf(entry.name)) === needle
    || normalize(textOf(entry.id)) === needle
    || aliasesOf(entry).includes(needle),
  )
  if (exact.length === 1) return { entry: exact[0], ambiguous: [] }
  if (exact.length > 1) return { entry: null, ambiguous: exact }
  const partial = entries.filter((entry) =>
    normalize(textOf(entry.name)).includes(needle)
    || aliasesOf(entry).some((alias) => alias.includes(needle)),
  )
  if (partial.length === 1) return { entry: partial[0], ambiguous: [] }
  return { entry: null, ambiguous: partial.slice(0, 10) }
}

/**
 * Category list with item counts and subcategories, for the catalog tool.
 * @param {any} catalog
 */
export function categorySummary(catalog) {
  const categories = Array.isArray(catalog?.categories) ? catalog.categories : []
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    count: category.count,
    subcategories: Array.isArray(category.subcategories) ? category.subcategories : [],
  }))
}
