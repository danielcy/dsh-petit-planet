import assert from 'node:assert/strict'
import test from 'node:test'

import { CATEGORY_ALIASES, matchCodexProgress } from '../src/shared/codex-match.js'

/** Same shape and ids as data/catalog.json, plus a name that differs only in case. */
const CATALOG = [
  { id: '家具', name: '家具' },
  { id: '服饰', name: '服饰' },
  { id: '妆容', name: '妆容' },
  { id: '生物', name: '生物' },
  { id: '植物', name: '植物' },
  { id: '菜肴', name: '菜肴' },
  { id: '发型', name: '发型' },
  { id: '露卡果实', name: '露卡果实' },
  { id: '杂物', name: '杂物' },
  { id: '友邻', name: '友邻' },
]

test('matches by exact catalog name', () => {
  const result = matchCodexProgress([{ name: '家具', cur: 12, total: 887 }], CATALOG)

  assert.deepEqual(result, {
    byCategoryId: { 家具: { cur: 12, total: 887 } },
    unmatched: [],
  })
})

test('matches aliases such as 动物 / 鱼类 / 昆虫 → 生物', () => {
  const result = matchCodexProgress(
    [
      { name: '动物', cur: 10, total: 100 },
      { name: '鱼类', cur: 5, total: 50 },
      { name: '昆虫', cur: 1, total: 7 },
    ],
    CATALOG,
  )

  assert.deepEqual(result, {
    byCategoryId: { 生物: { cur: 16, total: 157 } },
    unmatched: [],
  })
})

test('tolerates surrounding whitespace and case differences', () => {
  const catalog = [
    { id: 'animals', name: 'Animals' },
    { id: 'fish', name: 'Fish' },
    { id: '生物', name: '生物' },
  ]

  const result = matchCodexProgress(
    [
      { name: '  ANIMALS  ', cur: 1, total: 2 },
      { name: '\tFish\n', cur: 3, total: 4 },
      { name: '  生物  ', cur: 5, total: 6 },
    ],
    catalog,
  )

  assert.deepEqual(result, {
    byCategoryId: {
      animals: { cur: 1, total: 2 },
      fish: { cur: 3, total: 4 },
      生物: { cur: 5, total: 6 },
    },
    unmatched: [],
  })
})

test('alias table covers the names the archive is known to use', () => {
  const required = {
    生物: ['动物', '鱼类', '昆虫', '生物'],
    植物: ['作物', '花卉', '植物'],
    菜肴: ['菜品', '食谱', '料理', '菜肴'],
    服饰: ['服装', '装扮', '服饰'],
    妆容: ['妆容'],
    露卡果实: ['果实', '露卡果实'],
    家具: ['家具'],
    发型: ['发型'],
    杂物: ['材料', '杂物'],
  }

  for (const [categoryId, names] of Object.entries(required)) {
    assert.deepEqual(CATEGORY_ALIASES[categoryId], names, `${categoryId} aliases`)
  }
})

test('every alias resolves to its own catalog category', () => {
  for (const [categoryId, aliases] of Object.entries(CATEGORY_ALIASES)) {
    for (const alias of aliases) {
      const result = matchCodexProgress([{ name: alias, cur: 1, total: 2 }], CATALOG)
      assert.deepEqual(result.byCategoryId, { [categoryId]: { cur: 1, total: 2 } }, `${alias} → ${categoryId}`)
      assert.deepEqual(result.unmatched, [], `${alias} should not be unmatched`)
    }
  }
})

test('reports names that match neither the catalog nor an alias, without inventing keys', () => {
  const result = matchCodexProgress(
    [
      { name: '神秘收藏', cur: 1, total: 2 },
      { name: '动物图鉴', cur: 3, total: 4 },
    ],
    CATALOG,
  )

  assert.deepEqual(result, {
    byCategoryId: {},
    unmatched: ['神秘收藏', '动物图鉴'],
  })
  assert.equal(Object.keys(result.byCategoryId).length, 0)
})

test('returns empty results for missing or empty inputs', () => {
  assert.deepEqual(matchCodexProgress(undefined, undefined), { byCategoryId: {}, unmatched: [] })
  assert.deepEqual(matchCodexProgress(undefined, CATALOG), { byCategoryId: {}, unmatched: [] })
  assert.deepEqual(matchCodexProgress([], CATALOG), { byCategoryId: {}, unmatched: [] })
})

test('sums counters when several codex entries hit the same category', () => {
  const result = matchCodexProgress(
    [
      { name: '动物', cur: 1, total: 2 },
      { name: '生物', cur: 3, total: 4 },
      { name: '鱼类', cur: 0, total: 5 },
      { name: '家具', cur: 7, total: 8 },
    ],
    CATALOG,
  )

  assert.deepEqual(result, {
    byCategoryId: {
      生物: { cur: 4, total: 11 },
      家具: { cur: 7, total: 8 },
    },
    unmatched: [],
  })
})

test('treats non-finite and non-numeric counters as zero', () => {
  const result = matchCodexProgress(
    [
      { name: '家具', cur: Number.NaN, total: Number.POSITIVE_INFINITY },
      { name: '服饰', cur: '12', total: undefined },
      { name: '发型', cur: null, total: 30 },
    ],
    CATALOG,
  )

  assert.deepEqual(result, {
    byCategoryId: {
      家具: { cur: 0, total: 0 },
      服饰: { cur: 0, total: 0 },
      发型: { cur: 0, total: 30 },
    },
    unmatched: [],
  })
})

test('does not mutate inputs and survives malformed entries', () => {
  const codex = Object.freeze([Object.freeze({ name: ' 动物 ', cur: 1, total: 2 })])
  const catalog = Object.freeze([Object.freeze({ id: '生物', name: '生物' })])

  assert.doesNotThrow(() => matchCodexProgress(codex, catalog))
  assert.deepEqual(codex, [{ name: ' 动物 ', cur: 1, total: 2 }])
  assert.deepEqual(catalog, [{ id: '生物', name: '生物' }])

  assert.deepEqual(matchCodexProgress([null, undefined, 42, { name: null }], null), {
    byCategoryId: {},
    unmatched: [],
  })
})
