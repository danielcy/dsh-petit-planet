// Host-side checks for the optional 烹饪原料 index: reading, attaching to the
// 图鉴 snapshot, and the catalog store merge/etag.
// Run with: node --test test/recipes-merge.test.mjs

import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createCatalogStore } from '../src/host/catalog.js'
import { RECIPE_CANDIDATES, attachRecipes, readRecipes } from '../src/host/recipes.js'

const silent = { info() {}, warn() {}, error() {} }

async function tempDir(prefix) {
  return mkdtemp(join(tmpdir(), prefix))
}

test('readRecipes 读取真实索引；缺失或损坏时返回 null', async () => {
  const missing = await readRecipes([join(tmpdir(), `pp-recipes-missing-${process.pid}.json`)])
  assert.equal(missing, null)

  const loaded = await readRecipes(RECIPE_CANDIDATES)
  assert.ok(loaded)
  assert.equal(loaded.count, 160)
  assert.ok(loaded.byteLength > 0)
  assert.match(loaded.note ?? '', /BWIKI/)

  const dir = await tempDir('pp-recipes-bad-')
  try {
    const badPath = join(dir, 'recipes.json')
    await writeFile(badPath, '{ not json', 'utf8')
    assert.equal(await readRecipes([badPath]), null)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('attachRecipes 挂 recipe 并追加三条 facts，不重复已有标签', () => {
  const items = [
    { id: 'x', facts: [{ label: '体力恢复', value: '原有值' }] },
    { id: 'y', facts: [] },
    { id: 'z' },
  ]
  const recipes = {
    entries: {
      x: {
        slots: [{ text: '紫色水果', quality: '紫色', names: ['水果'] }],
        stamina: 80,
        effect: '快乐传递 二阶',
        recipeSource: '缇卡友邻事件获得',
      },
      y: { slots: [], stamina: 180, effect: null, recipeSource: null },
    },
  }

  assert.equal(attachRecipes(items, recipes), 2)
  assert.deepEqual(items[0].recipe, {
    slots: [{ text: '紫色水果', quality: '紫色', names: ['水果'] }],
  })
  assert.deepEqual(items[0].facts, [
    { label: '体力恢复', value: '原有值' },
    { label: '食用效果', value: '快乐传递 二阶' },
    { label: '菜谱获得途径', value: '缇卡友邻事件获得' },
  ])
  assert.deepEqual(items[1].recipe, { slots: [] })
  assert.deepEqual(items[1].facts, [{ label: '体力恢复', value: '180' }])
  assert.equal('recipe' in items[2], false)

  assert.equal(attachRecipes(items, null), 0)
  assert.equal(attachRecipes(null, recipes), 0)
  assert.equal(attachRecipes(items, { entries: {} }), 0)
})

test('catalog store 合并 recipes 并把字节数计入 etag', async () => {
  const dir = await tempDir('pp-recipes-store-')
  try {
    const catalogText = JSON.stringify({
      version: 1,
      items: [{ id: 'dish:1', name: '百果甜甜圈', category: '菜肴', facts: [] }],
    })
    const recipesText = JSON.stringify({
      version: 1,
      note: 'BWIKI 测试备注',
      entries: {
        'dish:1': {
          slots: [
            { text: '小麦', quality: null, names: ['小麦'] },
            { text: '紫色水果', quality: '紫色', names: ['水果'] },
          ],
          stamina: 80,
          effect: null,
          recipeSource: null,
        },
      },
    })
    const catalogPath = join(dir, 'catalog.json')
    await writeFile(catalogPath, catalogText, 'utf8')
    await writeFile(join(dir, 'recipes.json'), recipesText, 'utf8')

    const { catalog, etag } = await createCatalogStore({ filePath: catalogPath, log: silent }).load()
    assert.deepEqual(catalog.items[0].recipe.slots, [
      { text: '小麦', quality: null, names: ['小麦'] },
      { text: '紫色水果', quality: '紫色', names: ['水果'] },
    ])
    assert.deepEqual(catalog.items[0].facts, [{ label: '体力恢复', value: '80' }])
    assert.equal(catalog.recipesNote, 'BWIKI 测试备注')
    assert.equal(
      etag,
      `"pp-catalog-1-${Buffer.byteLength(catalogText)}-r${Buffer.byteLength(recipesText)}"`,
    )

    // A malformed recipes file degrades to "no recipes" and leaves the etag alone.
    const brokenPath = join(dir, 'broken')
    await mkdir(brokenPath)
    await writeFile(join(brokenPath, 'catalog.json'), catalogText, 'utf8')
    await writeFile(join(brokenPath, 'recipes.json'), '{ bad', 'utf8')
    const broken = await createCatalogStore({ filePath: join(brokenPath, 'catalog.json'), log: silent }).load()
    assert.equal(broken.catalog.items[0].recipe, undefined)
    assert.equal(broken.catalog.recipesNote, undefined)
    assert.equal(broken.etag, `"pp-catalog-1-${Buffer.byteLength(catalogText)}"`)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
