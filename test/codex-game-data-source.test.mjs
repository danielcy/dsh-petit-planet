import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CodexGameDataSourceError,
  PLANET_WIKI_RAW_BASE,
  createCodexGameDataSource,
} from '../src/host/codex-game-data-source.js'

function jsonResponse(value, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(value)
    },
  }
}

const GARDENING = { crops: [], chains: [], flowers: [], fertilizers: [], gathering: [] }
const MATERIALS = { 30031: { name: '树胶' } }
const META = { dataVersion: 'test' }
const CODEX = { 0: { id: 30215, name: '小麦', category: 'plants' } }

function createFakeFetch({ fail = null, failTimes = 0, onRequest } = {}) {
  let failures = 0
  return async (url) => {
    onRequest?.(url)
    if (fail && url.includes(fail) && failures < failTimes) {
      failures += 1
      throw new Error('network down')
    }
    if (url.endsWith('gardening.json')) return jsonResponse(GARDENING)
    if (url.endsWith('materials.json')) return jsonResponse(MATERIALS)
    if (url.endsWith('meta.json')) return jsonResponse(META)
    if (url.endsWith('codex.json')) return jsonResponse(CODEX)
    return jsonResponse({}, 404)
  }
}

test('fetches gardening, materials, meta, and codex from the planet_wiki raw base', async () => {
  const requests = []
  const source = createCodexGameDataSource({
    fetchImpl: createFakeFetch({ onRequest: (url) => requests.push(url) }),
    now: () => Date.parse('2026-12-16T08:00:00.000Z'),
    retryDelayMs: 0,
    log: { info() {}, warn() {}, error() {} },
  })
  const data = await source.fetch()
  assert.deepEqual(data.gardening, GARDENING)
  assert.deepEqual(data.materials, MATERIALS)
  assert.equal(data.meta.dataVersion, 'test')
  assert.deepEqual(data.codex, CODEX)
  assert.equal(data.fetchedAt, '2026-12-16T08:00:00.000Z')
  assert.equal(requests.length, 4)
  assert.ok(requests.every((url) => url.startsWith(PLANET_WIKI_RAW_BASE)))
})

test('retries a transient network failure', async () => {
  let calls = 0
  const source = createCodexGameDataSource({
    fetchImpl: async (url) => {
      calls += 1
      if (url.endsWith('gardening.json')) {
        // First attempt fails; the second succeeds.
        if (calls <= 3) throw new Error('network down')
      }
      if (url.endsWith('gardening.json')) return jsonResponse(GARDENING)
      if (url.endsWith('materials.json')) return jsonResponse(MATERIALS)
      if (url.endsWith('codex.json')) return jsonResponse(CODEX)
      return jsonResponse(META)
    },
    retryDelayMs: 0,
    log: { info() {}, warn() {}, error() {} },
  })
  const data = await source.fetch()
  assert.equal(data.meta.dataVersion, 'test')
})

test('reports upstream and malformed responses', async () => {
  const upstream = createCodexGameDataSource({
    fetchImpl: async (url) => {
      if (url.endsWith('meta.json')) return jsonResponse({ error: 'nope' }, 503)
      if (url.endsWith('gardening.json')) return jsonResponse(GARDENING)
      if (url.endsWith('codex.json')) return jsonResponse(CODEX)
      return jsonResponse(MATERIALS)
    },
    retries: 0,
    retryDelayMs: 0,
    log: { info() {}, warn() {}, error() {} },
  })
  await assert.rejects(
    () => upstream.fetch(),
    (error) => error instanceof CodexGameDataSourceError && error.kind === 'upstream' && error.status === 503,
  )

  const malformed = createCodexGameDataSource({
    fetchImpl: async (url) => {
      if (url.endsWith('gardening.json')) return { ok: true, status: 200, async text() { return 'not-json' } }
      if (url.endsWith('materials.json')) return jsonResponse(MATERIALS)
      if (url.endsWith('codex.json')) return jsonResponse(CODEX)
      return jsonResponse(META)
    },
    log: { info() {}, warn() {}, error() {} },
  })
  await assert.rejects(
    () => malformed.fetch(),
    (error) => error instanceof CodexGameDataSourceError && error.kind === 'malformed',
  )
})

test('rejects malformed gardening structure', async () => {
  const source = createCodexGameDataSource({
    fetchImpl: async (url) => {
      if (url.endsWith('gardening.json')) return jsonResponse({ crops: 'wrong' })
      if (url.endsWith('materials.json')) return jsonResponse(MATERIALS)
      if (url.endsWith('codex.json')) return jsonResponse(CODEX)
      return jsonResponse(META)
    },
    log: { info() {}, warn() {}, error() {} },
  })
  await assert.rejects(
    () => source.fetch(),
    (error) => error instanceof CodexGameDataSourceError && error.kind === 'malformed',
  )
})
