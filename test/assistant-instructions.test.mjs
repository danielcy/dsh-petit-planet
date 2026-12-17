import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  ensureAssistantInstructions,
  INSTRUCTIONS_END,
  INSTRUCTIONS_START,
  mergeAssistantInstructions,
} from '../src/host/assistant-instructions.js'

const TOOL_NAMES = [
  'planet_codex_search',
  'planet_codex_entry',
  'planet_codex_catalog',
  'planet_codex_refresh',
  'planet_fishing_guide',
  'planet_flower_guide',
  'planet_flower_rules',
  'planet_dough_guide',
  'planet_starsea_guide',
  'planet_online_codes',
]

function blockOf(content) {
  const start = content.indexOf(INSTRUCTIONS_START)
  const end = content.indexOf(INSTRUCTIONS_END, start + INSTRUCTIONS_START.length)
  assert.ok(start >= 0 && end > start, '内容应包含完整有序的托管标记对')
  return content.slice(start, end + INSTRUCTIONS_END.length)
}

test('文件不存在时创建完整托管区块', () => {
  const result = mergeAssistantInstructions(null)
  assert.equal(result.mode, 'create')
  assert.equal(result.changed, true)
  assert.ok(result.content.startsWith(`${INSTRUCTIONS_START}\n`))
  assert.ok(result.content.endsWith(`${INSTRUCTIONS_END}\n`))
  assert.equal(blockOf(result.content), blockOf(mergeAssistantInstructions(null).content))
})

test('托管区块覆盖 9 条规则并逐一列出 10 个工具名（含联机、星海旅行与图鉴刷新工具）', () => {
  const { content } = mergeAssistantInstructions(null)
  const block = blockOf(content)
  for (const name of TOOL_NAMES) {
    assert.ok(block.includes(name), `托管区块应包含工具名 ${name}`)
  }
  assert.equal(block.match(/^\d+\. /gm)?.length, 9)
  assert.match(block, /通用 agent/)
  assert.match(block, /图鉴/)
  assert.match(block, /个人档案/)
  assert.match(block, /插件面板/)
  assert.match(block, /绑定/)
  assert.match(block, /版本变化/)
  assert.match(block, /中文回答/)
  assert.match(block, /先给结论/)
  assert.match(block, /非游戏问题/)
  assert.match(block, /只读/)
  assert.match(block, /星海联机/)
  assert.match(block, /星布终端/)
  assert.match(block, /非官方/)
  assert.match(block, /星空码可能已被关闭/)
  assert.match(block, /无需绑定/)
  assert.match(block, /星海旅行/)
  assert.match(block, /星屿产出/)
  assert.match(block, /planet_codex_refresh/)
  assert.match(block, /不要重复/)
})

test('完整标记对只替换托管内容并逐字节保留外部中文文本', () => {
  const prefix = '  # 我自己的说明 🐢\n\n保留这段中文 & symbols: <> " \' `code`\n\n'
  const suffix = '\n\n结尾中文：不要动 🤝\n'
  const existing = `${prefix}${INSTRUCTIONS_START}\n旧的托管说明\n${INSTRUCTIONS_END}${suffix}`
  const canonical = blockOf(mergeAssistantInstructions(null).content)

  const result = mergeAssistantInstructions(existing)
  assert.equal(result.mode, 'replace')
  assert.equal(result.changed, true)
  assert.equal(result.content, `${prefix}${canonical}${suffix}`)
  assert.ok(!result.content.includes('旧的托管说明'))
})

test('无标记时在末尾追加并保留原文，缺换行时补换行', () => {
  const existing = '用户自己的说明，最后一行没有换行'
  const result = mergeAssistantInstructions(existing)
  assert.equal(result.mode, 'append')
  assert.equal(result.changed, true)
  assert.ok(result.content.startsWith(`${existing}\n${INSTRUCTIONS_START}\n`))
  assert.ok(result.content.endsWith(`${INSTRUCTIONS_END}\n`))
  assert.equal(blockOf(result.content), blockOf(mergeAssistantInstructions(null).content))
})

test('已有换行结尾时追加不额外插入空行', () => {
  const existing = '已有中文说明\n'
  const result = mergeAssistantInstructions(existing)
  assert.equal(result.mode, 'append')
  assert.ok(result.content.startsWith(`${existing}${INSTRUCTIONS_START}\n`))
})

test('只有单个标记或标记顺序颠倒时追加完整区块且不删除原文', () => {
  const onlyStart = `原文开头\n${INSTRUCTIONS_START}\n未闭合的说明\n`
  const single = mergeAssistantInstructions(onlyStart)
  assert.equal(single.mode, 'append')
  assert.ok(single.content.startsWith(onlyStart))
  assert.ok(single.content.endsWith(`${INSTRUCTIONS_END}\n`))
  assert.ok(single.content.includes(blockOf(mergeAssistantInstructions(null).content)))

  const reversed = `${INSTRUCTIONS_END}\n中间文字\n${INSTRUCTIONS_START}`
  const swapped = mergeAssistantInstructions(reversed)
  assert.equal(swapped.mode, 'append')
  assert.ok(swapped.content.startsWith(`${reversed}\n`))
  assert.ok(swapped.content.endsWith(`${INSTRUCTIONS_END}\n`))
})

test('合并结果与原文一致时返回 unchanged 且不改变内容', () => {
  const created = mergeAssistantInstructions(null)
  const again = mergeAssistantInstructions(created.content)
  assert.equal(again.changed, false)
  assert.equal(again.mode, 'unchanged')
  assert.equal(again.content, created.content)

  const withOutside = `前文\n${blockOf(created.content)}\n后文\n`
  const kept = mergeAssistantInstructions(withOutside)
  assert.equal(kept.changed, false)
  assert.equal(kept.mode, 'unchanged')
  assert.equal(kept.content, withOutside)
})

function captureLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields })
  return {
    entries,
    log: { info: record('info'), warn: record('warn'), error: record('error') },
  }
}

async function makeTempDir(t) {
  const root = await mkdtemp(join(tmpdir(), 'petit-planet-instructions-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('ensure 创建缺失目录与 AGENTS.md，并记录 merge 与 written 日志', async (t) => {
  const root = await makeTempDir(t)
  const dir = join(root, 'nested', 'planet_assistant')
  const { entries, log } = captureLog()

  const result = await ensureAssistantInstructions({ dir, log })
  const expectedPath = join(dir, 'AGENTS.md')
  const expectedContent = mergeAssistantInstructions(null).content

  assert.equal(result.path, expectedPath)
  assert.equal(result.written, true)
  assert.equal(result.mode, 'create')
  assert.equal(await readFile(expectedPath, 'utf8'), expectedContent)

  const merge = entries.find((entry) => entry.event === 'assistant.instructions.merge')
  assert.equal(merge.level, 'info')
  assert.deepEqual(merge.fields, {
    path: expectedPath,
    mode: 'create',
    hasStart: false,
    hasEnd: false,
    changed: true,
  })

  const written = entries.find((entry) => entry.event === 'assistant.instructions.written')
  assert.equal(written.level, 'info')
  assert.deepEqual(written.fields, {
    path: expectedPath,
    mode: 'create',
    bytes: Buffer.byteLength(expectedContent, 'utf8'),
  })
  assert.equal(entries.filter((entry) => entry.level === 'error').length, 0)
})

test('ensure 替换完整标记对之间的内容并保留外部文本', async (t) => {
  const dir = await makeTempDir(t)
  const path = join(dir, 'AGENTS.md')
  const existing = `我的外部说明 🐢\n\n${INSTRUCTIONS_START}\n旧托管内容\n${INSTRUCTIONS_END}\n\n尾部中文\n`
  await writeFile(path, existing, 'utf8')
  const { entries, log } = captureLog()

  const result = await ensureAssistantInstructions({ dir, log })
  const canonical = blockOf(mergeAssistantInstructions(null).content)
  const expected = `我的外部说明 🐢\n\n${canonical}\n\n尾部中文\n`

  assert.equal(result.path, path)
  assert.equal(result.written, true)
  assert.equal(result.mode, 'replace')
  assert.equal(await readFile(path, 'utf8'), expected)

  const merge = entries.find((entry) => entry.event === 'assistant.instructions.merge')
  assert.deepEqual(merge.fields, {
    path,
    mode: 'replace',
    hasStart: true,
    hasEnd: true,
    changed: true,
  })
  const written = entries.find((entry) => entry.event === 'assistant.instructions.written')
  assert.deepEqual(written.fields, {
    path,
    mode: 'replace',
    bytes: Buffer.byteLength(expected, 'utf8'),
  })
})

test('ensure 幂等：内容一致时不写文件并记录 unchanged', async (t) => {
  const dir = await makeTempDir(t)
  const path = join(dir, 'AGENTS.md')
  const { entries, log } = captureLog()

  const first = await ensureAssistantInstructions({ dir, log })
  assert.equal(first.written, true)
  await chmod(path, 0o444)
  const before = await stat(path)
  entries.length = 0

  const second = await ensureAssistantInstructions({ dir, log })

  assert.equal(second.path, path)
  assert.equal(second.written, false)
  assert.equal(second.mode, 'unchanged')
  const after = await stat(path)
  assert.equal(after.mtimeMs, before.mtimeMs)
  assert.equal(await readFile(path, 'utf8'), mergeAssistantInstructions(null).content)

  const merge = entries.find((entry) => entry.event === 'assistant.instructions.merge')
  assert.deepEqual(merge.fields, {
    path,
    mode: 'unchanged',
    hasStart: true,
    hasEnd: true,
    changed: false,
  })
  const unchanged = entries.find((entry) => entry.event === 'assistant.instructions.unchanged')
  assert.equal(unchanged.level, 'info')
  assert.deepEqual(unchanged.fields, { path, mode: 'unchanged', reason: 'identical' })
  assert.equal(entries.some((entry) => entry.event === 'assistant.instructions.written'), false)
})

test('ensure 目录创建失败时记录 error 日志并向上抛出', async (t) => {
  const root = await makeTempDir(t)
  const blocker = join(root, 'blocker')
  await writeFile(blocker, 'not a directory', 'utf8')
  const dir = join(blocker, 'nested')
  const path = join(dir, 'AGENTS.md')
  const { entries, log } = captureLog()

  await assert.rejects(
    () => ensureAssistantInstructions({ dir, log }),
    (error) => error.code === 'ENOTDIR',
  )

  assert.equal(entries.length, 1)
  const failure = entries[0]
  assert.equal(failure.level, 'error')
  assert.equal(failure.event, 'assistant.instructions.failed')
  assert.equal(failure.fields.stage, 'mkdir')
  assert.equal(failure.fields.path, path)
  assert.equal(failure.fields.dir, dir)
  assert.ok(failure.fields.message.length > 0)
})

test('ensure 读取失败（非 ENOENT）时记录 error 日志并向上抛出', async (t) => {
  const dir = await makeTempDir(t)
  const path = join(dir, 'AGENTS.md')
  await mkdir(path)
  const { entries, log } = captureLog()

  await assert.rejects(
    () => ensureAssistantInstructions({ dir, log }),
    (error) => error.code === 'EISDIR',
  )

  assert.equal(entries.length, 1)
  const failure = entries[0]
  assert.equal(failure.level, 'error')
  assert.equal(failure.event, 'assistant.instructions.failed')
  assert.equal(failure.fields.stage, 'read')
  assert.equal(failure.fields.path, path)
  assert.ok(failure.fields.message.length > 0)
})

test('ensure 写入失败时记录 error 日志并向上抛出', async (t) => {
  const dir = await makeTempDir(t)
  const path = join(dir, 'AGENTS.md')
  await writeFile(path, '旧内容，没有标记', 'utf8')
  await chmod(path, 0o444)
  const { entries, log } = captureLog()

  await assert.rejects(
    () => ensureAssistantInstructions({ dir, log }),
    (error) => error.code === 'EACCES' || error.code === 'EPERM',
  )

  const failure = entries.find((entry) => entry.event === 'assistant.instructions.failed')
  assert.equal(failure.level, 'error')
  assert.equal(failure.fields.stage, 'write')
  assert.equal(failure.fields.path, path)
  assert.ok(failure.fields.message.length > 0)
  assert.equal(entries.some((entry) => entry.event === 'assistant.instructions.written'), false)
  await chmod(path, 0o644)
})
