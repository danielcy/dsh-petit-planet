/**
 * Client HTTP calls for the workshop page. The host plugin exposes two
 * same-origin endpoints:
 *
 *   GET /petit-workshop/api/client/entry?session=<sid>
 *   GET /petit-workshop/api/client/poll?session=<sid>&wait=<ms>
 *
 * Everything here is plain data: callers own state, logging and lifetimes.
 */

export const WORKSHOP_WAIT_MS = 25000

export interface WorkshopOpenRequest {
  type: 'open' | 'focus'
  sessionId: string
  url?: string
  token?: string
}

export interface WorkshopPollState {
  pageConnected: boolean
  busy: boolean
  occupiedByOther: boolean
}

export type WorkshopEntryResult =
  | { ok: true; url: string; status: number }
  | { ok: false; kind: 'plugin_missing' | 'error'; status: number | null; message?: string }

export type WorkshopPollResult =
  | { ok: true; request: WorkshopOpenRequest | null; state: WorkshopPollState }
  | { ok: false; kind: 'plugin_missing' | 'error' | 'aborted'; status: number | null; reason: string }

export interface WorkshopRequestOptions {
  signal?: AbortSignal
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isAbortError(error: unknown): boolean {
  return isRecord(error) && error.name === 'AbortError'
}

function safeEntryUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  // Only same-origin plugin URLs are allowed into the iframe.
  if (!value.startsWith('/petit-workshop/')) return null
  if (value.startsWith('//')) return null
  return value
}

function parseRequest(value: unknown): WorkshopOpenRequest | null | undefined {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) return undefined
  if (value.type !== 'open' && value.type !== 'focus') return undefined
  if (typeof value.sessionId !== 'string' || value.sessionId.length === 0) return undefined
  const request: WorkshopOpenRequest = { type: value.type, sessionId: value.sessionId }
  if (typeof value.url === 'string') {
    const url = safeEntryUrl(value.url)
    if (url === null) return undefined
    request.url = url
  }
  if (typeof value.token === 'string') request.token = value.token
  return request
}

function parsePollState(value: unknown): WorkshopPollState | null {
  if (!isRecord(value)) return null
  if (typeof value.pageConnected !== 'boolean') return null
  if (typeof value.busy !== 'boolean') return null
  if (typeof value.occupiedByOther !== 'boolean') return null
  return {
    pageConnected: value.pageConnected,
    busy: value.busy,
    occupiedByOther: value.occupiedByOther,
  }
}

function entryUrl(sessionId: string): string {
  return `/petit-workshop/api/client/entry?session=${encodeURIComponent(sessionId)}`
}

function pollUrl(sessionId: string, waitMs: number): string {
  const wait = Math.max(0, Math.min(WORKSHOP_WAIT_MS, Math.floor(waitMs)))
  return `/petit-workshop/api/client/poll?session=${encodeURIComponent(sessionId)}&wait=${wait}`
}

/** Fetch a fresh page entry URL/token for one session. */
export async function requestWorkshopEntry(
  sessionId: string,
  options: WorkshopRequestOptions = {},
): Promise<WorkshopEntryResult> {
  let response: Response
  try {
    response = await fetch(entryUrl(sessionId), {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal,
    })
  } catch (error) {
    if (isAbortError(error)) return { ok: false, kind: 'error', status: null, message: '已取消' }
    return { ok: false, kind: 'error', status: null, message: '工坊暂时打不开，请稍后重试' }
  }

  if (response.status === 404) {
    return { ok: false, kind: 'plugin_missing', status: 404, message: '工坊插件未启用或未安装，请安装并启用 dsh-petit-workshop' }
  }
  if (!response.ok) {
    return { ok: false, kind: 'error', status: response.status, message: `工坊暂时打不开（${response.status}），请稍后重试` }
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    return { ok: false, kind: 'error', status: response.status, message: '工坊返回了无法识别的数据，请重试' }
  }
  const url = isRecord(body) ? safeEntryUrl(body.url) : null
  if (url === null) {
    return { ok: false, kind: 'error', status: response.status, message: '工坊返回了无效地址，请重试' }
  }
  return { ok: true, url, status: response.status }
}

/** Long-poll one session for an open/focus request and host page state. */
export async function requestWorkshopPoll(
  sessionId: string,
  waitMs: number = WORKSHOP_WAIT_MS,
  options: WorkshopRequestOptions = {},
): Promise<WorkshopPollResult> {
  let response: Response
  try {
    response = await fetch(pollUrl(sessionId, waitMs), {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal,
    })
  } catch (error) {
    if (isAbortError(error)) return { ok: false, kind: 'aborted', status: null, reason: 'aborted' }
    return { ok: false, kind: 'error', status: null, reason: 'network' }
  }

  if (response.status === 404) {
    return { ok: false, kind: 'plugin_missing', status: 404, reason: 'plugin_missing' }
  }
  if (!response.ok) {
    return { ok: false, kind: 'error', status: response.status, reason: 'http' }
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    return { ok: false, kind: 'error', status: response.status, reason: 'bad_response' }
  }
  if (!isRecord(body)) {
    return { ok: false, kind: 'error', status: response.status, reason: 'bad_response' }
  }
  const request = parseRequest(body.request)
  const state = parsePollState(body.state)
  if (request === undefined || state === null) {
    return { ok: false, kind: 'error', status: response.status, reason: 'bad_response' }
  }
  return { ok: true, request, state }
}
