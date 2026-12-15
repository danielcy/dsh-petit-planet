/**
 * Local online wishlist persisted in `localStorage`.
 *
 * Only item ids plus their `addedAt` metadata are stored; check results,
 * account identifiers and tokens never enter this structure. Storage is
 * injected so the module works in tests and degrades to memory when the
 * environment blocks reads or writes.
 */

import { writeClientLog } from './log'

export const ONLINE_WISHLIST_KEY = 'petit-planet:online-wishlist:v1'

export interface WishlistItem {
  catalogId: string
  title: string
  addedAt: string
}

export interface OnlineWishlistInput {
  catalogId?: unknown
  title?: unknown
}

export interface OnlineWishlist {
  list(): WishlistItem[]
  add(input: OnlineWishlistInput | null): WishlistItem | null
  remove(catalogId: string): boolean
  isWishlisted(catalogId: string): boolean
}

interface WishlistStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

export interface OnlineWishlistOptions {
  storage?: unknown
  now?: () => Date
}

interface StoredWishlist {
  version: 1
  items: WishlistItem[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function defaultStorage(): unknown {
  try {
    return (globalThis as { localStorage?: unknown }).localStorage
  } catch {
    return undefined
  }
}

function asStorage(value: unknown): WishlistStorage | null {
  if (!isRecord(value)) return null
  if (typeof value.getItem !== 'function' || typeof value.setItem !== 'function') return null
  return value as unknown as WishlistStorage
}

function parseStored(raw: string): WishlistItem[] | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.items)) return null
  const seen = new Set<string>()
  const items: WishlistItem[] = []
  for (const entry of data.items) {
    if (!isRecord(entry)) return null
    const catalogId = normalizeText(entry.catalogId)
    const title = normalizeText(entry.title)
    if (catalogId === null || title === null) return null
    if (typeof entry.addedAt !== 'string' || Number.isNaN(Date.parse(entry.addedAt))) return null
    if (seen.has(catalogId)) continue
    seen.add(catalogId)
    items.push({ catalogId, title, addedAt: entry.addedAt })
  }
  return items
}

export function createOnlineWishlist(options: OnlineWishlistOptions = {}): OnlineWishlist {
  const now = options.now ?? (() => new Date())
  const candidate = options.storage === undefined ? defaultStorage() : options.storage
  const storage = asStorage(candidate)
  let canPersist = storage !== null
  let items: WishlistItem[] = []

  const logLoad = (reset: boolean): void => {
    writeClientLog('info', 'online.wishlist.load', { count: items.length, reset })
  }

  const degrade = (op: 'read' | 'write'): void => {
    canPersist = false
    writeClientLog('warn', 'online.wishlist.persist.fail', { op })
  }

  if (storage === null) {
    logLoad(false)
    degrade('read')
  } else {
    let raw: string | null = null
    let readOk = true
    try {
      raw = storage.getItem(ONLINE_WISHLIST_KEY)
    } catch {
      readOk = false
    }

    if (!readOk) {
      logLoad(false)
      degrade('read')
    } else if (raw === null) {
      logLoad(false)
    } else {
      const parsed = parseStored(raw)
      if (parsed === null) {
        items = []
        logLoad(true)
        writeClientLog('warn', 'online.wishlist.persist.fail', { op: 'reset' })
        try {
          if (typeof storage.removeItem === 'function') storage.removeItem(ONLINE_WISHLIST_KEY)
          else storage.setItem(ONLINE_WISHLIST_KEY, JSON.stringify({ version: 1, items: [] }))
        } catch {
          degrade('write')
        }
      } else {
        items = parsed
        logLoad(false)
      }
    }
  }

  const persist = (): void => {
    if (!canPersist || storage === null) return
    const stored: StoredWishlist = {
      version: 1,
      items: items.map(({ catalogId, title, addedAt }) => ({ catalogId, title, addedAt })),
    }
    try {
      storage.setItem(ONLINE_WISHLIST_KEY, JSON.stringify(stored))
    } catch {
      degrade('write')
    }
  }

  return {
    list() {
      return items.map((item) => ({ ...item }))
    },

    add(input) {
      if (!isRecord(input)) return null
      const catalogId = normalizeText(input.catalogId)
      const title = normalizeText(input.title)
      if (catalogId === null || title === null) return null
      const existing = items.find((item) => item.catalogId === catalogId)
      if (existing !== undefined) return { ...existing }
      const item: WishlistItem = { catalogId, title, addedAt: now().toISOString() }
      items.push(item)
      persist()
      writeClientLog('info', 'online.wishlist.add', { count: items.length })
      return { ...item }
    },

    remove(catalogId) {
      const id = normalizeText(catalogId)
      if (id === null) return false
      const index = items.findIndex((item) => item.catalogId === id)
      if (index === -1) return false
      items.splice(index, 1)
      persist()
      writeClientLog('info', 'online.wishlist.remove', { count: items.length })
      return true
    },

    isWishlisted(catalogId) {
      const id = normalizeText(catalogId)
      if (id === null) return false
      return items.some((item) => item.catalogId === id)
    },
  }
}
