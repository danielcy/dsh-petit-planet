// 工坊地图存储：首次加载、原子保存、修订号、备份、冲突、大小、损坏与并发。
// 运行：node --test test/map-store.test.mjs

import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createWorkshopMapStore, WorkshopMapError } from '../src/workshop/map-store.js'

function createCollector() {
  /** @type {{level: string, event: string, fields: Record<string, any>}[]} */
  const events = []
  const at = (level) => (event, fields = {}) => events.push({ level, event, fields })
  return { events, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

async function createTempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'petit-workshop-map-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

function eventsNamed(collector, event) {
  return collector.events.filter((item) => item.event === event)
}

test('首次加载空目录返回空文档与修订号 0，并记录 map.load empty', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  const loaded = await store.load()
  assert.deepEqual(loaded, { document: null, revision: 0 })
  assert.deepEqual(eventsNamed(collector, 'map.load')[0].fields, {
    outcome: 'empty',
    revision: 0,
    bytes: 0,
  })
})

test('首次保存写入 map.save.json、修订号从 0 到 1，并记录 accepted', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  const result = await store.save({ expectedRevision: 0, document: { terrain: [1, 2], name: '测试' } })
  assert.equal(result.revision, 1)
  assert.equal(result.prevRevision, 0)
  assert.equal(result.backupWritten, false)
  assert.ok(result.bytes > 0)

  const raw = JSON.parse(await readFile(join(dir, 'map.save.json'), 'utf8'))
  assert.equal(raw.revision, 1)
  assert.deepEqual(raw.document, { terrain: [1, 2], name: '测试' })
  await assert.rejects(readFile(join(dir, 'map.prev.json'), 'utf8'), /ENOENT/)

  const accepted = eventsNamed(collector, 'map.save.accepted')
  assert.equal(accepted.length, 1)
  assert.deepEqual(accepted[0].fields, {
    revision: 1,
    prevRevision: 0,
    bytes: result.bytes,
    backupWritten: false,
  })

  const loaded = await store.load()
  assert.deepEqual(loaded, { document: { terrain: [1, 2], name: '测试' }, revision: 1 })
  const loads = eventsNamed(collector, 'map.load')
  assert.equal(loads.at(-1).fields.outcome, 'ok')
  assert.equal(loads.at(-1).fields.revision, 1)
  assert.ok(loads.at(-1).fields.bytes > 0)
})

test('再次保存递增修订号并把上一版复制到 map.prev.json', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  await store.save({ expectedRevision: 0, document: { v: 1 } })
  const result = await store.save({ expectedRevision: 1, document: { v: 2 } })
  assert.equal(result.revision, 2)
  assert.equal(result.prevRevision, 1)
  assert.equal(result.backupWritten, true)

  const prev = JSON.parse(await readFile(join(dir, 'map.prev.json'), 'utf8'))
  assert.equal(prev.revision, 1)
  assert.deepEqual(prev.document, { v: 1 })
  const current = JSON.parse(await readFile(join(dir, 'map.save.json'), 'utf8'))
  assert.equal(current.revision, 2)
  assert.deepEqual(current.document, { v: 2 })

  const accepted = eventsNamed(collector, 'map.save.accepted')
  assert.equal(accepted.length, 2)
  assert.deepEqual(accepted[1].fields, {
    revision: 2,
    prevRevision: 1,
    bytes: result.bytes,
    backupWritten: true,
  })
})

test('过期 expectedRevision 返回 conflict 且不改动文件', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  await store.save({ expectedRevision: 0, document: { v: 1 } })
  await store.save({ expectedRevision: 1, document: { v: 2 } })
  const before = await readFile(join(dir, 'map.save.json'), 'utf8')

  await assert.rejects(
    store.save({ expectedRevision: 1, document: { v: 'stale' } }),
    (error) => {
      assert.ok(error instanceof WorkshopMapError)
      assert.equal(error.code, 'conflict')
      assert.equal(error.currentRevision, 2)
      return true
    },
  )
  assert.equal(await readFile(join(dir, 'map.save.json'), 'utf8'), before)

  const rejected = eventsNamed(collector, 'map.save.rejected')
  assert.equal(rejected.length, 1)
  assert.deepEqual(rejected[0].fields, {
    reason: 'conflict',
    expectedRevision: 1,
    currentRevision: 2,
  })
})

test('超过 maxBytes 的文档返回 too_large 并记录 rejected', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, maxBytes: 64, log: collector.log })

  await assert.rejects(
    store.save({ expectedRevision: 0, document: { text: 'x'.repeat(200) } }),
    (error) => error instanceof WorkshopMapError && error.code === 'too_large',
  )
  await assert.rejects(readFile(join(dir, 'map.save.json'), 'utf8'), /ENOENT/)

  const rejected = eventsNamed(collector, 'map.save.rejected')
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].fields.reason, 'too_large')
  assert.equal(rejected[0].fields.expectedRevision, 0)
})

test('非普通 JSON 对象（数组、null、字符串）返回 invalid', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  for (const document of [[], null, 'text', 42, true]) {
    await assert.rejects(
      store.save({ expectedRevision: 0, document }),
      (error) => error instanceof WorkshopMapError && error.code === 'invalid',
    )
  }
  const rejected = eventsNamed(collector, 'map.save.rejected')
  assert.equal(rejected.length, 5)
  for (const item of rejected) {
    assert.equal(item.fields.reason, 'invalid')
    assert.equal(item.fields.expectedRevision, 0)
  }
})

test('损坏的 JSON 文件返回 corrupt、不覆盖原文件，并记录 map.load corrupt', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })
  const broken = '{ not json'
  await writeFile(join(dir, 'map.save.json'), broken, 'utf8')

  await assert.rejects(store.load(), (error) => error instanceof WorkshopMapError && error.code === 'corrupt')
  assert.equal(await readFile(join(dir, 'map.save.json'), 'utf8'), broken)
  const load = eventsNamed(collector, 'map.load').at(-1)
  assert.equal(load.fields.outcome, 'corrupt')
  assert.equal(load.fields.revision, 0)

  // 损坏文件存在时保存不得覆盖原文件。
  await assert.rejects(
    store.save({ expectedRevision: 0, document: { ok: true } }),
    (error) => error instanceof WorkshopMapError && error.code === 'write_failed',
  )
  assert.equal(await readFile(join(dir, 'map.save.json'), 'utf8'), broken)
  assert.equal(eventsNamed(collector, 'map.save.rejected').at(-1).fields.reason, 'write_failed')
})

test('结构不合法的 JSON（缺修订号或文档非对象）也返回 corrupt', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  for (const payload of [
    JSON.stringify({ revision: 1, document: [] }),
    JSON.stringify({ revision: '1', document: {} }),
    JSON.stringify({ document: {} }),
    JSON.stringify(null),
  ]) {
    await writeFile(join(dir, 'map.save.json'), payload, 'utf8')
    await assert.rejects(store.load(), (error) => error instanceof WorkshopMapError && error.code === 'corrupt')
    assert.equal(await readFile(join(dir, 'map.save.json'), 'utf8'), payload)
  }
  assert.ok(eventsNamed(collector, 'map.load').every((item) => item.fields.outcome === 'corrupt'))
})

test('读取失败（路径是目录）返回 read_failed，并记录 map.load read_failed', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })
  await mkdir(join(dir, 'map.save.json'))

  await assert.rejects(
    store.load(),
    (error) => error instanceof WorkshopMapError && error.code === 'read_failed',
  )
  const load = eventsNamed(collector, 'map.load').at(-1)
  assert.equal(load.fields.outcome, 'read_failed')
})

test('不可写目录保存返回 write_failed，并记录 rejected', async (t) => {
  const root = await createTempDir(t)
  const blocker = join(root, 'not-a-dir')
  await writeFile(blocker, 'x', 'utf8')
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir: blocker, log: collector.log })

  await assert.rejects(
    store.save({ expectedRevision: 0, document: { a: 1 } }),
    (error) => error instanceof WorkshopMapError && error.code === 'write_failed',
  )
  const rejected = eventsNamed(collector, 'map.save.rejected')
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].fields.reason, 'write_failed')
})

test('并发保存同一 expectedRevision 只有一个成功，另一个 conflict', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  const settled = await Promise.allSettled([
    store.save({ expectedRevision: 0, document: { winner: 1 } }),
    store.save({ expectedRevision: 0, document: { winner: 2 } }),
    store.save({ expectedRevision: 0, document: { winner: 3 } }),
  ])
  const fulfilled = settled.filter((item) => item.status === 'fulfilled')
  const rejected = settled.filter((item) => item.status === 'rejected')
  assert.equal(fulfilled.length, 1)
  assert.equal(rejected.length, 2)
  for (const item of rejected) {
    assert.equal(item.reason.code, 'conflict')
    assert.equal(item.reason.currentRevision, 1)
  }
  const raw = JSON.parse(await readFile(join(dir, 'map.save.json'), 'utf8'))
  assert.equal(raw.revision, 1)
  assert.ok([1, 2, 3].includes(raw.document.winner))

  const accepted = eventsNamed(collector, 'map.save.accepted')
  const rejectEvents = eventsNamed(collector, 'map.save.rejected')
  assert.equal(accepted.length, 1)
  assert.equal(rejectEvents.length, 2)
  assert.ok(rejectEvents.every((item) => item.fields.reason === 'conflict'))
})

test('保存后目录中不残留临时文件', async (t) => {
  const dir = await createTempDir(t)
  const store = createWorkshopMapStore({ dir, log: createCollector().log })

  await store.save({ expectedRevision: 0, document: { a: 1 } })
  await store.save({ expectedRevision: 1, document: { a: 2 } })
  const entries = (await readdir(dir)).sort()
  assert.deepEqual(entries, ['map.prev.json', 'map.save.json'])
})

test('损坏时可用备份恢复上一版：保留损坏原文件、恢复后可加载并继续保存', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })

  await store.save({ expectedRevision: 0, document: { v: 1 } })
  await store.save({ expectedRevision: 1, document: { v: 2 } })
  const broken = '{ broken map'
  await writeFile(join(dir, 'map.save.json'), broken, 'utf8')

  await assert.rejects(store.load(), (error) => error instanceof WorkshopMapError && error.code === 'corrupt')
  assert.equal(await store.backupAvailable(), true)

  const restored = await store.restoreBackup()
  assert.equal(restored.revision, 1)
  assert.ok(restored.preserved && restored.preserved.startsWith('map.save.corrupt-'))
  assert.equal(await readFile(join(dir, restored.preserved), 'utf8'), broken)
  const current = JSON.parse(await readFile(join(dir, 'map.save.json'), 'utf8'))
  assert.deepEqual(current, { revision: 1, document: { v: 1 } })
  assert.deepEqual(await store.load(), { document: { v: 1 }, revision: 1 })

  const accepted = eventsNamed(collector, 'map.restore.accepted').at(-1)
  assert.equal(accepted.fields.revision, 1)
  assert.equal(accepted.fields.preserved, restored.preserved)

  // 恢复后的地图继续保存：修订号递增，备份语义保持。
  const saved = await store.save({ expectedRevision: 1, document: { v: 3 } })
  assert.equal(saved.revision, 2)
  assert.equal(saved.backupWritten, true)
  const prev = JSON.parse(await readFile(join(dir, 'map.prev.json'), 'utf8'))
  assert.deepEqual(prev, { revision: 1, document: { v: 1 } })
  assert.deepEqual(await store.load(), { document: { v: 3 }, revision: 2 })
  // 损坏原文件的副本始终保留。
  assert.equal(await readFile(join(dir, restored.preserved), 'utf8'), broken)
})

test('没有可用备份时恢复返回 no_backup 且损坏文件原样保留', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })
  const broken = '{ not json'
  await writeFile(join(dir, 'map.save.json'), broken, 'utf8')

  assert.equal(await store.backupAvailable(), false)
  await assert.rejects(
    store.restoreBackup(),
    (error) => error instanceof WorkshopMapError && error.code === 'no_backup',
  )
  assert.equal(await readFile(join(dir, 'map.save.json'), 'utf8'), broken)
  assert.deepEqual(await readdir(dir), ['map.save.json'])
  assert.equal(eventsNamed(collector, 'map.restore.rejected').at(-1).fields.reason, 'no_backup')

  // 备份本身损坏同样视为不可用，不会覆盖损坏的当前文件。
  await writeFile(join(dir, 'map.prev.json'), '{ also broken', 'utf8')
  assert.equal(await store.backupAvailable(), false)
  await assert.rejects(
    store.restoreBackup(),
    (error) => error instanceof WorkshopMapError && error.code === 'no_backup',
  )
  assert.equal(await readFile(join(dir, 'map.save.json'), 'utf8'), broken)
})

test('非法 expectedRevision（非整数、负数、字符串、null、对象）返回 invalid 而非 conflict', async (t) => {
  const dir = await createTempDir(t)
  const collector = createCollector()
  const store = createWorkshopMapStore({ dir, log: collector.log })
  await store.save({ expectedRevision: 0, document: { v: 1 } })

  for (const expectedRevision of [null, '1', -1, 1.5, {}, undefined]) {
    await assert.rejects(
      store.save({ expectedRevision, document: { v: 2 } }),
      (error) => error instanceof WorkshopMapError && error.code === 'invalid',
    )
  }
  const rejected = eventsNamed(collector, 'map.save.rejected')
  assert.equal(rejected.length, 6)
  assert.ok(rejected.every((item) => item.fields.reason === 'invalid_revision'))
  assert.deepEqual(await store.load(), { document: { v: 1 }, revision: 1 })
  const raw = JSON.parse(await readFile(join(dir, 'map.save.json'), 'utf8'))
  assert.deepEqual(raw, { revision: 1, document: { v: 1 } })
})
