/**
 * Model-facing tool over the 钓鱼大师 snapshot.
 *
 * The panel can browse the guide; this tool lets the agent answer "钓竿怎么来
 * / 山地湖什么时候开 / 渔场怎么摆 / 今天钓什么值" from the same committed
 * snapshot. Registration is a plain object (no `@deepseek-ai/dsh-tools` import)
 * because the plugin ships as a standalone host bundle resolved from the
 * profile. Fish details stay in the codex tool so the two sources never drift.
 */

import { log as hostLog } from './log.js'

const SOURCE_NOTE = '数据来自社区整理，版本差异以游戏内为准'
const CODEX_HINT = '具体鱼的完整资料（品质、分布）可用 planet_codex_entry 查询。'
const MISSING_TEXT = '钓鱼攻略数据暂时不可用（data/fishing.json 未加载），请稍后再试。'

const SECTIONS = ['overview', 'start', 'spots', 'pond', 'value', 'collect', 'sources']
const WATER_IDS = ['river', 'lake', 'waterfall', 'mountain', 'sea']

/** @param {unknown} value */
function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/** Community-measured numbers always carry the badge, never a bare number. */
function measured(flag) {
  return flag === true ? '（实测）' : ''
}

/** @param {unknown} value */
function list(value) {
  return Array.isArray(value) ? value : []
}

/** @param {string[]} lines */
function finish(lines) {
  return [...lines, SOURCE_NOTE].join('\n')
}

/** @param {any} snapshot */
function renderOverview(snapshot) {
  const stats = snapshot?.stats ?? {}
  const waters = list(snapshot?.waters)
  const waterText = waters.length > 0
    ? waters.map((water) => `${oneLine(water?.id)} ${oneLine(water?.name)}`).join(' / ')
    : WATER_IDS.join(' / ')
  return [
    `《星布谷地》钓鱼大师：${stats.fishRefs ?? 0} 条鱼种参考、${waters.length || WATER_IDS.length} 类水域、渔场参数与高价鱼，一页看完。`,
    '四个分区：',
    '- 上手 start：解锁链路、抛竿与收线、常见坑、钓鱼之力料理',
    '- 鱼点 spots：五类水域怎么去、代表鱼与时段季节',
    '- 渔场 pond：单水体上限、刷新时间、塘尺寸与循环摆法',
    '- 收益 value：高价鱼 Top 10、天气限定鱼、基础价口径',
    '另有 收集 collect（捐赠、里程碑与用途）与 来源 sources（社区出处）。',
    `五类水域：${waterText}。`,
    '用 section 取分区；water 只影响 spots，可选 river / lake / waterfall / mountain / sea。',
    CODEX_HINT,
  ]
}

/** @param {any} snapshot */
function renderStart(snapshot) {
  const start = snapshot?.start ?? {}
  const lines = ['钓鱼大师 · 上手']

  const unlock = list(start.unlock)
  if (unlock.length > 0) {
    lines.push('解锁链路：')
    unlock.forEach((step, index) => lines.push(`${index + 1}. ${oneLine(step)}`))
  }

  const steps = list(start.steps)
  if (steps.length > 0) {
    lines.push('操作：')
    steps.forEach((step, index) => lines.push(`${index + 1}. ${oneLine(step)}`))
  }

  // "没有鱼饵 / 没有钓竿升级" reads as a list of things that do not exist.
  const negatives = list(start.negatives).map((item) => oneLine(item)).filter(Boolean)
  if (negatives.length > 0) {
    lines.push(`没有：${negatives.map((item) => item.replace(/^没有/, '')).join('、')}。`)
  }

  const pitfalls = list(start.pitfalls)
  if (pitfalls.length > 0) {
    lines.push('常见坑：')
    for (const pitfall of pitfalls) lines.push(`- ${oneLine(pitfall)}`)
  }

  const tips = list(start.tips)
  if (tips.length > 0) {
    lines.push('小技巧：')
    for (const tip of tips) lines.push(`- ${oneLine(tip?.text)}${measured(tip?.measured)}`)
  }

  const dishes = list(start.dishes)
  if (dishes.length > 0) {
    lines.push('钓鱼之力料理：')
    for (const dish of dishes) {
      lines.push(`- ${oneLine(dish?.name)}（${oneLine(dish?.tier)} 级，${oneLine(dish?.duration)}）`)
    }
  }

  return lines
}

/**
 * @param {any} snapshot
 * @param {string} waterId Empty means "every water".
 */
function renderSpots(snapshot, waterId) {
  const waters = list(snapshot?.waters)
  const selected = waterId ? waters.filter((water) => oneLine(water?.id) === waterId) : waters
  const lines = ['钓鱼大师 · 鱼点']

  selected.forEach((water, index) => {
    if (index > 0) lines.push('')
    lines.push(`${oneLine(water?.name)}（${oneLine(water?.id)}）｜${oneLine(water?.access)}`)
    lines.push(`怎么去：${oneLine(water?.howTo)}`)

    const fish = list(water?.fish)
    if (fish.length > 0) {
      lines.push('代表鱼：')
      for (const item of fish) {
        const region = oneLine(item?.region)
        const quality = oneLine(item?.quality)
        lines.push(
          `- ${oneLine(item?.name)}：${oneLine(item?.time)} / ${oneLine(item?.season)} / ${oneLine(item?.weather)}`
            + `${region ? `；${region}` : ''}${quality ? `（${quality}）` : ''}`,
        )
      }
    }

    for (const tip of list(water?.tips)) {
      lines.push(`  提示：${oneLine(tip?.text)}${measured(tip?.measured)}`)
    }
  })

  lines.push(CODEX_HINT)
  return lines
}

/** @param {any} snapshot */
function renderPond(snapshot) {
  const pond = snapshot?.pond ?? {}
  const lines = ['钓鱼大师 · 渔场']

  const params = list(pond.params)
  if (params.length > 0) {
    lines.push('参数：')
    for (const param of params) {
      const unit = oneLine(param?.unit)
      lines.push(
        `- ${oneLine(param?.label)}：${oneLine(param?.value)}${unit ? ` ${unit}` : ''}${measured(param?.measured)}`,
      )
    }
  }

  const diagrams = list(pond.diagrams)
  if (diagrams.length > 0) {
    lines.push('示意图：')
    for (const diagram of diagrams) {
      lines.push(
        `- ${oneLine(diagram?.title)}｜尺寸 ${oneLine(diagram?.size)}｜间距 ${oneLine(diagram?.gap)}`,
      )
      const caption = oneLine(diagram?.caption)
      if (caption) lines.push(`  ${caption}`)
    }
  }

  const comparison = list(pond.comparison)
  if (comparison.length > 0) {
    lines.push('对照表：')
    for (const row of comparison) lines.push(`- ${oneLine(row?.label)}：${oneLine(row?.detail)}`)
  }

  const cycle = pond.cycle ?? {}
  const cycleSteps = list(cycle.steps)
  if (cycleSteps.length > 0) {
    lines.push('循环渔场：')
    cycleSteps.forEach((step, index) => lines.push(`${index + 1}. ${oneLine(step)}`))
    const note = oneLine(cycle.note)
    if (note) lines.push(`说明：${note}`)
  }

  const cautions = list(pond.cautions)
  if (cautions.length > 0) {
    lines.push('注意：')
    for (const caution of cautions) lines.push(`- ${oneLine(caution?.text)}${measured(caution?.measured)}`)
  }

  return lines
}

/** @param {any} snapshot */
function renderValue(snapshot) {
  const value = snapshot?.value ?? {}
  const lines = ['钓鱼大师 · 收益']

  const top = list(value.top)
  if (top.length > 0) {
    lines.push(`高价鱼 Top ${top.length}（基础价）：`)
    top.forEach((row, index) => {
      lines.push(
        `${index + 1}. ${oneLine(row?.fish)}｜基础价 ${oneLine(row?.price)} ${oneLine(value?.currency ?? '碎钱')}`
          + `｜${oneLine(row?.water)}｜${oneLine(row?.time)}｜${oneLine(row?.season)}`,
      )
    })
  }

  const notes = list(value.notes)
  if (notes.length > 0) {
    lines.push('说明：')
    for (const note of notes) lines.push(`- ${oneLine(note)}`)
  }

  const weatherFish = list(value.weatherFish)
  if (weatherFish.length > 0) {
    lines.push('天气限定鱼：')
    for (const row of weatherFish) {
      lines.push(
        `- ${oneLine(row?.fish)}｜${oneLine(row?.water)}｜${oneLine(row?.time)}`
          + `｜${oneLine(row?.weather)}｜${oneLine(row?.season)}`,
      )
    }
  }

  return lines
}

/** @param {any} snapshot */
function renderCollect(snapshot) {
  const collect = snapshot?.collect ?? {}
  const lines = ['钓鱼大师 · 收集']

  if (oneLine(collect.donate)) lines.push(`捐赠：${oneLine(collect.donate)}`)

  const milestones = list(collect.milestones)
  if (milestones.length > 0) {
    lines.push('里程碑：')
    for (const milestone of milestones) {
      lines.push(`- ${oneLine(milestone?.count)} 种：${oneLine(milestone?.reward)}`)
    }
  }

  if (oneLine(collect.fourSeasons)) lines.push(`鱼荡四季：${oneLine(collect.fourSeasons)}`)

  const uses = list(collect.uses)
  if (uses.length > 0) {
    lines.push('多余鱼的用途：')
    for (const use of uses) lines.push(`- ${oneLine(use)}`)
  }

  return lines
}

/** @param {any} snapshot */
function renderSources(snapshot) {
  const sources = list(snapshot?.sources)
  const lines = ['钓鱼大师 · 来源']
  sources.forEach((source, index) => {
    lines.push(`${index + 1}. ${oneLine(source?.name)}｜${oneLine(source?.url)}`)
    const note = oneLine(source?.note)
    if (note) lines.push(`   ${note}`)
  })
  return lines
}

const RENDERERS = {
  overview: renderOverview,
  start: renderStart,
  spots: renderSpots,
  pond: renderPond,
  value: renderValue,
  collect: renderCollect,
  sources: renderSources,
}

/**
 * @param {object} [deps]
 * @param {{load: () => Promise<{snapshot: any, etag: string | null}>, get?: () => any}} [deps.store]
 * @param {{info: Function, warn: Function, error: Function}} [deps.log]
 */
export function createFishingTools({ store, log = hostLog } = {}) {
  /**
   * A missing or broken store must answer with a prompt, not a thrown tool.
   * `failed` separates "the store blew up" (logged, actionable) from "the
   * snapshot is simply absent" (missing log).
   * @returns {Promise<{snapshot: any, failed: boolean}>}
   */
  async function snapshotOrNull() {
    if (!store || typeof store.load !== 'function') return { snapshot: null, failed: false }
    try {
      const loaded = await store.load()
      const snapshot =
        loaded?.snapshot ?? (typeof store.get === 'function' ? store.get() : null)
      return { snapshot: snapshot ?? null, failed: false }
    } catch (error) {
      log.warn('tool.fishing.failed', {
        reason: error instanceof Error ? error.message : String(error),
      })
      return { snapshot: null, failed: true }
    }
  }

  /** @type {import('@deepseek-ai/dsh-tools').ToolDefinition} */
  const guide = {
    name: 'planet_fishing_guide',
    description:
      '查询《星布谷地》「钓鱼大师」攻略：解锁与操作、五类水域鱼点、渔场参数与摆法、'
      + '高价鱼与天气限定鱼、收集里程碑、社区来源。'
      + 'section 可选 overview / start / spots / pond / value / collect / sources；'
      + 'water 只影响 spots，可选 river / lake / waterfall / mountain / sea。'
      + '具体鱼的完整资料请用 planet_codex_entry 查，不要凭印象编造。',
    parameters: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: SECTIONS,
          description: '分区；不传返回总览。',
        },
        water: {
          type: 'string',
          enum: WATER_IDS,
          description: '水域 id，只对 spots 生效。',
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
        if (!failed) log.info('tool.fishing.missing', { reason: 'no-snapshot' })
        return MISSING_TEXT
      }

      const section = oneLine(args?.section)
      const water = oneLine(args?.water)

      if (section === '') {
        log.info('tool.fishing.list', { sections: SECTIONS.length })
        return finish(renderOverview(snapshot))
      }

      if (!SECTIONS.includes(section)) {
        log.info('tool.fishing.unknown', { kind: 'section', section })
        log.info('tool.fishing.section', { section, water: water || null, ok: false })
        return finish([`未知分区「${section}」。`, `可用：${SECTIONS.join(' / ')}。`])
      }

      if (section === 'spots' && water !== '' && !WATER_IDS.includes(water)) {
        log.info('tool.fishing.unknown', { kind: 'water', water })
        log.info('tool.fishing.section', { section, water, ok: false })
        return finish([`未知水域「${water}」，可用 id：${WATER_IDS.join(' / ')}。`])
      }

      log.info('tool.fishing.section', { section, water: water || null, ok: true })
      return finish(RENDERERS[section](snapshot, water))
    },
  }

  return [guide]
}

/**
 * Register the fishing tool on the host context.
 * @param {{tools: {register: (tool: any) => () => void}}} ctx
 * @param {object} deps
 */
export function registerFishingTools(ctx, deps) {
  const tools = createFishingTools(deps)
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  const log = deps?.log ?? hostLog
  log.info('fishing.tools.registered', {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(','),
  })
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
