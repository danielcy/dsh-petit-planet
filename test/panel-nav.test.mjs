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
const dir = mkdtempSync(join(process.cwd(), '.pp-panel-test-'))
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
