// Behaviour checks for the planet_flower_rules tool: the general hybrid rules
// and the five planting layouts shared with the panel.
// Run with: node --test test/flower-rules-tool.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createFlowerStore } from '../src/host/flower-store.js'
import { createFlowerTools } from '../src/host/flower-tool.js'

const silent = { info() {}, warn() {}, error() {} }
const snapshotPath = new URL('../data/flowers.json', import.meta.url)

function createTools() {
  const store = createFlowerStore({ filePath: snapshotPath, log: silent })
  const events = []
  const log = { info: (event, fields = {}) => events.push({ event, fields }), warn() {}, error() {} }
  const tools = createFlowerTools({ store, log })
  const rules = tools.find(tool => tool.name === 'planet_flower_rules')
  return { tools, rules, events }
}

test('rules tool is registered next to the guide and exposes only a layout enum', () => {
  const { tools, rules } = createTools()
  assert.deepEqual(tools.map(tool => tool.name), ['planet_flower_guide', 'planet_flower_rules'])
  assert.equal(rules.parameters.additionalProperties, false)
  assert.deepEqual(
    rules.parameters.properties.layout.enum,
    ['strips', 'corner', 'seven', 'rare-row', 'full'],
  )
})

test('index output covers the rules, the limits and every layout id', async () => {
  const { rules } = createTools()
  const text = await rules.execute({})

  assert.match(text, /同品种、配方内相邻/)
  assert.match(text, /逐株判定/)
  assert.match(text, /每日杂交上限（三测）/)
  for (const id of ['strips', 'corner', 'seven', 'rare-row', 'full']) {
    assert.ok(text.includes(id), `目录应包含 ${id}`)
  }
  assert.match(text, /社区/)
})

test('seven renders the rare centre, seven commons and one corner gap', async () => {
  const { rules, events } = createTools()
  const text = await rules.execute({ layout: 'seven' })

  assert.match(text, /七白围一/)
  assert.match(text, /· A A/)
  assert.match(text, /A 稀 A/)
  assert.match(text, /七白围一|稀有放中心/)
  const event = events.at(-1)
  assert.equal(event.event, 'tool.flower.rules')
  assert.equal(event.fields.layout, 'seven')
})

test('an unknown layout lists the available ids instead of guessing', async () => {
  const { rules, events } = createTools()
  const text = await rules.execute({ layout: 'diagonal' })

  assert.match(text, /没有找到「diagonal」/)
  assert.match(text, /seven \/ rare-row/)
  assert.equal(events.at(-1).event, 'tool.flower.rules.missing')
})
