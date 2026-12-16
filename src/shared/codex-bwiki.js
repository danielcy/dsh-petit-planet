/**
 * Pure helpers for the BWIKI 图鉴 source.
 *
 * The refresh fetcher is allowed to be flaky; everything after the raw bytes
 * arrive is deliberately deterministic so the committed snapshot and the
 * runtime overlay go through exactly the same parser.
 */

export const BWIKI_SOURCE_LABEL = 'BWIKI 星布谷地图鉴'

/** BWIKI field names that are stored under a local 图鉴 label. */
export const FACT_ALIASES = new Map([
  ['获得途径', '获取方式'],
  ['获取途径', '获取方式'],
  ['细分', '细分类型'],
])

const SKIP_FACT_LABELS = new Set(['编号', '名称', '名字', '类别', '描述', '图标', '图片', '购买价', '售价'])

const CATEGORY_MAP = new Map([
  ['种子', ['种植材料', '种子']],
  ['植株', ['种植材料', '植株']],
  ['肥料', ['种植材料', '肥料']],
  ['环境植物', ['植物', '环境植物']],
  ['作物', ['植物', '作物']],
  ['花', ['植物', '花']],
  ['作物果实', ['植物', '作物']],
  ['采摘材料', ['植物', '采摘材料']],
  ['水生生物', ['生物', '水生生物']],
  ['陆地生物', ['生物', '陆地生物']],
  ['陆生生物', ['生物', '陆地生物']],
  ['海岸生物', ['生物', '海岸生物']],
  ['鱼类', ['生物', '水生生物']],
  ['功能家具', ['家具', '功能家具']],
  ['户外布设', ['家具', '户外布设']],
  ['绿植', ['家具', '绿植']],
  ['起居', ['家具', '起居']],
  ['硬装', ['家具', '硬装']],
  ['装饰物', ['家具', '装饰物']],
  ['饰品', ['服饰', '饰品']],
  ['上装', ['服饰', '上装']],
  ['下装', ['服饰', '下装']],
  ['鞋子', ['服饰', '鞋子']],
  ['袜子', ['服饰', '袜子']],
  ['连体装', ['服饰', '连体装']],
  ['菜肴', ['菜肴', '菜肴']],
  ['烹饪', ['菜肴', '菜肴']],
  ['露卡果实', ['露卡果实', '露卡果实']],
  ['杂物', ['杂物', '材料']],
  ['采集材料', ['杂物', '材料']],
])

const TITLE_PREFIXES = ['发型', '眉毛', '瞳型']

const decodeEntities = (value) =>
  String(value ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')

export function normalizeTitle(value) {
  return decodeEntities(value)
    .replace(/\s+/g, ' ')
    .trim()
}

/** Split a BWIKI page title such as `发型：不羁短发` into its entity name. */
export function splitBwikiTitle(value) {
  const title = normalizeTitle(value)
  const match = title.match(/^(发型|眉毛|瞳型)[：:]\s*(.+)$/)
  if (!match) return { title, name: title, prefix: null }
  return { title, name: match[2].trim(), prefix: match[1] }
}

export function cleanWikiValue(value) {
  return decodeEntities(
    String(value ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1')
      .replace(/\{\{[^{}]*\}\}/g, '')
      .replace(/'''?/g, '')
      .replace(/\\([*_])/g, '$1'),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Parse a `{{模板\n|字段=值}}` payload, retaining field order and the original
 * empty fields. `values` has the last occurrence of a repeated key, matching
 * MediaWiki template behaviour.
 */
export function parseWikiTemplate(content) {
  const text = String(content ?? '').replace(/\r\n?/g, '\n').trim()
  if (!text.startsWith('{{')) return null
  const end = text.lastIndexOf('}}')
  if (end < 0) return null
  const lines = text.slice(2, end).split('\n')
  const head = lines.shift() ?? ''
  const [templateName, ...rest] = head.split('|')
  const template = templateName.trim()
  if (!template) return null
  /** @type {{ label: string, value: string }[]} */
  const params = []
  let pending = rest.length > 0 ? rest.join('|') : null
  const flush = () => {
    if (pending === null) return
    const at = pending.indexOf('=')
    const label = (at >= 0 ? pending.slice(0, at) : pending).trim()
    const value = at >= 0 ? pending.slice(at + 1) : ''
    if (label) params.push({ label, value })
    pending = null
  }
  for (const line of lines) {
    if (line.startsWith('|')) {
      flush()
      pending = line.slice(1)
    } else if (pending !== null) {
      pending += `\n${line}`
    }
  }
  flush()
  const values = {}
  for (const param of params) values[param.label] = param.value
  return { template, params, values }
}

/**
 * Parse `购买价` / `售价` into a structured price. Returns null for empty or
 * unparseable text; callers keep the raw value in the gap report.
 *
 * @returns {{ amount: number, currency: string } | null}
 */
export function parsePrice(value) {
  const raw = cleanWikiValue(value)
  if (!raw) return null
  let match = raw.match(/^(\d+(?:\.\d+)?)$/)
  if (match) return { amount: Number(match[1]), currency: '碎钱' }
  match = raw.match(/^(.+?)\s*[*×xX]\s*(\d+(?:\.\d+)?)$/)
  if (match) return { amount: Number(match[2]), currency: match[1].trim() }
  match = raw.match(/^(\d+(?:\.\d+)?)\s*(.+)$/)
  if (match) return { amount: Number(match[1]), currency: match[2].trim() }
  return null
}

/**
 * Map BWIKI template kinds to the local category/subcategory vocabulary.
 * The same `类别` value can mean different things in different templates (for
 * example `其他` only occurs under 家具), so the template name is part of the
 * mapping whenever it is available.
 *
 * @returns { [category: string, subcategory: string] | null }
 */
export function mapBwikiCategory(kind, { template = '', titlePrefix = '', subcategory = '' } = {}) {
  const key = String(kind ?? '').trim()
  const sub = String(subcategory ?? '').trim()
  if (key === '头发') return ['发型', sub === '长发' ? '长发' : '短发']
  if (key === '眼睛') return ['妆容', '眼睛']
  if (key === '眉毛') return ['妆容', '眉毛']
  if (key === '工具') return ['服饰', '工具皮肤']
  if (key === '采集物') return ['植物', '采摘材料']
  if (titlePrefix === '发型') return ['发型', sub === '长发' ? '长发' : '短发']
  if (titlePrefix === '眉毛') return ['妆容', '眉毛']
  if (titlePrefix === '瞳型') return ['妆容', '眼睛']
  if (template === '家具' && key) return ['家具', key]
  if (template === '食物') return key === '菜肴' || key === '烹饪' ? ['菜肴', '菜肴'] : null
  if (template === '杂物') return ['杂物', '材料']
  return CATEGORY_MAP.get(key) ?? null
}

/** @param {string} name */
export function aliasFactLabel(name) {
  return FACT_ALIASES.get(String(name ?? '').trim()) ?? String(name ?? '').trim()
}

function attr(tag, name) {
  const match = String(tag).match(new RegExp(`${name}="([^"]*)"`))
  return match ? decodeEntities(match[1]) : ''
}

/** Extract rows from a rendered BWIKI member-list page. */
export function extractBwikiListRows(html) {
  const rows = []
  const seen = new Set()
  for (const match of String(html ?? '').matchAll(/<tr\b[^>]*class="[^"]*\bdivsort\b[^"]*"[^>]*>[\s\S]*?<\/tr>/g)) {
    const block = match[0]
    const open = block.match(/^<tr\b[^>]*>/)?.[0] ?? ''
    const title = normalizeTitle(attr(open, 'data-name'))
    if (!title || seen.has(title)) continue
    seen.add(title)
    const src = block.match(/<img[^>]+src="([^"]+)"/i)?.[1] ?? ''
    const icon = src.startsWith('//') ? `https:${src}` : src
    rows.push({
      title,
      group: normalizeTitle(attr(open, 'data-param1')),
      icon,
      pageUrl: `https://wiki.biligame.com/xbgd/${encodeURIComponent(title)}`,
    })
  }
  return rows
}

function snippet(value, length = 160) {
  return String(value ?? '').slice(0, length)
}

/**
 * Convert one raw page snapshot to the stable record used by merge/build.
 * The record keeps the original parameter order so facts come out in source
 * order even after aliases are applied.
 */
export function bwikiPageToRecord(title, page, { listRow } = {}) {
  const parsed = parseWikiTemplate(page?.content)
  const icon = normalizeTitle(listRow?.icon ?? page?.icon ?? '')
  const titleInfo = splitBwikiTitle(title)
  const base = {
    title: titleInfo.title,
    name: titleInfo.name,
    titlePrefix: titleInfo.prefix,
    pageid: page?.pageid ?? null,
    revision: page?.revision ?? null,
    timestamp: page?.timestamp ?? null,
    fetchedAt: page?.fetchedAt ?? null,
    icon,
    listGroup: listRow?.group ?? page?.listGroup ?? '',
  }
  if (!parsed) {
    return { ...base, ok: false, reason: 'template-not-found', snippet: snippet(page?.content) }
  }
  const values = parsed.values
  const kind = String(values['类别'] ?? values['类型'] ?? '').trim()
  const mapped = mapBwikiCategory(kind, {
    template: parsed.template,
    titlePrefix: titleInfo.prefix,
    subcategory: values['细分'],
  })
  const rawFacts = []
  for (const param of parsed.params) {
    const cleaned = cleanWikiValue(param.value)
    if (!cleaned) continue
    const rawLabel = param.label
    const label = aliasFactLabel(rawLabel)
    if (!SKIP_FACT_LABELS.has(rawLabel) && !SKIP_FACT_LABELS.has(label)) {
      rawFacts.push({ label, rawLabel, value: cleaned })
    }
  }
  const purchaseRaw = cleanWikiValue(values['购买价'])
  const sellRaw = cleanWikiValue(values['售价'])
  const purchasePrice = parsePrice(purchaseRaw)
  const sellPrice = parsePrice(sellRaw)
  return {
    ...base,
    ok: true,
    template: parsed.template,
    category: mapped?.[0] ?? null,
    subcategory: mapped?.[1] ?? null,
    categoryKind: kind,
    description: cleanWikiValue(values['描述']),
    facts: rawFacts.map(({ label, value }) => ({ label, value })),
    rawParams: parsed.params
      .map(({ label, value }) => ({ label, value: cleanWikiValue(value) }))
      .filter((param) => param.value !== ''),
    rawValues: {
      购买价: purchaseRaw,
      售价: sellRaw,
      编号: cleanWikiValue(values['编号']),
      类别: kind,
    },
    purchasePrice,
    sellPrice,
  }
}

/**
 * Convert the committed snapshot shape into pages consumed by merge/build.
 * The snapshot's `items` is a title-keyed object; `rows` supplies list order
 * and icons. Unknown/missing pages stay in the list and are reported by merge.
 */
export function normalizeBwikiSnapshot(snapshot) {
  const items = snapshot?.items && typeof snapshot.items === 'object' ? snapshot.items : {}
  const rows = Array.isArray(snapshot?.rows) ? snapshot.rows : []
  const failedPages = Array.isArray(snapshot?.failedPages) ? snapshot.failedPages : []
  const byTitle = new Map()
  const rawByTitle = new Map()
  for (const [key, value] of Object.entries(items)) {
    const title = normalizeTitle(key)
    if (title) rawByTitle.set(title, value)
  }
  for (const row of rows) {
    const title = normalizeTitle(row?.title)
    if (title) byTitle.set(title, row)
  }
  const titles = []
  const seen = new Set()
  for (const title of [...rows.map((row) => normalizeTitle(row?.title)), ...Object.keys(items).map(normalizeTitle)]) {
    if (!title || seen.has(title)) continue
    seen.add(title)
    titles.push(title)
  }
  const pages = []
  const listRows = []
  for (const title of titles) {
    const rawPage = rawByTitle.get(title)
    const row = byTitle.get(title)
    if (row) listRows.push({ ...row, title })
    if (!rawPage) continue
    pages.push({
      title,
      ...rawPage,
      icon: normalizeTitle(rawPage.icon ?? row?.icon ?? ''),
      fetchedAt: rawPage.fetchedAt ?? snapshot?.fetchedAt ?? null,
      listRow: row,
    })
  }
  return {
    pages,
    failedPages: failedPages.map((page) => ({
      ...page,
      title: normalizeTitle(page?.title),
      ok: false,
      reason: page?.reason ?? 'fetch-failed',
      listRow: page?.listRow ?? byTitle.get(normalizeTitle(page?.title)),
    })),
    listRows,
    fetchedAt: snapshot?.fetchedAt ?? null,
    source: snapshot?.source ?? '',
  }
}

export function isBlockedBwikiPage(status, body) {
  const text = String(body ?? '')
  if (status === 403 || status === 429 || status === 567) return true
  return /EdgeOne|请求已被拦截|验证码|访问验证|安全验证|操作过于频繁/i.test(text)
}
