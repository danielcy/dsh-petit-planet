/**
 * Archive view: identity first, then collection progress, then companions.
 * Sections are independent — a missing section renders as a note, never as a
 * blank panel or a zero that would read as real data.
 */

import type { ReactNode } from 'react'

import type { ArchiveView } from './api.js'
import { initialOf, SectionTitle } from './theme.js'

export interface ArchiveViewProps {
  archive: ArchiveView
  busy: boolean
  onRefresh: () => void
  onLogout: () => void
}

function num(value: number | undefined): string {
  return value === undefined ? '—' : String(value)
}

export function Archive({ archive, busy, onRefresh, onLogout }: ArchiveViewProps): ReactNode {
  const { account, companions, codex, card, degraded } = archive
  const housing = card?.stats.find(item => item.label.includes('房屋'))
  const metrics: Array<{ label: string; value: string; suffix?: string }> = [
    { label: '入住天数', value: num(account.loginDays), suffix: '天' },
    { label: '露卡树', value: num(account.treeLevel), suffix: '级' },
    { label: '友邻', value: num(companions.count), suffix: '位' },
  ]
  if (housing !== undefined) metrics.push({ label: '房屋评分', value: housing.value })

  const shownLabels = new Set(metrics.map(item => item.label))
  const extraCardStats = card === null ? [] : card.stats.filter(item => !shownLabels.has(item.label))

  const degradedOf = (section: string) => degraded.find(item => item.section === section)

  return (
    <div className="pp-fade">
      <div className="pp-card pp-hero">
        {account.avatarUrl === undefined ? (
          <div className="pp-avatar pp-avatar-fallback">{initialOf(account.nickname)}</div>
        ) : (
          <img className="pp-avatar" src={account.avatarUrl} alt="" referrerPolicy="no-referrer" />
        )}
        <div className="pp-hero-main">
          <div className="pp-name">{account.nickname ?? '星布谷地旅行者'}</div>
          <div className="pp-sub">
            {account.planetName === undefined ? null : <span className="pp-pill gold">{account.planetName}</span>}
            {account.galaxyName === undefined ? null : <span className="pp-pill">星系 · {account.galaxyName}</span>}
            {account.regionName === undefined ? null : <span className="pp-pill sky">{account.regionName}</span>}
          </div>
          <div className="pp-uid">UID {account.uid}</div>
        </div>
      </div>

      <div className="pp-card">
        <div className="pp-stats">
          {metrics.map(item => (
            <div className="pp-stat" key={item.label}>
              <div className="pp-stat-label">{item.label}</div>
              <div className="pp-stat-value">
                {item.value}
                {item.suffix !== undefined && item.value !== '—' ? <small>{item.suffix}</small> : null}
              </div>
            </div>
          ))}
        </div>
        <div className="pp-row" style={{ justifyContent: 'flex-end', padding: '0 16px 12px', gap: 8 }}>
          <button type="button" className="pp-link" onClick={onRefresh} disabled={busy}>
            {busy ? '刷新中…' : '刷新档案'}
          </button>
          <button type="button" className="pp-link" onClick={onLogout}>
            解除绑定
          </button>
        </div>
      </div>

      {codex === null ? (
        <div className="pp-card pp-card-pad">
          <SectionTitle title="万象收藏" />
          <div className="pp-muted" style={{ color: '#7A6550' }}>
            {degradedOf('index')?.message ?? '暂时读不到收藏进度。'}
          </div>
        </div>
      ) : (
        <div className="pp-card">
          <div className="pp-codex-score">
            <div>
              <div className="pp-stat-label">万象收藏</div>
              <div className="pp-codex-num">
                {num(codex.score)}
                <small>分</small>
              </div>
            </div>
            <div className="pp-codex-meta">
              {codex.cur !== undefined && codex.total !== undefined ? (
                <>
                  已收录 {codex.cur} / {codex.total}
                  <br />
                  完成度 {codex.percent ?? Math.round((codex.cur / Math.max(codex.total, 1)) * 100)}%
                </>
              ) : (
                '收藏进度尚未公开'
              )}
            </div>
          </div>
          <div className="pp-bars">
            {codex.categories.map(category => {
              const percent =
                category.cur !== undefined && category.total !== undefined && category.total > 0
                  ? Math.min(100, Math.round((category.cur / category.total) * 100))
                  : undefined
              return (
                <div className="pp-bar-row" key={category.name}>
                  <span className="pp-bar-name">{category.name}</span>
                  <span className="pp-bar-num">
                    {category.cur ?? '—'} / {category.total ?? '—'}
                  </span>
                  <div className="pp-bar-track">
                    <div className="pp-bar-fill" style={{ width: `${percent ?? 0}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="pp-card pp-card-pad">
        <SectionTitle title="奇季友邻" note={companions.count === undefined ? undefined : `共 ${companions.count} 位`} />
        {companions.items.length === 0 ? (
          <div className="pp-muted" style={{ color: '#7A6550' }}>
            {degradedOf('index')?.message ?? '还没有遇见的友邻。'}
          </div>
        ) : (
          <div className="pp-chips">
            {companions.items.map(item => (
              <span className="pp-chip" key={item.id === '' ? String(item.name) : item.id}>
                <span className="pp-chip-initial">
                  {item.icon === undefined ? (
                    initialOf(item.name)
                  ) : (
                    <img src={item.icon} alt="" referrerPolicy="no-referrer" />
                  )}
                </span>
                {item.name ?? '神秘友邻'}
                {item.level === undefined ? null : <span className="pp-chip-lv">好感 {item.level}</span>}
              </span>
            ))}
            {companions.count !== undefined && companions.count > companions.items.length ? (
              <span className="pp-chip more">+{companions.count - companions.items.length}</span>
            ) : null}
          </div>
        )}
      </div>

      {card !== null && extraCardStats.length > 0 ? (
        <div className="pp-card pp-card-pad">
          <SectionTitle title="战绩卡" note={card.level === undefined ? undefined : `等级 ${card.level}`} />
          <div className="pp-cardgrid">
            {extraCardStats.map(item => (
              <div className="pp-mini" key={item.label}>
                <div className="pp-mini-label">{item.label}</div>
                <div className="pp-mini-value">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {degraded.length > 0 ? (
        <div className="pp-card pp-card-pad">
          <div className="pp-notice">
            <span>◔</span>
            <span>{degraded.map(item => item.message).join('；')}</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
