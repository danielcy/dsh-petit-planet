import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import {
  ensureAssistantInstructions,
  INSTRUCTIONS_END,
  INSTRUCTIONS_START,
  mergeAssistantInstructions,
} from '../src/host/assistant-instructions.js'

function blockOf(content) {
  const start = content.indexOf(INSTRUCTIONS_START)
  const end = content.indexOf(INSTRUCTIONS_END, start + INSTRUCTIONS_START.length)
  assert.ok(start >= 0 && end > start, '内容应包含完整有序的托管标记对')
  return content.slice(start, end + INSTRUCTIONS_END.length)
}

test('工坊操作区块列出两个工坊工具、指南先行、自动打开与保持页面打开', () => {
  const { content } = mergeAssistantInstructions(null)
  const block = blockOf(content)
  assert.match(block, /## 工坊操作/)
  assert.match(block, /planet_workshop_run_script/)
  assert.match(block, /planet_workshop_guide/)
  assert.match(block, /先.*指南/)
  assert.match(block, /自动打开/)
  assert.match(block, /不要关闭|保持.*打开/)
  assert.match(block, /页面/)
})

test('工坊操作区块说明失败回滚、禁止范围与无需绑定', () => {
  const { content } = mergeAssistantInstructions(null)
  const block = blockOf(content)
  assert.match(block, /回滚/)
  assert.match(block, /应用动作/)
  assert.match(block, /命令/)
  assert.match(block, /分享/)
  assert.match(block, /设置/)
  assert.match(block, /不需要绑定账号|无需绑定账号/)
  assert.match(block, /占用/)
  assert.match(block, /重试/)
})

test('加入工坊区块后原有规则与工具、幂等性和外部文本保留均不受影响', () => {
  const first = mergeAssistantInstructions(null)
  const again = mergeAssistantInstructions(first.content)
  assert.equal(again.mode, 'unchanged')
  assert.equal(again.changed, false)
  assert.equal(again.content, first.content)

  const prefix = '外部说明 🐢\n\n'
  const suffix = '\n\n外部结尾\n'
  const existing = `${prefix}${INSTRUCTIONS_START}\n旧内容\n${INSTRUCTIONS_END}${suffix}`
  const replaced = mergeAssistantInstructions(existing)
  assert.equal(replaced.mode, 'replace')
  assert.equal(replaced.content, `${prefix}${blockOf(first.content)}${suffix}`)
  assert.ok(replaced.content.includes('## 谷地助理说明'))
  assert.ok(replaced.content.includes('## 工坊操作'))
  // Existing numbered rules stay intact; the workshop section uses bullets.
  assert.equal(blockOf(replaced.content).match(/^\d+\. /gm)?.length, 9)
})

function captureLog() {
  const entries = []
  const record = (level) => (event, fields) => entries.push({ level, event, fields })
  return {
    entries,
    log: { info: record('info'), warn: record('warn'), error: record('error') },
  }
}

test('ensure 记录 assistant.instructions.workshop_section 日志（包含 mode 与 present）', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'petit-planet-workshop-instructions-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const { entries, log } = captureLog()

  const created = await ensureAssistantInstructions({ dir: root, log })
  assert.equal(created.mode, 'create')
  const content = await readFile(join(root, 'AGENTS.md'), 'utf8')
  assert.ok(content.includes('## 工坊操作'))

  const section = entries.find((entry) => entry.event === 'assistant.instructions.workshop_section')
  assert.ok(section, 'workshop_section log is emitted')
  assert.equal(section.level, 'info')
  assert.deepEqual(section.fields, { mode: 'create', present: true })

  entries.length = 0
  await ensureAssistantInstructions({ dir: root, log })
  const unchangedSection = entries.find((entry) => entry.event === 'assistant.instructions.workshop_section')
  assert.ok(unchangedSection)
  assert.deepEqual(unchangedSection.fields, { mode: 'unchanged', present: true })
})
