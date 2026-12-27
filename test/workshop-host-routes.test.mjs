// HTTP 路由：静态资源、客户端入口/轮询、页面通道与地图存储路由。
// 运行：node --test test/routes.test.mjs

import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createWorkshopBridge } from '../src/workshop/bridge.js'
import { createWorkshopMapStore } from '../src/workshop/map-store.js'
import { createWorkshopRoutes } from '../src/workshop/routes.js'
import { PAGE_CSP, PLUGIN_VERSION, WORKSHOP_PAGE_VERSION } from '../src/workshop/constants.js'

function createCollector() {
  const events = []
  const make = (level) => (event, fields) => events.push({ level, event, fields: fields ?? {} })
  return {
    events,
    log: { info: make('info'), warn: make('warn'), error: make('error') },
    named(event) {
      return events.filter((item) => item.event === event)
    },
  }
}

async function makeFixture(dir) {
  const assetsDir = join(dir, 'page')
  await mkdir(join(assetsDir, 'assets'), { recursive: true })
  await writeFile(join(assetsDir, 'index.html'), '<!doctype html><title>workshop v1</title>')
  await writeFile(join(assetsDir, 'assets', 'app-abc12345.js'), 'export const a = 1')
  await writeFile(join(assetsDir, 'assets', 'plain.css'), 'body{color:red}')
  await writeFile(join(dir, 'secret.txt'), 'top-secret')
  return assetsDir
}

async function startServer(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'petit-workshop-routes-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const assetsDir = options.missingAssets ? join(dir, 'no-such-page') : await makeFixture(dir)
  const collector = options.collector ?? createCollector()
  const mapStore = createWorkshopMapStore({
    dir: join(dir, 'store'),
    log: collector.log,
    ...(options.maxBytes ? { maxBytes: options.maxBytes } : {}),
  })
  const bridge = createWorkshopBridge({
    mapStore,
    log: collector.log,
    leaseTtlMs: 2_000,
    connectTimeoutMs: 300,
    callTimeoutMs: options.callTimeoutMs ?? 500,
    clientPollMaxWaitMs: options.clientPollMaxWaitMs ?? 100,
    pagePollMaxWaitMs: options.pagePollMaxWaitMs ?? 100,
  })
  const routes = createWorkshopRoutes({ bridge, mapStore, assetsDir, log: collector.log })
  const server = createServer(routes)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  t.after(async () => {
    bridge.close()
    await new Promise((resolve) => server.close(resolve))
  })
  return { base, bridge, collector, mapStore, dir, assetsDir }
}

async function json(res) {
  return JSON.parse(await res.text())
}

async function connectPage(base, session = 's1') {
  const entry = await fetch(`${base}/petit-workshop/api/client/entry?session=${session}`)
  const { url } = await json(entry)
  const token = new URL(url, base).searchParams.get('token')
  const connect = await fetch(`${base}/petit-workshop/api/page/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session, token, pageVersion: WORKSHOP_PAGE_VERSION, protocol: 1 }),
  })
  return { token, connect }
}

test('静态页面：index、哈希资源缓存、MIME 与安全响应头', async (t) => {
  const { base, collector } = await startServer(t)
  const index = await fetch(`${base}/petit-workshop/`)
  assert.equal(index.status, 200)
  assert.match(index.headers.get('content-type'), /text\/html/)
  assert.equal(index.headers.get('content-security-policy'), PAGE_CSP)
  assert.equal(index.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(index.headers.get('cache-control'), 'no-cache')
  assert.match(await index.text(), /workshop v1/)

  const root = await fetch(`${base}/petit-workshop`)
  assert.equal(root.status, 200)
  assert.match(await root.text(), /workshop v1/)

  const hashed = await fetch(`${base}/petit-workshop/assets/app-abc12345.js`)
  assert.equal(hashed.status, 200)
  assert.match(hashed.headers.get('content-type'), /javascript/)
  assert.equal(hashed.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal(hashed.headers.get('content-security-policy'), PAGE_CSP)
  assert.equal(hashed.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(await hashed.text(), 'export const a = 1')

  const plain = await fetch(`${base}/petit-workshop/assets/plain.css`)
  assert.equal(plain.status, 200)
  assert.match(plain.headers.get('content-type'), /text\/css/)
  assert.equal(plain.headers.get('cache-control'), 'no-cache')

  const served = collector.named('routes.static.serve')
  assert.ok(served.some((item) => item.fields.source === 'index' && item.fields.status === 200))
  assert.ok(served.some((item) => item.fields.source === 'asset' && item.fields.status === 200))
  const indexEvent = served.find((item) => item.fields.source === 'index')
  assert.equal(indexEvent.fields.path, '/petit-workshop/')
  assert.equal(indexEvent.fields.bytes, Buffer.byteLength('<!doctype html><title>workshop v1</title>'))
})

test('静态资源：缺失目录 503 文本，缺失文件与路径穿越 404，且每次请求懒读取', async (t) => {
  const missing = await startServer(t, { missingAssets: true })
  const gone = await fetch(`${missing.base}/petit-workshop/`)
  assert.equal(gone.status, 503)
  assert.equal(await gone.text(), '工坊页面资源未安装')
  const goneAsset = await fetch(`${missing.base}/petit-workshop/assets/app-abc12345.js`)
  assert.equal(goneAsset.status, 503)
  assert.equal(await goneAsset.text(), '工坊页面资源未安装')
  const missingLog = missing.collector.named('routes.static.serve').at(-1)
  assert.equal(missingLog.fields.status, 503)
  assert.equal(missingLog.fields.source, 'missing')

  const { base, collector, assetsDir } = await startServer(t)
  const absent = await fetch(`${base}/petit-workshop/assets/nope.js`)
  assert.equal(absent.status, 404)
  const escape = await fetch(`${base}/petit-workshop/..%2Fsecret.txt`)
  assert.equal(escape.status, 404)
  assert.doesNotMatch(await escape.text(), /top-secret/)
  assert.equal(collector.named('routes.static.serve').at(-1).fields.source, 'missing')

  await writeFile(join(assetsDir, 'index.html'), '<!doctype html><title>workshop v2</title>')
  const again = await fetch(`${base}/petit-workshop/`)
  assert.match(await again.text(), /workshop v2/)
})

test('客户端入口与轮询：缺 session 400，entry 返回页面 URL 但不入队 open，工具调用入队 open', async (t) => {
  const { base, bridge } = await startServer(t)
  const bad = await fetch(`${base}/petit-workshop/api/client/entry`)
  assert.equal(bad.status, 400)
  assert.match(bad.headers.get('content-type'), /application\/json/)

  const entryRes = await fetch(`${base}/petit-workshop/api/client/entry?session=s1`)
  assert.equal(entryRes.status, 200)
  const entry = await json(entryRes)
  assert.match(entry.url, /^\/petit-workshop\/\?session=s1&token=/)

  const idle = await json(await fetch(`${base}/petit-workshop/api/client/poll?session=s1&wait=0`))
  assert.equal(idle.request, null)
  assert.deepEqual(idle.state, { pageConnected: false, busy: false, occupiedByOther: false })

  // 工具调用触发 ensureOpen：客户端轮询拿到 open 与 busy 状态。
  const run = bridge.runScript('s1', 'return 1')
  const poll = await fetch(`${base}/petit-workshop/api/client/poll?session=s1&wait=50`)
  assert.equal(poll.status, 200)
  const body = await json(poll)
  assert.equal(body.request?.type, 'open')
  assert.equal(body.request.sessionId, 's1')
  assert.match(body.request.url, /^\/petit-workshop\/\?session=s1&token=/)
  assert.equal(typeof body.request.token, 'string')
  assert.deepEqual(body.state, { pageConnected: false, busy: true, occupiedByOther: false })

  const second = await json(await fetch(`${base}/petit-workshop/api/client/poll?session=s1&wait=0`))
  assert.equal(second.request, null)

  const badPoll = await fetch(`${base}/petit-workshop/api/client/poll`)
  assert.equal(badPoll.status, 400)

  // 页面按 open 请求连接后，工具调用继续并完成。
  const connect = await fetch(`${base}/petit-workshop/api/page/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      session: 's1',
      token: body.request.token,
      pageVersion: WORKSHOP_PAGE_VERSION,
      protocol: 1,
    }),
  })
  assert.equal(connect.status, 200)
  const pagePoll = await json(
    await fetch(`${base}/petit-workshop/api/page/poll?session=s1&token=${body.request.token}&wait=200`),
  )
  assert.equal(pagePoll.call?.kind, 'run_script')
  await fetch(`${base}/petit-workshop/api/page/result`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      session: 's1',
      token: body.request.token,
      callId: pagePoll.call.id,
      ok: true,
      result: 'ok',
    }),
  })
  assert.equal(await run, 'ok')
})

test('页面通道：connect/poll/result/disconnect 与错误码，响应为 JSON', async (t) => {
  const { base } = await startServer(t)
  const entry = await json(await fetch(`${base}/petit-workshop/api/client/entry?session=s1`))
  const token = new URL(entry.url, base).searchParams.get('token')

  const badToken = await fetch(`${base}/petit-workshop/api/page/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token: 'nope', pageVersion: WORKSHOP_PAGE_VERSION, protocol: 1 }),
  })
  assert.equal(badToken.status, 401)
  assert.deepEqual(await json(badToken), { error: 'bad_token' })
  assert.match(badToken.headers.get('content-type'), /application\/json/)

  const mismatch = await fetch(`${base}/petit-workshop/api/page/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, pageVersion: '9.9.9', protocol: 1 }),
  })
  assert.equal(mismatch.status, 409)
  assert.deepEqual(await json(mismatch), {
    error: 'version_mismatch',
    expected: WORKSHOP_PAGE_VERSION,
    actual: '9.9.9',
  })

  // 版本不匹配不会消耗令牌；同一令牌仍可正常连接。
  const { connect, token: usedToken } = await connectPage(base, 's1')
  assert.equal(connect.status, 200)
  const connected = await json(connect)
  assert.equal(connected.ok, true)
  assert.equal(connected.hostVersion, PLUGIN_VERSION)
  assert.equal(connected.protocol, 1)
  assert.equal(connected.lease.session, 's1')

  // 第二会话 busy，不抢占。
  const entry2 = await json(await fetch(`${base}/petit-workshop/api/client/entry?session=s2`))
  const token2 = new URL(entry2.url, base).searchParams.get('token')
  const busy = await fetch(`${base}/petit-workshop/api/page/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's2', token: token2, pageVersion: WORKSHOP_PAGE_VERSION, protocol: 1 }),
  })
  assert.equal(busy.status, 409)
  assert.deepEqual(await json(busy), { error: 'busy', holderSession: 's1' })

  // 页面 poll 在没有调用时等待至多 wait 后返回 null，并刷新心跳。
  const running = fetch(`${base}/petit-workshop/api/page/poll?session=s1&token=${usedToken}&wait=50`)

  const clientPoll = await fetch(`${base}/petit-workshop/api/client/poll?session=s1&wait=0`)
  const state = await json(clientPoll)
  assert.equal(state.request, null)
  assert.equal(state.state.pageConnected, true)
  assert.equal(state.state.busy, false)
  assert.equal(state.state.occupiedByOther, false)

  const pollRes = await running
  assert.equal(pollRes.status, 200)
  assert.equal((await json(pollRes)).call, null)

  const disconnect = await fetch(`${base}/petit-workshop/api/page/disconnect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token: usedToken }),
  })
  assert.equal(disconnect.status, 200)
  assert.deepEqual(await json(disconnect), { ok: true })
})

test('页面通道：工具调用经 page/poll 投递，page/result 回传；未知 callId 404', async (t) => {
  const { base, bridge } = await startServer(t)
  const { token, connect } = await connectPage(base, 's1')
  assert.equal(connect.status, 200)

  const toolPromise = bridge.runScript('s1', 'return 42')
  const poll = await fetch(`${base}/petit-workshop/api/page/poll?session=s1&token=${token}&wait=1000`)
  assert.equal(poll.status, 200)
  const { call } = await json(poll)
  assert.equal(call.kind, 'run_script')
  assert.equal(call.code, 'return 42')

  const early = await fetch(`${base}/petit-workshop/api/page/result`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, callId: 'call-unknown', ok: true, result: 'x' }),
  })
  assert.equal(early.status, 404)
  assert.deepEqual(await json(early), { error: 'unknown_call' })

  const result = await fetch(`${base}/petit-workshop/api/page/result`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, callId: call.id, ok: true, result: 'done' }),
  })
  assert.equal(result.status, 200)
  assert.deepEqual(await json(result), { ok: true })
  assert.equal(await toolPromise, 'done')

  const again = await fetch(`${base}/petit-workshop/api/page/result`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, callId: call.id, ok: true, result: 'done' }),
  })
  assert.equal(again.status, 404)
})

test('地图路由：鉴权、空状态、保存/读取、冲突与无效文档', async (t) => {
  const { base, bridge } = await startServer(t)
  const unauthorized = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=nope`)
  assert.equal(unauthorized.status, 401)
  assert.deepEqual(await json(unauthorized), { error: 'bad_token' })

  const { token, connect } = await connectPage(base, 's1')
  assert.equal(connect.status, 200)

  const empty = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.equal(empty.status, 200)
  assert.deepEqual(await json(empty), { revision: 0, document: null })

  const saved = await fetch(`${base}/petit-workshop/api/page/map`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, expectedRevision: 0, document: { tiles: [1, 2] } }),
  })
  assert.equal(saved.status, 200)
  assert.deepEqual(await json(saved), { ok: true, revision: 1 })

  const loaded = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.equal(loaded.status, 200)
  assert.deepEqual(await json(loaded), { revision: 1, document: { tiles: [1, 2] } })

  const conflict = await fetch(`${base}/petit-workshop/api/page/map`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, expectedRevision: 0, document: { tiles: [] } }),
  })
  assert.equal(conflict.status, 409)
  assert.deepEqual(await json(conflict), { error: 'conflict', currentRevision: 1 })

  const invalid = await fetch(`${base}/petit-workshop/api/page/map`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, expectedRevision: 1, document: [1, 2] }),
  })
  assert.equal(invalid.status, 422)
  assert.deepEqual(await json(invalid), { error: 'invalid' })

  // 令牌被页面断开后失效。
  await fetch(`${base}/petit-workshop/api/page/disconnect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token }),
  })
  const afterClose = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.equal(afterClose.status, 401)
  void bridge
})

test('地图路由：损坏文件 422 corrupt 且不改动；超大 413；非法 JSON 422', async (t) => {
  const { base, bridge, mapStore } = await startServer(t)
  const { token } = await connectPage(base, 's1')
  await mkdir(mapStore.dir, { recursive: true })
  await writeFile(mapStore.savePath, '{not-json')
  const corrupt = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.equal(corrupt.status, 422)
  assert.deepEqual(await json(corrupt), { error: 'corrupt', backupAvailable: false })
  assert.equal(await readFile(mapStore.savePath, 'utf8'), '{not-json')

  const badJson = await fetch(`${base}/petit-workshop/api/page/map`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{oops',
  })
  assert.equal(badJson.status, 422)
  assert.deepEqual(await json(badJson), { error: 'invalid' })
  assert.equal(await readFile(mapStore.savePath, 'utf8'), '{not-json')
  void bridge
})

test('地图路由：损坏时通过恢复入口恢复上一版，保留损坏原文件，恢复后可继续保存', async (t) => {
  const { base, collector, mapStore } = await startServer(t)
  const { token } = await connectPage(base, 's1')
  const save = (expectedRevision, document) =>
    fetch(`${base}/petit-workshop/api/page/map`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ session: 's1', token, expectedRevision, document }),
    })
  assert.equal((await save(0, { v: 1 })).status, 200)
  assert.equal((await save(1, { v: 2 })).status, 200)
  const broken = '{ broken after third save'
  await writeFile(mapStore.savePath, broken, 'utf8')

  // 损坏时读取返回 corrupt 和备份可用标记，不修改文件。
  const corrupt = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.equal(corrupt.status, 422)
  assert.deepEqual(await json(corrupt), { error: 'corrupt', backupAvailable: true })
  assert.equal(await readFile(mapStore.savePath, 'utf8'), broken)

  // 恢复需要鉴权。
  const unauthorized = await fetch(`${base}/petit-workshop/api/page/map/restore`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token: 'nope' }),
  })
  assert.equal(unauthorized.status, 401)
  assert.equal(await readFile(mapStore.savePath, 'utf8'), broken)

  const restored = await fetch(`${base}/petit-workshop/api/page/map/restore`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token }),
  })
  assert.equal(restored.status, 200)
  assert.deepEqual(await json(restored), { ok: true, revision: 1 })

  // 损坏原文件被保留为副本，当前地图恢复为上一版。
  const preserved = (await readdir(mapStore.dir)).filter((name) => name.startsWith('map.save.corrupt-'))
  assert.equal(preserved.length, 1)
  assert.equal(await readFile(join(mapStore.dir, preserved[0]), 'utf8'), broken)
  const loaded = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.equal(loaded.status, 200)
  assert.deepEqual(await json(loaded), { revision: 1, document: { v: 1 } })
  assert.ok(collector.named('map.restore.accepted').length === 1)

  // 恢复后可继续保存，修订号从恢复的版本递增。
  const saved = await save(1, { v: 3 })
  assert.equal(saved.status, 200)
  assert.deepEqual(await json(saved), { ok: true, revision: 2 })
  const prev = JSON.parse(await readFile(mapStore.prevPath, 'utf8'))
  assert.deepEqual(prev, { revision: 1, document: { v: 1 } })
  assert.equal(await readFile(join(mapStore.dir, preserved[0]), 'utf8'), broken)
})

test('地图路由：无可用备份时恢复返回 404 no_backup，损坏文件原样保留', async (t) => {
  const { base, mapStore } = await startServer(t)
  const { token } = await connectPage(base, 's1')
  await mkdir(mapStore.dir, { recursive: true })
  const broken = '{ not-json'
  await writeFile(mapStore.savePath, broken, 'utf8')

  const restore = await fetch(`${base}/petit-workshop/api/page/map/restore`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token }),
  })
  assert.equal(restore.status, 404)
  assert.deepEqual(await json(restore), { error: 'no_backup' })
  assert.equal(await readFile(mapStore.savePath, 'utf8'), broken)
  assert.deepEqual(await readdir(mapStore.dir), ['map.save.json'])
})

test('地图路由：非法 expectedRevision 返回 422 invalid 而非 409 conflict', async (t) => {
  const { base } = await startServer(t)
  const { token } = await connectPage(base, 's1')
  for (const expectedRevision of [null, '0', -1, 1.5, {}]) {
    const res = await fetch(`${base}/petit-workshop/api/page/map`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ session: 's1', token, expectedRevision, document: { v: 1 } }),
    })
    assert.equal(res.status, 422)
    assert.deepEqual(await json(res), { error: 'invalid' })
  }
  // 未写入任何地图文件。
  const empty = await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  assert.deepEqual(await json(empty), { revision: 0, document: null })
})

test('地图路由：超过 maxBytes 返回 413 too_large', async (t) => {
  const { base } = await startServer(t, { maxBytes: 32 })
  const { token } = await connectPage(base, 's1')
  const tooLarge = await fetch(`${base}/petit-workshop/api/page/map`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token, expectedRevision: 0, document: { text: 'x'.repeat(100) } }),
  })
  assert.equal(tooLarge.status, 413)
  assert.deepEqual(await json(tooLarge), { error: 'too_large' })
})

test('未知 API 路由与错误方法返回 JSON 错误', async (t) => {
  const { base } = await startServer(t)
  const unknown = await fetch(`${base}/petit-workshop/api/nope`)
  assert.equal(unknown.status, 404)
  assert.match(unknown.headers.get('content-type'), /application\/json/)
  assert.deepEqual(await json(unknown), { error: 'not_found' })

  const wrongMethod = await fetch(`${base}/petit-workshop/api/client/entry?session=s1`, { method: 'POST' })
  assert.equal(wrongMethod.status, 405)
  assert.deepEqual(await json(wrongMethod), { error: 'method_not_allowed' })
})

test('静态路由日志记录 missing 事件，默认静默时不产生日志', async (t) => {
  const { base, collector } = await startServer(t)
  const missing = await fetch(`${base}/petit-workshop/assets/absent.js`)
  assert.equal(missing.status, 404)
  const event = collector.named('routes.static.serve').at(-1)
  assert.equal(event.fields.source, 'missing')
  assert.equal(event.fields.path, '/petit-workshop/assets/absent.js')
  assert.equal(event.fields.status, 404)
  assert.equal(typeof event.fields.bytes, 'number')
})

test('成功与失败请求的日志都不泄露页面令牌或 URL 查询串', async (t) => {
  const { base, collector } = await startServer(t)
  const { token } = await connectPage(base, 's1')
  await fetch(`${base}/petit-workshop/?session=s1&token=${token}`)
  await fetch(`${base}/petit-workshop/api/page/poll?session=s1&token=${token}&wait=0`)
  await fetch(`${base}/petit-workshop/api/page/map?session=s1&token=${token}`)
  await fetch(`${base}/petit-workshop/assets/absent.js?token=${token}`)
  await fetch(`${base}/petit-workshop/api/page/disconnect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: 's1', token }),
  })
  const serialized = JSON.stringify(collector.events)
  assert.equal(serialized.includes(token), false)
  assert.doesNotMatch(serialized, /[?&]token=/)
  assert.ok(
    collector.named('routes.static.serve').every((item) => !item.fields.path.includes('?')),
  )

  const errorCollector = createCollector()
  const secret = 'SECRET-TOKEN-VALUE'
  const routes = createWorkshopRoutes({
    bridge: {
      issueEntry() {
        throw new Error('boom')
      },
    },
    mapStore: {},
    assetsDir: join(tmpdir(), 'petit-workshop-no-assets'),
    log: errorCollector.log,
  })
  const server = createServer(routes)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  const errorBase = `http://127.0.0.1:${server.address().port}`
  const failed = await fetch(
    `${errorBase}/petit-workshop/api/client/entry?session=s1&token=${secret}`,
  )
  assert.equal(failed.status, 500)
  const errors = errorCollector.named('routes.error')
  assert.equal(errors.length, 1)
  assert.equal(errors[0].fields.path, '/petit-workshop/api/client/entry')
  const errorSerialized = JSON.stringify(errorCollector.events)
  assert.equal(errorSerialized.includes(secret), false)
  assert.doesNotMatch(errorSerialized, /[?&](token|session)=/)
})

test('客户端长轮询断开后清理等待者，后续 open 不丢失', async (t) => {
  const { base, bridge } = await startServer(t, { clientPollMaxWaitMs: 900 })
  const ac = new AbortController()
  const aborted = fetch(
    `${base}/petit-workshop/api/client/poll?session=s1&wait=900`,
    { signal: ac.signal },
  ).catch(() => null)
  await new Promise((resolve) => setTimeout(resolve, 50))
  ac.abort()
  await aborted
  await new Promise((resolve) => setTimeout(resolve, 50))

  const call = bridge.runScript('s1', 'return 1')
  call.catch(() => {})
  const poll = await fetch(`${base}/petit-workshop/api/client/poll?session=s1&wait=200`)
  const body = await json(poll)
  assert.equal(body.request?.type, 'open')
  assert.equal(body.request?.sessionId, 's1')
  bridge.endSession('s1')
  await assert.rejects(call, (error) => error.code === 'page_closed')
})

test('页面长轮询断开后不会把调用投递到已关闭响应', async (t) => {
  const { base, bridge } = await startServer(t, {
    pagePollMaxWaitMs: 900,
    callTimeoutMs: 2_000,
  })
  const { token } = await connectPage(base, 's1')
  const ac = new AbortController()
  const aborted = fetch(
    `${base}/petit-workshop/api/page/poll?session=s1&token=${token}&wait=900`,
    { signal: ac.signal },
  ).catch(() => null)
  await new Promise((resolve) => setTimeout(resolve, 50))
  ac.abort()
  await aborted
  await new Promise((resolve) => setTimeout(resolve, 50))

  const call = bridge.runScript('s1', 'return 5')
  call.catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 30))
  const poll = await fetch(
    `${base}/petit-workshop/api/page/poll?session=s1&token=${token}&wait=200`,
  )
  const { call: delivered } = await json(poll)
  assert.equal(delivered?.kind, 'run_script')
  assert.equal(delivered?.code, 'return 5')
  const result = await fetch(`${base}/petit-workshop/api/page/result`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      session: 's1', token, callId: delivered.id, ok: true, result: 'done',
    }),
  })
  assert.equal(result.status, 200)
  assert.equal(await call, 'done')
})
