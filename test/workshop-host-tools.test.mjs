// 工具注册、参数校验、错误文本与日志覆盖。
// 运行：node --test test/tools.test.mjs

import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { BridgeError } from '../src/workshop/bridge.js'
import { GUIDE_SECTIONS, MESSAGES, RUN_SCRIPT_TOOL, GUIDE_TOOL } from '../src/workshop/constants.js'
import { configureLogMode, log } from '../src/workshop/log.js'
import { createWorkshopTools, registerWorkshopTools } from '../src/workshop/tools.js'

function createCollector() {
  const events = []
  const make = (level) => (event, fields) => events.push({ level, event, fields: fields ?? {} })
  return {
    events,
    log: { info: make('info'), warn: make('warn'), error: make('error') },
    named(event) {
      return events.filter((item) => item.event === event)
    },
  }
}

function createFakeBridge(overrides = {}) {
  const calls = { runScript: [], guide: [] }
  return {
    calls,
    async runScript(sessionId, code) {
      calls.runScript.push({ sessionId, code })
      if (overrides.runScript) return overrides.runScript(sessionId, code)
      return `已执行：${code.length}`
    },
    async guide(sessionId, section) {
      calls.guide.push({ sessionId, section })
      if (overrides.guide) return overrides.guide(sessionId, section)
      return `指南：${section}`
    },
  }
}

const exec = { agent: { id: 'agent-1' } }

test('注册两个工具：名称、严格参数、输出渲染与中文说明', async (t) => {
  const collector = createCollector()
  const bridge = createFakeBridge()
  const tools = createWorkshopTools({ bridge, log: collector.log })
  assert.equal(tools.length, 2)
  const [run, guide] = tools
  assert.equal(run.name, RUN_SCRIPT_TOOL)
  assert.equal(guide.name, GUIDE_TOOL)
  assert.equal(run.parameters.type, 'object')
  assert.deepEqual(run.parameters.required, ['code'])
  assert.equal(run.parameters.additionalProperties, false)
  assert.equal(run.parameters.properties.code.type, 'string')
  assert.equal(guide.parameters.additionalProperties, false)
  assert.deepEqual(guide.parameters.properties.section.enum, GUIDE_SECTIONS)
  assert.deepEqual(guide.parameters.required, ['section'])
  assert.deepEqual(run.output.schema, { type: 'string' })
  assert.deepEqual(guide.output.schema, { type: 'string' })
  assert.deepEqual(run.output.render({}, 'abc'), [{ type: 'text', text: 'abc' }])

  for (const tool of tools) {
    for (const phrase of [
      'planet_workshop_guide',
      'script/rules',
      '页面由 DSH 自动打开',
      '页面必须保持打开',
      '脚本失败会自动回滚',
      '不要调用命令/应用动作',
      '不要绑定账号',
    ]) {
      assert.ok(tool.description.includes(phrase), `${tool.name} 缺少说明：${phrase}`)
    }
  }
  void t
})

test('registerWorkshopTools 注册、记录 tools.register，并在释放时记录 tools.dispose', () => {
  const collector = createCollector()
  const bridge = createFakeBridge()
  const registered = []
  const disposed = []
  const ctx = {
    tools: {
      register(tool) {
        registered.push(tool)
        return () => disposed.push(tool.name)
      },
    },
  }
  const dispose = registerWorkshopTools(ctx, { bridge, log: collector.log })
  assert.deepEqual(registered.map((tool) => tool.name), [RUN_SCRIPT_TOOL, GUIDE_TOOL])
  const reg = collector.named('tools.register')
  assert.equal(reg.length, 1)
  assert.equal(reg[0].fields.count, 2)
  assert.equal(reg[0].fields.names, `${RUN_SCRIPT_TOOL},${GUIDE_TOOL}`)
  dispose()
  assert.deepEqual(disposed, [GUIDE_TOOL, RUN_SCRIPT_TOOL])
  const dis = collector.named('tools.dispose')
  assert.equal(dis.length, 1)
  assert.equal(dis[0].fields.names, `${RUN_SCRIPT_TOOL},${GUIDE_TOOL}`)
  dispose()
  assert.equal(collector.named('tools.dispose').length, 1)
})

test('run_script 成功：调用 bridge 并记录长度而非脚本内容', async () => {
  const collector = createCollector()
  const bridge = createFakeBridge()
  const [run] = createWorkshopTools({ bridge, log: collector.log })
  const code = 'return 1 + 2 // secret'
  const result = await run.execute({ code }, exec)
  assert.equal(result, `已执行：${code.length}`)
  assert.deepEqual(bridge.calls.runScript, [{ sessionId: 'agent-1', code }])
  const event = collector.named('tool.workshop.run_script')[0]
  assert.equal(event.fields.sessionId, 'agent-1')
  assert.equal(event.fields.codeLength, code.length)
  assert.equal(event.fields.outcome, 'ok')
  assert.equal(event.fields.errorCode, '')
  assert.equal(typeof event.fields.durationMs, 'number')
  const serialized = JSON.stringify(collector.events)
  assert.doesNotMatch(serialized, /secret/)
})

test('run_script 参数无效：返回可读中文且不调用 bridge', async () => {
  const collector = createCollector()
  const bridge = createFakeBridge()
  const [run] = createWorkshopTools({ bridge, log: collector.log })
  for (const args of [{}, { code: '' }, { code: '   ' }, { code: 42 }]) {
    const result = await run.execute(args, exec)
    assert.equal(result, MESSAGES.invalidCode)
  }
  assert.equal(bridge.calls.runScript.length, 0)
  const events = collector.named('tool.workshop.run_script')
  assert.equal(events.length, 4)
  for (const event of events) {
    assert.equal(event.fields.outcome, 'invalid')
    assert.equal(event.fields.errorCode, 'invalid_code')
  }
})

test('run_script bridge 错误与未知错误都返回文本，不抛出', async () => {
  const collector = createCollector()
  const bridge = createFakeBridge({
    runScript: async () => {
      throw new BridgeError('busy', MESSAGES.busy)
    },
  })
  const [run] = createWorkshopTools({ bridge, log: collector.log })
  assert.equal(await run.execute({ code: 'x' }, exec), MESSAGES.busy)
  let event = collector.named('tool.workshop.run_script')[0]
  assert.equal(event.fields.outcome, 'error')
  assert.equal(event.fields.errorCode, 'busy')

  const collector2 = createCollector()
  const bridge2 = createFakeBridge({
    runScript: async () => {
      throw new Error('boom')
    },
  })
  const [run2] = createWorkshopTools({ bridge: bridge2, log: collector2.log })
  assert.equal(await run2.execute({ code: 'x' }, exec), MESSAGES.internal)
  event = collector2.named('tool.workshop.run_script')[0]
  assert.equal(event.fields.outcome, 'error')
  assert.equal(event.fields.errorCode, 'internal')
})

test('run_script 缺少会话返回可读错误', async () => {
  const collector = createCollector()
  const bridge = createFakeBridge()
  const [run] = createWorkshopTools({ bridge, log: collector.log })
  const result = await run.execute({ code: 'x' }, {})
  assert.equal(result, MESSAGES.invalidSession)
  assert.equal(bridge.calls.runScript.length, 0)
})

test('guide 成功与参数校验：记录 section 与字符数', async () => {
  const collector = createCollector()
  const bridge = createFakeBridge()
  const [, guide] = createWorkshopTools({ bridge, log: collector.log })
  const result = await guide.execute({ section: 'rules' }, exec)
  assert.equal(result, '指南：rules')
  assert.deepEqual(bridge.calls.guide, [{ sessionId: 'agent-1', section: 'rules' }])
  const event = collector.named('tool.workshop.guide')[0]
  assert.equal(event.fields.sessionId, 'agent-1')
  assert.equal(event.fields.section, 'rules')
  assert.equal(event.fields.outcome, 'ok')
  assert.equal(event.fields.chars, '指南：rules'.length)

  const invalid = await guide.execute({ section: 'nope' }, exec)
  assert.equal(invalid, MESSAGES.invalidSection)
  const invalidEvent = collector.named('tool.workshop.guide').at(-1)
  assert.equal(invalidEvent.fields.outcome, 'invalid')
  assert.equal(invalidEvent.fields.section, 'nope')
  assert.equal(invalidEvent.fields.chars, 0)
})

test('guide bridge 错误返回文本；缺少会话返回可读错误', async () => {
  const collector = createCollector()
  const bridge = createFakeBridge({
    guide: async () => {
      throw new BridgeError('occupied', MESSAGES.occupied)
    },
  })
  const [, guide] = createWorkshopTools({ bridge, log: collector.log })
  assert.equal(await guide.execute({ section: 'script' }, exec), MESSAGES.occupied)
  const event = collector.named('tool.workshop.guide')[0]
  assert.equal(event.fields.outcome, 'error')
  assert.equal(event.fields.chars, 0)

  const noSession = await guide.execute({ section: 'script' }, {})
  assert.equal(noSession, MESSAGES.invalidSession)
})

test('默认静默：未开启日志时工具调用不向控制台输出', async () => {
  const saved = {
    PETIT_WORKSHOP_LOG: process.env.PETIT_WORKSHOP_LOG,
    DSH_PETIT_WORKSHOP_LOG: process.env.DSH_PETIT_WORKSHOP_LOG,
    NODE_ENV: process.env.NODE_ENV,
  }
  delete process.env.PETIT_WORKSHOP_LOG
  delete process.env.DSH_PETIT_WORKSHOP_LOG
  delete process.env.NODE_ENV
  configureLogMode(null)
  const lines = []
  const original = { log: console.log, warn: console.warn, error: console.error }
  console.log = (...args) => lines.push(args.join(' '))
  console.warn = (...args) => lines.push(args.join(' '))
  console.error = (...args) => lines.push(args.join(' '))
  try {
    const bridge = createFakeBridge()
    const [run] = createWorkshopTools({ bridge, log })
    await run.execute({ code: 'return 1' }, exec)
    assert.equal(lines.length, 0)
  } finally {
    console.log = original.log
    console.warn = original.warn
    console.error = original.error
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    configureLogMode(null)
  }
})

test('工坊宿主源码不依赖 @deepseek-ai/dsh-tools', async () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const files = ['package.json', 'build.mjs', 'index.js', 'cordis.patch.yml']
  for (const name of await readdir(join(root, 'src', 'workshop'))) {
    files.push(join('src', 'workshop', name))
  }
  for (const file of files) {
    const text = await readFile(join(root, file), 'utf8')
    assert.equal(
      text.includes('@deepseek-ai/dsh-tools'),
      false,
      `${file} 不应引用 @deepseek-ai/dsh-tools`,
    )
  }
})
