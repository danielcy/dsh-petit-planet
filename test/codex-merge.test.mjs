import assert from 'node:assert/strict'
import test from 'node:test'

import {
  applyBwikiPatchToItem,
  mergeCodexFacts,
  mergeCodexItems,
  recomputeCodexCategories,
} from '../src/shared/codex-merge.js'

test('merges facts with BWIKI priority and game fallback only when missing', () => {
  const merged = mergeCodexFacts(
    [
      { label: '获取方式', value: '本地' },
      { label: '用途', value: '横版果实' },
    ],
    [
      { label: '获取方式', value: '格连商店购买' },
      { label: '稀有度', value: '1' },
    ],
    [
      { label: '成熟周期', value: '1天' },
      { label: '获取方式', value: '游戏数据' },
    ],
  )
  assert.deepEqual(merged.facts, [
    { label: '获取方式', value: '格连商店购买' },
    { label: '用途', value: '横版果实' },
    { label: '稀有度', value: '1' },
    { label: '成熟周期', value: '1天' },
  ])
  assert.deepEqual(merged.overwritten, ['获取方式'])
})

test('applies a rename and keeps non-empty local values when BWIKI is blank', () => {
  const result = applyBwikiPatchToItem(
    {
      id: 'xinggu:1',
      name: '旧名',
      description: '本地描述',
      icon: 'https://example.test/old.png',
      facts: [{ label: '用途', value: '本地' }],
    },
    {
      name: '新名',
      description: '',
      icon: '',
      purchasePrice: { amount: 30, currency: '万象礼券' },
      facts: [{ label: '用途', value: 'BWIKI' }],
    },
    [{ label: '成熟周期', value: '1天' }],
  )
  assert.equal(result.item.name, '新名')
  assert.deepEqual(result.item.aliases, ['旧名'])
  assert.equal(result.item.description, '本地描述')
  assert.equal(result.item.icon, 'https://example.test/old.png')
  assert.deepEqual(result.item.purchasePrice, { amount: 30, currency: '万象礼券' })
  assert.deepEqual(result.item.facts, [
    { label: '用途', value: 'BWIKI' },
    { label: '成熟周期', value: '1天' },
  ])
})

test('merges new and existing items and records every kind of gap', () => {
  const baseItems = [
    {
      id: 'xinggu:30215',
      name: '小麦',
      category: '植物',
      subcategory: '作物',
      quality: '蓝色',
      qualityLevel: 1,
      icon: 'old',
      description: '旧描述',
      facts: [{ label: '用途', value: '横版果实' }],
    },
  ]
  const baseCategories = [
    {
      id: '植物',
      name: '植物',
      count: 1,
      subcategories: [{ id: '作物', name: '作物', count: 1 }],
    },
    { id: '友邻', name: '友邻', count: 0, subcategories: [] },
  ]
  const gameSource = {
    resolve(title) {
      if (title === '小麦种子') {
        return { status: 'found', id: '30212', ids: ['30212'], candidates: [] }
      }
      if (title === '卷心菜苗') {
        return {
          status: 'ambiguous',
          id: null,
          ids: ['120072', '120073'],
          candidates: [],
        }
      }
      return { status: 'not-found', id: null, ids: [], candidates: [] }
    },
    fallbackFacts(id) {
      return id === '30212' ? [{ label: '成熟周期', value: '1天' }] : []
    },
  }
  const pages = [
    {
      title: '小麦',
      content: '{{植物\n|类别=作物\n|描述=新描述\n|购买价=万象礼券*30\n|售价=12\n}}',
    },
    {
      title: '小麦种子',
      content: '{{植物\n|类别=种子\n|描述=种子描述\n|售价=1\n}}',
    },
    { title: '卷心菜苗', content: '{{植物\n|类别=植株\n}}' },
    { title: '肥料桶', content: '{{植物\n|类别=肥料\n}}' },
  ]

  const merged = mergeCodexItems({
    baseItems,
    baseCategories,
    bwikiPages: pages,
    gameSource,
    source: { label: 'test', fetchedAt: '2026-12-16T00:00:00.000Z' },
  })

  const wheat = merged.items.find((item) => item.id === 'xinggu:30215')
  assert.equal(wheat.description, '新描述')
  assert.deepEqual(wheat.purchasePrice, { amount: 30, currency: '万象礼券' })
  assert.equal(wheat.category, '植物')

  const seed = merged.items.find((item) => item.id === 'xinggu:30212')
  assert.equal(seed.name, '小麦种子')
  assert.equal(seed.category, '种植材料')
  assert.equal(seed.subcategory, '种子')
  assert.equal(seed.quality, '')
  assert.equal(seed.qualityLevel, null)
  assert.deepEqual(seed.sellPrice, { amount: 1, currency: '碎钱' })
  assert.deepEqual(seed.facts.find((fact) => fact.label === '成熟周期'), {
    label: '成熟周期',
    value: '1天',
  })

  assert.equal(merged.records.length, 2)
  assert.equal(merged.gaps.ambiguousItems[0].title, '卷心菜苗')
  assert.deepEqual(merged.gaps.ambiguousItems[0].ids, ['120072', '120073'])
  assert.ok(merged.gaps.missingItems.some((entry) => entry.title === '肥料桶'))
  assert.ok(merged.gaps.priceMissing.some((entry) => entry.title === '小麦种子'))
  assert.equal(merged.gaps.idConflicts.length, 0)
  const categories = recomputeCodexCategories(baseCategories, merged.items, 0)
  assert.deepEqual(
    categories.map((category) => category.id),
    ['植物', '种植材料', '友邻'],
  )
  assert.equal(
    categories.find((category) => category.id === '种植材料').subcategories[0].count,
    1,
  )
})
