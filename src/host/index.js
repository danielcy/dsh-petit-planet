/** Host half entry: owns the HTTP surface, nothing else. */

import { randomUUID } from 'node:crypto'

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
  const api = createApiHandler(ctx, { deviceId, catalogStore, flowerStore, fishingStore, moneyStore })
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
  log.info('plugin.ready', { route: ROUTE_PREFIX, assets: ASSET_PREFIX })
}
