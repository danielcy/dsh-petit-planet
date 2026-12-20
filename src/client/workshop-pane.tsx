/**
 * 【工坊】 inner pane: the iframe shell and notice bar.
 *
 * The pane is created lazily by the panel the first time the workshop tab is
 * selected (or an auto-open request arrives) and then stays mounted so hiding
 * the pane never reloads the map. The page owns all editing; this shell only
 * acquires the page URL/token, relays the busy state and asks for a fresh
 * entry when the page reports that its token is no longer valid.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSyncExternalStore } from 'react'

import { writeClientLog } from './log.js'
import { Spinner } from './theme.js'
import { requestWorkshopEntry } from './workshop-api.js'
import {
  getWorkshopState,
  subscribeWorkshopState,
  WORKSHOP_BUSY_TEXT,
  WORKSHOP_NOTICE_TEXT,
  WORKSHOP_OCCUPIED_TEXT,
  WORKSHOP_PLUGIN_MISSING_TEXT,
  WORKSHOP_SAME_SESSION_IN_USE_TEXT,
  WORKSHOP_VERSION_MISMATCH_TEXT,
} from './workshop-state.js'

export interface WorkshopPaneProps {
  sessionId?: string
}

type Phase = 'loading' | 'ready' | 'error' | 'plugin_missing' | 'occupied' | 'in_use' | 'version_mismatch'

const WORKSHOP_PANE_STYLES = `
.pp-workshop-root{display:flex;flex:1;min-height:0;flex-direction:column;gap:8px;padding:0 12px 12px;}
.pp-workshop-notice{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border-radius:10px;
  background:rgba(18,35,60,.42);border:1px solid rgba(211,188,142,.42);color:#FBF3E2;font-size:11.5px;line-height:1.5;}
.pp-workshop-notice-busy{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:99px;
  background:rgba(245,200,75,.16);color:#F5C84B;font-weight:700;}
.pp-workshop-body{position:relative;display:flex;flex:1;min-height:0;flex-direction:column;}
.pp-workshop-body iframe{flex:1;width:100%;height:100%;min-height:0;border:0;border-radius:12px;background:#0f1c30;}
.pp-workshop-loading{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;}
.pp-workshop-card{display:flex;flex:1;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:10px;padding:24px;}
.pp-workshop-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:10px;
  background:rgba(245,200,75,.12);border:1px solid rgba(245,200,75,.4);color:#FBF3E2;font-size:12px;}
`

export function WorkshopPane({ sessionId }: WorkshopPaneProps): ReactNode {
  const store = useSyncExternalStore(subscribeWorkshopState, getWorkshopState, getWorkshopState)

  const [phase, setPhase] = useState<Phase>('loading')
  const [src, setSrc] = useState<string | null>(null)
  const [readySession, setReadySession] = useState<string | null>(null)
  const [srcKey, setSrcKey] = useState(0)
  const [errorText, setErrorText] = useState('')
  const [frameLoaded, setFrameLoaded] = useState(false)
  const [keepFrame, setKeepFrame] = useState(false)

  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const mountedRef = useRef(true)
  const entrySeq = useRef(0)
  const lastStateKeyRef = useRef('')
  const lastMountKeyRef = useRef('')

  const activeRequest = store.activeRequest
  const effectiveSession =
    (typeof sessionId === 'string' && sessionId.length > 0 ? sessionId : undefined) ??
    activeRequest?.sessionId ??
    store.sessionId ??
    null

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      entrySeq.current += 1
    }
  }, [])

  const loadEntry = useCallback(
    async (targetSession: string): Promise<void> => {
      const seq = entrySeq.current + 1
      entrySeq.current = seq
      setErrorText('')
      setKeepFrame(false)
      setPhase('loading')
      const result = await requestWorkshopEntry(targetSession)
      if (!mountedRef.current || entrySeq.current !== seq) return
      writeClientLog(result.ok ? 'info' : 'warn', 'workshop.entry.requested', {
        sessionId: targetSession,
        status: result.status,
      })
      if (!result.ok) {
        setKeepFrame(false)
        if (result.kind === 'plugin_missing') {
          setPhase('plugin_missing')
          return
        }
        setErrorText(result.message ?? '工坊暂时打不开，请稍后重试')
        setPhase('error')
        return
      }
      // A newer poll may have reported that another session still owns the
      // page, or that the plugin went away while the entry was in flight.
      const latest = getWorkshopState()
      if (latest.pollState.occupiedByOther) {
        setKeepFrame(false)
        setPhase('occupied')
        return
      }
      if (latest.pollMissing) {
        setKeepFrame(false)
        setPhase('plugin_missing')
        return
      }
      setSrc(result.url)
      setSrcKey((key) => key + 1)
      setReadySession(targetSession)
      setFrameLoaded(false)
      if (latest.pollError) {
        // The entry worked, but polling is currently failing: keep the page
        // mounted and show a retryable connection banner instead of dropping it.
        setErrorText('工坊连接暂时中断，请稍后重试')
        setKeepFrame(true)
        setPhase('error')
        return
      }
      setKeepFrame(false)
      setPhase('ready')
    },
    [],
  )

  // Decide what the pane shows from the shared state: supplied open URL first,
  // then plugin/occupancy state, then a fresh entry fetch for the session.
  useEffect(() => {
    if (store.pollMissing) {
      setKeepFrame(false)
      setPhase('plugin_missing')
      return
    }
    if (store.pollState.occupiedByOther) {
      setKeepFrame(false)
      setPhase('occupied')
      return
    }
    const liveFrame =
      src !== null &&
      readySession === effectiveSession &&
      (phase === 'ready' || (phase === 'error' && keepFrame))
    if (store.pollError) {
      setErrorText('工坊连接暂时中断，请稍后重试')
      setKeepFrame(liveFrame)
      setPhase('error')
      return
    }
    if (activeRequest !== null && activeRequest.sessionId === effectiveSession) {
      // A focus request only brings the existing page forward. It must never
      // fetch a new token or reset an already-ready iframe for that session.
      if (activeRequest.type === 'focus') {
        if (liveFrame) {
          setKeepFrame(false)
          setPhase('ready')
          return
        }
        // The host still has a live page holding this session's lease (another
        // window, or a pane remount). Loading an entry here would issue a new
        // token and replace that live lease, so stay in the occupied state and
        // let the pageConnected signal from polling reopen the pane once the
        // other page closes.
        if (store.pollState.pageConnected) {
          setKeepFrame(false)
          setPhase('in_use')
          return
        }
        setKeepFrame(false)
        if (effectiveSession !== null) void loadEntry(effectiveSession)
        return
      }
      if (activeRequest.url) {
        if (liveFrame && src === activeRequest.url) {
          setKeepFrame(false)
          setPhase('ready')
          return
        }
        setSrc(activeRequest.url)
        setSrcKey((key) => key + 1)
        setReadySession(activeRequest.sessionId)
        setFrameLoaded(false)
        setErrorText('')
        setKeepFrame(false)
        setPhase('ready')
        return
      }
    }
    if (liveFrame) {
      setKeepFrame(false)
      setPhase('ready')
      return
    }
    // A version mismatch is a terminal state until the user retries; never
    // silently refetch while it is showing.
    if (phase === 'version_mismatch') return
    if (effectiveSession !== null) {
      void loadEntry(effectiveSession)
      return
    }
    setPhase('loading')
  }, [
    activeRequest?.sessionId,
    activeRequest?.url,
    activeRequest?.type,
    effectiveSession,
    loadEntry,
    readySession,
    src,
    store.pollError,
    store.pollMissing,
    store.pollState.pageConnected,
    store.pollState.occupiedByOther,
  ])

  // Log state changes, including session changes and token re-keys.
  useEffect(() => {
    const key = `${effectiveSession ?? ''}:${phase}:${srcKey}`
    if (lastStateKeyRef.current === key) return
    lastStateKeyRef.current = key
    const level = phase === 'error' || phase === 'plugin_missing' ? 'warn' : 'info'
    writeClientLog(level, 'workshop.state', { kind: phase, sessionId: effectiveSession })
  }, [effectiveSession, phase, srcKey])

  // Log each iframe mount/re-key (new token or session), not only the first.
  useEffect(() => {
    if (phase !== 'ready' || src === null) return
    const key = `${effectiveSession ?? ''}:${srcKey}`
    if (lastMountKeyRef.current === key) return
    lastMountKeyRef.current = key
    writeClientLog('info', 'workshop.iframe.mount', { sessionId: effectiveSession, lazy: true })
  }, [effectiveSession, phase, src, srcKey])

  useEffect(() => {
    setFrameLoaded(false)
  }, [src, srcKey])

  // React does not wire onError for <iframe>, so listen natively on the frame.
  useEffect(() => {
    const frame = iframeRef.current
    if (frame === null) return
    const onError = (): void => {
      setKeepFrame(false)
      setErrorText('工坊页面加载失败，请重试')
      setPhase('error')
    }
    frame.addEventListener('error', onError)
    return () => frame.removeEventListener('error', onError)
  }, [effectiveSession, phase, readySession, src, srcKey])

  // The page asks for a fresh entry when its token is rejected (401) or when
  // it detects a protocol mismatch.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onMessage = (event: MessageEvent): void => {
      const frame = iframeRef.current
      const frameWindow = frame?.contentWindow ?? null
      if (event.origin !== window.location.origin) return
      if (frameWindow === null || event.source !== frameWindow) return
      const data: unknown = event.data
      if (typeof data !== 'object' || data === null) return
      const record = data as { type?: unknown; sessionId?: unknown }
      if (record.type === 'petit-workshop:version-mismatch') {
        setKeepFrame(false)
        setPhase('version_mismatch')
        return
      }
      if (record.type !== 'petit-workshop:need-entry') return
      const msgSession =
        typeof record.sessionId === 'string' && record.sessionId.length > 0
          ? record.sessionId
          : effectiveSession
      if (msgSession === null || effectiveSession === null || msgSession !== effectiveSession) return
      writeClientLog('info', 'workshop.iframe.need_entry', { sessionId: msgSession })
      void loadEntry(msgSession)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [effectiveSession, loadEntry])

  function retry(): void {
    if (effectiveSession === null) {
      setPhase('loading')
      return
    }
    if (
      phase === 'in_use' &&
      store.pollState.pageConnected &&
      store.activeRequest?.type === 'focus' &&
      store.activeRequest.sessionId === effectiveSession
    ) {
      // Still held by another live page; fetching an entry would replace its lease.
      setPhase('in_use')
      return
    }
    void loadEntry(effectiveSession)
  }

  const noticeBusy = store.notice.busy
  const liveFrame =
    src !== null &&
    readySession === effectiveSession &&
    (phase === 'ready' || (phase === 'error' && keepFrame))

  return (
    <div className="pp-workshop-root">
      <style>{WORKSHOP_PANE_STYLES}</style>
      <div className="pp-workshop-notice" role="status" aria-live="polite" aria-atomic="true">
        <span>{WORKSHOP_NOTICE_TEXT}</span>
        {noticeBusy ? <span className="pp-workshop-notice-busy">{WORKSHOP_BUSY_TEXT}</span> : null}
      </div>
      <div className="pp-workshop-body">
        {phase === 'loading' ? (
          <div className="pp-scroll pp-scroll-center">
            <Spinner />
          </div>
        ) : null}

        {phase === 'error' && !liveFrame ? (
          <div className="pp-workshop-card">
            <div className="pp-bind-title">工坊暂时打不开</div>
            <div className="pp-muted">{errorText}</div>
            <button type="button" className="pp-btn" onClick={retry}>
              重试
            </button>
          </div>
        ) : null}

        {phase === 'error' && liveFrame ? (
          <div className="pp-workshop-banner" role="alert">
            <span>{errorText || '工坊连接暂时中断，请稍后重试'}</span>
            <button type="button" className="pp-btn" onClick={retry}>
              重试
            </button>
          </div>
        ) : null}

        {phase === 'plugin_missing' ? (
          <div className="pp-workshop-card">
            <div className="pp-bind-title">工坊不可用</div>
            <div className="pp-muted">{WORKSHOP_PLUGIN_MISSING_TEXT}</div>
            <button type="button" className="pp-btn" onClick={retry}>
              重试
            </button>
          </div>
        ) : null}

        {phase === 'occupied' ? (
          <div className="pp-workshop-card">
            <div className="pp-bind-title">工坊正在使用中</div>
            <div className="pp-muted">{WORKSHOP_OCCUPIED_TEXT}</div>
            <button type="button" className="pp-btn" onClick={retry}>
              重试
            </button>
          </div>
        ) : null}

        {phase === 'in_use' ? (
          <div className="pp-workshop-card">
            <div className="pp-bind-title">工坊正在使用中</div>
            <div className="pp-muted">{WORKSHOP_SAME_SESSION_IN_USE_TEXT}</div>
            <button type="button" className="pp-btn" onClick={retry}>
              重试
            </button>
          </div>
        ) : null}

        {phase === 'version_mismatch' ? (
          <div className="pp-workshop-card">
            <div className="pp-bind-title">工坊版本不匹配</div>
            <div className="pp-muted">{WORKSHOP_VERSION_MISMATCH_TEXT}</div>
            <button type="button" className="pp-btn" onClick={retry}>
              重试
            </button>
          </div>
        ) : null}

        {liveFrame && src !== null ? (
          <>
            <iframe
              key={srcKey}
              ref={iframeRef}
              title="谷地工坊"
              src={src}
              sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
              referrerPolicy="same-origin"
              onLoad={() => setFrameLoaded(true)}
            />
            {!frameLoaded && phase === 'ready' ? (
              <div className="pp-workshop-loading">
                <Spinner />
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}
