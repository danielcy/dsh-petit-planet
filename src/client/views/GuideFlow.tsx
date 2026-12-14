/**
 * The 攻略 tab's internal navigation: module home → species list → species
 * detail, plus the single-page 钓鱼大师 and 赚大钱 modules.
 *
 * The panel keeps this component mounted for the whole session, so opening a
 * family, switching to 档案 and coming back lands on the same ladder with the
 * same highlighted chain. All stages are props-in views; only the stage pointer
 * and the selected family live here. The fishing / money snapshots are fetched
 * by the panel when the tab (or the card) needs them, so this file only renders
 * their three states: error / loading / ready.
 */

import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'

import { FishingGuide } from './FishingGuide.js'
import { FishingStyles } from './fishing-styles.js'
import type { FishingSnapshot } from './fishing-styles.js'
import { FlowerFamilyList } from './FlowerFamilyList.js'
import { FlowerFamilyView } from './FlowerFamilyView.js'
import { GuidesHome } from './GuidesHome.js'
import type { GuideModuleId } from './GuidesHome.js'
import { MoneyBackButton, MoneyGuide } from './MoneyGuide.js'
import type { MoneySnapshot } from './MoneyGuide.js'
import { MoneyStyles } from './money-styles.js'
import type { FlowerSnapshot } from './flower-styles.js'

type Stage = 'home' | 'list' | 'family' | 'fishing' | 'money'

/**
 * 攻略流程自己的基础壳规则。
 *
 * 三个模块视图各自带一份作用域样式（flower / fishing / money），但流程根节点
 * 在切到 fishing / money 后不会再渲染 FlowerStyles。根节点没有 flex/height/
 * overflow 时，子视图里的 `height:100%` 和 `overflow-y:auto` 会全部失效——
 * 页面被撑到内容高度，侧栏里既不能滚也点不动锚点。这里只补壳，不复制任何
 * 模块样式。
 */
const GUIDE_FLOW_CSS = `
.pp-guide-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;}
.pp-guide-root>*{box-sizing:border-box;flex:1 1 auto;min-height:0;}
`

export interface GuideFlowProps {
  flowers: FlowerSnapshot | null
  fishing?: FishingSnapshot | null
  fishingBusy?: boolean
  fishingError?: string
  money?: MoneySnapshot | null
  moneyBusy?: boolean
  moneyError?: string
  /** SSR / 深链用的初始 stage，默认 'home'；只读一次，之后由本组件自己推进。 */
  initialStage?: Stage
  onRequestFishing?: () => void
  onRetryFishing?: () => void
  onRequestMoney?: () => void
  onRetryMoney?: () => void
}

export function GuideFlow({
  flowers,
  fishing,
  fishingBusy = false,
  fishingError = '',
  money,
  moneyBusy = false,
  moneyError = '',
  initialStage,
  onRequestFishing,
  onRetryFishing,
  onRequestMoney,
  onRetryMoney,
}: GuideFlowProps): ReactNode {
  const [stage, setStage] = useState<Stage>(initialStage ?? 'home')
  const [familyId, setFamilyId] = useState('')
  // 赚大钱一旦打开就一直挂着：在攻略内部回首页再点进来时，MoneyGuide 的
  // 滚动位置与锚点高亮都还在原位（只把外层容器隐藏，不卸载组件）。
  const [moneyOpened, setMoneyOpened] = useState(initialStage === 'money')

  const showHome = useCallback(() => setStage('home'), [])
  const showList = useCallback(() => setStage('list'), [])

  const openModule = useCallback(
    (id: GuideModuleId) => {
      if (id === 'fishing') {
        setStage('fishing')
        onRequestFishing?.()
        return
      }
      if (id === 'money') {
        setMoneyOpened(true)
        setStage('money')
        onRequestMoney?.()
        return
      }
      setStage('list')
    },
    [onRequestFishing, onRequestMoney],
  )

  const pickFamily = useCallback((id: string) => {
    setFamilyId(id)
    setStage('family')
  }, [])

  const snapshot = fishing ?? null
  const fishingPending = fishingBusy || snapshot === null

  return (
    <div className="pp-flower-root pp-guide-root">
      <style>{GUIDE_FLOW_CSS}</style>
      {stage === 'home' ? <GuidesHome onOpenModule={openModule} /> : null}
      {stage === 'list' ? (
        <FlowerFamilyList flowers={flowers} onPickFamily={pickFamily} onHome={showHome} />
      ) : null}
      {stage === 'family' ? (
        <FlowerFamilyView
          flowers={flowers}
          familyId={familyId}
          onBack={showList}
          onPickFamily={pickFamily}
        />
      ) : null}
      {stage === 'fishing' ? (
        fishingError !== '' ? (
          <div className="pp-fishing-root">
            <FishingStyles />
            <FishingShellHead onBack={showHome} />
            <div className="pp-fishing-scroll pp-fishing-scroll-center">
              <div className="pp-fishing-empty" data-fishing-error="true">
                <div className="pp-fishing-empty-mark" aria-hidden="true">◇</div>
                <p className="pp-fishing-empty-title">钓鱼笔记取不回来</p>
                <p className="pp-fishing-empty-hint">{fishingError}</p>
                <button
                  type="button"
                  className="pp-fishing-empty-action"
                  data-fishing-retry="true"
                  onClick={onRetryFishing}
                >
                  重试
                </button>
                <button
                  type="button"
                  className="pp-fishing-empty-action"
                  style={{ marginLeft: '8px' }}
                  onClick={showHome}
                >
                  返回
                </button>
              </div>
            </div>
          </div>
        ) : fishingPending ? (
          <div className="pp-fishing-root">
            <FishingStyles />
            <FishingShellHead onBack={showHome} />
            <div className="pp-fishing-scroll pp-fishing-scroll-center">
              <div className="pp-fishing-empty" data-fishing-busy="true">
                <div className="pp-fishing-empty-mark" aria-hidden="true">…</div>
                <p className="pp-fishing-empty-title">正在取钓鱼笔记…</p>
                <p className="pp-fishing-empty-hint">钓点、渔场与收益马上就来。</p>
              </div>
            </div>
          </div>
        ) : (
          <FishingGuide snapshot={snapshot} onBack={showHome} />
        )
      ) : null}
      {moneyOpened ? (
        <div
          className="pp-guide-money-stage"
          hidden={stage !== 'money'}
          style={{
            display: stage === 'money' ? 'flex' : 'none',
            flexDirection: 'column',
            flex: '1 1 auto',
            minHeight: 0,
          }}
        >
          {money != null ? <MoneyGuide money={money} onBack={showHome} /> : null}
          {stage === 'money' && money == null && moneyError !== '' ? (
            <MoneyShell onBack={showHome}>
              <div className="pp-money-empty" data-money-error="true">
                <div className="pp-money-empty-mark" aria-hidden="true">◇</div>
                <p className="pp-money-empty-title">赚大钱攻略取不回来</p>
                <p className="pp-money-empty-hint">{moneyError}</p>
                <button
                  type="button"
                  className="pp-money-empty-action"
                  data-money-retry="true"
                  onClick={onRetryMoney}
                >
                  重试
                </button>
                <button
                  type="button"
                  className="pp-money-empty-action"
                  style={{ marginLeft: '8px' }}
                  onClick={showHome}
                >
                  返回
                </button>
              </div>
            </MoneyShell>
          ) : null}
          {stage === 'money' && money == null && moneyError === '' ? (
            <MoneyShell onBack={showHome}>
              <div className="pp-money-empty" data-money-busy="true">
                <div className="pp-money-empty-mark" aria-hidden="true">…</div>
                <p className="pp-money-empty-title">正在取赚大钱攻略…</p>
                <p className="pp-money-empty-hint">每日顺序、必做与收益标尺马上就来。</p>
              </div>
            </MoneyShell>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** 与 FishingGuide 的页头同构，供加载 / 失败这两个轻量态复用。 */
function FishingShellHead({ onBack }: { onBack: () => void }): ReactNode {
  return (
    <div className="pp-fishing-head">
      <button
        type="button"
        className="pp-fishing-back"
        data-guide-home="true"
        aria-label="返回攻略"
        onClick={onBack}
      >
        ←
      </button>
      <div className="pp-fishing-heading">
        <h2 className="pp-fishing-title">钓鱼大师</h2>
        <span className="pp-fishing-sub">解锁 · 鱼点 · 渔场 · 收益，一页看完</span>
      </div>
    </div>
  )
}

/**
 * 赚大钱的加载 / 失败占位页。MoneyGuide 只在快照就绪时挂载，所以这两个
 * 轻量态自己复用 money-styles 的壳与空态样式，页头与 MoneyGuide 保持一致。
 */
function MoneyShell({ onBack, children }: { onBack: () => void; children: ReactNode }): ReactNode {
  return (
    <div className="pp-money-root">
      <MoneyStyles />
      <div className="pp-money-head" data-money-head="true">
        <MoneyBackButton onBack={onBack} />
        <div className="pp-money-heading">
          <h2 className="pp-money-title">赚大钱</h2>
          <span className="pp-money-sub">先做每天有上限的，再填满零碎时间。</span>
        </div>
        <span className="pp-money-coin">碎钱</span>
      </div>
      <div className="pp-money-scroll pp-money-scroll-center">{children}</div>
    </div>
  )
}
