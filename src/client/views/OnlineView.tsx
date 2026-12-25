/**
 * 「市集」: read-only view over the xbgdtool community data plus the device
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
  OnlineMeta,
  PlanetDetail,
  ShopStore,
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
  itemSelectSection,
} from './online-format.js'
import type {
  OnlineBlueprintsData,
  OnlineConsignData,
  OnlineLoad,
  OnlineMarketData,
  OnlineSearchSection,
  OnlineSearchState,
  OnlineSection,
  OnlineShopsData,
  OnlineViewAction,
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
  OnlineSearchSection,
  OnlineSearchState,
  OnlineSection,
  OnlineShopsData,
  OnlineViewAction,
  OnlineViewState,
  OnlineWishlistCheckItem,
  OnlineWishlistCheckState,
  OnlineWishlistSummary,
} from './online-format.js'

export function applyItemSelectTransition(
  currentSection: OnlineSection,
  item: OnlineItem,
  requestSection: (section: OnlineSection, source: 'nav') => void,
  dispatch: (action: OnlineViewAction) => void,
): void {
  if (!item.available) return
  const target = itemSelectSection(currentSection)
  if (target !== currentSection) requestSection(target, 'nav')
  dispatch({ type: 'item/select', item, fromSection: currentSection })
}

// ---------------------------------------------------------------------------
// Logging helpers (kept separate so tests can assert exact fields offline)
// ---------------------------------------------------------------------------

export function logOnlineSectionChange(
  from: OnlineSection,
  to: OnlineSection,
  source: 'nav' | 'planet_code' | 'controlled' = 'nav',
): void {
  writeClientLog('info', 'online.view.section.change', { from, to })
  writeClientLog('info', 'online.section.change', { from, to, source })
}

export function logOnlineSearch(
  parsed: { mode: 'code' | 'item' | 'empty'; formatHint: boolean },
  resultCount: number,
): void {
  writeClientLog('info', 'online.view.search', {
    mode: parsed.mode,
    formatHint: parsed.formatHint,
    resultCount,
  })
}

export function logOnlineSearchSubmit(
  section: OnlineSearchSection,
  mode: 'code' | 'item' | 'empty',
  hasValue: boolean,
  found?: boolean,
): void {
  const fields: { section: OnlineSearchSection; mode: string; hasValue: boolean; found?: boolean } = {
    section,
    mode,
    hasValue,
  }
  if (found !== undefined) fields.found = found
  writeClientLog('info', 'online.search.submit', fields)
}

export function logOnlineSearchClear(
  section: OnlineSearchSection | 'blueprints',
  source: 'ex' | 'item/select' | 'item/clear' | 'empty',
): void {
  writeClientLog('info', 'online.search.clear', { section, source })
}

export function logOnlineSearchCodeFallback(section: OnlineSearchSection): void {
  writeClientLog('info', 'online.search.code_fallback', { section, offered: true })
}

export function logOnlineLoadPending(section: OnlineSection, targets: string): void {
  writeClientLog('info', 'online.load.pending', { section, targets })
}

export function logOnlineDetailChangeCode(focusedSearch: boolean): void {
  writeClientLog('info', 'online.detail.change_code', {
    closed: true,
    section: 'market',
    focusedSearch,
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
  /** Test/SSR seam: pre-seed the shop directory without running effects. */
  initialShopList?: OnlineShopListState
  /** Controlled active section; when supplied it overrides reducer state. */
  section?: OnlineSection
  onSectionChange?: (section: OnlineSection) => void
  /** Hide only the old five-section navigation. */
  hideNav?: boolean
}

export interface OnlineShopListState {
  status: 'idle' | 'loading' | 'ready' | 'stale' | 'error'
  stores: ShopStore[]
  page: number
  hasMore: boolean
  meta: OnlineMeta | null
  error: OnlineApiError | null
  loadedAt: number | null
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function errorHeading(kind: OnlineApiError['kind']): string {
  switch (kind) {
    case 'invalid':
      return '请求参数有误'
    case 'not-mapped':
      return '暂无市集数据'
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

function mergeStores(base: ShopStore[], next: ShopStore[]): ShopStore[] {
  const merged: ShopStore[] = []
  const seen = new Set<string>()
  for (const store of [...base, ...next]) {
    if (seen.has(store.code)) continue
    seen.add(store.code)
    merged.push(store)
  }
  return merged
}

function storeRefLabel(ref: { title?: string | null; onlineItemId?: number | null }): string {
  if (typeof ref.title === 'string' && ref.title !== '') return ref.title
  if (ref.onlineItemId !== null && ref.onlineItemId !== undefined) {
    return String(ref.onlineItemId)
  }
  return '未知物品'
}

function shelfPriceText(
  price: { amount?: unknown; currency?: unknown } | null | undefined,
): string | null {
  if (!price || typeof price.amount !== 'number' || typeof price.currency !== 'string') return null
  if (price.currency.includes('友邻服饰币')) return null
  if (price.currency === '碎钱') return `￥${price.amount}`
  return `${price.amount} ${price.currency}`
}

// ---------------------------------------------------------------------------
// Styles (scoped to .pp-online-root; rendering twice is harmless)
// ---------------------------------------------------------------------------

function OnlineStyles(): ReactNode {
  const css = `
.pp-online-root{flex:1 1 auto;min-height:0;height:auto;overflow-y:auto;overflow-x:hidden;padding:4px 14px 22px;
  display:flex;flex-direction:column;gap:10px;color:${C.cream};scrollbar-width:thin;
  scrollbar-color:rgba(211,188,142,.4) transparent;}
.pp-online-root::-webkit-scrollbar{width:6px;}
.pp-online-root::-webkit-scrollbar-thumb{background:rgba(211,188,142,.35);border-radius:99px;}
.pp-online-root>*{flex:0 0 auto;}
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
.pp-online-copy-toast{position:sticky;top:6px;z-index:6;align-self:center;margin:0;padding:6px 14px;border-radius:999px;
  background:rgba(255,253,246,.96);border:1px solid rgba(181,119,49,.28);box-shadow:0 4px 14px rgba(60,40,15,.18);
  backdrop-filter:blur(4px);}
.pp-online-copy-feedback.pp-online-copy-toast{margin-bottom:0;}
.pp-online-tabs-note{font-size:11px;color:${C.inkSoft};}

/* 星布联动市场：夜空金边概况、奶油纸色卡片、圆润图标与公告板式信息层级 */
.pp-online-root{gap:14px;}
.pp-online-overview{position:relative;overflow:hidden;
  background:radial-gradient(circle at 86% -12%,rgba(245,200,75,.38),transparent 44%),
    radial-gradient(circle at 4% 120%,rgba(143,211,232,.3),transparent 42%),
    linear-gradient(145deg,#182947 0%,#20395D 48%,#3A3256 100%);
  color:${C.cream};border:1px solid rgba(255,224,150,.42);border-radius:24px;padding:16px;
  box-shadow:0 14px 34px rgba(4,10,22,.4),inset 0 1px 0 rgba(255,255,255,.14);}
.pp-online-overview::before{content:'';position:absolute;inset:0;pointer-events:none;
  background-image:radial-gradient(rgba(255,244,203,.7) 1px,transparent 1.2px),
    radial-gradient(rgba(255,244,203,.35) 1px,transparent 1.2px);
  background-size:32px 32px,54px 54px;background-position:4px 8px,18px 22px;opacity:.45;}
.pp-online-overview>*{position:relative;z-index:1;}
.pp-online-title{color:${C.cream};font-size:14px;}
.pp-online-facts{gap:8px;font-size:11.5px;}
.pp-online-fact{padding:6px 10px;border-radius:14px;background:rgba(255,253,246,.1);
  border:1px solid rgba(255,236,191,.18);color:#FFF6E0;font-weight:600;}
.pp-online-fact::before{content:'✦';margin-right:5px;color:${C.gold};font-size:10px;}
.pp-online-overview .pp-online-note{color:rgba(255,246,224,.78);}
.pp-online-panel,.pp-online-search-results{position:relative;overflow:hidden;
  background:linear-gradient(155deg,#FFFDF6 0%,#FAF1DC 55%,#F4E6C8 100%);
  border-radius:24px;border:1px solid rgba(211,188,142,.9);padding:16px;
  box-shadow:0 12px 26px rgba(6,12,24,.3),inset 0 1px 0 rgba(255,255,255,.9);}
.pp-online-panel::after,.pp-online-search-results::after{content:'';position:absolute;right:-44px;top:-52px;
  width:150px;height:150px;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle,rgba(245,200,75,.22),transparent 70%);}
.pp-online-panel>*,.pp-online-search-results>*{position:relative;z-index:1;}
.pp-online-panel h3,.pp-online-search-results h3{font-size:15px;letter-spacing:.03em;}
.pp-online-subtitle{display:block;margin-top:3px;font-size:11px;color:${C.brown};}
.pp-online-head-row{align-items:flex-start;margin-bottom:12px;}
.pp-online-head-row .pp-online-btn{margin-left:auto;}
.pp-online-note{color:${C.inkSoft};}
.pp-online-disclaimer{padding:0 4px;}
.pp-online-btn{background:linear-gradient(180deg,#FFF7DF,#F4E4BC);box-shadow:0 2px 0 rgba(181,119,49,.18);
  transition:transform .16s ease,box-shadow .16s ease;}
.pp-online-btn:hover{transform:translateY(-1px);box-shadow:0 5px 12px rgba(57,34,10,.18);}
.pp-online-btn:disabled{transform:none;box-shadow:none;}
.pp-online-nav{gap:8px;}
.pp-online-nav-btn{display:inline-flex;align-items:center;gap:5px;padding:8px 13px;font-size:12.5px;
  background:rgba(251,243,226,.07);transition:background .16s ease,color .16s ease,transform .16s ease;}
.pp-online-nav-btn::before{content:'✦';font-size:10px;opacity:.7;}
.pp-online-nav-btn[data-online-section="shops"]::before{content:'⌂';}
.pp-online-nav-btn[data-online-section="consign"]::before{content:'⇄';}
.pp-online-nav-btn[data-online-section="blueprints"]::before{content:'✎';}
.pp-online-nav-btn[data-online-section="wishlist"]::before{content:'♡';}
.pp-online-nav-btn[data-active="true"]::before{opacity:1;}
.pp-online-nav-btn:hover{background:rgba(251,243,226,.14);}
.pp-online-nav-btn[data-active="true"]{box-shadow:0 4px 12px rgba(4,10,22,.28);}
.pp-online-search{position:relative;}
div.pp-online-search{padding:5px;border-radius:99px;background:rgba(18,35,60,.55);
  border:1px solid rgba(255,236,191,.18);box-shadow:0 8px 20px rgba(4,10,22,.22);}
div.pp-online-search::before{content:'⌕';font-size:16px;color:${C.gold};margin-left:8px;line-height:1;}
form.pp-online-search{padding:0;background:transparent;border:none;box-shadow:none;}
.pp-online-input{border-radius:14px;border:1px solid rgba(181,119,49,.3);
  background:linear-gradient(180deg,#FFFEFB,#FBF3E2);font-size:12px;padding:9px 12px;color:${C.ink};}
div.pp-online-search .pp-online-input{border-radius:99px;border-color:transparent;
  background:rgba(255,253,246,.1);color:#FFF6E0;}
div.pp-online-search .pp-online-input::placeholder{color:rgba(255,246,224,.55);}
div.pp-online-search .pp-online-input:focus{background:rgba(255,253,246,.16);
  border-color:rgba(255,236,191,.35);box-shadow:none;}
.pp-online-chips{gap:7px;}
.pp-online-chip{background:linear-gradient(180deg,#FFFDF6,#F7EBD2);
  transition:transform .14s ease,box-shadow .14s ease;}
.pp-online-chip[data-active="true"]{background:linear-gradient(180deg,#FFE9A8,${C.gold});
  box-shadow:0 3px 8px rgba(181,119,49,.18);}
.pp-online-crop-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px;}
.pp-online-crop{appearance:none;position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;
  padding:14px 10px 12px;border-radius:20px;border:1px solid rgba(181,119,49,.22);
  background:linear-gradient(160deg,#FFFEFB,#F7E9CB);color:${C.ink};cursor:pointer;text-align:center;
  box-shadow:0 4px 10px rgba(84,53,18,.08);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease;}
.pp-online-crop:hover{transform:translateY(-2px);box-shadow:0 10px 18px rgba(84,53,18,.16);}
.pp-online-crop[data-active="true"]{border-color:${C.gold};background:linear-gradient(165deg,#FFF7DE,#FFE8A8);
  box-shadow:0 10px 22px rgba(181,119,49,.22),0 0 0 2px rgba(245,200,75,.24);}
.pp-online-crop[data-active="true"]::after{content:'';position:absolute;right:10px;top:10px;width:8px;height:8px;
  border-radius:50%;background:${C.coral};box-shadow:0 0 0 3px rgba(225,98,74,.15);}
.pp-online-crop-name{font-size:14px;font-weight:900;}
.pp-online-crop-price{font-size:14px;font-weight:900;color:${C.coral};font-variant-numeric:tabular-nums;}
.pp-online-crop-meta{font-size:10.5px;color:${C.inkSoft};line-height:1.45;}
.pp-online-market-summary{display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:10px 12px;
  border-radius:16px;background:linear-gradient(90deg,rgba(143,211,232,.22),rgba(245,200,75,.16));
  border:1px solid rgba(143,211,232,.3);font-size:12px;line-height:1.5;}
.pp-online-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;
  overflow:hidden;background:radial-gradient(circle at 35% 30%,#FFF9EA,#F2DBA6);
  border:1px solid rgba(181,119,49,.25);
  box-shadow:inset 0 1px 2px rgba(255,255,255,.7),0 3px 8px rgba(80,50,20,.12);font-weight:900;color:${C.brown};line-height:1;}
.pp-online-icon img{width:100%;height:100%;object-fit:cover;display:block;}
.pp-online-icon-sm{width:22px;height:22px;font-size:10px;}
.pp-online-icon-md{width:34px;height:34px;font-size:15px;}
.pp-online-icon-lg{width:58px;height:58px;font-size:25px;}
.pp-online-hot-item .pp-online-icon{width:18px;height:18px;font-size:9px;box-shadow:none;border-width:1px;}
.pp-online-quotes{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;}
.pp-online-quote{display:flex;flex-direction:column;gap:6px;padding:11px 12px;border-radius:16px;
  background:linear-gradient(160deg,#FFFEFB,#FBF2DE);border:1px solid rgba(181,119,49,.18);
  box-shadow:0 3px 8px rgba(84,53,18,.06);font-size:11.5px;line-height:1.5;}
.pp-online-quote-main{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.pp-online-quote-meta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:10.5px;color:${C.inkSoft};}
.pp-online-code{border:1px solid rgba(85,106,208,.22);background:rgba(85,106,208,.08);padding:4px 9px;
  border-radius:10px;text-decoration:none;font-weight:900;color:${C.blue};font-size:12px;letter-spacing:.06em;
  font-variant-numeric:tabular-nums;cursor:pointer;}
.pp-online-price{color:${C.coral};}
.pp-online-price small{font-size:9.5px;font-weight:700;}
.pp-online-tops{padding:10px 12px;border-radius:16px;background:rgba(143,211,232,.12);
  border:1px dashed rgba(85,106,208,.25);font-size:11.5px;}
.pp-online-stores,.pp-online-listings,.pp-online-blueprints,.pp-online-results{gap:10px;}
.pp-online-store,.pp-online-listing,.pp-online-wish,.pp-online-result{padding:12px 13px;border-radius:18px;
  background:linear-gradient(160deg,#FFFEFB,#FAF0DB);border:1px solid rgba(181,119,49,.2);
  box-shadow:0 4px 10px rgba(84,53,18,.07);}
.pp-online-store-head,.pp-online-listing-head{gap:5px 10px;margin-bottom:6px;}
.pp-online-pill{display:inline-flex;align-items:center;padding:3px 9px;border-radius:99px;
  background:rgba(143,211,232,.22);border:1px solid rgba(85,106,208,.22);font-size:10.5px;font-weight:800;color:#2C5C74;}
.pp-online-store-block{display:flex;flex-direction:column;align-items:stretch;gap:4px;margin-top:6px;}
.pp-online-store-label{display:block;font-size:10.5px;font-weight:800;color:${C.inkSoft};padding-top:0;letter-spacing:.05em;}
.pp-online-shelves,.pp-online-others{gap:6px;margin:0;}
.pp-online-shelf,.pp-online-other,.pp-online-seed{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;
  border-radius:99px;background:linear-gradient(180deg,rgba(255,247,221,.95),rgba(245,224,177,.85));
  border:1px solid rgba(181,119,49,.25);font-size:11px;font-weight:700;color:${C.ink};line-height:1.5;}
.pp-online-seed{background:linear-gradient(180deg,rgba(224,246,231,.95),rgba(188,226,194,.85));
  border-color:rgba(87,145,97,.25);}
.pp-online-store .pp-online-shelves{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:8px;
  margin:0;padding:0;list-style:none;}
.pp-online-store .pp-online-shelf,.pp-online-store .pp-online-seed{display:flex;flex-direction:column;align-items:center;
  justify-content:flex-start;gap:6px;min-width:0;padding:9px 5px 8px;border-radius:14px;text-align:center;
  font-size:10.5px;font-weight:800;line-height:1.3;white-space:normal;word-break:break-word;}
.pp-online-store .pp-online-shelf .pp-online-icon,.pp-online-store .pp-online-seed .pp-online-icon{width:56px;height:56px;
  font-size:22px;border-radius:16px;box-shadow:0 3px 8px rgba(80,50,20,.12);}
.pp-online-shelf-name{display:block;width:100%;min-height:2.6em;overflow-wrap:anywhere;color:inherit;}
.pp-online-shelf-price{display:block;width:100%;margin-top:-3px;font-size:10px;font-weight:700;
  line-height:1.25;color:${C.brown};white-space:nowrap;}
.pp-online-directory-summary{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin:2px 0 10px;
  padding:9px 12px;border-radius:14px;
  background:linear-gradient(90deg,rgba(143,211,232,.18),rgba(245,200,75,.14));font-size:11.5px;color:${C.ink};}
.pp-online-directory-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:9px;}
.pp-online-directory-search{flex:1 1 190px;min-width:140px;border-radius:14px;}
.pp-online-segment{display:inline-flex;gap:2px;padding:3px;border-radius:99px;background:rgba(27,43,74,.06);}
.pp-online-segment .pp-online-chip{border:none;padding:5px 10px;box-shadow:none;background:transparent;}
.pp-online-segment .pp-online-chip[data-active="true"]{background:linear-gradient(180deg,#FFDD7A,${C.gold});}
.pp-online-hot-section{margin-bottom:14px;}
.pp-online-section-label{display:flex;align-items:center;gap:7px;margin-bottom:7px;font-size:11.5px;
  font-weight:900;color:${C.inkSoft};letter-spacing:.04em;}
.pp-online-section-label::before{content:'';width:6px;height:6px;border-radius:50%;background:${C.gold};
  box-shadow:0 0 0 3px rgba(245,200,75,.16);}
.pp-online-hot-items{display:flex;gap:7px;overflow-x:auto;padding:2px 1px 5px;scrollbar-width:thin;}
.pp-online-hot-item{appearance:none;display:inline-flex;align-items:center;gap:6px;flex:none;padding:5px 10px 5px 6px;
  border-radius:99px;border:1px solid rgba(181,119,49,.25);background:linear-gradient(160deg,#FFFEFB,#F9EED4);
  font-size:11px;font-weight:700;color:${C.ink};cursor:pointer;box-shadow:0 2px 6px rgba(84,53,18,.06);
  transition:transform .16s ease,box-shadow .16s ease;}
.pp-online-hot-item:hover{transform:translateY(-1px);box-shadow:0 5px 12px rgba(84,53,18,.14);}
.pp-online-hot-item:disabled{opacity:.55;cursor:default;transform:none;box-shadow:none;}
.pp-online-hot-item small{font-size:10px;color:${C.inkSoft};font-weight:700;}
.pp-online-consign-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:9px;}
.pp-online-consign-card{appearance:none;position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:3px;
  padding:11px;border-radius:18px;border:1px solid rgba(181,119,49,.2);
  background:linear-gradient(160deg,#FFFEFB,#F8EBCE);color:${C.ink};text-align:left;cursor:pointer;
  box-shadow:0 3px 8px rgba(84,53,18,.06);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease;}
.pp-online-consign-card:hover{transform:translateY(-2px);box-shadow:0 9px 18px rgba(84,53,18,.14);
  border-color:rgba(245,200,75,.8);}
.pp-online-consign-card:disabled{opacity:.6;cursor:default;transform:none;}
.pp-online-consign-name{font-size:12.5px;font-weight:900;line-height:1.35;}
.pp-online-consign-sub{font-size:10px;color:${C.inkSoft};}
.pp-online-consign-price{font-size:12px;font-weight:900;color:${C.coral};}
.pp-online-consign-count{font-size:10px;color:${C.inkSoft};font-weight:700;}
.pp-online-consign-unmapped{font-size:10px;color:${C.inkSoft};}
.pp-online-more-row{display:flex;justify-content:center;margin-top:12px;}
.pp-online-more{padding:8px 22px;}
.pp-online-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 9px;}
.pp-online-item-title{font-size:14px;font-weight:900;color:${C.ink};}
.pp-online-empty{display:flex;flex-direction:column;align-items:center;gap:4px;padding:22px 12px;
  border-radius:18px;border:1px dashed rgba(181,119,49,.35);background:rgba(255,253,246,.6);
  font-size:12px;color:${C.inkSoft};text-align:center;}
.pp-online-empty::before{content:'✧';font-size:18px;color:${C.goldDeep};}
.pp-online-loading{justify-content:center;padding:20px 8px;}
.pp-online-loading::before{content:'';width:14px;height:14px;flex:none;border-radius:50%;
  border:2px solid rgba(181,119,49,.25);border-top-color:${C.gold};animation:pp-online-spin .9s linear infinite;}
@keyframes pp-online-spin{to{transform:rotate(360deg);}}
.pp-online-stale{border-radius:14px;}
.pp-online-search-results{padding:16px;}
.pp-online-result{border-style:solid;}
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
  const effectiveSection: OnlineSection = props.section ?? state.section
  const { onSectionChange, hideNav } = props
  const apiRef = useRef<OnlineApiClient | null>(null)
  const wishlistRef = useRef<OnlineWishlist | null>(null)
  const wishlistCheckKey = useRef<string | null>(null)
  const marketSearchInputRef = useRef<HTMLInputElement | null>(null)
  const shopsSearchInputRef = useRef<HTMLInputElement | null>(null)
  const blueprintSearchInputRef = useRef<HTMLInputElement | null>(null)
  const shouldFocusMarketSearch = useRef(false)
  const lastRequestedSection = useRef<OnlineSection | null>(null)
  const lastControlledSection = useRef<OnlineSection | undefined>(props.section)
  const detailChangeCodeLogPending = useRef(false)

  const [marketInput, setMarketInput] = useState(state.marketSearch.query)
  const [shopsInput, setShopsInput] = useState(state.shopsSearch.query)
  const [blueprintInput, setBlueprintInput] = useState(state.blueprints.query)
  const [shopList, setShopList] = useState<OnlineShopListState>(
    () =>
      props.initialShopList ?? {
        status: 'idle',
        stores: [],
        page: 1,
        hasMore: false,
        meta: null,
        error: null,
        loadedAt: null,
      },
  )
  const [iconFailed, setIconFailed] = useState<Record<string, boolean>>({})
  const [consignQuery, setConsignQuery] = useState('')
  const [consignCategory, setConsignCategory] = useState('all')
  const [consignSort, setConsignSort] = useState<'hot' | 'price'>('hot')
  const shopListToken = useRef(0)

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

  const markIconFailed = (url: string): void => {
    setIconFailed((previous) => (previous[url] === true ? previous : { ...previous, [url]: true }))
  }

  const renderIcon = (
    label: string | null | undefined,
    icon: string | null | undefined,
    size: 'sm' | 'md' | 'lg' = 'md',
  ): ReactNode => {
    if (typeof icon === 'string' && icon !== '' && iconFailed[icon] !== true) {
      return (
        <span className={`pp-online-icon pp-online-icon-${size}`}>
          <img src={icon} alt="" loading="lazy" onError={() => markIconFailed(icon)} />
        </span>
      )
    }
    const fallback = String(label ?? '').trim().slice(0, 1) || '?'
    return (
      <span
        className={`pp-online-icon pp-online-icon-${size} pp-online-icon-fallback`}
        aria-hidden="true"
      >
        {fallback}
      </span>
    )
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

  const loadShopList = async (
    page: number,
    refresh: boolean,
    append: boolean,
  ): Promise<void> => {
    const token = ++shopListToken.current
    setShopList((previous) => ({ ...previous, status: 'loading', error: null }))
    let res: Awaited<ReturnType<OnlineApiClient['shops']>>
    try {
      res = await getApi().shops(undefined, {
        page,
        ...(refresh ? { refresh: true } : {}),
      })
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (token !== shopListToken.current) return
    if (res.ok) {
      setShopList((previous) => ({
        status: 'ready',
        stores: append ? mergeStores(previous.stores, res.stores) : mergeStores([], res.stores),
        page: res.page ?? page,
        hasMore: res.hasMore === true,
        meta: res.meta,
        error: null,
        loadedAt: clock(),
      }))
      return
    }
    const cached = res.cached
    setShopList((previous) => {
      const usePrevious = previous.stores.length > 0
      const stores = usePrevious ? previous.stores : (cached?.stores ?? [])
      const meta = usePrevious ? previous.meta : (cached?.meta ?? null)
      const basePage = usePrevious ? previous.page : (cached?.page ?? page)
      const hasMore = usePrevious ? previous.hasMore : cached?.hasMore === true
      if (stores.length > 0 || meta !== null) {
        return {
          status: 'stale',
          stores,
          page: basePage,
          hasMore,
          meta,
          error: res.error,
          loadedAt: usePrevious ? previous.loadedAt : null,
        }
      }
      return {
        status: 'error',
        stores: [],
        page,
        hasMore: false,
        meta: null,
        error: res.error,
        loadedAt: null,
      }
    })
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
      if (logSearch) {
        logOnlineSearch({ mode: 'code', formatHint: false }, found ? 1 : 0)
        logOnlineSearchSubmit('market', 'code', true, found)
        if (!found) logOnlineSearchCodeFallback('market')
      }
    } else {
      const cached = res.cached
      dispatch({
        type: 'planet/failure',
        code,
        error: res.error,
        cached: cached === undefined ? undefined : { data: cached.planet, meta: cached.meta },
      })
      if (logSearch) {
        logOnlineSearch({ mode: 'code', formatHint: false }, 0)
        logOnlineSearchSubmit('market', 'code', true, false)
      }
    }
  }

  const runItemSearch = async (section: OnlineSearchSection, query: string): Promise<void> => {
    let res: Awaited<ReturnType<OnlineApiClient['items']>>
    try {
      res = await getApi().items({ query })
    } catch {
      res = { ok: false, error: NETWORK_ERROR }
    }
    if (res.ok) {
      dispatch({ type: 'search/success', section, query, results: res.items })
      logOnlineSearch({ mode: 'item', formatHint: false }, res.items.length)
    } else {
      dispatch({ type: 'search/failure', section, query, error: res.error })
      logOnlineSearch({ mode: 'item', formatHint: false }, 0)
    }
  }

  const submitSearch = (
    section: OnlineSearchSection,
    raw: string,
    options: { forceItem?: boolean } = {},
  ): void => {
    const clearLocalInput = (): void => {
      if (section === 'market') setMarketInput('')
      else setShopsInput('')
    }
    const trimmed = String(raw ?? '').trim()
    const parsed = options.forceItem
      ? {
          mode: trimmed === '' ? ('empty' as const) : ('item' as const),
          query: trimmed,
          formatHint: false,
        }
      : parseOnlineSearch(raw)
    dispatch({
      type: 'search/submit',
      raw,
      section,
      forceItem: options.forceItem === undefined ? undefined : options.forceItem,
    })
    if (parsed.mode === 'empty') {
      clearLocalInput()
      logOnlineSearchSubmit(section, 'empty', false)
      logOnlineSearchClear(section, 'empty')
      logOnlineSearch({ mode: 'empty', formatHint: false }, 0)
      return
    }
    if (parsed.mode === 'code') {
      const code = parsed.code ?? ''
      if (code === '') return
      void loadPlanet(code, false, true)
      return
    }
    const query = parsed.query ?? ''
    if (query === '') {
      clearLocalInput()
      logOnlineSearchSubmit(section, 'empty', false)
      logOnlineSearchClear(section, 'empty')
      logOnlineSearch({ mode: 'item', formatHint: false }, 0)
      return
    }
    logOnlineSearchSubmit(section, 'item', true)
    void runItemSearch(section, query)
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
    if (props.section === undefined) {
      lastControlledSection.current = undefined
      lastRequestedSection.current = null
      return
    }
    const previous = lastControlledSection.current
    lastControlledSection.current = props.section
    if (previous !== props.section) {
      const requested = lastRequestedSection.current
      lastRequestedSection.current = null
      if (previous !== undefined && requested !== props.section) {
        logOnlineSectionChange(previous, props.section, 'controlled')
      }
    }
    if (state.section !== props.section) {
      dispatch({ type: 'section/change', section: props.section })
    }
  }, [props.section, state.section])

  useEffect(() => {
    if (detailChangeCodeLogPending.current && effectiveSection !== 'market') {
      detailChangeCodeLogPending.current = false
      shouldFocusMarketSearch.current = false
      logOnlineDetailChangeCode(false)
      return
    }
    if (effectiveSection !== 'market') return
    if (!shouldFocusMarketSearch.current) return
    const input = marketSearchInputRef.current
    if (input === null) {
      if (detailChangeCodeLogPending.current) {
        detailChangeCodeLogPending.current = false
        shouldFocusMarketSearch.current = false
        logOnlineDetailChangeCode(false)
      }
      return
    }
    shouldFocusMarketSearch.current = false
    input.focus()
    if (detailChangeCodeLogPending.current) {
      detailChangeCodeLogPending.current = false
      logOnlineDetailChangeCode(input.ownerDocument?.activeElement === input)
    }
  }, [effectiveSection, state.planet.open, state.section])

  useEffect(() => {
    if (!active) return
    const scopedState =
      state.section === effectiveSection ? state : { ...state, section: effectiveSection }
    const pending = onlinePendingLoads(active, scopedState)
    const targetNames: string[] = []
    if (pending.overview) targetNames.push('overview')
    if (pending.market !== null) targetNames.push('market')
    if (pending.shops !== null) targetNames.push('shops')
    if (pending.consign !== null) targetNames.push('consign')
    if (pending.blueprints !== null) targetNames.push('blueprints')
    if (pending.blueprint !== null) targetNames.push('blueprint')
    if (pending.planet !== null) targetNames.push('planet')
    if (targetNames.length > 0) logOnlineLoadPending(effectiveSection, targetNames.join(','))
    if (pending.overview) void loadOverview(false)
    if (pending.market !== null) void loadMarket(pending.market, false)
    if (pending.shops !== null) void loadShops(pending.shops, false)
    if (pending.consign !== null) void loadConsign(pending.consign, false)
    if (pending.blueprints !== null) {
      void loadBlueprints(pending.blueprints.query, pending.blueprints.page, false)
    }
    if (pending.blueprint !== null) void loadBlueprintDetail(pending.blueprint, false)
    if (pending.planet !== null) void loadPlanet(pending.planet, false)
  }, [active, state, effectiveSection])

  useEffect(() => {
    if (!active) return
    if (effectiveSection !== 'shops' || state.selectedItem !== null) return
    if (shopList.status === 'loading' || shopList.status === 'error') return
    if (shopList.status !== 'idle') {
      if (shopList.loadedAt === null) return
      if (clock() - shopList.loadedAt < 45000) return
    }
    void loadShopList(1, false, false)
  }, [active, effectiveSection, state.selectedItem])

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
    if (effectiveSection !== 'wishlist') {
      wishlistCheckKey.current = null
      return
    }
    if (wishlistCheckKey.current === 'wishlist') return
    wishlistCheckKey.current = 'wishlist'
    void runWishlistCheck(false)
  }, [active, effectiveSection])

  // ---- handlers ----

  const requestSection = (
    section: OnlineSection,
    source: 'nav' | 'planet_code' = 'nav',
    forceNotify = false,
  ): void => {
    const changed = section !== effectiveSection
    if (!changed && !forceNotify) return
    if (changed) logOnlineSectionChange(effectiveSection, section, source)
    dispatch({ type: 'section/change', section })
    lastRequestedSection.current = section
    onSectionChange?.(section)
  }

  const handleSectionChange = (section: OnlineSection): void => {
    requestSection(section, 'nav')
  }

  const handleCropChange = (crop: string): void => {
    dispatch({ type: 'market/crop', crop })
  }

  const handleRefresh = (): void => {
    const scopedState =
      state.section === effectiveSection ? state : { ...state, section: effectiveSection }
    for (const target of onlineRefreshTargets(scopedState)) {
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
    if (effectiveSection === 'shops' && state.selectedItem === null) {
      void loadShopList(1, true, false)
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

  const handleShopListMore = (): void => {
    if (shopList.status === 'loading' || !shopList.hasMore) return
    void loadShopList(shopList.page + 1, false, true)
  }

  const handleRetryShopList = (): void => {
    void loadShopList(1, true, false)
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

  const isSearchActive = (search: OnlineSearchState): boolean =>
    search.mode !== null ||
    search.query !== '' ||
    search.status !== 'idle' ||
    search.results.length > 0 ||
    search.error !== null

  const clearSectionSearch = (
    section: OnlineSearchSection | 'blueprints',
    source: 'ex' | 'item/select' | 'item/clear' | 'empty',
  ): void => {
    if (section === 'market') {
      setMarketInput('')
      dispatch({ type: 'search/clear', section: 'market' })
    } else if (section === 'shops') {
      setShopsInput('')
      dispatch({ type: 'search/clear', section: 'shops' })
    } else {
      setBlueprintInput('')
      dispatch({ type: 'blueprints/clear' })
    }
    logOnlineSearchClear(section, source)
  }

  const handleChangePlanetCode = (): void => {
    dispatch({ type: 'planet/close' })
    dispatch({ type: 'blueprint/close' })
    requestSection('market', 'planet_code', true)
    shouldFocusMarketSearch.current = true
    const input = effectiveSection === 'market' ? marketSearchInputRef.current : null
    if (input !== null) {
      shouldFocusMarketSearch.current = false
      input.focus()
      logOnlineDetailChangeCode(input.ownerDocument?.activeElement === input)
      return
    }
    detailChangeCodeLogPending.current = true
  }

  const handleSelectItem = (item: OnlineItem): void => {
    logOnlineItemOpen(item.available, item.isCrop)
    if (!item.available) return
    if (effectiveSection === 'market' || effectiveSection === 'shops') {
      const search = effectiveSection === 'market' ? state.marketSearch : state.shopsSearch
      if (isSearchActive(search)) {
        logOnlineSearchClear(effectiveSection, 'item/select')
        if (effectiveSection === 'market') setMarketInput('')
        else setShopsInput('')
      }
    }
    applyItemSelectTransition(effectiveSection, item, requestSection, dispatch)
  }

  const handleClearItem = (): void => {
    if (effectiveSection === 'market' || effectiveSection === 'shops') {
      const search = effectiveSection === 'market' ? state.marketSearch : state.shopsSearch
      if (isSearchActive(search)) {
        logOnlineSearchClear(effectiveSection, 'item/clear')
        if (effectiveSection === 'market') setMarketInput('')
        else setShopsInput('')
      }
    }
    dispatch({ type: 'item/clear' })
  }

  const handleFilterCrop = (item: OnlineItem): void => {
    clearSectionSearch('market', 'item/select')
    dispatch({ type: 'market/crop', crop: item.title })
  }

  const handleViewInShops = (item: OnlineItem): void => {
    clearSectionSearch('market', 'item/select')
    requestSection('shops', 'nav')
    setShopsInput(item.title)
    submitSearch('shops', item.title, { forceItem: true })
  }

  const handleFallbackToItems = (code: string): void => {
    setMarketInput(code)
    submitSearch('market', code, { forceItem: true })
  }

  const handleSelectRef = (entry: {
    catalogId: string | null
    title: string | null
    category: string | null
    subcategory?: string | null
    onlineItemId: number | null
  }): void => {
    const available = entry.catalogId !== null
    const catalogId = entry.catalogId
    const title =
      entry.title !== null && entry.title !== ''
        ? entry.title
        : catalogId !== null
          ? catalogId
          : entry.onlineItemId !== null
            ? String(entry.onlineItemId)
            : '未知物品'
    handleSelectItem({
      catalogId: catalogId ?? '',
      title,
      category: entry.category ?? '',
      subcategory: entry.subcategory ?? '',
      isCrop: (state.overview.data?.crops ?? []).includes(title),
      onlineItemId: entry.onlineItemId,
      available,
    })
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
    const query = blueprintInput.trim()
    if (query === '') {
      setBlueprintInput('')
      if (state.blueprintDetail.open || state.blueprints.query !== '') {
        logOnlineSearchClear('blueprints', 'empty')
      }
      dispatch({ type: 'blueprint/close' })
    }
    void loadBlueprints(query, 1, false)
  }

  const handleBlueprintsPage = (page: number): void => {
    if (page < 1) return
    if (state.blueprints.load.data !== null && page > state.blueprints.load.data.totalPages) return
    void loadBlueprints(state.blueprints.query, page, false)
  }

  const handleMarketInputChange = (value: string): void => {
    setMarketInput(value)
    if (value === '' && isSearchActive(state.marketSearch)) {
      clearSectionSearch('market', 'empty')
    }
  }

  const handleShopsInputChange = (value: string): void => {
    setShopsInput(value)
    if (value === '' && isSearchActive(state.shopsSearch)) {
      clearSectionSearch('shops', 'empty')
    }
  }

  const handleBlueprintInputChange = (value: string): void => {
    setBlueprintInput(value)
    if (value === '' && (state.blueprintDetail.open || state.blueprints.query !== '')) {
      clearSectionSearch('blueprints', 'empty')
    }
  }

  const handleMarketSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submitSearch('market', marketInput)
  }

  const handleShopsSearch = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    submitSearch('shops', shopsInput, { forceItem: true })
  }

  const handleClearMarketSearch = (): void => {
    clearSectionSearch('market', 'ex')
  }

  const handleClearShopsSearch = (): void => {
    clearSectionSearch('shops', 'ex')
  }

  const handleClearBlueprintsSearch = (): void => {
    clearSectionSearch('blueprints', 'ex')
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
      } else if (typeof document !== 'undefined') {
        // 非安全上下文没有 navigator.clipboard，退回 execCommand 以尽量完成复制。
        const input = document.createElement('textarea')
        input.value = code
        input.setAttribute('readonly', '')
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        input.select()
        ok = document.execCommand('copy')
        document.body.removeChild(input)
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
    const detailMap = new Map((overviewData?.cropDetails ?? []).map((detail) => [detail.name, detail]))
    const activeDetail = state.marketCrop === '' ? undefined : detailMap.get(state.marketCrop)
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
      <section className="pp-online-panel pp-online-market" data-online-panel="market">
        <div className="pp-online-overview" data-online-overview="true">
          <div className="pp-online-overview-row">
            <span className="pp-online-title">市集概况</span>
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
        </div>
        <form
          className="pp-online-search"
          data-online-market-search="true"
          onSubmit={handleMarketSearch}
        >
          <input
            ref={marketSearchInputRef}
            className="pp-online-input"
            aria-label="搜索星空码或物品"
            placeholder="输入 8 位星空码或物品名称"
            value={marketInput}
            onChange={(event) => handleMarketInputChange(event.target.value)}
          />
          <button type="submit" className="pp-online-btn">
            搜索
          </button>
          {marketInput !== '' || isSearchActive(state.marketSearch) || state.planet.open ? (
            <button
              type="button"
              className="pp-online-btn small"
              data-online-search-clear="market"
              aria-label="清空菜市搜索"
              onClick={handleClearMarketSearch}
            >
              ×
            </button>
          ) : null}
        </form>
        {state.planet.open ? (
          renderPlanetDetail()
        ) : (
          <>
            {renderSearchResults('market')}
            <div className="pp-online-head-row">
              <div>
                <h3>星海菜市</h3>
                <span className="pp-online-subtitle">今日星球收购报价 · 06:00 换日</span>
              </div>
            </div>
            <div className="pp-online-crop-grid">
          {list.map((crop) => {
            const detail = detailMap.get(crop)
            const active = crop === state.marketCrop
            return (
              <button
                type="button"
                className="pp-online-crop"
                key={crop}
                data-online-crop={crop}
                data-active={active ? 'true' : 'false'}
                onClick={() => handleCropChange(crop)}
              >
                {renderIcon(crop, detail?.icon, 'lg')}
                <span className="pp-online-crop-name">{crop}</span>
                <span className="pp-online-crop-price">
                  {detail ? `${priceText(detail.price)} 碎钱` : '参考价 —'}
                </span>
                <span className="pp-online-crop-meta">
                  {detail
                    ? `${detail.planetCount ?? '—'} 个星球 · ${detail.quoteCount ?? '—'} 条报价`
                    : '等待报价'}
                </span>
              </button>
            )
          })}
        </div>
        {activeDetail !== undefined ? (
          <div className="pp-online-market-summary" data-online-market-summary="true">
            {renderIcon(activeDetail.name, activeDetail.icon, 'md')}
            <span>
              <strong>{activeDetail.name}</strong> 今日参考价{' '}
              <b className="pp-online-crop-price">{priceText(activeDetail.price)}</b> 碎钱，
              {activeDetail.planetCount ?? '—'} 个星球在收购
            </span>
          </div>
        ) : null}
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
                        <div className="pp-online-quote-main">
                          <button
                            type="button"
                            className="pp-online-code"
                            data-online-quote-code={quote.code}
                            title="点击复制星空码"
                            onClick={() => void handleCopyCode(quote.code)}
                          >
                            {quote.code}
                          </button>
                          <span className="pp-online-price" data-online-price="true">
                            {priceText(quote.price)}
                            {quote.price !== null && quote.price !== undefined && quote.price !== '' ? (
                              <small> 碎钱</small>
                            ) : null}
                          </span>
                        </div>
                        <div className="pp-online-quote-meta">
                          <span>{formatOnlineTime(quote.updatedAt) || '—'}</span>
                          <span>{quote.source ?? '—'}</span>
                        </div>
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
                        title="点击复制星空码"
                        onClick={() => void handleCopyCode(code)}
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
          </>
        )}
      </section>
    )
  }

  const renderShops = (): ReactNode => {
    const item = state.selectedItem
    const load = state.shops
    const data = load.data
    const overviewData = state.overview.data
    const hotItems = overviewData?.hotItems ?? []

    const renderStoreCards = (stores: ShopStore[]): ReactNode => (
      <ul className="pp-online-stores">
        {stores.map((store, index) => {
          const shelves = store.shelves ?? []
          const seeds = store.seeds ?? []
          return (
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
                  title="点击复制星空码"
                  onClick={() => void handleCopyCode(store.code)}
                >
                  {store.code}
                </button>
                <span className="pp-online-pill">星系 {store.galaxy ?? '—'}</span>
                <span className="pp-online-muted">
                  {formatOnlineTime(store.updatedAt) || '—'}
                </span>
                <span className="pp-online-muted">{store.source ?? '—'}</span>
              </div>
              {shelves.length > 0 ? (
                <div className="pp-online-store-block">
                  <span className="pp-online-store-label">货架</span>
                  <ul className="pp-online-shelves">
                    {shelves.map((shelf, shelfIndex) => {
                      const label = storeRefLabel(shelf)
                      const purchasePrice = shelfPriceText(shelf.purchasePrice)
                      return (
                        <li className="pp-online-shelf" key={shelfIndex}>
                          {renderIcon(label, shelf.icon, 'lg')}
                          <span className="pp-online-shelf-name">{label}</span>
                          {purchasePrice ? (
                            <span
                              className="pp-online-shelf-price"
                              data-online-shelf-price="purchase"
                            >
                              {purchasePrice}
                            </span>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
              {seeds.length > 0 ? (
                <div className="pp-online-store-block">
                  <span className="pp-online-store-label">种子</span>
                  <ul className="pp-online-shelves">
                    {seeds.map((seed, seedIndex) => {
                      const label = storeRefLabel(seed)
                      return (
                        <li className="pp-online-seed" key={seedIndex}>
                          {renderIcon(label, seed.icon, 'lg')}
                          <span className="pp-online-shelf-name">{label}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    )

    const renderHotItems = (): ReactNode => {
      if (hotItems.length === 0) return null
      return (
        <div className="pp-online-hot-section" data-online-hot-items="true">
          <div className="pp-online-section-label">热门物品</div>
          <div className="pp-online-hot-items">
            {hotItems.map((hot, index) => {
              const label = storeRefLabel(hot)
              const available = hot.catalogId !== null
              return (
                <button
                  type="button"
                  className="pp-online-hot-item"
                  key={`${hot.catalogId ?? hot.onlineItemId ?? index}-${index}`}
                  data-online-hot-item={hot.catalogId ?? String(hot.onlineItemId ?? '')}
                  disabled={!available}
                  onClick={() => handleSelectRef(hot)}
                >
                  {renderIcon(label, hot.icon, 'sm')}
                  <span>{label}</span>
                  <small>{hot.count} 家</small>
                </button>
              )
            })}
          </div>
        </div>
      )
    }

    const renderShopDirectory = (): ReactNode => {
      const stores = shopList.stores
      return (
        <>
          {shopList.status === 'stale' && shopList.error !== null ? (
            <div className="pp-online-stale" data-online-stale="true" role="status">
              <span>
                格连商店列表可能已过期
                {formatOnlineTime(shopList.meta?.fetchedAt)
                  ? `（最后成功时间：${formatOnlineTime(shopList.meta?.fetchedAt)}）`
                  : ''}
              </span>
              <button type="button" className="pp-online-btn small" onClick={handleRetryShopList}>
                重试
              </button>
            </div>
          ) : null}
          {shopList.status === 'error' && shopList.error !== null
            ? renderError(shopList.error, handleRetryShopList)
            : null}
          {shopList.status === 'idle' ||
          (shopList.status === 'loading' && stores.length === 0)
            ? renderLoading('正在加载格连商店列表…')
            : null}
          {stores.length > 0 ? (
            <>
              <div className="pp-online-directory-summary" data-online-shop-list-summary="true">
                <span>
                  已展示 <strong>{stores.length}</strong> 家星球商店
                </span>
                <span className="pp-online-muted">
                  第 {shopList.page} 页{shopList.hasMore ? ' · 还有更多' : ' · 已到末尾'}
                </span>
              </div>
              {renderStoreCards(stores)}
              {shopList.hasMore ? (
                <div className="pp-online-more-row">
                  <button
                    type="button"
                    className="pp-online-btn pp-online-more"
                    data-online-shop-more="true"
                    disabled={shopList.status === 'loading'}
                    onClick={handleShopListMore}
                  >
                    {shopList.status === 'loading' ? '加载中…' : '加载更多商店'}
                  </button>
                </div>
              ) : null}
            </>
          ) : shopList.status === 'ready' ? (
            <div className="pp-online-empty" data-online-empty="true">
              暂无格连商店记录
            </div>
          ) : null}
        </>
      )
    }

    return (
      <section className="pp-online-panel pp-online-shops" data-online-panel="shops">
        <div className="pp-online-head-row">
          <div>
            <h3>格连商店</h3>
            <span className="pp-online-subtitle">浏览星球的公开货架与种子</span>
          </div>
        </div>
        {item !== null && item.available ? (
          <div className="pp-online-row" data-online-item-head={item.catalogId}>
            <span className="pp-online-item-title">{item.title}</span>
            {renderWishlistToggle(item)}
            <button
              type="button"
              className="pp-online-btn small"
              data-online-shops-all="true"
              onClick={handleClearItem}
            >
              全部商店
            </button>
          </div>
        ) : null}
        <form
          className="pp-online-search"
          data-online-shops-search="true"
          onSubmit={handleShopsSearch}
        >
          <input
            ref={shopsSearchInputRef}
            className="pp-online-input"
            aria-label="搜索物品名称或编号"
            placeholder="搜索物品名称或编号"
            value={shopsInput}
            onChange={(event) => handleShopsInputChange(event.target.value)}
          />
          <button type="submit" className="pp-online-btn">
            搜索物品
          </button>
          {shopsInput !== '' || isSearchActive(state.shopsSearch) ? (
            <button
              type="button"
              className="pp-online-btn small"
              data-online-search-clear="shops"
              aria-label="清空格连商店搜索"
              onClick={handleClearShopsSearch}
            >
              ×
            </button>
          ) : null}
        </form>
        {renderSearchResults('shops')}
        <div style={{ height: 10 }} />
        {item === null ? (
          isSearchActive(state.shopsSearch) ? null : (
            <div className="pp-online-shop-directory" data-online-shop-directory="true">
              {renderHotItems()}
              {renderShopDirectory()}
            </div>
          )
        ) : !item.available ? (
          <div className="pp-online-empty" data-online-unmapped="true">
            暂无市集数据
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
                renderStoreCards(data.stores)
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

    const renderConsignDirectory = (): ReactNode => {
      const overviewLoad = state.overview
      const overviewData = overviewLoad.data
      const allItems = overviewData?.consignItems ?? []
      if (overviewLoad.status === 'idle' || (overviewLoad.status === 'loading' && overviewData === null)) {
        return renderLoading('正在加载寄售目录…')
      }
      if (overviewLoad.status === 'error' && overviewData === null) {
        return renderError(overviewLoad.error ?? NETWORK_ERROR, handleRetryOverview)
      }

      const query = consignQuery.trim().toLowerCase()
      const categories = Array.from(
        new Set(
          allItems
            .map((entry) => entry.subcategory || entry.category || '')
            .filter((value) => value !== ''),
        ),
      )
      const filtered = allItems.filter((entry) => {
        if (
          consignCategory !== 'all' &&
          (entry.subcategory || entry.category || '') !== consignCategory
        ) {
          return false
        }
        if (query === '') return true
        const haystack = [
          entry.title ?? '',
          entry.category ?? '',
          entry.subcategory ?? '',
          entry.onlineItemId ?? '',
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(query)
      })
      const sorted = filtered.slice().sort((left, right) => {
        if (consignSort === 'price') {
          const leftPrice = left.minPrice > 0 ? left.minPrice : Number.POSITIVE_INFINITY
          const rightPrice = right.minPrice > 0 ? right.minPrice : Number.POSITIVE_INFINITY
          if (leftPrice !== rightPrice) return leftPrice - rightPrice
        }
        return (
          right.count - left.count ||
          (left.minPrice > 0 ? left.minPrice : Number.POSITIVE_INFINITY) -
            (right.minPrice > 0 ? right.minPrice : Number.POSITIVE_INFINITY)
        )
      })
      const totalRecords = allItems.reduce((sum, entry) => sum + entry.count, 0)
      const knownPrices = allItems
        .map((entry) => entry.minPrice)
        .filter((price) => price > 0)
      const minPrice =
        knownPrices.length === 0 ? null : Math.min(...knownPrices)

      return (
        <>
          <div className="pp-online-directory-summary" data-online-consign-summary="true">
            <span>
              <strong>{allItems.length}</strong> 种物品在寄售
            </span>
            <span>
              累计 <strong>{totalRecords}</strong> 家在售
            </span>
            <span>
              最低 <strong>{minPrice === null ? '—' : minPrice}</strong> 碎钱起
            </span>
          </div>
          <div className="pp-online-directory-tools">
            <input
              className="pp-online-input pp-online-directory-search"
              aria-label="筛选寄售物品"
              placeholder="筛选物品名称或分类"
              value={consignQuery}
              onChange={(event) => setConsignQuery(event.target.value)}
            />
            <div className="pp-online-segment" role="group" aria-label="寄售排序">
              <button
                type="button"
                className="pp-online-chip"
                data-online-consign-sort="hot"
                data-active={consignSort === 'hot' ? 'true' : 'false'}
                onClick={() => setConsignSort('hot')}
              >
                按热度
              </button>
              <button
                type="button"
                className="pp-online-chip"
                data-online-consign-sort="price"
                data-active={consignSort === 'price' ? 'true' : 'false'}
                onClick={() => setConsignSort('price')}
              >
                按低价
              </button>
            </div>
          </div>
          {categories.length > 0 ? (
            <div className="pp-online-chips">
              <button
                type="button"
                className="pp-online-chip"
                data-online-consign-category="all"
                data-active={consignCategory === 'all' ? 'true' : 'false'}
                onClick={() => setConsignCategory('all')}
              >
                全部
              </button>
              {categories.map((category) => (
                <button
                  type="button"
                  className="pp-online-chip"
                  key={category}
                  data-online-consign-category={category}
                  data-active={consignCategory === category ? 'true' : 'false'}
                  onClick={() => setConsignCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>
          ) : null}
          {allItems.length === 0 ? (
            <div className="pp-online-empty" data-online-empty="true">
              暂无寄售物品
            </div>
          ) : sorted.length === 0 ? (
            <div className="pp-online-empty" data-online-empty="true">
              没有匹配的寄售物品
            </div>
          ) : (
            <div className="pp-online-consign-grid">
              {sorted.map((entry, index) => {
                const label = storeRefLabel(entry)
                const available = entry.catalogId !== null
                return (
                  <button
                    type="button"
                    className="pp-online-consign-card"
                    key={`${entry.catalogId ?? entry.onlineItemId ?? index}-${index}`}
                    data-online-consign-item={
                      entry.catalogId ?? String(entry.onlineItemId ?? '')
                    }
                    disabled={!available}
                    onClick={() => handleSelectRef(entry)}
                  >
                    {renderIcon(label, entry.icon, 'lg')}
                    <span className="pp-online-consign-name">{label}</span>
                    <span className="pp-online-consign-sub">
                      {entry.subcategory || entry.category || '物品'}
                    </span>
                    <span className="pp-online-consign-price">
                      {entry.minPrice > 0 ? `${entry.minPrice} 碎钱起` : '价格未知'}
                    </span>
                    <span className="pp-online-consign-count">{entry.count} 家</span>
                    {!available ? (
                      <span className="pp-online-consign-unmapped">暂无市集数据</span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          )}
        </>
      )
    }

    return (
      <section className="pp-online-panel pp-online-consign" data-online-panel="consign">
        <div className="pp-online-head-row">
          <div>
            <h3>寄售</h3>
            <span className="pp-online-subtitle">看看星球上正在寄售什么</span>
          </div>
        </div>
        {item !== null && item.available ? (
          <div className="pp-online-row" data-online-item-head={item.catalogId}>
            <span className="pp-online-item-title">{item.title}</span>
            {renderWishlistToggle(item)}
            <button
              type="button"
              className="pp-online-btn small"
              data-online-consign-back="true"
              onClick={handleClearItem}
            >
              寄售目录
            </button>
          </div>
        ) : null}
        {item === null ? (
          <div className="pp-online-consign-directory" data-online-consign-directory="true">
            {renderConsignDirectory()}
          </div>
        ) : !item.available ? (
          <div className="pp-online-empty" data-online-unmapped="true">
            暂无市集数据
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
                            title="点击复制星空码"
                            onClick={() => void handleCopyCode(listing.code)}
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
            ref={blueprintSearchInputRef}
            className="pp-online-input"
            aria-label="搜索蓝图关键词"
            placeholder="搜索蓝图关键词"
            value={blueprintInput}
            onChange={(event) => handleBlueprintInputChange(event.target.value)}
          />
          <button type="submit" className="pp-online-btn">
            搜索蓝图
          </button>
          {blueprintInput !== '' || state.blueprintDetail.open || state.blueprints.query !== '' ? (
            <button
              type="button"
              className="pp-online-btn small"
              data-online-search-clear="blueprints"
              aria-label="清空蓝图搜索"
              onClick={handleClearBlueprintsSearch}
            >
              ×
            </button>
          ) : null}
        </form>
        <div style={{ height: 10 }} />
        {state.blueprintDetail.open ? (
          renderBlueprintDetail()
        ) : (
          <>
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
          </>
        )}
      </section>
    )
  }

  const renderSearchResults = (section: OnlineSearchSection): ReactNode => {
    const search = section === 'market' ? state.marketSearch : state.shopsSearch
    if (search.mode !== 'item' || search.status === 'idle') return null
    return (
      <div
        className="pp-online-search-results"
        data-online-search-results="true"
        data-online-search-section={section}
      >
        <div className="pp-online-head-row">
          <h3>物品搜索结果</h3>
        </div>
        {search.status === 'loading' ? (
          <div className="pp-online-loading" data-online-search-loading="true">
            正在搜索物品…
          </div>
        ) : null}
        {search.status === 'error' && search.error !== null
          ? renderError(search.error, () => submitSearch(section, search.query, { forceItem: true }))
          : null}
        {search.status === 'ready' ? (
          search.results.length === 0 ? (
            <div className="pp-online-empty" data-online-search-empty="true">
              没有找到匹配的物品
            </div>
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
                        {section === 'market' && item.isCrop ? (
                          <button
                            type="button"
                            className="pp-online-btn small"
                            data-online-item-filter={item.catalogId}
                            onClick={() => handleFilterCrop(item)}
                          >
                            设为筛选
                          </button>
                        ) : section === 'market' ? (
                          <button
                            type="button"
                            className="pp-online-btn small"
                            data-online-item-shops={item.catalogId}
                            onClick={() => handleViewInShops(item)}
                          >
                            在格连商店查看
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="pp-online-btn small"
                            data-online-item-open={item.catalogId}
                            onClick={() => handleSelectItem(item)}
                          >
                            查看市集数据
                          </button>
                        )}
                        {renderWishlistToggle(item)}
                      </>
                    ) : (
                      <span
                        className="pp-online-tabs-note"
                        data-online-item-unavailable={item.catalogId}
                      >
                        暂无市集数据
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
        data-online-panel={effectiveSection}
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
                      title="点击复制星空码"
                      onClick={() => void handleCopyCode(code)}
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
        data-online-panel={effectiveSection}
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
          <button
            type="button"
            className="pp-online-code"
            data-online-planet-code="true"
            title="点击复制星空码"
            onClick={() => void handleCopyCode(code)}
          >
            {code}
          </button>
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
            <div className="pp-online-muted">
              星空码：
              <button
                type="button"
                className="pp-online-code"
                title="点击复制星空码"
                onClick={() => void handleCopyCode(code)}
              >
                {code}
              </button>
            </div>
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
            <button
              type="button"
              className="pp-online-btn small"
              data-online-planet-fallback="true"
              onClick={() => handleFallbackToItems(code)}
            >
              按物品名搜索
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
                <button
                  type="button"
                  className="pp-online-code"
                  title="点击复制星空码"
                  onClick={() => void handleCopyCode(shop.code)}
                >
                  {shop.code}
                </button>
                （{formatOnlineTime(shop.updatedAt) || '—'} · {shop.source ?? '—'}）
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
                <button
                  type="button"
                  className="pp-online-code"
                  title="点击复制星空码"
                  onClick={() => void handleCopyCode(listing.code)}
                >
                  {listing.code}
                </button>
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
            心愿单为空，可在星海菜市或格连商店的物品搜索结果中添加。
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
          ? renderLoading('正在加载市集概况…')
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

  const currentSection = effectiveSection

  return (
    <div className="pp-online-root" data-online-root="true">
      <OnlineStyles />

      {hideNav === true ? null : (
        <nav className="pp-online-nav" data-online-nav="true" aria-label="市集板块">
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
      )}

      <div className="pp-online-disclaimer" data-online-disclaimer="true">
        <span>{SOURCE_DISCLAIMER}</span>
        <span>{CODE_DISCLAIMER}</span>
      </div>

      {!state.planet.open && state.copyFeedback !== null ? (
        <div
          className="pp-online-copy-feedback pp-online-copy-toast"
          data-online-copy-feedback={state.copyFeedback.ok ? 'ok' : 'fail'}
          role="status"
          aria-live="polite"
        >
          {state.copyFeedback.message}
        </div>
      ) : null}

      <div className="pp-online-content" data-online-content="true">
        {currentSection === 'market' ? renderMarket() : null}
        {currentSection === 'shops' ? renderShops() : null}
        {currentSection === 'consign' ? renderConsign() : null}
        {currentSection === 'blueprints' ? renderBlueprints() : null}
        {currentSection === 'wishlist' ? renderWishlist() : null}
        <div data-online-content-end="true" />
      </div>
    </div>
  )
}

export default OnlineView
