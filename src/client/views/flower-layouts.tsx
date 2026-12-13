/**
 * 摆法: five schematic plots for the hybrid rule strip.
 *
 * Each plot is a flat grid of cells; `a` / `b` are parent flowers, `r` is the
 * single rare parent, `gap` is the empty ground a new bud can grow into.
 * Pure presentation: no snapshot data, no browser globals, SSR-safe.
 */

import type { ReactNode } from 'react'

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

const A = 'a' as const
const B = 'b' as const
const R = 'r' as const
const G = 'gap' as const

function row(kind: CellKind, count: number): CellKind[] {
  return Array.from({ length: count }, () => kind)
}

function checkerboard(size: number): CellKind[] {
  const cells: CellKind[] = []
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const border = x === 0 || y === 0 || x === size - 1 || y === size - 1
      cells.push(border ? G : (x + y) % 2 === 0 ? A : B)
    }
  }
  return cells
}

const CHECKER = checkerboard(5)

const STRIPS: CellKind[] = [...row(G, 6), ...row(A, 6), ...row(B, 6), ...row(G, 6)]

const SELF: CellKind[] = [...row(G, 6), ...row(A, 6), ...row(G, 6)]

const RARE_SINGLE: CellKind[] = [
  A, G, A,
  G, R, G,
  A, G, A,
]

const RARE_ROW: CellKind[] = [...row(G, 6), ...row(R, 6), ...row(A, 6), ...row(G, 6)]

const LAYOUTS: Layout[] = [
  {
    id: 'strips',
    group: 'common',
    title: '两排交替',
    fit: '存量 1:1，最省心',
    cols: 6,
    cells: STRIPS,
    note: '一排 A、一排 B 贴着种，上下各留一空行；浇水沿着两排走一趟就行，想多种就把两排拉长。',
  },
  {
    id: 'checker',
    group: 'common',
    title: '棋盘交错',
    fit: '存量 1:1，邻接更多',
    cols: 5,
    cells: CHECKER,
    note: 'A、B 交错铺满 3×3，新芽只能长在外圈；邻接组合更多，但内部没有空地，要记得把外圈留空。',
  },
  {
    id: 'self',
    group: 'common',
    title: '同色自交',
    fit: '手里已有目标色，想升一档',
    cols: 6,
    cells: SELF,
    note: '一整排同色 A + 上下空行，才会出同色自交的配方（如紫霞月季 + 紫霞月季 → 黑绒月季）；两株同色就够，排越长每天结算的空格越多。',
  },
  {
    id: 'rare-single',
    group: 'rare',
    title: '单株稀有 · 3×3',
    fit: '稀有只有 1 株',
    cols: 3,
    cells: RARE_SINGLE,
    note: '稀有放中心、四角放普通花、四条边的中点留空：每个空格都同时挨着稀有和两株普通，四角之间又互不相邻，不会浪费在普通×普通上。',
  },
  {
    id: 'rare-row',
    group: 'rare',
    title: '整排替换',
    fit: '稀有够一整排',
    cols: 6,
    cells: RARE_ROW,
    note: '把两排交替里的一排整排换成稀有，另一排保留普通：既保留稀有×普通的组合，也能顺手把普通那排继续繁殖。',
  },
]

function PlotCell({ kind, index }: { kind: CellKind; index: number }): ReactNode {
  const label = kind === 'gap' ? '' : kind === 'r' ? '稀有' : kind === 'a' ? 'A' : 'B'
  return (
    <span className="pp-flower-cell" data-kind={kind} data-flower-cell={kind} key={index}>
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
        style={{ '--cols': layout.cols } as React.CSSProperties}
        aria-hidden="true"
      >
        {layout.cells.map((kind, index) => <PlotCell kind={kind} index={index} key={index} />)}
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
