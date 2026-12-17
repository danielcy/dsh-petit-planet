/**
 * Read-only query semantics for the starsea (星海旅行) snapshot.
 *
 * Everything here is read-only over the in-memory snapshot: no file access, no
 * network, no runtime logging. The client view and the DSH tool share these
 * lookups so state stacking, category order and empty-state copy live in one
 * place and cannot drift apart.
 *
 * Snapshot shape (`data/starsea.json`):
 *   {
 *     states: {
 *       normal: { label, fullLabel?, badge, hint, mechanism: [{ text, source? }] },
 *       rich: { ... }, bounty: { ... }
 *     },
 *     zones: [{
 *       id, name, code, common: [item], commonNote, unlockNote?,
 *       islands: [{ id, no, name, unlockNote?, base: [item],
 *                   additions: { rich: [item], bounty: [item] } }]
 *     }],
 *     rates: [{ zoneId, zoneName, code, tiers: [{ stateId?, label, percent, included }], note? }],
 *     conflicts: [{ zoneId, note, source? }],
 *     guide, stats, sources
 *   }
 *
 * item = { name, category, catalogId?, state?, season? }
 *
 * Pure ESM with no dependencies.
 */

/** @typedef {{ name: string, category: string, catalogId?: string, state?: string, season?: string }} StarseaItem */
/** @typedef {{ text: string, source?: string }} StarseaMechanism */
/** @typedef {{ label: string, fullLabel?: string, badge?: string, hint?: string, mechanism?: StarseaMechanism[] }} StarseaState */
/** @typedef {{ id: string, no: number, name: string, unlockNote?: string, base?: StarseaItem[], additions?: { rich?: StarseaItem[], bounty?: StarseaItem[] } }} StarseaIsland */
/** @typedef {{ id: string, name: string, code: string, common?: StarseaItem[], commonNote?: string, unlockNote?: string, islands?: StarseaIsland[] }} StarseaZone */
/** @typedef {{ zoneId: string, zoneName: string, code: string, tiers: { stateId?: string, label: string, percent: number, included: boolean }[], note?: string }} StarseaRate */
/** @typedef {{ zoneId: string, note: string, source?: string }} StarseaConflict */
/** @typedef {{ states?: Record<string, StarseaState>, zones?: StarseaZone[], rates?: StarseaRate[], conflicts?: StarseaConflict[] }} StarseaSnapshot */
/** @typedef {'normal' | 'rich' | 'bounty'} StateId */
/** @typedef {{ zoneId: string, islandId: string, stateId: StateId }} StarseaSelection */
/** @typedef {{ added: boolean, name: string, category: string }} StarseaViewItem */
/** @typedef {{ category: string, items: StarseaViewItem[] }} StarseaGroup */
/** @typedef {{ zone: StarseaZone, island: StarseaIsland, stateId: StateId, state: StarseaState, baseItems: StarseaItem[], additionItems: StarseaItem[], items: StarseaViewItem[], groups: StarseaGroup[], hasAdditions: boolean, emptyAdditionText: string }} StarseaIslandView */
/** @typedef {{ zoneId: string, zoneName: string, islandId: string, islandName: string }} StarseaIslandCandidate */

export const CATEGORY_ORDER = Object.freeze([
  '树',
  '花',
  '果实与作物',
  '矿石与材料',
  '鱼',
  '昆虫',
  '赶海物',
  '其他',
])

export const STATE_IDS = Object.freeze(['normal', 'rich', 'bounty'])

const STATE_LABELS = Object.freeze({
  normal: '普通',
  rich: '丰富',
  bounty: '丰饶',
})

/** Chinese labels and full labels accepted alongside the state ids. */
const STATE_ALIASES = new Map([
  ['normal', 'normal'],
  ['rich', 'rich'],
  ['bounty', 'bounty'],
  ['普通', 'normal'],
  ['丰富', 'rich'],
  ['丰饶', 'bounty'],
  ['物产丰富之屿', 'rich'],
  ['物产丰饶之屿', 'bounty'],
])

/** @param {unknown} value */
function normalize(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @param {unknown} value */
function isObject(value) {
  return value !== null && typeof value === 'object'
}

/** @param {unknown} value @returns {StarseaZone[]} */
function zonesOf(snapshot) {
  return Array.isArray(snapshot?.zones) ? snapshot.zones : []
}

/** @param {unknown} zone @returns {StarseaIsland | null} */
function firstIslandOf(zone) {
  if (!isObject(zone)) return null
  const islands = Array.isArray(zone.islands) ? zone.islands : []
  for (const island of islands) {
    if (isObject(island) && normalize(island.id) !== '') return island
  }
  return null
}

/**
 * Normalize a state value to a state id. Accepts normal/rich/bounty, their
 * snapshot labels/fullLabels and the Chinese labels. Returns null when unknown.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {unknown} value
 * @returns {StateId | null}
 */
function normalizeState(snapshot, value) {
  const key = normalize(value)
  if (key === '') return null
  const lower = key.toLowerCase()
  if (STATE_IDS.includes(lower)) return /** @type {StateId} */ (lower)
  if (isObject(snapshot?.states)) {
    for (const stateId of STATE_IDS) {
      const state = snapshot.states[stateId]
      if (!isObject(state)) continue
      if (normalize(state.label) === key || normalize(state.fullLabel) === key) {
        return /** @type {StateId} */ (stateId)
      }
    }
  }
  const alias = STATE_ALIASES.get(key)
  return alias ? /** @type {StateId} */ (alias) : null
}

/**
 * Keep complete state entries verbatim (callers may rely on identity), but
 * guarantee the label and mechanism array callers read even when a fixture or
 * partial snapshot omits them.
 *
 * @param {unknown} rawState
 * @param {StateId} stateId
 * @returns {StarseaState}
 */
function normalizeStateEntry(rawState, stateId) {
  if (!isObject(rawState)) return { label: STATE_LABELS[stateId], mechanism: [] }
  const label = normalize(rawState.label)
  const mechanism = Array.isArray(rawState.mechanism) ? rawState.mechanism : []
  if (label !== '' && mechanism === rawState.mechanism) return rawState
  return {
    ...rawState,
    label: label !== '' ? rawState.label : STATE_LABELS[stateId],
    mechanism,
  }
}

/**
 * Resolve a zone by id, code (case-insensitive) or trimmed Chinese name.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {unknown} input
 * @returns {StarseaZone | null}
 */
export function findZone(snapshot, input) {
  const key = normalize(input)
  if (key === '') return null
  const keyLower = key.toLowerCase()
  for (const zone of zonesOf(snapshot)) {
    if (!isObject(zone)) continue
    if (normalize(zone.id) === key) return zone
    const code = normalize(zone.code)
    if (code !== '' && code.toLowerCase() === keyLower) return zone
    if (normalize(zone.name) === key) return zone
  }
  return null
}

/**
 * Resolve an island by id or trimmed name, optionally scoped to one zone.
 * A unique hit returns `{ zone, island }`; several hits return
 * `{ candidates }`; no hit returns null.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {unknown} input
 * @param {{ zoneId?: unknown }} [options]
 * @returns {{ zone: StarseaZone, island: StarseaIsland } | { candidates: StarseaIslandCandidate[] } | null}
 */
export function findIsland(snapshot, input, options = {}) {
  const key = normalize(input)
  if (key === '') return null
  const zoneKey = normalize(isObject(options) ? options.zoneId : undefined)
  let zones = zonesOf(snapshot)
  if (zoneKey !== '') {
    const zone = findZone(snapshot, zoneKey)
    if (!zone) return null
    zones = [zone]
  }

  /** @type {{ zone: StarseaZone, island: StarseaIsland }[]} */
  const matches = []
  for (const zone of zones) {
    if (!isObject(zone)) continue
    const islands = Array.isArray(zone.islands) ? zone.islands : []
    for (const island of islands) {
      if (!isObject(island)) continue
      if (normalize(island.id) === key || normalize(island.name) === key) {
        matches.push({ zone, island })
      }
    }
  }

  if (matches.length === 0) return null
  if (matches.length === 1) return { zone: matches[0].zone, island: matches[0].island }
  return {
    candidates: matches.map(({ zone, island }) => ({
      zoneId: normalize(zone.id),
      zoneName: normalize(zone.name) || normalize(zone.id),
      islandId: normalize(island.id),
      islandName: normalize(island.name) || normalize(island.id),
    })),
  }
}

/**
 * Default selection: first zone, first island, normal state. Returns null when
 * the snapshot has no usable zone/island pair.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @returns {StarseaSelection | null}
 */
export function defaultSelection(snapshot) {
  for (const zone of zonesOf(snapshot)) {
    if (!isObject(zone)) continue
    const zoneId = normalize(zone.id)
    if (zoneId === '') continue
    const island = firstIslandOf(zone)
    if (!island) continue
    return { zoneId, islandId: normalize(island.id), stateId: 'normal' }
  }
  return null
}

/**
 * Resolve an island id/name within one already-resolved zone.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {StarseaZone} zone
 * @param {unknown} input
 * @returns {StarseaIsland | null}
 */
function resolveIslandInZone(snapshot, zone, input) {
  const key = normalize(input)
  if (key === '' || !isObject(zone)) return null
  const zoneRef = normalize(zone.id) || normalize(zone.code) || normalize(zone.name)
  const found = findIsland(snapshot, key, { zoneId: zoneRef })
  return found && 'island' in found ? found.island : null
}

/**
 * Compute the next legal selection from a patch.
 *
 * - Switching zone selects that zone's first island and keeps a valid state
 *   (falling back to normal).
 * - Switching island keeps the state; an unresolvable island keeps the
 *   previous selection.
 * - Switching state keeps zone/island and accepts normal/rich/bounty or their
 *   Chinese labels.
 * - Never mutates its inputs; always returns a legal selection (or null when
 *   the snapshot has no zones).
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {StarseaSelection | null | undefined} selection
 * @param {Partial<StarseaSelection> | null | undefined} patch
 * @returns {StarseaSelection | null}
 */
export function nextSelection(snapshot, selection, patch) {
  const current = isObject(selection) ? selection : {}
  const change = isObject(patch) ? patch : {}
  if (zonesOf(snapshot).length === 0) return null

  let zone = findZone(snapshot, current.zoneId)
  if (!zone) {
    const fallback = defaultSelection(snapshot)
    if (!fallback) return null
    zone = findZone(snapshot, fallback.zoneId)
    if (!zone) return null
  }
  let island = resolveIslandInZone(snapshot, zone, current.islandId) ?? firstIslandOf(zone)
  if (!island) return null
  let stateId = normalizeState(snapshot, current.stateId) ?? 'normal'

  const zoneKey = normalize(change.zoneId)
  if (zoneKey !== '') {
    const nextZone = findZone(snapshot, zoneKey)
    if (nextZone) {
      const nextFirst = firstIslandOf(nextZone)
      if (nextFirst) {
        zone = nextZone
        island = nextFirst
      }
    }
  }

  const islandKey = normalize(change.islandId)
  if (islandKey !== '') {
    const nextIsland = resolveIslandInZone(snapshot, zone, islandKey)
    if (nextIsland) island = nextIsland
  }

  const stateKey = normalize(change.stateId)
  if (stateKey !== '') {
    const nextState = normalizeState(snapshot, stateKey)
    if (nextState) stateId = nextState
  }

  const zoneId = normalize(zone.id)
  const islandId = normalize(island.id)
  if (zoneId === '' || islandId === '') return null
  return { zoneId, islandId, stateId }
}

/** @param {unknown} value @returns {StarseaItem} */
function copyItem(value) {
  return isObject(value) ? { ...value } : /** @type {StarseaItem} */ (value)
}

/** @param {unknown} value @param {boolean} added @returns {StarseaViewItem} */
function withAdded(value, added) {
  return isObject(value)
    ? { ...value, added }
    : /** @type {StarseaViewItem} */ (value)
}

/**
 * Build the grouped production view for one island and one state.
 *
 * normal = base; rich = base + additions.rich; bounty = base +
 * additions.bounty. Rich and bounty never stack each other's additions.
 * Returned items are new objects; the snapshot is never modified.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {{ zoneId?: unknown, islandId?: unknown, stateId?: unknown } | null} [selection]
 * @returns {StarseaIslandView | null}
 */
export function buildIslandView(snapshot, selection = {}) {
  const { zoneId, islandId, stateId: rawStateId } = isObject(selection) ? selection : {}
  const zone = findZone(snapshot, zoneId)
  if (!zone) return null
  const island = resolveIslandInZone(snapshot, zone, islandId)
  if (!island) return null

  const stateId = normalizeState(snapshot, rawStateId) ?? 'normal'
  const rawState = isObject(snapshot?.states) ? snapshot.states[stateId] : undefined
  const state = normalizeStateEntry(rawState, stateId)

  const baseRaw = Array.isArray(island.base) ? island.base : []
  const additions = isObject(island.additions) ? island.additions : {}
  const additionRaw =
    stateId !== 'normal' && Array.isArray(additions[stateId]) ? additions[stateId] : []

  const baseItems = baseRaw.map(copyItem)
  const additionItems = additionRaw.map(copyItem)
  const items = [
    ...baseItems.map((entry) => withAdded(entry, false)),
    ...additionItems.map((entry) => withAdded(entry, true)),
  ]

  /** @type {Map<string, StarseaViewItem[]>} */
  const grouped = new Map(CATEGORY_ORDER.map((category) => [category, []]))
  for (const entry of items) {
    const rawCategory = isObject(entry) ? normalize(entry.category) : ''
    const category = grouped.has(rawCategory) ? rawCategory : '其他'
    grouped.get(category).push(entry)
  }
  /** @type {StarseaGroup[]} */
  const groups = []
  for (const category of CATEGORY_ORDER) {
    const groupItems = grouped.get(category)
    if (groupItems.length > 0) groups.push({ category, items: groupItems })
  }

  const hasAdditions = additionItems.length > 0
  const stateLabel = normalize(state.label) || STATE_LABELS[stateId]
  const emptyAdditionText =
    stateId !== 'normal' && !hasAdditions
      ? `未查到该岛仅在${stateLabel}之屿出现的具体物品。`
      : ''

  return {
    zone,
    island,
    stateId,
    state,
    baseItems,
    additionItems,
    items,
    groups,
    hasAdditions,
    emptyAdditionText,
  }
}

/**
 * Build all three state views for one island.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {{ zoneId?: unknown, islandId?: unknown } | null} [selection]
 * @returns {{ zone: StarseaZone, island: StarseaIsland, normal: StarseaIslandView, rich: StarseaIslandView, bounty: StarseaIslandView } | null}
 */
export function buildThreeStateView(snapshot, selection = {}) {
  const { zoneId, islandId } = isObject(selection) ? selection : {}
  const normal = buildIslandView(snapshot, { zoneId, islandId, stateId: 'normal' })
  if (!normal) return null
  const rich = buildIslandView(snapshot, { zoneId, islandId, stateId: 'rich' })
  const bounty = buildIslandView(snapshot, { zoneId, islandId, stateId: 'bounty' })
  if (!rich || !bounty) return null
  return { zone: normal.zone, island: normal.island, normal, rich, bounty }
}

/**
 * Resolve the rate entry for a zone (input may be zone id, code or name).
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {unknown} zoneId
 * @returns {StarseaRate | null}
 */
export function rateForZone(snapshot, zoneId) {
  const key = normalize(zoneId)
  if (key === '') return null
  const zone = findZone(snapshot, key)
  const keyLower = key.toLowerCase()
  const rates = Array.isArray(snapshot?.rates) ? snapshot.rates : []

  for (const rate of rates) {
    if (!isObject(rate)) continue
    const rateZoneId = normalize(rate.zoneId)
    const rateCode = normalize(rate.code)
    const rateZoneName = normalize(rate.zoneName)
    if (zone) {
      if (rateZoneId !== '' && rateZoneId === normalize(zone.id)) return rate
      const zoneCode = normalize(zone.code)
      if (rateCode !== '' && zoneCode !== '' && rateCode.toLowerCase() === zoneCode.toLowerCase()) {
        return rate
      }
      const zoneName = normalize(zone.name)
      if (rateZoneName !== '' && zoneName !== '' && rateZoneName === zoneName) return rate
    } else {
      if (rateZoneId !== '' && rateZoneId === key) return rate
      if (rateCode !== '' && rateCode.toLowerCase() === keyLower) return rate
      if (rateZoneName !== '' && rateZoneName === key) return rate
    }
  }
  return null
}

/** @param {StarseaSnapshot | null | undefined} snapshot @param {unknown} conflict @param {StarseaZone} zone */
function conflictBelongsToZone(snapshot, conflict, zone) {
  if (!isObject(conflict)) return false
  const key = normalize(conflict.zoneId)
  if (key === '') return false
  const resolved = findZone(snapshot, key)
  if (resolved) {
    return resolved === zone || (normalize(resolved.id) !== '' && normalize(resolved.id) === normalize(zone.id))
  }
  return (
    normalize(zone.id) === key ||
    (normalize(zone.code) !== '' && normalize(zone.code).toLowerCase() === key.toLowerCase()) ||
    normalize(zone.name) === key
  )
}

/**
 * Assemble a zone-level view: zone, its rate, its conflict notes and islands.
 *
 * @param {StarseaSnapshot | null | undefined} snapshot
 * @param {unknown} zoneId
 * @returns {{ zone: StarseaZone, rate: StarseaRate | null, conflicts: StarseaConflict[], islands: StarseaIsland[] } | null}
 */
export function buildZoneView(snapshot, zoneId) {
  const zone = findZone(snapshot, zoneId)
  if (!zone) return null
  const rate = rateForZone(snapshot, normalize(zone.id) || zoneId)
  const conflictsRaw = Array.isArray(snapshot?.conflicts) ? snapshot.conflicts : []
  const conflicts = conflictsRaw.filter((conflict) => conflictBelongsToZone(snapshot, conflict, zone))
  const islands = Array.isArray(zone.islands) ? zone.islands.slice() : []
  return { zone, rate, conflicts, islands }
}
