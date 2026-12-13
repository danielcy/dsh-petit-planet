#!/usr/bin/env node
// Build data/flowers.json: merge the flower entries of data/catalog.json with the
// community hybrid recipes in data/flowers.source.json.
//
// Usage:
//   node tools/build-flowers.mjs
//
// Only Node built-ins are used. `buildFlowers` and `validateFlowers` are exported
// so the test suite can drive them with the real snapshot and with broken
// fixtures; the CLI writes data/flowers.json only after every rule passes.
// Each step prints one structured line prefixed with `[flower-build]`; failures
// print `build.failed rule=<rule> ...` and exit with code 1 without writing.

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const OUTPUT_REL = 'data/flowers.json'
const CATALOG_REL = 'data/catalog.json'
const SOURCE_REL = 'data/flowers.source.json'
const CONDITIONS_REL = 'data/flower-conditions.source.json'

const SNAPSHOT_VERSION = 1
const SOURCE_NOTE = '配方整理自社区攻略，名称以图鉴为准。'

const FLOWER_CATEGORY = '植物'
const FLOWER_SUBCATEGORY = '花'

export const TIERS = Object.freeze(['base', 'blue', 'purple', 'gold'])

const TIER_QUALITY = new Map([
  ['base', '白色'],
  ['blue', '蓝色'],
  ['purple', '紫色'],
  ['gold', '金色'],
])
const QUALITY_TIER = new Map([...TIER_QUALITY].map(([tier, quality]) => [quality, tier]))
const QUALITY_LEVEL = new Map([
  ['白色', 0],
  ['蓝色', 1],
  ['紫色', 2],
  ['金色', 3],
])

// Explicit family table. Names are matched as suffixes, longest name first, so
// e.g. 白大花马齿苋 can never fall into a shorter family by accident.
export const FLOWER_FAMILIES = Object.freeze([
  { id: 'adonis', name: '冰凌花' },
  { id: 'sunflower', name: '向日葵' },
  { id: 'portulaca', name: '大花马齿苋' },
  { id: 'dahlia', name: '小丽花' },
  { id: 'protea', name: '帝王花' },
  { id: 'rose', name: '月季' },
  { id: 'amaryllis', name: '朱顶红' },
  { id: 'lily', name: '百合' },
  { id: 'agapanthus', name: '百子莲' },
  { id: 'stock', name: '紫罗兰' },
  { id: 'canna', name: '美人蕉' },
  { id: 'daisy', name: '雏菊' },
  { id: 'bellflower', name: '风铃草' },
  { id: 'petunia', name: '矮牵牛' },
])

const FAMILY_BY_ID = new Map(FLOWER_FAMILIES.map((family) => [family.id, family]))

const zhCollator = new Intl.Collator('zh-Hans-CN')

const EXPECTED = Object.freeze({
  flowers: 93,
  colors: 93,
  recipes: 51,
  families: 14,
  tiers: Object.freeze({ base: 42, blue: 28, purple: 16, gold: 7 }),
})

class BuildError extends Error {
  constructor(rule, fields = {}) {
    super(rule)
    this.name = 'BuildError'
    this.rule = rule
    this.fields = fields
  }
}

// Compare two Chinese names by locale, then by code point so ties are stable.
function compareName(left, right) {
  const byLocale = zhCollator.compare(left, right)
  if (byLocale !== 0) return byLocale
  return left < right ? -1 : left > right ? 1 : 0
}

// Suffix match against the explicit table, longest family name first.
function familyFor(name) {
  let match = null
  for (const family of FLOWER_FAMILIES) {
    if (!name.endsWith(family.name)) continue
    if (match === null || family.name.length > match.name.length) match = family
  }
  return match
}

const asString = (value) => (value == null ? '' : String(value))

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const toDate = (value) => {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? new Date() : date
}

const addError = (errors, rule, fields = {}) => {
  errors.push({ rule, ...fields })
}

const originOf = (entry) => {
  if (!Array.isArray(entry?.facts)) return null
  const fact = entry.facts.find((item) => item && item.label === '区域标签')
  const value = asString(fact?.value).trim()
  return value || null
}

const catalogEntries = (catalog) => {
  if (Array.isArray(catalog?.items)) return catalog.items
  if (isPlainObject(catalog?.items)) return Object.values(catalog.items)
  return null
}

// ---------------------------------------------------------------------------
// buildFlowers
// ---------------------------------------------------------------------------

export const buildFlowers = ({ catalog, source, conditions = null, now = new Date() } = {}) => {
  const errors = []
  const stats = {
    catalogEntries: 0,
    flowers: 0,
    recipes: 0,
    families: 0,
    colors: 0,
    originMissing: 0,
    originMissingBase: 0,
    originMissingNames: [],
  }

  const entries = catalogEntries(catalog)
  if (!entries) {
    addError(errors, 'input.catalog', { detail: 'catalog.items must be an array or object' })
    return { ok: false, errors, stats }
  }
  stats.catalogEntries = entries.length

  const rawFlowers = entries.filter(
    (entry) =>
      entry && entry.category === FLOWER_CATEGORY && entry.subcategory === FLOWER_SUBCATEGORY,
  )
  stats.flowers = rawFlowers.length
  if (rawFlowers.length !== EXPECTED.flowers) {
    addError(errors, 'flowers.count', {
      expected: EXPECTED.flowers,
      actual: rawFlowers.length,
    })
  }

  const flowerByName = new Map()
  const flowers = []
  for (const entry of rawFlowers) {
    const name = asString(entry.name).trim()
    const id = asString(entry.id).trim()
    if (!name) {
      addError(errors, 'flowers.name', { id: id || '(missing)' })
      continue
    }
    if (!id) {
      addError(errors, 'flowers.id', { name })
      continue
    }
    if (flowerByName.has(name)) {
      addError(errors, 'flowers.duplicate-name', { name })
      continue
    }

    const family = familyFor(name)
    if (!family) {
      addError(errors, 'flowers.family', { name })
      continue
    }

    const quality = asString(entry.quality).trim()
    const tier = QUALITY_TIER.get(quality)
    if (!tier) {
      addError(errors, 'quality.unknown', { name, quality: quality || '(missing)' })
      continue
    }

    const icon = asString(entry.icon).trim()
    if (!icon) {
      addError(errors, 'flowers.icon', { name })
      continue
    }

    const origin = originOf(entry)
    if (!origin) {
      stats.originMissing += 1
      stats.originMissingNames.push(name)
      if (tier === 'base') stats.originMissingBase += 1
    }

    const flower = {
      id,
      name,
      familyId: family.id,
      tier,
      quality,
      icon,
    }
    if (origin) flower.origin = origin

    flowerByName.set(name, flower)
    flowers.push(flower)
  }

  // ---- recipes ------------------------------------------------------------
  const rawRecipes = Array.isArray(source?.recipes) ? source.recipes : null
  if (!rawRecipes) {
    addError(errors, 'input.source', { detail: 'flowers.source.json requires a recipes array' })
  } else if (rawRecipes.length !== EXPECTED.recipes) {
    addError(errors, 'recipes.count', {
      expected: EXPECTED.recipes,
      actual: rawRecipes.length,
    })
  }

  const recipeByResult = new Map()
  for (const [index, raw] of (rawRecipes ?? []).entries()) {
    const parentNames = Array.isArray(raw?.parents)
      ? raw.parents.map((name) => asString(name).trim())
      : []
    const resultName = asString(raw?.result).trim()
    if (parentNames.length !== 2 || !resultName || parentNames.some((name) => !name)) {
      addError(errors, 'recipes.shape', { index, result: resultName || '(missing)' })
      continue
    }

    const parents = parentNames.map((name) => flowerByName.get(name))
    const result = flowerByName.get(resultName)
    const missing = [
      ...parentNames.filter((name, parentIndex) => !parents[parentIndex]),
      ...(result ? [] : [resultName]),
    ]
    if (missing.length > 0) {
      addError(errors, 'recipes.unknown-name', {
        index,
        result: resultName,
        missing: [...new Set(missing)],
      })
      continue
    }

    if (result.tier === 'base') {
      addError(errors, 'recipes.base-result', { index, result: resultName })
    }

    const previous = recipeByResult.get(resultName)
    if (previous) {
      addError(errors, 'recipes.duplicate-result', {
        result: resultName,
        first: previous.parents.join('+'),
        duplicate: parentNames.join('+'),
      })
      continue
    }
    recipeByResult.set(resultName, { parents: parentNames, result: resultName })

    if (parents.some((parent) => parent.familyId !== result.familyId)) {
      addError(errors, 'recipes.family-mismatch', {
        result: resultName,
        parents: parentNames.join('+'),
        families: [result.familyId, ...parents.map((parent) => parent.familyId)].join('/'),
      })
    }

    const expectedLevel =
      Math.max(...parents.map((parent) => QUALITY_LEVEL.get(parent.quality))) + 1
    const actualLevel = QUALITY_LEVEL.get(result.quality)
    if (actualLevel !== expectedLevel) {
      addError(errors, 'recipes.quality-step', {
        result: resultName,
        parents: parentNames.join('+'),
        expected: expectedLevel,
        actual: actualLevel,
      })
    }
  }

  const baseResults = []
  for (const flower of flowers) {
    if (flower.tier === 'base') {
      if (recipeByResult.has(flower.name)) baseResults.push(flower.name)
      continue
    }
    if (!recipeByResult.has(flower.name)) {
      addError(errors, 'recipes.missing', { result: flower.name, family: flower.familyId })
    }
  }
  for (const name of baseResults) {
    addError(errors, 'recipes.base-result', { result: name, tier: 'base' })
  }

  // ---- per-family totals --------------------------------------------------
  for (const family of FLOWER_FAMILIES) {
    const tiers = { base: 0, blue: 0, purple: 0, gold: 0 }
    for (const flower of flowers) {
      if (flower.familyId === family.id) tiers[flower.tier] += 1
    }
    const colorCount = flowers.filter((flower) => flower.familyId === family.id).length
    const tierSum = TIERS.reduce((total, tier) => total + tiers[tier], 0)
    if (colorCount === 0) addError(errors, 'families.empty', { family: family.id })
    if (tierSum !== colorCount) {
      addError(errors, 'families.tier-sum', {
        family: family.id,
        declared: tierSum,
        actual: colorCount,
      })
    }
  }

  if (errors.length > 0) return { ok: false, errors, stats }

  // ---- assemble the snapshot ---------------------------------------------
  const colors = flowers.map((flower) => {
    const color = {
      id: flower.id,
      name: flower.name,
      familyId: flower.familyId,
      tier: flower.tier,
      quality: flower.quality,
      icon: flower.icon,
    }
    if (flower.origin) color.origin = flower.origin

    const recipe = recipeByResult.get(flower.name)
    if (recipe) {
      const parents = recipe.parents
        .map((name) => flowerByName.get(name))
        .sort((left, right) => compareName(left.name, right.name) || compareName(left.id, right.id))
      color.recipe = {
        parents: parents.map((parent) => parent.id),
        self: parents[0].id === parents[1].id,
      }
    }
    return color
  })

  const nameById = new Map(colors.map((color) => [color.id, color.name]))

  const families = FLOWER_FAMILIES.map((family) => {
    const tiers = { base: [], blue: [], purple: [], gold: [] }
    for (const color of colors) {
      if (color.familyId === family.id) tiers[color.tier].push(color.id)
    }
    for (const tier of TIERS) {
      tiers[tier].sort((left, right) => compareName(nameById.get(left), nameById.get(right)))
    }
    return {
      id: family.id,
      name: family.name,
      colorCount: TIERS.reduce((total, tier) => total + tiers[tier].length, 0),
      tiers,
    }
  })
  families.sort(
    (left, right) => right.colorCount - left.colorCount || compareName(left.name, right.name),
  )

  const familyOrder = new Map(families.map((family, index) => [family.id, index]))
  const tierOrder = new Map(TIERS.map((tier, index) => [tier, index]))
  colors.sort(
    (left, right) =>
      familyOrder.get(left.familyId) - familyOrder.get(right.familyId) ||
      tierOrder.get(left.tier) - tierOrder.get(right.tier) ||
      compareName(left.name, right.name),
  )

  const snapshot = {
    version: SNAPSHOT_VERSION,
    generatedAt: toDate(now).toISOString(),
    sourceNote: SOURCE_NOTE,
    families,
    colors,
  }

  // Last gate: the assembled snapshot must satisfy every structural rule too.
  const check = validateFlowers(snapshot)
  if (!check.ok) {
    return { ok: false, errors: check.errors, stats, snapshot }
  }

  stats.families = families.length
  stats.colors = colors.length
  stats.recipes = recipeByResult.size
  // Presentation-only metadata (稀有岛屿状态 / 季节限定); harmless when absent.
  const gates = attachConditions(snapshot, conditions)
  return { ok: true, errors: [], stats: { ...stats, ...gates }, snapshot }
}

// ---------------------------------------------------------------------------
// validateFlowers
// ---------------------------------------------------------------------------

export const validateFlowers = (snapshot, expected = EXPECTED) => {
  const errors = []

  if (!isPlainObject(snapshot)) {
    addError(errors, 'snapshot.shape', { detail: 'snapshot must be an object' })
    return { ok: false, errors }
  }

  if (snapshot.version !== SNAPSHOT_VERSION) {
    addError(errors, 'snapshot.version', {
      expected: SNAPSHOT_VERSION,
      actual: snapshot.version,
    })
  }
  if (typeof snapshot.sourceNote !== 'string' || snapshot.sourceNote.trim() === '') {
    addError(errors, 'snapshot.sourceNote')
  }
  if (!Number.isFinite(Date.parse(snapshot.generatedAt))) {
    addError(errors, 'snapshot.generatedAt', { value: asString(snapshot.generatedAt) })
  }

  // ---- families (structure first, tier arrays are checked against colors) --
  const families = Array.isArray(snapshot.families) ? snapshot.families : null
  if (!families) addError(errors, 'families.shape')
  if (families && families.length !== expected.families) {
    addError(errors, 'families.count', {
      expected: expected.families,
      actual: families.length,
    })
  }

  const familyById = new Map()
  for (const family of families ?? []) {
    const id = asString(family?.id).trim()
    if (!id) {
      addError(errors, 'families.id', { name: family?.name })
      continue
    }
    if (familyById.has(id)) {
      addError(errors, 'families.duplicate-id', { family: id })
      continue
    }
    familyById.set(id, family)

    const declared = FAMILY_BY_ID.get(id)
    if (!declared) addError(errors, 'families.unknown-id', { family: id })
    else if (family.name !== declared.name) {
      addError(errors, 'families.name', { family: id, expected: declared.name, actual: family.name })
    }

    if (!Number.isInteger(family.colorCount) || family.colorCount <= 0) {
      addError(errors, 'families.colorCount', { family: id, actual: family.colorCount })
    }
    if (!isPlainObject(family.tiers)) {
      addError(errors, 'families.tiers', { family: id })
      continue
    }
    const extraKeys = Object.keys(family.tiers).filter((key) => !TIERS.includes(key))
    if (extraKeys.length > 0) {
      addError(errors, 'families.tiers-key', { family: id, keys: extraKeys.join(',') })
    }
    if (TIERS.some((tier) => !Array.isArray(family.tiers[tier]))) {
      addError(errors, 'families.tiers', { family: id })
      continue
    }
  }

  // ---- colors -------------------------------------------------------------
  const colors = Array.isArray(snapshot.colors) ? snapshot.colors : null
  if (!colors) addError(errors, 'colors.shape')
  if (colors && colors.length !== expected.colors) {
    addError(errors, 'colors.count', { expected: expected.colors, actual: colors.length })
  }

  const colorById = new Map()
  for (const color of colors ?? []) {
    const id = asString(color?.id).trim()
    if (!id) {
      addError(errors, 'colors.id', { name: color?.name })
      continue
    }
    if (colorById.has(id)) {
      addError(errors, 'colors.duplicate-id', { id })
      continue
    }
    colorById.set(id, color)

    const name = asString(color.name).trim()
    if (!name) addError(errors, 'colors.name', { id })
    if (!familyById.has(color.familyId)) {
      addError(errors, 'colors.family', { id, family: asString(color.familyId) })
    }
    if (!TIERS.includes(color.tier)) {
      addError(errors, 'colors.tier', { id, tier: asString(color.tier) })
    }
    const tierOfQuality = QUALITY_TIER.get(color.quality)
    if (!tierOfQuality) {
      addError(errors, 'colors.quality', { id, quality: asString(color.quality) })
    } else if (color.tier !== tierOfQuality) {
      addError(errors, 'colors.tier-quality', {
        id,
        tier: color.tier,
        quality: color.quality,
      })
    }
    if (typeof color.icon !== 'string' || color.icon.trim() === '') {
      addError(errors, 'colors.icon', { id })
    }
    if ('origin' in color && (typeof color.origin !== 'string' || color.origin.trim() === '')) {
      addError(errors, 'colors.origin', { id })
    }
  }

  // ---- tier arrays point at the right colors, sorted, listed once ---------
  const tierAssignments = new Map()
  const tierTotals = { base: 0, blue: 0, purple: 0, gold: 0 }
  for (const family of families ?? []) {
    if (!isPlainObject(family?.tiers)) continue
    const id = asString(family.id).trim()
    for (const tier of TIERS) {
      const ids = family.tiers[tier]
      if (!Array.isArray(ids)) continue
      let previousName = null
      for (const colorId of ids) {
        const color = colorById.get(colorId)
        if (!color) {
          addError(errors, 'families.tiers-id', { family: id, tier, id: asString(colorId) })
          continue
        }
        if (color.familyId !== id) {
          addError(errors, 'families.tiers-family', {
            family: id,
            tier,
            id: colorId,
            colorFamily: color.familyId,
          })
        }
        if (color.tier !== tier) {
          addError(errors, 'families.tiers-tier', { family: id, tier, id: colorId, colorTier: color.tier })
        }
        const seen = (tierAssignments.get(colorId) ?? 0) + 1
        tierAssignments.set(colorId, seen)
        if (seen > 1) addError(errors, 'colors.tier-listed-twice', { id: colorId })

        const name = asString(color.name)
        if (previousName !== null && compareName(previousName, name) > 0) {
          addError(errors, 'families.tiers-order', {
            family: id,
            tier,
            before: previousName,
            after: name,
          })
        }
        previousName = name
      }
      tierTotals[tier] += ids.length
    }
  }
  for (const [colorId] of colorById) {
    if (!tierAssignments.has(colorId)) {
      addError(errors, 'colors.tier-unlisted', { id: colorId })
    }
  }

  for (const tier of TIERS) {
    if (tierTotals[tier] !== expected.tiers[tier]) {
      addError(errors, 'tiers.count', {
        tier,
        expected: expected.tiers[tier],
        actual: tierTotals[tier],
      })
    }
  }

  // ---- declared family counts vs the actual colors ------------------------
  const perFamily = new Map()
  for (const color of colorById.values()) {
    if (!familyById.has(color.familyId)) continue
    perFamily.set(color.familyId, (perFamily.get(color.familyId) ?? 0) + 1)
  }
  for (const family of families ?? []) {
    const id = asString(family?.id).trim()
    if (!familyById.has(id) || !isPlainObject(family.tiers)) continue
    const tierSum = TIERS.reduce(
      (total, tier) => total + (Array.isArray(family.tiers[tier]) ? family.tiers[tier].length : 0),
      0,
    )
    const actual = perFamily.get(id) ?? 0
    if (family.colorCount !== tierSum || family.colorCount !== actual) {
      addError(errors, 'families.colorCount', {
        family: id,
        declared: family.colorCount,
        tierSum,
        actual,
      })
    }
  }

  // ---- recipes ------------------------------------------------------------
  let recipeCount = 0
  for (const color of colors ?? []) {
    const id = asString(color?.id).trim()
    if (colorById.get(id) !== color) continue // duplicate/invalid, reported above

    if (color.tier === 'base') {
      if (color.recipe !== undefined) addError(errors, 'colors.recipe-on-base', { id })
      continue
    }

    const recipe = color.recipe
    if (!isPlainObject(recipe)) {
      addError(errors, 'colors.recipe-missing', { id })
      continue
    }
    const parentIds = Array.isArray(recipe.parents)
      ? recipe.parents.map((parentId) => asString(parentId))
      : null
    if (!parentIds || parentIds.length !== 2) {
      addError(errors, 'colors.recipe-shape', { id })
      continue
    }
    const parents = parentIds.map((parentId) => colorById.get(parentId))
    if (parents.some((parent) => !parent)) {
      addError(errors, 'colors.recipe-parent-unknown', { id, parents: parentIds.join('+') })
      continue
    }
    recipeCount += 1

    if (parents.some((parent) => parent.familyId !== color.familyId)) {
      addError(errors, 'colors.recipe-family', {
        id,
        parents: parentIds.join('+'),
        families: [color.familyId, ...parents.map((parent) => parent.familyId)].join('/'),
      })
    }
    const self = parentIds[0] === parentIds[1]
    if (recipe.self !== self) {
      addError(errors, 'colors.recipe-self', {
        id,
        expected: self,
        actual: recipe.self,
      })
    }
    if (compareName(asString(parents[0].name), asString(parents[1].name)) > 0) {
      addError(errors, 'colors.recipe-order', {
        id,
        parents: parents.map((parent) => parent.name).join('+'),
      })
    }
    const expectedLevel =
      Math.max(...parents.map((parent) => QUALITY_LEVEL.get(parent.quality))) + 1
    const actualLevel = QUALITY_LEVEL.get(color.quality)
    if (Number.isFinite(expectedLevel) && actualLevel !== expectedLevel) {
      addError(errors, 'colors.recipe-step', {
        id,
        expected: expectedLevel,
        actual: actualLevel,
      })
    }
  }
  if (recipeCount !== expected.recipes) {
    addError(errors, 'recipes.count', { expected: expected.recipes, actual: recipeCount })
  }

  // ---- ordering -----------------------------------------------------------
  let previousFamily = null
  for (const family of families ?? []) {
    if (previousFamily && Number.isInteger(previousFamily.colorCount) && Number.isInteger(family.colorCount)) {
      const byCount = previousFamily.colorCount - family.colorCount
      const byName = compareName(asString(previousFamily.name), asString(family.name))
      if (byCount < 0 || (byCount === 0 && byName > 0)) {
        addError(errors, 'families.order', {
          before: asString(previousFamily.id),
          after: asString(family.id),
        })
      }
    }
    previousFamily = family
  }

  const familyOrder = new Map((families ?? []).map((family, index) => [family.id, index]))
  let previousColor = null
  for (const color of colors ?? []) {
    if (previousColor) {
      const delta =
        (familyOrder.get(previousColor.familyId) ?? Number.MAX_SAFE_INTEGER) -
          (familyOrder.get(color.familyId) ?? Number.MAX_SAFE_INTEGER) ||
        TIERS.indexOf(previousColor.tier) - TIERS.indexOf(color.tier) ||
        compareName(asString(previousColor.name), asString(color.name))
      if (delta > 0) {
        addError(errors, 'colors.order', {
          before: asString(previousColor.id),
          after: asString(color.id),
        })
      }
    }
    previousColor = color
  }

  return { ok: errors.length === 0, errors }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const token = (value) => asString(value).replace(/\s+/g, '_')

const log = (line) => {
  console.log(`[flower-build] ${line}`)
}

const logFields = (fields = {}) =>
  Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${token(Array.isArray(value) ? value.join(',') : value)}`)
    .join(' ')

const readJson = async (filePath, label) => {
  let text
  try {
    text = await readFile(filePath, 'utf8')
  } catch (error) {
    throw new BuildError('input.read', { file: label, detail: error?.code ?? 'read-failed' })
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new BuildError('input.parse', { file: label })
  }
}

const failureLine = (error) => {
  const fields = Object.fromEntries(
    Object.entries(error ?? {}).filter(([key]) => key !== 'rule'),
  )
  return `build.failed rule=${token(error?.rule ?? 'unexpected-error')} ${logFields(fields)}`.trim()
}


/**
 * Attach 稀有岛屿状态 / 季节限定 to the snapshot colours.
 * Kept out of buildFlowers() because it is presentation metadata, not a
 * structural rule: a missing conditions file simply leaves every colour bare.
 */
function attachConditions(snapshot, conditions) {
  if (!conditions || !Array.isArray(snapshot?.colors)) return { conditioned: 0, seasonal: 0 }
  const familyName = new Map((snapshot.families ?? []).map((family) => [family.id, family.name]))
  const terms = conditions.terms ?? {}
  let conditioned = 0
  let seasonal = 0
  for (const color of snapshot.colors) {
    const kind = conditions.colors?.[color.name]
    if (kind) {
      const term = terms[kind]
      if (term) {
        color.condition = {
          kind: 'island-state',
          value: kind,
          label: term.label,
          badge: term.badge,
          hint: term.hint,
        }
        conditioned += 1
      }
    }
    const season = color.tier === 'base' ? conditions.seasons?.[familyName.get(color.familyId)] : undefined
    if (season) {
      const term = terms.season ?? { label: season, badge: `${season}限定`, hint: '' }
      color.season = { value: season, label: term.label, badge: term.badge, hint: term.hint }
      seasonal += 1
    }
  }
  return { conditioned, seasonal }
}

const main = async () => {
  const startedAt = performance.now()

  const [catalog, source, conditions] = await Promise.all([
    readJson(path.join(REPO_ROOT, CATALOG_REL), 'catalog.json'),
    readJson(path.join(REPO_ROOT, SOURCE_REL), 'flowers.source.json'),
    readJson(path.join(REPO_ROOT, CONDITIONS_REL), 'flower-conditions.source.json').catch(() => null),
  ])

  const entries = catalogEntries(catalog) ?? []
  log(
    `build.start catalog=${entries.length} flowers=${entries.filter(
      (entry) =>
        entry && entry.category === FLOWER_CATEGORY && entry.subcategory === FLOWER_SUBCATEGORY,
    ).length} recipes=${Array.isArray(source?.recipes) ? source.recipes.length : 0}`,
  )

  const result = buildFlowers({ catalog, source, conditions })
  if (!result.ok) {
    for (const error of result.errors) log(failureLine(error))
    const summary = `[flower-build] build failed: ${result.errors.length} rule violation(s)`
    console.error(summary)
    console.error(`[flower-build] first failure: ${failureLine(result.errors[0] ?? {})}`)
    process.exitCode = 1
    return
  }

  const { snapshot, stats } = result
  log(`build.conditions conditioned=${stats.conditioned ?? 0} seasonal=${stats.seasonal ?? 0}`)
  for (const family of snapshot.families) {
    log(
      `build.family id=${token(family.id)} name=${token(family.name)} colors=${family.colorCount} ` +
        TIERS.map((tier) => `${tier}=${family.tiers[tier].length}`).join(' '),
    )
  }
  log(
    `build.origin.missing count=${stats.originMissing} base=${stats.originMissingBase} ` +
      `names=${token(stats.originMissingNames.join(','))}`,
  )

  const json = `${JSON.stringify(snapshot, null, 2)}\n`
  const bytes = Buffer.byteLength(json, 'utf8')
  const outputPath = path.join(REPO_ROOT, OUTPUT_REL)
  await writeFile(outputPath, json, 'utf8')

  log(
    `build.done families=${snapshot.families.length} colors=${snapshot.colors.length} ` +
      `recipes=${stats.recipes} bytes=${bytes} ms=${Math.round(performance.now() - startedAt)} ` +
      `path=${OUTPUT_REL}`,
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main()
  } catch (error) {
    const line = failureLine(
      error instanceof BuildError
        ? error
        : { rule: 'unexpected-error', detail: error?.message ?? String(error) },
    )
    log(line)
    console.error(`[flower-build] build failed: ${line}`)
    process.exitCode = 1
  }
}
