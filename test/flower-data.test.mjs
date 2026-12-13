// Flower snapshot tests: drive the real builder against the real catalog and
// recipe file, then against deliberately broken copies.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { buildFlowers, validateFlowers } from '../tools/build-flowers.mjs'

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const FIXED_NOW = new Date('2026-12-13T00:00:00.000Z')
const SOURCE_NOTE = '配方整理自社区攻略，名称以图鉴为准。'
const TIER_ORDER = ['base', 'blue', 'purple', 'gold']
const TIER_TOTALS = { base: 42, blue: 28, purple: 16, gold: 7 }
const QUALITY_LEVEL = { 白色: 0, 蓝色: 1, 紫色: 2, 金色: 3 }

// Independent copy of the family table from the brief, so a wrong table in the
// builder cannot validate itself.
const FAMILY_TABLE = [
  { id: 'adonis', name: '冰凌花', count: 7 },
  { id: 'sunflower', name: '向日葵', count: 6 },
  { id: 'portulaca', name: '大花马齿苋', count: 8 },
  { id: 'dahlia', name: '小丽花', count: 7 },
  { id: 'protea', name: '帝王花', count: 6 },
  { id: 'rose', name: '月季', count: 6 },
  { id: 'amaryllis', name: '朱顶红', count: 6 },
  { id: 'lily', name: '百合', count: 6 },
  { id: 'agapanthus', name: '百子莲', count: 7 },
  { id: 'stock', name: '紫罗兰', count: 8 },
  { id: 'canna', name: '美人蕉', count: 7 },
  { id: 'daisy', name: '雏菊', count: 6 },
  { id: 'bellflower', name: '风铃草', count: 7 },
  { id: 'petunia', name: '矮牵牛', count: 6 },
]

const zhCollator = new Intl.Collator('zh-Hans-CN')
const compareName = (left, right) => {
  const byLocale = zhCollator.compare(left, right)
  if (byLocale !== 0) return byLocale
  return left < right ? -1 : left > right ? 1 : 0
}

const readJson = async (relativePath) =>
  JSON.parse(await readFile(path.join(REPO_ROOT, relativePath), 'utf8'))

const catalog = await readJson('data/catalog.json')
const source = await readJson('data/flowers.source.json')
const onDisk = await readJson('data/flowers.json')

const clone = (value) => JSON.parse(JSON.stringify(value))
const conditions = JSON.parse(
  await readFile(path.join(REPO_ROOT, 'data/flower-conditions.source.json'), 'utf8'),
)
const build = (overrides = {}) =>
  buildFlowers({ catalog, source, conditions, now: FIXED_NOW, ...overrides })
const rulesOf = (result) => result.errors.map((error) => error.rule)
const stripGeneratedAt = ({ generatedAt, ...rest }) => rest

test('builds 93 colors, 51 recipes and 14 families', () => {
  const result = build()
  assert.equal(result.ok, true, JSON.stringify(result.errors.slice(0, 3)))

  const { snapshot } = result
  assert.equal(snapshot.version, 1)
  assert.equal(snapshot.generatedAt, FIXED_NOW.toISOString())
  assert.equal(snapshot.sourceNote, SOURCE_NOTE)
  assert.equal(snapshot.colors.length, 93)
  assert.equal(snapshot.families.length, 14)

  const colors = snapshot.colors
  const colorById = new Map(colors.map((color) => [color.id, color]))
  const colorByName = new Map(colors.map((color) => [color.name, color]))

  // Tier totals: 42 base + 28 blue + 16 purple + 7 gold.
  const tierTotals = Object.fromEntries(
    TIER_ORDER.map((tier) => [tier, colors.filter((color) => color.tier === tier).length]),
  )
  assert.deepEqual(tierTotals, TIER_TOTALS)

  // Every family has the documented name and color count, and its tiers split
  // the colors exactly once, sorted by name inside each tier.
  const seenColorIds = new Set()
  for (const family of snapshot.families) {
    const expected = FAMILY_TABLE.find((entry) => entry.id === family.id)
    assert.ok(expected, `unknown family id ${family.id}`)
    assert.equal(family.name, expected.name)
    assert.equal(family.colorCount, expected.count)

    let familyColorCount = 0
    for (const tier of TIER_ORDER) {
      const names = []
      for (const colorId of family.tiers[tier]) {
        const color = colorById.get(colorId)
        assert.ok(color, `tier ${family.id}/${tier} references ${colorId}`)
        assert.equal(color.familyId, family.id)
        assert.equal(color.tier, tier)
        assert.equal(seenColorIds.has(colorId), false, `${colorId} listed twice`)
        seenColorIds.add(colorId)
        names.push(color.name)
        familyColorCount += 1
      }
      assert.deepEqual(names, [...names].sort(compareName), `${family.id}/${tier} not sorted`)
    }
    assert.equal(familyColorCount, expected.count)
  }
  assert.equal(seenColorIds.size, 93)

  // Families sort by colorCount desc, then name; colors by family, tier, name.
  for (let index = 1; index < snapshot.families.length; index += 1) {
    const previous = snapshot.families[index - 1]
    const current = snapshot.families[index]
    assert.ok(
      previous.colorCount > current.colorCount ||
        (previous.colorCount === current.colorCount && compareName(previous.name, current.name) <= 0),
      `${previous.id} must sort before ${current.id}`,
    )
  }
  const familyOrder = new Map(snapshot.families.map((family, index) => [family.id, index]))
  const tierOrder = new Map(TIER_ORDER.map((tier, index) => [tier, index]))
  for (let index = 1; index < colors.length; index += 1) {
    const previous = colors[index - 1]
    const current = colors[index]
    const delta =
      familyOrder.get(previous.familyId) - familyOrder.get(current.familyId) ||
      tierOrder.get(previous.tier) - tierOrder.get(current.tier) ||
      compareName(previous.name, current.name)
    assert.ok(delta <= 0, `${previous.name} must sort before ${current.name}`)
  }

  // Shapes, recipes and the quality ladder.
  let recipeCount = 0
  for (const color of colors) {
    for (const key of ['id', 'name', 'familyId', 'tier', 'quality', 'icon']) {
      assert.equal(typeof color[key], 'string', `${color.name}.${key}`)
      assert.ok(color[key].length > 0, `${color.name}.${key} is empty`)
    }
    assert.ok(TIER_ORDER.includes(color.tier), `${color.name} tier ${color.tier}`)
    assert.ok(color.id.startsWith('xinggu:'), `${color.name} id ${color.id}`)

    if (color.tier === 'base') {
      assert.equal(color.recipe, undefined, `${color.name} is base and must not have a recipe`)
      continue
    }

    recipeCount += 1
    assert.ok(color.recipe, `${color.name} is a hybrid and needs a recipe`)
    assert.equal(color.recipe.parents.length, 2)
    const parents = color.recipe.parents.map((parentId) => colorById.get(parentId))
    assert.ok(parents.every(Boolean), `${color.name} has unknown parents`)
    for (const parent of parents) assert.equal(parent.familyId, color.familyId)
    assert.equal(color.recipe.self, color.recipe.parents[0] === color.recipe.parents[1])
    assert.ok(compareName(parents[0].name, parents[1].name) <= 0, `${color.name} parents not sorted`)
    assert.equal(
      QUALITY_LEVEL[color.quality],
      Math.max(...parents.map((parent) => QUALITY_LEVEL[parent.quality])) + 1,
      `${color.name} must be exactly one tier above its parents`,
    )
  }
  assert.equal(recipeCount, 51)
  assert.equal(
    colors.filter((color) => color.recipe?.self).length,
    source.recipes.filter((recipe) => recipe.parents[0] === recipe.parents[1]).length,
  )

  // Names are verbatim catalog names.
  const catalogFlowers = catalog.items.filter(
    (item) => item.category === '植物' && item.subcategory === '花',
  )
  const catalogNameById = new Map(catalogFlowers.map((item) => [item.id, item.name]))
  for (const color of colors) {
    assert.equal(catalogNameById.get(color.id), color.name)
  }

  // Origin is copied from the 区域标签 fact and omitted when missing. In the
  // shipped snapshot six flowers lack it: the three base petunias plus three
  // petunia hybrids (the brief only counted the three base ones).
  const withoutOrigin = colors.filter((color) => !('origin' in color))
  assert.equal(withoutOrigin.length, 6)
  assert.equal(withoutOrigin.filter((color) => color.tier === 'base').length, 3)
  assert.ok(withoutOrigin.some((color) => color.name === '白矮牵牛'))
  assert.equal(colorByName.get('白矮牵牛').origin, undefined)
  assert.ok(!Object.prototype.hasOwnProperty.call(colorByName.get('白矮牵牛'), 'origin'))
  assert.equal(colorByName.get('白百合').origin, '禾夏')
})

test('committed data/flowers.json matches a fresh build', () => {
  const result = build()
  assert.equal(result.ok, true)
  assert.deepEqual(stripGeneratedAt(onDisk), stripGeneratedAt(result.snapshot))
  assert.equal(validateFlowers(onDisk).ok, true)
  assert.equal(onDisk.colors.length, 93)
  assert.equal(onDisk.families.length, 14)
})

test('rejects a recipe whose parent is not in the catalog', () => {
  const brokenSource = clone(source)
  brokenSource.recipes[0].parents[0] = '并不存在的花'
  const result = build({ source: brokenSource })
  assert.equal(result.ok, false)
  assert.ok(rulesOf(result).includes('recipes.unknown-name'))
})

test('rejects two recipes producing the same color', () => {
  const brokenSource = clone(source)
  brokenSource.recipes[1] = clone(brokenSource.recipes[0])
  const result = build({ source: brokenSource })
  assert.equal(result.ok, false)
  assert.ok(rulesOf(result).includes('recipes.duplicate-result'))
})

test('rejects a hybrid that is not one tier above its parents', () => {
  const brokenSource = clone(source)
  const target = brokenSource.recipes.find((recipe) => recipe.result === '黑绒百合')
  assert.ok(target)
  target.parents = ['白百合', '黄百合']
  const result = build({ source: brokenSource })
  assert.equal(result.ok, false)
  assert.deepEqual(rulesOf(result), ['recipes.quality-step'])
})

test('rejects a flower that maps to no known family', () => {
  const brokenCatalog = clone(catalog)
  const victim = brokenCatalog.items.find((item) => item.name === '白矮牵牛')
  victim.name = '白神秘花'
  const result = build({ catalog: brokenCatalog })
  assert.equal(result.ok, false)
  assert.ok(rulesOf(result).includes('flowers.family'))
})

test('rejects an incomplete recipe list', () => {
  const brokenSource = clone(source)
  brokenSource.recipes.pop()
  const result = build({ source: brokenSource })
  assert.equal(result.ok, false)
  assert.ok(rulesOf(result).includes('recipes.count'))
  assert.ok(rulesOf(result).includes('recipes.missing'))
})

test('validateFlowers rejects hand-edited snapshots', () => {
  const good = build().snapshot
  assert.equal(validateFlowers(good).ok, true)

  const wrongTier = clone(good)
  wrongTier.colors.find((color) => color.name === '白矮牵牛').tier = 'blue'
  const wrongTierCheck = validateFlowers(wrongTier)
  assert.equal(wrongTierCheck.ok, false)
  assert.ok(wrongTierCheck.errors.some((error) => error.rule === 'colors.tier-quality'))

  const recipeOnBase = clone(good)
  recipeOnBase.colors.find((color) => color.name === '白矮牵牛').recipe = {
    parents: ['xinggu:52076', 'xinggu:52079'],
    self: false,
  }
  const recipeOnBaseCheck = validateFlowers(recipeOnBase)
  assert.equal(recipeOnBaseCheck.ok, false)
  assert.ok(recipeOnBaseCheck.errors.some((error) => error.rule === 'colors.recipe-on-base'))

  const unknownParent = clone(good)
  unknownParent.colors.find((color) => color.name === '黑绒百合').recipe.parents = [
    'xinggu:50195',
    'xinggu:99999',
  ]
  const unknownParentCheck = validateFlowers(unknownParent)
  assert.equal(unknownParentCheck.ok, false)
  assert.ok(
    unknownParentCheck.errors.some((error) => error.rule === 'colors.recipe-parent-unknown'),
  )

  const unlisted = clone(good)
  unlisted.families.find((family) => family.id === 'lily').tiers.base.pop()
  const unlistedCheck = validateFlowers(unlisted)
  assert.equal(unlistedCheck.ok, false)
  assert.ok(unlistedCheck.errors.some((error) => error.rule === 'colors.tier-unlisted'))
  assert.ok(unlistedCheck.errors.some((error) => error.rule === 'families.colorCount'))
})
