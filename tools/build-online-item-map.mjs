#!/usr/bin/env node
/**
 * Build the 图鉴 → 星布终端 (xbgdtool) item id map.
 *
 * Inputs
 *   data/catalog.json                        图鉴条目，catalogId 形如 xinggu:1166
 *   tools/sources/xbgdtool/online-items.json 固定版本公开快照
 *                                              { snapshotAt, source, items: [{ id, title }] }
 *
 * Outputs
 *   data/online-item-map.json         运行期只读映射
 *   data/online-item-map.report.json  未匹配/歧义清单与已知样例核对（不进运行期）
 *
 * Matching is intentionally strict: only normalized titles (NFKC, remove all
 * whitespace, lowercase). A normalized title pointing at one online id maps
 * every catalog entry with that title; two or more different online ids make
 * it ambiguous (left unmapped); no candidate is unmatched. No fuzzy matching
 * and no numeric guessing.
 *
 * The CLI defaults to the repository paths above. Tests may override them with
 * ONLINE_MAP_CATALOG_PATH / ONLINE_MAP_SNAPSHOT_PATH / ONLINE_MAP_OUT_PATH /
 * ONLINE_MAP_REPORT_PATH.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const p = (relative) => fileURLToPath(new URL(relative, ROOT))
const SELF = fileURLToPath(import.meta.url)

export const DEFAULT_PATHS = {
  catalog: p('data/catalog.json'),
  snapshot: p('tools/sources/xbgdtool/online-items.json'),
  out: p('data/online-item-map.json'),
  report: p('data/online-item-map.report.json'),
}

/** 已知样例核对：图鉴数字后缀 → 星布终端物品数字编号。 */
export const KNOWN_SAMPLES = [
  { title: '板栗木陶瓷马桶', catalogId: 'xinggu:1166', numericId: 1166, onlineItemId: 4564 },
  { title: '印花小圆凳', catalogId: 'xinggu:1520', numericId: 1520, onlineItemId: 3776 },
  { title: '粉月季', catalogId: 'xinggu:50201', numericId: 50201, onlineItemId: 5882 },
]

export class BuildError extends Error {
  /**
   * @param {string} step
   * @param {string} message
   */
  constructor(step, message) {
    super(message)
    this.name = 'BuildError'
    this.step = step
  }
}

/**
 * NFKC, strip every whitespace run, lowercase.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeTitle(value) {
  if (typeof value !== 'string') return ''
  return value.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function numericSuffix(catalogId) {
  const match = /:(\d+)$/.exec(catalogId)
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY
}

function assertCatalog(catalog) {
  if (!isPlainObject(catalog)) throw new BuildError('validate-catalog', '图鉴快照必须是对象')
  if (!Array.isArray(catalog.items)) throw new BuildError('validate-catalog', '图鉴快照缺少 items 数组')
  for (let index = 0; index < catalog.items.length; index += 1) {
    const item = catalog.items[index]
    if (!isPlainObject(item)) throw new BuildError('validate-catalog', `图鉴 items[${index}] 必须是对象`)
    if (typeof item.id !== 'string' || item.id.trim() === '') {
      throw new BuildError('validate-catalog', `图鉴 items[${index}].id 必须是非空字符串`)
    }
    if (typeof item.name !== 'string') {
      throw new BuildError('validate-catalog', `图鉴 items[${index}].name 必须是字符串`)
    }
  }
}

function assertSnapshot(snapshot) {
  if (!isPlainObject(snapshot)) throw new BuildError('validate-snapshot', '物品快照必须是对象')
  if (typeof snapshot.snapshotAt !== 'string' || snapshot.snapshotAt.trim() === '') {
    throw new BuildError('validate-snapshot', '物品快照缺少 snapshotAt')
  }
  if (typeof snapshot.source !== 'string' || snapshot.source.trim() === '') {
    throw new BuildError('validate-snapshot', '物品快照缺少 source')
  }
  if (!Array.isArray(snapshot.items)) throw new BuildError('validate-snapshot', '物品快照缺少 items 数组')
  for (let index = 0; index < snapshot.items.length; index += 1) {
    const item = snapshot.items[index]
    if (!isPlainObject(item)) throw new BuildError('validate-snapshot', `物品快照 items[${index}] 必须是对象`)
    if (typeof item.id !== 'number' || !Number.isFinite(item.id)) {
      throw new BuildError('validate-snapshot', `物品快照 items[${index}].id 必须是数字`)
    }
    if (typeof item.title !== 'string') {
      throw new BuildError('validate-snapshot', `物品快照 items[${index}].title 必须是字符串`)
    }
  }
}

function toIso(now) {
  const date = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(date.getTime())) throw new BuildError('build', 'now 不是合法时间')
  return date.toISOString()
}

/**
 * Compute the runtime artifact and the build report without doing IO.
 *
 * @param {{ catalog: any, snapshot: any, now?: Date | string | number }} input
 * @returns {{ artifact: any, report: any }}
 */
export function buildOnlineItemMap({ catalog, snapshot, now = new Date() } = {}) {
  assertCatalog(catalog)
  assertSnapshot(snapshot)
  const generatedAt = toIso(now)

  // normalized title -> set of distinct online ids (duplicate pages collapse)
  /** @type {Map<string, Set<number>>} */
  const titleToIds = new Map()
  for (const item of snapshot.items) {
    const key = normalizeTitle(item.title)
    if (key === '') continue
    if (!titleToIds.has(key)) titleToIds.set(key, new Set())
    titleToIds.get(key).add(item.id)
  }

  /** @type {Record<string, number>} */
  const items = {}
  const unmatched = []
  const ambiguous = []
  let matched = 0

  for (const entry of catalog.items) {
    const key = normalizeTitle(entry.name)
    const candidates = key === '' ? undefined : titleToIds.get(key)
    if (!candidates || candidates.size === 0) {
      unmatched.push({ title: entry.name, catalogId: entry.id })
      continue
    }
    if (candidates.size > 1) {
      ambiguous.push({
        title: entry.name,
        catalogId: entry.id,
        candidates: [...candidates].sort((a, b) => a - b),
      })
      continue
    }
    items[entry.id] = [...candidates][0]
    matched += 1
  }

  // One stable representative per online id: the smallest numeric catalog suffix.
  /** @type {Map<number, string>} */
  const representative = new Map()
  for (const [catalogId, onlineId] of Object.entries(items)) {
    const current = representative.get(onlineId)
    if (current === undefined) {
      representative.set(onlineId, catalogId)
      continue
    }
    const nextSuffix = numericSuffix(catalogId)
    const currentSuffix = numericSuffix(current)
    if (nextSuffix < currentSuffix || (nextSuffix === currentSuffix && catalogId < current)) {
      representative.set(onlineId, catalogId)
    }
  }
  /** @type {Record<string, string>} */
  const reverse = {}
  for (const [onlineId, catalogId] of [...representative.entries()].sort((a, b) => a[0] - b[0])) {
    reverse[String(onlineId)] = catalogId
  }

  /** @type {Record<string, string>} */
  const names = {}
  for (const item of snapshot.items) {
    const id = String(item.id)
    if (names[id] === undefined && item.title.trim() !== '') names[id] = item.title
  }

  const counts = { matched, unmatched: unmatched.length, ambiguous: ambiguous.length }

  const byCatalogId = new Map(catalog.items.map((entry) => [entry.id, entry]))
  const samples = KNOWN_SAMPLES.map((sample) => {
    const entry = byCatalogId.get(sample.catalogId)
    const onlineItemId = items[sample.catalogId] ?? null
    const title = entry?.name ?? sample.title
    const ok =
      onlineItemId === sample.onlineItemId &&
      entry !== undefined &&
      normalizeTitle(entry.name) === normalizeTitle(sample.title)
    return {
      title,
      catalogId: sample.catalogId,
      numericId: sample.numericId,
      onlineItemId,
      ok,
    }
  })
  const failedSamples = samples.filter((sample) => !sample.ok)
  if (failedSamples.length > 0) {
    const detail = failedSamples
      .map(
        (sample) =>
          `${sample.title}(${sample.catalogId}) 期望 ${KNOWN_SAMPLES.find((s) => s.catalogId === sample.catalogId)?.onlineItemId} 实际 ${sample.onlineItemId}`,
      )
      .join('; ')
    throw new BuildError('samples', `已知样例核对失败: ${detail}`)
  }

  const artifact = {
    version: 1,
    generatedAt,
    snapshotAt: snapshot.snapshotAt,
    source: snapshot.source,
    counts,
    items,
    reverse,
    names,
  }

  const report = {
    version: 1,
    generatedAt,
    snapshotAt: snapshot.snapshotAt,
    source: snapshot.source,
    counts,
    samples,
    unmatched,
    ambiguous,
  }

  return { artifact, report }
}

function log(event, fields = {}) {
  const tail = Object.entries(fields)
    .map(([key, value]) => `${key}=${String(value ?? '').replace(/\s+/g, ' ')}`)
    .join(' ')
  console.log(`[build-online-item-map] ${event}${tail ? ` ${tail}` : ''}`)
}

function logFail(step, message) {
  console.error(
    `[build-online-item-map] map.build.fail step=${String(step ?? 'unexpected').replace(/\s+/g, ' ')} message=${String(message ?? '').replace(/\s+/g, ' ')}`,
  )
}

async function readJson(path, label) {
  let text
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    throw new BuildError('read', `${label} 文件读取失败 (${path}): ${error?.message ?? error}`)
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new BuildError('parse', `${label} JSON 解析失败 (${path}): ${error?.message ?? error}`)
  }
}

async function main() {
  try {
    const paths = {
      catalog: process.env.ONLINE_MAP_CATALOG_PATH || DEFAULT_PATHS.catalog,
      snapshot: process.env.ONLINE_MAP_SNAPSHOT_PATH || DEFAULT_PATHS.snapshot,
      out: process.env.ONLINE_MAP_OUT_PATH || DEFAULT_PATHS.out,
      report: process.env.ONLINE_MAP_REPORT_PATH || DEFAULT_PATHS.report,
    }
    const catalog = await readJson(paths.catalog, '图鉴快照')
    const snapshot = await readJson(paths.snapshot, '物品快照')
    log('map.build.start', {
      catalogEntries: Array.isArray(catalog?.items) ? catalog.items.length : 0,
      snapshotItems: Array.isArray(snapshot?.items) ? snapshot.items.length : 0,
    })

    const { artifact, report } = buildOnlineItemMap({ catalog, snapshot, now: new Date() })

    try {
      await mkdir(dirname(paths.out), { recursive: true })
      await mkdir(dirname(paths.report), { recursive: true })
      await writeFile(paths.out, `${JSON.stringify(artifact)}\n`, 'utf8')
      await writeFile(paths.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
    } catch (error) {
      throw new BuildError('write', `写入产物失败: ${error?.message ?? error}`)
    }

    const samplesOk = report.samples.filter((sample) => sample.ok).length
    log('map.build.done', {
      ...artifact.counts,
      samplesOk,
    })
    return { artifact, report }
  } catch (error) {
    logFail(error?.step ?? 'unexpected', error?.message ?? '未知错误')
    process.exitCode = 1
    return null
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ''
if (invokedPath && invokedPath === resolve(SELF)) {
  await main()
}
