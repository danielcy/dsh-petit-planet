// Guards for the workshop documentation and the root scripts that tie the
// workshop host module to the plugin. Facts asserted here are cross-checked against the actual
// patch, built assets and plugin constants so the docs cannot drift silently.

import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const ASSETS_DIR = join(ROOT, 'assets', 'workshop', 'page')
const PATCH_FILE = join(ROOT, 'tools', 'petit-workshop', 'patches', 'dsh-edition.patch')
const ADR_FILE = join(ROOT, 'docs', 'adr', '0011-workshop-vendoring-and-host-storage.md')
const SYNC_FILE = join(ROOT, 'docs', 'workshop-upstream-sync.md')
const UPSTREAM_FILE = join(ROOT, 'vendor', 'petitmaker', 'UPSTREAM.md')
const TOOLS_README = join(ROOT, 'tools', 'petit-workshop', 'README.md')

const TAG = 'v2.5.882'
const COMMIT = 'b334d02681a93476af30f55582883b2c6470b141'

function read(file) {
  return readFileSync(file, 'utf8')
}

function collapse(text) {
  return text.replace(/\s+/g, ' ')
}

function walkFiles(dir) {
  const files = []
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) visit(full)
      else if (entry.isFile()) files.push(full)
    }
  }
  visit(dir)
  return files
}

function patchStats() {
  const blocks = read(PATCH_FILE).split(/^diff --git /m).slice(1)
  const added = blocks.filter((block) => /^new file mode /m.test(block)).length
  return { total: blocks.length, added, modified: blocks.length - added }
}

test('root package.json wires the workshop build and tests without disturbing the existing scripts', () => {
  const pkg = JSON.parse(read(join(ROOT, 'package.json')))
  assert.equal(pkg.scripts.build, 'node build.mjs')
  assert.equal(pkg.scripts.test, 'node --test test/*.test.mjs')
  assert.equal(pkg.scripts['build:workshop'], 'node build.mjs')
  assert.equal(
    pkg.scripts['test:workshop'],
    'node --test test/workshop-*.test.mjs',
  )

  // The new tests exist and are picked up by the test globs.
  for (const file of [
    'test/workshop-integration.test.mjs',
    'test/workshop-client-integration.test.mjs',
    'test/workshop-build-audit.test.mjs',
    'test/workshop-docs.test.mjs',
  ]) {
    assert.ok(existsSync(join(ROOT, file)), `${file} should exist`)
  }
  assert.ok(existsSync(join(ROOT, 'lib', 'host.js')))
  assert.ok(existsSync(join(ASSETS_DIR, 'index.html')))
})

test('ADR-0011 records the vendoring, host storage, bridge, tool and licence decisions', () => {
  const adr = read(ADR_FILE)
  const compact = collapse(adr)
  for (const heading of ['# ADR-0011', '## 状态', '## 背景', '## 决策', '## 后果']) {
    assert.ok(adr.includes(heading), `ADR should contain ${heading}`)
  }

  const stats = patchStats()
  assert.deepEqual(stats, { total: 66, added: 45, modified: 21 })
  assert.ok(compact.includes(`${stats.total} 个文件`))
  assert.ok(compact.includes(`${stats.modified} 个修改`))
  assert.ok(compact.includes(`${stats.added} 个新增`))

  const assetFiles = walkFiles(ASSETS_DIR)
  const assetBytes = assetFiles.reduce((total, file) => total + statSync(file).size, 0)
  const formattedBytes = assetBytes.toLocaleString('en-US')
  assert.equal(assetFiles.length, 361)
  assert.equal(formattedBytes, '83,661,772')

  for (const needle of [
    TAG,
    COMMIT,
    'FSL-1.1-ALv2',
    'Competing Use',
    'Apache-2.0',
    '两周年',
    `361 个文件`,
    formattedBytes,
    '79.8 MB',
    '$DSH_HOME/petit_workshop/',
    'map.save.json',
    'map.prev.json',
    '32 MiB',
    'expectedRevision',
    '409 conflict',
    '/petit-workshop',
    'dsh.client',
    '长轮询',
    '/api/client/entry',
    '/api/page/connect',
    '不创建任何本地监听端口',
    'planet_workshop_run_script',
    'planet_workshop_guide',
    '@deepseek-ai/dsh-tools',
    'ADR-0003',
    'Lite/TapTap/离线',
    '云同步',
    '第五个',
    '单插件',
    'workshop.bridge.connect',
    'workshop.call.complete',
    'workshop.map.save',
    '__PETIT_WORKSHOP_LOG__',
    'petit-workshop:log',
    '静态守卫',
    '上游 Vitest',
    'dropConsole',
    'console.info',
  ]) {
    assert.ok(compact.includes(needle), `ADR-0011 should mention: ${needle}`)
  }
  assert.ok(
    !compact.includes('验证与测试覆盖了默认静默以及打开后每条流程的事件序列'),
    'ADR-0011 must not claim every page-side log point is covered by CI behavior tests',
  )
  assert.ok(
    !compact.includes('会移除 `console.info` 调用'),
    'ADR-0011 must not claim the DSH production page strips console.info',
  )

  // The version pair documented in the ADR matches the shipped plugin.
  const pkg = JSON.parse(read(join(ROOT, 'package.json')))
  const constants = read(join(ROOT, 'src', 'workshop', 'constants.js'))
  const version = constants.match(/PLUGIN_VERSION = '([^']+)'/)?.[1]
  const protocol = constants.match(/PAGE_PROTOCOL = (\d+)/)?.[1]
  const pageVersion = constants.match(/WORKSHOP_PAGE_VERSION = '([^']+)'/)?.[1]
  const pagePatch = read(PATCH_FILE)
  const pagePatchVersion = pagePatch.match(/PAGE_VERSION = '([^']+)'/)?.[1]
  assert.equal(pkg.version, '0.2.0')
  assert.equal(version, '0.2.0')
  assert.equal(protocol, '1')
  assert.equal(pageVersion, '0.1.0')
  assert.equal(pageVersion, pagePatchVersion)
})

test('workshop-upstream-sync.md documents apply, build, audit, tests, provenance and version bump steps', () => {
  const sync = read(SYNC_FILE)
  const compact = collapse(sync)
  for (const needle of [
    TAG,
    COMMIT,
    'git clone',
    'git apply --3way',
    'PETIT_WEB_HOST=dsh npx tsc -p tsconfig.json --noEmit',
    "npx vitest run --project 'unit-*'",
    'src/__tests__/dsh',
    'git add -N .',
    'TAG',
    'COMMIT',
    'build-page.mjs',
    'audit-page-assets.mjs',
    'findings: 0',
    'unreachable files: 0',
    'PAGE_VERSION',
    'PAGE_PROTOCOL',
    'PLUGIN_VERSION',
    'npm run build:workshop',
    'npm run test:workshop',
    'npm test',
    'vendor/petitmaker/UPSTREAM.md',
    'tools/petit-workshop/README.md',
    'test/workshop-build-audit.test.mjs',
    '不要手工编辑',
    '## 回退',
    '页面侧日志点门禁',
    'src/__tests__/dsh/bridge.test.ts',
    'src/__tests__/dsh/map-autosave.test.ts',
    'workshop.bridge.connect',
    'workshop.call.complete',
    'workshop.map.save',
    '旧工作树',
    '--reuse',
    'dropConsole',
    'console.info',
    'git reset',
  ]) {
    assert.ok(compact.includes(needle), `sync guide should mention: ${needle}`)
  }
  for (const placeholder of ['TODO', 'TBD', 'FIXME']) {
    assert.ok(!adrText().includes(placeholder), `ADR should not contain ${placeholder}`)
    assert.ok(!sync.includes(placeholder), `sync guide should not contain ${placeholder}`)
  }
})

test('provenance documents agree with the pinned build inputs, the patch and the installed assets', () => {
  const buildPage = read(join(ROOT, 'tools', 'petit-workshop', 'build-page.mjs'))
  assert.match(buildPage, new RegExp(`const TAG = '${TAG}'`))
  assert.match(buildPage, new RegExp(`const COMMIT = '${COMMIT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`))

  const stats = patchStats()
  const assetFiles = walkFiles(ASSETS_DIR).length
  const assetBytes = walkFiles(ASSETS_DIR).reduce((total, file) => total + statSync(file).size, 0)

  const upstream = collapse(read(UPSTREAM_FILE))
  assert.ok(upstream.includes(TAG))
  assert.ok(upstream.includes(COMMIT))
  assert.ok(upstream.includes('FSL-1.1-ALv2'))
  assert.ok(upstream.includes('Competing Use'))
  assert.ok(upstream.includes('Apache-2.0'))
  assert.ok(upstream.includes(`${stats.total} files: ${stats.modified} modified, ${stats.added} added`))

  const toolsReadme = collapse(read(TOOLS_README))
  assert.ok(toolsReadme.includes(`${assetFiles} files / 79.8 MB`))
  assert.ok(toolsReadme.includes(assetBytes.toLocaleString('en-US')))
  assert.ok(toolsReadme.includes(`files: ${assetFiles} reachable: ${assetFiles}`))
  assert.ok(toolsReadme.includes('unreachable: 0 findings: 0 — OK'))
  assert.ok(toolsReadme.includes('dsh-edition.patch'))
})

function adrText() {
  return read(ADR_FILE)
}
