/** Host half entry: owns the HTTP surface, nothing else. */

import { randomUUID } from 'node:crypto'

import { createAssistantWorkspace } from './assistant-workspace.js'
import { ASSET_PREFIX, PLUGIN_ID, ROUTE_PREFIX } from './constants.js'
import { createCatalogStore } from './catalog.js'
import { registerCodexTools } from './codex-tool.js'
import { countEntries, createFishingStore } from './fishing-store.js'
import { registerFishingTools } from './fishing-tool.js'
import { createFlowerStore } from './flower-store.js'
import { registerFlowerTools } from './flower-tool.js'
import { log } from './log.js'
import { createMoneyStore } from './money-store.js'
import { registerMoneyTools } from './money-tool.js'
import { createApiHandler, createAssetHandler } from './routes.js'

const ASSISTANT_API_ROUTES = ['assistant/state', 'assistant/retry', 'assistant/icon-mode']

export const name = PLUGIN_ID
export const inject = ['webServer', 'credentials', 'tools']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const deviceId = randomUUID()
  const catalogStore = createCatalogStore({ log })
  const flowerStore = createFlowerStore({ log })
  const fishingStore = createFishingStore({ log })
  const moneyStore = createMoneyStore({ log })
  const assistantWorkspace = createAssistantWorkspace({ ctx, log })
  const api = createApiHandler(ctx, {
    deviceId,
    catalogStore,
    flowerStore,
    fishingStore,
    moneyStore,
    assistantWorkspace,
  })
  const assets = createAssetHandler(ctx)

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: async (req, res) => {
          const owned = await api(req, res)
          if (!owned) {
            res.statusCode = 404
            res.end('not found')
          }
        },
      }),
    'petit-planet: api routes',
  )

  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: ASSET_PREFIX, handler: assets }),
    'petit-planet: static assets',
  )

  ctx.effect(() => registerCodexTools(ctx, { store: catalogStore }), 'petit-planet: codex tools')
  ctx.effect(() => registerFlowerTools(ctx, { store: flowerStore }), 'petit-planet: flower tools')
  ctx.effect(() => registerFishingTools(ctx, { store: fishingStore }), 'petit-planet: fishing tools')
  ctx.effect(() => registerMoneyTools(ctx, { store: moneyStore }), 'petit-planet: money tools')

  const fishing = fishingStore.get()
  log.info('fishing.ready', {
    loaded: Boolean(fishing),
    entries: fishing ? countEntries(fishing) : 0,
  })

  // Startup preparation is intentionally fire-and-forget: it must neither be
  // awaited by `apply` nor reject into the host lifecycle. A failure is only
  // logged and surfaced later through `/assistant/state`.
  const reportDispatchFailure = (error) => {
    log.error('assistant.ensure.dispatch.failed', {
      message: error instanceof Error ? error.message : String(error),
    })
  }
  let ensureScheduled = false
  try {
    const pending = assistantWorkspace.ensure()
    ensureScheduled = true
    if (typeof pending?.catch === 'function') void pending.catch(reportDispatchFailure)
  } catch (error) {
    reportDispatchFailure(error)
  }
  log.info('assistant.wiring', {
    routes: ASSISTANT_API_ROUTES,
    workspace: Boolean(assistantWorkspace),
    ensureScheduled,
  })
  log.info('plugin.ready', { route: ROUTE_PREFIX, assets: ASSET_PREFIX })
}
