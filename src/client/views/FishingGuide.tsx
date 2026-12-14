/**
 * 「钓鱼大师」: one long-scrolling page with four sticky-anchored sections —
 * 上手 / 鱼点 / 渔场 / 收益.
 *
 * The component is SSR-safe: nothing reads `window` or `document` while
 * rendering. The scroll spy is attached in `useEffect`, and an anchor click
 * silently does nothing when its section is missing.
 */

import { Fragment, useEffect, useReducer, useRef } from 'react'
import type { ReactNode } from 'react'

import type {
  FishingCollect,
  FishingDiagram,
  FishingFish,
  FishingPond,
  FishingSnapshot,
  FishingSource,
  FishingStart,
  FishingTip,
  FishingValue,
  FishingWater,
} from './fishing-styles.js'
import { FishingStyles } from './fishing-styles.js'

export interface FishingGuideProps {
  snapshot: FishingSnapshot | null
  onBack?: () => void
}

const SECTIONS = [
  { id: 'start', label: '上手' },
  { id: 'spots', label: '鱼点' },
  { id: 'pond', label: '渔场' },
  { id: 'value', label: '收益' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

// ---------------------------------------------------------------------------
// Navigation state
// ---------------------------------------------------------------------------

export type ScrollSpyAction =
  | { type: 'activate'; id: SectionId }
  | { type: 'scroll'; id: SectionId }
  | { type: 'settle' }

export interface ScrollSpyState {
  active: SectionId
  jumping: SectionId | null
}

export const INITIAL_SCROLL_SPY: ScrollSpyState = { active: 'start', jumping: null }

/**
 * Anchor clicks switch the spy into `jumping` mode. A smooth scroll fires
 * `scroll` events for every section it passes, so those updates must be
 * ignored until the scroll settles on the clicked section — otherwise the
 * highlight visibly jumps back to a section in the middle of the trip.
 */
export function reduceScrollSpy(state: ScrollSpyState, action: ScrollSpyAction): ScrollSpyState {
  if (action.type === 'activate') return { active: action.id, jumping: action.id }
  if (action.type === 'settle') {
    return state.jumping === null ? state : { active: state.jumping, jumping: null }
  }
  // `scroll`: updates are paused while a programmatic jump is in flight.
  if (state.jumping !== null) return state
  return state.active === action.id ? state : { active: action.id, jumping: null }
}

export interface SectionRoot {
  querySelector(selector: string): Element | null
}

/** Section lookups stay inside the page's own scroll container. */
export function findSection(root: SectionRoot | null | undefined, id: SectionId): Element | null {
  if (root === null || root === undefined) return null
  return root.querySelector(`[data-fishing-section="${id}"]`)
}

/** `prefers-reduced-motion` must also apply to programmatic scrolling. */
export function shouldReduceMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
  } catch {
    return false
  }
}

export function preferredScrollBehavior(): 'auto' | 'smooth' {
  return shouldReduceMotion() ? 'auto' : 'smooth'
}

function asList<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : []
}

function metaText(parts: Array<string | undefined | null>): string {
  return parts
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .join(' · ')
}

/** Gold 「实测」 badge: community numbers are never presented as official. */
function MeasuredBadge(): ReactNode {
  return <span className="pp-fishing-measured" data-fishing-measured="true">实测</span>
}

function TipLine({ tip }: { tip: FishingTip }): ReactNode {
  return (
    <p className="pp-fishing-tip">
      {tip.text}
      {tip.measured === true ? <MeasuredBadge /> : null}
    </p>
  )
}

/** Back button, exported so the host callback wiring is testable on its own. */
export function FishingBackButton({ onBack }: { onBack?: () => void }): ReactNode {
  return (
    <button
      type="button"
      className="pp-fishing-back"
      data-fishing-back="true"
      aria-label="返回攻略"
      onClick={onBack}
    >
      ←
    </button>
  )
}

function FishingHead(props: { onBack?: () => void }): ReactNode {
  return (
    <div className="pp-fishing-head">
      <FishingBackButton onBack={props.onBack} />
      <div className="pp-fishing-heading">
        <h2 className="pp-fishing-title">钓鱼大师</h2>
        <span className="pp-fishing-sub">解锁 · 鱼点 · 渔场 · 收益，一页看完</span>
      </div>
    </div>
  )
}

function SectionShell(props: {
  id: SectionId
  index: string
  title: string
  note: string
  children: ReactNode
}): ReactNode {
  return (
    <section
      className="pp-fishing-section"
      id={props.id}
      data-fishing-section={props.id}
    >
      <div className="pp-fishing-section-head">
        <span className="pp-fishing-kicker">{props.index}</span>
        <h3 className="pp-fishing-section-title">{props.title}</h3>
        <span className="pp-fishing-section-note">{props.note}</span>
      </div>
      {props.children}
    </section>
  )
}

function EmptySectionNote(props: { children: ReactNode }): ReactNode {
  return <p className="pp-fishing-note">{props.children}</p>
}

// ---------------------------------------------------------------------------
// 01 上手
// ---------------------------------------------------------------------------

function StartSection({ start }: { start: FishingStart | undefined }): ReactNode {
  const unlock = asList(start?.unlock)
  const steps = asList(start?.steps)
  const negatives = asList(start?.negatives)
  const pitfalls = asList(start?.pitfalls)
  const tips = asList(start?.tips)
  const dishes = asList(start?.dishes)

  return (
    <SectionShell id="pp-fishing-start" index="01" title="上手" note="解锁 · 操作 · 常见坑">
      {start === undefined ? (
        <EmptySectionNote>上手资料还没整理好。</EmptySectionNote>
      ) : (
        <>
          {unlock.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">解锁链路</h4>
              <ol className="pp-fishing-unlock">
                {unlock.map((step, index) => (
                  <li key={`${index}:${step}`}>
                    <span className="pp-fishing-unlock-num">{index + 1}</span>
                    <span className="pp-fishing-unlock-text">{step}</span>
                  </li>
                ))}
              </ol>
              {negatives.length > 0 ? (
                <div className="pp-fishing-negatives">
                  <span className="pp-fishing-negatives-lead">先排除这两样</span>
                  {negatives.map(negative => (
                    <span className="pp-fishing-negative" key={negative}>
                      <b aria-hidden="true">✕</b>
                      {negative}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {steps.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">操作：从抛竿到收线</h4>
              <ol className="pp-fishing-steps">
                {steps.map((step, index) => (
                  <li className="pp-fishing-step" key={`${index}:${step}`}>
                    <span className="pp-fishing-step-num">{index + 1}</span>
                    <span className="pp-fishing-step-text">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {pitfalls.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">常见坑</h4>
              <ul className="pp-fishing-list">
                {pitfalls.map(pitfall => <li key={pitfall}>{pitfall}</li>)}
              </ul>
            </div>
          ) : null}

          {dishes.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">
                钓鱼之力料理
                <span>{dishes.length} 道</span>
              </h4>
              <div className="pp-fishing-rows">
                {dishes.map(dish => (
                  <div className="pp-fishing-row" key={dish.name}>
                    <span className="pp-fishing-row-main">{dish.name}</span>
                    <span className="pp-fishing-row-meta">
                      {metaText([dish.tier === '' ? undefined : `钓鱼之力 ${dish.tier}`, dish.duration])}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {tips.length > 0 ? (
            <div className="pp-fishing-card pp-fishing-card-gold">
              <h4 className="pp-fishing-card-title">闪光鱼</h4>
              {tips.map(tip => <TipLine tip={tip} key={tip.text} />)}
            </div>
          ) : null}
        </>
      )}
    </SectionShell>
  )
}

// ---------------------------------------------------------------------------
// 02 鱼点
// ---------------------------------------------------------------------------

function waterFishMeta(fish: FishingFish): string {
  return metaText([fish.time, fish.season, fish.weather]) || fish.water || '时段以游戏内为准'
}

function WaterCard({ water }: { water: FishingWater }): ReactNode {
  const fish = asList(water.fish)
  const tips = asList(water.tips)
  return (
    <article className="pp-fishing-water" data-fishing-water={water.id}>
      <header className="pp-fishing-water-head">
        <h4 className="pp-fishing-water-name">{water.name}</h4>
        {water.access ? <span className="pp-fishing-access">{water.access}</span> : null}
      </header>
      {water.howTo ? <p className="pp-fishing-water-how">{water.howTo}</p> : null}
      {fish.length > 0 ? (
        <ul className="pp-fishing-fishes">
          {fish.map((entry, index) => (
            <li className="pp-fishing-fish" key={`${water.id}:${entry.name}:${index}`}>
              <span className="pp-fishing-fish-name">{entry.name}</span>
              <span className="pp-fishing-fish-meta">{waterFishMeta(entry)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {tips.length > 0 ? (
        <div className="pp-fishing-water-tips">
          {tips.map(tip => <TipLine tip={tip} key={tip.text} />)}
        </div>
      ) : null}
    </article>
  )
}

function SpotsSection({ waters }: { waters: FishingWater[] | undefined }): ReactNode {
  const list = asList(waters)
  return (
    <SectionShell id="pp-fishing-spots" index="02" title="鱼点" note="五类水域 · 代表鱼">
      {list.length === 0 ? (
        <EmptySectionNote>鱼点资料还没整理好。</EmptySectionNote>
      ) : (
        <div className="pp-fishing-waters">
          {list.map(water => <WaterCard water={water} key={water.id} />)}
        </div>
      )}
      <p className="pp-fishing-note">
        自建或改造的水域算哪一类，公开客户端表无法确认；想稳定钓目标鱼，优先天然水域。
      </p>
    </SectionShell>
  )
}

// ---------------------------------------------------------------------------
// 03 渔场
// ---------------------------------------------------------------------------

interface PondSize {
  w: number
  h: number
}

/** Read every `W × H` pair out of a diagram size label. */
function parsePondSizes(size: string | undefined): PondSize[] {
  if (typeof size !== 'string') return []
  const ponds: PondSize[] = []
  for (const match of size.matchAll(/(\d+)\s*[×xX]\s*(\d+)/g)) {
    const w = Number(match[1])
    const h = Number(match[2])
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) ponds.push({ w, h })
  }
  return ponds
}

/**
 * Top-down pond sketch: a rounded water surface (the outer frame is the
 * bank) plus a dashed double-arrow gap annotation. Sizes come straight from
 * the snapshot, so the single and double diagrams share one drawing.
 */
function PondDiagram({ diagram }: { diagram: FishingDiagram }): ReactNode {
  const parsed = parsePondSizes(diagram.size)
  const ponds = parsed.length > 0 ? parsed : [{ w: 13, h: 13 }]
  const gap = diagram.gap
  // Narrow annotation between two ponds: keep just the measured distance,
  // the full sentence stays on the wrapper for screen readers.
  const shortGap = gap?.match(/\d[\d\s～~\-–]*格/)?.[0].replace(/\s+/g, ' ').trim()

  return (
    <figure className="pp-fishing-diagram" data-fishing-diagram={diagram.id}>
      <figcaption className="pp-fishing-diagram-head">
        <span className="pp-fishing-diagram-title">{diagram.title}</span>
        <span className="pp-fishing-diagram-size">{diagram.size}</span>
      </figcaption>
      <div className="pp-fishing-pond-stage">
        <div className="pp-fishing-pond-row">
          {ponds.map((pond, index) => {
            return (
              <Fragment key={`${pond.w}x${pond.h}:${index}`}>
                {index > 0 && gap ? (
                  <div
                    className="pp-fishing-gap"
                    data-fishing-gap="between"
                    role="note"
                    aria-label={gap}
                    title={gap}
                  >
                    <span className="pp-fishing-gap-arrow" aria-hidden="true">↔</span>
                    <span className="pp-fishing-gap-text">{shortGap ?? gap}</span>
                  </div>
                ) : null}
                {/* Flex-grow keeps the two water surfaces in true proportion. */}
                <div className="pp-fishing-pond-wrap" style={{ flexGrow: pond.w }}>
                  <div
                    className="pp-fishing-pond"
                    style={{ aspectRatio: `${pond.w} / ${pond.h}` }}
                  >
                    <span className="pp-fishing-pond-edge" aria-hidden="true" />
                    <span className="pp-fishing-pond-label">{pond.w} × {pond.h}</span>
                  </div>
                </div>
              </Fragment>
            )
          })}
        </div>
        {ponds.length === 1 && gap ? (
          <div className="pp-fishing-gap pp-fishing-gap-below">
            <span className="pp-fishing-gap-arrow" aria-hidden="true">↔</span>
            <span>{gap}</span>
          </div>
        ) : null}
      </div>
      {diagram.caption ? <p className="pp-fishing-diagram-caption">{diagram.caption}</p> : null}
    </figure>
  )
}

function PondSection({ pond }: { pond: FishingPond | undefined }): ReactNode {
  const params = asList(pond?.params)
  const diagrams = asList(pond?.diagrams)
  const comparison = asList(pond?.comparison)
  const cycleSteps = asList(pond?.cycle?.steps)
  const cautions = asList(pond?.cautions)

  return (
    <SectionShell id="pp-fishing-pond" index="03" title="渔场" note="社区实测 · 照着摆">
      {pond === undefined ? (
        <EmptySectionNote>渔场资料还没整理好。</EmptySectionNote>
      ) : (
        <>
          {params.length > 0 ? (
            <div className="pp-fishing-params">
              {params.map(param => (
                <div className="pp-fishing-param" key={param.label}>
                  <span className="pp-fishing-param-label">{param.label}</span>
                  <span className="pp-fishing-param-value">
                    {param.value}
                    {param.unit ? <small>{param.unit}</small> : null}
                    {param.measured === true ? <MeasuredBadge /> : null}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {diagrams.length > 0 ? (
            <div>
              {diagrams.map(diagram => <PondDiagram diagram={diagram} key={diagram.id} />)}
            </div>
          ) : null}

          {comparison.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">
                对照结果
                <span>社区对照实验</span>
              </h4>
              <div className="pp-fishing-rows">
                {comparison.map(row => (
                  <div className="pp-fishing-row" key={row.label}>
                    <span className="pp-fishing-row-main">{row.label}</span>
                    <span className="pp-fishing-row-meta">{row.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {cycleSteps.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">循环渔场</h4>
              <ol className="pp-fishing-steps">
                {cycleSteps.map((step, index) => (
                  <li className="pp-fishing-step" key={`${index}:${step}`}>
                    <span className="pp-fishing-step-num">{index + 1}</span>
                    <span className="pp-fishing-step-text">{step}</span>
                  </li>
                ))}
              </ol>
              {pond.cycle?.note ? <p className="pp-fishing-note">{pond.cycle.note}</p> : null}
            </div>
          ) : null}

          {cautions.length > 0 ? (
            <div className="pp-fishing-card">
              <h4 className="pp-fishing-card-title">注意</h4>
              <ul className="pp-fishing-list">
                {cautions.map(caution => (
                  <li key={caution.text}>
                    {caution.text}
                    {caution.measured === true ? <MeasuredBadge /> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="pp-fishing-note">渔场数字来自玩家对照实验，版本更新后可能变化。</p>
        </>
      )}
    </SectionShell>
  )
}

// ---------------------------------------------------------------------------
// 04 收益
// ---------------------------------------------------------------------------

function ValueSection(props: {
  value: FishingValue | undefined
  collect: FishingCollect | undefined
}): ReactNode {
  const top = asList(props.value?.top)
  const weatherFish = asList(props.value?.weatherFish)
  const notes = asList(props.value?.notes)
  const currency = props.value?.currency ?? '碎钱'
  const milestones = asList(props.collect?.milestones)
  const uses = asList(props.collect?.uses)

  return (
    <SectionShell id="pp-fishing-value" index="04" title="收益" note="高价鱼 · 收集">
      {top.length > 0 ? (
        <div className="pp-fishing-card">
          <h4 className="pp-fishing-card-title">
            高价鱼
            <span>{top.length} 条</span>
          </h4>
          <div className="pp-fishing-rank-head">
            <span>鱼名 / 水域 · 时段 · 季节</span>
            <span>基础价</span>
          </div>
          {top.map((row, index) => (
            <div className="pp-fishing-rank" data-top={index < 3 ? 'true' : undefined} key={`${row.fish}:${index}`}>
              <div className="pp-fishing-rank-main">
                <span className="pp-fishing-rank-name">
                  <span className="pp-fishing-rank-no">{index + 1}</span>
                  {row.fish}
                </span>
                <span className="pp-fishing-rank-meta">
                  {metaText([row.water, row.time, row.season]) || '水域以图鉴为准'}
                </span>
              </div>
              <span className="pp-fishing-rank-price">
                {row.price}
                <small>{currency}</small>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {notes.length > 0 ? (
        <div className="pp-fishing-card">
          <h4 className="pp-fishing-card-title">基础价口径</h4>
          {notes.map(note => <p className="pp-fishing-note" key={note}>{note}</p>)}
        </div>
      ) : null}

      {weatherFish.length > 0 ? (
        <div className="pp-fishing-card">
          <h4 className="pp-fishing-card-title">
            天气与时段限定
            <span>{weatherFish.length} 条</span>
          </h4>
          <div className="pp-fishing-weathers">
            {weatherFish.map(fish => (
              <div className="pp-fishing-weather" key={fish.fish}>
                <span className="pp-fishing-weather-name">{fish.fish}</span>
                <span className="pp-fishing-weather-meta">
                  {metaText([fish.weather, fish.time, fish.season]) || fish.water || '限定条件以游戏内为准'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {props.collect !== undefined || milestones.length > 0 || uses.length > 0 ? (
        <div className="pp-fishing-card">
          <h4 className="pp-fishing-card-title">收集与用途</h4>
          {props.collect?.donate ? (
            <p className="pp-fishing-text">{props.collect.donate}</p>
          ) : null}
          {milestones.length > 0 ? (
            <>
              <h5 className="pp-fishing-subtitle">收集里程碑</h5>
              <div className="pp-fishing-rows">
                {milestones.map(milestone => (
                  <div className="pp-fishing-row" key={`${milestone.count}:${milestone.reward}`}>
                    <span className="pp-fishing-row-main">{milestone.count} 种</span>
                    <span className="pp-fishing-row-meta">{milestone.reward}</span>
                  </div>
                ))}
              </div>
            </>
          ) : null}
          {props.collect?.fourSeasons ? (
            <p className="pp-fishing-note">
              <b>季节收集：</b>
              {props.collect.fourSeasons}
            </p>
          ) : null}
          {uses.length > 0 ? (
            <>
              <h5 className="pp-fishing-subtitle">多余的鱼</h5>
              <ul className="pp-fishing-list">
                {uses.map(use => <li key={use}>{use}</li>)}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      {top.length === 0 && weatherFish.length === 0 && notes.length === 0
        && props.collect === undefined ? (
        <EmptySectionNote>收益资料还没整理好。</EmptySectionNote>
      ) : null}
    </SectionShell>
  )
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

function SourcesFooter(props: {
  sources: FishingSource[] | undefined
  note: string | undefined
}): ReactNode {
  const list = asList(props.sources)
  return (
    <footer className="pp-fishing-foot">
      {props.note ? <p className="pp-fishing-note">{props.note}</p> : null}
      {list.length > 0 ? (
        <div className="pp-fishing-sources">
          {list.map(source => (
            <a
              className="pp-fishing-source"
              href={source.url}
              target="_blank"
              rel="noreferrer noopener"
              key={`${source.name}:${source.url}`}
            >
              <span className="pp-fishing-source-name">{source.name}</span>
              {source.note ? <span className="pp-fishing-source-note">{source.note}</span> : null}
            </a>
          ))}
        </div>
      ) : null}
      <p className="pp-fishing-foot-note">社区整理，版本差异以游戏内为准</p>
    </footer>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function FishingGuide({ snapshot, onBack }: FishingGuideProps): ReactNode {
  const [spy, dispatch] = useReducer(reduceScrollSpy, INITIAL_SCROLL_SPY)
  const active = spy.active
  const spyRef = useRef<ScrollSpyState>(INITIAL_SCROLL_SPY)
  const scrollRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stopJumpRef = useRef<(() => void) | null>(null)

  // Keep a ref in sync so scroll events fired between `dispatch` and the next
  // render already see the new navigation state.
  const apply = (action: ScrollSpyAction): void => {
    const next = reduceScrollSpy(spyRef.current, action)
    if (next === spyRef.current) return
    spyRef.current = next
    dispatch(action)
  }

  // Scroll spy. Runs only in the browser, so SSR never touches `document`.
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const update = (): void => {
      if (spyRef.current.jumping !== null) return
      const sections = Array.from(scroller.querySelectorAll<HTMLElement>('[data-fishing-section]'))
      if (sections.length === 0) return
      // At the very bottom the last section's top may still sit below the
      // reading line, so highlight it explicitly instead of the previous one.
      const canScroll = scroller.scrollHeight > scroller.clientHeight + 4
      if (canScroll && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
        apply({ type: 'scroll', id: 'value' })
        return
      }
      const line = scroller.getBoundingClientRect().top + 28
      let next = sections[0].dataset.fishingSection as SectionId
      for (const section of sections) {
        if (section.getBoundingClientRect().top > line) break
        next = section.dataset.fishingSection as SectionId
      }
      apply({ type: 'scroll', id: next })
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    return () => scroller.removeEventListener('scroll', update)
  }, [snapshot])

  const endJump = (): void => {
    if (spyRef.current.jumping === null) return
    stopJumpRef.current?.()
    stopJumpRef.current = null
    apply({ type: 'settle' })
  }

  const armJumpTimer = (ms: number): void => {
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(endJump, ms)
  }

  const jump = (id: SectionId): void => {
    const scroller = scrollRef.current
    if (!scroller) return
    const target = findSection(scroller, id)
    if (!target) return
    // A second click mid-flight replaces the previous jump cleanly.
    stopJumpRef.current?.()
    stopJumpRef.current = null
    apply({ type: 'activate', id })
    const onJumpScroll = (): void => { armJumpTimer(140) }
    const onScrollEnd = (): void => { endJump() }
    scroller.addEventListener('scroll', onJumpScroll, { passive: true })
    scroller.addEventListener('scrollend', onScrollEnd)
    stopJumpRef.current = () => {
      scroller.removeEventListener('scroll', onJumpScroll)
      scroller.removeEventListener('scrollend', onScrollEnd)
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
    target.scrollIntoView({ behavior: preferredScrollBehavior(), block: 'start' })
    // Fallback for engines without `scrollend`, or a jump that does not move.
    armJumpTimer(260)
  }

  useEffect(() => () => {
    stopJumpRef.current?.()
    stopJumpRef.current = null
  }, [])

  const usable = snapshot ?? null

  if (usable === null) {
    return (
      <div className="pp-fishing-root">
        <FishingStyles />
        <FishingHead onBack={onBack} />
        <div className="pp-fishing-scroll pp-fishing-scroll-center">
          <div className="pp-fishing-empty" data-fishing-empty="data">
            <div className="pp-fishing-empty-mark" aria-hidden="true">◇</div>
            <p className="pp-fishing-empty-title">攻略数据暂时不可用</p>
            <p className="pp-fishing-empty-hint">
              钓鱼大师的社区整理还没同步完成，稍后再回来看看。
            </p>
            {onBack ? (
              <button type="button" className="pp-fishing-empty-action" onClick={onBack}>
                返回攻略
              </button>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="pp-fishing-root">
      <FishingStyles />
      <FishingHead onBack={onBack} />
      <nav className="pp-fishing-anchors" aria-label="钓鱼攻略分区">
        {SECTIONS.map(section => (
          <button
            type="button"
            className="pp-fishing-anchor"
            data-fishing-anchor={section.id}
            data-active={active === section.id ? 'true' : undefined}
            aria-current={active === section.id ? 'true' : undefined}
            onClick={() => jump(section.id)}
            key={section.id}
          >
            {section.label}
          </button>
        ))}
      </nav>
      <div className="pp-fishing-scroll" ref={scrollRef}>
        <StartSection start={usable.start} />
        <SpotsSection waters={usable.waters} />
        <PondSection pond={usable.pond} />
        <ValueSection value={usable.value} collect={usable.collect} />
        <SourcesFooter sources={usable.sources} note={usable.note} />
      </div>
    </div>
  )
}
