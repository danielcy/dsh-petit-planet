// 工坊宿主模块：路由与工具注册、存储目录解析、释放顺序。
// 运行：node --test test/workshop-host-index.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  apply,
  inject,
  name,
  registerSessionDisposed,
  resolveStoreDir,
} from '../src/workshop/index.js'
import { GUIDE_TOOL, RUN_SCRIPT_TOOL } from '../src/workshop/constants.js'

test('apply 注册 /petit-workshop 前缀路由与两个工具，释放时调用 disposer', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'petit-workshop-index-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await rm(dir, { recursive: true, force: true })
  })

  assert.equal(name, 'dsh-petit-planet')
  assert.deepEqual(inject, ['webServer', 'tools'])
  assert.equal(resolveStoreDir(), join(dir, 'petit_workshop'))

  const routes = []
  const tools = []
  const effects = []
  const listeners = new Map()
  let routeDisposed = 0
  let toolDisposed = 0
  let listenerDisposed = 0
  const ctx = {
    webServer: {
      register(options) {
        routes.push(options)
        return () => {
          routeDisposed += 1
        }
      },
    },
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {
          toolDisposed += 1
        }
      },
    },
    effect(factory, label) {
      effects.push({ label, disposer: factory() })
    },
    on(event, listener) {
      listeners.set(event, listener)
      return () => {
        listenerDisposed += 1
        listeners.delete(event)
      }
    },
  }

  apply(ctx)
  assert.equal(routes.length, 1)
  assert.equal(routes[0].kind, 'prefix')
  assert.equal(routes[0].path, '/petit-workshop')
  assert.equal(typeof routes[0].handler, 'function')
  assert.equal(typeof listeners.get('session/disposed'), 'function')
  assert.deepEqual(
    tools.map((tool) => tool.name),
    [RUN_SCRIPT_TOOL, GUIDE_TOOL],
  )
  assert.equal(tools[0].execute.length, 2)
  assert.equal(tools[1].execute.length, 2)

  // 按逆序释放，全部 disposer 被调用且幂等。
  for (const effect of effects.reverse()) {
    assert.equal(typeof effect.disposer, 'function')
    effect.disposer()
  }
  assert.equal(routeDisposed, 1)
  assert.equal(toolDisposed, 2)
  assert.equal(listenerDisposed, 1)
  assert.equal(listeners.size, 0)
})

test('DSH_HOME 为空或空白时回退到 ~/.dsh/petit_workshop', () => {
  assert.match(resolveStoreDir({}), /[/\\]\.dsh[/\\]petit_workshop$/)
  assert.match(resolveStoreDir({ DSH_HOME: '   ' }), /[/\\]\.dsh[/\\]petit_workshop$/)
  assert.equal(resolveStoreDir({ DSH_HOME: '/tmp/custom-dsh' }), join('/tmp/custom-dsh', 'petit_workshop'))
})

test('session/disposed 事件通过桥接结束会话，并随插件释放注销', () => {
  const ended = []
  const listeners = new Map()
  let disposed = 0
  const ctx = {
    on(event, listener) {
      listeners.set(event, listener)
      return () => {
        disposed += 1
        listeners.delete(event)
      }
    },
  }
  const dispose = registerSessionDisposed(ctx, {
    endSession(sessionId) {
      ended.push(sessionId)
    },
  })
  const listener = listeners.get('session/disposed')
  listener({ id: 'session-1' })
  listener({})
  assert.deepEqual(ended, ['session-1'])
  dispose()
  assert.equal(disposed, 1)
})
