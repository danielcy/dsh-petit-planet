// Behaviour checks for the read-only 星海旅行 snapshot store.
// Run with: node --test test/starsea-store.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createStarseaStore } from '../src/host/starsea-store.js'

function createCollector() {
  /** @type {{level: string, event: string, fields: Record<string, any>}[]} */
  const events = []
  /** @param {string} level */
  const at = (level) => (event, fields = {}) => events.push({ level, event, fields })
  return { events, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

const MINIMAL = {
  version: 1,
  zones: [
    { id: 't31', name: '塔法', code: 'T31', islands: [{ id: 't31-1' }, { id: 't31-2' }] },
    { id: 'h83', name: '禾夏', code: 'H83', islands: [{ id: 'h83-1' }] },
  ],
}

async function withDir(run) {
  const dir = await mkdtemp(join(tmpdir(), 'pp-starsea-store-'))
  try {
    await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('懒加载、etag 格式与加载日志、并发只读一次', async () => {
  await withDir(async (dir) => {
    const file = join(dir, 'starsea.json')
    await writeFile(file, `${JSON.stringify(MINIMAL, null, 2)}\n`)
    const collector = createCollector()
    const store = createStarseaStore({ filePath: file, log: collector.log })

    assert.equal(collector.events.some((event) => event.event === 'starsea.load.start'), false, '创建 store 时不应读文件')
    assert.equal(store.etag(), null)

    const [first, second] = await Promise.all([store.get(), store.get()])

    assert.equal(first.version, 1)
    assert.equal(second.zones.length, 2)
    const { size } = await stat(file)
    assert.equal(store.etag(), `"pp-starsea-1-${size}"`)

    const starts = collector.events.filter((event) => event.event === 'starsea.load.start')
    const dones = collector.events.filter((event) => event.event === 'starsea.load.done')
    assert.equal(starts.length, 1, '并发加载共享一次读取')
    assert.equal(dones.length, 1)
    assert.equal(dones[0].fields.bytes, size)
    assert.equal(dones[0].fields.version, 1)
    assert.equal(dones[0].fields.zones, 2)
    assert.equal(dones[0].fields.islands, 3)
  })
})

test('缓存命中不重复读取，文件替换后重载并更新 etag', async () => {
  await withDir(async (dir) => {
    const file = join(dir, 'starsea.json')
    await writeFile(file, `${JSON.stringify(MINIMAL, null, 2)}\n`)
    const collector = createCollector()
    const store = createStarseaStore({ filePath: file, log: collector.log })

    await store.get()
    await store.get()
    assert.equal(collector.events.filter((event) => event.event === 'starsea.load.start').length, 1)
    const firstEtag = store.etag()

    // A different payload (and size) is a new snapshot; mtime alone would be flaky.
    const next = { ...MINIMAL, version: 2, zones: [{ id: 'h84', name: '沐雪季', code: 'H84', islands: [{ id: 'h84-1' }] }] }
    await writeFile(file, `${JSON.stringify(next, null, 2)}\n`)

    const reloaded = await store.get()
    assert.equal(reloaded.version, 2)
    assert.equal(reloaded.zones[0].id, 'h84')
    const { size } = await stat(file)
    assert.equal(store.etag(), `"pp-starsea-2-${size}"`)
    assert.notEqual(store.etag(), firstEtag)

    const reloads = collector.events.filter((event) => event.event === 'starsea.reload')
    assert.equal(reloads.length, 1)
    assert.equal(reloads[0].fields.from, firstEtag)
    assert.equal(reloads[0].fields.to, store.etag())
    assert.equal(reloads[0].fields.bytes, size)

    // The new snapshot is cached from then on.
    await store.get()
    assert.equal(collector.events.filter((event) => event.event === 'starsea.load.start').length, 2)
  })
})

test('文件缺失时抛错且不降级为空，并记录失败日志', async () => {
  await withDir(async (dir) => {
    const collector = createCollector()
    const store = createStarseaStore({ filePath: join(dir, 'missing.json'), log: collector.log })

    await assert.rejects(() => store.get(), /ENOENT/)
    assert.equal(store.etag(), null)
    const failed = collector.events.find((event) => event.event === 'starsea.load.failed')
    assert.equal(failed?.level, 'error')
    assert.match(failed?.fields.reason ?? '', /ENOENT/)
    assert.equal(collector.events.some((event) => event.event === 'starsea.load.done'), false)
  })
})

test('文件损坏时抛错且不降级为空，并记录失败日志', async () => {
  await withDir(async (dir) => {
    const file = join(dir, 'starsea.json')
    await writeFile(file, '{ not json')
    const collector = createCollector()
    const store = createStarseaStore({ filePath: file, log: collector.log })

    await assert.rejects(() => store.get(), SyntaxError)
    assert.equal(store.etag(), null)
    const failed = collector.events.find((event) => event.event === 'starsea.load.failed')
    assert.equal(failed?.level, 'error')
    assert.match(failed?.fields.reason ?? '', /JSON/i)
    assert.equal(collector.events.some((event) => event.event === 'starsea.load.done'), false)
  })
})
