/**
 * 好星友市集 auth wrapper.
 *
 * Validates the current miHoYo binding, exchanges/caches the short-lived
 * `e_hyg_token` through the official source, and exposes read/publish runners
 * with different retry policies:
 *  - reads: invalidate and retry exactly once on an auth failure;
 *  - publishes: never retry (avoid duplicate public writes).
 *
 * Tokens stay in memory and are only passed to the runner callbacks; they are
 * never returned, logged or attached to errors.
 */

import { log as hostLog } from './log.js'

const DEFAULT_REFRESH_MARGIN_MS = 300000
const DEFAULT_MAX_AGE_SECONDS = 172800

function makeMarketError(kind, message, detail = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = kind
  if (detail.needsBinding === true) error.needsBinding = true
  if (detail.reason !== undefined) error.reason = detail.reason
  if (typeof detail.retcode === 'number') error.retcode = detail.retcode
  if (typeof detail.status === 'number') error.status = detail.status
  if (detail.uncertain === true) error.uncertain = true
  return error
}

function authFailure(reason, cause) {
  const message =
    reason === 'unbound'
      ? '尚未绑定米游社账号，请先完成绑定'
      : reason === 'incomplete'
        ? '当前绑定信息不完整，请重新扫码绑定'
        : '好星友市集登录态已过期，请重新扫码'
  const detail = { needsBinding: true, reason }
  if (typeof cause?.retcode === 'number') detail.retcode = cause.retcode
  if (typeof cause?.status === 'number') detail.status = cause.status
  return makeMarketError('auth', message, detail)
}

function isAuthFailure(error) {
  if (!error) return false
  if (error.name === 'MarketError') {
    if (error.kind === 'auth') return true
    if (error.needsBinding === true) return true
    if (error.retcode === -100 || error.retcode === 10001) return true
  }
  if (error.kind === 'auth') return true
  if (error.needsBinding === true) return true
  if (error.retcode === -100 || error.retcode === 10001) return true
  return false
}

function isUsable(value) {
  if (typeof value === 'string') return value.trim() !== ''
  if (typeof value === 'number') return Number.isFinite(value)
  return false
}

function normalizeField(value) {
  return String(value).trim()
}

function validateBinding(binding) {
  if (!binding || typeof binding !== 'object' || Array.isArray(binding)) {
    return { ok: false, bound: false, reason: 'unbound' }
  }
  const account = binding.account
  const accountObject =
    account && typeof account === 'object' && !Array.isArray(account) ? account : null

  const roleField = (key) => {
    if (accountObject && isUsable(accountObject[key])) return accountObject[key]
    if (isUsable(binding[key])) return binding[key]
    return undefined
  }

  const accountId = binding.accountId
  const cookieToken = binding.cookieToken
  const uid = roleField('uid')
  const region = roleField('region')

  if (
    !isUsable(accountId) ||
    !isUsable(cookieToken) ||
    !isUsable(uid) ||
    !isUsable(region)
  ) {
    return { ok: false, bound: true, reason: 'incomplete' }
  }

  const identity = {
    accountId: normalizeField(accountId),
    uid: normalizeField(uid),
    region: normalizeField(region),
  }
  return {
    ok: true,
    bound: true,
    key: `${identity.accountId}\u0000${identity.uid}\u0000${identity.region}`,
    identity,
    binding,
  }
}

function normalizeMaxAge(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed) && parsed >= 0) return parsed
  }
  return DEFAULT_MAX_AGE_SECONDS
}

export function createMarketAuth({
  source,
  readBinding,
  now = () => Date.now(),
  log = hostLog,
  refreshMarginMs = DEFAULT_REFRESH_MARGIN_MS,
} = {}) {
  const margin =
    typeof refreshMarginMs === 'number' && Number.isFinite(refreshMarginMs) && refreshMarginMs >= 0
      ? refreshMarginMs
      : DEFAULT_REFRESH_MARGIN_MS

  let cache = null // { key, identity, token, expiresAt }
  let invalidated = false

  function readNowMs() {
    const current = now()
    const ms = current instanceof Date ? current.getTime() : Number(current)
    return Number.isFinite(ms) ? ms : Date.now()
  }

  function elapsedMs(started) {
    return Math.max(0, readNowMs() - started)
  }

  async function resolveBinding() {
    let raw = null
    try {
      raw = await readBinding()
    } catch {
      raw = null
    }
    return validateBinding(raw)
  }

  function normalizeExchangeError(error) {
    if (isAuthFailure(error)) {
      const reason =
        error.reason === 'unbound' || error.reason === 'incomplete' || error.reason === 'expired'
          ? error.reason
          : 'expired'
      return authFailure(reason, error)
    }
    if (error?.name === 'MarketError') {
      return error
    }
    return makeMarketError('server', '好星友市集登录态换票失败，请稍后重试', {})
  }

  async function issueToken(validation, reason) {
    const started = readNowMs()
    try {
      const exchanged = await source.exchangeToken({
        cookieToken: validation.binding.cookieToken,
        accountId: validation.identity.accountId,
        role: { uid: validation.identity.uid, region: validation.identity.region },
      })
      if (!exchanged || typeof exchanged !== 'object') {
        throw makeMarketError('server', '好星友市集登录态换票失败，请稍后重试', {})
      }
      const token = typeof exchanged.token === 'string' ? exchanged.token : ''
      if (token.trim() === '') {
        throw makeMarketError('server', '好星友市集登录态换票失败，请稍后重试', {})
      }
      const maxAgeSeconds = normalizeMaxAge(exchanged.maxAgeSeconds)
      cache = {
        key: validation.key,
        identity: { ...validation.identity },
        token,
        expiresAt: readNowMs() + maxAgeSeconds * 1000,
      }
      invalidated = false
      log?.info?.('market.auth.refresh', { reason, outcome: 'ok' })
      log?.info?.('market.auth.exchange', {
        outcome: 'ok',
        expiresInSec: maxAgeSeconds,
        ms: elapsedMs(started),
      })
      return token
    } catch (error) {
      const wrapped = normalizeExchangeError(error)
      log?.warn?.('market.auth.refresh', { reason, outcome: 'error' })
      log?.warn?.('market.auth.exchange', {
        outcome: 'error',
        reason: wrapped.reason ?? wrapped.kind ?? 'error',
        ms: elapsedMs(started),
      })
      throw wrapped
    }
  }

  async function getToken() {
    const validation = await resolveBinding()
    if (!validation.ok) {
      log?.info?.('market.auth.check', {
        outcome: validation.reason,
        reason: validation.reason,
      })
      throw authFailure(validation.reason)
    }
    log?.info?.('market.auth.check', { outcome: 'ok' })

    const nowMs = readNowMs()
    if (cache && cache.key === validation.key) {
      if (cache.expiresAt - nowMs > margin) {
        return cache.token
      }
      return issueToken(validation, 'expiring')
    }

    const hadOtherIdentity = cache !== null && cache.key !== validation.key
    if (hadOtherIdentity) cache = null
    const reason = !hadOtherIdentity && invalidated ? 'invalidated' : 'missing'
    return issueToken(validation, reason)
  }

  function invalidate() {
    cache = null
    invalidated = true
  }

  function status() {
    let raw = null
    try {
      raw = readBinding()
    } catch {
      raw = null
    }
    if (raw && typeof raw.then === 'function') {
      return {
        bound: false,
        complete: false,
        ready: false,
        reason: 'unbound',
        identity: null,
        hasToken: false,
        expiresAt: null,
      }
    }
    const validation = validateBinding(raw)
    if (!validation.ok) {
      return {
        bound: validation.bound,
        complete: false,
        ready: false,
        reason: validation.reason,
        identity: null,
        hasToken: false,
        expiresAt: null,
      }
    }
    const nowMs = readNowMs()
    const tokenCached =
      cache !== null && cache.key === validation.key && cache.expiresAt > nowMs
    return {
      bound: true,
      complete: true,
      ready: true,
      identity: { ...validation.identity },
      hasToken: tokenCached,
      expiresAt: tokenCached ? new Date(cache.expiresAt).toISOString() : null,
    }
  }

  function assertRunner(fn) {
    if (typeof fn !== 'function') {
      throw makeMarketError('invalid', '市集操作回调必须为函数', {})
    }
  }

  async function runRead(fn) {
    assertRunner(fn)
    const token = await getToken()
    try {
      return await fn(token)
    } catch (error) {
      if (!isAuthFailure(error)) throw error
    }

    invalidate()
    log?.warn?.('market.auth.retry', { op: 'read', attempt: 1, reason: '-100' })
    const freshToken = await getToken()
    try {
      return await fn(freshToken)
    } catch (error) {
      if (!isAuthFailure(error)) throw error
      invalidate()
      throw authFailure('expired', error)
    }
  }

  async function runPublish(fn) {
    assertRunner(fn)
    const token = await getToken()
    try {
      return await fn(token)
    } catch (error) {
      if (!isAuthFailure(error)) throw error
      invalidate()
      throw authFailure('expired', error)
    }
  }

  return { runRead, runPublish, invalidate, status }
}
