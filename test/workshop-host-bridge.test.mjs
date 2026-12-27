// 工坊桥接：会话路由、令牌、租约、长轮询、调用与日志覆盖。
// 运行：node --test test/bridge.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createWorkshopBridge, BridgeError } from '../src/workshop/bridge.js'
import { createWorkshopMapStore } from '../src/workshop/map-store.js'
import { MESSAGES, PLUGIN_VERSION } from '../src/workshop/constants.js'

function createCollector() {
  const events = []
  const at = (level) => (event, fields = {}) => events.push({ level, event, fields })
  return { events, log: { info: at('info'), warn: at('warn'), error: at('error') } }
}

function eventsNamed(collector, event) {
  return collector.events.filter((item) => item.event === event)
}

async function setup(t, overrides = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'petit-workshop-bridge-'))
  const collector = createCollector()
  const mapStore = createWorkshopMapStore({ dir, log: collector.log })
  const bridge = createWorkshopBridge({
    mapStore,
    pageVersion: '0.1.0',
    log: collector.log,
    leaseTtlMs: 300,
    connectTimeoutMs: 150,
    callTimeoutMs: 200,
    clientPollMaxWaitMs: 100,
    pagePollMaxWaitMs: 100,
    ...overrides,
  })
  t.after(async () => {
    bridge.close()
    await rm(dir, { recursive: true, force: true })
  })
  return { bridge, collector, mapStore, dir }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 15))

async function connectFresh(bridge, collector, session) {
  const { url } = bridge.issueEntry(session)
  const token = new URL(url, 'http://x').searchParams.get('token')
  const connected = bridge.pageConnect({ session, token, pageVersion: '0.1.0', protocol: 1 })
  assert.equal(connected.status, 200)
  return token
}

/** Helper: start a script call and keep it pending until page responds. */
async function openCall(bridge, session, code = 'return 1') {
  const pending = bridge.runScript(session, code)
  pending.catch(() => {})
  await flush()
  return pending
}

test('issueEntry 生成页面 URL，新令牌使同会话旧令牌失效', async (t) => {
  const { bridge } = await setup(t)
  const first = bridge.issueEntry('s1')
  assert.match(first.url, /^\/petit-workshop\/\?session=s1&token=/)
  const firstToken = new URL(first.url, 'http://x').searchParams.get('token')
  const second = bridge.issueEntry('s1')
  const secondToken = new URL(second.url, 'http://x').searchParams.get('token')
  assert.notEqual(firstToken, secondToken)

  const oldConnect = bridge.pageConnect({
    session: 's1', token: firstToken, pageVersion: '0.1.0', protocol: 1,
  })
  assert.equal(oldConnect.status, 401)
  assert.deepEqual(oldConnect.body, { error: 'bad_token' })
  const newConnect = bridge.pageConnect({
    session: 's1', token: secondToken, pageVersion: '0.1.0', protocol: 1,
  })
  assert.equal(newConnect.status, 200)
  assert.equal(newConnect.body.ok, true)
  assert.equal(newConnect.body.hostVersion, PLUGIN_VERSION)
  assert.equal(newConnect.body.protocol, 1)
  assert.equal(newConnect.body.lease.session, 's1')
  assert.ok(newConnect.body.lease.expiresAt > Date.now() - 1000)
})

test('同会话重连替换旧页面：旧 poll 返回 401 lease_lost', async (t) => {
  const { bridge, collector } = await setup(t)
  const oldToken = await connectFresh(bridge, collector, 's1')

  const newEntry = bridge.issueEntry('s1')
  const newToken = new URL(newEntry.url, 'http://x').searchParams.get('token')
  const reconnected = bridge.pageConnect({
    session: 's1', token: newToken, pageVersion: '0.1.0', protocol: 1,
  })
  assert.equal(reconnected.status, 200)

  const oldPoll = await bridge.pagePoll('s1', oldToken, 0)
  assert.equal(oldPoll.status, 401)
  assert.deepEqual(oldPoll.body, { error: 'lease_lost' })
  const newPoll = await bridge.pagePoll('s1', newToken, 0)
  assert.equal(newPoll.status, 200)

  const disconnects = eventsNamed(collector, 'bridge.page.disconnect')
  assert.ok(disconnects.some((item) => item.fields.reason === 'replaced'))
  const released = eventsNamed(collector, 'bridge.lease.released')
  assert.ok(released.some((item) => item.fields.sessionId === 's1'))
  assert.ok(eventsNamed(collector, 'bridge.lease.acquired').length >= 2)
})

test('令牌被首次 connect 消费，不能再次 connect', async (t) => {
  const { bridge, collector } = await setup(t)
  const token = await connectFresh(bridge, collector, 's1')
  const again = bridge.pageConnect({ session: 's1', token, pageVersion: '0.1.0', protocol: 1 })
  assert.equal(again.status, 401)
  assert.deepEqual(again.body, { error: 'bad_token' })
})

test('第二会话的页面在租约存活时收到 409 busy 且不抢占', async (t) => {
  const { bridge, collector } = await setup(t)
  const ownerToken = await connectFresh(bridge, collector, 's1')
  const entry = bridge.issueEntry('s2')
  const token = new URL(entry.url, 'http://x').searchParams.get('token')
  const busy = bridge.pageConnect({ session: 's2', token, pageVersion: '0.1.0', protocol: 1 })
  assert.equal(busy.status, 409)
  assert.deepEqual(busy.body, { error: 'busy', holderSession: 's1' })

  // s1 仍持有租约。
  assert.equal((await bridge.pagePoll('s1', ownerToken, 0)).status, 200)
  const rejected = eventsNamed(collector, 'bridge.page.connect.rejected')
  assert.ok(rejected.some((item) => item.fields.reason === 'busy'))
  const connects = eventsNamed(collector, 'bridge.page.connect')
  assert.ok(connects.some((item) => item.fields.accepted === false && item.fields.sessionId === 's2'))
})

test('版本或协议不匹配返回 409 version_mismatch 并记录拒绝', async (t) => {
  const { bridge, collector } = await setup(t)
  const entry = bridge.issueEntry('s1')
  const token = new URL(entry.url, 'http://x').searchParams.get('token')
  const mismatch = bridge.pageConnect({
    session: 's1', token, pageVersion: '9.9.9', protocol: 1,
  })
  assert.equal(mismatch.status, 409)
  assert.deepEqual(mismatch.body, { error: 'version_mismatch', expected: '0.1.0', actual: '9.9.9' })

  const entry2 = bridge.issueEntry('s1')
  const token2 = new URL(entry2.url, 'http://x').searchParams.get('token')
  const proto = bridge.pageConnect({ session: 's1', token: token2, pageVersion: '0.1.0', protocol: 2 })
  assert.equal(proto.status, 409)
  assert.deepEqual(proto.body, { error: 'version_mismatch', expected: 1, actual: 2 })

  const rejected = eventsNamed(collector, 'bridge.page.connect.rejected')
  assert.ok(rejected.filter((item) => item.fields.reason === 'version_mismatch').length >= 2)
})

test('ensureOpen：未连接时向客户端投递一次 open（含 url+token），页面连接后继续', async (t) => {
  const { bridge, collector } = await setup(t)
  const pollPromise = bridge.clientPoll('s1', 100)
  const callPromise = openCall(bridge, 's1', 'return 42')

  const firstPoll = await pollPromise
  assert.equal(firstPoll.request?.type, 'open')
  assert.equal(firstPoll.request?.sessionId, 's1')
  assert.match(firstPoll.request?.url ?? '', /^\/petit-workshop\/\?session=s1&token=/)
  assert.ok(typeof firstPoll.request?.token === 'string' && firstPoll.request.token.length > 0)
  assert.deepEqual(firstPoll.state, { pageConnected: false, busy: true, occupiedByOther: false })

  // open 是一次性的：再次 poll（无新请求）在等待期内不会重复投递。
  const secondWait = bridge.clientPoll('s1', 20)
  const token = firstPoll.request.token
  const connected = bridge.pageConnect({ session: 's1', token, pageVersion: '0.1.0', protocol: 1 })
  assert.equal(connected.status, 200)
  const secondPoll = await secondWait
  assert.equal(secondPoll.request, null)
  assert.equal(secondPoll.state.pageConnected, true)

  // 页面 poll 收到 run_script 调用。
  const pagePoll = await bridge.pagePoll('s1', token, 100)
  assert.equal(pagePoll.status, 200)
  assert.equal(pagePoll.body.call?.kind, 'run_script')
  assert.equal(pagePoll.body.call?.code, 'return 42')
  assert.ok(typeof pagePoll.body.call?.id === 'string')
  const callId = pagePoll.body.call.id

  const result = bridge.pageResult({
    session: 's1', token, callId, ok: true, result: '42',
  })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { ok: true })
  assert.equal(await callPromise, '42')

  // 已连接时后续调用只发 focus（合并），不再发 open。
  const focusPromise = bridge.clientPoll('s1', 100)
  const secondCall = openCall(bridge, 's1', 'return 2')
  const focus = await focusPromise
  assert.equal(focus.request?.type, 'focus')
  assert.equal(focus.request?.sessionId, 's1')
  // focus 只把已连接的页面带到前台，绝不再下发 active token 的 url/token。
  assert.equal('url' in focus.request, false)
  assert.equal('token' in focus.request, false)
  const nextPagePoll = await bridge.pagePoll('s1', token, 100)
  bridge.pageResult({
    session: 's1', token, callId: nextPagePoll.body.call.id, ok: true, result: '2',
  })
  assert.equal(await secondCall, '2')

  // 日志：open 请求不包含 token/url；焦点日志；连接与调用日志。
  const openLog = eventsNamed(collector, 'bridge.ensure.open.requested')[0]
  assert.deepEqual(openLog.fields, { sessionId: 's1', timeoutMs: 150 })
  assert.equal('token' in openLog.fields, false)
  assert.equal('url' in openLog.fields, false)
  const focusLog = eventsNamed(collector, 'bridge.ensure.focus.sent')[0]
  assert.equal(focusLog.fields.pageConnected, true)
  assert.equal(eventsNamed(collector, 'bridge.ensure.connected')[0].fields.sessionId, 's1')
  assert.ok(eventsNamed(collector, 'bridge.call.delivered').length === 2)
  assert.ok(eventsNamed(collector, 'bridge.call.completed').length === 2)
  const start = eventsNamed(collector, 'bridge.tool.call.start')[0]
  assert.deepEqual(start.fields, {
    sessionId: 's1', tool: 'run_script', callId: eventsNamed(collector, 'bridge.call.completed')[0].fields.callId, codeLength: 9,
  })
  // 日志中绝不出现 token 或脚本源码。
  const exported = JSON.stringify(collector.events)
  assert.equal(exported.includes(token), false)
  assert.equal(exported.includes('return 42'), false)
})

test('焦点请求合并：连续多次 ensureOpen 只产生一次 focus', async (t) => {
  const { bridge, collector } = await setup(t)
  const token = await connectFresh(bridge, collector, 's1')
  // 让一次调用进入 in-flight 后，第二个调用会被 busy 拒绝，因此不能直接并行。
  // 这里用两次单独调用，但客户端在第一次 poll 前不会消费 focus：直接连续触发两个 ensureOpen。
  const first = bridge.ensureOpen('s1')
  const second = bridge.ensureOpen('s1')
  await Promise.all([first, second])
  const poll = await bridge.clientPoll('s1', 0)
  assert.equal(poll.request?.type, 'focus')
  const again = await bridge.clientPoll('s1', 0)
  assert.equal(again.request, null)
  const focusLogs = eventsNamed(collector, 'bridge.ensure.focus.sent')
  assert.equal(focusLogs.length, 2)
  assert.ok(focusLogs.every((item) => item.fields.pageConnected === true))
  // 清理租约定时器
  assert.equal(bridge.pageDisconnect({ session: 's1', token }).status, 200)
})

test('focus 请求不含 url/token，不替换租约也不打断在途调用', async (t) => {
  const { bridge, collector } = await setup(t)
  const token = await connectFresh(bridge, collector, 's1')

  const pending = openCall(bridge, 's1', 'return 9')
  await flush()
  const focusPoll = await bridge.clientPoll('s1', 0)
  assert.equal(focusPoll.request?.type, 'focus')
  assert.equal(focusPoll.request?.sessionId, 's1')
  assert.equal('url' in focusPoll.request, false)
  assert.equal('token' in focusPoll.request, false)
  assert.deepEqual(focusPoll.state, { pageConnected: true, busy: true, occupiedByOther: false })

  // 原页面仍持有租约，在途调用照常送达并完成。
  const pagePoll = await bridge.pagePoll('s1', token, 100)
  assert.equal(pagePoll.status, 200)
  assert.equal(pagePoll.body.call?.code, 'return 9')
  const result = bridge.pageResult({
    session: 's1', token, callId: pagePoll.body.call.id, ok: true, result: '9',
  })
  assert.equal(result.status, 200)
  assert.equal(await pending, '9')

  // 没有 releaseLease('replaced')，原 token 仍可正常断开。
  assert.ok(!eventsNamed(collector, 'bridge.page.disconnect').some((item) => item.fields.reason === 'replaced'))
  assert.equal(bridge.pageDisconnect({ session: 's1', token }).status, 200)
})

test('等待页面连接：页面出现前 ensureOpen 挂起，连接后 resolve', async (t) => {
  const { bridge, collector } = await setup(t)
  const started = Date.now()
  const ensure = bridge.ensureOpen('s1')
  await flush()
  const entryPoll = await bridge.clientPoll('s1', 0)
  assert.equal(entryPoll.request?.type, 'open')
  bridge.pageConnect({
    session: 's1',
    token: entryPoll.request.token,
    pageVersion: '0.1.0',
    protocol: 1,
  })
  await ensure
  assert.ok(Date.now() - started >= 0)
  const connected = eventsNamed(collector, 'bridge.ensure.connected')[0]
  assert.equal(connected.fields.sessionId, 's1')
  assert.ok(typeof connected.fields.waitMs === 'number')
})

test('首连超时：ensureOpen 报未就绪错误并清理连接等待，后续 connect 不挂起', async (t) => {
  const { bridge, collector } = await setup(t, { connectTimeoutMs: 40 })
  await assert.rejects(bridge.ensureOpen('s1'), (error) => {
    assert.ok(error instanceof BridgeError)
    assert.equal(error.code, 'connect_timeout')
    assert.equal(error.message, MESSAGES.notReady)
    return true
  })
  const failed = eventsNamed(collector, 'bridge.ensure.failed')
  assert.ok(failed.some((item) =>
    item.fields.sessionId === 's1' && item.fields.stage === 'connect' && item.fields.errorCode === 'connect_timeout'))
})

test('其他会话占用租约时 ensureOpen 立即报占用错误', async (t) => {
  const { bridge, collector } = await setup(t)
  await connectFresh(bridge, collector, 'owner')
  const started = Date.now()
  await assert.rejects(bridge.ensureOpen('s2'), (error) => {
    assert.equal(error.code, 'occupied')
    assert.equal(error.message, MESSAGES.occupied)
    return true
  })
  assert.ok(Date.now() - started < 100)
  const failed = eventsNamed(collector, 'bridge.ensure.failed')
  assert.ok(failed.some((item) => item.fields.stage === 'occupied' && item.fields.errorCode === 'occupied'))
})

test('同会话并发调用立即拒绝 busy，并记录 inFlightCallId', async (t) => {
  const { bridge, collector } = await setup(t)
  const first = bridge.runScript('s1', 'first')
  first.catch(() => {})
  await flush()
  // 首次调用正在等待页面打开/连接，仍属于 in-flight。
  const second = bridge.runScript('s1', 'second')
  await assert.rejects(second, (error) => {
    assert.ok(error instanceof BridgeError)
    assert.equal(error.code, 'busy')
    assert.equal(error.message, MESSAGES.busy)
    return true
  })
  const rejected = eventsNamed(collector, 'bridge.call.rejected_busy')[0]
  assert.ok(rejected)
  assert.equal(rejected.fields.sessionId, 's1')
  assert.ok(typeof rejected.fields.inFlightCallId === 'string')
  const busyFail = eventsNamed(collector, 'bridge.ensure.failed')
    .find((item) => item.fields.stage === 'busy')
  assert.ok(busyFail)
  assert.equal(busyFail.fields.errorCode, 'busy')
  // 清理：取消首个调用
  const poll = await bridge.clientPoll('s1', 0)
  if (poll.request?.type === 'open') {
    const token = poll.request.token
    bridge.pageConnect({ session: 's1', token, pageVersion: '0.1.0', protocol: 1 })
    const pagePoll = await bridge.pagePoll('s1', token, 50)
    if (pagePoll.body.call) {
      bridge.pageResult({ session: 's1', token, callId: pagePoll.body.call.id, ok: true, result: 'x' })
    }
    assert.equal(await first, 'x')
  } else {
    // 若 open 尚未消费则取消
    await new Promise((resolve) => setTimeout(resolve, 200))
    await first.catch(() => {})
  }
})

test('页面断开使挂起调用失败 page_closed，释放租约并使令牌失效', async (t) => {
  const { bridge, collector } = await setup(t)
  const token = await connectFresh(bridge, collector, 's1')
  const callPromise = openCall(bridge, 's1', 'return 1')
  const pagePoll = await bridge.pagePoll('s1', token, 50)
  assert.ok(pagePoll.body.call)
  const disconnected = bridge.pageDisconnect({ session: 's1', token })
  assert.equal(disconnected.status, 200)
  assert.deepEqual(disconnected.body, { ok: true })
  await assert.rejects(callPromise, (error) => {
    assert.equal(error.code, 'page_closed')
    assert.equal(error.message, MESSAGES.pageClosed)
    return true
  })
  const after = await bridge.pagePoll('s1', token, 0)
  assert.equal(after.status, 401)
  assert.deepEqual(after.body, { error: 'bad_token' })
  const pageDisconnect = eventsNamed(collector, 'bridge.page.disconnect')[0]
  assert.equal(pageDisconnect.fields.reason, 'client')
  assert.equal(pageDisconnect.fields.pendingCallFailed, true)
  assert.ok(eventsNamed(collector, 'bridge.lease.released').some((item) => item.fields.sessionId === 's1'))
})

test('租约心跳：poll 刷新租约，空闲超时后释放并记录 lease_timeout', async (t) => {
  const { bridge, collector } = await setup(t, { leaseTtlMs: 60, pagePollMaxWaitMs: 30 })
  const token = await connectFresh(bridge, collector, 's1')
  for (let index = 0; index < 3; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20))
    const poll = await bridge.pagePoll('s1', token, 0)
    assert.equal(poll.status, 200)
  }
  assert.equal(bridge.isConnected('s1'), true)
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(bridge.isConnected('s1'), false)
  const timeouts = eventsNamed(collector, 'bridge.page.disconnect')
    .filter((item) => item.fields.reason === 'lease_timeout')
  assert.ok(timeouts.length >= 1)
  assert.equal(timeouts[0].fields.sessionId, 's1')
  assert.ok(eventsNamed(collector, 'bridge.lease.released').some((item) => item.fields.reason === 'lease_timeout'))
  assert.equal((await bridge.pagePoll('s1', token, 0)).status, 401)
})

test('租约超时使挂起调用失败页关闭', async (t) => {
  const { bridge, collector } = await setup(t, { leaseTtlMs: 80, pagePollMaxWaitMs: 30 })
  const token = await connectFresh(bridge, collector, 's1')
  const callPromise = bridge.runScript('s1', 'slow')
  callPromise.catch(() => {})
  await flush()
  await bridge.pagePoll('s1', token, 50)
  await assert.rejects(callPromise, (error) => {
    assert.equal(error.code, 'page_closed')
    return true
  })
  const failed = eventsNamed(collector, 'bridge.ensure.failed')
  assert.ok(failed.some((item) => item.fields.stage === 'call' && item.fields.errorCode === 'page_closed'))
})

test('版本不匹配的 page/connect 拒绝会立即让等待中的 ensureOpen 失败', async (t) => {
  const { bridge, collector } = await setup(t, { connectTimeoutMs: 500 })
  const pending = bridge.ensureOpen('s1')
  pending.catch(() => {})
  await flush()
  // 客户端拿到 open 请求和令牌，用错误版本连接。
  const poll = await bridge.clientPoll('s1', 0)
  const token = poll.request.token
  const rejected = bridge.pageConnect({ session: 's1', token, pageVersion: '0.0.1', protocol: 1 })
  assert.equal(rejected.status, 409)
  await assert.rejects(pending, (error) => {
    assert.equal(error.message, MESSAGES.versionMismatch)
    return true
  })
  const failed = eventsNamed(collector, 'bridge.ensure.failed')
  assert.ok(failed.some((item) => item.fields.stage === 'connect' && item.fields.errorCode === 'version_mismatch'))
})

test('脚本 ok:false：script_timeout 映射 20 秒超时提示，其他错误带失败前缀', async (t) => {
  const { bridge, collector } = await setup(t)
  const token = await connectFresh(bridge, collector, 's1')

  const timeoutCall = openCall(bridge, 's1', 'while(true){}')
  const pagePoll1 = await bridge.pagePoll('s1', token, 50)
  bridge.pageResult({
    session: 's1', token, callId: pagePoll1.body.call.id, ok: false, error: 'script_timeout',
  })
  await assert.rejects(timeoutCall, (error) => {
    assert.equal(error.code, 'script_timeout')
    assert.equal(error.message, MESSAGES.scriptTimeout)
    return true
  })

  const failedCall = openCall(bridge, 's1', 'throw new Error("boom")')
  const pagePoll2 = await bridge.pagePoll('s1', token, 50)
  bridge.pageResult({
    session: 's1', token, callId: pagePoll2.body.call.id, ok: false, error: 'boom',
  })
  await assert.rejects(failedCall, (error) => {
    assert.equal(error.code, 'script_failed')
    assert.equal(error.message, `${MESSAGES.scriptFailedPrefix}boom`)
    return true
  })

  const completed = eventsNamed(collector, 'bridge.call.completed')
  assert.equal(completed.length, 2)
  assert.equal(completed[0].fields.ok, false)
  assert.equal(typeof completed[0].fields.durationMs, 'number')
  assert.equal(typeof completed[0].fields.resultLength, 'number')
})

test('guide 调用经页面返回字符串；结果已超时的 callId 返回 unknown_call', async (t) => {
  const { bridge, collector } = await setup(t, { callTimeoutMs: 60 })
  const token = await connectFresh(bridge, collector, 's1')

  const guidePromise = bridge.guide('s1', 'rules')
  const poll = await bridge.pagePoll('s1', token, 50)
  assert.equal(poll.body.call?.kind, 'guide')
  assert.equal(poll.body.call?.section, 'rules')
  const delivered = eventsNamed(collector, 'bridge.call.delivered')[0]
  assert.equal(delivered.fields.kind, 'guide')
  bridge.pageResult({
    session: 's1', token, callId: poll.body.call.id, ok: true, result: '规则文本',
  })
  assert.equal(await guidePromise, '规则文本')

  const slow = bridge.runScript('s1', 'slow')
  slow.catch(() => {})
  await flush()
  const pagePoll = await bridge.pagePoll('s1', token, 50)
  const callId = pagePoll.body.call.id
  await assert.rejects(slow, (error) => {
    assert.equal(error.code, 'call_timeout')
    assert.equal(error.message, MESSAGES.callTimeout)
    return true
  })
  const timedOut = eventsNamed(collector, 'bridge.call.timed_out')[0]
  assert.deepEqual(timedOut.fields, { sessionId: 's1', callId, timeoutMs: 60 })
  const unknown = bridge.pageResult({
    session: 's1', token, callId, ok: true, result: 'late',
  })
  assert.equal(unknown.status, 404)
  assert.deepEqual(unknown.body, { error: 'unknown_call' })
  assert.ok(eventsNamed(collector, 'bridge.ensure.failed').some((item) =>
    item.fields.stage === 'call' && item.fields.errorCode === 'call_timeout'))
})

test('客户端轮询返回状态变化：busy 与 occupiedByOther 实时反映', async (t) => {
  const { bridge, collector } = await setup(t, { clientPollMaxWaitMs: 500 })
  const token = await connectFresh(bridge, collector, 's1')
  // 另一会话观察到占用状态。
  const occupiedPromise = bridge.clientPoll('s2', 500)
  await flush()
  const releasePromise = bridge.pageDisconnect({ session: 's1', token })
  // 状态变化（租约释放）应立即唤醒其它会话的轮询。
  assert.equal((await releasePromise).status, 200)
  const occupied = await occupiedPromise
  assert.equal(occupied.request, null)
  assert.equal(occupied.state.occupiedByOther, false)
  assert.equal(occupied.state.pageConnected, false)

  // busy：会话 s2 启动调用（进入 in-flight）期间自己的轮询状态是 busy。
  const call = bridge.runScript('s2', 'return 0')
  call.catch(() => {})
  await flush()
  const busyPoll = await bridge.clientPoll('s2', 0)
  assert.equal(busyPoll.state.busy, true)
  assert.equal(busyPoll.state.pageConnected, false)
  assert.equal(busyPoll.request?.type, 'open')
  await new Promise((resolve) => setTimeout(resolve, 250))
  await call.catch(() => {})
  bridge.close()
})

test('clientPoll 在 wait 到期且无请求时返回 null 和当前状态', async (t) => {
  const { bridge } = await setup(t, { clientPollMaxWaitMs: 40 })
  const poll = await bridge.clientPoll('nobody', 20)
  assert.equal(poll.request, null)
  assert.deepEqual(poll.state, { pageConnected: false, busy: false, occupiedByOther: false })
})

test('页面 poll 支持长轮询：调用入队时立即返回', async (t) => {
  const { bridge, collector } = await setup(t, { pagePollMaxWaitMs: 500 })
  const token = await connectFresh(bridge, collector, 's1')
  const waiting = bridge.pagePoll('s1', token, 500)
  await flush()
  const call = bridge.runScript('s1', 'x')
  call.catch(() => {})
  await flush()
  const polled = await waiting
  assert.equal(polled.status, 200)
  assert.equal(polled.body.call?.kind, 'run_script')
  assert.equal(polled.body.call?.code, 'x')
  bridge.pageResult({ session: 's1', token, callId: polled.body.call.id, ok: true, result: 'y' })
  assert.equal(await call, 'y')
})

test('页面长轮询中止：已关闭的 waiter 被清理，不会吞掉后续调用', async (t) => {
  const { bridge, collector } = await setup(t, { pagePollMaxWaitMs: 500, callTimeoutMs: 500 })
  const token = await connectFresh(bridge, collector, 's1')
  const ac = new AbortController()
  const dead = bridge.pagePoll('s1', token, 500, ac.signal)
  await flush()
  ac.abort()
  assert.equal((await dead).aborted, true)

  const call = bridge.runScript('s1', 'return 9')
  call.catch(() => {})
  await flush()
  assert.equal(eventsNamed(collector, 'bridge.call.delivered').length, 0)
  const live = await bridge.pagePoll('s1', token, 100)
  assert.equal(live.status, 200)
  assert.equal(live.body.call?.kind, 'run_script')
  assert.equal(live.body.call?.code, 'return 9')
  bridge.pageResult({
    session: 's1', token, callId: live.body.call.id, ok: true, result: 'done',
  })
  assert.equal(await call, 'done')
})

test('客户端长轮询中止：open 请求保留给后续轮询', async (t) => {
  const { bridge } = await setup(t, { clientPollMaxWaitMs: 500, connectTimeoutMs: 300 })
  const ac = new AbortController()
  const dead = bridge.clientPoll('s9', 500, ac.signal)
  await flush()
  ac.abort()
  assert.equal((await dead).aborted, true)

  const pending = bridge.runScript('s9', 'return 1')
  pending.catch(() => {})
  await flush()
  const live = await bridge.clientPoll('s9', 100)
  assert.equal(live.request?.type, 'open')
  assert.equal(live.request?.sessionId, 's9')
  bridge.endSession('s9')
  await assert.rejects(pending, (error) => error.code === 'page_closed')
})

test('调用投递会刷新租约心跳', async (t) => {
  const { bridge, collector } = await setup(t, {
    leaseTtlMs: 400,
    pagePollMaxWaitMs: 350,
    callTimeoutMs: 500,
  })
  const token = await connectFresh(bridge, collector, 's1')
  const waiting = bridge.pagePoll('s1', token, 350)
  const afterPollStart = bridge.getLease().expiresAt
  await new Promise((resolve) => setTimeout(resolve, 120))
  const call = bridge.runScript('s1', 'return 1')
  call.catch(() => {})
  const polled = await waiting
  assert.equal(polled.body.call?.kind, 'run_script')
  assert.ok(bridge.getLease().expiresAt > afterPollStart)
  bridge.pageResult({
    session: 's1', token, callId: polled.body.call.id, ok: true, result: 'ok',
  })
  assert.equal(await call, 'ok')
})

test('client/entry 对已连接会话不释放租约、不打断在途调用', async (t) => {
  const { bridge, collector } = await setup(t, { callTimeoutMs: 500 })
  const token = await connectFresh(bridge, collector, 's1')
  const call = bridge.runScript('s1', 'return 1')
  call.catch(() => {})
  await flush()

  const entry = bridge.issueEntry('s1')
  const nextToken = new URL(entry.url, 'http://x').searchParams.get('token')
  assert.notEqual(nextToken, token)
  assert.equal(bridge.getLease()?.session, 's1')
  assert.equal(bridge.pageAuth('s1', token).ok, true)
  assert.equal(eventsNamed(collector, 'bridge.ensure.failed').length, 0)

  const polled = await bridge.pagePoll('s1', token, 100)
  assert.equal(polled.body.call?.kind, 'run_script')
  bridge.pageResult({
    session: 's1', token, callId: polled.body.call.id, ok: true, result: 'still-ok',
  })
  assert.equal(await call, 'still-ok')
})

test('令牌记录有上限，清理旧记录后最新令牌仍可连接', async (t) => {
  const { bridge, collector } = await setup(t)
  const ownerToken = await connectFresh(bridge, collector, 'owner')
  let lastUrl = ''
  for (let index = 0; index < 700; index += 1) {
    lastUrl = bridge.issueEntry(`s-${index}`).url
  }
  assert.ok(bridge.tokenCount() <= 512)
  assert.equal(bridge.pageAuth('owner', ownerToken).ok, true)
  const token = new URL(lastUrl, 'http://x').searchParams.get('token')
  const connected = bridge.pageConnect({
    session: 's-699', token, pageVersion: '0.1.0', protocol: 1,
  })
  assert.equal(connected.status, 409)
  assert.equal(connected.body.error, 'busy')
  bridge.pageDisconnect({ session: 'owner', token: ownerToken })
  const connectedAgain = bridge.pageConnect({
    session: 's-699', token, pageVersion: '0.1.0', protocol: 1,
  })
  assert.equal(connectedAgain.status, 200)
})

test('endSession 使令牌失效、释放租约、失败在途调用并清理请求', async (t) => {
  const { bridge, collector } = await setup(t, { clientPollMaxWaitMs: 200, callTimeoutMs: 500 })
  const token = await connectFresh(bridge, collector, 's1')
  const call = bridge.runScript('s1', 'return 1')
  call.catch(() => {})
  await flush()

  const waiter = bridge.clientPoll('s2', 200)
  await flush()
  bridge.endSession('s2')
  assert.equal((await waiter).request, null)

  bridge.endSession('s1')
  await assert.rejects(call, (error) => {
    assert.equal(error.code, 'page_closed')
    assert.equal(error.message, MESSAGES.pageClosed)
    return true
  })
  assert.equal(bridge.getLease(), null)
  assert.equal(bridge.pageAuth('s1', token).ok, false)
  assert.equal(bridge.pageAuth('s1', token).error, 'bad_token')
  const cleared = await bridge.clientPoll('s1', 0)
  assert.equal(cleared.request, null)
  assert.equal(cleared.state.pageConnected, false)
  assert.equal(cleared.state.busy, false)
  assert.ok(eventsNamed(collector, 'bridge.lease.released').some((item) =>
    item.fields.sessionId === 's1' && item.fields.reason === 'session_end'))

  // 未连接会话的等待连接与 open 请求也会随会话结束清理。
  const pending = bridge.runScript('s3', 'return 2')
  pending.catch(() => {})
  await flush()
  bridge.endSession('s3')
  await assert.rejects(pending, (error) => error.code === 'page_closed')
  assert.equal((await bridge.clientPoll('s3', 0)).request, null)
  const fresh = bridge.issueEntry('s3')
  const freshToken = new URL(fresh.url, 'http://x').searchParams.get('token')
  assert.equal(
    bridge.pageConnect({ session: 's3', token: freshToken, pageVersion: '0.1.0', protocol: 1 }).status,
    200,
  )
})
