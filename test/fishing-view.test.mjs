// Behaviour checks for the 攻略 (fishing guide) view.
// FishingGuide.tsx is bundled to a temporary ESM file with esbuild, then rendered
// with react-dom/server so the tests exercise the real component under SSR —
// the same harness the flower views use.
//
// Run with: node --test test/fishing-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.fishing-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/views/FishingGuide.tsx')],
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

const {
  FishingBackButton,
  FishingGuide,
  findSection,
  preferredScrollBehavior,
  reduceScrollSpy,
  shouldReduceMotion,
} = await import(
  pathToFileURL(join(tmpDir, 'FishingGuide.mjs')).href
)

// ---------------------------------------------------------------------------
// Local fixture: mirrors t1's `data/fishing.json` shape. Deliberately does not
// import the generated data file, so this test proves the view renders from a
// snapshot prop (and stays useful while t1 is still in flight).
// ---------------------------------------------------------------------------

const snapshot = {
  version: 'test',
  generatedAt: '2026-12-14T00:00:00.000Z',
  note: '数据来自社区攻略与玩法截图；标「实测」的条目为玩家对照实验。',
  sources: [
    { name: '星布谷地 Wiki · 钓鱼', url: 'https://example.test/wiki/fishing', note: '鱼类图鉴与出没时间' },
    { name: '社区钓鱼攻略', url: 'https://example.test/guide/fishing', note: '解锁链路与操作细节' },
  ],
  stats: { waters: 5, fishRefs: 13, top: 10, weatherFish: 6, measured: 8 },
  start: {
    unlock: [
      '推主线到钓鱼任务，取得第一根钓竿',
      '前往任意天然水域，按提示把钓竿放进工具环',
      '露卡树 13 级开放高山，才能去高山湖',
    ],
    steps: [
      '工具环里选钓竿（PC 按 Tab）',
      '按住抛竿，把白色落点圈压在鱼影上，圈变成实线再松手',
      '浮漂下沉、出现咬钩提示后按住收线',
      '海鱼把鱼线拉红时松手，变白再继续',
    ],
    negatives: ['没有鱼饵', '没有钓竿升级'],
    pitfalls: [
      '落点圈没变实线就松手，鱼不会咬钩',
      '收线一直按住，遇到红线容易断线',
      '天气限定的鱼在晴天不会出现',
      '鱼点里的鱼会随时间与季节轮换',
    ],
    tips: [
      { text: '闪光鱼是稀有鱼，进背包后收藏价值高于普通鱼。', measured: true },
    ],
    dishes: [
      { name: '香煎河鱼', tier: 'I', duration: '25 秒' },
      { name: '海鲜杂烩', tier: 'II', duration: '以游戏内说明为准' },
    ],
  },
  waters: [
    {
      id: 'river',
      name: '河流',
      access: '默认开放',
      howTo: '平原与城镇附近的浅水，落点圈较小，适合练手。',
      fish: [
        { name: '青鱼', water: '河流', time: '白天', season: '禾夏', weather: '晴天', region: '平原', quality: '普通' },
        { name: '白条', water: '河流', time: '清晨', season: '禾夏', weather: '晴天', region: '平原', quality: '普通' },
        { name: '红薄荷神仙鱼', water: '河流', time: '夜晚', season: '禾夏', weather: '晴天', region: '平原', quality: '稀有' },
      ],
      tips: [{ text: '河流全天都有鱼，缺鱼饵时先来这里。', measured: false }],
    },
    {
      id: 'lake',
      name: '湖泊',
      access: '默认开放',
      howTo: '湖面开阔，落点圈大，适合钓体型更大的鱼。',
      fish: [
        { name: '鲈鱼', water: '湖泊', time: '白天', season: '禾夏', weather: '晴天', region: '平原', quality: '普通' },
        { name: '锦鲤', water: '湖泊', time: '白天', season: '沐雪季', weather: '晴天', region: '平原', quality: '稀有' },
        { name: '湖泊鲟', water: '湖泊', time: '夜晚', season: '沐雪季', weather: '雨天', region: '平原', quality: '稀有' },
      ],
      tips: [],
    },
    {
      id: 'waterfall',
      name: '瀑布',
      access: '露卡树 6 级',
      howTo: '瀑布潭水，落点圈常被水流推开，要多抛几次。',
      fish: [
        { name: '红月雷龙', water: '瀑布', time: '夜晚', season: '禾夏', weather: '雨天', region: '山谷', quality: '稀有' },
      ],
      tips: [],
    },
    {
      id: 'mountain',
      name: '高山湖',
      access: '露卡树 13 级开放高山',
      howTo: '从简木斜坡上到高山湖，水深，鱼影大。',
      fish: [
        { name: '哲罗鲑', water: '高山湖', time: '白天', season: '沐雪季', weather: '晴天', region: '高山', quality: '稀有' },
        { name: '高原鳅', water: '高山湖', time: '傍晚', season: '沐雪季', weather: '晴天', region: '高山', quality: '普通' },
        { name: '雪鲑', water: '高山湖', time: '夜晚', season: '沐雪季', weather: '雪天', region: '高山', quality: '稀有' },
      ],
      tips: [],
    },
    {
      id: 'sea',
      name: '海洋',
      access: '完成钓鱼解锁后前往海滩',
      howTo: '海边抛竿，海鱼会拉红线，要及时松手。',
      fish: [
        { name: '黑鲔', water: '海洋', time: '夜晚', season: '禾夏', weather: '晴天', region: '海滩', quality: '稀有' },
        { name: '彩虹仙女龙鱼', water: '海洋', time: '白天', season: '禾夏', weather: '晴天', region: '海滩', quality: '稀有' },
        { name: '月亮鱼', water: '海洋', time: '夜晚', season: '沐雪季', weather: '晴天', region: '海滩', quality: '稀有' },
      ],
      tips: [
        { text: '海鱼拉红时松手，等线变白再收。', measured: true },
      ],
    },
  ],
  pond: {
    params: [
      { label: '成鱼池', value: '6', unit: '条', measured: true },
      { label: '单条收线', value: '约 25', unit: '秒', measured: true },
      { label: '鱼点平均间距', value: '约 15', unit: '格', measured: true },
      { label: '单池水体', value: '13 × 13', measured: true },
      { label: '池间留空', value: '4 ～ 5', unit: '格', measured: true },
    ],
    diagrams: [
      {
        id: 'single',
        title: '单池渔场',
        size: '13 × 13',
        gap: '与其他水体隔 4 ～ 5 格',
        caption: '一个 13 × 13 的水体，四边留出 4 ～ 5 格空位，鱼点会沿水边刷新。',
      },
      {
        id: 'pair',
        title: '双池渔场',
        size: '13 × 13 + 8 × 8',
        gap: '两池之间隔 4 ～ 5 格',
        caption: '大池钓成鱼，小池养小鱼，两池相邻但不要贴边。',
      },
    ],
    comparison: [
      { label: '单池 13 × 13', detail: '每小时约 3 轮' },
      { label: '双池 13 × 13 + 8 × 8', detail: '每小时约 5 轮' },
      { label: '池间留空 4 格', detail: '鱼点刷新更密' },
    ],
    cycle: {
      steps: ['钓走池里的成鱼', '留小鱼继续长', '换池钓另一组', '回到第一池收成鱼'],
      note: '循环渔场比死守一个池子稳定。',
    },
    cautions: [
      { text: '实测数据来自玩家对照实验，版本更新后可能变化。', measured: true },
      { text: '水池周围放装饰可能影响鱼点刷新。', measured: false },
    ],
  },
  value: {
    top: [
      { fish: '哲罗鲑', price: 220, water: '高山湖', time: '白天', season: '沐雪季', region: '高山' },
      { fish: '黑鲔', price: 220, water: '海洋', time: '夜晚', season: '禾夏', region: '海滩' },
      { fish: '彩虹仙女龙鱼', price: 206, water: '海洋', time: '白天', season: '禾夏', region: '海滩' },
      { fish: '锦鲤', price: 204, water: '湖泊', time: '白天', season: '沐雪季', region: '平原' },
      { fish: '雪鲑', price: 202, water: '高山湖', time: '夜晚', season: '沐雪季', region: '高山' },
      { fish: '红月雷龙', price: 200, water: '瀑布', time: '夜晚', season: '禾夏', region: '山谷' },
      { fish: '湖泊鲟', price: 198, water: '湖泊', time: '夜晚', season: '沐雪季', region: '平原' },
      { fish: '红薄荷神仙鱼', price: 195, water: '河流', time: '夜晚', season: '禾夏', region: '平原' },
      { fish: '青鱼', price: 192, water: '河流', time: '白天', season: '禾夏', region: '平原' },
      { fish: '月亮鱼', price: 189, water: '海洋', time: '夜晚', season: '沐雪季', region: '海滩' },
    ],
    weatherFish: [
      { fish: '红月雷龙', water: '瀑布', time: '夜晚', weather: '雨天', season: '禾夏' },
      { fish: '湖泊鲟', water: '湖泊', time: '夜晚', weather: '雨天', season: '沐雪季' },
      { fish: '雪鲑', water: '高山湖', time: '夜晚', weather: '雪天', season: '沐雪季' },
      { fish: '彩虹仙女龙鱼', water: '海洋', time: '白天', weather: '晴天', season: '禾夏' },
      { fish: '锦鲤', water: '湖泊', time: '白天', weather: '晴天', season: '沐雪季' },
      { fish: '月亮鱼', water: '海洋', time: '夜晚', weather: '晴天', season: '沐雪季' },
    ],
    notes: [
      '价格是基础价，受体型与品质影响；这里只列基础价做横向比较。',
      '天气限定鱼只在对应天气出现，收益更高。',
    ],
  },
  collect: {
    donate: '把鱼捐给博物馆可以解锁图鉴奖励。',
    milestones: [
      { count: 10, reward: '小型鱼缸' },
      { count: 20, reward: '钓鱼之力 II' },
      { count: 40, reward: '金色钓竿皮肤' },
    ],
    fourSeasons: '四个季节各有一套鱼点，换季前钓完当季限定。',
    uses: ['多余鱼可做料理', '可捐博物馆', '可送友邻'],
  },
}

function render(component, props) {
  return renderToStaticMarkup(React.createElement(component, props))
}

function countMatches(markup, pattern) {
  return (markup.match(pattern) ?? []).length
}

// Data attributes also appear inside the inline <style> block
// (e.g. `[data-active="true"]`), so count only the rendered markup.
function markupOnly(markup) {
  return markup.replace(/<style>[\s\S]*?<\/style>/g, '')
}

function diagramSlice(markup, id) {
  const start = markup.indexOf(`data-fishing-diagram="${id}"`)
  assert.ok(start > -1, `缺少示意图：${id}`)
  const end = markup.indexOf('data-fishing-diagram="', start + 1)
  return markup.slice(start, end === -1 ? undefined : end)
}

const noop = () => {}

function measuredCountOf(data) {
  const items = [
    ...data.start.tips,
    ...data.waters.flatMap(water => water.tips ?? []),
    ...data.pond.params,
    ...data.pond.cautions,
  ]
  return items.filter(item => item.measured === true).length
}

// ---------------------------------------------------------------------------

test('四个锚点按 上手/鱼点/渔场/收益 顺序出现，并各自对应一个分区', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))

  const anchors = [...markup.matchAll(/data-fishing-anchor="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(anchors, ['start', 'spots', 'pond', 'value'])
  assert.equal(countMatches(markup, /data-fishing-section="[a-z]+"/g), 4)

  const sections = [...markup.matchAll(/data-fishing-section="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(sections, ['start', 'spots', 'pond', 'value'])

  for (const id of ['start', 'spots', 'pond', 'value']) {
    assert.ok(markup.includes(`id="pp-fishing-${id}"`), `分区应有 id：pp-fishing-${id}`)
  }

  // 默认高亮第一个分区，且只有一枚激活态。
  assert.ok(markup.includes('data-fishing-anchor="start" data-active="true"'))
  assert.equal(countMatches(markup, /data-active="true"/g), 1)
  assert.match(markup, /aria-current="true"/)

  // 页头返回键与标题。
  assert.ok(markup.includes('data-fishing-back="true"'))
  assert.ok(markup.includes('钓鱼大师'))
})

test('鱼点分区渲染五张水域卡，高山湖带上「13」与「简木斜坡」', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))

  const waters = [...markup.matchAll(/data-fishing-water="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(waters, ['river', 'lake', 'waterfall', 'mountain', 'sea'])
  assert.equal(waters.length, 5)

  const mountainStart = markup.indexOf('data-fishing-water="mountain"')
  assert.ok(mountainStart > -1)
  const mountainCard = markup.slice(
    mountainStart,
    markup.indexOf('data-fishing-water="sea"', mountainStart),
  )
  // 13 级解锁在通行标签里，斜坡在进入方式里，代表鱼在鱼行里。
  assert.match(mountainCard, /class="pp-fishing-access">露卡树 13 级开放高山</)
  assert.match(mountainCard, /class="pp-fishing-water-how">从简木斜坡上到高山湖，水深，鱼影大。</)
  assert.match(mountainCard, /class="pp-fishing-fish-name">哲罗鲑</)
  assert.match(mountainCard, /class="pp-fishing-fish-meta">白天 · 沐雪季 · 晴天</)

  // 代表鱼同时给出名字与出没时段。
  assert.match(
    markup,
    /class="pp-fishing-fish-name">红薄荷神仙鱼<\/span><span class="pp-fishing-fish-meta">夜晚 · 禾夏 · 晴天</,
  )
})

test('只要标记 measured 就打「实测」徽标，数量与快照一致（≥5）', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))
  const expected = measuredCountOf(snapshot)

  assert.ok(expected >= 5, `fixture 至少要有 5 条实测，实际 ${expected}`)
  assert.equal(expected, 8)
  assert.equal(countMatches(markup, /data-fishing-measured="true"/g), expected)
  assert.equal(countMatches(markup, />实测</g), expected)
})

test('渔场分区渲染两张示意图，尺寸与间距照搬快照', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))

  assert.equal(countMatches(markup, /data-fishing-diagram="[a-z]+"/g), 2)
  assert.ok(markup.includes('data-fishing-diagram="single"'))
  assert.ok(markup.includes('data-fishing-diagram="pair"'))
  assert.ok(markup.includes('13 × 13'))
  assert.ok(markup.includes('13 × 13 + 8 × 8'))
  assert.ok(markup.includes('两池之间隔 4 ～ 5 格'))

  // 示意图按真实比例画两个圆角水体，而不是等宽占位。
  assert.match(markup, /aspect-ratio:13\s*\/\s*13/)
  assert.match(markup, /aspect-ratio:8\s*\/\s*8/)
  assert.equal(countMatches(markup, /class="pp-fishing-pond"/g), 3)
  assert.equal(countMatches(markup, /pp-fishing-gap-arrow/g), 2)

  // 五条实测参数全部在渔场分区里。
  for (const label of ['成鱼池', '单条收线', '鱼点平均间距', '单池水体', '池间留空']) {
    assert.ok(markup.includes(label), `参数条应有：${label}`)
  }
})

test('双池示意图的间距标注画在两个塘之间，而不是行下方', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))
  const pair = diagramSlice(markup, 'pair')

  const rowAt = pair.indexOf('class="pp-fishing-pond-row"')
  const firstPondAt = pair.indexOf('class="pp-fishing-pond-wrap"', rowAt)
  const gapAt = pair.indexOf('class="pp-fishing-gap"', firstPondAt)
  const secondPondAt = pair.indexOf('class="pp-fishing-pond-wrap"', firstPondAt + 1)
  const gapEndAt = pair.indexOf('</div>', gapAt)

  assert.ok(rowAt > -1, '两个塘应放在同一个并排容器里')
  assert.ok(firstPondAt > rowAt, '第一个塘应在并排容器内')
  assert.ok(gapAt > firstPondAt && gapAt < secondPondAt, '间距标注必须夹在两个塘之间')
  assert.ok(gapEndAt > gapAt && gapEndAt < secondPondAt, '间距标注应在第二个塘开始前结束')

  const gapMarkup = pair.slice(gapAt, secondPondAt)
  assert.match(gapMarkup, /data-fishing-gap="between"/)
  assert.match(gapMarkup, /aria-label="两池之间隔 4 ～ 5 格"/)
  assert.ok(gapMarkup.includes('4 ～ 5 格'), '窄列里只放实测距离')
  assert.ok(gapMarkup.includes('pp-fishing-gap-arrow'))

  // 单池图没有「两塘之间」，说明仍保留在行下方。
  const single = diagramSlice(markup, 'single')
  assert.match(single, /class="pp-fishing-gap pp-fishing-gap-below"/)
  assert.ok(single.includes('与其他水体隔 4 ～ 5 格'))
})

test('收益分区用两列行渲染 10 条高价鱼，不用 <table>', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))

  assert.equal(countMatches(markup, /class="pp-fishing-rank"/g), 10)
  assert.ok(!markup.includes('<table'))

  // 逐行检查：名次、鱼名、元信息与「基础价」金额必须落在同一行里。
  const rankRows = markup.split('class="pp-fishing-rank"').slice(1)
  assert.equal(rankRows.length, 10)
  assert.match(
    rankRows[0],
    /class="pp-fishing-rank-name"><span class="pp-fishing-rank-no">1<\/span>哲罗鲑</,
  )
  assert.match(rankRows[0], /class="pp-fishing-rank-meta">高山湖 · 白天 · 沐雪季</)
  assert.match(rankRows[0], /class="pp-fishing-rank-price">220<small>碎钱<\/small>/)
  assert.match(
    rankRows[9],
    /class="pp-fishing-rank-name"><span class="pp-fishing-rank-no">10<\/span>月亮鱼</,
  )
  assert.match(rankRows[9], /class="pp-fishing-rank-price">189<small>碎钱<\/small>/)
  assert.ok(markup.includes('基础价口径'))

  // 每条鱼都带水域 / 时段 / 季节，行内是两列（名称+元信息 / 价格）。
  assert.equal(countMatches(markup, /class="pp-fishing-rank-name"/g), 10)
  assert.equal(countMatches(markup, /class="pp-fishing-rank-price"/g), 10)

  // 天气限定鱼与收集用途也要出现。
  assert.ok(markup.includes('天气与时段限定'))
  assert.ok(markup.includes('雪天'))
  assert.ok(markup.includes('收集与用途'))
  assert.ok(markup.includes('收集里程碑'))
  assert.ok(markup.includes('四个季节各有一套鱼点'))
})

test('页脚列出参考来源并带上版本免责声明', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot }))

  assert.equal(countMatches(markup, /class="pp-fishing-source"/g), 2)
  assert.ok(markup.includes('href="https://example.test/wiki/fishing"'))
  assert.match(markup, /target="_blank"/)
  assert.match(markup, /rel="noreferrer noopener"/)
  assert.ok(markup.includes('社区整理，版本差异以游戏内为准'))
})

test('snapshot 为 null 时渲染空态且不抛错', () => {
  const markup = markupOnly(render(FishingGuide, { snapshot: null }))

  assert.ok(markup.includes('data-fishing-empty="data"'))
  assert.ok(markup.includes('攻略数据暂时不可用'))
  assert.ok(markup.includes('data-fishing-back="true"'))
  assert.equal(countMatches(markup, /data-fishing-anchor="/g), 0)
  assert.equal(countMatches(markup, /data-fishing-section="/g), 0)

  // undefined 也按缺数据处理，不因访问属性而抛错。
  assert.doesNotThrow(() => render(FishingGuide, { snapshot: undefined }))
})

test('分区数据缺失时只跳过该段，其余分区照常渲染', () => {
  const partial = { value: snapshot.value, sources: snapshot.sources }
  const markup = markupOnly(render(FishingGuide, { snapshot: partial }))

  assert.equal(countMatches(markup, /data-fishing-section="[a-z]+"/g), 4)
  assert.ok(markup.includes('上手资料还没整理好'))
  assert.ok(markup.includes('鱼点资料还没整理好'))
  assert.ok(markup.includes('渔场资料还没整理好'))
  assert.ok(markup.includes('哲罗鲑'))
})

test('点击锚点后 active 落在目标分区，滚动途中的中途高亮不会回跳', () => {
  let spy = reduceScrollSpy({ active: 'start', jumping: null }, { type: 'activate', id: 'pond' })
  assert.deepEqual(spy, { active: 'pond', jumping: 'pond' })

  // 平滑滚动途中会依次经过鱼点 / 收益；这些滚动更新必须被忽略。
  spy = reduceScrollSpy(spy, { type: 'scroll', id: 'spots' })
  assert.equal(spy.active, 'pond')
  spy = reduceScrollSpy(spy, { type: 'scroll', id: 'value' })
  assert.equal(spy.active, 'pond')

  // scrollend（或兜底定时器）后仍停在点击目标，并恢复滚动监听。
  spy = reduceScrollSpy(spy, { type: 'settle' })
  assert.deepEqual(spy, { active: 'pond', jumping: null })
  spy = reduceScrollSpy(spy, { type: 'scroll', id: 'value' })
  assert.deepEqual(spy, { active: 'value', jumping: null })

  // 没有 jump 时，普通滚动照常更新 active。
  assert.deepEqual(
    reduceScrollSpy(
      reduceScrollSpy({ active: 'start', jumping: null }, { type: 'scroll', id: 'spots' }),
      { type: 'scroll', id: 'pond' },
    ),
    { active: 'pond', jumping: null },
  )
})

test('返回键把点击交给 onBack 回调，空态也复用该回调', () => {
  let backCalls = 0
  const onBack = () => { backCalls += 1 }
  const button = FishingBackButton({ onBack })

  assert.equal(button.type, 'button')
  assert.equal(button.props['data-fishing-back'], 'true')
  assert.equal(button.props['aria-label'], '返回攻略')
  assert.equal(button.props.onClick, onBack)
  button.props.onClick()
  assert.equal(backCalls, 1)

  // 没有 onBack 时不挂处理器，点击不会凭空回调。
  assert.equal(FishingBackButton({}).props.onClick, undefined)

  // 空态的「返回攻略」同样只透传宿主的 onBack。
  const markup = markupOnly(render(FishingGuide, { snapshot: null, onBack }))
  assert.ok(markup.includes('class="pp-fishing-empty-action"'))
  assert.ok(markup.includes('返回攻略'))
})

test('prefers-reduced-motion 时不平滑滚动（CSS 媒体查询 + JS 判断）', () => {
  const markup = render(FishingGuide, { snapshot })
  const mediaAt = markup.indexOf('@media (prefers-reduced-motion: reduce)')
  assert.ok(mediaAt > -1, 'CSS 必须有 reduced-motion 覆盖')
  assert.ok(
    markup.slice(mediaAt, mediaAt + 500).includes('.pp-fishing-scroll{scroll-behavior:auto;}'),
  )

  // Node 环境没有 window，默认平滑滚动。
  assert.equal(shouldReduceMotion(), false)
  assert.equal(preferredScrollBehavior(), 'smooth')

  const originalWindow = globalThis.window
  globalThis.window = {
    matchMedia: query => ({ matches: query === '(prefers-reduced-motion: reduce)' }),
  }
  try {
    assert.equal(shouldReduceMotion(), true)
    assert.equal(preferredScrollBehavior(), 'auto')
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('分区定位限制在滚动容器内，不依赖全局 document', () => {
  assert.equal(typeof globalThis.document, 'undefined')

  const section = { dataset: { fishingSection: 'pond' } }
  const selectors = []
  const scroller = {
    querySelector: selector => {
      selectors.push(selector)
      return section
    },
  }

  assert.equal(findSection(scroller, 'pond'), section)
  assert.deepEqual(selectors, ['[data-fishing-section="pond"]'])
  assert.equal(findSection(null, 'pond'), null)
  assert.equal(findSection(undefined, 'pond'), null)
})
