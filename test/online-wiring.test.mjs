// Wiring checks for the 联机 feature: host entry assembly, HTTP forwarding and
// the read-only boundary. Everything is offline: fake contexts, fake routers
// and a fetch that fails loudly if anything tries to reach xbgdtool.com.
// Run with: node --test test/online-wiring.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { apply } from '../src/host/index.js'
import { configureLogMode } from '../src/host/log.js'
import { createOnlineRouter } from '../src/host/online-api.js'
import { createApiHandler } from '../src/host/routes.js'

const ROUTE_PREFIX = '/petit-planet/api'
const ENTRY = new URL('../src/host/index.js', import.meta.url)
const ROUTES = new URL('../src/host/routes.js', import.meta.url)

const EXISTING_TOOLS = [
  'planet_codex_search',
  'planet_codex_entry',
  'planet_codex_catalog',
  'planet_fishing_guide',
  'planet_flower_guide',
  'planet_flower_rules',
  'planet_dough_guide',
  'planet_starsea_guide',
]

function createReq({ method = 'GET', url, headers = {} } = {}) {
  return { method, url, headers }
}

function createRes() {
  /** @type {Map<string, unknown>} */
  const headers = new Map()
  return {
    statusCode: 200,
    /** @type {string | undefined} */
    body: undefined,
    /** @param {string} name @param {unknown} value */
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value)
    },
    /** @param {string} name */
    getHeader(name) {
      return headers.get(name.toLowerCase())
    },
    /** @param {string} [body] */
    end(body) {
      this.body = body
    },
  }
}

function createCollector() {
  /** @type {{level: string, event: string, fields: Record<string, any>}[]} */
  const events = []
  /** @param {string} level */
  const at = (level) => (event, fields = {}) => events.push({ level, event, fields })
  return { events, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

function createFakeHostContext() {
  const effects = []
  const tools = []
  const registrations = []
  const ctx = {
    get() {
      return undefined
    },
    effect(factory, label) {
      effects.push({ label, dispose: factory() })
      return () => {}
    },
    webServer: {
      register(options) {
        registrations.push(options)
        return () => {}
      },
    },
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {}
      },
    },
  }
  return { ctx, effects, tools, registrations }
}

async function useTempHome(t) {
  const dir = await mkdtemp(join(tmpdir(), 'petit-planet-online-wiring-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await rm(dir, { recursive: true, force: true })
  })
  return dir
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 80))

test('apply wires the online router, registers planet_online_codes and logs online.wiring', async (t) => {
  await useTempHome(t)
  const { ctx, tools, effects, registrations } = createFakeHostContext()

  /** @type {string[]} */
  const lines = []
  const originalConsole = { log: console.log, warn: console.warn, error: console.error }
  const capture = (...args) => lines.push(args.join(' '))
  console.log = capture
  console.warn = capture
  console.error = capture
  configureLogMode('verbose')
  try {
    apply(ctx)
  } finally {
    configureLogMode(null)
    console.log = originalConsole.log
    console.warn = originalConsole.warn
    console.error = originalConsole.error
  }

  const names = tools.map((tool) => tool.name)
  assert.equal(names.length, 12, '注册 8 个既有工具、1 个图鉴刷新工具、1 个联机工具与 2 个工坊工具')
  assert.ok(names.includes('planet_online_codes'))
  assert.ok(names.includes('planet_codex_refresh'))
  for (const name of EXISTING_TOOLS) assert.ok(names.includes(name), `应保留工具 ${name}`)
  assert.ok(
    effects.some((effect) => effect.label === 'petit-planet: online tools'),
    '在线工具注册挂到 ctx.effect',
  )

  const wiring = lines.find((line) => line.includes('event=online.wiring'))
  assert.ok(wiring, 'apply 应记录 online.wiring 日志')
  assert.match(wiring, /routePrefix=\/petit-planet\/api\/online/)
  assert.match(wiring, /tool=planet_online_codes/)
  assert.match(wiring, /region=cn/)
  assert.match(wiring, /readOnly=true/)

  const ready = lines.find((line) => line.includes('event=plugin.ready'))
  assert.ok(ready)
  assert.match(ready, /route=\/petit-planet\/api/)
  assert.match(ready, /assets=\/petit-planet\/assets/)
  assert.match(ready, /online=true/)

  const toolEvent = lines.find((line) => line.includes('event=online.tools.registered'))
  assert.ok(toolEvent)
  assert.match(toolEvent, /count=1/)
  assert.match(toolEvent, /planet_online_codes/)
  assert.ok(lines.some((line) => line.includes('event=tools.registered')))

  // The host prefix handler uses the real online router assembled in `apply`:
  // /online/items is answered offline from the bundled map and never fetches.
  const prefix = registrations.find((entry) => entry.kind === 'prefix' && entry.path === ROUTE_PREFIX)
  assert.ok(prefix, 'API 前缀处理器已注册')
  let fetchCalls = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => {
    fetchCalls += 1
    throw new Error('联机接线测试不应访问上游')
  }
  try {
    const res = createRes()
    await prefix.handler(
      createReq({ url: `${ROUTE_PREFIX}/online/items?q=${encodeURIComponent('苹果')}` }),
      res,
    )
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.ok, true)
    assert.ok(Array.isArray(body.items))
    assert.equal(fetchCalls, 0, 'GET /online/items 只查本地图鉴与映射，不应访问上游')
  } finally {
    globalThis.fetch = originalFetch
  }

  await settle()
})

test('createApiHandler forwards online routes to runtime.onlineRouter unchanged', async () => {
  const response = { ok: true, forwarded: true }
  const shapes = [
    ['handle 对象', (calls) => ({
      handle: async (request) => {
        calls.push(request)
        return { status: 201, body: response }
      },
    })],
    ['可调用函数', (calls) => async (request) => {
      calls.push(request)
      return { status: 201, body: response }
    }],
  ]

  for (const [label, makeRouter] of shapes) {
    const calls = []
    const collector = createCollector()
    // `{}` as ctx proves the route never reads a binding.
    const handler = createApiHandler({}, {
      deviceId: 'test-device',
      onlineRouter: makeRouter(calls),
      log: collector.log,
    })

    const res = createRes()
    const owned = await handler(
      createReq({ url: `${ROUTE_PREFIX}/online/market?crop=${encodeURIComponent('小麦')}&refresh=1` }),
      res,
    )
    assert.equal(owned, true, `${label}: online 路由应由 API handler 接管`)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].method, 'GET')
    assert.equal(calls[0].route, 'market')
    assert.ok(calls[0].url instanceof URL)
    assert.equal(calls[0].url.searchParams.get('crop'), '小麦')
    assert.equal(calls[0].url.searchParams.get('refresh'), '1')
    assert.equal(res.statusCode, 201, `${label}: 状态码原样写出`)
    assert.deepEqual(JSON.parse(res.body), response, `${label}: 响应体原样写出`)
    assert.equal(res.getHeader('content-type'), 'application/json; charset=utf-8')
    assert.equal(res.getHeader('cache-control'), 'no-store')

    const rootRes = createRes()
    await handler(createReq({ url: `${ROUTE_PREFIX}/online` }), rootRes)
    assert.equal(calls[1].route, '', `${label}: /online 转发为空子路由`)
    assert.equal(rootRes.statusCode, 201)
  }
})

test('createApiHandler without onlineRouter keeps the existing unknown-route 404', async () => {
  const collector = createCollector()
  const handler = createApiHandler({}, { deviceId: 'test-device', log: collector.log })

  const res = createRes()
  const owned = await handler(
    createReq({ url: `${ROUTE_PREFIX}/online/market?crop=${encodeURIComponent('小麦')}` }),
    res,
  )

  assert.equal(owned, true)
  assert.equal(res.statusCode, 404)
  assert.deepEqual(JSON.parse(res.body), {
    ok: false,
    error: { kind: 'server', message: '未知接口 online/market' },
  })
  assert.equal(collector.events.some((entry) => entry.event === 'route.unexpected'), false)
})

test('GET /online/items with a real router and fake gateway never touches the live upstream', async () => {
  const results = [
    {
      catalogId: 'xinggu:1166',
      title: '板栗木陶瓷马桶',
      category: '家具',
      subcategory: '功能家具',
      isCrop: false,
      onlineItemId: 4564,
      available: true,
    },
  ]
  const mapping = {
    generatedAt: '2026-12-15T00:00:00.000Z',
    snapshotAt: '2026-12-15T00:00:00.000Z',
    source: 'test',
    counts: { matched: 1, unmatched: 0, ambiguous: 0 },
  }
  const gatewayCalls = []
  const gateway = new Proxy(
    {},
    {
      get(_target, prop) {
        return async () => {
          gatewayCalls.push(String(prop))
          throw new Error(`unexpected gateway.${String(prop)}`)
        }
      },
    },
  )
  const lookupCalls = []
  const lookup = {
    async search(q, category, limit) {
      lookupCalls.push({ q, category, limit })
      return { total: results.length, items: results }
    },
    mappingMeta() {
      return mapping
    },
  }
  const collector = createCollector()
  const router = createOnlineRouter({ gateway, lookup, log: collector.log })
  const handler = createApiHandler({}, {
    deviceId: 'test-device',
    onlineRouter: router,
    log: collector.log,
  })

  let fetchCalls = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => {
    fetchCalls += 1
    throw new Error('不应访问真实网络')
  }
  try {
    const res = createRes()
    const owned = await handler(
      createReq({ url: `${ROUTE_PREFIX}/online/items?q=${encodeURIComponent('马桶')}&limit=5` }),
      res,
    )
    assert.equal(owned, true)
    assert.equal(res.statusCode, 200)
    assert.deepEqual(JSON.parse(res.body), {
      ok: true,
      total: 1,
      items: results,
      mapping,
    })
    assert.deepEqual(lookupCalls, [{ q: '马桶', category: undefined, limit: 5 }])
    assert.deepEqual(gatewayCalls, [])
    assert.equal(fetchCalls, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('host entry wires online modules and passes onlineRouter to createApiHandler', async () => {
  const source = await readFile(ENTRY, 'utf8')
  assert.match(source, /import \{ createOnlineGateway \} from '\.\/online-gateway\.js'/)
  assert.match(source, /import \{ createOnlineItemLookup \} from '\.\/online-item-lookup\.js'/)
  assert.match(source, /import \{ createOnlineRouter \} from '\.\/online-api\.js'/)
  assert.match(source, /import \{ createOnlineSource \} from '\.\/online-source\.js'/)
  assert.match(source, /import \{ registerOnlineTools \} from '\.\/online-tool\.js'/)
  assert.match(source, /const onlineSource = createOnlineSource\(\{ log \}\)/)
  assert.match(
    source,
    /const onlineGateway = createOnlineGateway\(\{ source: onlineSource, catalogStore, log \}\)/,
  )
  assert.match(source, /const onlineLookup = createOnlineItemLookup\(\{ catalogStore, log \}\)/)
  assert.match(
    source,
    /const onlineRouter = createOnlineRouter\(\{ gateway: onlineGateway, lookup: onlineLookup, log \}\)/,
  )
  assert.match(source, /registerOnlineTools\(ctx, \{ gateway: onlineGateway, lookup: onlineLookup, log \}\)/)
  assert.match(source, /log\.info\('online\.wiring',\s*\{[\s\S]*?readOnly: true,[\s\S]*?\}\)/)
  assert.doesNotMatch(
    source.slice(source.indexOf('const onlineSource'), source.indexOf('ctx.effect(() => registerOnlineTools')),
    /credentials/,
    '联机装配不读取账号凭证',
  )

  const routes = await readFile(ROUTES, 'utf8')
  assert.match(routes, /route === 'online' \|\| route\.startsWith\('online\/'\)/)
  assert.match(routes, /onlineRouter/)
})
