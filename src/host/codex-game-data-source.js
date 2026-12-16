/**
 * Loads the fixed game-data files used for item id resolution and fallback
 * facts during a local refresh. Data is read from the public planet_wiki
 * repository; tests inject a fake fetch and never touch the network.
 */

import { log as hostLog } from './log.js'

export const PLANET_WIKI_RAW_BASE = 'https://raw.githubusercontent.com/jesongit/planet_wiki/main/public/data/'
export const PLANET_WIKI_USER_AGENT = 'dsh-petit-planet/0.1 (codex refresh)'
const GAME_FILES = ['gardening.json', 'materials.json', 'meta.json', 'codex.json']

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export class CodexGameDataSourceError extends Error {
  /**
   * @param {'network'|'timeout'|'upstream'|'malformed'|'config'} kind
   * @param {string} message
   * @param {{ status?: number, file?: string, cause?: unknown }} [details]
   */
  constructor(kind, message, details = {}) {
    super(message)
    this.name = 'CodexGameDataSourceError'
    this.kind = kind
    this.status = details.status
    this.file = details.file
    if (details.cause !== undefined) this.cause = details.cause
  }
}

function validGardening(value) {
  return value && typeof value === 'object'
    && Array.isArray(value.crops)
    && Array.isArray(value.chains)
    && Array.isArray(value.flowers)
    && Array.isArray(value.fertilizers)
    && value.gathering !== undefined
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {() => number} [options.now]
 * @param {string} [options.baseUrl]
 * @param {number} [options.timeoutMs]
 * @param {number} [options.retries]
 * @param {number} [options.retryDelayMs]
 * @param {object} [options.log]
 */
export function createCodexGameDataSource({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  baseUrl = PLANET_WIKI_RAW_BASE,
  timeoutMs = 15_000,
  retries = 1,
  retryDelayMs = 800,
  log = hostLog,
} = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new CodexGameDataSourceError('config', 'createCodexGameDataSource 需要可用的 fetch')
  }

  async function requestJson(file, attempt = 0) {
    const url = `${baseUrl}${file}`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let response
    let text
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'user-agent': PLANET_WIKI_USER_AGENT,
          accept: 'application/json',
        },
        signal: controller.signal,
      })
      text = await response.text()
    } catch (error) {
      if (attempt < retries) {
        await sleep(retryDelayMs)
        return requestJson(file, attempt + 1)
      }
      const timedOut = error?.name === 'AbortError'
      throw new CodexGameDataSourceError(
        timedOut ? 'timeout' : 'network',
        timedOut ? `游戏数据请求超时（${file}）` : `无法获取游戏数据（${file}）`,
        { file, cause: error },
      )
    } finally {
      clearTimeout(timer)
    }
    if (!response.ok) {
      if (response.status >= 500 && attempt < retries) {
        await sleep(retryDelayMs)
        return requestJson(file, attempt + 1)
      }
      throw new CodexGameDataSourceError('upstream', `游戏数据返回 HTTP ${response.status}（${file}）`, {
        file,
        status: response.status,
      })
    }
    try {
      return JSON.parse(text)
    } catch (error) {
      throw new CodexGameDataSourceError('malformed', `游戏数据不是有效的 JSON（${file}）`, { file, cause: error })
    }
  }

  async function fetch() {
    log.info('codex.game.fetch.start', { baseUrl })
    try {
      const [gardening, materials, meta, codex] = await Promise.all(GAME_FILES.map((file) => requestJson(file)))
      const validCodex = codex && typeof codex === 'object' && !Array.isArray(codex)
      if (
        !validGardening(gardening) ||
        typeof materials !== 'object' || materials === null || Array.isArray(materials) ||
        !validCodex
      ) {
        throw new CodexGameDataSourceError('malformed', '游戏数据结构不符合预期')
      }
      const fetchedAt = new Date(now()).toISOString()
      log.info('codex.game.fetch.done', {
        crops: gardening.crops.length,
        chains: gardening.chains.length,
        materials: Object.keys(materials).length,
        codex: Object.keys(codex).length,
      })
      return {
        gardening,
        materials,
        meta,
        codex,
        fetchedAt,
        sourceUrl: baseUrl,
        sourceLabel: 'planet_wiki 游戏数据',
      }
    } catch (error) {
      log.warn('codex.game.fetch.fail', { kind: error?.kind ?? 'unknown' })
      throw error
    }
  }

  return { fetch, sourceLabel: 'planet_wiki 游戏数据', baseUrl }
}
