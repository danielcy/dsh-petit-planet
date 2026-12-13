/**
 * Optional 分布 index shared by the 图鉴 and 鲜花杂交 snapshots.
 *
 * `data/locations.json` is a build artifact (`tools/build-locations.mjs`) that
 * maps a catalog id to the zones/islands where it can be collected. Both the
 * codex snapshot and the flower snapshot stay byte-for-byte what their own
 * builders produced; this module only reads the index and lets each store
 * attach it on load.
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** @type {string[]} */
export const LOCATION_CANDIDATES = ['../../data/locations.json', '../data/locations.json'].map(
  (relative) => fileURLToPath(new URL(relative, import.meta.url)),
)

/**
 * Read the optional 分布 index. A missing file is normal (older installs), but
 * a malformed one must not silently drop the data: the caller still loads its
 * snapshot, and the failure is treated as "no locations".
 *
 * @param {string[]} paths
 * @returns {Promise<{entries: Record<string, any>, note?: string, count: number, byteLength: number} | null>}
 */
export async function readLocations(paths) {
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

/**
 * Attach `locations` to every item whose id has an entry. Returns how many were
 * merged so the caller can log the coverage.
 *
 * @template {{id?: string, locations?: any}} T
 * @param {T[]} items
 * @param {{entries: Record<string, any>, note?: string} | null} locations
 * @returns {number}
 */
export function attachLocations(items, locations) {
  if (!locations || !Array.isArray(items)) return 0
  let merged = 0
  for (const item of items) {
    const entry = item && locations.entries[item.id]
    if (!entry) continue
    item.locations = entry
    merged += 1
  }
  return merged
}
