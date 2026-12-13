/**
 * Miyoushe/Planet read client. One place owns DS signing, error translation and
 * response shaping, so callers never branch on `retcode` or raw payload names.
 */

import { createHash } from 'node:crypto'

import {
  APP_VERSION,
  ARCHIVE_INDEX_URL,
  CARD_DS_SALT,
  GAME_BIZ,
  GAME_ROLES_URL,
  NPC_BASIC_URL,
  RECORD_CARD_FALLBACK_URL,
  RECORD_CARD_URL,
  RECORD_DS_SALT,
  REGION,
  ROLE_BASIC_URL,
  USER_FULL_INFO_URL,
} from './constants.js'
import { errorFromRetcode, MiyousheError } from './errors.js'
import { requestJson } from './http.js'
import { log as defaultLog } from './log.js'

const DS_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/**
 * miHoYo's DS header: salt, unix seconds and a random six-char nonce signed with md5.
 * @param {string} salt
 * @param {number} [seconds]
 */
export function signDs(salt, seconds = Math.floor(Date.now() / 1000)) {
  let nonce = ''
  for (let i = 0; i < 6; i += 1) {
    nonce += DS_ALPHABET[Math.floor(Math.random() * DS_ALPHABET.length)]
  }
  const check = createHash('md5').update(`salt=${salt}&t=${seconds}&r=${nonce}`).digest('hex')
  return `${seconds},${nonce},${check}`
}

const COMMON_HEADERS = {
  accept: 'application/json',
  'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}

/**
 * @param {unknown} value
 * @returns {number|undefined}
 */
function asNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

/**
 * @param {object} options
 * @param {string} options.cookie
 * @param {string} [options.deviceId]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {import('./log.js').log} [options.log]
 */
export function createMiyousheClient(options) {
  const { cookie, deviceId = 'petit-planet', fetchImpl = globalThis.fetch, log = defaultLog } = options

  /**
   * @param {string} url
   * @param {{ headers?: Record<string,string>, dsSalt?: string }} [extra]
   */
  async function get(url, extra = {}) {
    const headers = {
      ...COMMON_HEADERS,
      cookie,
      'x-rpc-app_version': APP_VERSION,
      'x-rpc-client_type': '2',
      'x-rpc-device_id': deviceId,
      ...extra.headers,
    }
    if (extra.dsSalt) headers.DS = signDs(extra.dsSalt)
    const { status, json } = await requestJson(url, { headers, fetchImpl })
    if (!json || typeof json !== 'object') {
      throw new MiyousheError('server', '米游社返回了无法解析的内容', { status })
    }
    if (json.retcode !== 0) {
      throw errorFromRetcode(json.retcode, json.message)
    }
    return json.data ?? {}
  }

  return {
    /** @returns {Promise<Array<{uid:string,nickname?:string,region:string,regionName?:string,level?:number,isChosen:boolean}>>} */
    async getGameRoles() {
      const url = `${GAME_ROLES_URL}?game_biz=${encodeURIComponent(GAME_BIZ)}`
      const data = await get(url)
      const list = Array.isArray(data.list) ? data.list : []
      log.info('roles.loaded', { count: list.length })
      return list.map(item => ({
        uid: String(item.game_uid ?? ''),
        nickname: item.nickname,
        region: String(item.region ?? REGION),
        regionName: item.region_name,
        level: asNumber(item.level),
        isChosen: Boolean(item.is_chosen),
      })).filter(role => role.uid !== '')
    },

    /** @param {string} uid */
    async getRoleProfile(uid) {
      const url = `${ROLE_BASIC_URL}?uid=${encodeURIComponent(uid)}&region=${encodeURIComponent(REGION)}`
      const data = await get(url, { dsSalt: RECORD_DS_SALT })
      return {
        nickname: data.nickname,
        galaxyName: data.galaxy_name,
        planetName: typeof data.main_land_name === 'string' ? data.main_land_name : undefined,
        avatarUrl: typeof data.avatar === 'string' && data.avatar !== '' ? data.avatar : undefined,
        isOnline: typeof data.is_online === 'boolean' ? data.is_online : undefined,
        treeLevel: asNumber(data.planet_tree_level),
        loginDays: asNumber(data.cumulative_login_days),
      }
    },

    /** @param {string} uid */
    async getArchiveIndex(uid) {
      const url = `${ARCHIVE_INDEX_URL}?uid=${encodeURIComponent(uid)}&region=${encodeURIComponent(REGION)}`
      const data = await get(url, { dsSalt: RECORD_DS_SALT })
      const npcs = Array.isArray(data.npc_list) ? data.npc_list : []
      const codex = data.codex ?? {}
      const progress = codex.total_progress ?? {}
      const categories = Array.isArray(codex.list) ? codex.list : []
      return {
        npcs: npcs.map(item => ({ id: String(item.npc_id ?? item.id ?? ''), name: item.npc_name ?? item.name })),
        codex: {
          score: asNumber(codex.codex_score),
          cur: asNumber(progress.cur),
          total: asNumber(progress.total),
          percent: asNumber(progress.percent),
          categories: categories.map(item => ({
            name: String(item.name ?? ''),
            cur: asNumber(item.cur),
            total: asNumber(item.total),
          })),
        },
      }
    },

    /** @param {string} uid */
    async getResidents(uid) {
      const url = `${NPC_BASIC_URL}?uid=${encodeURIComponent(uid)}&region=${encodeURIComponent(REGION)}`
      const data = await get(url, { dsSalt: RECORD_DS_SALT })
      const list = Array.isArray(data.nap_list) ? data.nap_list : []
      log.info('residents.loaded', { count: list.length })
      return list
        .map(item => ({
          id: String(item.id ?? ''),
          name: typeof item.name_mi18n === 'string' && item.name_mi18n !== '' ? item.name_mi18n : undefined,
          level: asNumber(item.favor_level),
          icon: typeof item.icon === 'string' && item.icon !== '' ? item.icon : undefined,
        }))
        .filter(item => item.id !== '' || item.name !== undefined)
    },

    /** @param {string} mysUid @param {string} [roleId] */
    async getRecordCard(mysUid, roleId) {
      const pick = data => {
        const cards = Array.isArray(data.list) ? data.list : []
        return (
          cards.find(item => Number(item.game_id) === 10 && String(item.game_role_id) === String(roleId)) ??
          cards.find(item => Number(item.game_id) === 10) ??
          null
        )
      }
      const request = url =>
        get(url, {
          dsSalt: CARD_DS_SALT,
          headers: { referer: 'https://www.miyoushe.com/', origin: 'https://www.miyoushe.com' },
        })
      let card = pick(await request(`${RECORD_CARD_URL}?uid=${encodeURIComponent(mysUid)}`).catch(() => ({ list: [] })))
      if (card === null) {
        card = pick(await request(`${RECORD_CARD_FALLBACK_URL}?uid=${encodeURIComponent(mysUid)}`).catch(() => ({ list: [] })))
      }
      if (card === null) return null
      const stats = Array.isArray(card.data) ? card.data : []
      return {
        roleId: card.game_role_id ? String(card.game_role_id) : undefined,
        level: asNumber(card.level),
        isPublic: Boolean(card.is_public),
        stats: stats.map(item => ({ label: String(item.name ?? ''), value: String(item.value ?? '') })),
      }
    },

    /** @param {string} mysUid */
    async getUserProfile(mysUid) {
      const url = `${USER_FULL_INFO_URL}?uid=${encodeURIComponent(mysUid)}`
      const data = await get(url, {
        headers: {
          referer: 'https://www.miyoushe.com/',
          origin: 'https://www.miyoushe.com',
          'x-rpc-client_type': '4',
        },
      })
      const user = data.user_info ?? data
      return { nickname: user.nickname, avatarUrl: user.avatar_url }
    },
  }
}
