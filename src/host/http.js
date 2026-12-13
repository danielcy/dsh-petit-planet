/** A tiny fetch wrapper: timeout, non-2xx normalisation, and header access. */

import { REQUEST_TIMEOUT_MS } from './constants.js'
import { MiyousheError } from './errors.js'

/**
 * @typedef {object} JsonResponse
 * @property {number} status
 * @property {Headers} headers
 * @property {any} json
 */

/**
 * @param {string} url
 * @param {{
 *   method?: string,
 *   headers?: Record<string, string>,
 *   body?: unknown,
 *   timeoutMs?: number,
 *   fetchImpl?: typeof fetch,
 * }} [options]
 * @returns {Promise<JsonResponse>}
 */
export async function requestJson(url, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body,
    timeoutMs = REQUEST_TIMEOUT_MS,
    fetchImpl = globalThis.fetch,
  } = options

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let response
  try {
    response = await fetchImpl(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      redirect: 'manual',
    })
  } catch (cause) {
    const timedOut = cause?.name === 'AbortError'
    throw new MiyousheError('network', timedOut ? '请求米游社超时' : '无法连接米游社', {
      cause,
    })
  } finally {
    clearTimeout(timer)
  }

  const text = await response.text()
  let json
  try {
    json = text === '' ? null : JSON.parse(text)
  } catch (cause) {
    throw new MiyousheError('server', '米游社返回了无法解析的响应', {
      status: response.status,
      cause,
    })
  }

  return { status: response.status, headers: response.headers, json }
}

/**
 * Node's Headers exposes getSetCookie; older runtimes only keep one joined value.
 * @param {Headers} headers
 * @returns {string[]}
 */
export function readSetCookies(headers) {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie()
  const joined = headers.get('set-cookie')
  return joined ? [joined] : []
}
