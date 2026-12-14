// Behaviour checks for the 攻略 (money guide) view.
// MoneyGuide.tsx is bundled to a temporary ESM file with esbuild, then rendered
// with react-dom/server so the tests exercise the real component under SSR —
// the same harness the fishing view uses.
//
// Run with: node --test test/money-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.money-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/views/MoneyGuide.tsx')],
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
  MoneyBackButton,
  MoneyGuide,
  findMoneySection,
  formatMoney,
  preferredScrollBehavior,
  reduceMoneySpy,
  shouldReduceMotion,
} = await import(
  pathToFileURL(join(tmpDir, 'MoneyGuide.mjs')).href
)

// ---------------------------------------------------------------------------
// Local fixture: mirrors the snapshot shape the money view consumes. It is
// deliberately inline rather than imported from generated data, so the view
// is proven to render from its props (and the test stays useful while the
// data task is still in flight).
// ---------------------------------------------------------------------------

const money = {
  version: 1,
  generatedAt: '2026-12-14T00:00:00.000Z',
  note: '数据来自社区攻略与玩法截图；价格是基础价，随版本浮动。',
  stats: { oneOff: 3, daily: 2, loop: 4, long: 4, ruler: 5 },
  order: [
    { title: '先把星订单交完', text: '每天 3 单，有上限，最稳的一笔。' },
    { title: '再逛今日菜市', text: '菜市每天刷新，优先卖当季高价作物。' },
    { title: '最后填零碎时间', text: '赶海、钓鱼、捕虫、砍树，随时能停。' },
  ],
  oneOff: [
    { title: '首卖加成', badge: '开局前 3 次', text: '前三次摆摊出售，每次额外 200 碎钱。' },
    { title: '露卡树 6 级', badge: '一次性', text: '升到 6 级解锁菜市摊位，之前只能摆地摊。' },
    { title: '主线到海滩', badge: '一次性', text: '推完海滩主线才会刷新海产，早去早赚。' },
  ],
  daily: [
    {
      id: 'star',
      title: '星订单',
      text: '每天重置，先接满再动别的。',
      points: ['每天 3 单', '每单 150 碎钱起', '交完额外给星尘'],
    },
    {
      id: 'market',
      title: '今日菜市',
      text: '当日行情，卖对品类差一倍。',
      points: ['每天刷新一次', '优先卖当季作物', '高价品留到 3 星再卖'],
    },
  ],
  loop: [
    { id: 'beach', title: '赶海', text: '沿海滩捡贝壳与海产，退潮后刷新。', hint: '约 277 碎钱 / 轮' },
    { id: 'fish', title: '钓鱼', text: '鱼点沿水边刷新，高价鱼看天气。', hint: '约 210 碎钱 / 轮' },
    { id: 'bug', title: '捕虫', text: '花田与林间，夜间出稀有虫。', hint: '约 180 碎钱 / 轮' },
    { id: 'wood', title: '砍树拾取', text: '顺路捡果子与木材，不占工具环。', hint: '约 120 碎钱 / 轮' },
  ],
  long: [
    {
      id: 'crop',
      title: '作物',
      text: '稳定现金流，按季节轮种。',
      tiers: ['540 碎钱 / 轮', '720 碎钱 / 轮', '900 碎钱 / 轮'],
    },
    {
      id: 'flower',
      title: '杂交花',
      text: '稀有花色单价高，但要看脸。',
      tiers: ['稀有花色 1,000+', '普通花色 200'],
    },
    { id: 'mushroom', title: '蘑菇', text: '雨后林下刷新，顺手就采。', tiers: ['雨天 +50%'] },
    { id: 'stall', title: '寄售架', text: '把囤货挂上去，离线也能卖。', tiers: [] },
  ],
  goals: [
    { name: '小木屋', cost: 1200, requirement: '评分 600' },
    { name: '双人小屋', cost: 8000, requirement: '评分 1,200' },
    { name: '花园洋房', cost: 50000, requirement: '评分 3,000' },
  ],
  keep: [
    { name: '纯净雪花', note: '冬季限定，后面合成要用' },
    { name: '流金石', note: '升级工具，别当废料卖' },
    { name: '露卡果', note: '露卡树升级材料' },
    { name: '星尘', note: '星订单交付要用' },
    { name: '稀有鱼', note: '博物馆收集' },
    { name: '杂交种子', note: '下一轮花色培育' },
  ],
  ruler: [
    {
      group: '海鲜',
      items: [{ name: '锦绣龙虾', price: 277 }, { name: '黑鲔', price: 220 }],
      note: '赶海与钓鱼共用行情。',
    },
    {
      group: '作物',
      items: [{ name: '南瓜', price: 96 }, { name: '草莓', price: 72 }],
      note: '当季价格更高。',
    },
    {
      group: '花材',
      items: [{ name: '稀有花色', price: 1000 }, { name: '普通花色', price: 200 }],
      note: '星级影响售价。',
    },
    {
      group: '矿物',
      items: [{ name: '流金石', price: 180 }, { name: '星尘', price: 60 }],
      note: '留作升级更划算。',
    },
    {
      group: '蘑菇',
      items: [{ name: '雨伞菇', price: 64 }, { name: '松茸', price: 150 }],
      note: '雨天刷新更多。',
    },
  ],
  sources: [
    { label: '社区收益整理', url: 'https://example.test/money/guide' },
    { label: '物价表截图', url: 'https://example.test/money/prices' },
    { label: '房屋升级清单', url: 'https://example.test/money/houses' },
  ],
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

function sliceBetween(markup, startToken, endToken) {
  const start = markup.indexOf(startToken)
  assert.ok(start > -1, `缺少起始标记：${startToken}`)
  const end = markup.indexOf(endToken, start + startToken.length)
  assert.ok(end > -1, `缺少结束标记：${endToken}`)
  return markup.slice(start, end)
}

// ---------------------------------------------------------------------------

test('页头与五个锚点按 每日顺序/每日必做/可循环刷/长线/收益标尺 顺序出现', () => {
  const markup = markupOnly(render(MoneyGuide, { money, onBack: () => {} }))

  const anchorTags = [...markup.matchAll(/<button[^>]*data-money-anchor="([a-z]+)"[^>]*>([^<]*)<\/button>/g)]
  assert.deepEqual(anchorTags.map(match => match[1]), ['order', 'daily', 'loop', 'long', 'ruler'])
  assert.deepEqual(anchorTags.map(match => match[2]), ['每日顺序', '每日必做', '可循环刷', '长线', '收益标尺'])
  assert.equal(countMatches(markup, /<button[^>]*data-money-anchor=/g), 5)

  // 五个锚点分区 + 两个区块内注解（开局一次性、目标与别卖）。
  const sections = [...markup.matchAll(/data-money-section="([a-zA-Z]+)"/g)].map(match => match[1])
  assert.deepEqual(sections, ['order', 'oneOff', 'daily', 'loop', 'long', 'goals', 'ruler'])
  for (const id of ['order', 'daily', 'loop', 'long', 'ruler']) {
    assert.ok(markup.includes(`id="pp-money-${id}"`), `分区应有 id：pp-money-${id}`)
  }

  // 默认高亮第一个分区，且只有一枚激活态。
  assert.ok(markup.includes('data-money-anchor="order" data-active="true"'))
  assert.equal(countMatches(markup, /data-active="true"/g), 1)
  assert.equal(countMatches(markup, /aria-current="true"/g), 1)

  // 页头：返回键、标题、副标题与右侧碎钱徽标。
  assert.ok(markup.includes('data-money-root="true"'))
  assert.ok(markup.includes('data-money-back="true"'))
  assert.ok(markup.includes('赚大钱'))
  assert.ok(markup.includes('先做每天有上限的，再填满零碎时间。'))
  assert.match(markup, /<span class="pp-money-coin">碎钱<\/span>/)
})

test('每日顺序渲染三张编号步骤卡，1/2/3 依次排列', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))
  const order = sliceBetween(markup, 'data-money-section="order"', 'data-money-section="oneOff"')

  const steps = [...order.matchAll(/data-money-step="(\d+)"/g)].map(match => Number(match[1]))
  assert.deepEqual(steps, [1, 2, 3])
  assert.equal(countMatches(order, /class="pp-money-step"/g), 3)

  const firstAt = order.indexOf('先把星订单交完')
  const secondAt = order.indexOf('再逛今日菜市')
  const thirdAt = order.indexOf('最后填零碎时间')
  assert.ok(firstAt > -1 && secondAt > firstAt && thirdAt > secondAt, '步骤标题应按 1/2/3 顺序出现')
  assert.ok(order.includes('每天 3 单，有上限，最稳的一笔。'))
})

test('开局一次性三条带金色 badge，并强调卖满 3 次即止', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))
  const oneOff = sliceBetween(markup, 'data-money-section="oneOff"', 'data-money-section="daily"')

  assert.equal(countMatches(oneOff, /data-money-oneoff="true"/g), 3)
  assert.equal(countMatches(oneOff, /class="pp-money-oneoff-badge"/g), 3)
  assert.ok(oneOff.includes('开局前 3 次'))
  assert.ok(oneOff.includes('200 碎钱'))
  assert.ok(oneOff.includes('卖满 3 次即止'))
  assert.ok(oneOff.includes('不是每日任务'))
})

test('每日必做两张卡，星订单带「3 单」与「150」', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))

  const dailies = [...markup.matchAll(/data-money-daily="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(dailies, ['star', 'market'])
  assert.equal(countMatches(markup, /class="pp-money-daily"/g), 2)

  const star = sliceBetween(markup, 'data-money-daily="star"', 'data-money-daily="market"')
  assert.match(star, /class="pp-money-daily-title">星订单</)
  assert.ok(star.includes('3 单'))
  assert.ok(star.includes('150'))
  assert.equal(countMatches(star, /<li>/g), 3)

  const market = sliceBetween(markup, 'data-money-daily="market"', 'data-money-section="loop"')
  assert.match(market, /class="pp-money-daily-title">今日菜市</)
  assert.ok(market.includes('当季作物'))
})

test('可循环刷四行，赶海 hint 是等宽数字且含 277', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))

  const rows = [...markup.matchAll(/data-money-loop="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(rows, ['beach', 'fish', 'bug', 'wood'])
  assert.equal(countMatches(markup, /class="pp-money-loop"/g), 4)

  const beach = sliceBetween(markup, 'data-money-loop="beach"', 'data-money-loop="fish"')
  assert.match(beach, /class="pp-money-loop-title">赶海</)
  assert.match(beach, /class="pp-money-loop-hint">约 277 碎钱 \/ 轮</)
})

test('长线四张卡，作物 tiers 渲染为金色胶囊并含 540', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))

  const cards = [...markup.matchAll(/data-money-long="([a-z]+)"/g)].map(match => match[1])
  assert.deepEqual(cards, ['crop', 'flower', 'mushroom', 'stall'])
  assert.equal(countMatches(markup, /class="pp-money-long"/g), 4)

  const crop = sliceBetween(markup, 'data-money-long="crop"', 'data-money-long="flower"')
  assert.ok(crop.includes('540'))
  assert.equal(countMatches(crop, /class="pp-money-tier"/g), 3)

  // 四张卡的 tiers 总数：3 + 2 + 1 + 0
  assert.equal(countMatches(markup, /class="pp-money-tier"/g), 6)
})

test('目标与别卖：房屋目标千分位 + 评分条件，右侧六枚保留清单', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))
  const goals = sliceBetween(markup, 'data-money-section="goals"', 'data-money-section="ruler"')

  assert.equal(countMatches(goals, /data-money-goal="\d+"/g), 3)
  assert.match(goals, /class="pp-money-goal-cost">1,200<small>碎钱<\/small>/)
  assert.match(goals, /class="pp-money-goal-cost">50,000<small>碎钱<\/small>/)
  assert.ok(goals.includes('评分 600'))

  assert.equal(countMatches(goals, /data-money-keep="/g), 6)
  assert.equal(countMatches(goals, /class="pp-money-keep-note"/g), 6)
  assert.match(goals, /class="pp-money-keep-name">纯净雪花</)
  assert.match(goals, /class="pp-money-keep-name">流金石</)

  // 千分位格式化本身也单独覆盖。
  assert.equal(formatMoney(1200), '1,200')
  assert.equal(formatMoney(50000), '50,000')
  assert.equal(formatMoney(1200000), '1,200,000')
  assert.equal(formatMoney(0), '0')
})

test('收益标尺五组卡，锦绣龙虾 277，页脚三条外链与免责声明', () => {
  const markup = markupOnly(render(MoneyGuide, { money }))

  const groups = [...markup.matchAll(/data-money-ruler="([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(groups, ['海鲜', '作物', '花材', '矿物', '蘑菇'])
  assert.equal(countMatches(markup, /class="pp-money-ruler"/g), 5)

  assert.ok(markup.includes('锦绣龙虾'))
  assert.match(markup, /class="pp-money-ruler-price">277<small>碎钱<\/small>/)
  assert.ok(markup.includes('具体物品价格去图鉴查；2 星约 +10%、3 星约 +30%'))

  assert.equal(countMatches(markup, /class="pp-money-source"/g), 3)
  assert.match(markup, /href="https:\/\/example\.test\/money\/guide"/)
  assert.equal(countMatches(markup, /target="_blank"/g), 3)
  assert.equal(countMatches(markup, /rel="noopener noreferrer"/g), 3)
  assert.ok(markup.includes('数据为社区整理，版本可能变化'))
})

test('点击锚点后 active 落在目标分区，滚动途中的中途高亮不会回跳', () => {
  let spy = reduceMoneySpy({ active: 'order', jumping: null }, { type: 'activate', id: 'long' })
  assert.deepEqual(spy, { active: 'long', jumping: 'long' })

  // 平滑滚动途中会依次经过每日必做 / 可循环刷；这些滚动更新必须被忽略。
  spy = reduceMoneySpy(spy, { type: 'scroll', id: 'daily' })
  assert.equal(spy.active, 'long')
  spy = reduceMoneySpy(spy, { type: 'scroll', id: 'loop' })
  assert.equal(spy.active, 'long')

  // scrollend（或兜底定时器）后仍停在点击目标，并恢复滚动监听。
  spy = reduceMoneySpy(spy, { type: 'settle' })
  assert.deepEqual(spy, { active: 'long', jumping: null })
  spy = reduceMoneySpy(spy, { type: 'scroll', id: 'ruler' })
  assert.deepEqual(spy, { active: 'ruler', jumping: null })

  // 没有 jump 时，普通滚动照常更新 active。
  assert.deepEqual(
    reduceMoneySpy(
      reduceMoneySpy({ active: 'order', jumping: null }, { type: 'scroll', id: 'daily' }),
      { type: 'scroll', id: 'loop' },
    ),
    { active: 'loop', jumping: null },
  )
})

test('prefers-reduced-motion 时不平滑滚动（CSS 媒体查询 + JS 判断）', () => {
  const markup = render(MoneyGuide, { money })
  const mediaAt = markup.indexOf('@media (prefers-reduced-motion: reduce)')
  assert.ok(mediaAt > -1, 'CSS 必须有 reduced-motion 覆盖')
  assert.ok(
    markup.slice(mediaAt, mediaAt + 500).includes('.pp-money-scroll{scroll-behavior:auto;}'),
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

  const section = { dataset: { moneySection: 'loop' } }
  const selectors = []
  const scroller = {
    querySelector: selector => {
      selectors.push(selector)
      return section
    },
  }

  assert.equal(findMoneySection(scroller, 'loop'), section)
  assert.deepEqual(selectors, ['[data-money-section="loop"]'])
  assert.equal(findMoneySection(null, 'loop'), null)
  assert.equal(findMoneySection(undefined, 'loop'), null)
})

test('money 缺失时渲染空态且不抛错；返回键只在有 onBack 时出现', () => {
  const markup = markupOnly(render(MoneyGuide, { money: null }))
  assert.ok(markup.includes('data-money-empty="data"'))
  assert.ok(markup.includes('攻略数据暂时不可用'))
  assert.equal(countMatches(markup, /data-money-anchor="/g), 0)
  assert.equal(countMatches(markup, /data-money-section="/g), 0)
  assert.equal(countMatches(markup, /data-money-back=/g), 0)
  assert.doesNotThrow(() => render(MoneyGuide, { money: undefined }))

  const withBack = markupOnly(render(MoneyGuide, { money: null, onBack: () => {} }))
  assert.ok(withBack.includes('data-money-back="true"'))
  assert.ok(withBack.includes('class="pp-money-empty-action"'))
  assert.ok(withBack.includes('返回攻略'))

  // 返回键把点击交给 onBack 回调。
  let backCalls = 0
  const onBack = () => { backCalls += 1 }
  const button = MoneyBackButton({ onBack })
  assert.equal(button.type, 'button')
  assert.equal(button.props['data-money-back'], 'true')
  assert.equal(button.props['aria-label'], '返回攻略')
  button.props.onClick()
  assert.equal(backCalls, 1)
  assert.equal(MoneyBackButton({}).props.onClick, undefined)
})
