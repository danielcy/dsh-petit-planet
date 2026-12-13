import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  EXPECTED_FAMILY_COUNT,
  TIER_LABELS,
  TIERS,
  chainFor,
  recipesForFamily,
  resultOfPair,
  tierOf,
  validateFlowers,
} from '../src/shared/flower-guide.js'

/**
 * Two species, three colors each. Lily has a plain two-step chain
 * (white × white → blue, white × blue → purple); rose has a cross-tier chain
 * (yellow × yellow → blue, blue × yellow → gold, skipping purple).
 */
function makeFixture() {
  return {
    families: [
      {
        id: 'lily',
        name: '百合',
        colorCount: 3,
        tiers: { base: ['xinggu:1'], blue: ['xinggu:2'], purple: ['xinggu:3'], gold: [] },
      },
      {
        id: 'rose',
        name: '月季',
        colorCount: 3,
        tiers: { base: ['xinggu:4'], blue: ['xinggu:5'], purple: [], gold: ['xinggu:6'] },
      },
    ],
    colors: [
      makeColor('xinggu:1', '白百合', 'lily', 'base', '白色'),
      makeColor('xinggu:2', '蓝百合', 'lily', 'blue', '蓝色', {
        parents: ['xinggu:1', 'xinggu:1'],
        self: true,
      }),
      makeColor('xinggu:3', '紫百合', 'lily', 'purple', '紫色', {
        parents: ['xinggu:1', 'xinggu:2'],
        self: false,
      }),
      makeColor('xinggu:4', '黄月季', 'rose', 'base', '白色'),
      makeColor('xinggu:5', '蓝月季', 'rose', 'blue', '蓝色', {
        parents: ['xinggu:4', 'xinggu:4'],
        self: true,
      }),
      makeColor('xinggu:6', '金月季', 'rose', 'gold', '金色', {
        parents: ['xinggu:5', 'xinggu:4'],
        self: false,
      }),
    ],
  }
}

function makeColor(id, name, familyId, tier, quality, recipe) {
  return {
    id,
    name,
    familyId,
    tier,
    quality,
    icon: `https://example.test/${id.replace(':', '-')}.png`,
    ...(recipe ? { recipe } : {}),
  }
}

/** Linear chain: each level crosses the previous level with the base color. */
function makeLinearChain(depth) {
  const colors = [makeColor('depth:0', '深0', 'deep', 'base', '白色')]
  const blue = []
  for (let index = 1; index <= depth; index += 1) {
    const previous = `depth:${index - 1}`
    const id = `depth:${index}`
    colors.push(makeColor(id, `深${index}`, 'deep', 'blue', '蓝色', { parents: [previous, 'depth:0'], self: false }))
    blue.push(id)
  }
  return {
    families: [
      {
        id: 'deep',
        name: '深链',
        colorCount: depth + 1,
        tiers: { base: ['depth:0'], blue, purple: [], gold: [] },
      },
    ],
    colors,
  }
}

/**
 * Non-base self-crosses: 白 → (白 × 白) 蓝 → (蓝 × 蓝) 紫, plus the ordinary
 * cross 紫 × 蓝 → 金 whose parent chain already contains 蓝. Before dedupe the
 * merged chains repeated 蓝 once for every self-cross above it.
 */
function makeNonBaseSelfCrossFixture() {
  return {
    families: [
      {
        id: 'self',
        name: '自交',
        colorCount: 4,
        tiers: { base: ['self:1'], blue: ['self:2'], purple: ['self:3'], gold: ['self:4'] },
      },
    ],
    colors: [
      makeColor('self:1', '自白', 'self', 'base', '白色'),
      makeColor('self:2', '自蓝', 'self', 'blue', '蓝色', { parents: ['self:1', 'self:1'], self: true }),
      makeColor('self:3', '自紫', 'self', 'purple', '紫色', { parents: ['self:2', 'self:2'], self: true }),
      makeColor('self:4', '自金', 'self', 'gold', '金色', { parents: ['self:3', 'self:2'], self: false }),
    ],
  }
}

test('tierOf maps the four catalog qualities and rejects unknown values', () => {
  assert.deepEqual(TIERS, ['base', 'blue', 'purple', 'gold'])
  assert.deepEqual(TIER_LABELS, { base: '基础色', blue: '蓝色', purple: '紫色', gold: '金色' })

  assert.equal(tierOf('白色'), 'base')
  assert.equal(tierOf('蓝色'), 'blue')
  assert.equal(tierOf('紫色'), 'purple')
  assert.equal(tierOf('金色'), 'gold')
  assert.equal(tierOf(' 金色 '), 'gold')

  assert.equal(tierOf('红色'), null)
  assert.equal(tierOf(''), null)
  assert.equal(tierOf(undefined), null)
  assert.equal(tierOf(null), null)
  assert.equal(tierOf(1), null)
})

test('recipesForFamily sorts by result tier then name and marks self-crosses', () => {
  const lily = recipesForFamily(makeFixture(), 'lily')

  assert.deepEqual(lily.map((entry) => entry.color.name), ['蓝百合', '紫百合'])
  assert.deepEqual(lily.map((entry) => entry.self), [true, false])
  assert.deepEqual(lily[0].parents.map((parent) => parent.id), ['xinggu:1', 'xinggu:1'])
  assert.deepEqual(lily[1].parents.map((parent) => parent.name), ['白百合', '蓝百合'])
  assert.equal(lily[0].parents[0].icon, 'https://example.test/xinggu-1.png')

  // 蓝月季 sorts before 金月季 because blue < gold, even though 金 < 蓝 by name.
  const rose = recipesForFamily(makeFixture(), 'rose')
  assert.deepEqual(rose.map((entry) => entry.color.name), ['蓝月季', '金月季'])
  assert.deepEqual(rose.map((entry) => entry.color.tier), ['blue', 'gold'])

  // Two recipes on the same tier sort by Chinese name (黑 < 星), not insertion order.
  const sameTier = {
    families: [
      {
        id: 'tone',
        name: '同层',
        colorCount: 4,
        tiers: { base: ['tone:1', 'tone:2'], blue: [], purple: [], gold: ['tone:3', 'tone:4'] },
      },
    ],
    colors: [
      makeColor('tone:1', '同白一', 'tone', 'base', '白色'),
      makeColor('tone:2', '同白二', 'tone', 'base', '白色'),
      makeColor('tone:3', '星金', 'tone', 'gold', '金色', { parents: ['tone:1', 'tone:2'], self: false }),
      makeColor('tone:4', '黑金', 'tone', 'gold', '金色', { parents: ['tone:1', 'tone:1'], self: true }),
    ],
  }
  assert.deepEqual(
    recipesForFamily(sameTier, 'tone').map((entry) => entry.color.name),
    ['黑金', '星金'],
  )

  assert.deepEqual(recipesForFamily(makeFixture(), 'missing'), [])
})

test('chainFor returns steps from base colors, empty for a base target', () => {
  const fixture = makeFixture()

  const purple = chainFor(fixture, 'xinggu:3')
  assert.equal(purple.color.name, '紫百合')
  assert.equal(purple.steps.length, 2)
  assert.deepEqual(
    purple.steps.map((step) => step.result.name),
    ['蓝百合', '紫百合'],
  )
  assert.deepEqual(purple.steps[0].parents.map((parent) => parent.tier), ['base', 'base'])
  assert.deepEqual(purple.steps[1].parents.map((parent) => parent.name), ['白百合', '蓝百合'])

  // Cross-tier chain, resolved by Chinese name.
  const gold = chainFor(fixture, '金月季')
  assert.equal(gold.steps.length, 2)
  assert.deepEqual(
    gold.steps.map((step) => step.result.name),
    ['蓝月季', '金月季'],
  )
  assert.deepEqual(gold.steps[0].parents.map((parent) => parent.tier), ['base', 'base'])

  const base = chainFor(fixture, 'xinggu:1')
  assert.equal(base.color.name, '白百合')
  assert.deepEqual(base.steps, [])

  assert.equal(chainFor(fixture, 'xinggu:missing'), null)
  assert.equal(chainFor(fixture, '不存在'), null)
  assert.equal(chainFor(undefined, 'xinggu:1'), null)
})

test('chainFor lists every step once when a parent is a non-base self-cross', () => {
  const fixture = makeNonBaseSelfCrossFixture()

  const purple = chainFor(fixture, '自紫')
  assert.equal(purple.steps.length, 2)
  assert.deepEqual(
    purple.steps.map((step) => step.result.name),
    ['自蓝', '自紫'],
  )

  // Ordinary cross whose parent chain (自紫) already contains the other parent (自蓝).
  const gold = chainFor(fixture, '自金')
  assert.equal(gold.steps.length, 3)
  assert.deepEqual(
    gold.steps.map((step) => step.result.name),
    ['自蓝', '自紫', '自金'],
  )

  for (const chain of [purple, gold]) {
    const ids = chain.steps.map((step) => step.result.id)
    assert.equal(new Set(ids).size, ids.length, `${chain.color.name} 的培育链含重复步骤`)
  }
})

test('chainFor survives cycles and rejects chains longer than eight steps', () => {
  const cyclic = {
    families: [
      {
        id: 'loop',
        name: '循环',
        colorCount: 2,
        tiers: { base: [], blue: ['loop:1', 'loop:2'], purple: [], gold: [] },
      },
    ],
    colors: [
      makeColor('loop:1', '循环甲', 'loop', 'blue', '蓝色', { parents: ['loop:2', 'loop:2'], self: true }),
      makeColor('loop:2', '循环乙', 'loop', 'blue', '蓝色', { parents: ['loop:1', 'loop:1'], self: true }),
    ],
  }
  assert.equal(chainFor(cyclic, '循环甲'), null)

  assert.equal(chainFor(makeLinearChain(8), 'depth:8').steps.length, 8)
  assert.equal(chainFor(makeLinearChain(9), 'depth:9'), null)
})

test('resultOfPair is order-independent and misses unknown parents', () => {
  const fixture = makeFixture()

  assert.equal(resultOfPair(fixture, 'xinggu:1', 'xinggu:1')?.name, '蓝百合')
  assert.equal(resultOfPair(fixture, 'xinggu:1', 'xinggu:2')?.name, '紫百合')
  assert.equal(resultOfPair(fixture, 'xinggu:2', 'xinggu:1')?.name, '紫百合')
  assert.equal(resultOfPair(fixture, '白百合', '蓝百合')?.id, 'xinggu:3')
  assert.equal(resultOfPair(fixture, 'xinggu:4', 'xinggu:5')?.name, '金月季')
  assert.equal(resultOfPair(fixture, 'xinggu:5', 'xinggu:4')?.name, '金月季')

  assert.equal(resultOfPair(fixture, 'xinggu:1', 'xinggu:4'), null)
  assert.equal(resultOfPair(fixture, 'xinggu:1', 'xinggu:missing'), null)
  assert.equal(resultOfPair(undefined, 'xinggu:1', 'xinggu:1'), null)
})

test('validateFlowers accepts the fixture and names each broken rule', () => {
  // Default is the real fourteen-species catalog; fixtures must opt out by count or `null`.
  const defaultCount = validateFlowers(makeFixture())
  assert.equal(defaultCount.ok, false)
  assert.ok(defaultCount.errors.some((message) => message.includes(`花种数量应为 ${EXPECTED_FAMILY_COUNT}`)))

  assert.deepEqual(validateFlowers(makeFixture(), { expectedFamilies: 2 }), { ok: true, errors: [] })
  assert.deepEqual(validateFlowers(makeFixture(), { expectedFamilies: null }), { ok: true, errors: [] })

  // A parent may be declared after the color that uses it.
  const reordered = makeFixture()
  reordered.colors.reverse()
  assert.deepEqual(validateFlowers(reordered, { expectedFamilies: 2 }), { ok: true, errors: [] })

  const wrongQuality = makeFixture()
  wrongQuality.colors.find((color) => color.id === 'xinggu:2').quality = '白色'
  const qualityResult = validateFlowers(wrongQuality, { expectedFamilies: 2 })
  assert.equal(qualityResult.ok, false)
  assert.ok(qualityResult.errors.some((message) => message.includes('蓝百合') && message.includes('不一致')))

  const missingParent = makeFixture()
  missingParent.colors.find((color) => color.id === 'xinggu:3').recipe.parents[1] = 'xinggu:missing'
  const parentResult = validateFlowers(missingParent, { expectedFamilies: 2 })
  assert.equal(parentResult.ok, false)
  assert.ok(parentResult.errors.some((message) => message.includes('紫百合') && message.includes('xinggu:missing')))

  const wrongCount = makeFixture()
  wrongCount.families.find((family) => family.id === 'lily').colorCount = 99
  const countResult = validateFlowers(wrongCount, { expectedFamilies: 2 })
  assert.equal(countResult.ok, false)
  assert.ok(countResult.errors.some((message) => message.includes('百合') && message.includes('colorCount')))

  const duplicateRecipe = makeFixture()
  duplicateRecipe.colors.push(
    makeColor('xinggu:7', '青百合', 'lily', 'blue', '蓝色', {
      parents: ['xinggu:1', 'xinggu:1'],
      self: true,
    }),
  )
  const duplicateResult = validateFlowers(duplicateRecipe, { expectedFamilies: 2 })
  assert.equal(duplicateResult.ok, false)
  assert.ok(duplicateResult.errors.some((message) => message.includes('配方冲突')))

  const wrongFamilyCount = validateFlowers(makeFixture(), { expectedFamilies: EXPECTED_FAMILY_COUNT })
  assert.equal(wrongFamilyCount.ok, false)
  assert.ok(wrongFamilyCount.errors.some((message) => message.includes(String(EXPECTED_FAMILY_COUNT))))
})

test('validateFlowers rejects tier ids and labels in quality', () => {
  // tierOf stays tolerant for callers, but the snapshot contract only accepts names.
  assert.equal(tierOf('blue'), 'blue')

  for (const [alias, colorId] of [
    ['blue', 'xinggu:2'],
    ['基础色', 'xinggu:1'],
  ]) {
    const fixture = makeFixture()
    fixture.colors.find((color) => color.id === colorId).quality = alias
    const result = validateFlowers(fixture, { expectedFamilies: 2 })
    assert.equal(result.ok, false, `quality「${alias}」应被拒绝`)
    assert.ok(
      result.errors.some((message) => message.includes(`品质「${alias}」`)),
      result.errors.join('; '),
    )
  }
})

test('real snapshot: 93 colors / 51 recipes, every cross-bred color reaches a base pair', async (context) => {
  let snapshot
  try {
    snapshot = JSON.parse(await readFile(new URL('../data/flowers.json', import.meta.url), 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') {
      context.skip('data/flowers.json 尚未生成（t1 并行），跳过全量断言')
      return
    }
    throw error
  }

  assert.equal(snapshot.colors.length, 93)
  assert.equal(snapshot.colors.filter((color) => color.recipe).length, 51)

  // No options: the real catalog must satisfy the default fourteen-family contract.
  const validation = validateFlowers(snapshot)
  assert.equal(validation.ok, true, validation.errors.join('\n'))

  for (const color of snapshot.colors.filter((entry) => entry.recipe)) {
    const chain = chainFor(snapshot, color.id)
    assert.ok(chain, `${color.name} 应有培育链`)
    assert.ok(chain.steps.length > 0, `${color.name} 的培育链不应为空`)
    assert.ok(chain.steps.length <= 8, `${color.name} 的培育链超过 8 步`)
    const ids = chain.steps.map((step) => step.result.id)
    assert.equal(new Set(ids).size, ids.length, `${color.name} 的培育链含重复步骤`)
    assert.deepEqual(
      chain.steps[0].parents.map((parent) => parent.tier),
      ['base', 'base'],
      `${color.name} 的培育链第一步不是两个基础色`,
    )
  }

  // 紫霞百合 × 紫霞百合 (itself base × base) → 黑绒百合: exactly two distinct steps.
  const blackVelvet = chainFor(snapshot, '黑绒百合')
  assert.ok(blackVelvet, '黑绒百合 应有培育链')
  assert.equal(blackVelvet.steps.length, 2)
  assert.deepEqual(
    blackVelvet.steps.map((step) => step.result.name),
    ['紫霞百合', '黑绒百合'],
  )

  // Same-tier recipes inside every family stay ordered by Chinese name.
  for (const family of snapshot.families) {
    const recipes = recipesForFamily(snapshot, family.id)
    for (const tier of TIERS) {
      const names = recipes.filter((entry) => entry.color.tier === tier).map((entry) => entry.color.name)
      for (let index = 1; index < names.length; index += 1) {
        assert.ok(
          names[index - 1].localeCompare(names[index], 'zh') <= 0,
          `${family.name}/${tier} 未按名称排序：${names[index - 1]} > ${names[index]}`,
        )
      }
    }
  }
})
