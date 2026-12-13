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

export const api = {
  state: () => call<{ bound: boolean; account?: AccountView }>('state'),
  qrCreate: () => call<QrLogin>('qr/create', { method: 'POST' }),
  qrPoll: (ticket: string) => call<QrPoll>(`qr/poll?ticket=${encodeURIComponent(ticket)}`),
  bindCookie: (cookie: string) =>
    call<{ account: AccountView }>('binding/cookie', { method: 'POST', body: JSON.stringify({ cookie }) }),
  logout: () => call<Record<string, never>>('binding/logout', { method: 'POST' }),
  archive: () => call<{ archive: ArchiveView }>('archive'),
}
