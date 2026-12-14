// Snapshot checks for the 赚大钱 guide (data/money.json).
// Run with: node --test test/money-data.test.mjs

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))

const money = read('../data/money.json')
const source = read('../data/money.source.json')

test('order 是收菜比价、接星订单、剩余时间赶海钓鱼三步', () => {
  assert.deepEqual(
    money.order.map((step) => step.title),
    ['收菜并比价', '接星订单', '剩余时间赶海或钓鱼'],
  )
  for (const step of money.order) assert.ok(step.text.trim().length > 0, `${step.title} 缺文案`)
})

test('oneOff 至少 3 条，格连高价家具标注开局前 3 次且文案含 200', () => {
  assert.ok(money.oneOff.length >= 3)
  const glenn = money.oneOff.find((entry) => entry.badge === '开局前 3 次')
  assert.ok(glenn, '缺「开局前 3 次」条目')
  assert.match(glenn.title, /格连/)
  assert.match(glenn.text, /200/)
  assert.match(glenn.text, /3 次/)
})

test('daily 只有星订单和今日菜市，每条 points 非空', () => {
  assert.deepEqual(
    money.daily.map((entry) => entry.id),
    ['stardash', 'greenmarket'],
  )
  for (const entry of money.daily) {
    assert.ok(entry.title.trim().length > 0)
    assert.ok(entry.text.trim().length > 0)
    assert.ok(Array.isArray(entry.points) && entry.points.length > 0, `${entry.title} 缺 points`)
    for (const point of entry.points) assert.ok(point.trim().length > 0)
  }
})

test('loop 四条循环路线，hint 都带具体碎钱数字', () => {
  assert.deepEqual(
    money.loop.map((entry) => entry.id),
    ['beachcombing', 'fishing', 'bugs', 'foraging'],
  )
  for (const entry of money.loop) {
    assert.ok(entry.text.trim().length > 0)
    assert.match(entry.hint, /\d/, `${entry.title} 的 hint 应有数字`)
  }
  assert.match(money.loop.find((entry) => entry.id === 'beachcombing').hint, /277/)
})

test('goals 三级房屋费用的阶梯是 1200 / 5000 / 50000', () => {
  assert.deepEqual(
    money.goals.map((goal) => goal.cost),
    [1200, 5000, 50000],
  )
  assert.deepEqual(
    money.goals.map((goal) => goal.name),
    ['迷你小瓦屋', '标致小房屋', '明净小房屋'],
  )
  for (const goal of money.goals) assert.ok(goal.requirement.trim().length > 0)
})

test('keep 清单恰好 6 条并含纯净雪花', () => {
  assert.equal(money.keep.length, 6)
  assert.ok(money.keep.some((entry) => entry.name === '纯净雪花'))
  const names = money.keep.map((entry) => entry.name)
  assert.equal(new Set(names).size, names.length, 'keep 名称不能重复')
})

test('ruler 至少 4 组，含 277 与 220 的最高价，且价格都在 0–1000', () => {
  assert.ok(money.ruler.length >= 4)
  const prices = money.ruler.flatMap((group) => group.items.map((item) => item.price))
  assert.ok(prices.includes(277), '缺锦绣龙虾 277')
  assert.ok(prices.includes(220), '缺哲罗鲑 / 黑鲔 220')
  for (const price of prices) {
    assert.ok(Number.isFinite(price) && price > 0 && price <= 1000, `价格越界：${price}`)
  }
  for (const group of money.ruler) {
    assert.ok(group.group.trim().length > 0)
    assert.ok(group.items.length > 0)
  }
})

test('sources 至少 2 条，快照带可解析的 generatedAt 与正确 stats', () => {
  assert.ok(money.sources.length >= 2)
  for (const entry of money.sources) {
    assert.ok(entry.label.trim().length > 0)
    assert.match(entry.url, /^https:\/\//)
  }

  assert.ok(!Number.isNaN(Date.parse(money.generatedAt)))
  assert.equal(money.version, 1)
  assert.deepEqual(money.stats, {
    order: 3,
    oneOff: 3,
    daily: 2,
    loop: 4,
    long: 4,
    goals: 3,
    keep: 6,
    ruler: 5,
    totals: { goalsMax: 50000 },
  })

  // The snapshot must not drift from the hand-curated source.
  for (const key of ['order', 'oneOff', 'daily', 'loop', 'long', 'goals', 'keep', 'ruler', 'sources']) {
    assert.deepEqual(money[key], source[key], `${key} 与 source 不一致`)
  }
})
