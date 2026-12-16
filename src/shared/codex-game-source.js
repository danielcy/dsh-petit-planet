/**
 * Game-data lookup used only for 图鉴 ids and non-price fallback fields.
 *
 * The vendored planet_wiki data is authoritative for ids; names may repeat
 * across growth stages, so resolution reports every candidate instead of
 * silently taking the first one.
 */

import { normalizeTitle } from './codex-bwiki.js'

export const GAME_SOURCE_LABEL = 'planet_wiki 游戏数据'

const CODEX_DOMAINS_BY_CATEGORY = new Map([
  ['家具', ['furniture']],
  ['服饰', ['appearance']],
  ['妆容', ['appearance']],
  ['发型', ['appearance']],
  ['生物', ['creatures']],
  ['植物', ['plants']],
  ['种植材料', ['plants']],
  ['菜肴', ['cooking']],
  ['杂物', ['materials']],
])

const CODEX_CATEGORIES = new Set(['furniture', 'appearance', 'materials', 'plants', 'creatures', 'cooking'])

function asId(value) {
  if (value === null || value === undefined || value === '') return null
  const id = String(value)
  return /^\d+$/.test(id) ? id : null
}

function splitStageNames(value) {
  if (Array.isArray(value)) return value.map((part) => String(part ?? '').trim())
  return String(value ?? '')
    .split(/[、,，]/)
    .map((part) => part.trim())
    .filter(Boolean)
}

/**
 * @param {{ gardening?: any, materials?: any, meta?: any, codex?: any }} data
 */
export function createCodexGameSource({ gardening = {}, materials = {}, meta = null, codex = {} } = {}) {
  /** @type {Map<string, Map<string, { id: string, name: string, basis: string }>>} */
  const byName = new Map()
  /** @type {Map<string, Map<string, string>>} */
  const fallback = new Map()

  const add = (name, rawId, basis, extra = null) => {
    const id = asId(rawId)
    const title = normalizeTitle(name)
    if (!id || !title) return
    let ids = byName.get(title)
    if (!ids) {
      ids = new Map()
      byName.set(title, ids)
    }
    if (!ids.has(id)) ids.set(id, { id, name: title, basis, ...(extra ?? {}) })
  }

  const crops = Array.isArray(gardening.crops) ? gardening.crops : []
  for (const crop of crops) {
    const seedId = asId(crop?.seedId)
    add(crop?.seedName, seedId, 'crop-seed')
    const sproutNames = splitStageNames(crop?.sprout)
    const stageIds = Array.isArray(crop?.stageIds) ? crop.stageIds : []
    sproutNames.forEach((name, index) => add(name, stageIds[index], 'crop-stage'))
    for (const variant of Array.isArray(crop?.variants) ? crop.variants : []) {
      add(variant?.plantName, variant?.plantId, 'crop-plant')
      add(variant?.fruitName, variant?.fruitId, 'crop-fruit')
    }
    if (seedId) {
      const fields = new Map()
      if (Number.isFinite(crop?.days) && crop.days > 0) fields.set('成熟周期', `${crop.days}天`)
      if (fields.size > 0) fallback.set(seedId, fields)
    }
  }

  const chains = Array.isArray(gardening.chains) ? gardening.chains : []
  for (const chain of chains) {
    add(chain?.seedName, chain?.seedId, 'chain-seed')
    for (const stage of Array.isArray(chain?.stages) ? chain.stages : []) {
      add(stage?.name, stage?.id, 'chain-stage')
    }
    const seedId = asId(chain?.seedId)
    const names = (Array.isArray(chain?.stages) ? chain.stages : [])
      .map((stage) => normalizeTitle(stage?.name))
      .filter(Boolean)
    if (seedId && names.length > 0) {
      const fields = fallback.get(seedId) ?? new Map()
      fields.set('生长阶段', names.join(' → '))
      fallback.set(seedId, fields)
    }
  }

  for (const flower of Array.isArray(gardening.flowers) ? gardening.flowers : []) {
    add(flower?.plantName, flower?.plantId, 'flower-plant')
    add(flower?.materialName, flower?.materialId, 'flower-material')
    add(flower?.budName, flower?.budId, 'flower-bud')
  }

  for (const fertilizer of Array.isArray(gardening.fertilizers) ? gardening.fertilizers : []) {
    add(fertilizer?.name, fertilizer?.itemId, 'fertilizer')
  }

  for (const item of Array.isArray(gardening.gathering) ? gardening.gathering : []) {
    add(item?.name, item?.id, 'gathering')
  }

  if (materials && typeof materials === 'object') {
    for (const [id, item] of Object.entries(materials)) {
      add(item?.name, id, 'material')
    }
  }

  // The game codex is a fallback only: any name already known from gardening
  // or materials keeps its existing candidates, while names that only occur in
  // the codex (e.g. furniture, clothing, appearance items) gain their ids.
  const knownFromGame = new Set(byName.keys())
  const codexEntries = Array.isArray(codex) ? codex : codex && typeof codex === 'object' ? Object.values(codex) : []
  for (const entry of codexEntries) {
    const title = normalizeTitle(entry?.name)
    const category = String(entry?.category ?? '').trim()
    if (!title || !CODEX_CATEGORIES.has(category) || knownFromGame.has(title)) continue
    add(entry.name, entry.id, `codex-${category}`, { codexCategory: category })
  }

  const nameRecords = (title) => {
    const ids = byName.get(normalizeTitle(title))
    if (!ids) return []
    return [...ids.values()]
  }

  return {
    sourceLabel: GAME_SOURCE_LABEL,
    meta,
    /**
     * @param {string} title
     * @param {{ category?: string }} [options]
     * @returns {{ status: 'found' | 'ambiguous' | 'not-found', id: string | null, ids: string[], candidates: { id: string, name: string, basis: string }[] }}
     */
    resolve(title, { category } = {}) {
      let candidates = nameRecords(title)
      if (candidates.length > 1 && category) {
        const domains = CODEX_DOMAINS_BY_CATEGORY.get(String(category)) ?? []
        const preferred = candidates.filter(
          (candidate) => candidate.codexCategory && domains.includes(candidate.codexCategory),
        )
        if (preferred.length > 0 && preferred.length < candidates.length) candidates = preferred
      }
      if (candidates.length === 0) {
        return { status: 'not-found', id: null, ids: [], candidates: [] }
      }
      if (candidates.length === 1) {
        return { status: 'found', id: candidates[0].id, ids: [candidates[0].id], candidates }
      }
      return { status: 'ambiguous', id: null, ids: candidates.map((item) => item.id), candidates }
    },
    /**
     * Game fields with an unambiguous mapping. Prices must never appear here.
     * @param {string} id
     * @returns {{ label: string, value: string }[]}
     */
    fallbackFacts(id) {
      const fields = fallback.get(String(id ?? '').replace(/^xinggu:/, ''))
      if (!fields) return []
      return [...fields].map(([label, value]) => ({ label, value }))
    },
    /** Count names known to the game snapshot, useful in gap summaries. */
    get nameCount() {
      return byName.size
    },
  }
}
