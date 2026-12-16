/**
 * Network side of the BWIKI 图鉴 source.
 *
 * Membership comes from the rendered 筛选 pages; raw item parameters come from
 * the MediaWiki API in bounded title batches. Parsing itself stays in
 * `shared/codex-bwiki.js` so the manual snapshot and the runtime refresh share
 * one deterministic contract. This module only fetches bytes and reports
 * partial failures.
 */

import {
  BWIKI_SOURCE_LABEL,
  extractBwikiListRows,
  isBlockedBwikiPage,
  normalizeTitle,
} from '../shared/codex-bwiki.js'
import { INVENTORY_SOURCE_LABEL } from '../shared/codex-inventory.js'
import { log as hostLog } from './log.js'

export const BWIKI_LIST_URL = 'https://wiki.biligame.com/xbgd/%E7%A7%8D%E6%A4%8D%E6%9D%90%E6%96%99%E7%AD%9B%E9%80%89'
export const BWIKI_API_URL = 'https://wiki.biligame.com/xbgd/api.php'
export const BWIKI_INDEX_URL = 'https://wiki.biligame.com/xbgd/%E6%9D%A1%E7%9B%AE%E7%B4%A2%E5%BC%95'
export const BWIKI_USER_AGENT = 'dsh-petit-planet/0.1 (codex refresh)'
export const BWIKI_MISC_CATEGORY = 'Category:杂物'
export const BWIKI_MISC_URL = 'https://wiki.biligame.com/xbgd/Category:%E6%9D%82%E7%89%A9'

const bw = (pageTitle) => `https://wiki.biligame.com/xbgd/${encodeURIComponent(pageTitle)}`

/** Rendered member-filter pages used for the cross-category gap report. */
export const BWIKI_INVENTORY_PAGES = [
  { name: '植物', pageTitle: '植物筛选', url: bw('植物筛选') },
  { name: '生物', pageTitle: '生物筛选', url: bw('生物筛选') },
  { name: '菜肴', pageTitle: '食物筛选', url: bw('食物筛选') },
  { name: '家具', pageTitle: '家具筛选', url: bw('家具筛选') },
  { name: '服饰', pageTitle: '服饰筛选', url: bw('服饰筛选') },
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export class CodexBwikiSourceError extends Error {
  /**
   * @param {'blocked'|'upstream'|'network'|'timeout'|'malformed'|'empty-list'|'config'} kind
   * @param {string} message
   * @param {{ status?: number, cause?: unknown }} [details]
   */
  constructor(kind, message, details = {}) {
    super(message)
    this.name = 'CodexBwikiSourceError'
    this.kind = kind
    this.status = details.status
    if (details.cause !== undefined) this.cause = details.cause
  }
}

function chunk(list, size) {
  const chunks = []
  for (let index = 0; index < list.length; index += size) {
    chunks.push(list.slice(index, index + size))
  }
  return chunks
}

function revisionContent(revision) {
  if (!revision) return ''
  if (typeof revision.content === 'string') return revision.content
  if (typeof revision['*'] === 'string') return revision['*']
  const main = revision.slots?.main
  if (typeof main === 'string') return main
  if (typeof main?.content === 'string') return main.content
  if (typeof main?.['*'] === 'string') return main['*']
  return ''
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {() => number} [options.now]
 * @param {number} [options.timeoutMs]
 * @param {number} [options.retries]
 * @param {number} [options.retryDelayMs]
 * @param {number} [options.delayMs] spacing between API batch requests
 * @param {number} [options.batchSize]
 * @param {string} [options.listUrl]
 * @param {string} [options.apiUrl]
 * @param {string|null} [options.miscCategory] Category containing the 杂物 pages
 */
export function createCodexBwikiSource({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  timeoutMs = 15_000,
  retries = 1,
  retryDelayMs = 800,
  delayMs = 100,
  batchSize = 50,
  listUrl = BWIKI_LIST_URL,
  apiUrl = BWIKI_API_URL,
  inventoryPages = BWIKI_INVENTORY_PAGES,
  miscCategory = BWIKI_MISC_CATEGORY,
  log = hostLog,
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new CodexBwikiSourceError('config', 'createCodexBwikiSource 需要可用的 fetch')
  }

  async function requestText(url, attempt = 0) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let response
    let body
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'user-agent': BWIKI_USER_AGENT,
          accept: 'text/html,application/json;q=0.9,*/*;q=0.5',
          'accept-language': 'zh-CN,zh;q=0.9',
        },
        signal: controller.signal,
      })
      body = await response.text()
    } catch (error) {
      if (attempt < retries) {
        await sleep(retryDelayMs)
        return requestText(url, attempt + 1)
      }
      const timedOut = error?.name === 'AbortError'
      throw new CodexBwikiSourceError(
        timedOut ? 'timeout' : 'network',
        timedOut ? 'BWIKI 请求超时' : '无法连接 BWIKI',
        { cause: error },
      )
    } finally {
      clearTimeout(timer)
    }
    if (!response.ok || isBlockedBwikiPage(response.status, body)) {
      if (isBlockedBwikiPage(response.status, body)) {
        throw new CodexBwikiSourceError('blocked', 'BWIKI 拦截或要求人机验证', { status: response.status })
      }
      if (response.status >= 500 && attempt < retries) {
        await sleep(retryDelayMs)
        return requestText(url, attempt + 1)
      }
      throw new CodexBwikiSourceError('upstream', `BWIKI 返回 HTTP ${response.status}`, {
        status: response.status,
      })
    }
    return body
  }

  function parseRawPages(payload, batchTitles, rowsByTitle, fetchedAt, into) {
    const query = payload?.query
    if (!query || !Array.isArray(query.pages)) {
      throw new CodexBwikiSourceError('malformed', 'BWIKI API 返回格式不符合预期')
    }
    const normalized = new Map()
    for (const entry of Array.isArray(query.normalized) ? query.normalized : []) {
      if (entry?.from && entry?.to) normalized.set(normalizeTitle(entry.from), normalizeTitle(entry.to))
    }
    const redirects = new Map()
    for (const entry of Array.isArray(query.redirects) ? query.redirects : []) {
      if (entry?.from && entry?.to) redirects.set(normalizeTitle(entry.from), normalizeTitle(entry.to))
    }
    const pagesByTitle = new Map()
    for (const page of query.pages) {
      const title = normalizeTitle(page?.title)
      if (title) pagesByTitle.set(title, page)
    }
    for (const requested of batchTitles) {
      const normalizedTitle = normalized.get(normalizeTitle(requested)) ?? normalizeTitle(requested)
      const resolvedTitle = redirects.get(normalizedTitle) ?? normalizedTitle
      const page = pagesByTitle.get(resolvedTitle) ?? pagesByTitle.get(normalizeTitle(requested))
      const row = rowsByTitle.get(requested)
      const revision = Array.isArray(page?.revisions) ? page.revisions[0] : undefined
      const content = revisionContent(revision)
      if (!page || page.missing === true || page.invalid === true || content === '') {
        into.failedPages.push({
          title: requested,
          ok: false,
          reason: 'fetch-failed',
          icon: row?.icon ?? '',
          listRow: row,
        })
        continue
      }
      const raw = {
        pageid: page.pageid ?? null,
        revision: revision?.revid ?? page.lastrevid ?? null,
        timestamp: revision?.timestamp ?? null,
        content,
        icon: row?.icon ?? '',
      }
      into.items[requested] = raw
      into.pages.push({
        title: requested,
        ...raw,
        fetchedAt,
        listRow: row,
      })
    }
  }

  async function fetchCategoryMembers(categoryTitle) {
    const params = new URLSearchParams({
      action: 'query',
      list: 'categorymembers',
      cmtitle: categoryTitle,
      cmnamespace: '0',
      cmlimit: '500',
      format: 'json',
      formatversion: '2',
    })
    const text = await requestText(`${apiUrl}?${params.toString()}`)
    let payload
    try {
      payload = JSON.parse(text)
    } catch (error) {
      throw new CodexBwikiSourceError('malformed', 'BWIKI 分类成员返回的不是 JSON', { cause: error })
    }
    const members = payload?.query?.categorymembers
    if (!Array.isArray(members)) {
      throw new CodexBwikiSourceError('malformed', 'BWIKI 分类成员返回格式不符合预期')
    }
    return [...new Set(
      members
        .filter((member) => member?.ns === 0 && typeof member.title === 'string')
        .map((member) => normalizeTitle(member.title))
        .filter(Boolean),
    )]
  }

  async function fetch({ onList, onBatch, onInventory } = {}) {
    log.info('codex.bwiki.fetch.start', { listUrl })
    const listHtml = await requestText(listUrl)
    const primaryRows = extractBwikiListRows(listHtml)
    if (primaryRows.length === 0) {
      throw new CodexBwikiSourceError('empty-list', 'BWIKI 种植材料列表为空，已保留旧数据')
    }
    const inventoryGroups = [
      {
        name: '种植材料',
        pageTitle: '种植材料筛选',
        url: listUrl,
        titles: primaryRows.map((row) => row.title),
      },
    ]
    const memberRows = []
    for (const [index, page] of inventoryPages.entries()) {
      if (index > 0 && delayMs > 0) await sleep(delayMs)
      const html = await requestText(page.url)
      const pageRows = extractBwikiListRows(html)
      if (pageRows.length === 0) {
        throw new CodexBwikiSourceError('empty-list', `BWIKI ${page.name}筛选页成员为空，已保留旧数据`)
      }
      inventoryGroups.push({
        name: page.name,
        pageTitle: page.pageTitle,
        url: page.url,
        titles: pageRows.map((row) => row.title),
      })
      memberRows.push(...pageRows)
      onInventory?.({
        page: index + 2,
        total: inventoryPages.length + 1,
        name: page.name,
        titles: pageRows.length,
      })
    }

    if (miscCategory) {
      const miscTitles = await fetchCategoryMembers(miscCategory)
      if (miscTitles.length === 0) {
        throw new CodexBwikiSourceError('empty-list', 'BWIKI 杂物分类成员为空，已保留旧数据')
      }
      inventoryGroups.push({
        name: '杂物',
        pageTitle: miscCategory,
        url: BWIKI_MISC_URL,
        titles: miscTitles,
      })
      memberRows.push(...miscTitles.map((title) => ({ title, group: '杂物', icon: '' })))
      onInventory?.({
        page: inventoryPages.length + 2,
        total: inventoryPages.length + 2,
        name: '杂物',
        titles: miscTitles.length,
      })
    }

    const rows = []
    const seenTitles = new Set()
    for (const row of [...primaryRows, ...memberRows]) {
      const key = normalizeTitle(row.title)
      if (!key || seenTitles.has(key)) continue
      seenTitles.add(key)
      rows.push({ ...row, title: key })
    }
    const rowsByTitle = new Map(rows.map((row) => [normalizeTitle(row.title), row]))
    const titles = rows.map((row) => normalizeTitle(row.title))
    const items = {}
    const pages = []
    const failedPages = []
    const batches = chunk(titles, batchSize)
    const fetchedAt = new Date(now()).toISOString()
    log.info('codex.bwiki.list', { rows: rows.length, batches: batches.length })
    onList?.(rows.length)
    for (const [index, batch] of batches.entries()) {
      if (index > 0 && delayMs > 0) await sleep(delayMs)
      const params = new URLSearchParams({
        action: 'query',
        prop: 'revisions',
        rvslots: 'main',
        rvprop: 'content|timestamp|ids',
        format: 'json',
        formatversion: '2',
        redirects: '1',
        titles: batch.join('|'),
      })
      const text = await requestText(`${apiUrl}?${params.toString()}`)
      let payload
      try {
        payload = JSON.parse(text)
      } catch (error) {
        throw new CodexBwikiSourceError('malformed', 'BWIKI API 返回的不是 JSON', { cause: error })
      }
      parseRawPages(payload, batch, rowsByTitle, fetchedAt, { items, pages, failedPages })
      log.info('codex.bwiki.batch', { batch: index + 1, total: batches.length, pages: batch.length })
      onBatch?.({ batch: index + 1, total: batches.length, pages: batch.length, processed: Math.min((index + 1) * batchSize, titles.length) })
    }
    const snapshot = {
      schema: 1,
      source: BWIKI_SOURCE_LABEL,
      sourceUrl: listUrl,
      fetchedAt,
      listPage: { title: '种植材料筛选', url: listUrl },
      rows: rows.map((row) => ({ title: row.title, group: row.group, icon: row.icon })),
      items,
      failedPages,
    }
    const inventory = {
      schema: 1,
      source: INVENTORY_SOURCE_LABEL,
      sourceUrl: BWIKI_INDEX_URL,
      fetchedAt,
      groups: inventoryGroups,
    }
    log.info('codex.bwiki.inventory', {
      groups: inventory.groups.length,
      members: inventory.groups.reduce((sum, group) => sum + group.titles.length, 0),
    })
    log.info('codex.bwiki.fetch.done', {
      rows: rows.length,
      items: pages.length,
      failed: failedPages.length,
    })
    return { ...snapshot, pages, inventory }
  }

  return { fetch, sourceLabel: BWIKI_SOURCE_LABEL, listUrl, apiUrl, inventoryPages }
}
