/**
 * Refreshes the local 图鉴 overlay from live BWIKI + game data.
 *
 * The engine owns task identity and stages; sources only fetch bytes, and the
 * shared merge module owns data interpretation. A failed or partial run never
 * writes a half-built overlay: item-page failures and a game-data outage keep
 * the last known records for the affected titles while still applying the
 * other successful updates.
 */

import { mkdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import { normalizeTitle } from '../shared/codex-bwiki.js'
import { createCodexGameSource } from '../shared/codex-game-source.js'
import { buildInventoryGaps } from '../shared/codex-inventory.js'
import { mergeCodexItems } from '../shared/codex-merge.js'
import { validateCodexOverlay } from './codex-data-store.js'
import { log as hostLog } from './log.js'

export class CodexRefreshError extends Error {
  /**
   * @param {'config'|'refresh-running'|'reset-failed'} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message)
    this.name = 'CodexRefreshError'
    this.code = code
  }
}

const STAGE_LABELS = {
  idle: '尚未刷新',
  list: '抓取分类清单',
  items: '抓取条目页',
  game: '抓取游戏数据',
  merge: '合并图鉴',
  write: '写入覆盖快照',
  done: '已完成',
  failed: '失败',
}

/** @param {unknown} value */
function errorMessage(value) {
  if (value && typeof value === 'object' && typeof value.message === 'string') return value.message
  return String(value)
}

function idleTask() {
  return {
    running: false,
    stage: 'idle',
    processed: 0,
    total: 0,
    failed: 0,
    startedAt: null,
    finishedAt: null,
    result: null,
    message: '尚未刷新',
    warnings: [],
  }
}

function cloneTask(task) {
  return {
    ...task,
    warnings: [...(task.warnings ?? [])],
    stageLabel: STAGE_LABELS[task.stage] ?? task.stage,
  }
}

/**
 * Build a throwaway game source used when fetching game data failed. It still
 * allows local-name matches to update existing entries, but cannot create new
 * entries because no id can be resolved.
 */
function emptyGameSource() {
  return {
    sourceLabel: '游戏数据（本次不可用）',
    meta: null,
    resolve() {
      return { status: 'not-found', ids: [], candidates: [] }
    },
    fallbackFacts() {
      return []
    },
    nameCount: 0,
  }
}

async function readOverlayFile(filePath, baseCatalog) {
  if (!filePath) return null
  try {
    const text = await readFile(filePath, 'utf8')
    const parsed = JSON.parse(text)
    const check = validateCodexOverlay(parsed, { catalog: baseCatalog })
    return check.ok ? parsed : null
  } catch {
    return null
  }
}

/**
 * @param {object} options
 * @param {{ load: () => Promise<{catalog: any, etag: string}> }} options.baseStore
 * @param {{ load?: () => Promise<any>, invalidate?: () => void, overlayPath?: string }} [options.dataStore]
 * @param {string} [options.overlayFile]
 * @param {{ fetch: Function }} options.bwikiSource
 * @param {{ fetch: Function }} options.gameDataLoader
 * @param {() => number} [options.now]
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 */
export function createCodexRefreshEngine({
  baseStore,
  dataStore = null,
  overlayFile = dataStore?.overlayPath,
  bwikiSource,
  gameDataLoader,
  now = () => Date.now(),
  log = hostLog,
} = {}) {
  if (!baseStore || typeof baseStore.load !== 'function') {
    throw new CodexRefreshError('config', 'createCodexRefreshEngine 需要 baseStore')
  }
  if (!bwikiSource || typeof bwikiSource.fetch !== 'function') {
    throw new CodexRefreshError('config', 'createCodexRefreshEngine 需要 bwikiSource.fetch')
  }
  if (typeof overlayFile !== 'string' || overlayFile === '') {
    throw new CodexRefreshError('config', 'createCodexRefreshEngine 需要 overlayFile')
  }

  let running = false
  let task = idleTask()
  let activeRun = null
  let lastSuccessAt = null

  function isoNow() {
    return new Date(now()).toISOString()
  }

  async function overlaySummary() {
    if (!dataStore || typeof dataStore.load !== 'function') return null
    try {
      const { catalog } = await dataStore.load()
      const overlay = catalog?.overlay
      if (!overlay) return { enabled: false, state: 'none', lastSuccessAt: null }
      return {
        enabled: overlay.applied === true,
        state: overlay.state ?? (overlay.applied ? 'applied' : 'invalid'),
        generatedAt: overlay.generatedAt ?? null,
        snapshotFetchedAt: overlay.snapshotFetchedAt ?? null,
        lastSuccessAt: overlay.lastSuccessAt ?? overlay.generatedAt ?? null,
        refreshResult: overlay.refreshResult ?? null,
        source: overlay.source ?? null,
        reason: overlay.reason ?? null,
        message: overlay.warning ?? null,
        warnings: Array.isArray(overlay.warnings) ? [...overlay.warnings] : [],
        added: overlay.added,
        updated: overlay.updated,
        skipped: overlay.skipped,
      }
    } catch (error) {
      return { enabled: false, state: 'unavailable', lastSuccessAt: null, message: errorMessage(error) }
    }
  }

  async function buildStatus() {
    const overlay = await overlaySummary()
    const cloned = cloneTask(task)
    return {
      ...cloned,
      lastSuccessAt: overlay?.lastSuccessAt ?? lastSuccessAt,
      overlay,
    }
  }

  function finishFailure(message) {
    running = false
    task = {
      ...task,
      running: false,
      stage: 'failed',
      failed: Math.max(1, task.failed),
      finishedAt: isoNow(),
      result: 'failed',
      message,
      stageLabel: STAGE_LABELS.failed,
    }
    log.error('codex.refresh.failed', { message })
  }

  async function runRefresh() {
    const startedAt = task.startedAt
    try {
      const base = await baseStore.load()
      const baseCatalog = base.catalog
      const previous = await readOverlayFile(overlayFile, baseCatalog)

      task.stage = 'list'
      task.stageLabel = STAGE_LABELS.list
      let snapshot
      try {
        snapshot = await bwikiSource.fetch({
          onList(total) {
            task.total = total
            task.stage = 'items'
            task.stageLabel = STAGE_LABELS.items
            task.processed = 0
          },
          onBatch(progress) {
            task.processed = progress.processed
          },
        })
      } catch (error) {
        finishFailure(`抓取分类清单失败：${errorMessage(error)}`)
        return
      }
      task.total = Array.isArray(snapshot.rows) ? snapshot.rows.length : task.total
      task.processed = task.total
      const failedPageCount = Array.isArray(snapshot.failedPages) ? snapshot.failedPages.length : 0
      if (failedPageCount > 0) task.failed = failedPageCount

      task.stage = 'game'
      task.stageLabel = STAGE_LABELS.game
      let gameData = null
      let gameError = null
      try {
        if (!gameDataLoader || typeof gameDataLoader.fetch !== 'function') {
          throw new Error('游戏数据来源不可用')
        }
        gameData = await gameDataLoader.fetch()
      } catch (error) {
        gameError = error
        task.warnings = [...task.warnings, `游戏数据获取失败：${errorMessage(error)}`]
        task.failed = Math.max(task.failed, 1)
      }

      task.stage = 'merge'
      task.stageLabel = STAGE_LABELS.merge
      let merged
      try {
        const gameSource = gameData ? createCodexGameSource(gameData) : emptyGameSource()
        const pages = [
          ...(Array.isArray(snapshot.pages) ? snapshot.pages : []),
          ...(Array.isArray(snapshot.failedPages) ? snapshot.failedPages.map((page) => ({ ...page, ok: false })) : []),
        ]
        merged = mergeCodexItems({
          baseItems: baseCatalog.items ?? [],
          baseCategories: baseCatalog.categories ?? [],
          bwikiPages: pages,
          gameSource,
          source: { label: snapshot.source, fetchedAt: snapshot.fetchedAt },
        })
      } catch (error) {
        finishFailure(`合并不通过校验：${errorMessage(error)}`)
        return
      }

      // Keep records from the previous overlay when their page failed this
      // time, or when a game-data outage prevented recreating id-backed new
      // entries. Newly fetched records always win over old ones.
      const freshIds = new Set(merged.records.map((record) => record.id))
      const failedTitles = new Set(
        (snapshot.failedPages ?? []).map((page) => normalizeTitle(page.title)),
      )
      const preserved = []
      if (previous && Array.isArray(previous.records)) {
        for (const old of previous.records) {
          if (freshIds.has(old.id)) continue
          const title = normalizeTitle(old.title ?? old.item?.name ?? '')
          if (gameError || failedTitles.has(title)) preserved.push(old)
        }
      }
      if (preserved.length > 0) {
        task.warnings = [
          ...task.warnings,
          `已保留 ${preserved.length} 条上次覆盖记录（本次未能重新获取或暂无法解析 id）`,
        ]
      }
      const records = [...merged.records, ...preserved]
      const gaps = merged.gaps ?? {}
      if (preserved.length > 0) {
        // A missing record is not missing from the effective overlay when the
        // previous overlay still carries it. Keep the item-level report honest.
        const preservedTitles = new Set(preserved.map((record) => normalizeTitle(record.title)))
        if (Array.isArray(gaps.missingItems)) {
          gaps.missingItems = gaps.missingItems.filter((gap) => !preservedTitles.has(normalizeTitle(gap.title)))
        }
        if (gaps.totals) {
          gaps.totals.missingItems = Array.isArray(gaps.missingItems) ? gaps.missingItems.length : 0
        }
        if (Array.isArray(gaps.categories)) {
          const missingByCategory = new Map()
          for (const gap of gaps.missingItems ?? []) {
            const key = gap.category ?? 'unclassified'
            missingByCategory.set(key, (missingByCategory.get(key) ?? 0) + 1)
          }
          for (const category of gaps.categories) {
            category.missingItems = missingByCategory.get(category.id) ?? 0
          }
        }
      }
      if (snapshot.inventory) {
        try {
          gaps.inventoryGaps = buildInventoryGaps({
            inventory: snapshot.inventory,
            items: merged.items,
            neighbors: baseCatalog.neighbors ?? [],
          })
        } catch (error) {
          task.warnings.push(`BWIKI 分类缺口盘点失败：${errorMessage(error)}`)
        }
      }

      const generatedAt = isoNow()
      const result = failedPageCount > 0 || gameError ? 'partial' : 'success'
      const overlay = {
        schema: 1,
        baseVersion: baseCatalog.version,
        generatedAt,
        snapshotFetchedAt: snapshot.fetchedAt ?? null,
        source: snapshot.source ?? '',
        sourceUrl: snapshot.sourceUrl ?? null,
        records,
        gaps,
        warnings: [...task.warnings],
        result,
        startedAt,
        finishedAt: generatedAt,
        lastSuccessAt: generatedAt,
        ...(gameData
          ? {
              gameDataSource: gameData.sourceLabel ?? null,
              gameDataVersion: gameData.meta?.dataVersion ?? null,
            }
          : {}),
      }
      const validation = validateCodexOverlay(overlay, { catalog: baseCatalog })
      if (!validation.ok) {
        finishFailure(`合并结果校验失败：${validation.reason}`)
        return
      }

      task.stage = 'write'
      task.stageLabel = STAGE_LABELS.write
      const tmp = `${overlayFile}.${process.pid}.${now()}.tmp`
      try {
        await mkdir(dirname(overlayFile), { recursive: true })
        await writeFile(tmp, JSON.stringify(overlay, null, 2), 'utf8')
        await rename(tmp, overlayFile)
      } catch (error) {
        await rm(tmp, { force: true }).catch(() => {})
        finishFailure(`写入本地覆盖失败：${errorMessage(error)}`)
        return
      }
      try {
        dataStore?.invalidate?.()
      } catch (error) {
        task.warnings = [...task.warnings, `覆盖写入成功，但缓存刷新失败：${errorMessage(error)}`]
      }
      lastSuccessAt = generatedAt
      running = false
      task = {
        ...task,
        running: false,
        stage: 'done',
        stageLabel: STAGE_LABELS.done,
        finishedAt: generatedAt,
        result,
        message: result === 'success' ? '刷新完成' : '刷新部分成功',
      }
      log.info('codex.refresh.done', {
        result,
        total: task.total,
        failed: task.failed,
        records: records.length,
        preserved: preserved.length,
      })
    } catch (error) {
      finishFailure(`刷新失败：${errorMessage(error)}`)
    }
  }

  async function start() {
    if (running) return { started: false, task: await buildStatus() }
    const startedAt = isoNow()
    running = true
    task = {
      ...idleTask(),
      running: true,
      stage: 'list',
      stageLabel: STAGE_LABELS.list,
      startedAt,
      message: '刷新已开始',
      lastSuccessAt: null,
    }
    const initial = cloneTask(task)
    const run = runRefresh()
    activeRun = run.catch((error) => {
      finishFailure(`刷新失败：${errorMessage(error)}`)
    })
    void activeRun.then(() => {
      if (activeRun === run) activeRun = null
    })
    // The initial snapshot is captured before the first await so callers see
    // the task exactly as it was when start() returned.
    const overlay = await overlaySummary()
    return {
      started: true,
      task: {
        ...initial,
        lastSuccessAt: overlay?.lastSuccessAt ?? lastSuccessAt,
        overlay,
      },
    }
  }

  async function status() {
    return buildStatus()
  }

  async function reset() {
    if (running) {
      throw new CodexRefreshError('refresh-running', '刷新进行中，无法重置本地覆盖')
    }
    let removed = false
    try {
      await unlink(overlayFile)
      removed = true
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        throw new CodexRefreshError('reset-failed', `删除本地覆盖失败：${errorMessage(error)}`)
      }
    }
    if (removed) dataStore?.invalidate?.()
    lastSuccessAt = null
    task = idleTask()
    return { removed, task: await buildStatus() }
  }

  async function waitForIdle() {
    if (activeRun) await activeRun
    return buildStatus()
  }

  return { start, status, reset, waitForIdle }
}
