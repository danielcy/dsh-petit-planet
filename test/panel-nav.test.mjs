import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'

import { buildSync } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * The panel is a .tsx module, so it is bundled once per test run and then
 * imported as plain ESM. Effects do not run during SSR, which is exactly the
 * shell we want to assert: the tab strip and the two mounted panes.
 */
const dir = mkdtempSync(join(process.cwd(), 'test', '.tmp-panel-'))
const outfile = join(dir, 'panel.mjs')
buildSync({
  entryPoints: ['src/client/panel.tsx'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  outfile,
  logLevel: 'silent',
})
const { Panel } = await import(pathToFileURL(outfile).href)

test.after(() => rmSync(dir, { recursive: true, force: true }))

test('渲染两个 tab，默认选中档案', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>档案/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>图鉴/)
})

test('两个面板同时挂载，图鉴初始隐藏', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.equal((html.match(/class="pp-pane"/g) ?? []).length, 2)
  assert.match(html, /class="pp-pane" hidden=""/)
})

test('初始状态不请求图鉴，也不渲染图鉴内容', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.doesNotMatch(html, /class="pp-codex"/)
})

test('catalog 请求带 If-None-Match，304 时复用缓存', async () => {
  const apiFile = join(dir, 'api.mjs')
  buildSync({
    entryPoints: ['src/client/api.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    outfile: apiFile,
    logLevel: 'silent',
  })
  const { api } = await import(pathToFileURL(apiFile).href)
  const calls = []
  const bodies = [
    new Response(JSON.stringify({ ok: true, catalog: { version: 1, items: [], neighbors: [], categories: [] } }), {
      status: 200,
      headers: { etag: '"v1"' },
    }),
    new Response(null, { status: 304 }),
  ]
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers ?? {}, cache: init?.cache })
    return bodies.shift()
  }

  const first = await api.catalog()
  const second = await api.catalog()
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.equal(second.catalog.version, 1)
  assert.equal(calls[0].headers['if-none-match'], undefined)
  assert.equal(calls[1].headers['if-none-match'], '"v1"')
})

test('force 刷新跳过条件请求与浏览器缓存', async () => {
  const apiFile = join(dir, 'api-force.mjs')
  buildSync({
    entryPoints: ['src/client/api.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: apiFile,
    logLevel: 'silent',
  })
  const { api } = await import(pathToFileURL(apiFile).href)
  let seen
  globalThis.fetch = async (_url, init) => {
    seen = init
    return new Response(JSON.stringify({ ok: true, catalog: { version: 2, items: [], neighbors: [], categories: [] } }), {
      status: 200,
      headers: { etag: '"v2"' },
    })
  }
  const result = await api.catalog(true)
  assert.equal(result.ok, true)
  assert.equal(result.catalog.version, 2)
  assert.equal(seen.cache, 'no-store')
  assert.equal(seen.headers['if-none-match'], undefined)
})
