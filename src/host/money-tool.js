/**
 * Model-facing tool over the 赚大钱 snapshot.
 *
 * The panel can browse the guide; this tool lets the agent answer "每天先做
 * 什么 / 开局有哪些一次性收入 / 赶海钓鱼卖多少 / 房屋要攒多少钱" from the
 * same committed snapshot. Registration is a plain object (no
 * `@deepseek-ai/dsh-tools` import) because the plugin ships as a standalone
 * host bundle resolved from the profile. Item prices stay in the codex tools so
 * the two sources never drift.
 */

import { log as hostLog } from './log.js'

const SOURCE_NOTE = '数据来自社区攻略整理，版本与数值可能变化。'
const CODEX_HINT = '具体物品价格请用 planet_codex_search / planet_codex_entry 查图鉴。'
const MISSING_TEXT = '赚大钱攻略数据暂时不可用（data/money.json 未加载），请稍后再试。'

const SECTIONS = ['order', 'oneOff', 'daily', 'loop', 'long', 'ruler', 'goals']

/** @param {unknown} value */
function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/** @param {unknown} value */
function list(value) {
  return Array.isArray(value) ? value : []
}

/** 1200 -> "1,200". Goal prices read as money, not ids. */
function amount(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return oneLine(value)
  return String(number).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** @param {string[]} lines */
function finish(lines) {
  return [...lines, SOURCE_NOTE].join('\n')
}

/** @param {any} item */
function badge(item) {
  const text = oneLine(item?.badge)
  return text ? `（${text}）` : ''
}

/** @param {any} snapshot */
function renderBudget(snapshot) {
  const lines = ['赚大钱 · 总览']

  const order = list(snapshot?.order)
  if (order.length > 0) {
    lines.push(`每日顺序：${order.map((item, index) => `${index + 1}) ${oneLine(item?.title)}`).join(' ')}`)
    for (const item of order) lines.push(`- ${oneLine(item?.title)}：${oneLine(item?.text)}`)
  }

  const oneOff = list(snapshot?.oneOff)
  if (oneOff.length > 0) {
    lines.push('开局一次性：')
    for (const item of oneOff) {
      lines.push(`- ${oneLine(item?.title)}${badge(item)}：${oneLine(item?.text)}`)
    }
  }

  for (const [key, title] of [['daily', '每日必做'], ['loop', '可循环刷'], ['long', '长线']]) {
    const items = list(snapshot?.[key])
    if (items.length > 0) lines.push(`${title}：${items.map(item => oneLine(item?.title)).join(' / ')}`)
  }

  lines.push(`分区：${SECTIONS.join(' / ')}。`)
  lines.push(CODEX_HINT)
  return lines
}

/** @param {any} snapshot */
function renderOrder(snapshot) {
  const lines = ['赚大钱 · 每日顺序']
  list(snapshot?.order).forEach((item, index) => {
    lines.push(`${index + 1}) ${oneLine(item?.title)}：${oneLine(item?.text)}`)
  })
  return lines
}

/** @param {any} snapshot */
function renderOneOff(snapshot) {
  const lines = ['赚大钱 · 开局一次性']
  for (const item of list(snapshot?.oneOff)) {
    lines.push(`- ${oneLine(item?.title)}${badge(item)}：${oneLine(item?.text)}`)
  }
  return lines
}

/** @param {any} snapshot */
function renderDaily(snapshot) {
  const lines = ['赚大钱 · 每日必做']
  for (const item of list(snapshot?.daily)) {
    lines.push(`${oneLine(item?.title)}：${oneLine(item?.text)}`)
    for (const point of list(item?.points)) lines.push(`- ${oneLine(point)}`)
  }
  return lines
}

/** @param {any} snapshot */
function renderLoop(snapshot) {
  const lines = ['赚大钱 · 可循环收益']
  for (const item of list(snapshot?.loop)) {
    lines.push(`- ${oneLine(item?.title)}：${oneLine(item?.text)}`)
    const hint = oneLine(item?.hint)
    if (hint) lines.push(`  提示：${hint}`)
  }
  return lines
}

/** @param {any} snapshot */
function renderLong(snapshot) {
  const lines = ['赚大钱 · 长期升值']
  for (const item of list(snapshot?.long)) {
    lines.push(`- ${oneLine(item?.title)}：${oneLine(item?.text)}`)
    const tiers = list(item?.tiers).map((tier) => oneLine(tier)).filter(Boolean)
    if (tiers.length > 0) lines.push(`  阶梯：${tiers.join(' / ')}`)
  }
  return lines
}

/** @param {any} snapshot */
function renderRuler(snapshot) {
  const lines = ['赚大钱 · 标杆价', '价格口径：基础价，2 星约 +10%、3 星约 +30%']
  for (const group of list(snapshot?.ruler)) {
    const items = list(group?.items)
      .map((item) => `${oneLine(item?.name)} ${amount(item?.price)}`)
      .join(' / ')
    const note = oneLine(group?.note)
    lines.push(`- ${oneLine(group?.group)}：${items}${note ? `（${note}）` : ''}`)
  }
  return lines
}

/** @param {any} snapshot */
function renderGoals(snapshot) {
  const lines = ['赚大钱 · 目标与保留材料']

  const goals = list(snapshot?.goals)
  if (goals.length > 0) {
    lines.push('房屋：')
    for (const goal of goals) {
      const requirement = oneLine(goal?.requirement)
      lines.push(
        `- ${oneLine(goal?.name)}：${amount(goal?.cost)} 碎钱${requirement ? `（${requirement}）` : ''}`,
      )
    }
  }

  const keep = list(snapshot?.keep)
  if (keep.length > 0) {
    lines.push('保留材料（别卖）：')
    for (const item of keep) lines.push(`- ${oneLine(item?.name)}：${oneLine(item?.note)}`)
  }

  return lines
}

const RENDERERS = {
  order: renderOrder,
  oneOff: renderOneOff,
  daily: renderDaily,
  loop: renderLoop,
  long: renderLong,
  ruler: renderRuler,
  goals: renderGoals,
}

/**
 * @param {object} [deps]
 * @param {{get: () => Promise<any>}} [deps.store]
 * @param {{info: Function, warn: Function, error: Function}} [deps.log]
 */
export function createMoneyTools({ store, log = hostLog } = {}) {
  /**
   * A missing or broken store must answer with a prompt, not a thrown tool.
   * `failed` separates "the store blew up" (logged, actionable) from "the
   * snapshot is simply absent" (missing log).
   * @returns {Promise<{snapshot: any, failed: boolean}>}
   */
  async function snapshotOrNull() {
    if (!store || typeof store.get !== 'function') return { snapshot: null, failed: false }
    try {
      const snapshot = await store.get()
      if (snapshot) {
        log.info('tool.money.load', {
          version: snapshot?.version ?? null,
          orders: list(snapshot?.order).length,
        })
      }
      return { snapshot: snapshot ?? null, failed: false }
    } catch (error) {
      log.warn('tool.money.failed', {
        reason: error instanceof Error ? error.message : String(error),
      })
      return { snapshot: null, failed: true }
    }
  }

  /** @type {import('@deepseek-ai/dsh-tools').ToolDefinition} */
  const guide = {
    name: 'planet_dough_guide',
    description:
      '查询《星布谷地》「赚大钱」攻略：每日顺序、开局一次性收入、星订单与菜市、'
      + '赶海钓鱼捕虫等循环收益、作物与杂交花长期升值、标杆价、房屋目标与保留材料。'
      + 'section 可选 order / oneOff / daily / loop / long / ruler / goals；'
      + '具体物品价格请用 planet_codex_search / planet_codex_entry 查，不要凭印象编造。',
    parameters: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: SECTIONS,
          description: '分区；不传返回每日顺序与一次性收入总览。',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async (args) => {
      const { snapshot, failed } = await snapshotOrNull()
      if (!snapshot) {
        if (!failed) log.info('tool.money.missing', { reason: 'no-snapshot' })
        return MISSING_TEXT
      }

      const section = oneLine(args?.section)

      if (section === '') {
        log.info('tool.money.section', { section: null, ok: true })
        return finish(renderBudget(snapshot))
      }

      if (!SECTIONS.includes(section)) {
        log.info('tool.money.section', { section, ok: false })
        return finish([`没有找到这个分区，可用：${SECTIONS.join(' / ')}`])
      }

      log.info('tool.money.section', { section, ok: true })
      return finish(RENDERERS[section](snapshot))
    },
  }

  return [guide]
}

/**
 * Register the money tool on the host context.
 * @param {{tools: {register: (tool: any) => () => void}}} ctx
 * @param {object} deps
 */
export function registerMoneyTools(ctx, deps) {
  const tools = createMoneyTools(deps)
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  const log = deps?.log ?? hostLog
  log.info('money.tools.registered', {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(','),
  })
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
