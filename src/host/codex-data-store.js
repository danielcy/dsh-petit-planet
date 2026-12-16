/**
 * Effective 图鉴 data: committed baseline + optional local overlay.
 *
 * The committed catalog is the shipped baseline. An overlay is written by the
 * local refresh engine (or a local maintenance run) and contains the records
 * that were merged from a fresh BWIKI snapshot. Loading is read-only; writing
 * belongs to the refresh engine. A broken overlay never breaks browsing: it is
 * rejected as a whole, logged, and the baseline is served with a warning.
 */

import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { homedir as osHomedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { applyBwikiPatchToItem, recomputeCodexCategories } from '../shared/codex-merge.js'
import { log as hostLog } from './log.js'

export const CODEX_OVERLAY_SCHEMA = 1

function toPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : String(filePath)
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmpty(value) {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * Resolve the per-user overlay file. `DSH_HOME` is the same home used by the
 * assistant workspace; `PETIT_PLANET_CODEX_OVERLAY` is an explicit operator
 * override for tests and local scripts.
 */
export function resolveCodexOverlayPath({ env = process.env, homedir = osHomedir() } = {}) {
  const explicit = typeof env?.PETIT_PLANET_CODEX_OVERLAY === 'string'
    ? env.PETIT_PLANET_CODEX_OVERLAY.trim()
    : ''
  if (explicit !== '') return explicit
  const configured = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  const base = configured !== '' ? configured : join(homedir, '.dsh')
  return join(base, 'petit-planet', 'codex-overlay.json')
}

function validPrice(value) {
  return isObject(value)
    && Number.isFinite(value.amount)
    && value.amount >= 0
    && nonEmpty(value.currency)
}

function validFacts(facts) {
  return Array.isArray(facts)
    && facts.every((fact) => isObject(fact) && nonEmpty(fact.label) && typeof fact.value === 'string')
}

function validatePatch(patch, context) {
  if (!isObject(patch)) return `${context}.bwiki 不是对象`
  if (patch.name !== undefined && !nonEmpty(patch.name)) return `${context}.bwiki.name 无效`
  if (patch.description !== undefined && typeof patch.description !== 'string') {
    return `${context}.bwiki.description 无效`
  }
  if (patch.icon !== undefined && typeof patch.icon !== 'string') return `${context}.bwiki.icon 无效`
  if (patch.purchasePrice !== undefined && patch.purchasePrice !== null && !validPrice(patch.purchasePrice)) {
    return `${context}.bwiki.purchasePrice 无效`
  }
  if (patch.sellPrice !== undefined && patch.sellPrice !== null && !validPrice(patch.sellPrice)) {
    return `${context}.bwiki.sellPrice 无效`
  }
  if (patch.facts !== undefined && !validFacts(patch.facts)) return `${context}.bwiki.facts 无效`
  if (patch.gameFallback !== undefined) {
    if (!isObject(patch.gameFallback) || !validFacts(patch.gameFallback.facts)) {
      return `${context}.bwiki.gameFallback 无效`
    }
  }
  return null
}

function validateRecordItem(item, id) {
  if (!isObject(item)) return `records 条目 ${id} 缺少 item`
  if (item.id !== id) return `records 条目 ${id} 的 item.id 不一致`
  if (!nonEmpty(item.name)) return `records 条目 ${id} 缺少名称`
  if (!nonEmpty(item.category)) return `records 条目 ${id} 缺少分类`
  if (typeof item.subcategory !== 'string') return `records 条目 ${id} 的子类无效`
  if (!validFacts(item.facts)) return `records 条目 ${id} 的 facts 无效`
  if (item.purchasePrice !== undefined && item.purchasePrice !== null && !validPrice(item.purchasePrice)) {
    return `records 条目 ${id} 的 purchasePrice 无效`
  }
  if (item.sellPrice !== undefined && item.sellPrice !== null && !validPrice(item.sellPrice)) {
    return `records 条目 ${id} 的 sellPrice 无效`
  }
  return null
}

/**
 * Validate an overlay read from disk. The whole overlay is rejected when any
 * record is malformed, so a corrupted file can never leak half-updated data.
 *
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function validateCodexOverlay(overlay, { catalog } = {}) {
  if (!isObject(overlay)) return { ok: false, reason: 'overlay-not-object' }
  if (overlay.schema !== CODEX_OVERLAY_SCHEMA) return { ok: false, reason: 'schema-mismatch' }
  if (!Array.isArray(overlay.records)) return { ok: false, reason: 'records-not-array' }
  if (
    overlay.baseVersion !== undefined &&
    catalog?.version !== undefined &&
    String(overlay.baseVersion) !== String(catalog.version)
  ) {
    return { ok: false, reason: 'base-version-mismatch' }
  }
  const seen = new Set()
  for (const [index, record] of overlay.records.entries()) {
    if (!isObject(record)) return { ok: false, reason: `record-${index}-not-object` }
    if (record.kind !== 'update' && record.kind !== 'new') {
      return { ok: false, reason: `record-${index}-kind-invalid` }
    }
    if (!nonEmpty(record.id)) return { ok: false, reason: `record-${index}-id-invalid` }
    if (seen.has(record.id)) return { ok: false, reason: `record-duplicate-id` }
    seen.add(record.id)
    const patchError = validatePatch(record.bwiki, `record-${index}`)
    if (patchError) return { ok: false, reason: patchError }
    if (record.kind === 'new') {
      const itemError = validateRecordItem(record.item, record.id)
      if (itemError) return { ok: false, reason: itemError }
    }
    if (record.gameFallback !== undefined) {
      if (!isObject(record.gameFallback) || !validFacts(record.gameFallback.facts)) {
        return { ok: false, reason: `record-${index}-gameFallback-invalid` }
      }
    }
  }
  return { ok: true }
}

function cloneItem(item) {
  return {
    ...item,
    ...(Array.isArray(item.aliases) ? { aliases: [...item.aliases] } : {}),
    ...(Array.isArray(item.facts) ? { facts: item.facts.map((fact) => ({ ...fact })) } : {}),
  }
}

function fallbackFactsOf(record) {
  const facts = record.gameFallback?.facts
  if (Array.isArray(facts)) return facts
  return []
}

/**
 * Apply an already-validated overlay to a baseline catalog without mutating it.
 * Updates only use fields the patch carries; local-only fields stay untouched.
 * Categories are recomputed so the overlay's new entries appear in the UI.
 */
export function applyCodexOverlay(catalog, overlay) {
  const baseItems = Array.isArray(catalog?.items) ? catalog.items : []
  const items = baseItems.map(cloneItem)
  const byId = new Map(items.map((item, index) => [item.id, index]))
  let added = 0
  let updated = 0
  let skipped = 0

  for (const record of overlay.records) {
    if (record.kind === 'update') {
      const index = byId.get(record.id)
      if (index === undefined) {
        skipped += 1
        continue
      }
      const { item } = applyBwikiPatchToItem(items[index], record.bwiki ?? {}, fallbackFactsOf(record))
      items[index] = item
      updated += 1
      continue
    }
    if (byId.has(record.id)) {
      const index = byId.get(record.id)
      items[index] = cloneItem(record.item)
      updated += 1
    } else {
      byId.set(record.id, items.length)
      items.push(cloneItem(record.item))
      added += 1
    }
  }

  const neighbors = Array.isArray(catalog?.neighbors) ? catalog.neighbors : []
  const categories = recomputeCodexCategories(catalog?.categories, items, neighbors.length)

  return {
    ...catalog,
    generatedAt: overlay.generatedAt ?? catalog?.generatedAt ?? null,
    categories,
    items,
    overlay: {
      applied: true,
      state: 'applied',
      schema: overlay.schema,
      generatedAt: overlay.generatedAt ?? null,
      snapshotFetchedAt: overlay.snapshotFetchedAt ?? null,
      lastSuccessAt: overlay.lastSuccessAt ?? overlay.generatedAt ?? null,
      refreshResult: overlay.result ?? null,
      warnings: Array.isArray(overlay.warnings) ? [...overlay.warnings] : [],
      source: typeof overlay.source === 'string' ? overlay.source : overlay.source?.label ?? null,
      added,
      updated,
      skipped,
      items: items.length,
      gaps: isObject(overlay.gaps?.totals) ? { ...overlay.gaps.totals } : null,
    },
  }
}

function appendEtag(etag, suffix) {
  return typeof etag === 'string' && etag.endsWith('"')
    ? `${etag.slice(0, -1)}${suffix}"`
    : etag
}

function invalidCatalog(catalog, reason) {
  return {
    ...catalog,
    overlay: {
      applied: false,
      state: 'invalid',
      warning: '本地覆盖快照无效，已回退随包基线。',
      reason,
    },
  }
}

/**
 * Wrap a baseline catalog store with a per-user overlay. The base store is
 * untouched; the overlay file is optional and is re-read when its stat changes
 * or after `invalidate()` is called by the refresh engine.
 *
 * @param {object} options
 * @param {{ load: () => Promise<{catalog: any, etag: string}>, invalidate?: () => void }} options.baseStore
 * @param {string | URL} options.overlayFile
 * @param {{info: Function, warn: Function, error: Function}} [options.log]
 */
export function createCodexDataStore({ baseStore, overlayFile, log = hostLog }) {
  if (!baseStore || typeof baseStore.load !== 'function') {
    throw new TypeError('createCodexDataStore requires baseStore.load()')
  }
  const overlayPath = overlayFile ? toPath(overlayFile) : ''
  /** @type {{key: string, bytes: number, digest?: string, state: 'none'|'ok'|'invalid', overlay?: any, reason?: string} | null} */
  let cache = null
  let lastLoggedKey = ''
  let generation = 0

  async function readOverlay() {
    if (!overlayPath) return { key: 'none', bytes: 0, state: 'none' }
    let info
    try {
      info = await stat(overlayPath)
    } catch (error) {
      if (error?.code === 'ENOENT') return { key: 'missing', bytes: 0, state: 'none' }
      return { key: `stat-error:${error?.code ?? 'unknown'}`, bytes: 0, state: 'invalid', reason: 'stat-failed' }
    }
    const key = `${info.mtimeMs}:${info.size}`
    if (cache?.key === key) return cache
    let buffer
    try {
      buffer = await readFile(overlayPath)
    } catch (error) {
      return { key: `read-error:${error?.code ?? 'unknown'}`, bytes: 0, state: 'invalid', reason: 'read-failed' }
    }
    const digest = createHash('sha256').update(buffer).digest('hex').slice(0, 16)
    let overlay
    try {
      overlay = JSON.parse(buffer.toString('utf8'))
    } catch {
      const next = { key, bytes: buffer.byteLength, digest, state: 'invalid', reason: 'json-invalid' }
      cache = next
      return next
    }
    const next = { key, bytes: buffer.byteLength, digest, state: 'ok', overlay }
    cache = next
    return next
  }

  async function loadEffective() {
    for (;;) {
      const currentGeneration = generation
      const base = await baseStore.load()
      if (!overlayPath) return base
      const read = await readOverlay()
      if (currentGeneration !== generation) {
        // The overlay changed while we awaited the base read. Re-read to avoid
        // returning a stale overlay next to a fresh base.
        continue
      }
      if (read.state === 'none') return base
      let reason = read.reason ?? ''
      let overlay = null
      if (read.state === 'ok') {
        const validation = validateCodexOverlay(read.overlay, { catalog: base.catalog })
        if (validation.ok) overlay = read.overlay
        else reason = validation.reason
      }
      const logKey = `${read.key}:${reason}`
      if (!overlay) {
        if (logKey !== lastLoggedKey) {
          lastLoggedKey = logKey
          log.warn('codex.overlay.invalid', { reason: reason || 'unknown' })
        }
        const catalog = invalidCatalog(base.catalog, reason || 'unknown')
        return {
          ...base,
          catalog,
          etag: appendEtag(base.etag, `-o${read.digest ?? read.bytes}-x`),
        }
      }
      const catalog = applyCodexOverlay(base.catalog, overlay)
      if (logKey !== lastLoggedKey) {
        lastLoggedKey = logKey
        log.info('codex.overlay.applied', {
          records: overlay.records.length,
          added: catalog.overlay.added,
          updated: catalog.overlay.updated,
        })
      }
      return {
        ...base,
        catalog,
        etag: appendEtag(base.etag, `-o${read.digest ?? read.bytes}`),
      }
    }
  }

  return {
    load: loadEffective,
    invalidate() {
      generation += 1
      cache = null
      lastLoggedKey = ''
      if (typeof baseStore.invalidate === 'function') baseStore.invalidate()
    },
    overlayPath,
  }
}
