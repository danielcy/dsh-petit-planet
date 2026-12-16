/**
 * 「联机」: read-only view over the xbgdtool community data plus the device
 * local wishlist. Rendering is SSR-safe: `window`, `localStorage`, clipboard
 * and the default API/wishlist clients are only touched inside effects and
 * event handlers. Nothing here publishes, logs in, votes, copies blueprints,
 * downloads or switches game regions.
 */

import { useEffect, useReducer, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

import { writeClientLog } from '../log.js'
import { createOnlineApiClient } from '../online-api.js'
import type {
  BlueprintDetail,
  OnlineApiClient,
  OnlineApiError,
  OnlineItem,
  PlanetDetail,
} from '../online-api.js'
import { createOnlineWishlist } from '../online-wishlist.js'
import type { OnlineWishlist, WishlistItem } from '../online-wishlist.js'
import { C } from '../theme.js'
import {
  formatOnlineTime,
  initialOnlineState,
  onlinePendingLoads,
  onlineRefreshTargets,
  parseOnlineSearch,
  reduceOnlineView,
} from './online-format.js'
import type {
  OnlineBlueprintsData,
  OnlineConsignData,
  OnlineLoad,
  OnlineMarketData,
  OnlineSection,
  OnlineShopsData,
  OnlineViewState,
  OnlineWishlistCheckItem,
} from './online-format.js'

export {
  formatOnlineTime,
  initialOnlineState,
  onlinePendingLoads,
  onlineRefreshTargets,
  parseOnlineSearch,
  reduceOnlineView,
} from './online-format.js'
export type {
  InitialOnlineStateOptions,
  OnlineBlueprintDetailState,
  OnlineBlueprintsData,
  OnlineBlueprintsState,
  OnlineConsignData,
  OnlineCopyFeedback,
  OnlineLoad,
  OnlineLoadStatus,
  OnlineMarketData,
  OnlinePendingLoads,
  OnlinePlanetState,
  OnlineRefreshTarget,
  OnlineSearchParsed,
  OnlineSearchState,
  OnlineSection,
  OnlineShopsData,
  OnlineViewAction,
  OnlineViewState,
  OnlineWishlistCheckItem,
  OnlineWishlistCheckState,
  OnlineWishlistSummary,
} from './online-format.js'

// ---------------------------------------------------------------------------
// Logging helpers (kept separate so tests can assert exact fields offline)
// ---------------------------------------------------------------------------

export function logOnlineSectionChange(from: OnlineSection, to: OnlineSection): void {
  writeClientLog('info', 'online.view.section.change', { from, to })
}

export function logOnlineSearch(
  parsed: { mode: 'code' | 'item'; formatHint: boolean },
  resultCount: number,
): void {
  writeClientLog('info', 'online.view.search', {
    mode: parsed.mode,
    formatHint: parsed.formatHint,
    resultCount,
  })
}

export function logOnlineItemOpen(available: boolean, isCrop: boolean): void {
  writeClientLog('info', 'online.view.item.open', { available, isCrop })
}

export function logOnlineWishlistStart(count: number): void {
  writeClientLog('info', 'online.view.wishlist.check.start', { count })
}

export function logOnlineWishlistDone(summary: {
  ok: number
  empty: number
  failed: number
}): void {
  writeClientLog('info', 'online.view.wishlist.check.done', {
    ok: summary.ok,
    empty: summary.empty,
    failed: summary.failed,
  })
}

export function logOnlineCopy(ok: boolean): void {
  writeClientLog('info', 'online.view.copy', { ok })
}

export function logOnlinePlanetNotFound(): void {
  writeClientLog('info', 'online.view.planet.notfound', {})
}

export function logOnlineThumbnailFallback(blueprintId: string): void {
  writeClientLog('info', 'online.view.blueprint.thumbnail.fallback', { blueprintId })
}

// ---------------------------------------------------------------------------
// Presentation constants
// ---------------------------------------------------------------------------

export const ONLINE_SECTIONS = [
  { id: 'market', label: '星海菜市' },
  { id: 'shops', label: '格连商店' },
  { id: 'consign', label: '寄售' },
  { id: 'blueprints', label: '星蓝图' },
  { id: 'wishlist', label: '心愿蹲货' },
] as const satisfies ReadonlyArray<{ id: OnlineSection; label: string }>

const SOURCE_DISCLAIMER = '数据来自星布终端（xbgdtool.com），玩家社区整理，非官方'
const CODE_DISCLAIMER = '星空码可能已被主人关闭'
const NETWORK_ERROR: OnlineApiError = { kind: 'network', message: '无法连接到插件服务' }

export interface OnlineViewProps {
  active?: boolean
  api?: OnlineApiClient
  wishlist?: OnlineWishlist
  now?: () => number
  initialState?: OnlineViewState
  initialSection?: OnlineSection
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function errorHeading(kind: OnlineApiError['kind']): string {
  switch (kind) {
    case 'invalid':
      return '请求参数有误'
    case 'not-mapped':
      return '暂无联机数据'
    case 'not-found':
      return '未找到相关内容'
    default:
      return '无法连接'
  }
}

function describeUnknown(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) {
    const parts = value.map(describeUnknown).filter((part) => part !== '—')
    return parts.length === 0 ? '—' : parts.join('、')
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of ['title', 'name', 'label', 'text', 'item', 'code']) {
      const nested = record[key]
      if (typeof nested === 'string' && nested !== '') return nested
      if (typeof nested === 'number') return String(nested)
    }
    const onlineItemId = record.onlineItemId
    if (typeof onlineItemId === 'number' || (typeof onlineItemId === 'string' && onlineItemId !== '')) {
      return String(onlineItemId)
    }
    return '—'
  }
  return String(value)
}

function listItems(value: unknown): string[] {
  if (value === null || value === undefined) return []
  if (Array.isArray(value)) {
    return value.map(describeUnknown).filter((part) => part !== '—')
  }
  return [describeUnknown(value)]
}

function itemEntryLabel(entry: unknown): string {
  if (entry !== null && typeof entry === 'object') {
    const record = entry as Record<string, unknown>
    if (typeof record.title === 'string' && record.title !== '') return record.title
    if (
      typeof record.onlineItemId === 'number' ||
      (typeof record.onlineItemId === 'string' && record.onlineItemId !== '')
    ) {
      return String(record.onlineItemId)
    }
    return '未知物品'
  }
  return describeUnknown(entry)
}

function consignEntryLabel(entry: unknown): string {
  const label = itemEntryLabel(entry)
  if (entry !== null && typeof entry === 'object') {
    const price = (entry as Record<string, unknown>).price
    if (typeof price === 'number') return `${label} · ${price}`
  }
  return label
}

interface PlanetPriceEntry {
  crop: string
  price: unknown
  updatedAt: string | null
  source: string | null
}

function planetPriceEntries(prices: unknown): PlanetPriceEntry[] {
  if (Array.isArray(prices)) {
    return prices.map((entry) => {
      if (entry !== null && typeof entry === 'object') {
        const record = entry as Record<string, unknown>
        return {
          crop: typeof record.crop === 'string' ? record.crop : describeUnknown(record.crop),
          price: record.price,
          updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : null,
          source: typeof record.source === 'string' ? record.source : null,
        }
      }
      return { crop: describeUnknown(entry), price: null, updatedAt: null, source: null }
    })
  }
  // 兼容旧版的 { 作物: 价格 } 形态；当前宿主已规范化为数组。
  if (prices !== null && typeof prices === 'object') {
    return Object.entries(prices as Record<string, unknown>).map(([crop, price]) => ({
      crop,
      price,
      updatedAt: null,
      source: null,
    }))
  }
  return []
}

function priceText(price: unknown): string {
  if (price === null || price === undefined || price === '') return '—'
  if (typeof price === 'number' || typeof price === 'string') return String(price)
  return '—'
}

function thumbFallback(blueprintId: string): ReactNode {
  return (
    <span
      className="pp-online-thumb pp-online-thumb-fallback"
      data-online-thumb-placeholder={blueprintId}
    >
      暂无缩略图
    </span>
  )
}

// ---------------------------------------------------------------------------
// Styles (scoped to .pp-online-root; rendering twice is harmless)
// ---------------------------------------------------------------------------

function OnlineStyles(): ReactNode {
  const css = `
.pp-online-root{display:flex;flex-direction:column;gap:10px;color:${C.cream};}
.pp-online-root *{box-sizing:border-box;}
.pp-online-overview,.pp-online-panel,.pp-online-search-results{background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  color:${C.ink};border-radius:18px;border:1px solid rgba(211,188,142,.9);padding:14px;box-shadow:0 8px 22px rgba(6,12,24,.28);}
.pp-online-overview-row,.pp-online-head-row{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
.pp-online-title{font-size:13px;font-weight:800;letter-spacing:.06em;}
.pp-online-overview-row .pp-online-refresh,.pp-online-head-row button{margin-left:auto;}
.pp-online-btn{appearance:none;border:1px solid rgba(181,119,49,.35);border-radius:99px;padding:6px 12px;font-size:11.5px;
  font-weight:700;color:${C.ink};background:rgba(245,200,75,.22);cursor:pointer;}
.pp-online-btn:disabled{opacity:.45;cursor:default;}
.pp-online-btn.small{padding:4px 9px;font-size:11px;}
.pp-online-facts{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;line-height:1.6;}
.pp-online-fact strong{font-weight:800;}
.pp-online-note{margin-top:6px;font-size:11.5px;color:${C.inkSoft};line-height:1.6;}
.pp-online-search{display:flex;gap:8px;align-items:center;}
.pp-online-search form{display:flex;gap:8px;flex:1;min-width:0;}
.pp-online-input{flex:1;min-width:0;border-radius:12px;border:1px solid rgba(181,119,49,.35);background:${C.paper};
  color:${C.ink};font-size:12px;padding:9px 11px;outline:none;}
.pp-online-input:focus{border-color:${C.gold};box-shadow:0 0 0 3px rgba(245,200,75,.22);}
.pp-online-nav{display:flex;gap:6px;flex-wrap:wrap;}
.pp-online-nav-btn{appearance:none;border:1px solid rgba(211,188,142,.4);border-radius:99px;padding:7px 12px;
  font-size:12px;font-weight:700;color:rgba(251,243,226,.8);background:rgba(251,243,226,.06);cursor:pointer;}
.pp-online-nav-btn[data-active="true"]{color:#3A2E22;background:linear-gradient(180deg,#FFDD7A,${C.gold});
  border-color:rgba(181,119,49,.45);}
.pp-online-disclaimer{display:flex;flex-direction:column;gap:2px;font-size:10.5px;line-height:1.5;
  color:rgba(251,243,226,.62);padding:0 2px;}
.pp-online-content{display:flex;flex-direction:column;gap:10px;}
.pp-online-panel h3,.pp-online-search-results h3{margin:0;font-size:13px;font-weight:800;}
.pp-online-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}
.pp-online-chip{appearance:none;border:1px solid rgba(181,119,49,.3);border-radius:99px;padding:5px 10px;
  font-size:11.5px;font-weight:700;color:${C.ink};background:rgba(27,43,74,.055);cursor:pointer;}
.pp-online-chip[data-active="true"]{background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:rgba(181,119,49,.5);}
.pp-online-quotes,.pp-online-stores,.pp-online-listings,.pp-online-blueprints,.pp-online-wishes,.pp-online-results{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;}
.pp-online-quote,.pp-online-store,.pp-online-listing,.pp-online-wish,.pp-online-result{padding:9px 10px;border-radius:12px;
  background:rgba(27,43,74,.055);border:1px dashed rgba(181,119,49,.3);font-size:11.5px;line-height:1.6;}
.pp-online-quote{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;}
.pp-online-code{appearance:none;border:none;background:none;padding:0;cursor:pointer;font-weight:800;color:${C.blue};
  font-size:12px;text-decoration:underline;text-underline-offset:2px;}
.pp-online-price{font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;}
.pp-online-muted{color:${C.inkSoft};}
.pp-online-tops{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-online-empty{padding:14px 4px;font-size:12px;color:${C.inkSoft};text-align:center;}
.pp-online-loading{display:flex;align-items:center;gap:8px;padding:14px 4px;font-size:12px;color:${C.inkSoft};}
.pp-online-error{padding:10px 12px;border-radius:12px;background:rgba(225,98,74,.1);border:1px solid rgba(225,98,74,.32);
  color:#9C3524;font-size:12px;line-height:1.6;display:flex;flex-direction:column;gap:6px;align-items:flex-start;}
.pp-online-stale{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px;border-radius:12px;
  background:rgba(245,200,75,.16);border:1px solid rgba(181,119,49,.28);color:#8A4B1E;font-size:11.5px;margin-bottom:8px;}
.pp-online-store-head,.pp-online-listing-head{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;margin-bottom:4px;}
.pp-online-shelves,.pp-online-others{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 0;padding:0;list-style:none;}
.pp-online-shelf,.pp-online-other{padding:2px 8px;border-radius:99px;background:rgba(245,200,75,.18);
  border:1px solid rgba(181,119,49,.25);font-size:11px;color:${C.ink};}
.pp-online-blueprint{padding:10px;border-radius:12px;background:rgba(27,43,74,.055);
  border:1px dashed rgba(181,119,49,.3);}
.pp-online-blueprint-open{appearance:none;border:none;background:none;padding:0;cursor:pointer;display:flex;gap:10px;
  align-items:flex-start;text-align:left;width:100%;color:${C.ink};}
.pp-online-thumb{width:64px;height:48px;flex:none;border-radius:9px;object-fit:cover;background:rgba(27,43,74,.1);
  border:1px solid rgba(181,119,49,.25);display:flex;align-items:center;justify-content:center;font-size:10px;
  color:${C.inkSoft};text-align:center;line-height:1.3;padding:3px;}
.pp-online-blueprint-main{min-width:0;flex:1;}
.pp-online-blueprint-title{font-size:12.5px;font-weight:800;}
.pp-online-blueprint-author{font-size:11px;color:${C.inkSoft};}
.pp-online-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;}
.pp-online-tag{padding:1px 7px;border-radius:99px;font-size:10.5px;background:rgba(143,211,232,.25);color:#2C5C74;}
.pp-online-summary{margin-top:5px;font-size:11.5px;line-height:1.6;}
.pp-online-stats{margin-top:6px;font-size:10.5px;color:${C.inkSoft};}
.pp-online-pager{display:flex;align-items:center;gap:10px;justify-content:center;margin-top:10px;font-size:11.5px;}
.pp-online-codes{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
.pp-online-planet-grid{display:grid;grid-template-columns:1fr;gap:6px;margin-top:8px;font-size:11.5px;line-height:1.6;}
.pp-online-planet-block{margin-top:8px;}
.pp-online-planet-block strong{display:block;font-size:11.5px;}
.pp-online-detail-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;}
.pp-online-detail-head .pp-online-copy{margin-left:auto;}
.pp-online-copy-feedback{font-size:11.5px;font-weight:700;margin-bottom:8px;}
.pp-online-copy-feedback[data-online-copy-feedback="ok"]{color:#3E7A46;}
.pp-online-copy-feedback[data-online-copy-feedback="fail"]{color:#9C3524;}
.pp-online-tabs-note{font-size:11px;color:${C.inkSoft};}
`
  return <style>{css}</style>
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function OnlineView(props: OnlineViewProps): ReactNode {
  const { active = true, api: injectedApi, wishlist: injectedWishlist, now } = props
  const [state, dispatch] = useReducer(
    reduceOnlineView,
    undefined,
    () =>
      props.initialState ??
      initialOnlineState(
        props.initialSection === undefined ? {} : { section: props.initialSection },
      ),
  )
  const apiRef = useRef<OnlineApiClient | null>(null)
  const wishlistRef = useRef<OnlineWishlist | null>(null)
  const wishlistCheckKey = useRef<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [shopsInput, setShopsInput] = useState('')
  const [blueprintInput, setBlueprintInput] = useState(state.blueprints.query)

  const clock = now ?? (() => Date.now())

  const getApi = (): OnlineApiClient => {
    if (injectedApi !== undefined) return injectedApi
    if (apiRef.current === null) {
      apiRef.current = createOnlineApiClient(now === undefined ? {} : { now })
    }
    return apiRef.current
  }

  const getWishlistStore = (): OnlineWishlist => {
    if (injectedWishlist !== undefined) return injectedWishlist
    if (wishlistRef.current === null) {
      wishlistRef.current = createOnlineWishlist(
        now === undefined ? {} : { now: () => new Date(clock()) },
      )
    }
    return wishlistRef.current
  }

  // ---- async loaders (always invoked from effects/handlers, never render) ----

  const loadOverview = async (refresh: boolean): Promise<void> => {
    dispatch({ type: 'overview/start' })
    let res: Awaited<ReturnType<OnlineApiClient['overview']>>
    try {
      res = await getApi().overview(refresh ? { refresh: true } : undefined)
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      dispatch({ type: 'overview/success', data: res.overview, meta: res.meta })
    } else {
      const cached = res.cached
      dispatch({
        type: 'overview/failure',
        error: res.error,
        cached: cached === undefined ? undefined : { data: cached.overview, meta: cached.meta },
      })
    }
  }

  const loadMarket = async (crop: string, refresh: boolean): Promise<void> => {
    dispatch({ type: 'market/start', crop })
    let res: Awaited<ReturnType<OnlineApiClient['market']>>
    try {
      res = await getApi().market(crop, refresh ? { refresh: true } : undefined)
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      const data: OnlineMarketData = {
        crop: res.crop,
        quotes: res.quotes,
        tops: res.tops,
        meta: res.meta,
      }
      dispatch({ type: 'market/success', crop, data })
    } else {
      const cached = res.cached
      dispatch({
        type: 'market/failure',
        crop,
        error: res.error,
        cached:
          cached === undefined
            ? undefined
            : {
                crop: cached.crop,
                quotes: cached.quotes,
                tops: cached.tops,
                meta: cached.meta,
              },
      })
    }
  }

  const loadShops = async (item: OnlineItem, refresh: boolean): Promise<void> => {
    dispatch({ type: 'shops/start', item })
    let res: Awaited<ReturnType<OnlineApiClient['shops']>>
    try {
      res = await getApi().shops(item.catalogId, refresh ? { refresh: true } : undefined)
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      const data: OnlineShopsData = { item: res.item, stores: res.stores, meta: res.meta }
      dispatch({ type: 'shops/success', data })
    } else {
      const cached = res.cached
      dispatch({
        type: 'shops/failure',
        catalogId: item.catalogId,
        error: res.error,
        cached:
          cached === undefined
            ? undefined
            : { item: cached.item, stores: cached.stores, meta: cached.meta },
      })
    }
  }

  const loadConsign = async (item: OnlineItem, refresh: boolean): Promise<void> => {
    dispatch({ type: 'consign/start', item })
    let res: Awaited<ReturnType<OnlineApiClient['consign']>>
    try {
      res = await getApi().consign(item.catalogId, refresh ? { refresh: true } : undefined)
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      const data: OnlineConsignData = { item: res.item, listings: res.listings, meta: res.meta }
      dispatch({ type: 'consign/success', data })
    } else {
      const cached = res.cached
      dispatch({
        type: 'consign/failure',
        catalogId: item.catalogId,
        error: res.error,
        cached:
          cached === undefined
            ? undefined
            : { item: cached.item, listings: cached.listings, meta: cached.meta },
      })
    }
  }

  const loadBlueprints = async (
    query: string,
    page: number,
    refresh: boolean,
  ): Promise<void> => {
    dispatch({ type: 'blueprints/start', query, page })
    let res: Awaited<ReturnType<OnlineApiClient['blueprints']>>
    try {
      res = await getApi().blueprints({
        query,
        page,
        ...(refresh ? { refresh: true } : {}),
      })
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      const data: OnlineBlueprintsData = {
        items: res.items,
        page: res.page,
        totalPages: res.totalPages,
        total: res.total,
        meta: res.meta,
      }
      dispatch({ type: 'blueprints/success', query, page, data })
    } else {
      const cached = res.cached
      dispatch({
        type: 'blueprints/failure',
        query,
        page,
        error: res.error,
        cached:
          cached === undefined
            ? undefined
            : {
                items: cached.items,
                page: cached.page,
                totalPages: cached.totalPages,
                total: cached.total,
                meta: cached.meta,
              },
      })
    }
  }

  const loadBlueprintDetail = async (id: string, refresh: boolean): Promise<void> => {
    dispatch({ type: 'blueprint/start', id })
    let res: Awaited<ReturnType<OnlineApiClient['blueprint']>>
    try {
      res = await getApi().blueprint(id, refresh ? { refresh: true } : undefined)
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      dispatch({ type: 'blueprint/success', id, data: res.blueprint, meta: res.meta })
    } else {
      const cached = res.cached
      dispatch({
        type: 'blueprint/failure',
        id,
        error: res.error,
        cached: cached === undefined ? undefined : { data: cached.blueprint, meta: cached.meta },
      })
    }
  }

  const loadPlanet = async (
    rawCode: string,
    refresh: boolean,
    logSearch = false,
  ): Promise<void> => {
    const code = rawCode.trim().toUpperCase()
    dispatch({ type: 'planet/start', code })
    let res: Awaited<ReturnType<OnlineApiClient['planet']>>
    try {
      res = await getApi().planet(code, refresh ? { refresh: true } : undefined)
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      dispatch({ type: 'planet/success', code, data: res.planet, meta: res.meta })
      const found = res.planet.found !== false
      if (!found) logOnlinePlanetNotFound()
      if (logSearch) logOnlineSearch({ mode: 'code', formatHint: false }, found ? 1 : 0)
    } else {
      const cached = res.cached
      dispatch({
        type: 'planet/failure',
        code,
        error: res.error,
        cached: cached === undefined ? undefined : { data: cached.planet, meta: cached.meta },
      })
      if (logSearch) logOnlineSearch({ mode: 'code', formatHint: false }, 0)
    }
  }

  const runItemSearch = async (query: string, formatHint: boolean): Promise<void> => {
    let res: Awaited<ReturnType<OnlineApiClient['items']>>
    try {
      res = await getApi().items({ query })
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      dispatch({ type: 'search/success', query, results: res.items })
      logOnlineSearch({ mode: 'item', formatHint }, res.items.length)
    } else {
      dispatch({ type: 'search/failure', query, error: res.error })
      logOnlineSearch({ mode: 'item', formatHint }, 0)
    }
  }

  const submitSearch = (raw: string): void => {
    const parsed = parseOnlineSearch(raw)
    dispatch({ type: 'search/submit', raw })
    if (parsed.mode === 'code') {
      const code = parsed.code ?? ''
      if (code === '') return
      void loadPlanet(code, false, true)
      return
    }
    const query = parsed.query ?? ''
    if (query === '') {
      logOnlineSearch({ mode: 'item', formatHint: false }, 0)
      return
    }
    void runItemSearch(query, parsed.formatHint)
  }

  const runWishlistCheck = async (refresh: boolean): Promise<void> => {
    const store = getWishlistStore()
    let items: WishlistItem[] = []
    try {
      items = store.list()
    } catch {
      items = []
    }
    logOnlineWishlistStart(items.length)
    const startedAt = new Date(clock()).toISOString()
    dispatch({
      type: 'wishlist/check-start',
      catalogIds: items.map((item) => item.catalogId),
      at: startedAt,
    })
    let ok = 0
    let empty = 0
    let failed = 0
    await Promise.all(
      items.map(async (wish) => {
        const opts = refresh ? { refresh: true } : undefined
        let shopsRes: Awaited<ReturnType<OnlineApiClient['shops']>>
        let consignRes: Awaited<ReturnType<OnlineApiClient['consign']>>
        try {
          shopsRes = await getApi().shops(wish.catalogId, opts)
        } catch {
          shopsRes = { ok: false, error: NETWORK_ERROR }
        }
        try {
          consignRes = await getApi().consign(wish.catalogId, opts)
        } catch {
          consignRes = { ok: false, error: NETWORK_ERROR }
        }
        const shopsOk = shopsRes.ok
        const consignOk = consignRes.ok
        const shopsCount = shopsOk ? shopsRes.stores.length : 0
        const consignCount = consignOk ? consignRes.listings.length : 0
        const shops = shopsOk
          ? shopsRes.stores.map((store) => ({
              code: store.code,
              updatedAt: store.updatedAt ?? null,
              source: store.source ?? null,
            }))
          : []
        const consign = consignOk
          ? consignRes.listings.map((listing) => ({
              code: listing.code,
              price: listing.price ?? null,
              updatedAt: listing.updatedAt ?? null,
              source: listing.source ?? null,
            }))
          : []
        let status: 'ok' | 'empty' | 'error'
        let error: OnlineApiError | null = null
        if (!shopsOk || !consignOk) {
          status = 'error'
          failed += 1
          error = !shopsOk ? shopsRes.error : consignRes.error
        } else if (shopsCount === 0 && consignCount === 0) {
          status = 'empty'
          empty += 1
        } else {
          status = 'ok'
          ok += 1
        }
        dispatch({
          type: 'wishlist/check-item',
          catalogId: wish.catalogId,
          status,
          shopsCount,
          consignCount,
          error,
          checkedAt: new Date(clock()).toISOString(),
          shops,
          consign,
        })
      }),
    )
    const summary = { ok, empty, failed }
    dispatch({ type: 'wishlist/check-done', summary })
    logOnlineWishlistDone(summary)
  }

  // ---- effects (all browser/network access lives here) ----

  useEffect(() => {
    if (!active) return
    const pending = onlinePendingLoads(active, state)
    if (pending.overview) void loadOverview(false)
    if (pending.market !== null) void loadMarket(pending.market, false)
    if (pending.shops !== null) void loadShops(pending.shops, false)
    if (pending.consign !== null) void loadConsign(pending.consign, false)
    if (pending.blueprints !== null) {
      void loadBlueprints(pending.blueprints.query, pending.blueprints.page, false)
    }
    if (pending.blueprint !== null) void loadBlueprintDetail(pending.blueprint, false)
    if (pending.planet !== null) void loadPlanet(pending.planet, false)
  }, [active, state])

  useEffect(() => {
    if (!active) return
    let items: WishlistItem[] = []
    try {
      items = getWishlistStore().list()
    } catch {
      items = []
    }
    dispatch({ type: 'wishlist/sync', items })
  }, [active])

  useEffect(() => {
    if (!active) {
      wishlistCheckKey.current = null
      return
    }
    if (state.section !== 'wishlist') {
      wishlistCheckKey.current = null
      return
    }
    if (wishlistCheckKey.current === 'wishlist') return
    wishlistCheckKey.current = 'wishlist'
    void runWishlistCheck(false)
  }, [active, state.section])

  // ---- handlers ----

  const handleSectionChange = (section: OnlineSection): void => {
    if (section === state.section) return
    logOnlineSectionChange(state.section, section)
    dispatch({ type: 'section/change', section })
  }

  const handleCropChange = (crop: string): void => {
    dispatch({ type: 'market/crop', crop })
  }

  const handleRefresh = (): void => {
    for (const target of onlineRefreshTargets(state)) {
      switch (target.kind) {
        case 'overview':
          void loadOverview(true)
          break
        case 'market':
          void loadMarket(target.crop, true)
          break
        case 'shops':
          void loadShops(target.item, true)
          break
        case 'consign':
          void loadConsign(target.item, true)
          break
        case 'blueprints':
          void loadBlueprints(target.query, target.page, true)
          break
        case 'wishlist':
          void runWishlistCheck(true)
          break
        case 'planet':
          void loadPlanet(target.code, true)
          break
        case 'blueprint':
          void loadBlueprintDetail(target.id, true)
          break
      }
    }
  }

  const handleRetryOverview = (): void => {
    void loadOverview(true)
  }

  const handleRetryMarket = (crop: string): void => {
    void loadMarket(crop, true)
  }

  const handleRetryShops = (): void => {
    if (state.selectedItem !== null && state.selectedItem.available) {
      void loadShops(state.selectedItem, true)
    }
  }

  const handleRetryConsign = (): void => {
    if (state.selectedItem !== null && state.selectedItem.available) {
      void loadConsign(state.selectedItem, true)
    }
  }

  const handleRetryBlueprints = (): void => {
    void loadBlueprints(state.blueprints.query, state.blueprints.page, true)
  }

  const handleRetryBlueprintDetail = (): void => {
    const id = state.blueprintDetail.id
    if (id !== null) void loadBlueprintDetail(id, true)
  }

  const handleRetryPlanet = (): void => {
    if (state.planet.code !== '') void loadPlanet(state.planet.code, true)
  }

  const handleChangePlanetCode = (): void => {
    dispatch({ type: 'planet/close' })
    searchInputRef.current?.focus()
  }

  const handleSelectItem = (item: OnlineItem): void => {
    logOnlineItemOpen(item.available, item.isCrop)
    if (!item.available) return
    dispatch({ type: 'item/select', item })
  }

  const handleOpenPlanet = (rawCode: string): void => {
    const code = rawCode.trim().toUpperCase()
    if (code === '') return
    dispatch({ type: 'planet/open', code })
    void loadPlanet(code, false)
  }

  const handleClosePlanet = (): void => {
    dispatch({ type: 'planet/close' })
  }

  const handleOpenBlueprint = (id: string): void => {
    dispatch({ type: 'blueprint/open', id })
    void loadBlueprintDetail(id, false)
  }

  const handleCloseBlueprint = (): void => {
    dispatch({ type: 'blueprint/close' })
  }

  const handleBlueprintsSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void loadBlueprints(blueprintInput.trim(), 1, false)
  }

  const handleBlueprintsPage = (page: number): void => {
    if (page < 1) return
    if (state.blueprints.load.data !== null && page > state.blueprints.load.data.totalPages) return
    void loadBlueprints(state.blueprints.query, page, false)
  }

  const handleShopsSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submitSearch(shopsInput)
  }

  const handleTopSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submitSearch(searchInput)
  }

  const handleAddWish = (item: OnlineItem): void => {
    if (!item.available) return
    const added = getWishlistStore().add({ catalogId: item.catalogId, title: item.title })
    if (added !== null) dispatch({ type: 'wishlist/add', item: added })
  }

  const handleRemoveWish = (catalogId: string): void => {
    getWishlistStore().remove(catalogId)
    dispatch({ type: 'wishlist/remove', catalogId })
  }

  const handleCopyCode = async (code: string): Promise<void> => {
    let ok = false
    try {
      const clipboard =
        typeof navigator !== 'undefined' && navigator !== null ? navigator.clipboard : undefined
      if (clipboard !== undefined && typeof clipboard.writeText === 'function') {
        await clipboard.writeText(code)
        ok = true
      }
    } catch {
      ok = false
    }
    dispatch({ type: 'copy/result', ok })
    logOnlineCopy(ok)
  }

  const handleThumbError = (blueprintId: string): void => {
    if (state.thumbnailFailed[blueprintId] === true) return
    dispatch({ type: 'blueprint/thumbnail-fail', blueprintId })
    logOnlineThumbnailFallback(blueprintId)
  }

  // ---- shared render fragments ----

  const isWishlisted = (catalogId: string): boolean =>
    state.wishlist.some((item) => item.catalogId === catalogId)

  const renderWishlistToggle = (item: OnlineItem): ReactNode =>
    isWishlisted(item.catalogId) ? (
      <span className="pp-online-tabs-note">已在心愿单</span>
    ) : (
      <button
        type="button"
        className="pp-online-btn small"
        data-online-wish-add={item.catalogId}
        aria-label={`将${item.title}加入心愿单`}
        onClick={() => handleAddWish(item)}
      >
        加入心愿单
      </button>
    )

  const renderLoading = (label: string): ReactNode => (
    <div className="pp-online-loading" data-online-loading="true">
      {label}
    </div>
  )

  const renderError = (error: OnlineApiError, onRetry?: () => void): ReactNode => {
    const kind = error.kind
    return (
      <div className="pp-online-error" data-online-error={kind}>
        <span>{errorHeading(kind)}</span>
        {kind !== 'not-mapped' && error.message !== errorHeading(kind) ? (
          <span>{error.message}</span>
        ) : null}
        {kind !== 'not-mapped' && onRetry !== undefined ? (
          <button
            type="button"
            className="pp-online-btn small"
            data-online-retry="true"
            onClick={onRetry}
          >
            重试
          </button>
        ) : null}
      </div>
    )
  }

  const renderStale = <T,>(load: OnlineLoad<T>, onRetry: () => void): ReactNode => {
    if (load.status !== 'stale') return null
    return (
      <div className="pp-online-stale" data-online-stale="true">
        <span>数据可能已过期，最后成功时间：{formatOnlineTime(load.meta?.fetchedAt) || '—'}</span>
        <button
          type="button"
          className="pp-online-btn small"
          data-online-retry="true"
          onClick={onRetry}
        >
          重试
        </button>
      </div>
    )
  }

  const renderThumb = (
    blueprint: { id: string; thumbnailUrl: string | null; title: string },
  ): ReactNode => {
    if (state.thumbnailFailed[blueprint.id] === true || blueprint.thumbnailUrl === null) {
      return thumbFallback(blueprint.id)
    }
    return (
      <img
        className="pp-online-thumb"
        src={blueprint.thumbnailUrl}
        alt={blueprint.title}
        onError={() => handleThumbError(blueprint.id)}
      />
    )
  }

  // ---- section renderers ----

  const renderMarket = (): ReactNode => {
    const crops = state.overview.data?.crops ?? []
    const list = crops.includes(state.marketCrop) || state.marketCrop === '' ? crops : [...crops, state.marketCrop]
    const load = state.marketCrop === '' ? undefined : state.market[state.marketCrop]
    const data = load?.data ?? null
    const overviewData = state.overview.data
    let fallback: ReactNode
    if (load !== undefined) {
      fallback = null
    } else if (state.overview.status === 'idle' || state.overview.status === 'loading') {
      fallback = renderLoading('正在加载菜市报价…')
    } else if (state.overview.status === 'error' && overviewData === null) {
      fallback = renderError(state.overview.error ?? NETWORK_ERROR, handleRetryOverview)
    } else if (overviewData === null || overviewData.crops.length === 0) {
      fallback = (
        <div className="pp-online-empty" data-online-empty="true">
          暂无报价
        </div>
      )
    } else {
      fallback = renderLoading('正在准备菜市报价…')
    }

    return (
      <section className="pp-online-panel" data-online-panel="market">
        <div className="pp-online-head-row">
          <h3>星海菜市</h3>
        </div>
        <div className="pp-online-chips">
          {list.map((crop) => (
            <button
              type="button"
              className="pp-online-chip"
              key={crop}
              data-online-crop={crop}
              data-active={crop === state.marketCrop ? 'true' : 'false'}
              onClick={() => handleCropChange(crop)}
            >
              {crop}
            </button>
          ))}
        </div>
        {load === undefined ? (
          fallback
        ) : (
          <>
            {renderStale(load, () => handleRetryMarket(state.marketCrop))}
            {load.status === 'error' && data === null
              ? renderError(load.error ?? NETWORK_ERROR, () =>
                  handleRetryMarket(state.marketCrop),
                )
              : null}
            {load.status === 'loading' && data === null
              ? renderLoading('正在加载菜市报价…')
              : null}
            {load.status === 'idle' ? renderLoading('正在准备菜市报价…') : null}
            {data !== null ? (
              <>
                {data.quotes.length === 0 ? (
                  <div className="pp-online-empty" data-online-empty="true">
                    暂无报价
                  </div>
                ) : (
                  <ul className="pp-online-quotes">
                    {data.quotes.map((quote, index) => (
                      <li
                        className="pp-online-quote"
                        key={`${quote.code}-${index}`}
                        data-online-quote={quote.code}
                      >
                        <button
                          type="button"
                          className="pp-online-code"
                          data-online-quote-code={quote.code}
                          onClick={() => handleOpenPlanet(quote.code)}
                        >
                          {quote.code}
                        </button>
                        <span className="pp-online-price" data-online-price="true">
                          {priceText(quote.price)}
                        </span>
                        <span className="pp-online-muted">
                          {formatOnlineTime(quote.updatedAt) || '—'}
                        </span>
                        <span className="pp-online-muted">{quote.source ?? '—'}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {data.tops.length > 0 ? (
                  <div className="pp-online-tops" data-online-tops="true">
                    <span className="pp-online-muted">星布终端热门星空码：</span>
                    {data.tops.slice(0, 5).map((code) => (
                      <button
                        type="button"
                        className="pp-online-chip"
                        key={code}
                        data-online-top={code}
                        onClick={() => handleOpenPlanet(code)}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </section>
    )
  }

  const renderShops = (): ReactNode => {
    const item = state.selectedItem
    const load = state.shops
    const data = load.data
    return (
      <section className="pp-online-panel" data-online-panel="shops">
        <div className="pp-online-head-row">
          <h3>格连商店</h3>
        </div>
        {item !== null && item.available ? (
          <div className="pp-online-row" data-online-item-head={item.catalogId}>
            <span className="pp-online-item-title">{item.title}</span>
            {renderWishlistToggle(item)}
          </div>
        ) : null}
        <form
          className="pp-online-search"
          data-online-shops-search="true"
          onSubmit={handleShopsSearch}
        >
          <input
            className="pp-online-input"
            aria-label="搜索物品名称或编号"
            placeholder="搜索物品名称或编号"
            value={shopsInput}
            onChange={(event) => setShopsInput(event.target.value)}
          />
          <button type="submit" className="pp-online-btn">
            搜索物品
          </button>
        </form>
        <div style={{ height: 10 }} />
        {item === null ? (
          <div className="pp-online-empty" data-online-empty="true">
            在上方搜索物品，选择可用条目查看格连商店货架。
          </div>
        ) : !item.available ? (
          <div className="pp-online-empty" data-online-unmapped="true">
            暂无联机数据
          </div>
        ) : (
          <>
            {renderStale(load, handleRetryShops)}
            {load.status === 'error' && data === null
              ? renderError(load.error ?? NETWORK_ERROR, handleRetryShops)
              : null}
            {(load.status === 'loading' || load.status === 'idle') && data === null
              ? renderLoading('正在加载格连商店…')
              : null}
            {data !== null ? (
              data.stores.length === 0 ? (
                <div className="pp-online-empty" data-online-empty="true">
                  暂无货架记录
                </div>
              ) : (
                <ul className="pp-online-stores">
                  {data.stores.map((store, index) => (
                    <li
                      className="pp-online-store"
                      key={`${store.code}-${index}`}
                      data-online-store={store.code}
                    >
                      <div className="pp-online-store-head">
                        <button
                          type="button"
                          className="pp-online-code"
                          data-online-store-code={store.code}
                          onClick={() => handleOpenPlanet(store.code)}
                        >
                          {store.code}
                        </button>
                        <span className="pp-online-muted">
                          {formatOnlineTime(store.updatedAt) || '—'}
                        </span>
                        <span className="pp-online-muted">{store.source ?? '—'}</span>
                      </div>
                      <ul className="pp-online-shelves">
                        {store.shelves.map((shelf, shelfIndex) => (
                          <li className="pp-online-shelf" key={shelfIndex}>
                            {shelf.title !== null && shelf.title !== ''
                              ? shelf.title
                              : shelf.onlineItemId !== null
                                ? String(shelf.onlineItemId)
                                : '未知物品'}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </>
        )}
      </section>
    )
  }

  const renderConsign = (): ReactNode => {
    const item = state.selectedItem
    const load = state.consign
    const data = load.data
    return (
      <section className="pp-online-panel" data-online-panel="consign">
        <div className="pp-online-head-row">
          <h3>寄售</h3>
        </div>
        {item !== null && item.available ? (
          <div className="pp-online-row" data-online-item-head={item.catalogId}>
            <span className="pp-online-item-title">{item.title}</span>
            {renderWishlistToggle(item)}
          </div>
        ) : null}
        {item === null ? (
          <div className="pp-online-empty" data-online-empty="true">
            在上方搜索物品，选择可用条目查看寄售行情。
          </div>
        ) : !item.available ? (
          <div className="pp-online-empty" data-online-unmapped="true">
            暂无联机数据
          </div>
        ) : (
          <>
            {renderStale(load, handleRetryConsign)}
            {load.status === 'error' && data === null
              ? renderError(load.error ?? NETWORK_ERROR, handleRetryConsign)
              : null}
            {(load.status === 'loading' || load.status === 'idle') && data === null
              ? renderLoading('正在加载寄售行情…')
              : null}
            {data !== null ? (
              data.listings.length === 0 ? (
                <div className="pp-online-empty" data-online-empty="true">
                  暂无寄售记录
                </div>
              ) : (
                <ul className="pp-online-listings">
                  {data.listings.map((listing, index) => {
                    const others = listing.entries.filter((entry) => {
                      if (
                        entry.onlineItemId !== null &&
                        item.onlineItemId !== null &&
                        entry.onlineItemId !== undefined &&
                        item.onlineItemId !== undefined
                      ) {
                        return entry.onlineItemId !== item.onlineItemId
                      }
                      return entry.catalogId !== item.catalogId
                    })
                    return (
                      <li
                        className="pp-online-listing"
                        key={`${listing.code}-${index}`}
                        data-online-consign={listing.code}
                      >
                        <div className="pp-online-listing-head">
                          <button
                            type="button"
                            className="pp-online-code"
                            data-online-consign-code={listing.code}
                            onClick={() => handleOpenPlanet(listing.code)}
                          >
                            {listing.code}
                          </button>
                          <span className="pp-online-price">{priceText(listing.price)}</span>
                          <span className="pp-online-muted">
                            {formatOnlineTime(listing.updatedAt) || '—'}
                          </span>
                          <span className="pp-online-muted">{listing.source ?? '—'}</span>
                        </div>
                        <div className="pp-online-muted">
                          同店其它寄售：
                          {others.length === 0 ? (
                            '—'
                          ) : (
                            <span className="pp-online-others">
                              {others.map((entry, entryIndex) => (
                                <span className="pp-online-other" key={entryIndex}>
                                  {itemEntryLabel(entry)}
                                </span>
                              ))}
                            </span>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )
            ) : null}
          </>
        )}
      </section>
    )
  }

  const renderBlueprints = (): ReactNode => {
    const { load, page, totalPages } = { ...state.blueprints, totalPages: state.blueprints.load.data?.totalPages ?? 0 }
    const data = load.data
    return (
      <section className="pp-online-panel" data-online-panel="blueprints">
        <div className="pp-online-head-row">
          <h3>星蓝图</h3>
        </div>
        <form
          className="pp-online-search"
          data-online-blueprints-search="true"
          onSubmit={handleBlueprintsSearch}
        >
          <input
            className="pp-online-input"
            aria-label="搜索蓝图关键词"
            placeholder="搜索蓝图关键词"
            value={blueprintInput}
            onChange={(event) => setBlueprintInput(event.target.value)}
          />
          <button type="submit" className="pp-online-btn">
            搜索蓝图
          </button>
        </form>
        <div style={{ height: 10 }} />
        {renderStale(load, handleRetryBlueprints)}
        {load.status === 'error' && data === null
          ? renderError(load.error ?? NETWORK_ERROR, handleRetryBlueprints)
          : null}
        {(load.status === 'loading' || load.status === 'idle') && data === null
          ? renderLoading('正在加载星蓝图…')
          : null}
        {data !== null ? (
          data.items.length === 0 ? (
            <div className="pp-online-empty" data-online-empty="true">
              暂无蓝图
            </div>
          ) : (
            <>
              <ul className="pp-online-blueprints">
                {data.items.map((blueprint) => (
                  <li
                    className="pp-online-blueprint"
                    key={blueprint.id}
                    data-online-blueprint={blueprint.id}
                  >
                    <button
                      type="button"
                      className="pp-online-blueprint-open"
                      data-online-blueprint-open={blueprint.id}
                      onClick={() => handleOpenBlueprint(blueprint.id)}
                    >
                      {renderThumb(blueprint)}
                      <span className="pp-online-blueprint-main">
                        <span className="pp-online-blueprint-title">{blueprint.title}</span>
                        <span className="pp-online-blueprint-author">
                          {' '}
                          {blueprint.author}
                        </span>
                        <span className="pp-online-tags">
                          {blueprint.tags.map((tag) => (
                            <span className="pp-online-tag" key={tag}>
                              {tag}
                            </span>
                          ))}
                        </span>
                        <span className="pp-online-summary">{blueprint.summary}</span>
                      </span>
                    </button>
                    <div className="pp-online-stats">
                      浏览 {blueprint.stats.views} · 点赞 {blueprint.stats.likes} · 复制{' '}
                      {blueprint.stats.copies}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="pp-online-pager">
                <button
                  type="button"
                  className="pp-online-btn small"
                  data-online-page-prev="true"
                  disabled={page <= 1}
                  onClick={() => handleBlueprintsPage(page - 1)}
                >
                  上一页
                </button>
                <span data-online-page-info="true">
                  第 {page} / {totalPages} 页
                </span>
                <button
                  type="button"
                  className="pp-online-btn small"
                  data-online-page-next="true"
                  disabled={page >= totalPages}
                  onClick={() => handleBlueprintsPage(page + 1)}
                >
                  下一页
                </button>
              </div>
            </>
          )
        ) : null}
      </section>
    )
  }

  const renderSearchResults = (): ReactNode => {
    const search = state.search
    if (search.mode !== 'item' || search.status === 'idle') return null
    return (
      <div className="pp-online-search-results" data-online-search-results="true">
        <div className="pp-online-head-row">
          <h3>物品搜索结果</h3>
        </div>
        {search.status === 'loading' ? (
          <div className="pp-online-loading" data-online-search-loading="true">
            正在搜索物品…
          </div>
        ) : null}
        {search.status === 'error' && search.error !== null
          ? renderError(search.error, () => submitSearch(search.query))
          : null}
        {search.status === 'ready' ? (
          search.results.length === 0 ? (
            search.formatHint ? (
              <div className="pp-online-empty" data-online-format-hint="true">
                星空码应为 8 位字母或数字
              </div>
            ) : (
              <div className="pp-online-empty" data-online-search-empty="true">
                没有找到匹配的物品
              </div>
            )
          ) : (
            <ul className="pp-online-results">
              {search.results.map((item) => (
                <li
                  className="pp-online-result"
                  key={item.catalogId}
                  data-online-item={item.catalogId}
                >
                  <span className="pp-online-item-title">{item.title}</span>{' '}
                  <span className="pp-online-muted">
                    {item.category}
                    {item.subcategory !== '' ? ` · ${item.subcategory}` : ''}
                  </span>
                  <div className="pp-online-row">
                    {item.available ? (
                      <>
                        <button
                          type="button"
                          className="pp-online-btn small"
                          data-online-item-open={item.catalogId}
                          onClick={() => handleSelectItem(item)}
                        >
                          查看联机数据
                        </button>
                        {renderWishlistToggle(item)}
                      </>
                    ) : (
                      <span
                        className="pp-online-tabs-note"
                        data-online-item-unavailable={item.catalogId}
                      >
                        暂无联机数据
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>
    )
  }

  const renderBlueprintDetail = (): ReactNode => {
    const { load } = state.blueprintDetail
    const blueprint: BlueprintDetail | null = load.data
    return (
      <section
        className="pp-online-panel"
        data-online-panel={state.section}
        data-online-blueprint-detail="true"
      >
        <div className="pp-online-detail-head">
          <button
            type="button"
            className="pp-online-btn small"
            data-online-blueprint-close="true"
            onClick={handleCloseBlueprint}
          >
            返回蓝图列表
          </button>
        </div>
        {renderStale(load, handleRetryBlueprintDetail)}
        {load.status === 'error' && blueprint === null
          ? renderError(load.error ?? NETWORK_ERROR, handleRetryBlueprintDetail)
          : null}
        {(load.status === 'loading' || load.status === 'idle') && blueprint === null
          ? renderLoading('正在加载蓝图详情…')
          : null}
        {blueprint !== null ? (
          <>
            <div className="pp-online-detail-head">
              {renderThumb(blueprint)}
              <div>
                <div className="pp-online-blueprint-title">{blueprint.title}</div>
                <div className="pp-online-blueprint-author">作者：{blueprint.author}</div>
              </div>
            </div>
            <div className="pp-online-tags">
              {blueprint.tags.map((tag) => (
                <span className="pp-online-tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
            <p className="pp-online-summary" data-online-blueprint-description="true">
              {blueprint.description !== '' ? blueprint.description : blueprint.summary}
            </p>
            <div className="pp-online-stats">
              浏览 {blueprint.stats.views} · 点赞 {blueprint.stats.likes} · 复制{' '}
              {blueprint.stats.copies}
            </div>
            <div className="pp-online-planet-block">
              <strong>关联星空码</strong>
              {blueprint.codes.length > 0 ? (
                <div className="pp-online-codes">
                  {blueprint.codes.map((code) => (
                    <button
                      type="button"
                      className="pp-online-chip"
                      key={code}
                      data-online-blueprint-code={code}
                      onClick={() => handleOpenPlanet(code)}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              ) : (
                <span
                  className="pp-online-muted"
                  data-online-blueprint-no-code="true"
                >
                  未公开星空码
                </span>
              )}
            </div>
          </>
        ) : null}
      </section>
    )
  }

  const renderPlanetDetail = (): ReactNode => {
    const { load, code } = state.planet
    const planet: PlanetDetail | null = load.data
    const found = planet !== null && planet.found !== false
    const notFound = load.status === 'empty' || (planet !== null && planet.found === false)
    return (
      <section
        className="pp-online-panel"
        data-online-panel={state.section}
        data-online-planet-detail="true"
      >
        <div className="pp-online-detail-head">
          <button
            type="button"
            className="pp-online-btn small"
            data-online-planet-close="true"
            onClick={handleClosePlanet}
          >
            返回
          </button>
          <span className="pp-online-code" data-online-planet-code="true">
            {code}
          </span>
          {found ? (
            <button
              type="button"
              className="pp-online-btn small pp-online-copy"
              data-online-copy="true"
              onClick={() => void handleCopyCode(code)}
            >
              复制星空码
            </button>
          ) : null}
        </div>
        {state.copyFeedback !== null ? (
          <div
            className="pp-online-copy-feedback"
            data-online-copy-feedback={state.copyFeedback.ok ? 'ok' : 'fail'}
          >
            {state.copyFeedback.message}
          </div>
        ) : null}
        {renderStale(load, handleRetryPlanet)}
        {load.status === 'error' && planet === null
          ? renderError(load.error ?? NETWORK_ERROR, handleRetryPlanet)
          : null}
        {(load.status === 'loading' || load.status === 'idle') && planet === null
          ? renderLoading('正在查询星球…')
          : null}
        {notFound ? (
          <div className="pp-online-empty" data-online-planet-notfound="true">
            <div>未找到星球</div>
            <div className="pp-online-muted">星空码：{code}</div>
            <button
              type="button"
              className="pp-online-btn small"
              data-online-planet-retry="true"
              onClick={handleRetryPlanet}
            >
              重试
            </button>
            <button
              type="button"
              className="pp-online-btn small"
              data-online-planet-change="true"
              onClick={handleChangePlanetCode}
            >
              换个星空码
            </button>
          </div>
        ) : null}
        {found && planet !== null ? (
          <div className="pp-online-planet-grid">
            <div>
              <strong>是否公开：</strong>
              {(() => {
                const pub = planet.public ?? planet.pub
                return pub === true ? '公开' : pub === false ? '未公开' : '—'
              })()}
            </div>
            <div>
              <strong>更新时间：</strong>
              {formatOnlineTime(planet.updatedAt) || '—'}
            </div>
            <div>
              <strong>星系编号：</strong>
              {planet.galaxyId ??
                (typeof planet.galaxy === 'string' || typeof planet.galaxy === 'number'
                  ? String(planet.galaxy)
                  : '—')}
            </div>
            <div>
              <strong>属性：</strong>
              {typeof planet.spec === 'string' && planet.spec !== ''
                ? planet.spec
                : '—'}
            </div>
            <div className="pp-online-planet-block">
              <strong>作物价格</strong>
              {planetPriceEntries(planet.prices).length > 0 ? (
                planetPriceEntries(planet.prices).map((entry, index) => (
                  <div
                    className="pp-online-quote"
                    key={`${entry.crop}-${index}`}
                    data-online-planet-price={entry.crop}
                  >
                    <span>{entry.crop}</span>
                    <span className="pp-online-price">{priceText(entry.price)}</span>
                    <span className="pp-online-muted">
                      {formatOnlineTime(entry.updatedAt) || '—'}
                    </span>
                    <span className="pp-online-muted">
                      {typeof entry.source === 'string' && entry.source !== ''
                        ? entry.source
                        : '—'}
                    </span>
                  </div>
                ))
              ) : (
                <span className="pp-online-muted">{describeUnknown(planet.price)}</span>
              )}
            </div>
            <div className="pp-online-planet-block">
              <strong>货架</strong>
              <div>{listItems(planet.shelves ?? planet.shop).join('、') || '—'}</div>
            </div>
            <div className="pp-online-planet-block">
              <strong>种子植株</strong>
              <div>{listItems(planet.seeds).join('、') || '—'}</div>
            </div>
            <div className="pp-online-planet-block">
              <strong>寄售</strong>
              <div>
                {(Array.isArray(planet.consign)
                  ? planet.consign.map(consignEntryLabel)
                  : listItems(planet.consign)
                ).join('、') || '—'}
              </div>
              {planet.consignAt ? (
                <div className="pp-online-muted">
                  寄售更新时间：{formatOnlineTime(planet.consignAt) || '—'}
                </div>
              ) : null}
            </div>
            <div className="pp-online-planet-block">
              <strong>来源</strong>
              <div>
                {Array.isArray(planet.sources) && planet.sources.length > 0
                  ? planet.sources.join('、')
                  : '—'}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    )
  }

  const renderWishlistCheck = (catalogId: string): ReactNode => {
    const check: OnlineWishlistCheckItem | undefined = state.wishlistCheck.items[catalogId]
    const status = check?.status ?? 'pending'
    let text: ReactNode
    if (check === undefined) {
      text = state.wishlistCheck.running ? '检查中…' : '尚未检查'
    } else if (check.status === 'pending') {
      text = '检查中…'
    } else if (check.status === 'ok') {
      text = `有货（格连商店 ${check.shopsCount} 家 · 寄售 ${check.consignCount} 条）`
    } else if (check.status === 'empty') {
      text = '暂无在售或寄售'
    } else {
      text = (
        <>
          检查失败
          {check.error !== null ? `：${check.error.message}` : ''}
        </>
      )
    }
    return (
      <>
        <div
          className="pp-online-wish-check"
          data-online-wish-check={catalogId}
          data-status={status}
        >
          {text}
        </div>
        {check?.checkedAt ? (
          <div className="pp-online-muted" data-online-wish-checked={catalogId}>
            上次检查：{formatOnlineTime(check.checkedAt) || '—'}
          </div>
        ) : null}
        {(check?.shops ?? []).length > 0 ? (
          <div className="pp-online-muted" data-online-wish-shops={catalogId}>
            格连商店：
            {(check?.shops ?? []).map((shop) => (
              <span
                key={shop.code}
                data-online-wish-shop={shop.code}
                style={{ marginRight: 8 }}
              >
                {shop.code}（{formatOnlineTime(shop.updatedAt) || '—'} · {shop.source ?? '—'}）
              </span>
            ))}
          </div>
        ) : null}
        {(check?.consign ?? []).length > 0 ? (
          <div className="pp-online-muted" data-online-wish-consigns={catalogId}>
            寄售：
            {(check?.consign ?? []).map((listing) => (
              <span
                key={listing.code}
                data-online-wish-consign={listing.code}
                data-online-wish-price={
                  listing.price === null || listing.price === undefined
                    ? undefined
                    : String(listing.price)
                }
                style={{ marginRight: 8 }}
              >
                {listing.code}
                {listing.price === null || listing.price === undefined
                  ? ''
                  : ` · ${listing.price}`}
                （{formatOnlineTime(listing.updatedAt) || '—'} · {listing.source ?? '—'}）
              </span>
            ))}
          </div>
        ) : null}
      </>
    )
  }

  const renderWishlist = (): ReactNode => {
    return (
      <section className="pp-online-panel" data-online-panel="wishlist">
        <div className="pp-online-head-row">
          <h3>心愿蹲货</h3>
          <button
            type="button"
            className="pp-online-btn small"
            data-online-wish-refresh="true"
            onClick={handleRefresh}
          >
            刷新检查
          </button>
        </div>
        <div className="pp-online-note" data-online-wishlist-note="true">
          心愿单只保存在本设备，不会同步到其它设备或账号。
        </div>
        <div style={{ height: 10 }} />
        {state.wishlist.length === 0 ? (
          <div className="pp-online-empty" data-online-empty="true">
            心愿单为空，可在物品搜索结果中添加。
          </div>
        ) : (
          <ul className="pp-online-wishes">
            {state.wishlist.map((item) => (
              <li
                className="pp-online-wish"
                key={item.catalogId}
                data-online-wishlist-item={item.catalogId}
              >
                <div className="pp-online-head-row">
                  <span className="pp-online-blueprint-title">{item.title}</span>
                  <button
                    type="button"
                    className="pp-online-btn small"
                    data-online-wish-remove={item.catalogId}
                    onClick={() => handleRemoveWish(item.catalogId)}
                  >
                    移除
                  </button>
                </div>
                {renderWishlistCheck(item.catalogId)}
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  }

  // ---- overview ----

  const overview = state.overview
  const overviewData = overview.data

  const renderOverviewBody = (): ReactNode => {
    return (
      <>
        {renderStale(overview, handleRetryOverview)}
        {overview.status === 'error' && overviewData === null
          ? renderError(overview.error ?? NETWORK_ERROR, handleRetryOverview)
          : null}
        {(overview.status === 'loading' || overview.status === 'idle') && overviewData === null
          ? renderLoading('正在加载联机概况…')
          : null}
        {overviewData !== null ? (
          <>
            <div className="pp-online-facts">
              <span className="pp-online-fact">{`游戏日 ${overviewData.gameDay}`}</span>
              <span className="pp-online-fact">
                {`当期收购作物：${
                  overviewData.crops.length > 0 ? overviewData.crops.join('、') : '—'
                }`}
              </span>
              <span className="pp-online-fact">{`活跃星球数：${overviewData.activePlanets}`}</span>
              <span className="pp-online-fact">
                {`本次数据获取时间：${formatOnlineTime(overview.meta?.fetchedAt) || '—'}`}
              </span>
            </div>
            {overviewData.cropNote !== '' ? (
              <div className="pp-online-note">{overviewData.cropNote}</div>
            ) : null}
          </>
        ) : null}
      </>
    )
  }

  const currentSection = state.section

  return (
    <div className="pp-online-root" data-online-root="true">
      <OnlineStyles />

      <section className="pp-online-overview" data-online-overview="true">
        <div className="pp-online-overview-row">
          <span className="pp-online-title">联机概况</span>
          <button
            type="button"
            className="pp-online-btn small pp-online-refresh"
            data-online-refresh="true"
            onClick={handleRefresh}
          >
            刷新
          </button>
        </div>
        {renderOverviewBody()}
      </section>

      <div className="pp-online-search" data-online-search="true">
        <form onSubmit={handleTopSearch}>
          <input
            ref={searchInputRef}
            className="pp-online-input"
            aria-label="搜索星空码或物品"
            placeholder="输入 8 位星空码或物品名称"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button type="submit" className="pp-online-btn">
            搜索
          </button>
        </form>
      </div>

      <nav className="pp-online-nav" data-online-nav="true" aria-label="联机板块">
        {ONLINE_SECTIONS.map(({ id, label }) => {
          const isActive = id === currentSection
          return (
            <button
              type="button"
              className="pp-online-nav-btn"
              key={id}
              data-online-section={id}
              data-active={isActive ? 'true' : 'false'}
              aria-current={isActive ? 'true' : undefined}
              onClick={() => handleSectionChange(id)}
            >
              {label}
            </button>
          )
        })}
      </nav>

      <div className="pp-online-disclaimer" data-online-disclaimer="true">
        <span>{SOURCE_DISCLAIMER}</span>
        <span>{CODE_DISCLAIMER}</span>
      </div>

      <div className="pp-online-content" data-online-content="true">
        {state.planet.open ? (
          renderPlanetDetail()
        ) : state.blueprintDetail.open ? (
          renderBlueprintDetail()
        ) : (
          <>
            {renderSearchResults()}
            {currentSection === 'market' ? renderMarket() : null}
            {currentSection === 'shops' ? renderShops() : null}
            {currentSection === 'consign' ? renderConsign() : null}
            {currentSection === 'blueprints' ? renderBlueprints() : null}
            {currentSection === 'wishlist' ? renderWishlist() : null}
          </>
        )}
        <div data-online-content-end="true" />
      </div>
    </div>
  )
}

export default OnlineView
