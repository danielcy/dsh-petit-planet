/**
 * Workshop map storage: one opaque JSON document per DSH install, kept under
 * `$DSH_HOME/petit_workshop/`. Saves are serialized, written to a temp file in
 * the same directory, fsynced, backed up, and atomically renamed into place.
 * The host validates only the outer JSON object shape and size.
 */

import { constants as fsConstants } from 'node:fs'
import { open, copyFile, mkdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { MAX_MAP_BYTES } from './constants.js'
import { log as hostLog } from './log.js'

const SAVE_FILE = 'map.save.json'
const PREV_FILE = 'map.prev.json'
const CORRUPT_PREFIX = 'map.save.corrupt-'

let tempCounter = 0

export class WorkshopMapError extends Error {
  /**
   * @param {'corrupt' | 'read_failed' | 'conflict' | 'too_large' | 'invalid' | 'write_failed' | 'no_backup'} code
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

  /** @param {string} path */
  async function readEnvelope(path) {
    let raw
    try {
      raw = await readFile(path)
    } catch (error) {
      if (error?.code === 'ENOENT') return null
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
    return { document: parsed.document, revision: parsed.revision, bytes: raw.length, raw }
  }

  /**
   * Read the current file without emitting a map.load event.
   * @returns {Promise<{ document: any, revision: number, bytes: number, missing?: boolean }>}
   */
  async function readMap() {
    const current = await readEnvelope(savePath)
    if (current === null) return { document: null, revision: 0, bytes: 0, missing: true }
    return current
  }

  /** @param {Record<string, any>} fields */
  function logLoad(fields) {
    if (fields.outcome === 'corrupt') log.warn('map.load', fields)
    else if (fields.outcome === 'read_failed') log.error('map.load', fields)
    else log.info('map.load', fields)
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
      const outcome =
        error instanceof WorkshopMapError && error.code === 'corrupt' ? 'corrupt' : 'read_failed'
      logLoad({ outcome, revision: 0, bytes: 0 })
      throw error
    }
  }

  /** @param {string} reason @param {unknown} expectedRevision @param {number | null} currentRevision */
  function reject(reason, expectedRevision, currentRevision) {
    const write = reason === 'write_failed' ? log.error : log.warn
    const safeExpected =
      expectedRevision === null ||
      expectedRevision === undefined ||
      typeof expectedRevision === 'number' ||
      typeof expectedRevision === 'string' ||
      typeof expectedRevision === 'boolean'
        ? expectedRevision
        : typeof expectedRevision
    write('map.save.rejected', { reason, expectedRevision: safeExpected, currentRevision })
    if (reason === 'conflict') {
      return new WorkshopMapError('conflict', '地图版本冲突', { currentRevision: currentRevision ?? 0 })
    }
    if (reason === 'too_large') return new WorkshopMapError('too_large', '地图文档超过大小上限')
    if (reason === 'invalid') return new WorkshopMapError('invalid', '地图文档必须是 JSON 对象')
    if (reason === 'invalid_revision') return new WorkshopMapError('invalid', '地图修订号无效')
    if (reason === 'no_backup') return new WorkshopMapError('no_backup', '没有可恢复的上一版地图备份')
    return new WorkshopMapError('write_failed', '地图保存失败')
  }

  /**
   * Serialized atomic save.
   * @param {{ expectedRevision: unknown, document: unknown }} input
   * @returns {Promise<{ revision: number, prevRevision: number, bytes: number, backupWritten: boolean }>}
   */
  async function save({ expectedRevision, document }) {
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
      throw reject('invalid_revision', expectedRevision, null)
    }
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
      } catch {
        throw reject('write_failed', expectedRevision, null)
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

  /** True when `map.prev.json` exists and is a valid save envelope. */
  async function backupAvailable() {
    try {
      return (await readEnvelope(prevPath)) !== null
    } catch {
      return false
    }
  }

  /**
   * Restore the previous map version after the current file was found corrupt.
   * The corrupt file is never overwritten in place: it is first copied to a
   * timestamped `map.save.corrupt-*.json` sibling, then the backup envelope is
   * written atomically as the new current map. Revision and backup semantics
   * stay intact: the restored revision is the backup's own revision, and the
   * next save moves it to `map.prev.json` as usual.
   * @returns {Promise<{ revision: number, preserved: string | null }>}
   */
  async function restoreBackup() {
    const run = async () => {
      let backup
      try {
        backup = await readEnvelope(prevPath)
      } catch (error) {
        if (error instanceof WorkshopMapError && error.code === 'read_failed') {
          throw error
        }
        backup = null
      }
      if (backup === null) {
        log.warn('map.restore.rejected', { reason: 'no_backup' })
        throw new WorkshopMapError('no_backup', '没有可恢复的上一版地图备份')
      }

      let currentRaw = null
      try {
        await readFile(savePath)
        currentRaw = true
      } catch (error) {
        if (error?.code !== 'ENOENT') {
          log.error('map.restore.rejected', { reason: 'read_failed' })
          throw new WorkshopMapError('read_failed', '地图文件读取失败')
        }
      }

      let preserved = null
      let tempPath = null
      try {
        await mkdir(dir, { recursive: true })
        if (currentRaw !== null) {
          const stamp = new Date().toISOString().replace(/[:.]/g, '-')
          const name = `${CORRUPT_PREFIX}${stamp}-${process.pid}-${tempCounter++}.json`
          // COPYFILE_EXCL guarantees an existing preserved copy is never
          // overwritten by a later restore.
          await copyFile(savePath, join(dir, name), fsConstants.COPYFILE_EXCL)
          preserved = name
        }
        const revision = backup.revision
        const payload = JSON.stringify({ revision, document: backup.document })
        tempPath = join(dir, `.map.restore.${process.pid}.${Date.now()}.${tempCounter++}.tmp`)
        const handle = await open(tempPath, 'wx', 0o600)
        try {
          await handle.writeFile(payload, 'utf8')
          await handle.sync()
        } finally {
          await handle.close()
        }
        await rename(tempPath, savePath)
        log.info('map.restore.accepted', { revision, preserved })
        return { revision, preserved }
      } catch (error) {
        if (tempPath !== null) await rm(tempPath, { force: true }).catch(() => {})
        if (error instanceof WorkshopMapError) throw error
        log.error('map.restore.rejected', { reason: 'write_failed' })
        throw new WorkshopMapError('write_failed', '地图恢复失败')
      }
    }

    const result = chain.then(run)
    chain = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  return { load, save, restoreBackup, backupAvailable, dir, savePath, prevPath, maxBytes }
}
