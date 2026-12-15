// Tool-facing checks for 烹饪原料: search by ingredient/alias and entry output.
// Run with: node --test test/recipes-tool.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createCatalogStore } from '../src/host/catalog.js'
import { createCodexTools } from '../src/host/codex-tool.js'
import { resolveEntry, searchCatalog } from '../src/shared/codex-search.js'

const silent = { info() {}, warn() {}, error() {} }
const store = createCatalogStore({ log: silent })
const { catalog } = await store.load()
const tools = Object.fromEntries(
  createCodexTools({ store: { load: async () => ({ catalog, etag: '"test"' }) }, log: silent })
    .map((tool) => [tool.name, tool]),
)

test('搜索可按烹饪原料反查', () => {
  const hits = searchCatalog(catalog, { query: '水果', category: '菜肴', limit: 50 })
  const names = hits.items.map((item) => item.name)
  assert.ok(names.includes('百果甜甜圈'))
  assert.ok(names.includes('和煦花果茶'))
  assert.ok(hits.items.every((item) => item.category === '菜肴'))
})

test('旧名作为别名可搜、可解析、可读取详情', async () => {
  const hits = searchCatalog(catalog, { query: '恬恬莓米酿' })
  assert.equal(hits.items[0]?.name, '恬恬米果酿')

  const { entry } = resolveEntry(catalog, '菠香烤鱼串')
  assert.equal(entry?.name, '菠香煨鱼串')

  const text = await tools.planet_codex_entry.execute({ name: '梦幻鲜风龙虾锅' })
  assert.match(text, /^鲜风龙虾锅｜/)
})

test('entry 输出烹饪原料、三条 BWIKI facts 与来源说明', async () => {
  const text = await tools.planet_codex_entry.execute({ name: '百果甜甜圈' })
  assert.match(text, /烹饪原料：小麦、紫色水果/)
  assert.match(text, /烹饪原料来源：BWIKI/)
  assert.match(text, /体力恢复：80/)
  assert.match(text, /食用效果：快乐传递 二阶/)
  assert.match(text, /菜谱获得途径：缇卡友邻事件获得/)
})

test('重复槽位原样输出；无配方的奇迹盛宴不输出烹饪原料', async () => {
  const repeated = await tools.planet_codex_entry.execute({ name: '炒鲜蔬' })
  assert.match(repeated, /烹饪原料：蔬菜、蔬菜/)

  const feast = await tools.planet_codex_entry.execute({ name: '奇迹盛宴畅饮桶' })
  assert.doesNotMatch(feast, /烹饪原料/)
  assert.match(feast, /体力恢复：180/)
})

test('工具描述提到烹饪原料与原料反查', () => {
  assert.match(tools.planet_codex_search.description, /烹饪原料/)
  assert.match(tools.planet_codex_entry.description, /烹饪原料/)
})
