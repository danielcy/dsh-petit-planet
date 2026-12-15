// Agent tool for online star codes.
//
// Read-only helper over the injected gateway / lookup. It never talks to an
// upstream site directly and does not read login or binding state. All output
// is human-readable Chinese text; failures in one section do not hide the
// other sections.

import { log as hostLog } from './log.js'

const FOOTER = '数据来自星布终端（xbgdtool.com），玩家社区整理，非官方；星空码可能已被主人关闭。'

const USAGE =
  "用法：planet_online_codes({ name: '物品名称', category: '分类（可选）', limit: 20 })。name 不能为空，limit 为 1-50 的整数。"

const DESCRIPTION =
  '查询图鉴物品在星布终端联机数据中的星空码：格连商店、寄售，以及作物在星海菜市的行情。数据来自星布终端（xbgdtool.com），玩家社区整理，非官方；星空码可能已被主人关闭。'

const PARAMETERS = {
  type: 'object',
  properties: {
    name: { type: 'string', description: '图鉴物品名称（必填）' },
    category: { type: 'string', description: '可选图鉴分类，用于同名收窄' },
    limit: {
      type: 'integer',
      minimum: 1,
      maximum: 50,
      default: 20,
      description: '每个板块最多显示的条数',
    },
  },
  required: ['name'],
  additionalProperties: false,
}

function normalizeArgs(args) {
  if (!args || typeof args !== 'object') return null
  if (typeof args.name !== 'string') return null
  const name = args.name.trim()
  if (!name) return null

  let category
  if (args.category !== undefined && args.category !== null) {
    if (typeof args.category !== 'string') return null
    category = args.category.trim() || undefined
  }

  let limit = 20
  if (args.limit !== undefined) {
    if (
      typeof args.limit !== 'number' ||
      !Number.isInteger(args.limit) ||
      args.limit < 1 ||
      args.limit > 50
    ) {
      return null
    }
    limit = args.limit
  }

  return { name, category, limit }
}

function failureInfo(error) {
  const kind = typeof error?.kind === 'string' && error.kind ? error.kind : 'server'
  const message =
    typeof error?.message === 'string' && error.message ? error.message : '未知错误'
  return { kind, message }
}

function display(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback
  return String(value)
}

function hasPrice(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function count(value) {
  return Array.isArray(value) ? value.length : 0
}

function metaLine(meta) {
  const fetchedAt =
    typeof meta?.fetchedAt === 'string' && meta.fetchedAt ? meta.fetchedAt : '未知时间'
  return `数据获取时间：${fetchedAt}${meta?.stale === true ? '（已过期）' : ''}`
}

function totalLine(total, limit, unit = '条') {
  return total > limit
    ? `共 ${total} ${unit}，仅显示前 ${limit} ${unit}`
    : `共 ${total} ${unit}`
}

function failureLine(section) {
  return `查询失败：${section.kind} - ${section.message}`
}

function isTargetEntry(entry, item) {
  const sameId = entry?.onlineItemId != null && entry.onlineItemId === item.onlineItemId
  const sameCatalog = entry?.catalogId != null && entry.catalogId === item.catalogId
  return sameId || sameCatalog
}

function renderShops(section, limit) {
  const lines = ['【格连商店】']
  if (!section.ok) {
    lines.push(failureLine(section))
    return lines
  }
  lines.push(metaLine(section.meta))
  const stores = Array.isArray(section.data?.stores) ? section.data.stores : []
  if (stores.length === 0) {
    lines.push('未找到格连商店记录。')
    lines.push(totalLine(0, limit))
    return lines
  }
  for (const store of stores.slice(0, limit)) {
    lines.push(
      `- 星空码：${display(store?.code, '未提供')} · 更新时间：${display(store?.updatedAt, '未提供')} · 来源：${display(store?.source, '未标注')}`,
    )
    const shelves = Array.isArray(store?.shelves) ? store.shelves : []
    if (shelves.length === 0) {
      lines.push('  货架物品：无')
    } else {
      const names = shelves.map((shelf) => {
        if (typeof shelf?.title === 'string' && shelf.title) return shelf.title
        return `#${display(shelf?.onlineItemId, '未知')}`
      })
      lines.push(`  货架物品：${names.join('、')}`)
    }
  }
  lines.push(totalLine(stores.length, limit))
  return lines
}

function renderConsign(section, limit, targetItem) {
  const lines = ['【寄售】']
  if (!section.ok) {
    lines.push(failureLine(section))
    return lines
  }
  lines.push(metaLine(section.meta))
  const listings = Array.isArray(section.data?.listings) ? section.data.listings : []
  if (listings.length === 0) {
    lines.push('未找到寄售记录。')
    lines.push(totalLine(0, limit))
    return lines
  }
  for (const listing of listings.slice(0, limit)) {
    const parts = [`星空码：${display(listing?.code, '未提供')}`]
    if (hasPrice(listing?.price)) parts.push(`价格：${listing.price}`)
    parts.push(`更新时间：${display(listing?.updatedAt, '未提供')}`)
    parts.push(`来源：${display(listing?.source, '未标注')}`)
    lines.push(`- ${parts.join(' · ')}`)

    const entries = Array.isArray(listing?.entries) ? listing.entries : []
    const siblings = entries.filter((entry) => !isTargetEntry(entry, targetItem))
    if (siblings.length > 0) {
      const descriptions = siblings.map((entry) => {
        const bits = [display(entry?.title, `#${display(entry?.onlineItemId, '未知')}`)]
        if (hasPrice(entry?.price)) bits.push(`价格：${entry.price}`)
        if (Array.isArray(entry?.flags) && entry.flags.length > 0) {
          bits.push(entry.flags.join('、'))
        }
        return bits.join(' ')
      })
      lines.push(`  同店其它寄售：${descriptions.join('；')}`)
    }
  }
  lines.push(totalLine(listings.length, limit))
  return lines
}

function renderMarket(section, limit) {
  const lines = ['【星海菜市】']
  if (!section.ok) {
    lines.push(failureLine(section))
    return lines
  }
  lines.push(metaLine(section.meta))
  const tops = Array.isArray(section.data?.tops) ? section.data.tops : []
  if (tops.length > 0) {
    lines.push(`置顶星空码：${tops.slice(0, limit).join('、')}`)
    if (tops.length > limit) {
      lines.push(`置顶共 ${tops.length} 个，仅显示前 ${limit} 个`)
    }
  }
  const quotes = Array.isArray(section.data?.quotes) ? section.data.quotes : []
  if (quotes.length === 0) {
    lines.push('未找到报价记录。')
    lines.push(totalLine(0, limit))
    return lines
  }
  for (const quote of quotes.slice(0, limit)) {
    const parts = [`星空码：${display(quote?.code, '未提供')}`]
    if (hasPrice(quote?.price)) parts.push(`价格：${quote.price}`)
    parts.push(`更新时间：${display(quote?.updatedAt, '未提供')}`)
    parts.push(`来源：${display(quote?.source, '未标注')}`)
    lines.push(`- ${parts.join(' · ')}`)
  }
  lines.push(totalLine(quotes.length, limit))
  return lines
}

function sectionTruncated(name, section, limit) {
  if (!section.ok) return false
  if (name === 'shops') return count(section.data?.stores) > limit
  if (name === 'consign') return count(section.data?.listings) > limit
  if (name === 'market') {
    return count(section.data?.quotes) > limit || count(section.data?.tops) > limit
  }
  return false
}

async function runSections({ gateway, log, item, category, limit }) {
  const plan = [
    { name: 'shops', run: () => gateway.shops(item.catalogId) },
    { name: 'consign', run: () => gateway.consign(item.catalogId) },
  ]
  if (item.isCrop) {
    plan.push({ name: 'market', run: () => gateway.market(item.title) })
  }

  const settled = await Promise.allSettled(plan.map((entry) => (async () => entry.run())()))

  const sections = {}
  plan.forEach((entry, index) => {
    const outcome = settled[index]
    if (outcome.status === 'fulfilled') {
      sections[entry.name] = {
        ok: true,
        data: outcome.value?.data,
        meta: outcome.value?.meta,
      }
    } else {
      const info = failureInfo(outcome.reason)
      sections[entry.name] = { ok: false, kind: info.kind, message: info.message }
      log.warn('online.tool.section.fail', { section: entry.name, kind: info.kind })
    }
  })

  const sectionsStatus = Object.fromEntries(
    plan.map((entry) => [entry.name, sections[entry.name].ok ? 'ok' : 'failed']),
  )
  const allFailed = plan.every((entry) => !sections[entry.name].ok)
  const stale = plan.some(
    (entry) => sections[entry.name].ok && sections[entry.name].meta?.stale === true,
  )
  const truncated = plan.some((entry) =>
    sectionTruncated(entry.name, sections[entry.name], limit),
  )

  log.info('online.tool.query', {
    status: allFailed ? 'failed' : 'ok',
    catalogId: item.catalogId,
    category: category ?? null,
    limit,
    sections: sectionsStatus,
    stale,
    truncated,
  })

  const lines = [
    `物品：${display(item.title, '未命名物品')}`,
    `图鉴 id：${display(item.catalogId, '未知')} · 联机编号：${display(item.onlineItemId, '未知')}`,
    '',
    ...renderShops(sections.shops, limit),
    '',
    ...renderConsign(sections.consign, limit, item),
  ]
  if (sections.market) {
    lines.push('', ...renderMarket(sections.market, limit))
  }
  lines.push('', FOOTER)
  return lines.join('\n')
}

function renderNotMapped(item, name, category, limit, log) {
  const fields = {
    status: 'not-mapped',
    category: category ?? null,
    limit,
    sections: {},
    stale: false,
    truncated: false,
  }
  if (item?.catalogId) fields.catalogId = item.catalogId
  log.info('online.tool.query', fields)

  const title = display(item?.title, name)
  const catalogId = display(item?.catalogId, '未知')
  return `物品「${title}」（图鉴 id：${catalogId}）暂无联机编号或联机数据，无法查询星空码。\n\n${FOOTER}`
}

async function queryOnline({ gateway, lookup, log, args }) {
  const normalized = normalizeArgs(args)
  if (!normalized) return USAGE
  const { name, category, limit } = normalized

  let resolved
  try {
    resolved = await lookup.resolve(name, category)
  } catch (error) {
    const info = failureInfo(error)
    log.info('online.tool.query', {
      status: 'failed',
      category: category ?? null,
      limit,
      sections: {},
      stale: false,
      truncated: false,
    })
    return `查询失败：${info.kind} - ${info.message}\n\n${FOOTER}`
  }

  const status = resolved?.status
  if (status === 'ambiguous') {
    log.info('online.tool.query', {
      status: 'ambiguous',
      category: category ?? null,
      limit,
      sections: {},
      stale: false,
      truncated: false,
    })
    const lines = ['找到多个同名图鉴物品，请用 category 参数按分类收窄后再查询，候选项如下：']
    const candidates = Array.isArray(resolved.candidates) ? resolved.candidates : []
    for (const candidate of candidates) {
      const categoryText =
        [candidate?.category, candidate?.subcategory].filter(Boolean).join(' / ') || '未分类'
      const onlineText =
        candidate?.available === true && candidate?.onlineItemId != null
          ? `联机编号：${candidate.onlineItemId}`
          : '暂无联机编号'
      lines.push(
        `- ${display(candidate?.title, '未命名物品')}（${categoryText}），图鉴 id：${display(candidate?.catalogId, '未知')}，${onlineText}`,
      )
    }
    lines.push('', FOOTER)
    return lines.join('\n')
  }

  if (status === 'not-found') {
    log.info('online.tool.query', {
      status: 'not-found',
      category: category ?? null,
      limit,
      sections: {},
      stale: false,
      truncated: false,
    })
    return `图鉴中没有找到名为「${name}」的物品，请确认名称后重试。\n\n${FOOTER}`
  }

  if (status === 'not-mapped') {
    return renderNotMapped(resolved.item, name, category, limit, log)
  }

  if (status === 'unique') {
    const item = resolved.item
    if (!item || item.available !== true || item.onlineItemId == null) {
      return renderNotMapped(item, name, category, limit, log)
    }
    return runSections({ gateway, log, item, category, limit })
  }

  log.info('online.tool.query', {
    status: 'failed',
    category: category ?? null,
    limit,
    sections: {},
    stale: false,
    truncated: false,
  })
  return `查询失败：server - 图鉴解析结果无效\n\n${FOOTER}`
}

/**
 * @param {{ gateway: object, lookup: object, log?: object }} deps
 */
export function createOnlineTools({ gateway, lookup, log = hostLog } = {}) {
  const tool = {
    name: 'planet_online_codes',
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async (args) => queryOnline({ gateway, lookup, log, args }),
  }
  return [tool]
}

/**
 * Register the online tool on a host context and return a disposer.
 * @param {{ tools: { register(tool: object): (() => void) | void } }} ctx
 * @param {{ gateway: object, lookup: object, log?: object }} deps
 */
export function registerOnlineTools(ctx, { gateway, lookup, log = hostLog } = {}) {
  const tools = createOnlineTools({ gateway, lookup, log })
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  log.info('online.tools.registered', {
    count: tools.length,
    names: tools.map((tool) => tool.name),
  })
  return () => {
    for (const dispose of disposers.reverse()) {
      if (typeof dispose === 'function') dispose()
    }
  }
}
