// External-behaviour checks for the committed 图鉴 snapshot (data/catalog.json).
// Run with: node --test test/catalog-data.test.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const catalog = JSON.parse(
  await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'),
)
const gaps = JSON.parse(
  await readFile(new URL('../data/codex-gaps.json', import.meta.url), 'utf8'),
)

const EXPECTED_CATEGORIES = [
  ['家具', 1030],
  ['服饰', 650],
  ['妆容', 33],
  ['发型', 31],
  ['生物', 317],
  ['植物', 276],
  ['菜肴', 160],
  ['露卡果实', 23],
  ['杂物', 24],
  ['种植材料', 489],
  ['友邻', 18],
]

const categoryIds = new Set(EXPECTED_CATEGORIES.map(([id]) => id))
const itemCategories = new Set(EXPECTED_CATEGORIES.slice(0, 10).map(([id]) => id))

test('十一个分类按固定顺序排列，且计数正确', () => {
  assert.equal(catalog.categories.length, 11)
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

test('items 共 3033 条且 id 全局唯一', () => {
  assert.equal(catalog.items.length, 3033)

  const seen = new Set()
  for (const item of catalog.items) {
    assert.equal(typeof item.id, 'string')
    assert.ok(item.id.length > 0, 'item.id 不能为空')
    assert.ok(!seen.has(item.id), `重复 item.id: ${item.id}`)
    seen.add(item.id)
  }
})

test('每条 item 都带必需字段，分类在物品分类之内', () => {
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
    assert.ok(
      item.qualityLevel === null || Number.isInteger(item.qualityLevel),
      `qualityLevel 应为整数或 null: ${item.id}`,
    )
    assert.ok(Array.isArray(item.facts), `facts 应为数组: ${item.id}`)
    if (item.purchasePrice !== undefined) {
      assert.equal(typeof item.purchasePrice.amount, 'number', `purchasePrice.amount: ${item.id}`)
      assert.ok(item.purchasePrice.currency.length > 0, `purchasePrice.currency: ${item.id}`)
    }
    if (item.sellPrice !== undefined) {
      assert.equal(typeof item.sellPrice.amount, 'number', `sellPrice.amount: ${item.id}`)
      assert.ok(item.sellPrice.currency.length > 0, `sellPrice.currency: ${item.id}`)
    }
  }
})

test('种植材料按种子 / 植株 / 肥料拆分，新条目使用游戏 id', () => {
  const planting = catalog.categories.find((category) => category.id === '种植材料')
  assert.ok(planting)
  assert.deepEqual(
    planting.subcategories.map((sub) => [sub.id, sub.count]),
    [
      ['种子', 74],
      ['植株', 412],
      ['肥料', 3],
    ],
  )

  const seeds = catalog.items.filter((item) => item.category === '种植材料')
  assert.equal(seeds.length, 489)
  for (const item of seeds) {
    assert.match(item.id, /^xinggu:\d+$/, `新条目必须使用游戏 id: ${item.id}`)
  }

  const wheatSeed = seeds.find((item) => item.name === '小麦种子')
  assert.ok(wheatSeed)
  assert.equal(wheatSeed.id, 'xinggu:30212')
  assert.equal(wheatSeed.subcategory, '种子')
  assert.ok(wheatSeed.facts.some((fact) => fact.label === '成熟周期' && fact.value === '1天'))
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

test('neighbors 共 18 条，id 唯一且必填字段齐全', () => {
  assert.equal(catalog.neighbors.length, 18)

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
    assert.equal(typeof neighbor.avatar, 'string', `avatar 类型错误: ${neighbor.id}`)
    assert.ok(Array.isArray(neighbor.likes), `likes 应为数组: ${neighbor.id}`)
  }
})

test('1.0 升级同时保留旧条目，改名条目旧名可作搜索别名', () => {
  const byName = new Map(catalog.items.map((item) => [item.name, item]))

  assert.deepEqual(byName.get('金黄突额隆头鱼')?.aliases, ['黄金突额隆头鱼'])
  assert.equal(byName.has('黄金突额隆头鱼'), false)
  assert.deepEqual(byName.get('不知寒梅浴桶')?.aliases, ['不知寒梅浴盆'])
  assert.deepEqual(byName.get('淡粉雏菊')?.aliases, ['香槟雏菊'])
  assert.deepEqual(byName.get('草野帽子壁灯')?.aliases, ['原始野木壁灯'])
  assert.match(byName.get('草野帽子壁灯')?.description ?? '', /云霞/)

  // 旧条目与 1.0 首页之外的条目没有丢失。
  assert.equal(catalog.items.filter((item) => item.category === '露卡果实').length, 23)
  assert.equal(byName.get('普通短发')?.category, '发型')
  assert.equal(byName.get('潮间曲留声机')?.category, '家具')
  assert.equal(byName.get('鲜莓慕雪蛋糕')?.category, '菜肴')
})

test('别名不会与仍在使用的条目名称重复', () => {
  const names = new Set(catalog.items.map((item) => item.name))
  for (const item of catalog.items) {
    for (const alias of item.aliases ?? []) {
      assert.equal(names.has(alias), false, `${item.name} 的别名与现名重复：${alias}`)
    }
  }
  const homeStew = catalog.items.find((item) => item.name === '家常什锦砂锅')
  const rareStew = catalog.items.find((item) => item.name === '珍稀什锦砂锅')
  assert.ok(homeStew && rareStew)
  assert.equal(homeStew.aliases, undefined)
  assert.equal(rareStew.aliases, undefined)
})

test('缺口清单按实际筛选页成员统计全分类覆盖情况', () => {
  assert.equal(gaps.inventoryGaps.totals.total, 3065)
  assert.equal(gaps.inventoryGaps.totals.found, 2930)
  assert.equal(gaps.inventoryGaps.totals.missing, 135)
  assert.deepEqual(
    gaps.inventoryGaps.groups.map((group) => [group.name, group.total, group.found, group.missingCount]),
    [
      ['种植材料', 574, 495, 79],
      ['植物', 265, 265, 0],
      ['生物', 268, 268, 0],
      ['菜肴', 165, 161, 4],
      ['家具', 1026, 1011, 15],
      ['服饰', 738, 706, 32],
      ['杂物', 29, 24, 5],
    ],
  )
  assert.ok(gaps.inventoryGaps.groups.every((group) => group.missing.length === group.missingCount))
  assert.ok(gaps.inventoryGaps.groups[0].missing.includes('卷心菜苗'))
})

test('新增妆容分类、工具皮肤子类和新友邻', () => {
  const makeup = catalog.categories.find((category) => category.id === '妆容')
  assert.equal(makeup?.count, 33)
  assert.deepEqual(
    makeup.subcategories.map((sub) => sub.id).sort(),
    ['眼睛', '眉毛', '面妆'].sort(),
  )
  assert.equal(
    catalog.items.filter((item) => item.category === '服饰' && item.subcategory === '工具皮肤')
      .length,
    10,
  )

  const newNeighbors = ['图塔', '墨尔斯', '格连', '艾莎莎尼', '莫白', '鹊可']
  for (const name of newNeighbors) {
    assert.ok(catalog.neighbors.some((neighbor) => neighbor.name === name), `缺少新友邻：${name}`)
  }
  assert.equal(catalog.neighbors.find((neighbor) => neighbor.name === '图塔')?.avatar, '')
})
