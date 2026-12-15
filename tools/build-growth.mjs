#!/usr/bin/env node
/**
 * Build the 生长过程 (how a flower gets from seed to the picked bloom) index.
 *
 * Inputs
 *   data/growth.source.json  family -> source type / maturity days / stage set
 *   data/flowers.json        93 花色 with tier (base / blue / purple / gold)
 *   data/catalog.json        2382 entries; flower entries are the picked item
 *
 * Output
 *   data/growth.json         { entries: { [catalogId]: FlowerGrowth } }
 *
 * The catalog entry for a flower is the *picked* bloom, not the plant: every
 * flower goes 种子/花苞 -> 花株 -> 采摘. Hybrid colours skip the seed stages and
 * mature one day faster than the base colour they came from.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)
const p = (relative) => fileURLToPath(new URL(relative, ROOT))

function log(event, fields = {}) {
  const tail = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
  console.log(`[build-growth] ${event}${tail ? ` ${tail}` : ''}`)
}

const REQUIRED_STAGES = ['seed', 'islet', 'hybrid']

async function main() {
  const source = JSON.parse(await readFile(p('data/growth.source.json'), 'utf8'))
  const flowers = JSON.parse(await readFile(p('data/flowers.json'), 'utf8'))
  const catalog = JSON.parse(await readFile(p('data/catalog.json'), 'utf8'))

  const families = Array.isArray(flowers.families) ? flowers.families : []
  const colors = Array.isArray(flowers.colors) ? flowers.colors : []
  const items = Array.isArray(catalog.items) ? catalog.items : []
  log('inputs', { families: families.length, colors: colors.length, items: items.length })

  for (const stage of REQUIRED_STAGES) {
    if (!Array.isArray(source.stages?.[stage]) || source.stages[stage].length === 0) {
      throw new Error(`growth.source.json 缺少 stages.${stage}`)
    }
  }

  const familyById = new Map(families.map((family) => [family.id, family]))
  const itemIds = new Set(items.map((item) => item.id))
  const catalogNames = new Map(items.map((item) => [item.id, item.name]))

  /** @type {Record<string, any>} */
  const entries = {}
  let seed = 0
  let islet = 0
  let hybrid = 0
  const missing = []

  for (const color of colors) {
    const family = familyById.get(color.familyId)
    if (!family) {
      missing.push(color.id)
      continue
    }
    if (!itemIds.has(color.id)) {
      missing.push(color.id)
      continue
    }

    const isHybrid = color.tier !== 'base'
    const familyRule = source.families?.[family.id]
    const rule = isHybrid ? source.hybrid : familyRule
    if (!rule || !REQUIRED_STAGES.includes(rule.source)) {
      throw new Error(`花色 ${color.name} 缺少生长规则（family=${family.id} tier=${color.tier}）`)
    }

    const stages = source.stages[rule.source]
    entries[color.id] = {
      familyId: family.id,
      familyName: family.name,
      source: rule.source,
      maturityDays: rule.maturityDays,
      stages,
      harvest: source.harvest,
      origin: color.origin ?? null,
      note: rule.note ?? null,
    }
    if (rule.source === 'seed') seed += 1
    else if (rule.source === 'islet') islet += 1
    else hybrid += 1
  }

  if (missing.length > 0) {
    throw new Error(`有 ${missing.length} 个花色在图鉴里找不到对应条目：${missing.slice(0, 5).join(', ')}`)
  }
  if (seed + islet !== 42) {
    throw new Error(`基础色应为 42 个，实际 ${seed + islet}`)
  }
  if (hybrid !== 51) {
    throw new Error(`杂交色应为 51 个，实际 ${hybrid}`)
  }

  const output = {
    version: 1,
    generatedAt: new Date().toISOString(),
    note: source.note,
    sources: source.sources,
    harvest: source.harvest,
    stages: source.stages,
    stats: { entries: Object.keys(entries).length, seed, islet, hybrid, families: families.length },
    entries,
  }

  await writeFile(p('data/growth.json'), `${JSON.stringify(output, null, 2)}\n`, 'utf8')
  log('done', {
    entries: output.stats.entries,
    seed,
    islet,
    hybrid,
    sample: catalogNames.get(colors[0]?.id ?? '') ?? '-',
  })
}

await main()
