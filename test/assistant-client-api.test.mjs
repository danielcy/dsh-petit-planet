// Behaviour checks for the assistant client API.
// api.ts is bundled to a temporary ESM file with esbuild and fetch is stubbed,
// so the assertions cover the exact URL, method, body, headers and credentials
// the browser sends for the three assistant routes.
//
// Run with: node --test test/assistant-client-api.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.assistant-client-api-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/api.ts')],
  outdir: tmpDir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const { api } = await import(pathToFileURL(join(tmpDir, 'api.mjs')).href)

const readyState = {
  status: 'ready',
  workspaceId: 'ws-1',
  path: '/tmp/workspace',
  title: '谷地助理',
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

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function stubFetch(handler) {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const call = { url: String(url), init }
    calls.push(call)
    return handler(call, calls.length)
  }
  return {
    calls,
    restore() {
      globalThis.fetch = original
    },
  }
}

test('assistantState 请求 /petit-planet/api/assistant/state（GET、同源凭证、无缓存头）并透传信封', async () => {
  const fetchStub = stubFetch(() => jsonResponse({ ok: true, state: readyState }))
  try {
    const result = await api.assistantState()
    assert.deepEqual(result, { ok: true, state: readyState })
  } finally {
    fetchStub.restore()
  }

  assert.equal(fetchStub.calls.length, 1)
  const { url, init } = fetchStub.calls[0]
  assert.equal(url, '/petit-planet/api/assistant/state')
  assert.equal(init.method ?? 'GET', 'GET')
  assert.equal(init.body, undefined)
  assert.equal(init.credentials, 'same-origin')
  assert.equal(init.headers, undefined)
  assert.equal(init.cache, undefined)
  assert.equal(init.headers?.['if-none-match'], undefined)
})

test('assistantRetry POST /petit-planet/api/assistant/retry，body 为 {} 且带 JSON Content-Type', async () => {
  const fetchStub = stubFetch(() => jsonResponse({ ok: true, state: pendingState }))
  try {
    const result = await api.assistantRetry()
    assert.deepEqual(result, { ok: true, state: pendingState })
  } finally {
    fetchStub.restore()
  }

  assert.equal(fetchStub.calls.length, 1)
  const { url, init } = fetchStub.calls[0]
  assert.equal(url, '/petit-planet/api/assistant/retry')
  assert.equal(init.method, 'POST')
  assert.equal(init.credentials, 'same-origin')
  assert.deepEqual(init.headers, { 'content-type': 'application/json' })
  assert.equal(init.body, '{}')
  assert.deepEqual(JSON.parse(init.body), {})
  assert.equal(init.cache, undefined)
  assert.equal(init.headers['if-none-match'], undefined)
})

test('assistantSetIconMode POST /petit-planet/api/assistant/icon-mode，body 携带 mode', async () => {
  for (const mode of ['emoji', 'css']) {
    const fetchStub = stubFetch(() => jsonResponse({ ok: true, state: { ...readyState, iconMode: mode } }))
    try {
      const result = await api.assistantSetIconMode(mode)
      assert.deepEqual(result, { ok: true, state: { ...readyState, iconMode: mode } })
    } finally {
      fetchStub.restore()
    }

    assert.equal(fetchStub.calls.length, 1)
    const { url, init } = fetchStub.calls[0]
    assert.equal(url, '/petit-planet/api/assistant/icon-mode')
    assert.equal(init.method, 'POST')
    assert.equal(init.credentials, 'same-origin')
    assert.deepEqual(init.headers, { 'content-type': 'application/json' })
    assert.equal(init.body, JSON.stringify({ mode }))
    assert.deepEqual(JSON.parse(init.body), { mode })
    assert.equal(init.cache, undefined)
    assert.equal(init.headers['if-none-match'], undefined)
  }
})

test('三个新方法原样透传 ok:false 信封与 HTTP 错误信封', async () => {
  const errorEnvelope = { ok: false, error: { kind: 'server', message: '工作区服务不可用', status: 503 } }
  let fetchStub = stubFetch(() => jsonResponse(errorEnvelope))
  try {
    assert.deepEqual(await api.assistantState(), errorEnvelope)
    assert.deepEqual(await api.assistantRetry(), errorEnvelope)
    assert.deepEqual(await api.assistantSetIconMode('emoji'), errorEnvelope)
  } finally {
    fetchStub.restore()
  }

  fetchStub = stubFetch(() => new Response('boom', { status: 500 }))
  try {
    const result = await api.assistantRetry()
    assert.deepEqual(result, {
      ok: false,
      error: { kind: 'server', message: '请求失败（500）', status: 500 },
    })
  } finally {
    fetchStub.restore()
  }
})

test('三个新方法在网络异常时返回 network 信封而不抛出', async () => {
  const fetchStub = stubFetch(() => {
    throw new Error('offline')
  })
  try {
    assert.deepEqual(await api.assistantState(), {
      ok: false,
      error: { kind: 'network', message: '无法连接到插件服务' },
    })
    assert.deepEqual(await api.assistantRetry(), {
      ok: false,
      error: { kind: 'network', message: '无法连接到插件服务' },
    })
    assert.deepEqual(await api.assistantSetIconMode('css'), {
      ok: false,
      error: { kind: 'network', message: '无法连接到插件服务' },
    })
  } finally {
    fetchStub.restore()
  }
})

test('既有 api 方法保持原有路径与行为', async () => {
  const fetchStub = stubFetch(() => jsonResponse({ ok: true, bound: false }))
  try {
    assert.deepEqual(await api.state(), { ok: true, bound: false })
  } finally {
    fetchStub.restore()
  }
  assert.equal(fetchStub.calls[0].url, '/petit-planet/api/state')
  assert.equal(fetchStub.calls[0].init.method, undefined)
  for (const name of ['archive', 'catalog', 'flowers', 'fishing', 'money', 'qrCreate', 'bindCookie', 'logout']) {
    assert.equal(typeof api[name], 'function', `api.${name} 应仍然存在`)
  }
})
