/** Host half entry: owns the HTTP surface, nothing else. */

import { randomUUID } from 'node:crypto'

import { ASSET_PREFIX, PLUGIN_ID, ROUTE_PREFIX } from './constants.js'
import { log } from './log.js'
import { createApiHandler, createAssetHandler } from './routes.js'

export const name = PLUGIN_ID
export const inject = ['webServer', 'credentials']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const deviceId = randomUUID()
  const api = createApiHandler(ctx, { deviceId })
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

  log.info('plugin.ready', { route: ROUTE_PREFIX, assets: ASSET_PREFIX })
}
