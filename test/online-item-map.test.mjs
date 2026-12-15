// Runtime contract for src/host/online-item-map.js.
//
// Run with: node --test test/online-item-map.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  createOnlineItemMap,
  mappingMeta,
  toCatalogItem,
  toOnlineId,
} from '../src/host/online-item-map.js'

const EMPTY_META = {
  generatedAt: null,
  snapshotAt: null,
  source: null,
  counts: { matched: 0, unmatched: 0, ambiguous: 0 },
}

function captureLog() {
  const calls = []
  return {
    calls,
    log: {
      info: (event, fields) => calls.push({ level: 'info', event, fields }),
      warn: (event, fields) => calls.push({ level: 'warn', event, fields }),
      error: (event, fields) => calls.push({ level: 'error', event, fields }),
    },
  }
}

test('运行期默认产物可查映射、反查与元信息', () => {
  assert.equal(toOnlineId('xinggu:1166'), 4564)
  assert.equal(toOnlineId('xinggu:1520'), 3776)
  assert.equal(toOnlineId('xinggu:50201'), 5882)
  assert.equal(toCatalogItem(4564), 'xinggu:1166')
  assert.equal(toCatalogItem(3776), 'xinggu:1520')
  const meta = mappingMeta()
  assert.equal(meta.generatedAt !== null, true)
  assert.equal(meta.snapshotAt, '2026-12-15T12:59:46.289Z')
  assert.equal(meta.source, 'https://xbgdtool.com/data/snapshot.b862c37539bd.json')
  assert.equal(typeof meta.counts?.matched, 'number')
})

test('未知 id 与非法参数返回 null', () => {
  assert.equal(toOnlineId('xinggu:does-not-exist'), null)
  assert.equal(toOnlineId(''), null)
  assert.equal(toOnlineId(null), null)
  assert.equal(toOnlineId(undefined), null)
  assert.equal(toOnlineId(1166), null)
  assert.equal(toCatalogItem(99999999), null)
  assert.equal(toCatalogItem(null), null)
  assert.equal(toCatalogItem(undefined), null)
})

test('工厂按给定路径加载映射并按需缓存，只记一次 online.map.load', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-'))
  try {
    const mapPath = join(dir, 'online-item-map.json')
    await writeFile(
      mapPath,
      JSON.stringify({
        version: 1,
        generatedAt: '2026-12-15T13:00:00.000Z',
        snapshotAt: '2026-12-15T12:59:46.289Z',
        source: 'fixture://source',
        counts: { matched: 2, unmatched: 1, ambiguous: 0 },
        items: { 'xinggu:1': 42, 'xinggu:2': 42 },
        reverse: { 42: 'xinggu:1' },
      }),
    )
    const { calls, log } = captureLog()
    const map = createOnlineItemMap({ filePath: mapPath, log })
    assert.deepEqual(calls, [], '懒加载：创建时不读文件')
    assert.equal(map.toOnlineId('xinggu:1'), 42)
    assert.equal(map.toOnlineId('xinggu:2'), 42)
    assert.equal(map.toCatalogItem(42), 'xinggu:1')
    assert.equal(map.toCatalogItem('42'), 'xinggu:1')
    assert.equal(map.toOnlineId('xinggu:3'), null)
    assert.equal(map.toCatalogItem(43), null)
    assert.deepEqual(map.mappingMeta(), {
      generatedAt: '2026-12-15T13:00:00.000Z',
      snapshotAt: '2026-12-15T12:59:46.289Z',
      source: 'fixture://source',
      counts: { matched: 2, unmatched: 1, ambiguous: 0 },
    })
    const infos = calls.filter((c) => c.event === 'online.map.load')
    assert.equal(infos.length, 1)
    assert.equal(infos[0].level, 'info')
    assert.deepEqual(infos[0].fields, {
      entries: 2,
      reverseEntries: 1,
      generatedAt: '2026-12-15T13:00:00.000Z',
    })
    assert.equal(calls.filter((c) => c.event === 'online.map.load.fail').length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('映射文件缺失时返回空、元信息为空且 warn online.map.load.fail 一次', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-'))
  try {
    const { calls, log } = captureLog()
    const map = createOnlineItemMap({ filePath: join(dir, 'missing.json'), log })
    assert.equal(map.toOnlineId('xinggu:1166'), null)
    assert.equal(map.toCatalogItem(4564), null)
    assert.deepEqual(map.mappingMeta(), EMPTY_META)
    assert.equal(map.toOnlineId('xinggu:1166'), null)
    const fails = calls.filter((c) => c.event === 'online.map.load.fail')
    assert.equal(fails.length, 1)
    assert.equal(fails[0].level, 'warn')
    assert.equal(fails[0].fields.reason, 'missing')
    assert.equal(calls.filter((c) => c.event === 'online.map.load').length, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('映射 JSON 损坏时降级为空并 warn，不抛异常', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-'))
  try {
    const mapPath = join(dir, 'broken.json')
    await writeFile(mapPath, '{ not json')
    const { calls, log } = captureLog()
    const map = createOnlineItemMap({ filePath: mapPath, log })
    assert.equal(map.toOnlineId('xinggu:1'), null)
    assert.equal(map.toCatalogItem(1), null)
    assert.deepEqual(map.mappingMeta(), EMPTY_META)
    const fails = calls.filter((c) => c.event === 'online.map.load.fail')
    assert.equal(fails.length, 1)
    assert.equal(fails[0].level, 'warn')
    assert.match(String(fails[0].fields.reason), /json|parse/i)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('映射结构异常时降级为空并 warn', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-'))
  try {
    for (const [name, payload] of [
      ['not-object', '[]'],
      ['no-items', JSON.stringify({ version: 1, items: null, reverse: {} })],
      ['no-reverse', JSON.stringify({ version: 1, items: {}, reverse: [] })],
      ['bad-version', JSON.stringify({ version: 2, items: {}, reverse: {} })],
    ]) {
      const mapPath = join(dir, `${name}.json`)
      await writeFile(mapPath, payload)
      const { calls, log } = captureLog()
      const map = createOnlineItemMap({ filePath: mapPath, log })
      assert.equal(map.toOnlineId('xinggu:1'), null, name)
      assert.equal(map.toCatalogItem(1), null, name)
      assert.deepEqual(map.mappingMeta(), EMPTY_META, name)
      const fails = calls.filter((c) => c.event === 'online.map.load.fail')
      assert.equal(fails.length, 1, name)
      assert.equal(fails[0].level, 'warn', name)
      assert.match(String(fails[0].fields.reason), /structure|invalid/i, name)
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('mappingMeta 返回副本，外部修改不影响内部状态', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-'))
  try {
    const mapPath = join(dir, 'map.json')
    await writeFile(
      mapPath,
      JSON.stringify({
        version: 1,
        generatedAt: '2026-12-15T13:00:00.000Z',
        snapshotAt: '2026-12-15T12:59:46.289Z',
        source: 'fixture://source',
        counts: { matched: 1, unmatched: 0, ambiguous: 0 },
        items: { 'xinggu:1': 42 },
        reverse: { 42: 'xinggu:1' },
      }),
    )
    const { log } = captureLog()
    const map = createOnlineItemMap({ filePath: mapPath, log })
    const first = map.mappingMeta()
    first.generatedAt = 'mutated'
    first.counts.matched = 999
    const second = map.mappingMeta()
    assert.equal(second.generatedAt, '2026-12-15T13:00:00.000Z')
    assert.equal(second.counts.matched, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
