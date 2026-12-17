/**
 * Thin HTTP face over the host routes. Every call resolves to an envelope, so
 * the panel never has to translate status codes into product meaning.
 */

import type { FishingSnapshot } from './views/fishing-styles.js'
// Type-only import: esbuild erases it, so api.ts never pulls the view module
// into the host bundle or creates a runtime cycle.
import type { MoneySnapshot } from './views/MoneyGuide.js'
import type { StarseaSnapshot } from './views/starsea-styles.js'

export interface ApiError {
  kind: 'auth' | 'empty' | 'network' | 'server'
  message: string
  retcode?: number
  status?: number
}

export type Envelope<T> = ({ ok: true } & T) | { ok: false; error: ApiError }

export interface AccountView {
  uid: string
  nickname?: string
  galaxyName?: string
  region?: string
  regionName?: string
  level?: number
  avatarUrl?: string
}

export interface CodexCategory {
  name: string
  cur?: number
  total?: number
}

export interface ArchiveView {
  fetchedAt: string
  account: AccountView & {
    planetName?: string
    isOnline?: boolean
    treeLevel?: number
    loginDays?: number
  }
  companions: {
    count?: number
    items: Array<{ id: string; name?: string; level?: number; icon?: string }>
  }
  codex: {
    score?: number
    cur?: number
    total?: number
    percent?: number
    categories: CodexCategory[]
  } | null
  card: { stats: Array<{ label: string; value: string }>; level?: number } | null
  degraded: Array<{ section: string; kind: string; message: string }>
}

export type Catalog = import('./codex/CodexView.js').Catalog
export type Flowers = import('./views/flower-styles.js').FlowerSnapshot

export interface QrLogin {
  ticket: string
  qrUrl: string
  qrDataUrl: string
  expiresAt: string
}

export interface QrPoll {
  state: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'error'
  message?: string
  account?: AccountView
}

export type AssistantWorkspaceStatus = 'pending' | 'ready' | 'failed'

export type AssistantIconMode = 'css' | 'emoji'

export interface AssistantWorkspaceState {
  status: AssistantWorkspaceStatus
  workspaceId: string | null
  path: string
  title: string
  stage: string | null
  message: string | null
  iconMode?: AssistantIconMode | null
}

const BASE = '/petit-planet/api'

/**
 * The codex snapshot is ~1.4 MB, so the browser keeps the last body together
 * with its ETag and asks the host for a 304 on the next panel mount.
 */
let catalogCache: { etag: string; catalog: Catalog } | null = null

/** The flower snapshot is ~42 KB (about 28 KB on the wire); same ETag trick, separate cache entry. */
let flowersCache: { etag: string; flowers: Flowers } | null = null

/** 钓鱼快照只在用户点开「钓鱼大师」时才请求，缓存同样单列一份。 */
let fishingCache: { etag: string; fishing: FishingSnapshot } | null = null

/** 赚大钱快照同样按需请求；单独一份 ETag 缓存，切回攻略时直接回填。 */
let moneyCache: { etag: string; money: MoneySnapshot } | null = null

/** 星海旅行快照：点开卡片才请求，单独一份 ETag 缓存。 */
let starseaCache: { etag: string; starsea: StarseaSnapshot } | null = null

async function call<T>(path: string, init?: RequestInit): Promise<Envelope<T>> {
  try {
    const response = await fetch(`${BASE}/${path}`, {
      credentials: 'same-origin',
      headers: init?.body === undefined ? undefined : { 'content-type': 'application/json' },
      ...init,
    })
    if (!response.ok) {
      return { ok: false, error: { kind: 'server', message: `请求失败（${response.status}）`, status: response.status } }
    }
    return (await response.json()) as Envelope<T>
  } catch {
    return { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
  }
}

async function fetchCatalog(force = false): Promise<Envelope<{ catalog: Catalog }>> {
  const headers: Record<string, string> = {}
  if (!force && catalogCache !== null && catalogCache.etag !== '') {
    headers['if-none-match'] = catalogCache.etag
  }
  try {
    const response = await fetch(`${BASE}/catalog`, {
      credentials: 'same-origin',
      headers,
      cache: force ? 'no-store' : 'default',
    })
    if (response.status === 304 && catalogCache !== null) {
      return { ok: true, catalog: catalogCache.catalog }
    }
    if (!response.ok) {
      return { ok: false, error: { kind: 'server', message: `请求失败（${response.status}）`, status: response.status } }
    }
    const body = (await response.json()) as { ok: boolean; catalog?: Catalog; error?: ApiError }
    if (!body.ok || body.catalog === undefined) {
      return { ok: false, error: body.error ?? { kind: 'server', message: '图鉴数据格式异常' } }
    }
    catalogCache = { etag: response.headers.get('etag') ?? '', catalog: body.catalog }
    return { ok: true, catalog: body.catalog }
  } catch {
    return { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
  }
}

async function fetchFlowers(force = false): Promise<Envelope<{ flowers: Flowers }>> {
  const headers: Record<string, string> = {}
  if (!force && flowersCache !== null && flowersCache.etag !== '') {
    headers['if-none-match'] = flowersCache.etag
  }
  try {
    const response = await fetch(`${BASE}/flowers`, {
      credentials: 'same-origin',
      headers,
      cache: force ? 'no-store' : 'default',
    })
    if (response.status === 304 && flowersCache !== null) {
      return { ok: true, flowers: flowersCache.flowers }
    }
    if (!response.ok) {
      return { ok: false, error: { kind: 'server', message: `请求失败（${response.status}）`, status: response.status } }
    }
    const body = (await response.json()) as { ok: boolean; flowers?: Flowers; error?: ApiError }
    if (!body.ok || body.flowers === undefined) {
      return { ok: false, error: body.error ?? { kind: 'server', message: '花卉数据格式异常' } }
    }
    flowersCache = { etag: response.headers.get('etag') ?? '', flowers: body.flowers }
    return { ok: true, flowers: body.flowers }
  } catch {
    return { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
  }
}

async function fetchFishing(force = false): Promise<Envelope<{ fishing: FishingSnapshot }>> {
  const headers: Record<string, string> = {}
  if (!force && fishingCache !== null && fishingCache.etag !== '') {
    headers['if-none-match'] = fishingCache.etag
  }
  try {
    const response = await fetch(`${BASE}/fishing`, {
      credentials: 'same-origin',
      headers,
      cache: force ? 'no-store' : 'default',
    })
    if (response.status === 304 && fishingCache !== null) {
      return { ok: true, fishing: fishingCache.fishing }
    }
    if (!response.ok) {
      return { ok: false, error: { kind: 'server', message: `请求失败（${response.status}）`, status: response.status } }
    }
    const body = (await response.json()) as { ok: boolean; fishing?: FishingSnapshot; error?: ApiError }
    if (!body.ok || body.fishing === undefined) {
      return { ok: false, error: body.error ?? { kind: 'server', message: '钓鱼数据格式异常' } }
    }
    fishingCache = { etag: response.headers.get('etag') ?? '', fishing: body.fishing }
    return { ok: true, fishing: body.fishing }
  } catch {
    return { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
  }
}

async function fetchMoney(force = false): Promise<Envelope<{ money: MoneySnapshot }>> {
  const headers: Record<string, string> = {}
  if (!force && moneyCache !== null && moneyCache.etag !== '') {
    headers['if-none-match'] = moneyCache.etag
  }
  try {
    const response = await fetch(`${BASE}/money`, {
      credentials: 'same-origin',
      headers,
      cache: force ? 'no-store' : 'default',
    })
    if (response.status === 304 && moneyCache !== null) {
      return { ok: true, money: moneyCache.money }
    }
    if (!response.ok) {
      return { ok: false, error: { kind: 'server', message: `请求失败（${response.status}）`, status: response.status } }
    }
    const body = (await response.json()) as { ok: boolean; money?: MoneySnapshot; error?: ApiError }
    if (!body.ok || !body.money) {
      return { ok: false, error: body.error ?? { kind: 'server', message: '赚大钱数据格式异常' } }
    }
    moneyCache = { etag: response.headers.get('etag') ?? '', money: body.money }
    return { ok: true, money: body.money }
  } catch {
    return { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
  }
}

async function fetchStarsea(force = false): Promise<Envelope<{ starsea: StarseaSnapshot }>> {
  const headers: Record<string, string> = {}
  if (!force && starseaCache !== null && starseaCache.etag !== '') {
    headers['if-none-match'] = starseaCache.etag
  }
  try {
    const response = await fetch(`${BASE}/starsea`, {
      credentials: 'same-origin',
      headers,
      cache: force ? 'no-store' : 'default',
    })
    if (response.status === 304 && starseaCache !== null) {
      return { ok: true, starsea: starseaCache.starsea }
    }
    if (!response.ok) {
      return { ok: false, error: { kind: 'server', message: `请求失败（${response.status}）`, status: response.status } }
    }
    const body = (await response.json()) as { ok: boolean; starsea?: StarseaSnapshot; error?: ApiError }
    if (!body.ok || !body.starsea) {
      return { ok: false, error: body.error ?? { kind: 'server', message: '星海旅行数据格式异常' } }
    }
    starseaCache = { etag: response.headers.get('etag') ?? '', starsea: body.starsea }
    return { ok: true, starsea: body.starsea }
  } catch {
    return { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
  }
}

export const api = {
  state: () => call<{ bound: boolean; account?: AccountView }>('state'),
  qrCreate: () => call<QrLogin>('qr/create', { method: 'POST' }),
  qrPoll: (ticket: string) => call<QrPoll>(`qr/poll?ticket=${encodeURIComponent(ticket)}`),
  bindCookie: (cookie: string) =>
    call<{ account: AccountView }>('binding/cookie', { method: 'POST', body: JSON.stringify({ cookie }) }),
  logout: () => call<Record<string, never>>('binding/logout', { method: 'POST' }),
  archive: () => call<{ archive: ArchiveView }>('archive'),
  catalog: (force = false) => fetchCatalog(force),
  flowers: (force = false) => fetchFlowers(force),
  fishing: (force = false) => fetchFishing(force),
  money: (force = false) => fetchMoney(force),
  starsea: (force = false) => fetchStarsea(force),
  assistantState: () => call<{ state: AssistantWorkspaceState }>('assistant/state'),
  assistantRetry: () =>
    call<{ state: AssistantWorkspaceState }>('assistant/retry', { method: 'POST', body: JSON.stringify({}) }),
  assistantSetIconMode: (mode: AssistantIconMode) =>
    call<{ state: AssistantWorkspaceState }>('assistant/icon-mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
}
