/**
 * The single "make this cookie a binding" path, shared by QR confirmation and
 * the manual-cookie fallback. Validating before persisting is the requirement:
 * a bad paste must fail here, not on the next archive load.
 */

import { cookieFields, formatCookie, parseCookie } from './cookie.js'
import { MiyousheError } from './errors.js'
import { log as defaultLog } from './log.js'
import { createMiyousheClient } from './miyoushe.js'
import { writeBinding } from './store.js'

/**
 * @param {object} input
 * @param {string} input.cookie
 * @param {import('@deepseek-ai/cordis').Context} input.ctx
 * @param {string} [input.deviceId]
 * @param {typeof createMiyousheClient} [input.createClient]
 * @param {typeof defaultLog} [input.log]
 * @returns {Promise<import('./store.js').BindingRecord>}
 */
export async function bindWithCookie(input) {
  const { ctx, cookie, deviceId, createClient = createMiyousheClient, log = defaultLog } = input
  const fields = cookieFields(parseCookie(cookie))
  if (!fields.ltuid || !fields.ltoken) {
    log.warn('bind.rejected', { reason: 'missing-ltuid-or-ltoken' })
    throw new MiyousheError('auth', 'Cookie 缺少 ltuid 或 ltoken 字段')
  }

  const normalized = formatCookie(fields)
  const client = createClient({ cookie: normalized, deviceId, log })
  log.info('bind.verify.start', { account: fields.ltuid.slice(-4) })

  const roles = await client.getGameRoles()
  if (roles.length === 0) {
    throw new MiyousheError('empty', '这个米游社账号下没有星布谷地角色')
  }
  const role = roles.find(item => item.isChosen) ?? roles[0]

  // Identity extras are best-effort: the binding is already usable without them.
  const profile = await client.getRoleProfile(role.uid).catch(error => {
    log.warn('bind.profile.unavailable', { kind: error?.kind ?? 'unknown', uid: role.uid })
    return null
  })
  const bbsUser = await client.getUserProfile(fields.ltuid).catch(error => {
    log.warn('bind.avatar.unavailable', { kind: error?.kind ?? 'unknown' })
    return null
  })

  const binding = {
    accountId: fields.ltuid,
    mid: fields.mid,
    ltoken: fields.ltoken,
    cookieToken: fields.cookieToken,
    boundAt: new Date().toISOString(),
    account: {
      uid: role.uid,
      nickname: profile?.nickname ?? bbsUser?.nickname ?? role.nickname,
      galaxyName: profile?.galaxyName,
      region: role.region,
      regionName: role.regionName,
      level: role.level,
      avatarUrl: bbsUser?.avatarUrl,
    },
  }

  await writeBinding(ctx, binding)
  log.info('bind.saved', {
    uid: binding.account.uid,
    nickname: binding.account.nickname,
    region: binding.account.region,
    hasAvatar: Boolean(binding.account.avatarUrl),
  })
  return binding
}
