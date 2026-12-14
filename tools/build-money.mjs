#!/usr/bin/env node
/**
 * Build the 赚大钱 snapshot (data/money.json) from the hand-curated guide source.
 *
 * Input
 *   data/money.source.json  order / oneOff / daily / loop / long / goals / keep /
 *                           ruler / sources, curated from petitplanetrecipes and
 *                           Output Lag
 *
 * Output
 *   data/money.json         the same structure plus generatedAt and stats, read
 *                           by the view and backend at runtime
 *
 * The build refuses to ship a snapshot the view cannot render: every section has
 * a minimum length, ids are unique, the goal ladder is exactly 1200 / 5000 /
 * 50000, prices stay inside 0–1000 and text fields are non-empty.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const p = (relative) => fileURLToPath(new URL(relative, ROOT))

const SOURCE = 'data/money.source.json'
const OUT = 'data/money.json'

const DAILY_IDS = ['stardash', 'greenmarket']
const GOAL_COSTS = [1200, 5000, 50000]
const ORDER_COUNT = 3
const KEEP_COUNT = 6
const PRICE_MIN = 0
const PRICE_MAX = 1000

class BuildError extends Error {
  constructor(step, message) {
    super(message)
    this.name = 'BuildError'
    this.step = step
  }
}

function log(event, fields = {}) {
  const tail = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ')
  console.log(`[build-money] ${event}${tail ? ` ${tail}` : ''}`)
}

function fail(step, message) {
  throw new BuildError(step, message)
}

function expectObject(value, where) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail('inputs', `${where} 必须是对象，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectArray(value, where) {
  if (!Array.isArray(value)) fail('inputs', `${where} 必须是数组，实际 ${JSON.stringify(value)}`)
  return value
}

function expectString(value, where) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail('inputs', `${where} 必须是非空字符串，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectStrings(value, where) {
  expectArray(value, where)
  value.forEach((entry, index) => expectString(entry, `${where}[${index}]`))
  return value
}

/** Every numeric field must be a finite positive number; prices get a ceiling. */
function expectNumber(value, where, { max } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    fail('inputs', `${where} 必须是有限正数，实际 ${JSON.stringify(value)}`)
  }
  if (max !== undefined && value > max) {
    fail('inputs', `${where} 必须不超过 ${max}，实际 ${value}`)
  }
  return value
}

function expectMinLength(list, where, min) {
  expectArray(list, where)
  if (list.length < min) {
    fail('inputs', `${where} 至少 ${min} 条，实际 ${list.length}`)
  }
  return list
}

function checkUniqueIds(entries, where) {
  const seen = new Map()
  entries.forEach((entry, index) => {
    expectString(entry?.id, `${where}[${index}].id`)
    const id = entry.id
    if (seen.has(id)) fail('inputs', `${where} 里 id ${id} 重复（第 ${seen.get(id)} 与第 ${index} 条）`)
    seen.set(id, index)
  })
}

function validateSource(source) {
  expectObject(source, SOURCE)
  if (source.version !== 1) {
    fail('inputs', `${SOURCE} 的 version 必须是 1，实际 ${JSON.stringify(source.version)}`)
  }
  expectString(source.note, 'note')

  const order = expectArray(source.order, 'order')
  if (order.length !== ORDER_COUNT) {
    fail('inputs', `order 应恰好 ${ORDER_COUNT} 步，实际 ${order.length}`)
  }
  order.forEach((step, index) => {
    expectObject(step, `order[${index}]`)
    expectString(step.title, `order[${index}].title`)
    expectString(step.text, `order[${index}].text`)
  })

  const oneOff = expectMinLength(source.oneOff, 'oneOff', 3)
  oneOff.forEach((entry, index) => {
    expectObject(entry, `oneOff[${index}]`)
    expectString(entry.title, `oneOff[${index}].title`)
    expectString(entry.badge, `oneOff[${index}].badge`)
    expectString(entry.text, `oneOff[${index}].text`)
  })

  const daily = expectArray(source.daily, 'daily')
  const dailyIds = daily.map((entry) => entry?.id)
  if (dailyIds.join(',') !== DAILY_IDS.join(',')) {
    fail('inputs', `daily 的 id 必须是 ${DAILY_IDS.join('/')} 且顺序不变，实际 ${dailyIds.join('/') || '空'}`)
  }
  daily.forEach((entry, index) => {
    expectObject(entry, `daily[${index}]`)
    expectString(entry.title, `daily[${index}].title`)
    expectString(entry.text, `daily[${index}].text`)
    const points = expectMinLength(entry.points, `daily[${index}].points`, 1)
    expectStrings(points, `daily[${index}].points`)
  })

  const loop = expectMinLength(source.loop, 'loop', 4)
  loop.forEach((entry, index) => {
    expectObject(entry, `loop[${index}]`)
    expectString(entry.title, `loop[${index}].title`)
    expectString(entry.text, `loop[${index}].text`)
    expectString(entry.hint, `loop[${index}].hint`)
  })

  const long = expectMinLength(source.long, 'long', 3)
  long.forEach((entry, index) => {
    expectObject(entry, `long[${index}]`)
    expectString(entry.title, `long[${index}].title`)
    expectString(entry.text, `long[${index}].text`)
    expectStrings(entry.tiers, `long[${index}].tiers`)
  })

  checkUniqueIds([...daily, ...loop], 'daily/loop')

  if (daily.length !== DAILY_IDS.length) {
    fail('inputs', `daily 应恰好 ${DAILY_IDS.length} 条，实际 ${daily.length}`)
  }

  const goals = expectArray(source.goals, 'goals')
  if (goals.length !== GOAL_COSTS.length) {
    fail('inputs', `goals 应恰好 ${GOAL_COSTS.length} 条，实际 ${goals.length}`)
  }
  let previousCost = 0
  goals.forEach((goal, index) => {
    expectObject(goal, `goals[${index}]`)
    expectString(goal.name, `goals[${index}].name`)
    expectString(goal.requirement, `goals[${index}].requirement`)
    expectNumber(goal.cost, `goals[${index}].cost`)
    if (goal.cost <= previousCost) {
      fail('inputs', `goals 的 cost 必须递增：goals[${index}] cost=${goal.cost} 不高于上一条 ${previousCost}`)
    }
    previousCost = goal.cost
    if (goal.cost !== GOAL_COSTS[index]) {
      fail('inputs', `goals[${index}].cost 必须是 ${GOAL_COSTS[index]}，实际 ${goal.cost}`)
    }
  })

  const keep = expectArray(source.keep, 'keep')
  if (keep.length !== KEEP_COUNT) {
    fail('inputs', `keep 应恰好 ${KEEP_COUNT} 条，实际 ${keep.length}`)
  }
  const keepNames = new Set()
  keep.forEach((entry, index) => {
    expectObject(entry, `keep[${index}]`)
    expectString(entry.name, `keep[${index}].name`)
    expectString(entry.note, `keep[${index}].note`)
    if (keepNames.has(entry.name)) fail('inputs', `keep 里 ${entry.name} 重复出现`)
    keepNames.add(entry.name)
  })

  const ruler = expectMinLength(source.ruler, 'ruler', 4)
  ruler.forEach((group, index) => {
    expectObject(group, `ruler[${index}]`)
    expectString(group.group, `ruler[${index}].group`)
    expectString(group.note, `ruler[${index}].note`)
    const items = expectMinLength(group.items, `ruler[${index}].items`, 1)
    items.forEach((item, itemIndex) => {
      expectObject(item, `ruler[${index}].items[${itemIndex}]`)
      expectString(item.name, `ruler[${index}].items[${itemIndex}].name`)
      expectNumber(item.price, `ruler[${index}].items[${itemIndex}].price`, { max: PRICE_MAX })
      if (item.price < PRICE_MIN) {
        fail('inputs', `ruler[${index}].items[${itemIndex}].price 必须不小于 ${PRICE_MIN}`)
      }
    })
  })

  const sources = expectMinLength(source.sources, 'sources', 2)
  sources.forEach((entry, index) => {
    expectObject(entry, `sources[${index}]`)
    expectString(entry.label, `sources[${index}].label`)
    expectString(entry.url, `sources[${index}].url`)
  })

  return {
    order: order.length,
    oneOff: oneOff.length,
    daily: daily.length,
    loop: loop.length,
    long: long.length,
    goals: goals.length,
    keep: keep.length,
    ruler: ruler.length,
    sources: sources.length,
  }
}

async function readSource() {
  let raw
  try {
    raw = await readFile(p(SOURCE), 'utf8')
  } catch (error) {
    fail('inputs', `读取 ${SOURCE} 失败：${error.message}`)
  }
  try {
    return JSON.parse(raw)
  } catch (error) {
    fail('inputs', `${SOURCE} 不是合法 JSON：${error.message}`)
  }
}

async function main() {
  log('read source', { source: SOURCE })

  const source = await readSource()
  const counts = validateSource(source)

  const summary = Object.entries(counts)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ')
  log('validate ok', { counts: summary })

  const goalsMax = Math.max(...source.goals.map((goal) => goal.cost))

  const output = {
    version: source.version,
    generatedAt: new Date().toISOString(),
    note: source.note,
    stats: {
      order: counts.order,
      oneOff: counts.oneOff,
      daily: counts.daily,
      loop: counts.loop,
      long: counts.long,
      goals: counts.goals,
      keep: counts.keep,
      ruler: counts.ruler,
      totals: { goalsMax },
    },
    order: source.order,
    oneOff: source.oneOff,
    daily: source.daily,
    loop: source.loop,
    long: source.long,
    goals: source.goals,
    keep: source.keep,
    ruler: source.ruler,
    sources: source.sources,
  }

  if (output.stats.totals.goalsMax !== 50000) {
    fail('stats', `totals.goalsMax 应为 50000，实际 ${output.stats.totals.goalsMax}`)
  }

  const text = `${JSON.stringify(output, null, 2)}\n`
  try {
    await writeFile(p(OUT), text, 'utf8')
  } catch (error) {
    fail('write', `写入 ${OUT} 失败：${error.message}`)
  }
  log('wrote', { out: OUT, bytes: Buffer.byteLength(text) })
}

try {
  await main()
} catch (error) {
  const step = error instanceof BuildError ? error.step : 'internal'
  const message = String(error?.message ?? error).replace(/\s+/g, ' ').trim()
  console.error(`[build-money] invalid step=${step} message=${message}`)
  process.exitCode = 1
}
