import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CodexInventoryError,
  buildInventoryGaps,
  normalizeInventorySnapshot,
} from '../src/shared/codex-inventory.js'

const inventory = {
  schema: 1,
  source: 'BWIKI 测试清单',
  sourceUrl: 'https://wiki.biligame.com/xbgd/条目索引',
  fetchedAt: '2026-12-16T09:00:00.000Z',
  groups: [
    {
      name: '植物',
      pageTitle: '植物筛选',
      url: 'https://wiki.biligame.com/xbgd/植物筛选',
      titles: ['小麦', '粉月季', '神秘植物', '小麦'],
    },
    {
      name: '服饰',
      pageTitle: '服饰筛选',
      url: 'https://wiki.biligame.com/xbgd/服饰筛选',
      titles: ['牛仔裤'],
    },
  ],
}

test('normalizes groups, drops duplicate members, and keeps source metadata', () => {
  const snapshot = normalizeInventorySnapshot(inventory)
  assert.equal(snapshot.groups.length, 2)
  assert.deepEqual(snapshot.groups[0].titles, ['小麦', '粉月季', '神秘植物'])
  assert.equal(snapshot.groups[0].pageTitle, '植物筛选')
  assert.equal(snapshot.fetchedAt, '2026-12-16T09:00:00.000Z')
})

test('rejects malformed inventory snapshots', () => {
  assert.throws(
    () => normalizeInventorySnapshot({ schema: 2, groups: [] }),
    CodexInventoryError,
  )
  assert.throws(
    () => normalizeInventorySnapshot({ schema: 1, groups: [{ name: '植物', titles: '小麦' }] }),
    CodexInventoryError,
  )
})

test('computes missing members by name, alias, and neighbor name', () => {
  const gaps = buildInventoryGaps({
    inventory,
    items: [
      { name: '小麦', aliases: [] },
      { name: '粉月季改名', aliases: ['粉月季'] },
    ],
    neighbors: [{ name: '牛仔裤' }],
  })
  assert.deepEqual(gaps.groups.map((group) => [group.name, group.total, group.found, group.missing]), [
    ['植物', 3, 2, ['神秘植物']],
    ['服饰', 1, 1, []],
  ])
  assert.deepEqual(gaps.totals, { total: 4, found: 3, missing: 1 })
})
