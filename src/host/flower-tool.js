/**
 * Model-facing tool over the 鲜花杂交 snapshot.
 *
 * The panel can browse the data; this tool lets the agent answer "某花种怎么
 * 配 / 某花色从哪来 / 这两株配出什么" from the committed snapshot instead of
 * guessing. Registration is a plain object (no `@deepseek-ai/dsh-tools` import)
 * because the plugin ships as a standalone host bundle resolved from the
 * profile.
 */

import { TIERS, TIER_LABELS, chainFor, recipesForFamily, resultOfPair } from '../shared/flower-guide.js'
import { FLOWER_LAYOUTS, FLOWER_LIMITS, FLOWER_RULES, layoutById, layoutRows } from '../shared/flower-rules.js'
import { log as hostLog } from './log.js'

const SOURCE_NOTE = '数据来自社区整理的星布谷地鲜花杂交攻略，不是官方实时数据。'

const INVALID_TEXT = '请只提供 family / color / pair 中的一个。'

/** @param {unknown} value */
function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/** @param {Flowers} flowers */
function buildIndex(flowers) {
  const families = Array.isArray(flowers?.families) ? flowers.families : []
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : []
  /** @type {Map<string, any>} */
  const familyById = new Map()
  /** @type {Map<string, any>} */
  const familyByName = new Map()
  /** @type {Map<string, any>} */
  const colorById = new Map()
  /** @type {Map<string, any>} */
  const colorByName = new Map()

  for (const family of families) {
    if (!family || typeof family !== 'object') continue
    const id = oneLine(family.id)
    const name = oneLine(family.name)
    if (id !== '' && !familyById.has(id)) familyById.set(id, family)
    if (name !== '' && !familyByName.has(name)) familyByName.set(name, family)
  }
  for (const color of colors) {
    if (!color || typeof color !== 'object') continue
    const id = oneLine(color.id)
    const name = oneLine(color.name)
    if (id !== '' && !colorById.has(id)) colorById.set(id, color)
    if (name !== '' && !colorByName.has(name)) colorByName.set(name, color)
  }

  return { familyById, familyByName, colorById, colorByName }
}

/**
 * @param {ReturnType<typeof buildIndex>} index
 * @param {string} query
 */
function resolveFamily(index, query) {
  if (query === '') return null
  return index.familyById.get(query) ?? index.familyByName.get(query) ?? null
}

/**
 * @param {ReturnType<typeof buildIndex>} index
 * @param {string} query
 */
function resolveColor(index, query) {
  if (query === '') return null
  return index.colorById.get(query) ?? index.colorByName.get(query) ?? null
}

/** @param {any} family */
function familyColorCount(family) {
  if (Number.isInteger(family?.colorCount)) return family.colorCount
  const tiers = family?.tiers && typeof family.tiers === 'object' ? family.tiers : {}
  let count = 0
  for (const list of Object.values(tiers)) {
    if (Array.isArray(list)) count += list.length
  }
  return count
}

/** @param {unknown} query */
function missingText(query) {
  return `没有找到「${query}」；请确认名称，或先用 planet_codex_search 查花色。`
}

/** @param {any} first @param {any} second @param {any} result */
function pairLine(first, second, result) {
  return `${first.name} + ${second.name} → ${result.name}`
}

/**
 * @param {Flowers} flowers
 * @param {ReturnType<typeof buildIndex>} index
 * @param {any} family
 */
function renderFamily(flowers, index, family) {
  const recipes = recipesForFamily(flowers, family.id)
  const lines = [`花种 ${family.name}（${familyColorCount(family)} 色，${recipes.length} 条配方）`]
  recipes.forEach((recipe, position) => {
    lines.push(`${position + 1}. ${pairLine(recipe.parents[0], recipe.parents[1], recipe.color)}`)
  })
  if (recipes.length === 0) lines.push('暂无配方记录。')

  const tiers = family?.tiers && typeof family.tiers === 'object' ? family.tiers : {}
  for (const tier of TIERS) {
    const ids = Array.isArray(tiers[tier]) ? tiers[tier] : []
    const colors = ids.map((id) => index.colorById.get(oneLine(id))).filter(Boolean)
    if (colors.length === 0) continue
    const names = colors.map((color) => {
      const self = color?.recipe?.self === true
      const gate = color?.condition ? `（${color.condition.label}）` : ''
      return self ? `${color.name}（自交）${gate}` : `${color.name}${gate}`
    })
    lines.push(`${TIER_LABELS[tier]}：${names.join('、')}`)
  }

  lines.push(SOURCE_NOTE)
  return lines.join('\n')
}

/**
 * @param {Flowers} flowers
 * @param {ReturnType<typeof buildIndex>} index
 * @param {any} color
 */
function renderColor(flowers, index, color) {
  const family = index.familyById.get(oneLine(color.familyId))
  const tier = TIER_LABELS[color.tier] ?? (oneLine(color.tier) || '未知')
  const where = [family?.name, tier].filter(Boolean).join(' · ')
  const lines = [`${color.name}（${where}）`]

  if (color.tier === 'base') {
    lines.push('基础色，可直接采集或在商店购买。')
  } else {
    const chain = chainFor(flowers, color.id)
    const steps = chain?.steps ?? []
    if (steps.length === 0) {
      lines.push('没有记录到从基础色到该花色的培育链。')
    } else {
      steps.forEach((step, position) => {
        lines.push(`${position + 1}. ${pairLine(step.parents[0], step.parents[1], step.result)}`)
      })
    }
  }

  if (color.condition) {
    lines.push(`出现条件：${color.condition.badge}（${color.condition.hint || color.condition.label}）`)
  }
  if (color.season) {
    lines.push(`季节：${color.season.badge}，只在 ${color.season.label} 的星屿上出现`)
  }
  const locations = color.locations
  if (locations) {
    const parts = []
    if (Array.isArray(locations.regions) && locations.regions.length > 0) {
      parts.push(locations.regions.join(' / '))
    }
    if (Array.isArray(locations.islands) && locations.islands.length > 0) {
      parts.push(`${locations.islands.length} 座星屿：${locations.islands.map((island) => island.name).join('、')}`)
    }
    if (locations.note) parts.push(locations.note)
    if (parts.length > 0) lines.push(`分布：${parts.join('；')}`)
  }

  lines.push(SOURCE_NOTE)
  return lines.join('\n')
}

/**
 * @param {{load: () => Promise<{flowers: any, etag: string}>}} store
 * @param {{info: Function, warn: Function, error: Function}} log
 */
export function createFlowerTools({ store, log = hostLog }) {
  /** @type {import('@deepseek-ai/dsh-tools').ToolDefinition} */
  const guide = {
    name: 'planet_flower_guide',
    description:
      '查询《星布谷地》鲜花杂交资料：某个花种的全部配方、某个花色的培育链，或两株花色配出的结果。'
      + '参数 family / color / pair 三选一：family 传花种名（如「百合」），color 传花色名（如「黑绒百合」），'
      + 'pair 传两个花色名（如 ["青百合","青百合"]）。'
      + '数据来自社区整理的攻略快照，不是官方实时数据；查不到时明确说没有记录，不要猜测结果。',
    parameters: {
      type: 'object',
      properties: {
        family: { type: 'string', description: '花种名或 id，如「百合」。与 color / pair 三选一。' },
        color: { type: 'string', description: '花色名或 id，如「黑绒百合」。与 family / pair 三选一。' },
        pair: {
          type: 'array',
          items: { type: 'string' },
          minItems: 2,
          maxItems: 2,
          description: '两个花色名，如 ["青百合","青百合"]。与 family / color 三选一。',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async (args) => {
      const { flowers } = await store.load()
      const index = buildIndex(flowers)

      const familyQuery = oneLine(args?.family)
      const colorQuery = oneLine(args?.color)
      const pairInput = Array.isArray(args?.pair) ? args.pair : []
      const pairQueries = pairInput.map((value) => oneLine(value)).filter((value) => value !== '')
      const hasPair = Array.isArray(args?.pair) && pairInput.length > 0

      const provided = [familyQuery !== '', colorQuery !== '', hasPair].filter(Boolean).length
      if (provided !== 1) {
        const reason = provided === 0 ? 'no-query' : 'multiple'
        log.info('tool.flower.invalid', { reason })
        return INVALID_TEXT
      }

      if (familyQuery !== '') {
        const family = resolveFamily(index, familyQuery)
        if (!family) {
          log.info('tool.flower.missing', { query: familyQuery })
          return missingText(familyQuery)
        }
        const recipes = recipesForFamily(flowers, family.id)
        log.info('tool.flower.family', {
          family: family.name,
          colors: familyColorCount(family),
          recipes: recipes.length,
        })
        return renderFamily(flowers, index, family)
      }

      if (colorQuery !== '') {
        const color = resolveColor(index, colorQuery)
        if (!color) {
          log.info('tool.flower.missing', { query: colorQuery })
          return missingText(colorQuery)
        }
        const chainLength = color.tier === 'base' ? 0 : (chainFor(flowers, color.id)?.steps.length ?? 0)
        log.info('tool.flower.color', { color: color.name, chainLength })
        return renderColor(flowers, index, color)
      }

      if (pairQueries.length !== 2) {
        log.info('tool.flower.invalid', { reason: 'pair-size' })
        return `${INVALID_TEXT}pair 需要恰好两个花色。`
      }
      const first = resolveColor(index, pairQueries[0])
      const second = resolveColor(index, pairQueries[1])
      if (!first || !second) {
        const missing = [first ? null : pairQueries[0], second ? null : pairQueries[1]].filter(Boolean)
        const query = [...new Set(missing)].join('、')
        log.info('tool.flower.missing', { query })
        return missingText(query)
      }

      const result = resultOfPair(flowers, first.id, second.id)
      log.info('tool.flower.pair', { pair: `${first.name} + ${second.name}`, hit: Boolean(result) })
      const lines = [
        result
          ? `${pairLine(first, second, result)}（${TIER_LABELS[result.tier] ?? '未知'}品质）`
          : `${first.name} + ${second.name}：这两种颜色配不出新颜色。`,
        SOURCE_NOTE,
      ]
      return lines.join('\n')
    },
  }


/** @param {any} layout */
function renderLayout(layout) {
  const group = { common: '常规摆法', rare: '稀有一方太少时', avoid: '别这样摆' }[layout.group] ?? '常规摆法'
  const rows = layoutRows(layout).map(line => `  ${line}`).join('\n')
  return [
    `${layout.title}（${group} · ${layout.fit}）`,
    '',
    rows,
    '',
    layout.note,
    '',
    '图例：A / B = 两株亲本花，稀 = 稀有亲本，· = 空地（新花只会长在这里）。',
    SOURCE_NOTE,
  ].join('\n')
}

function renderRulesIndex() {
  return [
    '鲜花杂交的基础规则：',
    ...FLOWER_RULES.map((rule, index) => `${index + 1}. ${rule.title}：${rule.text}`),
    '',
    FLOWER_LIMITS,
    '',
    '栽种摆法（传 layout 查看示意格与说明）：',
    ...FLOWER_LAYOUTS.map(layout => `- ${layout.id}｜${layout.title}：${layout.fit}`),
    '',
    `传 layout 可以只看某一种：${FLOWER_LAYOUTS.map(layout => layout.id).join(' / ')}。`,
    SOURCE_NOTE,
  ].join('\n')
}

  const rules = {
    name: 'planet_flower_rules',
    description:
      '查询《星布谷地》鲜花杂交的通用规则（相邻、留空、浇水、结算时间、自交、退化与上限）'
      + '和五种栽种摆法。不传参数返回规则清单与摆法目录；传 layout 返回该摆法的示意格与适合场景。'
      + '稀有一方太少时用 rare-single / rare-row，不要把稀有花摊开平铺。',
    parameters: {
      type: 'object',
      properties: {
        layout: {
          type: 'string',
          enum: FLOWER_LAYOUTS.map(layout => layout.id),
          description: '摆法 id；不传则返回规则与摆法目录。',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async (args) => {
      const layoutId = oneLine(args?.layout)
      if (layoutId === '') {
        log.info('tool.flower.rules', { layout: 'index', count: FLOWER_LAYOUTS.length })
        return renderRulesIndex()
      }
      const layout = layoutById(layoutId)
      if (!layout) {
        log.info('tool.flower.rules.missing', { layout: layoutId })
        return `没有找到「${layoutId}」这个摆法。可用：${FLOWER_LAYOUTS.map(item => item.id).join(' / ')}。`
      }
      log.info('tool.flower.rules', { layout: layout.id, group: layout.group })
      return renderLayout(layout)
    },
  }

  return [guide, rules]
}

/**
 * Register the flower tool on the host context.
 * @param {{tools: {register: (tool: any) => () => void}}} ctx
 * @param {object} deps
 */
export function registerFlowerTools(ctx, deps) {
  const tools = createFlowerTools(deps)
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  const log = deps?.log ?? hostLog
  log.info('flower.tools.registered', {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(','),
  })
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
