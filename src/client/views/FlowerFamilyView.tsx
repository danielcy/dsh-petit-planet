/**
 * 花种详情: a family pill strip plus the four-tier ladder.
 *
 * Clicking a color card highlights its whole breeding chain (derived with
 * `chainFor`) and dims everything else; clicking the same card or any blank
 * spot clears the selection. All state is local, so the view renders under SSR.
 */

import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'

import { TIERS, TIER_LABELS, chainFor } from '../../shared/flower-guide.js'
import { initialOf } from '../theme.js'
import type { FlowerColor, FlowerFamily, FlowerSnapshot } from './flower-styles.js'
import { FlowerImg, FlowerStyles } from './flower-styles.js'

/**
 * Every id on the breeding chain to `colorId`: each result plus both parents,
 * repeated per step. Empty when the color is unknown or the chain is broken.
 */
export function chainIds(
  flowers: FlowerSnapshot | null | undefined,
  colorId: string,
): Set<string> {
  const ids = new Set<string>()
  const chain = chainFor(flowers, colorId)
  if (!chain) return ids

  ids.add(chain.color.id)
  for (const step of chain.steps) {
    ids.add(step.result.id)
    ids.add(step.parents[0].id)
    ids.add(step.parents[1].id)
  }
  return ids
}

function indexColors(flowers: FlowerSnapshot | null | undefined): Map<string, FlowerColor> {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : []
  return new Map(colors.map(color => [color.id, color]))
}

/** Resolve one tier through `family.tiers`, falling back to the color table. */
function tierColors(
  family: FlowerFamily,
  byId: Map<string, FlowerColor>,
  tier: string,
): FlowerColor[] {
  const listed = family.tiers?.[tier]
  if (Array.isArray(listed)) {
    return listed
      .map(id => byId.get(id))
      .filter((color): color is FlowerColor => color !== undefined)
  }
  return [...byId.values()].filter(color => color.familyId === family.id && color.tier === tier)
}

function FlowerEmpty(props: { kind: string; title: string; hint: string }): ReactNode {
  return (
    <div className="pp-flower-empty" data-flower-empty={props.kind}>
      <div className="pp-flower-empty-mark" aria-hidden="true">◇</div>
      <p className="pp-flower-empty-title">{props.title}</p>
      <p className="pp-flower-empty-hint">{props.hint}</p>
    </div>
  )
}

function ParentPill(props: { color: FlowerColor | undefined; id: string }): ReactNode {
  const { color, id } = props
  return (
    <span className="pp-flower-parent">
      <FlowerImg
        className="pp-flower-parentimg"
        src={color?.icon}
        fallback={(
          <span className="pp-flower-parentimg" aria-hidden="true">
            {initialOf(color?.name ?? id)}
          </span>
        )}
      />
      <span className="pp-flower-parentname">{color?.name ?? id}</span>
    </span>
  )
}

function ColorCard(props: {
  color: FlowerColor
  byId: Map<string, FlowerColor>
  activeChain: Set<string> | null
  onPick: (colorId: string) => void
  onShowTip?: (color: FlowerColor, element: HTMLElement) => void
  onHideTip?: () => void
}): ReactNode {
  const { color, byId, activeChain, onPick, onShowTip, onHideTip } = props
  const parents = Array.isArray(color.recipe?.parents) ? color.recipe.parents : []
  const isSelf = color.recipe?.self === true
    || (parents.length === 2 && parents[0] === parents[1])
  const isActive = activeChain !== null && activeChain.has(color.id)
  const isDim = activeChain !== null && !isActive

  return (
    <button
      type="button"
      className="pp-flower-card"
      data-flower-color={color.id}
      data-tier={color.tier}
      data-flower-self={isSelf ? 'true' : undefined}
      data-active={isActive ? 'true' : undefined}
      data-dim={isDim ? 'true' : undefined}
      data-flower-locations={color.locations ? 'true' : undefined}
      onClick={() => onPick(color.id)}
      onMouseEnter={onShowTip ? event => onShowTip(color, event.currentTarget) : undefined}
      onMouseLeave={onHideTip}
      onFocus={onShowTip ? event => onShowTip(color, event.currentTarget) : undefined}
      onBlur={onHideTip}
    >
      {isSelf ? <span className="pp-flower-tag">自交</span> : null}
      {color.condition ? (
        <span className="pp-flower-gate" data-flower-gate={color.condition.value}>
          {color.condition.value === 'rich' ? '丰富' : '丰饶'}
        </span>
      ) : null}
      {color.season ? <span className="pp-flower-gate pp-flower-gate-season">{color.season.value}</span> : null}
      <span className="pp-flower-cardimg">
        <FlowerImg
          src={color.icon}
          alt={color.name}
          fallback={(
            <span className="pp-flower-imgfb" aria-hidden="true">{initialOf(color.name)}</span>
          )}
        />
      </span>
      <span className="pp-flower-cardname">{color.name}</span>
      {color.tier === 'base' ? (
        color.origin ? <span className="pp-flower-origin">{color.origin}</span> : null
      ) : parents.length > 0 ? (
        <span className="pp-flower-parents">
          {parents.map((parentId, index) => (
            <ParentPill color={byId.get(parentId)} id={parentId} key={`${color.id}:${index}`} />
          ))}
        </span>
      ) : null}
    </button>
  )
}

/**
 * Hover box for a base color: where it grows. Region pills plus up to four
 * islands; the rest is collapsed into a count so the box stays small.
 */
function FlowerTip({ color, left, top, below }: {
  color: FlowerColor
  left: number
  top: number
  below: boolean
}): ReactNode {
  const locations = color.locations
  if (!locations) return null
  const regions = Array.isArray(locations.regions) ? locations.regions : []
  const islands = Array.isArray(locations.islands) ? locations.islands : []
  const shown = islands.slice(0, 4)
  const head = regions.length > 0 ? '分布' : locations.note ?? '分布'

  return (
    <div
      className="pp-flower-tip"
      role="tooltip"
      data-flower-tip={color.id}
      data-side={below ? 'below' : 'above'}
      style={{
        left,
        top,
        transform: below ? 'translate(-50%,0)' : 'translate(-50%,-100%)',
      }}
    >
      <div className="pp-flower-tip-head">
        <b>{color.name}</b>
        <span>{head}</span>
      </div>
      {regions.length > 0 ? (
        <div className="pp-flower-tip-regions">
          {regions.map(region => <span key={region}>{region}</span>)}
        </div>
      ) : null}
      {color.condition ? (
        <p className="pp-flower-tip-gate" data-flower-gate={color.condition.value}>
          <b>{color.condition.badge}</b>
        </p>
      ) : null}
      {color.season ? (
        <p className="pp-flower-tip-gate pp-flower-tip-season">
          <b>{color.season.badge}</b>
        </p>
      ) : null}
      {shown.length > 0 ? (
        <ul className="pp-flower-tip-islands">
          {shown.map(island => (
            <li key={island.name}>{island.name}</li>
          ))}
          {islands.length > shown.length
            ? <li className="pp-flower-tip-more">等 {islands.length} 座星屿</li>
            : null}
        </ul>
      ) : (
        <p className="pp-flower-tip-note">
          {locations.note ?? (locations.universal ? '所有星屿通用产出' : '暂无固定产地')}
        </p>
      )}
    </div>
  )
}

export function FlowerFamilyView({
  flowers,
  familyId,
  onBack,
  onPickFamily,
}: {
  flowers: FlowerSnapshot | null | undefined
  familyId: string
  onBack: () => void
  onPickFamily: (familyId: string) => void
}): ReactNode {
  const [activeColorId, setActiveColorId] = useState<string | null>(null)
  const [tip, setTip] = useState<{
    color: FlowerColor
    left: number
    top: number
    below: boolean
  } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  // A family switch starts a fresh selection even when the parent drives it.
  useEffect(() => {
    setActiveColorId(null)
  }, [familyId])

  const families = Array.isArray(flowers?.families) ? flowers.families : []
  const byId = indexColors(flowers)
  const family = families.find(entry => entry.id === familyId) ?? null
  const activeChain = activeColorId === null ? null : chainIds(flowers, activeColorId)

  const sections = family === null
    ? []
    : TIERS
      .map(tier => ({
        tier,
        label: TIER_LABELS[tier] ?? tier,
        cards: tierColors(family, byId, tier),
      }))
      .filter(section => section.cards.length > 0)

  const colorCount = family === null
    ? 0
    : typeof family.colorCount === 'number' && Number.isFinite(family.colorCount)
      ? family.colorCount
      : [...byId.values()].filter(color => color.familyId === family.id).length

  const pickColor = (colorId: string): void => {
    setActiveColorId(current => (current === colorId ? null : colorId))
  }

  // Only a click that misses every color card clears the highlight.
  const clearOnBlank = (event: MouseEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null
    if (target?.closest?.('[data-flower-color]')) return
    setActiveColorId(null)
  }

  // The tip is anchored to the pane, not the card: cards live in a clipping
  // scroll container, and a hover box has to be able to leave that box.
  const showTip = (color: FlowerColor, element: HTMLElement): void => {
    if (!color.locations) return
    const root = rootRef.current
    if (!root) return
    const card = element.getBoundingClientRect()
    const pane = root.getBoundingClientRect()
    const width = 196
    const left = Math.min(
      Math.max(card.left - pane.left + card.width / 2, 10 + width / 2),
      pane.width - 10 - width / 2,
    )
    const below = card.top - pane.top < 178
    setTip({
      color,
      left,
      top: below ? card.bottom - pane.top + 6 : card.top - pane.top - 6,
      below,
    })
  }

  return (
    <div className="pp-flower-root" ref={rootRef}>
      <FlowerStyles />
      <div className="pp-flower-head">
        <button
          type="button"
          className="pp-flower-back"
          data-flower-back="true"
          aria-label="返回鲜花攻略"
          onClick={onBack}
        >
          ←
        </button>
        <span className="pp-flower-heading">
          <h2 className="pp-flower-title">{family?.name ?? '鲜花杂交'}</h2>
          <span className="pp-flower-sub">
            {family === null ? '花种详情' : `${colorCount} 色 · 四段阶梯`}
          </span>
        </span>
      </div>

      {families.length > 0 ? (
        <div className="pp-flower-pills" role="tablist" aria-label="花种">
          {families.map(entry => (
            <button
              type="button"
              className="pp-flower-pill"
              role="tab"
              key={entry.id}
              data-flower-pill={entry.id}
              aria-selected={entry.id === familyId}
              data-active={entry.id === familyId ? 'true' : undefined}
              onClick={() => {
                setActiveColorId(null)
                onPickFamily(entry.id)
              }}
            >
              {entry.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className="pp-flower-scroll" onClick={clearOnBlank}>
        {family === null ? (
          families.length === 0 ? (
            <FlowerEmpty
              kind="data"
              title="花卉数据还没准备好"
              hint="等星布谷地的档案同步完成后，再回来看看花种吧。"
            />
          ) : (
            <FlowerEmpty
              kind="family"
              title="没有找到这个花种"
              hint="回到攻略首页，从花种列表重新选择。"
            />
          )
        ) : sections.length === 0 ? (
          <FlowerEmpty
            kind="tiers"
            title="这个花种还没有花色资料"
            hint="配方与花色会随档案更新，稍后再来看看。"
          />
        ) : (
          sections.map(section => (
            <section
              className="pp-flower-tier"
              key={section.tier}
              data-flower-tier={section.tier}
            >
              <div className="pp-flower-tier-head">
                <span className="pp-flower-tier-label">{section.label}</span>
                <span className="pp-flower-tier-count" data-flower-tier-count={section.cards.length}>
                  {section.cards.length} 色
                </span>
              </div>
              <div className="pp-flower-grid">
                {section.cards.map(color => (
                  <ColorCard
                    color={color}
                    byId={byId}
                    activeChain={activeChain}
                    onPick={pickColor}
                    onShowTip={showTip}
                    onHideTip={() => setTip(null)}
                    key={color.id}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {tip ? (
        <FlowerTip color={tip.color} left={tip.left} top={tip.top} below={tip.below} />
      ) : null}
    </div>
  )
}
