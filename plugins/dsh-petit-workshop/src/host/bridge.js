/**
 * In-memory bridge between the two model tools, the dsh-petit-planet client
 * pane, and the vendored workshop page. Owns page tokens, the single global
 * page lease, client/page long-poll queues, and the one-in-flight-call-per-
 * session rule. Tokens are never logged.
 */

import { randomBytes } from 'node:crypto'

import {
  CALL_TIMEOUT_MS,
  CLIENT_POLL_MAX_WAIT_MS,
  CONNECT_TIMEOUT_MS,
  LEASE_TTL_MS,
  MESSAGES,
  PAGE_POLL_MAX_WAIT_MS,
  PAGE_PROTOCOL,
  PLUGIN_VERSION,
  ROUTE_PREFIX,
} from './constants.js'
import { log as hostLog } from './log.js'

export class BridgeError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message)
    this.name = 'BridgeError'
    this.code = code
  }
}

/** @param {number | string | undefined} value @param {number} max */
function clampWait(value, max) {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(parsed)) return max
  return Math.min(max, Math.max(0, Math.trunc(parsed)))
}

/**
 * @param {object} options
 * @param {ReturnType<import('./map-store.js').createWorkshopMapStore>} options.mapStore
 * @param {string} [options.pageVersion]
 * @param {{ info: Function, warn: Function, error: Function }} [options.log]
 * @param {number} [options.leaseTtlMs]
 * @param {number} [options.connectTimeoutMs]
 * @param {number} [options.callTimeoutMs]
 * @param {number} [options.clientPollMaxWaitMs]
 * @param {number} [options.pagePollMaxWaitMs]
 * @param {() => number} [options.now]
 * @param {() => string} [options.makeToken]
 */
export function createWorkshopBridge({
  mapStore,
  pageVersion = PLUGIN_VERSION,
  log = hostLog,
  leaseTtlMs = LEASE_TTL_MS,
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
  callTimeoutMs = CALL_TIMEOUT_MS,
  clientPollMaxWaitMs = CLIENT_POLL_MAX_WAIT_MS,
  pagePollMaxWaitMs = PAGE_POLL_MAX_WAIT_MS,
  now = () => Date.now(),
  makeToken = () => randomBytes(24).toString('base64url'),
} = {}) {
  let closed = false
  let callSequence = 0

  /** @type {Map<string, { sessionId: string, state: 'issued'|'active'|'replaced'|'stale'|'invalid' }>} */
  const tokenRecords = new Map()
  /** @type {Map<string, string>} issued-but-unconsumed token per session */
  const currentTokens = new Map()
  /** @type {{ sessionId: string, token: string, expiresAt: number, timer: any } | null} */
  let lease = null
  /** @type {Map<string, any>} sessionId -> in-flight call */
  const inFlight = new Map()
  /** @type {Map<string, Set<any>>} sessionId -> page poll waiters */
  const pageWaiters = new Map()
  /** @type {Map<string, Set<any>>} sessionId -> client poll waiters */
  const clientWaiters = new Map()
  /** @type {Map<string, Set<any>>} sessionId -> first-connect waiters */
  const connectWaiters = new Map()
  /** @type {Map<string, { open?: { url: string, token: string }, focus?: { url: string, token: string } }>} */
  const pendingClient = new Map()

  const pageUrl = (sessionId, token) =>
    `${ROUTE_PREFIX}/?session=${encodeURIComponent(sessionId)}&token=${encodeURIComponent(token)}`

  // ---------------------------------------------------------------- waiters

  function addWaiter(map, sessionId, waiter) {
    let set = map.get(sessionId)
    if (!set) {
      set = new Set()
      map.set(sessionId, set)
    }
    set.add(waiter)
    return waiter
  }

  function removeWaiter(map, sessionId, waiter) {
    const set = map.get(sessionId)
    if (!set) return
    set.delete(waiter)
    if (set.size === 0) map.delete(sessionId)
  }

  function clearWaiterTimer(waiter) {
    if (waiter?.timer) {
      clearTimeout(waiter.timer)
      waiter.timer = null
    }
  }

  function clientState(sessionId) {
    return {
      pageConnected: !!lease && lease.sessionId === sessionId,
      busy: inFlight.has(sessionId),
      occupiedByOther: !!lease && lease.sessionId !== sessionId,
    }
  }

  function takePendingClientRequest(sessionId) {
    const pending = pendingClient.get(sessionId)
    if (!pending) return null
    if (pending.open) {
      const request = { type: 'open', sessionId, url: pending.open.url, token: pending.open.token }
      delete pending.open
      if (!pending.focus) pendingClient.delete(sessionId)
      return request
    }
    if (pending.focus) {
      const request = { type: 'focus', sessionId, url: pending.focus.url, token: pending.focus.token }
      delete pending.focus
      pendingClient.delete(sessionId)
      return request
    }
    pendingClient.delete(sessionId)
    return null
  }

  function wakeClientWaiters(sessionId) {
    const set = clientWaiters.get(sessionId)
    if (!set) return
    clientWaiters.delete(sessionId)
    for (const waiter of [...set]) {
      clearWaiterTimer(waiter)
      const request = takePendingClientRequest(sessionId)
      waiter.resolve({ request, state: clientState(sessionId) })
    }
  }

  function wakeAllClientWaiters() {
    for (const sessionId of [...clientWaiters.keys()]) wakeClientWaiters(sessionId)
  }

  function enqueueClientRequest(sessionId, type, payload) {
    const pending = pendingClient.get(sessionId) ?? {}
    if (type === 'open') pending.open = payload
    else if (!pending.focus) pending.focus = payload
    pendingClient.set(sessionId, pending)
    wakeClientWaiters(sessionId)
  }

  function clearPendingOpen(sessionId, token) {
    const pending = pendingClient.get(sessionId)
    if (!pending?.open) return
    if (token !== undefined && pending.open.token !== token) return
    delete pending.open
    if (!pending.focus) pendingClient.delete(sessionId)
  }

  // ---------------------------------------------------------------- lease

  function scheduleLeaseTimer() {
    if (!lease) return
    if (lease.timer) clearTimeout(lease.timer)
    const token = lease.token
    lease.timer = setTimeout(() => {
      if (lease && lease.token === token) releaseLease('lease_timeout')
    }, leaseTtlMs)
  }

  function touchLease() {
    if (!lease) return
    lease.expiresAt = now() + leaseTtlMs
    scheduleLeaseTimer()
  }

  /**
   * Release the active lease (if any), invalidating its token and failing any
   * pending call with page_closed.
   * @param {'client' | 'lease_timeout' | 'replaced'} reason
   */
  function releaseLease(reason) {
    if (!lease) return false
    const { sessionId, token, timer } = lease
    if (timer) clearTimeout(timer)
    lease = null
    const record = tokenRecords.get(token)
    if (record) {
      record.state = reason === 'client' ? 'invalid' : reason === 'lease_timeout' ? 'stale' : 'replaced'
    }

    // Waiters on the old page's long poll can no longer be served.
    const waiters = pageWaiters.get(sessionId)
    if (waiters) {
      pageWaiters.delete(sessionId)
      for (const waiter of [...waiters]) {
        clearWaiterTimer(waiter)
        waiter.resolve({ status: 401, body: { error: 'lease_lost' } })
      }
    }

    let pendingCallFailed = false
    const call = inFlight.get(sessionId)
    if (call && !call.settled) {
      pendingCallFailed = true
      call.settled = true
      if (call.timer) clearTimeout(call.timer)
      inFlight.delete(sessionId)
      log.info('bridge.ensure.failed', { sessionId, stage: 'call', errorCode: 'page_closed' })
      call.reject(new BridgeError('page_closed', MESSAGES.pageClosed))
    }

    log.info('bridge.page.disconnect', { sessionId, reason, pendingCallFailed })
    log.info('bridge.lease.released', { sessionId, reason })
    wakeAllClientWaiters()
    return pendingCallFailed
  }

  // ---------------------------------------------------------------- connect waiters

  function failConnectWaiters(sessionId, { code, message, stage, errorCode }) {
    const set = connectWaiters.get(sessionId)
    if (!set) return
    connectWaiters.delete(sessionId)
    for (const waiter of [...set]) {
      clearWaiterTimer(waiter)
      log.info('bridge.ensure.failed', { sessionId, stage, errorCode })
      waiter.reject(new BridgeError(code, message))
    }
  }

  function resolveConnectWaiters(sessionId) {
    const set = connectWaiters.get(sessionId)
    if (!set) return
    connectWaiters.delete(sessionId)
    for (const waiter of [...set]) {
      clearWaiterTimer(waiter)
      waiter.resolve()
    }
  }

  // ---------------------------------------------------------------- tokens

  function issueToken(sessionId) {
    const old = currentTokens.get(sessionId)
    if (old) {
      const record = tokenRecords.get(old)
      if (record) record.state = 'invalid'
      currentTokens.delete(sessionId)
    }
    const token = makeToken()
    tokenRecords.set(token, { sessionId, state: 'issued' })
    currentTokens.set(sessionId, token)
    return token
  }

  /** Issue a fresh page token for a session, replacing any older token. */
  function issueEntry(sessionId) {
    if (lease && lease.sessionId === sessionId) releaseLease('replaced')
    const token = issueToken(sessionId)
    return { url: pageUrl(sessionId, token) }
  }

  /** Validate a page-channel request and refresh the lease heartbeat. */
  function pageAuth(session, token) {
    if (typeof session !== 'string' || session === '' || typeof token !== 'string' || token === '') {
      return { ok: false, status: 401, error: 'bad_token' }
    }
    const record = tokenRecords.get(token)
    if (!record || record.sessionId !== session || record.state === 'issued' || record.state === 'invalid') {
      return { ok: false, status: 401, error: 'bad_token' }
    }
    if (record.state === 'replaced' || record.state === 'stale') {
      return { ok: false, status: 401, error: 'lease_lost' }
    }
    if (!lease || lease.sessionId !== session || lease.token !== token) {
      return { ok: false, status: 401, error: 'lease_lost' }
    }
    touchLease()
    return { ok: true }
  }

  // ---------------------------------------------------------------- page channel

  function publicCall(call) {
    return call.kind === 'run_script'
      ? { id: call.id, kind: 'run_script', code: call.code }
      : { id: call.id, kind: 'guide', section: call.section }
  }

  function deliverCall(call) {
    call.delivered = true
    const fields = { sessionId: call.sessionId, callId: call.id, kind: call.kind }
    if (call.kind === 'run_script') fields.codeLength = call.codeLength
    else fields.section = call.section
    log.info('bridge.call.delivered', fields)
    return { status: 200, body: { call: publicCall(call) } }
  }

  function deliverPendingCall(call) {
    if (!call || call.settled || call.delivered) return
    const set = pageWaiters.get(call.sessionId)
    if (!set || set.size === 0) return
    const waiter = set.values().next().value
    set.delete(waiter)
    if (set.size === 0) pageWaiters.delete(call.sessionId)
    clearWaiterTimer(waiter)
    waiter.resolve(deliverCall(call))
  }

  function rejectConnect(sessionId, reason, extra = {}) {
    log.info('bridge.page.connect', {
      sessionId: sessionId ?? '',
      pageVersion: extra.pageVersion,
      protocol: extra.protocol,
      accepted: false,
    })
    log.info('bridge.page.connect.rejected', { sessionId: sessionId ?? '', reason })
    if (reason === 'version_mismatch') {
      failConnectWaiters(sessionId, {
        code: 'version_mismatch',
        message: MESSAGES.versionMismatch,
        stage: 'connect',
        errorCode: 'version_mismatch',
      })
      const token = currentTokens.get(sessionId)
      if (token) clearPendingOpen(sessionId, token)
    } else if (reason === 'busy') {
      failConnectWaiters(sessionId, {
        code: 'occupied',
        message: MESSAGES.occupied,
        stage: 'occupied',
        errorCode: 'occupied',
      })
    }
  }

  /**
   * @param {{ session?: unknown, token?: unknown, pageVersion?: unknown, protocol?: unknown }} body
   */
  function pageConnect(body) {
    const { session, token, pageVersion: incomingVersion, protocol } = body ?? {}
    const sessionId = typeof session === 'string' ? session : ''
    const record = typeof token === 'string' ? tokenRecords.get(token) : undefined
    const tokenOk =
      sessionId !== '' &&
      typeof token === 'string' &&
      !!record &&
      record.sessionId === sessionId &&
      record.state === 'issued' &&
      currentTokens.get(sessionId) === token

    if (!tokenOk) {
      rejectConnect(sessionId, 'bad_token', { pageVersion: incomingVersion, protocol })
      return { status: 401, body: { error: 'bad_token' } }
    }

    if (lease && lease.sessionId !== sessionId) {
      rejectConnect(sessionId, 'busy', { pageVersion: incomingVersion, protocol })
      return { status: 409, body: { error: 'busy', holderSession: lease.sessionId } }
    }

    if (incomingVersion !== pageVersion) {
      rejectConnect(sessionId, 'version_mismatch', { pageVersion: incomingVersion, protocol })
      return {
        status: 409,
        body: { error: 'version_mismatch', expected: pageVersion, actual: incomingVersion },
      }
    }
    if (protocol !== PAGE_PROTOCOL) {
      rejectConnect(sessionId, 'version_mismatch', { pageVersion: incomingVersion, protocol })
      return {
        status: 409,
        body: { error: 'version_mismatch', expected: PAGE_PROTOCOL, actual: protocol },
      }
    }

    if (lease && lease.sessionId === sessionId) {
      // Defensive: a same-session reconnect replaces the old page.
      releaseLease('replaced')
    }

    record.state = 'active'
    currentTokens.delete(sessionId)
    lease = { sessionId, token, expiresAt: now() + leaseTtlMs, timer: null }
    scheduleLeaseTimer()

    log.info('bridge.page.connect', {
      sessionId,
      pageVersion: incomingVersion,
      protocol,
      accepted: true,
    })
    log.info('bridge.lease.acquired', { sessionId, reason: 'connect' })

    // Any other session still waiting for its first connect is now blocked.
    for (const waitingSession of [...connectWaiters.keys()]) {
      if (waitingSession !== sessionId) {
        failConnectWaiters(waitingSession, {
          code: 'occupied',
          message: MESSAGES.occupied,
          stage: 'occupied',
          errorCode: 'occupied',
        })
      }
    }
    resolveConnectWaiters(sessionId)
    wakeAllClientWaiters()

    return {
      status: 200,
      body: {
        ok: true,
        hostVersion: pageVersion,
        protocol: PAGE_PROTOCOL,
        lease: { session: sessionId, expiresAt: lease.expiresAt },
      },
    }
  }

  async function pagePoll(session, token, waitMs) {
    const auth = pageAuth(session, token)
    if (!auth.ok) return { status: 401, body: { error: auth.error } }

    const call = inFlight.get(session)
    if (call && !call.delivered && !call.settled) return deliverCall(call)

    const wait = clampWait(waitMs, pagePollMaxWaitMs)
    if (wait <= 0) return { status: 200, body: { call: null } }

    return new Promise((resolve) => {
      const waiter = { sessionId: session, token, resolve, timer: null, done: false }
      addWaiter(pageWaiters, session, waiter)
      waiter.timer = setTimeout(() => {
        if (waiter.done) return
        waiter.done = true
        removeWaiter(pageWaiters, session, waiter)
        resolve({ status: 200, body: { call: null } })
      }, wait)
    })
  }

  /** @param {{ session?: unknown, token?: unknown, callId?: unknown, ok?: unknown, result?: unknown, error?: unknown }} body */
  function pageResult(body) {
    const { session, token, callId, ok, result, error } = body ?? {}
    const auth = pageAuth(session, token)
    if (!auth.ok) return { status: 401, body: { error: auth.error } }

    const call = inFlight.get(session)
    if (!call || call.id !== callId || call.settled) {
      return { status: 404, body: { error: 'unknown_call' } }
    }
    settleCallResult(call, ok === true, result, error)
    return { status: 200, body: { ok: true } }
  }

  function settleCallResult(call, ok, result, error) {
    if (call.settled) return
    call.settled = true
    if (call.timer) clearTimeout(call.timer)
    if (inFlight.get(call.sessionId) === call) inFlight.delete(call.sessionId)

    const resultText =
      typeof result === 'string' ? result : result === undefined || result === null ? '' : String(result)
    const errorText = error === undefined || error === null ? '' : String(error)
    log.info('bridge.call.completed', {
      sessionId: call.sessionId,
      callId: call.id,
      ok,
      durationMs: Math.max(0, now() - call.startedAt),
      resultLength: ok ? resultText.length : 0,
    })
    wakeAllClientWaiters()

    if (ok) {
      call.resolve(resultText)
      return
    }
    if (call.kind === 'run_script') {
      if (errorText === 'script_timeout') {
        call.reject(new BridgeError('script_timeout', MESSAGES.scriptTimeout))
      } else {
        call.reject(new BridgeError('script_failed', `${MESSAGES.scriptFailedPrefix}${errorText || '未知错误'}`))
      }
    } else {
      call.reject(new BridgeError('guide_failed', `${MESSAGES.guideFailedPrefix}${errorText || '未知错误'}`))
    }
  }

  /** @param {{ session?: unknown, token?: unknown }} body */
  function pageDisconnect(body) {
    const { session, token } = body ?? {}
    const auth = pageAuth(session, token)
    if (!auth.ok) return { status: 401, body: { error: auth.error } }
    releaseLease('client')
    return { status: 200, body: { ok: true } }
  }

  // ---------------------------------------------------------------- client channel

  function clientPoll(sessionId, waitMs) {
    if (closed) return Promise.resolve({ request: null, state: clientState(sessionId) })
    const request = takePendingClientRequest(sessionId)
    if (request) return Promise.resolve({ request, state: clientState(sessionId) })

    const wait = clampWait(waitMs, clientPollMaxWaitMs)
    if (wait <= 0) return Promise.resolve({ request: null, state: clientState(sessionId) })

    return new Promise((resolve) => {
      const waiter = { sessionId, resolve, timer: null, done: false }
      addWaiter(clientWaiters, sessionId, waiter)
      waiter.timer = setTimeout(() => {
        if (waiter.done) return
        waiter.done = true
        removeWaiter(clientWaiters, sessionId, waiter)
        resolve({ request: null, state: clientState(sessionId) })
      }, wait)
    })
  }

  // ---------------------------------------------------------------- tools flow

  async function ensureOpen(sessionId) {
    if (lease && lease.sessionId !== sessionId) {
      log.info('bridge.ensure.failed', { sessionId, stage: 'occupied', errorCode: 'occupied' })
      throw new BridgeError('occupied', MESSAGES.occupied)
    }
    if (lease && lease.sessionId === sessionId) {
      enqueueClientRequest(sessionId, 'focus', { url: pageUrl(sessionId, lease.token), token: lease.token })
      log.info('bridge.ensure.focus.sent', { sessionId, pageConnected: true })
      log.info('bridge.ensure.connected', { sessionId, waitMs: 0 })
      return
    }

    const token = issueToken(sessionId)
    log.info('bridge.ensure.open.requested', { sessionId, timeoutMs: connectTimeoutMs })
    enqueueClientRequest(sessionId, 'open', { url: pageUrl(sessionId, token), token })
    const startedAt = now()

    await new Promise((resolve, reject) => {
      const waiter = { sessionId, resolve, reject, timer: null }
      addWaiter(connectWaiters, sessionId, waiter)
      waiter.timer = setTimeout(() => {
        removeWaiter(connectWaiters, sessionId, waiter)
        const record = tokenRecords.get(token)
        if (record && record.state === 'issued') record.state = 'invalid'
        if (currentTokens.get(sessionId) === token) currentTokens.delete(sessionId)
        clearPendingOpen(sessionId, token)
        log.info('bridge.ensure.failed', { sessionId, stage: 'connect', errorCode: 'connect_timeout' })
        reject(new BridgeError('connect_timeout', MESSAGES.notReady))
      }, connectTimeoutMs)
    })

    log.info('bridge.ensure.connected', { sessionId, waitMs: Math.max(0, now() - startedAt) })
  }

  function startCallTimer(call) {
    call.timer = setTimeout(() => {
      if (call.settled) return
      call.settled = true
      if (inFlight.get(call.sessionId) === call) inFlight.delete(call.sessionId)
      log.info('bridge.call.timed_out', {
        sessionId: call.sessionId,
        callId: call.id,
        timeoutMs: callTimeoutMs,
      })
      log.info('bridge.ensure.failed', {
        sessionId: call.sessionId,
        stage: 'call',
        errorCode: 'call_timeout',
      })
      wakeAllClientWaiters()
      call.reject(new BridgeError('call_timeout', MESSAGES.callTimeout))
    }, callTimeoutMs)
  }

  async function runCall(sessionId, kind, payload) {
    const callId = `call-${++callSequence}`
    const codeLength = kind === 'run_script' ? String(payload.code).length : undefined
    const startFields = { sessionId, tool: kind, callId }
    if (kind === 'run_script') startFields.codeLength = codeLength
    else startFields.section = payload.section
    log.info('bridge.tool.call.start', startFields)

    const existing = inFlight.get(sessionId)
    if (existing) {
      log.info('bridge.call.rejected_busy', { sessionId, inFlightCallId: existing.id })
      log.info('bridge.ensure.failed', { sessionId, stage: 'busy', errorCode: 'busy' })
      throw new BridgeError('busy', MESSAGES.busy)
    }

    let resolveCall
    let rejectCall
    const promise = new Promise((resolve, reject) => {
      resolveCall = resolve
      rejectCall = reject
    })
    const call = {
      id: callId,
      sessionId,
      kind,
      code: payload.code,
      section: payload.section,
      codeLength,
      delivered: false,
      settled: false,
      resolve: resolveCall,
      reject: rejectCall,
      timer: null,
      startedAt: now(),
    }
    inFlight.set(sessionId, call)

    try {
      await ensureOpen(sessionId)
    } catch (error) {
      call.settled = true
      if (inFlight.get(sessionId) === call) inFlight.delete(sessionId)
      wakeAllClientWaiters()
      throw error
    }

    if (!lease || lease.sessionId !== sessionId) {
      call.settled = true
      if (inFlight.get(sessionId) === call) inFlight.delete(sessionId)
      log.info('bridge.ensure.failed', { sessionId, stage: 'call', errorCode: 'page_closed' })
      wakeAllClientWaiters()
      throw new BridgeError('page_closed', MESSAGES.pageClosed)
    }

    startCallTimer(call)
    deliverPendingCall(call)
    return await promise
  }

  function runScript(sessionId, code) {
    return runCall(sessionId, 'run_script', { code })
  }

  function guide(sessionId, section) {
    return runCall(sessionId, 'guide', { section })
  }

  function close() {
    if (closed) return
    closed = true
    if (lease?.timer) clearTimeout(lease.timer)
    lease = null
    for (const call of inFlight.values()) {
      if (call.timer) clearTimeout(call.timer)
      if (!call.settled) {
        call.settled = true
        call.reject(new BridgeError('page_closed', MESSAGES.pageClosed))
      }
    }
    inFlight.clear()
    for (const map of [pageWaiters, clientWaiters, connectWaiters]) {
      for (const set of map.values()) {
        for (const waiter of set) {
          clearWaiterTimer(waiter)
          if (map === pageWaiters) waiter.resolve({ status: 401, body: { error: 'lease_lost' } })
          else if (map === clientWaiters) waiter.resolve({ request: null, state: clientState(waiter.sessionId) })
          else waiter.reject(new BridgeError('page_closed', MESSAGES.pageClosed))
        }
      }
      map.clear()
    }
  }

  return {
    mapStore,
    pageVersion,
    issueEntry,
    pageAuth,
    pageConnect,
    pagePoll,
    pageResult,
    pageDisconnect,
    clientPoll,
    ensureOpen,
    runScript,
    guide,
    isConnected: (sessionId) => !!lease && lease.sessionId === sessionId,
    getLease: () => (lease ? { session: lease.sessionId, expiresAt: lease.expiresAt } : null),
    close,
  }
}
