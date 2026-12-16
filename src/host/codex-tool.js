/**
 * Model-facing tools over the 图鉴 snapshot.
 *
 * The panel can browse the catalog; these tools let the agent answer 星布谷地
 * questions from the same data instead of guessing. Registration is plain
 * objects (no `@deepseek-ai/dsh-tools` import) because the plugin ships as a
 * standalone host bundle resolved from the profile.
 */

import { categorySummary, resolveEntry, searchCatalog } from '../shared/codex-search.js'
import { log as hostLog } from './log.js'

const SOURCE_NOTE = '数据来自社区整理的星布谷地图鉴快照，不是官方实时数据。'
const RECIPE_SOURCE_NOTE = 'BWIKI / planet_wiki 1.0 公测图鉴（社区整理），不是官方实时数据。'

/** @param {unknown} value */
function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/** @param {string} value */
function clip(value, max = 110) {
  const text = oneLine(value)
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/** @param {any} item */
function itemLine(item, index) {
  const where = [item.category, item.subcategory].filter(Boolean).join(' / ')
  const quality = item.quality ? ` · 品质 ${item.quality}` : ''
  const head = `${index}. ${item.name}（${where}${quality}）`
  const body = clip(item.description, 110)
  return body ? `${head}\n   ${body}` : head
}

/** @param {any} neighbor */
function neighborLine(neighbor, index) {
  const bits = [neighbor.job, neighbor.origin, neighbor.birthday && `生日 ${neighbor.birthday}`].filter(Boolean)
  const head = `${index}. ${neighbor.name}（友邻${bits.length ? ` · ${bits.join(' · ')}` : ''}）`
  const body = clip(neighbor.introTitle || neighbor.introText, 90)
  return body ? `${head}\n   ${body}` : head
}

/** @param {any} entry */
function renderEntry(entry) {
  if (entry.kind === 'neighbor') {
    const lines = [
      `${entry.name}｜友邻`,
      [entry.job, entry.origin, entry.birthday && `生日 ${entry.birthday}`].filter(Boolean).join(' · '),
      entry.introTitle ? `一句话：${oneLine(entry.introTitle)}` : '',
      entry.introText ? `介绍：${oneLine(entry.introText)}` : '',
    ]
    const likes = Array.isArray(entry.likes) ? entry.likes.map((like) => like?.name).filter(Boolean) : []
    if (likes.length) lines.push(`喜欢：${likes.join('、')}`)
    if (entry.giftGuide && typeof entry.giftGuide === 'object') {
      const guide = Object.entries(entry.giftGuide)
        .map(([key, value]) => [key, oneLine(value)])
        .filter(([, value]) => value !== '')
        .map(([key, value]) => `${key} ${value}`)
        .join('；')
      if (guide) lines.push(`礼物指南：${guide}`)
    }
    lines.push(SOURCE_NOTE)
    return lines.filter(Boolean).join('\n')
  }

  const lines = [
    `${entry.name}｜${[entry.category, entry.subcategory].filter(Boolean).join(' / ')}`,
    [entry.quality && `品质 ${entry.quality}`].filter(Boolean).join(''),
    entry.description ? `描述：${oneLine(entry.description)}` : '',
  ]
  if (entry.purchasePrice) {
    lines.push(`购买价：${entry.purchasePrice.amount} ${entry.purchasePrice.currency}`)
  }
  if (entry.sellPrice) {
    lines.push(`售价：${entry.sellPrice.amount} ${entry.sellPrice.currency}`)
  }
  if (Array.isArray(entry.facts)) {
    for (const fact of entry.facts) {
      if (fact?.label) lines.push(`${fact.label}：${oneLine(fact.value)}`)
    }
  }
  if (Array.isArray(entry.recipe?.slots) && entry.recipe.slots.length > 0) {
    const slots = entry.recipe.slots.map((slot) => oneLine(slot?.text)).filter(Boolean)
    if (slots.length > 0) {
      lines.push(`烹饪原料：${slots.join('、')}`)
      lines.push(`烹饪原料来源：${RECIPE_SOURCE_NOTE}`)
    }
  }
  if (entry.growth) {
    const growth = entry.growth
    const sourceLabel = { seed: '星球花种子', islet: '星海花种子', hybrid: '杂交' }[growth.source] ?? '花卉'
    const stages = Array.isArray(growth.stages) ? growth.stages : []
    lines.push(
      `生长：${[...stages, growth.harvest].filter(Boolean).join(' → ')}（${sourceLabel}，成熟 ${growth.maturityDays} 天）`,
    )
    if (growth.note) lines.push(`来源：${oneLine(growth.note)}`)
  }
  if (entry.locations) {
    const regions = Array.isArray(entry.locations.regions) ? entry.locations.regions : []
    const islands = Array.isArray(entry.locations.islands) ? entry.locations.islands : []
    const parts = []
    if (regions.length > 0) parts.push(regions.join(' / '))
    if (islands.length > 0) {
      const names = islands.map((island) => island.name).join('、')
      parts.push(`${islands.length} 座星屿：${names}`)
    }
    if (entry.locations.condition?.badge) parts.push(entry.locations.condition.badge)
    if (entry.locations.season?.badge) parts.push(entry.locations.season.badge)
    if (entry.locations.appearance) {
      const chips = [
        ...(entry.locations.appearance.times ?? []),
        ...(entry.locations.appearance.weathers ?? []),
        ...(entry.locations.appearance.seasons ?? []),
      ]
      if (chips.length > 0) parts.push(`出现条件：${chips.join(' / ')}`)
    }
    if (entry.locations.note) parts.push(entry.locations.note)
    if (parts.length > 0) lines.push(`分布：${parts.join('；')}`)
  }
  lines.push(SOURCE_NOTE)
  return lines.filter(Boolean).join('\n')
}

const REFRESH_USAGE =
  '用法：planet_codex_refresh({ action: "start" | "status" | "reset" })。start 立即返回并在后台刷新，status 查询进度，reset 删除本地覆盖快照并回退随包基线。'

function refreshFailure(message) {
  return String(message ?? '').trim() || '未知错误'
}

function overlayLine(overlay) {
  if (!overlay || overlay.state === 'none' || overlay.enabled === false && overlay.state !== 'invalid') {
    return '本地覆盖快照：未启用（当前使用随包基线）。'
  }
  if (overlay.state === 'invalid') {
    const reason = overlay.reason || overlay.message
    return `本地覆盖快照：无效，已回退随包基线${reason ? `（${reason}）` : ''}。`
  }
  const bits = ['生效中']
  if (Number.isFinite(overlay.added)) bits.push(`新增 ${overlay.added} 条`)
  if (Number.isFinite(overlay.updated)) bits.push(`更新 ${overlay.updated} 条`)
  if (overlay.generatedAt) bits.push(`生成于 ${overlay.generatedAt}`)
  if (overlay.snapshotFetchedAt) bits.push(`来源快照 ${overlay.snapshotFetchedAt}`)
  return `本地覆盖快照：${bits.join('，')}。`
}

function renderRefreshTask(task) {
  const state = task && typeof task === 'object' ? task : {}
  const lines = []
  const progress = `${Number.isFinite(state.processed) ? state.processed : 0}/${Number.isFinite(state.total) ? state.total : 0}`
  if (state.running) {
    lines.push(`刷新进行中：${state.stageLabel || state.stage || '准备中'}（${progress}）`)
  } else if (state.stage === 'done') {
    const outcome = state.result === 'success' ? '成功' : '部分成功'
    const failed = Number.isFinite(state.failed) && state.failed > 0 ? `，${state.failed} 项失败` : ''
    lines.push(`上次刷新：${outcome}（${progress}${failed}）`)
  } else if (state.stage === 'failed') {
    lines.push(`刷新失败：${refreshFailure(state.message)}`)
  } else {
    lines.push(`刷新状态：${state.message || '尚未刷新'}`)
  }
  if (Array.isArray(state.warnings) && state.warnings.length > 0) {
    lines.push(`提示：${state.warnings.join('；')}`)
  }
  if (state.lastSuccessAt) lines.push(`最近成功时间：${state.lastSuccessAt}`)
  lines.push(overlayLine(state.overlay))
  return lines.join('\n')
}

/**
 * @param {object} deps
 * @param {{load: () => Promise<{catalog: any, etag: string}>}} deps.store
 * @param {{start: Function, status: Function, reset: Function}} [deps.refresher]
 * @param {{info: Function, warn: Function, error: Function}} [deps.log]
 */
export function createCodexTools({ store, refresher = null, log = hostLog }) {
  /** @param {string} reason */
  async function loadCatalog(reason) {
    const startedAt = Date.now()
    const { catalog } = await store.load()
    log.info('tool.catalog.load', { reason, ms: Date.now() - startedAt })
    return catalog
  }

  /** @type {import('@deepseek-ai/dsh-tools').ToolDefinition} */
  const search = {
    name: 'planet_codex_search',
    description:
      '查询《星布谷地》游戏百科图鉴，返回匹配条目（名称、分类、品质、简介）。'
      + '凡是用户问到星布谷地里的动物、植物、菜肴、家具、服饰、妆容、发型、露卡果实、杂物、种植材料或友邻（NPC）时，'
      + '都应先用这个工具查证再回答，不要凭印象编造。'
      + '菜肴可按烹饪原料反查（搜「水果」能命中用水果的菜），也能用旧名别名搜到改名后的菜。'
      + '可按关键词、分类或子类过滤；需要某条的完整资料再用 planet_codex_entry。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '关键词，如「绵朵莉」「苹果」「水生」；菜肴可搜原料或旧名，如「水果」。可留空只按分类浏览。' },
        category: { type: 'string', description: '分类名或 id：家具、服饰、妆容、发型、生物、植物、菜肴、露卡果实、杂物、种植材料、友邻。' },
        subcategory: { type: 'string', description: '子类名，如「水生」「功能家具」。' },
        limit: { type: 'integer', description: '返回条数，1-20，默认 6。' },
        offset: { type: 'integer', description: '分页偏移，默认 0。' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async (args) => {
      const catalog = await loadCatalog('search')
      const query = String(args?.query ?? '')
      const category = String(args?.category ?? '')
      if (!query.trim() && !category.trim()) {
        const summary = categorySummary(catalog)
        return [
          `图鉴共 ${summary.length} 个分类：${summary.map((item) => `${item.name} ${item.count}`).join('、')}。`,
          '请给出关键词或分类后再查。',
        ].join('\n')
      }
      const result = searchCatalog(catalog, {
        query,
        category,
        subcategory: String(args?.subcategory ?? ''),
        limit: args?.limit,
        offset: args?.offset,
      })
      log.info('tool.search', { query, category, hits: result.total, returned: result.items.length })
      if (result.total === 0) {
        const summary = categorySummary(catalog)
        return [
          `没有找到与「${query || category}」匹配的图鉴条目。`,
          `现有分类：${summary.map((item) => item.name).join('、')}。`,
          '可以换个更短的关键词，或先去分类里看看。',
        ].join('\n')
      }
      const lines = [`图鉴命中 ${result.total} 条（第 ${result.offset + 1}-${result.offset + result.items.length} 条）`]
      result.items.forEach((entry, index) => {
        lines.push(entry.kind === 'neighbor'
          ? neighborLine(entry, result.offset + index + 1)
          : itemLine(entry, result.offset + index + 1))
      })
      if (result.total > result.offset + result.items.length) {
        lines.push(`还有 ${result.total - result.offset - result.items.length} 条，可用 offset 继续翻。`)
      }
      lines.push('需要完整资料（描述、材质、获取方式、喜好礼物）时用 planet_codex_entry。')
      return lines.join('\n')
    },
  }

  /** @type {import('@deepseek-ai/dsh-tools').ToolDefinition} */
  const entry = {
    name: 'planet_codex_entry',
    description:
      '读取《星布谷地》图鉴里单个条目的完整资料：物品的分类、品质、描述、颜色材质、获取方式等 facts，'
      + '购买价与售价，'
      + '菜肴还会给出烹饪原料（配方槽位，可能带品质要求或几选一）以及体力恢复、食用效果、菜谱获得途径；'
      + '可采集条目的「分布」（所在区域与星屿），或友邻的职业、生日、来历、介绍、喜好与礼物指南。'
      + '名称可以是全名、简称或拼音 id。'
      + '同名歧义时会返回候选列表。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '条目名称或 id，如「板栗木陶瓷马桶」「云果」「yunguo」。' },
      },
      required: ['name'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async (args) => {
      const catalog = await loadCatalog('entry')
      const name = String(args?.name ?? '')
      const { entry: found, ambiguous } = resolveEntry(catalog, name)
      log.info('tool.entry', { name, found: Boolean(found), ambiguous: ambiguous.length })
      if (found) return renderEntry(found)
      if (ambiguous.length === 0) return `图鉴里没有叫「${name}」的条目，可以先用 planet_codex_search 搜关键词。`
      return [
        `「${name}」有 ${ambiguous.length} 个候选，请用更完整的名字重查：`,
        ...ambiguous.map((candidate, index) => `${index + 1}. ${candidate.name}（${[candidate.category, candidate.subcategory].filter(Boolean).join(' / ') || '友邻'}）`),
      ].join('\n')
    },
  }

  /** @type {import('@deepseek-ai/dsh-tools').ToolDefinition} */
  const catalog = {
    name: 'planet_codex_catalog',
    description:
      '列出《星布谷地》图鉴的全部分类、每类条目数、子类，以及快照版本。'
      + '在不知道某个东西属于哪一类、或需要告诉用户图鉴覆盖范围时使用。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async () => {
      const data = await loadCatalog('catalog')
      const summary = categorySummary(data)
      const total = summary.reduce((sum, item) => sum + (Number(item.count) || 0), 0)
      const lines = [
        `星布谷地图鉴：${summary.length} 个分类，约 ${total} 条（快照版本 ${data.version ?? '未知'}${data.generatedAt ? `，生成于 ${data.generatedAt}` : ''}）`,
        ...summary.map((item) => {
          const subcategories = item.subcategories
            .map((sub) => (typeof sub === 'string' ? sub : sub?.name))
            .filter(Boolean)
          return `- ${item.name}（${item.count}）${subcategories.length ? `：${subcategories.join('、')}` : ''}`
        }),
        '用 planet_codex_search 按关键词或分类查条目。',
        SOURCE_NOTE,
      ]
      log.info('tool.catalog', { categories: summary.length, total })
      return lines.join('\n')
    },
  }

  const refresh = refresher === null
    ? null
    : {
        name: 'planet_codex_refresh',
        description:
          '更新《星布谷地》图鉴的本地数据：优先从 BWIKI 与游戏数据刷新种植材料等图鉴资料，合并后写入本机覆盖快照。'
          + '只写本机用户数据，不修改仓库或插件包，不登录游戏账号。'
          + 'start 会立即返回并在后台刷新，可能耗时较久；之后用 status 轮询，不要重复调用 start。'
          + 'reset 删除本地覆盖快照并立即回退到随包基线。',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['start', 'status', 'reset'],
              description: 'start 开始刷新并立即返回；status 查询进度；reset 删除本地覆盖快照并回退基线。',
            },
          },
          required: ['action'],
          additionalProperties: false,
        },
        output: {
          schema: { type: 'string' },
          render: (_args, value) => [{ type: 'text', text: String(value) }],
        },
        execute: async (args) => {
          const action = String(args?.action ?? '')
          if (action !== 'start' && action !== 'status' && action !== 'reset') return REFRESH_USAGE
          try {
            if (action === 'start') {
              const started = await refresher.start()
              const task = started?.task ?? started
              log.info('tool.refresh', { action, started: started?.started !== false, running: task?.running })
              return [
                started?.started === false
                  ? '已有图鉴刷新在进行中，未重复启动。'
                  : '已开始图鉴刷新；刷新在后台进行，稍后用 status 查询进度。刷新完成后图鉴与查询工具会立即读取新数据。',
                renderRefreshTask(task),
              ].join('\n')
            }
            if (action === 'status') {
              const task = await refresher.status()
              log.info('tool.refresh', { action, running: task?.running, result: task?.result })
              const lines = [renderRefreshTask(task)]
              if (task?.running) lines.push('刷新仍在进行，可稍后再次用 status 查询；不要重复 start。')
              return lines.join('\n')
            }
            const reset = await refresher.reset()
            log.info('tool.refresh', { action, removed: reset?.removed })
            return [
              reset?.removed === true
                ? '已删除本地覆盖快照，图鉴立即回退到随包基线。'
                : '没有需要删除的本地覆盖快照，图鉴使用随包基线。',
              renderRefreshTask(reset?.task),
            ].join('\n')
          } catch (error) {
            const message = refreshFailure(error?.message ?? error)
            log.warn('tool.refresh.error', { action, message })
            return `刷新操作失败：${message}`
          }
        },
      }

  return refresh === null ? [search, entry, catalog] : [search, entry, catalog, refresh]
}

/**
 * Register the codex tools on the host context.
 * @param {{tools: {register: (tool: any) => () => void}}} ctx
 * @param {object} deps
 */
export function registerCodexTools(ctx, deps) {
  const tools = createCodexTools(deps)
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  hostLog.info('tools.registered', { count: tools.length, names: tools.map((tool) => tool.name).join(',') })
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
