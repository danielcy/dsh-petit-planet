#!/usr/bin/env node
/**
 * Build the 星海旅行 snapshot (data/starsea.json).
 *
 * Input
 *   data/starsea.source.json          hand-curated guide copy, states, rates,
 *                                     conflicts, zone common yields and item
 *                                     overrides
 *   data/islands.source.json          raw per-island yields (869 entries)
 *   data/catalog.json                 item names, categories and ids
 *   data/flowers.json                 flower families (base colors)
 *   data/flower-conditions.source.json state-locked flower colors
 *   data/locations.json               which islands each locked color appears on
 *
 * Output
 *   data/starsea.json                 snapshot consumed by the view and agent
 *                                     tool at runtime
 *
 * A bad snapshot is worse than a failed build: unknown yields, unclassified
 * catalog entries, state colors outside their condition islands and duplicate
 * base/addition items all stop the build.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const p = (relative) => fileURLToPath(new URL(relative, ROOT))

const ISLANDS = 'data/islands.source.json'
const CATALOG = 'data/catalog.json'
const FLOWERS = 'data/flowers.json'
const CONDITIONS = 'data/flower-conditions.source.json'
const LOCATIONS = 'data/locations.json'
const SOURCE = 'data/starsea.source.json'
const OUT = 'data/starsea.json'

const ZONE_IDS = ['t31', 'h83', 'h84']
const SECTION_IDS = ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates']
const STATE_KEYS = ['normal', 'rich', 'bounty']
const LAYER_KEYS = ['rich', 'bounty']
const CATEGORY_ORDER = ['树', '花', '果实与作物', '矿石与材料', '鱼', '昆虫', '赶海物', '其他']
const CATEGORY_BY_FACT = {
  '生物/水生生物': '鱼',
  '生物/陆地生物': '昆虫',
  '生物/海岸生物': '赶海物',
  '植物/花': '花',
  '植物/环境植物': '树',
  '植物/采摘材料': '果实与作物',
  '植物/作物': '果实与作物',
  '杂物/材料': '矿石与材料',
}
const MIN_SECTION_POINTS = 3
const MAX_SECTION_POINTS = 6
const MIN_SOURCES = 7
const ISLANDS_PER_ZONE = 12

class BuildError extends Error {
  constructor(step, message) {
    super(message)
    this.name = 'BuildError'
    this.step = step
  }
}

function log(event, fields = {}) {
  const tail = Object.entries(fields)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ')
  console.log(`[build-starsea] ${event}${tail ? ` ${tail}` : ''}`)
}

function fail(step, message) {
  throw new BuildError(step, message)
}

function expectObject(value, where, step = 'inputs') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail(step, `${where} 必须是对象，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectArray(value, where, step = 'inputs') {
  if (!Array.isArray(value)) fail(step, `${where} 必须是数组，实际 ${JSON.stringify(value)}`)
  return value
}

function expectString(value, where, step = 'inputs') {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(step, `${where} 必须是非空字符串，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectBoolean(value, where, step = 'inputs') {
  if (typeof value !== 'boolean') {
    fail(step, `${where} 必须是布尔值，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectNumber(value, where, step = 'inputs') {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(step, `${where} 必须是有限数字，实际 ${JSON.stringify(value)}`)
  }
  return value
}

function expectStringArray(value, where, { min = 0, step = 'inputs' } = {}) {
  expectArray(value, where, step)
  if (value.length < min) fail(step, `${where} 至少 ${min} 项，实际 ${value.length}`)
  value.forEach((entry, index) => expectString(entry, `${where}[${index}]`, step))
  return value
}

function validateSource(source) {
  expectObject(source, SOURCE)
  if (source.version !== 1) {
    fail('inputs', `${SOURCE} 的 version 必须是 1，实际 ${JSON.stringify(source.version)}`)
  }
  expectString(source.sourceNote, 'sourceNote')

  const sources = expectArray(source.sources, 'sources')
  if (sources.length < MIN_SOURCES) {
    fail('inputs', `sources 至少 ${MIN_SOURCES} 条，实际 ${sources.length}`)
  }
  const sourceLabels = new Set()
  sources.forEach((entry, index) => {
    expectObject(entry, `sources[${index}]`)
    expectString(entry.label, `sources[${index}].label`)
    expectString(entry.url, `sources[${index}].url`)
    if (!entry.url.startsWith('https://')) {
      fail('inputs', `sources[${index}].url 必须是 https 链接，实际 ${JSON.stringify(entry.url)}`)
    }
    expectString(entry.date, `sources[${index}].date`)
    if (sourceLabels.has(entry.label)) {
      fail('inputs', `sources 里 label「${entry.label}」重复`)
    }
    sourceLabels.add(entry.label)
  })

  const guide = expectObject(source.guide, 'guide')
  const sections = expectArray(guide.sections, 'guide.sections')
  if (sections.length !== SECTION_IDS.length) {
    fail('inputs', `guide.sections 应恰好 ${SECTION_IDS.length} 段，实际 ${sections.length}`)
  }
  const seenSections = new Set()
  sections.forEach((section, index) => {
    expectObject(section, `guide.sections[${index}]`)
    expectString(section.id, `guide.sections[${index}].id`)
    expectString(section.title, `guide.sections[${index}].title`)
    expectString(section.summary, `guide.sections[${index}].summary`)
    if (!SECTION_IDS.includes(section.id)) {
      fail('inputs', `guide.sections[${index}].id 非法：${section.id}`)
    }
    if (seenSections.has(section.id)) fail('inputs', `guide.sections 里 id ${section.id} 重复`)
    seenSections.add(section.id)

    const points = expectArray(section.points, `guide.sections[${index}].points`)
    if (points.length < MIN_SECTION_POINTS || points.length > MAX_SECTION_POINTS) {
      fail(
        'inputs',
        `guide.sections[${index}].points 应保持 ${MIN_SECTION_POINTS}–${MAX_SECTION_POINTS} 条，实际 ${points.length}`,
      )
    }
    points.forEach((point, pointIndex) => {
      const where = `guide.sections[${index}].points[${pointIndex}]`
      expectObject(point, where)
      expectString(point.text, `${where}.text`)
      if ('source' in point) expectString(point.source, `${where}.source`)
      if ('measured' in point) expectBoolean(point.measured, `${where}.measured`)
    })
  })
  if (sections.map((section) => section.id).join(',') !== SECTION_IDS.join(',')) {
    fail('inputs', `guide.sections 的顺序必须是 ${SECTION_IDS.join(' / ')}`)
  }

  const checklist = expectObject(guide.checklist, 'guide.checklist')
  expectStringArray(checklist.daily, 'guide.checklist.daily', { min: 1 })
  expectStringArray(checklist.trip, 'guide.checklist.trip', { min: 1 })

  const states = expectObject(source.states, 'states')
  const stateKeys = Object.keys(states)
  if (stateKeys.length !== STATE_KEYS.length || STATE_KEYS.some((key) => !(key in states))) {
    fail('inputs', `states 只允许 ${STATE_KEYS.join(' / ')} 三键，实际 ${stateKeys.join(',')}`)
  }
  for (const key of STATE_KEYS) {
    const state = expectObject(states[key], `states.${key}`)
    expectString(state.label, `states.${key}.label`)
    if (key !== 'normal') {
      expectString(state.fullLabel, `states.${key}.fullLabel`)
      expectString(state.badge, `states.${key}.badge`)
    }
    expectString(state.hint, `states.${key}.hint`)
    const mechanism = expectArray(state.mechanism, `states.${key}.mechanism`)
    if (mechanism.length === 0) fail('inputs', `states.${key}.mechanism 不能为空`)
    mechanism.forEach((entry, index) => {
      const where = `states.${key}.mechanism[${index}]`
      expectObject(entry, where)
      expectString(entry.text, `${where}.text`)
      if ('source' in entry) expectString(entry.source, `${where}.source`)
    })
  }

  const rates = expectArray(source.rates, 'rates')
  if (rates.length === 0) fail('inputs', 'rates 不能为空')
  const ratedZones = new Set()
  rates.forEach((rate, index) => {
    const where = `rates[${index}]`
    expectObject(rate, where)
    const zoneId = expectString(rate.zoneId, `${where}.zoneId`)
    if (!ZONE_IDS.includes(zoneId)) fail('inputs', `${where}.zoneId 出现未知区域 ${zoneId}`)
    if (ratedZones.has(zoneId)) fail('inputs', `${where}.zoneId 重复覆盖区域 ${zoneId}`)
    ratedZones.add(zoneId)
    expectString(rate.zoneName, `${where}.zoneName`)
    expectString(rate.code, `${where}.code`)
    expectString(rate.note, `${where}.note`)

    const tiers = expectArray(rate.tiers, `${where}.tiers`)
    if (tiers.length === 0) fail('inputs', `${where}.tiers 不能为空`)
    let total = 0
    const seenStateIds = []
    const extraTiers = []
    tiers.forEach((tier, tierIndex) => {
      const twhere = `${where}.tiers[${tierIndex}]`
      expectObject(tier, twhere)
      expectString(tier.label, `${twhere}.label`)
      const percent = expectNumber(tier.percent, `${twhere}.percent`)
      if (percent < 0 || percent > 100) {
        fail('inputs', `${twhere}.percent 必须位于 0–100，实际 ${percent}`)
      }
      expectBoolean(tier.included, `${twhere}.included`)
      total += percent
      if ('stateId' in tier) {
        const stateId = expectString(tier.stateId, `${twhere}.stateId`)
        if (!STATE_KEYS.includes(stateId)) {
          fail('inputs', `${twhere}.stateId 必须是 normal / rich / bounty，实际 ${stateId}`)
        }
        if (seenStateIds.includes(stateId)) {
          fail('inputs', `${where}.tiers 里 stateId ${stateId} 重复`)
        }
        if (tier.included !== true) {
          fail('inputs', `${twhere}.stateId ${stateId} 必须 included:true`)
        }
        seenStateIds.push(stateId)
      } else {
        if (tier.included !== false) {
          fail('inputs', `${twhere} 不含 stateId 时 included 必须为 false`)
        }
        extraTiers.push(tier)
      }
    })
    if (seenStateIds.join(',') !== STATE_KEYS.join(',')) {
      fail(
        'inputs',
        `${where}.tiers 必须依次给出带 stateId 的 normal / rich / bounty，实际 ${seenStateIds.join(',')}`,
      )
    }
    if (total !== 100) fail('inputs', `${where}.tiers 概率合计必须是 100，实际 ${total}`)
    if (zoneId === 'h84') {
      if (extraTiers.length !== 1) {
        fail('inputs', `${where} 的 H84 条目必须恰有 1 个不含 stateId 的第 4 级档位，实际 ${extraTiers.length}`)
      }
      const fourth = extraTiers[0]
      if (fourth.label !== '第 4 级' || fourth.percent !== 2 || fourth.included !== false) {
        fail('inputs', `${where} 的 H84 第 4 级必须为 label:第 4 级、2% 且 included:false`)
      }
    } else if (extraTiers.length !== 0) {
      fail('inputs', `${where} 只有 H84 可以有不含 stateId 的第 4 级档位`)
    }
  })
  for (const zone of ZONE_IDS) {
    if (!ratedZones.has(zone)) fail('inputs', `rates 缺少区域 ${zone} 的概率`)
  }

  const conflicts = expectArray(source.conflicts, 'conflicts')
  if (conflicts.length === 0) fail('inputs', 'conflicts 不能为空')
  let hasH84Conflict = false
  conflicts.forEach((conflict, index) => {
    const where = `conflicts[${index}]`
    expectObject(conflict, where)
    const zoneId = expectString(conflict.zoneId, `${where}.zoneId`)
    if (!ZONE_IDS.includes(zoneId)) fail('inputs', `${where}.zoneId 出现未知区域 ${zoneId}`)
    expectString(conflict.note, `${where}.note`)
    if ('source' in conflict) expectString(conflict.source, `${where}.source`)
    if (zoneId === 'h84') hasH84Conflict = true
  })
  if (!hasH84Conflict) fail('inputs', 'conflicts 缺少 h84 的概率与保底冲突说明')

  const zones = expectArray(source.zones, 'zones')
  if (zones.length !== ZONE_IDS.length) {
    fail('inputs', `zones 应恰好 ${ZONE_IDS.length} 个区域，实际 ${zones.length}`)
  }
  zones.forEach((zone, index) => {
    const where = `zones[${index}]`
    expectObject(zone, where)
    expectString(zone.id, `${where}.id`)
    expectString(zone.name, `${where}.name`)
    expectString(zone.code, `${where}.code`)
    expectString(zone.commonNote, `${where}.commonNote`)
    expectString(zone.unlockNote, `${where}.unlockNote`)
    if (zone.id !== ZONE_IDS[index]) {
      fail('inputs', `zones[${index}].id 应为 ${ZONE_IDS[index]}，实际 ${zone.id}`)
    }
    const common = expectStringArray(zone.common, `${where}.common`, { min: 1 })
    if (new Set(common).size !== common.length) fail('inputs', `${where}.common 出现重复项`)
    if ('islands' in zone) {
      const notes = expectArray(zone.islands, `${where}.islands`)
      const seenIds = new Set()
      notes.forEach((entry, noteIndex) => {
        const nwhere = `${where}.islands[${noteIndex}]`
        expectObject(entry, nwhere)
        expectString(entry.id, `${nwhere}.id`)
        expectString(entry.unlockNote, `${nwhere}.unlockNote`)
        if (!entry.id.startsWith(`${zone.id}-`)) {
          fail('inputs', `${nwhere}.id ${entry.id} 不属于区域 ${zone.id}`)
        }
        if (seenIds.has(entry.id)) fail('inputs', `${where}.islands 里 id ${entry.id} 重复`)
        seenIds.add(entry.id)
      })
    }
  })
  const sourceZonesById = new Map(zones.map((zone) => [zone.id, zone]))
  for (const rate of rates) {
    const zone = sourceZonesById.get(rate.zoneId)
    if (zone && (rate.zoneName !== zone.name || rate.code !== zone.code)) {
      fail(
        'inputs',
        `rates 中 ${rate.zoneId} 的 zoneName/code 必须与 zones 一致（期望 ${zone.name} / ${zone.code}）`,
      )
    }
  }

  const overrides = expectObject(source.itemOverrides, 'itemOverrides')
  for (const [token, override] of Object.entries(overrides)) {
    expectString(token, 'itemOverrides 的键')
    expectObject(override, `itemOverrides.${token}`)
    if (!('category' in override) && !('catalogId' in override)) {
      fail('inputs', `itemOverrides.${token} 至少要给 category 或 catalogId`)
    }
    if ('category' in override && !CATEGORY_ORDER.includes(override.category)) {
      fail('inputs', `itemOverrides.${token}.category 非法：${JSON.stringify(override.category)}`)
    }
    if ('catalogId' in override) expectString(override.catalogId, `itemOverrides.${token}.catalogId`)
  }

  return { sections }
}

function validateInputs({ islands, catalog, flowers, conditions, locations, source }) {
  // islands.source.json
  expectObject(islands, ISLANDS)
  const zones = expectArray(islands.zones, 'islands.zones')
  if (zones.length !== ZONE_IDS.length) {
    fail('inputs', `islands.zones 应恰好 ${ZONE_IDS.length} 区，实际 ${zones.length}`)
  }
  const islandIds = new Set()
  zones.forEach((zone, zoneIndex) => {
    expectObject(zone, `islands.zones[${zoneIndex}]`)
    expectString(zone.id, `islands.zones[${zoneIndex}].id`)
    expectString(zone.name, `islands.zones[${zoneIndex}].name`)
    if (zone.id !== ZONE_IDS[zoneIndex]) {
      fail('inputs', `islands.zones[${zoneIndex}].id 应为 ${ZONE_IDS[zoneIndex]}，实际 ${zone.id}`)
    }
    const list = expectArray(zone.islands, `islands.zones[${zoneIndex}].islands`)
    if (list.length !== ISLANDS_PER_ZONE) {
      fail('inputs', `islands.zones[${zoneIndex}] 应恰好 ${ISLANDS_PER_ZONE} 岛，实际 ${list.length}`)
    }
    list.forEach((island, islandIndex) => {
      const where = `islands.zones[${zoneIndex}].islands[${islandIndex}]`
      expectObject(island, where)
      expectString(island.id, `${where}.id`)
      expectString(island.name, `${where}.name`)
      if (island.id !== `${zone.id}-${islandIndex + 1}`) {
        fail('inputs', `${where}.id 应为 ${zone.id}-${islandIndex + 1}，实际 ${island.id}`)
      }
      if (islandIds.has(island.id)) fail('inputs', `islands 出现重复岛屿 id ${island.id}`)
      islandIds.add(island.id)
      const yields = expectStringArray(island.yields, `${where}.yields`, { min: 1 })
      if (new Set(yields).size !== yields.length) {
        fail('inputs', `${where}.yields 出现重复产出（同一岛应先去重）`)
      }
      if ('additions' in island) {
        const additions = expectObject(island.additions, `${where}.additions`)
        for (const key of Object.keys(additions)) {
          if (!LAYER_KEYS.includes(key)) fail('inputs', `${where}.additions 出现未知层 ${key}`)
          expectStringArray(additions[key], `${where}.additions.${key}`)
        }
      }
    })
  })

  // catalog.json
  expectObject(catalog, CATALOG)
  const items = expectArray(catalog.items, 'catalog.items')
  const catalogById = new Map()
  const catalogByName = new Map()
  items.forEach((item, index) => {
    const where = `catalog.items[${index}]`
    expectObject(item, where)
    expectString(item.id, `${where}.id`)
    expectString(item.name, `${where}.name`)
    expectString(item.category, `${where}.category`)
    expectString(item.subcategory, `${where}.subcategory`)
    if (catalogById.has(item.id)) fail('inputs', `catalog 出现重复 id ${item.id}`)
    catalogById.set(item.id, item)
    if (!catalogByName.has(item.name)) catalogByName.set(item.name, [])
    catalogByName.get(item.name).push(item)
  })

  // flowers.json
  expectObject(flowers, FLOWERS)
  const flowerColors = expectArray(flowers.colors, 'flowers.colors')
  const flowerColorByName = new Map()
  flowerColors.forEach((entry, index) => {
    const where = `flowers.colors[${index}]`
    expectObject(entry, where)
    expectString(entry.id, `${where}.id`)
    expectString(entry.name, `${where}.name`)
    if (!flowerColorByName.has(entry.name)) flowerColorByName.set(entry.name, [])
    flowerColorByName.get(entry.name).push(entry)
  })
  const families = expectArray(flowers.families, 'flowers.families')
  const familyByName = new Map()
  families.forEach((family, index) => {
    const where = `flowers.families[${index}]`
    expectObject(family, where)
    expectString(family.name, `${where}.name`)
    if (familyByName.has(family.name)) fail('inputs', `flowers.families 出现重复名称 ${family.name}`)
    const base = expectStringArray(family.tiers?.base, `${where}.tiers.base`, { min: 1 })
    for (const colorId of base) {
      if (!catalogById.has(colorId)) fail('inputs', `${where}.tiers.base 引用未知图鉴 id ${colorId}`)
    }
    familyByName.set(family.name, family)
  })

  // flower-conditions.source.json
  expectObject(conditions, CONDITIONS)
  const conditionColors = expectObject(conditions.colors, 'conditions.colors')
  const stateColorNames = Object.keys(conditionColors)
  for (const name of stateColorNames) {
    const state = conditionColors[name]
    if (state !== 'rich' && state !== 'bounty') {
      fail('states', `conditions.colors.${name} 必须是 rich 或 bounty，实际 ${JSON.stringify(state)}`)
    }
  }

  // locations.json
  expectObject(locations, LOCATIONS)
  const entries = expectObject(locations.entries, 'locations.entries')
  const islandByKey = new Map()
  for (const zone of zones) {
    for (const island of zone.islands) {
      islandByKey.set(`${zone.id}|${island.name}`, island.id)
    }
  }
  const stateColorInfo = new Map()
  for (const name of stateColorNames) {
    const state = conditionColors[name]
    const colorEntries = flowerColorByName.get(name)
    let catalogId = null
    if (colorEntries && colorEntries.length === 1) {
      catalogId = colorEntries[0].id
    } else {
      const hits = catalogByName.get(name) ?? []
      if (hits.length === 1) catalogId = hits[0].id
    }
    if (!catalogId) {
      fail('states', `状态花色「${name}」无法在 flowers.colors / catalog 中唯一确定`)
    }
    const entry = entries[catalogId]
    if (!entry) fail('states', `状态花色「${name}」（${catalogId}）缺少 locations.entries 条件`)
    if (entry.condition?.kind !== 'island-state' || entry.condition?.value !== state) {
      fail(
        'states',
        `状态归属矛盾：${name} 在 conditions.colors 为 ${state}，locations 条件为 ${JSON.stringify(entry.condition)}`,
      )
    }
    const locationIslands = expectArray(entry.islands, `locations.entries.${catalogId}.islands`)
    const islandIds = new Set()
    for (const island of locationIslands) {
      const key = `${island.zone}|${island.name}`
      const id = islandByKey.get(key)
      if (!id) fail('states', `locations.entries.${catalogId} 引用了未知岛屿 ${key}`)
      islandIds.add(id)
    }
    stateColorInfo.set(name, { state, catalogId, islandIds })
  }

  const overrides = source.itemOverrides
  for (const [token, override] of Object.entries(overrides)) {
    if ('catalogId' in override && !catalogById.has(override.catalogId)) {
      fail('inputs', `itemOverrides.${token}.catalogId 不存在：${override.catalogId}`)
    }
  }

  return {
    zones,
    catalogById,
    catalogByName,
    familyByName,
    stateColorInfo,
    overrides,
  }
}

function classifyCatalogItem(item, where, { via = 'catalog' } = {}) {
  const key = `${item.category}/${item.subcategory}`
  const category = CATEGORY_BY_FACT[key]
  if (!category) {
    fail(
      'classify',
      `无法归类图鉴物品「${item.name}」（${item.id}，${key}${via === 'family' ? '，花族展开' : ''}，${where}），请在 itemOverrides 显式指定分类`,
    )
  }
  return category
}

export function buildStarseaData(input, { log: logEvent = () => {} } = {}) {
  const { source, islands, catalog, flowers, conditions, locations } = input
  const { sections } = validateSource(source)
  const {
    zones: rawZones,
    catalogById,
    catalogByName,
    familyByName,
    stateColorInfo,
    overrides,
  } = validateInputs({ islands, catalog, flowers, conditions, locations, source })

  const sourceZones = new Map(source.zones.map((zone) => [zone.id, zone]))

  for (const zone of source.zones) {
    for (const common of zone.common) {
      if (stateColorInfo.has(common)) {
        fail('states', `通用产出「${common}」同时是状态锁定花色，不能出现在 zones.${zone.id}.common`)
      }
    }
  }

  const resolveToken = (token, where) => {
    const override = overrides[token]
    const hits = catalogByName.get(token)

    // 1. 图鉴精确名称（同名条目可用 itemOverrides.catalogId 消歧）
    if (hits && hits.length > 0) {
      let item = null
      if (override && 'catalogId' in override) {
        item = catalogById.get(override.catalogId)
        if (hits.length > 1 && item.name !== token) {
          fail('resolve', `图鉴中「${token}」有多个同名条目，itemOverrides 必须指向同名条目（${where}）`)
        }
      } else if (hits.length > 1) {
        fail(
          'resolve',
          `图鉴中「${token}」有多个同名条目（${hits.map((hit) => hit.id).join('、')}），请在 itemOverrides 指定 catalogId（${where}）`,
        )
      } else {
        item = hits[0]
      }
      const category = override?.category ?? classifyCatalogItem(item, where)
      return [{ name: item.name, category, catalogId: item.id, via: 'direct' }]
    }

    // 2. 花族名展开为基础花色
    const family = familyByName.get(token)
    if (family) {
      return family.tiers.base.map((colorId) => {
        const item = catalogById.get(colorId)
        const category = classifyCatalogItem(item, where, { via: 'family' })
        return { name: item.name, category, catalogId: item.id, via: 'family' }
      })
    }

    // 3. 显式覆盖
    if (override) {
      if ('catalogId' in override) {
        const item = catalogById.get(override.catalogId)
        const category = override.category ?? classifyCatalogItem(item, where)
        return [{ name: item.name, category, catalogId: item.id, via: 'override' }]
      }
      return [{ name: token, category: override.category, via: 'override' }]
    }

    fail('resolve', `无法解析星屿产出「${token}」（${where}），请补充图鉴名、花族名或 itemOverrides`)
  }

  const rawZonesById = new Map(rawZones.map((zone) => [zone.id, zone]))
  const islandById = new Map()
  for (const zone of rawZones) {
    for (const island of zone.islands) islandById.set(island.id, island)
  }

  const counters = { raw: 0, direct: 0, family: 0, overrides: 0, familyItems: 0 }
  const commonRemoved = new Map()
  for (const zone of source.zones) {
    for (const common of zone.common) {
      if (!commonRemoved.has(common)) commonRemoved.set(common, new Set())
    }
  }

  const outputZones = []
  let rawYields = 0
  let baseItems = 0
  let islandCount = 0

  for (const rawZone of rawZones) {
    const sourceZone = sourceZones.get(rawZone.id)
    const commonSet = new Set(sourceZone.common)
    const rawIslandsById = rawZonesById.get(rawZone.id).islands.reduce((map, island) => {
      map.set(island.id, island)
      return map
    }, new Map())
    const sourceIslandNotes = new Map((sourceZone.islands ?? []).map((entry) => [entry.id, entry.unlockNote]))
    for (const islandId of sourceIslandNotes.keys()) {
      if (!islandById.has(islandId)) fail('inputs', `zones.${sourceZone.id}.islands 引用了未知岛屿 ${islandId}`)
      if (!rawIslandsById.has(islandId)) {
        fail('inputs', `zones.${sourceZone.id}.islands 引用了其他区域的岛屿 ${islandId}`)
      }
    }

    const islandsOut = []
    for (const rawIsland of rawIslandsById.values()) {
      islandCount += 1
      const base = new Map()
      const rich = new Map()
      const bounty = new Map()
      const layers = { rich, bounty }

      const validateLayerPlacement = (name, layer, where) => {
        const stateInfo = stateColorInfo.get(name)
        if (stateInfo) {
          if (stateInfo.state !== layer) {
            fail(
              'states',
              `状态归属矛盾：${name} 为 ${stateInfo.state} 限定，不能放在 ${layer} 层（${where}）`,
            )
          }
          if (!stateInfo.islandIds.has(rawIsland.id)) {
            fail(
              'states',
              `状态归属矛盾：状态花色「${name}」（${stateInfo.state}）不能进入 ${rawIsland.id} 的 ${layer} 追加层，locations 条件岛未包含该岛`,
            )
          }
        }
        if (commonSet.has(name)) {
          fail('states', `通用产出「${name}」不能出现在 ${rawIsland.id} 的 ${layer} 追加层（${where}）`)
        }
      }

      const addToLayer = (map, resolved, layer, where) => {
        validateLayerPlacement(resolved.name, layer, where)
        if (map.has(resolved.name)) return
        const item = { name: resolved.name, category: resolved.category }
        if (resolved.catalogId) item.catalogId = resolved.catalogId
        item.state = layer
        map.set(resolved.name, item)
      }

      for (const token of rawIsland.yields) {
        counters.raw += 1
        rawYields += 1
        const where = `${rawIsland.id}`
        const resolved = resolveToken(token, where)
        const via = resolved[0].via
        if (via === 'family') {
          counters.family += 1
          counters.familyItems += resolved.length
        } else if (via === 'override') {
          counters.overrides += 1
        } else {
          counters.direct += 1
        }
        for (const item of resolved) {
          const stateInfo = stateColorInfo.get(item.name)
          if (stateInfo) {
            if (!stateInfo.islandIds.has(rawIsland.id)) {
              fail(
                'states',
                `状态花色「${item.name}」（${stateInfo.state}）出现在 ${rawIsland.id}，但 locations 条件岛未包含该岛`,
              )
            }
            addToLayer(layers[stateInfo.state], item, stateInfo.state, rawIsland.id)
            continue
          }
          if (commonSet.has(item.name)) {
            commonRemoved.get(item.name)?.add(rawIsland.id)
            continue
          }
          if (base.has(item.name)) continue
          const outItem = { name: item.name, category: item.category }
          if (item.catalogId) outItem.catalogId = item.catalogId
          base.set(item.name, outItem)
        }
      }

      // Optional pre-declared additions in the raw island input are validated
      // too: a normal yield listed as an addition is a direct contradiction.
      const rawAdditions = rawIsland.additions ?? {}
      for (const layerKey of LAYER_KEYS) {
        for (const token of rawAdditions[layerKey] ?? []) {
          const resolved = resolveToken(token, `${rawIsland.id}.additions.${layerKey}`)
          for (const item of resolved) {
            addToLayer(layers[layerKey], item, layerKey, rawIsland.id)
          }
        }
      }

      // 追加层也要重新校验，防止绕过 addToLayer 的入口留下错误归属。
      for (const layerKey of LAYER_KEYS) {
        for (const name of layers[layerKey].keys()) {
          validateLayerPlacement(name, layerKey, `${rawIsland.id}.additions.${layerKey}`)
        }
      }

      for (const name of base.keys()) {
        if (rich.has(name) || bounty.has(name)) {
          fail('states', `物品「${name}」在 ${rawIsland.id} 同时出现在 base 与 additions`)
        }
        if (stateColorInfo.has(name)) {
          fail('states', `状态锁定花色「${name}」不能留在 ${rawIsland.id} 的 base`)
        }
        if (commonSet.has(name)) {
          fail('states', `通用产出「${name}」不能留在 ${rawIsland.id} 的 base`)
        }
      }
      for (const name of rich.keys()) {
        if (bounty.has(name)) {
          fail('states', `物品「${name}」在 ${rawIsland.id} 同时出现在 rich 与 bounty 追加层`)
        }
      }

      baseItems += base.size
      const islandOut = {
        id: rawIsland.id,
        no: rawIsland.no,
        name: rawIsland.name,
      }
      const unlockNote = sourceIslandNotes.get(rawIsland.id)
      if (unlockNote) islandOut.unlockNote = unlockNote
      islandOut.base = [...base.values()]
      islandOut.additions = { rich: [...rich.values()], bounty: [...bounty.values()] }
      islandsOut.push(islandOut)
    }

    outputZones.push({
      id: sourceZone.id,
      name: sourceZone.name,
      code: sourceZone.code,
      common: [...sourceZone.common],
      commonNote: sourceZone.commonNote,
      unlockNote: sourceZone.unlockNote,
      islands: islandsOut,
    })
  }

  if (counters.direct + counters.family + counters.overrides !== rawYields) {
    fail(
      'stats',
      `解析归属数量不一致：direct=${counters.direct} family=${counters.family} overrides=${counters.overrides} raw=${rawYields}`,
    )
  }

  const placementCounts = new Map()
  for (const zone of outputZones) {
    for (const island of zone.islands) {
      for (const layer of LAYER_KEYS) {
        for (const item of island.additions[layer]) {
          if (!placementCounts.has(item.name)) placementCounts.set(item.name, new Set())
          placementCounts.get(item.name).add(island.id)
        }
      }
    }
  }

  const stateRich = [...stateColorInfo.values()].filter((info) => info.state === 'rich').length
  const stateBounty = [...stateColorInfo.values()].filter((info) => info.state === 'bounty').length

  const stats = {
    zones: outputZones.length,
    islands: islandCount,
    rawYields,
    baseItems,
    stateRich,
    stateBounty,
    stateColors: stateRich + stateBounty,
    sections: sections.length,
  }

  const snapshot = {
    version: source.version,
    generatedAt: new Date().toISOString(),
    sourceNote: source.sourceNote,
    sources: source.sources,
    stats,
    guide: source.guide,
    states: source.states,
    rates: source.rates,
    conflicts: source.conflicts,
    zones: outputZones,
  }

  logEvent('resolve', {
    raw: counters.raw,
    direct: counters.direct,
    family: counters.family,
    overrides: counters.overrides,
    familyItems: counters.familyItems,
  })
  for (const [name, info] of stateColorInfo) {
    logEvent('state', { color: name, state: info.state, islands: placementCounts.get(name)?.size ?? 0 })
  }
  for (const [name, removed] of commonRemoved) {
    logEvent('common', { remove: name, islands: removed.size })
  }

  return snapshot
}

async function readJson(relative) {
  try {
    return JSON.parse(await readFile(p(relative), 'utf8'))
  } catch (error) {
    fail('inputs', `读取 ${relative} 失败：${error.message}`)
  }
}

async function main() {
  const [islands, catalog, flowers, conditions, locations, source] = await Promise.all([
    readJson(ISLANDS),
    readJson(CATALOG),
    readJson(FLOWERS),
    readJson(CONDITIONS),
    readJson(LOCATIONS),
    readJson(SOURCE),
  ])
  log('inputs', {
    islands: ISLANDS,
    catalog: CATALOG,
    flowers: FLOWERS,
    conditions: CONDITIONS,
    locations: LOCATIONS,
    source: SOURCE,
    zones: Array.isArray(source?.zones) ? source.zones.length : 0,
  })

  const snapshot = buildStarseaData(
    { source, islands, catalog, flowers, conditions, locations },
    { log },
  )
  const text = `${JSON.stringify(snapshot, null, 2)}\n`
  try {
    await writeFile(p(OUT), text, 'utf8')
  } catch (error) {
    fail('write', `写入 ${OUT} 失败：${error.message}`)
  }
  log('done', {
    out: OUT,
    bytes: Buffer.byteLength(text),
    version: snapshot.version,
    zones: snapshot.stats.zones,
    islands: snapshot.stats.islands,
    rawYields: snapshot.stats.rawYields,
  })
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url
if (isMain) {
  try {
    await main()
  } catch (error) {
    const step = error instanceof BuildError ? error.step : 'internal'
    const message = String(error?.message ?? error).replace(/\s+/g, ' ').trim()
    console.error(`[build-starsea] failed step=${step} message=${message}`)
    process.exitCode = 1
  }
}
