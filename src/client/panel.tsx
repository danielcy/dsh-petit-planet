/**
 * Panel shell: one state machine over "checking / unbound / ready / failed",
 * plus a five-tab surface (档案 / 图鉴 / 攻略 / 联机 / 工坊).
 *
 * All five panes stay mounted. The 图鉴、攻略 and 联机 panes own their own
 * navigation and scroll memory, so hiding them with CSS is what keeps "open a
 * category, go to the archive, come back" on the same spot. Their snapshots are
 * fetched the first time each tab is opened (and cached by ETag afterwards).
 * The 工坊 pane is created lazily on first visit or auto-open and then stays
 * mounted with its iframe, so hiding it never reloads the map.
 *
 * 攻略 has four modules: the flower snapshot rides on the tab, while the
 * fishing and starsea snapshots are only requested when their card is opened —
 * both keep an ETag cache inside `api`, so a second visit costs a 304. 赚大钱
 * follows the tab: it is fetched the first time 攻略 is opened, and a card
 * click is only a fallback for a snapshot that has not landed yet.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'

import { api } from './api.js'
import type { AccountView, ArchiveView, Catalog, Flowers } from './api.js'
import { Archive } from './archive-view.js'
import { AssistantNotice } from './assistant-notice.js'
import { BindView } from './bind-view.js'
import { LOGO_DATA_URL } from './assets.js'
import { CodexView } from './codex/CodexView.js'
import type { CodexProgress } from './codex/CodexView.js'
import type { FishingSnapshot } from './views/fishing-styles.js'
import { GuideFlow } from './views/GuideFlow.js'
import { writeClientLog } from './log.js'
import type { MoneySnapshot } from './views/MoneyGuide.js'
import { MarketView } from './views/MarketView.js'
import type { StarseaSnapshot } from './views/starsea-styles.js'
import { matchCodexProgress } from '../shared/codex-match.js'
import { PanelStyles, Spinner } from './theme.js'
import { WorkshopPane } from './workshop-pane.js'
import {
  consumePendingWorkshopRequest,
  getWorkshopState,
  registerWorkshopPanel,
  selectWorkshopTab,
  subscribeWorkshopState,
} from './workshop-state.js'
import type { WorkshopTab as Tab } from './workshop-state.js'

type Status = 'checking' | 'unbound' | 'ready' | 'failed'
type CatalogStatus = 'idle' | 'loading' | 'ready' | 'failed'
type FlowersStatus = 'idle' | 'loading' | 'ready' | 'failed'

export interface PanelProps {
  sessionId?: string
}

const TABS: ReadonlyArray<{ tab: Tab; label: string }> = [
  { tab: 'archive', label: '档案' },
  { tab: 'codex', label: '图鉴' },
  { tab: 'guide', label: '攻略' },
  { tab: 'online', label: '市集' },
  { tab: 'workshop', label: '工坊' },
]

function currentTab(): Tab {
  return getWorkshopState().tab
}

export function Panel({ sessionId }: PanelProps): ReactNode {
  const [status, setStatus] = useState<Status>('checking')
  const [archive, setArchive] = useState<ArchiveView | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const tab = useSyncExternalStore(subscribeWorkshopState, currentTab, currentTab)
  const [workshopVisited, setWorkshopVisited] = useState(false)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>('idle')
  const [catalogError, setCatalogError] = useState('')

  const [flowers, setFlowers] = useState<Flowers | null>(null)
  const [flowersStatus, setFlowersStatus] = useState<FlowersStatus>('idle')
  const [flowersError, setFlowersError] = useState('')

  const [fishing, setFishing] = useState<FishingSnapshot | null>(null)
  const [fishingBusy, setFishingBusy] = useState(false)
  const [fishingError, setFishingError] = useState('')
  // Every load takes a sequence number; only the newest one may publish state,
  // so a slow first response can never overwrite a retried one.
  const fishingSeq = useRef(0)

  const [money, setMoney] = useState<MoneySnapshot | null>(null)
  const [moneyBusy, setMoneyBusy] = useState(false)
  const [moneyError, setMoneyError] = useState('')
  const moneySeq = useRef(0)

  const [starsea, setStarsea] = useState<StarseaSnapshot | null>(null)
  const [starseaBusy, setStarseaBusy] = useState(false)
  const [starseaError, setStarseaError] = useState('')
  const starseaSeq = useRef(0)

  // The panel owns the mounted lifetime of the shared workshop state: the
  // poller runs at client level, and a pending auto-open request is consumed
  // here as soon as the sidebar tab mounts.
  useEffect(() => {
    const unregister = registerWorkshopPanel()
    consumePendingWorkshopRequest()
    return unregister
  }, [])

  useEffect(() => {
    if (tab === 'workshop' && !workshopVisited) setWorkshopVisited(true)
  }, [tab, workshopVisited])

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number): void {
    const current = TABS[index]
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectWorkshopTab(current.tab, 'keyboard')
      return
    }
    let nextIndex = -1
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TABS.length - 1
    if (nextIndex < 0) return
    event.preventDefault()
    const next = TABS[nextIndex]
    selectWorkshopTab(next.tab, 'keyboard')
    document.getElementById(`pp-tab-${next.tab}`)?.focus()
  }

  const loadArchive = useCallback(async () => {
    setBusy(true)
    const result = await api.archive()
    setBusy(false)
    if (!result.ok) {
      if (result.error.kind === 'auth') {
        setStatus('unbound')
        setArchive(null)
        return
      }
      setError(result.error.message)
      setStatus('failed')
      return
    }
    setArchive(result.archive)
    setStatus('ready')
  }, [])

  const loadCatalog = useCallback(async (force = false) => {
    setCatalogStatus('loading')
    setCatalogError('')
    const result = await api.catalog(force)
    if (!result.ok) {
      setCatalogError(result.error.message)
      setCatalogStatus('failed')
      return
    }
    setCatalog(result.catalog)
    setCatalogStatus('ready')
  }, [])

  const loadFlowers = useCallback(async (force = false) => {
    setFlowersStatus('loading')
    setFlowersError('')
    const result = await api.flowers(force)
    if (!result.ok) {
      setFlowersError(result.error.message)
      setFlowersStatus('failed')
      return
    }
    setFlowers(result.flowers)
    setFlowersStatus('ready')
  }, [])

  // Fishing is the second guide module: no eager fetch, the card click calls
  // this, and a retry from the error card forces past the ETag cache.
  const loadFishing = useCallback(async (force = false) => {
    if (fishing !== null || fishingBusy) return
    const seq = fishingSeq.current + 1
    fishingSeq.current = seq
    setFishingBusy(true)
    setFishingError('')
    const result = await api.fishing(force)
    if (fishingSeq.current !== seq) return
    setFishingBusy(false)
    if (!result.ok) {
      setFishingError(result.error.message)
      return
    }
    setFishing(result.fishing)
    setFishingError('')
  }, [fishing, fishingBusy])

  // 赚大钱是第三个攻略模块：同样没有首屏请求，跟着攻略 tab 懒加载；重试
  // 从错误卡强制刷新，绕过 ETag 缓存。序号规则与 fishing 一致。
  const loadMoney = useCallback(async (force = false) => {
    if (money !== null || moneyBusy) return
    const seq = moneySeq.current + 1
    moneySeq.current = seq
    setMoneyBusy(true)
    setMoneyError('')
    const result = await api.money(force)
    if (moneySeq.current !== seq) return
    setMoneyBusy(false)
    if (!result.ok) {
      setMoneyError(result.error.message)
      return
    }
    setMoney(result.money)
    setMoneyError('')
  }, [money, moneyBusy])

  // 星海旅行是第四个攻略模块：和 fishing 一样只在点开卡片时请求，不在首屏
  // 触发；重试（force=true）绕过 ETag 缓存，并留下 start/done 或 start/failed 日志。
  const loadStarsea = useCallback(async (force = false) => {
    if (starsea !== null || starseaBusy) return
    const seq = starseaSeq.current + 1
    starseaSeq.current = seq
    setStarseaBusy(true)
    setStarseaError('')
    writeClientLog('info', 'starsea.load.start', { force })
    const result = await api.starsea(force)
    if (starseaSeq.current !== seq) return
    setStarseaBusy(false)
    if (!result.ok) {
      writeClientLog('warn', 'starsea.load.failed', { message: result.error.message, force })
      setStarseaError(result.error.message)
      return
    }
    writeClientLog('info', 'starsea.load.done', { version: result.starsea.version })
    setStarsea(result.starsea)
    setStarseaError('')
  }, [starsea, starseaBusy])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const result = await api.state()
      if (cancelled) return
      if (!result.ok) {
        setError(result.error.message)
        setStatus('failed')
        return
      }
      if (!result.bound) {
        setStatus('unbound')
        return
      }
      await loadArchive()
    })()
    return () => {
      cancelled = true
    }
  }, [loadArchive])

  // The catalog does not depend on the binding, so it is fetched lazily on the
  // first visit to the codex tab and then kept for the rest of the session.
  useEffect(() => {
    if (tab !== 'codex' || catalogStatus !== 'idle') return
    void loadCatalog()
  }, [tab, catalogStatus, loadCatalog])

  // Same lazy policy for the flower snapshot: only the 攻略 tab needs it.
  useEffect(() => {
    if (tab !== 'guide' || flowersStatus !== 'idle') return
    void loadFlowers()
  }, [tab, flowersStatus, loadFlowers])

  // 攻略 tab 第一次打开时顺带取赚大钱快照。失败后停在错误卡上等用户重试，
  // 所以 error 非空时不再自动触发，避免 effect 变成无限重试。
  useEffect(() => {
    if (tab !== 'guide' || money !== null || moneyBusy || moneyError !== '') return
    void loadMoney()
  }, [tab, money, moneyBusy, moneyError, loadMoney])

  const progress = useMemo<CodexProgress | undefined>(() => {
    if (catalog === null || archive?.codex == null) return undefined
    const matched = matchCodexProgress(archive.codex.categories, catalog.categories)
    return Object.keys(matched.byCategoryId).length === 0 ? undefined : matched.byCategoryId
  }, [archive, catalog])

  const handleBound = useCallback(
    (_next: AccountView) => {
      void loadArchive()
    },
    [loadArchive],
  )

  async function logout(): Promise<void> {
    setBusy(true)
    await api.logout()
    setBusy(false)
    setArchive(null)
    setStatus('unbound')
  }

  return (
    <div className="pp-root">
      <PanelStyles />
      <style>{PANEL_TAB_STYLES}</style>
      <div className="pp-stars" />
      <div className="pp-glow" />

      <div className="pp-top">
        <img className="pp-logo" src={LOGO_DATA_URL} alt="星布谷地" />
        <div className="pp-tabs" role="tablist" aria-label="星布谷地面板">
          {TABS.map((entry, index) => (
            <button
              key={entry.tab}
              id={`pp-tab-${entry.tab}`}
              type="button"
              role="tab"
              aria-controls={`pp-pane-${entry.tab}`}
              aria-selected={tab === entry.tab}
              className="pp-tab"
              data-active={tab === entry.tab ? 'true' : 'false'}
              onClick={() => selectWorkshopTab(entry.tab, 'click')}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <div className="pp-top-actions">
          {tab === 'codex' ? (
            <button
              type="button"
              className="pp-iconbtn"
              title="刷新图鉴"
              disabled={catalogStatus === 'loading'}
              onClick={() => void loadCatalog(true)}
            >
              ↻
            </button>
          ) : null}
          {tab === 'archive' && status === 'ready' && archive !== null ? (
            <button
              type="button"
              className="pp-iconbtn"
              title="刷新档案"
              disabled={busy}
              onClick={() => void loadArchive()}
            >
              ↻
            </button>
          ) : null}
          {tab === 'archive' && (status === 'ready' || status === 'unbound') ? (
            <button
              type="button"
              className="pp-iconbtn"
              title={status === 'ready' ? '解除绑定' : '重新检查'}
              onClick={() => void logout()}
            >
              {status === 'ready' ? '⏻' : '↺'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Notices belong to the whole panel: outside the tab switcher and every
          pane, so archive/codex/guide and any binding state show them alike. */}
      <AssistantNotice />

      <div className="pp-panes">
        <div id="pp-pane-archive" role="tabpanel" aria-labelledby="pp-tab-archive" className="pp-pane" hidden={tab !== 'archive'}>
          <div className={status === 'unbound' ? 'pp-scroll pp-scroll-center' : 'pp-scroll'}>
            {status === 'checking' ? <Spinner /> : null}

            {status === 'unbound' ? <BindView onBound={handleBound} /> : null}

            {status === 'ready' && archive !== null ? (
              <Archive archive={archive} busy={busy} onRefresh={() => void loadArchive()} onLogout={() => void logout()} />
            ) : null}

            {status === 'failed' ? (
              <div className="pp-card pp-card-pad pp-fade">
                <div className="pp-bind-title">暂时读不到档案</div>
                <div className="pp-muted" style={{ margin: '8px 0 14px' }}>
                  {error}
                </div>
                <button type="button" className="pp-btn" onClick={() => void loadArchive()}>
                  重试
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div id="pp-pane-codex" role="tabpanel" aria-labelledby="pp-tab-codex" className="pp-pane" hidden={tab !== 'codex'}>
          {catalog !== null ? (
            <CodexView
              catalog={catalog}
              progress={progress}
              onExit={() => selectWorkshopTab('archive', 'click')}
            />
          ) : null}

          {catalog === null && (catalogStatus === 'idle' || catalogStatus === 'loading') ? <Spinner /> : null}

          {catalogStatus === 'failed' ? (
            <div className="pp-scroll">
              <div className="pp-card pp-card-pad pp-fade">
                <div className="pp-bind-title">图鉴暂时打不开</div>
                <div className="pp-muted" style={{ margin: '8px 0 14px' }}>
                  {catalogError}
                </div>
                <button type="button" className="pp-btn" onClick={() => void loadCatalog(true)}>
                  重试
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div id="pp-pane-guide" role="tabpanel" aria-labelledby="pp-tab-guide" className="pp-pane" hidden={tab !== 'guide'}>
          {flowers !== null ? (
            <GuideFlow
              flowers={flowers}
              fishing={fishing}
              fishingBusy={fishingBusy}
              fishingError={fishingError}
              money={money}
              moneyBusy={moneyBusy}
              moneyError={moneyError}
              starsea={starsea}
              starseaBusy={starseaBusy}
              starseaError={starseaError}
              onRequestFishing={() => {
                if (fishing === null) void loadFishing(false)
              }}
              onRetryFishing={() => void loadFishing(true)}
              onRequestMoney={() => {
                if (money === null) void loadMoney(false)
              }}
              onRetryMoney={() => void loadMoney(true)}
              onRequestStarsea={() => {
                writeClientLog('info', 'starsea.open', { cached: starsea != null })
                if (starsea === null) void loadStarsea(false)
              }}
              onRetryStarsea={() => void loadStarsea(true)}
            />
          ) : null}

          {flowers === null && (flowersStatus === 'idle' || flowersStatus === 'loading') ? <Spinner /> : null}

          {flowersStatus === 'failed' ? (
            <div className="pp-scroll">
              <div className="pp-card pp-card-pad pp-fade">
                <div className="pp-bind-title">攻略暂时打不开</div>
                <div className="pp-muted" style={{ margin: '8px 0 14px' }}>
                  {flowersError}
                </div>
                <button type="button" className="pp-btn" onClick={() => void loadFlowers(true)}>
                  重试
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div id="pp-pane-online" role="tabpanel" aria-labelledby="pp-tab-online" className="pp-pane" hidden={tab !== 'online'}>
          <MarketView
            active={tab === 'online'}
            onOpenProfile={() => selectWorkshopTab('archive', 'click')}
          />
        </div>

        <div id="pp-pane-workshop" role="tabpanel" aria-labelledby="pp-tab-workshop" className="pp-pane" hidden={tab !== 'workshop'}>
          {workshopVisited || tab === 'workshop' ? <WorkshopPane sessionId={sessionId} /> : null}
        </div>
      </div>
    </div>
  )
}

const PANEL_TAB_STYLES = `
.pp-tabs{display:flex;align-items:center;gap:2px;margin-left:10px;padding:2px;border-radius:99px;
  background:rgba(18,35,60,.38);border:1px solid rgba(211,188,142,.45);}
.pp-tab{appearance:none;border:0;background:transparent;color:rgba(251,243,226,.72);
  font:inherit;font-size:11.5px;line-height:1;letter-spacing:.6px;padding:6px 11px;border-radius:99px;cursor:pointer;
  white-space:nowrap;
  transition:background .18s ease,color .18s ease;}
.pp-tab:hover{color:#FBF3E2;}
.pp-tab[data-active="true"]{background:rgba(245,200,75,.14);color:#FBF3E2;font-weight:700;
  box-shadow:inset 0 0 0 1.5px #F5C84B;}
[data-petit-planet-assistant-notice]{flex:0 0 auto;margin:0 12px;}
[data-petit-planet-assistant-notice]:empty{display:none;}
.pp-panes{display:flex;flex:1;min-height:0;flex-direction:column;}
.pp-pane{display:flex;flex:1;min-height:0;flex-direction:column;}
.pp-pane[hidden]{display:none;}
/* A module view inside a pane must be a bounded flex child; otherwise its
   100%-height root resolves against auto height and the page cannot scroll. */
.pp-pane > .pp-flower-root{flex:1 1 auto;height:auto;min-height:0;}
`
