// Behaviour checks for the 攻略 (flower guide) views.
// Each view is bundled to a temporary ESM file with esbuild, then rendered with
// react-dom/server so the tests exercise the real components under SSR.
//
// Run with: node --test test/flower-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.flower-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

const VIEWS = ['GuidesHome', 'FlowerFamilyList', 'FlowerFamilyView']

buildSync({
  entryPoints: VIEWS.map(name => join(repoRoot, 'src/client/views', `${name}.tsx`)),
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
})

const [guidesHome, familyList, familyView] = await Promise.all(
  VIEWS.map(name => import(pathToFileURL(join(tmpDir, `${name}.mjs`)).href)),
)

// ---------------------------------------------------------------------------
// Fixture: two species. 蔷薇 has a two-step chain plus a self-cross
// (base × base → blue, blue × blue → purple); 郁金香 is a single-step family.
// ---------------------------------------------------------------------------

const icon = name => `https://example.test/flowers/${name}.png`

const flowers = {
  version: 'test',
  generatedAt: '2026-12-13T00:00:00.000Z',
  families: [
    {
      id: 'rose',
      name: '蔷薇',
      colorCount: 4,
      tiers: {
        base: ['r-white', 'r-yellow'],
        blue: ['r-pink'],
        purple: ['r-violet'],
        gold: [],
      },
    },
    {
      id: 'tulip',
      name: '郁金香',
      colorCount: 3,
      tiers: {
        base: ['t-white', 't-red'],
        blue: ['t-mix'],
        purple: [],
        gold: [],
      },
    },
  ],
  colors: [
    {
      id: 'r-white',
      name: '白蔷薇',
      familyId: 'rose',
      tier: 'base',
      quality: '白色',
      icon: icon('r-white'),
      origin: '星屿特产',
      locations: {
        regions: ['沐雪季'],
        islands: [{ name: '海滩屿' }, { name: '松泉屿' }],
      },
    },
    {
      id: 'r-yellow',
      name: '黄蔷薇',
      familyId: 'rose',
      tier: 'base',
      quality: '白色',
      icon: icon('r-yellow'),
      origin: '星屿特产',
      condition: {
        kind: 'island-state',
        value: 'rich',
        label: '丰富之屿',
        badge: '仅在丰富之屿出现',
        hint: '登岛触发',
      },
      season: { value: '沐雪季', label: '沐雪季', badge: '沐雪季限定', hint: 'S1' },
    },
    {
      id: 'r-pink',
      name: '粉蔷薇',
      familyId: 'rose',
      tier: 'blue',
      quality: '蓝色',
      icon: icon('r-pink'),
      recipe: { parents: ['r-white', 'r-yellow'], self: false },
    },
    {
      id: 'r-violet',
      name: '紫蔷薇',
      familyId: 'rose',
      tier: 'purple',
      quality: '紫色',
      icon: icon('r-violet'),
      recipe: { parents: ['r-pink', 'r-pink'], self: true },
    },
    {
      id: 't-white',
      name: '白郁金香',
      familyId: 'tulip',
      tier: 'base',
      quality: '白色',
      icon: icon('t-white'),
      origin: '风车小岛',
    },
    {
      id: 't-red',
      name: '红郁金香',
      familyId: 'tulip',
      tier: 'base',
      quality: '白色',
      icon: icon('t-red'),
      origin: '风车小岛',
    },
    {
      id: 't-mix',
      name: '橙郁金香',
      familyId: 'tulip',
      tier: 'blue',
      quality: '蓝色',
      icon: icon('t-mix'),
      recipe: { parents: ['t-white', 't-red'], self: false },
    },
  ],
}

function render(component, props) {
  return renderToStaticMarkup(React.createElement(component, props))
}

function countMatches(markup, pattern) {
  return (markup.match(pattern) ?? []).length
}

// Attribute selectors inside the inline <style> block contain strings like
// data-active="true" too, so count only markup outside style tags.
function markupOnly(markup) {
  return markup.replace(/<style>[\s\S]*?<\/style>/g, '')
}

const noop = () => {}

// ---------------------------------------------------------------------------

test('攻略首页渲染「鲜花杂交」模块卡', () => {
  const markup = render(guidesHome.GuidesHome, { onOpenModule: noop })

  assert.equal(countMatches(markup, /data-flower-module="/g), 1)
  assert.ok(markup.includes('data-flower-module="hybrid"'))
  assert.ok(markup.includes('鲜花杂交'))
  assert.ok(markup.includes('14 个花种、51 条配方，按阶梯看路线'))
  assert.ok(markup.includes('pp-flower-module'))
})

test('展开规则条时渲染五张摆法图，稀有组是 3×3 与整排替换', () => {
  const markup = markupOnly(render(familyList.FlowerFamilyList, {
    flowers,
    onPickFamily: noop,
    rulesOpenDefault: true,
  }))

  assert.equal(countMatches(markup, /data-flower-layout="/g), 5)
  for (const id of ['strips', 'checker', 'self', 'rare-single', 'rare-row']) {
    assert.ok(markup.includes(`data-flower-layout="${id}"`), `应有摆法：${id}`)
  }
  assert.equal(countMatches(markup, /data-flower-layout-group="common"/g), 3)
  assert.equal(countMatches(markup, /data-flower-layout-group="rare"/g), 2)
  assert.ok(markup.includes('常规摆法'))
  assert.ok(markup.includes('稀有一方太少时'))
  assert.ok(markup.includes('虚线格'))

  const checker = markup.slice(markup.indexOf('data-flower-layout="checker"'))
  const checkerPlot = checker.slice(0, checker.indexOf('</div>'))
  const checkerKinds = [...checkerPlot.matchAll(/data-flower-cell="([a-z]+)"/g)].map(match => match[1])
  assert.equal(checkerKinds.length, 25, '棋盘是 5×5')
  for (let i = 0; i < 25; i += 1) {
    const x = i % 5
    const y = Math.floor(i / 5)
    if (x === 0 || y === 0 || x === 4 || y === 4) assert.equal(checkerKinds[i], 'gap')
  }
  assert.deepEqual(checkerKinds.slice(6, 9), ['a', 'b', 'a'])

  const single = markup.slice(markup.indexOf('data-flower-layout="rare-single"'))
  const plot = single.slice(0, single.indexOf('</div>'))
  assert.ok(plot.includes('--cols:3'), '单株稀有用 3 列')
  assert.equal(countMatches(plot, /data-flower-cell="r"/g), 1)
  assert.equal(countMatches(plot, /data-flower-cell="a"/g), 4)
  assert.equal(countMatches(plot, /data-flower-cell="gap"/g), 4)
  const kinds = [...plot.matchAll(/data-flower-cell="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(kinds, ['a', 'gap', 'a', 'gap', 'r', 'gap', 'a', 'gap', 'a'])

  assert.ok(markup.includes('紫霞月季 + 紫霞月季'))
  assert.ok(!markup.includes('data-flower-layout="rare-single"') || markup.includes('稀有放中心'))
})

test('花种列表渲染每族一张卡与「N 色」', () => {
  const markup = render(familyList.FlowerFamilyList, { flowers, onPickFamily: noop })

  assert.equal(countMatches(markup, /data-flower-family="/g), 2)
  assert.ok(markup.includes('data-flower-family="rose"'))
  assert.ok(markup.includes('data-flower-family="tulip"'))
  assert.ok(markup.includes('蔷薇'))
  assert.ok(markup.includes('郁金香'))
  assert.ok(markup.includes('data-flower-colors="4"'))
  assert.ok(markup.includes('data-flower-colors="3"'))
  assert.ok(markup.includes('4 色'))
  assert.ok(markup.includes('3 色'))

  // The first base color's icon is the card thumbnail.
  assert.ok(markup.includes('src="https://example.test/flowers/r-white.png"'))
  assert.ok(markup.includes('src="https://example.test/flowers/t-white.png"'))
  assert.ok(markup.includes('loading="lazy"'))
  assert.match(markup, /referrerpolicy="no-referrer"/i)
})

test('规则条默认收起，rulesOpenDefault 可展开六条规则与退化说明', () => {
  const collapsed = render(familyList.FlowerFamilyList, { flowers, onPickFamily: noop })
  assert.ok(collapsed.includes('怎么杂交 · 同种相邻、留空位、每天浇水'))
  assert.ok(!collapsed.includes('data-flower-rules-body'))
  assert.match(collapsed, /aria-expanded="false"/)

  const expanded = render(familyList.FlowerFamilyList, {
    flowers,
    onPickFamily: noop,
    rulesOpenDefault: true,
  })
  assert.ok(expanded.includes('data-flower-rules-body'))
  assert.match(expanded, /aria-expanded="true"/)
  for (const phrase of [
    '同品种相邻',
    '旁边留空地',
    '每天浇两株',
    '次日 06:00',
    '同色也能自交',
    '以配方表为准',
    '每日蓝花上限 10',
    '蓝 7 次',
    '紫 6 次',
    '金 5 次',
  ]) {
    assert.ok(expanded.includes(phrase), `规则应包含：${phrase}`)
  }
})

test('花种列表数据缺失时渲染空态且不抛错', () => {
  for (const value of [null, undefined, { families: [], colors: [] }]) {
    const markup = render(familyList.FlowerFamilyList, {
      flowers: value,
      onPickFamily: noop,
    })
    assert.ok(markup.includes('花卉数据还没准备好'))
    assert.equal(countMatches(markup, /data-flower-family="/g), 0)
  }
})

test('花种详情只渲染有内容的段，段头带计数', () => {
  const markup = render(familyView.FlowerFamilyView, {
    flowers,
    familyId: 'rose',
    onBack: noop,
    onPickFamily: noop,
  })

  assert.equal(countMatches(markup, /data-flower-tier="/g), 3)
  assert.ok(markup.includes('data-flower-tier="base"'))
  assert.ok(markup.includes('data-flower-tier="blue"'))
  assert.ok(markup.includes('data-flower-tier="purple"'))
  assert.ok(!markup.includes('data-flower-tier="gold"'), '空的金色段不应渲染')

  assert.ok(markup.includes('data-flower-tier-count="2"'))
  assert.ok(markup.includes('data-flower-tier-count="1"'))
  assert.equal(countMatches(markup, /data-flower-color="/g), 4)
  // Base colors carry a hoverable 分布 marker; hybrids do not.
  assert.equal(countMatches(markup, /data-flower-locations="true"/g), 1)
  assert.equal(countMatches(markup, /data-flower-gate="rich"/g), 1)
  assert.ok(markup.includes('>丰富<'))
  assert.ok(markup.includes('>沐雪季<'))
  assert.ok(markup.includes('基础色'))
  assert.ok(markup.includes('蓝色'))
  assert.ok(markup.includes('紫色'))

  assert.ok(markup.includes('data-flower-back="true"'))
  assert.ok(markup.includes('loading="lazy"'))
  assert.match(markup, /referrerpolicy="no-referrer"/i)
})

test('基础色卡显示来历，自交卡带「自交」标与两枚亲本胶囊', () => {
  const markup = render(familyView.FlowerFamilyView, {
    flowers,
    familyId: 'rose',
    onBack: noop,
    onPickFamily: noop,
  })

  assert.ok(countMatches(markup, />星屿特产</g) >= 2, '两张基础色卡都应显示 origin')

  assert.ok(markup.includes('data-flower-self="true"'))
  assert.equal(countMatches(markup, /data-flower-self="true"/g), 1)
  assert.ok(markup.includes('>自交<'))

  // Two parent pills on the blue card, two on the purple card.
  assert.equal(countMatches(markup, /class="pp-flower-parent"/g), 4)
  assert.ok(countMatches(markup, /class="pp-flower-parentimg"/g) >= 4)
  assert.ok(markup.includes('白蔷薇'))
  assert.ok(markup.includes('黄蔷薇'))
})

test('花种胶囊条高亮当前花种', () => {
  const markup = render(familyView.FlowerFamilyView, {
    flowers,
    familyId: 'rose',
    onBack: noop,
    onPickFamily: noop,
  })

  assert.equal(countMatches(markup, /class="pp-flower-pill"/g), 2)
  assert.ok(markup.includes('data-flower-pill="rose"'))
  assert.ok(markup.includes('data-flower-pill="tulip"'))
  const html = markupOnly(markup)
  assert.equal(countMatches(html, /data-active="true"/g), 1)
  assert.ok(html.includes('data-active="true"'))
  assert.match(markup, /aria-selected="true"/)
})

test('chainIds 推导从基础色到目标的整条培育链', () => {
  const { chainIds } = familyView

  assert.deepEqual(
    [...chainIds(flowers, 'r-violet')].sort(),
    ['r-pink', 'r-violet', 'r-white', 'r-yellow'],
  )
  assert.equal(chainIds(flowers, 'r-violet').size, 4)

  // A base color is its own one-step chain.
  assert.deepEqual([...chainIds(flowers, 'r-white')], ['r-white'])

  assert.equal(chainIds(flowers, 't-mix').size, 3)
  assert.deepEqual([...chainIds(flowers, 't-mix')].sort(), ['t-mix', 't-red', 't-white'])

  assert.equal(chainIds(flowers, 'missing').size, 0)
  assert.equal(chainIds(null, 'r-white').size, 0)
})

test('详情数据缺失或花种不存在时渲染空态且不抛错', () => {
  const noData = render(familyView.FlowerFamilyView, {
    flowers: null,
    familyId: 'rose',
    onBack: noop,
    onPickFamily: noop,
  })
  assert.ok(noData.includes('data-flower-empty="data"'))
  assert.ok(noData.includes('花卉数据还没准备好'))
  assert.equal(countMatches(noData, /data-flower-tier="/g), 0)

  const missing = render(familyView.FlowerFamilyView, {
    flowers,
    familyId: 'sunflower',
    onBack: noop,
    onPickFamily: noop,
  })
  assert.ok(missing.includes('data-flower-empty="family"'))
  assert.ok(missing.includes('没有找到这个花种'))
  assert.equal(countMatches(missing, /data-flower-tier="/g), 0)
})
