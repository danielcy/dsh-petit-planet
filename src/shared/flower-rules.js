/**
 * Shared 鲜花杂交 rules and planting layouts.
 *
 * Both the panel (FlowerFamilyList) and the model-facing tool
 * (planet_flower_rules) read this module, so the copy the player sees and the
 * text the agent retrieves cannot drift apart.
 *
 * The mechanics below follow 小铭同学qaQ233's community testing (2026-12):
 * judgement is per-plant (a watered flower scans its 8 neighbours and rolls
 * once per compatible partner, at most one success per day), so filling every
 * neighbouring tile silently costs the centre plant its rolls.
 */

export const FLOWER_RULES = [
  { title: '同品种、配方内相邻', text: '八个方向都算相邻；百合只能配百合，颜色要符合配方表。' },
  { title: '逐株判定', text: '被浇过水的花会数周围 8 格：有几株配方内的亲本，就判几次。' },
  { title: '每株每天只成一次', text: '一株花当天最多冒一条新花，不会同时配两株。' },
  { title: '幼苗不算', text: '刚种下的幼苗不能杂交；长成花苞和开花之后都可以。' },
  { title: '别把九宫围满', text: '中心株四周全被占掉，自己拿不到空地，会损失 7～8 次判定——这是「越种越不出」最常见的原因。' },
  { title: '数量决定摆法', text: '两色数量接近用两排交替；稀有只有一两株，用七白围一。' },
]

export const FLOWER_LIMITS = '每日杂交上限（三测）：蓝 10 / 紫 8 / 金 6 株；采摘退化：蓝 7 次、紫 6 次、金 5 次。基础花田 240 朵自己浇就能吃满上限。'

/** @typedef {'a' | 'b' | 'r' | 'gap'} CellKind */
/** @typedef {'common' | 'rare' | 'avoid'} LayoutGroup */
/** @typedef {{ id: string, group: LayoutGroup, title: string, fit: string, cols: number, cells: CellKind[], note: string, warn?: boolean }} FlowerLayout */

const A = 'a'
const B = 'b'
const R = 'r'
const G = 'gap'

/** @param {CellKind} kind @param {number} count @returns {CellKind[]} */
function row(kind, count) {
  return Array.from({ length: count }, () => kind)
}

/** @type {FlowerLayout[]} */
export const FLOWER_LAYOUTS = [
  {
    id: 'strips',
    group: 'common',
    title: '两排交替',
    fit: '两色数量接近',
    cols: 6,
    cells: [...row(G, 6), ...row(A, 6), ...row(B, 6), ...row(G, 6)],
    note: 'A、B 各一排贴着种，上下留空行。中间每株都挨着对面两株，一天能判 4 次；想多种就把两排拉长，新手最稳。',
  },
  {
    id: 'corner',
    group: 'common',
    title: '3×3 挖一角',
    fit: '同色自交',
    cols: 3,
    cells: [A, A, G, A, A, A, A, A, A],
    note: '整块同色，挖掉一个角当出芽口；把单元横向复制，一次浇水正好盖住 9 格。自交升一档（紫霞月季 → 黑绒月季）用它。',
  },
  {
    id: 'seven',
    group: 'rare',
    title: '七白围一',
    fit: '稀有只有 1～2 株',
    cols: 3,
    cells: [G, A, A, A, R, A, A, A, A],
    note: '稀有放中心，7 株普通花围住，空出一角：稀有这一株每天最多判 7 次。普通多、稀有少时，比四角留空更划算。',
  },
  {
    id: 'rare-row',
    group: 'rare',
    title: '整排替换',
    fit: '稀有够一整排',
    cols: 6,
    cells: [...row(G, 6), ...row(R, 6), ...row(A, 6), ...row(G, 6)],
    note: '把两排交替里的一排整排换成稀有，另一排保留普通：稀有整排都能吃到判定，普通那排继续繁殖。',
  },
  {
    id: 'full',
    group: 'avoid',
    title: '九宫围满',
    fit: '别这样摆',
    cols: 3,
    cells: [A, A, A, A, R, A, A, A, A],
    warn: true,
    note: '中心株四个方向全被占，自己拿不到空地，直接损失 7～8 次判定。留一个缺口，比多塞一株强。',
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
