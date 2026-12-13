/**
 * Shared 鲜花杂交 rules and planting layouts.
 *
 * Both the panel (FlowerFamilyList) and the model-facing tool
 * (planet_flower_rules) read this module, so the copy the player sees and the
 * text the agent retrieves cannot drift apart.
 */

export const FLOWER_RULES = [
  { title: '同品种相邻', text: '两株同一花种并排种下；不同花种配不出结果。' },
  { title: '旁边留空地', text: '新花只会长在紧挨两株亲本的虚线格里，所以要给它留出空位。' },
  { title: '每天浇两株', text: '每天给两株各浇一次水；请友邻帮忙浇水能提高成功率。' },
  { title: '次日 06:00 结算', text: '成功的话，新苗会在次日 06:00 长到亲本旁边的空地。' },
  { title: '同色也能自交', text: '两株同色同样能配，例如紫霞月季 + 紫霞月季 → 黑绒月季。' },
  { title: '以配方表为准', text: '社区规则常说「同品质才能配」，但配方表里存在跨品质组合，按配方表来。' },
]

export const FLOWER_LIMITS = '每日蓝花上限 10 朵；同一花种杂交次数多了会退化：蓝 7 次、紫 6 次、金 5 次。'

/** @typedef {'a' | 'b' | 'r' | 'gap'} CellKind */
/** @typedef {{ id: string, group: 'common' | 'rare', title: string, fit: string, cols: number, cells: CellKind[], note: string }} FlowerLayout */

const A = 'a'
const B = 'b'
const R = 'r'
const G = 'gap'

/** @param {CellKind} kind @param {number} count @returns {CellKind[]} */
function row(kind, count) {
  return Array.from({ length: count }, () => kind)
}

/** 5×5 block: border is empty ground, the inner 3×3 alternates A/B. */
function checkerboard(size) {
  /** @type {CellKind[]} */
  const cells = []
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const border = x === 0 || y === 0 || x === size - 1 || y === size - 1
      cells.push(border ? G : (x + y) % 2 === 0 ? A : B)
    }
  }
  return cells
}

/** @type {FlowerLayout[]} */
export const FLOWER_LAYOUTS = [
  {
    id: 'strips',
    group: 'common',
    title: '两排交替',
    fit: '存量 1:1，最省心',
    cols: 6,
    cells: [...row(G, 6), ...row(A, 6), ...row(B, 6), ...row(G, 6)],
    note: '一排 A、一排 B 贴着种，上下各留一空行；浇水沿着两排走一趟就行，想多种就把两排拉长。',
  },
  {
    id: 'checker',
    group: 'common',
    title: '棋盘交错',
    fit: '存量 1:1，邻接更多',
    cols: 5,
    cells: checkerboard(5),
    note: 'A、B 交错铺满里层的 3×3，外圈留一圈空位：邻接组合更多，新芽只能从外圈冒出来。',
  },
  {
    id: 'self',
    group: 'common',
    title: '同色自交',
    fit: '手里已有目标色，想升一档',
    cols: 6,
    cells: [...row(G, 6), ...row(A, 6), ...row(G, 6)],
    note: '一整排同色 A + 上下空行，才会出同色自交的配方（如紫霞月季 + 紫霞月季 → 黑绒月季）；两株同色就够，排越长每天结算的空格越多。',
  },
  {
    id: 'rare-single',
    group: 'rare',
    title: '单株稀有 · 3×3',
    fit: '稀有只有 1 株',
    cols: 3,
    cells: [A, G, A, G, R, G, A, G, A],
    note: '稀有放中心、四角放普通花、四条边的中点留空：每个空格都同时挨着稀有和两株普通，四角之间又互不相邻，不会浪费在普通×普通上。',
  },
  {
    id: 'rare-row',
    group: 'rare',
    title: '整排替换',
    fit: '稀有够一整排',
    cols: 6,
    cells: [...row(G, 6), ...row(R, 6), ...row(A, 6), ...row(G, 6)],
    note: '把两排交替里的一排整排换成稀有，另一排保留普通：既保留稀有×普通的组合，也能顺手把普通那排继续繁殖。',
  },
]

const CELL_MARKS = { a: 'A', b: 'B', r: '稀', gap: '·' }

/** @param {FlowerLayout} layout */
export function layoutRows(layout) {
  const cols = layout.cols > 0 ? layout.cols : 1
  /** @type {string[]} */
  const rows = []
  for (let start = 0; start < layout.cells.length; start += cols) {
    rows.push(layout.cells.slice(start, start + cols).map(cell => CELL_MARKS[cell] ?? '·').join(' '))
  }
  return rows
}

/** @param {string} id */
export function layoutById(id) {
  return FLOWER_LAYOUTS.find(layout => layout.id === id) ?? null
}
