// Behaviour checks for the local online wishlist.
//
// online-wishlist.ts is bundled to a temporary ESM file with esbuild, storage
// and clock are injected, and fetch is stubbed so the tests prove the module
// never touches the network. Fully offline.
//
// Run with: node --test test/online-wishlist.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.online-wishlist-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/online-wishlist.ts')],
  outfile: join(tmpDir, 'online-wishlist.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  logLevel: 'silent',
})

const { ONLINE_WISHLIST_KEY, createOnlineWishlist } = await import(
  pathToFileURL(join(tmpDir, 'online-wishlist.mjs')).href
)

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  const calls = []
  const state = { failGet: false, failSet: false, failRemove: false }
  return {
    data,
    calls,
    state,
    getItem(key) {
      calls.push(['getItem', key])
      if (state.failGet) throw new Error('read blocked')
      return data.has(key) ? data.get(key) : null
    },
    setItem(key, value) {
      calls.push(['setItem', key, value])
      if (state.failSet) throw new Error('quota exceeded')
      data.set(key, String(value))
    },
    removeItem(key) {
      calls.push(['removeItem', key])
      if (state.failRemove) throw new Error('remove blocked')
      data.delete(key)
    },
  }
}

function fakeClock(...dates) {
  let index = 0
  return () => new Date(dates[Math.min(index++, dates.length - 1)])
}

async function withLogs(run) {
  const lines = []
  const prevFlag = globalThis.__PETIT_PLANET_LOG__
  const origInfo = console.info
  const origWarn = console.warn
  globalThis.__PETIT_PLANET_LOG__ = true
  console.info = (line) => lines.push({ level: 'info', line: String(line) })
  console.warn = (line) => lines.push({ level: 'warn', line: String(line) })
  try {
    const value = await run()
    return { value, lines }
  } finally {
    if (prevFlag === undefined) delete globalThis.__PETIT_PLANET_LOG__
    else globalThis.__PETIT_PLANET_LOG__ = prevFlag
    console.info = origInfo
    console.warn = origWarn
  }
}

function logLines(lines, event) {
  return lines.filter((entry) => entry.line.includes(`event=${event}`))
}

function withStubbedFetch(run) {
  let calls = 0
  const original = globalThis.fetch
  globalThis.fetch = () => {
    calls += 1
    throw new Error('wishlist must stay offline')
  }
  try {
    const value = run()
    return { value, calls: () => calls, original }
  } finally {
    globalThis.fetch = original
  }
}

test('ONLINE_WISHLIST_KEY 是版本化键名', () => {
  assert.equal(ONLINE_WISHLIST_KEY, 'petit-planet:online-wishlist:v1')
})

test('空存储加载为空、不写入、不联网，并记录 load 日志', async () => {
  const storage = fakeStorage()
  const { value, lines } = await withLogs(async () => {
    const wishlist = createOnlineWishlist({ storage, now: fakeClock(new Date('2026-12-15T00:00:00.000Z')) })
    return wishlist.list()
  })
  assert.deepEqual(value, [])
  assert.equal(storage.data.has(ONLINE_WISHLIST_KEY), false)
  const loads = logLines(lines, 'online.wishlist.load')
  assert.equal(loads.length, 1)
  assert.equal(loads[0].level, 'info')
  assert.match(loads[0].line, /count=0/)
  assert.match(loads[0].line, /reset=false/)
  assert.deepEqual(lines.filter((entry) => entry.level === 'warn'), [])
})

test('add 写入版本化结构（只含 catalogId/title/addedAt），list 按添加顺序返回副本', async () => {
  const storage = fakeStorage()
  const fetchGuard = withStubbedFetch(() => {
    const wishlist = createOnlineWishlist({
      storage,
      now: fakeClock(
        new Date('2026-12-15T00:00:00.000Z'),
        new Date('2026-12-15T01:30:00.000Z'),
        new Date('2026-12-15T02:00:00.000Z'),
      ),
    })
    const first = wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
    const second = wishlist.add({ catalogId: 'xinggu:1520', title: '印花小圆凳' })
    return { wishlist, first, second }
  })
  assert.equal(fetchGuard.calls(), 0)

  const { wishlist, first, second } = fetchGuard.value
  assert.deepEqual(first, {
    catalogId: 'xinggu:1166',
    title: '板栗木陶瓷马桶',
    addedAt: '2026-12-15T00:00:00.000Z',
  })
  assert.deepEqual(second, {
    catalogId: 'xinggu:1520',
    title: '印花小圆凳',
    addedAt: '2026-12-15T01:30:00.000Z',
  })

  const storedRaw = storage.data.get(ONLINE_WISHLIST_KEY)
  assert.equal(typeof storedRaw, 'string')
  const stored = JSON.parse(storedRaw)
  assert.deepEqual(Object.keys(stored), ['version', 'items'])
  assert.equal(stored.version, 1)
  assert.deepEqual(stored.items, [first, second])
  for (const item of stored.items) {
    assert.deepEqual(Object.keys(item), ['catalogId', 'title', 'addedAt'])
  }
  assert.equal(/account|uid|device|token|cookie/i.test(storedRaw), false)

  const listed = wishlist.list()
  assert.deepEqual(listed, [first, second])
  listed[0].title = '被外部修改'
  listed.pop()
  assert.deepEqual(wishlist.list(), [first, second], 'list 必须返回副本')
  assert.equal(wishlist.isWishlisted('xinggu:1166'), true)
  assert.equal(wishlist.isWishlisted('xinggu:9999'), false)
})

test('remove 删除并持久化；不存在的 catalogId 不写入也不报错', async () => {
  const storage = fakeStorage()
  const wishlist = createOnlineWishlist({
    storage,
    now: fakeClock(new Date('2026-12-15T00:00:00.000Z'), new Date('2026-12-15T01:00:00.000Z')),
  })
  wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
  wishlist.add({ catalogId: 'xinggu:1520', title: '印花小圆凳' })

  const { value, lines } = await withLogs(async () => wishlist.remove('xinggu:1166'))
  assert.equal(value, true)
  assert.deepEqual(wishlist.list().map((item) => item.catalogId), ['xinggu:1520'])
  assert.equal(wishlist.isWishlisted('xinggu:1166'), false)
  const stored = JSON.parse(storage.data.get(ONLINE_WISHLIST_KEY))
  assert.deepEqual(stored.items.map((item) => item.catalogId), ['xinggu:1520'])
  const removals = logLines(lines, 'online.wishlist.remove')
  assert.equal(removals.length, 1)
  assert.equal(removals[0].level, 'info')
  assert.match(removals[0].line, /count=1/)

  const callsBefore = storage.calls.length
  const missing = await withLogs(async () => wishlist.remove('xinggu:9999'))
  assert.equal(missing.value, false)
  assert.equal(storage.calls.length, callsBefore)
  assert.equal(logLines(missing.lines, 'online.wishlist.remove').length, 0)
})

test('add 按 catalogId 去重，保留原 addedAt 与原 title，不重复写入', async () => {
  const storage = fakeStorage()
  const wishlist = createOnlineWishlist({
    storage,
    now: fakeClock(new Date('2026-12-15T00:00:00.000Z'), new Date('2026-12-15T05:00:00.000Z')),
  })
  const first = wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
  const callsBefore = storage.calls.length
  const duplicate = await withLogs(async () =>
    wishlist.add({ catalogId: 'xinggu:1166', title: '另一个标题' }),
  )
  assert.deepEqual(duplicate.value, first)
  assert.equal(duplicate.value.addedAt, '2026-12-15T00:00:00.000Z')
  assert.equal(duplicate.value.title, '板栗木陶瓷马桶')
  assert.equal(wishlist.list().length, 1)
  assert.equal(storage.calls.length, callsBefore)
  assert.equal(logLines(duplicate.lines, 'online.wishlist.add').length, 0)
})

test('无效 catalogId/title 返回 null、不写入、不记录 add', async () => {
  const storage = fakeStorage()
  const wishlist = createOnlineWishlist({ storage, now: () => new Date('2026-12-15T00:00:00.000Z') })
  const invalidInputs = [
    { catalogId: '', title: '有效标题' },
    { catalogId: '   ', title: '有效标题' },
    { catalogId: 'xinggu:1166', title: '' },
    { catalogId: 'xinggu:1166', title: '   ' },
    { catalogId: null, title: '有效标题' },
    { catalogId: 'xinggu:1166', title: undefined },
    {},
    null,
  ]
  const { lines } = await withLogs(async () => {
    for (const input of invalidInputs) {
      assert.equal(wishlist.add(input), null)
    }
  })
  assert.deepEqual(wishlist.list(), [])
  assert.equal(storage.data.has(ONLINE_WISHLIST_KEY), false)
  assert.equal(logLines(lines, 'online.wishlist.add').length, 0)
})

test('跨实例持久化：新实例从同一 storage 读回条目与 addedAt，并记录 load count', async () => {
  const storage = fakeStorage()
  const now = fakeClock(
    new Date('2026-12-15T00:00:00.000Z'),
    new Date('2026-12-15T01:00:00.000Z'),
  )
  const first = createOnlineWishlist({ storage, now })
  first.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
  first.add({ catalogId: 'xinggu:1520', title: '印花小圆凳' })

  const { value, lines } = await withLogs(async () => {
    const second = createOnlineWishlist({ storage, now })
    return second.list()
  })
  assert.deepEqual(value, [
    { catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶', addedAt: '2026-12-15T00:00:00.000Z' },
    { catalogId: 'xinggu:1520', title: '印花小圆凳', addedAt: '2026-12-15T01:00:00.000Z' },
  ])
  const loads = logLines(lines, 'online.wishlist.load')
  assert.equal(loads.length, 1)
  assert.match(loads[0].line, /count=2/)
  assert.match(loads[0].line, /reset=false/)
})

test('损坏 JSON / 错误 version / 结构异常时重置为空、清理存储并 warn，之后仍可添加', async () => {
  const corruptValues = [
    '{ not json',
    JSON.stringify({ version: 2, items: [] }),
    JSON.stringify({ version: 1, items: 'nope' }),
    JSON.stringify({ version: 1, items: [{ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' }] }),
    JSON.stringify({ version: 1, items: [{ catalogId: '', title: '标题', addedAt: '2026-12-15T00:00:00.000Z' }] }),
    '[]',
    'null',
  ]

  for (const raw of corruptValues) {
    const storage = fakeStorage({ [ONLINE_WISHLIST_KEY]: raw })
    const { value, lines } = await withLogs(async () => {
      const wishlist = createOnlineWishlist({
        storage,
        now: () => new Date('2026-12-15T00:00:00.000Z'),
      })
      return wishlist.list()
    })
    assert.deepEqual(value, [], `损坏数据应重置为空: ${raw}`)
    const loads = logLines(lines, 'online.wishlist.load')
    assert.equal(loads.length, 1)
    assert.match(loads[0].line, /count=0/)
    assert.match(loads[0].line, /reset=true/)
    const warns = lines.filter((entry) => entry.level === 'warn')
    assert.ok(warns.length >= 1, `重置应 warn: ${raw}`)
    assert.match(warns[0].line, /event=online\.wishlist\.persist\.fail/)
    assert.match(warns[0].line, /op=reset/)
    assert.equal(storage.data.has(ONLINE_WISHLIST_KEY), false, '损坏数据应被清理')

    const wishlist = createOnlineWishlist({
      storage,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    })
    assert.deepEqual(wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' }), {
      catalogId: 'xinggu:1166',
      title: '板栗木陶瓷马桶',
      addedAt: '2026-12-15T00:00:00.000Z',
    })
  }
})

test('storage 读取抛异常时降级为内存心愿单：功能可用并 warn op=read', async () => {
  const storage = fakeStorage()
  storage.state.failGet = true
  const { value, lines } = await withLogs(async () => {
    const wishlist = createOnlineWishlist({
      storage,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    })
    const added = wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
    const stored = storage.data.has(ONLINE_WISHLIST_KEY)
    const removed = wishlist.remove('xinggu:1166')
    return { wishlist, added, stored, removed }
  })
  assert.equal(value.added.catalogId, 'xinggu:1166')
  assert.equal(value.stored, false, '降级后不应尝试写入')
  assert.equal(value.removed, true)
  assert.deepEqual(value.wishlist.list(), [])
  const warns = lines.filter((entry) => entry.level === 'warn')
  assert.ok(warns.length >= 1)
  assert.match(warns[0].line, /event=online\.wishlist\.persist\.fail/)
  assert.match(warns[0].line, /op=read/)
  assert.match(logLines(lines, 'online.wishlist.add')[0].line, /count=1/)
  assert.match(logLines(lines, 'online.wishlist.remove')[0].line, /count=0/)
})

test('storage 写入抛异常时降级为内存心愿单：添加/移除仍可用并 warn op=write', async () => {
  const storage = fakeStorage()
  storage.state.failSet = true
  const { value, lines } = await withLogs(async () => {
    const wishlist = createOnlineWishlist({
      storage,
      now: fakeClock(new Date('2026-12-15T00:00:00.000Z'), new Date('2026-12-15T01:00:00.000Z')),
    })
    const first = wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
    const second = wishlist.add({ catalogId: 'xinggu:1520', title: '印花小圆凳' })
    const listed = wishlist.list()
    const removed = wishlist.remove('xinggu:1166')
    return { first, second, listed, removed, afterRemove: wishlist.list() }
  })
  assert.equal(value.first.catalogId, 'xinggu:1166')
  assert.equal(value.second.catalogId, 'xinggu:1520')
  assert.deepEqual(value.listed.map((item) => item.catalogId), ['xinggu:1166', 'xinggu:1520'])
  assert.equal(value.removed, true)
  assert.deepEqual(value.afterRemove.map((item) => item.catalogId), ['xinggu:1520'])
  const setCalls = storage.calls.filter((call) => call[0] === 'setItem')
  assert.equal(setCalls.length, 1, '降级后应停止尝试写 storage')
  const warns = lines.filter((entry) => entry.level === 'warn')
  assert.equal(warns.length, 1)
  assert.match(warns[0].line, /event=online\.wishlist\.persist\.fail/)
  assert.match(warns[0].line, /op=write/)
  assert.deepEqual(
    logLines(lines, 'online.wishlist.add').map((entry) => entry.line.match(/count=(\d+)/)[1]),
    ['1', '2'],
  )
  assert.match(logLines(lines, 'online.wishlist.remove')[0].line, /count=1/)
})

test('storage 不可用（null）时仍可作为内存心愿单使用并 warn', async () => {
  const { value, lines } = await withLogs(async () => {
    const wishlist = createOnlineWishlist({
      storage: null,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    })
    const added = wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
    return { added, listed: wishlist.list() }
  })
  assert.equal(value.added.catalogId, 'xinggu:1166')
  assert.equal(value.listed.length, 1)
  const warns = lines.filter((entry) => entry.level === 'warn')
  assert.ok(warns.length >= 1)
  assert.match(warns[0].line, /event=online\.wishlist\.persist\.fail/)
})

test('日志不打印心愿单标题或 catalogId', async () => {
  const storage = fakeStorage()
  const { lines } = await withLogs(async () => {
    const wishlist = createOnlineWishlist({
      storage,
      now: () => new Date('2026-12-15T00:00:00.000Z'),
    })
    wishlist.add({ catalogId: 'xinggu:1166', title: '板栗木陶瓷马桶' })
    wishlist.remove('xinggu:1166')
  })
  assert.ok(lines.length >= 3)
  for (const entry of lines) {
    assert.equal(entry.line.includes('板栗木陶瓷马桶'), false, entry.line)
    assert.equal(entry.line.includes('xinggu:1166'), false, entry.line)
  }
})
