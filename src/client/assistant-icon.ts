/**
 * Sidebar workspace row icon for the assistant workspace.
 *
 * The module is installed once from the client entry (t6). It reads the
 * optional DSH `workspaces` service snapshot only to confirm the workspace id
 * for the exact path reported by `assistantState()`, then injects a tiny
 * scoped <style> that swaps the workspace row's folder glyph for ICON_DATA_URL.
 * Whenever resolution or style injection is not possible it asks the host to
 * fall back to the emoji icon (and, when the capability returns, switches back
 * to css so the host restores the default title). Cleanup never changes the
 * host title mode.
 *
 * No DOM, network, real timers or globals are required for testing: every
 * edge (transport, style host, workspaces service, timers, log sink) can be
 * injected through options.
 */

import { api } from './api.js'
import type { AssistantIconMode, AssistantWorkspaceState } from './api.js'
import { ICON_DATA_URL } from './assets.js'

type LogLevel = 'info' | 'warn' | 'error'
type LogValue = string | number | boolean | null | undefined

export type AssistantIconResolveReason = 'service-missing' | 'workspace-missing' | 'path-missing' | 'matched'
export type AssistantIconModeReason =
  | 'ready'
  | 'service-missing'
  | 'workspace-missing'
  | 'style-inject-failed'
  | 'id-changed'
  | 'capability-restored'
export type AssistantIconStyleReason =
  | 'ready'
  | 'id-changed'
  | 'workspace-removed'
  | 'capability-lost'
  | 'disposed'

export const ASSISTANT_ICON_STYLE_MARKER = 'data-petit-planet-assistant-icon'
export const DEFAULT_ASSISTANT_ICON_POLL_MS = 1000

const LOG_PREFIX = '[petit-planet]'

/** Minimal style element shape the default DOM host and test fakes satisfy. */
export interface AssistantIconStyleElement {
  textContent: string | null
  setAttribute(name: string, value: string): void
}

/** Injectable style host: one independent <style> element per injected workspace. */
export interface AssistantIconStyleHost {
  createElement(): AssistantIconStyleElement
  append(element: AssistantIconStyleElement): void
  remove(element: AssistantIconStyleElement): void
}

export interface AssistantIconTimers {
  setTimeout: (callback: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export interface AssistantIconWorkspaceService {
  list?: unknown
}

/** Optional Cordis-like client context; `get`/`inject` are both optional. */
export interface AssistantIconContext {
  get?: (name: string) => unknown
  inject?: (deps: string[], callback: (scope: AssistantIconContext) => void) => unknown
}

export type AssistantIconTransport = Pick<typeof api, 'assistantState' | 'assistantSetIconMode'>

export interface InstallAssistantIconOptions {
  transport?: AssistantIconTransport
  getStyleHost?: () => AssistantIconStyleHost | null | undefined
  iconUrl?: string
  /** Fixed service override (tests); takes precedence over ctx.get. */
  service?: AssistantIconWorkspaceService | null
  /** Dynamic service override (tests); takes precedence over `service` and ctx. */
  getService?: () => AssistantIconWorkspaceService | null | undefined
  timers?: AssistantIconTimers
  pollMs?: number
  log?: (level: LogLevel, line: string) => void
}

interface DocumentLike {
  createElement(tag: string): unknown
  head?: { appendChild(child: unknown): unknown } | null
  documentElement?: { appendChild(child: unknown): unknown } | null
}

function getDocument(): DocumentLike | null {
  const candidate = (globalThis as { document?: unknown }).document
  if (typeof candidate !== 'object' || candidate === null) return null
  const doc = candidate as { createElement?: unknown }
  return typeof doc.createElement === 'function' ? (candidate as DocumentLike) : null
}

const defaultStyleHost: AssistantIconStyleHost = {
  createElement() {
    const doc = getDocument()
    if (doc === null) throw new Error('document 不可用')
    return doc.createElement('style') as AssistantIconStyleElement
  },
  append(element) {
    const doc = getDocument()
    const parent = doc?.head ?? doc?.documentElement ?? null
    if (parent === null || typeof parent.appendChild !== 'function') {
      throw new Error('样式宿主不可用')
    }
    parent.appendChild(element)
  },
  remove(element) {
    const node = element as unknown as {
      remove?: () => void
      parentNode?: { removeChild?: (child: unknown) => unknown } | null
    }
    if (typeof node.remove === 'function') {
      node.remove()
      return
    }
    if (node.parentNode && typeof node.parentNode.removeChild === 'function') {
      node.parentNode.removeChild(element)
    }
  },
}

const defaultTimers: AssistantIconTimers = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms) as unknown,
  clearTimeout: (handle) =>
    globalThis.clearTimeout(handle as Parameters<typeof globalThis.clearTimeout>[0]),
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== '') return error.message
  if (typeof error === 'string' && error.trim() !== '') return error
  return '未知错误'
}

function formatLogValue(value: LogValue): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'string') {
    const clean = value.replace(/[\r\n]+/g, ' ').trim()
    return /[\s"]/.test(clean) ? JSON.stringify(clean) : clean
  }
  return String(value)
}

function escapeCssFallback(value: string): string {
  let result = ''
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    const char = value.charAt(index)
    if (code === 0x00) {
      result += '\uFFFD'
      continue
    }
    if ((code >= 0x01 && code <= 0x1f) || code === 0x7f) {
      result += `\\${code.toString(16)} `
      continue
    }
    if (index === 0 && code >= 0x30 && code <= 0x39) {
      result += `\\${code.toString(16)} `
      continue
    }
    if (index === 1 && code >= 0x30 && code <= 0x39 && value.charCodeAt(0) === 0x2d) {
      result += `\\${code.toString(16)} `
      continue
    }
    if (index === 0 && code === 0x2d && value.length === 1) {
      result += '\\-'
      continue
    }
    if (
      code >= 0x80 ||
      code === 0x2d ||
      code === 0x5f ||
      (code >= 0x30 && code <= 0x39) ||
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a)
    ) {
      result += char
      continue
    }
    result += `\\${char}`
  }
  return result
}

function escapeCssValue(value: string): string {
  const css = (globalThis as { CSS?: { escape?: unknown } }).CSS
  if (isRecord(css) && typeof css.escape === 'function') {
    try {
      const escaped = (css.escape as (input: string) => unknown).call(css, value)
      if (typeof escaped === 'string') return escaped
    } catch {
      // Fall through to the spec-compatible fallback below.
    }
  }
  return escapeCssFallback(String(value))
}

function buildAssistantIconCss(workspaceId: string, iconUrl: string): string {
  const escapedId = escapeCssValue(workspaceId)
  const row = `[data-row-key="workspace:${escapedId}"]`
  const iconSlot = `${row} > span:first-child`
  return [
    `${iconSlot} > svg { display: none; }`,
    `${iconSlot} { background: url("${iconUrl}") center / 14px 14px no-repeat; }`,
  ].join('\n')
}

function isAssistantStatus(value: string): value is AssistantWorkspaceState['status'] {
  return value === 'pending' || value === 'ready' || value === 'failed'
}

function safeGet(target: unknown, name: string): unknown {
  if (!isRecord(target)) return undefined
  try {
    const get = (target as { get?: unknown }).get
    if (typeof get !== 'function') return undefined
    return (get as (service: string) => unknown).call(target, name)
  } catch {
    return undefined
  }
}

interface WorkspaceResolution {
  list: AssistantIconWorkspaceService['list'] | null
  serviceAvailable: boolean
  snapshotAvailable: boolean
  matchedId: string | null
  reason: AssistantIconResolveReason
}

interface ActiveInjection {
  workspaceId: string
  element: AssistantIconStyleElement
  host: AssistantIconStyleHost
}

/**
 * Install the sidebar workspace icon bridge.
 *
 * @returns cleanup: removes the injected style, unsubscribes from the
 * workspaces snapshot, stops pending polling and disposes the optional
 * `ctx.inject` fiber. It never changes the host title/icon mode.
 */
export function installAssistantIcon(
  ctx?: AssistantIconContext | null,
  options: InstallAssistantIconOptions = {},
): () => void {
  const transport: AssistantIconTransport = options.transport ?? api
  const timers = options.timers ?? defaultTimers
  const pollMs = options.pollMs ?? DEFAULT_ASSISTANT_ICON_POLL_MS
  const iconUrl = options.iconUrl ?? ICON_DATA_URL
  const getStyleHost = options.getStyleHost ?? (() => defaultStyleHost)

  let disposed = false
  let currentState: AssistantWorkspaceState | null = null
  let stateLoading = false

  let pollTimer: unknown = null
  let pollTimerActive = false
  let pollAttempt = 0

  let injected: ActiveInjection | null = null
  let lastWorkspaceId: string | null = null

  let subscribedList: AssistantIconWorkspaceService['list'] | null = null
  let subscriptionUnsubscribe: (() => void) | null = null

  let injectedScope: AssistantIconContext | null = null
  let injectFiber: unknown = null

  let requestedMode: AssistantIconMode | null = null
  let degraded = false
  let modeEpoch = 0
  let modeQueue: Promise<void> = Promise.resolve()

  function writeLog(level: LogLevel, event: string, fields: Record<string, LogValue>): void {
    const parts = Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${formatLogValue(value)}`)
    const line = `${LOG_PREFIX} event=${event}${parts.length > 0 ? ` ${parts.join(' ')}` : ''}`
    if (options.log) options.log(level, line)
    else if (level === 'warn') console.warn(line)
    else if (level === 'error') console.error(line)
    else console.info(line)
  }

  function resolveService(): AssistantIconWorkspaceService | null {
    if (typeof options.getService === 'function') {
      try {
        const value = options.getService()
        return isRecord(value) ? (value as AssistantIconWorkspaceService) : null
      } catch {
        return null
      }
    }
    if (Object.prototype.hasOwnProperty.call(options, 'service')) {
      return isRecord(options.service) ? (options.service as AssistantIconWorkspaceService) : null
    }
    let candidate: unknown
    if (isRecord(ctx) && typeof (ctx as { get?: unknown }).get === 'function') {
      candidate = safeGet(ctx, 'workspaces')
    } else {
      candidate = safeGet(injectedScope, 'workspaces')
    }
    return isRecord(candidate) ? (candidate as AssistantIconWorkspaceService) : null
  }

  function resolveWorkspace(path: string): WorkspaceResolution {
    const service = resolveService()
    let rawList: unknown
    try {
      rawList = service === null ? undefined : (service as { list?: unknown }).list
    } catch {
      rawList = undefined
    }

    let list: AssistantIconWorkspaceService['list'] | null = null
    if (isRecord(rawList)) {
      try {
        const getSnapshot = (rawList as { getSnapshot?: unknown }).getSnapshot
        if (typeof getSnapshot === 'function') list = rawList
      } catch {
        list = null
      }
    }
    const serviceAvailable = list !== null

    let snapshotAvailable = false
    let items: unknown[] = []
    if (list !== null) {
      try {
        const getSnapshot = (list as { getSnapshot?: unknown }).getSnapshot
        if (typeof getSnapshot === 'function') {
          const snapshot = (getSnapshot as () => unknown).call(list)
          if (isRecord(snapshot) && Array.isArray(snapshot.items)) {
            snapshotAvailable = true
            items = snapshot.items
          }
        }
      } catch {
        snapshotAvailable = false
      }
    }

    let matchedId: string | null = null
    let reason: AssistantIconResolveReason
    if (!serviceAvailable) {
      reason = 'service-missing'
    } else if (!snapshotAvailable) {
      reason = 'workspace-missing'
    } else if (typeof path !== 'string' || path === '') {
      reason = 'path-missing'
    } else {
      for (const item of items) {
        if (!isRecord(item) || item.path !== path) continue
        const id = item.workspaceId
        if (typeof id === 'string' && id !== '') {
          matchedId = id
          break
        }
      }
      reason = matchedId !== null ? 'matched' : 'workspace-missing'
    }

    return { list, serviceAvailable, snapshotAvailable, matchedId, reason }
  }

  function unsubscribeCurrent(): void {
    const unsubscribe = subscriptionUnsubscribe
    subscriptionUnsubscribe = null
    subscribedList = null
    if (unsubscribe === null) return
    try {
      unsubscribe()
    } catch (error) {
      writeLog('warn', 'assistant.icon.subscribe', { outcome: 'failed', message: errorMessage(error) })
    }
  }

  function syncSubscription(list: AssistantIconWorkspaceService['list'] | null): void {
    if (list === null || !isRecord(list)) {
      if (subscribedList !== null) unsubscribeCurrent()
      return
    }
    let subscribe: unknown
    try {
      subscribe = (list as { subscribe?: unknown }).subscribe
    } catch {
      subscribe = undefined
    }
    if (typeof subscribe !== 'function') {
      if (subscribedList !== null) unsubscribeCurrent()
      return
    }
    if (subscribedList === list) return
    unsubscribeCurrent()
    try {
      const unsubscribe = (subscribe as (listener: () => void) => unknown).call(list, () => {
        onSnapshotChange()
      })
      subscribedList = list
      subscriptionUnsubscribe = typeof unsubscribe === 'function' ? (unsubscribe as () => void) : null
    } catch (error) {
      writeLog('warn', 'assistant.icon.subscribe', { outcome: 'failed', message: errorMessage(error) })
    }
  }

  function clearPollTimer(): void {
    if (!pollTimerActive) return
    timers.clearTimeout(pollTimer)
    pollTimer = null
    pollTimerActive = false
  }

  function stopPolling(): void {
    clearPollTimer()
    pollAttempt = 0
  }

  function schedulePoll(): void {
    if (disposed || pollTimerActive) return
    pollAttempt += 1
    writeLog('info', 'assistant.icon.poll', {
      status: 'pending',
      attempt: pollAttempt,
      intervalMs: pollMs,
    })
    pollTimerActive = true
    pollTimer = timers.setTimeout(() => {
      pollTimer = null
      pollTimerActive = false
      if (disposed) return
      void loadState()
    }, pollMs)
  }

  function resolveStyleHost(): AssistantIconStyleHost {
    let host: unknown
    try {
      host = getStyleHost()
    } catch (error) {
      throw new Error(errorMessage(error))
    }
    if (
      !isRecord(host) ||
      typeof (host as { createElement?: unknown }).createElement !== 'function' ||
      typeof (host as { append?: unknown }).append !== 'function' ||
      typeof (host as { remove?: unknown }).remove !== 'function'
    ) {
      throw new Error('样式宿主不可用')
    }
    return host as unknown as AssistantIconStyleHost
  }

  function removeStyle(reason: AssistantIconStyleReason): boolean {
    const current = injected
    if (current === null) return false
    injected = null
    try {
      current.host.remove(current.element)
      writeLog('info', 'assistant.icon.style', {
        workspaceId: current.workspaceId,
        action: 'remove',
        reason,
      })
      return true
    } catch (error) {
      writeLog('error', 'assistant.icon.style', {
        workspaceId: current.workspaceId,
        action: 'failed',
        reason,
        message: errorMessage(error),
      })
      return false
    }
  }

  function requestMode(
    mode: AssistantIconMode,
    reason: AssistantIconModeReason,
    workspaceId: string | null,
    force = false,
  ): void {
    if (disposed) return
    if (!force && requestedMode === mode) return
    modeEpoch += 1
    const epoch = modeEpoch
    requestedMode = mode
    if (mode === 'emoji') degraded = true

    const run = async (): Promise<void> => {
      if (disposed) return
      writeLog('info', 'assistant.icon.mode', {
        mode,
        reason,
        workspaceId,
        outcome: 'requested',
      })
      let result: unknown
      try {
        result = await transport.assistantSetIconMode(mode)
      } catch (error) {
        result = { ok: false, error: { kind: 'network', message: errorMessage(error) } }
      }
      if (disposed) return
      if (isRecord(result) && result.ok === true) {
        if (epoch === modeEpoch && mode === 'css') degraded = false
        writeLog('info', 'assistant.icon.mode', {
          mode,
          reason,
          workspaceId,
          outcome: 'ok',
        })
        return
      }
      let message = '图标模式切换失败'
      if (
        isRecord(result) &&
        isRecord(result.error) &&
        typeof result.error.message === 'string' &&
        result.error.message.trim() !== ''
      ) {
        message = result.error.message
      }
      writeLog('warn', 'assistant.icon.mode', {
        mode,
        reason,
        workspaceId,
        outcome: 'failed',
        message,
      })
      if (epoch === modeEpoch) requestedMode = null
    }
    modeQueue = modeQueue.then(run, run)
  }

  function applyMatchedWorkspace(workspaceId: string): void {
    const replacing = injected !== null && injected.workspaceId !== workspaceId
    if (replacing) removeStyle('id-changed')

    if (injected === null || injected.workspaceId !== workspaceId) {
      try {
        const host = resolveStyleHost()
        const element = host.createElement()
        if (!isRecord(element) || typeof (element as { setAttribute?: unknown }).setAttribute !== 'function') {
          throw new Error('样式元素不可用')
        }
        element.setAttribute(ASSISTANT_ICON_STYLE_MARKER, '')
        element.textContent = buildAssistantIconCss(workspaceId, iconUrl)
        host.append(element)
        injected = { workspaceId, element, host }
        writeLog('info', 'assistant.icon.style', {
          workspaceId,
          action: 'inject',
          reason: replacing ? 'id-changed' : 'ready',
        })
      } catch (error) {
        writeLog('error', 'assistant.icon.style', {
          workspaceId,
          action: 'failed',
          reason: replacing ? 'id-changed' : 'ready',
          message: errorMessage(error),
        })
        requestMode('emoji', 'style-inject-failed', workspaceId)
        return
      }
    }

    if (replacing) requestMode('css', 'id-changed', workspaceId, true)
    else if (degraded) requestMode('css', 'capability-restored', workspaceId)
    else requestMode('css', 'ready', workspaceId)
  }

  function applyUnavailableWorkspace(
    reason: AssistantIconResolveReason,
    stateWorkspaceId: string | null,
  ): void {
    if (reason === 'service-missing') {
      removeStyle('capability-lost')
      requestMode('emoji', 'service-missing', stateWorkspaceId)
      return
    }
    removeStyle('workspace-removed')
    requestMode('emoji', 'workspace-missing', stateWorkspaceId)
  }

  function reconcileReady(): void {
    if (disposed) return
    const state = currentState
    if (state === null || state.status !== 'ready') return
    const stateWorkspaceId =
      typeof state.workspaceId === 'string' && state.workspaceId !== '' ? state.workspaceId : null
    if (stateWorkspaceId === null) {
      removeStyle('capability-lost')
      return
    }
    const path = typeof state.path === 'string' ? state.path : ''
    const resolution = resolveWorkspace(path)
    syncSubscription(resolution.list)

    writeLog(resolution.matchedId !== null ? 'info' : 'warn', 'assistant.icon.resolve', {
      serviceAvailable: resolution.serviceAvailable,
      snapshotAvailable: resolution.snapshotAvailable,
      matched: resolution.matchedId !== null,
      reason: resolution.reason,
    })

    if (resolution.matchedId !== null) {
      lastWorkspaceId = resolution.matchedId
      applyMatchedWorkspace(resolution.matchedId)
    } else {
      applyUnavailableWorkspace(resolution.reason, stateWorkspaceId)
    }
  }

  function onSnapshotChange(): void {
    if (disposed) return
    if (currentState === null || currentState.status !== 'ready') return
    reconcileReady()
  }

  function onServiceMayHaveChanged(): void {
    if (disposed) return
    if (currentState === null || currentState.status !== 'ready') return
    reconcileReady()
  }

  async function loadState(): Promise<void> {
    if (disposed || stateLoading) return
    stateLoading = true
    let envelope: unknown
    try {
      envelope = await transport.assistantState()
    } catch (error) {
      envelope = { ok: false, error: { kind: 'network', message: errorMessage(error) } }
    }
    stateLoading = false
    if (disposed) return

    if (!isRecord(envelope)) {
      envelope = { ok: false, error: { kind: 'server', message: '工作区状态数据格式异常' } }
    }
    if ((envelope as { ok?: unknown }).ok !== true) {
      let message = '无法获取工作区状态'
      const error = (envelope as { error?: unknown }).error
      if (isRecord(error) && typeof error.message === 'string' && error.message.trim() !== '') {
        message = error.message
      }
      currentState = null
      stopPolling()
      removeStyle('capability-lost')
      writeLog('warn', 'assistant.icon.status', {
        status: 'failed',
        hasWorkspaceId: false,
        hasPath: false,
        transportError: message,
      })
      return
    }

    const rawState = (envelope as { state?: unknown }).state
    if (
      !isRecord(rawState) ||
      typeof rawState.status !== 'string' ||
      !isAssistantStatus(rawState.status)
    ) {
      currentState = null
      stopPolling()
      removeStyle('capability-lost')
      writeLog('warn', 'assistant.icon.status', {
        status: 'failed',
        hasWorkspaceId: false,
        hasPath: false,
        transportError: '工作区状态数据格式异常',
      })
      return
    }

    const state = rawState as unknown as AssistantWorkspaceState
    currentState = state
    const hasWorkspaceId = typeof state.workspaceId === 'string' && state.workspaceId !== ''
    const hasPath = typeof state.path === 'string' && state.path !== ''
    writeLog(state.status === 'failed' ? 'warn' : 'info', 'assistant.icon.status', {
      status: state.status,
      hasWorkspaceId,
      hasPath,
    })

    if (state.status === 'pending') {
      schedulePoll()
      return
    }
    stopPolling()
    if (state.status === 'failed' || !hasWorkspaceId) {
      removeStyle('capability-lost')
      return
    }
    reconcileReady()
  }

  // Kick off the first state read and watch for the optional service.
  void loadState()
  let injectFn: unknown
  try {
    injectFn = isRecord(ctx) ? (ctx as { inject?: unknown }).inject : undefined
  } catch {
    injectFn = undefined
  }
  if (isRecord(ctx) && typeof injectFn === 'function') {
    try {
      injectFiber = (injectFn as (deps: string[], callback: (scope: AssistantIconContext) => void) => unknown).call(
        ctx,
        ['workspaces'],
        (scope: AssistantIconContext) => {
          if (disposed) return
          if (isRecord(scope) && typeof (scope as { get?: unknown }).get === 'function') {
            injectedScope = scope
          }
          onServiceMayHaveChanged()
        },
      )
    } catch {
      injectFiber = null
    }
  }

  return function dispose(): void {
    if (disposed) return
    disposed = true
    stopPolling()
    const styleRemoved = removeStyle('disposed')
    unsubscribeCurrent()
    const fiber = injectFiber
    injectFiber = null
    if (isRecord(fiber) && typeof (fiber as { dispose?: unknown }).dispose === 'function') {
      try {
        ;(fiber as { dispose: () => unknown }).dispose()
      } catch {
        // Cleanup is best-effort and must never throw.
      }
    }
    writeLog('info', 'assistant.icon.dispose', {
      workspaceId: lastWorkspaceId,
      styleRemoved,
      unsubscribed: true,
    })
  }
}
