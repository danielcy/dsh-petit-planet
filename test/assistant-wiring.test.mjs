// Startup-dispatch invariants for the host entry point.
//
// The whole point of `scheduleAssistantEnsure` is that the startup preparation
// can never reach the host lifecycle: it is not awaited, it cannot throw out of
// `apply`, and a rejection is only logged. These tests pin that contract with
// a fake workspace and a fake logger; no real workspace, file system or cordis
// context is involved. Run with:
//   node --test test/assistant-wiring.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { mergeAssistantInstructions } from '../src/host/assistant-instructions.js'
import { apply, scheduleAssistantEnsure } from '../src/host/index.js'

const ENTRY = new URL('../src/host/index.js', import.meta.url)

function createLogger() {
  /** @type {{ level: string, event: string, fields: Record<string, unknown> | undefined }[]} */
  const lines = []
  const record = (level) => (event, fields) => {
    lines.push({ level, event, fields })
  }
  return {
    lines,
    errors: () => lines.filter((line) => line.level === 'error'),
    info: record('info'),
    warn: record('warn'),
    error: record('error'),
  }
}

/** Resolve after the current microtask queue drains, so `catch` handlers run. */
const flush = () => new Promise((resolve) => setImmediate(resolve))

test('does not await a slow ensure(): returns while the preparation is still pending', () => {
  const logger = createLogger()
  let settle
  const pending = new Promise((resolve) => {
    settle = resolve
  })
  let calls = 0
  const workspace = {
    ensure: () => {
      calls += 1
      return pending
    },
  }

  // A synchronous return here is the invariant: `await` in the entry point would
  // deadlock the host until `ensure()` finished.
  const scheduled = scheduleAssistantEnsure(workspace, logger)

  assert.equal(scheduled, true)
  assert.equal(calls, 1)
  assert.deepEqual(logger.lines, [], 'nothing is logged while the work is pending')

  settle({ status: 'ready' })
  return flush().then(() => {
    assert.deepEqual(logger.lines, [], 'a resolved preparation logs nothing')
  })
})

test('logs a rejection instead of letting it escape', async () => {
  const logger = createLogger()
  const workspace = {
    ensure: () => Promise.reject(new Error('registry offline')),
  }

  const scheduled = scheduleAssistantEnsure(workspace, logger)
  assert.equal(scheduled, true)

  await flush()

  const errors = logger.errors()
  assert.equal(errors.length, 1)
  assert.equal(errors[0].event, 'assistant.ensure.dispatch.failed')
  assert.equal(errors[0].fields.message, 'registry offline')
})

test('logs a synchronous throw and reports that nothing was scheduled', () => {
  const logger = createLogger()
  const workspace = {
    ensure: () => {
      throw new Error('home directory missing')
    },
  }

  const scheduled = scheduleAssistantEnsure(workspace, logger)

  assert.equal(scheduled, false, 'the caller must not claim a preparation it never started')
  const errors = logger.errors()
  assert.equal(errors.length, 1)
  assert.equal(errors[0].event, 'assistant.ensure.dispatch.failed')
  assert.equal(errors[0].fields.message, 'home directory missing')
})

test('stringifies a non-Error throw rather than logging "undefined"', () => {
  const logger = createLogger()
  const workspace = {
    ensure: () => {
      // eslint-disable-next-line no-throw-literal
      throw 'boom'
    },
  }

  assert.equal(scheduleAssistantEnsure(workspace, logger), false)

  const errors = logger.errors()
  assert.equal(errors.length, 1)
  assert.equal(errors[0].fields.message, 'boom')
})

test('accepts a non-thenable return value without crashing', () => {
  const logger = createLogger()
  const workspace = { ensure: () => undefined }

  assert.equal(scheduleAssistantEnsure(workspace, logger), true)
  assert.deepEqual(logger.lines, [])
})

test('the entry point routes startup preparation through the helper', async () => {
  // Structural guard: the fire-and-forget contract only holds while `apply`
  // delegates to this helper and never awaits the preparation itself.
  const source = await readFile(ENTRY, 'utf8')

  assert.match(source, /const ensureScheduled = scheduleAssistantEnsure\(assistantWorkspace, log\)/)
  assert.doesNotMatch(source, /await\s+[\w.$]*\bensure\s*\(/)
  assert.equal(
    (source.match(/workspace\.ensure\(\s*\)/g) ?? []).length,
    1,
    'the only ensure() call site is inside the helper',
  )
})

test('apply registers the online tool and every existing tool, and instructions mention it', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'petit-planet-assistant-wiring-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await rm(home, { recursive: true, force: true })
  })

  const tools = []
  const effects = []
  const ctx = {
    get() {
      return undefined
    },
    effect(factory, label) {
      effects.push({ label, dispose: factory() })
      return () => {}
    },
    webServer: {
      register() {
        return () => {}
      },
    },
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {}
      },
    },
  }

  apply(ctx)

  const names = tools.map((tool) => tool.name)
  const expected = [
    'planet_codex_search',
    'planet_codex_entry',
    'planet_codex_catalog',
    'planet_codex_refresh',
    'planet_fishing_guide',
    'planet_flower_guide',
    'planet_flower_rules',
    'planet_dough_guide',
    'planet_starsea_guide',
    'planet_online_codes',
    'planet_workshop_run_script',
    'planet_workshop_guide',
  ]
  assert.equal(names.length, expected.length)
  for (const name of expected) assert.ok(names.includes(name), `应注册工具 ${name}`)
  assert.ok(effects.some((effect) => effect.label === 'petit-planet: online tools'))
  assert.ok(effects.some((effect) => effect.label === 'petit-planet: starsea tools'))

  const block = mergeAssistantInstructions(null).content
  for (const name of expected) assert.ok(block.includes(name), `托管说明应包含工具名 ${name}`)
  assert.match(block, /星布终端/)
  assert.match(block, /非官方/)
  assert.match(block, /无需绑定/)
  assert.match(block, /星海旅行/)
  assert.match(block, /星屿产出/)

  // Let the fire-and-forget startup preparation settle before the temp home is removed.
  await new Promise((resolve) => setTimeout(resolve, 80))
})
