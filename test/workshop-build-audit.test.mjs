// Asset serving, build/audit and host-only contract checks for the workshop
// host plugin. Nothing here writes inside the repository: builds are verified
// in a throwaway copy of the build inputs.

import assert from 'node:assert/strict'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { apply, inject, name as pluginName } from '../plugins/dsh-petit-workshop/index.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const PLUGIN_DIR = join(ROOT, 'plugins', 'dsh-petit-workshop')
const ASSETS_DIR = join(PLUGIN_DIR, 'assets', 'page')
const AUDIT_SCRIPT = join(ROOT, 'tools', 'petit-workshop', 'audit-page-assets.mjs')

const ROUTE_PREFIX = '/petit-workshop'
const RUN_SCRIPT_TOOL = 'planet_workshop_run_script'
const GUIDE_TOOL = 'planet_workshop_guide'
const GUIDE_SECTIONS = ['script', 'rules', 'traits', 'catalog', 'skills', 'tools', 'capabilities']
const PLUGIN_VERSION = '0.1.0'

const FROZEN_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ')

const BUNDLE_OUTPUTS = [
  join('lib', 'host.js'),
  join('lib', 'client.cjs.js'),
  join('lib', 'client.js'),
  join('plugins', 'dsh-petit-workshop', 'lib', 'host.js'),
]

function fakeCtx() {
  const routes = new Map()
  const tools = new Map()
  const effects = []
  const ctx = {
    webServer: {
      register(options) {
        routes.set(options.path, options)
        return () => routes.delete(options.path)
      },
    },
    tools: {
      register(tool) {
        tools.set(tool.name, tool)
        return () => tools.delete(tool.name)
      },
    },
    effect(factory) {
      const dispose = factory()
      effects.push(dispose)
      return dispose
    },
    on() {
      return () => {}
    },
  }
  return { ctx, routes, tools, effects }
}

function mountPlugin(t) {
  const home = mkdtempSync(join(tmpdir(), 'petit-workshop-build-audit-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  const host = fakeCtx()
  apply(host.ctx)
  t.after(() => {
    for (const dispose of [...host.effects].reverse()) dispose?.()
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    rmSync(home, { recursive: true, force: true })
  })
  return host
}

async function serve(t, handler) {
  const server = createServer(handler)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  t.after(async () => {
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(resolve))
  })
  return `http://127.0.0.1:${port}`
}

function walkFiles(dir) {
  const files = []
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) visit(full)
      else if (entry.isFile()) files.push(full)
    }
  }
  visit(dir)
  return files
}

test('the real page assets are served by the host plugin with the frozen CSP header and every index reference resolves', async (t) => {
  assert.equal(pluginName, 'dsh-petit-workshop')
  assert.ok(inject.includes('webServer'))
  assert.ok(inject.includes('tools'))

  const host = mountPlugin(t)
  const route = host.routes.get(ROUTE_PREFIX)
  assert.ok(route, 'the host plugin registers the /petit-workshop prefix route')
  assert.equal(route.kind, 'prefix')
  const base = await serve(t, route.handler)

  for (const indexPath of ['/petit-workshop', '/petit-workshop/']) {
    const res = await fetch(`${base}${indexPath}`)
    assert.equal(res.status, 200, indexPath)
    assert.match(res.headers.get('content-type') ?? '', /^text\/html\b/)
    assert.equal(res.headers.get('content-security-policy'), FROZEN_CSP)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('cache-control'), 'no-cache')
  }

  const indexRes = await fetch(`${base}/petit-workshop/`)
  const indexHtml = await indexRes.text()
  // The host header is authoritative; the built page must not carry a narrowing CSP meta.
  assert.ok(!/content-security-policy/i.test(indexHtml), 'index.html must not ship a CSP meta tag')

  const refs = [...indexHtml.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((match) => match[1])
  assert.ok(refs.length >= 4, `expected index references, got: ${refs.join(', ')}`)
  for (const ref of refs) {
    const assetPath = `/petit-workshop/${ref.replace(/^\.\//, '')}`
    const res = await fetch(`${base}${assetPath}`)
    assert.equal(res.status, 200, assetPath)
    assert.equal(res.headers.get('content-security-policy'), FROZEN_CSP, assetPath)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', assetPath)
    const bytes = new Uint8Array(await res.arrayBuffer())
    assert.ok(bytes.byteLength > 0, `${assetPath} should not be empty`)

    if (ref === './assets/index-DBwc_PeE.js') {
      assert.match(res.headers.get('content-type') ?? '', /javascript/)
      assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable')
    }
  }

  const bootGuard = await fetch(`${base}/petit-workshop/boot-guard.js`)
  assert.match(bootGuard.headers.get('content-type') ?? '', /javascript/)
  assert.equal(bootGuard.headers.get('cache-control'), 'no-cache')
})

test('audit-page-assets exits 0 on the installed page and the reported figure matches the files on disk', () => {
  const onDisk = walkFiles(ASSETS_DIR)
  const diskBytes = onDisk.reduce((total, file) => total + statSync(file).size, 0)
  assert.equal(onDisk.length, 361)
  assert.equal(diskBytes, 83659364)

  const result = spawnSync(process.execPath, [AUDIT_SCRIPT, '--dir', ASSETS_DIR, '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const audit = JSON.parse(result.stdout)
  assert.equal(audit.files, onDisk.length)
  assert.equal(audit.reachable, onDisk.length)
  assert.equal(audit.unreachable, 0)
  assert.deepEqual(audit.findings, [])
  assert.deepEqual(audit.unreachableFiles, [])
  assert.equal(audit.allBytes, diskBytes)
  assert.equal(audit.reachableBytes, diskBytes)

  const text = spawnSync(process.execPath, [AUDIT_SCRIPT, '--dir', ASSETS_DIR], {
    cwd: ROOT,
    encoding: 'utf8',
  })
  assert.equal(text.status, 0, text.stderr || text.stdout)
  assert.match(text.stdout, /files: 361 reachable: 361 \(79\.8 MB of 79\.8 MB\)/)
  assert.match(text.stdout, /unreachable files: 0/)
  assert.match(text.stdout, /findings: 0 — OK/)
})

test('static guard: built page assets keep the three page-side log literals, log switches, and a console-emitting gated logger (presence only; runtime behavior is upstream-gated)', () => {
  // The host/client log events and their sequences are asserted behaviorally by
  // test/workshop-integration.test.mjs and test/workshop-client-integration.test.mjs.
  // Three brief log_points are emitted only by page code inside the built Vite
  // bundles, which the t4 HTTP harness does not execute. The DSH patch sets
  // `dropConsole: WEB_HOST?.id !== 'dsh'` so the production page bundle keeps
  // workshop's gated console.info logger when the log switch is on. This test
  // only asserts presence in the shipped assets (event names, switches, and a
  // console-emitting gated logger); it does not prove runtime emission.
  // Behavioral coverage of the page bridge/autosave comes from the upstream
  // Vitest gate documented in docs/workshop-upstream-sync.md. Do not delete or
  // weaken this guard on an upstream sync; update the event names together with
  // the page patch and the brief if upstream/DSH ever renames them.
  const files = walkFiles(ASSETS_DIR).filter((file) => file.endsWith('.js'))
  const sources = new Map(files.map((file) => [file, readFileSync(file, 'utf8')]))
  const findLiteral = (literal, filePrefix) =>
    files.filter((file) => relative(ASSETS_DIR, file).startsWith(filePrefix) && sources.get(file).includes(literal))

  // Vite wrote the minified bundle: event names stay as plain string literals
  // passed to workshopLog, so assert those literals in the expected chunks.
  for (const [event, chunkPrefix] of [
    ['workshop.bridge.connect', 'assets/main-'],
    ['workshop.call.complete', 'assets/main-'],
    ['workshop.map.save', 'assets/run-'],
  ]) {
    assert.ok(
      findLiteral(event, chunkPrefix).length >= 1,
      `built page chunk ${chunkPrefix}*.js must still contain the log event literal ${event}`,
    )
  }

  // Page log switch from src/dsh/log.ts: globalThis.__PETIT_WORKSHOP_LOG__ === true
  // or localStorage['petit-workshop:log'] === '1' (minified as backtick literal).
  const globalSwitch = files.filter((file) => sources.get(file).includes('__PETIT_WORKSHOP_LOG__'))
  const storageSwitch = files.filter((file) => sources.get(file).includes('petit-workshop:log'))
  assert.ok(globalSwitch.length >= 1, 'built page chunks must keep the __PETIT_WORKSHOP_LOG__ switch')
  assert.ok(storageSwitch.length >= 1, "built page chunks must keep the 'petit-workshop:log' localStorage switch")
  assert.ok(
    storageSwitch.some((file) => /petit-workshop:log[`'"][^;]{0,120}[`'"]1[`'"]/.test(sources.get(file))),
    "the 'petit-workshop:log' switch must still be compared against '1'",
  )

  // Regression guard for the DSH vite patch: if dropConsole were true for the
  // dsh host again, the minifier would strip the gated console.info call while
  // leaving the literals/switches above intact.
  const gatedConsoleLogger = files.filter((file) => {
    const source = sources.get(file)
    return source.includes('__PETIT_WORKSHOP_LOG__')
      && source.includes('console.info(')
      && source.includes('[petit-workshop] event=')
  })
  assert.ok(
    gatedConsoleLogger.length >= 1,
    'the DSH built page must keep a console-emitting gated workshop logger; check dropConsole for WEB_HOST.id === "dsh" in vite.config.ts',
  )
})

test('the host-only plugin keeps its contract: no dsh.client, no dsh-tools dependency, no listening port, and exactly the two plain-object tools', (t) => {
  const pkg = JSON.parse(readFileSync(join(PLUGIN_DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-petit-workshop')
  assert.equal(pkg.version, PLUGIN_VERSION)
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.main, './index.js')
  assert.equal(pkg.dsh?.client, undefined, 'the workshop plugin must not ship a dsh.client bundle')
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const dependency of Object.keys(pkg[field] ?? {})) {
      assert.ok(!dependency.startsWith('@deepseek-ai/'), `${field} must not add ${dependency}`)
      assert.notEqual(dependency, 'dsh-tools')
    }
  }

  // The root aggregator must not pull a DSH package in for the tools either.
  const rootPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const dependency of Object.keys(rootPkg[field] ?? {})) {
      assert.ok(!dependency.startsWith('@deepseek-ai/'), `root ${field} must not add ${dependency}`)
    }
  }

  const productSources = [
    join(PLUGIN_DIR, 'index.js'),
    join(PLUGIN_DIR, 'build.mjs'),
    join(PLUGIN_DIR, 'lib', 'host.js'),
    ...walkFiles(join(PLUGIN_DIR, 'src')),
  ]
  assert.ok(existsSync(join(PLUGIN_DIR, 'lib', 'host.js')))
  for (const file of productSources) {
    const source = readFileSync(file, 'utf8')
    const label = relative(ROOT, file)
    assert.ok(!source.includes('@deepseek-ai/dsh-tools'), `${label} must not import @deepseek-ai/dsh-tools`)
    assert.ok(!/\bcreateServer\s*\(/.test(source), `${label} must not create an HTTP server`)
    assert.ok(!/\.listen\s*\(/.test(source), `${label} must not listen on a local port`)
    assert.ok(!/from ['"]node:(?:http|https|net|tls)['"]/.test(source), `${label} must not import a network server module`)
    assert.ok(!/WebSocketServer/.test(source), `${label} must not start a WebSocket server`)
  }

  const host = mountPlugin(t)
  assert.deepEqual([...host.routes.keys()], [ROUTE_PREFIX])
  assert.deepEqual([...host.tools.keys()].sort(), [GUIDE_TOOL, RUN_SCRIPT_TOOL])

  const runScript = host.tools.get(RUN_SCRIPT_TOOL)
  const guide = host.tools.get(GUIDE_TOOL)

  for (const tool of [runScript, guide]) {
    assert.equal(Object.getPrototypeOf(tool), Object.prototype, `${tool.name} must be a plain object`)
    assert.equal(typeof tool.execute, 'function')
    assert.equal(typeof tool.description, 'string')
    assert.ok(!('dependencies' in tool))
    assert.deepEqual(tool.output?.schema, { type: 'string' })
    assert.equal(typeof tool.output?.render, 'function')
    assert.deepEqual(tool.output.render({}, 'value'), [{ type: 'text', text: 'value' }])
  }

  assert.equal(runScript.parameters.type, 'object')
  assert.deepEqual(runScript.parameters.required, ['code'])
  assert.equal(runScript.parameters.additionalProperties, false)
  assert.equal(runScript.parameters.properties.code.type, 'string')

  assert.equal(guide.parameters.type, 'object')
  assert.deepEqual(guide.parameters.required, ['section'])
  assert.equal(guide.parameters.additionalProperties, false)
  assert.deepEqual(guide.parameters.properties.section.enum, GUIDE_SECTIONS)

  // Disposing the plugin removes both tools and the route.
  for (const dispose of [...host.effects].reverse()) dispose?.()
  assert.equal(host.tools.size, 0)
  assert.equal(host.routes.size, 0)
})

test('both bundles rebuild byte-for-byte identically in a throwaway copy of the sources', (t) => {
  const workdir = mkdtempSync(join(tmpdir(), 'petit-workshop-rebuild-'))
  t.after(() => rmSync(workdir, { recursive: true, force: true }))

  symlinkSync(join(ROOT, 'node_modules'), join(workdir, 'node_modules'), 'dir')
  cpSync(join(ROOT, 'src'), join(workdir, 'src'), { recursive: true })
  cpSync(join(ROOT, 'build.mjs'), join(workdir, 'build.mjs'))

  const pluginWorkdir = join(workdir, 'plugins', 'dsh-petit-workshop')
  mkdirSync(pluginWorkdir, { recursive: true })
  cpSync(join(PLUGIN_DIR, 'build.mjs'), join(pluginWorkdir, 'build.mjs'))
  cpSync(join(PLUGIN_DIR, 'src'), join(pluginWorkdir, 'src'), { recursive: true })

  const env = { ...process.env, NODE_ENV: 'production' }

  const rootBuild = spawnSync(process.execPath, ['build.mjs'], { cwd: workdir, env, encoding: 'utf8' })
  assert.equal(rootBuild.status, 0, rootBuild.stderr || rootBuild.stdout)
  assert.match(rootBuild.stdout, /\[build\] client bundle \d+ KB/)

  const pluginBuild = spawnSync(process.execPath, ['plugins/dsh-petit-workshop/build.mjs'], {
    cwd: workdir,
    env,
    encoding: 'utf8',
  })
  assert.equal(pluginBuild.status, 0, pluginBuild.stderr || pluginBuild.stdout)
  assert.match(pluginBuild.stdout, /\[build\] dsh-petit-workshop host bundle -> lib\/host\.js/)

  for (const output of BUNDLE_OUTPUTS) {
    const rebuilt = readFileSync(join(workdir, output))
    const committed = readFileSync(join(ROOT, output))
    assert.ok(rebuilt.equals(committed), `${output} differs from the committed bundle`)
  }
})
