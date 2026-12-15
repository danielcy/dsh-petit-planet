// Client log policy checks.
//
// The module is bundled with esbuild first, because `process.env.NODE_ENV` is
// a build-time define in the real client bundle — bundling keeps these tests on
// the same path the shipped code takes. No browser is involved: the policy
// takes its scope explicitly, so a plain object stands in for `globalThis`.
//
// Run with: node --test test/client-log.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.client-log-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/log.ts')],
  outfile: join(tmpDir, 'log.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const { clientLogEnabled, emitClientLog, formatClientLogLine, writeClientLog } = await import(
  pathToFileURL(join(tmpDir, 'log.mjs')).href
)

const originalNodeEnv = process.env.NODE_ENV

function withNodeEnv(value, run) {
  if (value === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = value
  return run()
}

after(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = originalNodeEnv
})

function storageOf(value) {
  return {
    getItem(key) {
      return key === 'petit-planet:log' ? value : null
    },
  }
}

test('默认静默：没有开关、也不是开发构建', () => {
  withNodeEnv('test', () => {
    assert.equal(clientLogEnabled({}), false)
    assert.equal(clientLogEnabled(undefined), false)
    assert.equal(clientLogEnabled(null), false)
    assert.equal(clientLogEnabled('not-an-object'), false)
  })
})

test('globalThis.__PETIT_PLANET_LOG__ 是最高优先级的显式开关', () => {
  withNodeEnv('development', () => {
    assert.equal(clientLogEnabled({ __PETIT_PLANET_LOG__: false }), false)
    assert.equal(clientLogEnabled({ __PETIT_PLANET_LOG__: true }), true)
  })
  withNodeEnv('production', () => {
    assert.equal(clientLogEnabled({ __PETIT_PLANET_LOG__: true }), true)
    assert.equal(clientLogEnabled({ __PETIT_PLANET_LOG__: true, localStorage: storageOf('0') }), true)
  })
})

test('localStorage 开关压过构建模式', () => {
  withNodeEnv('development', () => {
    assert.equal(clientLogEnabled({ localStorage: storageOf('0') }), false)
    assert.equal(clientLogEnabled({ localStorage: storageOf('off') }), false)
  })
  withNodeEnv('production', () => {
    assert.equal(clientLogEnabled({ localStorage: storageOf('1') }), true)
    assert.equal(clientLogEnabled({ localStorage: storageOf('true') }), true)
    assert.equal(clientLogEnabled({ localStorage: storageOf('debug') }), true)
  })
})

test('localStorage 里的无关值不改变判断，异常也不抛', () => {
  withNodeEnv('production', () => {
    assert.equal(clientLogEnabled({ localStorage: storageOf('yes please') }), false)
    assert.equal(clientLogEnabled({ localStorage: storageOf('') }), false)
    assert.equal(clientLogEnabled({ localStorage: storageOf(null) }), false)
    assert.equal(
      clientLogEnabled({
        localStorage: {
          getItem() {
            throw new Error('storage disabled')
          },
        },
      }),
      false,
    )
    assert.equal(clientLogEnabled({ localStorage: {} }), false)
  })
})

test('开发构建默认打开', () => {
  withNodeEnv('development', () => {
    assert.equal(clientLogEnabled({}), true)
  })
  withNodeEnv('production', () => {
    assert.equal(clientLogEnabled({}), false)
  })
  withNodeEnv(undefined, () => {
    assert.equal(clientLogEnabled({}), false)
  })
})

test('emitClientLog 在静默时一条都不出，打开后按级别落到对应 console 方法', (t) => {
  const entries = []
  const original = { info: console.info, warn: console.warn, error: console.error }
  for (const level of ['info', 'warn', 'error']) {
    console[level] = (...args) => entries.push({ level, text: args.map(String).join(' ') })
  }
  t.after(() => {
    console.info = original.info
    console.warn = original.warn
    console.error = original.error
  })

  withNodeEnv('production', () => {
    emitClientLog('info', '[petit-planet] quiet')
    writeClientLog('error', 'quiet.too')
    assert.deepEqual(entries, [])
  })

  withNodeEnv('development', () => {
    emitClientLog('info', '[petit-planet] event=a')
    emitClientLog('warn', '[petit-planet] event=b')
    emitClientLog('error', '[petit-planet] event=c')
    writeClientLog('info', 'assistant.icon.effect', { action: 'mount', workspaceServiceAvailable: true })
  })

  assert.deepEqual(
    entries.map((entry) => [entry.level, entry.text]),
    [
      ['info', '[petit-planet] event=a'],
      ['warn', '[petit-planet] event=b'],
      ['error', '[petit-planet] event=c'],
      ['info', '[petit-planet] event=assistant.icon.effect action=mount workspaceServiceAvailable=true'],
    ],
  )
})

test('formatClientLogLine：单行、跳过 undefined、带空格/引号的值加引号', () => {
  assert.equal(formatClientLogLine('assistant.icon.style'), '[petit-planet] event=assistant.icon.style')
  assert.equal(
    formatClientLogLine('assistant.icon.style', { action: 'inject', workspaceId: 'ws-1', reason: undefined }),
    '[petit-planet] event=assistant.icon.style action=inject workspaceId=ws-1',
  )
  assert.equal(
    formatClientLogLine('assistant.icon.mode', { mode: 'emoji', missing: null }),
    '[petit-planet] event=assistant.icon.mode mode=emoji missing=null',
  )
  assert.equal(
    formatClientLogLine('x', { message: 'style host unavailable' }),
    '[petit-planet] event=x message="style host unavailable"',
  )
  assert.equal(
    formatClientLogLine('x', { message: 'first\nsecond' }),
    '[petit-planet] event=x message="first second"',
  )
})

test('客户端构建默认是 production，只有显式 NODE_ENV=development 才留日志', async () => {
  const buildSource = await readFile(join(repoRoot, 'build.mjs'), 'utf8')
  assert.match(buildSource, /'process\.env\.NODE_ENV': JSON\.stringify\(process\.env\.NODE_ENV \?\? 'production'\)/)
})
