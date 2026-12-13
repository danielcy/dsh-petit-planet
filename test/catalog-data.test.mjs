// External-behaviour checks for the committed 图鉴 snapshot (data/catalog.json).
// Run with: node --test test/catalog-data.test.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const catalog = JSON.parse(
  await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'),
)

const EXPECTED_CATEGORIES = [
  ['家具', 887],
  ['服饰', 590],
  ['生物', 317],
  ['植物', 202],
  ['菜肴', 121],
  ['发型', 30],
  ['露卡果实', 23],
  ['杂物', 16],
  ['友邻', 12],
]

const categoryIds = new Set(EXPECTED_CATEGORIES.map(([id]) => id))
const itemCategories = new Set(EXPECTED_CATEGORIES.slice(0, 8).map(([id]) => id))

test('九个分类按固定顺序排列，且计数正确', () => {
  assert.equal(catalog.categories.length, 9)
  assert.deepEqual(
    catalog.categories.map((category) => category.id),
    EXPECTED_CATEGORIES.map(([id]) => id),
  )
  assert.equal(catalog.categories[0].id, '家具')
  assert.equal(catalog.categories.at(-1).id, '友邻')

  for (const [id, count] of EXPECTED_CATEGORIES) {
    const category = catalog.categories.find((entry) => entry.id === id)
    assert.ok(category, `缺少分类 ${id}`)
    assert.equal(category.name, id)
    assert.equal(category.count, count, `${id} 计数不符`)
    assert.ok(Array.isArray(category.subcategories), `${id} 缺少 subcategories`)
  }
})

test('items 共 2186 条且 id 全局唯一', () => {
  assert.equal(catalog.items.length, 2186)

  const seen = new Set()
  for (const item of catalog.items) {
    assert.equal(typeof item.id, 'string')
    assert.ok(item.id.length > 0, 'item.id 不能为空')
    assert.ok(!seen.has(item.id), `重复 item.id: ${item.id}`)
    seen.add(item.id)
  }
})

test('每条 item 都带必需字段，分类在九个分类之内', () => {
  for (const item of catalog.items) {
    assert.ok(typeof item.name === 'string' && item.name.trim().length > 0, `缺 name: ${item.id}`)
    assert.ok(typeof item.category === 'string' && item.category.length > 0, `缺 category: ${item.id}`)
    assert.ok(categoryIds.has(item.category), `未知分类: ${item.id} -> ${item.category}`)
    assert.ok(itemCategories.has(item.category), `友邻不应出现在 items: ${item.id}`)

    assert.ok(Object.hasOwn(item, 'icon'), `缺 icon 字段: ${item.id}`)
    assert.equal(typeof item.icon, 'string', `icon 类型错误: ${item.id}`)
    assert.ok(Object.hasOwn(item, 'description'), `缺 description 字段: ${item.id}`)
    assert.equal(typeof item.description, 'string', `description 类型错误: ${item.id}`)

    assert.equal(typeof item.subcategory, 'string')
    assert.equal(typeof item.quality, 'string')
    assert.ok(Number.isInteger(item.qualityLevel), `qualityLevel 应为整数: ${item.id}`)
    assert.ok(Array.isArray(item.facts), `facts 应为数组: ${item.id}`)
  }
})

test('子类计数之和等于分类计数，且覆盖 items 的子类', () => {
  for (const category of catalog.categories) {
    if (category.id === '友邻') {
      assert.deepEqual(category.subcategories, [])
      continue
    }

    const sum = category.subcategories.reduce((total, sub) => total + sub.count, 0)
    assert.equal(sum, category.count, `${category.id} 子类计数之和与分类计数不符`)
    assert.ok(category.subcategories.length > 0, `${category.id} 缺少子类`)

    const subIds = new Set()
    for (const sub of category.subcategories) {
      assert.equal(sub.id, sub.name)
      assert.ok(Number.isInteger(sub.count) && sub.count > 0)
      assert.ok(!subIds.has(sub.id), `重复子类: ${category.id}/${sub.id}`)
      subIds.add(sub.id)
    }

    for (const item of catalog.items) {
      if (item.category === category.id) {
        assert.ok(subIds.has(item.subcategory), `item 子类未登记: ${item.id} -> ${item.subcategory}`)
      }
    }
  }
})

test('neighbors 共 12 条，id 唯一且必填字段齐全', () => {
  assert.equal(catalog.neighbors.length, 12)

  const seen = new Set()
  for (const neighbor of catalog.neighbors) {
    assert.equal(typeof neighbor.id, 'string')
    assert.ok(neighbor.id.length > 0)
    assert.ok(!seen.has(neighbor.id), `重复 neighbor.id: ${neighbor.id}`)
    seen.add(neighbor.id)

    assert.ok(
      typeof neighbor.name === 'string' && neighbor.name.trim().length > 0,
      `缺 name: ${neighbor.id}`,
    )
    assert.ok(
      typeof neighbor.avatar === 'string' && neighbor.avatar.length > 0,
      `缺 avatar: ${neighbor.id}`,
    )
    assert.ok(Array.isArray(neighbor.likes), `likes 应为数组: ${neighbor.id}`)
  }
})
