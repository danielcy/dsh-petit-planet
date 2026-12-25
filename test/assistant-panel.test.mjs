// Structural checks for the t6 client wiring.
//
// Both client modules are bundled to temporary ESM files with esbuild:
//   - panel.tsx is rendered with react-dom/server (SSR, no DOM), so the notice
//     mount point can be asserted without a browser and without hydration.
//   - index.tsx is imported to assert the exported `inject` list and to drive
//     `apply()` with a fake client context. `globalThis.fetch` is stubbed to a
//     failed envelope, so neither t5's icon bridge nor the panel ever reaches
//     the network.
//
// Run with: node --test test/assistant-panel.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.assistant-panel-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/panel.tsx'), join(repoRoot, 'src/client/index.tsx')],
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime'],
  logLevel: 'silent',
})

const panelModule = await import(pathToFileURL(join(tmpDir, 'panel.mjs')).href)
const indexModule = await import(pathToFileURL(join(tmpDir, 'index.mjs')).href)

const panelSource = await readFile(join(repoRoot, 'src/client/panel.tsx'), 'utf8')
const indexSource = await readFile(join(repoRoot, 'src/client/index.tsx'), 'utf8')

// The element marker, not the bare attribute name: the same attribute also
// appears in the tab stylesheet, and the element is what the panel mounts.
const NOTICE_MARKER = '<div data-petit-planet-assistant-notice'
// JSX comments would otherwise sit between </div> and the notice in the source.
const panelSourceWithoutComments = panelSource.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

/** Index just past the matching </div> for the <div ...> that starts at `openIndex`. */
function findDivClose(html, openIndex) {
  const tags = /<\/?div\b[^>]*>/g
  tags.lastIndex = openIndex
  let depth = 0
  let match
  while ((match = tags.exec(html)) !== null) {
    depth += match[0].startsWith('</') ? -1 : 1
    if (depth === 0) return match.index + match[0].length
  }
  return -1
}

function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1
}

// The only network face the client has: a stub returning a failed envelope.
// It records calls so the tests can prove nothing escaped the fake transport.
function installFetchStub() {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    calls.push(String(url))
    return {
      ok: false,
      status: 503,
      json: async () => ({ ok: false, error: { kind: 'server', message: 'stub' } }),
    }
  }
  return {
    calls,
    restore() {
      globalThis.fetch = original
    },
  }
}

function captureInfo() {
  const lines = []
  const original = console.info
  // 客户端日志默认静默，测试里模拟开发者显式打开。
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (...args) => lines.push(args.map(String).join(' '))
  return {
    lines,
    restore() {
      console.info = original
      delete globalThis.__PETIT_PLANET_LOG__
    },
  }
}

/** Fake client context: registers every effect and never reaches the network by itself. */
function createFakeContext(getValue) {
  const effects = []
  const registrations = []
  const ctx = {
    effect(factory, label) {
      effects.push({ label, dispose: factory() })
      return () => {}
    },
    slots: {
      inject(name, callback) {
        registrations.push(`inject:${name}`)
        callback({
          register(target) {
            registrations.push(`register:${target.name}`)
            return () => {}
          },
          inject() {
            return () => {}
          },
        })
        return () => {}
      },
      register(target) {
        registrations.push(`register:${target.name}`)
        return () => {}
      },
    },
    sidebarRightTabs: {
      register(spec) {
        registrations.push(`tab:${spec.id}`)
        return () => {}
      },
    },
    sidebarRight: {
      openTab() {},
    },
  }
  if (getValue !== undefined) ctx.get = getValue
  return { ctx, effects, registrations }
}

// ---------------------------------------------------------------------------
// Panel: the notice lives between .pp-top and .pp-panes, outside all panes
// ---------------------------------------------------------------------------

test('panel renders the assistant notice exactly once, before .pp-panes', () => {
  const html = renderToStaticMarkup(React.createElement(panelModule.Panel, {}))

  assert.equal(countOccurrences(html, NOTICE_MARKER), 1)

  const noticeIndex = html.indexOf(NOTICE_MARKER)
  const panesIndex = html.indexOf('class="pp-panes"')
  assert.ok(panesIndex > -1, 'panel keeps its .pp-panes container')
  assert.ok(noticeIndex < panesIndex, 'notice mounts before .pp-panes opens')
})

test('panel notice sits after the closed .pp-top block, not inside it', () => {
  const html = renderToStaticMarkup(React.createElement(panelModule.Panel, {}))
  const noticeIndex = html.indexOf(NOTICE_MARKER)

  const topIndex = html.indexOf('class="pp-top"')
  assert.ok(topIndex > -1, 'panel keeps its .pp-top block')
  const topClose = findDivClose(html, topIndex)
  assert.ok(topClose > topIndex, 'could not find the closing tag of .pp-top')
  assert.ok(noticeIndex > topClose, 'notice comes after .pp-top is closed')
})

test('panel notice is outside every .pp-pane', () => {
  const html = renderToStaticMarkup(React.createElement(panelModule.Panel, {}))
  const noticeIndex = html.indexOf(NOTICE_MARKER)
  const firstPaneIndex = html.indexOf('class="pp-pane"')
  assert.ok(firstPaneIndex > -1, 'panel keeps .pp-pane elements')
  assert.ok(noticeIndex < firstPaneIndex, 'notice is not nested in a pane')
})

test('panel keeps five tabs and five panes', () => {
  const html = renderToStaticMarkup(React.createElement(panelModule.Panel, {}))
  const tabsStart = html.indexOf('class="pp-tabs"')
  assert.ok(tabsStart > -1, 'panel keeps its top-level .pp-tabs tablist')
  const tabsEnd = html.indexOf('</div>', tabsStart)
  assert.ok(tabsEnd > tabsStart, 'could not find the end of .pp-tabs')
  const topTabs = html.slice(tabsStart, tabsEnd)

  assert.equal(countOccurrences(topTabs, 'role="tab"'), 5)
  for (const label of ['档案', '图鉴', '攻略', '市集', '工坊']) {
    assert.ok(topTabs.includes(`>${label}</button>`), `tab ${label} stays mounted`)
  }
  assert.equal(topTabs.includes('>联机<'), false, '旧联机标签不再出现')
  assert.equal(countOccurrences(html, 'class="pp-pane"'), 5)
  assert.equal(countOccurrences(topTabs, 'aria-selected'), 5)
})

test('panel source mounts <AssistantNotice /> unconditionally, once, between the top bar and the panes', () => {
  assert.equal(countOccurrences(panelSourceWithoutComments, '<AssistantNotice />'), 1)

  const noticeAt = panelSourceWithoutComments.indexOf('<AssistantNotice />')
  const panesAt = panelSourceWithoutComments.indexOf('<div className="pp-panes">')
  assert.ok(panesAt > noticeAt, '<AssistantNotice /> is declared before .pp-panes')

  const before = panelSourceWithoutComments.slice(0, noticeAt)
  assert.ok(before.trimEnd().endsWith('</div>'), 'notice follows the closed .pp-top block')
  // A bare JSX sibling between `</div>` and `<div className="pp-panes">`: no
  // `{tab === … ?` / `{status === … &&` wrapper can produce both neighbours.
  const after = panelSourceWithoutComments.slice(noticeAt + '<AssistantNotice />'.length)
  assert.ok(after.trimStart().startsWith('<div className="pp-panes">'), 'notice is an unconditional sibling')

  // The notice may not be turned into a blocking surface.
  assert.ok(!/position:\s*fixed/.test(panelSource))
  assert.ok(!/createPortal/.test(panelSource))
})

// ---------------------------------------------------------------------------
// index.tsx: unchanged inject, fifth effect for the icon bridge
// ---------------------------------------------------------------------------

test('inject stays exactly slots/sidebarRight/sidebarRightTabs', () => {
  assert.deepEqual([...indexModule.inject], ['slots', 'sidebarRight', 'sidebarRightTabs'])
  assert.equal(indexModule.inject.includes('workspaces'), false)
})

test('apply registers the four existing effects plus the icon effect and the workshop poller without a workspaces service', async () => {
  const fetchStub = installFetchStub()
  const logCapture = captureInfo()
  try {
    const { ctx, effects, registrations } = createFakeContext(() => {
      throw new Error('workspaces service is not available')
    })

    assert.doesNotThrow(() => indexModule.apply(ctx))

    assert.deepEqual(
      effects.map((effect) => effect.label),
      [
        'petit-planet: sidebar tab type',
        'petit-planet: sidebar tab body',
        'petit-planet: sidebar tab title',
        'petit-planet: header entry',
        'petit-planet: assistant workspace icon',
        'petit-planet: workshop poller',
      ],
    )

    for (const existing of [
      'tab:dsh-petit-planet',
      'register:sidebar.right.pane.tab',
      'register:sidebar.right.pane.tab.title',
      'register:conversation.session.header.utilities',
    ]) {
      assert.ok(registrations.includes(existing), `existing registration survives: ${existing}`)
    }

    const mountLogs = logCapture.lines.filter((line) => line.includes('event=assistant.icon.effect'))
    assert.deepEqual(mountLogs, [
      '[petit-planet] event=assistant.icon.effect action=mount workspaceServiceAvailable=false',
    ])
  } finally {
    logCapture.restore()
    await new Promise((resolve) => setImmediate(resolve))
    assert.ok(fetchStub.calls.every((url) => url.startsWith('/petit-planet/api/')), 'only stubbed API calls')
    fetchStub.restore()
  }
})

test('the icon effect cleanup disposes the bridge and logs dispose', async () => {
  const fetchStub = installFetchStub()
  const logCapture = captureInfo()
  try {
    const { ctx, effects } = createFakeContext(() => {
      throw new Error('workspaces service is not available')
    })
    indexModule.apply(ctx)

    const iconEffect = effects.find((effect) => effect.label === 'petit-planet: assistant workspace icon')
    assert.ok(iconEffect !== undefined, 'icon effect registered')
    assert.equal(typeof iconEffect.dispose, 'function')

    assert.doesNotThrow(() => iconEffect.dispose())
    // A second dispose (e.g. a provider unload after cleanup) must not throw.
    assert.doesNotThrow(() => iconEffect.dispose())

    const lines = logCapture.lines.filter((line) => line.includes('event=assistant.icon.effect'))
    assert.deepEqual(lines, [
      '[petit-planet] event=assistant.icon.effect action=mount workspaceServiceAvailable=false',
      '[petit-planet] event=assistant.icon.effect action=dispose workspaceServiceAvailable=false',
    ])
  } finally {
    logCapture.restore()
    await new Promise((resolve) => setImmediate(resolve))
    fetchStub.restore()
  }
})

test('workspaceServiceAvailable reflects a present workspaces service', async () => {
  const fetchStub = installFetchStub()
  const logCapture = captureInfo()
  try {
    const { ctx, effects } = createFakeContext(() => ({ list: undefined }))
    assert.doesNotThrow(() => indexModule.apply(ctx))

    const mountLog = logCapture.lines.find((line) => line.includes('action=mount'))
    assert.equal(
      mountLog,
      '[petit-planet] event=assistant.icon.effect action=mount workspaceServiceAvailable=true',
    )

    effects[4].dispose()
    const disposeLog = logCapture.lines.find((line) => line.includes('action=dispose'))
    assert.equal(
      disposeLog,
      '[petit-planet] event=assistant.icon.effect action=dispose workspaceServiceAvailable=true',
    )
  } finally {
    logCapture.restore()
    await new Promise((resolve) => setImmediate(resolve))
    fetchStub.restore()
  }
})
