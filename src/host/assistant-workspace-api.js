/**
 * HTTP surface for the assistant workspace state machine.
 *
 * Owns exactly three routes under the existing `/petit-planet/api` prefix. Every
 * response is an envelope with `no-store`: the state is account-independent, so
 * the handler never reads a binding, a cookie or the DSH account record, and it
 * does not require a login. Body parsing and JSON sending live here (not in
 * `routes.js`) so the module stays independently testable.
 */

import { log as defaultLog } from './log.js'

const STATE_ROUTE = 'assistant/state'
const RETRY_ROUTE = 'assistant/retry'
const ICON_MODE_ROUTE = 'assistant/icon-mode'

const ICON_MODES = new Set(['css', 'emoji'])
const INVALID_MODE_MESSAGE = '图标模式仅支持 css 或 emoji'
const INVALID_JSON_MESSAGE = '请求体不是合法 JSON'
// Illegal input is never logged in full: only a short, flat hint is kept.
const MAX_LOGGED_MODE_LENGTH = 32
const MISSING_MODE = 'missing'

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} payload
 */
function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

/**
 * Read and parse a JSON request body. Empty bodies parse to `{}`; malformed
 * JSON throws, and the caller converts that into the `invalid-json` envelope.
 *
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
async function readJsonBody(req) {
  /** @type {Buffer[]} */
  const chunks = []
  for await (const chunk of req) chunks.push(Buffer.from(chunk))
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  return JSON.parse(text)
}

/**
 * Flatten an arbitrary `mode` value into a short scalar for rejected requests.
 * Objects and arrays only contribute their kind, never their content.
 *
 * @param {unknown} value
 * @returns {string}
 */
function describeMode(value) {
  let text
  if (value === undefined) text = MISSING_MODE
  else if (value === null) text = 'null'
  else if (typeof value === 'string') text = value
  else if (typeof value === 'number' || typeof value === 'boolean') text = String(value)
  else if (Array.isArray(value)) text = 'array'
  else text = typeof value
  return text.length > MAX_LOGGED_MODE_LENGTH ? text.slice(0, MAX_LOGGED_MODE_LENGTH) : text
}

/**
 * The three contract fields every assistant API log line carries.
 *
 * @param {object} state
 */
function stateFields(state) {
  return { status: state?.status, workspaceId: state?.workspaceId, stage: state?.stage }
}

/**
 * @param {{
 *   workspace: { getState: () => object, ensure: () => Promise<object>, setIconMode: (mode: 'css' | 'emoji') => Promise<object> },
 *   log?: { info: Function, warn: Function, error: Function },
 * }} options
 * @returns {(route: string, req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<boolean>}
 */
export function createAssistantWorkspaceApi({ workspace, log = defaultLog } = {}) {
  const runtimeLog = log ?? defaultLog

  /**
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @returns {Promise<boolean>}
   */
  async function handleIconMode(req, res) {
    let body
    try {
      body = await readJsonBody(req)
    } catch {
      const state = workspace.getState()
      runtimeLog.warn('assistant.api.icon-mode', {
        outcome: 'rejected',
        ...stateFields(state),
        reason: 'invalid-json',
      })
      sendJson(res, 200, { ok: false, error: { kind: 'server', message: INVALID_JSON_MESSAGE } })
      return true
    }

    const mode = body !== null && typeof body === 'object' ? body.mode : undefined
    if (!ICON_MODES.has(mode)) {
      const state = workspace.getState()
      runtimeLog.warn('assistant.api.icon-mode', {
        providedMode: describeMode(mode),
        outcome: 'rejected',
        ...stateFields(state),
        reason: 'invalid-mode',
      })
      sendJson(res, 200, { ok: false, error: { kind: 'server', message: INVALID_MODE_MESSAGE } })
      return true
    }

    const state = await workspace.setIconMode(mode)
    runtimeLog.info('assistant.api.icon-mode', {
      requestedMode: mode,
      outcome: 'applied',
      ...stateFields(state),
      reason: 'applied',
    })
    sendJson(res, 200, { ok: true, state })
    return true
  }

  return async function handle(route, req, res) {
    if (route === STATE_ROUTE && req.method === 'GET') {
      const state = workspace.getState()
      runtimeLog.info('assistant.api.state', stateFields(state))
      sendJson(res, 200, { ok: true, state })
      return true
    }

    if (route === RETRY_ROUTE && req.method === 'POST') {
      // `ensure` never rejects by contract (it resolves a `failed` state), so a
      // failed retry is still a successful HTTP envelope with `ok: true`.
      const state = await workspace.ensure()
      runtimeLog.info('assistant.api.retry', stateFields(state))
      sendJson(res, 200, { ok: true, state })
      return true
    }

    if (route === ICON_MODE_ROUTE && req.method === 'POST') {
      return handleIconMode(req, res)
    }

    return false
  }
}
