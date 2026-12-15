// Behaviour checks for the assistant workspace failure notice.
// The component is bundled to a temporary ESM file with esbuild:
//   - AssistantNoticeView is rendered with react-dom/server (SSR, no DOM).
//   - createAssistantNoticeController is driven with a fake transport and fake
//     timers, so no real network or timers are involved.
//
// Run with: node --test test/assistant-notice.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.assistant-notice-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/assistant-notice.tsx')],
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
})

const { AssistantNotice, AssistantNoticeView, createAssistantNoticeController } = await import(
  pathToFileURL(join(tmpDir, 'assistant-notice.mjs')).href
)

// ---------------------------------------------------------------------------
// Fixtures and helpers
// ---------------------------------------------------------------------------

const pendingState = {
  status: 'pending',
  workspaceId: null,
  path: '',
  title: '',
  stage: null,
  message: null,
}

const readyState = {
  status: 'ready',
  workspaceId: 'ws-ready',
  path: '/tmp/ws',
  title: '绝密标题-不应出现在日志中',
  stage: null,
  message: null,
  iconMode: 'css',
}

function failedState(stage = null, message = null) {
  return {
    status: 'failed',
    workspaceId: 'ws-failed',
    path: '/tmp/ws',
    title: '私密标题',
    stage,
    message,
  }
}

function renderView(state, { busy = false, onRetry = () => {} } = {}) {
  return renderToStaticMarkup(
    React.createElement(AssistantNoticeView, { state, busy, onRetry }),
  )
}

async function flushMicrotasks() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve()
}

function createFakeTimers() {
  let nextId = 1
  const pending = new Map()
  const delays = []
  return {
    timers: {
      setTimeout(callback, ms) {
        const id = nextId
        nextId += 1
        pending.set(id, { callback, ms })
        delays.push(ms)
        return id
      },
      clearTimeout(id) {
        pending.delete(id)
      },
    },
    delays,
    pending,
    count() {
      return pending.size
    },
    async fire() {
      const entries = [...pending.values()]
      pending.clear()
      for (const entry of entries) entry.callback()
      await flushMicrotasks()
    },
  }
}

function createTransport() {
  const calls = { state: 0, retry: 0 }
  const transport = {
    stateImpl: async () => ({ ok: true, state: readyState }),
    retryImpl: async () => ({ ok: true, state: readyState }),
    async assistantState() {
      calls.state += 1
      return transport.stateImpl()
    },
    async assistantRetry() {
      calls.retry += 1
      return transport.retryImpl()
    },
  }
  return { transport, calls }
}

function captureConsole(t) {
  const entries = []
  const original = { info: console.info, warn: console.warn, error: console.error }
  // 客户端日志默认静默，测试里模拟开发者显式打开。
  globalThis.__PETIT_PLANET_LOG__ = true
  for (const level of ['info', 'warn', 'error']) {
    console[level] = (...args) => {
      entries.push({ level, text: args.map((arg) => String(arg)).join(' ') })
    }
  }
  t.after(() => {
    console.info = original.info
    console.warn = original.warn
    console.error = original.error
    delete globalThis.__PETIT_PLANET_LOG__
  })
  return {
    entries,
    text() {
      return entries.map((entry) => entry.text).join('\n')
    },
    levelOf(event) {
      return entries.find((entry) => entry.text.includes(`event=${event}`))?.level
    },
  }
}

function createHarness(t, { stateImpl, pollMs = 1000 } = {}) {
  const log = captureConsole(t)
  const { transport, calls } = createTransport()
  if (stateImpl) transport.stateImpl = stateImpl
  const clock = createFakeTimers()
  const snapshots = []
  const controller = createAssistantNoticeController({
    transport,
    pollMs,
    timers: clock.timers,
    onChange: (snapshot) => snapshots.push(snapshot),
  })
  return { log, transport, calls, clock, snapshots, controller }
}

// ---------------------------------------------------------------------------
// AssistantNoticeView (SSR)
// ---------------------------------------------------------------------------

test('AssistantNoticeView：pending 展示准备中文案且不提供重试按钮', () => {
  const html = renderView(pendingState)
  assert.match(html, /谷地助理工作区准备中/)
  assert.doesNotMatch(html, /<button/)
})

test('AssistantNoticeView：ready 渲染为空', () => {
  assert.equal(renderView(readyState), '')
})

test('AssistantNoticeView：failed 按阶段展示中文提示并带重试按钮', () => {
  const cases = [
    ['directory', '无法创建或访问工作区目录'],
    ['registry', '当前环境没有可用的工作区服务'],
    ['create', '创建工作区失败'],
    ['title', '设置工作区标题失败'],
    ['instructions', '写入 AGENTS.md 失败'],
  ]
  for (const [stage, copy] of cases) {
    const html = renderView(failedState(stage))
    assert.ok(html.includes(copy), `${stage} 应显示「${copy}」，实际：${html}`)
    assert.match(html, /<button[^>]*>重试<\/button>/)
    assert.doesNotMatch(html, /disabled/)
  }
})

test('AssistantNoticeView：未知/空阶段使用 message，否则使用通用文案', () => {
  const custom = renderView(failedState('mystery', '端口被占用'))
  assert.ok(custom.includes('端口被占用'))
  assert.ok(!custom.includes('谷地助理工作区暂时不可用'))

  for (const state of [
    failedState(null, null),
    failedState('', '   '),
    failedState(null, ''),
    failedState('mystery', null),
  ]) {
    const html = renderView(state)
    assert.ok(html.includes('谷地助理工作区暂时不可用'), html)
  }
})

test('AssistantNoticeView：已知阶段优先使用阶段文案，不混入原始 message', () => {
  const html = renderView(failedState('create', '磁盘已满'))
  assert.ok(html.includes('创建工作区失败'))
  assert.ok(!html.includes('磁盘已满'))
})

test('AssistantNoticeView：busy 时禁用重试按钮并显示进行中文案', () => {
  const idle = renderView(failedState('directory'), { busy: false })
  assert.match(idle, />重试<\/button>/)
  assert.doesNotMatch(idle, /disabled/)

  const busy = renderView(failedState('directory'), { busy: true })
  assert.match(busy, />正在重试…<\/button>/)
  assert.match(busy, /disabled/)
})

test('AssistantNotice：始终渲染带稳定标识的外层容器，SSR 时内容为空', () => {
  const html = renderToStaticMarkup(React.createElement(AssistantNotice))
  assert.match(html, /^<div data-petit-planet-assistant-notice=""><\/div>$/)
})

test('AssistantNoticeView：渲染不产生任何日志', (t) => {
  const log = captureConsole(t)
  renderView(failedState('directory'))
  renderView(pendingState)
  renderView(readyState)
  assert.equal(log.entries.length, 0)
})

// ---------------------------------------------------------------------------
// createAssistantNoticeController (fake transport + fake timers)
// ---------------------------------------------------------------------------

test('控制器挂载获取 ready：不轮询，展示状态已就绪，日志只含枚举与标识', async (t) => {
  const h = createHarness(t, { stateImpl: async () => ({ ok: true, state: readyState }) })
  await h.controller.start()

  assert.equal(h.calls.state, 1)
  assert.equal(h.calls.retry, 0)
  assert.equal(h.clock.count(), 0)
  assert.equal(h.snapshots.at(-1).state.status, 'ready')
  assert.equal(h.snapshots.at(-1).busy, false)

  const log = h.log.text()
  assert.ok(
    log.includes(
      '[petit-planet] event=assistant.notice.load status=ready stage=null workspaceId=ws-ready hasMessage=false',
    ),
    log,
  )
  assert.equal(h.log.levelOf('assistant.notice.load'), 'info')
  assert.ok(!log.includes('绝密标题'))
  assert.ok(!log.includes('assistant.notice.poll'))
})

test('控制器挂载获取 pending：按 pollMs 轮询且仅有一个定时器，就绪后停止', async (t) => {
  const h = createHarness(t, {
    pollMs: 750,
    stateImpl: async () => ({ ok: true, state: pendingState }),
  })
  await h.controller.start()

  assert.equal(h.clock.count(), 1)
  assert.deepEqual(h.clock.delays, [750])
  assert.ok(
    h.log
      .text()
      .includes(
        '[petit-planet] event=assistant.notice.load status=pending stage=null workspaceId=null hasMessage=false',
      ),
  )
  assert.ok(
    h.log.text().includes('[petit-planet] event=assistant.notice.poll status=pending intervalMs=750'),
  )
  assert.equal(h.log.levelOf('assistant.notice.poll'), 'info')

  await h.clock.fire()
  assert.equal(h.calls.state, 2)
  assert.equal(h.clock.count(), 1)
  assert.equal(h.clock.delays.length, 2)
  assert.ok(h.log.text().includes('event=assistant.notice.poll status=pending intervalMs=750'))
  assert.equal(h.snapshots.at(-1).state.status, 'pending')

  h.transport.stateImpl = async () => ({ ok: true, state: readyState })
  await h.clock.fire()
  assert.equal(h.calls.state, 3)
  assert.equal(h.clock.count(), 0)
  assert.ok(h.log.text().includes('event=assistant.notice.poll scheduled=false reason=ready'))
  assert.equal(h.snapshots.at(-1).state.status, 'ready')
  assert.equal(h.snapshots.at(-1).busy, false)
})

test('pending 轮询到 failed 时停止并展示失败阶段', async (t) => {
  const h = createHarness(t, {
    pollMs: 500,
    stateImpl: async () => ({ ok: true, state: pendingState }),
  })
  await h.controller.start()
  assert.equal(h.clock.count(), 1)

  h.transport.stateImpl = async () => ({ ok: true, state: failedState('title') })
  await h.clock.fire()

  assert.equal(h.clock.count(), 0)
  assert.ok(h.log.text().includes('event=assistant.notice.poll scheduled=false reason=failed'))
  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.equal(h.snapshots.at(-1).state.stage, 'title')
})

test('失败后重试：重试中 busy、返回 pending 时继续轮询', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => ({ ok: true, state: failedState('directory') }),
  })
  await h.controller.start()
  assert.equal(h.clock.count(), 0)
  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.ok(
    h.log
      .text()
      .includes(
        'event=assistant.notice.load status=failed stage=directory workspaceId=ws-failed hasMessage=false',
      ),
  )

  let resolveRetry
  h.transport.retryImpl = () =>
    new Promise((resolve) => {
      resolveRetry = resolve
    })
  const retrying = h.controller.retry()
  await flushMicrotasks()

  assert.equal(h.calls.retry, 1)
  assert.equal(h.snapshots.at(-1).busy, true)
  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.ok(
    h.log
      .text()
      .includes(
        'event=assistant.notice.retry phase=start status=failed stage=directory workspaceId=ws-failed',
      ),
  )

  resolveRetry({ ok: true, state: pendingState })
  await retrying

  assert.equal(h.snapshots.at(-1).busy, false)
  assert.equal(h.snapshots.at(-1).state.status, 'pending')
  assert.equal(h.clock.count(), 1)
  const resultLog = h.log.entries.find((entry) => entry.text.includes('phase=result'))
  assert.equal(resultLog?.level, 'info')
  assert.ok(
    resultLog?.text.includes(
      'event=assistant.notice.retry phase=result status=pending stage=null workspaceId=null outcome=ok',
    ),
  )
})

test('重试后仍失败：更新阶段且不再轮询', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => ({ ok: true, state: failedState('directory') }),
  })
  await h.controller.start()
  h.transport.retryImpl = async () => ({ ok: true, state: failedState('registry') })

  await h.controller.retry()

  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.equal(h.snapshots.at(-1).state.stage, 'registry')
  assert.equal(h.snapshots.at(-1).busy, false)
  assert.equal(h.clock.count(), 0)
  assert.ok(
    h.log
      .text()
      .includes(
        'event=assistant.notice.retry phase=result status=failed stage=registry workspaceId=ws-failed outcome=ok',
      ),
  )
})

test('状态请求抛出异常：降级为可重试内联提示，重试改为重新查询状态', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => {
      throw new Error('连接被拒绝')
    },
  })
  await h.controller.start()

  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.equal(h.snapshots.at(-1).state.stage, null)
  assert.equal(h.snapshots.at(-1).state.message, '连接被拒绝')
  assert.equal(h.snapshots.at(-1).busy, false)
  assert.equal(h.clock.count(), 0)
  const warn = h.log.entries.find((entry) =>
    entry.text.includes('event=assistant.notice.load outcome=error'),
  )
  assert.equal(warn?.level, 'warn')
  assert.ok(warn?.text.includes('kind=network message=连接被拒绝'))

  h.transport.stateImpl = async () => ({ ok: true, state: readyState })
  await h.controller.retry()

  assert.equal(h.calls.state, 2)
  assert.equal(h.calls.retry, 0)
  assert.equal(h.snapshots.at(-1).state.status, 'ready')
  assert.equal(h.snapshots.at(-1).busy, false)
  assert.equal(h.clock.count(), 0)
})

test('状态接口返回 ok:false：记录 server 错误并展示可重试提示', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => ({
      ok: false,
      error: { kind: 'server', message: '请求失败（500）', status: 500 },
    }),
  })
  await h.controller.start()

  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.equal(h.snapshots.at(-1).state.stage, null)
  assert.equal(h.snapshots.at(-1).state.message, '请求失败（500）')
  assert.equal(h.clock.count(), 0)
  const warn = h.log.entries.find((entry) =>
    entry.text.includes('event=assistant.notice.load outcome=error'),
  )
  assert.equal(warn?.level, 'warn')
  assert.ok(warn?.text.includes('kind=server message=请求失败（500）'))
})

test('重试接口失败：不抛出异常，保持内联失败提示并记录 warn', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => ({ ok: true, state: failedState('create') }),
  })
  await h.controller.start()
  h.transport.retryImpl = async () => {
    throw new Error('网络中断')
  }

  await h.controller.retry()

  assert.equal(h.snapshots.at(-1).state.status, 'failed')
  assert.equal(h.snapshots.at(-1).state.stage, null)
  assert.equal(h.snapshots.at(-1).state.message, '网络中断')
  assert.equal(h.snapshots.at(-1).busy, false)
  assert.equal(h.clock.count(), 0)
  const warn = h.log.entries.find((entry) =>
    entry.text.includes('event=assistant.notice.retry phase=result'),
  )
  assert.equal(warn?.level, 'warn')
  assert.ok(warn?.text.includes('status=failed'))
  assert.ok(warn?.text.includes('outcome=error'))
  assert.ok(warn?.text.includes('kind=network'))
  assert.ok(warn?.text.includes('message=网络中断'))
})

test('重试进行中再次点击不会重复请求', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => ({ ok: true, state: failedState('directory') }),
  })
  await h.controller.start()

  let resolveRetry
  h.transport.retryImpl = () =>
    new Promise((resolve) => {
      resolveRetry = resolve
    })
  const first = h.controller.retry()
  const second = h.controller.retry()
  await flushMicrotasks()

  assert.equal(h.calls.retry, 1)
  resolveRetry({ ok: true, state: readyState })
  await Promise.all([first, second])

  assert.equal(h.calls.retry, 1)
  assert.equal(h.snapshots.at(-1).busy, false)
  assert.equal(h.snapshots.at(-1).state.status, 'ready')
})

test('卸载时清理定时器、记录清理日志，之后 start/retry 不再请求', async (t) => {
  const h = createHarness(t, {
    stateImpl: async () => ({ ok: true, state: pendingState }),
  })
  await h.controller.start()
  assert.equal(h.clock.count(), 1)
  const before = { state: h.calls.state, retry: h.calls.retry, snapshots: h.snapshots.length }

  h.controller.dispose()

  assert.equal(h.clock.count(), 0)
  const log = h.log.text()
  assert.ok(log.includes('event=assistant.notice.poll scheduled=false reason=disposed'))
  assert.ok(log.includes('event=assistant.notice.dispose cleared=true'))
  assert.equal(h.log.entries.find((entry) => entry.text.includes('assistant.notice.dispose'))?.level, 'info')

  await h.controller.start()
  await h.controller.retry()
  await flushMicrotasks()

  assert.equal(h.calls.state, before.state)
  assert.equal(h.calls.retry, before.retry)
  assert.equal(h.snapshots.length, before.snapshots)
  assert.equal(h.clock.count(), 0)
})

test('全部日志为单行 [petit-planet] 结构化文本且覆盖加载/轮询/重试/清理', async (t) => {
  const h = createHarness(t, {
    pollMs: 100,
    stateImpl: async () => ({ ok: true, state: pendingState }),
  })
  await h.controller.start()
  h.transport.stateImpl = async () => ({ ok: true, state: failedState('directory') })
  await h.clock.fire()
  h.transport.retryImpl = async () => ({ ok: true, state: readyState })
  await h.controller.retry()
  h.controller.dispose()

  for (const entry of h.log.entries) {
    assert.ok(entry.text.startsWith('[petit-planet] '), entry.text)
    assert.ok(!entry.text.includes('\n'), entry.text)
    assert.ok(!entry.text.includes('私密标题'), entry.text)
    assert.ok(!entry.text.includes('绝密标题'), entry.text)
  }
  const events = h.log.entries.map((entry) => entry.text)
  for (const event of [
    'event=assistant.notice.load',
    'event=assistant.notice.poll',
    'event=assistant.notice.retry',
    'event=assistant.notice.dispose',
  ]) {
    assert.ok(events.some((text) => text.includes(event)), `缺少日志 ${event}`)
  }
})
