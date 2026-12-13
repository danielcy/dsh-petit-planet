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

test('渲染三个 tab，默认选中档案', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>档案/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>图鉴/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>攻略/)
})

test('三个面板同时挂载，图鉴与攻略初始隐藏', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.equal((html.match(/class="pp-pane"/g) ?? []).length, 3)
  assert.equal((html.match(/class="pp-pane" hidden=""/g) ?? []).length, 2)
})

test('初始状态不请求图鉴，也不渲染图鉴内容', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.doesNotMatch(html, /class="pp-codex"/)
  assert.doesNotMatch(html, /class="pp-flower-root/)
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

test('flowers 请求带 If-None-Match，304 时复用缓存', async () => {
  const apiFile = join(dir, 'api-flowers.mjs')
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
  const snapshot = { version: 1, families: [], colors: [] }
  const bodies = [
    new Response(JSON.stringify({ ok: true, flowers: snapshot }), { status: 200, headers: { etag: '"f1"' } }),
    new Response(null, { status: 304 }),
  ]
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers ?? {} })
    return bodies.shift()
  }

  const first = await api.flowers()
  const second = await api.flowers()
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.equal(second.flowers.version, 1)
  assert.match(calls[0].url, /\/petit-planet\/api\/flowers$/)
  assert.equal(calls[0].headers['if-none-match'], undefined)
  assert.equal(calls[1].headers['if-none-match'], '"f1"')
})

test('flowers force 刷新跳过缓存并带 no-store', async () => {
  const apiFile = join(dir, 'api-flowers-force.mjs')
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
  const seen = []
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), cache: init?.cache, headers: init?.headers ?? {} })
    return new Response(JSON.stringify({ ok: true, flowers: { version: 2, families: [], colors: [] } }), {
      status: 200,
      headers: { etag: '"f2"' },
    })
  }

  const result = await api.flowers(true)
  assert.equal(result.ok, true)
  assert.equal(result.flowers.version, 2)
  assert.equal(seen[0].cache, 'no-store')
  assert.equal(seen[0].headers['if-none-match'], undefined)
})

test('攻略首页渲染鲜花杂交入口，未就绪时不抛错', async () => {
  const guideFile = join(dir, 'guide.mjs')
  buildSync({
    entryPoints: ['src/client/views/GuideFlow.tsx'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    outfile: guideFile,
    logLevel: 'silent',
  })
  const { GuideFlow } = await import(pathToFileURL(guideFile).href)
  const html = renderToStaticMarkup(createElement(GuideFlow, { flowers: null }))
  assert.match(html, /pp-flower-module/)
  assert.match(html, /鲜花杂交/)
  assert.match(html, /攻略/)
})

test('花种列表在有 onHome 时渲染回攻略首页按钮', async () => {
  const listFile = join(dir, 'flower-list.mjs')
  buildSync({
    entryPoints: ['src/client/views/FlowerFamilyList.tsx'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    outfile: listFile,
    logLevel: 'silent',
  })
  const { FlowerFamilyList } = await import(pathToFileURL(listFile).href)
  const withHome = renderToStaticMarkup(
    createElement(FlowerFamilyList, { flowers: null, onPickFamily: () => {}, onHome: () => {} }),
  )
  const withoutHome = renderToStaticMarkup(
    createElement(FlowerFamilyList, { flowers: null, onPickFamily: () => {} }),
  )
  assert.match(withHome, /data-flower-home="true"/)
  assert.doesNotMatch(withoutHome, /data-flower-home="true"/)
})
