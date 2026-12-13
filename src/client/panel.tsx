/**
 * Panel shell: one state machine over "checking / unbound / ready / failed",
 * with the header actions that belong to the whole page rather than a section.
 */

import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { api } from './api.js'
import type { AccountView, ArchiveView } from './api.js'
import { Archive } from './archive-view.js'
import { BindView } from './bind-view.js'
import { LOGO_DATA_URL } from './assets.js'
import { PanelStyles, Spinner } from './theme.js'

type Status = 'checking' | 'unbound' | 'ready' | 'failed'

export interface PanelProps {
  sessionId?: string
}

export function Panel({}: PanelProps): ReactNode {
  const [status, setStatus] = useState<Status>('checking')
  const [archive, setArchive] = useState<ArchiveView | null>(null)
  const [account, setAccount] = useState<AccountView | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadArchive = useCallback(async () => {
    setBusy(true)
    const result = await api.archive()
    setBusy(false)
    if (!result.ok) {
      if (result.error.kind === 'auth') {
        setStatus('unbound')
        setAccount(null)
        setArchive(null)
        return
      }
      setError(result.error.message)
      setStatus('failed')
      return
    }
    setArchive(result.archive)
    setAccount(result.archive.account)
    setStatus('ready')
  }, [])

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
      setAccount(result.account ?? null)
      await loadArchive()
    })()
    return () => {
      cancelled = true
    }
  }, [loadArchive])

  const handleBound = useCallback(
    (next: AccountView) => {
      setAccount(next)
      void loadArchive()
    },
    [loadArchive],
  )

  async function logout(): Promise<void> {
    setBusy(true)
    await api.logout()
    setBusy(false)
    setAccount(null)
    setArchive(null)
    setStatus('unbound')
  }

  return (
    <div className="pp-root">
      <PanelStyles />
      <div className="pp-stars" />
      <div className="pp-glow" />
      <div className="pp-top">
        <img className="pp-logo" src={LOGO_DATA_URL} alt="星布谷地" />
        <span className="pp-top-title">档案</span>
        <div className="pp-top-actions">
          {status === 'ready' && archive !== null ? (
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
          {status === 'ready' || status === 'unbound' ? (
            <button type="button" className="pp-iconbtn" title={status === 'ready' ? '解除绑定' : '重新检查'} onClick={() => void logout()}>
              {status === 'ready' ? '⏻' : '↺'}
            </button>
          ) : null}
        </div>
      </div>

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

        {status === 'ready' && account === null ? null : null}
      </div>
    </div>
  )
}
