/**
 * 「好星友市集」: 米游社·好星友市集 official data plus the community
 * 星布终端 (xbgdtool) data. SSR-safe: no browser globals, network, clipboard
 * or storage are touched during render; loads and clipboard access only run
 * inside effects and event handlers. The API client is always injected.
 */

import { useEffect, useReducer, useRef, useState } from 'react'
import type { FormEvent, MouseEvent, ReactNode } from 'react'

import { writeClientLog } from '../log.js'
import type {
  MarketClientApi,
  MarketClientResult,
  MarketHome,
  MarketItem,
  MarketList,
  MarketListEntry,
  MarketListOptions,
  MarketOptions,
  MarketOptionsOptions,
  MarketPublishTarget,
  MarketPublishPreview,
  MarketPublishTargetId,
  MarketPublishTargetResult,
  MarketType,
  MarketVisitCode,
} from '../market-api.js'
import {
  availableTargetIds,
  authReasonText,
  countdownRemaining,
  findAuthWarning,
  formatBeijingTime,
  formatRemainSeconds,
  hasAnyData,
  initialHaoxingyouState,
  boardOf,
  pageCount,
  pageEntries,
  publishResultOutcome,
  reduceHaoxingyou,
  resultsStatusSummary,
  resolveOptionsPage,
  retryableResultIds,
  skippedTypeText,
} from './haoxingyou-format.js'
import type {
  HaoxingyouAuthReason,
  HaoxingyouBoardSegment,
  HaoxingyouBoardState,
  HaoxingyouHomeState,
  HaoxingyouLoadTarget,
  HaoxingyouMarketSegment,
  HaoxingyouPublishState,
  HaoxingyouRequestKey,
  HaoxingyouViewState,
} from './haoxingyou-format.js'
import { HaoxingyouStyles } from './haoxingyou-styles.js'

export type HaoxingyouMarketViewProps = {
  active?: boolean
  api?: MarketClientApi
  now?: () => number
  initialState?: HaoxingyouViewState
  onOpenProfile?: () => void
}

const SEGMENTS: Array<{ key: HaoxingyouMarketSegment; label: string }> = [
  { key: 'Crop', label: '作物' },
  { key: 'Seed', label: '种子' },
]

function segmentTitle(segment: HaoxingyouBoardSegment): string {
  if (segment === 'Crop') return '作物'
  if (segment === 'Seed') return '种子'
  return '格连商店商品'
}

function loadSection(target: HaoxingyouLoadTarget): 'home' | 'board' | 'shop' | 'options' {
  if (target === 'home') return 'home'
  const [kind, segment] = target.split(':') as ['list' | 'options', HaoxingyouBoardSegment]
  if (kind === 'options') return 'options'
  return segment === 'Goods' ? 'shop' : 'board'
}

type StaleMeta = { meta?: { stale?: boolean } }

function logLoadResult(section: 'home' | 'board' | 'shop' | 'options', result: MarketClientResult<unknown>): void {
  if (result.ok) {
    const meta = (result.data as StaleMeta).meta
    const stale = result.fromCache || meta?.stale === true
    writeClientLog(stale ? 'warn' : 'info', 'market.view.load', { section, outcome: stale ? 'stale' : 'ok' })
  } else {
    writeClientLog('warn', 'market.view.load', { section, outcome: 'error', kind: result.error.kind })
  }
}

function logRefresh(section: 'home' | 'board' | 'shop' | 'options', outcome: 'start' | 'ok' | 'error'): void {
  writeClientLog(outcome === 'error' ? 'warn' : 'info', 'market.view.refresh', { section, outcome })
}

function failureResult<T>(error: unknown): MarketClientResult<T> {
  return {
    ok: false,
    error: {
      kind: 'server',
      message: error instanceof Error ? error.message : '请求失败，请稍后重试',
    },
  }
}

function logFilter(segment: HaoxingyouBoardSegment, kind: 'query' | 'item' | 'page' | 'tab', hasValue: boolean): void {
  writeClientLog('info', 'market.view.filter', { segment, kind, hasValue })
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  const scope = globalThis as unknown as {
    navigator?: { clipboard?: { writeText?: (value: string) => Promise<void> } }
    document?: {
      body?: { appendChild: (node: unknown) => void }
      createElement: (tag: string) => {
        value: string
        style: { position: string; opacity: string }
        setAttribute: (name: string, value: string) => void
        select: () => void
        remove: () => void
      }
      execCommand?: (command: string) => boolean
    }
  }
  try {
    const clipboard = scope.navigator?.clipboard
    if (clipboard && typeof clipboard.writeText === 'function') {
      await clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the document-based path.
  }
  try {
    const doc = scope.document
    if (!doc || !doc.body) return false
    const area = doc.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', 'true')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    doc.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false
    } catch {
      ok = false
    }
    area.remove()
    return ok
  } catch {
    return false
  }
}

function Thumb({
  url,
  alt,
  fallback,
  onError,
}: {
  url: string | null | undefined
  alt: string
  fallback: boolean
  onError?: () => void
}): ReactNode {
  if (!url || fallback) {
    return (
      <span className="pp-hx-thumb" role="img" aria-label={`${alt}（暂无图片）`}>
        无图
      </span>
    )
  }
  return <img className="pp-hx-thumb" src={url} alt={alt} loading="lazy" onError={onError} />
}

function ItemGrid({
  items,
  fallback,
  onImageError,
}: {
  items: MarketItem[]
  fallback: Record<string, boolean>
  onImageError: (key: string) => void
}): ReactNode {
  if (items.length === 0) return <p className="pp-hx-empty">暂时没有可展示的物品</p>
  return (
    <div className="pp-hx-grid">
      {items.map((item) => (
        <div className="pp-hx-item" key={item.itemId} data-hx-item={item.itemId}>
          <Thumb
            url={item.iconUrl}
            alt={item.name}
            fallback={fallback[`item:${item.itemId}`] === true}
            onError={() => onImageError(`item:${item.itemId}`)}
          />
          <div className="pp-hx-item-body">
            <span>{item.name}</span>
            <span className="pp-hx-price" data-hx-price={item.itemId}>
              {item.price === null ? '—' : String(item.price)}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function HomeBlock({
  blockKey,
  label,
  items,
  countdownSeconds,
  fallback,
  onImageError,
}: {
  blockKey: 'crops' | 'seeds' | 'goods'
  label: string
  items: MarketItem[]
  countdownSeconds: number
  fallback: Record<string, boolean>
  onImageError: (key: string) => void
}): ReactNode {
  return (
    <section className="pp-hx-block" data-hx-block={blockKey}>
      <div className="pp-hx-row">
        <h4>{label}</h4>
        <span className="pp-hx-muted">共 {items.length} 件</span>
        <span className="pp-hx-muted" data-hx-countdown={blockKey}>
          距下次刷新 {formatRemainSeconds(countdownSeconds)}
        </span>
      </div>
      <ItemGrid items={items} fallback={fallback} onImageError={onImageError} />
    </section>
  )
}

function MineSection({
  home,
  state,
  nowMs,
  active,
  onRefresh,
  onPublishOpen,
  onOpenProfile,
  onCopy,
  onImageError,
}: {
  home: HaoxingyouHomeState
  state: HaoxingyouViewState
  nowMs: number
  active: boolean
  onRefresh: () => void
  onPublishOpen: () => void
  onOpenProfile: (() => void) | undefined
  onCopy: (code: string) => void
  onImageError: (key: string) => void
}): ReactNode {
  const data = home.data
  if (!data) {
    if (home.loading || home.status === 'loading') {
      return (
        <section className="pp-hx-card" data-hx-section="mine">
          <p className="pp-hx-empty" data-hx-home-loading="true">
            正在读取我的市集…
          </p>
        </section>
      )
    }
    if (home.error) {
      return (
        <section className="pp-hx-card" data-hx-section="mine">
          <div className="pp-hx-error" data-hx-home-error="true">
            <p>读取我的市集失败：{home.error.message}</p>
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-home-retry="true"
              disabled={!active}
              onClick={onRefresh}
            >
              重试
            </button>
          </div>
        </section>
      )
    }
    return (
      <section className="pp-hx-card" data-hx-section="mine">
        <p className="pp-hx-empty" data-hx-home-empty="true">
          尚未读取我的市集
        </p>
      </section>
    )
  }

  const fallback = state.imageFallback
  const visitCode = data.visitCode
  const codeUsable = visitCode.available && Boolean(visitCode.code)
  const copyOutcome = state.copy.outcome
  const homeStale = home.stale || home.status === 'stale' || data.meta.stale
  const cropCount = countdownRemaining(data.countdowns.crop, data.meta.fetchedAt, nowMs)
  const seedCount = countdownRemaining(data.countdowns.seed, data.meta.fetchedAt, nowMs)
  const goodsCount = countdownRemaining(data.countdowns.goods, data.meta.fetchedAt, nowMs)
  const player = data.player

  return (
    <section className="pp-hx-card pp-hx-col" data-hx-section="mine">
      <div className="pp-hx-row" data-hx-player="true">
        <Thumb
          url={player.avatar}
          alt={`${player.nickname}的头像`}
          fallback={fallback['player:avatar'] === true}
          onError={() => onImageError('player:avatar')}
        />
        <strong data-hx-nickname="true">{player.nickname}</strong>
        <span className="pp-hx-muted">米游社玩家</span>
        {homeStale ? (
          <span className="pp-hx-badge pp-hx-badge-warn" data-hx-home-stale="true">
            可能已过期
          </span>
        ) : null}
        <span className="pp-hx-muted" data-hx-fetched-at="true">
          数据刷新于 {formatBeijingTime(data.meta.fetchedAt)}（北京时间）
        </span>
        <button
          type="button"
          className="pp-hx-btn"
          data-hx-refresh="true"
          disabled={!active || home.loading || home.refreshing}
          onClick={onRefresh}
        >
          刷新数据
        </button>
        <button
          type="button"
          className="pp-hx-btn pp-hx-btn-primary"
          data-hx-publish-open="true"
          disabled={!active}
          onClick={onPublishOpen}
        >
          一键发布
        </button>
      </div>

      {home.error ? (
        <div className="pp-hx-error" data-hx-home-error="true">
          <p>刷新失败，继续显示上次数据：{home.error.message}</p>
          <button
            type="button"
            className="pp-hx-btn"
            data-hx-home-retry="true"
            onClick={onRefresh}
            disabled={!active}
          >
            重试
          </button>
        </div>
      ) : null}

      <div className="pp-hx-block" data-hx-visit-code="true">
        <div className="pp-hx-row">
          <h4>我的星空码</h4>
          {codeUsable ? (
            <>
              <code className="pp-hx-code" data-hx-code="true">
                {visitCode.code}
              </code>
              <button
                type="button"
                className="pp-hx-btn"
                data-hx-copy="true"
                disabled={!active}
                onClick={() => onCopy(visitCode.code ?? '')}
              >
                复制星空码
              </button>
              {copyOutcome === 'ok' ? (
                <span className="pp-hx-feedback" data-hx-copy-feedback="true">
                  复制成功
                </span>
              ) : null}
              {copyOutcome === 'error' ? (
                <span className="pp-hx-error" data-hx-copy-feedback="true">
                  复制失败，请手动选择星空码复制
                </span>
              ) : null}
            </>
          ) : (
            <>
              <span className="pp-hx-muted" data-hx-code-unavailable="true">
                星空码暂不可用
              </span>
              <button type="button" className="pp-hx-btn" data-hx-copy="true" disabled>
                复制星空码
              </button>
            </>
          )}
        </div>
        {data.timezone ? <span className="pp-hx-muted">时区：{data.timezone}</span> : null}
      </div>

      <HomeBlock
        blockKey="crops"
        label="作物"
        items={data.crops}
        countdownSeconds={cropCount}
        fallback={fallback}
        onImageError={onImageError}
      />
      <HomeBlock
        blockKey="seeds"
        label="种子"
        items={data.seeds}
        countdownSeconds={seedCount}
        fallback={fallback}
        onImageError={onImageError}
      />
      <HomeBlock
        blockKey="goods"
        label="格连商店商品"
        items={data.goods}
        countdownSeconds={goodsCount}
        fallback={fallback}
        onImageError={onImageError}
      />
    </section>
  )
}

function EntryCode({
  visitCode,
  publishId,
  active,
  onCopy,
}: {
  visitCode: MarketVisitCode
  publishId: string
  active: boolean
  onCopy: (code: string) => Promise<boolean>
}): ReactNode {
  const [feedback, setFeedback] = useState<'ok' | 'error' | null>(null)
  if (!visitCode.available || !visitCode.code) {
    return (
      <span className="pp-hx-muted" data-hx-entry-code-unavailable={publishId}>
        星空码暂不可用
      </span>
    )
  }
  return (
    <span className="pp-hx-row">
      <code className="pp-hx-code" data-hx-entry-code={publishId}>
        {visitCode.code}
      </code>
      <button
        type="button"
        className="pp-hx-btn"
        data-hx-copy-entry={publishId}
        disabled={!active}
        onClick={() => {
          void onCopy(visitCode.code ?? '').then((ok) => setFeedback(ok ? 'ok' : 'error'))
        }}
      >
        复制星空码
      </button>
      {feedback ? (
        <span
          className={feedback === 'ok' ? 'pp-hx-feedback' : 'pp-hx-error'}
          data-hx-entry-copy-feedback={publishId}
        >
          {feedback === 'ok' ? '复制成功' : '复制失败'}
        </span>
      ) : null}
    </span>
  )
}

function EntryCard({
  entry,
  state,
  active,
  onCopy,
  onImageError,
}: {
  entry: MarketListEntry
  state: HaoxingyouViewState
  active: boolean
  onCopy: (code: string) => Promise<boolean>
  onImageError: (key: string) => void
}): ReactNode {
  const publisher = entry.publisher
  const publisherKey = `publisher:${entry.publishId}`
  return (
    <article className="pp-hx-entry" data-hx-entry={entry.publishId}>
      <div className="pp-hx-row">
        <Thumb
          url={publisher.avatar}
          alt={`${publisher.nickname}的头像`}
          fallback={state.imageFallback[publisherKey] === true}
          onError={() => onImageError(publisherKey)}
        />
        <span>{publisher.nickname}</span>
        <span className="pp-hx-muted">批次 {entry.batchId}</span>
        <span className="pp-hx-muted">到期 {formatBeijingTime(entry.stalePeriod.expireAt)}（北京时间）</span>
      </div>
      <div className="pp-hx-row">
        <span data-hx-item-name={entry.publishId}>{entry.item.name}</span>
        <span className="pp-hx-price" data-hx-price={entry.publishId}>
          {entry.item.price === null ? '—' : String(entry.item.price)}
        </span>
        <EntryCode visitCode={entry.visitCode} publishId={entry.publishId} active={active} onCopy={onCopy} />
      </div>
    </article>
  )
}

type BoardHandlers = {
  onDraft: (segment: HaoxingyouBoardSegment, draft: string) => void
  onSubmitQuery: (segment: HaoxingyouBoardSegment) => void
  onClearQuery: (segment: HaoxingyouBoardSegment) => void
  onSelectOption: (segment: HaoxingyouBoardSegment, itemId: string, name: string) => void
  onClearFilter: (segment: HaoxingyouBoardSegment) => void
  onRetryOptions: (segment: HaoxingyouBoardSegment) => void
  onOptionsPage: (segment: HaoxingyouBoardSegment, direction: 'next' | 'prev') => void
  onRetryList: (segment: HaoxingyouBoardSegment) => void
  onListPage: (segment: HaoxingyouBoardSegment, page: number) => void
  onCopy: (code: string) => Promise<boolean>
}

function BoardPanel({
  segment,
  board,
  state,
  active,
  handlers,
  onImageError,
}: {
  segment: HaoxingyouBoardSegment
  board: HaoxingyouBoardState
  state: HaoxingyouViewState
  active: boolean
  handlers: BoardHandlers
  onImageError: (key: string) => void
}): ReactNode {
  const title = segmentTitle(segment)
  const list = board.list
  const options = board.options
  const entries = list ? pageEntries(list.entries, board.listPage) : []
  const pages = list ? pageCount(list.entries.length) : 1

  return (
    <section
      className="pp-hx-card pp-hx-col"
      data-hx-board={segment}
      {...(segment === 'Goods'
        ? {}
        : {
            id: `pp-hx-board-${segment}`,
            role: 'tabpanel' as const,
            'aria-labelledby': `pp-hx-tab-${segment}`,
          })}
    >
      <div className="pp-hx-row">
        <h3>{title}看板</h3>
        {board.listStale || board.listStatus === 'stale' ? (
          <span className="pp-hx-badge pp-hx-badge-warn" data-hx-list-stale={segment}>
            可能已过期
          </span>
        ) : null}
        {board.optionsStale || board.optionsStatus === 'stale' ? (
          <span className="pp-hx-badge pp-hx-badge-warn" data-hx-options-stale={segment}>
            筛选选项可能已过期
          </span>
        ) : null}
      </div>

      <div className="pp-hx-col">
        <form
          className="pp-hx-row"
          data-hx-options-form={segment}
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault()
            handlers.onSubmitQuery(segment)
          }}
        >
          <input
            className="pp-hx-input"
            data-hx-options-input={segment}
            value={board.optionsQueryDraft}
            placeholder="搜索筛选物品"
            aria-label={`搜索${title}筛选物品`}
            readOnly={!active}
            onChange={(event) => handlers.onDraft(segment, event.target.value)}
          />
          <button type="submit" className="pp-hx-btn" data-hx-options-search={segment} disabled={!active}>
            搜索
          </button>
          <button
            type="button"
            className="pp-hx-btn"
            data-hx-options-clear={segment}
            disabled={!active || !board.optionsQueryDraft}
            onClick={() => handlers.onClearQuery(segment)}
          >
            清除
          </button>
        </form>

        {board.filterItemId !== null ? (
          <div className="pp-hx-row">
            <span>当前筛选：{board.filterName ?? `物品 ${board.filterItemId}`}</span>
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-filter-clear={segment}
              disabled={!active}
              onClick={() => handlers.onClearFilter(segment)}
            >
              取消筛选
            </button>
          </div>
        ) : null}

        {board.optionsStatus === 'loading' ? (
          <p className="pp-hx-empty" data-hx-options-loading={segment}>
            正在读取筛选选项…
          </p>
        ) : null}

        {board.optionsError ? (
          <div className="pp-hx-error" data-hx-options-error={segment}>
            <p>筛选选项读取失败：{board.optionsError.message}</p>
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-options-retry={segment}
              disabled={!active}
              onClick={() => handlers.onRetryOptions(segment)}
            >
              重试
            </button>
          </div>
        ) : null}

        {options && options.items.length === 0 && board.optionsStatus !== 'loading' ? (
          <p className="pp-hx-empty" data-hx-options-empty={segment}>
            没有可选筛选物品
          </p>
        ) : null}

        {options && options.items.length > 0 ? (
          <div className="pp-hx-row">
            {options.items.map((item) => (
              <button
                type="button"
                className="pp-hx-chip"
                key={item.itemId}
                data-hx-option={item.itemId}
                aria-pressed={String(board.filterItemId) === String(item.itemId) ? 'true' : 'false'}
                disabled={!active}
                onClick={() => handlers.onSelectOption(segment, item.itemId, item.name)}
              >
                {item.name}
              </button>
            ))}
          </div>
        ) : null}

        <div className="pp-hx-row">
          <span className="pp-hx-muted">筛选选项第 {board.optionsPage + 1} 页</span>
          <button
            type="button"
            className="pp-hx-btn"
            data-hx-options-prev={segment}
            disabled={!active || board.optionsPage === 0 || board.optionsStatus === 'loading'}
            onClick={() => handlers.onOptionsPage(segment, 'prev')}
          >
            上一页
          </button>
          <button
            type="button"
            className="pp-hx-btn"
            data-hx-options-next={segment}
            disabled={!active || board.optionsNextOffset == null || board.optionsStatus === 'loading'}
            onClick={() => handlers.onOptionsPage(segment, 'next')}
          >
            下一页
          </button>
        </div>
      </div>

      <div className="pp-hx-col">
        {board.listStatus === 'loading' ? (
          <p className="pp-hx-empty" data-hx-list-loading={segment}>
            正在读取{title}市集列表…
          </p>
        ) : null}

        {board.listError ? (
          <div className="pp-hx-error" data-hx-list-error={segment}>
            <p>列表读取失败：{board.listError.message}</p>
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-list-retry={segment}
              disabled={!active}
              onClick={() => handlers.onRetryList(segment)}
            >
              重试
            </button>
          </div>
        ) : null}

        {list ? (
          <>
            <div className="pp-hx-row">
              <span>共 {list.entries.length} 件</span>
              <span className="pp-hx-muted">批次 {list.curBatchId || '—'}</span>
              <span className="pp-hx-muted">
                第 {board.listPage + 1} / {pages} 页
              </span>
            </div>
            {list.entries.length === 0 ? (
              <p className="pp-hx-empty" data-hx-list-empty={segment}>
                当前没有可浏览的列表
              </p>
            ) : (
              <div className="pp-hx-list">
                {entries.map((entry) => (
                  <EntryCard
                    key={entry.publishId}
                    entry={entry}
                    state={state}
                    active={active}
                    onCopy={handlers.onCopy}
                    onImageError={onImageError}
                  />
                ))}
              </div>
            )}
            <div className="pp-hx-row">
              <button
                type="button"
                className="pp-hx-btn"
                data-hx-list-prev={segment}
                disabled={!active || board.listPage === 0}
                onClick={() => handlers.onListPage(segment, board.listPage - 1)}
              >
                上一页
              </button>
              <button
                type="button"
                className="pp-hx-btn"
                data-hx-list-next={segment}
                disabled={!active || board.listPage >= pages - 1}
                onClick={() => handlers.onListPage(segment, board.listPage + 1)}
              >
                下一页
              </button>
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}

type PublishHandlers = {
  onClose: () => void
  onPreview: () => void
  onToggleTarget: (target: MarketPublishTargetId) => void
  onConfirm: () => void
  onRetry: () => void
}

function PublishTargetRow({
  target,
  selected,
  disabled,
  onToggle,
}: {
  target: MarketPublishTarget
  selected: boolean
  disabled: boolean
  onToggle: () => void
}): ReactNode {
  return (
    <div className="pp-hx-target" data-hx-target={target.id}>
      {target.available ? (
        <label className="pp-hx-row">
          <input
            type="checkbox"
            data-hx-target-checkbox={target.id}
            checked={selected}
            disabled={disabled}
            onChange={onToggle}
          />
          <strong>{target.label}</strong>
          <span className="pp-hx-muted">共 {target.count} 件</span>
        </label>
      ) : (
        <div className="pp-hx-row">
          <strong>{target.label}</strong>
          <span className="pp-hx-muted">共 {target.count} 件</span>
        </div>
      )}
      {target.counts ? (
        <p className="pp-hx-muted" data-hx-target-counts={target.id}>
          菜价 {target.counts.prices} · 种子 {target.counts.seeds} · 商店 {target.counts.shop}
        </p>
      ) : null}
      {target.names.length > 0 ? (
        <p className="pp-hx-muted" data-hx-target-names={target.id}>
          {target.names.join('、')}
        </p>
      ) : null}
      {!target.available ? (
        <p className="pp-hx-error" data-hx-target-unavailable={target.id}>
          不可用：{target.reason ?? '当前不可用'}
        </p>
      ) : null}
    </div>
  )
}

function PublishResultRow({ result }: { result: MarketPublishTargetResult }): ReactNode {
  const statusText =
    result.status === 'success' ? '成功' : result.status === 'failed' ? '失败' : '结果未知'
  return (
    <div
      className={`pp-hx-result pp-hx-result-${result.status}`}
      data-hx-publish-result={result.id}
      data-hx-result-status={result.status}
    >
      <div className="pp-hx-row">
        <span
          className={
            result.status === 'success'
              ? 'pp-hx-badge pp-hx-badge-ok'
              : result.status === 'failed'
                ? 'pp-hx-badge pp-hx-badge-warn'
                : 'pp-hx-badge'
          }
        >
          {statusText}
        </span>
        <strong>{result.label}</strong>
      </div>
      {result.message ? <p>{result.message}</p> : null}
      {result.counts ? (
        <p className="pp-hx-muted">
          菜价 {result.counts.prices} · 种子 {result.counts.seeds} · 商店 {result.counts.shop}
        </p>
      ) : null}
      {result.skipped && result.skipped.length > 0 ? (
        <ul className="pp-hx-list">
          {result.skipped.map((item, index) => (
            <li key={`${item.type}-${item.name}-${index}`}>
              {skippedTypeText(item.type)} {item.name}：{item.reason}
            </li>
          ))}
        </ul>
      ) : null}
      {result.remoteIds && result.remoteIds.length > 0 ? (
        <p className="pp-hx-muted" data-hx-result-remote-ids={result.id}>
          远端记录：{result.remoteIds.join('、')}
        </p>
      ) : null}
    </div>
  )
}

function PublishModal({
  publish,
  active,
  handlers,
}: {
  publish: HaoxingyouPublishState
  active: boolean
  handlers: PublishHandlers
}): ReactNode {
  if (!publish.open) return null
  const preview: MarketPublishPreview | null = publish.preview
  const selected = new Set(publish.selectedTargets)
  const retryTargets = publish.status === 'results' ? retryableResultIds(publish.results) : []
  const controlsDisabled = !active || publish.publishing
  const confirmDisabled =
    controlsDisabled ||
    publish.status !== 'preview' ||
    !preview ||
    publish.selectedTargets.length === 0

  const onBackdrop = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) handlers.onClose()
  }

  return (
    <div className="pp-hx-modal" data-hx-publish-backdrop="true" onClick={onBackdrop}>
      <div
        className="pp-hx-dialog pp-hx-col"
        role="dialog"
        aria-modal="true"
        aria-label="发布预览与结果"
        data-hx-publish-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pp-hx-row pp-hx-between">
          <strong>发布预览</strong>
          <button
            type="button"
            className="pp-hx-btn"
            data-hx-publish-close="true"
            disabled={publish.publishing}
            onClick={handlers.onClose}
          >
            关闭
          </button>
        </div>

        {publish.status === 'loading' ? (
          <p className="pp-hx-empty" data-hx-preview-loading="true">
            正在生成发布预览…
          </p>
        ) : null}

        {publish.previewError ? (
          <div className="pp-hx-error" data-hx-preview-error="true" role="alert">
            <p>{publish.previewError.message}</p>
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-preview-retry="true"
              disabled={controlsDisabled}
              onClick={handlers.onPreview}
            >
              重试预览
            </button>
          </div>
        ) : null}

        {publish.publishing ? (
          <p className="pp-hx-muted" data-hx-publishing="true" role="status">
            正在发布…
          </p>
        ) : null}

        {preview ? (
          <>
            <p className="pp-hx-muted" data-hx-plan-expiry="true">
              方案有效期至 {formatBeijingTime(preview.expiresAt)}（北京时间）
            </p>
            <p className="pp-hx-muted" data-hx-with-visit-code={preview.withVisitCode ? 'true' : 'false'}>
              {preview.withVisitCode ? '包含星空码' : '不包含星空码'}
            </p>
            {preview.withVisitCode && preview.code ? (
              <p className="pp-hx-muted">
                星空码：<code className="pp-hx-code">{preview.code}</code>
              </p>
            ) : null}
            <p className="pp-hx-warn" data-hx-share-sanha="true">
              {preview.shareSanha
                ? '发布到星布终端可能同步到星光小站（shareSanha 默认开启）。'
                : '不会同步到星光小站。'}
            </p>

            <div className="pp-hx-list" data-hx-preview-targets="true">
              {preview.targets.map((target) => (
                <PublishTargetRow
                  key={target.id}
                  target={target}
                  selected={selected.has(target.id)}
                  disabled={controlsDisabled || publish.status !== 'preview'}
                  onToggle={() => handlers.onToggleTarget(target.id)}
                />
              ))}
            </div>

            {preview.skipped.length > 0 ? (
              <div data-hx-preview-skipped="true">
                <p className="pp-hx-muted">已跳过 {preview.skipped.length} 项</p>
                <ul className="pp-hx-list">
                  {preview.skipped.map((item, index) => (
                    <li key={`${item.type}-${item.name}-${index}`}>
                      {skippedTypeText(item.type)} {item.name}：{item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {preview.warnings.length > 0 ? (
              <div data-hx-preview-warnings="true">
                <ul className="pp-hx-list">
                  {preview.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <p className="pp-hx-muted" data-hx-visibility-reminder="true">
              发布后内容将在市集中公开可见
            </p>
          </>
        ) : null}

        {publish.publishError ? (
          <div className="pp-hx-error" data-hx-publish-error={publish.publishError.kind} role="alert">
            <p>{publish.publishError.message}</p>
            {publish.publishError.kind === 'conflict' ? (
              <p>市集数据已变化或方案已过期，请重新预览。</p>
            ) : null}
            {publish.publishError.kind === 'conflict' ? (
              <button
                type="button"
                className="pp-hx-btn pp-hx-btn-primary"
                data-hx-repreview="true"
                disabled={controlsDisabled}
                onClick={handlers.onPreview}
              >
                重新预览
              </button>
            ) : null}
          </div>
        ) : null}

        {preview ? (
          <div className="pp-hx-row">
            <span className="pp-hx-muted">已选 {publish.selectedTargets.length} 项</span>
            <button
              type="button"
              className="pp-hx-btn pp-hx-btn-primary"
              data-hx-publish-confirm="true"
              disabled={confirmDisabled}
              onClick={handlers.onConfirm}
            >
              {publish.publishing ? '正在发布…' : '确认发布'}
            </button>
          </div>
        ) : null}

        {publish.results.length > 0 ? (
          <div className="pp-hx-results" data-hx-publish-results="true">
            {publish.results.map((result) => (
              <PublishResultRow key={result.id} result={result} />
            ))}
          </div>
        ) : null}

        {retryTargets.length > 0 ? (
          <div className="pp-hx-col" data-hx-retry-box="true">
            <p className="pp-hx-warn">重试可能重复公开</p>
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-publish-retry="true"
              disabled={controlsDisabled}
              onClick={handlers.onRetry}
            >
              重试失败/未知项
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function HaoxingyouMarketView(props: HaoxingyouMarketViewProps): ReactNode {
  const { active = true, api: injectedApi, now, onOpenProfile } = props
  const [state, dispatch] = useReducer(reduceHaoxingyou, props.initialState, seed =>
    initialHaoxingyouState(seed),
  )
  const [, setTick] = useState(0)

  const stateRef = useRef(state)
  stateRef.current = state
  const activeRef = useRef(active)
  activeRef.current = active
  const nowRef = useRef(now)
  nowRef.current = now
  const apiRef = useRef<MarketClientApi | null>(injectedApi ?? null)
  if (injectedApi) apiRef.current = injectedApi
  const pendingRef = useRef<Map<HaoxingyouRequestKey, number>>(new Map())
  const publishPendingRef = useRef(false)
  const reqRef = useRef(0)
  const aliveRef = useRef(true)

  const currentNow = (): number => (nowRef.current ?? Date.now)()

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    writeClientLog('info', 'market.view.mount', {
      active,
      hasInjectedApi: injectedApi !== undefined,
    })
    // Mount-only log; later prop changes are covered by activate below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const lastActiveLogRef = useRef<boolean | null>(null)
  useEffect(() => {
    if (lastActiveLogRef.current === active) return
    lastActiveLogRef.current = active
    writeClientLog('info', 'market.view.activate', {
      active,
      hasState: hasAnyData(stateRef.current),
    })
  }, [active])

  useEffect(() => {
    if (!active) return
    const id = setInterval(() => {
      setTick((value) => (value + 1) % 1000000)
    }, 1000)
    return () => clearInterval(id)
  }, [active])

  useEffect(() => {
    if (!state.publish.open || state.publish.publishing) return
    if (typeof window === 'undefined') return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        pendingRef.current.delete('preview')
        dispatch({ type: 'publish/close' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state.publish.open, state.publish.publishing])

  async function fetchHome(refresh: boolean): Promise<void> {
    const api = apiRef.current
    if (!api) return
    const key: HaoxingyouRequestKey = 'home'
    const reqId = ++reqRef.current
    pendingRef.current.set(key, reqId)
    dispatch({ type: 'load/start', target: 'home', reqId, at: currentNow(), refresh })
    if (refresh) logRefresh('home', 'start')
    let result: MarketClientResult<MarketHome>
    try {
      result = refresh ? await api.home({ refresh: true }) : await api.home()
    } catch (error) {
      result = failureResult<MarketHome>(error)
    }
    if (!aliveRef.current) return
    if (pendingRef.current.get(key) !== reqId) return
    pendingRef.current.delete(key)
    dispatch({ type: 'load/result', target: 'home', reqId, at: currentNow(), result })
    logLoadResult('home', result)
    if (refresh) logRefresh('home', result.ok ? 'ok' : 'error')
  }

  async function fetchList(
    segment: HaoxingyouBoardSegment,
    options: { refresh?: boolean; filterItemId?: number | null } = {},
  ): Promise<void> {
    const api = apiRef.current
    if (!api) return
    const key: HaoxingyouRequestKey = `list:${segment}`
    const reqId = ++reqRef.current
    pendingRef.current.set(key, reqId)
    const refresh = options.refresh === true
    dispatch({ type: 'load/start', target: key, reqId, at: currentNow(), refresh })
    const section = segment === 'Goods' ? 'shop' : 'board'
    if (refresh) logRefresh(section, 'start')
    const request: MarketListOptions = { type: segment }
    const filterItemId =
      options.filterItemId === undefined ? boardOf(stateRef.current, segment).filterItemId : options.filterItemId
    if (filterItemId != null) request.filterItemId = filterItemId
    if (refresh) request.refresh = true
    let result: MarketClientResult<MarketList>
    try {
      result = await api.list(request)
    } catch (error) {
      result = failureResult<MarketList>(error)
    }
    if (!aliveRef.current) return
    if (pendingRef.current.get(key) !== reqId) return
    pendingRef.current.delete(key)
    dispatch({ type: 'load/result', target: key, reqId, at: currentNow(), result })
    logLoadResult(section, result)
    if (refresh) logRefresh(section, result.ok ? 'ok' : 'error')
  }

  async function fetchOptions(
    segment: HaoxingyouBoardSegment,
    options: { refresh?: boolean; query?: string; offset?: number } = {},
  ): Promise<void> {
    const api = apiRef.current
    if (!api) return
    const key: HaoxingyouRequestKey = `options:${segment}`
    const reqId = ++reqRef.current
    pendingRef.current.set(key, reqId)
    const refresh = options.refresh === true
    dispatch({ type: 'load/start', target: key, reqId, at: currentNow(), refresh })
    if (refresh) logRefresh('options', 'start')
    const board = boardOf(stateRef.current, segment)
    const query = options.query === undefined ? board.optionsQuery : options.query
    const offset = options.offset === undefined ? board.optionsOffset : options.offset
    const request: MarketOptionsOptions = { type: segment }
    if (query.length > 0) request.query = query
    if (offset > 0) request.offset = offset
    if (refresh) request.refresh = true
    let result: MarketClientResult<MarketOptions>
    try {
      result = await api.options(request)
    } catch (error) {
      result = failureResult<MarketOptions>(error)
    }
    if (!aliveRef.current) return
    if (pendingRef.current.get(key) !== reqId) return
    pendingRef.current.delete(key)
    dispatch({ type: 'load/result', target: key, reqId, at: currentNow(), result })
    logLoadResult('options', result)
    if (refresh) logRefresh('options', result.ok ? 'ok' : 'error')
  }

  // Initial / missing-data loading. Errors are not auto-retried here; the
  // visible retry buttons own that. Inactive boards keep their state.
  useEffect(() => {
    if (!active) return
    if (!apiRef.current) return
    const current = state
    if (current.home.status === 'idle') void fetchHome(false)
    const board = boardOf(current, current.marketSegment)
    if (board.listStatus === 'idle') void fetchList(current.marketSegment, {})
    if (board.optionsStatus === 'idle') void fetchOptions(current.marketSegment, {})
    if (current.shop.listStatus === 'idle') void fetchList('Goods', {})
    if (current.shop.optionsStatus === 'idle') void fetchOptions('Goods', {})
  }, [active, state])

  const authWarning = state.auth.shown ? null : findAuthWarning(state.home.data?.meta)
  const authShown = state.auth.shown || Boolean(authWarning)
  const authReason: HaoxingyouAuthReason | null = state.auth.shown
    ? state.auth.reason
    : authWarning
      ? (authWarning.reason ?? 'unbound')
      : null
  const authHasStale = authShown ? state.auth.hasStale || hasAnyData(state) : false

  const lastAuthLogRef = useRef<string | null>(null)
  useEffect(() => {
    if (!authShown || !authReason) {
      lastAuthLogRef.current = null
      return
    }
    const key = `${authReason}:${authHasStale}`
    if (lastAuthLogRef.current === key) return
    lastAuthLogRef.current = key
    writeClientLog('info', 'market.view.auth_card', { reason: authReason, hasStale: authHasStale })
  }, [authShown, authReason, authHasStale])

  const home = state.home
  const homeData = home.data
  const homeStale = home.stale || home.status === 'stale' || homeData?.meta.stale === true
  const anyBoardStale =
    state.boards.Crop.listStale ||
    state.boards.Seed.listStale ||
    state.shop.listStale ||
    state.boards.Crop.optionsStale ||
    state.boards.Seed.optionsStale ||
    state.shop.optionsStale
  const staleAny = authHasStale || homeStale || anyBoardStale

  function handleRefresh(): void {
    if (!activeRef.current) return
    const current = stateRef.current
    const segment = current.marketSegment
    void fetchHome(true)
    void fetchList(segment, { refresh: true })
    void fetchOptions(segment, { refresh: true })
    void fetchList('Goods', { refresh: true })
    void fetchOptions('Goods', { refresh: true })
  }

  async function handleCopy(text: string): Promise<boolean> {
    if (!activeRef.current) return false
    const ok = await copyTextToClipboard(text)
    if (!aliveRef.current) return false
    const outcome = ok ? 'ok' : 'error'
    dispatch({ type: 'copy/result', outcome })
    writeClientLog(ok ? 'info' : 'warn', 'market.view.copy_code', { outcome })
    return ok
  }

  function handleOpenProfile(): void {
    if (!onOpenProfile) return
    writeClientLog('info', 'market.panel.open_profile', { from: 'haoxingyou' })
    onOpenProfile()
  }

  function handleSegment(segment: HaoxingyouMarketSegment): void {
    if (!activeRef.current) return
    if (stateRef.current.marketSegment === segment) return
    dispatch({ type: 'segment/select', segment })
    logFilter(segment, 'tab', true)
  }

  const boardHandlers: BoardHandlers = {
    onDraft(segment, draft) {
      if (!activeRef.current) return
      dispatch({ type: 'filter/query-draft', segment, draft })
    },
    onSubmitQuery(segment) {
      if (!activeRef.current) return
      const board = boardOf(stateRef.current, segment)
      const query = board.optionsQueryDraft.trim()
      dispatch({ type: 'filter/query-submit', segment, query })
      logFilter(segment, 'query', query.length > 0)
      void fetchOptions(segment, { query, offset: 0 })
    },
    onClearQuery(segment) {
      if (!activeRef.current) return
      dispatch({ type: 'filter/query-clear', segment })
      logFilter(segment, 'query', false)
      void fetchOptions(segment, { query: '', offset: 0 })
    },
    onSelectOption(segment, itemId, name) {
      if (!activeRef.current) return
      const numeric = Number(itemId)
      if (!Number.isFinite(numeric)) return
      dispatch({ type: 'filter/item', segment, itemId: numeric, name })
      logFilter(segment, 'item', true)
      void fetchList(segment, { filterItemId: numeric })
    },
    onClearFilter(segment) {
      if (!activeRef.current) return
      dispatch({ type: 'filter/item-clear', segment })
      logFilter(segment, 'item', false)
      void fetchList(segment, { filterItemId: null })
    },
    onRetryOptions(segment) {
      if (!activeRef.current) return
      const board = boardOf(stateRef.current, segment)
      void fetchOptions(segment, { query: board.optionsQuery, offset: board.optionsOffset })
    },
    onOptionsPage(segment, direction) {
      if (!activeRef.current) return
      const board = boardOf(stateRef.current, segment)
      const plan = resolveOptionsPage(board, direction)
      if (!plan) return
      dispatch({ type: 'options/page', segment, direction })
      logFilter(segment, 'page', true)
      void fetchOptions(segment, { query: board.optionsQuery, offset: plan.offset })
    },
    onRetryList(segment) {
      if (!activeRef.current) return
      const board = boardOf(stateRef.current, segment)
      void fetchList(segment, { filterItemId: board.filterItemId })
    },
    onListPage(segment, page) {
      if (!activeRef.current) return
      dispatch({ type: 'board/list-page', segment, page })
      logFilter(segment, 'page', page > 0)
    },
    onCopy(text) {
      return handleCopy(text)
    },
  }

  async function runPreview(): Promise<void> {
    const api = apiRef.current
    if (!api || !activeRef.current) return
    const key: HaoxingyouRequestKey = 'preview'
    const reqId = ++reqRef.current
    pendingRef.current.set(key, reqId)
    dispatch({ type: 'preview/start', reqId, reset: true })
    let result: MarketClientResult<MarketPublishPreview>
    try {
      result = await api.previewPublish()
    } catch (error) {
      result = failureResult<MarketPublishPreview>(error)
    }
    if (!aliveRef.current) return
    if (pendingRef.current.get(key) !== reqId) return
    pendingRef.current.delete(key)
    dispatch({ type: 'preview/result', reqId, at: currentNow(), result })
    if (result.ok) {
      writeClientLog('info', 'market.view.preview', {
        outcome: 'ok',
        availableTargets: availableTargetIds(result.data).length,
        skipped: result.data.skipped.length,
      })
    } else {
      writeClientLog('warn', 'market.view.preview', {
        outcome: 'error',
        availableTargets: 0,
        skipped: 0,
      })
    }
  }

  async function runPublish(targets: MarketPublishTargetId[], phase: 'confirm' | 'retry'): Promise<void> {
    const api = apiRef.current
    if (!api || !activeRef.current) return
    const publish = stateRef.current.publish
    if (!publish.preview || publish.publishing) return
    if (publishPendingRef.current) return
    const available = new Set(availableTargetIds(publish.preview))
    const valid: MarketPublishTargetId[] = []
    for (const id of targets) {
      if (available.has(id) && !valid.includes(id)) valid.push(id)
    }
    if (valid.length === 0) return
    publishPendingRef.current = true
    const reqId = ++reqRef.current
    const planId = publish.preview.planId
    const targetText = valid.join(',')
    writeClientLog('info', 'market.view.publish', { targets: targetText, phase, outcome: 'start' })
    dispatch({
      type: 'publish/start',
      reqId,
      targets: valid,
      ...(phase === 'retry' ? { retry: true } : {}),
    })
    let result: MarketClientResult<{ results: MarketPublishTargetResult[] }>
    try {
      result = await api.publish({ planId, targets: valid })
    } catch (error) {
      result = failureResult<{ results: MarketPublishTargetResult[] }>(error)
    }
    publishPendingRef.current = false
    if (!aliveRef.current) return
    dispatch({ type: 'publish/result', reqId, at: currentNow(), result })
    if (result.ok) {
      const results = result.data.results
      writeClientLog('info', 'market.view.publish', {
        targets: targetText,
        phase: 'result',
        outcome: publishResultOutcome(results),
        results: results.map((item) => `${item.id}:${item.status}`).join(','),
        statuses: resultsStatusSummary(results),
      })
    } else {
      writeClientLog('warn', 'market.view.publish', {
        targets: targetText,
        phase: 'result',
        outcome: result.error.kind,
      })
    }
  }

  function handlePublishOpen(): void {
    if (!activeRef.current) return
    void runPreview()
  }

  function handleToggleTarget(target: MarketPublishTargetId): void {
    if (!activeRef.current) return
    dispatch({ type: 'publish/toggle-target', target })
  }

  function handleConfirmPublish(): void {
    if (!activeRef.current) return
    const publish = stateRef.current.publish
    if (publish.publishing || publish.status !== 'preview') return
    void runPublish(publish.selectedTargets, 'confirm')
  }

  function handleRetryPublish(): void {
    if (!activeRef.current) return
    const publish = stateRef.current.publish
    if (publish.publishing || publish.status !== 'results') return
    const targets = retryableResultIds(publish.results)
    if (targets.length === 0) return
    const targetText = targets.join(',')
    if (publish.results.some((item) => item.status === 'failed')) {
      writeClientLog('info', 'market.view.retry', { targets: targetText, reason: 'failed' })
    }
    const unknownTargets = publish.results
      .filter((item) => item.status === 'unknown')
      .map((item) => item.id)
    if (unknownTargets.length > 0) {
      writeClientLog('info', 'market.view.retry', { targets: unknownTargets.join(','), reason: 'unknown' })
    }
    void runPublish(targets, 'retry')
  }

  function handleClosePublish(): void {
    if (stateRef.current.publish.publishing) return
    pendingRef.current.delete('preview')
    dispatch({ type: 'publish/close' })
  }

  const publishHandlers: PublishHandlers = {
    onClose: handleClosePublish,
    onPreview: () => {
      if (!activeRef.current) return
      void runPreview()
    },
    onToggleTarget: handleToggleTarget,
    onConfirm: handleConfirmPublish,
    onRetry: handleRetryPublish,
  }

  const headerHint =
    '好星友市集数据来自米游社活动页（非公开活动接口，内容可能随时变化）。'

  return (
    <div className="pp-hx-root" data-haoxingyou-root="true" data-hx-active={active ? 'true' : 'false'}>
      <HaoxingyouStyles />

      <header className="pp-hx-head">
        <div className="pp-hx-col">
          <h2>好星友市集</h2>
          <p className="pp-hx-muted" data-hx-source-note="mixed">
            {headerHint}
          </p>
          <p className="pp-hx-muted" data-hx-source="xbgdtool">
            星布终端数据由玩家社区整理，为非官方来源，星空码可能已被主人关闭。
          </p>
        </div>
        <div className="pp-hx-tabs" role="tablist" aria-label="好星友看板板块">
          {SEGMENTS.map((segment) => (
            <button
              key={segment.key}
              type="button"
              role="tab"
              id={`pp-hx-tab-${segment.key}`}
              data-hx-segment={segment.key}
              aria-selected={state.marketSegment === segment.key ? 'true' : 'false'}
              aria-controls={`pp-hx-board-${segment.key}`}
              disabled={!active}
              onClick={() => handleSegment(segment.key)}
            >
              {segment.label}
            </button>
          ))}
        </div>
      </header>

      {authShown ? (
        <section className="pp-hx-auth" data-hx-auth-card={authReason ?? 'unbound'} role="alert">
          <p className="pp-hx-auth-text" data-hx-auth-text="true">
            {authReasonText(authReason)}
          </p>
          <div className="pp-hx-row">
            <button
              type="button"
              className="pp-hx-btn"
              data-hx-open-profile="true"
              disabled={!onOpenProfile}
              aria-disabled={onOpenProfile ? undefined : 'true'}
              onClick={handleOpenProfile}
            >
              去绑定
            </button>
            {!onOpenProfile ? (
              <span data-hx-open-profile-disabled="true">请在「档案」中绑定米游社账号</span>
            ) : null}
          </div>
        </section>
      ) : null}

      {staleAny ? (
        <div className="pp-hx-stale" data-hx-stale-banner="true" role="status">
          当前显示的可能已过期的数据 · 上次成功{' '}
          {formatBeijingTime(state.lastSuccessAt ?? homeData?.meta.fetchedAt ?? null)}（北京时间）
        </div>
      ) : null}

      <MineSection
        home={home}
        state={state}
        nowMs={currentNow()}
        active={active}
        onRefresh={handleRefresh}
        onPublishOpen={handlePublishOpen}
        onOpenProfile={onOpenProfile}
        onCopy={(code) => void handleCopy(code)}
        onImageError={(key) => dispatch({ type: 'image/error', key })}
      />

      <BoardPanel
        segment={state.marketSegment}
        board={state.boards[state.marketSegment]}
        state={state}
        active={active}
        handlers={boardHandlers}
        onImageError={(key) => dispatch({ type: 'image/error', key })}
      />
      {(['Crop', 'Seed'] as const)
        .filter((segment) => segment !== state.marketSegment)
        .map((segment) => (
          <section
            key={segment}
            id={`pp-hx-board-${segment}`}
            role="tabpanel"
            aria-labelledby={`pp-hx-tab-${segment}`}
            hidden
          />
        ))}
      <BoardPanel
        segment="Goods"
        board={state.shop}
        state={state}
        active={active}
        handlers={boardHandlers}
        onImageError={(key) => dispatch({ type: 'image/error', key })}
      />

      <PublishModal publish={state.publish} active={active} handlers={publishHandlers} />
    </div>
  )
}
