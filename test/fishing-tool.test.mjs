// Behaviour checks for the planet_fishing_guide tool.
// The store points straight at the committed snapshot, so these tests also
// protect the tool/snapshot contract.
// Run with: node --test test/fishing-tool.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createFishingStore } from '../src/host/fishing-store.js'
import { createFishingTools, registerFishingTools } from '../src/host/fishing-tool.js'

const SOURCE_NOTE = '数据来自社区整理，版本差异以游戏内为准'
const silent = { info() {}, warn() {}, error() {} }
const snapshotPath = new URL('../data/fishing.json', import.meta.url)

function createCollector() {
  /** @type {{event: string, fields: Record<string, any>}[]} */
  const events = []
  const at = (event, fields = {}) => events.push({ event, fields })
  return { events, log: { info: at, warn: at, error: at } }
}

function createTools(collector = createCollector()) {
  const store = createFishingStore({ filePath: snapshotPath, log: silent })
  const [guide] = createFishingTools({ store, log: collector.log })
  return { guide, events: collector.events }
}

test('tool metadata is a plain JSON-schema object with the seven sections and five waters', () => {
  const { guide } = createTools()
  assert.equal(guide.name, 'planet_fishing_guide')
  assert.match(guide.description, /钓鱼大师/)
  assert.match(guide.description, /planet_codex_entry/)
  assert.equal(guide.parameters.type, 'object')
  assert.equal(guide.parameters.additionalProperties, false)
  assert.equal(guide.parameters.required, undefined)
  assert.deepEqual(guide.parameters.properties.section.enum, [
    'overview',
    'start',
    'spots',
    'pond',
    'value',
    'collect',
    'sources',
  ])
  assert.deepEqual(guide.parameters.properties.water.enum, [
    'river',
    'lake',
    'waterfall',
    'mountain',
    'sea',
  ])
  assert.equal(guide.output.schema.type, 'string')
})

test('registration installs one tool and logs the manifest', () => {
  const collector = createCollector()
  /** @type {{name: string}[]} */
  const registered = []
  let disposed = 0
  const ctx = {
    tools: {
      register(tool) {
        registered.push(tool)
        return () => {
          disposed += 1
        }
      },
    },
  }

  const store = createFishingStore({ filePath: snapshotPath, log: silent })
  const dispose = registerFishingTools(ctx, { store, log: collector.log })

  assert.deepEqual(registered.map((tool) => tool.name), ['planet_fishing_guide'])
  const event = collector.events.find((item) => item.event === 'fishing.tools.registered')
  assert.deepEqual(event?.fields, { count: 1, names: 'planet_fishing_guide' })

  dispose()
  assert.equal(disposed, 1)
})

test('no args returns the overview with the four sections, five waters and source note', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({})

  assert.match(text, /30 条鱼种参考、5 类水域/)
  assert.match(text, /四个分区：/)
  assert.match(text, /上手 start：/)
  assert.match(text, /鱼点 spots：/)
  assert.match(text, /渔场 pond：/)
  assert.match(text, /收益 value：/)
  assert.match(text, /五类水域：river 河流 \/ lake 平原湖泊 \/ waterfall 瀑布下 \/ mountain 山地湖泊 \/ sea 近海。/)
  assert.match(text, /planet_codex_entry/)
  assert.equal(text.trim().endsWith(SOURCE_NOTE), true)

  const listed = events.find((event) => event.event === 'tool.fishing.list')
  assert.deepEqual(listed?.fields, { sections: 7 })
})

test('start lists the unlock chain, negatives, pitfalls and dishes', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ section: 'start' })

  assert.match(text, /解锁链路：/)
  assert.match(text, /1\. 第一次给露卡树苗浇水/)
  assert.match(text, /没有：鱼饵、钓竿升级。/)
  assert.match(text, /体力归零后所有工具都用不了/)
  assert.match(text, /果香鱼壶（I 级，25 秒）/)
  assert.equal(text.trim().endsWith(SOURCE_NOTE), true)

  const section = events.find((event) => event.event === 'tool.fishing.section')
  assert.deepEqual(section?.fields, { section: 'start', water: null, ok: true })
})

test('pond renders every measured number with the full-width badge and both diagrams', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ section: 'pond' })

  assert.match(text, /单个水体上限：6 条（实测）/)
  assert.match(text, /钓空后刷新：约 25 秒（实测）/)
  assert.match(text, /触发刷新需离开：约 15 格（实测）/)
  assert.equal((text.match(/（实测）/g) ?? []).length, 6) // five params + one measured caution
  assert.doesNotMatch(text, /\(实测\)/)

  assert.match(text, /单塘：13 × 13 方塘｜尺寸 13 × 13｜间距 与其他水体隔 4 ～ 5 格/)
  assert.match(text, /双塘：不同生态各一个｜尺寸 13 × 13 \+ 8 × 8｜间距 4 ～ 5 格/)
  assert.match(text, /- 13 × 13 方塘 × 10 个：平均 1.4 条\/塘，合计 5.9 条/)
  assert.match(text, /1\. 在 4 个湖与 1 条河之间轮换/)
  assert.match(text, /注意：/)
  assert.equal(text.trim().endsWith(SOURCE_NOTE), true)
})

test('value renders the top ten, the base-price notes and the weather-limited fish', async () => {
  const { guide } = createTools()
  const text = await guide.execute({ section: 'value' })

  assert.match(text, /高价鱼 Top 10（基础价）：/)
  assert.match(text, /1\. 哲罗鲑｜基础价 220 碎钱｜高地湖泊｜全天｜春季、夏季/)
  assert.match(text, /10\. 月亮鱼｜基础价 189 碎钱｜海洋｜夜晚/)
  assert.match(text, /说明：/)
  assert.match(text, /天气限定鱼：/)
  assert.match(text, /箱鲀｜海洋｜白天｜雨天｜全年/)
  assert.equal(text.trim().endsWith(SOURCE_NOTE), true)
})

test('spots filters by water and keeps fish details in the codex tool', async () => {
  const { guide, events } = createTools()

  const all = await guide.execute({ section: 'spots' })
  assert.equal((all.match(/怎么去：/g) ?? []).length, 5)
  assert.match(all, /河流（river）｜开局可达/)
  assert.match(all, /马口鱼：全天 \/ 全年 \/ 任意天气；全地区（白色）/)
  assert.equal(all.trim().endsWith(SOURCE_NOTE), true)

  const river = await guide.execute({ section: 'spots', water: 'river' })
  assert.match(river, /河流（river）/)
  assert.match(river, /阴影钝鲈：夜晚/)
  assert.match(river, /planet_codex_entry/)
  assert.doesNotMatch(river, /近海/)
  assert.doesNotMatch(river, /黑鲔/)
  assert.equal(river.trim().endsWith(SOURCE_NOTE), true)

  // water only matters for spots.
  const ignored = await guide.execute({ section: 'pond', water: 'river' })
  assert.match(ignored, /参数：/)

  // The last section call is the pond one: water is accepted but ignored.
  const section = events.filter((event) => event.event === 'tool.fishing.section').at(-1)
  assert.deepEqual(section?.fields, { section: 'pond', water: 'river', ok: true })
})

test('unknown section lists what is available', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ section: 'fishy' })

  assert.match(text, /未知分区「fishy」。/)
  assert.match(text, /可用：overview \/ start \/ spots \/ pond \/ value \/ collect \/ sources。/)
  assert.equal(text.trim().endsWith(SOURCE_NOTE), true)

  const unknown = events.find((event) => event.event === 'tool.fishing.unknown')
  assert.deepEqual(unknown?.fields, { kind: 'section', section: 'fishy' })
  const section = events.filter((event) => event.event === 'tool.fishing.section').at(-1)
  assert.deepEqual(section?.fields, { section: 'fishy', water: null, ok: false })
})

test('unknown water lists the available ids', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ section: 'spots', water: '溪流' })

  assert.match(text, /未知水域「溪流」，可用 id：river \/ lake \/ waterfall \/ mountain \/ sea。/)
  assert.equal(text.trim().endsWith(SOURCE_NOTE), true)

  const unknown = events.find((event) => event.event === 'tool.fishing.unknown')
  assert.deepEqual(unknown?.fields, { kind: 'water', water: '溪流' })
})

test('missing snapshot answers with a prompt instead of throwing', async () => {
  const collector = createCollector()
  const [guide] = createFishingTools({
    store: { load: async () => ({ snapshot: null, etag: null }) },
    log: collector.log,
  })

  const text = await guide.execute({})
  assert.equal(text, '钓鱼攻略数据暂时不可用（data/fishing.json 未加载），请稍后再试。')
  const missing = collector.events.find((event) => event.event === 'tool.fishing.missing')
  assert.deepEqual(missing?.fields, { reason: 'no-snapshot' })

  // A store that throws keeps the same fallback copy, but must be logged as a
  // failure rather than as "no data" — the two need different follow-up.
  const broken = createCollector()
  const [guarded] = createFishingTools({
    store: {
      load: async () => {
        throw new Error('boom')
      },
    },
    log: broken.log,
  })

  const guardedText = await guarded.execute({ section: 'pond' })
  assert.equal(guardedText, '钓鱼攻略数据暂时不可用（data/fishing.json 未加载），请稍后再试。')

  const failed = broken.events.find((event) => event.event === 'tool.fishing.failed')
  assert.deepEqual(failed?.fields, { reason: 'boom' })
  assert.equal(
    broken.events.some((event) => event.event === 'tool.fishing.missing'),
    false,
    '抛错不应同时报成「无数据」',
  )
})
