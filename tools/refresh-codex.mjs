#!/usr/bin/env node
/**
 * Maintainer entry for refreshing the shipped 图鉴 snapshots.
 *
 * It fetches the BWIKI member list/raw pages and the pinned game data with the
 * same source modules the in-plugin refresh uses, replaces the committed
 * snapshot inputs atomically, then rebuilds the catalog and online item map.
 * It never touches the user's local overlay snapshot.
 *
 * Usage: node tools/refresh-codex.mjs
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { createCodexBwikiSource } from '../src/host/codex-bwiki-source.js'
import { createCodexGameDataSource } from '../src/host/codex-game-data-source.js'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))
const BWIKI_FILE = join(REPO_ROOT, 'tools', 'sources', 'bwiki-1.0', 'items.json')
const GAME_DIR = join(REPO_ROOT, 'tools', 'sources', 'planet-wiki-1.0')
const OUTPUT_FILES = [
  join(REPO_ROOT, 'data', 'catalog.json'),
  join(REPO_ROOT, 'data', 'codex-gaps.json'),
  join(REPO_ROOT, 'data', 'online-item-map.json'),
  join(REPO_ROOT, 'data', 'online-item-map.report.json'),
]

const silentLogger = { info() {}, warn() {}, error() {} }

async function readIfExists(filePath) {
  try {
    return await readFile(filePath)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function writeAtomic(filePath, content) {
  await mkdir(dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`
  try {
    await writeFile(tempPath, content)
    await rename(tempPath, filePath)
  } catch (error) {
    await rm(tempPath, { force: true })
    throw error
  }
}

async function restoreFiles(backups) {
  for (const [filePath, content] of backups) {
    try {
      if (content === null) {
        await rm(filePath, { force: true })
      } else {
        await writeAtomic(filePath, content)
      }
    } catch {
      // Best effort. Keep restoring the remaining files.
    }
  }
}

function runCommand(command, args, { cwd }) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit' })
    child.on('error', rejectPromise)
    child.on('exit', (code, signal) => {
      if (code === 0) resolvePromise()
      else rejectPromise(new Error(`${command} ${args.join(' ')} exited with ${code ?? signal}`))
    })
  })
}

function defaultRunBuild() {
  const scripts = [
    'tools/build-catalog.mjs',
    'tools/build-recipes.mjs',
    'tools/build-flowers.mjs',
    'tools/build-locations.mjs',
    'tools/build-growth.mjs',
    'tools/build-fishing.mjs',
    'tools/build-money.mjs',
    'tools/build-online-item-map.mjs',
  ]
  return scripts.reduce(
    (chain, script) => chain.then(() =>
      runCommand(process.execPath, [script], { cwd: REPO_ROOT }),
    ),
    Promise.resolve(),
  )
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {() => number} [options.now]
 * @param {string} [options.bwikiFile]
 * @param {string} [options.gameDir]
 * @param {() => Promise<unknown>} [options.runBuild]
 * @param {{ info?: Function, warn?: Function, error?: Function }} [options.log]
 * @param {object} [options.sourceLogger]
 */
export async function runCodexRefresh({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  bwikiFile = BWIKI_FILE,
  gameDir = GAME_DIR,
  runBuild = defaultRunBuild,
  log = console,
  sourceLogger = silentLogger,
} = {}) {
  const inventoryFile = join(dirname(bwikiFile), 'category-inventory.json')
  const outputFiles = [
    bwikiFile,
    inventoryFile,
    join(gameDir, 'gardening.json'),
    join(gameDir, 'materials.json'),
    join(gameDir, 'meta.json'),
    join(gameDir, 'codex.json'),
    join(gameDir, 'source.json'),
  ]
  const protectedFiles = [...outputFiles, ...OUTPUT_FILES]
  const backups = new Map()
  for (const filePath of protectedFiles) backups.set(filePath, await readIfExists(filePath))

  const bwikiSource = createCodexBwikiSource({ fetchImpl, now, log: sourceLogger })
  const gameSource = createCodexGameDataSource({ fetchImpl, now, log: sourceLogger })
  let bwikiSnapshot
  let gameData
  try {
    ;[bwikiSnapshot, gameData] = await Promise.all([bwikiSource.fetch(), gameSource.fetch()])
    if (Array.isArray(bwikiSnapshot.failedPages) && bwikiSnapshot.failedPages.length > 0) {
      throw new Error(
        `BWIKI 有 ${bwikiSnapshot.failedPages.length} 个条目页抓取失败，已保留旧快照`,
      )
    }
  } catch (error) {
    log.error(`[refresh:codex] 抓取失败，旧快照未改动：${error?.message ?? error}`)
    throw error
  }

  const writes = [
    [bwikiFile, `${JSON.stringify(bwikiSnapshot)}\n`],
    [inventoryFile, `${JSON.stringify(bwikiSnapshot.inventory)}\n`],
    [join(gameDir, 'gardening.json'), `${JSON.stringify(gameData.gardening)}\n`],
    [join(gameDir, 'materials.json'), `${JSON.stringify(gameData.materials)}\n`],
    [join(gameDir, 'meta.json'), `${JSON.stringify(gameData.meta)}\n`],
    [join(gameDir, 'codex.json'), `${JSON.stringify(gameData.codex)}\n`],
    [
      join(gameDir, 'source.json'),
      `${JSON.stringify({
        fetchedAt: gameData.fetchedAt,
        sourceUrl: gameData.sourceUrl,
        sourceLabel: gameData.sourceLabel,
        dataVersion: gameData.meta?.dataVersion ?? null,
      })}\n`,
    ],
  ]

  try {
    for (const [filePath, content] of writes) {
      await writeAtomic(filePath, content)
    }
    log.info(
      `[refresh:codex] 快照已写入：rows=${bwikiSnapshot.rows?.length ?? 0} items=${bwikiSnapshot.pages?.length ?? Object.keys(bwikiSnapshot.items ?? {}).length} failed=0 bwikiFetchedAt=${bwikiSnapshot.fetchedAt} gameFetchedAt=${gameData.fetchedAt}`,
    )
    await runBuild()
  } catch (error) {
    await restoreFiles(backups)
    log.error(`[refresh:codex] 刷新失败，已恢复旧快照：${error?.message ?? error}`)
    throw error
  }

  log.info(
    `[refresh:codex] 完成：图鉴与联机映射已重建（rows=${bwikiSnapshot.rows?.length ?? 0}，来源时间 ${bwikiSnapshot.fetchedAt}）`,
  )
  return {
    rows: bwikiSnapshot.rows?.length ?? 0,
    bwikiFetchedAt: bwikiSnapshot.fetchedAt,
    gameFetchedAt: gameData.fetchedAt,
  }
}

const isMain =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isMain) {
  try {
    await runCodexRefresh({ log: console })
  } catch (error) {
    if (!existsSync(join(REPO_ROOT, 'tools', 'build-catalog.mjs'))) {
      console.error('[refresh:codex] 无法定位仓库构建脚本')
    }
    // The detailed failure was already printed by runCodexRefresh.
    process.exitCode = 1
  }
}
