/**
 * Matching between the archive's 万象收藏 counters and the catalog's categories.
 *
 * The archive only reports per-category counters (`{ name, cur, total }`), while
 * the catalog has its own ten category ids. Names on the two surfaces are close
 * but not guaranteed to agree, so resolution is deliberately narrow: an exact
 * catalog name first, then an explicit alias. Anything else is reported as
 * unmatched and never invents a counter, because a wrong badge is worse than no
 * badge.
 *
 * Pure ESM with no dependencies and no host APIs: the client bundle imports it.
 */

/** @typedef {{ name?: unknown, cur?: unknown, total?: unknown }} CodexCategory */
/** @typedef {{ id?: unknown, name?: unknown }} CatalogCategory */
/** @typedef {{ cur: number, total: number }} CategoryProgress */

/**
 * Catalog category id → names the archive may use for that category.
 *
 * @type {Record<string, string[]>}
 */
export const CATEGORY_ALIASES = Object.freeze({
  生物: Object.freeze(['动物', '鱼类', '昆虫', '生物']),
  植物: Object.freeze(['作物', '花卉', '植物']),
  菜肴: Object.freeze(['菜品', '食谱', '料理', '菜肴']),
  服饰: Object.freeze(['服装', '装扮', '服饰']),
  妆容: Object.freeze(['妆容']),
  露卡果实: Object.freeze(['果实', '露卡果实']),
  家具: Object.freeze(['家具']),
  发型: Object.freeze(['发型']),
  杂物: Object.freeze(['材料', '杂物']),
})

/**
 * Alias → catalog category id. Built once from the static table above.
 *
 * @type {Map<string, string>}
 */
const CATEGORY_ID_BY_ALIAS = new Map()
for (const [categoryId, aliases] of Object.entries(CATEGORY_ALIASES)) {
  for (const alias of aliases) {
    const name = normalizeName(alias)
    if (name !== '' && !CATEGORY_ID_BY_ALIAS.has(name)) CATEGORY_ID_BY_ALIAS.set(name, categoryId)
  }
}

/** @param {unknown} value */
function normalizeName(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/** Non-finite or non-numeric counters become 0 rather than poisoning the sum. */
function toFiniteNumber(value) {
  return Number.isFinite(value) ? /** @type {number} */ (value) : 0
}

/**
 * Resolve the archive's per-category counters onto catalog category ids.
 *
 * Matching order per codex entry: exact catalog name → alias → unmatched. The
 * same catalog category matched by several codex entries is summed. Inputs are
 * never mutated, and malformed input is skipped instead of throwing.
 *
 * @param {ReadonlyArray<CodexCategory>|null|undefined} codexCategories
 * @param {ReadonlyArray<CatalogCategory>|null|undefined} catalogCategories
 * @returns {{ byCategoryId: Record<string, CategoryProgress>, unmatched: string[] }}
 */
export function matchCodexProgress(codexCategories, catalogCategories) {
  /** @type {Map<string, string>} */
  const categoryIdByName = new Map()
  if (Array.isArray(catalogCategories)) {
    for (const category of catalogCategories) {
      if (category === null || typeof category !== 'object') continue
      const categoryId = typeof category.id === 'string' ? category.id.trim() : ''
      const name = normalizeName(category.name)
      if (categoryId === '' || name === '' || categoryIdByName.has(name)) continue
      categoryIdByName.set(name, categoryId)
    }
  }

  /** @type {Map<string, CategoryProgress>} */
  const totals = new Map()
  /** @type {string[]} */
  const unmatched = []

  if (Array.isArray(codexCategories)) {
    for (const category of codexCategories) {
      if (category === null || typeof category !== 'object') continue
      const name = normalizeName(category.name)
      if (name === '') continue

      const categoryId = categoryIdByName.get(name) ?? CATEGORY_ID_BY_ALIAS.get(name)
      if (categoryId === undefined) {
        unmatched.push(String(category.name).trim())
        continue
      }

      const previous = totals.get(categoryId)
      totals.set(categoryId, {
        cur: (previous?.cur ?? 0) + toFiniteNumber(category.cur),
        total: (previous?.total ?? 0) + toFiniteNumber(category.total),
      })
    }
  }

  return { byCategoryId: Object.fromEntries(totals), unmatched }
}
