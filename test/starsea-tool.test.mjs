// Behaviour checks for the planet_starsea_guide tool: sections, zone summary,
// three-state island output, single-state additions, hints and degrade paths.
// Run with: node --test test/starsea-tool.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createStarseaStore } from '../src/host/starsea-store.js'
import { createStarseaTools, registerStarseaTools } from '../src/host/starsea-tool.js'

const SECTIONS = ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates', 'checklist', 'islands', 'sources']
const SOURCE_NOTE = '数据来自社区攻略整理，版本与数值可能变化。'
const CODEX_HINT = '具体物品资料请用 planet_codex_search / planet_codex_entry 查询图鉴。'
const MISSING_TEXT = '星海旅行数据暂时不可用（starsea 快照未加载），请稍后再试'

function createCollector() {
  const events = []
  return {
    events,
    log: {
      info: (event, fields = {}) => events.push({ event, fields }),
      warn: (event, fields = {}) => events.push({ event, fields }),
      error: (event, fields = {}) => events.push({ event, fields }),
    },
  }
}

async function realSnapshot() {
  const collector = createCollector()
  const store = createStarseaStore({ filePath: new URL('../data/starsea.json', import.meta.url), log: collector.log })
  return store.get()
}

async function createTools({ store, log } = {}) {
  const collector = createCollector()
  if (store === undefined) {
    const snapshot = await realSnapshot()
    store = { get: async () => snapshot }
  }
  const tools = createStarseaTools({ store, log: log ?? collector.log })
  return { tools, guide: tools[0], events: collector.events }
}

const queryFields = {
  section: null,
  zone: null,
  island: null,
  state: null,
  kind: 'overview',
  ok: true,
  zoneId: null,
  islandId: null,
  stateId: null,
  error: null,
  unknown: null,
  candidates: null,
}

test('注册一个 planet_starsea_guide 工具，参数 schema 闭合且只读文本输出', async () => {
  const { tools, guide } = await createTools()
  assert.deepEqual(tools.map((tool) => tool.name), ['planet_starsea_guide'])
  assert.equal(guide.parameters.type, 'object')
  assert.deepEqual(guide.parameters.properties.section.enum, SECTIONS)
  assert.equal(guide.parameters.properties.zone.type, 'string')
  assert.equal(guide.parameters.properties.island.type, 'string')
  assert.deepEqual(guide.parameters.properties.state.enum, ['normal', 'rich', 'bounty'])
  assert.equal(guide.parameters.additionalProperties, false)
  assert.equal(guide.output.schema.type, 'string')
  assert.deepEqual(guide.output.render({}, 'x'), [{ type: 'text', text: 'x' }])
  assert.match(guide.description, /星海旅行/)
  assert.match(guide.description, /planet_codex_search \/ planet_codex_entry/)

  const registered = []
  const events = []
  let disposed = false
  const ctx = {
    tools: {
      register: (tool) => {
        registered.push(tool.name)
        return () => {
          disposed = true
        }
      },
    },
  }
  const dispose = registerStarseaTools(ctx, {
    store: { get: async () => ({}) },
    log: { info: (event, fields) => events.push({ event, fields }) },
  })
  assert.deepEqual(registered, ['planet_starsea_guide'])
  assert.deepEqual(events.find((event) => event.event === 'starsea.tools.registered')?.fields, {
    count: 1,
    names: 'planet_starsea_guide',
  })
  dispose()
  assert.equal(disposed, true)
})

test('无参返回概览：三地区摘要、可用分区、用法提示与来源/图鉴尾注', async () => {
  const { guide, events } = await createTools()
  const text = await guide.execute({})

  assert.match(text, /星海旅行 · 概览/)
  assert.match(text, /塔法（t31 \/ T31）：12 座星屿；通用产出：露芽 \/ 树胶 \/ 漂流星/)
  assert.match(text, /禾夏（h83 \/ H83）：12 座星屿/)
  assert.match(text, /沐雪季（h84 \/ H84）：12 座星屿/)
  assert.ok(text.includes(SECTIONS.join(' / ')), '应列出可用分区')
  assert.match(text, /用法：/)
  assert.ok(text.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  assert.deepEqual(events.find((event) => event.event === 'tool.starsea.load')?.fields, {
    version: 1,
    zones: 3,
    islands: 36,
  })
  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(query?.fields, queryFields)
})

test('六段规则分区只返回该段正文并保留来源/实测标注，选择器参数不改变结果', async () => {
  const { guide } = await createTools()
  const plain = await guide.execute({ section: 'unlock' })
  const withSelectors = await guide.execute({
    section: 'unlock',
    zone: 't31',
    island: '果园屿',
    state: 'rich',
  })

  assert.equal(withSelectors, plain)
  assert.match(plain, /星海旅行 · 准备与解锁/)
  assert.match(plain, /推进主线备忘录「旅行的准备」/)
  assert.match(plain, /粉红工具箱/)
  assert.match(plain, /（实测）/)
  assert.match(plain, /（来源：GameWith）/)
  assert.ok(!plain.includes('每次登岛随机出现普通'), '只返回请求的分区')
  assert.ok(plain.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const states = await guide.execute({ section: 'states' })
  assert.match(states, /星海旅行 · 岛屿状态/)
  assert.match(states, /55% \/ 丰富 35% \/ 丰饶 10%/)
  assert.match(states, /第 4 级 2%/)
  assert.match(states, /未收录/)

  const vitality = await guide.execute({ section: 'vitality' })
  assert.match(vitality, /星海旅行 · 生息值/)
  assert.match(vitality, /繁茂中、成长中、休养中、已枯竭/)

  const drift = await guide.execute({ section: 'drift' })
  assert.match(drift, /星海旅行 · 收集与收获/)
  assert.match(drift, /30 个露芽/)

  const companions = await guide.execute({ section: 'companions' })
  assert.match(companions, /星海旅行 · 同行友邻/)
  assert.match(companions, /最多带 2 位友邻/)

  const gates = await guide.execute({ section: 'gates' })
  assert.match(gates, /星海旅行 · 星门与区域/)
  assert.match(gates, /沐雪星门/)
})

test('checklist 返回每日与每次出行两组，sources 返回来源列表与版本信息', async () => {
  const { guide } = await createTools()

  const checklist = await guide.execute({ section: 'checklist' })
  assert.match(checklist, /星海旅行 · 清单/)
  assert.match(checklist, /每日清单：/)
  assert.match(checklist, /每次出行清单：/)
  assert.match(checklist, /查看络米电视购的星锚库存/)
  assert.match(checklist, /先收集区域通用产出露芽、树胶、漂流星/)
  assert.ok(checklist.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const sources = await guide.execute({ section: 'sources' })
  assert.match(sources, /星海旅行 · 来源与版本/)
  assert.match(sources, /GameWith · 星海旅行完整指南｜https:\/\/gamewith\.ai\/petitplanet\/zh-hans\/articles\/starsea-voyage-guide｜2026-12-10/)
  assert.match(sources, /GamesDB · 星屿/)
  assert.match(sources, /BWIKI · 星海旅行/)
  assert.match(sources, /说明：星海旅行规则、概率与调查边界整理自/)
  assert.match(sources, /生成日期：2026-12-17T03:12:01\.588Z/)
  assert.ok(sources.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))
})

test('未知 section 返回可用分区列表并记录未知值', async () => {
  const { guide, events } = await createTools()
  const text = await guide.execute({ section: 'foo' })

  assert.match(text, /没有找到这个分区「foo」/)
  assert.ok(text.includes(SECTIONS.join(' / ')))
  assert.ok(text.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(query?.fields, {
    ...queryFields,
    section: 'foo',
    kind: 'section-unknown',
    ok: false,
    error: 'section',
    unknown: 'foo',
  })
})

test('区域摘要：通用产出、说明、概率、12 座星屿与个别解锁提示；H84 带未收录脚注与冲突', async () => {
  const { guide, events } = await createTools()

  const t31 = await guide.execute({ zone: 'T31' })
  assert.match(t31, /星海旅行 · 塔法（t31 \/ T31）/)
  assert.match(t31, /通用产出：露芽 \/ 树胶 \/ 漂流星/)
  assert.match(t31, /通用说明：区域通用产出：露芽、树胶、漂流星/)
  assert.match(t31, /解锁说明：初始星系选择塔法时首次可前往/)
  assert.match(t31, /概率：普通 55% \/ 丰富 35% \/ 丰饶 10%/)
  assert.match(t31, /概率说明：/)
  assert.match(t31, /星屿（12）：/)
  assert.match(t31, /1\. 港岸屿（t31-1）/)
  assert.match(t31, /12\. 陶罐之屿（t31-12）/)
  assert.ok(!t31.includes('第 4 级'))

  const h83 = await guide.execute({ zone: '禾夏' })
  assert.match(h83, /星海旅行 · 禾夏（h83 \/ H83）/)
  assert.match(h83, /11\. 花园之屿（h83-11）｜需先到访 8 座不同星屿后解锁。/)
  assert.ok(h83.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const h84 = await guide.execute({ zone: 'h84' })
  assert.match(h84, /星海旅行 · 沐雪季（h84 \/ H84）/)
  assert.match(h84, /概率：普通 55% \/ 丰富 35% \/ 丰饶 8% \/ 第 4 级 2%（本期未收录）/)
  assert.match(h84, /脚注：第 4 级 2% 本期未收录/)
  assert.match(h84, /冲突（GamesDB）：GamesDB 记为普通 55% \/ 丰富 35% \/ 丰饶 10%/)
  assert.match(h84, /3\. 雪原屿（h84-3）｜需先到访 8 座不同星屿后才会出现。/)
  assert.match(h84, /6\. 雪栈之屿（h84-6）｜需先到访 8 座不同星屿后才会出现。/)

  const zoneQuery = events.filter((event) => event.event === 'tool.starsea.query').at(-1)
  assert.deepEqual(zoneQuery?.fields, {
    ...queryFields,
    zone: 'h84',
    kind: 'zone',
    zoneId: 'h84',
  })
})

test('只带 zone 和 state 时仍输出区域摘要并提示 state 只用于岛屿查询', async () => {
  const { guide, events } = await createTools()
  const text = await guide.execute({ zone: 't31', state: 'rich' })

  assert.match(text, /星海旅行 · 塔法（t31 \/ T31）/)
  assert.match(text, /星屿（12）：/)
  assert.match(text, /state 只用于岛屿产出查询，需同时提供 island/)
  assert.ok(!text.includes('三态摘要'))

  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.equal(query?.fields.kind, 'zone')
  assert.equal(query?.fields.zoneId, 't31')
  assert.equal(query?.fields.stateId, 'rich')
  assert.equal(query?.fields.ok, true)
})

test('无效 zone 返回三地区可用提示且不抛错', async () => {
  const { guide, events } = await createTools()
  const text = await guide.execute({ zone: 'mars' })

  assert.match(text, /未知地区「mars」/)
  assert.match(text, /塔法 t31\/T31、禾夏 h83\/H83、沐雪季 h84\/H84/)
  assert.ok(text.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(query?.fields, {
    ...queryFields,
    zone: 'mars',
    kind: 'zone-unknown',
    ok: false,
    error: 'zone',
    unknown: 'mars',
  })
})

test('岛屿三态摘要：普通完整分组 + 丰富/丰饶追加项 + 机制 + 区域说明 + H84 脚注', async () => {
  const { guide, events } = await createTools()
  const text = await guide.execute({ island: '海滩屿' })

  assert.match(text, /星海旅行 · 海滩屿（h84-1）· 沐雪季 H84/)
  assert.match(text, /通用产出：露芽 \/ 树胶 \/ 漂流星/)
  assert.match(text, /通用说明：区域通用产出：露芽、树胶、漂流星/)
  assert.match(text, /三态摘要（普通 \/ 丰富 \/ 丰饶）/)
  assert.match(text, /普通产出：/)
  assert.match(text, /树：苹果树 \/ 南天竹丛/)
  assert.match(text, /丰富追加（普通产出同上）：/)
  assert.match(text, /花：\+红冰凌花（仅在丰富之屿出现）/)
  assert.match(text, /丰饶追加（普通产出同上）：/)
  assert.match(text, /花：\+橙冰凌花（仅在丰饶之屿出现）/)
  assert.match(text, /机制（丰富）：/)
  assert.match(text, /资源数量更多；具体哪些资源更多、多多少未查到/)
  assert.match(text, /机制（丰饶）：/)
  assert.match(text, /蓝黄色稀有箱子/)
  assert.match(text, /概率：普通 55% \/ 丰富 35% \/ 丰饶 8% \/ 第 4 级 2%（本期未收录）/)
  assert.match(text, /脚注：第 4 级 2% 本期未收录/)
  assert.match(text, /冲突（GamesDB）：/)
  assert.ok(text.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(query?.fields, {
    ...queryFields,
    island: '海滩屿',
    kind: 'island-three',
    zoneId: 'h84',
    islandId: 'h84-1',
  })
})

test('三态摘要无追加物时明确空态，单状态 rich 只含 base + rich 追加、normal 不含追加', async () => {
  const { guide, events } = await createTools()

  const summary = await guide.execute({ island: '雪栈之屿' })
  assert.match(summary, /丰富追加（普通产出同上）：\n- 未查到该岛仅在丰富之屿出现的具体物品。/)
  assert.match(summary, /机制（丰富）：/)
  assert.match(summary, /丰饶追加（普通产出同上）：/)
  assert.match(summary, /花：\+橙小丽花（仅在丰饶之屿出现）/)

  const rich = await guide.execute({ island: '海滩屿', state: 'rich' })
  assert.match(rich, /产出（丰富 · 物产丰富之屿）：/)
  assert.match(rich, /树：苹果树 \/ 南天竹丛/)
  assert.match(rich, /花：白冰凌花 \/ \+红冰凌花（仅在丰富之屿出现）/)
  assert.match(rich, /机制（丰富）：/)
  assert.ok(!rich.includes('橙冰凌花'), '丰富不叠加丰饶追加')

  const bounty = await guide.execute({ island: '海滩屿', state: 'bounty' })
  assert.match(bounty, /产出（丰饶 · 物产丰饶之屿）：/)
  assert.match(bounty, /花：白冰凌花 \/ \+橙冰凌花（仅在丰饶之屿出现）/)
  assert.ok(!bounty.includes('红冰凌花'), '丰饶不叠加丰富追加')

  const normal = await guide.execute({ island: '海滩屿', state: 'normal' })
  assert.match(normal, /产出（普通）：/)
  assert.match(normal, /树：苹果树 \/ 南天竹丛/)
  assert.ok(!normal.includes('红冰凌花'))
  assert.ok(!normal.includes('橙冰凌花'))
  assert.match(normal, /概率：普通 55%/)

  // 单状态无追加物的诚实空态 + 机制
  const richEmpty = await guide.execute({ island: '雪栈之屿', state: 'rich' })
  assert.match(richEmpty, /未查到该岛仅在丰富之屿出现的具体物品。/)
  assert.match(richEmpty, /机制（丰富）：/)
  assert.ok(!richEmpty.includes('橙小丽花'))

  const richQuery = events
    .filter((event) => event.event === 'tool.starsea.query')
    .find((event) => event.fields.state === 'rich' && event.fields.island === '海滩屿')
  assert.deepEqual(richQuery?.fields, {
    ...queryFields,
    island: '海滩屿',
    state: 'rich',
    kind: 'island-state',
    zoneId: 'h84',
    islandId: 'h84-1',
    stateId: 'rich',
  })
})

test('section=islands 与 island 同时传入时走查询，并支持跨区解析与 zone 限定', async () => {
  const { guide, events } = await createTools()

  const bySection = await guide.execute({ section: 'islands', island: '果园屿' })
  assert.match(bySection, /星海旅行 · 果园屿（t31-2）· 塔法 T31/)
  assert.ok(!bySection.includes('第 4 级'), '塔法不应出现 H84 第四级脚注')

  const scoped = await guide.execute({ section: 'islands', zone: 'h83', island: '花园之屿' })
  assert.match(scoped, /星海旅行 · 花园之屿（h83-11）· 禾夏 H83/)
  assert.match(scoped, /解锁说明：需先到访 8 座不同星屿后解锁。/)

  const query = events
    .filter((event) => event.event === 'tool.starsea.query')
    .find((event) => event.fields.zone === 'h83')
  assert.equal(query?.fields.section, 'islands')
  assert.equal(query?.fields.kind, 'island-three')
  assert.equal(query?.fields.zoneId, 'h83')
  assert.equal(query?.fields.islandId, 'h83-11')
})

test('重名星屿返回候选列表并提示用 zone 指定地区', async () => {
  const snapshot = await realSnapshot()
  const clone = structuredClone(snapshot)
  const h83 = clone.zones.find((zone) => zone.id === 'h83')
  h83.islands[0].name = '海滩屿'
  const { guide, events } = await createTools({ store: { get: async () => clone } })

  const text = await guide.execute({ island: '海滩屿' })
  assert.match(text, /星屿「海滩屿」在多个地区存在，请用 zone 指定地区/)
  assert.match(text, /禾夏 H83：海滩屿（h83-1）/)
  assert.match(text, /沐雪季 H84：海滩屿（h84-1）/)
  assert.ok(text.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(query?.fields, {
    ...queryFields,
    island: '海滩屿',
    kind: 'island-candidates',
    ok: false,
    error: 'ambiguous-island',
    unknown: '海滩屿',
    candidates: 'h83/h83-1,h84/h84-1',
  })

  const scoped = await guide.execute({ island: '海滩屿', zone: 'h84' })
  assert.match(scoped, /星海旅行 · 海滩屿（h84-1）· 沐雪季 H84/)
})

test('找不到星屿时给出提示与可用岛清单（限定区内时为该区清单）', async () => {
  const { guide, events } = await createTools()

  const scoped = await guide.execute({ zone: 't31', island: '不存在屿' })
  assert.match(scoped, /没有找到星屿「不存在屿」/)
  assert.match(scoped, /可用星屿（塔法 T31）：/)
  assert.match(scoped, /港岸屿（t31-1）/)
  assert.match(scoped, /陶罐之屿（t31-12）/)
  assert.ok(!scoped.includes('海滩屿'))
  assert.ok(scoped.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const all = await guide.execute({ island: '不存在屿' })
  assert.match(all, /可用星屿：/)
  assert.match(all, /海滩屿（h84-1）/)
  assert.match(all, /港岸屿（t31-1）/)

  const query = events
    .filter((event) => event.event === 'tool.starsea.query')
    .find((event) => event.fields.zone === 't31')
  assert.deepEqual(query?.fields, {
    ...queryFields,
    zone: 't31',
    island: '不存在屿',
    kind: 'island-not-found',
    ok: false,
    zoneId: 't31',
    error: 'island-not-found',
    unknown: '不存在屿',
  })
})

test('只带 state 无 island 时提示需要 island；非法 state 给出可用状态', async () => {
  const { guide, events } = await createTools()

  const onlyState = await guide.execute({ state: 'rich' })
  assert.match(onlyState, /state 只用于岛屿产出查询，请同时提供 island/)
  assert.ok(onlyState.endsWith(`${SOURCE_NOTE}\n${CODEX_HINT}`))

  const stateOnlyQuery = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(stateOnlyQuery?.fields, {
    ...queryFields,
    state: 'rich',
    kind: 'state-needs-island',
    ok: false,
    error: 'island-required',
  })

  const badState = await guide.execute({ island: '海滩屿', state: 'epic' })
  assert.match(badState, /未知状态「epic」/)
  assert.match(badState, /可用状态：normal \/ rich \/ bounty/)
  const badQuery = events.filter((event) => event.event === 'tool.starsea.query').at(-1)
  assert.deepEqual(badQuery?.fields, {
    ...queryFields,
    island: '海滩屿',
    state: 'epic',
    kind: 'island-state',
    ok: false,
    zoneId: 'h84',
    islandId: 'h84-1',
    error: 'state',
    unknown: 'epic',
  })
})

test('快照缺失与加载失败都返回原文提示并分别记录日志', async () => {
  const missing = await createTools({ store: { get: async () => null } })
  const missingText = await missing.guide.execute({})
  assert.equal(missingText, MISSING_TEXT)
  assert.equal(missingText.endsWith('。'), false, '原文末尾不带句号')
  assert.deepEqual(missing.events.find((event) => event.event === 'tool.starsea.missing')?.fields, {
    reason: 'no-snapshot',
  })

  const noStore = await createTools({ store: null })
  const noStoreText = await noStore.guide.execute({})
  assert.equal(noStoreText, MISSING_TEXT)
  assert.deepEqual(noStore.events.find((event) => event.event === 'tool.starsea.missing')?.fields, {
    reason: 'no-snapshot',
  })

  const broken = await createTools({
    store: {
      get: async () => {
        throw new Error('boom')
      },
    },
  })
  const brokenText = await broken.guide.execute({})
  assert.equal(brokenText, MISSING_TEXT)
  const failed = broken.events.find((event) => event.event === 'tool.starsea.failed')
  assert.match(String(failed?.fields.reason), /boom/)
  assert.equal(broken.events.some((event) => event.event === 'tool.starsea.missing'), false)
})

test('工具日志记录每次调用入参与解析结果', async () => {
  const { guide, events } = await createTools()
  await guide.execute({ zone: '塔法', island: '果园屿', state: 'normal', section: 'islands' })

  const query = events.find((event) => event.event === 'tool.starsea.query')
  assert.deepEqual(query?.fields, {
    ...queryFields,
    section: 'islands',
    zone: '塔法',
    island: '果园屿',
    state: 'normal',
    kind: 'island-state',
    zoneId: 't31',
    islandId: 't31-2',
    stateId: 'normal',
  })
})
