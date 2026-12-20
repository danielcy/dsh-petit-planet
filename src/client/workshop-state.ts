/**
 * Shared workshop state and the client-level poller.
 *
 * The poller is installed by the client plugin entry, not by the panel: it
 * must keep polling while the sidebar is closed so an assistant tool call can
 * auto-open the 【工坊】 tab in the right session. The panel reads the same
 * module state, consumes a pending request on mount, and switches to the
 * workshop tab when a request arrives while it is already mounted.
 */

import { writeClientLog } from './log.js'
import { requestWorkshopPoll, WORKSHOP_WAIT_MS } from './workshop-api.js'
import type { WorkshopOpenRequest, WorkshopPollResult, WorkshopPollState, WorkshopRequestOptions } from './workshop-api.js'

export type WorkshopTab = 'archive' | 'codex' | 'guide' | 'online' | 'workshop'
export type WorkshopTabSource = 'click' | 'keyboard' | 'auto'
export type WorkshopStatusKind = 'loading' | 'ready' | 'plugin_missing' | 'occupied' | 'in_use' | 'version_mismatch' | 'error'
export type WorkshopNoticeKey = 'busy' | 'idle'

export const WORKSHOP_NOTICE_TEXT = '谷地助理正在工作，请不要关闭此页面，否则无法继续编辑'
export const WORKSHOP_BUSY_TEXT = '正在操作…'
export const WORKSHOP_PLUGIN_MISSING_TEXT = '工坊插件未启用或未安装，请安装并启用 dsh-petit-workshop'
export const WORKSHOP_OCCUPIED_TEXT = '工坊正在另一个会话中使用，关闭另一个会话的工坊后可重试'
export const WORKSHOP_SAME_SESSION_IN_USE_TEXT =
  '工坊正在此会话的另一个页面或窗口中打开，请先关闭或刷新那个页面后再重试'
export const WORKSHOP_VERSION_MISMATCH_TEXT = '请刷新页面或升级工坊插件'

export interface WorkshopNoticeState {
  busy: boolean
  textKey: WorkshopNoticeKey
}

export interface WorkshopClientState {
  tab: WorkshopTab
  activeRequest: WorkshopOpenRequest | null
  pendingRequest: WorkshopOpenRequest | null
  pollState: WorkshopPollState
  pollMissing: boolean
  pollError: boolean
  sessionId: string | null
  panelMounted: boolean
  notice: WorkshopNoticeState
}

const IDLE_POLL_STATE: WorkshopPollState = { pageConnected: false, busy: false, occupiedByOther: false }

function initialState(): WorkshopClientState {
  return {
    tab: 'archive',
    activeRequest: null,
    pendingRequest: null,
    pollState: { ...IDLE_POLL_STATE },
    pollMissing: false,
    pollError: false,
    sessionId: null,
    panelMounted: false,
    notice: { busy: false, textKey: 'idle' },
  }
}

let state: WorkshopClientState = initialState()
let panelCount = 0
const listeners = new Set<() => void>()

function setState(patch: Partial<WorkshopClientState>): void {
  const previous = state as unknown as Record<string, unknown>
  const next = patch as unknown as Record<string, unknown>
  let changed = false
  for (const key of Object.keys(next)) {
    if (previous[key] !== next[key]) {
      changed = true
      break
    }
  }
  if (!changed) return
  state = { ...state, ...patch }
  for (const listener of [...listeners]) {
    try {
      listener()
    } catch {
      // A broken subscriber must never take the poller or the store down.
    }
  }
}

export function getWorkshopState(): WorkshopClientState {
  return state
}

export function subscribeWorkshopState(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Test seam: clear the module store between cases. */
export function resetWorkshopState(): void {
  state = initialState()
  panelCount = 0
  for (const listener of [...listeners]) {
    try {
      listener()
    } catch {
      // ignore
    }
  }
}

/** Record a tab selection (click, keyboard or auto-open). */
export function selectWorkshopTab(tab: WorkshopTab, source: WorkshopTabSource = 'click'): void {
  writeClientLog('info', 'workshop.tab.select', { tab, source })
  if (state.tab !== tab) setState({ tab })
}

export function setWorkshopPollState(next: WorkshopPollState): void {
  const normalized: WorkshopPollState = {
    pageConnected: Boolean(next.pageConnected),
    busy: Boolean(next.busy),
    occupiedByOther: Boolean(next.occupiedByOther),
  }
  const current = state.pollState
  if (
    current.pageConnected === normalized.pageConnected &&
    current.busy === normalized.busy &&
    current.occupiedByOther === normalized.occupiedByOther
  ) {
    return
  }
  const busyChanged = current.busy !== normalized.busy
  if (!busyChanged) {
    setState({ pollState: normalized })
    return
  }
  const textKey: WorkshopNoticeKey = normalized.busy ? 'busy' : 'idle'
  writeClientLog('info', 'workshop.notice.state', { busy: normalized.busy, textKey })
  setState({ pollState: normalized, notice: { busy: normalized.busy, textKey } })
}

function mergeActiveRequest(request: WorkshopOpenRequest): WorkshopOpenRequest {
  // A focus request must stay URL-less: reusing an old token would make the
  // pane navigate to a non-issued token, get 401 bad_token and replace the
  // live lease. Reveal-only semantics are decided by the pane (live frame).
  return request
}

/** Publish an open/focus request from the poller into shared panel state. */
export function publishWorkshopRequest(request: WorkshopOpenRequest): void {
  const panelMounted = panelCount > 0
  writeClientLog('info', 'workshop.autoopen.received', {
    sessionId: request.sessionId,
    requestType: request.type,
    panelMounted,
  })
  if (!panelMounted) {
    setState({ pendingRequest: request })
    return
  }
  const activeRequest = mergeActiveRequest(request)
  writeClientLog('info', 'workshop.tab.select', { tab: 'workshop', source: 'auto' })
  setState({ tab: 'workshop', activeRequest, pendingRequest: null })
}

/** Consume an auto-open request saved while the panel was unmounted. */
export function consumePendingWorkshopRequest(): WorkshopOpenRequest | null {
  const pending = state.pendingRequest
  if (pending === null) return null
  writeClientLog('info', 'workshop.autoopen.pending_consumed', { sessionId: pending.sessionId })
  writeClientLog('info', 'workshop.tab.select', { tab: 'workshop', source: 'auto' })
  setState({ pendingRequest: null, activeRequest: pending, tab: 'workshop' })
  return pending
}

/**
 * Register a mounted panel. The returned cleanup closes the panel's workshop
 * session: unmounting the sidebar tab drops the active request and returns the
 * next mount to the default archive tab.
 */
export function registerWorkshopPanel(): () => void {
  panelCount += 1
  if (panelCount === 1) setState({ panelMounted: true })
  let released = false
  return () => {
    if (released) return
    released = true
    panelCount = Math.max(0, panelCount - 1)
    if (panelCount === 0) {
      setState({ panelMounted: false, activeRequest: null, tab: 'archive' })
    }
  }
}

export interface WorkshopPollerTimers {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

export interface WorkshopPollerOptions {
  getSessionId: () => string | undefined
  subscribeSession?: (listener: () => void) => () => void
  /** Every known session id; enables concurrent per-session long polls. */
  listSessions?: () => ReadonlyArray<string>
  /** Notify when the set of sessions changes. */
  subscribeSessions?: (listener: () => void) => () => void
  /** Current main-view session (defaults to getSessionId). */
  getCurrentSessionId?: () => string | undefined
  openTabIn?: (sessionId: string, kind: string) => void
  /** Switch the main view so a background session's panel can mount. */
  openSession?: (sessionId: string) => void
  poll?: (sessionId: string, waitMs: number, options: WorkshopRequestOptions) => Promise<WorkshopPollResult>
  waitMs?: number
  /** Base delay for the first retry; doubles on each consecutive failure. */
  retryMs?: number
  /** Upper bound for the exponential retry delay (default 30000ms). */
  maxRetryMs?: number
  noSessionMs?: number
  timers?: WorkshopPollerTimers
  publish?: (request: WorkshopOpenRequest) => void
}

export interface WorkshopPoller {
  start(): void
  stop(): void
}

const defaultTimers: WorkshopPollerTimers = {
  setTimeout(callback, ms) {
    const handle = globalThis.setTimeout(callback, ms) as unknown as { unref?: () => void }
    // Never keep a Node test process alive on a poll retry timer.
    if (handle && typeof handle.unref === 'function') handle.unref()
    return handle
  },
  clearTimeout(handle) {
    globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>)
  },
}

/**
 * Create the client-level long-poll loop. All side effects (session source,
 * transport, timers, sidebar opener, publisher) are injectable so tests never
 * touch the network or real timers.
 */
export function createWorkshopPoller(options: WorkshopPollerOptions): WorkshopPoller {
  const timers = options.timers ?? defaultTimers
  const waitMs = options.waitMs ?? WORKSHOP_WAIT_MS
  const retryMs = Math.max(1, options.retryMs ?? 1000)
  const maxRetryMs = Math.max(retryMs, options.maxRetryMs ?? 30000)
  const noSessionMs = options.noSessionMs ?? 1000
  const poll = options.poll ?? requestWorkshopPoll
  const publish = options.publish ?? publishWorkshopRequest

  let disposed = false
  let started = false
  let unsubscribe: (() => void) | null = null
  let unsubscribeSessions: (() => void) | null = null
  let hasDiscoveryTimer = false
  let discoveryTimer: unknown = null
  let activeSessionId: string | undefined
  interface PollLoop {
    sessionId: string
    controller: AbortController | null
    timer: unknown
    hasTimer: boolean
    failureCount: number
    lastErrorKey: string
    removed: boolean
  }
  const loops = new Map<string, PollLoop>()

  function readCurrent(): string | undefined {
    try {
      const value =
        typeof options.getCurrentSessionId === 'function'
          ? options.getCurrentSessionId()
          : options.getSessionId()
      return typeof value === 'string' && value.length > 0 ? value : undefined
    } catch {
      return undefined
    }
  }

  function readSessions(current: string | undefined): string[] {
    const ids: string[] = []
    if (typeof options.listSessions === 'function') {
      try {
        for (const id of options.listSessions()) {
          if (typeof id === 'string' && id.length > 0) ids.push(id)
        }
      } catch {
        // A throwing list simply behaves like "no known sessions".
      }
    }
    if (current !== undefined && !ids.includes(current)) ids.push(current)
    return [...new Set(ids)]
  }

  function clearLoopTimer(loop: PollLoop): void {
    if (!loop.hasTimer) return
    loop.hasTimer = false
    const handle = loop.timer
    loop.timer = null
    try {
      timers.clearTimeout(handle)
    } catch {
      // ignore timer cleanup failures
    }
  }

  function scheduleLoop(loop: PollLoop, ms: number): void {
    if (disposed || loop.removed) return
    clearLoopTimer(loop)
    loop.hasTimer = true
    loop.timer = timers.setTimeout(() => {
      loop.hasTimer = false
      loop.timer = null
      void tickLoop(loop)
    }, ms)
  }

  function clearDiscoveryTimer(): void {
    if (!hasDiscoveryTimer) return
    hasDiscoveryTimer = false
    const handle = discoveryTimer
    discoveryTimer = null
    try {
      timers.clearTimeout(handle)
    } catch {
      // ignore timer cleanup failures
    }
  }

  function scheduleDiscovery(): void {
    if (disposed) return
    clearDiscoveryTimer()
    hasDiscoveryTimer = true
    discoveryTimer = timers.setTimeout(() => {
      hasDiscoveryTimer = false
      discoveryTimer = null
      sync()
    }, noSessionMs)
  }

  function removeLoop(loop: PollLoop): void {
    if (loop.removed) return
    loop.removed = true
    clearLoopTimer(loop)
    if (loop.controller !== null) {
      loop.controller.abort()
      loop.controller = null
    }
    loops.delete(loop.sessionId)
  }

  function handleRequest(request: WorkshopOpenRequest, state?: WorkshopPollState): boolean {
    const kind = 'planet'
    let ok = false
    try {
      if (typeof options.openTabIn === 'function') {
        options.openTabIn(request.sessionId, kind)
        ok = true
      }
    } catch {
      ok = false
    }
    writeClientLog(ok ? 'info' : 'warn', 'workshop.autoopen.open_tab', {
      sessionId: request.sessionId,
      kind,
      ok,
    })
    // A request can arrive for a background session while the user is viewing
    // another one. Switch the main view so that session's sidebar panel mounts
    // and can connect; the current session's flow is untouched.
    const current = readCurrent() ?? activeSessionId
    let switched = false
    if (typeof options.openSession === 'function' && request.sessionId !== current) {
      try {
        options.openSession(request.sessionId)
        switched = true
      } catch {
        switched = false
      }
      writeClientLog(switched ? 'info' : 'warn', 'workshop.autoopen.open_session', {
        sessionId: request.sessionId,
        ok: switched,
      })
      // Publish the target session's poll state before the request so its
      // pane mounts already knowing whether the page is connected elsewhere.
      if (switched && state) setWorkshopPollState(state)
    }
    try {
      publish(request)
    } catch {
      // A publisher failure must not kill the poll loop.
    }
    return switched
  }

  async function tickLoop(loop: PollLoop): Promise<void> {
    if (disposed || loop.removed) return
    const sessionId = loop.sessionId
    const controller = new AbortController()
    loop.controller = controller
    let result: WorkshopPollResult
    try {
      result = await poll(sessionId, waitMs, { signal: controller.signal })
    } catch {
      result = { ok: false, kind: 'error', status: null, reason: 'network' }
    }
    if (disposed || loop.removed || loop.controller !== controller) return
    loop.controller = null

    const current = readCurrent() ?? activeSessionId
    // The shared poll state describes the session whose panel is on screen.
    // Background sessions still poll and publish requests, but must not
    // overwrite the current session's notice/occupied state.
    const isCurrent = current === sessionId

    if (!result.ok) {
      const reason = result.reason
      const key = `${result.status}:${reason}`
      if (key !== loop.lastErrorKey) {
        loop.lastErrorKey = key
        writeClientLog('warn', 'workshop.poll.error', { sessionId, status: result.status, reason })
      }
      if (isCurrent) {
        if (result.kind === 'plugin_missing') setState({ pollMissing: true, pollError: false })
        else setState({ pollMissing: false, pollError: true })
      }
      const delay = Math.min(maxRetryMs, retryMs * 2 ** Math.min(loop.failureCount, 30))
      loop.failureCount += 1
      scheduleLoop(loop, delay)
      return
    }

    loop.failureCount = 0
    loop.lastErrorKey = ''
    if (isCurrent) {
      setState({ pollMissing: false, pollError: false, sessionId })
      if (result.request !== null) handleRequest(result.request)
      setWorkshopPollState(result.state)
    } else if (result.request !== null) {
      // When a background request switches the main view, share that session's
      // poll state before its pane can mount, so a focus without a live iframe
      // is seen as "in use" rather than stealing the lease.
      handleRequest(result.request, result.state)
    }
    scheduleLoop(loop, 0)
  }

  function sync(): void {
    if (disposed) return
    const current = readCurrent()
    const ids = readSessions(current)
    if (ids.length === 0) {
      for (const loop of [...loops.values()]) removeLoop(loop)
      clearDiscoveryTimer()
      activeSessionId = undefined
      if (state.sessionId !== null) setState({ sessionId: null })
      scheduleDiscovery()
      return
    }
    clearDiscoveryTimer()
    const wanted = new Set(ids)
    for (const loop of [...loops.values()]) {
      if (!wanted.has(loop.sessionId)) removeLoop(loop)
    }
    const effective =
      current ??
      (state.sessionId !== null && ids.includes(state.sessionId) ? state.sessionId : ids[0])
    activeSessionId = effective
    if (effective !== undefined && state.sessionId !== effective) setState({ sessionId: effective })
    for (const id of ids) {
      if (loops.has(id)) continue
      const loop: PollLoop = {
        sessionId: id,
        controller: null,
        timer: null,
        hasTimer: false,
        failureCount: 0,
        lastErrorKey: '',
        removed: false,
      }
      loops.set(id, loop)
      void tickLoop(loop)
    }
  }

  return {
    start() {
      if (started || disposed) return
      started = true
      if (typeof options.subscribeSession === 'function') {
        try {
          unsubscribe = options.subscribeSession(sync)
        } catch {
          unsubscribe = null
        }
      }
      if (typeof options.subscribeSessions === 'function') {
        try {
          unsubscribeSessions = options.subscribeSessions(sync)
        } catch {
          unsubscribeSessions = null
        }
      }
      sync()
    },
    stop() {
      disposed = true
      started = false
      if (unsubscribe !== null) {
        try {
          unsubscribe()
        } catch {
          // ignore unsubscribe failures
        }
        unsubscribe = null
      }
      if (unsubscribeSessions !== null) {
        try {
          unsubscribeSessions()
        } catch {
          // ignore unsubscribe failures
        }
        unsubscribeSessions = null
      }
      for (const loop of [...loops.values()]) removeLoop(loop)
      clearDiscoveryTimer()
    },
  }
}
