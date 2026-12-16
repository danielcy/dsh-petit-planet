import assert from 'node:assert/strict'
import test from 'node:test'

import { CodexBwikiSourceError, createCodexBwikiSource } from '../src/host/codex-bwiki-source.js'

const LIST_HTML = `
<table>
<tr class="divsort" data-name="小麦种子" data-param1="种子">
  <td><img src="//patchwiki.biligame.com/images/xbgd/thumb/1/2/小麦种子.png/96px-小麦种子.png"></td>
</tr>
<tr class="divsort" data-name="番茄苗" data-param1="植株">
  <td><img src="https://patchwiki.biligame.com/images/xbgd/thumb/3/4/番茄苗.png/96px-番茄苗.png"></td>
</tr>
</table>
`

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return body
    },
  }
}

function apiBody(pages) {
  return JSON.stringify({ batchcomplete: true, query: { pages } })
}

function createFakeFetch({ failApiOnce = false, block = false } = {}) {
  let apiCalls = 0
  const urls = []
  const impl = async (url) => {
    urls.push(url)
    if (block) return response(567, '<html>请求已被拦截</html>')
    if (url.includes('api.php')) {
      apiCalls += 1
      if (failApiOnce && apiCalls === 1) throw new Error('network down')
      return response(200, apiBody([
        {
          title: '小麦种子',
          pageid: 8815,
          revisions: [{
            revid: 16507,
            timestamp: '2026-12-10T09:18:25Z',
            slots: { main: { content: '{{植物\n|编号=\n|类别=种子\n|售卖=1\n}}' } },
          }],
        },
        {
          title: '番茄苗',
          missing: true,
        },
      ]))
    }
    return response(200, LIST_HTML)
  }
  return { impl, urls, apiCalls: () => apiCalls }
}

function createLogger() {
  const events = []
  const record = (level) => (event, fields) => events.push({ level, event, fields })
  return { events, info: record('info'), warn: record('warn'), error: record('error') }
}

test('fetches the member list and batches raw pages into a snapshot plus page failures', async () => {
  const fake = createFakeFetch()
  const log = createLogger()
  const source = createCodexBwikiSource({
    fetchImpl: fake.impl,
    now: () => Date.parse('2026-12-16T07:30:00.000Z'),
    delayMs: 0,
    batchSize: 1,
    log,
  })

  const snapshot = await source.fetch()
  assert.equal(snapshot.schema, 1)
  assert.equal(snapshot.fetchedAt, '2026-12-16T07:30:00.000Z')
  assert.equal(snapshot.rows.length, 2)
  assert.equal(snapshot.rows[0].title, '小麦种子')
  assert.equal(snapshot.rows[0].group, '种子')
  assert.equal(snapshot.items['小麦种子'].pageid, 8815)
  assert.equal(snapshot.items['小麦种子'].revision, 16507)
  assert.equal(snapshot.items['小麦种子'].icon, 'https://patchwiki.biligame.com/images/xbgd/thumb/1/2/小麦种子.png/96px-小麦种子.png')
  assert.equal(snapshot.failedPages.length, 1)
  assert.equal(snapshot.failedPages[0].title, '番茄苗')
  assert.equal(snapshot.failedPages[0].ok, false)
  assert.equal(snapshot.pages[0].listRow.group, '种子')
  assert.equal(snapshot.inventory.groups.length, 6)
  assert.deepEqual(snapshot.inventory.groups[0].titles, ['小麦种子', '番茄苗'])
  assert.ok(fake.urls.some((url) => url.includes('titles=') && url.includes(encodeURIComponent('小麦种子'))))
  assert.ok(log.events.some((event) => event.event === 'codex.bwiki.fetch.done' && event.fields.failed === 1))
})

test('retries a transient network failure once', async () => {
  const fake = createFakeFetch({ failApiOnce: true })
  const source = createCodexBwikiSource({
    fetchImpl: fake.impl,
    now: () => 0,
    delayMs: 0,
    retryDelayMs: 0,
    batchSize: 10,
    log: createLogger(),
  })
  const snapshot = await source.fetch()
  assert.equal(fake.apiCalls(), 2)
  assert.equal(snapshot.items['小麦种子'].revision, 16507)
})

test('reports blocked pages as blocked and an empty list as empty-list', async () => {
  const blocked = createCodexBwikiSource({
    fetchImpl: createFakeFetch({ block: true }).impl,
    now: () => 0,
    delayMs: 0,
    log: createLogger(),
  })
  await assert.rejects(
    () => blocked.fetch(),
    (error) => error instanceof CodexBwikiSourceError && error.kind === 'blocked' && error.status === 567,
  )

  const empty = createCodexBwikiSource({
    fetchImpl: async () => response(200, '<html><body>no rows</body></html>'),
    now: () => 0,
    delayMs: 0,
    log: createLogger(),
  })
  await assert.rejects(
    () => empty.fetch(),
    (error) => error instanceof CodexBwikiSourceError && error.kind === 'empty-list',
  )
})

test('malformed API JSON is surfaced as malformed', async () => {
  const source = createCodexBwikiSource({
    fetchImpl: async (url) => {
      if (url.includes('api.php')) return response(200, 'not-json')
      return response(200, LIST_HTML)
    },
    now: () => 0,
    delayMs: 0,
    log: createLogger(),
  })
  await assert.rejects(
    () => source.fetch(),
    (error) => error instanceof CodexBwikiSourceError && error.kind === 'malformed',
  )
})
