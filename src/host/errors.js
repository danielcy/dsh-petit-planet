/** One error type for every miHoYo call, so route handlers can map it to a UI state. */

/**
 * @typedef {'auth'|'empty'|'network'|'server'} MiyousheErrorKind
 */

export class MiyousheError extends Error {
  /**
   * @param {MiyousheErrorKind} kind
   * @param {string} message
   * @param {{retcode?: number, status?: number, cause?: unknown}} [detail]
   */
  constructor(kind, message, detail = {}) {
    super(message)
    this.name = 'MiyousheError'
    this.kind = kind
    this.retcode = detail.retcode
    this.status = detail.status
    this.cause = detail.cause
  }

  /** The shape sent to the client; never contains the cookie. */
  toJSON() {
    return {
      kind: this.kind,
      message: this.message,
      retcode: this.retcode ?? null,
      status: this.status ?? null,
    }
  }
}

/**
 * retcode semantics shared by every record endpoint.
 * @param {number} retcode
 * @param {string} message
 * @returns {MiyousheError}
 */
export function errorFromRetcode(retcode, message) {
  // -100 / 10001: the cookie is missing or expired on miHoYo's side.
  if (retcode === -100 || retcode === 10001) {
    return new MiyousheError('auth', '登录已失效，请重新绑定', { retcode })
  }
  return new MiyousheError('server', message || `米游社返回错误 ${retcode}`, { retcode })
}
