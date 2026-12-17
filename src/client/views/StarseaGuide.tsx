/**
 * 「星海旅行」 single-page guide.
 *
 * Renders the snapshot assembled by the host: rules sections from
 * `guide.sections`, the daily / per-trip checklist, and an interactive
 * zone → island → state query. Everything shown comes from the snapshot; the
 * query never invents items and never links out to item detail pages.
 */

import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'

import {
  STATE_IDS,
  buildIslandView,
  buildZoneView,
  defaultSelection,
  nextSelection,
} from '../../shared/starsea-query.js'
import { writeClientLog } from '../log.js'
import { StarseaStyles } from './starsea-styles.js'
import type {
  StarseaConflict,
  StarseaIsland,
  StarseaMechanism,
  StarseaRate,
  StarseaSnapshot,
  StarseaState,
  StarseaZone,
} from './starsea-styles.js'

/** Anchors in fixed reading order; ids double as section anchors. */
const ANCHORS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'unlock', label: '准备' },
  { id: 'states', label: '登岛' },
  { id: 'vitality', label: '生息值' },
  { id: 'drift', label: '收获' },
  { id: 'companions', label: '友邻' },
  { id: 'gates', label: '星门' },
  { id: 'islands', label: '星屿产出' },
]

const RULE_SECTION_IDS = ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates'] as const

export interface StarseaInitialSelection {
  zoneId?: string
  islandId?: string
  stateId?: string
}

export interface StarseaGuideProps {
  starsea: StarseaSnapshot
  onBack?: () => void
  initialSelection?: StarseaInitialSelection
}

interface Selection {
  zoneId: string
  islandId: string
  stateId: string
}

interface IslandViewItem {
  name: string
  category: string
  added?: boolean
}

interface IslandView {
  zone: StarseaZone
  island: StarseaIsland
  stateId: string
  state: StarseaState
  groups: Array<{ category: string; items: IslandViewItem[] }>
  hasAdditions: boolean
  emptyAdditionText: string
}

interface ZoneView {
  zone: StarseaZone
  rate: StarseaRate | null
  conflicts: StarseaConflict[]
  islands: StarseaIsland[]
}

function asSelection(value: unknown): Selection | null {
  if (value == null || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.zoneId !== 'string' || typeof record.islandId !== 'string' || typeof record.stateId !== 'string') {
    return null
  }
  return { zoneId: record.zoneId, islandId: record.islandId, stateId: record.stateId }
}

function resolveInitialSelection(
  starsea: StarseaSnapshot,
  initial: StarseaInitialSelection | undefined,
): Selection | null {
  const base = asSelection(defaultSelection(starsea))
  if (!base) return null
  if (
    !initial ||
    (initial.zoneId === undefined && initial.islandId === undefined && initial.stateId === undefined)
  ) {
    return base
  }
  return asSelection(nextSelection(starsea, base, initial)) ?? base
}

export function StarseaBackButton({ onBack }: { onBack?: () => void }): ReactNode {
  return (
    <button
      type="button"
      className="pp-starsea-back"
      data-starsea-back="true"
      aria-label="返回攻略"
      onClick={onBack}
    >
      ‹ 攻略
    </button>
  )
}

/** Shared head for the full page and the shell (loading / error) states. */
export function StarseaHead({ onBack }: { onBack?: () => void }): ReactNode {
  return (
    <div className="pp-starsea-head" data-starsea-head="true">
      {onBack ? <StarseaBackButton onBack={onBack} /> : null}
      <div className="pp-starsea-heading">
        <h2 className="pp-starsea-title">星海旅行</h2>
        <span className="pp-starsea-sub">登岛状态、三档产出与出行清单。</span>
      </div>
      <span className="pp-starsea-head-chip">星海</span>
    </div>
  )
}

export function StarseaGuide(props: StarseaGuideProps): ReactNode {
  const { starsea, onBack } = props
  const [selection, setSelection] = useState<Selection | null>(() =>
    resolveInitialSelection(starsea, props.initialSelection),
  )

  const goBack = useCallback(() => {
    writeClientLog('info', 'starsea.back', {})
    onBack?.()
  }, [onBack])

  const patchSelection = useCallback(
    (kind: 'zone' | 'island' | 'state', patch: StarseaInitialSelection) => {
      if (!selection) return
      const next = asSelection(nextSelection(starsea, selection, patch))
      if (!next) return
      const from = kind === 'zone' ? selection.zoneId : kind === 'island' ? selection.islandId : selection.stateId
      const to = kind === 'zone' ? next.zoneId : kind === 'island' ? next.islandId : next.stateId
      if (from !== to) writeClientLog('info', 'starsea.select', { kind, from, to })
      setSelection(next)
    },
    [selection, starsea],
  )

  const zoneView = selection ? (buildZoneView(starsea, selection.zoneId) as ZoneView | null) : null
  const view = selection ? (buildIslandView(starsea, selection) as IslandView | null) : null

  const rules = RULE_SECTION_IDS.map((id) => {
    const source = (starsea.guide?.sections ?? []).find((section) => section.id === id)
    return source ? { ...source, id } : null
  }).filter((section): section is NonNullable<typeof section> => section !== null)

  const checklist = starsea.guide?.checklist
  const generated = typeof starsea.generatedAt === 'string' ? starsea.generatedAt.slice(0, 10) : ''

  return (
    <div className="pp-starsea-root" data-starsea-root="true">
      <StarseaStyles />
      <StarseaHead onBack={goBack} />
      <nav className="pp-starsea-anchors" aria-label="星海旅行攻略分区">
        {ANCHORS.map((anchor) => (
          <a
            key={anchor.id}
            className="pp-starsea-anchor"
            href={`#pp-starsea-${anchor.id}`}
            data-starsea-anchor={anchor.id}
          >
            {anchor.label}
          </a>
        ))}
      </nav>
      <div className="pp-starsea-scroll">
        {rules.map((section, index) => (
          <section
            key={section.id}
            id={`pp-starsea-${section.id}`}
            className="pp-starsea-section"
            data-starsea-section={section.id}
          >
            <SectionHead index={`0${index + 1}`} title={section.title} summary={section.summary} />
            <ul className="pp-starsea-points">
              {(section.points ?? []).map((point, pointIndex) => (
                <li key={pointIndex} className="pp-starsea-point" data-starsea-point={pointIndex + 1}>
                  <span className="pp-starsea-point-text">{point.text}</span>
                  <PointMeta measured={point.measured} source={point.source} />
                </li>
              ))}
            </ul>
            {section.id === 'states' ? <StatesDetail starsea={starsea} /> : null}
          </section>
        ))}

        {checklist ? (
          <section id="pp-starsea-checklist" className="pp-starsea-section" data-starsea-section="checklist">
            <SectionHead index="清单" title="出行清单" summary="每天出发前看一眼；每次出行按清单逐项确认。" />
            <div className="pp-starsea-checklists">
              <ChecklistBlock id="daily" title="每日" items={checklist.daily ?? []} />
              <ChecklistBlock id="trip" title="每次出行" items={checklist.trip ?? []} />
            </div>
          </section>
        ) : null}

        <section id="pp-starsea-islands" className="pp-starsea-section" data-starsea-section="islands">
          <SectionHead
            index="07"
            title="星屿产出"
            summary="先选区域与星屿，再看普通 / 丰富 / 丰饶三档产出；追加物品单独标出。"
          />
          <div className="pp-starsea-query">
            {selection === null ? (
              <p className="pp-starsea-addition-empty">星屿数据还没整理好，先去别的分区看看吧。</p>
            ) : null}
            <div>
              <p className="pp-starsea-control-label">
                区域 <small>选择所在星海</small>
              </p>
              <div className="pp-starsea-zones">
                {(starsea.zones ?? []).map((zone) => (
                  <button
                    key={zone.id}
                    type="button"
                    className="pp-starsea-zone-btn"
                    data-starsea-zone={zone.id}
                    aria-pressed={selection?.zoneId === zone.id}
                    onClick={() => patchSelection('zone', { zoneId: zone.id })}
                  >
                    <span className="pp-starsea-zone-name">{zone.name}</span>
                    <span className="pp-starsea-zone-code">{zone.code}</span>
                  </button>
                ))}
              </div>
            </div>

            {zoneView ? (
              <>
                <ZoneCommon zone={zoneView.zone} />
                {zoneView.rate ? (
                  <RateBlock rate={zoneView.rate} conflicts={zoneView.conflicts} />
                ) : (
                  zoneView.conflicts.map((conflict, index) => (
                    <ConflictNote key={index} conflict={conflict} />
                  ))
                )}
              </>
            ) : null}

            <div>
              <p className="pp-starsea-control-label">
                星屿 <small>共 {zoneView?.islands.length ?? 0} 座</small>
              </p>
              <div className="pp-starsea-islands-grid">
                {(zoneView?.islands ?? []).map((island) => (
                  <button
                    key={island.id}
                    type="button"
                    className="pp-starsea-island-btn"
                    data-starsea-island={island.id}
                    aria-pressed={selection?.islandId === island.id}
                    onClick={() => patchSelection('island', { islandId: island.id })}
                  >
                    <span className="pp-starsea-island-no">{island.no}</span>
                    <span className="pp-starsea-island-name">{island.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {view?.island.unlockNote ? (
              <p className="pp-starsea-island-unlock" data-starsea-island-unlock="true">
                {view.island.unlockNote}
              </p>
            ) : null}

            <div>
              <p className="pp-starsea-control-label">
                登岛状态 <small>普通 / 丰富 / 丰饶</small>
              </p>
              <div className="pp-starsea-state-row" role="group" aria-label="登岛状态">
                {STATE_IDS.map((stateId) => {
                  const state = starsea.states?.[stateId]
                  const label = state?.label ?? stateId
                  return (
                    <button
                      key={stateId}
                      type="button"
                      className="pp-starsea-state-btn"
                      data-starsea-state={stateId}
                      aria-pressed={selection?.stateId === stateId}
                      onClick={() => patchSelection('state', { stateId })}
                    >
                      <span className="pp-starsea-state-btn-label">{label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {view ? <IslandResult view={view} /> : null}
          </div>
        </section>

        <footer className="pp-starsea-sources" data-starsea-section="sources">
          <div className="pp-starsea-disclaimer" data-starsea-disclaimer="true">
            社区整理，版本差异以游戏内为准
          </div>
          <p className="pp-starsea-source-note">{starsea.sourceNote}</p>
          <ul className="pp-starsea-source-list">
            {(starsea.sources ?? []).map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer noopener">
                  {source.label}
                </a>
                {source.date ? <span className="pp-starsea-source-date">{source.date}</span> : null}
              </li>
            ))}
          </ul>
          <p className="pp-starsea-meta">
            整理日期：<span data-starsea-generated-at={starsea.generatedAt}>{generated}</span> · 版本 v
            {starsea.version}
          </p>
        </footer>
      </div>
    </div>
  )
}

function SectionHead({ index, title, summary }: { index: string; title: string; summary?: string }): ReactNode {
  return (
    <header className="pp-starsea-section-head">
      <span className="pp-starsea-kicker">{index}</span>
      <h3 className="pp-starsea-section-title">{title}</h3>
      {summary ? <p className="pp-starsea-section-summary">{summary}</p> : null}
    </header>
  )
}

function PointMeta({ measured, source }: { measured?: boolean; source?: string }): ReactNode {
  if (!measured && !source) return null
  return (
    <span className="pp-starsea-point-meta">
      {measured ? <span className="pp-starsea-measured">实测</span> : null}
      {source ? <span className="pp-starsea-point-source">来源：{source}</span> : null}
    </span>
  )
}

function MechanismList({ items }: { items?: StarseaMechanism[] }): ReactNode {
  if (!items || items.length === 0) return null
  return (
    <ul className="pp-starsea-mechanism-list">
      {items.map((entry, index) => (
        <li key={index}>
          <span>{entry.text}</span>
          {entry.source ? <span className="pp-starsea-point-source">来源：{entry.source}</span> : null}
        </li>
      ))}
    </ul>
  )
}

function StateCard({ id, state }: { id: string; state: StarseaState }): ReactNode {
  return (
    <article className="pp-starsea-state-card" data-starsea-state-card={id}>
      <div className="pp-starsea-state-card-head">
        <h4 className="pp-starsea-state-name">
          {state.label}
          {state.fullLabel ? <span className="pp-starsea-state-full"> · {state.fullLabel}</span> : null}
        </h4>
        {state.badge ? <span className="pp-starsea-state-badge">{state.badge}</span> : null}
      </div>
      {state.hint ? <p className="pp-starsea-state-hint">{state.hint}</p> : null}
      <MechanismList items={state.mechanism} />
    </article>
  )
}

function ConflictNote({ conflict }: { conflict: StarseaConflict }): ReactNode {
  return (
    <p className="pp-starsea-conflict" data-starsea-conflict={conflict.zoneId}>
      {conflict.source ? <span className="pp-starsea-conflict-source">来源：{conflict.source}</span> : null}
      {conflict.note}
    </p>
  )
}

function RateBlock({
  rate,
  conflicts,
  compact,
}: {
  rate: StarseaRate
  conflicts?: StarseaConflict[]
  compact?: boolean
}): ReactNode {
  return (
    <div
      className={`pp-starsea-rate${compact ? ' pp-starsea-rate-compact' : ''}`}
      data-starsea-rate={rate.zoneId}
    >
      <div className="pp-starsea-rate-head">
        <span className="pp-starsea-rate-zone">
          {rate.zoneName} {rate.code} 登岛概率
        </span>
      </div>
      <ul className="pp-starsea-tiers">
        {(rate.tiers ?? []).map((tier, index) => (
          <li
            key={index}
            className={`pp-starsea-tier${tier.included ? '' : ' pp-starsea-tier-unincluded'}`}
            data-starsea-tier={tier.stateId ?? tier.label}
            data-included={tier.included ? 'true' : 'false'}
          >
            <span className="pp-starsea-tier-label">{tier.label}</span>
            <span className="pp-starsea-tier-percent">{tier.percent}%</span>
            {!tier.included ? <span className="pp-starsea-tier-flag">未收录</span> : null}
          </li>
        ))}
      </ul>
      {rate.note ? <p className="pp-starsea-rate-note">{rate.note}</p> : null}
      {(conflicts ?? []).map((conflict, index) => (
        <ConflictNote key={index} conflict={conflict} />
      ))}
    </div>
  )
}

function StatesDetail({ starsea }: { starsea: StarseaSnapshot }): ReactNode {
  return (
    <div data-starsea-states="true">
      <div className="pp-starsea-states">
        {STATE_IDS.map((stateId) => {
          const state = starsea.states?.[stateId]
          return state ? <StateCard key={stateId} id={stateId} state={state} /> : null
        })}
      </div>
      <div className="pp-starsea-rates">
        {(starsea.rates ?? []).map((rate) => (
          <RateBlock
            key={rate.zoneId}
            rate={rate}
            conflicts={(starsea.conflicts ?? []).filter((conflict) => conflict.zoneId === rate.zoneId)}
          />
        ))}
      </div>
    </div>
  )
}

function ChecklistBlock({
  id,
  title,
  items,
}: {
  id: 'daily' | 'trip'
  title: string
  items: string[]
}): ReactNode {
  return (
    <div className="pp-starsea-checklist" data-starsea-checklist={id}>
      <div className="pp-starsea-checklist-head">
        <h4 className="pp-starsea-checklist-title">{title}</h4>
        <span className="pp-starsea-checklist-count">{items.length} 项</span>
      </div>
      <ol className="pp-starsea-checklist-list">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ol>
    </div>
  )
}

function ZoneCommon({ zone }: { zone: StarseaZone }): ReactNode {
  return (
    <div className="pp-starsea-zone-common" data-starsea-zone-common="true">
      <div className="pp-starsea-zone-common-title">
        区域通用产出 · {zone.name} {zone.code}
      </div>
      <ul className="pp-starsea-items">
        {(zone.common ?? []).map((name, index) => (
          <li key={`${name}-${index}`} className="pp-starsea-item" data-starsea-common={name}>
            <span className="pp-starsea-item-name">{name}</span>
          </li>
        ))}
      </ul>
      {zone.commonNote ? <p className="pp-starsea-zone-common-note">{zone.commonNote}</p> : null}
    </div>
  )
}

function IslandResult({ view }: { view: IslandView }): ReactNode {
  const stateTitle = view.state.fullLabel ? `${view.state.label} · ${view.state.fullLabel}` : view.state.label
  const addedBadge = view.state.badge ?? `仅在${view.state.label}之屿出现`
  return (
    <div
      className="pp-starsea-result"
      data-starsea-result="true"
      data-starsea-result-state={view.stateId}
    >
      <div className="pp-starsea-result-head">
        <span className="pp-starsea-result-island">
          <span className="pp-starsea-result-island-no">{view.island.no}</span>
          {view.island.name}
        </span>
        <span className="pp-starsea-result-state" data-starsea-result-state={view.stateId}>
          {stateTitle}
        </span>
        {view.state.badge ? <span className="pp-starsea-badge">{view.state.badge}</span> : null}
      </div>
      {view.state.hint ? <p className="pp-starsea-state-hint">{view.state.hint}</p> : null}

      {view.stateId === 'normal' ? (
        <p className="pp-starsea-tip" data-starsea-normal-tip="true">
          普通态只列基础产出；切换到丰富或丰饶可查看状态限定追加物品与机制说明。
        </p>
      ) : null}

      <div className="pp-starsea-groups">
        {view.groups.map((group) => (
          <div
            key={group.category}
            className="pp-starsea-group"
            data-starsea-group={group.category}
            data-starsea-count={group.items.length}
          >
            <h5 className="pp-starsea-group-title">
              <span>{group.category}</span>
              <span className="pp-starsea-group-count">{group.items.length}</span>
            </h5>
            <ul className="pp-starsea-items">
              {group.items.map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className={`pp-starsea-item${item.added ? ' pp-starsea-item-added' : ''}`}
                  data-starsea-item={item.name}
                  data-starsea-added={item.added ? 'true' : undefined}
                >
                  <span className="pp-starsea-item-name">{item.name}</span>
                  {item.added ? <span className="pp-starsea-added-badge">{addedBadge}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {view.stateId !== 'normal' ? (
        <>
          {!view.hasAdditions && view.emptyAdditionText ? (
            <p className="pp-starsea-addition-empty" data-starsea-addition-empty="true">
              {view.emptyAdditionText}
            </p>
          ) : null}
          <div className="pp-starsea-mechanism" data-starsea-mechanism={view.stateId}>
            <span className="pp-starsea-mechanism-title">机制说明</span>
            <MechanismList items={view.state.mechanism} />
          </div>
        </>
      ) : null}
    </div>
  )
}
