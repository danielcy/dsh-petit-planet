#!/usr/bin/env node
/**
 * Build the 钓鱼大师 snapshot (data/fishing.json) from the hand-checked guide
 * source and the catalog's fish facts.
 *
 * Inputs
 *   data/fishing.source.json  start / waters / pond / value / collect, curated
 *                             from Ask Petit Planet, petitplanetrecipes, 雷電 and
 *                             the two TapTap field-test posts
 *   data/catalog.json         2186 entries; fish are the items whose 生物类型
 *                             fact is 河鱼 or 海鱼 (139 of them)
 *
 * Output
 *   data/fishing.json         the runtime snapshot the fishing view reads:
 *                             water cards, the top-10 price table and the
 *                             weather-locked fish, each enriched with the
 *                             catalog's 出没地 / 出没时间 / 活跃季节 / 活跃天气 /
 *                             地区 / 原始品质 facts.
 *
 * The fish names are the one hard contract: a name that does not resolve to a
 * fish entry aborts the build instead of shipping a card the view cannot fill.
 * Prices are checked here (10 rows, positive integers, non-increasing) so the
 * generator cannot silently produce a wrong table. Waterfall-only fish carry
 * 出没地=掉落物 in the catalog; the snapshot shows them as 瀑布下.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const p = (relative) => fileURLToPath(new URL(relative, ROOT))

const SOURCE = 'data/fishing.source.json'
const CATALOG = 'data/catalog.json'
const OUT = 'data/fishing.json'

const WATER_IDS = ['river', 'lake', 'waterfall', 'mountain', 'sea']
const TOP_COUNT = 10
const WEATHER_COUNT = 7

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
  console.log(`[build-fishing] ${event}${tail ? ` ${tail}` : ''}`)
}

function fail(step, message) {
  throw new BuildError(step, message)
}

function factOf(item, label) {
  const facts = Array.isArray(item?.facts) ? item.facts : []
  const hit = facts.find((fact) => fact && fact.label === label)
  return hit ? String(hit.value ?? '').trim() : ''
}

function expectString(value, where, step = 'inputs') {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(step, `${where} 必须是非空字符串，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectArray(value, where, step = 'inputs') {
  if (!Array.isArray(value)) fail(step, `${where} 必须是数组，实际 ${JSON.stringify(value)}`)
  return value
}

async function readJson(relative) {
  let raw
  try {
    raw = await readFile(p(relative), 'utf8')
  } catch (error) {
    fail('inputs', `读取 ${relative} 失败：${error.message}`)
  }
  try {
    return JSON.parse(raw)
  } catch (error) {
    fail('inputs', `${relative} 不是合法 JSON：${error.message}`)
  }
}

/**
 * Every object the view renders with a 「实测」 badge must say so with a real
 * boolean; a truthy string would silently turn the badge on.
 */
function checkMeasured(path, list, kind) {
  expectArray(list, path)
  let measured = 0
  list.forEach((entry, index) => {
    const at = `${path}[${index}]`
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      fail('inputs', `${at} 必须是对象`)
    }
    if (kind === 'text') {
      expectString(entry.text, `${at}.text`)
    } else {
      expectString(entry.label, `${at}.label`)
      expectString(entry.value, `${at}.value`)
      if (typeof entry.unit !== 'string') fail('inputs', `${at}.unit 必须是字符串`)
    }
    if (typeof entry.measured !== 'boolean') {
      fail('inputs', `${at}.measured 必须是布尔值，实际 ${JSON.stringify(entry.measured)}`)
    }
    if (entry.measured) measured += 1
  })
  return measured
}

function validateSource(source) {
  if (source === null || typeof source !== 'object' || Array.isArray(source)) {
    fail('inputs', `${SOURCE} 顶层必须是对象`)
  }
  if (source.version !== 1) {
    fail('inputs', `${SOURCE} 的 version 必须是 1，实际 ${JSON.stringify(source.version)}`)
  }
  expectString(source.note, 'note')
  expectArray(source.sources, 'sources')
  if (source.sources.length === 0) fail('inputs', 'sources 不能为空')
  source.sources.forEach((entry, index) => {
    expectString(entry?.name, `sources[${index}].name`)
    expectString(entry?.url, `sources[${index}].url`)
  })

  if (source.start === null || typeof source.start !== 'object') fail('inputs', 'start 必须是对象')
  for (const key of ['unlock', 'steps', 'pitfalls', 'dishes']) {
    expectArray(source.start[key], `start.${key}`)
  }
  expectArray(source.start.negatives, 'start.negatives')
  const startTips = checkMeasured('start.tips', source.start.tips, 'text')

  const waters = expectArray(source.waters, 'waters')
  let waterTips = 0
  if (waters.length !== WATER_IDS.length) {
    fail('inputs', `waters 应恰好 ${WATER_IDS.length} 个，实际 ${waters.length}`)
  }
  waters.forEach((water, index) => {
    expectString(water?.id, `waters[${index}].id`)
    expectString(water?.name, `waters[${index}].name`)
    expectString(water?.access, `waters[${index}].access`)
    expectString(water?.howTo, `waters[${index}].howTo`)
    const fish = expectArray(water.fish, `waters[${index}].fish`)
    if (fish.length === 0) fail('inputs', `waters[${index}].fish 不能为空`)
    fish.forEach((name, fishIndex) => expectString(name, `waters[${index}].fish[${fishIndex}]`))
    waterTips += checkMeasured(`waters[${index}].tips`, water.tips, 'text')
  })
  const ids = waters.map((water) => water.id)
  if (ids.join(',') !== WATER_IDS.join(',')) {
    fail('inputs', `waters 的 id 必须是 ${WATER_IDS.join('/')} 且顺序不变，实际 ${ids.join('/')}`)
  }

  if (source.pond === null || typeof source.pond !== 'object') fail('inputs', 'pond 必须是对象')
  const pondParams = checkMeasured('pond.params', source.pond.params, 'param')
  expectArray(source.pond.diagrams, 'pond.diagrams')
  expectArray(source.pond.comparison, 'pond.comparison')
  expectArray(source.pond.cycle?.steps, 'pond.cycle.steps')
  const pondCautions = checkMeasured('pond.cautions', source.pond.cautions, 'text')

  if (source.value === null || typeof source.value !== 'object') fail('inputs', 'value 必须是对象')
  expectArray(source.value.top, 'value.top')
  expectArray(source.value.weatherFish, 'value.weatherFish')
  expectArray(source.value.notes, 'value.notes')

  if (source.collect === null || typeof source.collect !== 'object') fail('inputs', 'collect 必须是对象')

  return {
    measured: startTips + waterTips + pondParams + pondCautions,
  }
}

function buildFishIndex(catalog) {
  const items = expectArray(catalog?.items, 'catalog.items')
  const byName = new Map()
  for (const item of items) {
    const type = factOf(item, '生物类型')
    if (type !== '河鱼' && type !== '海鱼') continue
    const name = String(item.name ?? '').trim()
    if (name === '') continue
    if (!byName.has(name)) byName.set(name, item)
  }
  return byName
}

function resolveFish(byName, references) {
  const missing = []
  const seen = new Set()
  const resolved = references.map(({ name, where }) => {
    const item = byName.get(name)
    if (!item) {
      if (!seen.has(name)) {
        seen.add(name)
        missing.push(name)
      }
      return null
    }
    return { name, item, where }
  })
  if (missing.length > 0) {
    fail('fish', `以下鱼名无法在图鉴里解析为河鱼/海鱼：${missing.join('、')}`)
  }
  return resolved
}

/**
 * The catalog records waterfall-only fish with 出没地=掉落物 because the client
 * data cannot tell them apart from drops. The guide shows them as 瀑布下; every
 * other fact is copied verbatim.
 */
function waterOf(item) {
  const water = factOf(item, '出没地')
  return water === '掉落物' ? '瀑布下' : water
}

function fishCard(item) {
  return {
    name: item.name,
    water: waterOf(item),
    time: factOf(item, '出没时间'),
    season: factOf(item, '活跃季节'),
    weather: factOf(item, '活跃天气'),
    region: factOf(item, '地区'),
    quality: factOf(item, '原始品质') || item.quality || '',
  }
}

function fishTopRow(item, price) {
  return {
    fish: item.name,
    price,
    water: waterOf(item),
    time: factOf(item, '出没时间'),
    season: factOf(item, '活跃季节'),
    region: factOf(item, '地区'),
  }
}

function fishWeatherRow(item) {
  return {
    fish: item.name,
    water: waterOf(item),
    time: factOf(item, '出没时间'),
    weather: factOf(item, '活跃天气'),
    season: factOf(item, '活跃季节'),
  }
}

function validateTop(top, resolved) {
  if (top.length !== TOP_COUNT) {
    fail('top', `value.top 应有 ${TOP_COUNT} 条，实际 ${top.length}`)
  }
  const seen = new Set()
  let previousPrice = Infinity
  top.forEach((entry, index) => {
    const fish = expectString(entry?.fish, `value.top[${index}].fish`, 'top')
    const item = resolved[index]?.item
    if (!item || item.name !== fish) {
      fail('top', `value.top[${index}] 的鱼名 ${fish} 未正确解析`)
    }
    if (seen.has(fish)) fail('top', `value.top 里 ${fish} 重复出现`)
    seen.add(fish)

    const price = entry.price
    if (typeof price !== 'number' || !Number.isInteger(price) || price <= 0) {
      fail('top', `value.top[${index}]（${fish}）的 price 必须是正整数，实际 ${JSON.stringify(price)}`)
    }
    if (price > previousPrice) {
      fail('top', `value.top 的价格必须非递增：${fish} ${price} 高于上一条 ${previousPrice}`)
    }
    previousPrice = price
  })
}

function validateWeatherFish(weatherFish, resolved) {
  if (weatherFish.length !== WEATHER_COUNT) {
    fail('weather', `value.weatherFish 应有 ${WEATHER_COUNT} 条，实际 ${weatherFish.length}`)
  }
  const seen = new Set()
  weatherFish.forEach((entry, index) => {
    const fish = expectString(entry?.fish, `value.weatherFish[${index}].fish`, 'weather')
    const item = resolved[index]?.item
    if (!item || item.name !== fish) {
      fail('weather', `value.weatherFish[${index}] 的鱼名 ${fish} 未正确解析`)
    }
    if (seen.has(fish)) fail('weather', `value.weatherFish 里 ${fish} 重复出现`)
    seen.add(fish)
    const weather = factOf(item, '活跃天气')
    if (!/雨|雪/.test(weather)) {
      fail('weather', `${fish} 的活跃天气是「${weather || '空'}」，天气鱼应只在雨天或雪天出没`)
    }
  })
}

async function main() {
  log('inputs', { source: SOURCE, catalog: CATALOG })

  const source = await readJson(SOURCE)
  const catalog = await readJson(CATALOG)

  const { measured } = validateSource(source)
  const fishByName = buildFishIndex(catalog)

  const references = []
  source.waters.forEach((water, waterIndex) => {
    water.fish.forEach((name) => references.push({ name, where: `waters[${waterIndex}].fish` }))
  })
  source.value.top.forEach((entry, index) => references.push({ name: entry.fish, where: `value.top[${index}].fish` }))
  source.value.weatherFish.forEach((entry, index) =>
    references.push({ name: entry.fish, where: `value.weatherFish[${index}].fish` }),
  )

  const resolved = resolveFish(fishByName, references)
  const fishRefs = resolved.length
  log('fish.ok', { refs: fishRefs })

  const waterRefs = resolved.filter((entry) => entry.where.startsWith('waters['))
  const topRefs = resolved.filter((entry) => entry.where.startsWith('value.top['))
  const weatherRefs = resolved.filter((entry) => entry.where.startsWith('value.weatherFish['))

  validateTop(source.value.top, topRefs)
  validateWeatherFish(source.value.weatherFish, weatherRefs)

  let cursor = 0
  const waters = source.waters.map((water) => {
    const fish = waterRefs
      .slice(cursor, cursor + water.fish.length)
      .map((entry) => fishCard(entry.item))
    cursor += water.fish.length
    return {
      id: water.id,
      name: water.name,
      access: water.access,
      howTo: water.howTo,
      fish,
      tips: water.tips.map((tip) => ({ text: tip.text, measured: tip.measured })),
    }
  })

  const value = {
    currency: source.value.currency ?? '碎钱',
    top: source.value.top.map((entry, index) => fishTopRow(topRefs[index].item, entry.price)),
    weatherFish: source.value.weatherFish.map((_, index) => fishWeatherRow(weatherRefs[index].item)),
    notes: source.value.notes,
  }

  const output = {
    version: source.version,
    generatedAt: new Date().toISOString(),
    note: source.note,
    sources: source.sources,
    stats: {
      waters: waters.length,
      fishRefs,
      top: value.top.length,
      weatherFish: value.weatherFish.length,
      measured,
    },
    start: source.start,
    waters,
    pond: source.pond,
    value,
    collect: source.collect,
  }

  log('stats', {
    waters: output.stats.waters,
    top: output.stats.top,
    weather: output.stats.weatherFish,
    measured: output.stats.measured,
  })

  const text = `${JSON.stringify(output, null, 2)}\n`
  try {
    await writeFile(p(OUT), text, 'utf8')
  } catch (error) {
    fail('write', `写入 ${OUT} 失败：${error.message}`)
  }
  log('done', { out: OUT, bytes: Buffer.byteLength(text) })
}

try {
  await main()
} catch (error) {
  const step = error instanceof BuildError ? error.step : 'internal'
  const message = String(error?.message ?? error).replace(/\s+/g, ' ').trim()
  console.error(`[build-fishing] failed step=${step} message=${message}`)
  process.exitCode = 1
}
