// Build contract for tools/build-online-item-map.mjs.
//
// Run with: node --test test/online-item-map-build.test.mjs

import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { buildOnlineItemMap, normalizeTitle } from '../tools/build-online-item-map.mjs'

const run = promisify(execFile)
const HERE = dirname(fileURLToPath(import.meta.url))
const CLI = join(HERE, '..', 'tools', 'build-online-item-map.mjs')
const fixture = async (name) =>
  JSON.parse(await readFile(join(HERE, 'fixtures', 'online', 'map', name), 'utf8'))
const NOW = new Date('2026-12-15T13:00:00.000Z')

async function loadFixtures() {
  return { catalog: await fixture('catalog.json'), snapshot: await fixture('items.json') }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

test('normalizeTitle 做 NFKC、去全部空白、转小写', () => {
  assert.equal(normalizeTitle('ＮＦＫＣ　Item'), 'nfkcitem')
  assert.equal(normalizeTitle('  A B\tC\n'), 'abc')
  assert.equal(normalizeTitle('粉月季'), '粉月季')
  assert.equal(normalizeTitle(''), '')
})

test('按归一化标题生成映射、反向代表与计数', async () => {
  const { catalog, snapshot } = await loadFixtures()
  const { artifact, report } = buildOnlineItemMap({ catalog, snapshot, now: NOW })

  assert.equal(artifact.version, 1)
  assert.equal(artifact.generatedAt, NOW.toISOString())
  assert.equal(artifact.snapshotAt, snapshot.snapshotAt)
  assert.equal(artifact.source, snapshot.source)
  assert.deepEqual(artifact.counts, { matched: 8, unmatched: 2, ambiguous: 2 })
  assert.equal(Object.keys(artifact.items).length, 8)

  // 已知样例与基础映射
  assert.equal(artifact.items['xinggu:1166'], 4564)
  assert.equal(artifact.items['xinggu:1520'], 3776)
  assert.equal(artifact.items['xinggu:50201'], 5882)
  // 同名多图鉴条目映射到同一条在线页面；重复页面只算一个候选
  assert.equal(artifact.items['xinggu:101'], 900)
  assert.equal(artifact.items['xinggu:102'], 900)
  // 归一化后匹配（NFKC + 空白 + 小写）
  assert.equal(artifact.items['xinggu:105'], 100)
  // 不做模糊匹配
  assert.equal('xinggu:107' in artifact.items, false)
  // 歧义条目不映射
  assert.equal('xinggu:103' in artifact.items, false)
  assert.equal('xinggu:104' in artifact.items, false)
  // 未匹配
  assert.equal('xinggu:106' in artifact.items, false)

  // reverse 取同 onlineId 中数字后缀最小的代表
  assert.equal(artifact.reverse['4564'], 'xinggu:1166')
  assert.equal(artifact.reverse['900'], 'xinggu:101')
  assert.equal(artifact.reverse['950'], 'xinggu:99')
  assert.equal(Object.keys(artifact.reverse).length, 6)

  // 计数守恒
  assert.equal(
    artifact.counts.matched + artifact.counts.unmatched + artifact.counts.ambiguous,
    catalog.items.length,
  )
  assert.equal(artifact.counts.unmatched, report.unmatched.length)
  assert.equal(artifact.counts.ambiguous, report.ambiguous.length)
  assert.equal(artifact.counts.matched, Object.keys(artifact.items).length)
  assert.equal(Object.keys(artifact.reverse).length, 6)
})

test('报告记录未匹配、歧义候选与样例核对，运行期产物带名称表但不携带清单', async () => {
  const { catalog, snapshot } = await loadFixtures()
  const { artifact, report } = buildOnlineItemMap({ catalog, snapshot, now: NOW })

  assert.deepEqual(report.counts, artifact.counts)
  assert.equal(report.generatedAt, NOW.toISOString())
  assert.equal(report.snapshotAt, snapshot.snapshotAt)
  assert.equal(report.source, snapshot.source)

  assert.deepEqual(
    report.unmatched.map((e) => [e.catalogId, e.title]).sort(),
    [
      ['xinggu:106', '未匹配物品'],
      ['xinggu:107', '板栗木陶瓷马桶盖'],
    ],
  )
  assert.deepEqual(
    report.ambiguous.map((e) => [e.catalogId, e.title, e.candidates]),
    [
      ['xinggu:103', '歧义物品', [901, 902]],
      ['xinggu:104', '歧义物品', [901, 902]],
    ],
  )
  assert.deepEqual(report.samples, [
    {
      title: '板栗木陶瓷马桶',
      catalogId: 'xinggu:1166',
      numericId: 1166,
      onlineItemId: 4564,
      ok: true,
    },
    {
      title: '印花小圆凳',
      catalogId: 'xinggu:1520',
      numericId: 1520,
      onlineItemId: 3776,
      ok: true,
    },
    {
      title: '粉月季',
      catalogId: 'xinggu:50201',
      numericId: 50201,
      onlineItemId: 5882,
      ok: true,
    },
  ])

  const serialized = JSON.stringify(artifact)
  assert.equal(serialized.includes('candidates'), false)
  assert.equal(Object.keys(artifact).includes('ambiguous'), false)
  assert.equal(Object.keys(artifact).includes('unmatched'), false)
  assert.deepEqual(Object.keys(artifact).sort(), [
    'counts',
    'generatedAt',
    'items',
    'names',
    'reverse',
    'snapshotAt',
    'source',
    'version',
  ])
  assert.deepEqual(artifact.names, {
    100: 'nfkc item',
    200: '无关物品',
    900: '同名多条目',
    901: '歧义物品',
    902: '歧义物品',
    950: '重复代表',
    3776: '印花小圆凳',
    4564: '板栗木陶瓷马桶',
    5882: '粉月季',
  })
})

test('已知样例核对失败时抛错且 step 为 samples', async () => {
  const { catalog, snapshot } = await loadFixtures()
  const broken = clone(snapshot)
  for (const item of broken.items) {
    if (item.id === 4564) item.id = 9999
  }
  assert.throws(
    () => buildOnlineItemMap({ catalog, snapshot: broken, now: NOW }),
    (error) => error.step === 'samples' && /板栗木陶瓷马桶/.test(error.message),
  )
})

test('输入结构不符时抛错并标注步骤', async () => {
  const { catalog, snapshot } = await loadFixtures()

  for (const mutate of [
    (s) => delete s.snapshotAt,
    (s) => delete s.source,
    (s) => {
      s.source = '   '
    },
    (s) => {
      s.items = 'nope'
    },
    (s) => {
      s.items = [{ id: '4564', title: '板栗木陶瓷马桶' }]
    },
    (s) => {
      s.items = [{ id: 4564, title: 123 }]
    },
  ]) {
    const broken = clone(snapshot)
    mutate(broken)
    assert.throws(
      () => buildOnlineItemMap({ catalog, snapshot: broken, now: NOW }),
      (error) => error.step === 'validate-snapshot',
    )
  }

  for (const brokenCatalog of [
    null,
    {},
    { items: 'nope' },
    { items: [{ id: '', name: 'x' }] },
    { items: [{ id: 'xinggu:1' }] },
    { items: ['nope'] },
  ]) {
    assert.throws(
      () => buildOnlineItemMap({ catalog: brokenCatalog, snapshot, now: NOW }),
      (error) => error.step === 'validate-catalog',
    )
  }
})

test('CLI 成功构建并输出 map.build.start / map.build.done 日志', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-cli-'))
  try {
    const catalogPath = join(HERE, 'fixtures', 'online', 'map', 'catalog.json')
    const snapshotPath = join(HERE, 'fixtures', 'online', 'map', 'items.json')
    const outPath = join(dir, 'map.json')
    const reportPath = join(dir, 'report.json')
    const { stdout, stderr } = await run(process.execPath, [CLI], {
      env: {
        ...process.env,
        ONLINE_MAP_CATALOG_PATH: catalogPath,
        ONLINE_MAP_SNAPSHOT_PATH: snapshotPath,
        ONLINE_MAP_OUT_PATH: outPath,
        ONLINE_MAP_REPORT_PATH: reportPath,
      },
    })
    assert.doesNotMatch(stderr, /map\.build\.fail/)
    assert.match(stdout, /\[build-online-item-map\] map\.build\.start catalogEntries=12 snapshotItems=10/)
    assert.match(
      stdout,
      /\[build-online-item-map\] map\.build\.done matched=8 unmatched=2 ambiguous=2 samplesOk=3/,
    )
    const artifact = JSON.parse(await readFile(outPath, 'utf8'))
    const report = JSON.parse(await readFile(reportPath, 'utf8'))
    assert.equal(artifact.items['xinggu:1166'], 4564)
    assert.equal(report.samples.length, 3)
    assert.equal(report.ambiguous.length, 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('CLI 输入缺失/坏 JSON/结构错/样例失败均非零退出且不覆盖旧产物', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pp-online-map-cli-'))
  try {
    const catalogPath = join(HERE, 'fixtures', 'online', 'map', 'catalog.json')
    const snapshotPath = join(HERE, 'fixtures', 'online', 'map', 'items.json')
    const outPath = join(dir, 'map.json')
    const reportPath = join(dir, 'report.json')
    await writeFile(outPath, 'OLD-MAP')
    await writeFile(reportPath, 'OLD-REPORT')

    const cases = [
      {
        name: 'missing snapshot',
        catalog: catalogPath,
        snapshot: join(dir, 'missing-items.json'),
        step: 'read',
      },
      {
        name: 'bad catalog json',
        catalog: join(dir, 'bad-catalog.json'),
        snapshot: snapshotPath,
        step: 'parse',
        prepare: async () => writeFile(join(dir, 'bad-catalog.json'), '{ broken'),
      },
      {
        name: 'bad snapshot structure',
        catalog: catalogPath,
        snapshot: join(dir, 'bad-structure.json'),
        step: 'validate-snapshot',
        prepare: async () =>
          writeFile(
            join(dir, 'bad-structure.json'),
            JSON.stringify({ items: [{ id: 1, title: '板栗木陶瓷马桶' }] }),
          ),
      },
      {
        name: 'sample mismatch',
        catalog: catalogPath,
        snapshot: join(dir, 'bad-sample.json'),
        step: 'samples',
        prepare: async () =>
          writeFile(
            join(dir, 'bad-sample.json'),
            JSON.stringify({
              snapshotAt: '2026-12-15T00:00:00.000Z',
              source: 'fixture://source',
              items: [{ id: 1, title: '板栗木陶瓷马桶' }],
            }),
          ),
      },
    ]

    for (const scenario of cases) {
      if (scenario.prepare) await scenario.prepare()
      let failed = null
      try {
        await run(process.execPath, [CLI], {
          env: {
            ...process.env,
            ONLINE_MAP_CATALOG_PATH: scenario.catalog,
            ONLINE_MAP_SNAPSHOT_PATH: scenario.snapshot,
            ONLINE_MAP_OUT_PATH: outPath,
            ONLINE_MAP_REPORT_PATH: reportPath,
          },
        })
      } catch (error) {
        failed = error
      }
      assert.ok(failed, `${scenario.name} 应非零退出`)
      assert.equal(failed.code, 1, scenario.name)
      assert.match(String(failed.stderr), /map\.build\.fail/, scenario.name)
      assert.match(String(failed.stderr), new RegExp(`step=${scenario.step}`), scenario.name)
      assert.equal(await readFile(outPath, 'utf8'), 'OLD-MAP', scenario.name)
      assert.equal(await readFile(reportPath, 'utf8'), 'OLD-REPORT', scenario.name)
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
