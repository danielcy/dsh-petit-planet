// Behaviour checks for the assistant sidebar icon module.
// assistant-icon.ts and assets.ts are bundled to temporary ESM files with
// esbuild. Every external edge is injected: a fake style host, a fake
// workspaces service snapshot source, a fake transport and fake timers, so no
// real DOM, network, global timer or console is involved.
//
// Run with: node --test test/assistant-icon.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.assistant-icon-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [
    join(repoRoot, 'src/client/assistant-icon.ts'),
    join(repoRoot, 'src/client/assets.ts'),
  ],
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const { installAssistantIcon } = await import(
  pathToFileURL(join(tmpDir, 'assistant-icon.mjs')).href
)
const { ICON_DATA_URL } = await import(pathToFileURL(join(tmpDir, 'assets.mjs')).href)

// ---------------------------------------------------------------------------
// Fixtures and fakes
// ---------------------------------------------------------------------------

const SECRET_TITLE = '绝密标题-不应出现在日志中'
const SECRET_PATH = '/tmp/project'

const readyState = {
  status: 'ready',
  workspaceId: 'ws-1',
  path: SECRET_PATH,
  title: SECRET_TITLE,
  stage: null,
  message: null,
  iconMode: 'css',
}

const pendingState = {
  status: 'pending',
  workspaceId: null,
  path: '',
  title: '',
  stage: null,
  message: null,
}

const failedState = {
  status: 'failed',
  workspaceId: 'ws-1',
  path: SECRET_PATH,
  title: SECRET_TITLE,
  stage: 'create',
  message: '创建工作区失败',
}

const targetItem = { workspaceId: 'ws-1', path: SECRET_PATH, title: '谷地助理' }

async function flushMicrotasks(rounds = 100) {
  for (let i = 0; i < rounds; i += 1) await Promise.resolve()
}

function sequenceState(...states) {
  let index = 0
  return () => {
    const next = states[Math.min(index, states.length - 1)]
    index += 1
    return { ok: true, state: next }
  }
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

function createStyleHost() {
  const control = { missing: false, failAppend: false, failRemove: false }
  const elements = []
  const host = {
    createElement() {
      if (control.missing) throw new Error('document 不可用')
      return {
        textContent: '',
        attributes: {},
        appended: false,
        removed: false,
        setAttribute(name, value) {
          this.attributes[name] = value
        },
      }
    },
    append(element) {
      if (control.failAppend) throw new Error('无法挂载样式')
      element.appended = true
      elements.push(element)
    },
    remove(element) {
      if (control.failRemove) throw new Error('无法移除样式')
      element.removed = true
    },
  }
  return {
    host,
    control,
    elements,
    active() {
      return elements.filter((element) => element.appended && !element.removed)
    },
  }
}

function createWorkspaceService(initialItems = []) {
  let items = initialItems
  const listeners = new Set()
  let subscribeCalls = 0
  let unsubscribeCalls = 0
  const list = {
    getSnapshot() {
      return { items: items.map((item) => ({ ...item })) }
    },
    subscribe(listener) {
      subscribeCalls += 1
      listeners.add(listener)
      return () => {
        unsubscribeCalls += 1
        listeners.delete(listener)
      }
    },
  }
  const service = { list }
  return {
    service,
    list,
    get subscribeCalls() {
      return subscribeCalls
    },
    get unsubscribeCalls() {
      return unsubscribeCalls
    },
    listeners,
    setItems(next) {
      items = next
      for (const listener of [...listeners]) listener()
    },
    emit() {
      for (const listener of [...listeners]) listener()
    },
  }
}

function createWorkspaceEnv(initialService = null) {
  let current = initialService
  const injectCallbacks = []
  const fibers = []
  const ctx = {
    get(name) {
      if (name !== 'workspaces') return undefined
      return current ?? undefined
    },
    inject(deps, callback) {
      assert.deepEqual(deps, ['workspaces'])
      injectCallbacks.push(callback)
      const fiber = {
        disposed: false,
        dispose() {
          this.disposed = true
        },
      }
      fibers.push(fiber)
      if (current) callback({ get: (name) => (name === 'workspaces' ? current : undefined) })
      return fiber
    },
  }
  return {
    ctx,
    fibers,
    injectCallbacks,
    setService(next) {
      current = next
      if (next) {
        for (const callback of injectCallbacks) {
          callback({ get: (name) => (name === 'workspaces' ? next : undefined) })
        }
      }
    },
  }
}

function createTransport({ stateImpl, modeResult } = {}) {
  const stateCalls = []
  const modeCalls = []
  let stateFn = stateImpl ?? (() => ({ ok: true, state: readyState }))
  let modeFn = modeResult ?? ((mode) => ({ ok: true, state: { ...readyState, iconMode: mode } }))
  const transport = {
    async assistantState() {
      stateCalls.push(1)
      return stateFn()
    },
    async assistantSetIconMode(mode) {
      modeCalls.push(mode)
      return modeFn(mode)
    },
  }
  return {
    transport,
    stateCalls,
    modeCalls,
    setState(fn) {
      stateFn = fn
    },
    setModeResult(fn) {
      modeFn = fn
    },
  }
}

function createLogSink() {
  const entries = []
  return {
    entries,
    log(level, line) {
      entries.push({ level, line })
    },
    text() {
      return entries.map((entry) => entry.line).join('\n')
    },
    linesFor(event) {
      return entries.filter((entry) => entry.line.includes(`event=${event}`))
    },
  }
}

function hasLog(sink, event, ...parts) {
  return sink.entries.some(
    (entry) =>
      entry.line.includes(`event=${event}`) &&
      parts.every((part) => entry.line.includes(part)),
  )
}

function assertHasLog(sink, event, ...parts) {
  assert.ok(
    hasLog(sink, event, ...parts),
    `缺少日志 event=${event} ${parts.join(' ')}；实际：\n${sink.text()}`,
  )
}

function assertRowCss(css, workspaceId) {
  const row = `[data-row-key="workspace:${workspaceId}"]`
  assert.ok(css.includes(`${row} > span:first-child > svg { display: none; }`), css)
  assert.ok(css.includes(`${row} > span:first-child {`), css)
  assert.ok(css.includes(`url("${ICON_DATA_URL}")`), css)
  assert.ok(css.includes('center / 14px 14px no-repeat'), css)
}

function createInstall(env, options = {}) {
  const cleanup = installAssistantIcon(env.ctx, options)
  return cleanup
}

// ---------------------------------------------------------------------------
// Happy path and cleanup
// ---------------------------------------------------------------------------

test('id 确认后只注入该 workspace 行的图标样式并请求 css，清理时移除样式/订阅/fiber 且不切换标题模式', async () => {
  const workspace = createWorkspaceService([
    { workspaceId: 'ws-other', path: '/tmp/other', title: '其他工作区' },
    targetItem,
  ])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    pollMs: 750,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.equal(net.stateCalls.length, 1)
  assert.deepEqual(net.modeCalls, ['css'])
  assert.equal(clock.count(), 0)
  assert.equal(workspace.subscribeCalls, 1)
  assert.equal(workspace.listeners.size, 1)

  const active = host.active()
  assert.equal(active.length, 1)
  const element = active[0]
  assert.ok('data-petit-planet-assistant-icon' in element.attributes)
  const css = element.textContent
  assertRowCss(css, 'ws-1')
  assert.ok(!css.includes('ws-other'), css)
  assert.ok(!css.includes('/tmp/other'), css)
  assert.ok(!css.includes(SECRET_PATH), css)
  assert.ok(!/hover/.test(css), css)
  assert.ok(!/pointer-events/.test(css), css)
  assert.ok(!/display\s*:\s*(flex|grid|inline|block)/.test(css), css)
  assert.equal((css.match(/\[data-row-key=/g) ?? []).length, 2, css)
  assert.equal((css.match(/\[data-row-key="workspace:ws-1"\]/g) ?? []).length, 2, css)
  assert.equal(
    css.replaceAll('[data-row-key="workspace:ws-1"]', '').includes('[data-row-key='),
    false,
    css,
  )
  assert.equal(
    css.replaceAll(`${'[data-row-key="workspace:ws-1"]'} > span:first-child`, '').includes('span:first-child'),
    false,
    css,
  )

  assertHasLog(sink, 'assistant.icon.status', 'status=ready', 'hasWorkspaceId=true', 'hasPath=true')
  assert.ok(!hasLog(sink, 'assistant.icon.status', 'transportError'))
  assertHasLog(
    sink,
    'assistant.icon.resolve',
    'serviceAvailable=true',
    'snapshotAvailable=true',
    'matched=true',
    'reason=matched',
  )
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-1', 'action=inject', 'reason=ready')
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=ready',
    'workspaceId=ws-1',
    'outcome=requested',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=ready',
    'workspaceId=ws-1',
    'outcome=ok',
  )
  assert.ok(sink.linesFor('assistant.icon.mode').every((entry) => entry.level === 'info'))

  cleanup()
  await flushMicrotasks()

  assert.equal(element.removed, true)
  assert.equal(host.active().length, 0)
  assert.equal(workspace.unsubscribeCalls, 1)
  assert.equal(workspace.listeners.size, 0)
  assert.equal(env.fibers.length, 1)
  assert.equal(env.fibers[0].disposed, true)
  assert.deepEqual(net.modeCalls, ['css'])
  assert.equal(clock.count(), 0)
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-1', 'action=remove', 'reason=disposed')
  assertHasLog(
    sink,
    'assistant.icon.dispose',
    'workspaceId=ws-1',
    'styleRemoved=true',
    'unsubscribed=true',
  )

  // 已取消订阅：清理后的快照事件不再触发任何模式切换或样式注入。
  workspace.emit()
  await flushMicrotasks()
  assert.deepEqual(net.modeCalls, ['css'])
  assert.equal(host.active().length, 0)

  // 清理幂等。
  cleanup()
  await flushMicrotasks()
  assert.equal(workspace.unsubscribeCalls, 1)
  assert.equal(host.active().length, 0)
  assert.equal(sink.linesFor('assistant.icon.dispose').length, 1)
})

// ---------------------------------------------------------------------------
// Degrade to emoji and capability recovery
// ---------------------------------------------------------------------------

test('服务缺失时请求一次 emoji 且不注入不猜 id，服务出现后恢复注入并请求 css', async () => {
  const env = createWorkspaceEnv(null)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.deepEqual(net.modeCalls, ['emoji'])
  assert.equal(host.elements.length, 0)
  assert.equal(host.active().length, 0)
  assert.equal(env.fibers.length, 1)
  assertHasLog(
    sink,
    'assistant.icon.resolve',
    'serviceAvailable=false',
    'snapshotAvailable=false',
    'matched=false',
    'reason=service-missing',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=service-missing',
    'workspaceId=ws-1',
    'outcome=requested',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=service-missing',
    'workspaceId=ws-1',
    'outcome=ok',
  )
  assert.equal(hasLog(sink, 'assistant.icon.style', 'action=inject'), false)

  // 服务出现（由 ctx.inject 的可选服务回调触发）：注入并恢复 css。
  const workspace = createWorkspaceService([targetItem])
  env.setService(workspace.service)
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  assertRowCss(host.active()[0].textContent, 'ws-1')
  assert.deepEqual(net.modeCalls, ['emoji', 'css'])
  assert.equal(workspace.subscribeCalls, 1)
  assert.equal(workspace.listeners.size, 1)
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=capability-restored',
    'workspaceId=ws-1',
    'outcome=requested',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=capability-restored',
    'workspaceId=ws-1',
    'outcome=ok',
  )
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-1', 'action=inject', 'reason=ready')

  cleanup()
  await flushMicrotasks()
  assert.equal(host.active().length, 0)
  assert.equal(workspace.unsubscribeCalls, 1)
  assert.equal(env.fibers[0].disposed, true)
})

test('快照无目标 path 时请求 emoji 不猜 id；目标出现后注入；id 变化替换样式；工作区消失再请求 emoji', async () => {
  const workspace = createWorkspaceService([{ workspaceId: 'ws-other', path: '/tmp/other' }])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.deepEqual(net.modeCalls, ['emoji'])
  assert.equal(host.active().length, 0)
  assertHasLog(
    sink,
    'assistant.icon.resolve',
    'serviceAvailable=true',
    'snapshotAvailable=true',
    'matched=false',
    'reason=workspace-missing',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=workspace-missing',
    'workspaceId=ws-1',
    'outcome=requested',
  )

  workspace.setItems([{ workspaceId: 'ws-old', path: SECRET_PATH }])
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  assert.deepEqual(net.modeCalls, ['emoji', 'css'])
  assertRowCss(host.active()[0].textContent, 'ws-old')
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=capability-restored',
    'workspaceId=ws-old',
    'outcome=requested',
  )
  const oldElement = host.active()[0]

  workspace.setItems([{ workspaceId: 'ws-new', path: SECRET_PATH }])
  await flushMicrotasks()

  assert.equal(oldElement.removed, true)
  assert.equal(host.active().length, 1)
  const newElement = host.active()[0]
  assertRowCss(newElement.textContent, 'ws-new')
  assert.ok(!newElement.textContent.includes('ws-old'), newElement.textContent)
  assert.deepEqual(net.modeCalls, ['emoji', 'css', 'css'])
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-old', 'action=remove', 'reason=id-changed')
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-new', 'action=inject', 'reason=id-changed')
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=id-changed',
    'workspaceId=ws-new',
    'outcome=requested',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=id-changed',
    'workspaceId=ws-new',
    'outcome=ok',
  )

  workspace.setItems([{ workspaceId: 'ws-other', path: '/tmp/other' }])
  await flushMicrotasks()

  assert.equal(newElement.removed, true)
  assert.equal(host.active().length, 0)
  assert.deepEqual(net.modeCalls, ['emoji', 'css', 'css', 'emoji'])
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-new', 'action=remove', 'reason=workspace-removed')
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=workspace-missing',
    'workspaceId=ws-1',
    'outcome=requested',
  )

  // 相同降级结果不重复请求 emoji。
  const before = net.modeCalls.length
  workspace.emit()
  await flushMicrotasks()
  assert.equal(net.modeCalls.length, before)
  assert.equal(host.active().length, 0)

  cleanup()
  await flushMicrotasks()
})

test('样式注入失败时降级 emoji，样式宿主恢复后重新注入并请求 css；重复快照不重复切换', async () => {
  const workspace = createWorkspaceService([targetItem])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  host.control.failAppend = true
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.deepEqual(net.modeCalls, ['emoji'])
  assert.equal(host.active().length, 0)
  assert.equal(host.elements.length, 0)
  assertHasLog(
    sink,
    'assistant.icon.style',
    'workspaceId=ws-1',
    'action=failed',
    'reason=ready',
    'message=无法挂载样式',
  )
  assert.equal(
    sink.entries.find(
      (entry) =>
        entry.line.includes('event=assistant.icon.style') && entry.line.includes('action=failed'),
    )?.level,
    'error',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=style-inject-failed',
    'workspaceId=ws-1',
    'outcome=requested',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=style-inject-failed',
    'outcome=ok',
  )

  // 注入仍失败时重复快照不重复请求 emoji。
  workspace.emit()
  await flushMicrotasks()
  assert.deepEqual(net.modeCalls, ['emoji'])
  assert.equal(host.active().length, 0)

  // 样式宿主恢复：下一次快照事件重新注入并恢复 css。
  host.control.failAppend = false
  workspace.emit()
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  assert.deepEqual(net.modeCalls, ['emoji', 'css'])
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=capability-restored',
    'workspaceId=ws-1',
    'outcome=requested',
  )
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=capability-restored',
    'outcome=ok',
  )

  const modesBefore = net.modeCalls.length
  const elementsBefore = host.elements.length
  workspace.emit()
  await flushMicrotasks()
  assert.equal(net.modeCalls.length, modesBefore)
  assert.equal(host.elements.length, elementsBefore)
  assert.equal(host.active().length, 1)

  cleanup()
  await flushMicrotasks()
  assert.equal(host.active().length, 0)
})

test('服务不可用后移除旧样式并请求 emoji，服务恢复后重新注入并请求 css', async () => {
  const first = createWorkspaceService([targetItem])
  const env = createWorkspaceEnv(first.service)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  assert.deepEqual(net.modeCalls, ['css'])
  assert.equal(first.listeners.size, 1)

  // 服务消失后，旧订阅仍触发一次重建：发现服务缺失，移除样式并请求 emoji。
  env.setService(null)
  first.emit()
  await flushMicrotasks()

  assert.equal(first.unsubscribeCalls, 1)
  assert.equal(first.listeners.size, 0)
  assert.equal(host.active().length, 0)
  assert.deepEqual(net.modeCalls, ['css', 'emoji'])
  assertHasLog(sink, 'assistant.icon.style', 'workspaceId=ws-1', 'action=remove', 'reason=capability-lost')
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=emoji',
    'reason=service-missing',
    'workspaceId=ws-1',
    'outcome=requested',
  )

  // 已取消旧订阅：旧服务后续事件不再影响状态。
  const modesBefore = net.modeCalls.length
  first.emit()
  await flushMicrotasks()
  assert.equal(net.modeCalls.length, modesBefore)

  // 服务恢复（ctx.inject 可选服务回调再次触发）。
  const second = createWorkspaceService([targetItem])
  env.setService(second.service)
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  assert.deepEqual(net.modeCalls, ['css', 'emoji', 'css'])
  assertHasLog(
    sink,
    'assistant.icon.mode',
    'mode=css',
    'reason=capability-restored',
    'outcome=requested',
  )
  assert.equal(second.listeners.size, 1)

  cleanup()
  await flushMicrotasks()
  assert.equal(second.unsubscribeCalls, 1)
  assert.equal(env.fibers[0].disposed, true)
})

// ---------------------------------------------------------------------------
// Pending, failed and missing workspaceId
// ---------------------------------------------------------------------------

test('pending 时按 pollMs 轮询，直到 ready 才注入并请求 css', async () => {
  const workspace = createWorkspaceService([targetItem])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport({
    stateImpl: sequenceState(pendingState, pendingState, readyState),
  })

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    pollMs: 25,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.equal(net.stateCalls.length, 1)
  assert.equal(clock.count(), 1)
  assert.deepEqual(clock.delays, [25])
  assert.deepEqual(net.modeCalls, [])
  assert.equal(host.active().length, 0)
  assertHasLog(sink, 'assistant.icon.status', 'status=pending', 'hasWorkspaceId=false', 'hasPath=false')
  assertHasLog(sink, 'assistant.icon.poll', 'status=pending', 'attempt=1')
  assert.equal(hasLog(sink, 'assistant.icon.mode', 'mode='), false)

  await clock.fire()
  assert.equal(net.stateCalls.length, 2)
  assert.equal(clock.count(), 1)
  assert.deepEqual(net.modeCalls, [])
  assert.equal(host.active().length, 0)
  assertHasLog(sink, 'assistant.icon.poll', 'status=pending', 'attempt=2')

  await clock.fire()
  assert.equal(net.stateCalls.length, 3)
  assert.equal(clock.count(), 0)
  assert.equal(host.active().length, 1)
  assertRowCss(host.active()[0].textContent, 'ws-1')
  assert.deepEqual(net.modeCalls, ['css'])
  assertHasLog(sink, 'assistant.icon.status', 'status=ready', 'hasWorkspaceId=true', 'hasPath=true')
  assertHasLog(sink, 'assistant.icon.mode', 'mode=css', 'reason=ready', 'outcome=requested')
  assertHasLog(sink, 'assistant.icon.mode', 'mode=css', 'reason=ready', 'outcome=ok')

  cleanup()
  await flushMicrotasks()
})

test('无 workspaceId 或 failed 状态不改标题模式不注入；ready 但 path 缺失时按 path-missing 降级 emoji', async () => {
  // ready 但没有 workspaceId：不改标题、不注入、不轮询。
  {
    const workspace = createWorkspaceService([targetItem])
    const env = createWorkspaceEnv(workspace.service)
    const host = createStyleHost()
    const clock = createFakeTimers()
    const sink = createLogSink()
    const net = createTransport({
      stateImpl: () => ({ ok: true, state: { ...readyState, workspaceId: null } }),
    })
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: clock.timers,
      log: sink.log,
    })
    await flushMicrotasks()

    assert.deepEqual(net.modeCalls, [])
    assert.equal(host.active().length, 0)
    assert.equal(host.elements.length, 0)
    assert.equal(clock.count(), 0)
    assert.equal(workspace.subscribeCalls, 0)
    assert.equal(hasLog(sink, 'assistant.icon.mode', 'mode='), false)
    assert.equal(hasLog(sink, 'assistant.icon.resolve', 'reason='), false)
    assertHasLog(sink, 'assistant.icon.status', 'status=ready', 'hasWorkspaceId=false', 'hasPath=true')
    cleanup()
  }

  // failed：即使 state 带 workspaceId/path 也不改标题、不注入。
  {
    const workspace = createWorkspaceService([targetItem])
    const env = createWorkspaceEnv(workspace.service)
    const host = createStyleHost()
    const clock = createFakeTimers()
    const sink = createLogSink()
    const net = createTransport({ stateImpl: () => ({ ok: true, state: failedState }) })
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: clock.timers,
      log: sink.log,
    })
    await flushMicrotasks()

    assert.deepEqual(net.modeCalls, [])
    assert.equal(host.active().length, 0)
    assert.equal(host.elements.length, 0)
    assert.equal(clock.count(), 0)
    assert.equal(workspace.subscribeCalls, 0)
    assert.equal(hasLog(sink, 'assistant.icon.mode', 'mode='), false)
    assert.equal(hasLog(sink, 'assistant.icon.resolve', 'reason='), false)
    assertHasLog(sink, 'assistant.icon.status', 'status=failed', 'hasWorkspaceId=true', 'hasPath=true')
    cleanup()
  }

  // ready 且有 workspaceId 但 path 为空：解析为 path-missing 并降级 emoji。
  {
    const workspace = createWorkspaceService([targetItem])
    const env = createWorkspaceEnv(workspace.service)
    const host = createStyleHost()
    const clock = createFakeTimers()
    const sink = createLogSink()
    const net = createTransport({
      stateImpl: () => ({ ok: true, state: { ...readyState, path: '' } }),
    })
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: clock.timers,
      log: sink.log,
    })
    await flushMicrotasks()

    assert.deepEqual(net.modeCalls, ['emoji'])
    assert.equal(host.active().length, 0)
    assertHasLog(
      sink,
      'assistant.icon.resolve',
      'serviceAvailable=true',
      'snapshotAvailable=true',
      'matched=false',
      'reason=path-missing',
    )
    assertHasLog(
      sink,
      'assistant.icon.mode',
      'mode=emoji',
      'reason=workspace-missing',
      'workspaceId=ws-1',
      'outcome=requested',
    )
    cleanup()
  }
})

// ---------------------------------------------------------------------------
// Shape guards, DI and failure logging
// ---------------------------------------------------------------------------

test('workspaces 服务与快照形状异常或方法抛错时不抛出，按原因降级或继续注入', async () => {
  // 服务对象没有 list。
  {
    const env = createWorkspaceEnv({})
    const host = createStyleHost()
    const sink = createLogSink()
    const net = createTransport()
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: createFakeTimers().timers,
      log: sink.log,
    })
    await flushMicrotasks()
    assert.deepEqual(net.modeCalls, ['emoji'])
    assert.equal(host.active().length, 0)
    assertHasLog(sink, 'assistant.icon.resolve', 'serviceAvailable=false', 'reason=service-missing')
    cleanup()
  }

  // getSnapshot 抛错。
  {
    const service = {
      list: {
        getSnapshot() {
          throw new Error('snapshot exploded')
        },
        subscribe() {
          return () => {}
        },
      },
    }
    const env = createWorkspaceEnv(service)
    const host = createStyleHost()
    const sink = createLogSink()
    const net = createTransport()
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: createFakeTimers().timers,
      log: sink.log,
    })
    await flushMicrotasks()
    assert.deepEqual(net.modeCalls, ['emoji'])
    assert.equal(host.active().length, 0)
    assertHasLog(
      sink,
      'assistant.icon.resolve',
      'serviceAvailable=true',
      'snapshotAvailable=false',
      'matched=false',
      'reason=workspace-missing',
    )
    cleanup()
    await flushMicrotasks()
  }

  // getSnapshot 返回的形状没有 items 数组。
  {
    const service = {
      list: {
        getSnapshot: () => ({}),
        subscribe: () => () => {},
      },
    }
    const env = createWorkspaceEnv(service)
    const host = createStyleHost()
    const sink = createLogSink()
    const net = createTransport()
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: createFakeTimers().timers,
      log: sink.log,
    })
    await flushMicrotasks()
    assert.deepEqual(net.modeCalls, ['emoji'])
    assert.equal(host.active().length, 0)
    assertHasLog(sink, 'assistant.icon.resolve', 'snapshotAvailable=false', 'reason=workspace-missing')
    cleanup()
  }

  // subscribe 抛错不影响解析和注入，仅记录警告。
  {
    const service = {
      list: {
        getSnapshot: () => ({ items: [targetItem] }),
        subscribe() {
          throw new Error('subscribe exploded')
        },
      },
    }
    const env = createWorkspaceEnv(service)
    const host = createStyleHost()
    const sink = createLogSink()
    const net = createTransport()
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: createFakeTimers().timers,
      log: sink.log,
    })
    await flushMicrotasks()
    assert.deepEqual(net.modeCalls, ['css'])
    assert.equal(host.active().length, 1)
    assertHasLog(
      sink,
      'assistant.icon.subscribe',
      'outcome=failed',
      'message="subscribe exploded"',
    )
    assert.equal(
      sink.entries.find((entry) => entry.line.includes('event=assistant.icon.subscribe'))?.level,
      'warn',
    )
    cleanup()
    await flushMicrotasks()
    assert.equal(host.active().length, 0)
  }
})

test('ctx 缺少 get/inject 时不抛错：可用注入的 service 选项工作，服务缺失时降级 emoji', async () => {
  const workspace = createWorkspaceService([targetItem])
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = installAssistantIcon(
    {},
    {
      transport: net.transport,
      service: workspace.service,
      getStyleHost: () => host.host,
      timers: clock.timers,
      log: sink.log,
    },
  )
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  assertRowCss(host.active()[0].textContent, 'ws-1')
  assert.deepEqual(net.modeCalls, ['css'])
  assert.equal(workspace.subscribeCalls, 1)
  cleanup()
  await flushMicrotasks()
  assert.equal(host.active().length, 0)
  assert.equal(workspace.unsubscribeCalls, 1)

  // 完全没有 ctx 且没有服务：只降级 emoji，不抛错。
  const net2 = createTransport()
  const sink2 = createLogSink()
  const cleanup2 = installAssistantIcon(undefined, {
    transport: net2.transport,
    getStyleHost: () => host.host,
    timers: createFakeTimers().timers,
    log: sink2.log,
  })
  await flushMicrotasks()

  assert.deepEqual(net2.modeCalls, ['emoji'])
  assertHasLog(sink2, 'assistant.icon.resolve', 'serviceAvailable=false', 'reason=service-missing')
  cleanup2()
  await flushMicrotasks()
})

test('模式切换失败记录 outcome=failed 并在下次触发时重试；assistantState 传输错误记录 transportError 且不改标题', async () => {
  // css 请求失败：保持样式注入，下一次快照事件重试。
  {
    const workspace = createWorkspaceService([targetItem])
    const env = createWorkspaceEnv(workspace.service)
    const host = createStyleHost()
    const clock = createFakeTimers()
    const sink = createLogSink()
    let failMode = true
    const net = createTransport({
      modeResult: (mode) =>
        failMode
          ? { ok: false, error: { kind: 'network', message: '无法连接到插件服务' } }
          : { ok: true, state: { ...readyState, iconMode: mode } },
    })
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: clock.timers,
      log: sink.log,
    })
    await flushMicrotasks()

    assert.equal(host.active().length, 1)
    assert.deepEqual(net.modeCalls, ['css'])
    assertHasLog(
      sink,
      'assistant.icon.mode',
      'mode=css',
      'reason=ready',
      'outcome=failed',
      'message=无法连接到插件服务',
    )
    assert.equal(
      sink.entries.find(
        (entry) =>
          entry.line.includes('event=assistant.icon.mode') &&
          entry.line.includes('outcome=failed'),
      )?.level,
      'warn',
    )

    failMode = false
    workspace.emit()
    await flushMicrotasks()

    assert.deepEqual(net.modeCalls, ['css', 'css'])
    assert.equal(
      sink.linesFor('assistant.icon.mode').filter((entry) => entry.line.includes('outcome=ok')).length,
      1,
    )
    assert.equal(host.active().length, 1)
    cleanup()
  }

  // assistantState 返回错误信封：记录 transportError，不切换标题、不注入。
  {
    const workspace = createWorkspaceService([targetItem])
    const env = createWorkspaceEnv(workspace.service)
    const host = createStyleHost()
    const sink = createLogSink()
    const net = createTransport({
      stateImpl: () => ({ ok: false, error: { kind: 'network', message: '状态获取失败' } }),
    })
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: createFakeTimers().timers,
      log: sink.log,
    })
    await flushMicrotasks()

    assert.deepEqual(net.modeCalls, [])
    assert.equal(host.elements.length, 0)
    assert.equal(hasLog(sink, 'assistant.icon.resolve'), false)
    assertHasLog(
      sink,
      'assistant.icon.status',
      'status=failed',
      'hasWorkspaceId=false',
      'hasPath=false',
      'transportError=状态获取失败',
    )
    cleanup()
  }

  // assistantState 抛出异常：不抛出，按传输错误处理。
  {
    const env = createWorkspaceEnv(createWorkspaceService([targetItem]).service)
    const host = createStyleHost()
    const sink = createLogSink()
    const net = createTransport({
      stateImpl: () => {
        throw new Error('boom')
      },
    })
    const cleanup = createInstall(env, {
      transport: net.transport,
      getStyleHost: () => host.host,
      timers: createFakeTimers().timers,
      log: sink.log,
    })
    await flushMicrotasks()

    assert.deepEqual(net.modeCalls, [])
    assert.equal(host.elements.length, 0)
    assertHasLog(sink, 'assistant.icon.status', 'status=failed', 'transportError=boom')
    cleanup()
  }
})

// ---------------------------------------------------------------------------
// Escaping, cleanup of pending polling, and default console logging
// ---------------------------------------------------------------------------

test('workspace id 做 CSS 选择器转义，不产生未转义的引号', async () => {
  const workspaceId = 'ws-"1'
  const workspace = createWorkspaceService([{ workspaceId, path: SECRET_PATH }])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  const sink = createLogSink()
  const net = createTransport()

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: createFakeTimers().timers,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.equal(host.active().length, 1)
  const css = host.active()[0].textContent
  assert.ok(css.includes('[data-row-key="workspace:ws-\\"1"]'), css)
  assert.ok(!css.includes('[data-row-key="workspace:ws-"1"]'), css)
  assert.ok(css.includes(ICON_DATA_URL), css)
  assert.ok(css.includes('> span:first-child > svg { display: none; }'), css)
  cleanup()
})

test('清理时停止 pending 轮询、释放 inject fiber 且不请求 emoji；重复清理幂等', async () => {
  const workspace = createWorkspaceService([targetItem])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const sink = createLogSink()
  const net = createTransport({ stateImpl: sequenceState(pendingState, readyState) })

  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    pollMs: 40,
    log: sink.log,
  })
  await flushMicrotasks()

  assert.equal(clock.count(), 1)
  assert.equal(env.fibers.length, 1)
  assert.deepEqual(net.modeCalls, [])

  cleanup()
  await flushMicrotasks()

  assert.equal(clock.count(), 0)
  assert.equal(env.fibers[0].disposed, true)
  assert.equal(net.stateCalls.length, 1)
  assert.deepEqual(net.modeCalls, [])
  assert.equal(host.active().length, 0)
  assert.equal(hasLog(sink, 'assistant.icon.mode', 'mode='), false)
  assertHasLog(
    sink,
    'assistant.icon.dispose',
    'workspaceId=null',
    'styleRemoved=false',
    'unsubscribed=true',
  )

  // 清理后定时器不会再触发；重复清理不产生第二条 dispose 日志。
  await clock.fire()
  assert.equal(net.stateCalls.length, 1)
  cleanup()
  await flushMicrotasks()
  assert.equal(sink.linesFor('assistant.icon.dispose').length, 1)
  assert.deepEqual(net.modeCalls, [])
})

test('默认日志走 console.* 且为单行 [petit-planet] 前缀，覆盖关键事件且不泄露标题/路径/cookie/token/uid', async (t) => {
  const entries = []
  const original = { info: console.info, warn: console.warn, error: console.error }
  // 客户端日志默认静默，这里模拟开发者显式打开。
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

  const workspace = createWorkspaceService([targetItem])
  const env = createWorkspaceEnv(workspace.service)
  const host = createStyleHost()
  const clock = createFakeTimers()
  const net = createTransport({ stateImpl: sequenceState(pendingState, readyState) })
  const cleanup = createInstall(env, {
    transport: net.transport,
    getStyleHost: () => host.host,
    timers: clock.timers,
    pollMs: 500,
  })
  await flushMicrotasks()
  await clock.fire()
  workspace.setItems([{ workspaceId: 'ws-other', path: '/tmp/other' }])
  await flushMicrotasks()
  cleanup()
  await flushMicrotasks()

  assert.ok(entries.length > 0)
  for (const entry of entries) {
    assert.ok(entry.text.startsWith('[petit-planet] '), entry.text)
    assert.ok(!entry.text.includes('\n'), entry.text)
    assert.ok(entry.text.includes('event='), entry.text)
  }
  const all = entries.map((entry) => entry.text).join('\n')
  for (const secret of [SECRET_TITLE, '绝密标题', '谷地助理', SECRET_PATH, '/tmp/other', 'cookie', 'token', 'uid']) {
    assert.ok(!all.includes(secret), `日志不应包含 ${secret}：\n${all}`)
  }
  for (const event of [
    'assistant.icon.status',
    'assistant.icon.resolve',
    'assistant.icon.style',
    'assistant.icon.mode',
    'assistant.icon.poll',
    'assistant.icon.dispose',
  ]) {
    assert.ok(all.includes(`event=${event}`), `缺少 ${event}：\n${all}`)
  }
  assert.ok(entries.some((entry) => entry.level === 'info'))
  assert.ok(entries.some((entry) => entry.level === 'warn'))

  // 样式注入失败走 console.error。
  const workspace2 = createWorkspaceService([targetItem])
  const env2 = createWorkspaceEnv(workspace2.service)
  const host2 = createStyleHost()
  host2.control.missing = true
  const cleanup2 = createInstall(env2, {
    transport: createTransport().transport,
    getStyleHost: () => host2.host,
    timers: createFakeTimers().timers,
  })
  await flushMicrotasks()
  assert.ok(entries.some((entry) => entry.level === 'error'), entries.map((entry) => entry.text).join('\n'))
  cleanup2()
  await flushMicrotasks()
})
