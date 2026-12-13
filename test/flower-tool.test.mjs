// Behaviour checks for the planet_flower_guide tool.
// The store points straight at the committed snapshot, so these tests also
// protect the tool/snapshot contract.
// Run with: node --test test/flower-tool.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createFlowerStore } from '../src/host/flower-store.js'
import { createFlowerTools } from '../src/host/flower-tool.js'

const silent = { info() {}, warn() {}, error() {} }
const snapshotPath = new URL('../data/flowers.json', import.meta.url)

function createCollector() {
  /** @type {{event: string, fields: Record<string, any>}[]} */
  const events = []
  const at = (event, fields = {}) => events.push({ event, fields })
  return { events, log: { info: at, warn: at, error: at } }
}

function createTools(collector = createCollector()) {
  const store = createFlowerStore({ filePath: snapshotPath, log: silent })
  const [guide] = createFlowerTools({ store, log: collector.log })
  return { guide, events: collector.events }
}

test('tool metadata is a plain JSON-schema object with the three exclusive params', () => {
  const { guide } = createTools()
  assert.equal(guide.name, 'planet_flower_guide')
  assert.match(guide.description, /配方/)
  assert.match(guide.description, /培育链/)
  assert.match(guide.description, /社区/)
  assert.equal(guide.parameters.type, 'object')
  assert.equal(guide.parameters.additionalProperties, false)
  assert.equal(guide.parameters.required, undefined)
  assert.equal(guide.parameters.properties.pair.minItems, 2)
  assert.equal(guide.parameters.properties.pair.maxItems, 2)
})

test('family lists every recipe by tier and the base colors separately', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ family: '百合' })

  assert.match(text, /花种 百合（6 色，3 条配方）/)
  assert.match(text, /1\. 白百合 \+ 黄百合 → 灿黄百合/)
  assert.match(text, /2\. 青百合 \+ 青百合 → 紫霞百合/)
  assert.match(text, /3\. 紫霞百合 \+ 紫霞百合 → 黑绒百合/)
  assert.match(text, /基础色：白百合、黄百合、青百合/)
  assert.match(text, /蓝色：灿黄百合、紫霞百合（自交）/)
  assert.match(text, /紫色：黑绒百合（自交）/)
  assert.match(text, /社区整理/)
  assert.doesNotMatch(text, /没有找到/)

  const familyEvent = events.find((event) => event.event === 'tool.flower.family')
  assert.deepEqual(familyEvent?.fields, { family: '百合', colors: 6, recipes: 3 })

  // A family id resolves to the same snapshot entry.
  const byId = await guide.execute({ family: 'lily' })
  assert.match(byId, /花种 百合（6 色，3 条配方）/)
})

test('color renders an ordered breeding chain from base colors', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ color: '黑绒百合' })

  assert.match(text, /黑绒百合（百合 · 紫色）/)
  assert.match(text, /1\. 青百合 \+ 青百合 → 紫霞百合/)
  assert.match(text, /2\. 紫霞百合 \+ 紫霞百合 → 黑绒百合/)
  assert.match(text, /社区整理/)

  const colorEvent = events.find((event) => event.event === 'tool.flower.color')
  assert.deepEqual(colorEvent?.fields, { color: '黑绒百合', chainLength: 2 })
})

test('base colors say they need no breeding', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ color: '白百合' })

  assert.match(text, /白百合（百合 · 基础色）/)
  assert.match(text, /基础色，可直接采集或在商店购买/)
  assert.doesNotMatch(text, /^\d+\. /m)
  const colorEvent = events.find((event) => event.event === 'tool.flower.color')
  assert.deepEqual(colorEvent?.fields, { color: '白百合', chainLength: 0 })
})

test('pair resolves a cross in either order and reports misses', async () => {
  const { guide, events } = createTools()

  const hit = await guide.execute({ pair: ['青百合', '青百合'] })
  assert.match(hit, /青百合 \+ 青百合 → 紫霞百合（蓝色品质）/)

  const reversed = await guide.execute({ pair: ['黄百合', '白百合'] })
  assert.match(reversed, /黄百合 \+ 白百合 → 灿黄百合/)

  const miss = await guide.execute({ pair: ['白百合', '白百合'] })
  assert.match(miss, /白百合 \+ 白百合：这两种颜色配不出新颜色/)

  const pairEvents = events.filter((event) => event.event === 'tool.flower.pair')
  assert.deepEqual(pairEvents.map((event) => event.fields.hit), [true, true, false])
})

test('unknown names stay actionable instead of guessing', async () => {
  const { guide, events } = createTools()

  const family = await guide.execute({ family: '不存在的花种' })
  assert.match(family, /没有找到「不存在的花种」/)
  assert.match(family, /planet_codex_search/)
  assert.doesNotMatch(family, /→/)

  const color = await guide.execute({ color: '不存在的花色' })
  assert.match(color, /没有找到「不存在的花色」/)

  const pair = await guide.execute({ pair: ['青百合', '不存在的花色'] })
  assert.match(pair, /没有找到「不存在的花色」/)

  const missing = events.filter((event) => event.event === 'tool.flower.missing')
  assert.deepEqual(missing.map((event) => event.fields.query), ['不存在的花种', '不存在的花色', '不存在的花色'])
})

test('requires exactly one of family / color / pair', async () => {
  const { guide, events } = createTools()

  const none = await guide.execute({})
  assert.match(none, /请只提供 family \/ color \/ pair 中的一个/)

  const two = await guide.execute({ family: '百合', color: '白百合' })
  assert.match(two, /请只提供 family \/ color \/ pair 中的一个/)

  const shortPair = await guide.execute({ pair: ['青百合'] })
  assert.match(shortPair, /请只提供 family \/ color \/ pair 中的一个/)
  assert.match(shortPair, /恰好两个/)

  const invalid = events.filter((event) => event.event === 'tool.flower.invalid')
  assert.deepEqual(invalid.map((event) => event.fields.reason), ['no-query', 'multiple', 'pair-size'])
})

test('条件花色在花种与花色输出里带状态和季节', async () => {
  const { guide } = createTools()

  const family = await guide.execute({ family: '百子莲' })
  assert.match(family, /白百子莲（丰饶之屿）/)
  assert.match(family, /紫百子莲（丰富之屿）/)
  assert.match(family, /蓝百子莲(?!（)/)

  const gated = await guide.execute({ color: '紫百子莲' })
  assert.match(gated, /出现条件：仅在丰富之屿出现/)
  assert.match(gated, /分布：塔法/)

  const seasonal = await guide.execute({ color: '白冰凌花' })
  assert.match(seasonal, /季节：沐雪季限定/)
  assert.match(seasonal, /分布：沐雪季/)
})
