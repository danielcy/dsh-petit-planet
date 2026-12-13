// Snapshot checks for the 生长过程 index (data/growth.json).
// Run with: node --test test/growth-data.test.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))

const growth = await read('../data/growth.json')
const flowers = await read('../data/flowers.json')
const catalog = await read('../data/catalog.json')
const source = await read('../data/growth.source.json')

test('覆盖全部 93 个花色，且与图鉴条目一一对应', () => {
  const entries = Object.entries(growth.entries)
  assert.equal(entries.length, 93)
  const catalogIds = new Set(catalog.items.map((item) => item.id))
  for (const [id] of entries) assert.ok(catalogIds.has(id), `${id} 不在图鉴里`)
  for (const color of flowers.colors) assert.ok(growth.entries[color.id], `${color.name} 缺生长信息`)
})

test('42 个基础色分成 21 个星球花 + 21 个星海花，51 个杂交色独立', () => {
  assert.deepEqual(growth.stats, { entries: 93, seed: 21, islet: 21, hybrid: 51, families: 14 })
  for (const color of flowers.colors) {
    const entry = growth.entries[color.id]
    assert.equal(entry.source, color.tier === 'base' ? entry.source : 'hybrid')
    if (color.tier !== 'base') assert.equal(entry.maturityDays, 1, `${color.name} 杂交应 1 天`)
  }
})

test('生长阶段随来源不同：杂交色从花苞开始，基础色从种子开始', () => {
  const hybrid = growth.entries['xinggu:56202'] ?? Object.values(growth.entries).find((e) => e.source === 'hybrid')
  assert.equal(hybrid.source, 'hybrid')
  assert.deepEqual(hybrid.stages, ['花苞', '花株'])
  assert.equal(hybrid.maturityDays, 1)

  const seed = Object.values(growth.entries).find((e) => e.source === 'seed')
  assert.deepEqual(seed.stages, ['种子', '花苗', '花苞', '花株'])
  assert.equal(seed.maturityDays, 2)

  const islet = Object.values(growth.entries).find((e) => e.source === 'islet')
  assert.deepEqual(islet.stages, ['种子', '花苗', '花苞', '花株'])
  assert.equal(islet.maturityDays, 2)
  assert.equal(islet.harvest, '采摘')
})

test('每个花族都有来源规则，且星球花说明包含格连商店', () => {
  for (const family of flowers.families) {
    const rule = source.families[family.id]
    assert.ok(rule, `${family.name} 缺来源规则`)
    assert.ok(['seed', 'islet'].includes(rule.source))
    if (rule.source === 'seed') assert.match(rule.note, /格连商店/)
    else assert.match(rule.note, /星海/)
  }
  assert.equal(growth.entries['xinggu:52070']?.note.includes('沐雪季'), true, '冰凌花应注明沐雪季限定')
})
