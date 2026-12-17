// Behaviour checks for the 星海旅行 (starsea) view.
// StarseaGuide.tsx / GuideFlow.tsx are bundled with esbuild and rendered with
// react-dom/server so the assertions cover the real SSR output.
//
// Run with: node --test test/starsea-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.starsea-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

const common = {
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
}

buildSync({ ...common, entryPoints: [join(repoRoot, 'src/client/views/StarseaGuide.tsx')] })
buildSync({ ...common, entryPoints: [join(repoRoot, 'src/client/views/GuideFlow.tsx')] })

const { StarseaGuide } = await import(pathToFileURL(join(tmpDir, 'StarseaGuide.mjs')).href)
const { GuideFlow } = await import(pathToFileURL(join(tmpDir, 'GuideFlow.mjs')).href)

const starsea = JSON.parse(await readFile(new URL('../data/starsea.json', import.meta.url), 'utf8'))

const CATEGORY_ORDER = ['树', '花', '果实与作物', '矿石与材料', '鱼', '昆虫', '赶海物', '其他']

function renderGuide(props = {}) {
  return renderToStaticMarkup(React.createElement(StarseaGuide, { starsea, ...props }))
}

/** Cut the markup of one top-level section out of the full page. */
function sliceSection(html, id) {
  const marker = `data-starsea-section="${id}"`
  const markerIndex = html.indexOf(marker)
  assert.ok(markerIndex >= 0, `missing section ${id}`)
  const openIndex = html.lastIndexOf('<section', markerIndex)
  const closeIndex = html.indexOf('</section>', markerIndex)
  assert.ok(openIndex >= 0 && closeIndex > openIndex, `unclosed section ${id}`)
  return html.slice(openIndex, closeIndex + '</section>'.length)
}

function openingTag(html, attr) {
  const match = html.match(new RegExp(`<button[^>]*${attr}[^>]*>`))
  assert.ok(match, `missing button with ${attr}`)
  return match[0]
}

function groupCounts(items) {
  const counts = new Map(CATEGORY_ORDER.map((category) => [category, 0]))
  for (const item of items) {
    const category = counts.has(item.category) ? item.category : '其他'
    counts.set(category, counts.get(category) + 1)
  }
  return counts
}

test('七个锚点顺序固定且 href/id 契约稳定', () => {
  const html = renderGuide()
  const navStart = html.indexOf('class="pp-starsea-anchors"')
  assert.ok(navStart >= 0, 'missing anchor nav')
  const navEnd = html.indexOf('</nav>', navStart)
  const nav = html.slice(navStart, navEnd)
  const anchors = [...nav.matchAll(/<a[^>]*href="#(pp-starsea-[^"]+)"[^>]*>([^<]+)<\/a>/g)].map(
    (match) => ({ id: match[1], label: match[2] }),
  )
  assert.deepEqual(anchors, [
    { id: 'pp-starsea-unlock', label: '准备' },
    { id: 'pp-starsea-states', label: '登岛' },
    { id: 'pp-starsea-vitality', label: '生息值' },
    { id: 'pp-starsea-drift', label: '收获' },
    { id: 'pp-starsea-companions', label: '友邻' },
    { id: 'pp-starsea-gates', label: '星门' },
    { id: 'pp-starsea-islands', label: '星屿产出' },
  ])
})

test('六个规则分区带 data-starsea-section 与锚点 id，内容来自快照', () => {
  const html = renderGuide()
  const ruleIds = ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates']
  for (const id of ruleIds) {
    const section = sliceSection(html, id)
    assert.match(section, new RegExp(`id="pp-starsea-${id}"`))
    assert.match(section, new RegExp(`data-starsea-section="${id}"`))
    const source = starsea.guide.sections.find((entry) => entry.id === id)
    assert.ok(source, `fixture missing section ${id}`)
    assert.ok(section.includes(source.title), `title missing for ${id}`)
    assert.ok(section.includes(source.points[0].text), `first point missing for ${id}`)
  }
  // 保留每条要点的实测与来源标注
  const unlock = sliceSection(html, 'unlock')
  assert.match(unlock, /实测/)
  assert.match(unlock, /GameWith/)
  // 登岛分区展开三状态名称与机制说明（含未查到的边界）
  const states = sliceSection(html, 'states')
  assert.match(states, /普通/)
  assert.match(states, /丰富/)
  assert.match(states, /丰饶/)
  assert.match(states, /物产丰富之屿/)
  assert.match(states, /物产丰饶之屿/)
  assert.match(states, /蓝黄色稀有箱子/)
  assert.match(states, /未查到/)
})

test('清单分为每日与每次出行两组', () => {
  const html = renderGuide()
  const checklist = sliceSection(html, 'checklist')
  assert.match(checklist, /data-starsea-checklist="daily"/)
  assert.match(checklist, /data-starsea-checklist="trip"/)
  assert.ok(checklist.includes(starsea.guide.checklist.daily[0]))
  assert.ok(checklist.includes(starsea.guide.checklist.trip[0]))
  assert.match(checklist, /每日/)
  assert.match(checklist, /每次出行/)
})

test('页尾来源、整理日期、版本与免责声明齐全', () => {
  const html = renderGuide()
  const sources = html.slice(html.indexOf('data-starsea-section="sources"'))
  assert.match(sources, /社区整理，版本差异以游戏内为准/)
  assert.ok(sources.includes(starsea.sourceNote))
  assert.ok(sources.includes(starsea.generatedAt.slice(0, 10)))
  assert.match(sources, new RegExp(`v${starsea.version}`))
  for (const source of starsea.sources) {
    assert.ok(sources.includes(source.url), `missing source url ${source.url}`)
    assert.ok(sources.includes(source.label), `missing source label ${source.label}`)
  }
})

test('默认查询为第一区第一岛普通态：12 岛、三态与分类分组计数', () => {
  const html = renderGuide()
  const islands = sliceSection(html, 'islands')
  assert.match(openingTag(islands, 'data-starsea-zone="t31"'), /aria-pressed="true"/)
  assert.equal((islands.match(/data-starsea-zone="/g) ?? []).length, 3)
  assert.equal((islands.match(/data-starsea-island="/g) ?? []).length, 12)
  assert.equal((islands.match(/data-starsea-state="/g) ?? []).length, 3)
  assert.match(openingTag(islands, 'data-starsea-state="normal"'), /aria-pressed="true"/)
  assert.match(islands, />普通</)
  assert.match(islands, />丰富</)
  assert.match(islands, />丰饶</)

  const result = html.slice(html.indexOf('data-starsea-result="true"'), html.indexOf('data-starsea-section="sources"'))
  assert.ok(result.includes('港岸屿'))
  const base = starsea.zones[0].islands[0].base
  const counts = groupCounts(base)
  const expectedOrder = CATEGORY_ORDER.filter((category) => counts.get(category) > 0)
  const seen = [...result.matchAll(/data-starsea-group="([^"]+)" data-starsea-count="(\d+)"/g)].map(
    (match) => ({ category: match[1], count: Number(match[2]) }),
  )
  assert.deepEqual(seen.map((group) => group.category), expectedOrder)
  for (const group of seen) {
    assert.equal(group.count, counts.get(group.category))
  }
  assert.ok(result.includes(base[0].name))
})

test('区域通用产出只在区域层展示，不进入岛屿产出分组', () => {
  const html = renderGuide()
  const islands = sliceSection(html, 'islands')
  const zone = starsea.zones[0]
  assert.ok(islands.includes(zone.commonNote))
  const result = html.slice(html.indexOf('data-starsea-result="true"'), html.indexOf('data-starsea-section="sources"'))
  const resultBeforeFooter = result
  for (const name of zone.common) {
    assert.ok(islands.includes(name), `zone common ${name} missing at zone layer`)
    assert.ok(!resultBeforeFooter.includes(name), `zone common ${name} leaked into island result`)
  }
})

test('普通态不含状态限定花色；丰富/丰饶分别叠加并带追加徽标', () => {
  const normal = renderGuide()
  const normalResult = normal.slice(normal.indexOf('data-starsea-result="true"'), normal.indexOf('data-starsea-section="sources"'))
  assert.ok(!normalResult.includes('紫百子莲'))
  assert.ok(!normalResult.includes('白百子莲'))
  assert.match(normalResult, /data-starsea-normal-tip="true"/)
  assert.match(normalResult, /丰富/)
  assert.match(normalResult, /丰饶/)

  const rich = renderGuide({ initialSelection: { zoneId: 't31', islandId: 't31-1', stateId: 'rich' } })
  const richResult = rich.slice(rich.indexOf('data-starsea-result="true"'), rich.indexOf('data-starsea-section="sources"'))
  assert.ok(richResult.includes('紫百子莲'))
  assert.match(richResult, /data-starsea-added="true"/)
  assert.match(richResult, /仅在丰富之屿出现/)
  assert.ok(!richResult.includes('白百子莲'))

  const bounty = renderGuide({ initialSelection: { zoneId: 't31', islandId: 't31-1', stateId: 'bounty' } })
  const bountyResult = bounty.slice(bounty.indexOf('data-starsea-result="true"'), bounty.indexOf('data-starsea-section="sources"'))
  assert.ok(bountyResult.includes('白百子莲'))
  assert.match(bountyResult, /仅在丰饶之屿出现/)
  assert.ok(!bountyResult.includes('紫百子莲'))
})

test('非普通态无追加物时显示空态文案与机制说明，不编造物品', () => {
  const html = renderGuide({ initialSelection: { zoneId: 't31', islandId: 't31-2', stateId: 'rich' } })
  const result = html.slice(html.indexOf('data-starsea-result="true"'), html.indexOf('data-starsea-section="sources"'))
  assert.match(result, /data-starsea-addition-empty="true"/)
  assert.ok(result.includes('未查到该岛仅在丰富之屿出现的具体物品。'))
  assert.match(result, /data-starsea-mechanism="rich"/)
  assert.match(result, /岛上的资源数量更多/)
  assert.match(result, /未查到/)
})

test('H84 选中时登岛分区与查询区都显示第 4 级未收录与 GamesDB 冲突脚注', () => {
  const html = renderGuide({ initialSelection: { zoneId: 'h84', islandId: 'h84-1', stateId: 'normal' } })
  const states = sliceSection(html, 'states')
  const islands = sliceSection(html, 'islands')
  for (const [name, chunk] of [['states', states], ['islands', islands]]) {
    assert.match(chunk, /第 4 级/, `${name} missing tier 4 note`)
    assert.match(chunk, /2%/, `${name} missing tier 4 percent`)
    assert.match(chunk, /未收录/, `${name} missing not-included note`)
    assert.match(chunk, /GamesDB/, `${name} missing GamesDB conflict`)
    assert.match(chunk, /以游戏内为准/, `${name} missing disclaimer`)
  }
})

test('initialSelection 首屏渲染指定地区/岛屿/状态（h84 某岛丰饶）', () => {
  const h84 = starsea.zones.find((zone) => zone.id === 'h84')
  const island = h84.islands[0]
  const baseNames = island.base.map((item) => item.name)
  assert.ok(!baseNames.includes('橙冰凌花'), 'fixture sanity: bounty flower must not be in base')
  const html = renderGuide({ initialSelection: { zoneId: 'h84', islandId: island.id, stateId: 'bounty' } })
  assert.match(openingTag(sliceSection(html, 'islands'), 'data-starsea-zone="h84"'), /aria-pressed="true"/)
  assert.match(openingTag(sliceSection(html, 'islands'), `data-starsea-island="${island.id}"`), /aria-pressed="true"/)
  assert.match(openingTag(sliceSection(html, 'islands'), 'data-starsea-state="bounty"'), /aria-pressed="true"/)
  const result = html.slice(html.indexOf('data-starsea-result="true"'), html.indexOf('data-starsea-section="sources"'))
  assert.ok(result.includes('橙冰凌花'))
  assert.match(result, /data-starsea-added="true"/)
  assert.match(result, /仅在丰饶之屿出现/)
  assert.ok(!result.includes('红冰凌花'))
})

test('查询区不提供物品详情、图鉴跳转、收集进度与售价', () => {
  const html = renderGuide({ initialSelection: { zoneId: 't31', islandId: 't31-1', stateId: 'rich' } })
  const result = html.slice(html.indexOf('data-starsea-result="true"'), html.indexOf('data-starsea-section="sources"'))
  assert.ok(result.includes('紫百子莲'), 'result must still be rendered for the negative checks to mean something')
  // item-level extras are out of scope: only names, category, state and added badge
  assert.doesNotMatch(result, /catalogId/)
  assert.doesNotMatch(result, /收集进度/)
  assert.doesNotMatch(result, /图鉴/)
  assert.doesNotMatch(result, /售价/)
  assert.doesNotMatch(html, /catalogId/)
  assert.doesNotMatch(html, /xinggu:/)
  assert.doesNotMatch(html, /图鉴/)
})

test('GuideFlow initialStage=starsea：忙碌态显示壳与加载文案', () => {
  const html = renderToStaticMarkup(
    React.createElement(GuideFlow, { flowers: null, starsea: null, starseaBusy: true, starseaError: '', initialStage: 'starsea' }),
  )
  assert.match(html, /data-starsea-busy="true"/)
  assert.match(html, /正在整理星海旅行/)
  assert.match(html, /data-starsea-back="true"/)
  assert.match(html, /class="pp-starsea-root"/)
  assert.doesNotMatch(html, /data-starsea-root/)
  assert.doesNotMatch(html, /data-starsea-section/)
  assert.doesNotMatch(html, /data-starsea-retry="true"/)
})

test('GuideFlow initialStage=starsea：失败态显示错误文案与重试按钮', () => {
  let retried = 0
  const html = renderToStaticMarkup(
    React.createElement(GuideFlow, {
      flowers: null,
      starsea: null,
      starseaBusy: false,
      starseaError: '网络开小差了',
      initialStage: 'starsea',
      onRetryStarsea: () => {
        retried += 1
      },
    }),
  )
  assert.match(html, /data-starsea-error="true"/)
  assert.match(html, /星海旅行数据取不回来/)
  assert.match(html, /网络开小差了/)
  assert.match(html, /data-starsea-retry="true"/)
  assert.match(html, />重试</)
  assert.match(html, /data-starsea-back="true"/)
  assert.doesNotMatch(html, /data-starsea-section/)
  assert.doesNotMatch(html, /正在整理星海旅行/)
  assert.equal(retried, 0)
})

test('GuideFlow initialStage=starsea：快照就绪后渲染完整星海旅行页', () => {
  const html = renderToStaticMarkup(
    React.createElement(GuideFlow, {
      flowers: null,
      starsea,
      starseaBusy: false,
      starseaError: '',
      initialStage: 'starsea',
    }),
  )
  assert.match(html, /data-starsea-root="true"/)
  assert.match(html, /data-starsea-back="true"/)
  assert.match(html, /data-starsea-section="islands"/)
  assert.equal((html.match(/data-starsea-anchor=/g) ?? []).length, 7)
  assert.doesNotMatch(html, /data-starsea-busy/)
  assert.doesNotMatch(html, /data-starsea-error/)
  assert.doesNotMatch(html, /正在整理星海旅行/)
  assert.doesNotMatch(html, /data-guide-module="starsea"/)
})

test('GuideFlow 的星海壳层返回路径统一记录 starsea.back，ready 页不重复记录', async () => {
  const source = await readFile(new URL('../src/client/views/GuideFlow.tsx', import.meta.url), 'utf8')
  const close = source.match(/const closeStarsea = useCallback\(\(\) => \{[\s\S]*?\}, \[showHome\]\)/)
  assert.ok(close, 'closeStarsea useCallback missing')
  assert.match(close[0], /writeClientLog\('info', 'starsea\.back', \{\}\)/)
  assert.match(close[0], /showHome\(\)/)
  // 忙碌壳与错误壳的返回按钮都走同一个包装，错误态的“返回”按钮也不例外。
  assert.equal((source.match(/<StarseaShell onBack=\{closeStarsea\}>/g) ?? []).length, 2)
  assert.match(source, /onClick=\{closeStarsea\}[\s\S]{0,300}>\s*返回\s*<\/button>/)
  // ready 页由 StarseaGuide 自己记录 back，这里继续传 showHome 以免双记。
  assert.match(source, /<StarseaGuide starsea=\{starsea\} onBack=\{showHome\} \/>/)
})
