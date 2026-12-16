import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { runCodexRefresh } from '../tools/refresh-codex.mjs'

const LIST_HTML = `
<table>
<tr class="divsort" data-name="小麦种子" data-param1="种子">
  <td><img src="//patchwiki.biligame.com/images/xbgd/thumb/1/2/小麦种子.png/96px-小麦种子.png"></td>
</tr>
</table>
`

const RAW_PAGE = '{{植物\n|编号=\n|类别=种子\n|类型=种子\n|描述=埋到土中能种出小麦。\n|售价=1\n|成熟周期=2天\n}}'

const gameFiles = {
  'gardening.json': {
    crops: [
      {
        seedId: 30212,
        seedName: '小麦种子',
        days: 1,
        sprout: '小麦苗',
        stageIds: [50154],
        variants: [],
      },
    ],
    chains: [],
    flowers: [],
    fertilizers: [],
    gathering: [],
  },
  'materials.json': {},
  'meta.json': { dataVersion: { id: 'test-version' } },
  'codex.json': {},
}

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return body
    },
  }
}

function fakeFetch({ blocked = false } = {}) {
  const calls = []
  const impl = async (url) => {
    calls.push(url)
    if (blocked) return response(567, '<html>请求已被拦截</html>')
    if (url.includes('api.php')) {
      if (url.includes('list=categorymembers')) {
        return response(200, JSON.stringify({
          query: { categorymembers: [{ ns: 0, title: '小麦种子' }] },
        }))
      }
      return response(200, JSON.stringify({
        query: {
          pages: [
            {
              title: '小麦种子',
              pageid: 8815,
              revisions: [
                {
                  revid: 16507,
                  timestamp: '2026-12-10T09:18:25Z',
                  slots: { main: { content: RAW_PAGE } },
                },
              ],
            },
          ],
        },
      }))
    }
    if (url.includes('raw.githubusercontent.com')) {
      const file = Object.keys(gameFiles).find((name) => url.endsWith(name))
      return response(200, JSON.stringify(gameFiles[file]))
    }
    return response(200, LIST_HTML)
  }
  return { impl, calls }
}

const silent = { info() {}, warn() {}, error() {} }

async function tempPaths(t) {
  const dir = await mkdtemp(join(tmpdir(), 'codex-refresh-script-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return {
    dir,
    bwikiFile: join(dir, 'bwiki', 'planting-materials.json'),
    gameDir: join(dir, 'game'),
  }
}

test('manual refresh writes source snapshots and invokes the build', async (t) => {
  const paths = await tempPaths(t)
  const calls = []
  const fake = fakeFetch()
  const logs = []

  const result = await runCodexRefresh({
    fetchImpl: fake.impl,
    now: () => Date.parse('2026-12-16T08:20:00.000Z'),
    bwikiFile: paths.bwikiFile,
    gameDir: paths.gameDir,
    runBuild: async () => {
      calls.push('build')
    },
    log: { info: (line) => logs.push(line), warn: (line) => logs.push(line), error: (line) => logs.push(line) },
    sourceLogger: silent,
  })

  assert.deepEqual(calls, ['build'])
  assert.equal(result.rows, 1)
  assert.equal(result.bwikiFetchedAt, '2026-12-16T08:20:00.000Z')
  assert.equal(result.gameFetchedAt, '2026-12-16T08:20:00.000Z')

  const bwiki = JSON.parse(await readFile(paths.bwikiFile, 'utf8'))
  assert.equal(bwiki.rows.length, 1)
  assert.equal(bwiki.rows[0].title, '小麦种子')
  assert.equal(bwiki.items['小麦种子'].pageid, 8815)
  assert.equal(bwiki.fetchedAt, '2026-12-16T08:20:00.000Z')
  const inventory = JSON.parse(
    await readFile(join(paths.dir, 'bwiki', 'category-inventory.json'), 'utf8'),
  )
  assert.equal(inventory.groups.length, 7)
  assert.equal(inventory.groups[0].name, '种植材料')

  for (const name of ['gardening.json', 'materials.json', 'meta.json', 'codex.json', 'source.json']) {
    const file = JSON.parse(await readFile(join(paths.gameDir, name), 'utf8'))
    assert.ok(file)
  }
  const source = JSON.parse(await readFile(join(paths.gameDir, 'source.json'), 'utf8'))
  assert.equal(source.fetchedAt, '2026-12-16T08:20:00.000Z')
  assert.equal(source.dataVersion.id, 'test-version')
  assert.ok(logs.some((line) => line.includes('rows=1')))
  assert.ok(logs.some((line) => line.includes('来源时间 2026-12-16T08:20:00.000Z')))
})

test('fetch failure keeps the old snapshots and does not build', async (t) => {
  const paths = await tempPaths(t)
  await mkdir(join(paths.dir, 'bwiki'), { recursive: true })
  await mkdir(paths.gameDir, { recursive: true })
  await writeFile(paths.bwikiFile, 'old-bwiki')
  await writeFile(join(paths.gameDir, 'gardening.json'), 'old-garden')
  const calls = []

  await assert.rejects(
    () =>
      runCodexRefresh({
        fetchImpl: fakeFetch({ blocked: true }).impl,
        bwikiFile: paths.bwikiFile,
        gameDir: paths.gameDir,
        runBuild: async () => {
          calls.push('build')
        },
        log: silent,
        sourceLogger: silent,
      }),
    /抓取|拦截|BWIKI/,
  )

  assert.deepEqual(calls, [])
  assert.equal(await readFile(paths.bwikiFile, 'utf8'), 'old-bwiki')
  assert.equal(await readFile(join(paths.gameDir, 'gardening.json'), 'utf8'), 'old-garden')
})

test('build failure restores the previous snapshots', async (t) => {
  const paths = await tempPaths(t)
  await mkdir(join(paths.dir, 'bwiki'), { recursive: true })
  await mkdir(paths.gameDir, { recursive: true })
  await writeFile(paths.bwikiFile, 'old-bwiki')
  await writeFile(join(paths.gameDir, 'gardening.json'), 'old-garden')
  await writeFile(join(paths.gameDir, 'materials.json'), 'old-materials')
  await writeFile(join(paths.gameDir, 'meta.json'), 'old-meta')

  await assert.rejects(
    () =>
      runCodexRefresh({
        fetchImpl: fakeFetch().impl,
        bwikiFile: paths.bwikiFile,
        gameDir: paths.gameDir,
        runBuild: async () => {
          throw new Error('build failed')
        },
        log: silent,
        sourceLogger: silent,
      }),
    /build failed/,
  )

  assert.equal(await readFile(paths.bwikiFile, 'utf8'), 'old-bwiki')
  assert.equal(await readFile(join(paths.gameDir, 'gardening.json'), 'utf8'), 'old-garden')
  assert.equal(await readFile(join(paths.gameDir, 'materials.json'), 'utf8'), 'old-materials')
  assert.equal(await readFile(join(paths.gameDir, 'meta.json'), 'utf8'), 'old-meta')
})
