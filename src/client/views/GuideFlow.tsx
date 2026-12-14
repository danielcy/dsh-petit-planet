/**
 * The 攻略 tab's internal navigation: module home → species list → species
 * detail, plus the single-page 钓鱼大师 module.
 *
 * The panel keeps this component mounted for the whole session, so opening a
 * family, switching to 档案 and coming back lands on the same ladder with the
 * same highlighted chain. All stages are props-in views; only the stage pointer
 * and the selected family live here. The fishing snapshot is fetched by the
 * panel when the card is clicked, so this file only renders its three states:
 * error / loading / ready.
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
import type { FlowerSnapshot } from './flower-styles.js'

type Stage = 'home' | 'list' | 'family' | 'fishing'

export interface GuideFlowProps {
  flowers: FlowerSnapshot | null
  fishing?: FishingSnapshot | null
  fishingBusy?: boolean
  fishingError?: string
  /** SSR / 深链用的初始 stage，默认 'home'；只读一次，之后由本组件自己推进。 */
  initialStage?: Stage
  onRequestFishing?: () => void
  onRetryFishing?: () => void
}

export function GuideFlow({
  flowers,
  fishing,
  fishingBusy = false,
  fishingError = '',
  initialStage,
  onRequestFishing,
  onRetryFishing,
}: GuideFlowProps): ReactNode {
  const [stage, setStage] = useState<Stage>(initialStage ?? 'home')
  const [familyId, setFamilyId] = useState('')

  const showHome = useCallback(() => setStage('home'), [])
  const showList = useCallback(() => setStage('list'), [])

  const openModule = useCallback(
    (id: GuideModuleId) => {
      if (id === 'fishing') {
        setStage('fishing')
        onRequestFishing?.()
        return
      }
      setStage('list')
    },
    [onRequestFishing],
  )

  const pickFamily = useCallback((id: string) => {
    setFamilyId(id)
    setStage('family')
  }, [])

  const snapshot = fishing ?? null
  const fishingPending = fishingBusy || snapshot === null

  return (
    <div className="pp-flower-root">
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
