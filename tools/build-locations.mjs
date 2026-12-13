#!/usr/bin/env node
/**
 * Build the 分布 (where to collect) index for the codex snapshot.
 *
 * Inputs
 *   data/islands.source.json  36 星屿, each with the items that grow on it
 *   data/catalog.json         2186 entries (names + 区域标签 facts)
 *   data/flowers.json         93 花色 with their tiers (base colors are found,
 *                             hybrids are bred)
 *
 * Output
 *   data/locations.json       { entries: { [catalogId]: EntryLocation } }
 *
 * Only entries whose 获取方式 is a place (采集/捕虫/钓鱼/赶海) get island lists.
 * Shop/craft/gift entries are left alone: for them 获取方式 already answers
 * "where". Everything is a community snapshot, so the file carries its note.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const p = (relative) => fileURLToPath(new URL(relative, ROOT))

const ZONE_SEASON = { h84: '沐雪季' }

function log(event, fields = {}) {
  const tail = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
  console.log(`[build-locations] ${event}${tail ? ` ${tail}` : ''}`)
}

function factOf(item, label) {
  const hit = Array.isArray(item.facts) ? item.facts.find((f) => f && f.label === label) : undefined
  return hit ? String(hit.value ?? '') : ''
}

async function main() {
  const rawIslands = JSON.parse(await readFile(p('data/islands.source.json'), 'utf8'))
  const catalog = JSON.parse(await readFile(p('data/catalog.json'), 'utf8'))
  const flowers = JSON.parse(await readFile(p('data/flowers.json'), 'utf8'))
  const conditions = JSON.parse(await readFile(p('data/flower-conditions.source.json'), 'utf8'))

  const items = Array.isArray(catalog.items) ? catalog.items : []
  const byName = new Map()
  for (const item of items) {
    const key = String(item.name ?? '').trim()
    if (key === '') continue
    if (!byName.has(key)) byName.set(key, [])
    byName.get(key).push(item)
  }
  log('inputs', { items: items.length, families: flowers.families?.length ?? 0 })

  /** @type {Map<string, {regions:Set<string>, islands:Map<string,{name:string,zone:string,zoneName:string,code:string}>}>} */
  const acc = new Map()
  function take(itemId, island) {
    if (!acc.has(itemId)) acc.set(itemId, { regions: new Set(), islands: new Map() })
    const slot = acc.get(itemId)
    slot.regions.add(island.zoneName)
    slot.islands.set(island.id, {
      name: island.name,
      zone: island.zone,
      zoneName: island.zoneName,
      code: island.code,
    })
  }

  const familyByName = new Map()
  const colorById = new Map()
  for (const family of Array.isArray(flowers.families) ? flowers.families : []) {
    familyByName.set(family.name, family)
  }
  for (const color of Array.isArray(flowers.colors) ? flowers.colors : []) {
    if (color && color.id) colorById.set(color.id, color)
  }

  let exact = 0
  let viaFamily = 0
  for (const zone of rawIslands.zones) {
    const zoneName = zone.id === 'h84' ? '沐雪季' : zone.name
    for (const island of zone.islands) {
      const record = { ...island, zone: zone.id, zoneName, code: zone.code }
      for (const token of island.yields) {
        const hits = byName.get(String(token).trim()) ?? []
        for (const item of hits) {
          take(item.id, record)
          exact += 1
        }
        // A family name in a yield list means "this species grows here": its
        // three base colors are collectable, the hybrids are bred instead.
        const family = familyByName.get(String(token).trim())
        if (!family) continue
        for (const colorId of family.tiers?.base ?? []) {
          const color = colorById.get(colorId)
          if (!color) continue
          take(colorId, record)
          viaFamily += 1
        }
      }
    }
  }
  log('island.yields', { exact, viaFamily, entries: acc.size })

  // Flowers that grow on the home planet instead of the islets: their
  // 区域标签 already says which region, and the islet dataset never lists them.
  let planetFlowers = 0
  let shopFlowers = 0
  for (const family of familyByName.values()) {
    for (const colorId of family.tiers?.base ?? []) {
      if (acc.has(colorId)) continue
      const color = colorById.get(colorId)
      const item = items.find((entry) => entry.id === colorId)
      if (!color || !item) continue
      const label = factOf(item, '区域标签')
      const region = label.replace(/特产$/, '')
      if (label === '' || region === '' || label === '星屿特产') {
        acc.set(colorId, { regions: new Set(), islands: new Map(), note: '种子可在格连商店购买' })
        shopFlowers += 1
        continue
      }
      acc.set(colorId, { regions: new Set([region]), islands: new Map(), note: '星球花：种子在格连商店购买，第 3 个基础色在露卡树 13 级高山解锁' })
      planetFlowers += 1
    }
  }
  log('flowers.home', { planetFlowers, shopFlowers })

  // ---- 出现条件 -----------------------------------------------------------
  // Two different mechanisms, deliberately kept apart:
  //   * 稀有岛屿状态 (丰富之屿 / 丰饶之屿) only gates the base colours of the seven
  //     star-sea families; it is not a property of the island itself.
  //   * 季节 / 时段 / 天气 are creature facts already present in the snapshot.
  const seededFamily = new Map()
  for (const family of flowers.families ?? []) {
    for (const colorId of family.tiers?.base ?? []) seededFamily.set(colorId, family)
  }

  const conditionById = new Map()
  const seasonById = new Map()
  for (const [name, kind] of Object.entries(conditions.colors ?? {})) {
    const term = conditions.terms?.[kind]
    const item = byName.get(name)?.[0]
    if (!item) throw new Error(`条件花色「${name}」在图鉴里找不到`)
    if (!term) throw new Error(`未知条件类型 ${kind}`)
    conditionById.set(item.id, {
      kind: 'island-state',
      value: kind,
      label: term.label,
      badge: term.badge,
      hint: term.hint,
    })
  }
  for (const [familyName, season] of Object.entries(conditions.seasons ?? {})) {
    const family = (flowers.families ?? []).find((entry) => entry.name === familyName)
    if (!family) throw new Error(`季节限定花族「${familyName}」不存在`)
    const term = conditions.terms?.season ?? { label: season, badge: `${season}限定`, hint: '' }
    for (const colorId of family.tiers?.base ?? []) {
      seasonById.set(colorId, { value: season, label: term.label, badge: term.badge, hint: term.hint })
    }
  }

  const APPEARANCE_FACTS = {
    seasons: '活跃季节',
    times: '出没时间',
    weathers: '活跃天气',
  }
  function appearanceOf(item) {
    const appearance = {}
    for (const [key, label] of Object.entries(APPEARANCE_FACTS)) {
      const value = factOf(item, label)
      if (value === '') continue
      const parts = value
        .split(/[、,，/]/)
        .map((part) => part.trim())
        .filter(Boolean)
      if (parts.length > 0) appearance[key] = parts
    }
    return Object.keys(appearance).length > 0 ? appearance : null
  }

  // Universal islet materials: listing 36 islands for 树胶 helps nobody, so the
  // entry just says "every islet" and keeps no island list.
  const entries = {}
  let universal = 0
  for (const [id, slot] of acc.entries()) {
    const islands = [...slot.islands.values()]
    const regions = [...slot.regions]
    if (islands.length >= 24) {
      entries[id] = {
        regions,
        islands: [],
        note: '所有星屿通用产出',
        universal: true,
      }
      universal += 1
      continue
    }
    entries[id] = { regions, islands }
    if (slot.note) entries[id].note = slot.note
  }

  // Attach appearance conditions to every entry that carries them (creatures
  // already declare 季节/时段/天气 in their facts), then the flower-only gates.
  let appearance = 0
  for (const item of items) {
    const found = appearanceOf(item)
    if (!found) continue
    if (!entries[item.id]) entries[item.id] = { regions: [], islands: [] }
    entries[item.id].appearance = found
    appearance += 1
  }

  let conditioned = 0
  let seasonal = 0
  for (const [id, condition] of conditionById) {
    if (!entries[id]) entries[id] = { regions: [], islands: [] }
    entries[id].condition = condition
    conditioned += 1
  }
  for (const [id, season] of seasonById) {
    if (!entries[id]) entries[id] = { regions: [], islands: [] }
    entries[id].season = season
    seasonal += 1
  }
  log('conditions', { appearance, conditioned, seasonal })

  const byCategory = {}
  for (const item of items) {
    if (!entries[item.id]) continue
    const key = `${item.category}/${item.subcategory}`
    byCategory[key] = (byCategory[key] ?? 0) + 1
  }

  const payload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    sourceNote: rawIslands.sourceNote,
    sources: rawIslands.sources,
    note: '分布数据来自社区整理的星屿产出快照，不是官方实时数据；版本差异以游戏内为准。',
    conditionsNote: conditions.note,
    stats: {
      entries: Object.keys(entries).length,
      universal,
      appearance,
      conditioned,
      seasonal,
      byCategory,
    },
    entries,
  }
  await writeFile(p('data/locations.json'), `${JSON.stringify(payload, null, 1)}\n`, 'utf8')
  log('done', { entries: Object.keys(entries).length, universal, bytes: JSON.stringify(payload).length })
}

main().catch((error) => {
  console.error(`[build-locations] failed: ${error?.message ?? error}`)
  process.exitCode = 1
})
