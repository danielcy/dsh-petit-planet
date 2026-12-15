/**
 * Inline failure notice for the assistant workspace.
 *
 * The notice is deliberately non-blocking: it renders inside the panel, never
 * opens a modal or a global toast, and never depends on the account binding
 * state. The container mounts the controller below; the pure view stays
 * renderable under SSR so the panel's location can be tested without a DOM.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

import { api } from './api.js'
import type { ApiError, AssistantWorkspaceState, Envelope } from './api.js'

const STAGE_MESSAGES: Record<string, string> = {
  directory: '无法创建或访问工作区目录',
  registry: '当前环境没有可用的工作区服务',
  create: '创建工作区失败',
  title: '设置工作区标题失败',
  instructions: '写入 AGENTS.md 失败',
}

const GENERIC_MESSAGE = '谷地助理工作区暂时不可用'
const PENDING_MESSAGE = '谷地助理工作区准备中…'

type LogLevel = 'info' | 'warn' | 'error'
type LogValue = string | number | boolean | null | undefined

function formatLogValue(value: LogValue): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'string') {
    const clean = value.replace(/[\r\n]+/g, ' ').trim()
    return /[\s"]/.test(clean) ? JSON.stringify(clean) : clean
  }
  return String(value)
}

/** Single-line structured log; callers only pass enums, identifiers and error text. */
function writeLog(level: LogLevel, event: string, fields: Record<string, LogValue>): void {
  const parts = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${formatLogValue(value)}`)
  const line = `[petit-planet] event=${event}${parts.length > 0 ? ` ${parts.join(' ')}` : ''}`
  if (level === 'warn') console.warn(line)
  else if (level === 'error') console.error(line)
  else console.info(line)
}

function assistantNoticeMessage(state: AssistantWorkspaceState): string {
  if (state.stage !== null && state.stage !== '') {
    const known = STAGE_MESSAGES[state.stage]
    if (known !== undefined) return known
  }
  if (state.message !== null && state.message.trim() !== '') return state.message
  return GENERIC_MESSAGE
}

function hasMessage(message: string | null | undefined): boolean {
  return message !== null && message !== undefined && message.trim() !== ''
}

function normalizeErrorKind(kind: ApiError['kind'] | undefined): 'network' | 'server' {
  return kind === 'network' ? 'network' : 'server'
}

function failureState(message: string): AssistantWorkspaceState {
  return {
    status: 'failed',
    workspaceId: null,
    path: '',
    title: '',
    stage: null,
    message,
  }
}

function resultState(
  result: Envelope<{ state: AssistantWorkspaceState }>,
): { state: AssistantWorkspaceState } | { error: ApiError } {
  if (!result.ok) return { error: result.error }
  if (!result.state) return { error: { kind: 'server', message: '工作区状态数据格式异常' } }
  return { state: result.state }
}

export interface AssistantNoticeTimers {
  setTimeout: (callback: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export type AssistantNoticeTransport = Pick<typeof api, 'assistantState' | 'assistantRetry'>

export interface AssistantNoticeSnapshot {
  state: AssistantWorkspaceState | null
  busy: boolean
}

export interface AssistantNoticeControllerOptions {
  transport?: AssistantNoticeTransport
  pollMs?: number
  timers?: AssistantNoticeTimers
  onChange?: (snapshot: AssistantNoticeSnapshot) => void
}

export interface AssistantNoticeController {
  start: () => Promise<void>
  retry: () => Promise<void>
  dispose: () => void
  getSnapshot: () => AssistantNoticeSnapshot
}

const defaultTimers: AssistantNoticeTimers = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms) as unknown,
  clearTimeout: (handle) =>
    globalThis.clearTimeout(handle as Parameters<typeof globalThis.clearTimeout>[0]),
}

/**
 * State machine behind the notice. Everything observable is injected so the
 * polling/retry lifecycle can be tested without a DOM, real timers or network.
 */
export function createAssistantNoticeController(
  options: AssistantNoticeControllerOptions = {},
): AssistantNoticeController {
  const transport = options.transport ?? api
  const pollMs = options.pollMs ?? 1000
  const timers = options.timers ?? defaultTimers
  const onChange = options.onChange

  let state: AssistantWorkspaceState | null = null
  let busy = false
  let started = false
  let disposed = false
  let polling = false
  let timerActive = false
  let timer: unknown = null
  // After a failed state query the next retry re-queries state; after a failed
  // workspace the retry endpoint does the work. Keeping this flag avoids
  // hammering the wrong host route after a network outage.
  let needsStateQuery = true

  function emit(): void {
    if (disposed) return
    onChange?.({ state, busy })
  }

  function clearTimer(): void {
    if (!timerActive) return
    timers.clearTimeout(timer)
    timer = null
    timerActive = false
  }

  function stopPolling(reason: 'ready' | 'failed' | 'disposed'): void {
    if (!polling && !timerActive) return
    clearTimer()
    polling = false
    writeLog('info', 'assistant.notice.poll', { scheduled: false, reason })
  }

  function schedulePoll(): void {
    if (disposed) return
    if (timerActive) clearTimer()
    polling = true
    writeLog('info', 'assistant.notice.poll', { status: 'pending', intervalMs: pollMs })
    timer = timers.setTimeout(() => {
      timer = null
      timerActive = false
      if (disposed) return
      void poll()
    }, pollMs)
    timerActive = true
  }

  function applyState(next: AssistantWorkspaceState): void {
    state = next
    needsStateQuery = false
    if (next.status === 'pending') {
      emit()
      schedulePoll()
      return
    }
    stopPolling(next.status === 'ready' ? 'ready' : 'failed')
    emit()
  }

  async function request(kind: 'state' | 'retry'): Promise<Envelope<{ state: AssistantWorkspaceState }>> {
    try {
      const result =
        kind === 'state' ? await transport.assistantState() : await transport.assistantRetry()
      if (!result || typeof result !== 'object') {
        return { ok: false, error: { kind: 'server', message: '工作区状态数据格式异常' } }
      }
      return result
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim() !== ''
          ? error.message
          : '无法连接到插件服务'
      return { ok: false, error: { kind: 'network', message } }
    }
  }

  function applyError(error: ApiError): void {
    needsStateQuery = true
    writeLog('warn', 'assistant.notice.load', {
      outcome: 'error',
      kind: normalizeErrorKind(error.kind),
      message: error.message,
    })
    state = failureState(error.message)
    stopPolling('failed')
    emit()
  }

  async function load(): Promise<void> {
    const result = await request('state')
    if (disposed) return
    const outcome = resultState(result)
    if ('error' in outcome) {
      applyError(outcome.error)
      return
    }
    writeLog('info', 'assistant.notice.load', {
      status: outcome.state.status,
      stage: outcome.state.stage,
      workspaceId: outcome.state.workspaceId,
      hasMessage: hasMessage(outcome.state.message),
    })
    applyState(outcome.state)
  }

  async function poll(): Promise<void> {
    if (disposed) return
    const result = await request('state')
    if (disposed) return
    const outcome = resultState(result)
    if ('error' in outcome) {
      applyError(outcome.error)
      return
    }
    applyState(outcome.state)
  }

  async function start(): Promise<void> {
    if (disposed || started) return
    started = true
    await load()
  }

  async function retry(): Promise<void> {
    if (disposed || busy) return
    const previous = state
    busy = true
    emit()
    writeLog('info', 'assistant.notice.retry', {
      phase: 'start',
      status: previous?.status ?? null,
      stage: previous?.stage ?? null,
      workspaceId: previous?.workspaceId ?? null,
    })

    const queryState = needsStateQuery
    const result = await request(queryState ? 'state' : 'retry')
    if (disposed) return
    busy = false
    const outcome = resultState(result)
    if ('error' in outcome) {
      if (queryState) needsStateQuery = true
      const next = failureState(outcome.error.message)
      state = next
      stopPolling('failed')
      writeLog('warn', 'assistant.notice.retry', {
        phase: 'result',
        status: next.status,
        stage: next.stage,
        workspaceId: next.workspaceId,
        outcome: 'error',
        kind: normalizeErrorKind(outcome.error.kind),
        message: outcome.error.message,
      })
      emit()
      return
    }

    needsStateQuery = false
    writeLog('info', 'assistant.notice.retry', {
      phase: 'result',
      status: outcome.state.status,
      stage: outcome.state.stage,
      workspaceId: outcome.state.workspaceId,
      outcome: 'ok',
    })
    applyState(outcome.state)
  }

  function dispose(): void {
    if (disposed) return
    disposed = true
    if (polling || timerActive) stopPolling('disposed')
    else clearTimer()
    writeLog('info', 'assistant.notice.dispose', { cleared: true })
  }

  return {
    start,
    retry,
    dispose,
    getSnapshot: () => ({ state, busy }),
  }
}

export interface AssistantNoticeViewProps {
  state: AssistantWorkspaceState | null
  busy?: boolean
  onRetry?: () => void
}

const noticeStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '8px 12px',
  margin: '0 0 8px',
  padding: '8px 12px',
  borderRadius: '10px',
  border: '1px solid rgba(232, 170, 80, 0.35)',
  background: 'rgba(232, 170, 80, 0.12)',
  color: 'inherit',
  fontSize: '12px',
  lineHeight: 1.5,
}

const pendingStyle: CSSProperties = {
  ...noticeStyle,
  border: '1px solid rgba(128, 128, 128, 0.25)',
  background: 'rgba(128, 128, 128, 0.08)',
  opacity: 0.85,
}

const retryButtonStyle: CSSProperties = {
  padding: '2px 10px',
  borderRadius: '999px',
  border: '1px solid currentColor',
  background: 'transparent',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
}

/**
 * Pure view: no hooks, no effects, no logging. Returns null when ready (or
 * before the first load), so the wrapper stays empty without blocking.
 */
export function AssistantNoticeView({
  state,
  busy = false,
  onRetry,
}: AssistantNoticeViewProps): ReactNode {
  if (state === null || state.status === 'ready') return null
  if (state.status === 'pending') {
    return (
      <div role="status" aria-live="polite" style={pendingStyle}>
        <span>{PENDING_MESSAGE}</span>
      </div>
    )
  }
  return (
    <div role="alert" aria-live="polite" style={noticeStyle}>
      <span>{assistantNoticeMessage(state)}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => onRetry?.()}
        style={retryButtonStyle}
      >
        {busy ? '正在重试…' : '重试'}
      </button>
    </div>
  )
}

/**
 * Container mounted by the panel. The wrapper always exists with a stable
 * marker attribute (even while empty) so the panel's location test can find it.
 */
export function AssistantNotice(): ReactNode {
  const [snapshot, setSnapshot] = useState<AssistantNoticeSnapshot>({ state: null, busy: false })
  const controllerRef = useRef<AssistantNoticeController | null>(null)

  useEffect(() => {
    const controller = createAssistantNoticeController({
      transport: api,
      onChange: (next) => setSnapshot(next),
    })
    controllerRef.current = controller
    void controller.start()
    return () => {
      controllerRef.current = null
      controller.dispose()
    }
  }, [])

  const handleRetry = useCallback(() => {
    void controllerRef.current?.retry()
  }, [])

  return (
    <div data-petit-planet-assistant-notice="">
      <AssistantNoticeView state={snapshot.state} busy={snapshot.busy} onRetry={handleRetry} />
    </div>
  )
}
