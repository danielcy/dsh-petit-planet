import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'

import { buildSync } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * The panel is a .tsx module, so it is bundled once per test run and then
 * imported as plain ESM. Effects do not run during SSR, which is exactly the
 * shell we want to assert: the tab strip and the three mounted panes.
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

// 赚大钱快照直接取仓库里的真数据：宁可跟着数据一起长，也不手写一份会腐烂的
// fixture。MoneyGuide 只消费字段形状，这里不需要额外的装配。
const moneySnapshot = JSON.parse(readFileSync(new URL('../data/money.json', import.meta.url), 'utf8'))
// 星海旅行同理，直接读仓库里的真快照验证查询区与分区骨架。
const starseaSnapshot = JSON.parse(readFileSync(new URL('../data/starsea.json', import.meta.url), 'utf8'))

test('渲染五个顶层 tab，默认选中档案，顺序为档案/图鉴/攻略/市集/工坊', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  const topTabs = html.match(/<button[^>]*class="pp-tab"[^>]*>/g) ?? []
  assert.equal(topTabs.length, 5)
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>档案/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>图鉴/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>攻略/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>市集/)
  assert.match(html, /role="tab"[^>]*aria-selected="false"[^>]*>工坊/)
  assert.match(html, /role="tab"[^>]*aria-controls="pp-pane-workshop"[^>]*aria-selected="false"[^>]*>工坊/)
  assert.doesNotMatch(html, />联机</)
  const order = ['>档案<', '>图鉴<', '>攻略<', '>市集<', '>工坊<'].map((label) => html.indexOf(label))
  assert.deepEqual(order, [...order].sort((left, right) => left - right))
  assert.equal(topTabs.filter((tag) => tag.includes('aria-selected="true"')).length, 1)
  assert.ok(topTabs.some((tag) => tag.includes('pp-tab-online') || tag.includes('id="pp-tab-online"')))
})

test('五个面板同时挂载，图鉴、攻略、市集与工坊初始隐藏；市集内默认好星友市集', () => {
  const html = renderToStaticMarkup(createElement(Panel, {}))
  assert.equal((html.match(/class="pp-pane"/g) ?? []).length, 5)
  assert.equal((html.match(/class="pp-pane" hidden=""/g) ?? []).length, 4)
  assert.match(html, /class="pp-pane" hidden=""><div class="pp-mkt-root"/)
  assert.match(html, /data-market-nav="true"/)
  assert.match(html, /role="tab"[^>]*data-market-tab="haoxingyou"[^>]*aria-selected="true"[^>]*>好星友市集/)
  assert.match(html, /data-market-panel="haoxingyou"/)
  assert.match(html, /data-market-panel="online"/)
  assert.match(html, /data-online-root="true"/)
  assert.match(html, /id="pp-pane-workshop"[^>]*class="pp-pane" hidden=""/)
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

test('money 请求带 If-None-Match，304 时复用缓存（切回攻略不空白）', async () => {
  const apiFile = join(dir, 'api-money.mjs')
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
  const snapshot = { version: 1, note: '', order: [], oneOff: [], daily: [], loop: [], long: [], goals: [], keep: [], ruler: [], sources: [] }
  const bodies = [
    new Response(JSON.stringify({ ok: true, money: snapshot }), { status: 200, headers: { etag: '"m1"' } }),
    new Response(null, { status: 304 }),
  ]
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers ?? {}, cache: init?.cache })
    return bodies.shift()
  }

  const first = await api.money()
  const second = await api.money()
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  // 304 拿到的是同一份缓存快照：从档案切回攻略时不需要重新装配页面。
  assert.equal(second.money, first.money)
  assert.equal(second.money.version, 1)
  assert.match(calls[0].url, /\/petit-planet\/api\/money$/)
  assert.equal(calls[0].cache, 'default')
  assert.equal(calls[0].headers['if-none-match'], undefined)
  assert.equal(calls[1].headers['if-none-match'], '"m1"')
})

test('money force 刷新跳过缓存并带 no-store', async () => {
  const apiFile = join(dir, 'api-money-force.mjs')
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
    return new Response(JSON.stringify({ ok: true, money: { version: 2, note: '', order: [], oneOff: [], daily: [], loop: [], long: [], goals: [], keep: [], ruler: [], sources: [] } }), {
      status: 200,
      headers: { etag: '"m2"' },
    })
  }

  const result = await api.money(true)
  assert.equal(result.ok, true)
  assert.equal(result.money.version, 2)
  assert.equal(seen[0].cache, 'no-store')
  assert.equal(seen[0].headers['if-none-match'], undefined)
})

test('money 接口失败时返回信封错误而不是抛错', async () => {
  const apiFile = join(dir, 'api-money-error.mjs')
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
  globalThis.fetch = async () => new Response(null, { status: 500 })
  const result = await api.money()
  assert.equal(result.ok, false)
  assert.equal(result.error.kind, 'server')
  assert.equal(result.error.status, 500)
})

test('攻略首页渲染鲜花杂交、钓鱼大师、赚大钱与星海旅行四张卡', async () => {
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
  // 流程根节点自带壳规则：切到 fishing / money 后 FlowerStyles 不再渲染，
  // 根节点仍必须有 flex/height/overflow，否则整页不可滚、锚点失效。
  assert.match(html, /class="pp-flower-root pp-guide-root"/)
  assert.match(html, /\.pp-guide-root\{[^}]*overflow:hidden/)
  assert.match(html, /data-flower-module="hybrid"/)
  assert.match(html, /data-guide-module="fishing"/)
  assert.match(html, /data-guide-module="money"/)
  assert.match(html, /data-money-module="money"/)
  assert.match(html, /data-guide-module="starsea"/)
  assert.match(html, /data-starsea-module="starsea"/)
  assert.match(html, /鲜花杂交/)
  assert.match(html, /钓鱼大师/)
  assert.match(html, /钓点、渔场与收益，一页读完/)
  assert.match(html, /赚大钱/)
  assert.match(html, /碎钱怎么来、今天先做哪件/)
  assert.match(html, /星海旅行/)
  assert.match(html, /登岛状态、三档产出与出行清单/)
  // 首页只是卡片架：钓鱼、赚大钱与星海旅行的正文、加载态都不该在这里出现。
  assert.doesNotMatch(html, /pp-fishing-root/)
  assert.doesNotMatch(html, /正在取钓鱼笔记/)
  assert.doesNotMatch(html, /data-money-root/)
  assert.doesNotMatch(html, /data-money-section/)
  assert.doesNotMatch(html, /正在取赚大钱攻略/)
  assert.doesNotMatch(html, /data-starsea-root/)
  assert.doesNotMatch(html, /data-starsea-section/)
  assert.doesNotMatch(html, /data-starsea-busy/)
  assert.doesNotMatch(html, /正在整理星海旅行/)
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
  assert.ok(html.includes('data-guide-module="money"'))
  assert.ok(html.includes('data-money-module="money"'))
  assert.equal((html.match(/data-money-module="/g) ?? []).length, 1)
  assert.ok(html.includes('data-guide-module="starsea"'))
  assert.ok(html.includes('data-starsea-module="starsea"'))
  assert.equal((html.match(/data-starsea-module="/g) ?? []).length, 1)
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

test('面板初始不请求 /money，也不渲染赚大钱内容', () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async url => {
    calls.push(String(url))
    throw new Error('渲染期不应发起请求')
  }
  try {
    const html = renderToStaticMarkup(createElement(Panel, {}))
    assert.deepEqual(calls, [])
    assert.equal(calls.filter(url => /\/petit-planet\/api\/money$/.test(url)).length, 0)
    assert.doesNotMatch(html, /data-money-root/)
    assert.doesNotMatch(html, /data-money-busy/)
    assert.doesNotMatch(html, /正在取赚大钱攻略/)
  } finally {
    globalThis.fetch = original
  }
})

test('赚大钱首帧渲染加载态占位卡，不渲染正文', async () => {
  const guideFile = join(dir, 'guide-money-busy.mjs')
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
      money: null,
      moneyBusy: true,
      moneyError: '',
      initialStage: 'money',
    }),
  )
  assert.match(html, /data-money-busy="true"/)
  assert.match(html, /正在取赚大钱攻略/)
  assert.match(html, /data-money-back="true"/)
  assert.doesNotMatch(html, /data-money-root/)
  assert.doesNotMatch(html, /data-money-section/)
  assert.doesNotMatch(html, /data-money-retry="true"/)
})

test('赚大钱失败时渲染错误文案与「重试」，不渲染正文', async () => {
  const guideFile = join(dir, 'guide-money-error.mjs')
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
      money: null,
      moneyBusy: false,
      moneyError: '网络开小差了',
      initialStage: 'money',
      onRetryMoney: () => {
        retried += 1
      },
    }),
  )
  assert.match(html, /赚大钱攻略取不回来/)
  assert.match(html, /网络开小差了/)
  assert.match(html, /data-money-retry="true"/)
  assert.match(html, />重试</)
  assert.doesNotMatch(html, /data-money-section/)
  assert.doesNotMatch(html, /正在取赚大钱攻略/)
  assert.equal(retried, 0)
})

test('快照就绪后进入赚大钱：五个锚点与分区齐全，不再显示占位卡', async () => {
  const guideFile = join(dir, 'guide-money-ready.mjs')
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
      money: moneySnapshot,
      moneyBusy: false,
      moneyError: '',
      initialStage: 'money',
    }),
  )
  assert.match(html, /class="pp-flower-root pp-guide-root"/)
  assert.match(html, /\.pp-guide-root\{[^}]*flex-direction:column/)
  assert.match(html, /data-money-root="true"/)
  assert.match(html, /data-money-back="true"/)
  for (const id of ['order', 'daily', 'loop', 'long', 'ruler']) {
    assert.match(html, new RegExp(`data-money-anchor="${id}"`))
    assert.match(html, new RegExp(`data-money-section="${id}"`))
  }
  assert.match(html, /赚大钱/)
  assert.doesNotMatch(html, /data-money-busy/)
  assert.doesNotMatch(html, /data-money-error/)
  assert.doesNotMatch(html, /正在取赚大钱攻略/)
  // 攻略首页的卡片架不在了：进入模块后只保留模块自己的返回按钮。
  assert.doesNotMatch(html, /data-guide-module="fishing"/)
  assert.doesNotMatch(html, /data-guide-module="money"/)
})

test('starsea 请求带 If-None-Match，304 时复用缓存', async () => {
  const apiFile = join(dir, 'api-starsea.mjs')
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
  const snapshot = {
    version: 1,
    generatedAt: '',
    sourceNote: '',
    sources: [],
    guide: { sections: [], checklist: { daily: [], trip: [] } },
    states: {},
    rates: [],
    conflicts: [],
    zones: [],
  }
  const bodies = [
    new Response(JSON.stringify({ ok: true, starsea: snapshot }), { status: 200, headers: { etag: '"s1"' } }),
    new Response(null, { status: 304 }),
  ]
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init?.headers ?? {}, cache: init?.cache })
    return bodies.shift()
  }

  assert.equal(typeof api.starsea, 'function')
  const first = await api.starsea()
  const second = await api.starsea()
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.equal(second.starsea, first.starsea)
  assert.equal(second.starsea.version, 1)
  assert.match(calls[0].url, /\/petit-planet\/api\/starsea$/)
  assert.equal(calls[0].cache, 'default')
  assert.equal(calls[0].headers['if-none-match'], undefined)
  assert.equal(calls[1].headers['if-none-match'], '"s1"')
  assert.equal(calls[1].cache, 'default')
})

test('starsea force 刷新跳过缓存并带 no-store', async () => {
  const apiFile = join(dir, 'api-starsea-force.mjs')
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
    return new Response(
      JSON.stringify({
        ok: true,
        starsea: {
          version: 2,
          generatedAt: '',
          sourceNote: '',
          sources: [],
          guide: { sections: [], checklist: { daily: [], trip: [] } },
          states: {},
          rates: [],
          conflicts: [],
          zones: [],
        },
      }),
      { status: 200, headers: { etag: '"s2"' } },
    )
  }

  assert.equal(typeof api.starsea, 'function')
  const result = await api.starsea(true)
  assert.equal(result.ok, true)
  assert.equal(result.starsea.version, 2)
  assert.equal(seen[0].cache, 'no-store')
  assert.equal(seen[0].headers['if-none-match'], undefined)
})

test('starsea 接口响应格式异常时返回信封错误而不是抛错', async () => {
  const apiFile = join(dir, 'api-starsea-malformed.mjs')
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
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 })
  assert.equal(typeof api.starsea, 'function')
  const result = await api.starsea()
  assert.equal(result.ok, false)
  assert.equal(result.error.kind, 'server')
  assert.equal(result.error.message, '星海旅行数据格式异常')
})

test('面板初始不请求 /starsea，也不渲染星海旅行内容', () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async url => {
    calls.push(String(url))
    throw new Error('渲染期不应发起请求')
  }
  try {
    const html = renderToStaticMarkup(createElement(Panel, {}))
    assert.deepEqual(calls, [])
    assert.equal(calls.filter(url => /\/petit-planet\/api\/starsea$/.test(url)).length, 0)
    assert.doesNotMatch(html, /data-starsea-root/)
    assert.doesNotMatch(html, /data-starsea-busy/)
    assert.doesNotMatch(html, /正在整理星海旅行/)
  } finally {
    globalThis.fetch = original
  }
})

test('星海旅行失败时渲染错误文案与「重试」，不渲染正文', async () => {
  const guideFile = join(dir, 'guide-starsea-error.mjs')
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
      starsea: null,
      starseaBusy: false,
      starseaError: '网络开小差了',
      initialStage: 'starsea',
      onRetryStarsea: () => {
        retried += 1
      },
    }),
  )
  assert.match(html, /星海旅行数据取不回来/)
  assert.match(html, /网络开小差了/)
  assert.match(html, /data-starsea-error="true"/)
  assert.match(html, /data-starsea-retry="true"/)
  assert.match(html, />重试</)
  assert.match(html, /data-starsea-back="true"/)
  assert.doesNotMatch(html, /data-starsea-section/)
  assert.doesNotMatch(html, /正在整理星海旅行/)
  assert.equal(retried, 0)
})

test('快照就绪后进入星海旅行：锚点、六段规则、清单与查询区齐全，不再显示占位卡', async () => {
  const guideFile = join(dir, 'guide-starsea-ready.mjs')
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
      starsea: starseaSnapshot,
      starseaBusy: false,
      starseaError: '',
      initialStage: 'starsea',
    }),
  )
  assert.match(html, /class="pp-flower-root pp-guide-root"/)
  assert.match(html, /\.pp-guide-root\{[^}]*flex-direction:column/)
  assert.match(html, /data-starsea-root="true"/)
  assert.match(html, /data-starsea-back="true"/)
  for (const id of ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates', 'islands']) {
    assert.match(html, new RegExp(`data-starsea-anchor="${id}"`))
  }
  for (const id of ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates', 'checklist', 'islands']) {
    assert.match(html, new RegExp(`data-starsea-section="${id}"`))
  }
  assert.match(html, /区域通用产出/)
  assert.match(html, /data-starsea-zone="t31"/)
  assert.match(html, /data-starsea-island="t31-1"/)
  assert.match(html, /data-starsea-result="true"/)
  assert.match(html, /星海旅行/)
  assert.doesNotMatch(html, /data-starsea-busy/)
  assert.doesNotMatch(html, /data-starsea-error/)
  assert.doesNotMatch(html, /正在整理星海旅行/)
  assert.doesNotMatch(html, /data-guide-module="fishing"/)
  assert.doesNotMatch(html, /data-guide-module="money"/)
  assert.doesNotMatch(html, /data-guide-module="starsea"/)
})
