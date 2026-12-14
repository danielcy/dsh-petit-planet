/**
 * 摆法: schematic plots for the hybrid rule strip.
 *
 * The layout data lives in `shared/flower-rules.js` together with the rule copy,
 * so the panel and the `planet_flower_rules` tool describe the same plots.
 * Pure presentation: no snapshot data, no browser globals, SSR-safe.
 */

import type { CSSProperties, ReactNode } from 'react'

import { FLOWER_LAYOUTS } from '../../shared/flower-rules.js'

type CellKind = 'a' | 'b' | 'r' | 'gap'
type LayoutGroup = 'common' | 'rare' | 'avoid'

interface Layout {
  id: string
  group: LayoutGroup
  title: string
  fit: string
  cols: number
  cells: CellKind[]
  note: string
  warn?: boolean
}

const LAYOUTS = FLOWER_LAYOUTS as Layout[]

const GROUP_TITLES: Array<[LayoutGroup, string]> = [
  ['common', '常规摆法'],
  ['rare', '稀有一方太少时'],
  ['avoid', '别这样摆'],
]

function PlotCell({ kind }: { kind: CellKind }): ReactNode {
  const label = kind === 'gap' ? '' : kind === 'r' ? '稀有' : kind === 'a' ? 'A' : 'B'
  return (
    <span className="pp-flower-cell" data-kind={kind} data-flower-cell={kind}>
      {kind === 'gap' ? null : <i className="pp-flower-cell-mark">{label}</i>}
    </span>
  )
}

function Plot({ layout }: { layout: Layout }): ReactNode {
  return (
    <figure
      className="pp-flower-layout"
      data-flower-layout={layout.id}
      data-flower-layout-group={layout.group}
      data-warn={layout.warn ? 'true' : undefined}
    >
      <figcaption className="pp-flower-layout-head">
        <span className="pp-flower-layout-title">{layout.title}</span>
        {layout.warn ? <span className="pp-flower-layout-warn">×</span> : null}
        <span className="pp-flower-layout-fit">{layout.fit}</span>
      </figcaption>
      <div
        className="pp-flower-plot"
        style={{ '--cols': layout.cols } as CSSProperties}
        aria-hidden="true"
      >
        {layout.cells.map((kind, index) => <PlotCell kind={kind} key={index} />)}
      </div>
      <p className="pp-flower-layout-note">{layout.note}</p>
    </figure>
  )
}

export function FlowerLayouts(): ReactNode {
  return (
    <div className="pp-flower-layouts" data-flower-layouts="true">
      <p className="pp-flower-layout-lead">
        判定是按株算的：<b>A / B</b> 是两株亲本花，<b>虚线格</b>是留出来的空地——每株花周围空得越多，能判的次数越多。
      </p>

      {GROUP_TITLES.map(([group, title]) => {
        const layouts = LAYOUTS.filter(layout => layout.group === group)
        if (layouts.length === 0) return null
        return (
          <div className="pp-flower-layouts-section" key={group}>
            <h4 className="pp-flower-layouts-group">{title}</h4>
            <div className="pp-flower-layout-list" data-flower-layouts-group={group}>
              {layouts.map(layout => <Plot layout={layout} key={layout.id} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
