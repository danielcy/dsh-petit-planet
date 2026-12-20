/**
 * Managed assistant instructions block for $DSH_HOME/planet_assistant/AGENTS.md.
 * Pure merge logic lives here; ensureAssistantInstructions owns filesystem access.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { log as defaultLog } from './log.js'

export const INSTRUCTIONS_START = '<!-- petit-planet:assistant:start -->'
export const INSTRUCTIONS_END = '<!-- petit-planet:assistant:end -->'

const RULES = [
  '你是《星布谷地》的谷地助理，但当前会话仍是通用 agent，不是只能聊游戏。',
  '回答游戏问题前先用工具查证，不要凭记忆编造；可用工具：`planet_codex_search`、`planet_codex_entry`、`planet_codex_catalog`、`planet_codex_refresh`、`planet_fishing_guide`、`planet_flower_guide`、`planet_flower_rules`、`planet_dough_guide`、`planet_starsea_guide`。星海旅行玩法、地区与星屿产出用 `planet_starsea_guide` 只读查询，具体物品资料用图鉴工具查。',
  '联机数据用 `planet_online_codes` 只读查询星海联机数据（菜市、格连商店、寄售、蓝图与星球），数据来源星布终端（xbgdtool.com），玩家社区整理、非官方；星空码可能已被关闭，查询无需绑定米游社账号。',
  '图鉴数据需要更新时用 `planet_codex_refresh`：`start` 开始后台刷新（`status` 轮询，不要重复 `start`），`reset` 清空本地覆盖、回到随包基线；它只写本机覆盖快照，不改仓库或插件包，也不登录游戏账号。',
  '区分「游戏里有什么」（图鉴：物品、生物、植物、菜肴、友邻等）与「我的角色怎么样」（个人档案与进度）。',
  '账号数据相关的问题，引导用户去插件面板走绑定流程，不要编造账号数据。',
  '社区实测数字（价格、概率、时间等）可能随版本变化，引用时注明这一点。',
  '使用中文回答，先给结论再给依据。',
  '非游戏问题照常回答，不要拒绝。',
]

const WORKSHOP_SECTION = [
  '',
  '## 工坊操作',
  '',
  '- 编辑地图或使用工坊前，先读 `planet_workshop_guide` 的脚本与规则指南，再用 `planet_workshop_run_script` 执行脚本。',
  '- 调用工坊工具时 DSH 会自动打开【工坊】页面；页面里会显示「谷地助理正在工作，请不要关闭此页面，否则无法继续编辑」，请保持页面打开，不要关闭侧边栏工坊标签，否则编辑无法继续。',
  '- 脚本执行失败会自动回滚；如实向用户说明失败原因。',
  '- 工坊脚本只能编辑地图，不要调用应用动作、命令、分享或设置；工坊不需要绑定账号。',
  '- 如果工坊页面被关闭或正在被另一个会话占用，请让用户重新打开页面或稍后重试。',
].join('\n')

const BLOCK_BODY = [
  '## 谷地助理说明',
  '',
  ...RULES.map((rule, index) => `${index + 1}. ${rule}`),
  WORKSHOP_SECTION,
].join('\n')

const MANAGED_BLOCK = `${INSTRUCTIONS_START}\n${BLOCK_BODY}\n${INSTRUCTIONS_END}`

/**
 * Merge the managed block into an existing AGENTS.md body.
 *
 * @param {string | null} existing
 * @returns {{ content: string, changed: boolean, mode: 'create' | 'replace' | 'append' | 'unchanged' }}
 */
export function mergeAssistantInstructions(existing) {
  if (existing === null || existing === undefined) {
    return { content: `${MANAGED_BLOCK}\n`, changed: true, mode: 'create' }
  }

  const start = existing.indexOf(INSTRUCTIONS_START)
  const end = start === -1 ? -1 : existing.indexOf(INSTRUCTIONS_END, start + INSTRUCTIONS_START.length)
  if (start !== -1 && end !== -1) {
    const content = `${existing.slice(0, start)}${MANAGED_BLOCK}${existing.slice(end + INSTRUCTIONS_END.length)}`
    if (content === existing) return { content, changed: false, mode: 'unchanged' }
    return { content, changed: true, mode: 'replace' }
  }

  const separator = existing.length > 0 && !existing.endsWith('\n') ? '\n' : ''
  const content = `${existing}${separator}${MANAGED_BLOCK}\n`
  return { content, changed: true, mode: 'append' }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Ensure `${dir}/AGENTS.md` carries the managed assistant instructions block.
 * Logs a structured decision record and every failure stage, then rethrows.
 *
 * @param {{ dir: string, log?: { info: Function, warn: Function, error: Function } }} options
 * @returns {Promise<{ path: string, written: boolean, mode: 'create' | 'replace' | 'append' | 'unchanged' }>}
 */
export async function ensureAssistantInstructions({ dir, log = defaultLog }) {
  const path = join(dir, 'AGENTS.md')

  try {
    await mkdir(dir, { recursive: true })
  } catch (error) {
    log.error('assistant.instructions.failed', {
      stage: 'mkdir',
      path,
      dir,
      message: errorMessage(error),
    })
    throw error
  }

  let existing = null
  try {
    existing = await readFile(path, 'utf8')
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      log.error('assistant.instructions.failed', {
        stage: 'read',
        path,
        message: errorMessage(error),
      })
      throw error
    }
  }

  const hasStart = typeof existing === 'string' && existing.includes(INSTRUCTIONS_START)
  const hasEnd = typeof existing === 'string' && existing.includes(INSTRUCTIONS_END)
  const { content, changed, mode } = mergeAssistantInstructions(existing)
  log.info('assistant.instructions.merge', { path, mode, hasStart, hasEnd, changed })
  log.info('assistant.instructions.workshop_section', { mode, present: true })

  if (!changed) {
    log.info('assistant.instructions.unchanged', { path, mode, reason: 'identical' })
    return { path, written: false, mode }
  }

  try {
    await writeFile(path, content, 'utf8')
  } catch (error) {
    log.error('assistant.instructions.failed', {
      stage: 'write',
      path,
      message: errorMessage(error),
    })
    throw error
  }

  log.info('assistant.instructions.written', {
    path,
    mode,
    bytes: Buffer.byteLength(content, 'utf8'),
  })
  return { path, written: true, mode }
}
