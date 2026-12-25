/**
 * Pure helpers and the local state machine for the 市集 (online) view.
 *
 * Everything here is deterministic and SSR-safe: no timers, no storage, no
 * network. The view owns asynchronous side effects; this module only models
 * what is on screen and what still needs to be fetched.
 */

import type {
  BlueprintDetail,
  BlueprintSummary,
  ConsignListing,
  ConsignEntry,
  MarketQuote,
  OnlineApiError,
  OnlineItem,
  OnlineMeta,
  Overview,
  PlanetDetail,
  ShopStore,
} from '../online-api.js'
import type { WishlistItem } from '../online-wishlist.js'

export type OnlineSection = 'market' | 'shops' | 'consign' | 'blueprints' | 'wishlist'

export type OnlineSearchSection = 'market' | 'shops'

export interface OnlineSearchParsed {
  mode: 'code' | 'item' | 'empty'
  code?: string
  query?: string
  formatHint: boolean
}

/**
 * Trim the raw input and decide whether it is an 8-character planet code or
 * an item keyword. Empty input is a neutral state; arbitrary text is always
 * an item keyword and never receives a planet-code format hint.
 */
export function parseOnlineSearch(raw: string): OnlineSearchParsed {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') {
    return { mode: 'empty', formatHint: false }
  }
  if (/^[A-Za-z0-9]{8}$/.test(trimmed)) {
    return { mode: 'code', code: trimmed.toUpperCase(), formatHint: false }
  }
  return {
    mode: 'item',
    query: trimmed,
    formatHint: false,
  }
}

/** ISO timestamp → Beijing time `YYYY-MM-DD HH:mm`; empty/invalid → ''. */
export function formatOnlineTime(iso: string | null | undefined): string {
  if (iso === null || iso === undefined) return ''
  const trimmed = String(iso).trim()
  if (trimmed === '') return ''
  const ms = Date.parse(trimmed)
  if (Number.isNaN(ms)) return ''
  const beijing = new Date(ms + 8 * 60 * 60 * 1000)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${beijing.getUTCFullYear()}-${pad(beijing.getUTCMonth() + 1)}-${pad(beijing.getUTCDate())} ${pad(
    beijing.getUTCHours(),
  )}:${pad(beijing.getUTCMinutes())}`
}

// ---------------------------------------------------------------------------
// Data shapes (mirrors of the host envelopes minus `ok`)
// ---------------------------------------------------------------------------

export interface OnlineMarketData {
  crop: string
  quotes: MarketQuote[]
  tops: string[]
  meta: OnlineMeta
}

export interface OnlineShopsData {
  item: OnlineItem
  stores: ShopStore[]
  meta: OnlineMeta
}

export interface OnlineConsignData {
  item: OnlineItem
  listings: ConsignListing[]
  meta: OnlineMeta
}

export interface OnlineBlueprintsData {
  items: BlueprintSummary[]
  page: number
  totalPages: number
  total: number
  meta: OnlineMeta
}

export interface OnlineBlueprintData {
  blueprint: BlueprintDetail
  meta: OnlineMeta
}

export type OnlineLoadStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error' | 'stale'

export interface OnlineLoad<T> {
  status: OnlineLoadStatus
  data: T | null
  meta: OnlineMeta | null
  error: OnlineApiError | null
}

export interface OnlineSearchState {
  mode: 'code' | 'item' | null
  query: string
  formatHint: boolean
  status: 'idle' | 'loading' | 'ready' | 'error'
  results: OnlineItem[]
  error: OnlineApiError | null
}

export interface OnlinePlanetState {
  open: boolean
  code: string
  load: OnlineLoad<PlanetDetail>
}

export interface OnlineBlueprintDetailState {
  open: boolean
  id: string | null
  load: OnlineLoad<BlueprintDetail>
}

export interface OnlineBlueprintsState {
  query: string
  page: number
  load: OnlineLoad<OnlineBlueprintsData>
}

export interface OnlineWishlistCheckShop {
  code: string
  updatedAt: string | null
  source: string | null
}

export interface OnlineWishlistCheckConsign {
  code: string
  price: number | null
  updatedAt: string | null
  source: string | null
}

export interface OnlineWishlistCheckItem {
  catalogId: string
  status: 'pending' | 'ok' | 'empty' | 'error'
  shopsCount: number
  consignCount: number
  error: OnlineApiError | null
  checkedAt: string | null
  shops: OnlineWishlistCheckShop[]
  consign: OnlineWishlistCheckConsign[]
}

export interface OnlineWishlistSummary {
  ok: number
  empty: number
  failed: number
}

export interface OnlineWishlistCheckState {
  running: boolean
  items: Record<string, OnlineWishlistCheckItem>
  summary: OnlineWishlistSummary | null
}

export interface OnlineCopyFeedback {
  ok: boolean
  message: string
}

export interface OnlineViewState {
  section: OnlineSection
  overview: OnlineLoad<Overview>
  marketCrop: string
  market: Record<string, OnlineLoad<OnlineMarketData>>
  selectedItem: OnlineItem | null
  shops: OnlineLoad<OnlineShopsData>
  consign: OnlineLoad<OnlineConsignData>
  blueprints: OnlineBlueprintsState
  blueprintDetail: OnlineBlueprintDetailState
  planet: OnlinePlanetState
  marketSearch: OnlineSearchState
  shopsSearch: OnlineSearchState
  wishlist: WishlistItem[]
  wishlistCheck: OnlineWishlistCheckState
  thumbnailFailed: Record<string, boolean>
  copyFeedback: OnlineCopyFeedback | null
}

export interface InitialOnlineStateOptions {
  section?: OnlineSection
  overview?: OnlineLoad<Overview>
  marketCrop?: string
  market?: Record<string, OnlineLoad<OnlineMarketData>>
  selectedItem?: OnlineItem | null
  shops?: OnlineLoad<OnlineShopsData>
  consign?: OnlineLoad<OnlineConsignData>
  blueprints?: Partial<OnlineBlueprintsState>
  blueprintDetail?: Partial<OnlineBlueprintDetailState>
  planet?: Partial<OnlinePlanetState>
  marketSearch?: Partial<OnlineSearchState>
  shopsSearch?: Partial<OnlineSearchState>
  /** Legacy alias for the market tab search state. */
  search?: Partial<OnlineSearchState>
  wishlist?: WishlistItem[]
  wishlistCheck?: Partial<OnlineWishlistCheckState>
  thumbnailFailed?: Record<string, boolean>
  copyFeedback?: OnlineCopyFeedback | null
}

export function idleLoad<T>(): OnlineLoad<T> {
  return { status: 'idle', data: null, meta: null, error: null }
}

function loadingLoad<T>(): OnlineLoad<T> {
  return { status: 'loading', data: null, meta: null, error: null }
}

function startLoad<T>(previous: OnlineLoad<T> | undefined): OnlineLoad<T> {
  if (previous === undefined) return loadingLoad<T>()
  return { status: 'loading', data: previous.data, meta: previous.meta, error: null }
}

function successLoad<T>(data: T, meta: OnlineMeta, empty: boolean): OnlineLoad<T> {
  return { status: empty ? 'empty' : 'ready', data, meta, error: null }
}

function failureLoad<T>(
  previous: OnlineLoad<T> | undefined,
  error: OnlineApiError,
  cached?: { data: T; meta: OnlineMeta },
): OnlineLoad<T> {
  const fallback =
    cached ??
    (previous !== undefined && previous.data !== null && previous.meta !== null
      ? { data: previous.data, meta: previous.meta }
      : null)
  if (fallback !== null) {
    return { status: 'stale', data: fallback.data, meta: fallback.meta, error }
  }
  return { status: 'error', data: null, meta: null, error }
}

function initialSearchState(
  options: Partial<OnlineSearchState> | undefined,
): OnlineSearchState {
  return {
    mode: options?.mode ?? null,
    query: options?.query ?? '',
    formatHint: options?.formatHint ?? false,
    status: options?.status ?? 'idle',
    results: options?.results ?? [],
    error: options?.error ?? null,
  }
}

export function initialOnlineState(options: InitialOnlineStateOptions = {}): OnlineViewState {
  return {
    section: options.section ?? 'market',
    overview: options.overview ?? idleLoad<Overview>(),
    marketCrop: options.marketCrop ?? '',
    market: options.market ?? {},
    selectedItem: options.selectedItem ?? null,
    shops: options.shops ?? idleLoad<OnlineShopsData>(),
    consign: options.consign ?? idleLoad<OnlineConsignData>(),
    blueprints: {
      query: options.blueprints?.query ?? '',
      page: options.blueprints?.page ?? 1,
      load: options.blueprints?.load ?? idleLoad<OnlineBlueprintsData>(),
    },
    blueprintDetail: {
      open: options.blueprintDetail?.open ?? false,
      id: options.blueprintDetail?.id ?? null,
      load: options.blueprintDetail?.load ?? idleLoad<BlueprintDetail>(),
    },
    planet: {
      open: options.planet?.open ?? false,
      code: options.planet?.code ?? '',
      load: options.planet?.load ?? idleLoad<PlanetDetail>(),
    },
    marketSearch: initialSearchState(options.marketSearch ?? options.search),
    shopsSearch: initialSearchState(options.shopsSearch),
    wishlist: options.wishlist ?? [],
    wishlistCheck: {
      running: options.wishlistCheck?.running ?? false,
      items: options.wishlistCheck?.items ?? {},
      summary: options.wishlistCheck?.summary ?? null,
    },
    thumbnailFailed: options.thumbnailFailed ?? {},
    copyFeedback: options.copyFeedback ?? null,
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type OnlineViewAction =
  | { type: 'section/change'; section: OnlineSection }
  | { type: 'overview/start' }
  | { type: 'overview/success'; data: Overview; meta: OnlineMeta }
  | {
      type: 'overview/failure'
      error: OnlineApiError
      cached?: { data: Overview; meta: OnlineMeta }
    }
  | { type: 'market/crop'; crop: string }
  | { type: 'market/start'; crop: string }
  | { type: 'market/success'; crop: string; data: OnlineMarketData }
  | { type: 'market/failure'; crop: string; error: OnlineApiError; cached?: OnlineMarketData }
  | { type: 'shops/start'; item: OnlineItem }
  | { type: 'shops/success'; data: OnlineShopsData }
  | { type: 'shops/failure'; catalogId: string; error: OnlineApiError; cached?: OnlineShopsData }
  | { type: 'consign/start'; item: OnlineItem }
  | { type: 'consign/success'; data: OnlineConsignData }
  | {
      type: 'consign/failure'
      catalogId: string
      error: OnlineApiError
      cached?: OnlineConsignData
    }
  | { type: 'blueprints/start'; query: string; page: number }
  | { type: 'blueprints/success'; query: string; page: number; data: OnlineBlueprintsData }
  | { type: 'blueprints/clear' }
  | {
      type: 'blueprints/failure'
      query: string
      page: number
      error: OnlineApiError
      cached?: OnlineBlueprintsData
    }
  | { type: 'blueprint/open'; id: string }
  | { type: 'blueprint/start'; id: string }
  | { type: 'blueprint/success'; id: string; data: BlueprintDetail; meta: OnlineMeta }
  | {
      type: 'blueprint/failure'
      id: string
      error: OnlineApiError
      cached?: { data: BlueprintDetail; meta: OnlineMeta }
    }
  | { type: 'blueprint/close' }
  | { type: 'blueprint/thumbnail-fail'; blueprintId: string }
  | { type: 'search/submit'; raw: string; section?: OnlineSearchSection; forceItem?: boolean }
  | { type: 'search/success'; query: string; results: OnlineItem[]; section?: OnlineSearchSection }
  | { type: 'search/failure'; query: string; error: OnlineApiError; section?: OnlineSearchSection }
  | { type: 'search/clear'; section: OnlineSearchSection }
  | { type: 'item/select'; item: OnlineItem; fromSection?: OnlineSection }
  | { type: 'item/clear' }
  | { type: 'planet/open'; code: string }
  | { type: 'planet/start'; code: string }
  | { type: 'planet/success'; code: string; data: PlanetDetail; meta: OnlineMeta }
  | {
      type: 'planet/failure'
      code: string
      error: OnlineApiError
      cached?: { data: PlanetDetail; meta: OnlineMeta }
    }
  | { type: 'planet/close' }
  | { type: 'wishlist/sync'; items: WishlistItem[] }
  | { type: 'wishlist/add'; item: WishlistItem }
  | { type: 'wishlist/remove'; catalogId: string }
  | { type: 'wishlist/check-start'; catalogIds: string[]; at: string }
  | {
      type: 'wishlist/check-item'
      catalogId: string
      status: 'ok' | 'empty' | 'error'
      shopsCount: number
      consignCount: number
      error: OnlineApiError | null
      checkedAt: string
      shops: OnlineWishlistCheckShop[]
      consign: OnlineWishlistCheckConsign[]
    }
  | { type: 'wishlist/check-done'; summary: OnlineWishlistSummary }
  | { type: 'copy/result'; ok: boolean }

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

function defaultCrop(overview: OnlineLoad<Overview>): string {
  const data = overview.data
  if (data === null || data.crops.length === 0) return ''
  return data.crops[0]
}

function openPlanetState(
  planet: OnlinePlanetState,
  rawCode: string,
): OnlinePlanetState {
  const code = String(rawCode ?? '').trim().toUpperCase()
  if (code === '') return planet
  const same = planet.code === code
  const keep =
    same &&
    (planet.load.status === 'ready' ||
      planet.load.status === 'empty' ||
      planet.load.status === 'loading')
  return {
    open: true,
    code,
    load: keep ? planet.load : idleLoad<PlanetDetail>(),
  }
}

function applyPlanetOpen(state: OnlineViewState, rawCode: string): OnlineViewState {
  return {
    ...state,
    planet: openPlanetState(state.planet, rawCode),
    blueprintDetail: { ...state.blueprintDetail, open: false },
    copyFeedback: null,
  }
}

function emptySearchState(): OnlineSearchState {
  return { mode: null, query: '', formatHint: false, status: 'idle', results: [], error: null }
}

function searchFor(state: OnlineViewState, section: OnlineSearchSection): OnlineSearchState {
  return section === 'market' ? state.marketSearch : state.shopsSearch
}

function withSearch(
  state: OnlineViewState,
  section: OnlineSearchSection,
  search: OnlineSearchState,
): OnlineViewState {
  return section === 'market' ? { ...state, marketSearch: search } : { ...state, shopsSearch: search }
}

function closeDetails(state: OnlineViewState): OnlineViewState {
  return {
    ...state,
    planet: state.planet.open ? { ...state.planet, open: false } : state.planet,
    blueprintDetail: state.blueprintDetail.open
      ? { ...state.blueprintDetail, open: false }
      : state.blueprintDetail,
  }
}

export function itemSelectSection(section: OnlineSection): OnlineSection {
  return section === 'consign' ? 'consign' : 'shops'
}

export function reduceOnlineView(state: OnlineViewState, action: OnlineViewAction): OnlineViewState {
  switch (action.type) {
    case 'section/change': {
      if (action.section === state.section) return state
      const marketCrop =
        action.section === 'market' && state.marketCrop === ''
          ? defaultCrop(state.overview)
          : state.marketCrop
      return {
        ...state,
        section: action.section,
        marketCrop,
        copyFeedback: null,
        planet: state.planet.open ? { ...state.planet, open: false } : state.planet,
        blueprintDetail: state.blueprintDetail.open
          ? { ...state.blueprintDetail, open: false }
          : state.blueprintDetail,
      }
    }

    case 'overview/start':
      return { ...state, overview: startLoad(state.overview) }

    case 'overview/success': {
      const overview = successLoad(action.data, action.meta, false)
      const marketCrop =
        state.marketCrop === '' && state.section === 'market' ? defaultCrop(overview) : state.marketCrop
      return { ...state, overview, marketCrop }
    }

    case 'overview/failure':
      return {
        ...state,
        overview: failureLoad(state.overview, action.error, action.cached),
      }

    case 'market/crop':
      return state.marketCrop === action.crop ? state : { ...state, marketCrop: action.crop }

    case 'market/start':
      return {
        ...state,
        market: {
          ...state.market,
          [action.crop]: startLoad(state.market[action.crop]),
        },
      }

    case 'market/success': {
      const data = action.data
      const load = successLoad(data, data.meta, data.quotes.length === 0)
      return { ...state, market: { ...state.market, [action.crop]: load } }
    }

    case 'market/failure':
      return {
        ...state,
        market: {
          ...state.market,
          [action.crop]: failureLoad(
            state.market[action.crop],
            action.error,
            action.cached ? { data: action.cached, meta: action.cached.meta } : undefined,
          ),
        },
      }

    case 'shops/start': {
      const same =
        state.selectedItem !== null &&
        state.selectedItem.catalogId === action.item.catalogId
      return {
        ...state,
        selectedItem: action.item,
        shops: startLoad(same ? state.shops : undefined),
        consign: same ? state.consign : idleLoad<OnlineConsignData>(),
      }
    }

    case 'shops/success': {
      if (
        state.selectedItem !== null &&
        state.selectedItem.catalogId !== action.data.item.catalogId
      ) {
        return state
      }
      const data = action.data
      return {
        ...state,
        shops: successLoad(data, data.meta, data.stores.length === 0),
      }
    }

    case 'shops/failure': {
      if (
        state.selectedItem !== null &&
        state.selectedItem.catalogId !== action.catalogId
      ) {
        return state
      }
      return {
        ...state,
        shops: failureLoad(
          state.shops,
          action.error,
          action.cached ? { data: action.cached, meta: action.cached.meta } : undefined,
        ),
      }
    }

    case 'consign/start': {
      const same =
        state.selectedItem !== null &&
        state.selectedItem.catalogId === action.item.catalogId
      return {
        ...state,
        selectedItem: action.item,
        consign: startLoad(same ? state.consign : undefined),
        shops: same ? state.shops : idleLoad<OnlineShopsData>(),
      }
    }

    case 'consign/success': {
      if (
        state.selectedItem !== null &&
        state.selectedItem.catalogId !== action.data.item.catalogId
      ) {
        return state
      }
      const data = action.data
      return {
        ...state,
        consign: successLoad(data, data.meta, data.listings.length === 0),
      }
    }

    case 'consign/failure': {
      if (
        state.selectedItem !== null &&
        state.selectedItem.catalogId !== action.catalogId
      ) {
        return state
      }
      return {
        ...state,
        consign: failureLoad(
          state.consign,
          action.error,
          action.cached ? { data: action.cached, meta: action.cached.meta } : undefined,
        ),
      }
    }

    case 'blueprints/start': {
      const same = state.blueprints.query === action.query && state.blueprints.page === action.page
      return {
        ...state,
        blueprints: {
          query: action.query,
          page: action.page,
          load: startLoad(same ? state.blueprints.load : undefined),
        },
      }
    }

    case 'blueprints/success': {
      if (state.blueprints.query !== action.query || state.blueprints.page !== action.page) {
        return state
      }
      const data = action.data
      return {
        ...state,
        blueprints: {
          query: action.query,
          page: action.page,
          load: successLoad(data, data.meta, data.items.length === 0),
        },
      }
    }

    case 'blueprints/failure': {
      if (state.blueprints.query !== action.query || state.blueprints.page !== action.page) {
        return state
      }
      return {
        ...state,
        blueprints: {
          query: action.query,
          page: action.page,
          load: failureLoad(
            state.blueprints.load,
            action.error,
            action.cached ? { data: action.cached, meta: action.cached.meta } : undefined,
          ),
        },
      }
    }

    case 'blueprint/open': {
      const same = state.blueprintDetail.id === action.id
      const keep =
        same &&
        (state.blueprintDetail.load.status === 'ready' ||
          state.blueprintDetail.load.status === 'loading' ||
          state.blueprintDetail.load.status === 'stale' ||
          state.blueprintDetail.load.status === 'error')
      return {
        ...state,
        planet: state.planet.open ? { ...state.planet, open: false } : state.planet,
        blueprintDetail: {
          open: true,
          id: action.id,
          load: keep ? state.blueprintDetail.load : idleLoad<BlueprintDetail>(),
        },
      }
    }

    case 'blueprint/start': {
      if (state.blueprintDetail.id !== null && state.blueprintDetail.id !== action.id) {
        return state
      }
      return {
        ...state,
        blueprintDetail: {
          open: true,
          id: action.id,
          load: startLoad(state.blueprintDetail.id === action.id ? state.blueprintDetail.load : undefined),
        },
      }
    }

    case 'blueprint/success': {
      if (state.blueprintDetail.id !== null && state.blueprintDetail.id !== action.id) {
        return state
      }
      return {
        ...state,
        blueprintDetail: {
          open: true,
          id: action.id,
          load: successLoad(action.data, action.meta, false),
        },
      }
    }

    case 'blueprint/failure': {
      if (state.blueprintDetail.id !== null && state.blueprintDetail.id !== action.id) {
        return state
      }
      return {
        ...state,
        blueprintDetail: {
          open: state.blueprintDetail.open,
          id: action.id,
          load: failureLoad(state.blueprintDetail.load, action.error, action.cached),
        },
      }
    }

    case 'blueprint/close':
      return state.blueprintDetail.open
        ? { ...state, blueprintDetail: { ...state.blueprintDetail, open: false } }
        : state

    case 'blueprints/clear':
      return {
        ...state,
        blueprints: {
          query: '',
          page: 1,
          load: idleLoad<OnlineBlueprintsData>(),
        },
        blueprintDetail: state.blueprintDetail.open
          ? { ...state.blueprintDetail, open: false }
          : state.blueprintDetail,
      }

    case 'blueprint/thumbnail-fail': {
      if (state.thumbnailFailed[action.blueprintId] === true) return state
      return {
        ...state,
        thumbnailFailed: { ...state.thumbnailFailed, [action.blueprintId]: true },
      }
    }

    case 'search/submit': {
      const section = action.section ?? 'market'
      const trimmed = String(action.raw ?? '').trim()
      const parsed: OnlineSearchParsed = action.forceItem
        ? {
            mode: trimmed === '' ? 'empty' : 'item',
            query: trimmed,
            formatHint: false,
          }
        : parseOnlineSearch(action.raw)
      if (parsed.mode === 'code') {
        const code = parsed.code ?? ''
        const closed = closeDetails(state)
        return applyPlanetOpen(
          withSearch(closed, section, {
            mode: 'code',
            query: code,
            formatHint: false,
            status: 'ready',
            results: [],
            error: null,
          }),
          code,
        )
      }
      const query = parsed.query ?? ''
      if (parsed.mode === 'empty' || query === '') {
        return withSearch(closeDetails(state), section, emptySearchState())
      }
      return withSearch(closeDetails(state), section, {
          mode: 'item',
          query,
          formatHint: false,
          status: 'loading',
          results: [],
          error: null,
      })
    }

    case 'search/success': {
      const section = action.section ?? 'market'
      const search = searchFor(state, section)
      if (search.query !== action.query) return state
      return withSearch(state, section, {
          ...search,
          status: 'ready',
          results: action.results,
          error: null,
      })
    }

    case 'search/failure': {
      const section = action.section ?? 'market'
      const search = searchFor(state, section)
      if (search.query !== action.query) return state
      return withSearch(state, section, {
          ...search,
          status: 'error',
          results: [],
          error: action.error,
      })
    }

    case 'search/clear': {
      const search = searchFor(state, action.section)
      const alreadyNeutral =
        search.mode === null &&
        search.query === '' &&
        search.status === 'idle' &&
        search.results.length === 0 &&
        search.error === null &&
        !state.planet.open &&
        !state.blueprintDetail.open
      if (alreadyNeutral) return state
      return withSearch(closeDetails(state), action.section, emptySearchState())
    }

    case 'item/select': {
      const item = action.item
      if (!item.available) return state
      const sourceSection = action.fromSection ?? state.section
      const same =
        state.selectedItem !== null && state.selectedItem.catalogId === item.catalogId
      const currentSearch =
        sourceSection === 'market'
          ? 'market'
          : sourceSection === 'shops'
            ? 'shops'
            : null
      let market = state.market
      let marketCrop = state.marketCrop
      if (item.isCrop) {
        marketCrop = item.title
        const existing = state.market[item.title]
        if (
          existing === undefined ||
          (existing.status !== 'ready' &&
            existing.status !== 'empty' &&
            existing.status !== 'loading')
        ) {
          market = { ...state.market, [item.title]: idleLoad<OnlineMarketData>() }
        }
      }
      let next: OnlineViewState = {
        ...state,
        selectedItem: item,
        section: itemSelectSection(sourceSection),
        shops: same ? state.shops : idleLoad<OnlineShopsData>(),
        consign: same ? state.consign : idleLoad<OnlineConsignData>(),
        market,
        marketCrop,
        planet: state.planet.open ? { ...state.planet, open: false } : state.planet,
        blueprintDetail: state.blueprintDetail.open
          ? { ...state.blueprintDetail, open: false }
          : state.blueprintDetail,
      }
      if (currentSearch !== null) {
        next = withSearch(next, currentSearch, emptySearchState())
      }
      return next
    }

    case 'item/clear': {
      const hasItem = state.selectedItem !== null
      const currentSearch =
        state.section === 'market'
          ? state.marketSearch
          : state.section === 'shops'
            ? state.shopsSearch
            : null
      const searchActive =
        currentSearch !== null &&
        (currentSearch.mode !== null ||
          currentSearch.query !== '' ||
          currentSearch.status !== 'idle' ||
          currentSearch.results.length > 0 ||
          currentSearch.error !== null)
      if (!hasItem && !searchActive && !state.planet.open && !state.blueprintDetail.open) {
        return state
      }
      let next: OnlineViewState = {
        ...state,
        selectedItem: hasItem ? null : state.selectedItem,
        shops: hasItem ? idleLoad<OnlineShopsData>() : state.shops,
        consign: hasItem ? idleLoad<OnlineConsignData>() : state.consign,
        copyFeedback: hasItem ? null : state.copyFeedback,
      }
      next = closeDetails(next)
      if (state.section === 'market') {
        next = withSearch(next, 'market', emptySearchState())
      } else if (state.section === 'shops') {
        next = withSearch(next, 'shops', emptySearchState())
      }
      return next
    }

    case 'planet/open':
      return applyPlanetOpen(state, action.code)

    case 'planet/start': {
      if (state.planet.code !== action.code && state.planet.code !== '') return state
      return {
        ...state,
        planet: {
          open: state.planet.open || state.planet.code === action.code,
          code: action.code,
          load: startLoad(state.planet.code === action.code ? state.planet.load : undefined),
        },
      }
    }

    case 'planet/success': {
      if (state.planet.code !== action.code) return state
      const found = action.data.found !== false
      return {
        ...state,
        planet: {
          ...state.planet,
          open: true,
          load: successLoad(action.data, action.meta, !found),
        },
      }
    }

    case 'planet/failure': {
      if (state.planet.code !== action.code) return state
      return {
        ...state,
        planet: {
          ...state.planet,
          load: failureLoad(state.planet.load, action.error, action.cached),
        },
      }
    }

    case 'planet/close':
      return state.planet.open ? { ...state, planet: { ...state.planet, open: false } } : state

    case 'wishlist/sync': {
      const keep = new Set(action.items.map((item) => item.catalogId))
      const items: Record<string, OnlineWishlistCheckItem> = {}
      for (const [catalogId, entry] of Object.entries(state.wishlistCheck.items)) {
        if (keep.has(catalogId)) items[catalogId] = entry
      }
      return {
        ...state,
        wishlist: action.items,
        wishlistCheck: { ...state.wishlistCheck, items },
      }
    }

    case 'wishlist/add': {
      if (state.wishlist.some((item) => item.catalogId === action.item.catalogId)) return state
      return { ...state, wishlist: [...state.wishlist, action.item] }
    }

    case 'wishlist/remove': {
      if (!state.wishlist.some((item) => item.catalogId === action.catalogId)) return state
      const items = { ...state.wishlistCheck.items }
      delete items[action.catalogId]
      return {
        ...state,
        wishlist: state.wishlist.filter((item) => item.catalogId !== action.catalogId),
        wishlistCheck: { ...state.wishlistCheck, items },
      }
    }

    case 'wishlist/check-start': {
      const items: Record<string, OnlineWishlistCheckItem> = { ...state.wishlistCheck.items }
      for (const catalogId of action.catalogIds) {
        const previous = items[catalogId]
        items[catalogId] = {
          catalogId,
          status: 'pending',
          shopsCount: previous?.shopsCount ?? 0,
          consignCount: previous?.consignCount ?? 0,
          error: previous?.error ?? null,
          checkedAt: previous?.checkedAt ?? null,
          shops: previous?.shops ?? [],
          consign: previous?.consign ?? [],
        }
      }
      return {
        ...state,
        wishlistCheck: { running: true, items, summary: null },
      }
    }

    case 'wishlist/check-item': {
      if (!state.wishlist.some((item) => item.catalogId === action.catalogId)) return state
      return {
        ...state,
        wishlistCheck: {
          ...state.wishlistCheck,
          items: {
            ...state.wishlistCheck.items,
            [action.catalogId]: {
              catalogId: action.catalogId,
              status: action.status,
              shopsCount: action.shopsCount,
              consignCount: action.consignCount,
              error: action.error,
              checkedAt: action.checkedAt,
              shops: action.shops ?? [],
              consign: action.consign ?? [],
            },
          },
        },
      }
    }

    case 'wishlist/check-done':
      return {
        ...state,
        wishlistCheck: {
          ...state.wishlistCheck,
          running: false,
          summary: action.summary,
        },
      }

    case 'copy/result':
      return {
        ...state,
        copyFeedback: {
          ok: action.ok,
          message: action.ok ? '已复制星空码' : '复制失败，请手动复制星空码',
        },
      }

    default:
      return state
  }
}

// ---------------------------------------------------------------------------
// Load planning (keeps effects declarative and testable without a DOM)
// ---------------------------------------------------------------------------

export interface OnlinePendingLoads {
  overview: boolean
  market: string | null
  shops: OnlineItem | null
  consign: OnlineItem | null
  blueprints: { query: string; page: number } | null
  blueprint: string | null
  planet: string | null
}

/**
 * Which remote loads should be started for the current state while active.
 * `active=false` never yields anything; switching sections only loads the
 * section that is actually being viewed.
 */
export function onlinePendingLoads(active: boolean, state: OnlineViewState): OnlinePendingLoads {
  const pending: OnlinePendingLoads = {
    overview: false,
    market: null,
    shops: null,
    consign: null,
    blueprints: null,
    blueprint: null,
    planet: null,
  }
  if (!active) return pending
  if (state.overview.status === 'idle') pending.overview = true
  if (state.section === 'market' && state.marketCrop !== '') {
    const load = state.market[state.marketCrop]
    if (load === undefined || load.status === 'idle') pending.market = state.marketCrop
  }
  const item = state.selectedItem
  if (item !== null && item.available) {
    if (state.section === 'shops' && state.shops.status === 'idle') pending.shops = item
    if (state.section === 'consign' && state.consign.status === 'idle') pending.consign = item
  }
  if (
    state.section === 'blueprints' &&
    !state.blueprintDetail.open &&
    state.blueprints.load.status === 'idle'
  ) {
    pending.blueprints = { query: state.blueprints.query, page: state.blueprints.page }
  }
  if (
    state.blueprintDetail.open &&
    state.blueprintDetail.id !== null &&
    state.blueprintDetail.load.status === 'idle'
  ) {
    pending.blueprint = state.blueprintDetail.id
  }
  if (state.planet.open && state.planet.code !== '' && state.planet.load.status === 'idle') {
    pending.planet = state.planet.code
  }
  return pending
}

export type OnlineRefreshTarget =
  | { kind: 'overview' }
  | { kind: 'market'; crop: string }
  | { kind: 'shops'; item: OnlineItem }
  | { kind: 'consign'; item: OnlineItem }
  | { kind: 'blueprints'; query: string; page: number }
  | { kind: 'wishlist' }
  | { kind: 'planet'; code: string }
  | { kind: 'blueprint'; id: string }

/** Manual refresh always bypasses the client cache (`refresh=1`). */
export function onlineRefreshTargets(state: OnlineViewState): OnlineRefreshTarget[] {
  const targets: OnlineRefreshTarget[] = [{ kind: 'overview' }]
  switch (state.section) {
    case 'market':
      if (state.marketCrop !== '') targets.push({ kind: 'market', crop: state.marketCrop })
      break
    case 'shops':
      if (state.selectedItem !== null && state.selectedItem.available) {
        targets.push({ kind: 'shops', item: state.selectedItem })
      }
      break
    case 'consign':
      if (state.selectedItem !== null && state.selectedItem.available) {
        targets.push({ kind: 'consign', item: state.selectedItem })
      }
      break
    case 'blueprints':
      targets.push({ kind: 'blueprints', query: state.blueprints.query, page: state.blueprints.page })
      break
    case 'wishlist':
      targets.push({ kind: 'wishlist' })
      break
  }
  if (state.planet.open && state.planet.code !== '') {
    targets.push({ kind: 'planet', code: state.planet.code })
  }
  if (state.blueprintDetail.open && state.blueprintDetail.id !== null) {
    targets.push({ kind: 'blueprint', id: state.blueprintDetail.id })
  }
  return targets
}

// Silence unused import warnings for types referenced only structurally.
export type { ConsignEntry }
