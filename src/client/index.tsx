/**
 * Browser half: the header entry and the right-Sidebar page type.
 * Registration only — all behavior lives in the panel and its views.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { ReactNode } from 'react'

import { installAssistantIcon } from './assistant-icon.js'
import { ICON_DATA_URL } from './assets.js'
import { emitClientLog } from './log.js'
import { Panel } from './panel.js'
import { createWorkshopPoller } from './workshop-state.js'

export const name = 'petit-planet'

/** Services: the slot registry plus both halves of the right Sidebar. */
export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs']

const KIND = 'planet'
const TAB_ID = 'dsh-petit-planet'
const ENTRY_ID = 'petit-planet-entry'
const LOG_PREFIX = '[petit-planet]'

/**
 * DSH exposes `workspaces` only on hosts that can create one, so the probe is
 * optional: a missing service or a throwing `get` both mean "not available".
 */
function hasWorkspaceService(ctx: ClientContext): boolean {
  try {
    if (typeof ctx.get !== 'function') return false
    return Boolean(ctx.get('workspaces'))
  } catch {
    return false
  }
}

/** Mount/dispose audit line for the icon bridge; only enums and a boolean. */
function logIconEffect(action: 'mount' | 'dispose', workspaceServiceAvailable: boolean): void {
  emitClientLog(
    'info',
    `${LOG_PREFIX} event=assistant.icon.effect action=${action} workspaceServiceAvailable=${workspaceServiceAvailable}`,
  )
}

interface WorkshopSessionSource {
  getSessionId: () => string | undefined
  subscribe: (listener: () => void) => () => void
  listSessions?: () => string[]
  subscribeSessions?: (listener: () => void) => () => void
}

const noSubscription = (): (() => void) => () => {}

function readableSessionId(snapshot: unknown): string | undefined {
  if (typeof snapshot === 'string') return snapshot.length > 0 ? snapshot : undefined
  if (snapshot !== null && typeof snapshot === 'object') {
    const key = (snapshot as { key?: unknown }).key
    if (typeof key === 'string' && key.length > 0) return key
  }
  return undefined
}

function readableSessionIds(snapshot: unknown): string[] {
  const ids: string[] = []
  if (snapshot !== null && typeof snapshot === 'object') {
    const byId = (snapshot as { byId?: unknown }).byId
    if (byId !== null && typeof byId === 'object' && !Array.isArray(byId)) {
      for (const key of Object.keys(byId as Record<string, unknown>)) {
        if (key.length > 0) ids.push(key)
      }
    }
    const list = (snapshot as { ids?: unknown }).ids
    if (Array.isArray(list)) {
      for (const item of list) if (typeof item === 'string' && item.length > 0) ids.push(item)
    }
  }
  if (Array.isArray(snapshot)) {
    for (const item of snapshot) {
      if (typeof item === 'string' && item.length > 0) ids.push(item)
      else if (item !== null && typeof item === 'object') {
        const id = (item as { id?: unknown }).id
        if (typeof id === 'string' && id.length > 0) ids.push(id)
      }
    }
  }
  return [...new Set(ids)]
}

/**
 * All sessions known to the host's session list. Missing services or a
 * throwing snapshot simply yield no list; the poller then polls only the
 * current session (single-session fallback).
 */
function resolveSessionListSource(ctx: ClientContext): Pick<WorkshopSessionSource, 'listSessions' | 'subscribeSessions'> | undefined {
  try {
    const services = [safeGet(ctx, 'sessions'), (ctx as unknown as { sessions?: unknown }).sessions]
    for (const service of services) {
      const list = (service as { list?: unknown } | undefined)?.list
      if (list === null || typeof list !== 'object') continue
      const snapshot = list as {
        getSnapshot?: () => unknown
        subscribe?: (listener: () => void) => () => void
      }
      if (typeof snapshot.getSnapshot !== 'function') continue
      const read = snapshot.getSnapshot
      const subscribeSessions =
        typeof snapshot.subscribe === 'function'
          ? (listener: () => void) => snapshot.subscribe!(listener)
          : noSubscription
      return {
        listSessions: () => readableSessionIds(read.call(snapshot)),
        subscribeSessions,
      }
    }
  } catch {
    // Optional service: absence degrades to single-session polling.
  }
  return undefined
}

/**
 * Resolve the active main-view session id for the workshop poller. DSH exposes
 * the authoritative current session on `uiSession.adapter.current`; when that
 * service is not present (test harnesses, older hosts) fall back to the
 * sidebar's mounted session and then the sessions list. Absence simply means
 * "no active session yet" — the poller waits and retries.
 */
function resolveWorkshopSessionSource(ctx: ClientContext): WorkshopSessionSource {
  const listSource = resolveSessionListSource(ctx)
  const withList = (
    getSessionId: () => string | undefined,
    subscribe: (listener: () => void) => () => void,
  ): WorkshopSessionSource => ({ getSessionId, subscribe, ...(listSource ?? {}) })
  try {
    const service =
      typeof ctx.get === 'function' ? (ctx.get('uiSession' as never) as unknown) : undefined
    const current = (service as { adapter?: { current?: unknown } } | undefined)?.adapter?.current
    if (current !== null && typeof current === 'object') {
      const snapshot = current as {
        getSnapshot?: () => unknown
        subscribe?: (listener: () => void) => () => void
      }
      if (typeof snapshot.getSnapshot === 'function') {
        const read = snapshot.getSnapshot
        const subscribe =
          typeof snapshot.subscribe === 'function'
            ? (listener: () => void) => snapshot.subscribe!(listener)
            : noSubscription
        return withList(() => readableSessionId(read.call(snapshot)), subscribe)
      }
    }
  } catch {
    // A throwing optional lookup means "not available".
  }

  try {
    const mounted = (ctx as unknown as { sidebarRight?: { mounted?: unknown } }).sidebarRight?.mounted
    if (mounted !== null && typeof mounted === 'object') {
      const snapshot = mounted as {
        getSnapshot?: () => unknown
        subscribe?: (listener: () => void) => () => void
      }
      if (typeof snapshot.getSnapshot === 'function') {
        const read = snapshot.getSnapshot
        const subscribe =
          typeof snapshot.subscribe === 'function'
            ? (listener: () => void) => snapshot.subscribe!(listener)
            : noSubscription
        return withList(() => readableSessionId(read.call(snapshot)), subscribe)
      }
    }
  } catch {
    // Fall through to the sessions service.
  }

  try {
    const services = [safeGet(ctx, 'sessions'), (ctx as unknown as { sessions?: unknown }).sessions]
    for (const service of services) {
      const list = (service as { list?: unknown } | undefined)?.list
      if (list === null || typeof list !== 'object') continue
      const snapshot = list as {
        getSnapshot?: () => unknown
        subscribe?: (listener: () => void) => () => void
      }
      if (typeof snapshot.getSnapshot !== 'function') continue
      const read = snapshot.getSnapshot
      const getSessionId = (): string | undefined => {
        const value = read.call(snapshot)
        if (value !== null && typeof value === 'object') {
          const record = value as { activeId?: unknown; selectedId?: unknown; currentId?: unknown; current?: unknown }
          for (const candidate of [record.activeId, record.selectedId, record.currentId, record.current]) {
            if (typeof candidate === 'string' && candidate.length > 0) return candidate
          }
        }
        if (Array.isArray(value)) {
          const active = value.find(
            (item) => item !== null && typeof item === 'object' && (item as { active?: unknown; isActive?: unknown }).active === true,
          ) as { id?: unknown } | undefined
          if (active && typeof active.id === 'string' && active.id.length > 0) return active.id
        }
        return undefined
      }
      const subscribe =
        typeof snapshot.subscribe === 'function'
          ? (listener: () => void) => snapshot.subscribe!(listener)
          : noSubscription
      return withList(getSessionId, subscribe)
    }
  } catch {
    // No session source: the poller waits without crashing.
  }

  return withList(() => undefined, noSubscription)
}

function safeGet(ctx: ClientContext, name: string): unknown {
  try {
    if (typeof ctx.get !== 'function') return undefined
    return ctx.get(name as never)
  } catch {
    return undefined
  }
}

function PanelTitle(): ReactNode {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    <img src={ICON_DATA_URL} alt="" style={{ width: 14, height: 14, borderRadius: '50%' }} />
    星布谷地
  </span>
}

/**
 * @param ctx - client root carrying slots and Sidebar services.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(
    () =>
      ctx.sidebarRightTabs.register({
        id: TAB_ID,
        kind: KIND,
        priority: 'extension',
        title: () => '星布谷地',
      }),
    'petit-planet: sidebar tab type',
  )

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID }, Panel),
      ),
    'petit-planet: sidebar tab body',
  )

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: TAB_ID }, PanelTitle),
      ),
    'petit-planet: sidebar tab title',
  )

  function HeaderEntry(): ReactNode {
    return (
      <button
        type="button"
        title="星布谷地"
        aria-label="打开星布谷地档案"
        onClick={() => ctx.sidebarRight.openTab(KIND)}
        style={{
          width: 28,
          height: 28,
          padding: 0,
          border: '1px solid rgba(211,188,142,.45)',
          borderRadius: '50%',
          overflow: 'hidden',
          background: 'rgba(251,243,226,.08)',
          cursor: 'pointer',
          display: 'inline-grid',
          placeItems: 'center',
          lineHeight: 0,
        }}
      >
        <img src={ICON_DATA_URL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </button>
    )
  }

  ctx.effect(
    () =>
      ctx.slots.inject('conversation.session.header.utilities', () =>
        ctx.slots.register(
          { name: 'conversation.session.header.utilities', id: ENTRY_ID, order: -100 },
          HeaderEntry,
        ),
      ),
    'petit-planet: header entry',
  )

  // t5's bridge owns the injected style and its subscriptions; the client only
  // owns its lifetime and logs the mount/dispose seam. A missing `workspaces`
  // service is legal (the bridge degrades), so installation must never throw.
  ctx.effect(() => {
    logIconEffect('mount', hasWorkspaceService(ctx))
    const dispose = installAssistantIcon(ctx)
    let disposed = false
    return () => {
      if (disposed) return
      disposed = true
      try {
        dispose()
      } finally {
        logIconEffect('dispose', hasWorkspaceService(ctx))
      }
    }
  }, 'petit-planet: assistant workspace icon')

  // The workshop poller runs at client level, independent of whether the
  // sidebar panel is mounted, so a workshop tool call can open the page on its
  // own. It only publishes requests / notices; the panel and pane react.
  ctx.effect(() => {
    const source = resolveWorkshopSessionSource(ctx)
    // `openTabIn` is exposed by DSH's SidebarRightController but is not part of
    // the `ISidebarRight` typing, so read it through a narrow local type.
    const sidebar = ctx.sidebarRight as unknown as {
      openTabIn?: (sessionId: string, kind: string) => void
      openTab?: (kind: string) => void
      tabsIn?: (sessionId: string) => ReadonlyArray<{ kind?: string }>
      mounted?: { getSnapshot?: () => string | undefined }
    }
    // `uiWorkspace` may be registered after this plugin applies, so resolve it
    // lazily for every switch instead of capturing the service once.
    const readWorkspace = (): { openSession?: (sessionId: string) => void } | undefined =>
      (safeGet(ctx, 'uiWorkspace') ??
        (ctx as unknown as { uiWorkspace?: unknown }).uiWorkspace) as
        | { openSession?: (sessionId: string) => void }
        | undefined
    const poller = createWorkshopPoller({
      getSessionId: source.getSessionId,
      subscribeSession: source.subscribe,
      listSessions: source.listSessions,
      subscribeSessions: source.subscribeSessions,
      openTabIn:
        typeof sidebar.openTabIn === 'function'
          ? (sessionId, kind) => sidebar.openTabIn!(sessionId, kind)
          : undefined,
      openSession: (sessionId) => {
        const workspace = readWorkspace()
        if (workspace === undefined || typeof workspace.openSession !== 'function') {
          throw new Error('uiWorkspace.openSession is unavailable')
        }
        workspace.openSession(sessionId)
      },
      // `tabsIn` returns [] before the session's sidebar store is adopted,
      // which lets the poller wait for adoption instead of calling openTabIn
      // once into a no-op.
      tabsIn:
        typeof sidebar.tabsIn === 'function'
          ? (sessionId) => sidebar.tabsIn!(sessionId)
          : undefined,
      getMountedSessionId:
        typeof sidebar.mounted?.getSnapshot === 'function'
          ? () => sidebar.mounted!.getSnapshot!()
          : undefined,
    })
    poller.start()
    let disposed = false
    return () => {
      if (disposed) return
      disposed = true
      poller.stop()
    }
  }, 'petit-planet: workshop poller')
}
