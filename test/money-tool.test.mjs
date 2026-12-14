// Behaviour checks for the planet_dough_guide tool: the daily order, the section
// rendering shared with the panel, and the degrade paths.
// Run with: node --test test/money-tool.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import { createMoneyTools, registerMoneyTools } from '../src/host/money-tool.js'

const SECTIONS = ['order', 'oneOff', 'daily', 'loop', 'long', 'ruler', 'goals']
const SOURCE_NOTE = '数据来自社区攻略整理，版本与数值可能变化。'

const SNAPSHOT = {
  version: 1,
  order: [
    { title: '收菜并比价', text: '先看今日菜市哪样作物在涨价，再决定卖什么。' },
    { title: '接星订单', text: '把已经做好的料理/饮品直接送达，别接了单再做。' },
    { title: '剩余时间赶海或钓鱼', text: '沙滩刷新快，适合填满收尾的十几分钟。' },
  ],
  oneOff: [
    { title: '格连高价家具', badge: '开局前 3 次', text: '每天 1 次、每次 200 碎钱。' },
  ],
  daily: [
    {
      id: 'stardash',
      title: '星订单',
      text: '每天有接单上限，收益远高于卖原材料。',
      points: ['1 级每天 2 单，2 级起 3 单', '每单 150 + 10 配送费'],
    },
  ],
  loop: [
    { id: 'beachcombing', title: '赶海', text: '沙滩刷新快。', hint: '锦绣龙虾 277 · 海神后海螯虾 263' },
  ],
  long: [
    { id: 'crops', title: '作物品质阶梯', text: '按品质阶梯翻倍。', tiers: ['普通 12 / 24', '顶配果王 270 / 540'] },
  ],
  goals: [
    { name: '迷你小瓦屋', cost: 1200, requirement: '第 1 天付款，过夜建成' },
    { name: '标致小房屋', cost: 5000, requirement: '房屋评分 350' },
    { name: '明净小房屋', cost: 50000, requirement: '房屋评分 600' },
  ],
  keep: [
    { name: '树胶', note: 'DIY 与升级常用' },
    { name: '石英', note: 'DIY 与升级常用' },
    { name: '铁矿石', note: 'DIY 与升级常用' },
    { name: '陨星矿石', note: 'DIY 与升级常用' },
    { name: '纯净雪花', note: '季节材料，错过要等' },
    { name: '流金石', note: '高阶升级材料' },
  ],
  ruler: [
    { group: '海岸生物', items: [{ name: '锦绣龙虾', price: 277 }], note: '同类最高一档' },
    { group: '鱼类', items: [{ name: '哲罗鲑', price: 220 }, { name: '黑鲔', price: 220 }], note: '基础价' },
  ],
}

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

function createTools({ store = { get: async () => SNAPSHOT }, log } = {}) {
  const collector = createCollector()
  const tools = createMoneyTools({ store, log: log ?? collector.log })
  return { tools, guide: tools[0], events: collector.events }
}

test('注册一个 planet_dough_guide 工具，section enum 完整且 schema 封闭', () => {
  const { tools, guide } = createTools()
  assert.deepEqual(tools.map((tool) => tool.name), ['planet_dough_guide'])
  assert.equal(guide.parameters.type, 'object')
  assert.deepEqual(guide.parameters.properties.section.enum, SECTIONS)
  assert.equal(guide.parameters.additionalProperties, false)
  assert.equal(guide.output.schema.type, 'string')
  assert.deepEqual(guide.output.render({}, 'x'), [{ type: 'text', text: 'x' }])

  // registerMoneyTools wires the same single tool and logs the count.
  const registered = []
  const events = []
  const ctx = { tools: { register: (tool) => (registered.push(tool.name), () => {}) } }
  registerMoneyTools(ctx, { store: { get: async () => SNAPSHOT }, log: { info: (event, fields) => events.push({ event, fields }) } })
  assert.deepEqual(registered, ['planet_dough_guide'])
  assert.deepEqual(events.find((event) => event.event === 'money.tools.registered')?.fields, {
    count: 1,
    names: 'planet_dough_guide',
  })
})

test('无参输出每日顺序、开局一次性、分区列表与图鉴提示', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({})

  assert.match(text, /每日顺序：1\) 收菜并比价 2\) 接星订单 3\) 剩余时间赶海或钓鱼/)
  assert.match(text, /开局一次性：/)
  assert.match(text, /格连高价家具（开局前 3 次）/)
  // 三档概览：每日必做 / 可循环刷 / 长线各一行标题。
  assert.match(text, /每日必做：星订单/)
  assert.match(text, /可循环刷：赶海/)
  assert.match(text, /长线：作物品质阶梯/)
  assert.ok(text.includes(SECTIONS.join(' / ')), '应列出全部可用分区')
  assert.match(text, /具体物品价格请用 planet_codex_search \/ planet_codex_entry 查图鉴/)
  assert.ok(text.endsWith(SOURCE_NOTE))

  assert.equal(events.find((event) => event.event === 'tool.money.load')?.fields.orders, 3)
  const section = events.find((event) => event.event === 'tool.money.section')
  assert.equal(section?.fields.section, null)
  assert.equal(section?.fields.ok, true)
})

test('daily 输出星订单单量与单价，并记录 section 日志', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ section: 'daily' })

  assert.match(text, /星订单/)
  assert.match(text, /150/)
  assert.match(text, /3 单/)
  assert.ok(text.endsWith(SOURCE_NOTE))

  const section = events.at(-1)
  assert.equal(section.event, 'tool.money.section')
  assert.equal(section.fields.section, 'daily')
  assert.equal(section.fields.ok, true)
})

test('goals 给出房屋三档与六种保留材料，ruler 标注定价口径', async () => {
  const { guide } = createTools()

  const goals = await guide.execute({ section: 'goals' })
  assert.match(goals, /迷你小瓦屋：1,200 碎钱/)
  assert.match(goals, /明净小房屋：50,000 碎钱/)
  for (const name of ['树胶', '石英', '铁矿石', '陨星矿石', '纯净雪花', '流金石']) {
    assert.ok(goals.includes(name), `goals 应包含保留材料 ${name}`)
  }

  const ruler = await guide.execute({ section: 'ruler' })
  assert.match(ruler, /基础价，2 星约 \+10%、3 星约 \+30%/)
  assert.match(ruler, /海岸生物：锦绣龙虾 277/)
  assert.match(ruler, /鱼类：哲罗鲑 220 \/ 黑鲔 220/)
})

test('未知分区列出可用 section，且所有输出带免责句', async () => {
  const { guide, events } = createTools()
  const text = await guide.execute({ section: 'sideHustle' })

  assert.match(text, /没有找到这个分区，可用：order \/ oneOff \/ daily \/ loop \/ long \/ ruler \/ goals/)
  assert.ok(text.endsWith(SOURCE_NOTE))

  const section = events.at(-1)
  assert.equal(section.event, 'tool.money.section')
  assert.equal(section.fields.section, 'sideHustle')
  assert.equal(section.fields.ok, false)
})

test('store 缺失时返回提示而不是抛错', async () => {
  const { guide, events } = createTools({ store: null })
  const text = await guide.execute({ section: 'daily' })

  assert.match(text, /赚大钱攻略数据暂时不可用/)
  assert.equal(events.at(-1).event, 'tool.money.missing')
  assert.equal(events.at(-1).fields.reason, 'no-snapshot')
})
