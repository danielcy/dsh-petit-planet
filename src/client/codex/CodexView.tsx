/**
 * Codex browser: category cards → subcategory grid → entry detail.
 *
 * This view is self-contained on purpose: it owns its cream-paper styling
 * (prefixed `pp-codex-`) and never touches the shared panel theme. It renders
 * under SSR, so browser APIs are only reached from effects and event handlers.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

export interface CatalogFact {
  label: string
  value: string
}

export interface CatalogLocationIsland {
  name: string
  zone: string
  zoneName: string
  code?: string
}

export interface CatalogCondition {
  kind: 'island-state'
  value: 'rich' | 'bounty'
  label: string
  badge: string
  hint?: string
}

export interface CatalogSeason {
  value: string
  label: string
  badge: string
  hint?: string
}

export interface CatalogAppearance {
  seasons?: string[]
  times?: string[]
  weathers?: string[]
}

export interface CatalogLocations {
  regions: string[]
  islands: CatalogLocationIsland[]
  note?: string
  universal?: boolean
  condition?: CatalogCondition
  season?: CatalogSeason
  appearance?: CatalogAppearance
}

export type FlowerSource = 'seed' | 'islet' | 'hybrid'

export interface FlowerGrowth {
  familyId: string
  familyName: string
  source: FlowerSource
  maturityDays: number
  stages: string[]
  harvest: string
  origin: string | null
  note: string | null
}

export interface CatalogRecipeSlot {
  /** BWIKI 原文，如「紫色水果」「水果/鲜花」。 */
  text: string
  /** 槽位要求的品质（如「紫色」），或 null 表示不限。 */
  quality: string | null
  /** 去掉品质前缀、按 / 拆开的材料名；可用来按原料反查。 */
  names: string[]
}

export interface CatalogRecipe {
  /** 同一材料需要两份时会出现两个相同槽位，不要合并。 */
  slots: CatalogRecipeSlot[]
}

export interface CatalogPrice {
  amount: number
  currency: string
}

export interface CatalogItem {
  id: string
  name: string
  /** 公测改名前的旧名，仅用于搜索。 */
  aliases?: string[]
  category: string
  subcategory: string
  quality: string
  qualityLevel: number | null
  icon: string
  description: string
  facts: CatalogFact[]
  purchasePrice?: CatalogPrice | null
  sellPrice?: CatalogPrice | null
  locations?: CatalogLocations
  growth?: FlowerGrowth
  recipe?: CatalogRecipe
}

export interface CatalogSubcategory {
  id: string
  name: string
  count: number
}

export interface CatalogLike {
  name: string
  detail?: string
  icon?: string
}

export interface CatalogNeighbor {
  id: string
  name: string
  job: string
  birthday: string
  origin: string
  introTitle?: string
  introText: string
  avatar: string
  portrait?: string
  likes: CatalogLike[]
  giftGuide?: Record<string, string>
}

export interface CatalogCategory {
  id: string
  name: string
  count: number
  /** The snapshot uses objects; tolerate bare strings from older snapshots. */
  subcategories: Array<CatalogSubcategory | string>
}

export interface Catalog {
  version?: string
  generatedAt?: string
  source?: string
  dataSources?: CatalogDataSource[]
  overlay?: CatalogOverlay
  categories: CatalogCategory[]
  items: CatalogItem[]
  neighbors: CatalogNeighbor[]
}

export interface CatalogDataSource {
  id: string
  label: string
  fetchedAt?: string
  scope?: string
}

export interface CatalogOverlay {
  applied: boolean
  state: string
  generatedAt?: string | null
  snapshotFetchedAt?: string | null
  lastSuccessAt?: string | null
  refreshResult?: string | null
  source?: string | null
  warning?: string
  reason?: string
  warnings?: string[]
  added?: number
  updated?: number
  skipped?: number
}

/** Displayed progress of one category, e.g. `{ cur: 12, total: 887 }`. */
export type CodexProgress = Record<string, { cur: number; total: number }>

export type CodexViewName = 'index' | 'category' | 'entry'

/**
 * Optional navigation seed. The panel always mounts on the index; deep links
 * and server-rendered tests can open a category, an entry, or search results.
 */
export interface CodexInitialState {
  view?: CodexViewName
  categoryId?: string
  entryId?: string
  search?: string
}

export interface CodexViewProps {
  catalog: Catalog
  progress?: CodexProgress
  onExit?: () => void
  initial?: CodexInitialState
}

export interface FormattedQuality {
  key: string | null
  label: string
  color: string
}

/** 品质 → 色值。幻彩 uses a gradient, see `qualityStyle`. */
export const QUALITY_COLORS: Record<string, string> = {
  幻彩: '#B388EB',
  金: '#D9A13B',
  紫: '#9A6FD0',
  蓝: '#5E8FC7',
  绿: '#6B9C6E',
  白: '#B4A996',
}

const DEFAULT_QUALITY_COLOR = QUALITY_COLORS['白'] ?? '#B4A996'

/** Input-to-result debounce, in milliseconds. */
export const SEARCH_DEBOUNCE_MS = 200

/** Entries per page in the category grid. */
export const CATEGORY_BATCH_SIZE = 60

/** Hard cap for rendered search results; the count still reports the total. */
export const SEARCH_RESULT_LIMIT = 200

export const ALL_SUBCATEGORIES = '全部'

export const NEIGHBOR_CATEGORY_ID = '友邻'

/**
 * Normalizes quality spellings to one of the six keys. Handles `金色`,
 * `紫色` … as well as the bare keys.
 */
export function normalizeQuality(quality: string | null | undefined): string | null {
  const raw = (quality ?? '').trim()
  if (raw === '') return null
  if (Object.hasOwn(QUALITY_COLORS, raw)) return raw
  if (raw.endsWith('色')) {
    const bare = raw.slice(0, -1)
    if (Object.hasOwn(QUALITY_COLORS, bare)) return bare
  }
  return null
}

/**
 * Formats a quality label and its swatch color.
 * Unknown qualities keep their label but fall back to the neutral swatch.
 */
export function formatQuality(quality: string | null | undefined): FormattedQuality {
  const label = (quality ?? '').trim()
  const key = normalizeQuality(label)
  if (key === null) {
    return { key: null, label: label === '' ? '未标注' : label, color: DEFAULT_QUALITY_COLOR }
  }
  return { key, label: label === '' ? key : label, color: QUALITY_COLORS[key] ?? DEFAULT_QUALITY_COLOR }
}

function qualityStyle(quality: FormattedQuality): CSSProperties {
  if (quality.key === '幻彩') {
    return {
      background: 'linear-gradient(135deg,#8FD3E8 0%,#B388EB 34%,#F5C84B 68%,#E1624A 100%)',
      borderColor: 'rgba(255,253,246,.62)',
      color: '#FFFDF6',
    }
  }
  const ink = readableInk(quality.color)
  return {
    background: quality.color,
    borderColor: 'rgba(255,253,246,.55)',
    color: ink,
    textShadow: ink === '#3A2E22' ? 'none' : '0 1px 1px rgba(58,46,34,.28)',
  }
}

/** Picks dark or light badge text for a filled swatch, by perceived brightness. */
function readableInk(hex: string): string {
  const value = hex.replace('#', '')
  if (value.length !== 6) return '#FFFDF6'
  const red = Number.parseInt(value.slice(0, 2), 16)
  const green = Number.parseInt(value.slice(2, 4), 16)
  const blue = Number.parseInt(value.slice(4, 6), 16)
  if (Number.isNaN(red) || Number.isNaN(green) || Number.isNaN(blue)) return '#FFFDF6'
  return (red * 299 + green * 587 + blue * 114) / 1000 > 150 ? '#3A2E22' : '#FFFDF6'
}

export function initialOf(name: string | null | undefined): string {
  const chars = Array.from((name ?? '').trim())
  return chars.length > 0 ? (chars[0] ?? '?') : '?'
}

export function subcategoryName(subcategory: CatalogSubcategory | string): string {
  return typeof subcategory === 'string' ? subcategory : subcategory.name
}

function isNeighborCategory(category: CatalogCategory): boolean {
  return category.id === NEIGHBOR_CATEGORY_ID || category.name === NEIGHBOR_CATEGORY_ID
}

function countText(category: CatalogCategory, catalog: Catalog): string {
  const unit = isNeighborCategory(category) ? '位' : '件'
  const count = typeof category.count === 'number'
    ? category.count
    : isNeighborCategory(category) ? catalog.neighbors.length : catalog.items.filter(item => item.category === category.id).length
  return `${count} ${unit}`
}

function totalText(catalog: Catalog): string {
  const total = catalog.items.length + catalog.neighbors.length
  return `${total} 条收藏`
}

function priceText(price: CatalogPrice | null | undefined): string | null {
  if (price === null || price === undefined) return null
  if (!Number.isFinite(price.amount) || typeof price.currency !== 'string' || price.currency.trim() === '') return null
  return `${price.amount} ${price.currency}`
}

function dataSourceTime(catalog: Catalog): string | null {
  return catalog.overlay?.snapshotFetchedAt
    ?? catalog.overlay?.generatedAt
    ?? catalog.generatedAt
    ?? null
}

function dataSourceText(catalog: Catalog): string | null {
  const sources = Array.isArray(catalog.dataSources)
    ? catalog.dataSources
        .map(source => (source && typeof source.label === 'string' ? source.label.trim() : ''))
        .filter(Boolean)
    : []
  if (sources.length > 0) return `数据来源：${sources.join('；')}。`
  return typeof catalog.source === 'string' && catalog.source.trim() !== ''
    ? `数据来源：${catalog.source.trim()}。`
    : null
}

function dataStatusText(catalog: Catalog): string {
  const overlay = catalog.overlay
  if (overlay?.state === 'invalid') {
    const reason = overlay.reason || overlay.warning
    return `本地覆盖快照无效，已回退随包基线${reason ? `（${reason}）` : ''}。`
  }
  if (overlay?.applied === true) {
    const added = Number.isFinite(overlay.added) ? `新增 ${overlay.added} 条` : ''
    const updated = Number.isFinite(overlay.updated) ? `更新 ${overlay.updated} 条` : ''
    const parts = [added, updated].filter(Boolean).join('，')
    const last = overlay.lastSuccessAt ? `，上次成功 ${overlay.lastSuccessAt}` : ''
    return `本地覆盖快照：生效中${parts ? `（${parts}）` : ''}${last}。`
  }
  return '本地覆盖快照：未启用（当前使用随包基线）。'
}

function DataStatus(props: { catalog: Catalog }): ReactNode {
  const { catalog } = props
  const sourceTime = dataSourceTime(catalog)
  const sourceText = dataSourceText(catalog)
  const overlay = catalog.overlay
  const state = overlay?.applied === true ? 'applied' : (overlay?.state ?? 'none')
  return (
    <p
      className="pp-codex-datastatus"
      data-codex-data-status="view"
      data-codex-overlay-state={state}
      data-codex-source-time={sourceTime ?? undefined}
    >
      {sourceText === null ? null : `${sourceText}`}
      {sourceTime === null ? null : `数据来源时间：${sourceTime}。`}
      {dataStatusText(catalog)}
    </p>
  )
}

function categoryIcon(
  catalog: Catalog,
  category: CatalogCategory,
): { src: string | undefined; quality: string | undefined } {
  if (isNeighborCategory(category)) {
    return { src: catalog.neighbors.find(neighbor => neighbor.avatar !== '')?.avatar, quality: undefined }
  }
  const item = catalog.items.find(entry => entry.category === category.id && entry.icon !== '')
  return { src: item?.icon, quality: item?.quality }
}

export interface CodexSearchHit {
  kind: 'item' | 'neighbor'
  id: string
  name: string
  meta: string
  icon: string
  quality: string | undefined
}

function itemMatches(item: CatalogItem, needle: string): boolean {
  if (item.name.toLowerCase().includes(needle)) return true
  if (Array.isArray(item.aliases) && item.aliases.some(alias => alias.toLowerCase().includes(needle))) return true
  if (item.recipe === undefined) return false
  const slots = Array.isArray(item.recipe.slots) ? item.recipe.slots : []
  return slots.some(slot =>
    slot.text.toLowerCase().includes(needle)
    || (Array.isArray(slot.names) && slot.names.some(name => name.toLowerCase().includes(needle))),
  )
}

/** Case-insensitive substring match over item/neighbor names, 旧名别名 and 烹饪原料. */
export function searchCatalog(catalog: Catalog, term: string): CodexSearchHit[] {
  const needle = term.trim().toLowerCase()
  if (needle === '') return []

  const hits: CodexSearchHit[] = []
  for (const item of catalog.items) {
    if (itemMatches(item, needle)) {
      hits.push({
        kind: 'item',
        id: item.id,
        name: item.name,
        meta: `${item.category} · ${item.subcategory}`,
        icon: item.icon,
        quality: item.quality,
      })
    }
  }
  for (const neighbor of catalog.neighbors) {
    if (neighbor.name.toLowerCase().includes(needle)) {
      hits.push({
        kind: 'neighbor',
        id: neighbor.id,
        name: neighbor.name,
        meta: [NEIGHBOR_CATEGORY_ID, neighbor.job].filter(Boolean).join(' · '),
        icon: neighbor.avatar,
        quality: undefined,
      })
    }
  }
  return hits
}

interface EntryTile {
  kind: 'item' | 'neighbor'
  id: string
  name: string
  meta: string
  icon: string
  quality: string | undefined
}

function CodexImage(props: {
  src: string | undefined
  name: string
  alt?: string
  quality?: string
  className?: string
  fallbackColor?: string
}): ReactNode {
  const [broken, setBroken] = useState(false)
  const source = (props.src ?? '').trim()
  const className = `pp-codex-img${props.className === undefined ? '' : ` ${props.className}`}`

  if (source === '' || broken) {
    const tint = props.fallbackColor ?? formatQuality(props.quality).color
    return (
      <span
        className={`${className} pp-codex-imgfb`}
        style={{ background: tint }}
        role="img"
        aria-label={props.alt ?? props.name}
      >
        <span aria-hidden="true">{initialOf(props.name)}</span>
      </span>
    )
  }

  return (
    <img
      className={className}
      src={source}
      alt={props.alt ?? props.name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  )
}

function EmptyState(props: { title: string; hint: string; kind: string }): ReactNode {
  return (
    <div className="pp-codex-empty" data-codex-empty={props.kind}>
      <div className="pp-codex-empty-mark" aria-hidden="true">◇</div>
      <p className="pp-codex-empty-title">{props.title}</p>
      <p className="pp-codex-empty-hint">{props.hint}</p>
    </div>
  )
}

const ZONE_TONE: Record<string, string> = {
  h83: '#7FA86A',
  h84: '#7FB6D6',
  t31: '#D9A24A',
}

function Distribution(props: { locations: CatalogLocations }): ReactNode {
  const { locations } = props
  const regions = Array.isArray(locations.regions) ? locations.regions : []
  const islands = Array.isArray(locations.islands) ? locations.islands : []
  const condition = locations.condition
  const season = locations.season
  const appearance = locations.appearance
  const appearanceChips = [
    ...(appearance?.times ?? []),
    ...(appearance?.weathers ?? []),
    ...(appearance?.seasons ?? []),
  ]
  const empty =
    regions.length === 0 &&
    islands.length === 0 &&
    locations.note === undefined &&
    condition === undefined &&
    season === undefined &&
    appearanceChips.length === 0
  if (empty) return null

  const hasIslands = islands.length > 0
  const hasGate = condition !== undefined || season !== undefined

  return (
    <section
      className="pp-codex-dist"
      data-codex-dist={hasIslands ? 'islands' : locations.note === undefined ? 'condition' : 'region'}
    >
      <div className="pp-codex-dist-head">
        <h3 className="pp-codex-sec">分布</h3>
        {regions.length === 0 ? null : (
          <div className="pp-codex-dist-regions">
            {regions.map((region) => (
              <span className="pp-codex-dist-region" key={region}>
                {region}
              </span>
            ))}
          </div>
        )}
      </div>

      {condition === undefined ? null : (
        <p className="pp-codex-dist-gate" data-codex-condition={condition.value} title={condition.hint}>
          <b>{condition.badge}</b>
          <span>普通岛屿遇不到这个颜色</span>
        </p>
      )}
      {season === undefined ? null : (
        <p className="pp-codex-dist-gate pp-codex-dist-season" data-codex-season={season.value} title={season.hint}>
          <b>{season.badge}</b>
          <span>只在 {season.label} 的星屿上出现</span>
        </p>
      )}

      {islands.length === 0 ? null : (
        <ul className="pp-codex-dist-islands">
          {islands.map((island) => (
            <li
              className="pp-codex-dist-island"
              key={`${island.zone}-${island.name}`}
              style={{ '--pp-zone': ZONE_TONE[island.zone] ?? '#D3BC8E' } as CSSProperties}
            >
              <i aria-hidden="true" />
              {island.name}
            </li>
          ))}
        </ul>
      )}

      {appearanceChips.length === 0 ? null : (
        <div className="pp-codex-dist-appear" data-codex-appear="true">
          <span className="pp-codex-dist-appear-label">出现条件</span>
          {appearanceChips.map((chip) => (
            <span className="pp-codex-dist-appear-chip" key={chip}>
              {chip}
            </span>
          ))}
        </div>
      )}

      {locations.note === undefined ? null : <p className="pp-codex-dist-note">{locations.note}</p>}
      {hasGate ? (
        <p className="pp-codex-dist-legend">
          丰富 / 丰饶之屿是登岛时随机触发的稀有状态，不是固定产地。
        </p>
      ) : null}
      <p className="pp-codex-dist-source">
        {hasIslands || locations.note !== undefined
          ? '社区整理的星屿产出，版本差异以游戏内为准'
          : '社区整理的出没条件，版本差异以游戏内为准'}
      </p>
    </section>
  )
}

const GROW_SOURCE_LABEL: Record<FlowerSource, string> = {
  seed: '星球花 · 种子',
  islet: '星海花 · 种子',
  hybrid: '杂交获得',
}

function Growth(props: { growth: FlowerGrowth; name: string }): ReactNode {
  const { growth } = props
  const stages = Array.isArray(growth.stages) ? growth.stages : []
  if (stages.length === 0) return null

  return (
    <section className="pp-codex-growth" data-codex-growth={growth.source}>
      <div className="pp-codex-grow-head">
        <h3 className="pp-codex-sec">生长过程</h3>
        <div className="pp-codex-grow-badges">
          <span className="pp-codex-grow-badge">{GROW_SOURCE_LABEL[growth.source]}</span>
          <span className="pp-codex-grow-badge pp-codex-grow-days">成熟 {growth.maturityDays} 天</span>
        </div>
      </div>
      <ol className="pp-codex-grow-steps">
        {stages.map((stage, index) => (
          <li className="pp-codex-grow-step" key={`${stage}-${index}`}>
            <span className="pp-codex-grow-pill">{stage}</span>
            <i className="pp-codex-grow-arrow" aria-hidden="true">
              →
            </i>
          </li>
        ))}
        <li className="pp-codex-grow-step pp-codex-grow-step-final">
          <span className="pp-codex-grow-harvest">{growth.harvest}</span>
          <span className="pp-codex-grow-pill pp-codex-grow-pill-final">{props.name}</span>
        </li>
      </ol>
      {growth.note === null ? null : <p className="pp-codex-grow-note">{growth.note}</p>}
      <p className="pp-codex-grow-hint">图鉴收录的是采摘后的花朵；花株留在原地还能继续开花。</p>
    </section>
  )
}

const APPEARANCE_FACT_LABELS = new Set(['活跃季节', '出没时间', '活跃天气'])

function Recipe(props: { recipe: CatalogRecipe }): ReactNode {
  const slots = Array.isArray(props.recipe.slots) ? props.recipe.slots : []
  if (slots.length === 0) return null

  return (
    <section className="pp-codex-recipe" data-codex-recipe="true">
      <div className="pp-codex-recipe-head">
        <h3 className="pp-codex-sec">烹饪原料</h3>
        <span className="pp-codex-recipe-count">{slots.length} 个槽位</span>
      </div>
      <ul className="pp-codex-recipe-slots">
        {slots.map((slot, index) => {
          const quality = formatQuality(slot.quality)
          const key = quality.key
          return (
            <li
              className="pp-codex-recipe-slot"
              key={`${slot.text}-${index}`}
              data-codex-slot-quality={key ?? 'any'}
              style={key === null ? undefined : ({ '--pp-slot-color': quality.color } as CSSProperties)}
            >
              {slot.text}
            </li>
          )
        })}
      </ul>
      <p className="pp-codex-recipe-source">配方来自 BWIKI / planet_wiki 1.0 公测图鉴（社区整理），版本差异以游戏内为准</p>
    </section>
  )
}

function ItemEntry(props: { item: CatalogItem }): ReactNode {
  const { item } = props
  const quality = formatQuality(item.quality)
  const description = typeof item.description === 'string' ? item.description.trim() : ''
  const hasAppearance = item.locations?.appearance !== undefined
  const facts = hasAppearance
    ? item.facts.filter((fact) => !APPEARANCE_FACT_LABELS.has(fact.label))
    : item.facts
  const prices = [
    { key: 'purchase', label: '购买价', value: priceText(item.purchasePrice) },
    { key: 'sell', label: '售价', value: priceText(item.sellPrice) },
  ].filter((entry): entry is { key: string; label: string; value: string } => entry.value !== null)

  return (
    <article className="pp-codex-entry" data-codex-entry={item.id}>
      <div className="pp-codex-herocard">
        <CodexImage
          className="pp-codex-heroimg"
          src={item.icon}
          name={item.name}
          quality={item.quality}
          alt={item.name}
        />
        <h2 className="pp-codex-entryname">{item.name}</h2>
        <div className="pp-codex-badges">
          <span
            className="pp-codex-qbadge"
            style={qualityStyle(quality)}
            data-codex-quality={quality.key ?? 'unknown'}
          >
            {quality.label}
          </span>
          <span className="pp-codex-tag">{item.category}</span>
          {item.subcategory === '' ? null : <span className="pp-codex-tag">{item.subcategory}</span>}
        </div>
      </div>

      {description === '' ? null : <p className="pp-codex-desc">{description}</p>}

      {prices.length === 0 ? null : (
        <>
          <h3 className="pp-codex-sec">价格</h3>
          <dl className="pp-codex-prices" data-codex-prices="item">
            {prices.map((price) => (
              <div className="pp-codex-price" key={price.key} data-codex-price={price.key}>
                <dt>{price.label}</dt>
                <dd>{price.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {facts.length === 0 ? null : (
        <>
          <h3 className="pp-codex-sec">条目档案</h3>
          <dl className="pp-codex-facts" data-codex-facts="item">
            {facts.map((fact, index) => (
              <div className="pp-codex-fact" key={`${fact.label}-${index}`}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {item.recipe === undefined ? null : <Recipe recipe={item.recipe} />}

      {item.growth === undefined ? null : <Growth growth={item.growth} name={item.name} />}

      {item.locations === undefined ? null : <Distribution locations={item.locations} />}
    </article>
  )
}

function NeighborEntry(props: { neighbor: CatalogNeighbor }): ReactNode {
  const { neighbor } = props
  const gifts = neighbor.giftGuide === undefined ? [] : Object.entries(neighbor.giftGuide)
  const likes = Array.isArray(neighbor.likes) ? neighbor.likes : []
  const hasIntro = (neighbor.introTitle ?? '') !== '' || (neighbor.introText ?? '') !== ''

  return (
    <article className="pp-codex-entry" data-codex-entry={neighbor.id}>
      <div className="pp-codex-herocard pp-codex-herocard-neighbor">
        <CodexImage
          className="pp-codex-heroimg"
          src={neighbor.portrait || neighbor.avatar}
          name={neighbor.name}
          fallbackColor="#8FD3E8"
          alt={neighbor.name}
        />
        <h2 className="pp-codex-entryname">{neighbor.name}</h2>
        <div className="pp-codex-badges">
          <span className="pp-codex-qbadge pp-codex-qbadge-neighbor">{NEIGHBOR_CATEGORY_ID}</span>
          {neighbor.job === '' ? null : <span className="pp-codex-tag">{neighbor.job}</span>}
        </div>
      </div>

      <h3 className="pp-codex-sec">友邻档案</h3>
      <dl className="pp-codex-facts" data-codex-facts="neighbor">
        <div className="pp-codex-fact">
          <dt>生日</dt>
          <dd>{neighbor.birthday === '' ? '—' : neighbor.birthday}</dd>
        </div>
        <div className="pp-codex-fact">
          <dt>职业</dt>
          <dd>{neighbor.job === '' ? '—' : neighbor.job}</dd>
        </div>
        <div className="pp-codex-fact">
          <dt>来历</dt>
          <dd>{neighbor.origin === '' ? '—' : neighbor.origin}</dd>
        </div>
      </dl>

      {hasIntro ? (
        <>
          <h3 className="pp-codex-sec">介绍</h3>
          {neighbor.introTitle === undefined || neighbor.introTitle === '' ? null : (
            <p className="pp-codex-intro-title">{neighbor.introTitle}</p>
          )}
          <p className="pp-codex-desc">{neighbor.introText}</p>
        </>
      ) : null}

      <h3 className="pp-codex-sec">喜好礼物</h3>
      {gifts.length === 0 ? null : (
        <dl className="pp-codex-gifts">
          {gifts.map(([label, value]) => (
            <div className="pp-codex-gift" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {likes.length === 0 ? (
        <p className="pp-codex-note">暂时没有记录喜好。</p>
      ) : (
        <div className="pp-codex-likes">
          {likes.map((like, index) => (
            <div className="pp-codex-like" key={`${like.name}-${index}`}>
              <CodexImage
                className="pp-codex-likeicon"
                src={like.icon}
                name={like.name}
                fallbackColor="#D3BC8E"
                alt={like.name}
              />
              <div className="pp-codex-likemain">
                <div className="pp-codex-likename">{like.name}</div>
                {like.detail === undefined || like.detail === '' ? null : (
                  <p className="pp-codex-likedetail">{like.detail}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  )
}

export function CodexView(props: CodexViewProps): ReactNode {
  const { catalog, progress, onExit, initial } = props
  const categories = useMemo(() => catalog.categories ?? [], [catalog.categories])
  const [view, setView] = useState<CodexViewName>(initial?.view ?? 'index')
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null)
  const [subcategory, setSubcategory] = useState(ALL_SUBCATEGORIES)
  const [limit, setLimit] = useState(CATEGORY_BATCH_SIZE)
  const [entryId, setEntryId] = useState<string | null>(initial?.entryId ?? null)
  const [entryFrom, setEntryFrom] = useState<'index' | 'category' | 'search'>('index')
  const [query, setQuery] = useState(initial?.search ?? '')
  const [settledQuery, setSettledQuery] = useState((initial?.search ?? '').trim())
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  // Scroll offsets survive the unmount of a screen. Index is a single bucket;
  // each category keeps one offset per subcategory.
  const scrollMemory = useRef<Map<string, number>>(new Map())

  useEffect(() => {
    const term = query.trim()
    if (term === settledQuery) return
    const timer = setTimeout(() => setSettledQuery(term), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query, settledQuery])

  const activeCategory = useMemo(
    () => categories.find(category => category.id === categoryId) ?? categories[0],
    [categories, categoryId],
  )
  const neighborMode = activeCategory !== undefined && isNeighborCategory(activeCategory)
  const searchHits = useMemo(() => searchCatalog(catalog, settledQuery), [catalog, settledQuery])
  const searchActive = view !== 'entry' && settledQuery !== ''

  const subcategories = useMemo(() => {
    if (activeCategory === undefined || neighborMode) return []
    return (activeCategory.subcategories ?? []).map(subcategoryName)
  }, [activeCategory, neighborMode])

  const tileEntries = useMemo<EntryTile[]>(() => {
    if (activeCategory === undefined) return []
    if (neighborMode) {
      return catalog.neighbors.map(neighbor => ({
        kind: 'neighbor',
        id: neighbor.id,
        name: neighbor.name,
        meta: neighbor.job,
        icon: neighbor.avatar,
        quality: undefined,
      }))
    }
    return catalog.items
      .filter(item => item.category === activeCategory.id)
      .filter(item => subcategory === ALL_SUBCATEGORIES || item.subcategory === subcategory)
      .map(item => ({
        kind: 'item',
        id: item.id,
        name: item.name,
        meta: item.subcategory,
        icon: item.icon,
        quality: item.quality,
      }))
  }, [activeCategory, catalog.items, catalog.neighbors, neighborMode, subcategory])

  const visibleEntries = tileEntries.slice(0, limit)
  const hasMore = visibleEntries.length < tileEntries.length

  // `${view}:${categoryId}:${subcategory}`; the index has one bucket and the
  // entry screen is never restored.
  const scrollKey = view === 'index'
    ? 'index::'
    : `${view}:${activeCategory?.id ?? categoryId ?? ''}:${subcategory}`

  useLayoutEffect(() => {
    // Entries start at the top; only the index and category grids are restored.
    if (view === 'entry') return
    const node = scrollRef.current
    if (node === null) return
    node.scrollTop = scrollMemory.current.get(scrollKey) ?? 0
  }, [scrollKey, view])

  useEffect(() => {
    if (!hasMore) return
    const node = sentinelRef.current
    if (node === null) return
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setLimit(current => current + CATEGORY_BATCH_SIZE)
        }
      },
      { root: scrollRef.current, rootMargin: '240px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
    // Re-attach whenever the grid can remount (screen switch, subcategory,
    // search overlay) so the fresh sentinel is observed too.
  }, [hasMore, view, activeCategory?.id, subcategory, searchActive, visibleEntries.length])

  const selectedItem = useMemo(
    () => (entryId === null ? undefined : catalog.items.find(item => item.id === entryId)),
    [catalog.items, entryId],
  )
  const selectedNeighbor = useMemo(
    () => (entryId === null ? undefined : catalog.neighbors.find(neighbor => neighbor.id === entryId)),
    [catalog.neighbors, entryId],
  )

  function openCategory(id: string): void {
    rememberScroll()
    setCategoryId(id)
    setSubcategory(ALL_SUBCATEGORIES)
    setLimit(CATEGORY_BATCH_SIZE)
    setView('category')
  }

  function openEntry(kind: 'item' | 'neighbor', id: string, from: 'index' | 'category' | 'search'): void {
    rememberScroll()
    setEntryId(id)
    setEntryFrom(from)
    setView('entry')
  }

  function backFromEntry(): void {
    rememberScroll()
    if (entryFrom === 'category' && categoryId !== null) {
      setView('category')
      return
    }
    setView('index')
  }

  function backFromCategory(): void {
    rememberScroll()
    clearSearch()
    setView('index')
  }

  function pickSubcategory(name: string): void {
    rememberScroll()
    setSubcategory(name)
    setLimit(CATEGORY_BATCH_SIZE)
  }

  function clearSearch(): void {
    setQuery('')
    setSettledQuery('')
  }

  function rememberScroll(): void {
    const node = scrollRef.current
    if (node === null) return
    scrollMemory.current.set(scrollKey, node.scrollTop)
  }

  const qualityOfSearchHit = (hit: CodexSearchHit): CSSProperties => ({
    background: formatQuality(hit.quality).color,
  })

  function renderIndex(): ReactNode {
    return (
      <>
        <div className="pp-codex-grid" data-codex-categories>
          {categories.map(category => {
            const icon = categoryIcon(catalog, category)
            const record = progress?.[category.id]
            const percent = record !== undefined && record.total > 0
              ? Math.max(0, Math.min(100, (record.cur / record.total) * 100))
              : 0
            return (
              <button
                type="button"
                className="pp-codex-card"
                key={category.id}
                data-codex-category={category.id}
                data-codex-count={typeof category.count === 'number' ? category.count : undefined}
                onClick={() => openCategory(category.id)}
              >
                <div className="pp-codex-cardtop">
                  <CodexImage
                    className="pp-codex-cardicon"
                    src={icon.src}
                    name={category.name}
                    quality={icon.quality}
                    alt={category.name}
                  />
                  <span className="pp-codex-cardmeta">
                    <span className="pp-codex-cardname">{category.name}</span>
                    <span className="pp-codex-cardcount">{countText(category, catalog)}</span>
                  </span>
                </div>
                {record === undefined ? null : (
                  <span className="pp-codex-cardprogress" aria-hidden="true">
                    <span className="pp-codex-cardbar" style={{ width: `${percent}%` }} />
                  </span>
                )}
                {record === undefined ? null : (
                  <span className="pp-codex-badge" data-codex-progress={category.id}>
                    {record.cur}/{record.total}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <p className="pp-codex-footnote">
          图鉴为本地快照，共 {totalText(catalog)}。选择分类开始浏览。
        </p>
      </>
    )
  }

  function renderSearchResults(): ReactNode {
    if (searchHits.length === 0) {
      return (
        <EmptyState
          kind="search"
          title="没有找到匹配的图鉴条目"
          hint="试试更短的关键词，或换一个名字。搜索会覆盖全部分类。"
        />
      )
    }

    const shown = searchHits.slice(0, SEARCH_RESULT_LIMIT)
    return (
      <>
        <p className="pp-codex-resultcount">
          全部分类 · {searchHits.length} 条结果
          {searchHits.length > shown.length ? `（显示前 ${shown.length} 条）` : ''}
        </p>
        <div className="pp-codex-results">
          {shown.map(hit => (
            <button
              type="button"
              className="pp-codex-result"
              key={`${hit.kind}:${hit.id}`}
              data-codex-search-hit={`${hit.kind}:${hit.id}`}
              onClick={() => openEntry(hit.kind, hit.id, 'search')}
            >
              <CodexImage
                className="pp-codex-resulticon"
                src={hit.icon}
                name={hit.name}
                quality={hit.quality}
                alt=""
              />
              <span className="pp-codex-resultmain">
                <span className="pp-codex-resultname">{hit.name}</span>
                <span className="pp-codex-resultmeta">{hit.meta}</span>
              </span>
              <span className="pp-codex-dot" style={qualityOfSearchHit(hit)} aria-hidden="true" />
            </button>
          ))}
        </div>
      </>
    )
  }

  function renderCategory(): ReactNode {
    if (activeCategory === undefined) {
      return <EmptyState kind="category" title="还没有图鉴数据" hint="数据快照为空。" />
    }

    return (
      <>
        {subcategories.length === 0 ? null : (
          <div className="pp-codex-pills" role="group" aria-label="子类筛选">
            {[ALL_SUBCATEGORIES, ...subcategories].map(name => (
              <button
                type="button"
                className="pp-codex-pill"
                key={name}
                data-active={name === subcategory ? 'true' : 'false'}
                onClick={() => pickSubcategory(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        <p className="pp-codex-shown" data-codex-shown>
          已显示 {visibleEntries.length} / {tileEntries.length}
        </p>

        {tileEntries.length === 0 ? (
          <EmptyState kind="category" title="这个分类还没有条目" hint="换一个子类看看吧。" />
        ) : (
          <div className="pp-codex-items">
            {visibleEntries.map(entry => (
              <button
                type="button"
                className="pp-codex-item"
                key={`${entry.kind}:${entry.id}`}
                data-codex-item={entry.id}
                onClick={() => openEntry(entry.kind, entry.id, 'category')}
              >
                <CodexImage
                  className="pp-codex-itemicon"
                  src={entry.icon}
                  name={entry.name}
                  quality={entry.quality}
                  alt=""
                />
                <span className="pp-codex-itemname">{entry.name}</span>
                <span className="pp-codex-itemmeta">{entry.meta}</span>
              </button>
            ))}
          </div>
        )}

        {hasMore ? <div className="pp-codex-sentinel" ref={sentinelRef} aria-hidden="true" /> : null}
        {hasMore ? null : <p className="pp-codex-end">已到底部</p>}
      </>
    )
  }

  function renderEntry(): ReactNode {
    if (selectedItem !== undefined) return <ItemEntry item={selectedItem} />
    if (selectedNeighbor !== undefined) return <NeighborEntry neighbor={selectedNeighbor} />
    return <EmptyState kind="entry" title="没有找到这个条目" hint="它可能已被移出图鉴，返回重新选择。" />
  }

  return (
    <div
      className="pp-codex"
      data-codex-view={view}
      data-codex-search={settledQuery === '' ? undefined : settledQuery}
    >
      <style>{CODEX_CSS}</style>

      <header className="pp-codex-head">
        {view === 'index' ? (
          <>
            <div className="pp-codex-heading">
              <h1 className="pp-codex-title">图鉴</h1>
              <span className="pp-codex-subtitle">{totalText(catalog)}</span>
            </div>
            {onExit === undefined ? null : (
              <button type="button" className="pp-codex-exit" onClick={onExit}>
                退出
              </button>
            )}
          </>
        ) : view === 'category' ? (
          <>
            <button type="button" className="pp-codex-back" onClick={backFromCategory}>
              ← 图鉴
            </button>
            <div className="pp-codex-heading">
              <h1 className="pp-codex-title">{activeCategory?.name ?? '图鉴'}</h1>
              <span className="pp-codex-subtitle">
                {activeCategory === undefined ? '' : countText(activeCategory, catalog)}
              </span>
            </div>
          </>
        ) : (
          <>
            <button type="button" className="pp-codex-back" onClick={backFromEntry}>
              ← 返回
            </button>
            <div className="pp-codex-heading">
              <h1 className="pp-codex-title">图鉴条目</h1>
            </div>
          </>
        )}
      </header>

      {view === 'entry' ? null : (
        <div className="pp-codex-search">
          <span className="pp-codex-searchicon" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="M13 13l4 4" strokeLinecap="round" />
            </svg>
          </span>
          <input
            className="pp-codex-searchinput"
            type="search"
            value={query}
            placeholder="搜索全部图鉴"
            aria-label="搜索全部图鉴"
            enterKeyHint="search"
            onChange={event => setQuery(event.target.value)}
          />
          {query === '' ? null : (
            <button type="button" className="pp-codex-searchclear" aria-label="清空搜索" onClick={clearSearch}>
              ×
            </button>
          )}
        </div>
      )}

      <div className="pp-codex-scroll" ref={scrollRef}>
        {searchActive ? renderSearchResults() : view === 'index' ? renderIndex() : view === 'category' ? renderCategory() : renderEntry()}
        <DataStatus catalog={catalog} />
      </div>
    </div>
  )
}

export default CodexView

const CODEX_CSS = `
.pp-codex{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  color:#3A2E22;background:radial-gradient(130% 80% at 8% -8%,#FFFDF6 0%,#FBF3E2 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-codex::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}
.pp-codex *,.pp-codex *::before,.pp-codex *::after{box-sizing:border-box;}
.pp-codex-head{position:relative;z-index:1;display:flex;align-items:center;gap:10px;padding:14px 14px 8px;flex:none;}
.pp-codex-heading{min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-codex-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.12em;line-height:1.2;color:#3A2E22;}
.pp-codex-subtitle{font-size:10.5px;color:#7A6550;letter-spacing:.04em;}
.pp-codex-exit{margin-left:auto;flex:none;font-size:11px;font-weight:700;color:#7A6550;padding:5px 11px;
  border-radius:99px;border:1px solid rgba(211,188,142,.95);background:rgba(255,253,246,.7);cursor:pointer;}
.pp-codex-exit:hover{color:#3A2E22;border-color:#F5C84B;background:#FFFDF6;}
.pp-codex-back{margin-right:2px;flex:none;font-size:11.5px;font-weight:700;color:#7A6550;padding:5px 10px;
  border-radius:99px;border:1px solid rgba(211,188,142,.85);background:rgba(255,253,246,.72);cursor:pointer;}
.pp-codex-back:hover{color:#3A2E22;border-color:#F5C84B;background:#FFFDF6;}
.pp-codex-search{position:relative;z-index:1;margin:0 14px 10px;flex:none;}
.pp-codex-searchicon{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:#7A6550;display:grid;place-items:center;pointer-events:none;}
.pp-codex-searchinput{width:100%;padding:9px 32px 9px 32px;font-size:12px;color:#3A2E22;
  background:#FFFDF6;border:1px solid rgba(211,188,142,.95);border-radius:14px;outline:none;
  box-shadow:inset 0 1px 2px rgba(58,46,34,.04);transition:border-color .15s ease,box-shadow .15s ease;
  font-family:inherit;-webkit-appearance:none;appearance:none;}
.pp-codex-searchinput::placeholder{color:#A9947C;}
.pp-codex-searchinput:focus{border-color:#F5C84B;box-shadow:0 0 0 3px rgba(245,200,75,.22);}
.pp-codex-searchinput::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;}
.pp-codex-searchclear{position:absolute;right:7px;top:50%;transform:translateY(-50%);width:22px;height:22px;
  display:grid;place-items:center;border:0;border-radius:50%;background:rgba(58,46,34,.08);color:#7A6550;
  font-size:15px;line-height:1;cursor:pointer;}
.pp-codex-searchclear:hover{background:rgba(245,200,75,.4);color:#3A2E22;}
.pp-codex-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:2px 14px 20px;}
.pp-codex-scroll::-webkit-scrollbar{width:6px;}
.pp-codex-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-codex-scroll::-webkit-scrollbar-track{background:transparent;}

.pp-codex-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding-top:2px;}
.pp-codex-card{position:relative;display:flex;flex-direction:column;gap:8px;min-height:104px;
  padding:12px 11px 13px;text-align:left;border-radius:18px;cursor:pointer;overflow:hidden;
  background:linear-gradient(180deg,#FFFDF6 0%,#FBF3E2 100%);
  border:1px solid rgba(211,188,142,.95);
  box-shadow:0 6px 16px rgba(122,101,80,.10),inset 0 1px 0 #fff;
  transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;}
.pp-codex-card:hover{transform:translateY(-2px);border-color:rgba(245,200,75,.95);
  box-shadow:0 10px 22px rgba(122,101,80,.18),inset 0 1px 0 #fff;}
.pp-codex-card:active{transform:translateY(0) scale(.985);}
.pp-codex-cardtop{display:flex;align-items:center;gap:9px;min-width:0;}
.pp-codex-cardicon{width:42px;height:42px;flex:none;border-radius:13px;object-fit:cover;
  border:1px solid rgba(211,188,142,.95);background:linear-gradient(150deg,#F4E5C9,#EFDDBB);}
.pp-codex-cardmeta{min-width:0;display:flex;flex-direction:column;gap:3px;}
.pp-codex-cardname{font-size:13.5px;font-weight:800;color:#3A2E22;letter-spacing:.05em;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-cardcount{font-size:10.5px;color:#7A6550;font-variant-numeric:tabular-nums;}
.pp-codex-cardprogress{display:block;height:5px;border-radius:99px;background:rgba(58,46,34,.09);overflow:hidden;margin-top:auto;}
.pp-codex-cardbar{display:block;height:100%;border-radius:99px;
  background:linear-gradient(90deg,#D3BC8E,#F5C84B);box-shadow:0 0 6px rgba(245,200,75,.5);}
.pp-codex-badge{position:absolute;top:9px;right:9px;padding:1.5px 7px;border-radius:99px;font-size:9.5px;
  font-weight:800;color:#3A2E22;background:linear-gradient(180deg,#FFE9A8,#F5C84B);
  border:1px solid rgba(181,119,49,.38);font-variant-numeric:tabular-nums;box-shadow:0 2px 5px rgba(122,101,80,.16);}
.pp-codex-footnote{padding:16px 6px 2px;margin:0;font-size:10.5px;line-height:1.6;color:#7A6550;text-align:center;}

.pp-codex-pills{display:flex;flex-wrap:wrap;gap:6px;padding:3px 0 10px;}
.pp-codex-pill{padding:4px 10px;border-radius:99px;font-size:11px;font-weight:600;color:#7A6550;
  background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);cursor:pointer;
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-codex-pill:hover{color:#3A2E22;border-color:#F5C84B;}
.pp-codex-pill[data-active="true"]{color:#3A2E22;font-weight:800;border-color:#D3BC8E;
  background:linear-gradient(180deg,#FFE9A8,#F5C84B);box-shadow:0 2px 6px rgba(122,101,80,.16);}
.pp-codex-shown{margin:0 0 9px;font-size:10.5px;color:#7A6550;font-variant-numeric:tabular-nums;letter-spacing:.03em;}
.pp-codex-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px;}
.pp-codex-item{display:flex;flex-direction:column;gap:5px;min-width:0;padding:7px 6px 8px;border-radius:14px;
  background:rgba(255,253,246,.9);border:1px solid rgba(211,188,142,.82);cursor:pointer;
  transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-codex-item:hover{transform:translateY(-2px);border-color:#F5C84B;box-shadow:0 6px 14px rgba(122,101,80,.14);}
.pp-codex-item:active{transform:scale(.97);}
.pp-codex-itemicon{width:100%;aspect-ratio:1;border-radius:10px;object-fit:contain;background:linear-gradient(160deg,#F6E9CF,#EFDDB8);}
.pp-codex-itemname{font-size:10.5px;font-weight:700;line-height:1.35;color:#3A2E22;text-align:center;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}
.pp-codex-itemmeta{font-size:9px;line-height:1.2;color:#A9947C;text-align:center;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-sentinel{height:18px;}
.pp-codex-end{padding:14px 0 2px;margin:0;font-size:10px;color:#A9947C;text-align:center;letter-spacing:.08em;}

.pp-codex-empty{padding:44px 18px;text-align:center;color:#7A6550;}
.pp-codex-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:#B57731;background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-codex-empty-title{margin:0;font-size:13px;font-weight:800;color:#3A2E22;}
.pp-codex-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.6;color:#7A6550;}
.pp-codex-resultcount{margin:2px 0 8px;font-size:10.5px;color:#7A6550;letter-spacing:.03em;font-variant-numeric:tabular-nums;}
.pp-codex-results{display:flex;flex-direction:column;gap:7px;}
.pp-codex-result{display:flex;align-items:center;gap:10px;width:100%;padding:7px 10px 7px 7px;border-radius:14px;
  text-align:left;background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.82);cursor:pointer;
  transition:border-color .14s ease,box-shadow .14s ease,transform .14s ease;}
.pp-codex-result:hover{border-color:#F5C84B;box-shadow:0 5px 14px rgba(122,101,80,.13);transform:translateY(-1px);}
.pp-codex-result:active{transform:scale(.99);}
.pp-codex-resulticon{width:38px;height:38px;flex:none;border-radius:10px;object-fit:cover;
  background:linear-gradient(160deg,#F6E9CF,#EFDDB8);border:1px solid rgba(211,188,142,.7);}
.pp-codex-resultmain{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
.pp-codex-resultname{font-size:12px;font-weight:700;color:#3A2E22;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-resultmeta{font-size:9.5px;color:#7A6550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-codex-dot{width:9px;height:9px;flex:none;border-radius:50%;border:1px solid rgba(58,46,34,.14);}

.pp-codex-entry{display:flex;flex-direction:column;gap:12px;padding-top:2px;}
.pp-codex-herocard{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;
  padding:18px 14px 16px;border-radius:22px;overflow:hidden;
  background:linear-gradient(180deg,#FFFDF6 0%,#FBF3E2 100%);border:1px solid rgba(211,188,142,.95);
  box-shadow:0 8px 20px rgba(122,101,80,.12),inset 0 1px 0 #fff;}
.pp-codex-herocard::after{content:"";position:absolute;right:-36px;top:-46px;width:130px;height:130px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.32),transparent 68%);pointer-events:none;}
.pp-codex-herocard-neighbor{background:linear-gradient(180deg,#FFFDF6 0%,#F7EFE0 55%,#FBF3E2 100%);}
.pp-codex-heroimg{position:relative;z-index:1;width:min(164px,58%);aspect-ratio:1;border-radius:20px;object-fit:contain;
  background:radial-gradient(circle at 50% 42%,#FFFDF6 0%,#F5E8CE 100%);
  border:1px solid rgba(211,188,142,.8);box-shadow:0 10px 22px rgba(122,101,80,.16);}
.pp-codex-herocard-neighbor .pp-codex-heroimg{object-fit:cover;border-radius:50%;width:min(138px,48%);}
.pp-codex-entryname{position:relative;z-index:1;margin:0;font-size:19px;font-weight:800;line-height:1.3;
  color:#3A2E22;text-align:center;letter-spacing:.03em;word-break:break-word;}
.pp-codex-badges{position:relative;z-index:1;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;}
.pp-codex-qbadge{display:inline-flex;align-items:center;padding:2px 10px;border-radius:99px;font-size:10.5px;
  font-weight:800;letter-spacing:.04em;color:#FFFDF6;border:1px solid transparent;
  text-shadow:0 1px 1px rgba(58,46,34,.28);box-shadow:0 2px 6px rgba(58,46,34,.16);}
.pp-codex-qbadge-neighbor{background:linear-gradient(135deg,#8FD3E8,#556AD0);}
.pp-codex-tag{display:inline-flex;align-items:center;padding:2px 9px;border-radius:99px;font-size:10.5px;font-weight:600;
  color:#7A6550;background:rgba(245,200,75,.14);border:1px solid rgba(181,119,49,.28);}
.pp-codex-desc{margin:0;padding:0 3px;font-size:12px;line-height:1.8;color:#3A2E22;white-space:pre-wrap;word-break:break-word;}
.pp-codex-intro-title{margin:0 0 5px;padding-left:10px;font-size:12px;font-weight:800;line-height:1.55;color:#3A2E22;
  border-left:3px solid #F5C84B;}
.pp-codex-sec{display:flex;align-items:center;gap:7px;margin:4px 2px -2px;font-size:11.5px;font-weight:800;
  letter-spacing:.08em;color:#3A2E22;}
.pp-codex-sec::before{content:"";width:6px;height:6px;flex:none;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,#F5C84B,#B57731);box-shadow:0 0 0 2px rgba(245,200,75,.16);}
.pp-codex-sec::after{content:"";flex:1;height:1px;margin-left:3px;
  background:linear-gradient(90deg,rgba(181,119,49,.3),rgba(181,119,49,0));}
.pp-codex-facts{display:flex;flex-direction:column;margin:0;padding:2px 13px;border-radius:16px;
  background:rgba(255,253,246,.75);border:1px solid rgba(211,188,142,.72);}
.pp-codex-fact{display:grid;grid-template-columns:68px minmax(0,1fr);gap:10px;padding:8px 0;font-size:11.5px;
  border-bottom:1px dashed rgba(211,188,142,.7);}
.pp-codex-fact:last-child{border-bottom:0;}
.pp-codex-fact dt{color:#7A6550;letter-spacing:.02em;}
.pp-codex-fact dd{margin:0;color:#3A2E22;word-break:break-word;}
.pp-codex-dist{display:flex;flex-direction:column;gap:8px;padding:10px 13px 11px;border-radius:16px;
  background:linear-gradient(160deg,rgba(143,211,232,.14),rgba(255,253,246,.78) 62%);
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-dist-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.pp-codex-dist-head .pp-codex-sec{margin:0;}
.pp-codex-dist .pp-codex-sec::after{display:none;}
.pp-codex-dist-regions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;}
.pp-codex-dist-region{padding:1.5px 7px;border-radius:99px;font-size:9.5px;font-weight:700;color:#8A6A2F;
  background:rgba(245,200,75,.2);border:1px solid rgba(181,119,49,.3);}
.pp-codex-dist-gate{display:flex;align-items:baseline;gap:7px;margin:0;padding:6px 9px;border-radius:11px;
  background:linear-gradient(100deg,rgba(245,200,75,.24),rgba(255,253,246,.7));
  border:1px solid rgba(181,119,49,.42);}
.pp-codex-dist-gate b{flex:none;font-size:10.5px;font-weight:800;color:#8A5A18;letter-spacing:.01em;}
.pp-codex-dist-gate span{font-size:9.5px;line-height:1.5;color:#7A6550;}
.pp-codex-dist-season{background:linear-gradient(100deg,rgba(143,211,232,.3),rgba(255,253,246,.7));
  border-color:rgba(85,106,208,.3);}
.pp-codex-dist-season b{color:#3F5A93;}
.pp-codex-dist-appear{display:flex;flex-wrap:wrap;align-items:center;gap:5px;}
.pp-codex-dist-appear-label{font-size:9.5px;font-weight:800;color:#B57731;letter-spacing:.02em;}
.pp-codex-dist-appear-chip{padding:2px 7px;border-radius:8px;font-size:10px;font-weight:600;color:#4A5F6B;
  background:rgba(143,211,232,.18);border:1px solid rgba(143,211,232,.6);}
.pp-codex-dist-legend{margin:0;font-size:9.5px;line-height:1.55;color:#A9947C;}
.pp-codex-dist-islands{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none;}
.pp-codex-dist-island{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:9px;
  font-size:10.5px;font-weight:600;color:#3A2E22;background:rgba(255,253,246,.94);
  border:1px solid rgba(211,188,142,.8);}
.pp-codex-dist-island i{width:5px;height:5px;flex:none;border-radius:50%;background:var(--pp-zone,#D3BC8E);
  box-shadow:0 0 0 2px rgba(211,188,142,.2);}
.pp-codex-dist-note{margin:0;font-size:10px;line-height:1.55;color:#7A6550;}
.pp-codex-dist-source{margin:0;font-size:9px;letter-spacing:.02em;color:#A9947C;}
.pp-codex-recipe{display:flex;flex-direction:column;gap:8px;padding:10px 13px 11px;border-radius:16px;
  background:linear-gradient(160deg,rgba(245,200,75,.14),rgba(255,253,246,.82) 60%);
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-recipe-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.pp-codex-recipe-head .pp-codex-sec{margin:0;}
.pp-codex-recipe .pp-codex-sec::after{display:none;}
.pp-codex-recipe-count{font-size:9.5px;font-weight:700;color:#7A6550;white-space:nowrap;}
.pp-codex-recipe-slots{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none;}
.pp-codex-recipe-slot{padding:3px 9px;border-radius:9px;font-size:10.5px;font-weight:700;color:#3A2E22;
  background:rgba(255,253,246,.94);border:1.5px solid var(--pp-slot-color,rgba(211,188,142,.85));white-space:nowrap;}
.pp-codex-recipe-source{margin:0;font-size:9px;letter-spacing:.02em;color:#A9947C;}
.pp-codex-growth{display:flex;flex-direction:column;gap:8px;padding:10px 13px 11px;border-radius:16px;
  background:linear-gradient(160deg,rgba(245,200,75,.16),rgba(255,253,246,.82) 60%);
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-grow-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.pp-codex-grow-head .pp-codex-sec{margin:0;}
.pp-codex-growth .pp-codex-sec::after{display:none;}
.pp-codex-grow-badges{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;}
.pp-codex-grow-badge{padding:1.5px 7px;border-radius:99px;font-size:9.5px;font-weight:700;color:#8A6A2F;
  background:rgba(245,200,75,.22);border:1px solid rgba(181,119,49,.3);white-space:nowrap;}
.pp-codex-grow-days{color:#7A6550;background:rgba(255,253,246,.9);border-color:rgba(211,188,142,.8);}
.pp-codex-grow-steps{display:flex;flex-wrap:wrap;align-items:center;gap:3px;margin:0;padding:0;list-style:none;}
.pp-codex-grow-step{display:inline-flex;align-items:center;gap:3px;}
.pp-codex-grow-pill{padding:3px 7px;border-radius:9px;font-size:10.5px;font-weight:700;color:#3A2E22;
  background:rgba(255,253,246,.94);border:1px solid rgba(211,188,142,.85);white-space:nowrap;}
.pp-codex-grow-pill-final{color:#FFFDF6;background:linear-gradient(150deg,#E0B058,#B57731);
  border-color:rgba(181,119,49,.9);}
.pp-codex-grow-harvest{font-size:9px;font-weight:700;color:#B57731;letter-spacing:.02em;}
.pp-codex-grow-step-final{gap:4px;}
.pp-codex-grow-arrow{font-style:normal;font-size:9px;color:#C0A57C;line-height:1;}
.pp-codex-grow-note{margin:0;font-size:10px;line-height:1.55;color:#7A6550;}
.pp-codex-grow-hint{margin:0;font-size:9px;line-height:1.5;color:#A9947C;}
.pp-codex-gifts{display:flex;flex-direction:column;margin:0;padding:3px 13px;border-radius:16px;
  background:rgba(245,200,75,.1);border:1px solid rgba(211,188,142,.72);}
.pp-codex-gift{display:grid;grid-template-columns:46px minmax(0,1fr);gap:10px;padding:7px 0;font-size:11.5px;
  border-bottom:1px dashed rgba(211,188,142,.62);}
.pp-codex-gift:last-child{border-bottom:0;}
.pp-codex-gift dt{font-weight:800;color:#B57731;}
.pp-codex-gift dd{margin:0;color:#3A2E22;line-height:1.6;word-break:break-word;}
.pp-codex-likes{display:flex;flex-direction:column;gap:7px;}
.pp-codex-like{display:flex;gap:9px;padding:7px 9px 7px 7px;border-radius:14px;
  background:rgba(255,253,246,.82);border:1px solid rgba(211,188,142,.7);}
.pp-codex-likeicon{width:40px;height:40px;flex:none;border-radius:10px;object-fit:contain;
  background:linear-gradient(160deg,#F6E9CF,#EFDDB8);border:1px solid rgba(211,188,142,.6);}
.pp-codex-likemain{min-width:0;flex:1;}
.pp-codex-likename{font-size:11.5px;font-weight:800;color:#3A2E22;line-height:1.4;}
.pp-codex-likedetail{margin:2px 0 0;font-size:10px;line-height:1.55;color:#7A6550;white-space:pre-wrap;word-break:break-word;}
.pp-codex-note{margin:0 3px;font-size:11px;line-height:1.6;color:#7A6550;}
.pp-codex-prices{display:flex;flex-direction:column;margin:0;padding:2px 13px;border-radius:16px;
  background:linear-gradient(150deg,rgba(245,200,75,.16),rgba(255,253,246,.8));
  border:1px solid rgba(211,188,142,.72);}
.pp-codex-price{display:grid;grid-template-columns:68px minmax(0,1fr);gap:10px;padding:8px 0;font-size:11.5px;
  border-bottom:1px dashed rgba(211,188,142,.7);}
.pp-codex-price:last-child{border-bottom:0;}
.pp-codex-price dt{color:#7A6550;letter-spacing:.02em;}
.pp-codex-price dd{margin:0;color:#3A2E22;font-weight:800;word-break:break-word;}
.pp-codex-datastatus{margin:12px 3px 2px;padding:8px 11px;border-radius:12px;font-size:9.5px;line-height:1.65;
  color:#7A6550;background:rgba(255,253,246,.55);border:1px dashed rgba(211,188,142,.7);word-break:break-word;}

.pp-codex-img{display:block;}
.pp-codex-imgfb{display:grid;place-items:center;color:#FFFDF6;font-size:16px;font-weight:800;
  text-shadow:0 1px 2px rgba(58,46,34,.28);overflow:hidden;}
.pp-codex-imgfb span{line-height:1;}
.pp-codex button:focus-visible,.pp-codex input:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}
@media (max-width:300px){.pp-codex-grid{gap:8px;}.pp-codex-card{padding:10px 9px 12px;min-height:96px;}}
`
