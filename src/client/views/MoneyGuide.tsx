/**
 * 「赚大钱」: one long-scrolling page with five sticky-anchored sections —
 * 每日顺序 / 每日必做 / 可循环刷 / 长线 / 收益标尺.
 *
 * The component is SSR-safe: nothing reads `window` or `document` while
 * rendering. The scroll spy is attached in `useEffect`, and an anchor click
 * silently does nothing when its section is missing.
 */

import { useEffect, useReducer, useRef } from 'react'
import type { ReactNode } from 'react'

import type {
  MoneyDaily,
  MoneyGoal,
  MoneyKeep,
  MoneyLong,
  MoneyLoop,
  MoneyOneOff,
  MoneyRuler,
  MoneySnapshot,
  MoneySource,
  MoneyStep,
} from './money-styles.js'
import { MoneyStyles } from './money-styles.js'

export type {
  MoneyDaily,
  MoneyGoal,
  MoneyKeep,
  MoneyLong,
  MoneyLoop,
  MoneyOneOff,
  MoneyRuler,
  MoneyRulerItem,
  MoneySnapshot,
  MoneySource,
  MoneyStep,
} from './money-styles.js'

export interface MoneyGuideProps {
  money: MoneySnapshot | null
  onBack?: () => void
}

export const MONEY_SECTIONS = [
  { id: 'order', label: '每日顺序' },
  { id: 'daily', label: '每日必做' },
  { id: 'loop', label: '可循环刷' },
  { id: 'long', label: '长线' },
  { id: 'ruler', label: '收益标尺' },
] as const

export type MoneySectionId = (typeof MONEY_SECTIONS)[number]['id']

// ---------------------------------------------------------------------------
// Navigation state
// ---------------------------------------------------------------------------

export type MoneySpyAction =
  | { type: 'activate'; id: MoneySectionId }
  | { type: 'scroll'; id: MoneySectionId }
  | { type: 'settle' }

export interface MoneySpyState {
  active: MoneySectionId
  jumping: MoneySectionId | null
}

export const INITIAL_MONEY_SPY: MoneySpyState = { active: 'order', jumping: null }

/**
 * Anchor clicks switch the spy into `jumping` mode. A smooth scroll fires
 * `scroll` events for every section it passes, so those updates must be
 * ignored until the scroll settles on the clicked section — otherwise the
 * highlight visibly jumps back to a section in the middle of the trip.
 */
export function reduceMoneySpy(state: MoneySpyState, action: MoneySpyAction): MoneySpyState {
  if (action.type === 'activate') return { active: action.id, jumping: action.id }
  if (action.type === 'settle') {
    return state.jumping === null ? state : { active: state.jumping, jumping: null }
  }
  // `scroll`: updates are paused while a programmatic jump is in flight.
  if (state.jumping !== null) return state
  return state.active === action.id ? state : { active: action.id, jumping: null }
}

export function isMoneySectionId(value: string | undefined): value is MoneySectionId {
  return MONEY_SECTIONS.some(section => section.id === value)
}

export interface MoneySectionRoot {
  querySelector(selector: string): Element | null
}

/** Section lookups stay inside the page's own scroll container. */
export function findMoneySection(
  root: MoneySectionRoot | null | undefined,
  id: MoneySectionId,
): Element | null {
  if (root === null || root === undefined) return null
  return root.querySelector(`[data-money-section="${id}"]`)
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

/** 1,200 — thousands separators keep goal costs readable in a narrow column. */
export function formatMoney(value: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value)
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function asList<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : []
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** Back button, exported so the host callback wiring is testable on its own. */
export function MoneyBackButton({ onBack }: { onBack?: () => void }): ReactNode {
  return (
    <button
      type="button"
      className="pp-money-back"
      data-money-back="true"
      aria-label="返回攻略"
      onClick={onBack}
    >
      ‹ 攻略
    </button>
  )
}

function MoneyHead({ onBack }: { onBack?: () => void }): ReactNode {
  return (
    <div className="pp-money-head" data-money-head="true">
      {onBack ? <MoneyBackButton onBack={onBack} /> : null}
      <div className="pp-money-heading">
        <h2 className="pp-money-title">赚大钱</h2>
        <span className="pp-money-sub">先做每天有上限的，再填满零碎时间。</span>
      </div>
      <span className="pp-money-coin">碎钱</span>
    </div>
  )
}

function MoneySection(props: {
  id: MoneySectionId
  index: string
  title: string
  note: string
  children: ReactNode
}): ReactNode {
  return (
    <section
      className="pp-money-section"
      id={`pp-money-${props.id}`}
      data-money-section={props.id}
    >
      <div className="pp-money-section-head">
        <span className="pp-money-kicker">{props.index}</span>
        <h3 className="pp-money-section-title">{props.title}</h3>
        <span className="pp-money-section-note">{props.note}</span>
      </div>
      {props.children}
    </section>
  )
}

function EmptyNote({ children }: { children: ReactNode }): ReactNode {
  return <p className="pp-money-note">{children}</p>
}

// ---------------------------------------------------------------------------
// 01 每日顺序
// ---------------------------------------------------------------------------

function OrderSection(props: {
  order: MoneyStep[]
  oneOff: MoneyOneOff[]
}): ReactNode {
  const steps = asList(props.order)
  const oneOff = asList(props.oneOff)

  return (
    <MoneySection id="order" index="01" title="每日顺序" note="有上限的先做">
      {steps.length === 0 ? (
        <EmptyNote>每日顺序还没整理好。</EmptyNote>
      ) : (
        <ol className="pp-money-steps">
          {steps.map((step, index) => (
            <li className="pp-money-step" data-money-step={index + 1} key={`${index}:${step.title}`}>
              <span className="pp-money-step-num" aria-hidden="true">{index + 1}</span>
              <span className="pp-money-step-title">{step.title}</span>
              <span className="pp-money-step-text">{step.text}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="pp-money-oneoff" data-money-section="oneOff">
        <div className="pp-money-oneoff-head">
          <span className="pp-money-oneoff-name">开局一次性</span>
          <span className="pp-money-oneoff-cap">卖满 3 次即止 · 不是每日任务</span>
        </div>
        {oneOff.length === 0 ? (
          <EmptyNote>开局一次性收益还没整理好。</EmptyNote>
        ) : (
          <div className="pp-money-oneoff-list">
            {oneOff.map((item, index) => (
              <article
                className="pp-money-oneoff-item"
                data-money-oneoff="true"
                key={`${index}:${item.title}`}
              >
                <span className="pp-money-oneoff-badge">{item.badge}</span>
                <div className="pp-money-oneoff-main">
                  <span className="pp-money-oneoff-title">{item.title}</span>
                  <span className="pp-money-oneoff-text">{item.text}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </MoneySection>
  )
}

// ---------------------------------------------------------------------------
// 02 每日必做
// ---------------------------------------------------------------------------

function DailySection({ daily }: { daily: MoneyDaily[] }): ReactNode {
  const list = asList(daily)
  return (
    <MoneySection id="daily" index="02" title="每日必做" note="每天重置">
      {list.length === 0 ? (
        <EmptyNote>每日必做还没整理好。</EmptyNote>
      ) : (
        <div className="pp-money-dailies">
          {list.map(card => (
            <article className="pp-money-daily" data-money-daily={card.id} key={card.id}>
              <h4 className="pp-money-daily-title">{card.title}</h4>
              <p className="pp-money-daily-text">{card.text}</p>
              <ul className="pp-money-points">
                {asList(card.points).map(point => <li key={point}>{point}</li>)}
              </ul>
            </article>
          ))}
        </div>
      )}
    </MoneySection>
  )
}

// ---------------------------------------------------------------------------
// 03 可循环刷
// ---------------------------------------------------------------------------

function LoopSection({ loop }: { loop: MoneyLoop[] }): ReactNode {
  const list = asList(loop)
  return (
    <MoneySection id="loop" index="03" title="可循环刷" note="随时能停">
      {list.length === 0 ? (
        <EmptyNote>可循环刷的项目还没整理好。</EmptyNote>
      ) : (
        <div className="pp-money-loops">
          {list.map(row => (
            <div className="pp-money-loop" data-money-loop={row.id} key={row.id}>
              <div className="pp-money-loop-main">
                <span className="pp-money-loop-title">{row.title}</span>
                <span className="pp-money-loop-text">{row.text}</span>
              </div>
              <span className="pp-money-loop-hint">{row.hint}</span>
            </div>
          ))}
        </div>
      )}
    </MoneySection>
  )
}

// ---------------------------------------------------------------------------
// 04 长线
// ---------------------------------------------------------------------------

function LongSection(props: {
  long: MoneyLong[]
  goals: MoneyGoal[]
  keep: MoneyKeep[]
}): ReactNode {
  const list = asList(props.long)
  return (
    <MoneySection id="long" index="04" title="长线" note="慢慢变富">
      {list.length === 0 ? (
        <EmptyNote>长线项目还没整理好。</EmptyNote>
      ) : (
        <div className="pp-money-longs">
          {list.map(card => {
            const tiers = asList(card.tiers)
            return (
              <article className="pp-money-long" data-money-long={card.id} key={card.id}>
                <h4 className="pp-money-long-title">{card.title}</h4>
                <p className="pp-money-long-text">{card.text}</p>
                {tiers.length > 0 ? (
                  <div className="pp-money-tiers">
                    {tiers.map(tier => <span className="pp-money-tier" key={tier}>{tier}</span>)}
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      <div className="pp-money-goals" data-money-section="goals">
        <div className="pp-money-goals-head">
          <h4 className="pp-money-subhead">目标与别卖</h4>
          <span className="pp-money-goals-cap">先攒目标，再决定卖什么</span>
        </div>
        <div className="pp-money-goals-grid">
          <div className="pp-money-goal-list">
            <h5 className="pp-money-minihead">房屋目标</h5>
            {asList(props.goals).length === 0 ? (
              <EmptyNote>房屋目标还没整理好。</EmptyNote>
            ) : (
              asList(props.goals).map((goal, index) => (
                <div className="pp-money-goal" data-money-goal={index + 1} key={`${goal.name}:${goal.cost}`}>
                  <span className="pp-money-goal-name">{goal.name}</span>
                  <span className="pp-money-goal-cost">
                    {formatMoney(goal.cost)}
                    <small>碎钱</small>
                  </span>
                  <span className="pp-money-goal-req">{goal.requirement}</span>
                </div>
              ))
            )}
          </div>
          <div className="pp-money-keeps">
            <h5 className="pp-money-minihead">这些先别卖</h5>
            <div className="pp-money-keep-list">
              {asList(props.keep).map(item => (
                <span className="pp-money-keep" data-money-keep={item.name} key={item.name}>
                  <b className="pp-money-keep-name">{item.name}</b>
                  <i className="pp-money-keep-note">{item.note}</i>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </MoneySection>
  )
}

// ---------------------------------------------------------------------------
// 05 收益标尺
// ---------------------------------------------------------------------------

function RulerSection({ ruler }: { ruler: MoneyRuler[] }): ReactNode {
  const list = asList(ruler)
  return (
    <MoneySection id="ruler" index="05" title="收益标尺" note="基础价 · 社区整理">
      {list.length === 0 ? (
        <EmptyNote>收益标尺还没整理好。</EmptyNote>
      ) : (
        <div className="pp-money-rulers">
          {list.map(group => (
            <article className="pp-money-ruler" data-money-ruler={group.group} key={group.group}>
              <h4 className="pp-money-ruler-title">{group.group}</h4>
              <div className="pp-money-ruler-rows">
                {asList(group.items).map(item => (
                  <div className="pp-money-ruler-row" key={`${group.group}:${item.name}`}>
                    <span className="pp-money-ruler-name">{item.name}</span>
                    <span className="pp-money-ruler-dots" aria-hidden="true" />
                    <span className="pp-money-ruler-price">
                      {item.price}
                      <small>碎钱</small>
                    </span>
                  </div>
                ))}
              </div>
              {group.note ? <p className="pp-money-note">{group.note}</p> : null}
            </article>
          ))}
        </div>
      )}
      <p className="pp-money-ruler-foot">
        具体物品价格去图鉴查；2 星约 +10%、3 星约 +30%
      </p>
    </MoneySection>
  )
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

function SourcesFooter(props: {
  sources: MoneySource[]
  note: string | undefined
}): ReactNode {
  const list = asList(props.sources)
  return (
    <footer className="pp-money-foot">
      {props.note ? <p className="pp-money-note">{props.note}</p> : null}
      {list.length > 0 ? (
        <div className="pp-money-sources">
          {list.map(source => (
            <a
              className="pp-money-source"
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              key={`${source.label}:${source.url}`}
            >
              <span className="pp-money-source-name">{source.label}</span>
            </a>
          ))}
        </div>
      ) : null}
      <p className="pp-money-foot-note">数据为社区整理，版本可能变化</p>
    </footer>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function MoneyGuide({ money, onBack }: MoneyGuideProps): ReactNode {
  const [spy, dispatch] = useReducer(reduceMoneySpy, INITIAL_MONEY_SPY)
  const active = spy.active
  const spyRef = useRef<MoneySpyState>(INITIAL_MONEY_SPY)
  const scrollRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)

  // 五个胶囊在窄侧栏里放不下：活动项变化时把它滚到锚点栏中间，
  // 免得右侧的「收益标尺」永远在视野外。
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const item = nav.querySelector<HTMLElement>('[data-active="true"]')
    if (!item) return
    const left = item.offsetLeft - Math.max(0, (nav.clientWidth - item.clientWidth) / 2)
    nav.scrollTo({ left: Math.max(0, left), behavior: preferredScrollBehavior() })
  }, [active])
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stopJumpRef = useRef<(() => void) | null>(null)

  // Keep a ref in sync so scroll events fired between `dispatch` and the next
  // render already see the new navigation state.
  const apply = (action: MoneySpyAction): void => {
    const next = reduceMoneySpy(spyRef.current, action)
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
      // `oneOff` / `goals` are nested annotations, not anchor targets.
      const sections = Array.from(scroller.querySelectorAll<HTMLElement>('[data-money-section]'))
        .filter((section): section is HTMLElement => isMoneySectionId(section.dataset.moneySection))
      if (sections.length === 0) return
      // At the very bottom the last section's top may still sit below the
      // reading line, so highlight it explicitly instead of the previous one.
      const canScroll = scroller.scrollHeight > scroller.clientHeight + 4
      if (canScroll && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
        apply({ type: 'scroll', id: 'ruler' })
        return
      }
      const line = scroller.getBoundingClientRect().top + 28
      let next = sections[0].dataset.moneySection as MoneySectionId
      for (const section of sections) {
        if (section.getBoundingClientRect().top > line) break
        next = section.dataset.moneySection as MoneySectionId
      }
      apply({ type: 'scroll', id: next })
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    return () => scroller.removeEventListener('scroll', update)
  }, [money])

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

  const jump = (id: MoneySectionId): void => {
    const scroller = scrollRef.current
    if (!scroller) return
    const target = findMoneySection(scroller, id)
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

  if (money === null || money === undefined) {
    return (
      <div className="pp-money-root" data-money-root="true">
        <MoneyStyles />
        <MoneyHead onBack={onBack} />
        <div className="pp-money-scroll pp-money-scroll-center">
          <div className="pp-money-empty" data-money-empty="data">
            <div className="pp-money-empty-mark" aria-hidden="true">◇</div>
            <p className="pp-money-empty-title">攻略数据暂时不可用</p>
            <p className="pp-money-empty-hint">
              赚大钱的社区整理还没同步完成，稍后再回来看看。
            </p>
            {onBack ? (
              <button type="button" className="pp-money-empty-action" onClick={onBack}>
                返回攻略
              </button>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="pp-money-root" data-money-root="true">
      <MoneyStyles />
      <MoneyHead onBack={onBack} />
      <nav className="pp-money-anchors" aria-label="赚大钱攻略分区" ref={navRef}>
        {MONEY_SECTIONS.map(section => (
          <button
            type="button"
            className="pp-money-anchor"
            data-money-anchor={section.id}
            data-active={active === section.id ? 'true' : undefined}
            aria-current={active === section.id ? 'true' : undefined}
            onClick={() => jump(section.id)}
            key={section.id}
          >
            {section.label}
          </button>
        ))}
      </nav>
      <div className="pp-money-scroll" ref={scrollRef}>
        <OrderSection order={money.order} oneOff={money.oneOff} />
        <DailySection daily={money.daily} />
        <LoopSection loop={money.loop} />
        <LongSection long={money.long} goals={money.goals} keep={money.keep} />
        <RulerSection ruler={money.ruler} />
        <SourcesFooter sources={money.sources} note={money.note} />
      </div>
    </div>
  )
}
