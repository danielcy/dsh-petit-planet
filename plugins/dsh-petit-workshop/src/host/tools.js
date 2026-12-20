/**
 * Agent tools for the workshop host plugin.
 *
 * Only two tools are registered: run_script and guide. Both always return a
 * readable string and never throw raw errors at the agent.
 */

import { BridgeError } from './bridge.js'
import {
  GUIDE_SECTIONS,
  GUIDE_TOOL,
  MESSAGES,
  RUN_SCRIPT_TOOL,
} from './constants.js'
import { log as hostLog } from './log.js'

const COMMON_NOTES =
  '先读 planet_workshop_guide 的 script/rules；工坊页面由 DSH 自动打开；页面必须保持打开；脚本失败会自动回滚；不要调用命令/应用动作；不要绑定账号。'

function sessionOf(exec) {
  const id = exec?.agent?.id
  return typeof id === 'string' && id.trim() !== '' ? id : ''
}

function textOutput(value) {
  return String(value ?? '')
}

function errorResult(error) {
  if (error instanceof BridgeError) return error.message
  return MESSAGES.internal
}

function errorCodeOf(error) {
  if (error instanceof BridgeError) return error.code
  return 'internal'
}

/**
 * @param {{ bridge: any, log?: { info: Function, warn: Function, error: Function } }} options
 */
export function createWorkshopTools({ bridge, log = hostLog }) {
  const runScript = {
    name: RUN_SCRIPT_TOOL,
    description:
      `在《星布谷地》工坊页面的地图编辑器中执行一段操作脚本（写入/修改地图等）。${COMMON_NOTES} 工具会打开或聚焦工坊页面并等待脚本返回文本结果。`,
    parameters: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: '要执行的工坊脚本代码；失败会自动回滚，不要包含命令或应用动作。先阅读 planet_workshop_guide 的 script/rules 了解语法与规则。',
        },
      },
      required: ['code'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: textOutput(value) }],
    },
    async execute(args, exec) {
      const startedAt = Date.now()
      const sessionId = sessionOf(exec)
      const code = args?.code
      const codeLength = typeof code === 'string' ? code.length : 0

      if (!sessionId) {
        log.warn('tool.workshop.run_script', {
          sessionId: '',
          codeLength,
          outcome: 'invalid',
          durationMs: 0,
          errorCode: 'no_session',
        })
        return MESSAGES.invalidSession
      }
      if (typeof code !== 'string' || code.trim() === '') {
        log.warn('tool.workshop.run_script', {
          sessionId,
          codeLength,
          outcome: 'invalid',
          durationMs: Date.now() - startedAt,
          errorCode: 'invalid_code',
        })
        return MESSAGES.invalidCode
      }

      try {
        const result = await bridge.runScript(sessionId, code)
        log.info('tool.workshop.run_script', {
          sessionId,
          codeLength,
          outcome: 'ok',
          durationMs: Date.now() - startedAt,
          errorCode: '',
        })
        return textOutput(result)
      } catch (error) {
        const errorCode = errorCodeOf(error)
        log.warn('tool.workshop.run_script', {
          sessionId,
          codeLength,
          outcome: 'error',
          durationMs: Date.now() - startedAt,
          errorCode,
        })
        return errorResult(error)
      }
    },
  }

  const guide = {
    name: GUIDE_TOOL,
    description:
      `读取《星布谷地》工坊指南的指定章节（script、rules、traits、catalog、skills、tools、capabilities）。${COMMON_NOTES} 返回指南文本。`,
    parameters: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: GUIDE_SECTIONS,
          description: '要读取的指南章节；开始写脚本前先读 script 和 rules。',
        },
      },
      required: ['section'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: textOutput(value) }],
    },
    async execute(args, exec) {
      const sessionId = sessionOf(exec)
      const section = typeof args?.section === 'string' ? args.section : ''

      if (!sessionId) {
        log.warn('tool.workshop.guide', {
          sessionId: '',
          section,
          outcome: 'invalid',
          chars: 0,
        })
        return MESSAGES.invalidSession
      }
      if (!GUIDE_SECTIONS.includes(section)) {
        log.warn('tool.workshop.guide', {
          sessionId,
          section,
          outcome: 'invalid',
          chars: 0,
        })
        return MESSAGES.invalidSection
      }

      try {
        const text = await bridge.guide(sessionId, section)
        const result = textOutput(text)
        log.info('tool.workshop.guide', {
          sessionId,
          section,
          outcome: 'ok',
          chars: result.length,
        })
        return result
      } catch (error) {
        const code = errorCodeOf(error)
        log.warn('tool.workshop.guide', {
          sessionId,
          section,
          outcome: 'error',
          chars: 0,
        })
        void code
        return errorResult(error)
      }
    },
  }

  return [runScript, guide]
}

/**
 * Register both tools and return a disposer that removes them.
 * @param {any} ctx
 * @param {{ bridge: any, log?: { info: Function, warn: Function, error: Function } }} options
 */
export function registerWorkshopTools(ctx, { bridge, log = hostLog }) {
  const tools = createWorkshopTools({ bridge, log })
  const names = tools.map((tool) => tool.name)
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  log.info('tools.register', { count: tools.length, names: names.join(',') })

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (let index = disposers.length - 1; index >= 0; index -= 1) {
      try {
        const dispose = disposers[index]
        if (typeof dispose === 'function') dispose()
      } catch (error) {
        log.warn('tools.dispose.failed', {
          name: names[index] ?? '',
          message: error instanceof Error ? error.message : String(error),
        })
      }
    }
    log.info('tools.dispose', { names: names.join(',') })
  }
}
