/**
 * 摆法: five schematic plots for the hybrid rule strip.
 *
 * The layout data lives in `shared/flower-rules.js` together with the rule copy,
 * so the panel and the `planet_flower_rules` tool describe the same plots.
 * Pure presentation: no snapshot data, no browser globals, SSR-safe.
 */

import type { CSSProperties, ReactNode } from 'react'

import { FLOWER_LAYOUTS } from '../../shared/flower-rules.js'

type CellKind = 'a' | 'b' | 'r' | 'gap'

interface Layout {
  id: string
  group: 'common' | 'rare'
  title: string
  fit: string
  cols: number
  cells: CellKind[]
  note: string
}

const LAYOUTS = FLOWER_LAYOUTS as Layout[]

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
    >
      <figcaption className="pp-flower-layout-head">
        <span className="pp-flower-layout-title">{layout.title}</span>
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
  const common = LAYOUTS.filter(layout => layout.group === 'common')
  const rare = LAYOUTS.filter(layout => layout.group === 'rare')
  return (
    <div className="pp-flower-layouts" data-flower-layouts="true">
      <p className="pp-flower-layout-lead">
        选一种照着摆就行：<b>A / B</b> 是两株亲本花，<b>虚线格</b>是留出来的空地——新花只会长在这些格子里。
      </p>

      <h4 className="pp-flower-layouts-group">常规摆法</h4>
      <div className="pp-flower-layout-list" data-flower-layouts-group="common">
        {common.map(layout => <Plot layout={layout} key={layout.id} />)}
      </div>

      <h4 className="pp-flower-layouts-group">稀有一方太少时</h4>
      <div className="pp-flower-layout-list" data-flower-layouts-group="rare">
        {rare.map(layout => <Plot layout={layout} key={layout.id} />)}
      </div>
    </div>
  )
}
