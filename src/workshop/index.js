/**
 * Workshop host module for the `dsh-petit-planet` plugin: one HTTP prefix, two
 * agent tools, and a lazily-read page bundle. The root host entry mounts this
 * module, so the workshop is part of the same installed plugin as its pane and
 * sidebar tab.
 */

import { homedir } from 'node:os'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createWorkshopBridge } from './bridge.js'
import {
  PLUGIN_ID,
  PLUGIN_VERSION,
  ROUTE_PREFIX,
  WORKSHOP_PAGE_VERSION,
} from './constants.js'
import { createWorkshopMapStore } from './map-store.js'
import { createWorkshopRoutes } from './routes.js'
import { registerWorkshopTools } from './tools.js'

export const name = PLUGIN_ID
export const inject = ['webServer', 'tools']

/**
 * End the session's workshop state when DSH disposes the session. Returns the
 * `ctx.on` disposer so plugin teardown also removes the listener.
 * @param {any} ctx
 * @param {{ endSession: (sessionId: string) => void }} bridge
 */
export function registerSessionDisposed(ctx, bridge) {
  if (typeof ctx?.on !== 'function') return () => {}
  return ctx.on('session/disposed', (session) => {
    const sessionId = typeof session?.id === 'string' ? session.id : ''
    if (sessionId !== '') bridge.endSession(sessionId)
  })
}

/**
 * The map store lives under `$DSH_HOME/petit_workshop`, falling back to
 * `~/.dsh/petit_workshop` when DSH_HOME is unset or blank.
 * @param {Record<string, string | undefined>} [env]
 */
export function resolveStoreDir(env = process.env) {
  const configured = typeof env.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  const home = configured !== '' ? configured : join(homedir(), '.dsh')
  return join(home, 'petit_workshop')
}

/**
 * Assets resolve relative to the package root, whether this module runs from
 * `lib/host.js` (bundled) or `src/host/index.js` (source/tests).
 */
function resolveAssetsDir() {
  const here = fileURLToPath(new URL('.', import.meta.url))
  const packageRoot = here.endsWith(`${sep}lib${sep}`) ? join(here, '..') : join(here, '..', '..')
  return join(packageRoot, 'assets', 'workshop', 'page')
}

/**
 * @param {any} ctx
 */
export function apply(ctx) {
  const mapStore = createWorkshopMapStore({ dir: resolveStoreDir() })
  const bridge = createWorkshopBridge({
    mapStore,
    pageVersion: WORKSHOP_PAGE_VERSION,
    hostVersion: PLUGIN_VERSION,
  })
  const routes = createWorkshopRoutes({ bridge, mapStore, assetsDir: resolveAssetsDir() })

  ctx.effect(() => () => bridge.close(), 'petit-workshop: bridge')
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler: routes }),
    'petit-workshop: routes',
  )
  ctx.effect(() => registerWorkshopTools(ctx, { bridge }), 'petit-workshop: tools')
  ctx.effect(
    () => registerSessionDisposed(ctx, bridge),
    'petit-workshop: session disposed',
  )
}
