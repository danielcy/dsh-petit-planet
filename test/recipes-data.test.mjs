// Data checks for 烹饪原料 (data/recipes.json) and the BWIKI snapshot builder.
// Run with: node --test test/recipes-data.test.mjs

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { buildRecipes, parseRecipeSlots } from '../tools/build-recipes.mjs'

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'))
const recipes = JSON.parse(await readFile(new URL('../data/recipes.json', import.meta.url), 'utf8'))
const source = JSON.parse(await readFile(new URL('../data/recipes.source.json', import.meta.url), 'utf8'))

const dishes = catalog.items.filter((item) => item.category === '菜肴')
const dish = (name) => catalog.items.find((item) => item.name === name)
const entryOf = (name) => recipes.entries[dish(name).id]

test('parseRecipeSlots 按 、 拆槽位并剥离 *1 与品质前缀', () => {
  assert.deepEqual(parseRecipeSlots('小麦*1、紫色水果*1'), [
    { text: '小麦', quality: null, names: ['小麦'] },
    { text: '紫色水果', quality: '紫色', names: ['水果'] },
  ])
})

test('parseRecipeSlots 保留 / 任选语义与一致的品质要求', () => {
  assert.deepEqual(parseRecipeSlots('水果/鲜花*1'), [
    { text: '水果/鲜花', quality: null, names: ['水果', '鲜花'] },
  ])
  assert.deepEqual(parseRecipeSlots('金色素菜/金色荤菜*1'), [
    { text: '金色素菜/金色荤菜', quality: '金色', names: ['素菜', '荤菜'] },
  ])
  assert.deepEqual(parseRecipeSlots('紫色素菜/荤菜*1'), [
    { text: '紫色素菜/荤菜', quality: null, names: ['素菜', '荤菜'] },
  ])
})

test('parseRecipeSlots 不合并同材料重复槽位，并展开 *N 份数', () => {
  const repeated = parseRecipeSlots('蘑菇*1、蘑菇*1')
  assert.equal(repeated.length, 2)
  assert.deepEqual(repeated[0], repeated[1])
  assert.deepEqual(parseRecipeSlots('小麦*2'), [
    { text: '小麦', quality: null, names: ['小麦'] },
    { text: '小麦', quality: null, names: ['小麦'] },
  ])
  assert.deepEqual(parseRecipeSlots(''), [])
  assert.deepEqual(parseRecipeSlots(undefined), [])
})

test('快照统计与 160 道图鉴菜全部对齐', () => {
  assert.deepEqual(recipes.stats, {
    entries: 160,
    withRecipe: 152,
    slots: 419,
    withStamina: 160,
    withEffect: 99,
    withRecipeSource: 15,
  })
  assert.equal(dishes.length, 160)
  for (const item of dishes) {
    assert.ok(recipes.entries[item.id], `缺少菜肴 entry：${item.name}`)
    assert.ok(Array.isArray(recipes.entries[item.id].slots), `slots 不是数组：${item.name}`)
  }
  assert.equal(Object.keys(recipes.entries).length, 160)
  assert.match(recipes.source.name, /BWIKI/)
  assert.match(recipes.note, /BWIKI/)
})

test('8 道奇迹盛宴没有固定配方，slots 为空', () => {
  const empty = dishes.filter((item) => entryOf(item.name).slots.length === 0)
  assert.equal(empty.length, 8)
  assert.ok(empty.every((item) => item.name.startsWith('奇迹盛宴')))
})

test('配方样本：百果甜甜圈 / 和煦花果茶 / 炒鲜蔬', () => {
  assert.deepEqual(entryOf('百果甜甜圈'), {
    slots: [
      { text: '小麦', quality: null, names: ['小麦'] },
      { text: '紫色水果', quality: '紫色', names: ['水果'] },
    ],
    stamina: 80,
    effect: '快乐传递 二阶',
    recipeSource: '缇卡友邻事件获得',
  })
  assert.deepEqual(entryOf('和煦花果茶').slots, [
    { text: '水果/鲜花', quality: null, names: ['水果', '鲜花'] },
    { text: '鲜花', quality: null, names: ['鲜花'] },
  ])
  assert.deepEqual(entryOf('炒鲜蔬').slots, [
    { text: '蔬菜', quality: null, names: ['蔬菜'] },
    { text: '蔬菜', quality: null, names: ['蔬菜'] },
  ])
})

test('品质词覆盖 紫/金/蓝/绿/红/黄 六色', () => {
  const qualities = new Set()
  for (const entry of Object.values(recipes.entries)) {
    for (const slot of entry.slots) {
      if (slot.quality) qualities.add(slot.quality)
    }
  }
  assert.deepEqual([...qualities].sort(), ['绿色', '金色', '蓝色', '红色', '紫色', '黄色'].sort())
})

test('4 道新春活动菜由 1.0 数据补齐配方', () => {
  const cases = [
    ['年有余庆羹', ['鱼', '稻米'], 60],
    ['新春饺子', ['谷物', '鱼'], 60],
    ['新春汤圆', ['稻米', '稻米'], 50],
    ['羊羊得意糕', ['水果', '稻米'], 50],
  ]
  for (const [name, texts, stamina] of cases) {
    const entry = entryOf(name)
    assert.ok(entry, `缺少菜谱条目：${name}`)
    assert.deepEqual(entry.slots.map((slot) => slot.text), texts)
    assert.equal(entry.stamina, stamina)
    assert.equal(entry.recipeSource, null)
  }
})

test('5 道菜改成公测名，旧名保留为 aliases 且不再是独立条目', () => {
  const renames = [
    ['鲜风龙虾锅', '梦幻鲜风龙虾锅'],
    ['梦幻水果烤虾拼盘', '水果烤虾拼盘'],
    ['恬恬米果酿', '恬恬莓米酿'],
    ['甜瓜珍色花茶', '甜瓜花茶'],
    ['菠香煨鱼串', '菠香烤鱼串'],
  ]
  for (const [current, old] of renames) {
    const item = dish(current)
    assert.ok(item, `缺少公测名条目：${current}`)
    assert.deepEqual(item.aliases, [old])
    assert.equal(dish(old), undefined, `旧名不应再作为独立条目存在：${old}`)
  }
})

test('buildRecipes 缺少对应菜或源内重名时抛错', () => {
  const baseSource = { items: [{ name: '只有这一道', recipe: null }] }
  const baseCatalog = {
    items: [
      { id: 'a', name: '只有这一道', category: '菜肴' },
      { id: 'b', name: '缺的那道', category: '菜肴' },
    ],
  }
  assert.throws(() => buildRecipes({ source: baseSource, catalog: baseCatalog }), /找不到/)

  assert.throws(
    () =>
      buildRecipes({
        source: { items: [{ name: '重复', recipe: null }, { name: '重复', recipe: null }] },
        catalog: { items: [{ id: 'a', name: '重复', category: '菜肴' }] },
      }),
    /重复菜名/,
  )
})

test('buildRecipes 以当前快照重建与入库产物一致（忽略时间戳）', () => {
  const rebuilt = buildRecipes({ source, catalog, now: new Date('2026-12-15T00:00:00.000Z') })
  assert.deepEqual(rebuilt.stats, recipes.stats)
  assert.deepEqual(rebuilt.entries, recipes.entries)
})
