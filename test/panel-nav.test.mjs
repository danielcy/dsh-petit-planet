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

test('fishing 请求带 If-None-Match，304 时复用缓存', async () => {
  const apiFile = join(dir, 'api-fishing.mjs')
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
  const snapshot = { version: 1, start: null, spots: [], ponds: [], value: null }
  const bodies = [
    new Response(JSON.stringify({ ok: true, fishing: snapshot }), { status: 200, headers: { etag: '"d1"' } }),
    new Response(null, { status: 304 }),
  ]
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers ?? {}, cache: init?.cache })
    return bodies.shift()
  }

  const first = await api.fishing()
  const second = await api.fishing()
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.equal(second.fishing.version, 1)
  assert.match(calls[0].url, /\/petit-planet\/api\/fishing$/)
  assert.equal(calls[0].cache, 'default')
  assert.equal(calls[0].headers['if-none-match'], undefined)
  assert.equal(calls[1].headers['if-none-match'], '"d1"')
})

test('fishing force 刷新跳过缓存并带 no-store', async () => {
  const apiFile = join(dir, 'api-fishing-force.mjs')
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
    return new Response(JSON.stringify({ ok: true, fishing: { version: 2, start: null, spots: [], ponds: [], value: null } }), {
      status: 200,
      headers: { etag: '"d2"' },
    })
  }

  const result = await api.fishing(true)
  assert.equal(result.ok, true)
  assert.equal(result.fishing.version, 2)
  assert.equal(seen[0].cache, 'no-store')
  assert.equal(seen[0].headers['if-none-match'], undefined)
})

test('攻略首页渲染鲜花杂交与钓鱼大师两张卡', async () => {
  const guideFile = join(dir, 'guide-two-modules.mjs')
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
  assert.match(html, /data-flower-module="hybrid"/)
  assert.match(html, /data-guide-module="fishing"/)
  assert.match(html, /鲜花杂交/)
  assert.match(html, /钓鱼大师/)
  assert.match(html, /钓点、渔场与收益，一页读完/)
  // 首页只是卡片架：钓鱼正文、加载态都不该在这里出现。
  assert.doesNotMatch(html, /pp-fishing-root/)
  assert.doesNotMatch(html, /正在取钓鱼笔记/)
})

test('攻略首页只保留一个 data-flower-module 钩子，鲜花计数不变', async () => {
  const homeFile = join(dir, 'guides-home.mjs')
  buildSync({
    entryPoints: ['src/client/views/GuidesHome.tsx'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    outfile: homeFile,
    logLevel: 'silent',
  })
  const { GuidesHome } = await import(pathToFileURL(homeFile).href)
  const html = renderToStaticMarkup(createElement(GuidesHome, { onOpenModule: () => {} }))
  assert.equal((html.match(/data-flower-module="/g) ?? []).length, 1)
  assert.ok(html.includes('data-flower-module="hybrid"'))
  assert.ok(html.includes('data-guide-module="fishing"'))
})

test('面板初始不请求 /fishing，也不渲染钓鱼详情', () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async url => {
    calls.push(String(url))
    throw new Error('渲染期不应发起请求')
  }
  try {
    const html = renderToStaticMarkup(createElement(Panel, {}))
    assert.deepEqual(calls, [])
    assert.equal(calls.filter(url => /\/petit-planet\/api\/fishing$/.test(url)).length, 0)
    assert.doesNotMatch(html, /pp-fishing-root/)
    assert.doesNotMatch(html, /data-fishing-busy/)
    assert.doesNotMatch(html, /正在取钓鱼笔记/)
  } finally {
    globalThis.fetch = original
  }
})

test('钓鱼失败时渲染错误文案与「重试」，不渲染正文', async () => {
  const guideFile = join(dir, 'guide-fishing-error.mjs')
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
  let retried = 0
  const html = renderToStaticMarkup(
    createElement(GuideFlow, {
      flowers: null,
      fishing: null,
      fishingBusy: false,
      fishingError: '网络开小差了',
      initialStage: 'fishing',
      onRetryFishing: () => {
        retried += 1
      },
    }),
  )
  assert.match(html, /钓鱼笔记取不回来/)
  assert.match(html, /网络开小差了/)
  assert.match(html, /data-fishing-retry="true"/)
  assert.match(html, />重试</)
  assert.doesNotMatch(html, /data-fishing-section/)
  assert.doesNotMatch(html, /正在取钓鱼笔记/)
  assert.equal(retried, 0)
})

test('错误清掉后同一 stage 直接渲染钓鱼详情，不再显示错误态', async () => {
  const guideFile = join(dir, 'guide-fishing-ready.mjs')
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
  const html = renderToStaticMarkup(
    createElement(GuideFlow, {
      flowers: null,
      fishing: { version: 'test' },
      fishingBusy: false,
      fishingError: '',
      initialStage: 'fishing',
    }),
  )
  assert.doesNotMatch(html, /data-fishing-error/)
  assert.doesNotMatch(html, /data-fishing-retry="true"/)
  assert.doesNotMatch(html, /正在取钓鱼笔记/)
  assert.match(html, /data-fishing-section="start"/)
  assert.match(html, /data-fishing-back="true"/)
  assert.match(html, /钓鱼大师/)
})
