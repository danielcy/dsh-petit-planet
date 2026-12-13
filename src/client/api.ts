/**
 * Thin HTTP face over the host routes. Every call resolves to an envelope, so
 * the panel never has to translate status codes into product meaning.
 */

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

const BASE = '/petit-planet/api'

/**
 * The codex snapshot is ~1.4 MB, so the browser keeps the last body together
 * with its ETag and asks the host for a 304 on the next panel mount.
 */
let catalogCache: { etag: string; catalog: Catalog } | null = null

/** The flower snapshot is ~42 KB (about 28 KB on the wire); same ETag trick, separate cache entry. */
let flowersCache: { etag: string; flowers: Flowers } | null = null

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
}
