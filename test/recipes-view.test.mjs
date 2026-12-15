// Behaviour checks for the 烹饪原料 section and ingredient search in the 图鉴 view.
// Bundled to a temporary ESM file with esbuild and rendered with react-dom/server.
// Run with: node --test test/recipes-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.recipes-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/codex/CodexView.tsx')],
  outfile: join(tmpDir, 'CodexView.mjs'),
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
})

const { CodexView } = await import(pathToFileURL(join(tmpDir, 'CodexView.mjs')).href)

function dish(id, name, extra = {}) {
  return {
    id,
    name,
    category: '菜肴',
    subcategory: '主食',
    quality: '紫色',
    qualityLevel: 2,
    icon: '',
    description: '',
    facts: [{ label: '厨具', value: '烤箱' }],
    ...extra,
  }
}

const catalog = {
  version: 'test',
  categories: [
    {
      id: '菜肴',
      name: '菜肴',
      count: 4,
      subcategories: [{ id: '主食', name: '主食', count: 4 }],
    },
  ],
  items: [
    dish('dish:1', '百果甜甜圈', {
      aliases: ['旧甜甜圈'],
      facts: [
        { label: '厨具', value: '烤箱' },
        { label: '体力恢复', value: '80' },
      ],
      recipe: {
        slots: [
          { text: '小麦', quality: null, names: ['小麦'] },
          { text: '紫色水果', quality: '紫色', names: ['水果'] },
        ],
      },
    }),
    dish('dish:2', '炒鲜蔬', {
      recipe: {
        slots: [
          { text: '蔬菜', quality: null, names: ['蔬菜'] },
          { text: '蔬菜', quality: null, names: ['蔬菜'] },
        ],
      },
    }),
    dish('dish:3', '奇迹盛宴畅饮桶', { recipe: { slots: [] } }),
    dish('dish:4', '恬恬米果酿', {
      aliases: ['恬恬莓米酿'],
      recipe: {
        slots: [{ text: '水果/鲜花', quality: null, names: ['水果', '鲜花'] }],
      },
    }),
  ],
  neighbors: [],
}

function render(props) {
  return renderToStaticMarkup(React.createElement(CodexView, props))
}

function countMatches(markup, pattern) {
  return (markup.match(pattern) ?? []).length
}

test('菜肴详情渲染「烹饪原料」区块：原文胶囊、品质描边与来源', () => {
  const markup = render({ catalog, initial: { view: 'entry', entryId: 'dish:1' } })

  assert.ok(markup.includes('data-codex-recipe="true"'))
  assert.ok(markup.includes('>烹饪原料<'))
  assert.ok(markup.includes('2 个槽位'))
  assert.ok(markup.includes('>小麦<'))
  assert.ok(markup.includes('>紫色水果<'))
  assert.ok(markup.includes('data-codex-slot-quality="any"'))
  assert.ok(markup.includes('data-codex-slot-quality="紫"'))
  assert.ok(markup.includes('--pp-slot-color:#9A6FD0'))
  assert.match(markup, /配方来自 BWIKI \/ planet_wiki 1\.0 公测图鉴/)
  assert.ok(markup.includes('>体力恢复<'))
})

test('同材料重复槽位显示为两个胶囊，不合并', () => {
  const markup = render({ catalog, initial: { view: 'entry', entryId: 'dish:2' } })
  assert.equal(countMatches(markup, /data-codex-slot-quality=/g), 2)
  assert.equal(countMatches(markup, />蔬菜</g), 2)
})

test('没有固定配方的菜不显示「烹饪原料」区块', () => {
  const markup = render({ catalog, initial: { view: 'entry', entryId: 'dish:3' } })
  assert.ok(!markup.includes('烹饪原料'))
  assert.ok(!markup.includes('data-codex-recipe'))
})

test('面板搜索支持按烹饪原料与旧名别名反查', () => {
  const byIngredient = render({ catalog, initial: { search: '水果' } })
  assert.ok(byIngredient.includes('data-codex-search-hit="item:dish:1"'))
  assert.ok(byIngredient.includes('data-codex-search-hit="item:dish:4"'))
  assert.ok(!byIngredient.includes('data-codex-search-hit="item:dish:2"'))

  const byAlias = render({ catalog, initial: { search: '恬恬莓米酿' } })
  assert.ok(byAlias.includes('data-codex-search-hit="item:dish:4"'))
  assert.ok(byAlias.includes('恬恬米果酿'))

  const byName = render({ catalog, initial: { search: '百果甜甜圈' } })
  assert.ok(byName.includes('data-codex-search-hit="item:dish:1"'))
})
