/** Host half entry: owns the HTTP surface, nothing else. */

import { randomUUID } from 'node:crypto'

import { createAssistantWorkspace } from './assistant-workspace.js'
import { ASSET_PREFIX, PLUGIN_ID, ROUTE_PREFIX } from './constants.js'
import { createCatalogStore } from './catalog.js'
import { createCodexBwikiSource } from './codex-bwiki-source.js'
import { createCodexDataStore, resolveCodexOverlayPath } from './codex-data-store.js'
import { createCodexGameDataSource } from './codex-game-data-source.js'
import { createCodexRefreshEngine } from './codex-refresh-engine.js'
import { registerCodexTools } from './codex-tool.js'
import { countEntries, createFishingStore } from './fishing-store.js'
import { registerFishingTools } from './fishing-tool.js'
import { createFlowerStore } from './flower-store.js'
import { registerFlowerTools } from './flower-tool.js'
import { log } from './log.js'
import { createMoneyStore } from './money-store.js'
import { registerMoneyTools } from './money-tool.js'
import { createStarseaStore } from './starsea-store.js'
import { registerStarseaTools } from './starsea-tool.js'
import { createOnlineRouter } from './online-api.js'
import { createOnlineGateway } from './online-gateway.js'
import { createOnlineItemLookup } from './online-item-lookup.js'
import { createOnlineSource } from './online-source.js'
import { registerOnlineTools } from './online-tool.js'
import { createApiHandler, createAssetHandler } from './routes.js'
import { apply as applyWorkshop } from '../workshop/index.js'

const ASSISTANT_API_ROUTES = ['assistant/state', 'assistant/retry', 'assistant/icon-mode']

export const name = PLUGIN_ID
export const inject = ['webServer', 'credentials', 'tools']

/**
 * Schedule the workspace startup preparation without awaiting it.
 *
 * The host lifecycle must never see this promise: neither a synchronous throw
 * nor a rejection may escape `apply`, and a slow `ensure()` may not delay the
 * remaining registrations. Failures are only logged here and are surfaced to
 * the user later through `GET /assistant/state`.
 *
 * @param {{ ensure: () => unknown } | null | undefined} workspace
 * @param {{ error: (event: string, fields?: Record<string, unknown>) => void }} [logger]
 * @returns {boolean} whether `ensure()` was invoked at all
 */
export function scheduleAssistantEnsure(workspace, logger = log) {
  const reportDispatchFailure = (error) => {
    logger.error('assistant.ensure.dispatch.failed', {
      message: error instanceof Error ? error.message : String(error),
    })
  }

  let ensureScheduled = false
  try {
    const pending = workspace.ensure()
    ensureScheduled = true
    if (typeof pending?.catch === 'function') void pending.catch(reportDispatchFailure)
  } catch (error) {
    reportDispatchFailure(error)
  }
  return ensureScheduled
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const deviceId = randomUUID()
  const baseCatalogStore = createCatalogStore({ log })
  const codexOverlayPath = resolveCodexOverlayPath()
  const catalogStore = createCodexDataStore({
    baseStore: baseCatalogStore,
    overlayFile: codexOverlayPath,
    log,
  })
  const codexBwikiSource = createCodexBwikiSource({ log })
  const codexGameDataSource = createCodexGameDataSource({ log })
  const codexRefreshEngine = createCodexRefreshEngine({
    baseStore: baseCatalogStore,
    dataStore: catalogStore,
    overlayFile: codexOverlayPath,
    bwikiSource: codexBwikiSource,
    gameDataLoader: codexGameDataSource,
    log,
  })
  const flowerStore = createFlowerStore({ log })
  const fishingStore = createFishingStore({ log })
  const moneyStore = createMoneyStore({ log })
  const starseaStore = createStarseaStore({ log })
  const onlineSource = createOnlineSource({ log })
  const onlineGateway = createOnlineGateway({ source: onlineSource, catalogStore, log })
  const onlineLookup = createOnlineItemLookup({ catalogStore, log })
  const onlineRouter = createOnlineRouter({ gateway: onlineGateway, lookup: onlineLookup, log })
  const assistantWorkspace = createAssistantWorkspace({ ctx, log })
  const api = createApiHandler(ctx, {
    deviceId,
    catalogStore,
    flowerStore,
    fishingStore,
    moneyStore,
    starseaStore,
    assistantWorkspace,
    onlineRouter,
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

  ctx.effect(
    () => registerCodexTools(ctx, { store: catalogStore, refresher: codexRefreshEngine, log }),
    'petit-planet: codex tools',
  )
  ctx.effect(() => registerFlowerTools(ctx, { store: flowerStore }), 'petit-planet: flower tools')
  ctx.effect(() => registerFishingTools(ctx, { store: fishingStore }), 'petit-planet: fishing tools')
  ctx.effect(() => registerMoneyTools(ctx, { store: moneyStore }), 'petit-planet: money tools')
  ctx.effect(() => registerStarseaTools(ctx, { store: starseaStore }), 'petit-planet: starsea tools')
  ctx.effect(
    () => registerOnlineTools(ctx, { gateway: onlineGateway, lookup: onlineLookup, log }),
    'petit-planet: online tools',
  )
  applyWorkshop(ctx)

  const fishing = fishingStore.get()
  log.info('fishing.ready', {
    loaded: Boolean(fishing),
    entries: fishing ? countEntries(fishing) : 0,
  })

  // Startup preparation is intentionally fire-and-forget; see the helper for
  // the invariants it protects.
  const ensureScheduled = scheduleAssistantEnsure(assistantWorkspace, log)
  log.info('assistant.wiring', {
    routes: ASSISTANT_API_ROUTES,
    workspace: Boolean(assistantWorkspace),
    ensureScheduled,
  })
  log.info('online.wiring', {
    routePrefix: `${ROUTE_PREFIX}/online`,
    tool: 'planet_online_codes',
    region: 'cn',
    readOnly: true,
  })
  log.info('codex.wiring', {
    overlay: true,
    refreshTool: 'planet_codex_refresh',
    refresher: Boolean(codexRefreshEngine),
  })
  log.info('plugin.ready', { route: ROUTE_PREFIX, assets: ASSET_PREFIX, online: true })
  log.info('plugin.log.mode', { mode: log.mode() })
}
