// 日志开关策略与默认静默行为。
// 运行：node --test test/log-mode.test.mjs

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'

import { configureLogMode, log, logMode, resolveLogMode } from '../src/workshop/log.js'

const LOG_URL = pathToFileURL(fileURLToPath(new URL('../src/workshop/log.js', import.meta.url))).href

function cleanEnv(extra = {}) {
  const env = { ...process.env }
  delete env.PETIT_WORKSHOP_LOG
  delete env.DSH_PETIT_WORKSHOP_LOG
  delete env.NODE_ENV
  return { ...env, ...extra }
}

function runInChild(extraEnv, body = "log.info('demo', { a: 1, b: 'two words' })") {
  const script = `import { log } from ${JSON.stringify(LOG_URL)};\n${body}\n`
  return execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    env: cleanEnv(extraEnv),
    encoding: 'utf8',
  })
}

test('默认没有环境变量时静默，子进程不输出任何日志行', () => {
  assert.equal(resolveLogMode({ env: {} }), 'silent')
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'test' } }), 'silent')
  assert.equal(runInChild({}), '')
})

test('PETIT_WORKSHOP_LOG=1 打开结构化单行日志', () => {
  assert.equal(resolveLogMode({ env: { PETIT_WORKSHOP_LOG: '1' } }), 'verbose')
  const out = runInChild({ PETIT_WORKSHOP_LOG: '1' })
  assert.equal(out.trim(), '[petit-workshop] event=demo a=1 b=two words')
  assert.equal(out.trim().split('\n').length, 1)
})

test('DSH_PETIT_WORKSHOP_LOG=1 是别名', () => {
  assert.equal(resolveLogMode({ env: { DSH_PETIT_WORKSHOP_LOG: '1' } }), 'verbose')
  const out = runInChild({ DSH_PETIT_WORKSHOP_LOG: '1' })
  assert.match(out, /^\[petit-workshop\] event=demo a=1 b=two words$/m)
})

test('PETIT_WORKSHOP_LOG=0 强制静默并覆盖 NODE_ENV=development', () => {
  assert.equal(resolveLogMode({ env: { PETIT_WORKSHOP_LOG: '0', NODE_ENV: 'development' } }), 'silent')
  assert.equal(runInChild({ PETIT_WORKSHOP_LOG: '0', NODE_ENV: 'development' }), '')
  assert.equal(resolveLogMode({ env: { DSH_PETIT_WORKSHOP_LOG: '0', NODE_ENV: 'development' } }), 'silent')
})

test('NODE_ENV=development 打开日志，显式 1 覆盖 production', () => {
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'development' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { NODE_ENV: 'production' } }), 'silent')
  assert.equal(resolveLogMode({ env: { PETIT_WORKSHOP_LOG: '1', NODE_ENV: 'production' } }), 'verbose')
  assert.equal(resolveLogMode({ env: { PETIT_WORKSHOP_LOG: 'off', NODE_ENV: 'development' } }), 'silent')
})

test('configureLogMode 可在运行时覆盖并恢复环境解析', () => {
  const previous = process.env.PETIT_WORKSHOP_LOG
  delete process.env.PETIT_WORKSHOP_LOG
  try {
    assert.equal(configureLogMode('silent'), 'silent')
    assert.equal(log.mode(), 'silent')
    assert.equal(configureLogMode('verbose'), 'verbose')
    assert.equal(logMode(), 'verbose')
    assert.equal(configureLogMode(null), 'silent')
  } finally {
    configureLogMode(null)
    if (previous === undefined) delete process.env.PETIT_WORKSHOP_LOG
    else process.env.PETIT_WORKSHOP_LOG = previous
  }
})

test('日志字段脱敏：令牌、脚本源码、URL 查询串不会出现在输出中', () => {
  const out = runInChild(
    { PETIT_WORKSHOP_LOG: '1' },
    "log.info('demo', { token: 'SECRET_TOKEN', code: 'return SECRET_CODE', path: '/petit-workshop/?token=SECRET_TOKEN&x=1', url: '/petit-workshop/?session=s1&token=SECRET_TOKEN' })",
  )
  assert.doesNotMatch(out, /SECRET_TOKEN|SECRET_CODE/)
  assert.match(out, /token=\[redacted\]/)
  assert.match(out, /code=\[redacted\]/)
  assert.match(out, /path=\/petit-workshop\/ url=\[redacted\]/)
})
