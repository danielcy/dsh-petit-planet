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
    stats: {
      entries: Object.keys(entries).length,
      universal,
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
