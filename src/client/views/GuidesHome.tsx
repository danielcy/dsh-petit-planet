/**
 * 攻略 home: the module shelf. It holds four cards today — 鲜花杂交、钓鱼大师、
 * 赚大钱 and 星海旅行 — and later modules can be appended without changing the panel.
 *
 * SSR-safe: no browser globals are read while rendering.
 */

import type { ReactNode } from 'react'

import { FlowerStyles } from './flower-styles.js'

export type GuideModuleId = 'hybrid' | 'fishing' | 'money' | 'starsea'

export function GuidesHome({ onOpenModule }: { onOpenModule: (id: GuideModuleId) => void }): ReactNode {
  return (
    <div className="pp-flower-root">
      <FlowerStyles />
      <div className="pp-flower-head">
        <span className="pp-flower-heading">
          <h2 className="pp-flower-title">攻略</h2>
          <span className="pp-flower-sub">星布谷地的手记</span>
        </span>
      </div>

      <div className="pp-flower-scroll">
        <button
          type="button"
          className="pp-flower-module"
          data-flower-module="hybrid"
          onClick={() => onOpenModule('hybrid')}
        >
          <span className="pp-flower-module-icon" aria-hidden="true">✿</span>
          <span className="pp-flower-module-main">
            <span className="pp-flower-module-title">鲜花杂交</span>
            <span className="pp-flower-module-desc">14 个花种、51 条配方，按阶梯看路线</span>
          </span>
          <span className="pp-flower-module-go" aria-hidden="true">›</span>
        </button>

        <button
          type="button"
          className="pp-flower-module"
          data-guide-module="fishing"
          onClick={() => onOpenModule('fishing')}
        >
          <span className="pp-flower-module-icon" aria-hidden="true">≈</span>
          <span className="pp-flower-module-main">
            <span className="pp-flower-module-title">钓鱼大师</span>
            <span className="pp-flower-module-desc">钓点、渔场与收益，一页读完</span>
          </span>
          <span className="pp-flower-module-go" aria-hidden="true">›</span>
        </button>

        <button
          type="button"
          className="pp-flower-module"
          data-guide-module="money"
          data-money-module="money"
          onClick={() => onOpenModule('money')}
        >
          <span className="pp-flower-module-icon" aria-hidden="true">¤</span>
          <span className="pp-flower-module-main">
            <span className="pp-flower-module-title">赚大钱</span>
            <span className="pp-flower-module-desc">碎钱怎么来、今天先做哪件</span>
          </span>
          <span className="pp-flower-module-go" aria-hidden="true">›</span>
        </button>

        <button
          type="button"
          className="pp-flower-module"
          data-guide-module="starsea"
          data-starsea-module="starsea"
          onClick={() => onOpenModule('starsea')}
        >
          <span className="pp-flower-module-icon" aria-hidden="true">✦</span>
          <span className="pp-flower-module-main">
            <span className="pp-flower-module-title">星海旅行</span>
            <span className="pp-flower-module-desc">登岛状态、三档产出与出行清单</span>
          </span>
          <span className="pp-flower-module-go" aria-hidden="true">›</span>
        </button>

        <p className="pp-flower-sub" style={{ margin: '14px 4px 0', lineHeight: 1.7 }}>
          点开花种，按「基础色 → 蓝色 → 紫色 → 金色」看每一代配方；点进钓鱼大师，钓点、渔场与收益都收在同一页；点进赚大钱，每天先做有上限的，再填零碎时间；点进星海旅行，先看规则与清单，再按区域、星屿和登岛状态查三档产出。
        </p>
      </div>
    </div>
  )
}
