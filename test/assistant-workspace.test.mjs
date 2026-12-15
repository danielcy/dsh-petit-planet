import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { INSTRUCTIONS_START } from '../src/host/assistant-instructions.js'
import {
  createAssistantWorkspace,
  resolveAssistantWorkspacePath,
} from '../src/host/assistant-workspace.js'

const DEFAULT_TITLE = '谷地助理'
const EMOJI_TITLE = '🌳 谷地助理'
const CONTRACT_STAGES = ['directory', 'registry', 'create', 'title', 'instructions']

function assertContractStage(stage) {
  assert.ok(
    stage === null || CONTRACT_STAGES.includes(stage),
    `公开 stage 不在契约枚举内: ${String(stage)}`,
  )
}

function captureLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields })
  return {
    entries,
    log: { info: record('info'), warn: record('warn'), error: record('error') },
  }
}

function events(entries, name) {
  return entries.filter((entry) => entry.event === name)
}

function event(entries, name) {
  const matches = events(entries, name)
  assert.ok(matches.length > 0, `缺少日志事件 ${name}`)
  return matches.at(-1)
}

async function makeRoot(t) {
  const created = await mkdtemp(join(tmpdir(), 'petit-planet-workspace-'))
  t.after(() => rm(created, { recursive: true, force: true }))
  const root = await realpath(created)
  return { root, home: join(root, 'dsh-home'), homedir: join(root, 'homedir') }
}

function makeServices(options = {}) {
  const records = options.records ?? []
  const sessions = options.sessions ?? []
  const calls = { init: [], create: [], setTitle: [], attach: [], list: 0, order: [] }
  let setTitleAttempts = 0

  const services = {
    listWorkspaces: () => {
      calls.list += 1
      if (options.listError) throw options.listError
      return records
    },
    createWorkspace: async (input) => {
      calls.order.push('create')
      calls.create.push(input)
      if (options.beforeCreate) await options.beforeCreate(input)
      if (options.createError) throw options.createError
      const record = {
        id: options.createdId ?? `ws-${records.length + 1}`,
        path: input.path,
        title: options.createAdoptsTitle === false ? (options.createTitle ?? 'Untitled') : input.title,
        sessionIds: [],
      }
      records.push(record)
      if (options.createReturnsNoTitle) return { id: record.id, path: record.path }
      return record
    },
    setWorkspaceTitle: async (id, title) => {
      calls.order.push('setTitle')
      calls.setTitle.push({ id, title })
      setTitleAttempts += 1
      if (options.setTitleError && (options.failSetTitleOnce !== true || setTitleAttempts === 1)) {
        throw options.setTitleError
      }
      const record = records.find((item) => item.id === id)
      if (!record) throw new Error('workspace not found')
      record.title = title
    },
    listSessions: () => sessions,
    attachSession: async (id, sessionId) => {
      calls.order.push('attach')
      calls.attach.push([id, sessionId])
      if (options.attachError) throw options.attachError
      if (options.failAttachFor?.includes(sessionId)) throw new Error(`attach failed: ${sessionId}`)
      const record = records.find((item) => item.id === id)
      if (!record) throw new Error('workspace not found')
      record.sessionIds.unshift(sessionId)
    },
  }

  if (options.withInitializer !== false) {
    services.initializeDefaultWorkspace = async (signal) => {
      calls.order.push('init')
      calls.init.push(signal)
      if (options.initError) throw options.initError
      if (options.initReturnsUndefined) return undefined
      const record = {
        id: 'default-workspace',
        path: options.defaultPath ?? '/petit-planet-default-workspace',
        title: 'Default',
        sessionIds: [],
      }
      records.push(record)
      return { workspace: record }
    }
  }
  if (options.noCreate) delete services.createWorkspace
  return { services, calls, records, sessions }
}

function makeWorkspace({ root, home, homedir, log, services, env }) {
  return createAssistantWorkspace({
    env: env ?? { DSH_HOME: home },
    homedir: homedir ?? join(root, 'homedir'),
    log,
    services,
  })
}

async function setupReady(t, title) {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const records = [{ id: 'ws-1', path: workspacePath, title, sessionIds: [] }]
  const { services, calls } = makeServices({ records, withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services, env: { DSH_HOME: home } })
  const state = await ws.ensure()
  assert.equal(state.status, 'ready')
  assert.equal(state.title, title)
  return { ws, services, calls, records, entries, log, root, home, homedir, workspacePath }
}

test('resolveAssistantWorkspacePath 处理未设置、空白与非空 DSH_HOME', () => {
  const homedir = join('/home', 'tester')
  assert.equal(
    resolveAssistantWorkspacePath({ env: {}, homedir }),
    join(homedir, '.dsh', 'planet_assistant'),
  )
  assert.equal(
    resolveAssistantWorkspacePath({ env: { DSH_HOME: '   \n\t' }, homedir }),
    join(homedir, '.dsh', 'planet_assistant'),
  )
  assert.equal(
    resolveAssistantWorkspacePath({ env: { DSH_HOME: '  /srv/dsh-home  ' }, homedir }),
    join('/srv/dsh-home', 'planet_assistant'),
  )
  assert.equal(
    resolveAssistantWorkspacePath({ env: { DSH_HOME: '/srv/dsh-home/\n' }, homedir }),
    join('/srv/dsh-home', 'planet_assistant'),
  )
})

test('ensure 创建缺失目录、写入 AGENTS.md 并记录完整启动/成功日志', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const { services, calls, records } = makeServices({ withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(state.path, workspacePath)
  assert.equal(state.workspaceId, 'ws-1')
  assert.equal(state.title, DEFAULT_TITLE)
  assert.equal(state.stage, null)
  assert.equal(state.message, null)
  assert.equal(state.iconMode, null)

  assert.equal(calls.create.length, 1)
  assert.equal(calls.create[0].path, workspacePath)
  assert.equal(calls.create[0].title, DEFAULT_TITLE)
  assert.equal(records.length, 1)
  assert.equal(records[0].id, state.workspaceId)

  const agents = await readFile(join(workspacePath, 'AGENTS.md'), 'utf8')
  assert.ok(agents.includes(INSTRUCTIONS_START))

  assert.equal(event(entries, 'assistant.ensure.start').fields.status, 'pending')
  const dirResolve = event(entries, 'assistant.dir.resolve')
  assert.equal(dirResolve.fields.homeSource, 'DSH_HOME')
  assert.equal(dirResolve.fields.stage, 'directory')
  assert.equal(dirResolve.fields.path, workspacePath)
  assert.equal(event(entries, 'assistant.dir.ready').fields.path, workspacePath)
  assert.equal(event(entries, 'assistant.registry.ready').fields.available, true)
  assert.equal(event(entries, 'assistant.registry.ready').fields.count, 0)
  const def = event(entries, 'assistant.default-workspace')
  assert.equal(def.fields.attempted, false)
  assert.equal(def.fields.outcome, 'unavailable')
  const created = event(entries, 'assistant.workspace.created')
  assert.equal(created.fields.workspaceId, 'ws-1')
  assert.equal(created.fields.titleAdopted, true)
  const ready = event(entries, 'assistant.ensure.ready')
  assert.equal(ready.fields.workspaceId, 'ws-1')
  assert.equal(ready.fields.path, workspacePath)
  assert.equal(ready.fields.reused, false)
  assert.equal(ready.fields.titleClass, 'default')
  assert.equal(ready.fields.attached, 0)
  assert.equal(ws.getState().status, 'ready')
})

test('空注册表先初始化默认工作区再创建谷地助理，且不因初始化失败阻断', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls, records } = makeServices()
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(calls.init.length, 1)
  assert.ok(calls.init[0] instanceof AbortSignal)
  assert.ok(calls.order.indexOf('init') < calls.order.indexOf('create'))
  assert.equal(calls.create.length, 1)
  assert.equal(records.length, 2)
  assert.ok(records.some((record) => record.id === 'default-workspace'))
  assert.ok(records.some((record) => record.id === state.workspaceId))
  const def = event(entries, 'assistant.default-workspace')
  assert.equal(def.fields.attempted, true)
  assert.equal(def.fields.outcome, 'created')
})

test('默认工作区初始化失败只记录并继续创建', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls } = makeServices({ initError: new Error('init exploded') })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(calls.create.length, 1)
  assert.equal(event(entries, 'assistant.default-workspace').fields.outcome, 'failed')
  assert.equal(event(entries, 'assistant.default-workspace').fields.attempted, true)
})

test('默认工作区初始化返回 undefined 时记录 failed 而不是 created，且继续创建', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls, records } = makeServices({ initReturnsUndefined: true })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(state.workspaceId, 'ws-1')
  assert.equal(calls.init.length, 1)
  assert.equal(calls.create.length, 1)
  assert.equal(records.length, 1)
  const def = event(entries, 'assistant.default-workspace')
  assert.equal(def.fields.attempted, true)
  assert.equal(def.fields.outcome, 'failed')
  assert.notEqual(def.fields.outcome, 'created')
  assert.ok(def.fields.message && def.fields.message.length > 0)
  assert.match(def.fields.message, /initializer-returned-no-workspace/)
  assert.equal(def.level, 'warn')
})

test('无默认初始化能力时直接创建并记录 unavailable', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls } = makeServices({ withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(calls.init.length, 0)
  assert.equal(calls.create.length, 1)
  const def = event(entries, 'assistant.default-workspace')
  assert.equal(def.fields.attempted, false)
  assert.equal(def.fields.outcome, 'unavailable')
})

test('已有同路径记录直接复用：标题、排序、会话归属不变，说明仍会维护', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  await mkdir(workspacePath, { recursive: true })
  await writeFile(join(workspacePath, 'AGENTS.md'), '用户自己的说明\n', 'utf8')
  const records = [
    { id: 'existing', path: workspacePath, title: '用户的工作区', sessionIds: ['keep-me'] },
    { id: 'other', path: '/some/other/workspace', title: '其他', sessionIds: ['other-session'] },
  ]
  const sessions = [
    { id: 's1', cwd: workspacePath, createdAt: 100 },
    { id: 's2', cwd: workspacePath, createdAt: 200 },
  ]
  const { services, calls } = makeServices({ records, sessions })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(state.workspaceId, 'existing')
  assert.equal(state.title, '用户的工作区')
  assert.equal(state.path, workspacePath)
  assert.equal(state.iconMode, null)
  assert.equal(calls.create.length, 0)
  assert.equal(calls.setTitle.length, 0)
  assert.equal(calls.attach.length, 0)
  assert.equal(calls.init.length, 0)
  assert.deepEqual(records.map((record) => record.id), ['existing', 'other'])
  assert.equal(records[0].title, '用户的工作区')
  assert.deepEqual(records[0].sessionIds, ['keep-me'])

  const agents = await readFile(join(workspacePath, 'AGENTS.md'), 'utf8')
  assert.ok(agents.startsWith('用户自己的说明\n'))
  assert.ok(agents.includes(INSTRUCTIONS_START))

  const reused = event(entries, 'assistant.workspace.reused')
  assert.equal(reused.fields.workspaceId, 'existing')
  assert.equal(reused.fields.titleClass, 'custom')
  assert.equal(event(entries, 'assistant.registry.ready').fields.count, 2)
  const def = event(entries, 'assistant.default-workspace')
  assert.equal(def.fields.attempted, false)
  assert.equal(def.fields.outcome, 'skipped-not-empty')
  const ready = event(entries, 'assistant.ensure.ready')
  assert.equal(ready.fields.reused, true)
  assert.equal(ready.fields.titleClass, 'custom')
  assert.equal(ready.fields.attached, 0)
})

test('AGENTS.md 是目录导致说明写入失败：进入 failed 且重试成功，不重复创建', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const agentsDir = join(workspacePath, 'AGENTS.md')
  await mkdir(agentsDir, { recursive: true })
  const { services, calls, records } = makeServices({ withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = await ws.ensure()

  assert.equal(first.status, 'failed')
  assert.equal(first.stage, 'instructions')
  assertContractStage(first.stage)
  assert.equal(first.workspaceId, 'ws-1')
  assert.equal(first.path, workspacePath)
  assert.ok(first.message && first.message.length > 0)
  assert.equal(calls.create.length, 1)
  assert.equal(records.length, 1)
  const failed = event(entries, 'assistant.ensure.failed')
  assert.equal(failed.level, 'error')
  assert.equal(failed.fields.stage, 'instructions')
  assert.equal(failed.fields.workspaceId, 'ws-1')
  assert.equal(failed.fields.path, workspacePath)
  assert.ok(failed.fields.message.length > 0)
  assert.ok(events(entries, 'assistant.instructions.failed').length > 0)
  assert.equal(ws.getState().status, 'failed')

  await rm(agentsDir, { recursive: true, force: true })
  const second = await ws.ensure()

  assert.equal(second.status, 'ready')
  assert.equal(second.workspaceId, 'ws-1')
  assert.equal(second.stage, null)
  assert.equal(calls.create.length, 1)
  assert.equal(records.length, 1)
  const resume = event(entries, 'assistant.ensure.resume')
  assert.equal(resume.fields.workspaceId, 'ws-1')
  assert.equal(resume.fields.fromStage, 'instructions')
  assert.ok(resume.fields.steps.includes('instructions'))
  const agents = await readFile(join(workspacePath, 'AGENTS.md'), 'utf8')
  assert.ok(agents.includes(INSTRUCTIONS_START))
})

test('新建挂回后说明写入失败：重试不重复挂回、sessionIds 不重复、resume 步骤不含 sessions', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const agentsDir = join(workspacePath, 'AGENTS.md')
  await mkdir(agentsDir, { recursive: true })
  const sessions = [
    { id: 's-old', cwd: workspacePath, createdAt: 100, archived: false },
    { id: 's-new', cwd: workspacePath, createdAt: 200, archived: true },
  ]
  const { services, calls, records } = makeServices({ sessions, withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = await ws.ensure()

  assert.equal(first.status, 'failed')
  assert.equal(first.stage, 'instructions')
  assertContractStage(first.stage)
  assert.equal(first.workspaceId, 'ws-1')
  assert.equal(calls.create.length, 1)
  assert.deepEqual(calls.attach.map(([, sessionId]) => sessionId), ['s-old', 's-new'])
  assert.deepEqual(records[0].sessionIds, ['s-new', 's-old'])

  await rm(agentsDir, { recursive: true, force: true })
  entries.length = 0
  const second = await ws.ensure()

  assert.equal(second.status, 'ready')
  assert.equal(second.stage, null)
  assert.equal(second.workspaceId, 'ws-1')
  assert.equal(calls.create.length, 1)
  assert.equal(calls.attach.length, 2)
  assert.deepEqual(records[0].sessionIds, ['s-new', 's-old'])
  const resume = event(entries, 'assistant.ensure.resume')
  assert.equal(resume.fields.fromStage, 'instructions')
  assert.ok(resume.fields.steps.includes('instructions'))
  assert.ok(!resume.fields.steps.includes('sessions'))
  assert.equal(events(entries, 'assistant.sessions.scan').length, 0)
  assert.equal(events(entries, 'assistant.sessions.attached').length, 0)
})

test('ensure pending 期间公开 stage 始终属于契约枚举且不出现 sessions', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const sessions = [{ id: 's1', cwd: workspacePath, createdAt: 1 }]
  const { services } = makeServices({ sessions, withInitializer: false })
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  let entered
  const enteredPromise = new Promise((resolve) => {
    entered = resolve
  })
  const originalAttach = services.attachSession
  services.attachSession = async (id, sessionId) => {
    entered()
    await gate
    return originalAttach(id, sessionId)
  }
  const { log } = captureLog()
  let ws
  const observedStages = []
  const observingLog = {
    info: (name, fields) => {
      observedStages.push(ws.getState().stage)
      log.info(name, fields)
    },
    warn: (name, fields) => {
      observedStages.push(ws.getState().stage)
      log.warn(name, fields)
    },
    error: (name, fields) => {
      observedStages.push(ws.getState().stage)
      log.error(name, fields)
    },
  }
  ws = makeWorkspace({ root, home, homedir, log: observingLog, services })

  const ensuring = ws.ensure()
  await enteredPromise
  const pending = ws.getState()
  assert.equal(pending.status, 'pending')
  assertContractStage(pending.stage)
  assert.notEqual(pending.stage, 'sessions')
  assert.ok(observedStages.every((stage) => stage === null || CONTRACT_STAGES.includes(stage)))

  release()
  const state = await ensuring

  assert.equal(state.status, 'ready')
  assert.equal(state.stage, null)
  assert.ok(observedStages.length > 0)
  assert.ok(observedStages.every((stage) => stage === null || CONTRACT_STAGES.includes(stage)))
  assert.ok(!observedStages.includes('sessions'))
})

test('挂回链路意外异常被捕获并映射到契约阶段，重试不重新枚举挂回', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const poisoned = {}
  Object.defineProperty(poisoned, 'header', {
    get() {
      throw new Error('mount exploded')
    },
  })
  const { services, calls } = makeServices({
    sessions: [poisoned],
    withInitializer: false,
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = await ws.ensure()

  assert.equal(first.status, 'failed')
  assertContractStage(first.stage)
  assert.equal(first.stage, 'instructions')
  assert.equal(first.workspaceId, 'ws-1')
  assert.match(first.message, /mount exploded/)
  assert.equal(calls.attach.length, 0)
  assert.equal(calls.create.length, 1)

  entries.length = 0
  const second = await ws.ensure()

  assert.equal(second.status, 'ready')
  assert.equal(second.workspaceId, 'ws-1')
  assert.equal(calls.create.length, 1)
  assert.equal(calls.attach.length, 0)
  const resume = event(entries, 'assistant.ensure.resume')
  assert.ok(!resume.fields.steps.includes('sessions'))
  assert.equal(events(entries, 'assistant.sessions.scan').length, 0)
})

test('注册表服务缺失：ensure 不抛，进入 failed registry', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const { entries, log } = captureLog()
  const ws = createAssistantWorkspace({
    env: { DSH_HOME: home },
    homedir,
    log,
    services: {},
  })

  const state = await ws.ensure()

  assert.equal(state.status, 'failed')
  assert.equal(state.stage, 'registry')
  assertContractStage(state.stage)
  assert.equal(state.workspaceId, null)
  assert.equal(state.path, workspacePath)
  assert.ok(state.message && state.message.length > 0)
  assert.equal(ws.getState().status, 'failed')
  const failed = event(entries, 'assistant.ensure.failed')
  assert.equal(failed.level, 'error')
  assert.equal(failed.fields.stage, 'registry')
  assert.ok(failed.fields.message.length > 0)
  const unavailable = event(entries, 'assistant.registry.unavailable')
  assert.equal(unavailable.fields.available, false)
  assert.equal(unavailable.fields.count, 0)
})

test('创建能力缺失：ensure 不抛，进入 failed create', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services } = makeServices({ noCreate: true, withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'failed')
  assert.equal(state.stage, 'create')
  assertContractStage(state.stage)
  assert.equal(state.workspaceId, null)
  assert.equal(event(entries, 'assistant.ensure.failed').fields.stage, 'create')
})

test('创建失败：进入 failed create 并保留错误信息', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls } = makeServices({
    withInitializer: false,
    createError: new Error('create exploded'),
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'failed')
  assert.equal(state.stage, 'create')
  assertContractStage(state.stage)
  assert.equal(state.workspaceId, null)
  assert.match(state.message, /create exploded/)
  assert.equal(calls.create.length, 1)
  const failed = event(entries, 'assistant.ensure.failed')
  assert.equal(failed.fields.stage, 'create')
  assert.match(failed.fields.message, /create exploded/)
})

test('并发 ensure 合并为同一 Promise，create 只调用一次', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const { services, calls } = makeServices({
    withInitializer: false,
    beforeCreate: () => gate,
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = ws.ensure()
  const second = ws.ensure()
  assert.equal(first, second)
  assert.equal(ws.getState().status, 'pending')

  release()
  const [stateA, stateB] = await Promise.all([first, second])

  assert.equal(stateA.status, 'ready')
  assert.equal(stateB.status, 'ready')
  assert.equal(calls.create.length, 1)
  assert.equal(events(entries, 'assistant.ensure.start').length, 1)
  const coalesced = event(entries, 'assistant.ensure.coalesced')
  assert.equal(coalesced.fields.inFlight, true)
  assert.equal(ws.getState().status, 'ready')
})

test('新建后挂回会话：含归档、严格匹配 cwd、按创建时间升序 attach 得到最新在前', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const child = join(workspacePath, 'child')
  const other = join(root, 'other-project')
  await mkdir(child, { recursive: true })
  await mkdir(other, { recursive: true })
  const sessions = [
    { id: 'old', cwd: workspacePath, createdAt: 100, archived: false },
    { id: 'mid', cwd: workspacePath, createdAt: 200, archived: false },
    { id: 'new', cwd: workspacePath, createdAt: 300, archived: true },
    { id: 'child', cwd: child, createdAt: 400 },
    { id: 'other', cwd: other, createdAt: 500 },
    { id: 'missing-dir', cwd: join(root, 'does-not-exist'), createdAt: 600 },
    { id: 'old', cwd: workspacePath, createdAt: 100 },
    { cwd: workspacePath, createdAt: 700 },
  ]
  const { services, calls, records } = makeServices({ sessions, withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.deepEqual(calls.attach.map(([, sessionId]) => sessionId), ['old', 'mid', 'new'])
  assert.deepEqual(records[0].sessionIds, ['new', 'mid', 'old'])
  const scan = event(entries, 'assistant.sessions.scan')
  assert.equal(scan.fields.total, 6)
  assert.equal(scan.fields.matched, 3)
  assert.equal(scan.fields.archivedIncluded, true)
  const attached = event(entries, 'assistant.sessions.attached')
  assert.equal(attached.fields.workspaceId, 'ws-1')
  assert.equal(attached.fields.matched, 3)
  assert.equal(attached.fields.attached, 3)
  assert.equal(attached.fields.failed, 0)
  assert.equal(event(entries, 'assistant.ensure.ready').fields.attached, 3)
})

test('单个 attach 失败只记日志并继续其余会话，整体仍 ready', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const sessions = [
    { id: 'a', cwd: workspacePath, createdAt: 1, archived: false },
    { id: 'b', cwd: workspacePath, createdAt: 2, archived: true },
    { id: 'c', cwd: workspacePath, createdAt: 3, archived: false },
  ]
  const { services, calls, records } = makeServices({
    sessions,
    withInitializer: false,
    failAttachFor: ['b'],
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.deepEqual(calls.attach.map(([, sessionId]) => sessionId), ['a', 'b', 'c'])
  assert.deepEqual(records[0].sessionIds, ['c', 'a'])
  const attachFailed = event(entries, 'assistant.session.attach.failed')
  assert.equal(attachFailed.level, 'warn')
  assert.equal(attachFailed.fields.workspaceId, 'ws-1')
  assert.equal(attachFailed.fields.sessionId, 'b')
  assert.match(attachFailed.fields.message, /attach failed/)
  const attached = event(entries, 'assistant.sessions.attached')
  assert.equal(attached.fields.matched, 3)
  assert.equal(attached.fields.attached, 2)
  assert.equal(attached.fields.failed, 1)
  assert.equal(events(entries, 'assistant.ensure.failed').length, 0)
  assert.equal(ws.getState().status, 'ready')
})

test('新建成功后再次 ensure 不重新挂回、不重复创建、不重复补写标题', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const sessions = [
    { id: 's1', cwd: workspacePath, createdAt: 1 },
    { id: 's2', cwd: workspacePath, createdAt: 2 },
  ]
  const { services, calls, records } = makeServices({
    sessions,
    withInitializer: false,
    createAdoptsTitle: false,
    createTitle: 'Untitled',
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = await ws.ensure()
  assert.equal(first.status, 'ready')
  assert.equal(first.title, DEFAULT_TITLE)
  assert.equal(calls.create.length, 1)
  assert.equal(calls.setTitle.length, 1)
  assert.equal(calls.attach.length, 2)
  assert.equal(events(entries, 'assistant.title.fallback').length, 1)

  entries.length = 0
  const second = await ws.ensure()

  assert.equal(second.status, 'ready')
  assert.equal(second.workspaceId, first.workspaceId)
  assert.equal(second.title, DEFAULT_TITLE)
  assert.equal(second.iconMode, null)
  assert.equal(calls.create.length, 1)
  assert.equal(calls.setTitle.length, 1)
  assert.equal(calls.attach.length, 2)
  assert.equal(records.length, 1)
  assert.equal(events(entries, 'assistant.title.fallback').length, 0)
  const ready = event(entries, 'assistant.ensure.ready')
  assert.equal(ready.fields.reused, true)
  assert.equal(ready.fields.attached, 0)
  assert.equal(events(entries, 'assistant.sessions.attached').length, 0)
})

test('create 未采用标题时只补写一次 setTitle，并在重试时继续且不重复创建', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls, records } = makeServices({
    withInitializer: false,
    createAdoptsTitle: false,
    createTitle: 'Untitled',
    setTitleError: new Error('title write failed'),
    failSetTitleOnce: true,
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = await ws.ensure()

  assert.equal(first.status, 'failed')
  assert.equal(first.stage, 'title')
  assertContractStage(first.stage)
  assert.equal(first.workspaceId, 'ws-1')
  assert.equal(calls.create.length, 1)
  assert.equal(calls.setTitle.length, 1)
  assert.equal(records[0].title, 'Untitled')
  const failed = event(entries, 'assistant.ensure.failed')
  assert.equal(failed.fields.stage, 'title')
  assert.equal(failed.fields.workspaceId, 'ws-1')
  const fallbackFailed = event(entries, 'assistant.title.fallback')
  assert.equal(fallbackFailed.fields.outcome, 'failed')
  assert.match(fallbackFailed.fields.message, /title write failed/)
  assert.ok(fallbackFailed.fields.workspaceId)

  const second = await ws.ensure()

  assert.equal(second.status, 'ready')
  assert.equal(second.workspaceId, 'ws-1')
  assert.equal(second.title, DEFAULT_TITLE)
  assert.equal(records[0].title, DEFAULT_TITLE)
  assert.equal(calls.create.length, 1)
  assert.equal(calls.setTitle.length, 2)
  assert.equal(records.length, 1)
  const resume = event(entries, 'assistant.ensure.resume')
  assert.equal(resume.fields.fromStage, 'title')
  assert.ok(resume.fields.steps.includes('title'))
  const fallbackWritten = events(entries, 'assistant.title.fallback').filter(
    (entry) => entry.fields.outcome === 'written',
  )
  assert.equal(fallbackWritten.length, 1)
})

test('标题失败重试时若用户已改成自定义标题则不再补写', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls, records } = makeServices({
    withInitializer: false,
    createAdoptsTitle: false,
    createTitle: 'Untitled',
    setTitleError: new Error('title write failed'),
    failSetTitleOnce: true,
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const first = await ws.ensure()
  assert.equal(first.status, 'failed')
  assert.equal(first.stage, 'title')
  assert.equal(calls.setTitle.length, 1)

  records[0].title = '用户改的标题'
  const second = await ws.ensure()

  assert.equal(second.status, 'ready')
  assert.equal(second.title, '用户改的标题')
  assert.equal(records[0].title, '用户改的标题')
  assert.equal(calls.create.length, 1)
  assert.equal(calls.setTitle.length, 1)
  const skipped = events(entries, 'assistant.title.fallback').find(
    (entry) => entry.fields.outcome === 'skipped-custom',
  )
  assert.ok(skipped)
  assert.equal(event(entries, 'assistant.ensure.ready').fields.titleClass, 'custom')
})

test('create 返回无标题时通过 list 复核标题并判定是否补写', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls } = makeServices({
    withInitializer: false,
    createReturnsNoTitle: true,
  })
  const { log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(state.title, DEFAULT_TITLE)
  assert.equal(calls.setTitle.length, 0)
})

test('create 已采用标题时不调用 setTitle，记录 titleAdopted=true', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls } = makeServices({
    withInitializer: false,
    createAdoptsTitle: false,
    createTitle: DEFAULT_TITLE,
  })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(calls.setTitle.length, 0)
  assert.equal(event(entries, 'assistant.workspace.created').fields.titleAdopted, true)
  assert.equal(event(entries, 'assistant.title.fallback').fields.outcome, 'unchanged')
})

test('setIconMode：默认↔降级标题按模式切换，自定义标题保持不变', async (t) => {
  // 默认标题 + css → noop
  {
    const ctx = await setupReady(t, DEFAULT_TITLE)
    const state = await ctx.ws.setIconMode('css')
    assert.equal(state.title, DEFAULT_TITLE)
    assert.equal(state.iconMode, 'css')
    assert.equal(ctx.calls.setTitle.length, 0)
    assert.equal(ctx.records[0].title, DEFAULT_TITLE)
    const mode = event(ctx.entries, 'assistant.icon.mode')
    assert.equal(mode.fields.workspaceId, 'ws-1')
    assert.equal(mode.fields.requestedMode, 'css')
    assert.equal(mode.fields.currentTitleClass, 'default')
    assert.equal(mode.fields.action, 'noop')
    assert.equal(mode.fields.newTitleClass, 'default')
    assert.equal(typeof mode.fields.reason, 'string')
  }

  // 默认标题 + emoji → 写入降级标题
  {
    const ctx = await setupReady(t, DEFAULT_TITLE)
    const state = await ctx.ws.setIconMode('emoji')
    assert.equal(state.title, EMOJI_TITLE)
    assert.equal(state.iconMode, 'emoji')
    assert.deepEqual(ctx.calls.setTitle, [{ id: 'ws-1', title: EMOJI_TITLE }])
    assert.equal(ctx.records[0].title, EMOJI_TITLE)
    const mode = event(ctx.entries, 'assistant.icon.mode')
    assert.equal(mode.fields.currentTitleClass, 'default')
    assert.equal(mode.fields.action, 'written')
    assert.equal(mode.fields.newTitleClass, 'emoji')
  }

  // 降级标题 + css → 恢复默认标题
  {
    const ctx = await setupReady(t, EMOJI_TITLE)
    const state = await ctx.ws.setIconMode('css')
    assert.equal(state.title, DEFAULT_TITLE)
    assert.equal(state.iconMode, 'css')
    assert.deepEqual(ctx.calls.setTitle, [{ id: 'ws-1', title: DEFAULT_TITLE }])
    assert.equal(ctx.records[0].title, DEFAULT_TITLE)
    const mode = event(ctx.entries, 'assistant.icon.mode')
    assert.equal(mode.fields.currentTitleClass, 'emoji')
    assert.equal(mode.fields.action, 'written')
    assert.equal(mode.fields.newTitleClass, 'default')
  }

  // 降级标题 + emoji → noop
  {
    const ctx = await setupReady(t, EMOJI_TITLE)
    const state = await ctx.ws.setIconMode('emoji')
    assert.equal(state.title, EMOJI_TITLE)
    assert.equal(state.iconMode, 'emoji')
    assert.equal(ctx.calls.setTitle.length, 0)
    const mode = event(ctx.entries, 'assistant.icon.mode')
    assert.equal(mode.fields.currentTitleClass, 'emoji')
    assert.equal(mode.fields.action, 'noop')
    assert.equal(mode.fields.newTitleClass, 'emoji')
  }

  // 自定义标题 + css / emoji → 不写
  for (const mode of ['css', 'emoji']) {
    const ctx = await setupReady(t, '我自己的标题')
    const state = await ctx.ws.setIconMode(mode)
    assert.equal(state.title, '我自己的标题')
    assert.equal(state.iconMode, null)
    assert.equal(ctx.calls.setTitle.length, 0)
    assert.equal(ctx.records[0].title, '我自己的标题')
    const entry = event(ctx.entries, 'assistant.icon.mode')
    assert.equal(entry.fields.workspaceId, 'ws-1')
    assert.equal(entry.fields.requestedMode, mode)
    assert.equal(entry.fields.currentTitleClass, 'custom')
    assert.equal(entry.fields.action, 'skipped-custom')
    assert.equal(entry.fields.newTitleClass, 'custom')
  }
})

test('setIconMode 在没有 workspaceId / 没有注册表时不修改直接返回当前状态', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const { services, calls } = makeServices({ withInitializer: false })
  const { entries, log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const before = ws.getState()
  const after = await ws.setIconMode('emoji')

  assert.deepEqual(after, before)
  assert.equal(after.status, 'pending')
  assert.equal(after.workspaceId, null)
  assert.equal(calls.setTitle.length, 0)
  const mode = event(entries, 'assistant.icon.mode')
  assert.equal(mode.fields.workspaceId, null)
  assert.equal(mode.fields.requestedMode, 'emoji')
  assert.equal(mode.fields.action, 'skipped-no-workspace')
  assert.equal(event(entries, 'assistant.icon.mode').fields.workspaceId, null)
})

test('setIconMode 在注册表不可用时不做修改并记录 skipped-no-workspace', async (t) => {
  const ctx = await setupReady(t, DEFAULT_TITLE)
  delete ctx.services.listWorkspaces
  ctx.entries.length = 0

  const state = await ctx.ws.setIconMode('emoji')

  assert.equal(state.title, DEFAULT_TITLE)
  assert.equal(state.iconMode, null)
  assert.equal(ctx.records[0].title, DEFAULT_TITLE)
  assert.equal(ctx.calls.setTitle.length, 0)
  const mode = event(ctx.entries, 'assistant.icon.mode')
  assert.equal(mode.fields.action, 'skipped-no-workspace')
  assert.equal(mode.fields.requestedMode, 'emoji')
})

test('setIconMode 写入失败记录 assistant.icon.failed 并保留当前状态', async (t) => {
  const ctx = await setupReady(t, DEFAULT_TITLE)
  ctx.entries.length = 0
  ctx.services.setWorkspaceTitle = async () => {
    throw new Error('title write exploded')
  }

  const state = await ctx.ws.setIconMode('emoji')

  assert.equal(state.status, 'ready')
  assert.equal(state.title, DEFAULT_TITLE)
  assert.equal(state.iconMode, null)
  assert.equal(ctx.records[0].title, DEFAULT_TITLE)
  const failed = event(ctx.entries, 'assistant.icon.failed')
  assert.equal(failed.fields.workspaceId, 'ws-1')
  assert.equal(failed.fields.requestedMode, 'emoji')
  assert.match(failed.fields.message, /title write exploded/)
})

test('setIconMode 读取失败记录 assistant.icon.failed 并保留当前状态', async (t) => {
  const ctx = await setupReady(t, DEFAULT_TITLE)
  ctx.entries.length = 0
  ctx.services.listWorkspaces = () => {
    throw new Error('registry read exploded')
  }

  const state = await ctx.ws.setIconMode('css')

  assert.equal(state.status, 'ready')
  assert.equal(state.title, DEFAULT_TITLE)
  assert.equal(state.iconMode, null)
  const failed = event(ctx.entries, 'assistant.icon.failed')
  assert.equal(failed.fields.workspaceId, 'ws-1')
  assert.equal(failed.fields.requestedMode, 'css')
  assert.match(failed.fields.message, /registry read exploded/)
})

test('setIconMode 与 ensure 共用串行队列：ensure 进行中切换图标会等待 ensure 完成', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const { services, calls } = makeServices({
    withInitializer: false,
    beforeCreate: () => gate,
    createAdoptsTitle: false,
    createTitle: 'Untitled',
  })
  const { log } = captureLog()
  const ws = makeWorkspace({ root, home, homedir, log, services })

  const ensuring = ws.ensure()
  const icon = ws.setIconMode('emoji')
  assert.equal(ws.getState().status, 'pending')
  release()
  const [, iconState] = await Promise.all([ensuring, icon])

  assert.equal(iconState.status, 'ready')
  assert.equal(iconState.title, EMOJI_TITLE)
  assert.equal(iconState.iconMode, 'emoji')
  assert.equal(calls.create.length, 1)
  assert.deepEqual(calls.setTitle, [
    { id: 'ws-1', title: DEFAULT_TITLE },
    { id: 'ws-1', title: EMOJI_TITLE },
  ])
})

test('通过 ctx.get 懒解析真实形状服务：controller 初始化、registry.create、header 会话去重并挂回', async (t) => {
  const { root, home, homedir } = await makeRoot(t)
  const workspacePath = join(home, 'planet_assistant')
  const other = join(root, 'other-project')
  await mkdir(other, { recursive: true })
  const entities = []
  const initSignals = []
  const createCalls = []

  const makeEntity = (path, title) => {
    const entity = {
      id: `entity-${entities.length + 1}`,
      path,
      title,
      sessionIds: [],
      async setTitle(next) {
        entity.title = next
      },
      async attachSession(sessionId) {
        entity.sessionIds.unshift(sessionId)
      },
    }
    return entity
  }

  const registry = {
    list: () => entities,
    get: (id) => entities.find((entity) => entity.id === id),
    create: async (path, title) => {
      createCalls.push({ path, title })
      const entity = makeEntity(path, title)
      entities.push(entity)
      return entity
    },
  }
  const controller = {
    initializeDefault: async (signal) => {
      initSignals.push(signal)
      const entity = makeEntity('/petit-planet-default', 'Default')
      entities.push(entity)
      return { workspace: entity }
    },
  }
  const sessionPersistence = {
    list: () => [
      { header: { id: 'p-old', cwd: workspacePath, createdAt: 100 } },
      { header: { id: 'p-new', cwd: workspacePath, createdAt: 300 } },
      { header: { id: 'p-dup', cwd: workspacePath, createdAt: 50 } },
    ],
  }
  const sessions = {
    list: () => [
      { header: { id: 'p-dup', cwd: workspacePath, createdAt: 50 } },
      { header: { id: 'l-1', cwd: workspacePath, createdAt: 200 } },
      { header: { id: 'l-no-cwd', createdAt: 400 } },
      { header: { id: 'l-other', cwd: other, createdAt: 500 } },
    ],
  }
  const ctx = {
    get(name) {
      if (name === 'workspaceRegistry') return registry
      if (name === 'workspaceController') return controller
      if (name === 'sessionPersistence') return sessionPersistence
      if (name === 'sessions') return sessions
      return undefined
    },
  }
  const { entries, log } = captureLog()
  const ws = createAssistantWorkspace({ ctx, env: { DSH_HOME: home }, homedir, log })

  const state = await ws.ensure()

  assert.equal(state.status, 'ready')
  assert.equal(initSignals.length, 1)
  assert.ok(initSignals[0] instanceof AbortSignal)
  assert.equal(createCalls.length, 1)
  assert.equal(createCalls[0].path, workspacePath)
  assert.equal(createCalls[0].title, DEFAULT_TITLE)
  assert.equal(state.title, DEFAULT_TITLE)
  const record = entities.find((entity) => entity.id === state.workspaceId)
  assert.ok(record)
  assert.deepEqual(record.sessionIds, ['p-new', 'l-1', 'p-old', 'p-dup'])
  const scan = event(entries, 'assistant.sessions.scan')
  assert.equal(scan.fields.total, 6)
  assert.equal(scan.fields.matched, 4)
  assert.equal(event(entries, 'assistant.ensure.ready').fields.attached, 4)
  assert.equal(event(entries, 'assistant.default-workspace').fields.outcome, 'created')
})
