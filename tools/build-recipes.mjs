#!/usr/bin/env node
/**
 * Build the 烹饪原料 index (data/recipes.json) from the vendored BWIKI snapshot.
 *
 * Inputs
 *   data/recipes.source.json  BWIKI 公测图鉴的料理表（配方、体力、效果、菜谱来源）
 *   data/catalog.json         2186 entries; 菜肴 entries supply the catalog ids
 *
 * Output
 *   data/recipes.json         { entries: { [catalogId]: { slots, stamina, effect, recipeSource } } }
 *
 * 配方原文形如 `紫色水果*1、小麦*1`、`水果/鲜花*1`：
 *   - `*N` 是槽位份数，按 N 份拆成多个槽位（现有数据恒为 1）；
 *   - `/` 表示同一槽位任选其一（`水果/鲜花`）；
 *   - 材料前的品质词（紫色 / 金色 / 蓝色 / 绿色 / 红色 / 黄色 / 白色 / 幻彩）
 *     既是展示文案的一部分，也是胶囊描边颜色的依据。
 *
 * 8 道「奇迹盛宴」在 BWIKI 里没有固定配方（recipe 为空），产出时 slots 为空数组，
 * 图鉴与工具据此隐藏「烹饪原料」区块。
 */

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const p = (relative) => path.join(REPO_ROOT, relative)
const SOURCE_REL = 'data/recipes.source.json'
const CATALOG_REL = 'data/catalog.json'
const OUTPUT_REL = 'data/recipes.json'

const QUALITY_PREFIX = /^(幻彩|金色|紫色|蓝色|绿色|红色|黄色|白色)/

function log(event, fields = {}) {
  const tail = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
  console.log(`[build-recipes] ${event}${tail ? ` ${tail}` : ''}`)
}

/**
 * Parse one BWIKI recipe cell into display-ready slots.
 * Unknown shapes are kept verbatim in `text` so nothing is silently dropped.
 *
 * @param {unknown} text
 * @returns {{ text: string, quality: string | null, names: string[] }[]}
 */
export function parseRecipeSlots(text) {
  const raw = typeof text === 'string' ? text.trim() : ''
  if (raw === '') return []

  /** @type {{ text: string, quality: string | null, names: string[] }[]} */
  const slots = []
  for (const part of raw.split('、')) {
    const token = part.trim()
    if (token === '') continue

    let base = token
    let count = 1
    const starAt = token.lastIndexOf('*')
    if (starAt > 0) {
      const suffix = token.slice(starAt + 1).trim()
      if (/^\d+$/.test(suffix)) {
        base = token.slice(0, starAt).trim()
        count = Math.max(1, Number(suffix))
      }
    }

    const alternatives = base.split('/').map((piece) => piece.trim()).filter(Boolean)
    const names = []
    const qualities = []
    for (const alternative of alternatives) {
      const qualityMatch = QUALITY_PREFIX.exec(alternative)
      const quality = qualityMatch ? qualityMatch[1] : null
      const name = qualityMatch ? alternative.slice(qualityMatch[0].length).trim() : alternative
      if (quality !== null) qualities.push(quality)
      if (name !== '') names.push(name)
    }
    const uniqueQualities = [...new Set(qualities)]
    const quality =
      uniqueQualities.length === 1 && qualities.length === alternatives.length ? uniqueQualities[0] : null

    for (let index = 0; index < count; index += 1) {
      slots.push({ text: base, quality, names })
    }
  }
  return slots
}

/**
 * @param {object} options
 * @param {any} options.source   parsed data/recipes.source.json
 * @param {any} options.catalog  parsed data/catalog.json
 * @param {Date} [options.now]
 */
export function buildRecipes({ source, catalog, now = new Date() }) {
  const sourceItems = Array.isArray(source?.items) ? source.items : []
  const dishes = (Array.isArray(catalog?.items) ? catalog.items : []).filter(
    (item) => item?.category === '菜肴',
  )

  /** @type {Map<string, any>} */
  const byName = new Map()
  for (const item of sourceItems) {
    const name = typeof item?.name === 'string' ? item.name.trim() : ''
    if (name === '') continue
    if (byName.has(name)) throw new Error(`recipes.source.json 出现重复菜名：${name}`)
    byName.set(name, item)
  }

  /** @type {Record<string, any>} */
  const entries = {}
  const missing = []
  let withRecipe = 0
  let slotTotal = 0
  let withStamina = 0
  let withEffect = 0
  let withRecipeSource = 0

  for (const dish of dishes) {
    const matched = byName.get(dish.name)
    if (!matched) {
      missing.push(dish.name)
      continue
    }
    const slots = parseRecipeSlots(matched.recipe)
    const stamina = Number.isFinite(matched.stamina) && matched.stamina > 0 ? matched.stamina : null
    const effect = typeof matched.effect === 'string' && matched.effect.trim() !== '' ? matched.effect.trim() : null
    const recipeSource =
      typeof matched.recipeSource === 'string' && matched.recipeSource.trim() !== ''
        ? matched.recipeSource.trim()
        : null

    entries[dish.id] = { slots, stamina, effect, recipeSource }
    if (slots.length > 0) withRecipe += 1
    slotTotal += slots.length
    if (stamina !== null) withStamina += 1
    if (effect !== null) withEffect += 1
    if (recipeSource !== null) withRecipeSource += 1
  }

  if (missing.length > 0) {
    throw new Error(`有 ${missing.length} 道菜在 BWIKI 快照里找不到：${missing.slice(0, 8).join('、')}`)
  }

  return {
    version: 1,
    generatedAt: now.toISOString(),
    note: typeof source?.note === 'string' ? source.note : undefined,
    source: {
      name: source?.source ?? 'BWIKI',
      url: source?.url,
      fetchedAt: source?.fetchedAt,
    },
    stats: {
      entries: dishes.length,
      withRecipe,
      slots: slotTotal,
      withStamina,
      withEffect,
      withRecipeSource,
    },
    entries,
  }
}

async function main() {
  const startedAt = Date.now()
  const source = JSON.parse(await readFile(p(SOURCE_REL), 'utf8'))
  const catalog = JSON.parse(await readFile(p(CATALOG_REL), 'utf8'))
  const snapshot = buildRecipes({ source, catalog })
  const json = `${JSON.stringify(snapshot, null, 2)}\n`
  await writeFile(p(OUTPUT_REL), json, 'utf8')
  log('done', { ...snapshot.stats, bytes: Buffer.byteLength(json, 'utf8'), ms: Date.now() - startedAt })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main()
  } catch (error) {
    log('build.failed', { reason: error?.message ?? String(error) })
    console.error(`[build-recipes] build failed: ${error?.message ?? error}`)
    process.exitCode = 1
  }
}
