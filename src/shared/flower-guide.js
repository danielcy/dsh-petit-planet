/**
 * Queries and validation for the flower-breeding snapshot.
 *
 * Everything here is read-only over the in-memory snapshot: no file access, no
 * network, no runtime logging. Callers (host route, client bundle, DSH tool)
 * share the same lookups, and the table-driven rules keep the client bundle
 * free of Node APIs.
 *
 * Snapshot shape (`data/flowers.json`):
 *   {
 *     families: [{ id, name, colorCount, tiers: { base: [id], blue: [], purple: [], gold: [] } }],
 *     colors: [{ id, name, familyId, tier, quality, icon, origin?,
 *                recipe?: { parents: [id, id], self } }]
 *   }
 *
 * Pure ESM with no dependencies.
 */

/** @typedef {{ parents: [string, string], self?: boolean }} FlowerRecipe */
/** @typedef {{ id: string, name: string, familyId: string, tier: string, quality?: string, icon?: string, recipe?: FlowerRecipe }} FlowerColor */
/** @typedef {{ id: string, name: string, colorCount: number, tiers: Record<string, string[]> }} FlowerFamily */
/** @typedef {{ families?: FlowerFamily[], colors?: FlowerColor[] }} Flowers */
/** @typedef {{ byId: Map<string, FlowerColor>, byName: Map<string, FlowerColor> }} ColorIndex */
/** @typedef {{ color: FlowerColor, steps: { parents: [FlowerColor, FlowerColor], result: FlowerColor }[] }} FlowerChain */

export const TIERS = Object.freeze(['base', 'blue', 'purple', 'gold'])

export const TIER_LABELS = Object.freeze({
  base: '基础色',
  blue: '蓝色',
  purple: '紫色',
  gold: '金色',
})

/** The real snapshot always carries the fourteen species; fixtures may not. */
export const EXPECTED_FAMILY_COUNT = 14

const MAX_CHAIN_STEPS = 8

/** Tier order used for sorting; unknown tiers sort last instead of throwing. */
const TIER_RANK = new Map(TIERS.map((tier, index) => [tier, index]))

/**
 * Catalog quality name → tier. The catalog uses 白色 for the base tier; the
 * other three names match the tier label. Tier ids and labels are accepted too
 * so callers can pass either vocabulary.
 */
const TIER_BY_QUALITY = new Map([
  ['白色', 'base'],
  ['基础色', 'base'],
  ['base', 'base'],
  ['蓝色', 'blue'],
  ['blue', 'blue'],
  ['紫色', 'purple'],
  ['purple', 'purple'],
  ['金色', 'gold'],
  ['gold', 'gold'],
])

/**
 * Catalog quality name → tier, without the tier-id/label aliases. Validation
 * owns the data contract, so it must not let `quality: 'blue'` pass as `blue`
 * and bypass the tier/quality consistency check. Only the four names the
 * snapshot actually stores are accepted.
 */
const STRICT_TIER_BY_QUALITY = new Map([
  ['白色', 'base'],
  ['蓝色', 'blue'],
  ['紫色', 'purple'],
  ['金色', 'gold'],
])

/** @param {unknown} value */
function normalize(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** Human-readable label for an entry, falling back to an id or a placeholder. */
function labelOf(entry, fallback = '未命名') {
  const name = normalize(entry?.name)
  if (name !== '') return name
  const id = normalize(entry?.id)
  return id !== '' ? id : fallback
}

/**
 * Map a catalog quality name onto a tier.
 *
 * @param {unknown} quality
 * @returns {string | null}
 */
export function tierOf(quality) {
  const key = normalize(quality)
  if (key === '') return null
  return TIER_BY_QUALITY.get(key) ?? null
}

/**
 * Build the per-call lookup tables. No caching: every public query builds its
 * own index so a mutated snapshot can never leak into a later call.
 *
 * @param {Flowers | null | undefined} flowers
 */
function buildIndex(flowers) {
  const families = Array.isArray(flowers?.families) ? flowers.families : []
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : []
  /** @type {Map<string, FlowerColor>} */
  const byId = new Map()
  /** @type {Map<string, FlowerColor>} */
  const byName = new Map()
  /** @type {Map<string, FlowerRecipe>} */
  const recipeByResult = new Map()

  for (const color of colors) {
    if (!color || typeof color !== 'object') continue
    const id = normalize(color.id)
    if (id !== '' && !byId.has(id)) byId.set(id, color)
    const name = normalize(color.name)
    if (name !== '' && !byName.has(name)) byName.set(name, color)
  }
  for (const color of colors) {
    const recipe = color?.recipe
    if (!recipe || !Array.isArray(recipe.parents) || recipe.parents.length !== 2) continue
    const id = normalize(color.id)
    if (id !== '' && !recipeByResult.has(id)) recipeByResult.set(id, recipe)
  }

  return { families, colors, byId, byName, recipeByResult }
}

/**
 * Resolve an id or a Chinese name to a full color object.
 *
 * @param {ColorIndex} index
 * @param {unknown} colorIdOrName
 * @returns {FlowerColor | null}
 */
function resolveColor(index, colorIdOrName) {
  const key = normalize(colorIdOrName)
  if (key === '') return null
  return index.byId.get(key) ?? index.byName.get(key) ?? null
}

/**
 * Resolve both recipe parents, or null when a parent is missing.
 *
 * @param {ColorIndex} index
 * @param {FlowerRecipe | undefined} recipe
 * @returns {[FlowerColor, FlowerColor] | null}
 */
function resolveParents(index, recipe) {
  const parents = Array.isArray(recipe?.parents) ? recipe.parents : []
  if (parents.length !== 2) return null
  const first = resolveColor(index, parents[0])
  const second = resolveColor(index, parents[1])
  if (!first || !second) return null
  return [first, second]
}

/** Result-tier rank, then result name; id breaks ties for stable output. */
function compareRecipes(a, b) {
  const byTier = (TIER_RANK.get(a.color?.tier) ?? TIERS.length) - (TIER_RANK.get(b.color?.tier) ?? TIERS.length)
  if (byTier !== 0) return byTier
  const byName = String(a.color?.name ?? '').localeCompare(String(b.color?.name ?? ''), 'zh')
  if (byName !== 0) return byName
  return String(a.color?.id ?? '').localeCompare(String(b.color?.id ?? ''))
}

/**
 * Every recipe inside one species, lowest result tier first, then result name.
 *
 * @param {Flowers | null | undefined} flowers
 * @param {string} familyId
 * @returns {{ color: FlowerColor, parents: [FlowerColor, FlowerColor], self: boolean }[]}
 */
export function recipesForFamily(flowers, familyId) {
  const index = buildIndex(flowers)
  const recipes = []

  for (const color of index.colors) {
    if (!color || typeof color !== 'object' || color.familyId !== familyId) continue
    const recipe = index.recipeByResult.get(normalize(color.id))
    if (!recipe) continue
    const parents = resolveParents(index, recipe)
    if (!parents) continue
    recipes.push({
      color,
      parents,
      self: recipe.self === true || parents[0].id === parents[1].id,
    })
  }

  return recipes.sort(compareRecipes)
}

/**
 * Keep the first occurrence of each result id. A self-cross parent (`X × X`)
 * makes the left and right derivations repeat the same prefix; merging them
 * must not repeat those steps, and the step limit applies to the merged list.
 *
 * @param {{ parents: [FlowerColor, FlowerColor], result: FlowerColor }[]} steps
 */
function dedupeSteps(steps) {
  /** @type {Set<string>} */
  const seen = new Set()
  const unique = []
  for (const step of steps) {
    const key = normalize(step.result?.id)
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(step)
  }
  return unique
}

/**
 * Depth-first derivation from base colors. Returns null on a cycle, a missing
 * parent, a non-base parent with no recipe, or a chain longer than the limit.
 *
 * @param {FlowerColor} color
 * @param {ReturnType<typeof buildIndex>} index
 * @param {Set<string>} path
 * @returns {{ parents: [FlowerColor, FlowerColor], result: FlowerColor }[] | null}
 */
function collectSteps(color, index, path) {
  if (color.tier === 'base') return []
  const id = normalize(color.id)
  if (id === '' || path.has(id)) return null
  if (path.size >= MAX_CHAIN_STEPS) return null

  const recipe = index.recipeByResult.get(id)
  if (!recipe) return null
  const parents = resolveParents(index, recipe)
  if (!parents) return null

  path.add(id)
  const left = collectSteps(parents[0], index, path)
  const right = left === null ? null : collectSteps(parents[1], index, path)
  path.delete(id)
  if (left === null || right === null) return null

  const steps = dedupeSteps([...left, ...right, { parents, result: color }])
  return steps.length > MAX_CHAIN_STEPS ? null : steps
}

/**
 * Full breeding chain from base colors to the target, parents before results.
 *
 * @param {Flowers | null | undefined} flowers
 * @param {unknown} colorIdOrName
 * @returns {FlowerChain | null}
 */
export function chainFor(flowers, colorIdOrName) {
  const index = buildIndex(flowers)
  const target = resolveColor(index, colorIdOrName)
  if (!target) return null
  if (target.tier === 'base') return { color: target, steps: [] }

  const steps = collectSteps(target, index, new Set())
  if (!steps) return null
  return { color: target, steps }
}

/**
 * Result of crossing two colors, order-independent.
 *
 * @param {Flowers | null | undefined} flowers
 * @param {unknown} firstIdOrName
 * @param {unknown} secondIdOrName
 * @returns {FlowerColor | null}
 */
export function resultOfPair(flowers, firstIdOrName, secondIdOrName) {
  const index = buildIndex(flowers)
  const first = resolveColor(index, firstIdOrName)
  const second = resolveColor(index, secondIdOrName)
  if (!first || !second) return null

  for (const color of index.colors) {
    const recipe = index.recipeByResult.get(normalize(color?.id))
    if (!recipe) continue
    const parents = resolveParents(index, recipe)
    if (!parents) continue
    const matches =
      (parents[0].id === first.id && parents[1].id === second.id) ||
      (parents[0].id === second.id && parents[1].id === first.id)
    if (matches) return color
  }

  return null
}

/**
 * Structural validation of a snapshot.
 *
 * `options.expectedFamilies` defaults to the fourteen-species catalog; small
 * fixtures pass their own count, or `null` to opt out of the family-count
 * check. Every message names the color or family and the rule it broke.
 *
 * @param {unknown} flowers
 * @param {{ expectedFamilies?: number | null }} [options]
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateFlowers(flowers, options = {}) {
  /** @type {string[]} */
  const errors = []
  if (!flowers || typeof flowers !== 'object' || Array.isArray(flowers)) {
    return { ok: false, errors: ['快照不是对象'] }
  }

  const families = Array.isArray(flowers.families) ? flowers.families : null
  const colors = Array.isArray(flowers.colors) ? flowers.colors : null
  if (!families) errors.push('快照缺少 families 数组')
  if (!colors) errors.push('快照缺少 colors 数组')
  if (!families || !colors) return { ok: false, errors }

  // Not passing the option means "the real catalog"; `null` opts a fixture out.
  const expectedFamilies =
    options?.expectedFamilies === null
      ? null
      : Number.isInteger(options?.expectedFamilies)
        ? options.expectedFamilies
        : EXPECTED_FAMILY_COUNT
  if (families.length === 0) errors.push('花种列表为空')
  if (expectedFamilies !== null && families.length !== expectedFamilies) {
    errors.push(`花种数量应为 ${expectedFamilies}，实际 ${families.length}`)
  }

  /** @type {Map<string, FlowerFamily>} */
  const familyById = new Map()
  for (const family of families) {
    if (!family || typeof family !== 'object') {
      errors.push('花种条目不是对象')
      continue
    }
    const familyName = labelOf(family, '未命名花种')
    const id = normalize(family.id)
    if (id === '') {
      errors.push(`花种「${familyName}」缺少 id`)
      continue
    }
    if (familyById.has(id)) errors.push(`花种 id 重复：「${id}」`)
    else familyById.set(id, family)
  }

  /** @type {Map<string, FlowerColor>} */
  const colorById = new Map()
  /** @type {Map<string, FlowerColor>} */
  const colorByName = new Map()
  /** @type {Map<string, string>} */
  const pairOwner = new Map()

  for (const color of colors) {
    if (!color || typeof color !== 'object') {
      errors.push('花色条目不是对象')
      continue
    }
    const colorName = labelOf(color, '未命名花色')
    const id = normalize(color.id)
    if (id === '') {
      errors.push(`花色「${colorName}」缺少 id`)
      continue
    }
    if (colorById.has(id)) errors.push(`花色 id 重复：「${id}」`)
    else colorById.set(id, color)

    const name = normalize(color.name)
    if (name === '') errors.push(`花色「${id}」缺少名称`)
    else if (colorByName.has(name)) errors.push(`花色名称重复：「${name}」`)
    else colorByName.set(name, color)

    if (typeof color.familyId !== 'string' || !familyById.has(color.familyId)) {
      errors.push(`花色「${colorName}」的 familyId「${String(color.familyId)}」不存在`)
    }

    const tier = normalize(color.tier)
    if (!TIER_RANK.has(tier)) {
      errors.push(`花色「${colorName}」的 tier「${String(color.tier)}」无法识别`)
    }
    const qualityTier = STRICT_TIER_BY_QUALITY.get(normalize(color.quality)) ?? null
    if (qualityTier === null) {
      errors.push(`花色「${colorName}」的品质「${String(color.quality)}」无法识别`)
    } else if (tier !== '' && qualityTier !== tier) {
      errors.push(`花色「${colorName}」的品质「${String(color.quality)}」与 tier「${tier}」不一致`)
    }

  }

  // Parents may be declared after the result, so resolve recipes only once the
  // id/name maps cover the whole snapshot.
  const lookup = { byId: colorById, byName: colorByName }
  for (const color of colors) {
    if (!color || typeof color !== 'object' || color.recipe === undefined) continue
    const colorName = labelOf(color, '未命名花色')
    const parents = Array.isArray(color.recipe?.parents) ? color.recipe.parents : null
    if (!parents || parents.length !== 2) {
      errors.push(`配方「${colorName}」缺少两个亲本`)
      continue
    }
    const resolved = parents.map((parent) => resolveColor(lookup, parent))
    resolved.forEach((parent, position) => {
      if (!parent) {
        errors.push(`配方「${colorName}」的亲本「${String(parents[position])}」不存在`)
      } else if (parent.familyId !== color.familyId) {
        errors.push(`配方「${colorName}」的亲本「${labelOf(parent)}」与结果不同花种`)
      }
    })
    if (resolved[0] && resolved[1]) {
      const key = [resolved[0].id, resolved[1].id].sort().join('\u0000')
      const owner = pairOwner.get(key)
      if (owner !== undefined && owner !== color.id) {
        errors.push(`配方冲突：「${labelOf(resolved[0])}」+「${labelOf(resolved[1])}」指向多个结果`)
      } else {
        pairOwner.set(key, color.id)
      }
    }
  }

  for (const family of families) {
    if (!family || typeof family !== 'object' || normalize(family.id) === '') continue
    const familyName = labelOf(family, normalize(family.id))
    const tiers = family.tiers && typeof family.tiers === 'object' ? family.tiers : null
    let sum = 0
    let tiersOk = true

    for (const tier of TIERS) {
      const list = tiers?.[tier]
      if (!Array.isArray(list)) {
        errors.push(`花种「${familyName}」缺少 tiers.${tier} 数组`)
        tiersOk = false
        continue
      }
      sum += list.length
      const seen = new Set()
      for (const colorId of list) {
        const key = normalize(colorId)
        if (seen.has(key)) errors.push(`花种「${familyName}」的 tiers.${tier} 重复列出「${key}」`)
        seen.add(key)
        const color = colorById.get(key)
        if (!color) {
          errors.push(`花种「${familyName}」的 tiers.${tier} 含未知花色「${key}」`)
        } else if (color.familyId !== family.id) {
          errors.push(`花种「${familyName}」的 tiers.${tier} 含其他花种花色「${labelOf(color)}」`)
        } else if (color.tier !== tier) {
          errors.push(`花色「${labelOf(color)}」的 tier 与 tiers.${tier} 不一致`)
        }
      }
    }

    if (!Number.isInteger(family.colorCount)) {
      errors.push(`花种「${familyName}」的 colorCount 不是整数`)
    } else if (tiersOk && family.colorCount !== sum) {
      errors.push(`花种「${familyName}」的 colorCount=${family.colorCount}，四段之和=${sum}`)
    }
  }

  return { ok: errors.length === 0, errors }
}
