import assert from 'node:assert/strict'
import test from 'node:test'

import { createCodexGameSource } from '../src/shared/codex-game-source.js'

const source = createCodexGameSource({
  gardening: {
    crops: [
      {
        seedId: 30212,
        seedName: '小麦种子',
        days: 1,
        sprout: '小麦苗',
        stageIds: [50154],
        variants: [{ plantId: 50156, plantName: '瘦小小麦株', fruitId: 30214, fruitName: '瘦小小麦' }],
      },
      {
        seedId: 30213,
        seedName: '番茄种子',
        sprout: '番茄苗、番茄苗',
        stageIds: [50161, 50162],
        variants: [],
      },
    ],
    chains: [
      {
        seedId: 30225,
        seedName: '苹果树种子',
        stages: [
          { id: 30225, name: '苹果树种子' },
          { id: 50260, name: '苹果树树苗' },
          { id: 50193, name: '苹果树' },
        ],
      },
    ],
    flowers: [],
    fertilizers: [{ itemId: 20080, name: '硕果累累肥' }],
    gathering: [],
  },
  materials: { 30031: { name: '树胶' } },
  meta: null,
})

test('resolves unique ids and reports ambiguous names without picking one', () => {
  assert.deepEqual(
    (({ status, id }) => ({ status, id }))(source.resolve('小麦种子')),
    { status: 'found', id: '30212' },
  )
  const ambiguous = source.resolve('番茄苗')
  assert.equal(ambiguous.status, 'ambiguous')
  assert.deepEqual(ambiguous.ids, ['50161', '50162'])
  assert.equal(source.resolve('树胶').id, '30031')
  assert.equal(source.resolve('硕果累累肥').id, '20080')
  assert.equal(source.resolve('不存在').status, 'not-found')
})

test('offers non-price fallback facts for crops, chains, and materials', () => {
  assert.deepEqual(source.fallbackFacts('30212'), [{ label: '成熟周期', value: '1天' }])
  assert.deepEqual(source.fallbackFacts('xinggu:30212'), [{ label: '成熟周期', value: '1天' }])
  assert.deepEqual(source.fallbackFacts('30225'), [
    { label: '生长阶段', value: '苹果树种子 → 苹果树树苗 → 苹果树' },
  ])
  assert.equal(source.fallbackFacts('30031').some((fact) => /价/.test(fact.label)), false)
})
