/**
 * Binding view: QR first, manual cookie as the fallback. The QR session is
 * polled here rather than on the host so an abandoned panel stops polling by
 * simply unmounting.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { api } from './api.js'
import type { AccountView, QrLogin } from './api.js'
import { LOGO_DATA_URL } from './assets.js'
import { Spinner } from './theme.js'

const POLL_MS = 1600

export interface BindViewProps {
  onBound: (account: AccountView) => void
}

export function BindView({ onBound }: BindViewProps): ReactNode {
  const [qr, setQr] = useState<QrLogin | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'scanned' | 'expired' | 'error'>('loading')
  const [message, setMessage] = useState('')
  const [showCookie, setShowCookie] = useState(false)
  const [cookie, setCookie] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cookieError, setCookieError] = useState('')
  const ticketRef = useRef<string>('')
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const start = useCallback(async () => {
    setPhase('loading')
    setMessage('')
    const result = await api.qrCreate()
    if (!mounted.current) return
    if (!result.ok) {
      setPhase('error')
      setMessage(result.error.message)
      return
    }
    ticketRef.current = result.ticket
    setQr(result)
    setPhase('ready')
  }, [])

  useEffect(() => {
    void start()
  }, [start])

  useEffect(() => {
    if (phase !== 'ready' && phase !== 'scanned') return
    let cancelled = false
    const timer = setInterval(async () => {
      const ticket = ticketRef.current
      if (ticket === '') return
      const result = await api.qrPoll(ticket)
      if (cancelled || !mounted.current) return
      if (!result.ok) {
        setPhase('error')
        setMessage(result.error.message)
        return
      }
      if (result.state === 'confirmed') {
        if (result.account) onBound(result.account)
        return
      }
      if (result.state === 'scanned') {
        setPhase('scanned')
        setMessage('已扫码，请在手机上确认登录')
        return
      }
      if (result.state === 'expired') {
        setPhase('expired')
        setMessage(result.message ?? '二维码已过期')
        return
      }
      if (result.state === 'error') {
        setPhase('error')
        setMessage(result.message ?? '登录失败，请重试')
      }
    }, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [phase, onBound])

  async function submitCookie(): Promise<void> {
    if (submitting) return
    if (cookie.trim() === '') {
      setCookieError('请粘贴包含 ltuid 与 ltoken 的 Cookie')
      return
    }
    setSubmitting(true)
    setCookieError('')
    const result = await api.bindCookie(cookie.trim())
    setSubmitting(false)
    if (!mounted.current) return
    if (!result.ok) {
      setCookieError(result.error.message)
      return
    }
    onBound(result.account)
  }

  if (phase === 'loading' && qr === null) return <Spinner />

  const dim = phase === 'expired' || phase === 'error'
  const veilLabel = phase === 'expired' ? '已过期，点击刷新' : phase === 'error' ? '出错了，点击重试' : ''
  const statusTone = phase === 'scanned' ? 'ok' : phase === 'error' || phase === 'expired' ? 'bad' : undefined

  return (
    <div className="pp-bind-wrap pp-fade">
    <div className="pp-card pp-bind">
      <div className="pp-bind-title">用米游社扫一扫</div>
      <div className="pp-bind-sub">
        打开米游社 App 右上角的扫一扫，确认后即可读取你在星布谷地的档案。
      </div>

      <div
        className="pp-qr-wrap pp-qr-veil"
        data-dim={dim}
        data-label={veilLabel}
        onClick={dim ? () => void start() : undefined}
        style={dim ? { cursor: 'pointer' } : undefined}
      >
        {qr === null ? <div className="pp-qr" /> : <img className="pp-qr" src={qr.qrDataUrl} alt="米游社登录二维码" />}
      </div>

      <div className="pp-bind-status" data-tone={statusTone}>
        {message !== '' ? message : phase === 'ready' ? '等待扫码…' : '正在生成二维码…'}
      </div>

      {dim || phase === 'scanned' ? (
        <div className="pp-row" style={{ justifyContent: 'center' }}>
          <button type="button" className="pp-btn" onClick={() => void start()} disabled={phase === 'loading'}>
            {dim ? '重新生成二维码' : '换一张二维码'}
          </button>
        </div>
      ) : null}

      <div style={{ marginTop: 14 }}>
        <button type="button" className="pp-link" onClick={() => setShowCookie(value => !value)}>
          {showCookie ? '收起手动绑定' : '扫码不方便？手动填写 Cookie'}
        </button>
      </div>

      {showCookie ? (
        <div className="pp-cookie pp-fade">
          <textarea
            className="pp-textarea"
            placeholder="粘贴浏览器里 www.miyoushe.com 的 Cookie，需要包含 ltuid 与 ltoken"
            value={cookie}
            onChange={event => setCookie(event.target.value)}
            spellCheck={false}
          />
          {cookieError === '' ? null : <div className="pp-error">{cookieError}</div>}
          <div className="pp-row">
            <button type="button" className="pp-btn" disabled={submitting} onClick={() => void submitCookie()}>
              {submitting ? '验证中…' : '验证并绑定'}
            </button>
            <span className="pp-muted" style={{ fontSize: 11 }}>
              Cookie 只保存在本机 DSH 凭据里
            </span>
          </div>
        </div>
      ) : null}
    </div>
    <div className="pp-bind-foot">
      <img src={LOGO_DATA_URL} alt="星布谷地" />
      <p>在星球上，慢慢生活</p>
    </div>
    </div>
  )
}
