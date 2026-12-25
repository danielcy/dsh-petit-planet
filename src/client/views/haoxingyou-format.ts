// Pure state machine and helpers for the 好星友市集 (Haoxingyou) view.
//
// This module only imports *types* from ../market-api: it never creates a
// client, touches the network, cookies or storage. It is safe to evaluate
// during SSR and in tests.

import type {
  MarketClientError,
  MarketClientErrorKind,
  MarketClientResult,
  MarketCountdown,
  MarketHome,
  MarketList,
  MarketMeta,
  MarketOptions,
  MarketPublishPreview,
  MarketPublishSkipped,
  MarketPublishTargetId,
  MarketPublishTargetResult,
  MarketPublishTargetResultStatus,
  MarketType,
  MarketWarning,
} from '../market-api.js'

export const LIST_PAGE_SIZE = 10

export type HaoxingyouMarketSegment = 'Crop' | 'Seed'
export type HaoxingyouBoardSegment = MarketType
export type HaoxingyouLoadStatus = 'idle' | 'loading' | 'ready' | 'stale' | 'error'

export type HaoxingyouAuthReason = 'unbound' | 'incomplete' | 'expired'

export type HaoxingyouErrorInfo = {
  kind: MarketClientErrorKind | 'unknown'
  message: string
  reason?: HaoxingyouAuthReason
  needsBinding?: true
}

export type HaoxingyouLoadTarget =
  | 'home'
  | `list:${HaoxingyouBoardSegment}`
  | `options:${HaoxingyouBoardSegment}`

export type HaoxingyouRequestKey =
  | HaoxingyouLoadTarget
  | 'preview'
  | 'publish'

export type HaoxingyouHomeState = {
  status: HaoxingyouLoadStatus
  data: MarketHome | null
  error: HaoxingyouErrorInfo | null
  stale: boolean
  loading: boolean
  refreshing: boolean
  receivedAt: number
}

export type HaoxingyouBoardState = {
  listStatus: HaoxingyouLoadStatus
  list: MarketList | null
  listError: HaoxingyouErrorInfo | null
  listStale: boolean
  listPage: number
  listFetchedAt: string | null
  optionsStatus: HaoxingyouLoadStatus
  options: MarketOptions | null
  optionsError: HaoxingyouErrorInfo | null
  optionsStale: boolean
  optionsFetchedAt: string | null
  optionsQuery: string
  optionsQueryDraft: string
  optionsOffset: number
  optionsPage: number
  optionsHistory: number[]
  optionsNextOffset: number | null
  filterItemId: number | null
  filterName: string | null
}

export type HaoxingyouAuthState = {
  shown: boolean
  reason: HaoxingyouAuthReason | null
  message: string | null
  hasStale: boolean
}

export type HaoxingyouCopyState = {
  outcome: 'idle' | 'ok' | 'error'
}

export type HaoxingyouPublishStatus =
  | 'closed'
  | 'loading'
  | 'preview'
  | 'preview-error'
  | 'publishing'
  | 'results'
  | 'error'

export type HaoxingyouPublishState = {
  open: boolean
  status: HaoxingyouPublishStatus
  preview: MarketPublishPreview | null
  previewError: HaoxingyouErrorInfo | null
  selectedTargets: MarketPublishTargetId[]
  results: MarketPublishTargetResult[]
  publishError: HaoxingyouErrorInfo | null
  retryTargets: MarketPublishTargetId[] | null
  publishing: boolean
}

export type HaoxingyouViewState = {
  home: HaoxingyouHomeState
  boards: Record<HaoxingyouMarketSegment, HaoxingyouBoardState>
  shop: HaoxingyouBoardState
  marketSegment: HaoxingyouMarketSegment
  auth: HaoxingyouAuthState
  lastSuccessAt: string | null
  copy: HaoxingyouCopyState
  publish: HaoxingyouPublishState
  imageFallback: Record<string, boolean>
  requests: Partial<Record<HaoxingyouRequestKey, number>>
}

export type HaoxingyouHomeSeed = Partial<HaoxingyouHomeState>
export type HaoxingyouBoardSeed = Partial<HaoxingyouBoardState>
export type HaoxingyouPublishSeed = Partial<HaoxingyouPublishState>

export type HaoxingyouStateSeed = {
  home?: HaoxingyouHomeSeed
  boards?: Partial<Record<HaoxingyouMarketSegment, HaoxingyouBoardSeed>>
  shop?: HaoxingyouBoardSeed
  marketSegment?: HaoxingyouMarketSegment
  auth?: Partial<HaoxingyouAuthState>
  lastSuccessAt?: string | null
  copy?: Partial<HaoxingyouCopyState>
  publish?: HaoxingyouPublishSeed
  imageFallback?: Record<string, boolean>
  requests?: Partial<Record<HaoxingyouRequestKey, number>>
}

export const AUTH_REASON_TEXT: Record<HaoxingyouAuthReason, string> = {
  unbound: '绑定米游社账号后查看',
  incomplete: '当前绑定不含好星友市集凭证，请重新扫码',
  expired: '登录态已过期，请重新扫码',
}

export function authReasonText(reason: HaoxingyouAuthReason | null): string {
  return AUTH_REASON_TEXT[reason ?? 'unbound']
}

export function initialHomeState(seed?: HaoxingyouHomeSeed): HaoxingyouHomeState {
  const data = seed?.data ?? null
  const stale = seed?.stale ?? (data ? data.meta.stale : false)
  const status = seed?.status ?? (data ? (stale ? 'stale' : 'ready') : 'idle')
  return {
    status,
    data,
    error: seed?.error ?? null,
    stale,
    loading: seed?.loading ?? false,
    refreshing: seed?.refreshing ?? false,
    receivedAt: seed?.receivedAt ?? 0,
  }
}

export function createBoardState(seed?: HaoxingyouBoardSeed): HaoxingyouBoardState {
  const list = seed?.list ?? null
  const options = seed?.options ?? null
  const listStale = seed?.listStale ?? (list ? list.meta.stale : false)
  const optionsStale = seed?.optionsStale ?? (options ? options.meta.stale : false)
  const listStatus = seed?.listStatus ?? (list ? (listStale ? 'stale' : 'ready') : 'idle')
  const optionsStatus = seed?.optionsStatus ?? (options ? (optionsStale ? 'stale' : 'ready') : 'idle')
  const optionsNextOffset =
    seed?.optionsNextOffset ?? (options ? (options.hasMore ? options.offset : null) : null)
  return {
    listStatus,
    list,
    listError: seed?.listError ?? null,
    listStale,
    listPage: seed?.listPage ?? 0,
    listFetchedAt: seed?.listFetchedAt ?? (list ? list.meta.fetchedAt : null),
    optionsStatus,
    options,
    optionsError: seed?.optionsError ?? null,
    optionsStale,
    optionsFetchedAt: seed?.optionsFetchedAt ?? (options ? options.meta.fetchedAt : null),
    optionsQuery: seed?.optionsQuery ?? '',
    optionsQueryDraft: seed?.optionsQueryDraft ?? '',
    optionsOffset: seed?.optionsOffset ?? 0,
    optionsPage: seed?.optionsPage ?? 0,
    optionsHistory: seed?.optionsHistory ? [...seed.optionsHistory] : [],
    optionsNextOffset,
    filterItemId: seed?.filterItemId ?? null,
    filterName: seed?.filterName ?? null,
  }
}

export function initialAuthState(seed?: Partial<HaoxingyouAuthState>): HaoxingyouAuthState {
  return {
    shown: seed?.shown ?? false,
    reason: seed?.reason ?? null,
    message: seed?.message ?? null,
    hasStale: seed?.hasStale ?? false,
  }
}

export function initialPublishState(seed?: HaoxingyouPublishSeed): HaoxingyouPublishState {
  const open = seed?.open ?? false
  return {
    open,
    status: seed?.status ?? (open ? 'loading' : 'closed'),
    preview: seed?.preview ?? null,
    previewError: seed?.previewError ?? null,
    selectedTargets: seed?.selectedTargets ? [...seed.selectedTargets] : [],
    results: seed?.results ? [...seed.results] : [],
    publishError: seed?.publishError ?? null,
    retryTargets: seed?.retryTargets ? [...seed.retryTargets] : null,
    publishing: seed?.publishing ?? false,
  }
}

export function initialHaoxingyouState(seed: HaoxingyouStateSeed = {}): HaoxingyouViewState {
  return {
    home: initialHomeState(seed.home),
    boards: {
      Crop: createBoardState(seed.boards?.Crop),
      Seed: createBoardState(seed.boards?.Seed),
    },
    shop: createBoardState(seed.shop),
    marketSegment: seed.marketSegment ?? 'Crop',
    auth: initialAuthState(seed.auth),
    lastSuccessAt: seed.lastSuccessAt ?? seed.home?.data?.meta.fetchedAt ?? null,
    copy: { outcome: seed.copy?.outcome ?? 'idle' },
    publish: initialPublishState(seed.publish),
    imageFallback: seed.imageFallback ? { ...seed.imageFallback } : {},
    requests: seed.requests ? { ...seed.requests } : {},
  }
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

export function formatBeijingTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return '—'
  const shifted = new Date(ms + 8 * 60 * 60 * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ${pad(
    shifted.getUTCHours(),
  )}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`
}

export function formatRemainSeconds(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  if (total <= 0) return '即将刷新'
  if (total >= 3600) {
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    return `${hours}小时${minutes}分`
  }
  if (total >= 60) {
    const minutes = Math.floor(total / 60)
    return `${minutes}分${total % 60}秒`
  }
  return `${total}秒`
}

/**
 * Derive the remaining refresh seconds from the server-returned countdown and
 * the injected clock. `serverTime` (then the response's fetchedAt) anchors the
 * countdown so a client clock skew never inflates the value.
 */
export function countdownRemaining(
  countdown: MarketCountdown | null | undefined,
  fallbackIso: string | null | undefined,
  nowMs: number,
): number {
  if (!countdown) return 0
  const remain = Math.max(0, Math.floor(countdown.remainSeconds ?? 0))
  const anchor = Date.parse(countdown.serverTime ?? fallbackIso ?? '')
  if (!Number.isFinite(anchor)) return remain
  const elapsed = Math.max(0, Math.floor((nowMs - anchor) / 1000))
  return Math.max(0, remain - elapsed)
}

export function pageCount(total: number, size = LIST_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, size)))
}

export function pageEntries<T>(entries: T[], page: number, size = LIST_PAGE_SIZE): T[] {
  const safePage = Math.min(Math.max(0, Math.floor(page)), pageCount(entries.length, size) - 1)
  return entries.slice(safePage * size, safePage * size + size)
}

function clampListPage(total: number, page: number): number {
  return Math.min(Math.max(0, Math.floor(page)), pageCount(total) - 1)
}

export type HaoxingyouOptionsPagePlan = {
  offset: number
  page: number
  history: number[]
}

export function resolveOptionsPage(
  board: HaoxingyouBoardState,
  direction: 'next' | 'prev',
): HaoxingyouOptionsPagePlan | null {
  if (direction === 'next') {
    if (board.optionsNextOffset == null) return null
    return {
      offset: board.optionsNextOffset,
      page: board.optionsPage + 1,
      history: [...board.optionsHistory, board.optionsOffset],
    }
  }
  if (board.optionsHistory.length === 0) return null
  return {
    offset: board.optionsHistory[board.optionsHistory.length - 1],
    page: Math.max(0, board.optionsPage - 1),
    history: board.optionsHistory.slice(0, -1),
  }
}

export function availableTargetIds(preview: MarketPublishPreview | null): MarketPublishTargetId[] {
  if (!preview) return []
  return preview.targets.filter((target) => target.available).map((target) => target.id)
}

export function retryableResultIds(results: MarketPublishTargetResult[]): MarketPublishTargetId[] {
  return results
    .filter((result) => result.status === 'failed' || result.status === 'unknown')
    .map((result) => result.id)
}

export function resultsStatusSummary(results: Array<{ status: MarketPublishTargetResultStatus }>): string {
  const counts: Record<MarketPublishTargetResultStatus, number> = { success: 0, failed: 0, unknown: 0 }
  for (const result of results) {
    if (result.status === 'success' || result.status === 'failed' || result.status === 'unknown') {
      counts[result.status] += 1
    }
  }
  return (['success', 'failed', 'unknown'] as const)
    .filter((status) => counts[status] > 0)
    .map((status) => `${status}:${counts[status]}`)
    .join(',')
}

export function publishResultOutcome(
  results: Array<{ status: MarketPublishTargetResultStatus }>,
): 'ok' | 'partial' | 'failed' {
  const success = results.filter((result) => result.status === 'success').length
  if (success === results.length && results.length > 0) return 'ok'
  if (success > 0) return 'partial'
  return 'failed'
}

function mergePublishResults(
  existing: MarketPublishTargetResult[],
  incoming: MarketPublishTargetResult[],
  preview: MarketPublishPreview | null,
): MarketPublishTargetResult[] {
  const byId = new Map<MarketPublishTargetId, MarketPublishTargetResult>()
  for (const result of existing) byId.set(result.id, result)
  for (const result of incoming) byId.set(result.id, result)
  const ordered: MarketPublishTargetResult[] = []
  const seen = new Set<MarketPublishTargetId>()
  for (const target of preview?.targets ?? []) {
    const result = byId.get(target.id)
    if (result && !seen.has(result.id)) {
      ordered.push(result)
      seen.add(result.id)
    }
  }
  for (const result of existing) {
    if (!seen.has(result.id)) {
      ordered.push(byId.get(result.id) ?? result)
      seen.add(result.id)
    }
  }
  for (const result of incoming) {
    const merged = byId.get(result.id)
    if (merged && !seen.has(result.id)) {
      ordered.push(merged)
      seen.add(result.id)
    }
  }
  return ordered
}

export function findAuthWarning(meta: MarketMeta | null | undefined): MarketWarning | null {
  if (!meta) return null
  return meta.warnings.find((warning) => warning.kind === 'auth') ?? null
}

export function errorInfo(error: MarketClientError): HaoxingyouErrorInfo {
  return {
    kind: error.kind,
    message: error.message,
    ...(error.reason ? { reason: error.reason } : {}),
    ...(error.needsBinding ? { needsBinding: true as const } : {}),
  }
}

export function skippedTypeText(type: MarketPublishSkipped['type']): string {
  if (type === 'crop') return '作物'
  if (type === 'seed') return '种子'
  return '商品'
}

export function hasAnyData(state: HaoxingyouViewState): boolean {
  if (state.home.data) return true
  return Boolean(
    state.boards.Crop.list ||
      state.boards.Crop.options ||
      state.boards.Seed.list ||
      state.boards.Seed.options ||
      state.shop.list ||
      state.shop.options,
  )
}

export function boardOf(state: HaoxingyouViewState, segment: HaoxingyouBoardSegment): HaoxingyouBoardState {
  if (segment === 'Crop') return state.boards.Crop
  if (segment === 'Seed') return state.boards.Seed
  return state.shop
}

function setBoard(state: HaoxingyouViewState, segment: HaoxingyouBoardSegment, board: HaoxingyouBoardState): void {
  if (segment === 'Crop') state.boards.Crop = board
  else if (segment === 'Seed') state.boards.Seed = board
  else state.shop = board
}

function cloneState(state: HaoxingyouViewState): HaoxingyouViewState {
  return {
    ...state,
    home: { ...state.home },
    boards: { Crop: { ...state.boards.Crop }, Seed: { ...state.boards.Seed } },
    shop: { ...state.shop },
    auth: { ...state.auth },
    copy: { ...state.copy },
    publish: { ...state.publish },
    imageFallback: { ...state.imageFallback },
    requests: { ...state.requests },
  }
}

function showAuth(next: HaoxingyouViewState, reason: HaoxingyouAuthReason, message: string | null): void {
  next.auth = {
    shown: true,
    reason,
    message,
    hasStale: hasAnyData(next),
  }
}

function clearAuth(next: HaoxingyouViewState): void {
  next.auth = initialAuthState()
}

function parseTarget(target: HaoxingyouLoadTarget): { kind: 'home' } | { kind: 'list' | 'options'; segment: HaoxingyouBoardSegment } {
  if (target === 'home') return { kind: 'home' }
  const [kind, segment] = target.split(':') as ['list' | 'options', HaoxingyouBoardSegment]
  return { kind, segment }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type HaoxingyouAction =
  | { type: 'load/start'; target: HaoxingyouLoadTarget; reqId: number; at: number; refresh?: boolean }
  | {
      type: 'load/result'
      target: HaoxingyouLoadTarget
      reqId: number
      at: number
      result: MarketClientResult<MarketHome | MarketList | MarketOptions>
    }
  | { type: 'segment/select'; segment: HaoxingyouMarketSegment }
  | { type: 'filter/query-draft'; segment: HaoxingyouBoardSegment; draft: string }
  | { type: 'filter/query-submit'; segment: HaoxingyouBoardSegment; query: string }
  | { type: 'filter/query-clear'; segment: HaoxingyouBoardSegment }
  | { type: 'filter/item'; segment: HaoxingyouBoardSegment; itemId: number; name: string }
  | { type: 'filter/item-clear'; segment: HaoxingyouBoardSegment }
  | { type: 'board/list-page'; segment: HaoxingyouBoardSegment; page: number }
  | { type: 'options/page'; segment: HaoxingyouBoardSegment; direction: 'next' | 'prev' }
  | { type: 'copy/result'; outcome: 'ok' | 'error' }
  | { type: 'image/error'; key: string }
  | { type: 'preview/start'; reqId: number; reset: boolean }
  | { type: 'preview/result'; reqId: number; at: number; result: MarketClientResult<MarketPublishPreview> }
  | { type: 'publish/toggle-target'; target: MarketPublishTargetId }
  | { type: 'publish/start'; reqId: number; targets: MarketPublishTargetId[]; retry?: boolean }
  | {
      type: 'publish/result'
      reqId: number
      at: number
      result: MarketClientResult<{ results: MarketPublishTargetResult[] }>
    }
  | { type: 'publish/close' }

function failAuth(next: HaoxingyouViewState, error: MarketClientError, closePublish = false): void {
  if (closePublish) {
    next.publish = initialPublishState()
    delete next.requests.publish
    delete next.requests.preview
  }
  showAuth(next, error.reason ?? 'unbound', error.message)
}

export function reduceHaoxingyou(state: HaoxingyouViewState, action: HaoxingyouAction): HaoxingyouViewState {
  const next = cloneState(state)
  switch (action.type) {
    case 'load/start': {
      next.requests[action.target] = action.reqId
      const { kind, segment } = parseTarget(action.target)
      if (kind === 'home') {
        next.home.loading = true
        next.home.refreshing = action.refresh === true
        if (!next.home.data) next.home.status = 'loading'
        return next
      }
      const board = { ...boardOf(next, (segment as HaoxingyouBoardSegment)) }
      if (kind === 'list') {
        board.listStatus = 'loading'
        board.listError = null
      } else {
        board.optionsStatus = 'loading'
        board.optionsError = null
      }
      setBoard(next, segment as HaoxingyouBoardSegment, board)
      return next
    }
    case 'load/result': {
      const { kind, segment } = parseTarget(action.target)
      if (next.requests[action.target] !== action.reqId) return state
      if (kind === 'home') {
        next.home.loading = false
        next.home.refreshing = false
        const result = action.result as MarketClientResult<MarketHome>
        if (result.ok) {
          const data = result.data
          const stale = result.fromCache || data.meta.stale
          next.home.data = data
          next.home.error = null
          next.home.stale = stale
          next.home.status = stale ? 'stale' : 'ready'
          next.home.receivedAt = action.at
          if (data.meta.fetchedAt) next.lastSuccessAt = data.meta.fetchedAt
          const warning = findAuthWarning(data.meta)
          if (warning) {
            showAuth(next, warning.reason ?? 'unbound', warning.message)
          } else if (!stale) {
            clearAuth(next)
          }
        } else {
          const error = result.error
          next.home.error = errorInfo(error)
          next.home.stale = next.home.data != null
          next.home.status = next.home.data ? 'stale' : 'error'
          if (error.kind === 'auth') failAuth(next, error)
        }
        return next
      }
      const seg = segment as HaoxingyouBoardSegment
      const board = { ...boardOf(next, seg) }
      if (kind === 'list') {
        const result = action.result as MarketClientResult<MarketList>
        if (result.ok) {
          const data = result.data
          const stale = result.fromCache || data.meta.stale
          board.list = data
          board.listError = null
          board.listStale = stale
          board.listStatus = stale ? 'stale' : 'ready'
          board.listFetchedAt = data.meta.fetchedAt || null
          board.listPage = clampListPage(data.entries.length, board.listPage)
          const warning = findAuthWarning(data.meta)
          if (warning) showAuth(next, warning.reason ?? 'unbound', warning.message)
          else if (!stale) clearAuth(next)
        } else {
          const error = result.error
          board.listError = errorInfo(error)
          board.listStale = board.list != null
          board.listStatus = board.list ? 'stale' : 'error'
          setBoard(next, seg, board)
          if (error.kind === 'auth') failAuth(next, error)
          return next
        }
      } else {
        const result = action.result as MarketClientResult<MarketOptions>
        if (result.ok) {
          const data = result.data
          const stale = result.fromCache || data.meta.stale
          board.options = data
          board.optionsError = null
          board.optionsStale = stale
          board.optionsStatus = stale ? 'stale' : 'ready'
          board.optionsFetchedAt = data.meta.fetchedAt || null
          board.optionsNextOffset = data.hasMore ? data.offset : null
          const warning = findAuthWarning(data.meta)
          if (warning) showAuth(next, warning.reason ?? 'unbound', warning.message)
          else if (!stale) clearAuth(next)
        } else {
          const error = result.error
          board.optionsError = errorInfo(error)
          board.optionsStale = board.options != null
          board.optionsStatus = board.options ? 'stale' : 'error'
          setBoard(next, seg, board)
          if (error.kind === 'auth') failAuth(next, error)
          return next
        }
      }
      setBoard(next, seg, board)
      return next
    }
    case 'segment/select': {
      next.marketSegment = action.segment
      return next
    }
    case 'filter/query-draft': {
      const board = { ...boardOf(next, action.segment) }
      board.optionsQueryDraft = action.draft
      setBoard(next, action.segment, board)
      return next
    }
    case 'filter/query-submit': {
      const board = { ...boardOf(next, action.segment) }
      const query = action.query.trim()
      board.optionsQuery = query
      board.optionsQueryDraft = query
      board.optionsOffset = 0
      board.optionsPage = 0
      board.optionsHistory = []
      board.optionsNextOffset = null
      board.options = null
      board.optionsError = null
      board.optionsStale = false
      board.optionsStatus = 'idle'
      setBoard(next, action.segment, board)
      return next
    }
    case 'filter/query-clear': {
      const board = { ...boardOf(next, action.segment) }
      board.optionsQuery = ''
      board.optionsQueryDraft = ''
      board.optionsOffset = 0
      board.optionsPage = 0
      board.optionsHistory = []
      board.optionsNextOffset = null
      board.options = null
      board.optionsError = null
      board.optionsStale = false
      board.optionsStatus = 'idle'
      setBoard(next, action.segment, board)
      return next
    }
    case 'filter/item': {
      const board = { ...boardOf(next, action.segment) }
      board.filterItemId = action.itemId
      board.filterName = action.name
      board.listPage = 0
      setBoard(next, action.segment, board)
      return next
    }
    case 'filter/item-clear': {
      const board = { ...boardOf(next, action.segment) }
      board.filterItemId = null
      board.filterName = null
      board.listPage = 0
      setBoard(next, action.segment, board)
      return next
    }
    case 'board/list-page': {
      const board = { ...boardOf(next, action.segment) }
      board.listPage = board.list ? clampListPage(board.list.entries.length, action.page) : Math.max(0, action.page)
      setBoard(next, action.segment, board)
      return next
    }
    case 'options/page': {
      const board = { ...boardOf(next, action.segment) }
      const plan = resolveOptionsPage(board, action.direction)
      if (!plan) return state
      board.optionsOffset = plan.offset
      board.optionsPage = plan.page
      board.optionsHistory = plan.history
      board.optionsNextOffset = null
      setBoard(next, action.segment, board)
      return next
    }
    case 'copy/result': {
      next.copy.outcome = action.outcome
      return next
    }
    case 'image/error': {
      next.imageFallback[action.key] = true
      return next
    }
    case 'preview/start': {
      next.requests.preview = action.reqId
      const publish = next.publish
      publish.open = true
      publish.status = 'loading'
      publish.previewError = null
      publish.publishError = null
      publish.publishing = false
      publish.retryTargets = null
      if (action.reset) {
        publish.preview = null
        publish.selectedTargets = []
        publish.results = []
      }
      return next
    }
    case 'preview/result': {
      if (next.requests.preview !== action.reqId) return state
      if (!next.publish.open || next.publish.status !== 'loading') return state
      const publish = next.publish
      if (action.result.ok) {
        const preview = action.result.data
        publish.preview = preview
        publish.previewError = null
        publish.publishError = null
        publish.results = []
        publish.retryTargets = null
        publish.selectedTargets = availableTargetIds(preview)
        publish.status = 'preview'
        publish.publishing = false
      } else {
        const error = action.result.error
        if (error.kind === 'auth') {
          failAuth(next, error, true)
          return next
        }
        publish.status = 'preview-error'
        publish.previewError = errorInfo(error)
        publish.publishing = false
      }
      return next
    }
    case 'publish/toggle-target': {
      const publish = next.publish
      if (!publish.preview || publish.status !== 'preview' || publish.publishing) return state
      const target = publish.preview.targets.find((item) => item.id === action.target)
      if (!target || !target.available) return state
      const set = new Set(publish.selectedTargets)
      if (set.has(action.target)) set.delete(action.target)
      else set.add(action.target)
      publish.selectedTargets = availableTargetIds(publish.preview).filter((id) => set.has(id))
      return next
    }
    case 'publish/start': {
      const publish = next.publish
      if (!publish.preview || (publish.status !== 'preview' && publish.status !== 'results')) return state
      const available = new Set(availableTargetIds(publish.preview))
      const targets: MarketPublishTargetId[] = []
      for (const id of action.targets) {
        if (available.has(id) && !targets.includes(id)) targets.push(id)
      }
      if (targets.length === 0) return state
      next.requests.publish = action.reqId
      publish.status = 'publishing'
      publish.publishing = true
      publish.publishError = null
      publish.retryTargets = action.retry ? [...targets] : null
      return next
    }
    case 'publish/result': {
      if (next.requests.publish !== action.reqId) return state
      const publish = next.publish
      if (publish.status !== 'publishing') return state
      if (action.result.ok) {
        publish.results = mergePublishResults(publish.results, action.result.data.results, publish.preview)
        publish.status = 'results'
        publish.publishing = false
        publish.publishError = null
        publish.retryTargets = null
        publish.open = true
      } else {
        const error = action.result.error
        publish.publishing = false
        if (error.kind === 'auth') {
          failAuth(next, error, true)
          return next
        }
        publish.publishError = errorInfo(error)
        publish.status = 'error'
        publish.open = true
      }
      return next
    }
    case 'publish/close': {
      next.publish = initialPublishState()
      delete next.requests.publish
      delete next.requests.preview
      return next
    }
    default:
      return state
  }
}
