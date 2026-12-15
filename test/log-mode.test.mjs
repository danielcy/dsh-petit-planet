// Log policy checks for the host half.
//
// The policy is a pure function of the environment, so most of these tests call
// it directly instead of capturing stdio. The gate itself is checked against a
// captured console, because "silent in production" is only true if the sink
// really prints nothing.
//
// Run with: node --test test/log-mode.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'

import {
  configureLogMode,
  isLogEnabled,
  log,
  logMode,
  maskUid,
  resolveLogMode,
} from '../src/host/log.js'

test('默认静默：没有任何环境信号时不打日志', () => {
  assert.equal(resolveLogMode({}), 'silent')
  assert.equal(resolveLogMode({ env: {} }), 'silent')
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'test' } }), 'silent')
})

test('NODE_ENV 决定开发与生产', () => {
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'development' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'production' } }), 'silent')
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'DEVELOPMENT' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { NODE_ENV: '  production  ' } }), 'silent')
})

test('显式开关压过 NODE_ENV', () => {
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: '1' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: 'on' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: 'debug' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: '0' } }), 'silent')
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: 'off' } }), 'silent')
  // 显式关闭连开发模式也一起关掉。
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'development', PETIT_PLANET_LOG: '0' } }), 'silent')
  // 显式开启压过生产标记。
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'production', PETIT_PLANET_LOG: '1' } }), 'verbose')
})

test('DSH_PETIT_PLANET_LOG 是别名，且显式值优先于别名', () => {
  assert.equal(resolveLogMode({ env: { DSH_PETIT_PLANET_LOG: '1' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { DSH_PETIT_PLANET_LOG: 'off' } }), 'silent')
  assert.equal(
    resolveLogMode({ env: { PETIT_PLANET_LOG: '0', DSH_PETIT_PLANET_LOG: '1' } }),
    'silent',
  )
})

test('无法识别的开关值忽略，退回 NODE_ENV 判断', () => {
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: 'maybe' } }), 'silent')
  assert.equal(
    resolveLogMode({ env: { PETIT_PLANET_LOG: 'maybe', NODE_ENV: 'development' } }),
    'verbose',
  )
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: '' } }), 'silent')
  assert.equal(resolveLogMode({ env: { PETIT_PLANET_LOG: undefined } }), 'silent')
})

test('静默模式下 console 一条都不出，verbose 模式下一行一条', (t) => {
  const entries = []
  const original = { log: console.log, warn: console.warn, error: console.error }
  for (const level of ['log', 'warn', 'error']) {
    console[level] = (...args) => entries.push({ level, text: args.map(String).join(' ') })
  }
  t.after(() => {
    console.log = original.log
    console.warn = original.warn
    console.error = original.error
    configureLogMode(null)
  })

  configureLogMode('silent')
  assert.equal(isLogEnabled(), false)
  log.info('should.not.appear', { a: 1 })
  log.warn('should.not.appear')
  log.error('should.not.appear')
  assert.deepEqual(entries, [])

  configureLogMode('verbose')
  assert.equal(isLogEnabled(), true)
  log.info('plugin.ready', { route: '/x', nested: { a: 1 } })
  log.warn('assistant.icon.resolve', { matched: false })
  log.error('assistant.ensure.dispatch.failed', { message: 'boom' })

  assert.equal(entries.length, 3)
  assert.equal(entries[0].level, 'log')
  assert.equal(entries[0].text, '[petit-planet] info event=plugin.ready route=/x nested={"a":1}')
  assert.equal(entries[1].level, 'warn')
  assert.equal(entries[1].text, '[petit-planet] warn event=assistant.icon.resolve matched=false')
  assert.equal(entries[2].level, 'error')
  assert.equal(entries[2].text, '[petit-planet] error event=assistant.ensure.dispatch.failed message=boom')

  // 多行值被压成单行，日志永远一条一行。
  entries.length = 0
  log.info('multi', { message: 'first\nsecond' })
  assert.equal(entries[0].text, '[petit-planet] info event=multi message=first second')
})

test('configureLogMode(null) 丢弃覆盖值，重置后按环境重新解析', (t) => {
  t.after(() => configureLogMode(null))
  configureLogMode('verbose')
  assert.equal(logMode(), 'verbose')
  configureLogMode(null)
  const expected = resolveLogMode({ env: process.env })
  assert.equal(logMode(), expected)
  assert.equal(log.mode(), expected)
})

test('configureLogMode 只接受两个合法模式', (t) => {
  t.after(() => configureLogMode(null))
  assert.equal(configureLogMode('loud'), resolveLogMode({ env: process.env }))
  assert.equal(configureLogMode(undefined), resolveLogMode({ env: process.env }))
})

test('maskUid 保留后四位，短值全遮蔽', () => {
  assert.equal(maskUid(undefined), '-')
  assert.equal(maskUid(null), '-')
  assert.equal(maskUid('1234'), '****')
  assert.equal(maskUid('12345'), '*2345')
  assert.equal(maskUid('abcdefghij'), '******ghij')
})
