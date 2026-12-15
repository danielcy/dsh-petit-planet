/**
 * Optional 烹饪原料 index shared by the 图鉴 snapshot.
 *
 * `data/recipes.json` is a build artifact (`tools/build-recipes.mjs`) built from
 * the vendored BWIKI 公测 snapshot (`data/recipes.source.json`). It maps a
 * catalog dish id to its slots (with quality requirements and alternatives),
 * plus 体力恢复 / 食用效果 / 菜谱获得途径.
 *
 * The catalog snapshot stays byte-for-byte what its builder produced; this
 * module only reads the index and lets the store attach it on load.
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** @type {string[]} */
export const RECIPE_CANDIDATES = ['../../data/recipes.json', '../data/recipes.json'].map(
  (relative) => fileURLToPath(new URL(relative, import.meta.url)),
)

/**
 * Read the optional 烹饪原料 index. A missing file is normal (older installs),
 * but a malformed one must not silently drop the data: the caller still loads
 * its snapshot, and the failure is treated as "no recipes".
 *
 * @param {string[]} paths
 * @returns {Promise<{entries: Record<string, any>, note?: string, count: number, byteLength: number} | null>}
 */
export async function readRecipes(paths) {
  for (const path of paths) {
    try {
      const buffer = await readFile(path)
      const payload = JSON.parse(buffer.toString('utf8'))
      const entries = payload && typeof payload.entries === 'object' ? payload.entries : {}
      return {
        entries,
        note: typeof payload?.note === 'string' ? payload.note : undefined,
        count: Object.keys(entries).length,
        byteLength: buffer.byteLength,
      }
    } catch (error) {
      if (error?.code === 'ENOENT') continue
      return null
    }
  }
  return null
}

/** @param {any} fact */
function hasFactLabel(item, label) {
  return Array.isArray(item.facts) && item.facts.some((fact) => fact?.label === label)
}

/**
 * Attach `recipe` to every dish whose id has an entry, and append the extra
 * BWIKI facts (体力恢复 / 食用效果 / 菜谱获得途径) when present. Returns how
 * many items were merged so the caller can log the coverage.
 *
 * @template {{id?: string, recipe?: any, facts?: any[]}} T
 * @param {T[]} items
 * @param {{entries: Record<string, any>, note?: string} | null} recipes
 * @returns {number}
 */
export function attachRecipes(items, recipes) {
  if (!recipes || !Array.isArray(items)) return 0
  let merged = 0
  for (const item of items) {
    const entry = item && recipes.entries[item.id]
    if (!entry) continue
    item.recipe = { slots: Array.isArray(entry.slots) ? entry.slots : [] }

    const extra = [
      ['体力恢复', entry.stamina],
      ['食用效果', entry.effect],
      ['菜谱获得途径', entry.recipeSource],
    ]
    for (const [label, value] of extra) {
      if (value === null || value === undefined || value === '') continue
      if (hasFactLabel(item, label)) continue
      if (!Array.isArray(item.facts)) item.facts = []
      item.facts.push({ label, value: String(value) })
    }
    merged += 1
  }
  return merged
}
