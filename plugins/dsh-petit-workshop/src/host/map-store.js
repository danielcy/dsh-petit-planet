/**
 * Workshop map storage: one opaque JSON document per DSH install, kept under
 * `$DSH_HOME/petit_workshop/`. Saves are serialized, written to a temp file in
 * the same directory, fsynced, backed up, and atomically renamed into place.
 * The host validates only the outer JSON object shape and size.
 */

import { open, copyFile, mkdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { MAX_MAP_BYTES } from './constants.js'
import { log as hostLog } from './log.js'

const SAVE_FILE = 'map.save.json'
const PREV_FILE = 'map.prev.json'

let tempCounter = 0

export class WorkshopMapError extends Error {
  /**
   * @param {'corrupt' | 'read_failed' | 'conflict' | 'too_large' | 'invalid' | 'write_failed'} code
   * @param {string} message
   * @param {{ currentRevision?: number }} [extra]
   */
  constructor(code, message, extra = {}) {
    super(message)
    this.name = 'WorkshopMapError'
    this.code = code
    if (extra.currentRevision !== undefined) this.currentRevision = extra.currentRevision
  }
}

/** @param {unknown} value */
function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false
  if (Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * @param {{ dir: string, maxBytes?: number, log?: { info: Function, warn: Function, error: Function } }} options
 */
export function createWorkshopMapStore({ dir, maxBytes = MAX_MAP_BYTES, log = hostLog }) {
  const savePath = join(dir, SAVE_FILE)
  const prevPath = join(dir, PREV_FILE)
  let chain = Promise.resolve()

  /**
   * Read the current file without emitting a map.load event.
   * @returns {Promise<{ document: any, revision: number, bytes: number, missing?: boolean }>}
   */
  async function readMap() {
    let raw
    try {
      raw = await readFile(savePath)
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return { document: null, revision: 0, bytes: 0, missing: true }
      }
      throw new WorkshopMapError('read_failed', '地图文件读取失败')
    }
    let parsed
    try {
      parsed = JSON.parse(raw.toString('utf8'))
    } catch {
      throw new WorkshopMapError('corrupt', '地图文件不是有效的 JSON')
    }
    if (
      !isPlainObject(parsed) ||
      !Number.isInteger(parsed.revision) ||
      parsed.revision < 0 ||
      !isPlainObject(parsed.document)
    ) {
      throw new WorkshopMapError('corrupt', '地图文件结构无效')
    }
    return { document: parsed.document, revision: parsed.revision, bytes: raw.length }
  }

  /** @param {Record<string, any>} fields */
  function logLoad(fields) {
    log.info('map.load', fields)
  }

  /**
   * Load the saved map. Absent file -> `{ document: null, revision: 0 }`.
   * Corruption returns a typed error and leaves the file untouched.
   */
  async function load() {
    try {
      const current = await readMap()
      if (current.missing) {
        logLoad({ outcome: 'empty', revision: 0, bytes: 0 })
        return { document: null, revision: 0 }
      }
      logLoad({ outcome: 'ok', revision: current.revision, bytes: current.bytes })
      return { document: current.document, revision: current.revision }
    } catch (error) {
      if (error instanceof WorkshopMapError && error.code === 'corrupt') {
        logLoad({ outcome: 'corrupt', revision: 0, bytes: 0 })
      } else if (error instanceof WorkshopMapError && error.code === 'read_failed') {
        logLoad({ outcome: 'read_failed', revision: 0, bytes: 0 })
      } else {
        logLoad({ outcome: 'read_failed', revision: 0, bytes: 0 })
      }
      throw error
    }
  }

  /** @param {string} reason @param {unknown} expectedRevision @param {number | null} currentRevision */
  function reject(reason, expectedRevision, currentRevision) {
    log.warn('map.save.rejected', { reason, expectedRevision, currentRevision })
    if (reason === 'conflict') {
      return new WorkshopMapError('conflict', '地图版本冲突', { currentRevision: currentRevision ?? 0 })
    }
    if (reason === 'too_large') return new WorkshopMapError('too_large', '地图文档超过大小上限')
    if (reason === 'invalid') return new WorkshopMapError('invalid', '地图文档必须是 JSON 对象')
    return new WorkshopMapError('write_failed', '地图保存失败')
  }

  /**
   * Serialized atomic save.
   * @param {{ expectedRevision: unknown, document: unknown }} input
   * @returns {Promise<{ revision: number, prevRevision: number, bytes: number, backupWritten: boolean }>}
   */
  async function save({ expectedRevision, document }) {
    if (!isPlainObject(document)) {
      throw reject('invalid', expectedRevision, null)
    }
    let serialized
    try {
      serialized = JSON.stringify(document)
    } catch {
      throw reject('invalid', expectedRevision, null)
    }
    if (typeof serialized !== 'string') {
      throw reject('invalid', expectedRevision, null)
    }
    const documentBytes = Buffer.byteLength(serialized, 'utf8')
    if (documentBytes > maxBytes) {
      throw reject('too_large', expectedRevision, null)
    }

    const run = async () => {
      let current
      try {
        current = await readMap()
      } catch (error) {
        const currentRevision =
          error instanceof WorkshopMapError && error.code === 'read_failed' ? null : null
        throw reject('write_failed', expectedRevision, currentRevision)
      }
      const currentRevision = current.missing ? 0 : current.revision
      if (expectedRevision !== currentRevision) {
        throw reject('conflict', expectedRevision, currentRevision)
      }

      const revision = currentRevision + 1
      const payload = JSON.stringify({ revision, document })
      const bytes = Buffer.byteLength(payload, 'utf8')
      const tempPath = join(dir, `.map.save.${process.pid}.${Date.now()}.${tempCounter++}.tmp`)
      let backupWritten = false
      try {
        await mkdir(dir, { recursive: true })
        const handle = await open(tempPath, 'wx', 0o600)
        try {
          await handle.writeFile(payload, 'utf8')
          await handle.sync()
        } finally {
          await handle.close()
        }
        if (!current.missing) {
          await copyFile(savePath, prevPath)
          backupWritten = true
        }
        await rename(tempPath, savePath)
      } catch {
        await rm(tempPath, { force: true }).catch(() => {})
        throw reject('write_failed', expectedRevision, currentRevision)
      }

      log.info('map.save.accepted', {
        revision,
        prevRevision: currentRevision,
        bytes,
        backupWritten,
      })
      return { revision, prevRevision: currentRevision, bytes, backupWritten }
    }

    const result = chain.then(run)
    chain = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  return { load, save, dir, savePath, prevPath, maxBytes }
}
