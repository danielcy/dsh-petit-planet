/**
 * 「市集」container: the official 好星友市集 plus the old five 星布终端
 * sections. Both inner views stay mounted (hidden when inactive) so each keeps
 * its own state across switches; the old view's own navigation is hidden and
 * its section requests are routed back through this container.
 */

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

import { createMarketApiClient } from '../market-api.js'
import type { MarketClientApi } from '../market-api.js'
import { writeClientLog } from '../log.js'
import { HaoxingyouMarketView } from './HaoxingyouMarketView.js'
import { ONLINE_SECTIONS, OnlineView } from './OnlineView.js'
import type { OnlineSection, OnlineViewState } from './online-format.js'
import { MarketStyles } from './market-styles.js'

export type MarketTab = 'haoxingyou' | OnlineSection

export const MARKET_VIEW_TABS: ReadonlyArray<{ id: MarketTab; label: string }> = [
  { id: 'haoxingyou', label: '好星友市集' },
  ...ONLINE_SECTIONS.map(({ id, label }) => ({ id, label })),
]

export interface MarketViewState {
  tab: MarketTab
  oldSection: OnlineSection
  /** Optional SSR/test seed for the old view; not updated from its reducer. */
  online?: OnlineViewState
}

export interface MarketViewProps {
  active?: boolean
  onOpenProfile?: () => void
  api?: MarketClientApi
  initialState?: Partial<MarketViewState>
}

function isOnlineSection(value: unknown): value is OnlineSection {
  return ONLINE_SECTIONS.some((section) => section.id === value)
}

function isMarketTab(value: unknown): value is MarketTab {
  return value === 'haoxingyou' || isOnlineSection(value)
}

export function initialMarketViewState(
  seed: Partial<MarketViewState> = {},
): MarketViewState {
  const tab: MarketTab = isMarketTab(seed.tab) ? seed.tab : 'haoxingyou'
  const oldSection: OnlineSection = isOnlineSection(seed.oldSection)
    ? seed.oldSection
    : tab === 'haoxingyou'
      ? 'market'
      : tab
  const state: MarketViewState = { tab, oldSection }
  if (seed.online !== undefined) state.online = seed.online
  return state
}

export function MarketView(props: MarketViewProps): ReactNode {
  const { active = true, onOpenProfile } = props
  const [state, setState] = useState<MarketViewState>(() =>
    initialMarketViewState(props.initialState),
  )
  const stateRef = useRef(state)
  stateRef.current = state

  const createdApiRef = useRef<MarketClientApi | null>(null)
  const api =
    props.api ??
    (createdApiRef.current ??= createMarketApiClient())

  const initialLoggedRef = useRef(false)
  useEffect(() => {
    if (initialLoggedRef.current) return
    initialLoggedRef.current = true
    writeClientLog('info', 'market.tab.select', {
      tab: stateRef.current.tab,
      source: 'initial',
    })
  }, [])

  const selectTab = (tab: MarketTab, source: 'nav' | 'planet_code'): void => {
    const prev = stateRef.current
    const oldSection: OnlineSection = tab === 'haoxingyou' ? prev.oldSection : tab
    if (prev.tab === tab && prev.oldSection === oldSection) return
    const next: MarketViewState = { ...prev, tab, oldSection }
    stateRef.current = next
    setState(next)
    writeClientLog('info', 'market.tab.select', { tab, source })
  }

  const handleOldSectionChange = (section: OnlineSection): void => {
    selectTab(section, 'planet_code')
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const key = event.key
    let nextIndex: number | null = null
    if (key === 'ArrowRight') nextIndex = (index + 1) % MARKET_VIEW_TABS.length
    else if (key === 'ArrowLeft') nextIndex = (index - 1 + MARKET_VIEW_TABS.length) % MARKET_VIEW_TABS.length
    else if (key === 'Home') nextIndex = 0
    else if (key === 'End') nextIndex = MARKET_VIEW_TABS.length - 1
    else if (key === 'Enter' || key === ' ') nextIndex = index
    if (nextIndex === null) return
    event.preventDefault()
    const nextId = MARKET_VIEW_TABS[nextIndex].id
    selectTab(nextId, 'nav')
    document.getElementById(`pp-mkt-tab-${nextId}`)?.focus()
  }

  const showGood = state.tab === 'haoxingyou'

  return (
    <div className="pp-mkt-root" data-market-root="true">
      <MarketStyles />
      <nav
        className="pp-mkt-nav"
        role="tablist"
        aria-label="市集板块"
        data-market-nav="true"
      >
        {MARKET_VIEW_TABS.map(({ id, label }, index) => {
          const selected = state.tab === id
          return (
            <button
              type="button"
              key={id}
              role="tab"
              id={`pp-mkt-tab-${id}`}
              data-market-tab={id}
              aria-selected={selected ? 'true' : 'false'}
              aria-controls={id === 'haoxingyou' ? 'pp-mkt-panel-good' : 'pp-mkt-panel-online'}
              tabIndex={selected ? 0 : -1}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              onClick={() => selectTab(id, 'nav')}
            >
              {label}
            </button>
          )
        })}
      </nav>

      <div
        className="pp-mkt-panel"
        id="pp-mkt-panel-good"
        role="tabpanel"
        aria-labelledby="pp-mkt-tab-haoxingyou"
        data-market-panel="haoxingyou"
        hidden={!showGood}
      >
        <HaoxingyouMarketView
          active={active && showGood}
          api={api}
          onOpenProfile={onOpenProfile}
        />
      </div>

      <div
        className="pp-mkt-panel"
        id="pp-mkt-panel-online"
        role="tabpanel"
        aria-labelledby={`pp-mkt-tab-${state.oldSection}`}
        data-market-panel="online"
        hidden={showGood}
      >
        <OnlineView
          active={active && !showGood}
          section={state.oldSection}
          initialState={state.online}
          hideNav
          onSectionChange={handleOldSectionChange}
        />
      </div>
    </div>
  )
}
