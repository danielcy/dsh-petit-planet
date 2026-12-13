/**
 * 攻略 home: the module shelf. Today it holds one card (鲜花杂交); later
 * modules can be appended without changing the panel.
 *
 * SSR-safe: no browser globals are read while rendering.
 */

import type { ReactNode } from 'react'

import { FlowerStyles } from './flower-styles.js'

export function GuidesHome({ onOpenModule }: { onOpenModule: () => void }): ReactNode {
  return (
    <div className="pp-flower-root">
      <FlowerStyles />
      <div className="pp-flower-head">
        <span className="pp-flower-heading">
          <h2 className="pp-flower-title">攻略</h2>
          <span className="pp-flower-sub">星布谷地的种植手记</span>
        </span>
      </div>

      <div className="pp-flower-scroll">
        <button
          type="button"
          className="pp-flower-module"
          data-flower-module="hybrid"
          onClick={onOpenModule}
        >
          <span className="pp-flower-module-icon" aria-hidden="true">✿</span>
          <span className="pp-flower-module-main">
            <span className="pp-flower-module-title">鲜花杂交</span>
            <span className="pp-flower-module-desc">14 个花种、51 条配方，按阶梯看路线</span>
          </span>
          <span className="pp-flower-module-go" aria-hidden="true">›</span>
        </button>

        <p className="pp-flower-sub" style={{ margin: '14px 4px 0', lineHeight: 1.7 }}>
          点开花种，按「基础色 → 蓝色 → 紫色 → 金色」看每一代配方；再点任意花色卡，会高亮它从基础色一路配过来的整条培育链。
        </p>
      </div>
    </div>
  )
}
