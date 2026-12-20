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

/**
 * Publish a request for a session that is not (yet) on screen. The currently
 * mounted panel belongs to another session and its cleanup clears
 * `activeRequest`, so a background request must stay pending until the target
 * session's panel mounts and consumes it.
 */
export function publishPendingWorkshopRequest(request: WorkshopOpenRequest): void {
  const panelMounted = panelCount > 0
  writeClientLog('info', 'workshop.autoopen.received', {
    sessionId: request.sessionId,
    requestType: request.type,
    panelMounted,
  })
  setState({ pendingRequest: request })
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
  /**
   * Wait used for background sessions. Must stay short (default 0): the host
   * answers immediately, so a background session never holds a browser
   * connection open. Only the current session owns a long poll.
   */
  backgroundWaitMs?: number
  /** Spacing between background short polls while rotating (default 50ms). */
  backgroundIntervalMs?: number
  /** Delay between tab-open attempts while the sidebar adopts (default 100ms). */
  tabOpenRetryMs?: number
  /** Give up retrying a background tab open after this long (default 2000ms). */
  tabOpenTimeoutMs?: number
  /**
   * Tabs known for a session. DSH's SidebarRightController exposes this as
   * `tabsIn(sessionId)`; before the session's sidebar store is adopted it
   * returns an empty list, which is how the poller knows to keep retrying.
   */
  tabsIn?: (sessionId: string) => ReadonlyArray<{ kind?: string } | string> | undefined
  /** Currently mounted sidebar session, when the host exposes it. */
  getMountedSessionId?: () => string | undefined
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
 * Create the client-level poller.
 *
 * Only the current session owns a long poll (`waitMs`). Every other known
 * session is visited by a single background scheduler that uses short polls
 * (`backgroundWaitMs`, default 0) with a small delay between visits and a
 * round-robin cursor. This keeps at most two HTTP requests in flight no matter
 * how many sessions exist, while still discovering a background session's
 * request within a few hundred milliseconds.
 *
 * A background open request first switches the main view (`openSession`), then
 * publishes the request and poll state as pending, and finally opens the
 * sidebar tab once that session's sidebar store has been adopted. DSH's
 * `openTabIn` is a no-op before adoption, so the poller retries with a bounded
 * timer and stops as soon as `tabsIn` reports the tab.
 */
export function createWorkshopPoller(options: WorkshopPollerOptions): WorkshopPoller {
  const timers = options.timers ?? defaultTimers
  const waitMs = options.waitMs ?? WORKSHOP_WAIT_MS
  const backgroundWaitMs = Math.max(0, options.backgroundWaitMs ?? 0)
  const backgroundIntervalMs = Math.max(0, options.backgroundIntervalMs ?? 50)
  const tabOpenRetryMs = Math.max(1, options.tabOpenRetryMs ?? 100)
  const tabOpenTimeoutMs = Math.max(tabOpenRetryMs, options.tabOpenTimeoutMs ?? 2000)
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

  interface CurrentPoll {
    sessionId: string
    controller: AbortController | null
    timer: unknown
    hasTimer: boolean
    inFlight: boolean
    failureCount: number
    lastErrorKey: string
  }
  let currentPoll: CurrentPoll | null = null

  interface BackgroundState {
    timer: unknown
    hasTimer: boolean
    inFlight: { sessionId: string; controller: AbortController } | null
    cursor: string | null
    failureCount: number
    lastErrorKey: string
  }
  const background: BackgroundState = {
    timer: null,
    hasTimer: false,
    inFlight: null,
    cursor: null,
    failureCount: 0,
    lastErrorKey: '',
  }

  interface PendingTabOpen {
    sessionId: string
    kind: string
    attempts: number
    maxAttempts: number
    timer: unknown
    hasTimer: boolean
    openedAfterMount: boolean
  }
  const pendingTabs = new Map<string, PendingTabOpen>()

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

  function effectiveCurrent(): string | undefined {
    return readCurrent() ?? activeSessionId
  }

  function readMountedSession(): string | undefined {
    if (typeof options.getMountedSessionId !== 'function') return undefined
    try {
      const value = options.getMountedSessionId()
      return typeof value === 'string' && value.length > 0 ? value : undefined
    } catch {
      return undefined
    }
  }

  /**
   * Whether the tab is already open in the session's adopted store.
   * `undefined` means the host exposes no way to observe it.
   */
  function tabIsOpen(sessionId: string, kind: string): boolean | undefined {
    if (typeof options.tabsIn !== 'function') return undefined
    let tabs: ReadonlyArray<{ kind?: string } | string> | undefined
    try {
      tabs = options.tabsIn(sessionId)
    } catch {
      return undefined
    }
    if (!Array.isArray(tabs)) return false
    return tabs.some((entry) => (typeof entry === 'string' ? entry === kind : entry?.kind === kind))
  }

  function clearTimer(handle: unknown, has: boolean): void {
    if (!has) return
    try {
      timers.clearTimeout(handle)
    } catch {
      // ignore timer cleanup failures
    }
  }

  function clearDiscoveryTimer(): void {
    if (!hasDiscoveryTimer) return
    hasDiscoveryTimer = false
    const handle = discoveryTimer
    discoveryTimer = null
    clearTimer(handle, true)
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

  function clearCurrentTimer(cp: CurrentPoll): void {
    if (!cp.hasTimer) return
    cp.hasTimer = false
    const handle = cp.timer
    cp.timer = null
    clearTimer(handle, true)
  }

  function scheduleCurrent(cp: CurrentPoll, ms: number): void {
    if (disposed || currentPoll !== cp) return
    if (cp.inFlight) return
    clearCurrentTimer(cp)
    cp.hasTimer = true
    cp.timer = timers.setTimeout(() => {
      cp.hasTimer = false
      cp.timer = null
      void tickCurrent(cp)
    }, ms)
  }

  function stopCurrent(abort: boolean): void {
    const cp = currentPoll
    if (cp === null) return
    currentPoll = null
    clearCurrentTimer(cp)
    if (abort && cp.controller !== null) {
      cp.controller.abort()
      cp.controller = null
    }
  }

  function ensureCurrent(sessionId: string): void {
    if (currentPoll !== null && currentPoll.sessionId === sessionId) return
    stopCurrent(true)
    const cp: CurrentPoll = {
      sessionId,
      controller: null,
      timer: null,
      hasTimer: false,
      inFlight: false,
      failureCount: 0,
      lastErrorKey: '',
    }
    currentPoll = cp
    void tickCurrent(cp)
  }

  function clearBackgroundTimer(): void {
    if (!background.hasTimer) return
    background.hasTimer = false
    const handle = background.timer
    background.timer = null
    clearTimer(handle, true)
  }

  function scheduleBackground(ms: number): void {
    if (disposed) return
    // A background request is already in flight; its completion schedules the
    // next visit. Scheduling now would create a timer that fires while busy and
    // silently stops the rotation.
    if (background.inFlight !== null) return
    clearBackgroundTimer()
    background.hasTimer = true
    background.timer = timers.setTimeout(() => {
      background.hasTimer = false
      background.timer = null
      void tickBackground()
    }, ms)
  }

  function backgroundSessionIds(): string[] {
    const current = effectiveCurrent()
    return readSessions(current).filter((id) => id !== current)
  }

  function stopBackground(abort: boolean): void {
    clearBackgroundTimer()
    if (abort && background.inFlight !== null) {
      const controller = background.inFlight.controller
      background.inFlight = null
      controller.abort()
    }
  }

  function clearPendingTab(entry: PendingTabOpen): void {
    if (!entry.hasTimer) return
    entry.hasTimer = false
    const handle = entry.timer
    entry.timer = null
    clearTimer(handle, true)
  }

  function removePendingTab(sessionId: string): void {
    const entry = pendingTabs.get(sessionId)
    if (entry === undefined) return
    clearPendingTab(entry)
    pendingTabs.delete(sessionId)
  }

  function finishTabOpen(
    entry: PendingTabOpen,
    ok: boolean,
    extra: Record<string, unknown> = {},
  ): void {
    clearPendingTab(entry)
    if (pendingTabs.get(entry.sessionId) === entry) pendingTabs.delete(entry.sessionId)
    writeClientLog(ok ? 'info' : 'warn', 'workshop.autoopen.open_tab', {
      sessionId: entry.sessionId,
      kind: entry.kind,
      ok,
      ...extra,
    })
  }

  function scheduleTabOpen(sessionId: string, kind: string): void {
    removePendingTab(sessionId)
    const entry: PendingTabOpen = {
      sessionId,
      kind,
      attempts: 0,
      maxAttempts: Math.max(1, Math.ceil(tabOpenTimeoutMs / tabOpenRetryMs)),
      timer: null,
      hasTimer: false,
      openedAfterMount: false,
    }
    pendingTabs.set(sessionId, entry)

    const attempt = (): void => {
      if (disposed || pendingTabs.get(sessionId) !== entry) return
      if (entry.attempts >= entry.maxAttempts) {
        finishTabOpen(entry, false, { reason: 'timeout' })
        return
      }
      entry.attempts += 1
      const already = tabIsOpen(sessionId, kind)
      if (already === true) {
        finishTabOpen(entry, true, { existing: true })
        return
      }
      const mounted = readMountedSession()
      if (
        already === undefined &&
        mounted !== undefined &&
        mounted !== sessionId
      ) {
        // The session's sidebar is not mounted yet. Calling openTabIn now is a
        // no-op; wait for the mount instead of burning attempts.
        entry.hasTimer = true
        entry.timer = timers.setTimeout(() => {
          entry.hasTimer = false
          entry.timer = null
          attempt()
        }, tabOpenRetryMs)
        return
      }
      if (
        already === undefined &&
        mounted === sessionId &&
        entry.openedAfterMount
      ) {
        // Gave the adopted store one more timer turn to expose the tab.
        finishTabOpen(entry, true)
        return
      }
      if (typeof options.openTabIn !== 'function') {
        finishTabOpen(entry, false, { reason: 'no_open_tab' })
        return
      }
      try {
        options.openTabIn(sessionId, kind)
      } catch {
        finishTabOpen(entry, false, { reason: 'threw' })
        return
      }
      if (already === undefined && mounted === sessionId) entry.openedAfterMount = true
      const opened = tabIsOpen(sessionId, kind)
      if (opened === true) {
        finishTabOpen(entry, true)
        return
      }
      if (opened === undefined && already === undefined && mounted === undefined) {
        // No read API at all: one bounded retry window, because openTabIn is
        // idempotent (it focuses an existing tab) but may no-op before adoption.
        if (entry.attempts < entry.maxAttempts) {
          entry.hasTimer = true
          entry.timer = timers.setTimeout(() => {
            entry.hasTimer = false
            entry.timer = null
            attempt()
          }, tabOpenRetryMs)
          return
        }
        finishTabOpen(entry, true)
        return
      }
      if (opened === undefined && mounted === sessionId) {
        // Mounted, but the host has no tab inventory to verify against. One
        // more turn catches a store adopted just after the mount signal.
        if (entry.attempts < entry.maxAttempts) {
          entry.hasTimer = true
          entry.timer = timers.setTimeout(() => {
            entry.hasTimer = false
            entry.timer = null
            attempt()
          }, tabOpenRetryMs)
          return
        }
        finishTabOpen(entry, true)
        return
      }
      if (entry.attempts >= entry.maxAttempts) {
        finishTabOpen(entry, false, { reason: 'timeout' })
        return
      }
      entry.hasTimer = true
      entry.timer = timers.setTimeout(() => {
        entry.hasTimer = false
        entry.timer = null
        attempt()
      }, tabOpenRetryMs)
    }
    attempt()
  }

  function openCurrentTab(sessionId: string, kind: string): void {
    removePendingTab(sessionId)
    let ok = false
    if (typeof options.openTabIn === 'function') {
      try {
        options.openTabIn(sessionId, kind)
        ok = true
      } catch {
        ok = false
      }
    }
    writeClientLog(ok ? 'info' : 'warn', 'workshop.autoopen.open_tab', {
      sessionId,
      kind,
      ok,
    })
  }

  function handleRequest(request: WorkshopOpenRequest, pollState?: WorkshopPollState): boolean {
    const kind = 'planet'
    const current = effectiveCurrent()
    if (request.sessionId === current) {
      // The current session's store is already adopted: keep the original
      // immediate flow.
      openCurrentTab(request.sessionId, kind)
      try {
        publish(request)
      } catch {
        // A publisher failure must not kill the poll loop.
      }
      return false
    }

    // Background request: switch first so the target session's sidebar store
    // gets adopted, publish its poll state and listen for the tab, then open
    // the tab once adoption is observable.
    let switched = false
    if (typeof options.openSession === 'function') {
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
    }
    if (switched && pollState) {
      // Publish the target session's poll state before the request so its
      // pane mounts already knowing whether the page is connected elsewhere.
      setWorkshopPollState(pollState)
    }
    try {
      // Never publish a background request into the currently mounted panel:
      // its unmount clears activeRequest and would lose the request.
      publishPendingWorkshopRequest(request)
    } catch {
      // A publisher failure must not kill the poll loop.
    }
    if (switched) {
      scheduleTabOpen(request.sessionId, kind)
    } else {
      // Safe degrade: no session switch (missing or throwing openSession)
      // means the target sidebar cannot be adopted. Keep the request pending
      // for a later manual switch; never open a tab in the current session.
      writeClientLog('warn', 'workshop.autoopen.open_tab', {
        sessionId: request.sessionId,
        kind,
        ok: false,
        reason: 'not_switched',
      })
    }
    return switched
  }

  async function tickCurrent(cp: CurrentPoll): Promise<void> {
    if (disposed || currentPoll !== cp || cp.inFlight) return
    const sessionId = cp.sessionId
    const controller = new AbortController()
    cp.controller = controller
    cp.inFlight = true
    let result: WorkshopPollResult
    try {
      result = await poll(sessionId, waitMs, { signal: controller.signal })
    } catch {
      result = { ok: false, kind: 'error', status: null, reason: 'network' }
    }
    if (disposed || currentPoll !== cp || cp.controller !== controller) return
    cp.controller = null
    cp.inFlight = false
    if (effectiveCurrent() !== sessionId) return

    if (!result.ok) {
      const reason = result.reason
      const key = `${result.status}:${reason}`
      if (key !== cp.lastErrorKey) {
        cp.lastErrorKey = key
        writeClientLog('warn', 'workshop.poll.error', { sessionId, status: result.status, reason })
      }
      if (result.kind === 'plugin_missing') setState({ pollMissing: true, pollError: false })
      else setState({ pollMissing: false, pollError: true })
      const delay = Math.min(maxRetryMs, retryMs * 2 ** Math.min(cp.failureCount, 30))
      cp.failureCount += 1
      scheduleCurrent(cp, delay)
      return
    }

    cp.failureCount = 0
    cp.lastErrorKey = ''
    setState({ pollMissing: false, pollError: false, sessionId })
    if (result.request !== null) handleRequest(result.request, result.state)
    // handleRequest may have switched sessions synchronously, replacing
    // currentPoll; never reschedule a poll for the session we just left.
    if (disposed || currentPoll !== cp || effectiveCurrent() !== sessionId) return
    setWorkshopPollState(result.state)
    scheduleCurrent(cp, 0)
  }

  async function tickBackground(): Promise<void> {
    if (disposed || background.inFlight !== null) return
    const ids = backgroundSessionIds()
    if (ids.length === 0) return
    let index = 0
    if (background.cursor !== null) {
      const position = ids.indexOf(background.cursor)
      index = position === -1 ? 0 : (position + 1) % ids.length
    }
    const sessionId = ids[index]
    background.cursor = sessionId
    const controller = new AbortController()
    background.inFlight = { sessionId, controller }
    let result: WorkshopPollResult
    try {
      result = await poll(sessionId, backgroundWaitMs, { signal: controller.signal })
    } catch {
      result = { ok: false, kind: 'error', status: null, reason: 'network' }
    }
    if (disposed || background.inFlight?.controller !== controller) return
    background.inFlight = null

    const effective = effectiveCurrent()
    const stillBackground = sessionId !== effective && readSessions(effective).includes(sessionId)
    if (!stillBackground) {
      scheduleBackground(0)
      return
    }

    if (!result.ok) {
      const reason = result.reason
      const key = `${sessionId}:${result.status}:${reason}`
      if (key !== background.lastErrorKey) {
        background.lastErrorKey = key
        writeClientLog('warn', 'workshop.poll.error', { sessionId, status: result.status, reason })
      }
      const delay = Math.min(maxRetryMs, retryMs * 2 ** Math.min(background.failureCount, 30))
      background.failureCount += 1
      scheduleBackground(delay)
      return
    }

    background.failureCount = 0
    background.lastErrorKey = ''
    if (result.request !== null) handleRequest(result.request, result.state)
    if (disposed) return
    scheduleBackground(backgroundIntervalMs)
  }

  function sync(): void {
    if (disposed) return
    const current = readCurrent()
    const ids = readSessions(current)
    if (ids.length === 0) {
      stopCurrent(true)
      stopBackground(true)
      for (const sessionId of [...pendingTabs.keys()]) removePendingTab(sessionId)
      background.cursor = null
      clearDiscoveryTimer()
      activeSessionId = undefined
      if (state.sessionId !== null) setState({ sessionId: null })
      scheduleDiscovery()
      return
    }
    clearDiscoveryTimer()
    const wanted = new Set(ids)
    for (const sessionId of [...pendingTabs.keys()]) {
      if (!wanted.has(sessionId)) removePendingTab(sessionId)
    }
    const effective =
      current ??
      (state.sessionId !== null && ids.includes(state.sessionId) ? state.sessionId : ids[0])
    activeSessionId = effective
    if (effective !== undefined && state.sessionId !== effective) setState({ sessionId: effective })

    // A background request that became current (or whose session disappeared)
    // must be aborted so two polls never run for the same session.
    if (
      background.inFlight !== null &&
      (background.inFlight.sessionId === effective || !wanted.has(background.inFlight.sessionId))
    ) {
      const controller = background.inFlight.controller
      background.inFlight = null
      clearBackgroundTimer()
      controller.abort()
    }

    if (effective !== undefined) ensureCurrent(effective)
    if (backgroundSessionIds().length > 0) {
      // Visit a background session promptly on start/switch; if a background
      // visit is already in flight its completion schedules the next one.
      clearBackgroundTimer()
      if (background.inFlight === null) void tickBackground()
    } else {
      clearBackgroundTimer()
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
      stopCurrent(true)
      stopBackground(true)
      for (const sessionId of [...pendingTabs.keys()]) removePendingTab(sessionId)
      background.cursor = null
      clearDiscoveryTimer()
    },
  }
}
